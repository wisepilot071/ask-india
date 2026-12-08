import { describe, expect, it } from 'vitest';
import { mapCrossrefWork, mapOpenAlexWork } from '@/lib/sources/providers';
import oa from '../fixtures/openalex-work.json';
import cr from '../fixtures/crossref-retracted.json';

const T = '2026-12-08T10:00:00.000Z';

describe('mapOpenAlexWork', () => {
  it('maps access, abstract, retraction and provenance', () => {
    const r = mapOpenAlexWork(oa, T);
    expect(r.id).toBe('doi:10.53730/ijhs.v6ns1.5501');
    expect(r.providerId).toBe('W4226178371');
    expect(r.access).toBe('open_copy_listed');
    expect(r.openUrl).toMatch(/^https:\/\//);
    expect(r.abstract).toBe('This study examines toy sellers in Delhi NCR');
    expect(r.retracted).toBe(false);
    expect(r.authors).toEqual(['A. Kumar']);
    expect(r.origins.access).toBe('openalex');
  });
  it('does not claim an open copy without a safe URL, and keeps unknown retraction as null', () => {
    const r = mapOpenAlexWork({ ...oa, open_access: { is_oa: true, oa_url: 'javascript:alert(1)' }, best_oa_location: null, is_retracted: undefined }, T);
    expect(r.access).toBe('abstract_only');
    expect(r.openUrl).toBeNull();
    expect(r.retracted).toBeNull();
  });
  it('flags a suspected hijacked journal', () => {
    const r = mapOpenAlexWork({ ...oa, primary_location: { ...oa.primary_location, source: { ...oa.primary_location.source, is_suspected_hijacked: true } } }, T);
    expect(r.flags).toContain('OpenAlex flags this journal as possibly hijacked');
  });
});

describe('mapCrossrefWork', () => {
  it('detects a retraction notice and keeps the notice details', () => {
    const r = mapCrossrefWork(cr, T);
    expect(r.retracted).toBe(true);
    expect(r.updates.map((u) => u.type)).toEqual(['correction', 'retraction']);
    expect(r.updates[1]).toMatchObject({ doi: '10.1016/s0140-6736(10)60175-4', date: '2010-02-06', source: 'retraction-watch' });
    expect(r.year).toBe(1998);
    expect(r.access).toBe('metadata_only');
  });
  it('leaves retraction unknown (null) when Crossref lists no notice', () => {
    expect(mapCrossrefWork({ ...cr, 'updated-by': [] }, T).retracted).toBeNull();
  });
});
