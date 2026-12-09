import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { generateText, hasAI, LlmError } from '@/lib/llm';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ABOUT = `About Ask India (the website you help with):
- A free research desk for students and marketers in India.
- Topic report (/report): autocomplete suggestions people type in Google, YouTube, Google Shopping, Bing, DuckDuckGo and Amazon India, grouped into questions, prepositions, comparisons, A–Z and related; with intent labels guessed from wording. Views: list, table, topic wheel and source map. Ask India shows no search volumes or CPC: suggestions show what people type, not how often.
- AI prompts tab: example prompts written by an AI model, not real usage data.
- Top 10 products in India: products found by an AI model using Google Search on Indian stores; not a sales ranking; prices change.
- Wikipedia article views: daily views of one chosen article, worldwide, from the Wikimedia API.
- Academic sources (/sources): papers from OpenAlex and Crossref; DOI lookup.
- Research projects (/workspace): save sources, questions and exact evidence passages (checked word for word), notes; export a brief and BibTeX. Needs a free account.
- Generate content: a "Generate content" button on every suggestion row (and in the table view) writes a blog article, YouTube script, Instagram carousel, LinkedIn post, FAQ page, product description or newsletter, after a web search; facts to check are marked [check: …].
- Website analysis (/?mode=site): reads one public page and lists its topics.
- Limits: anonymous users get 3 drafts a month and a few website checks a day; signed-in users get more.`;

type Msg = { role: 'user' | 'assistant'; text: string };

/** POST /api/assistant — Ankur, the Ask India helper. Answers doubts about the site, the current report and research in general. */
export async function POST(req: Request) {
  if (!hasAI()) return json({ error: 'The assistant needs an AI model, and none is connected to this server.' }, 501);
  if (!allowBurst(req, 'assistant', 20)) return json({ error: 'Too many questions in a few minutes. Wait a moment and try again.' }, 429);
  let b: { messages?: unknown; context?: Record<string, unknown> };
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const msgs: Msg[] = (Array.isArray(b.messages) ? b.messages : [])
    .filter((m): m is Msg => !!m && typeof (m as Msg).text === 'string' && ((m as Msg).role === 'user' || (m as Msg).role === 'assistant'))
    .slice(-10).map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== 'user' || last.text.trim().length < 2) return json({ error: 'Type a question.' }, 400);

  const c = b.context || {};
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const sugg = Array.isArray(c.suggestions) ? c.suggestions.filter((x) => typeof x === 'string').slice(0, 40).map((x) => (x as string).slice(0, 120)) : [];
  const ctx = [
    `Page the user is on: ${str(c.page, 200) || 'unknown'}`,
    c.topic ? `Current report topic: "${str(c.topic, 80)}" (place: ${str(c.region, 40) || 'All India'}, language: ${str(c.lang, 40) || 'English + Hinglish'})` : '',
    sugg.length ? `Suggestions on the user's screen (real autocomplete data): ${sugg.join(' | ')}` : '',
  ].filter(Boolean).join('\n');

  const system = `You are Ankur, the friendly helper inside Ask India. Answer the user's doubt clearly and briefly (under 180 words unless they ask for more), in the language they write in (English, Hinglish or Hindi).
You help with: how to use Ask India, what the data means, research and study questions, keyword and content ideas, and the user's current topic.
Rules: be honest about what Ask India can and cannot do (use the facts below; never claim it shows search volumes). When you state facts about the world, rely on web search results and keep them accurate; if unsure, say so. Never invent statistics. Use short paragraphs or bullets. Suggest a next step in Ask India when it helps (with the page path).
${ABOUT}`;
  const convo = msgs.map((m) => `${m.role === 'user' ? 'User' : 'Ankur'}: ${m.text}`).join('\n\n');
  try {
    const r = await generateText(`${ctx}\n\nConversation so far:\n${convo}\n\nAnkur:`, { system, grounded: true, maxTokens: 900, temperature: 0.4, timeoutMs: 40000 });
    return json({ answer: r.text.replace(/^Ankur:\s*/i, '').trim(), sources: r.sources.slice(0, 5), model: r.info.label });
  } catch (e) {
    return json({ error: e instanceof LlmError && e.kind === 'rate_limited' ? 'Ankur is busy right now. Try again in a minute.' : 'Ankur could not answer just now. Try again.' }, 502);
  }
}
