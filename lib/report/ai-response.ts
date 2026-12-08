import 'server-only';
import { generateJson, generateText } from '../llm';
import type { AiResponse } from './types';

/** How many times a brand name appears in the answer as a whole word (case-insensitive). 0 means the model invented it. */
export function countMentions(answer: string, brand: string) {
  const b = brand.trim();
  if (b.length < 2) return 0;
  const esc = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, 'giu');
  return (answer.match(re) || []).length;
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    sentiment: { type: 'string', enum: ['positive', 'neutral', 'negative', 'mixed'] },
    reason: { type: 'string' },
    brands: { type: 'array', items: { type: 'string' } },
  },
  required: ['sentiment', 'brands'],
};

export async function aiResponse(prompt: string, place: string): Promise<AiResponse> {
  const r = await generateText(
    `${prompt}\n\n(Answer for someone in ${place}. Use rupees for prices. Keep it under 250 words. If you are not sure of a fact, say so.)`,
    { grounded: true, maxTokens: 1200, temperature: 0.4, timeoutMs: 60000 },
  );
  const answer = r.text.trim();
  const out: AiResponse = {
    prompt, model: r.info.provider === 'gemini' ? 'gemini' : 'claude', modelId: r.info.model, answer,
    grounded: r.grounded && r.sources.length > 0, sources: r.sources,
    sentiment: null, sentimentReason: null, brands: [], generatedAt: new Date().toISOString(),
  };
  try {
    const { data } = await generateJson(
      `Read this AI assistant answer. 1) Overall sentiment toward the products or topic it discusses: positive, neutral, negative or mixed, with a reason of at most 15 words.
2) List every brand, company or product name that appears in the answer, spelled exactly as written. Do not add names that are not in the text.
ANSWER:\n"""${answer.slice(0, 6000)}"""`,
      { schema: ANALYSIS_SCHEMA, maxTokens: 600, temperature: 0 },
    );
    const d = data as { sentiment?: string; reason?: string; brands?: unknown[] };
    if (['positive', 'neutral', 'negative', 'mixed'].includes(String(d.sentiment))) out.sentiment = d.sentiment as AiResponse['sentiment'];
    out.sentimentReason = typeof d.reason === 'string' ? d.reason.slice(0, 160) : null;
    const seen = new Set<string>();
    out.brands = (Array.isArray(d.brands) ? d.brands : [])
      .filter((b): b is string => typeof b === 'string')
      .map((b) => b.trim().slice(0, 60))
      .filter((b) => { const k = b.toLowerCase(); if (!b || seen.has(k)) return false; seen.add(k); return true; })
      .map((name) => ({ name, mentions: countMentions(answer, name) }))
      .filter((b) => b.mentions > 0)
      .sort((a, b) => b.mentions - a.mentions)
      .slice(0, 15);
  } catch (e) {
    console.error('ai analysis failed', e);
  }
  return out;
}
