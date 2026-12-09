// Brief export. Pure functions, so the same text is produced in the browser and in tests.
import { doiUrl } from '../sources/format';
import type { SourceRecord } from '../sources/types';
import { FROM_LABEL, KIND_LABEL, METHODS, RELATION_LABEL, SCREENING_LABEL, type ProjectDetail, type QuestionOrigin, type SavedSource } from './types';

const ACCESS_LABEL: Record<SourceRecord['access'], string> = {
  open_copy_listed: 'open copy listed by the index (not opened by Ask India)',
  abstract_only: 'abstract only',
  metadata_only: 'record details only (no abstract)',
};

function initials(given: string): string {
  return given.split(/[\s-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + '.').join(' ');
}

/** "Ramesh Kumar Sharma" -> "Sharma, R. K." Names already in "Family, Given" form are kept in that order. */
export function apaName(full: string): string {
  const s = full.trim();
  if (!s) return '';
  if (s.includes(',')) { const [fam, giv] = s.split(',', 2); return `${fam.trim()}, ${initials(giv.trim())}`.trim(); }
  const parts = s.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const fam = parts.pop()!;
  return `${fam}, ${initials(parts.join(' '))}`;
}

/**
 * A reference in APA 7 shape, built only from fields the index returned. Missing parts are left out, never guessed.
 * This is a basic formatter, not a full Citation Style Language engine; check edge cases (editors, chapters) by hand.
 */
export function apaReference(r: SourceRecord): string {
  const names = r.authors.map(apaName).filter(Boolean);
  let authors = '';
  if (names.length === 1) authors = names[0];
  else if (names.length > 1 && names.length <= 20) authors = names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
  else if (names.length > 20) authors = names.slice(0, 19).join(', ') + ', … ' + names[names.length - 1];
  if (r.authorCount > names.length && names.length > 0 && names.length < 20) authors += ', et al.';
  const year = r.year ? `(${r.year})` : '(n.d.)';
  const title = r.title.replace(/\.$/, '');
  const venue = r.venue ? ` *${r.venue}*.` : r.publisher ? ` ${r.publisher}.` : '';
  const link = r.doi ? ` ${doiUrl(r.doi)}` : r.landingUrl ? ` ${r.landingUrl}` : '';
  const lead = authors ? `${authors} ${year}. ${title}.` : `${title}. ${year}.`;
  return (lead + venue + link).replace(/\s+/g, ' ').trim();
}

function originText(o: QuestionOrigin): string {
  if (o.kind === 'suggestion') return `autocomplete suggestion for "${o.seed}" from ${o.sources.join(', ') || 'unknown source'}${o.retrievedAt ? `, retrieved ${o.retrievedAt.slice(0, 10)}` : ''}${o.locale ? `, ${o.locale}` : ''}`;
  if (o.kind === 'ai_prompt') return `AI-generated prompt (${o.model}) for "${o.seed}"`;
  return 'written by the student';
}

const md = (s: string) => s.replace(/([\\`*_[\]#|])/g, '\\$1');

export function briefMarkdown(d: ProjectDetail, exportedAt = new Date()): string {
  const { project: p } = d;
  const byId = new Map(d.sources.map((s) => [s.id, s]));
  const used = d.sources.filter((s) => s.screening !== 'excluded');
  const method = METHODS.find((m) => m.id === p.method)?.label ?? p.method;
  const L: string[] = [];
  L.push(`# ${md(p.title)}`, '');
  L.push(`*Ask India research brief · ${method} · exported ${exportedAt.toISOString().slice(0, 10)}*`, '');
  L.push('## Research question', '', p.question ? md(p.question) : '_Not written yet._', '');
  if (d.questions.length) {
    L.push('## Questions explored', '');
    d.questions.forEach((q) => L.push(`- ${md(q.text)} — ${originText(q.origin)}`));
    L.push('');
  }
  L.push('## Findings', '');
  if (!d.evidence.length) L.push('_No evidence saved yet._', '');
  for (const rel of ['supports', 'contradicts', 'qualifies', 'background'] as const) {
    const items = d.evidence.filter((e) => e.relation === rel);
    if (!items.length) continue;
    L.push(`### ${RELATION_LABEL[rel]}`, '');
    for (const e of items) {
      const s = byId.get(e.source_id);
      const cite = s ? inText(s) : 'unknown source';
      L.push(`- ${md(e.claim)} (${cite})${e.review === 'approved' ? '' : ' — *draft, not yet approved*'}`);
      if (e.excerpt) L.push(`  > "${md(e.excerpt)}" — ${KIND_LABEL[e.kind].toLowerCase()} ${FROM_LABEL[e.excerpt_from]}${e.locator ? `, ${md(e.locator)}` : ''}`);
      else L.push(`  > ${KIND_LABEL[e.kind]}; no excerpt was checked.`);
    }
    L.push('');
  }
  if (d.notes.length) {
    L.push('## Notes', '');
    d.notes.forEach((n) => L.push(`- ${md(n.body)}`));
    L.push('');
  }
  L.push('## Method', '');
  L.push(`- Sources were found in OpenAlex and Crossref and saved on the dates shown. ${d.sources.length} saved, ${used.length} kept after screening.`);
  const excluded = d.sources.filter((s) => s.screening === 'excluded');
  excluded.forEach((s) => L.push(`- Excluded: ${md(s.title)} — ${md(s.screening_reason || 'no reason given')}`));
  L.push('- Excerpts marked "from the abstract" were checked word for word against the abstract the index returned. Ask India did not read full texts.');
  L.push('- Search suggestions show what people type, not how many people search. They are not evidence of demand.', '');
  L.push('## Limitations', '');
  const thin = used.filter((s) => s.access === 'metadata_only').length;
  L.push(`- ${used.filter((s) => s.access !== 'open_copy_listed').length} of ${used.length} kept sources were read only as an abstract or record details${thin ? `; ${thin} had no abstract at all` : ''}.`);
  const retracted = used.filter((s) => s.record.retracted || s.record.updates?.some((u) => /retract/i.test(u.type)));
  if (retracted.length) L.push(`- ${retracted.length} kept source(s) carry a retraction notice: ${retracted.map((s) => md(s.title)).join('; ')}.`);
  L.push('');
  L.push('## References', '');
  if (!used.length) L.push('_No sources kept._');
  [...used].sort((a, b) => apaReference(a.record).localeCompare(apaReference(b.record))).forEach((s) => {
    L.push(`- ${apaReference(s.record)} [${ACCESS_LABEL[s.access]}; ${SCREENING_LABEL[s.screening].toLowerCase()}; record from ${s.record.provider}, retrieved ${s.record.fetchedAt.slice(0, 10)}]`);
  });
  L.push('', '---', '*AI was not used to write this brief. The student is responsible for checking every reference.*', '');
  return L.join('\n');
}

export function inText(s: SavedSource): string {
  const a = s.record.authors;
  const fam = (n: string) => (n.includes(',') ? n.split(',')[0].trim() : n.trim().split(/\s+/).pop() || n);
  const who = !a.length ? s.title.split(/\s+/).slice(0, 4).join(' ') : a.length === 1 ? fam(a[0]) : a.length === 2 ? `${fam(a[0])} & ${fam(a[1])}` : `${fam(a[0])} et al.`;
  return `${who}, ${s.year ?? 'n.d.'}`;
}
