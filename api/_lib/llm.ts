/**
 * The one LLM client used by the /api functions: an OpenAI-compatible chat completions call
 * with a JSON-schema response format and no tools.
 *
 * Reliability: a failed call is retried with exponential backoff and jitter (429, 5xx, network
 * error, empty or unusable reply), honouring Retry-After when it is short. A long Retry-After, a
 * timeout or any other 4xx moves straight on to the fallback provider, if one is configured. Every
 * attempt has its own timeout, and the whole call has a deadline, so the person never waits long.
 *
 * Logging: one line per attempt with the provider, model, outcome and timing. Nothing sent or
 * received (questions, answers, response bodies) and no key or URL is ever logged.
 *
 * Environment:
 *   LLM_BASE_URL, LLM_API_KEY, LLM_MODEL            primary provider (required)
 *   LLM2_BASE_URL, LLM2_API_KEY, LLM2_MODEL         fallback provider (optional, all three or none)
 *   LLM_REASONING_EFFORT, LLM2_REASONING_EFFORT     optional; sent as `reasoning_effort` only when set
 */

export interface ProviderConfig {
  /** Which slot this is, for the logs. */
  label: 'primary' | 'fallback';
  baseUrl: string;
  apiKey: string;
  model: string;
  /** e.g. "low"; omitted from the request when not set (not every provider or model accepts it). */
  reasoningEffort?: string;
}

const PREFIX = { primary: 'LLM', fallback: 'LLM2' } as const;

function readProvider(env: NodeJS.ProcessEnv, label: ProviderConfig['label']): ProviderConfig | { missing: string[]; anySet: boolean } {
  const p = PREFIX[label];
  const baseUrl = env[`${p}_BASE_URL`]?.trim();
  const apiKey = env[`${p}_API_KEY`]?.trim();
  const model = env[`${p}_MODEL`]?.trim();
  if (!baseUrl || !apiKey || !model) {
    const missing = [!baseUrl && `${p}_BASE_URL`, !apiKey && `${p}_API_KEY`, !model && `${p}_MODEL`].filter((v): v is string => !!v);
    return { missing, anySet: !!(baseUrl || apiKey || model) };
  }
  const reasoningEffort = env[`${p}_REASONING_EFFORT`]?.trim() || undefined;
  return { label, baseUrl, apiKey, model, ...(reasoningEffort ? { reasoningEffort } : {}) };
}

/**
 * Reads the providers to try, in order: the primary, then the fallback if all of LLM2_* are set.
 * Names the missing variables if the primary is not configured.
 */
export function readLlmProviders(env: NodeJS.ProcessEnv = process.env): ProviderConfig[] | { missing: string[] } {
  const primary = readProvider(env, 'primary');
  if ('missing' in primary) return { missing: primary.missing };
  const fallback = readProvider(env, 'fallback');
  if ('missing' in fallback) {
    if (fallback.anySet) console.warn(`[llm] Fallback provider ignored; missing: ${fallback.missing.join(', ')}`);
    return [primary];
  }
  return [primary, fallback];
}

export interface LlmRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: object;
  maxTokens: number;
  /** Longest a single attempt may take before it is abandoned. */
  attemptTimeoutMs: number;
  /** Longest the whole call (all retries and the fallback) may take. */
  totalTimeoutMs: number;
  /** Returns false for a reply that cannot be used (e.g. not the expected JSON), which is then retried. */
  accept?: (content: string) => boolean;
}

/**
 * - busy:   every attempt was rate limited, overloaded (503) or too slow; worth trying again shortly
 * - failed: anything else (bad key, bad request, unusable replies, ...)
 */
export type LlmResult = { ok: true; content: string; provider: ProviderConfig['label']; model: string } | { ok: false; reason: 'busy' | 'failed' };

/** Retries after the first attempt, per provider. */
const RETRIES = { primary: 2, fallback: 1 } as const;
/** Backoff before retry n (1-based) is about BASE * 2^(n-1), i.e. ~1s then ~2s, ±25% jitter. */
const BACKOFF_BASE_MS = 1000;
/** A Retry-After longer than this means a quota window, not a blip: fail over instead of waiting. */
const MAX_RETRY_AFTER_MS = 3000;
/** No attempt is started with less time than this left before the deadline. */
const MIN_ATTEMPT_MS = 2000;

type Outcome =
  | { kind: 'ok'; content: string }
  | { kind: 'http'; status: number; retryAfterMs?: number }
  | { kind: 'timeout' }
  | { kind: 'network'; name: string }
  | { kind: 'empty' }
  | { kind: 'unusable' };

/** Seams for tests. */
export interface LlmDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  random: () => number;
}

const DEFAULT_DEPS: LlmDeps = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  random: Math.random,
};

/**
 * Parses a wait hint from a 429/503: the Retry-After header (seconds or an HTTP date), or else
 * Gemini's `"retryDelay": "37s"` in the error body (which is only searched, never logged).
 */
export function retryAfterMs(headers: Headers, body: string, now: number): number | undefined {
  const header = headers.get('retry-after')?.trim();
  if (header) {
    if (/^\d+(\.\d+)?$/.test(header)) return Math.round(Number(header) * 1000);
    const date = Date.parse(header);
    if (!Number.isNaN(date)) return Math.max(0, date - now);
  }
  const match = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body);
  return match ? Math.round(Number(match[1]) * 1000) : undefined;
}

async function attemptOnce(provider: ProviderConfig, req: LlmRequest, timeoutMs: number, deps: LlmDeps): Promise<Outcome> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const upstream = await deps.fetch(`${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provider.apiKey}` },
      // No tools / function calling: the model can only return the JSON answer.
      body: JSON.stringify({
        model: provider.model,
        temperature: 0,
        max_tokens: req.maxTokens,
        ...(provider.reasoningEffort ? { reasoning_effort: provider.reasoningEffort } : {}),
        response_format: { type: 'json_schema', json_schema: { name: req.schemaName, strict: true, schema: req.schema } },
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      const body = upstream.status === 429 || upstream.status === 503 ? await upstream.text().catch(() => '') : '';
      if (!body) await upstream.body?.cancel().catch(() => undefined);
      return { kind: 'http', status: upstream.status, retryAfterMs: retryAfterMs(upstream.headers, body, deps.now()) };
    }

    const data = (await upstream.json().catch(() => undefined)) as { choices?: { message?: { content?: unknown } }[] } | undefined;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) return { kind: 'empty' };
    if (req.accept && !req.accept(content)) return { kind: 'unusable' };
    return { kind: 'ok', content };
  } catch (e) {
    if (timedOut) return { kind: 'timeout' };
    return { kind: 'network', name: e instanceof Error ? e.name : 'unknown' };
  } finally {
    clearTimeout(timer);
  }
}

function describe(o: Exclude<Outcome, { kind: 'ok' }>): string {
  switch (o.kind) {
    case 'http':
      return `http ${o.status}${o.retryAfterMs !== undefined ? ` (retry-after ${(o.retryAfterMs / 1000).toFixed(1)}s)` : ''}`;
    case 'network':
      return `network error (${o.name})`;
    case 'empty':
      return 'empty reply';
    case 'unusable':
      return 'reply not in the expected format';
    case 'timeout':
      return 'timed out';
  }
}

/** True when the failure says "busy or slow right now" rather than "something is wrong". */
function isBusy(o: Outcome): boolean {
  return o.kind === 'timeout' || (o.kind === 'http' && (o.status === 429 || o.status === 503));
}

/**
 * How long to wait before retrying the same provider, or null to move on to the next one.
 * Retried: 429 (with a short or no Retry-After), 5xx, network errors, empty or unusable replies.
 * Not retried: timeouts (another slow call would eat the deadline) and other 4xx.
 */
function retryDelay(o: Outcome, retry: number, deps: LlmDeps): number | null {
  const backoff = BACKOFF_BASE_MS * 2 ** (retry - 1) * (0.75 + deps.random() * 0.5);
  switch (o.kind) {
    case 'http':
      if (o.status === 429 || o.status >= 500) {
        if (o.retryAfterMs === undefined) return backoff;
        return o.retryAfterMs > MAX_RETRY_AFTER_MS ? null : Math.max(o.retryAfterMs, backoff);
      }
      return null;
    case 'network':
    case 'empty':
    case 'unusable':
      return backoff;
    default:
      return null;
  }
}

/**
 * Sends one system + user message at temperature 0 to each provider in turn, with retries, and
 * returns the first usable reply's text. `logTag` prefixes the log lines.
 */
export async function completeJson(
  providers: ProviderConfig[],
  req: LlmRequest,
  logTag: string,
  deps: LlmDeps = DEFAULT_DEPS,
): Promise<LlmResult> {
  const start = deps.now();
  const deadline = start + req.totalTimeoutMs;
  let allBusy = true;
  const elapsed = (): string => `${deps.now() - start}ms`;

  providers: for (const provider of providers) {
    const who = `${provider.label} ${provider.model}`;
    for (let attempt = 1; attempt <= 1 + RETRIES[provider.label]; attempt++) {
      const remaining = deadline - deps.now();
      if (remaining < MIN_ATTEMPT_MS) {
        console.warn(`[${logTag}] ${who}: skipped, out of time (${elapsed()})`);
        break providers;
      }
      const t0 = deps.now();
      const outcome = await attemptOnce(provider, req, Math.min(req.attemptTimeoutMs, remaining), deps);
      const took = `${deps.now() - t0}ms`;
      if (outcome.kind === 'ok') {
        console.info(`[${logTag}] answered by ${who} (attempt ${attempt}, ${took}; total ${elapsed()})`);
        return { ok: true, content: outcome.content, provider: provider.label, model: provider.model };
      }
      if (!isBusy(outcome)) allBusy = false;

      const wait = attempt <= RETRIES[provider.label] ? retryDelay(outcome, attempt, deps) : null;
      if (wait !== null && deps.now() + wait + MIN_ATTEMPT_MS <= deadline) {
        console.warn(`[${logTag}] ${who} attempt ${attempt} failed: ${describe(outcome)} after ${took}; retrying in ${Math.round(wait)}ms`);
        await deps.sleep(wait);
        continue;
      }
      console.warn(`[${logTag}] ${who} attempt ${attempt} failed: ${describe(outcome)} after ${took}; giving up on this provider`);
      continue providers;
    }
  }

  console.error(`[${logTag}] All providers failed (${allBusy ? 'busy' : 'failed'}, total ${elapsed()})`);
  return { ok: false, reason: allBusy ? 'busy' : 'failed' };
}
