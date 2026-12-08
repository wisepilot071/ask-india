import 'server-only';
import { GROUPS, GROUP_KEYS, SUFFIX_MODS, emptyData, intentOf, num, type ResultData, type Row } from './shared';

const API = 'https://api.dataforseo.com/v3';
export const INDIA = 2356;

// Google Ads / DataForSEO location names ("City,State,Country" or "State,Country").
export const LOC: Record<string, string> = {
  Mumbai: 'Mumbai,Maharashtra,India', Delhi: 'Delhi,Delhi,India', Bengaluru: 'Bengaluru,Karnataka,India',
  Hyderabad: 'Hyderabad,Telangana,India', Chennai: 'Chennai,Tamil Nadu,India', Kolkata: 'Kolkata,West Bengal,India',
  Pune: 'Pune,Maharashtra,India', Ahmedabad: 'Ahmedabad,Gujarat,India', Jaipur: 'Jaipur,Rajasthan,India', Lucknow: 'Lucknow,Uttar Pradesh,India',
};
export function locationFor(region: string): { location_code: number } | { location_name: string } {
  if (region === 'All India') return { location_code: INDIA };
  return { location_name: LOC[region] || `${region},India` };
}

export const hasDataForSEO = () => !!(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);

async function post(path: string, body: unknown) {
  const auth = Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString('base64');
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`DataForSEO HTTP ${res.status}`);
  const j = await res.json();
  if (j.status_code !== 20000) throw new Error(`DataForSEO ${j.status_code}: ${j.status_message}`);
  return j;
}

async function autocomplete(keyword: string, region: string, lang: string, client?: string): Promise<string[]> {
  const run = async (loc: object) => {
    const j = await post('/serp/google/autocomplete/live/advanced', [{ keyword, language_code: lang, ...loc, ...(client ? { client } : {}) }]);
    const t = j.tasks?.[0];
    if (t?.status_code !== 20000) throw new Error(t?.status_message || 'task failed');
    return (t.result?.[0]?.items || []).map((i: { suggestion?: string }) => String(i.suggestion || '').toLowerCase()).filter(Boolean);
  };
  try { return await run(locationFor(region)); }
  catch { return region === 'All India' ? [] : run({ location_code: INDIA }).catch(() => []); }
}

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n]); }
  }));
  return out;
}

const okForAds = (q: string) => q.length <= 80 && q.split(/\s+/).length <= 10 && !/[!@%,*=^~`|\\{}<>[\]]/.test(q);

/** Real data: autocomplete for every modifier, then Google Ads volume/CPC for all suggestions. */
export async function liveData(keyword: string, region: string, lang: string, source: string): Promise<ResultData> {
  const client = source === 'YouTube' ? 'youtube' : source === 'Google Shopping' ? 'products-cc' : undefined;
  type Job = { g: (typeof GROUP_KEYS)[number]; m: string; seed: string };
  const jobs: Job[] = [];
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    let seed: string;
    if (g === 'related') seed = keyword;
    else if (g === 'alphabet') seed = `${keyword} ${m}`;
    else if (g === 'questions' && !SUFFIX_MODS.has(m)) seed = `${m} ${keyword}`;
    else seed = `${keyword} ${m}`;
    jobs.push({ g, m, seed });
  }
  const suggestions = await pool(jobs, 12, (j) => autocomplete(j.seed, region, lang, client));

  const data = emptyData();
  const seen = new Set<string>();
  const all: string[] = [];
  jobs.forEach((j, idx) => {
    const list = suggestions[idx].filter((s) => s !== keyword && s.includes(keyword.split(' ')[0]) && !seen.has(s)).slice(0, 8);
    list.forEach((s) => { seen.add(s); all.push(s); });
    data[j.g][j.m] = list.map((q) => ({ q, v: null, cpc: null, intent: intentOf(q) }));
  });

  // Volume, CPC, competition and 12-month trend, up to 1,000 keywords per call.
  const usd = +(process.env.USD_TO_INR || 88);
  const metrics = new Map<string, Partial<Row>>();
  const valid = all.filter(okForAds);
  for (let i = 0; i < valid.length; i += 1000) {
    const chunk = valid.slice(i, i + 1000);
    const body = [{ keywords: chunk, language_code: lang, ...locationFor(region) }];
    let j;
    try { j = await post('/keywords_data/google_ads/search_volume/live', body); }
    catch { j = await post('/keywords_data/google_ads/search_volume/live', [{ keywords: chunk, language_code: lang, location_code: INDIA }]); }
    for (const r of j.tasks?.[0]?.result || []) {
      const months = Array.isArray(r.monthly_searches) ? r.monthly_searches.slice(0, 12).reverse().map((m: { search_volume: number }) => m.search_volume || 0) : undefined;
      metrics.set(String(r.keyword).toLowerCase(), {
        // Keep "not returned" (null) apart from a real zero.
        v: typeof r.search_volume === 'number' ? r.search_volume : null,
        cpc: typeof r.cpc === 'number' ? +(r.cpc * usd).toFixed(2) : null,
        comp: r.competition_index ?? undefined,
        trend: months,
      });
    }
  }
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    data[g][m] = data[g][m].map((r) => ({ ...r, ...(metrics.get(r.q) || {}) })).sort((a, b) => num(b.v) - num(a.v));
  }
  return data;
}
