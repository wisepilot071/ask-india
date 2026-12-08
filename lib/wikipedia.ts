import 'server-only';
// Wikipedia article lookup (MediaWiki Action API) and daily article views (Wikimedia Analytics API).
// Article views count page loads of one article in one language edition. They are not unique visitors,
// not searches, and not limited to India. They are kept apart from search suggestions everywhere.
import { WIKI_EDITIONS, type WikiArticle, type WikiSeries } from './wikipedia-types';

const UA = `AskIndia/1.0 (${(process.env.NEXT_PUBLIC_SITE_URL || 'https://ask-india.vercel.app').replace(/\/$/, '')}; https://github.com/wisepilot071/ask-india)`;

export class WikiError extends Error {
  constructor(message: string, public kind: 'bad_request' | 'not_found' | 'unavailable' | 'rate_limited') { super(message); }
}

async function getJson(url: string, revalidate: number): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  let res: Response;
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA, Accept: 'application/json' }, signal: ctrl.signal, next: { revalidate } });
  } catch {
    throw new WikiError('Wikipedia did not answer in time.', 'unavailable');
  } finally { clearTimeout(t); }
  if (res.status === 404) throw new WikiError('Wikimedia has no data for this article and period.', 'not_found');
  if (res.status === 429) throw new WikiError('Wikimedia is limiting requests right now. Try again in a minute.', 'rate_limited');
  if (!res.ok) throw new WikiError(`Wikimedia returned an error (${res.status}).`, 'unavailable');
  return res.json();
}

export function edition(code: string | null | undefined) {
  return WIKI_EDITIONS.find((e) => e.code === code) || WIKI_EDITIONS[0];
}

/** Candidate articles for a topic, in the edition's own ranking, with redirects resolved to the canonical title. */
export async function searchArticles(q: string, code: string): Promise<WikiArticle[]> {
  const ed = edition(code);
  const u = new URL(`https://${ed.code}.wikipedia.org/w/api.php`);
  Object.entries({ action: 'query', generator: 'search', gsrsearch: q, gsrlimit: '6', gsrnamespace: '0', prop: 'info|description', inprop: 'url', redirects: '1', format: 'json', formatversion: '2' })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  const j = (await getJson(u.toString(), 86400)) as { query?: { pages?: { pageid: number; title: string; description?: string; fullurl?: string; index?: number }[] } };
  const pages = j.query?.pages || [];
  return pages
    .filter((p) => p.pageid && p.title)
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .map((p) => ({ title: p.title, description: p.description || null, url: p.fullurl || `https://${ed.code}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, pageId: p.pageid, project: ed.project }));
}

/** Normalises a title or article URL and follows redirects, so the series is for the canonical article. */
export async function resolveArticle(input: string, code: string): Promise<WikiArticle> {
  const ed = edition(code);
  let title = input.trim();
  const m = title.match(/^https?:\/\/([a-z-]+)\.(?:m\.)?wikipedia\.org\/wiki\/([^?#]+)/i);
  if (m) {
    if (m[1].toLowerCase() !== ed.code) throw new WikiError(`That link is to the ${m[1]} edition; choose that language first.`, 'bad_request');
    title = decodeURIComponent(m[2]).replace(/_/g, ' ');
  }
  if (!title || title.length > 255 || /[#<>[\]{}|]/.test(title)) throw new WikiError('That is not a Wikipedia article title.', 'bad_request');
  const u = new URL(`https://${ed.code}.wikipedia.org/w/api.php`);
  Object.entries({ action: 'query', titles: title, redirects: '1', prop: 'info|description', inprop: 'url', format: 'json', formatversion: '2' }).forEach(([k, v]) => u.searchParams.set(k, v));
  const j = (await getJson(u.toString(), 86400)) as { query?: { pages?: { pageid?: number; missing?: boolean; title: string; description?: string; fullurl?: string; ns?: number }[] } };
  const p = j.query?.pages?.[0];
  if (!p || p.missing || !p.pageid) throw new WikiError(`There is no article called “${title}” in ${ed.name} Wikipedia.`, 'not_found');
  if (p.ns !== 0) throw new WikiError('Only encyclopedia articles have view counts here.', 'bad_request');
  return { title: p.title, description: p.description || null, url: p.fullurl || '', pageId: p.pageid, project: ed.project };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

/**
 * Daily views for one article, all access methods, human users only (agent=user), UTC days.
 * Days Wikimedia did not return are kept as null; nothing is filled in.
 */
export async function articleViews(a: WikiArticle, days: number): Promise<WikiSeries> {
  const end = new Date(); end.setUTCHours(0, 0, 0, 0); end.setUTCDate(end.getUTCDate() - 1); // the latest complete UTC day
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - (days - 1));
  const article = encodeURIComponent(a.title.replace(/ /g, '_'));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${a.project}/all-access/user/${article}/daily/${ymd(start)}00/${ymd(end)}00`;
  let items: { timestamp: string; views: number }[] = [];
  try {
    const j = (await getJson(url, 3600)) as { items?: { timestamp: string; views: number }[] };
    items = Array.isArray(j.items) ? j.items : [];
  } catch (e) {
    if (!(e instanceof WikiError && e.kind === 'not_found')) throw e;
  }
  const got = new Map(items.map((i) => [i.timestamp.slice(0, 8), typeof i.views === 'number' ? i.views : null]));
  const points: { date: string; views: number | null }[] = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = ymd(d);
    points.push({ date: `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`, views: got.has(k) ? got.get(k)! : null });
  }
  const known = points.filter((p) => p.views != null);
  return {
    article: a, access: 'all-access', agent: 'user', granularity: 'daily',
    start: points[0].date, end: points[points.length - 1].date,
    points, missingDays: points.length - known.length,
    total: known.length ? known.reduce((s, p) => s + (p.views as number), 0) : null,
    source: url, retrievedAt: new Date().toISOString(),
  };
}
