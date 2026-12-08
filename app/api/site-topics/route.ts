import { aiSiteTopics, hasAnthropic } from '@/lib/ai';
import { getViewer } from '@/lib/supabase/server';
import { json, useQuota } from '@/lib/server-utils';
import { UrlError, parsePublicUrl, safeFetch } from '@/lib/net';

export const runtime = 'nodejs';
export const maxDuration = 30;

const STOP = new Set(('a an the and or of to in for on with by from at as is are be your our you we it this that these those how what why when where who which best top new free more get all can will just about into over under not no yes '
  + 'home page menu login sign up contact us privacy terms cookie cookies policy blog shop cart account search read learn').split(' '));

function strip(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ');
}
const NAMED: Record<string, string> = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', rarr: '→' };
const decode = (s: string) => s.replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]{1,6});/gi, (_m, h) => { const n = parseInt(h, 16); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; })
  .replace(/&#(\d{1,7});/g, (_m, d) => { const n = +d; return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; })
  .replace(/&([a-z]+);/gi, (_m, k) => NAMED[k.toLowerCase()] ?? ' ')
  .replace(/\s+/g, ' ').trim();

function extract(html: string) {
  const h = strip(html);
  const title = decode(h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const description = decode(h.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1]
    || h.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1]
    || h.match(/<meta[^>]+property=["']og:description["'][^>]*content=["']([^"']*)["']/i)?.[1] || '');
  const headings = [...h.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((m) => decode(m[1])).filter((x) => x && x.length < 120);
  return { title, description, headings: [...new Set(headings)] };
}

/** Without AI: most frequent 2–3 word phrases in the title, description and headings. */
function heuristicTopics(p: { title: string; description: string; headings: string[] }) {
  const text = [p.title, p.title, p.description, ...p.headings].join(' . ').toLowerCase();
  const counts = new Map<string, number>();
  for (const part of text.split(/[.,:;|!?()\[\]–—\-\/"]+/)) {
    const words = part.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}&']/gu, '')).filter(Boolean);
    for (let n = 2; n <= 3; n++) for (let i = 0; i + n <= words.length; i++) {
      const g = words.slice(i, i + n);
      if (STOP.has(g[0]) || STOP.has(g[n - 1]) || g.some((w) => w.length < 2)) continue;
      const k = g.join(' ');
      counts.set(k, (counts.get(k) || 0) + (n === 3 ? 1.3 : 1));
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const out: string[] = [];
  for (const k of sorted) { if (!out.some((o) => o.includes(k) || k.includes(o))) out.push(k); if (out.length >= 8) break; }
  if (!out.length && p.title) out.push(p.title.toLowerCase().split(/[|\-–—:]/)[0].trim().slice(0, 50));
  return out.filter(Boolean);
}

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  let url: URL;
  try { url = parsePublicUrl(String(b.url || '')); } catch (e) { return json({ error: e instanceof UrlError ? e.message : 'Invalid address.' }, 400); }

  const viewer = await getViewer();
  let remaining: number | null;
  try { remaining = await useQuota(req, viewer, 'site'); } catch { return json({ error: 'Could not check your daily limit.' }, 503); }
  if (remaining === -1) return json({ error: viewer.plan === 'anon' ? 'You have used today’s free website checks. Sign in for more.' : 'Daily limit reached. It resets at midnight IST.', limit: true, plan: viewer.plan }, 429);

  let page: { url: string; title: string; description: string; headings: string[] };
  try {
    const r = await safeFetch(url, { headers: { 'User-Agent': 'AskIndiaBot/1.0 (+keyword research)', Accept: 'text/html' } });
    if (!r.ok) return json({ error: `The website answered with an error (${r.status}).` }, 502);
    if (!/html/i.test(r.headers.get('content-type') || 'text/html')) return json({ error: 'That address is not a web page.' }, 400);
    page = { url: r.url.toString(), ...extract(r.body) };
  } catch (e) {
    return json({ error: e instanceof UrlError ? e.message : 'Could not read that website.' }, 502);
  }
  if (!page.title && !page.description && !page.headings.length) return json({ error: 'That page has no readable text (it may need JavaScript to load).' }, 422);

  let topics: string[] = [];
  let method: 'ai' | 'text' = 'text';
  if (hasAnthropic()) {
    try { topics = await aiSiteTopics(page); method = 'ai'; } catch { topics = []; }
  }
  if (!topics.length) topics = heuristicTopics(page);
  return json({ site: { url: page.url, title: page.title, description: page.description }, topics, method, remaining });
}
