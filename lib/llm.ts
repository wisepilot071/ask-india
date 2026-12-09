import 'server-only';
// One place that talks to the configured AI model. Gemini is used when GEMINI_API_KEY is set,
// otherwise Anthropic when ANTHROPIC_API_KEY is set. Callers get plain text or validated JSON.

export type LlmProvider = 'gemini' | 'anthropic';
export type LlmInfo = { provider: LlmProvider; model: string; label: string };
export type GroundingSource = { title: string; url: string };

export const hasGemini = () => !!process.env.GEMINI_API_KEY;
export const hasAnthropicKey = () => !!process.env.ANTHROPIC_API_KEY;
export const hasAI = () => hasGemini() || hasAnthropicKey();

export function llmInfo(): LlmInfo | null {
  if (hasGemini()) {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    return { provider: 'gemini', model, label: 'Gemini' };
  }
  if (hasAnthropicKey()) {
    const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
    return { provider: 'anthropic', model, label: 'Claude' };
  }
  return null;
}

export class LlmError extends Error {
  constructor(message: string, public kind: 'not_configured' | 'rate_limited' | 'failed' | 'bad_output') { super(message); }
}

async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fn(ctrl.signal); }
  catch (e) { if ((e as Error).name === 'AbortError') throw new LlmError('The AI model took too long to answer.', 'failed'); throw e; }
  finally { clearTimeout(t); }
}

type GenOpts = { maxTokens?: number; temperature?: number; json?: boolean; schema?: Record<string, unknown>; system?: string; grounded?: boolean; timeoutMs?: number };

async function gemini(prompt: string, o: GenOpts): Promise<{ text: string; sources: GroundingSource[] }> {
  const info = llmInfo()!;
  const generationConfig: Record<string, unknown> = { maxOutputTokens: o.maxTokens ?? 2048, temperature: o.temperature ?? 0.4 };
  if (o.json && !o.grounded) {
    generationConfig.responseMimeType = 'application/json';
    if (o.schema) generationConfig.responseJsonSchema = o.schema;
  }
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig,
  };
  if (o.system) body.systemInstruction = { parts: [{ text: o.system }] };
  if (o.grounded) body.tools = [{ googleSearch: {} }];
  const send = () => withTimeout(o.timeoutMs ?? 45000, (signal) => fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(info.model)}:generateContent`,
    { method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY || '', 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal },
  ));
  let res = await send();
  // 503 means the model is briefly overloaded; one retry after a short pause usually succeeds.
  if (res.status === 503) { await new Promise((r) => setTimeout(r, 1500)); res = await send(); }
  if (res.status === 429) throw new LlmError('The AI model is busy or its quota is used up. Try again in a minute.', 'rate_limited');
  if (!res.ok) throw new LlmError(`The AI model returned an error (${res.status}).`, 'failed');
  const j = await res.json();
  const cand = j?.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('');
  if (!text) throw new LlmError('The AI model returned an empty answer.', 'bad_output');
  const chunks = cand?.groundingMetadata?.groundingChunks || [];
  const sources: GroundingSource[] = chunks
    .map((c: { web?: { uri?: string; title?: string } }) => ({ url: String(c.web?.uri || ''), title: String(c.web?.title || '') }))
    .filter((s: GroundingSource) => /^https?:\/\//.test(s.url))
    .slice(0, 10);
  return { text, sources };
}

async function anthropic(prompt: string, o: GenOpts): Promise<{ text: string; sources: GroundingSource[] }> {
  const info = llmInfo()!;
  const res = await withTimeout(o.timeoutMs ?? 60000, (signal) => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY || '', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: info.model, max_tokens: o.maxTokens ?? 2048, temperature: o.temperature ?? 0.4,
      ...(o.system ? { system: o.system } : {}),
      messages: [{ role: 'user', content: o.json ? prompt + '\n\nReturn only JSON.' : prompt }],
    }),
    cache: 'no-store', signal,
  }));
  if (res.status === 429) throw new LlmError('The AI model is busy. Try again in a minute.', 'rate_limited');
  if (!res.ok) throw new LlmError(`The AI model returned an error (${res.status}).`, 'failed');
  const j = await res.json();
  const text = (j.content || []).map((c: { text?: string }) => c.text || '').join('');
  if (!text) throw new LlmError('The AI model returned an empty answer.', 'bad_output');
  return { text, sources: [] };
}

/** Plain text answer. `grounded` asks Gemini to use Google Search and returns the web sources it used. */
export async function generateText(prompt: string, o: GenOpts = {}) {
  const info = llmInfo();
  if (!info) throw new LlmError('No AI model is connected to this Ask India server.', 'not_configured');
  if (info.provider !== 'gemini') return { ...(await anthropic(prompt, { ...o, grounded: false })), info, grounded: false };
  if (!o.grounded) return { ...(await gemini(prompt, o)), info, grounded: false };
  try {
    return { ...(await gemini(prompt, o)), info, grounded: true };
  } catch (e) {
    // Web-search grounding has its own quota. When it is refused, answer without it and say so.
    if (e instanceof LlmError && (e.kind === 'rate_limited' || e.kind === 'failed')) return { ...(await gemini(prompt, { ...o, grounded: false })), info, grounded: false };
    throw e;
  }
}

export function parseJsonLoose(t: string): unknown {
  const s = t.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch { /* fall through */ }
  const a = Math.min(...['{', '['].map((c) => { const i = s.indexOf(c); return i < 0 ? Infinity : i; }));
  const b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (!Number.isFinite(a) || b < a) throw new LlmError('The AI model did not return JSON.', 'bad_output');
  try { return JSON.parse(s.slice(a, b + 1)); } catch { throw new LlmError('The AI model returned malformed JSON.', 'bad_output'); }
}

/** JSON answer. The caller must still validate every field: model output is untrusted. */
export async function generateJson(prompt: string, o: GenOpts = {}) {
  const r = await generateText(prompt, { ...o, json: true });
  return { data: parseJsonLoose(r.text), info: r.info };
}
