// Tests for the report's pure helpers. Fixtures match what the free suggestion services returned when tested on
// 8 Dec 2026 (OpenSearch arrays from Google/YouTube/Shopping/Bing; phrase objects from DuckDuckGo).
import { describe, expect, it } from 'vitest';
import { clean, idea, keepRelevant, parseDuckDuckGo, parseOpenSearch, ruleIntent, safeUrl } from '@/lib/report/map';
import { countMentions } from '@/lib/report/ai-response';
import { parseReportQuery, reportHref } from '@/lib/report/query';

describe('suggestion parsers', () => {
  it('reads the OpenSearch format used by Google, YouTube, Shopping and Bing', () => {
    expect(parseOpenSearch(['toys', ['Toys For Kids', 'toys  shop near me', '', 5]])).toEqual(['toys for kids', 'toys shop near me']);
    expect(parseOpenSearch({ error: 'x' })).toEqual([]);
    expect(parseOpenSearch(null)).toEqual([]);
  });
  it('reads DuckDuckGo phrases', () => {
    expect(parseDuckDuckGo([{ phrase: 'Toys 1992' }, { phrase: '' }, { other: 1 }, 'x'])).toEqual(['toys 1992']);
    expect(parseDuckDuckGo({})).toEqual([]);
  });
  it('keeps Indic text intact', () => {
    expect(parseOpenSearch(['खिलौने', ['खिलौने  वाला']])).toEqual(['खिलौने वाला']);
  });
});

describe('relevance filter', () => {
  it('drops the topic itself, repeats across lists and off-topic suggestions', () => {
    const seen = new Set<string>();
    const out = keepRelevant([['toys', 'toys for kids', 'lego'], ['toys for kids', 'toys under 500']], 'Toys', seen);
    expect(out).toEqual([['toys for kids'], ['toys under 500']]);
  });
  it('caps each list', () => {
    const list = Array.from({ length: 20 }, (_, i) => `toys ${i}`);
    expect(keepRelevant([list], 'toys', new Set(), 8)[0]).toHaveLength(8);
  });
});

describe('ideas and intent', () => {
  it('builds an idea with a source and a wording-based intent', () => {
    expect(idea('buy toys online', 'google_shopping', 'related', 'related')).toEqual({ id: 'google_shopping:buy toys online', text: 'buy toys online', source: 'google_shopping', group: 'related', modifier: 'related', intent: 'transactional' });
  });
  it('labels intent from wording', () => {
    expect(ruleIntent('buy toys online')).toBe('transactional');
    expect(ruleIntent('best toys for 5 year old')).toBe('commercial');
    expect(ruleIntent('toys flipkart')).toBe('navigational');
    expect(ruleIntent('why are toys important')).toBe('informational');
  });
  it('normalises text', () => {
    expect(clean('  Toys   FOR Kids ')).toBe('toys for kids');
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
