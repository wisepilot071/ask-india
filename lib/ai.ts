import 'server-only';
import { type Insights } from './shared';
import { generateText, hasAI, parseJsonLoose } from './llm';

/** True when any AI model (Gemini or Anthropic) is connected. Name kept for older callers. */
export const hasAnthropic = hasAI;

const claude = async (prompt: string, maxTokens: number) => (await generateText(prompt, { maxTokens, json: true })).text;
const parseJSON = (t: string) => parseJsonLoose(t) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function aiInsights(keyword: string, region: string, source: string, rows: { q: string; v: number | null; intent: string }[], live: boolean): Promise<Insights> {
  const top = rows.slice(0, 80).map((r) => `${r.q} | ${r.v ?? 'not available'} | ${r.intent}`).join('\n');
  const text = await claude(
    `You help Indian students do market research. Topic: "${keyword}", region: ${region}, source: ${source}.
Top search queries (query | ${live ? 'monthly searches if known, else –' : 'estimated monthly searches'} | intent):
${top}
Return ONLY JSON:
{"summary":"3 sentences on what this demand says","painPoints":[5],"audiences":[4],"contentIdeas":[6],"businessIdeas":[4],"seasonality":"1-2 sentences on Indian seasonal peaks","marketSize":"1-2 sentences: say that search volumes are not a market size and list what data would be needed","cautions":"1 sentence on how far to trust these numbers"}`,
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
