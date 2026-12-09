import 'server-only';
import { unstable_cache } from 'next/cache';
import { amazonPage } from './amazon';
import type { ReportQuery } from './types';

/** A complaint topic Amazon groups reviews under, summed over the products checked. */
export type ComplaintTopic = { topic: string; negative: number; total: number; share: number; products: number };
/** One negative buyer comment. */
export type Complaint = { rank: number; text: string; topic: string; stars: number | null; product: string; productLink: string; link: string | null; date: string | null };
export type ComplaintsResult = {
  status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string;
  topics: ComplaintTopic[]; complaints: Complaint[]; products: { title: string; link: string; rating: number | null; reviews: number | null }[]; fetchedAt: string;
};

const NEG = /\b(worst|bad|poor|not (?:working|good|worth|charging|connecting)|stopped|stops|dead|died|broke|broken|defect\w*|damag\w*|issue|issues|problem\w*|waste|useless|disappoint\w*|regret|return\w*|refund|fake|cheap|hurts?|pain\w*|low (?:battery|volume|sound|bass|quality|backup|mic)|too low|disconnect\w*|drops?|lagg?(?:s|ing|y)?|faulty|failed|fails?|never|don'?t buy|not recommended|uncomfortable|loose|falls? out|heat\w*|smell\w*|leak\w*|tear\w*|fade\w*|shrink\w*|small|tight|late|missing|wrong|torn)\b/i;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const amazonUrl = (v: unknown) => (typeof v === 'string' && /^https:\/\/www\.amazon\.in\//.test(v) ? v : null);
/** Topics that are not complaints about the product itself. */
const SKIP = /^(like|purchase|value for money|price)$/i;

type Raw = {
  product_results?: { title?: string; link_clean?: string; link?: string; rating?: number; reviews?: number };
  reviews_information?: {
    summary?: { insights?: { title?: string; sentiment?: string; mentions?: { total?: number; negative?: number }; examples?: { snippet?: string; link?: string }[] }[] };
    authors_reviews?: { title?: string; text?: string; rating?: number; date?: string }[];
    other_countries_reviews?: { title?: string; text?: string; rating?: number; date?: string }[];
  };
};

/** Pull complaint topics and negative comments out of Amazon product pages, then rank them. */
export function complaintsFrom(pages: { raw: Raw; fallbackLink: string }[]) {
  const topics = new Map<string, ComplaintTopic>();
  const pool: (Omit<Complaint, 'rank'> & { weight: number })[] = [];
  const seen = new Set<string>();
  const products: ComplaintsResult['products'] = [];
  const add = (c: Omit<Complaint, 'rank'>, weight: number) => {
    const key = c.text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (c.text.length < 20 || seen.has(key)) return;
    seen.add(key); pool.push({ ...c, weight });
  };
  for (const { raw, fallbackLink } of pages) {
    const pr = raw.product_results || {};
    const product = clean(pr.title, 90) || 'Amazon.in product';
    const productLink = amazonUrl(pr.link_clean) || amazonUrl(pr.link) || fallbackLink;
    products.push({ title: product, link: productLink, rating: typeof pr.rating === 'number' ? pr.rating : null, reviews: typeof pr.reviews === 'number' ? pr.reviews : null });
    const ri = raw.reviews_information || {};
    for (const ins of ri.summary?.insights || []) {
      const topic = clean(ins.title, 40);
      const neg = Number(ins.mentions?.negative) || 0;
      const total = Number(ins.mentions?.total) || 0;
      if (!topic || neg <= 0 || SKIP.test(topic) || ins.sentiment === 'positive') continue;
      const t = topics.get(topic) || { topic, negative: 0, total: 0, share: 0, products: 0 };
      t.negative += neg; t.total += Math.max(total, neg); t.products++;
      topics.set(topic, t);
      for (const ex of ins.examples || []) {
        const text = clean(ex.snippet, 320);
        if (NEG.test(text)) add({ text, topic, stars: null, product, productLink, link: amazonUrl(ex.link), date: null }, neg);
      }
    }
    for (const r of [...(ri.authors_reviews || []), ...(ri.other_countries_reviews || [])]) {
      if (typeof r.rating !== 'number' || r.rating > 2) continue;
      const text = clean(r.text || r.title, 320);
      add({ text, topic: 'Low rating', stars: r.rating, product, productLink, link: null, date: clean(r.date, 30) || null }, 5000 - r.rating * 1000);
    }
  }
  const ranked = [...topics.values()].map((t) => ({ ...t, share: t.total ? Math.round((t.negative / t.total) * 100) : 0 })).sort((a, b) => b.negative - a.negative).slice(0, 8);
  // Spread the list across topics: the strongest comment from each topic first, then the rest by weight.
  const byWeight = [...pool].sort((a, b) => b.weight - a.weight);
  const picked: typeof pool = [];
  const used = new Set<string>();
  for (const c of byWeight) if (!used.has(c.topic)) { used.add(c.topic); picked.push(c); }
  for (const c of byWeight) if (!picked.includes(c)) picked.push(c);
  const complaints = picked.slice(0, 10).sort((a, b) => b.weight - a.weight).map((c, i) => ({ rank: i + 1, text: c.text, topic: c.topic, stars: c.stars, product: c.product, productLink: c.productLink, link: c.link, date: c.date }));
  return { topics: ranked, complaints, products };
}

async function productPage(asin: string): Promise<Raw> {
  const u = new URLSearchParams({ engine: 'amazon_product', amazon_domain: 'amazon.in', asin, api_key: process.env.SERPAPI_API_KEY! });
  const res = await fetch('https://serpapi.com/search.json?' + u, { signal: AbortSignal.timeout(25000), cache: 'no-store' });
  if (!res.ok) throw new Error('amazon_product ' + res.status);
  return res.json();
}

async function build(q: string): Promise<ComplaintsResult> {
  const { items } = await amazonPage(q);
  const top = items.filter((i) => !i.sponsored && i.asin && (i.reviews || 0) > 0).slice(0, 3);
  if (!top.length) return { status: 'empty', topics: [], complaints: [], products: [], fetchedAt: new Date().toISOString() };
  const pages = await Promise.allSettled(top.map((i) => productPage(i.asin)));
  const ok = pages.flatMap((p, k) => (p.status === 'fulfilled' ? [{ raw: p.value, fallbackLink: top[k].link }] : []));
  if (!ok.length) throw new Error('no product pages');
  const r = complaintsFrom(ok);
  return { status: r.complaints.length || r.topics.length ? 'ok' : 'empty', ...r, fetchedAt: new Date().toISOString() };
}

/** What buyers complain about for the top Amazon.in products of a keyword. Three product checks a day per keyword. */
export async function complaints(q: ReportQuery): Promise<ComplaintsResult> {
  const base = { topics: [], complaints: [], products: [], fetchedAt: new Date().toISOString() };
  if (!process.env.SERPAPI_API_KEY) return { ...base, status: 'not_connected', message: 'Buyer reviews are not connected yet.' };
  try {
    return await unstable_cache(() => build(q.q), ['askindia-complaints-v1', q.q.toLowerCase()], { revalidate: 86400, tags: ['products'] })();
  } catch {
    return { ...base, status: 'error', message: 'Amazon.in reviews did not load. Try again in a minute.' };
  }
}

