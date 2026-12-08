import { describe, expect, it } from 'vitest';
import { abstractFromInvertedIndex, csvCell, normalizeDoi, safeHttpUrl, stripMarkup, toBibTeX, toRIS, toSourcesCsv } from '@/lib/sources/format';
import type { SourceRecord } from '@/lib/sources/types';

const rec = (over: Partial<SourceRecord> = {}): SourceRecord => ({
  id: 'doi:10.1000/xyz', provider: 'openalex', providerId: 'W1', doi: '10.1000/xyz', title: 'Toys & play: a study {of} India',
  authors: ['Asha Rao', 'Vikram Shah'], authorCount: 3, year: 2022, published: '2022-01-01', venue: 'Journal of Play', publisher: 'Pub',
  type: 'article', language: 'en', abstract: null, access: 'abstract_only', oaStatus: null, openUrl: null, landingUrl: 'https://doi.org/10.1000/xyz',
  license: null, citedBy: 4, retracted: false, updates: [], flags: [], origins: { metadata: 'openalex' }, fetchedAt: '2026-12-08T10:00:00.000Z', ...over,
});

describe('normalizeDoi', () => {
  it('accepts bare, prefixed and link forms', () => {
    expect(normalizeDoi('10.1038/Nature12373')).toBe('10.1038/nature12373');
    expect(normalizeDoi('doi: 10.1038/nature12373')).toBe('10.1038/nature12373');
    expect(normalizeDoi('https://doi.org/10.1016/S0140-6736(97)11096-0')).toBe('10.1016/s0140-6736(97)11096-0');
    expect(normalizeDoi('https://dx.doi.org/10.1000%2Fabc')).toBe('10.1000/abc');
  });
  it('rejects non-DOIs', () => {
    for (const x of ['', 'nature12373', '11.1000/abc', '10.12/abc', 'https://example.com/10.1000/abc', null, undefined]) expect(normalizeDoi(x as string)).toBeNull();
  });
});

describe('abstractFromInvertedIndex', () => {
  it('rebuilds word order', () => {
    expect(abstractFromInvertedIndex({ toys: [1], Indian: [0], sell: [2], well: [3] })).toBe('Indian toys sell well');
  });
  it('returns null for missing or empty input', () => {
    expect(abstractFromInvertedIndex(null)).toBeNull();
    expect(abstractFromInvertedIndex({})).toBeNull();
  });
});

describe('stripMarkup', () => {
  it('removes JATS tags and decodes entities', () => {
    expect(stripMarkup('<jats:title>Abstract</jats:title><jats:p>Prices &amp; demand &lt;rise&gt;</jats:p>')).toBe('Prices & demand <rise>');
  });
});

describe('safeHttpUrl', () => {
  it('only allows http and https', () => {
    expect(safeHttpUrl('https://x.org/a')).toBe('https://x.org/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,hi')).toBeNull();
    expect(safeHttpUrl(42)).toBeNull();
  });
});

describe('csvCell (spreadsheet formula injection)', () => {
  it('neutralises formula prefixes', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell('+91 phone')).toBe("'+91 phone");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
  it('keeps missing values empty, not zero', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(0)).toBe('0');
  });
  it('quotes commas, quotes and newlines; keeps Indic text', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell('खिलौने कहाँ से खरीदें')).toBe('खिलौने कहाँ से खरीदें');
  });
});

describe('reference export', () => {
  it('writes BibTeX with escaped braces, provenance and unique keys', () => {
    const out = toBibTeX([rec(), rec({ id: 'doi:10.1000/b', doi: '10.1000/b' })]);
    expect(out).toContain('@article{rao2022,');
    expect(out).toContain('@article{rao2022a,');
    expect(out).toContain('title = {Toys \\& play: a study \\{of\\} India}');
    expect(out).toContain('author = {Asha Rao and Vikram Shah and others}');
    expect(out).toContain('Record from OpenAlex W1, retrieved 2026-12-08');
  });
  it('marks retracted works in RIS and CSV', () => {
    const r = rec({ retracted: true });
    expect(toRIS([r])).toContain('N1  - Record from OpenAlex W1, retrieved 2026-12-08. RETRACTED');
    expect(toRIS([r])).toMatch(/^TY {2}- JOUR\r\n/);
    expect(toSourcesCsv([r]).split('\r\n')[1]).toContain(',yes,');
  });
  it('writes "unknown" when retraction status was not reported', () => {
    expect(toSourcesCsv([rec({ retracted: null })]).split('\r\n')[1]).toContain(',unknown,');
  });
});
