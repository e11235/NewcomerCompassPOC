/**
 * POST /api/chat: answers a question about the Temporary Foreign Worker Program using ONLY the
 * three allowlisted canada.ca pages in corpus/pages.json (bundled at deploy time, refreshed by
 * the crawl workflow). Every citation is checked against the page text here, on the server, and
 * every link is built from the allowlist; nothing the model writes becomes a URL.
 *
 * Request:  { "question": "..." }   (1-1000 characters)
 * Response: { "answer": "...", "citations": [{ "title", "quote", "link" }] }
 *       or  { "answer": null, "sources": [{ "title", "url" }] }        (not found in the pages)
 *       or  { "error": { "code", "message" } }  with status 400/405/413/500/502/503
 *
 * The only network calls are to the LLM providers (OpenAI-compatible endpoints, no tools), with
 * retries and an optional fallback provider (see _lib/llm.ts). Questions and answers are never logged.
 * 503 "busy" means every attempt was rate limited or too slow; 502 is any other provider failure.
 *
 * Environment: LLM_BASE_URL, LLM_API_KEY, LLM_MODEL; optionally LLM2_* and *_REASONING_EFFORT.
 */
import corpusJson from '../corpus/pages.json' with { type: 'json' };
import {
  answerSchema,
  buildChatResponse,
  buildSystemPrompt,
  loadCorpus,
  parseModelAnswer,
} from './_lib/grounding.js';
import { completeJson, readLlmProviders } from './_lib/llm.js';

const MAX_QUESTION_CHARS = 1000;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_REPLY_TOKENS = 2048;
const ATTEMPT_TIMEOUT_MS = 15_000;
const TOTAL_TIMEOUT_MS = 40_000;

// Checked once at cold start: a corpus that does not match the allowlist fails every request.
const PAGES = loadCorpus(corpusJson);
const SYSTEM_PROMPT = buildSystemPrompt(PAGES);
const ANSWER_SCHEMA = answerSchema();

export type ChatErrorCode = 'method_not_allowed' | 'bad_request' | 'payload_too_large' | 'not_configured' | 'upstream_error' | 'busy';

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

function fail(status: number, code: ChatErrorCode, message: string, headers?: Record<string, string>): Response {
  return json(status, { error: { code, message } }, headers);
}

const UPSTREAM_FAILED = (): Response =>
  fail(502, 'upstream_error', 'The answer service is temporarily unavailable. Please try again later.');

const BUSY = (): Response => fail(503, 'busy', 'The answer service is busy. Please try again in a moment.', { 'Retry-After': '10' });

/** Returns the trimmed question, or an error message for a 400. */
export function validateQuestion(body: unknown): { question: string } | { error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { error: 'Body must be a JSON object with a "question" string.' };
  }
  const { question } = body as { question?: unknown };
  if (typeof question !== 'string') return { error: '"question" must be a string.' };
  const trimmed = question.trim();
  if (!trimmed) return { error: 'Please type a question.' };
  if (trimmed.length > MAX_QUESTION_CHARS) {
    return { error: `Questions can be at most ${MAX_QUESTION_CHARS} characters long.` };
  }
  return { question: trimmed };
}

export async function handleChat(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return fail(405, 'method_not_allowed', 'Only POST is allowed.', { Allow: 'POST' });
  }

  const providers = readLlmProviders();
  if ('missing' in providers) {
    console.error(`[api/chat] Missing environment variables: ${providers.missing.join(', ')}`);
    return fail(500, 'not_configured', 'The chat service is not configured.');
  }

  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    return fail(413, 'payload_too_large', 'Request body is too large.');
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return fail(413, 'payload_too_large', 'Request body is too large.');

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'bad_request', 'Body must be valid JSON.');
  }
  const checked = validateQuestion(body);
  if ('error' in checked) return fail(400, 'bad_request', checked.error);

  const result = await completeJson(
    providers,
    {
      system: SYSTEM_PROMPT,
      user: checked.question,
      schemaName: 'grounded_answer',
      schema: ANSWER_SCHEMA,
      maxTokens: MAX_REPLY_TOKENS,
      attemptTimeoutMs: ATTEMPT_TIMEOUT_MS,
      totalTimeoutMs: TOTAL_TIMEOUT_MS,
      // A reply that is not the expected JSON is retried (or sent to the fallback provider).
      accept: (content) => parseModelAnswer(content) !== null,
    },
    'api/chat',
  );
  if (!result.ok) return result.reason === 'busy' ? BUSY() : UPSTREAM_FAILED();

  // A reply whose citations all fail verification becomes the "not found in the official pages"
  // fallback rather than an error.
  return json(200, buildChatResponse(parseModelAnswer(result.content), PAGES));
}

/** Vercel Node.js runtime entry point (Web-standard fetch handler). */
export default { fetch: handleChat };
