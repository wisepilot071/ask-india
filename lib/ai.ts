import 'server-only';
import { AI_SOURCE, GROUPS, GROUP_KEYS, INTENT_LABEL, emptyData, intentOf, type Insights, type Intent, type ResultData } from './shared';

export const hasAnthropic = () => !!process.env.ANTHROPIC_API_KEY;

async function claude(prompt: string, maxTokens: number) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY || '',
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const j = await res.json();
  return (j.content || []).map((c: { text?: string }) => c.text || '').join('');
}

function parseJSON(t: string) {
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('No JSON in answer');
  return JSON.parse(t.slice(a, b + 1));
}

/** AI estimate of Indian search behaviour, used when DataForSEO keys are not set. */
export async function aiData(keyword: string, region: string, langLabel: string, source: string): Promise<ResultData> {
  const spec = GROUP_KEYS.map((g) => `"${g}": keys ${GROUPS[g].mods.map((m) => JSON.stringify(m)).join(', ')}`).join('\n');
  const text = await claude(
    `You are an Indian search-behaviour analyst. Model what people in ${region}, India type into ${source} about the topic "${keyword}", in ${langLabel}.
Return ONLY JSON, no prose:
{"questions":{"what":[{"q":"...","v":1200,"cpc":14.5,"intent":"info"}]}, "prepositions":{...}, "comparisons":{...}, "alphabet":{"a":[...]}, "related":{"related":[...]}}
Groups and keys:
${spec}
Rules: 3 realistic queries per key for questions/prepositions/comparisons, each containing the modifier and the topic. 2 per letter for alphabet (word after the topic starts with that letter). 2 per digit for numbers (the word after the topic starts with that digit, e.g. a price, year, model or size). 8 for related. Indian context: rupee budgets, Indian cities, brands sold in India, exams, festivals, natural Hinglish. v = conservative estimated monthly searches (integer), cpc = estimated Google Ads CPC in INR, intent one of info, buy, local, nav.`,
    12000,
  );
  const raw = parseJSON(text);
  return cleanAiData(raw);
}

function cleanAiData(raw: Record<string, Record<string, unknown>>): ResultData {
  const out = emptyData();
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    const arr = (Array.isArray(raw?.[g]?.[m]) ? raw[g][m] : []) as { q?: string; v?: number; cpc?: number; intent?: string }[];
    out[g][m] = arr.slice(0, 6).map((x) => {
      const q = String(x.q || '').toLowerCase().slice(0, 140);
      const intent = (x.intent && x.intent in INTENT_LABEL ? x.intent : intentOf(q)) as Intent;
      return { q, v: Math.max(0, Math.round(+(x.v || 0))), cpc: Math.max(0, +(+(x.cpc || 0)).toFixed(2)), intent };
    }).filter((r: { q: string }) => r.q);
  }
  return out;
}

export async function aiInsights(keyword: string, region: string, source: string, rows: { q: string; v: number; intent: string }[], live: boolean): Promise<Insights> {
  const top = rows.slice(0, 80).map((r) => `${r.q} | ${r.v} | ${r.intent}`).join('\n');
  const text = await claude(
    `You help Indian students do market research. Topic: "${keyword}", region: ${region}, source: ${source}.
Top search queries (query | ${live ? 'Google Ads monthly searches' : 'estimated monthly searches'} | intent):
${top}
Return ONLY JSON:
{"summary":"3 sentences on what this demand says","painPoints":[5],"audiences":[4],"contentIdeas":[6],"businessIdeas":[4],"seasonality":"1-2 sentences on Indian seasonal peaks","marketSize":"1-2 sentences, a cautious directional estimate with assumptions","cautions":"1 sentence on how far to trust these numbers"}`,
    2500,
  );
  const j = parseJSON(text);
  const arr = (x: unknown) => (Array.isArray(x) ? x.map((s) => String(s)).slice(0, 8) : []);
  return {
    summary: String(j.summary || ''), painPoints: arr(j.painPoints), audiences: arr(j.audiences),
    contentIdeas: arr(j.contentIdeas), businessIdeas: arr(j.businessIdeas), seasonality: String(j.seasonality || ''),
    marketSize: String(j.marketSize || ''), cautions: String(j.cautions || ''),
  };
}

/** Picks the topics a website is about from its title, description and headings. */
export async function aiSiteTopics(page: { url: string; title: string; description: string; headings: string[] }): Promise<string[]> {
  const text = await claude(
    `A visitor wants keyword research ideas for this website. From the page details, list the 8 most useful seed topics (2 to 4 words each, lowercase, how a person in India would search for them; no brand name unless the site is the brand).
URL: ${page.url}
Title: ${page.title}
Description: ${page.description}
Headings: ${page.headings.slice(0, 40).join(' | ')}
Return ONLY JSON: {"topics":["...", "..."]}`,
    600,
  );
  const j = parseJSON(text);
  return (Array.isArray(j.topics) ? j.topics : []).map((t: unknown) => String(t).toLowerCase().trim()).filter((t: string) => t.length > 1).slice(0, 8);
}

export type Draft = { title: string; metaDescription: string; slug: string; outline: string[]; markdown: string; faq: { q: string; a: string }[] };

/** Writes a first draft that answers a real search question, structured for search engines and AI answers. */
export async function aiDraft(o: { question: string; format: string; tone: string; language: string; words: number; related: string[]; notes: string }): Promise<Draft> {
  const text = await claude(
    `You are a content writer for an Indian audience. Write a ${o.format} that answers the search question "${o.question}".
Tone: ${o.tone}. Language: ${o.language}. Target length: about ${o.words} words.
Also answer these related questions people in India search where they fit naturally: ${o.related.slice(0, 12).join('; ') || 'none'}.
${o.notes ? `Writer's notes to follow: ${o.notes}` : ''}
Rules: answer the question directly in the first two sentences (so search engines and AI assistants can quote it); use clear H2/H3 headings; Indian context (rupees, Indian cities, brands sold in India) where relevant; no invented statistics, prices or quotes; where a fact needs checking write [check: ...].
Return ONLY JSON: {"title":"...","metaDescription":"max 155 characters","slug":"url-slug","outline":["H2 ..."],"markdown":"full draft in Markdown","faq":[{"q":"...","a":"..."}]}`,
    6000,
  );
  const j = parseJSON(text);
  return {
    title: String(j.title || o.question).slice(0, 200),
    metaDescription: String(j.metaDescription || '').slice(0, 300),
    slug: String(j.slug || '').slice(0, 100),
    outline: Array.isArray(j.outline) ? j.outline.map(String).slice(0, 20) : [],
    markdown: String(j.markdown || ''),
    faq: Array.isArray(j.faq) ? j.faq.slice(0, 10).map((f: { q?: string; a?: string }) => ({ q: String(f.q || ''), a: String(f.a || '') })) : [],
  };
}
