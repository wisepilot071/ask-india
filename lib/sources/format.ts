// Pure helpers for published sources: identifiers, text clean-up and reference export.
// No network access here, so these run in the browser, on the server and in unit tests.
import type { SourceRecord } from './types';

/** Returns a bare lower-case DOI ("10.1234/abc") from a DOI, doi: prefix or doi.org link, or null when it is not a DOI. */
export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = String(raw).trim();
  try { s = decodeURIComponent(s); } catch { /* keep as typed */ }
  s = s.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').trim();
  if (!/^10\.\d{4,9}\/\S+$/.test(s)) return null;
  return s.toLowerCase();
}

export const doiUrl = (doi: string) => 'https://doi.org/' + doi.split('/').map((p, i) => (i === 0 ? p : encodeURIComponent(p))).join('/');

/** Rebuilds an abstract from OpenAlex's inverted index ({ word: [positions] }). */
export function abstractFromInvertedIndex(idx: Record<string, number[]> | null | undefined): string | null {
  if (!idx || typeof idx !== 'object') return null;
  const words: string[] = [];
  for (const [w, positions] of Object.entries(idx)) {
    if (!Array.isArray(positions)) continue;
    for (const p of positions) if (Number.isInteger(p) && p >= 0 && p < 20000) words[p] = w;
  }
  const text = words.filter((w) => w !== undefined).join(' ').replace(/\s+/g, ' ').trim();
  return text || null;
}

/** Strips JATS/HTML markup from a Crossref abstract and decodes the common entities. */
export function stripMarkup(s: string | null | undefined): string | null {
  if (!s) return null;
  const text = String(s)
    .replace(/<jats:title>[^<]*<\/jats:title>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
  return text || null;
}

/** Only http(s) links are shown or followed. */
export function safeHttpUrl(u: unknown): string | null {
  if (typeof u !== 'string') return null;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.toString() : null;
  } catch { return null; }
}

/**
 * Makes a value safe for a CSV cell opened in a spreadsheet: quotes it, and prefixes values that a
 * spreadsheet would treat as a formula (=, +, -, @, tab, carriage return) with an apostrophe.
 */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

// ---------- Reference export (field mapping only; formatted citation styles come later through CSL) ----------

const bibType = (t: string | null) => {
  switch (t) {
    case 'book': return 'book';
    case 'book-chapter': return 'incollection';
    case 'dissertation': return 'phdthesis';
    case 'report': return 'techreport';
    case 'dataset': return 'misc';
    case 'preprint': return 'misc';
    default: return 'article';
  }
};
const risType = (t: string | null) => {
  switch (t) {
    case 'book': return 'BOOK';
    case 'book-chapter': return 'CHAP';
    case 'dissertation': return 'THES';
    case 'report': return 'RPRT';
    case 'dataset': return 'DATA';
    default: return 'JOUR';
  }
};

const bibEsc = (s: string) => s.replace(/\\/g, '\\textbackslash{}').replace(/([{}&%$#_])/g, '\\$1').replace(/[\r\n]+/g, ' ');

/** "Family" part of a display name, for keys and RIS. */
function familyName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0] || 'anon';
}

export function citeKey(r: SourceRecord, used: Set<string> = new Set()) {
  const base = (familyName(r.authors[0] || 'anon').normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() || 'anon') + (r.year ?? 'nd');
  let key = base, n = 0;
  while (used.has(key)) key = base + String.fromCharCode(97 + n++);
  used.add(key);
  return key;
}

export function toBibTeX(records: SourceRecord[]): string {
  const used = new Set<string>();
  return records.map((r) => {
    const f: [string, string | null][] = [
      ['title', r.title],
      ['author', r.authors.length ? r.authors.join(' and ') + (r.authorCount > r.authors.length ? ' and others' : '') : null],
      ['year', r.year != null ? String(r.year) : null],
      [r.type === 'book-chapter' ? 'booktitle' : 'journal', r.venue],
      ['publisher', r.publisher],
      ['doi', r.doi],
      ['url', r.openUrl || r.landingUrl],
      ['note', [r.retracted ? 'RETRACTED' : null, `Record from ${r.provider === 'openalex' ? 'OpenAlex' : 'Crossref'} ${r.providerId}, retrieved ${r.fetchedAt.slice(0, 10)}`].filter(Boolean).join('. ')],
    ];
    const body = f.filter(([, v]) => v).map(([k, v]) => `  ${k} = {${bibEsc(String(v))}}`).join(',\n');
    return `@${bibType(r.type)}{${citeKey(r, used)},\n${body}\n}`;
  }).join('\n\n') + '\n';
}

export function toRIS(records: SourceRecord[]): string {
  const line = (tag: string, v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? '' : `${tag}  - ${String(v).replace(/[\r\n]+/g, ' ')}\r\n`);
  return records.map((r) => [
    line('TY', risType(r.type)),
    line('TI', r.title),
    ...r.authors.map((a) => line('AU', a)),
    line('PY', r.year),
    line('T2', r.venue),
    line('PB', r.publisher),
    line('DO', r.doi),
    line('UR', r.openUrl || r.landingUrl),
    line('LA', r.language),
    line('N1', `Record from ${r.provider === 'openalex' ? 'OpenAlex' : 'Crossref'} ${r.providerId}, retrieved ${r.fetchedAt.slice(0, 10)}${r.retracted ? '. RETRACTED' : ''}`),
    'ER  - \r\n',
  ].join('')).join('\r\n');
}

export function toSourcesCsv(records: SourceRecord[]): string {
  const head = ['Title', 'Authors', 'Year', 'Venue', 'Publisher', 'Type', 'DOI', 'Access', 'Open copy URL', 'Landing URL', 'Retracted', 'Cited by (provider count)', 'Provider', 'Provider ID', 'Retrieved at'];
  const rows = records.map((r) => [
    r.title, r.authors.join('; ') + (r.authorCount > r.authors.length ? `; +${r.authorCount - r.authors.length} more` : ''), r.year, r.venue, r.publisher, r.type, r.doi,
    r.access, r.openUrl, r.landingUrl, r.retracted === null ? 'unknown' : r.retracted ? 'yes' : 'no', r.citedBy, r.provider, r.providerId, r.fetchedAt,
  ]);
  return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
