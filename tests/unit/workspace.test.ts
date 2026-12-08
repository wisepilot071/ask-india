import { describe, expect, it } from 'vitest';
import { excerptIsIn } from '@/lib/workspace/types';
import { apaName, apaReference, briefMarkdown, inText } from '@/lib/workspace/export';
import { parseAmazon } from '@/lib/report/map';
import { editionForLang } from '@/lib/wikipedia-types';
import type { SourceRecord } from '@/lib/sources/types';
import type { ProjectDetail, SavedSource } from '@/lib/workspace/types';

// A hand-written record shaped like what OpenAlex returns. Test fixture only.
const rec: SourceRecord = {
  id: 'doi:10.1000/test.1', provider: 'openalex', providerId: 'W1', doi: '10.1000/test.1',
  title: 'Toy type and parent–child language', authors: ['Anna V. Sosa', 'Ravi Kumar'], authorCount: 2, year: 2016,
  published: '2016-02-01', venue: 'Journal of Testing', publisher: null, type: 'article', language: 'en',
  abstract: 'Play with electronic toys was associated with  fewer adult words than play with books.',
  access: 'abstract_only', oaStatus: null, openUrl: null, landingUrl: null, license: null, citedBy: 3, retracted: false,
  updates: [], flags: [], origins: { metadata: 'openalex', abstract: 'openalex' }, fetchedAt: '2026-12-08T09:00:00.000Z',
};
const saved: SavedSource = { id: 's1', source_key: rec.id, doi: rec.doi, title: rec.title, year: 2016, access: 'abstract_only', record: rec, screening: 'included', screening_reason: null, saved_at: '2026-12-08T09:00:00.000Z' };

describe('excerpt checking', () => {
  it('accepts text that appears word for word, ignoring spacing, case and quote style', () => {
    expect(excerptIsIn('electronic toys was associated with fewer adult words', rec.abstract)).toBe(true);
    expect(excerptIsIn('ELECTRONIC TOYS   was associated', rec.abstract)).toBe(true);
  });
  it('rejects altered, too-short or abstract-less excerpts', () => {
    expect(excerptIsIn('electronic toys improved adult words', rec.abstract)).toBe(false);
    expect(excerptIsIn('toys', rec.abstract)).toBe(false);
    expect(excerptIsIn('electronic toys was associated', null)).toBe(false);
  });
});

describe('references', () => {
  it('formats names and an APA-shaped reference from returned fields only', () => {
    expect(apaName('Anna V. Sosa')).toBe('Sosa, A. V.');
    expect(apaName('Kumar, Ravi')).toBe('Kumar, R.');
    expect(apaReference(rec)).toBe('Sosa, A. V., & Kumar, R. (2016). Toy type and parent–child language. *Journal of Testing*. https://doi.org/10.1000/test.1');
    expect(apaReference({ ...rec, authors: [], authorCount: 0, year: null, venue: null, doi: null })).toBe('Toy type and parent–child language. (n.d.).');
    expect(inText(saved)).toBe('Sosa & Kumar, 2016');
  });
});

describe('brief export', () => {
  const d: ProjectDetail = {
    project: { id: 'p', title: 'Toys study', question: 'Do electronic toys improve preschool learning?', method: 'literature_review', role: 'owner', updated_at: '', created_at: '' },
    questions: [{ id: 'q1', text: 'toys for 3 year olds', origin: { kind: 'suggestion', seed: 'toys', sources: ['google'], retrievedAt: '2026-12-08T08:00:00.000Z', locale: 'India' }, created_at: '' }],
    sources: [saved, { ...saved, id: 's2', source_key: 'doi:x', title: 'Unrelated adult study', screening: 'excluded', screening_reason: 'adults, not preschoolers' }],
    evidence: [{ id: 'e1', source_id: 's1', question_id: null, claim: 'Electronic toys reduced adult talk.', excerpt: 'electronic toys was associated with fewer adult words', excerpt_from: 'abstract', kind: 'quote', relation: 'contradicts', locator: 'Abstract', review: 'approved', created_at: '' }],
    notes: [],
  };
  const md = briefMarkdown(d, new Date('2026-12-08T10:00:00Z'));
  it('keeps provenance, screening and limits in the text', () => {
    expect(md).toContain('# Toys study');
    expect(md).toContain('autocomplete suggestion for "toys" from google, retrieved 2026-12-08, India');
    expect(md).toContain('### Contradicts');
    expect(md).toContain('exact quote from the abstract, Abstract');
    expect(md).toContain('Excluded: Unrelated adult study — adults, not preschoolers');
    expect(md).toContain('not how many people search');
    // Excluded sources are not in the reference list.
    expect(md.split('## References')[1]).not.toContain('Unrelated adult study');
  });
});

describe('Amazon India parser and Wikipedia editions', () => {
  it('reads Amazon completion values and ignores junk', () => {
    expect(parseAmazon({ suggestions: [{ value: 'Toys For Kids' }, { value: 5 }, {}] })).toEqual(['toys for kids']);
    expect(parseAmazon({ error: 'x' })).toEqual([]);
  });
  it('maps report languages to Wikipedia editions', () => {
    expect(editionForLang('Hindi')).toBe('hi');
    expect(editionForLang('English + Hinglish')).toBe('en');
  });
});
