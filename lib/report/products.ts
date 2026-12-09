import 'server-only';
import { unstable_cache } from 'next/cache';
import { generateText, hasAI, LlmError, parseJsonLoose } from '../llm';
import type { ReportQuery } from './types';

export type Product = {
  rank: number; name: string; brand: string; price: string | null; store: string; why: string;
  link: { label: string; url: string }; image?: string | null;
};
export type ProductsResult = {
  status: 'ok' | 'empty' | 'error' | 'not_connected';
  message?: string; products: Product[]; sources: { title: string; url: string }[];
  generatedAt: string; model: string | null; query: ReportQuery;
};

/** Store searches we can link to safely. The model's own URLs are never used: they can be made up. */
const STORES: { match: RegExp; label: string; url: (q: string) => string }[] = [
  { match: /amazon/i, label: 'Amazon.in', url: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}` },
  { match: /flipkart/i, label: 'Flipkart', url: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}` },
  { match: /myntra/i, label: 'Myntra', url: (q) => `https://www.myntra.com/${encodeURIComponent(q.replace(/\s+/g, '-'))}` },
  { match: /nykaa/i, label: 'Nykaa', url: (q) => `https://www.nykaa.com/search/result/?q=${encodeURIComponent(q)}` },
  { match: /croma/i, label: 'Croma', url: (q) => `https://www.croma.com/searchB?q=${encodeURIComponent(q)}` },
  { match: /reliance\s*digital/i, label: 'Reliance Digital', url: (q) => `https://www.reliancedigital.in/search?q=${encodeURIComponent(q)}` },
  { match: /bigbasket/i, label: 'BigBasket', url: (q) => `https://www.bigbasket.com/ps/?q=${encodeURIComponent(q)}` },
  { match: /decathlon/i, label: 'Decathlon', url: (q) => `https://www.decathlon.in/search?query=${encodeURIComponent(q)}` },
];
const googleShopping = (q: string) => ({ label: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&gl=in&q=${encodeURIComponent(q)}` });

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function cleanProducts(raw: unknown): Product[] {
  const list = Array.isArray((raw as { products?: unknown })?.products) ? (raw as { products: unknown[] }).products : Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const r of list as Record<string, unknown>[]) {
    const name = clean(r?.name, 140);
    if (name.length < 3 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const priceRaw = clean(r?.price, 40);
    const m = priceRaw.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) || priceRaw.match(/^([\d,]+(?:\.\d{1,2})?)$/);
    const price = m ? `₹${m[1]}` : null;
    const store = clean(r?.store, 60);
    const st = STORES.find((s) => s.match.test(store));
    out.push({
      rank: out.length + 1, name, brand: clean(r?.brand, 60), price, store: st?.label || store || 'Online stores in India',
      why: clean(r?.why, 200),
      link: st ? { label: st.label, url: st.url(name) } : googleShopping(name),
    });
    if (out.length === 10) break;
  }
  return out;
}

async function find(q: ReportQuery): Promise<ProductsResult> {
  const now = new Date().toISOString();
  const prompt = `Use Google Search to find the products people in India are buying for the shopping search "${q.q}"${q.region !== 'All India' ? ` (shopper in ${q.region})` : ''}.
Look at Indian stores and their bestseller or top-rated listings (Amazon.in, Flipkart, Myntra, Nykaa, Croma, brand stores, BigBasket and similar) as they are today.
List up to 10 specific products, most prominent first (bestseller badges, number of ratings, how often they appear).
For each give: the product name as the store lists it, the brand, the price in rupees exactly as you saw it on the page (or "" if you did not see one), the store where you saw it, and why it ranks (for example "Amazon bestseller, 4.2★ from 12,000 ratings"), using only what the pages show.
If "${q.q}" is not something people buy, return an empty list. Do not invent products, prices or ratings.
Return ONLY JSON: {"products":[{"name":"","brand":"","price":"","store":"","why":""}]}`;
  const r = await generateText(prompt, { grounded: true, json: true, maxTokens: 3000, temperature: 0.2, timeoutMs: 60000 });
  if (!r.grounded || !r.sources.length) throw new NotSearched();
  const products = cleanProducts(parseJsonLoose(r.text));
  return { status: products.length ? 'ok' : 'empty', products, sources: r.sources, generatedAt: now, model: r.info.label, query: q };
}

class NotSearched extends Error {}

const https = (v: unknown) => (typeof v === 'string' && /^https:\/\//.test(v) ? v : null);

/** Google Shopping India results (via SerpApi): real listings with photo, price, rating and store. */
export function shoppingProducts(raw: unknown): Product[] {
  const list = (raw as { shopping_results?: Record<string, unknown>[] })?.shopping_results;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const r of list) {
    const name = clean(r?.title, 140);
    if (name.length < 3 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const store = clean(r?.source, 60) || 'Online store';
    const st = STORES.find((s) => s.match.test(store));
    const priceRaw = clean(r?.price, 40);
    const m = priceRaw.match(/([\d,]+(?:\.\d{1,2})?)/);
    const rating = typeof r?.rating === 'number' ? r.rating : null;
    const reviews = typeof r?.reviews === 'number' ? r.reviews : null;
    const url = https(r?.product_link) || https(r?.link);
    out.push({
      rank: out.length + 1, name, brand: '', price: m && /₹|rs|inr/i.test(priceRaw) ? `₹${m[1]}` : null, store: st?.label || store,
      why: rating ? `${rating}★${reviews ? ` from ${reviews.toLocaleString('en-IN')} ratings` : ''}` : '',
      link: url ? { label: st?.label || store, url } : st ? { label: st.label, url: st.url(name) } : googleShopping(name),
      image: https(r?.thumbnail) || https(r?.serpapi_thumbnail),
    });
    if (out.length === 10) break;
  }
  return out;
}

async function shopping(q: ReportQuery): Promise<ProductsResult> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) throw new NotSearched();
  const u = new URLSearchParams({ engine: 'google_shopping', q: q.region !== 'All India' ? `${q.q} ${q.region}` : q.q, gl: 'in', hl: 'en', google_domain: 'google.co.in', api_key: key });
  const res = await fetch('https://serpapi.com/search.json?' + u, { signal: AbortSignal.timeout(20000), cache: 'no-store' });
  if (!res.ok) throw new NotSearched();
  const products = shoppingProducts(await res.json());
  if (!products.length) throw new NotSearched();
  const g = googleShopping(q.q);
  return { status: 'ok', products, sources: [{ title: 'Google Shopping India', url: g.url }], generatedAt: new Date().toISOString(), model: 'Google Shopping', query: q };
}

/** Amazon.in search results (via SerpApi): photo, price, rating, badges and "bought in past month". Sponsored listings are skipped. */
export function amazonProducts(raw: unknown): Product[] {
  const list = (raw as { organic_results?: Record<string, unknown>[] })?.organic_results;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const r of list) {
    if (r?.sponsored) continue;
    const name = clean(r?.title, 140);
    const asin = clean(r?.asin, 20);
    if (name.length < 3 || seen.has(asin || name.toLowerCase())) continue;
    seen.add(asin || name.toLowerCase());
    const price = typeof r?.extracted_price === 'number' ? `₹${r.extracted_price.toLocaleString('en-IN')}` : null;
    const rating = typeof r?.rating === 'number' ? r.rating : null;
    const reviews = typeof r?.reviews === 'number' ? r.reviews : null;
    const badges = Array.isArray(r?.badges) ? (r.badges as unknown[]).map((b) => clean(b, 40)).filter(Boolean) : [];
    const why = [badges[0], rating ? `${rating}★${reviews ? ` from ${reviews.toLocaleString('en-IN')} ratings` : ''}` : '', clean(r?.bought_last_month, 60)].filter(Boolean).join(' · ');
    const url = https(r?.link_clean) || https(r?.link);
    out.push({
      rank: out.length + 1, name, brand: '', price, store: 'Amazon.in', why,
      link: url && /^https:\/\/www\.amazon\.in\//.test(url) ? { label: 'Amazon.in', url } : { label: 'Amazon.in', url: `https://www.amazon.in/s?k=${encodeURIComponent(name)}` },
      image: https(r?.thumbnail),
    });
    if (out.length === 10) break;
  }
  return out;
}

async function amazon(q: ReportQuery): Promise<ProductsResult> {
  const u = new URLSearchParams({ engine: 'amazon', amazon_domain: 'amazon.in', k: q.q, api_key: process.env.SERPAPI_API_KEY! });
  const res = await fetch('https://serpapi.com/search.json?' + u, { signal: AbortSignal.timeout(25000), cache: 'no-store' });
  if (!res.ok) throw new Error('amazon ' + res.status);
  const products = amazonProducts(await res.json());
  return { status: products.length ? 'ok' : 'empty', products, sources: [{ title: 'Amazon.in', url: `https://www.amazon.in/s?k=${encodeURIComponent(q.q)}` }], generatedAt: new Date().toISOString(), model: 'Amazon.in', query: q };
}

/** Top 10 on Amazon.in for the keyword; kept for a day. */
export async function amazonTop(q: ReportQuery): Promise<ProductsResult> {
  const base = { products: [], sources: [], generatedAt: new Date().toISOString(), model: null, query: q };
  if (!process.env.SERPAPI_API_KEY) return { ...base, status: 'not_connected', message: 'Amazon.in results are not connected yet.' };
  try {
    return await unstable_cache(() => amazon(q), ['askindia-products-amazon-v1', q.q.toLowerCase()], { revalidate: 86400, tags: ['products'] })();
  } catch {
    return { ...base, status: 'error', message: 'Amazon.in did not answer. Try again in a minute.' };
  }
}

/** When live web search is unavailable: well-known products sold in India for the keyword, without prices
 *  (a price we did not see on a store page today is never shown). Each links to a store search. */
async function known(q: ReportQuery): Promise<ProductsResult> {
  const prompt = `A shopper in India${q.region !== 'All India' ? ` (${q.region})` : ''} searches "${q.q}".
List up to 10 specific, real products that are widely sold in India for this search on Amazon.in, Flipkart, Myntra, Nykaa, Croma, Decathlon or brand stores, best-known first.
Use exact product names as stores list them (brand + model/variant). Only products you are confident exist and are sold in India. No prices.
For each give: name, brand, the store where it is most commonly sold, and in "why" one short reason shoppers pick it (e.g. "Popular budget cotton pack").
If "${q.q}" is not something people buy, return an empty list.
Return ONLY JSON: {"products":[{"name":"","brand":"","store":"","why":""}]}`;
  const r = await generateText(prompt, { json: true, maxTokens: 2500, temperature: 0.2, timeoutMs: 45000 });
  const products = cleanProducts(parseJsonLoose(r.text)).map((p) => ({ ...p, price: null }));
  return { status: products.length ? 'ok' : 'empty', products, sources: [], generatedAt: new Date().toISOString(), model: r.info.label, query: q };
}

/** Kept for a day per topic and place. Failures are not kept, so a retry searches again. */
export async function topProducts(q: ReportQuery): Promise<ProductsResult> {
  const base = { products: [], sources: [], generatedAt: new Date().toISOString(), model: null, query: q };
  // Real store listings with photos come first when a Google Shopping key is set.
  if (process.env.SERPAPI_API_KEY) {
    try { return await unstable_cache(() => shopping(q), ['askindia-products-shop-v1', q.q, q.region], { revalidate: 86400, tags: ['products'] })(); } catch { /* fall back below */ }
  }
  if (!hasAI()) return { ...base, status: 'not_connected', message: 'Product search needs an AI model with web search, and none is connected to this server.' };
  const cached = unstable_cache(() => find(q), ['askindia-products-v1', q.q, q.region], { revalidate: 86400, tags: ['products'] });
  try {
    try {
      return await cached();
    } catch (e) {
      if (!(e instanceof NotSearched)) throw e;
      // Live search unavailable right now: show the well-known list, kept for 3 hours so live search is tried again soon.
      return await unstable_cache(() => known(q), ['askindia-products-known-v1', q.q, q.region], { revalidate: 10800, tags: ['products'] })();
    }
  } catch (e) {
    const msg = e instanceof LlmError && e.kind === 'rate_limited' ? 'The product search is busy. Try again in a minute.'
      : e instanceof LlmError ? e.message : 'The product search could not finish.';
    return { ...base, status: 'error', message: msg };
  }
}
