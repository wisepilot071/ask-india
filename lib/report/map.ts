// Pure mappers from DataForSEO responses to AskIndia report records. No network here, so they are unit-tested.
// Field names follow the DataForSEO v3 docs (read 8 Dec 2026). Anything missing stays null; nothing defaults to 0.
import type { Intent4, KeywordIdea, ModGroup, Product, SeedMetrics, SourceId } from './types';

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const str = (v: unknown, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const safeUrl = (v: unknown) => {
  const s = str(v, 2000);
  if (!s) return null;
  try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null; } catch { return null; }
};

export const ideaId = (source: SourceId, text: string) => `${source}:${text}`;

/** Lower-cased, single-spaced text for de-duplication. */
export const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

export function idea(text: string, source: SourceId, group: ModGroup, modifier: string, extra: Partial<KeywordIdea> = {}): KeywordIdea {
  return {
    id: ideaId(source, text), text, source, group, modifier,
    volume: null, volumeSource: null, cpcInr: null, cpcUsd: null, competition: null,
    intent: null, intentSource: null, ...extra,
  };
}

/** Suggestions from an autocomplete task result. */
export function autocompleteSuggestions(result: Any | undefined): string[] {
  const items: Any[] = Array.isArray(result?.items) ? result!.items : [];
  return items.map((i) => str(i?.suggestion, 200)).filter((x): x is string => !!x).map(clean);
}

/** Google Ads `search_volume/live` rows. CPC is reported in USD by DataForSEO; INR uses the configured rate. */
export function adsMetrics(rows: Any[] | undefined, usdToInr: number) {
  const out = new Map<string, Pick<KeywordIdea, 'volume' | 'cpcInr' | 'cpcUsd' | 'competition'> & { level: string | null; trend: SeedMetrics['trend'] }>();
  for (const r of Array.isArray(rows) ? rows : []) {
    const k = str(r?.keyword, 200);
    if (!k) continue;
    const cpcUsd = numOrNull(r.cpc);
    const months: Any[] = Array.isArray(r.monthly_searches) ? r.monthly_searches : [];
    out.set(clean(k), {
      volume: numOrNull(r.search_volume),
      cpcUsd,
      cpcInr: cpcUsd === null ? null : +(cpcUsd * usdToInr).toFixed(2),
      competition: numOrNull(r.competition_index),
      level: str(r.competition, 20),
      trend: months
        .map((m) => ({ year: numOrNull(m?.year) ?? 0, month: numOrNull(m?.month) ?? 0, volume: numOrNull(m?.search_volume) }))
        .filter((m) => m.year && m.month)
        .sort((a, b) => a.year - b.year || a.month - b.month)
        .slice(-12),
    });
  }
  return out;
}

/** Labs `search_intent/live` items → keyword → main intent label. */
export function intentMap(items: Any[] | undefined) {
  const out = new Map<string, Intent4>();
  const ok = new Set(['informational', 'commercial', 'navigational', 'transactional']);
  for (const it of Array.isArray(items) ? items : []) {
    const k = str(it?.keyword, 200);
    const label = str(it?.keyword_intent?.label, 20);
    if (k && label && ok.has(label)) out.set(clean(k), label as Intent4);
  }
  return out;
}

/** Fallback intent from wording, used only when the intent service did not answer. Marked as `rules` in the data. */
export function ruleIntent(q: string): Intent4 {
  if (/\b(buy|price|order|discount|offer|sale|cheap|emi|coupon|khareed|kitne ka|online)\b/.test(q)) return 'transactional';
  if (/\b(best|top|vs|versus|review|reviews|compare|comparison|better|alternative|under \d)/.test(q)) return 'commercial';
  if (/\b(login|official|website|app|amazon|flipkart|myntra|meesho|nykaa|youtube|near me|contact|customer care)\b/.test(q)) return 'navigational';
  return 'informational';
}

type SerpParts = { paa: KeywordIdea[]; related: KeywordIdea[]; products: Product[] };

function priceFromObj(p: Any | undefined): { price: number | null; currency: string | null; priceText: string | null } {
  if (!p || typeof p !== 'object') return { price: null, currency: null, priceText: null };
  return { price: numOrNull(p.current), currency: str(p.currency, 8), priceText: str(p.displayed_price, 40) };
}

/** One Google or Bing organic results page → People also ask, related searches and product listings. */
export function serpParts(result: Any | undefined, engine: 'google' | 'bing'): SerpParts {
  const items: Any[] = Array.isArray(result?.items) ? result!.items : [];
  const paaSource: SourceId = engine === 'google' ? 'google_paa' : 'bing';
  const paa: KeywordIdea[] = [];
  const related: KeywordIdea[] = [];
  const products: Product[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (it?.type === 'people_also_ask') {
      for (const el of Array.isArray(it.items) ? it.items : []) {
        const q = str(el?.title, 300);
        if (!q || seen.has(clean(q))) continue;
        seen.add(clean(q));
        const ex: Any = (Array.isArray(el.expanded_element) ? el.expanded_element : [])[0] || {};
        paa.push(idea(q, paaSource, 'paa', 'people also ask', {
          detail: { title: str(ex.title, 300) || undefined, url: safeUrl(ex.url) || undefined, snippet: str(ex.description, 600) || undefined },
        }));
      }
    } else if (it?.type === 'related_searches') {
      for (const r of Array.isArray(it.items) ? it.items : []) {
        const q = typeof r === 'string' ? str(r, 200) : str(r?.title, 200);
        if (!q || seen.has(clean(q))) continue;
        seen.add(clean(q));
        related.push(idea(clean(q), engine, 'related', 'related searches'));
      }
    } else if (engine === 'google' && (it?.type === 'popular_products' || it?.type === 'shopping' || it?.type === 'commercial_units')) {
      for (const p of Array.isArray(it.items) ? it.items : []) {
        const title = str(p?.title, 200);
        if (!title) continue;
        const pr = priceFromObj(p.price);
        products.push({
          rank: 0, title, ...pr,
          merchant: str(p.seller, 80) || str(p.source, 80) || str(p.domain, 80),
          imageUrl: safeUrl(p.image_url),
          url: safeUrl(p.url) || safeUrl(p.marketplace_url),
          rating: numOrNull(p.rating?.value),
          reviews: numOrNull(p.rating?.votes_count),
          source: 'google_shopping',
        });
      }
    }
  }
  // Listings with a picture first (popular products), then by the order Google showed them.
  const ranked = products
    .map((p, i) => ({ p, i }))
    .sort((a, b) => Number(!!b.p.imageUrl) - Number(!!a.p.imageUrl) || a.i - b.i)
    .map(({ p }, i) => ({ ...p, rank: i + 1 }));
  return { paa, related, products: ranked };
}

/** Labs `amazon/related_keywords/live` items → Amazon keyword ideas with Amazon's own monthly search estimate. */
export function amazonKeywords(items: Any[] | undefined): KeywordIdea[] {
  const out: KeywordIdea[] = [];
  const seen = new Set<string>();
  const add = (k: string | null, v: number | null) => {
    if (!k) return;
    const c = clean(k);
    if (seen.has(c)) return;
    seen.add(c);
    out.push(idea(c, 'amazon', 'related', 'amazon related', { volume: v, volumeSource: v === null ? null : 'amazon' }));
  };
  for (const it of Array.isArray(items) ? items : []) {
    add(str(it?.keyword_data?.keyword, 200), numOrNull(it?.keyword_data?.keyword_info?.search_volume));
    for (const r of Array.isArray(it?.related_keywords) ? it.related_keywords : []) add(str(r, 200), null);
  }
  return out;
}

/** Merchant `amazon/products/live/advanced` items → product cards. Amazon gives a price range, no seller. */
export function amazonProducts(result: Any | undefined): Product[] {
  const items: Any[] = Array.isArray(result?.items) ? result!.items : [];
  return items
    .filter((p) => p?.type === 'amazon_serp' || p?.type === 'amazon_paid')
    .map((p) => {
      const from = numOrNull(p.price_from);
      return {
        rank: 0,
        title: str(p.title, 200) || '',
        price: from,
        priceText: null,
        currency: str(p.currency, 8),
        merchant: 'Amazon',
        imageUrl: safeUrl(p.image_url),
        url: safeUrl(p.url),
        rating: numOrNull(p.rating?.value),
        reviews: numOrNull(p.rating?.votes_count),
        source: 'amazon' as const,
      };
    })
    .filter((p) => p.title)
    .map((p, i) => ({ ...p, rank: i + 1 }));
}

/** Location text the provider says it used, e.g. "India" or a city name. */
export function appliedLocation(result: Any | undefined, fallback: string | null) {
  const code = numOrNull(result?.location_code);
  if (code === 2356) return 'India';
  return str(result?.location_name, 80) || (code ? `location ${code}` : fallback);
}
