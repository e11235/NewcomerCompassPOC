import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import { completeJson, readLlmProviders, retryAfterMs, type LlmDeps, type LlmRequest, type ProviderConfig } from './llm.js';

const PRIMARY: ProviderConfig = { label: 'primary', baseUrl: 'https://p.example/v1', apiKey: 'kp', model: 'model-p' };
const FALLBACK: ProviderConfig = { label: 'fallback', baseUrl: 'https://f.example/v1/', apiKey: 'kf', model: 'model-f', reasoningEffort: 'low' };

const REQ: LlmRequest = {
  system: 'sys',
  user: 'question',
  schemaName: 's',
  schema: {},
  maxTokens: 100,
  attemptTimeoutMs: 15_000,
  totalTimeoutMs: 40_000,
};

type Reply = { status: number; content?: string; headers?: Record<string, string>; body?: string } | 'network' | 'hang';

interface Call {
  url: string;
  body: Record<string, unknown>;
  at: number;
}

/** A fake clock and fetch: each call takes the next scripted reply; `hang` never answers until aborted. */
function harness(replies: Reply[]): { deps: LlmDeps; calls: Call[]; sleeps: number[] } {
  let clock = 0;
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const deps: LlmDeps = {
    now: () => clock,
    random: () => 0.5, // no jitter: backoff is exactly 1000ms, then 2000ms
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(init.body as string) as Record<string, unknown>, at: clock });
      const reply = replies.shift();
      assert.ok(reply, 'more calls than scripted replies');
      clock += 100;
      if (reply === 'network') throw new TypeError('fetch failed');
      if (reply === 'hang') {
        return new Promise((_, reject) => {
          init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      }
      const body =
        reply.body ?? (reply.content !== undefined ? JSON.stringify({ choices: [{ message: { content: reply.content } }] }) : '{}');
      return new Response(body, { status: reply.status, headers: reply.headers });
    }) as typeof fetch,
  };
  return { deps, calls, sleeps };
}

describe('completeJson', () => {
  beforeEach(() => {
    mock.method(console, 'info', () => undefined);
    mock.method(console, 'warn', () => undefined);
    mock.method(console, 'error', () => undefined);
  });

  it('returns the first reply when it works', async () => {
    const { deps, calls } = harness([{ status: 200, content: '{"a":1}' }]);
    const result = await completeJson([PRIMARY, FALLBACK], REQ, 't', deps);
    assert.deepEqual(result, { ok: true, content: '{"a":1}', provider: 'primary', model: 'model-p' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, 'https://p.example/v1/chat/completions');
    assert.equal('reasoning_effort' in calls[0]!.body, false);
  });

  it('retries 429 and 5xx with ~1s then ~2s backoff', async () => {
    const { deps, calls, sleeps } = harness([{ status: 429 }, { status: 500 }, { status: 200, content: 'ok' }]);
    const result = await completeJson([PRIMARY], REQ, 't', deps);
    assert.equal(result.ok, true);
    assert.equal(calls.length, 3);
    assert.deepEqual(sleeps, [1000, 2000]);
  });

  it('retries a network error', async () => {
    const { deps, calls } = harness(['network', { status: 200, content: 'ok' }]);
    assert.equal((await completeJson([PRIMARY], REQ, 't', deps)).ok, true);
    assert.equal(calls.length, 2);
  });

  it('does not retry other 4xx, but tries the fallback (with its reasoning_effort)', async () => {
    const { deps, calls, sleeps } = harness([{ status: 400 }, { status: 200, content: 'ok' }]);
    const result = await completeJson([PRIMARY, FALLBACK], REQ, 't', deps);
    assert.deepEqual(result, { ok: true, content: 'ok', provider: 'fallback', model: 'model-f' });
    assert.deepEqual(sleeps, []);
    assert.equal(calls[1]!.url, 'https://f.example/v1/chat/completions');
    assert.equal(calls[1]!.body['reasoning_effort'], 'low');
  });

  it('honours a short Retry-After', async () => {
    const { deps, sleeps } = harness([{ status: 429, headers: { 'Retry-After': '2.5' } }, { status: 200, content: 'ok' }]);
    await completeJson([PRIMARY], REQ, 't', deps);
    assert.deepEqual(sleeps, [2500]);
  });

  it('fails over at once on a long Retry-After or Gemini retryDelay', async () => {
    const gemini = '[{"error":{"code":429,"details":[{"retryDelay":"37s"}]}}]';
    const { deps, calls, sleeps } = harness([{ status: 429, body: gemini }, { status: 200, content: 'ok' }]);
    const result = await completeJson([PRIMARY, FALLBACK], REQ, 't', deps);
    assert.equal(result.ok && result.provider, 'fallback');
    assert.equal(calls.length, 2);
    assert.deepEqual(sleeps, []);
  });

  it('fails over after a timeout without retrying the slow provider', async () => {
    const { deps, calls } = harness(['hang', { status: 200, content: 'ok' }]);
    const result = await completeJson([PRIMARY, FALLBACK], { ...REQ, attemptTimeoutMs: 20 }, 't', deps);
    assert.equal(result.ok && result.provider, 'fallback');
    assert.equal(calls.length, 2);
  });

  it('retries an unusable reply', async () => {
    const { deps, calls } = harness([{ status: 200, content: 'not json' }, { status: 200, content: '{}' }]);
    const result = await completeJson([PRIMARY], { ...REQ, accept: (c) => c.startsWith('{') }, 't', deps);
    assert.deepEqual(result.ok && result.content, '{}');
    assert.equal(calls.length, 2);
  });

  it('reports busy when everything was rate limited (3 primary + 2 fallback attempts)', async () => {
    const { deps, calls } = harness(Array.from({ length: 5 }, () => ({ status: 429 })));
    assert.deepEqual(await completeJson([PRIMARY, FALLBACK], REQ, 't', deps), { ok: false, reason: 'busy' });
    assert.equal(calls.length, 5);
  });

  it('reports failed when a failure was not about load', async () => {
    const { deps } = harness([{ status: 401 }, { status: 429 }, { status: 429 }]);
    assert.deepEqual(await completeJson([PRIMARY, FALLBACK], REQ, 't', deps), { ok: false, reason: 'failed' });
  });

  it('stops at the overall deadline', async () => {
    const { deps, calls } = harness([{ status: 500 }, { status: 500 }, { status: 500 }]);
    // 100ms call + 1000ms backoff leaves too little of a 3s budget for a third attempt.
    const result = await completeJson([PRIMARY, FALLBACK], { ...REQ, totalTimeoutMs: 3000 }, 't', deps);
    assert.equal(result.ok, false);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((c) => c.at < 3000));
  });
});

describe('retryAfterMs', () => {
  it('reads seconds, an HTTP date, or Gemini retryDelay', () => {
    assert.equal(retryAfterMs(new Headers({ 'Retry-After': '3' }), '', 0), 3000);
    assert.equal(retryAfterMs(new Headers({ 'Retry-After': new Date(5000).toUTCString() }), '', 1000), 4000);
    assert.equal(retryAfterMs(new Headers(), '{"retryDelay": "1.5s"}', 0), 1500);
    assert.equal(retryAfterMs(new Headers(), '', 0), undefined);
  });
});

describe('readLlmProviders', () => {
  const primaryEnv = { LLM_BASE_URL: 'https://p', LLM_API_KEY: 'k', LLM_MODEL: 'm' };

  it('names missing primary variables', () => {
    assert.deepEqual(readLlmProviders({ LLM_API_KEY: 'k' }), { missing: ['LLM_BASE_URL', 'LLM_MODEL'] });
  });

  it('adds the fallback only when all LLM2_* are set, with optional reasoning effort', () => {
    mock.method(console, 'warn', () => undefined);
    assert.equal((readLlmProviders({ ...primaryEnv, LLM2_MODEL: 'x' }) as ProviderConfig[]).length, 1);
    const both = readLlmProviders({
      ...primaryEnv,
      LLM2_BASE_URL: 'https://f',
      LLM2_API_KEY: 'k2',
      LLM2_MODEL: 'm2',
      LLM2_REASONING_EFFORT: ' low ',
    }) as ProviderConfig[];
    assert.deepEqual(
      both.map((p) => [p.label, p.model, p.reasoningEffort]),
      [
        ['primary', 'm', undefined],
        ['fallback', 'm2', 'low'],
      ],
    );
  });
});
