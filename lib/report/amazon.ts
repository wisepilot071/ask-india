import 'server-only';
import { unstable_cache } from 'next/cache';
import { generateText, hasAI } from '../llm';
import type { ReportQuery } from './types';

/** One listing on Amazon.in's first results page for a keyword. */
export type AmazonItem = {
  pos: number; asin: string; title: string; brand: string; sponsored: boolean;
  price: number | null; oldPrice: number | null; rating: number | null; reviews: number | null;
  badges: string[]; bought: number | null; boughtLabel: string; image: string | null; link: string;
};
export type AmazonInsights = {
  results: number; organic: number; sponsored: number; adShare: number;
  price: { min: number; median: number; max: number; buckets: { from: number; to: number; count: number }[] } | null;
  avgRating: number | null; medianReviews: number | null; bigReviewShare: number;
  bestSellers: number; choice: number; deals: number;
  boughtTotal: number; boughtListings: number;
  brands: { name: string; count: number }[]; leaderShare: number;
  competition: { score: number; level: 'Low' | 'Medium' | 'High' };
};
export type AmazonSnapshot = {
  status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string;
  items: AmazonItem[]; insights: AmazonInsights | null; read: string | null; fetchedAt: string;
};

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const amazonUrl = (v: unknown) => (typeof v === 'string' && /^https:\/\/www\.amazon\.in\//.test(v) ? v : null);
const GENERIC = new Set(['wireless', 'bluetooth', 'earbuds', 'new', 'the', 'men', "men's", 'mens', 'women', "women's", 'womens', 'kids', 'premium', 'pack', 'set', 'combo', 'portable', 'true', 'tws', 'smart', 'original', 'best', 'super', 'ultra', 'pro', 'unisex', 'cotton', 'baby', 'with', 'for', 'and', 'a', 'stainless', 'steel', 'plastic', 'leather']);

/** Brand guess: the first word of the title, unless it is a generic word. */
export function brandOf(title: string) {
  const w = (title.split(/\s+/)[0] || '').replace(/[^\p{L}\p{N}&'-]/gu, '');
  if (w.length < 2 || GENERIC.has(w.toLowerCase()) || /^\d/.test(w)) return 'Other';
  return w;
}
/** "10K+ bought in past month" → 10000 (a lower bound). */
export function parseBought(s: string) {
  const m = s.match(/([\d.]+)\s*([KkLlMm])?\+?\s*bought/);
  if (!m) return null;
  const mul = { k: 1e3, l: 1e5, m: 1e6 }[(m[2] || '').toLowerCase() as 'k' | 'l' | 'm'] || 1;
  return Math.round(parseFloat(m[1]) * mul);
}

export function amazonItems(raw: unknown): AmazonItem[] {
  const list = (raw as { organic_results?: Record<string, unknown>[] })?.organic_results;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: AmazonItem[] = [];
  for (const r of list) {
    const title = clean(r?.title, 200);
    const asin = clean(r?.asin, 20);
    if (title.length < 3 || seen.has(asin || title)) continue;
    seen.add(asin || title);
    const boughtLabel = clean(r?.bought_last_month, 60);
    out.push({
      pos: out.length + 1, asin, title, brand: brandOf(title), sponsored: !!r?.sponsored,
      price: num(r?.extracted_price), oldPrice: num(r?.extracted_old_price), rating: num(r?.rating), reviews: num(r?.reviews),
      badges: Array.isArray(r?.badges) ? (r.badges as unknown[]).map((b) => clean(b, 40)).filter(Boolean) : [],
      bought: boughtLabel ? parseBought(boughtLabel) : null, boughtLabel,
      image: typeof r?.thumbnail === 'string' && /^https:\/\//.test(r.thumbnail) ? r.thumbnail : null,
      link: amazonUrl(r?.link_clean) || amazonUrl(r?.link) || `https://www.amazon.in/s?k=${encodeURIComponent(title)}`,
    });
    if (out.length === 48) break;
  }
  return out;
}

const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Numbers that say how crowded the keyword is on Amazon.in, all taken from the first results page. */
export function amazonInsights(items: AmazonItem[]): AmazonInsights | null {
  if (!items.length) return null;
  const organic = items.filter((i) => !i.sponsored);
  const prices = items.map((i) => i.price).filter((p): p is number => p != null && p > 0);
  let price: AmazonInsights['price'] = null;
  if (prices.length) {
    const min = Math.min(...prices), max = Math.max(...prices);
    const n = 6, w = (max - min) / n || 1;
    const buckets = Array.from({ length: n }, (_, k) => ({ from: Math.round(min + k * w), to: Math.round(k === n - 1 ? max : min + (k + 1) * w), count: 0 }));
    for (const p of prices) buckets[Math.min(n - 1, Math.floor((p - min) / w))].count++;
    price = { min, median: Math.round(median(prices)!), max, buckets: max === min ? [{ from: min, to: max, count: prices.length }] : buckets };
  }
  const ratings = items.map((i) => i.rating).filter((r): r is number => r != null);
  const reviews = items.map((i) => i.reviews).filter((r): r is number => r != null);
  const badge = (re: RegExp) => items.filter((i) => i.badges.some((b) => re.test(b))).length;
  const pool = organic.length ? organic : items;
  const bc = new Map<string, number>();
  for (const i of pool) bc.set(i.brand, (bc.get(i.brand) || 0) + 1);
  const ranked = [...bc.entries()].filter(([b]) => b !== 'Other').sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 5).map(([name, count]) => ({ name, count }));
  const rest = pool.length - top.reduce((s, b) => s + b.count, 0);
  const brands = rest > 0 ? [...top, { name: 'Others', count: rest }] : top;
  const leaderShare = top[0] ? top[0].count / pool.length : 0;
  const medianReviews = median(reviews);
  const bestSellers = badge(/best ?seller/i), choice = badge(/choice/i);
  const adShare = items.filter((i) => i.sponsored).length / items.length;
  const score = Math.round(100 * (0.45 * clamp(Math.log10((medianReviews || 0) + 1) / 4) + 0.2 * clamp((bestSellers + choice) / 4) + 0.15 * clamp(adShare * 2) + 0.2 * clamp(leaderShare * 2)));
  return {
    results: items.length, organic: organic.length, sponsored: items.length - organic.length, adShare: Math.round(adShare * 100),
    price, avgRating: ratings.length ? Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10 : null,
    medianReviews: medianReviews == null ? null : Math.round(medianReviews), bigReviewShare: reviews.length ? Math.round((reviews.filter((r) => r >= 1000).length / items.length) * 100) : 0,
    bestSellers, choice, deals: badge(/deal/i),
    boughtTotal: items.reduce((s, i) => s + (i.bought || 0), 0), boughtListings: items.filter((i) => i.bought).length,
    brands, leaderShare: Math.round(leaderShare * 100),
    competition: { score, level: score < 35 ? 'Low' : score < 65 ? 'Medium' : 'High' },
  };
}

async function fetchPage(q: string): Promise<{ items: AmazonItem[]; fetchedAt: string }> {
  const u = new URLSearchParams({ engine: 'amazon', amazon_domain: 'amazon.in', k: q, api_key: process.env.SERPAPI_API_KEY! });
  const res = await fetch('https://serpapi.com/search.json?' + u, { signal: AbortSignal.timeout(25000), cache: 'no-store' });
  if (!res.ok) throw new Error('amazon ' + res.status);
  return { items: amazonItems(await res.json()), fetchedAt: new Date().toISOString() };
}

/** Amazon.in's first page for the keyword; one search a day, shared by the products tab and the snapshot. */
export const amazonPage = (q: string) =>
  unstable_cache(() => fetchPage(q), ['askindia-amazon-page-v1', q.toLowerCase()], { revalidate: 86400, tags: ['products'] })();

async function readOf(q: string, s: AmazonInsights): Promise<string | null> {
  if (!hasAI()) return null;
  const facts = { keyword: q, ...s, price: s.price && { min: s.price.min, median: s.price.median, max: s.price.max } };
  const prompt = `Facts from Amazon.in's first results page for "${q}" (JSON): ${JSON.stringify(facts)}
Write 2 or 3 short plain-English sentences for someone in India deciding whether to sell or write about this product: who leads, the usual price, and how hard it is to get onto page 1.
Use only these facts and round numbers. Prices in ₹. No headings, no lists, no advice about advertising budgets.`;
  try {
    const r = await generateText(prompt, { maxTokens: 220, temperature: 0.3, timeoutMs: 20000 });
    return r.text.replace(/\s+/g, ' ').trim().slice(0, 600) || null;
  } catch { return null; }
}

export async function amazonSnapshot(q: ReportQuery): Promise<AmazonSnapshot> {
  const base = { items: [], insights: null, read: null, fetchedAt: new Date().toISOString() };
  if (!process.env.SERPAPI_API_KEY) return { ...base, status: 'not_connected', message: 'Amazon.in data is not connected yet.' };
  try {
    const { items, fetchedAt } = await amazonPage(q.q);
    const insights = amazonInsights(items);
    if (!insights) return { ...base, status: 'empty', fetchedAt };
    const read = await unstable_cache(() => readOf(q.q, insights), ['askindia-amazon-read-v1', q.q.toLowerCase(), fetchedAt], { revalidate: 86400 })();
    return { status: 'ok', items, insights, read, fetchedAt };
  } catch {
    return { ...base, status: 'error', message: 'Amazon.in did not answer. Try again in a minute.' };
  }
}
