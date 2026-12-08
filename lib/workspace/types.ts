// Research workspace records shared by the server and the browser. Mirrors supabase/migrations/003_research_workspace.sql.
import type { AccessLevel, SourceRecord } from '../sources/types';

export type Method = 'literature_review' | 'market_research' | 'case_study';
export const METHODS: { id: Method; label: string; hint: string }[] = [
  { id: 'literature_review', label: 'Literature review', hint: 'What published research says about a question.' },
  { id: 'market_research', label: 'Market research', hint: 'What people ask and buy, backed by published evidence.' },
  { id: 'case_study', label: 'Case study', hint: 'One company, place or event, explained with sources.' },
];
export type Role = 'owner' | 'editor' | 'viewer';
export type Screening = 'undecided' | 'included' | 'excluded' | 'deferred';
export type ExcerptFrom = 'abstract' | 'full_text' | 'metadata' | 'none';
export type EvidenceKind = 'quote' | 'paraphrase' | 'computed' | 'observation';
export type Relation = 'supports' | 'contradicts' | 'qualifies' | 'background';

export const RELATION_LABEL: Record<Relation, string> = { supports: 'Supports', contradicts: 'Contradicts', qualifies: 'Qualifies', background: 'Background' };
export const KIND_LABEL: Record<EvidenceKind, string> = { quote: 'Exact quote', paraphrase: 'Paraphrase', computed: 'Computed result', observation: 'My observation' };
export const SCREENING_LABEL: Record<Screening, string> = { undecided: 'Not screened', included: 'Included', excluded: 'Excluded', deferred: 'Decide later' };
export const FROM_LABEL: Record<ExcerptFrom, string> = { abstract: 'from the abstract', full_text: 'from the full text', metadata: 'from the record details', none: 'no excerpt' };

/** Where a research question came from. Suggestions keep what was observed; nothing is filled in. */
export type QuestionOrigin =
  | { kind: 'student' }
  | { kind: 'suggestion'; seed: string; sources: string[]; retrievedAt: string | null; locale: string | null }
  | { kind: 'ai_prompt'; seed: string; model: string; generatedAt: string | null };

export type ProjectSummary = { id: string; title: string; question: string | null; method: Method; role: Role; updated_at: string; created_at: string };
export type Question = { id: string; text: string; origin: QuestionOrigin; created_at: string };
export type SavedSource = {
  id: string; source_key: string; doi: string | null; title: string; year: number | null; access: AccessLevel;
  record: SourceRecord; screening: Screening; screening_reason: string | null; saved_at: string;
};
export type Evidence = {
  id: string; source_id: string; question_id: string | null; claim: string; excerpt: string | null; excerpt_from: ExcerptFrom;
  kind: EvidenceKind; relation: Relation; locator: string | null; review: 'draft' | 'approved'; created_at: string;
};
export type Note = { id: string; body: string; created_at: string };
export type ProjectDetail = {
  project: ProjectSummary;
  questions: Question[];
  sources: SavedSource[];
  evidence: Evidence[];
  notes: Note[];
};

/** Collapse whitespace and unify quotes/dashes so an excerpt copied from the page still matches the stored text. */
export function normForMatch(s: string): string {
  return s.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** True only when the excerpt appears word for word (ignoring spacing and quote style) in the text the student could read. */
export function excerptIsIn(excerpt: string, text: string | null | undefined): boolean {
  if (!text) return false;
  const e = normForMatch(excerpt);
  return e.length >= 12 && normForMatch(text).includes(e);
}
