// Mapper tests. Fixtures follow the field names in the DataForSEO v3 docs (read 8 Dec 2026); they are
// shaped like the documented examples, not captured live responses.
import { describe, expect, it } from 'vitest';
import { adsMetrics, amazonKeywords, amazonProducts, autocompleteSuggestions, intentMap, ruleIntent, safeUrl, serpParts } from '@/lib/report/map';
import { countMentions } from '@/lib/report/ai-response';
import { parseReportQuery, reportHref } from '@/lib/report/query';

describe('autocomplete', () => {
  it('reads suggestions and normalises spacing and case', () => {
    expect(autocompleteSuggestions({ items: [{ type: 'autocomplete', suggestion: 'Toys  For Kids' }, { suggestion: '' }, {}] })).toEqual(['toys for kids']);
    expect(autocompleteSuggestions(undefined)).toEqual([]);
  });
});

describe('google ads metrics', () => {
  it('keeps missing values as null and converts USD CPC to rupees', () => {
    const m = adsMetrics([
      { keyword: 'toys', search_volume: 201000, cpc: 0.25, competition: 'HIGH', competition_index: 100, monthly_searches: [{ year: 2026, month: 10, search_volume: 200000 }, { year: 2026, month: 9, search_volume: 180000 }] },
      { keyword: 'toys kya hai', search_volume: null, cpc: null, competition: null, competition_index: null, monthly_searches: null },
    ], 88);
    expect(m.get('toys')).toMatchObject({ volume: 201000, cpcUsd: 0.25, cpcInr: 22, competition: 100, level: 'HIGH' });
    expect(m.get('toys')!.trend.map((t) => t.month)).toEqual([9, 10]);
    expect(m.get('toys kya hai')).toMatchObject({ volume: null, cpcInr: null, cpcUsd: null, competition: null });
  });
});

describe('intent', () => {
  it('uses the provider label and rejects unknown labels', () => {
    const m = intentMap([{ keyword: 'Buy Toys', keyword_intent: { label: 'transactional', probability: 0.9 } }, { keyword: 'x', keyword_intent: { label: 'local' } }]);
    expect(m.get('buy toys')).toBe('transactional');
    expect(m.has('x')).toBe(false);
  });
  it('falls back to wording rules', () => {
    expect(ruleIntent('buy toys online')).toBe('transactional');
    expect(ruleIntent('best toys for 5 year old')).toBe('commercial');
    expect(ruleIntent('toys flipkart')).toBe('navigational');
    expect(ruleIntent('why are toys important')).toBe('informational');
  });
});

const SERP = {
  location_code: 2356,
  items: [
    { type: 'organic', title: 'x' },
    {
      type: 'people_also_ask', items: [
        { type: 'people_also_ask_element', title: 'Which toys are best for a 2 year old?', expanded_element: [{ type: 'people_also_ask_expanded_element', title: 'Guide', url: 'https://example.in/guide', description: 'Blocks and stacking toys.' }] },
        { type: 'people_also_ask_element', title: 'Which toys are best for a 2 year old?' },
        { type: 'people_also_ask_element', title: 'Are wooden toys safe?', expanded_element: [{ type: 'people_also_ask_ai_overview_expanded_element', items: [] }] },
      ],
    },
    { type: 'related_searches', items: ['Toys for girls', 'toys for boys'] },
    { type: 'shopping', items: [{ type: 'shopping_element', title: 'No-image set', source: 'Shop A', url: 'https://a.example/1', price: { current: 499, currency: 'INR' } }] },
    {
      type: 'popular_products', items: [
        { type: 'popular_products_element', title: 'Stacking rings', seller: 'Store B', url: 'https://b.example/2', image_url: 'https://img.example/2.jpg', price: { current: 299, currency: 'INR', displayed_price: '₹299' }, rating: { value: 4.4, votes_count: 1200 } },
        { type: 'popular_products_element', title: 'Bad link', url: 'javascript:alert(1)', image_url: 'data:x' },
      ],
    },
  ],
};

describe('organic results page', () => {
  it('extracts People also ask with the answer link, related searches and products', () => {
    const p = serpParts(SERP, 'google');
    expect(p.paa.map((x) => x.text)).toEqual(['Which toys are best for a 2 year old?', 'Are wooden toys safe?']);
    expect(p.paa[0]).toMatchObject({ source: 'google_paa', group: 'paa', detail: { url: 'https://example.in/guide', snippet: 'Blocks and stacking toys.' } });
    expect(p.paa[0].volume).toBeNull();
    expect(p.related.map((x) => x.text)).toEqual(['toys for girls', 'toys for boys']);
    // Listings with a picture come first; ranks are renumbered; unsafe links are dropped.
    expect(p.products.map((x) => [x.rank, x.title, !!x.imageUrl])).toEqual([[1, 'Stacking rings', true], [2, 'No-image set', false], [3, 'Bad link', false]]);
    expect(p.products[0]).toMatchObject({ price: 299, currency: 'INR', priceText: '₹299', merchant: 'Store B', rating: 4.4, reviews: 1200 });
    expect(p.products[2].url).toBeNull();
  });
  it('never reads products from a Bing page', () => {
    expect(serpParts(SERP, 'bing').products).toEqual([]);
    expect(serpParts(SERP, 'bing').paa[0].source).toBe('bing');
  });
});

describe('amazon', () => {
  it('maps related keywords with Amazon volume only where given', () => {
    const k = amazonKeywords([{ keyword_data: { keyword: 'toys', keyword_info: { search_volume: 5000 } }, related_keywords: ['toys for kids', 'TOYS'] }]);
    expect(k.map((x) => [x.text, x.volume, x.volumeSource])).toEqual([['toys', 5000, 'amazon'], ['toys for kids', null, null]]);
  });
  it('maps product listings', () => {
    const p = amazonProducts({ items: [{ type: 'amazon_serp', title: 'Blocks', url: 'https://www.amazon.in/dp/X', image_url: 'https://m.media-amazon.com/x.jpg', price_from: 349, currency: 'INR', rating: { value: 4.2, votes_count: 88 } }, { type: 'related_searches', items: [] }] });
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ rank: 1, title: 'Blocks', price: 349, merchant: 'Amazon', source: 'amazon' });
  });
});

describe('urls and brand checks', () => {
  it('allows only http(s) links', () => {
    expect(safeUrl('https://x.in/a')).toBe('https://x.in/a');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('not a url')).toBeNull();
  });
  it('counts whole-word brand mentions, so invented brands are dropped', () => {
    const a = 'Funskool and Smartivity are popular. Funskool sells board games; LEGO is pricier. Legoland is a park.';
    expect(countMentions(a, 'Funskool')).toBe(2);
    expect(countMentions(a, 'lego')).toBe(1);
    expect(countMentions(a, 'Hamleys')).toBe(0);
    expect(countMentions(a, 'a')).toBe(0);
  });
});

describe('report query', () => {
  it('cleans input and keeps only known places and languages', () => {
    expect(parseReportQuery(new URLSearchParams({ q: '  Toys!! ', region: 'Mars', lang: 'Hindi' }))).toEqual({ q: 'toys', region: 'All India', lang: 'Hindi' });
    expect(parseReportQuery({ q: 'x' })).toBeNull();
    expect(reportHref({ q: 'cloud kitchen', region: 'Pune', lang: 'English + Hinglish' })).toBe('/report?q=cloud+kitchen&region=Pune');
  });
});
