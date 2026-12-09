import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { SourceProviderError, fetchOpenAlexWork, lookupDoi } from '@/lib/sources/providers';
import type { SourceRecord } from '@/lib/sources/types';
import { isUuid, roleIn, session, text } from '@/lib/workspace/server';
import { excerptIsIn, type EvidenceKind, type QuestionOrigin, type Relation, type Screening } from '@/lib/workspace/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

type Ctx = { params: Promise<{ id: string }> };
const TABLE = { question: 'research_questions', source: 'research_sources', evidence: 'research_evidence', note: 'research_notes' } as const;
type ItemType = keyof typeof TABLE;
const KINDS: EvidenceKind[] = ['quote', 'paraphrase', 'computed', 'observation'];
const RELATIONS: Relation[] = ['supports', 'contradicts', 'qualifies', 'background'];
const SCREENINGS: Screening[] = ['undecided', 'included', 'excluded', 'deferred'];

function origin(v: unknown): QuestionOrigin {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string').map((s) => s.slice(0, 40)).slice(0, 12) : []);
  const iso = (x: unknown) => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? new Date(x).toISOString() : null);
  if (o.kind === 'suggestion') return { kind: 'suggestion', seed: text(o.seed, 60) || '', sources: strs(o.sources), retrievedAt: iso(o.retrievedAt), locale: text(o.locale, 80) };
  if (o.kind === 'ai_prompt') return { kind: 'ai_prompt', seed: text(o.seed, 60) || '', model: text(o.model, 40) || 'unknown', generatedAt: iso(o.generatedAt) };
  return { kind: 'student' };
}

/** The record is fetched again on the server, so what is stored (and later checked against) comes from the index, not the browser. */
async function fetchRecord(key: string): Promise<SourceRecord> {
  if (key.startsWith('doi:')) return (await lookupDoi(key.slice(4))).record;
  if (key.startsWith('openalex:')) return fetchOpenAlexWork(key.slice(9));
  throw new SourceProviderError('Unknown source id.', 'bad_request', 'openalex');
}

/** POST /api/workspace/:id/items { type: question | source | evidence | note, ... } */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: 'Project not found.' }, 404);
  const s = await session();
  if ('error' in s) return s.error;
  if (!allowBurst(req, 'ws-item', 120, 10 * 60_000)) return json({ error: 'Too many changes in a few minutes. Wait a moment.' }, 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const role = await roleIn(s.sb, s.uid, id);
  if (!role) return json({ error: 'This project does not exist, or you do not have access to it.' }, 404);
  if (role === 'viewer') return json({ error: 'You can view this project but not add to it.' }, 403);

  const type = b.type as ItemType;
  if (type === 'question') {
    const t = text(b.text, 400);
    if (!t) return json({ error: 'Write the question first.' }, 400);
    const { data, error } = await s.sb.from(TABLE.question).insert({ project_id: id, text: t, origin: origin(b.origin), created_by: s.uid }).select('id').single();
    if (error) return json({ error: 'Could not save the question.' }, 500);
    return json({ id: data.id }, 201);
  }

  if (type === 'note') {
    const t = text(b.body, 5000);
    if (!t) return json({ error: 'The note is empty.' }, 400);
    const { data, error } = await s.sb.from(TABLE.note).insert({ project_id: id, body: t, created_by: s.uid }).select('id').single();
    if (error) return json({ error: 'Could not save the note.' }, 500);
    return json({ id: data.id }, 201);
  }

  if (type === 'source') {
    const key = text(b.sourceKey, 320);
    if (!key) return json({ error: 'Which source?' }, 400);
    let record: SourceRecord;
    try { record = await fetchRecord(key); } catch (e) {
      const msg = e instanceof SourceProviderError ? e.message : 'The source index is not responding.';
      return json({ error: `Could not fetch this source to save it: ${msg}` }, 502);
    }
    const row = { project_id: id, source_key: record.id, doi: record.doi, title: record.title.slice(0, 500), year: record.year, access: record.access, record, saved_by: s.uid };
    const { data, error } = await s.sb.from(TABLE.source).upsert(row, { onConflict: 'project_id,source_key', ignoreDuplicates: true }).select('id');
    if (error) return json({ error: 'Could not save the source.' }, 500);
    if (!data?.length) {
      const { data: ex } = await s.sb.from(TABLE.source).select('id').eq('project_id', id).eq('source_key', record.id).maybeSingle();
      return json({ id: ex?.id, already: true });
    }
    return json({ id: data[0].id }, 201);
  }

  if (type === 'evidence') {
    if (!isUuid(b.sourceId)) return json({ error: 'Pick the source this evidence comes from.' }, 400);
    const claim = text(b.claim, 600);
    if (!claim) return json({ error: 'Write the point this evidence backs up.' }, 400);
    const kind: EvidenceKind = KINDS.includes(b.kind as EvidenceKind) ? (b.kind as EvidenceKind) : 'quote';
    const relation: Relation = RELATIONS.includes(b.relation as Relation) ? (b.relation as Relation) : 'supports';
    const excerpt = text(b.excerpt, 2000);
    const { data: src } = await s.sb.from(TABLE.source).select('id, record').eq('id', b.sourceId).eq('project_id', id).maybeSingle();
    if (!src) return json({ error: 'That source is not saved in this project.' }, 400);
    const abstract = (src.record as SourceRecord | null)?.abstract ?? null;
    let from: 'abstract' | 'none' = 'none';
    if (excerpt) {
      if (!excerptIsIn(excerpt, abstract)) {
        return json({ error: abstract
          ? 'That text is not in the abstract Ask India has for this source. Copy it exactly (at least a few words), or leave the excerpt empty and save your point as a paraphrase.'
          : 'Ask India only has the record details for this source, not its abstract or full text, so an excerpt cannot be checked. Save your point without an excerpt, or open the paper and note what you read.', kind: 'excerpt_not_found' }, 422);
      }
      from = 'abstract';
    } else if (kind === 'quote') {
      return json({ error: 'An exact quote needs the quoted text.' }, 400);
    }
    const questionId = isUuid(b.questionId) ? b.questionId : null;
    const { data, error } = await s.sb.from(TABLE.evidence).insert({
      project_id: id, source_id: src.id, question_id: questionId, claim, excerpt, excerpt_from: from, kind, relation,
      locator: from === 'abstract' ? 'Abstract' : text(b.locator, 120), created_by: s.uid,
    }).select('id').single();
    if (error) return json({ error: 'Could not save the evidence.' }, 500);
    return json({ id: data.id, excerptFrom: from }, 201);
  }

  return json({ error: 'Unknown item type.' }, 400);
}

/** PATCH { type: 'source', itemId, screening, reason? } or { type: 'evidence', itemId, review } */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: 'Project not found.' }, 404);
  const s = await session();
  if ('error' in s) return s.error;
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  if (!isUuid(b.itemId)) return json({ error: 'Which item?' }, 400);
  let q;
  if (b.type === 'source') {
    if (!SCREENINGS.includes(b.screening as Screening)) return json({ error: 'Unknown screening decision.' }, 400);
    const reason = text(b.reason, 400);
    if (b.screening === 'excluded' && !reason) return json({ error: 'Say why you are excluding this source.' }, 400);
    q = s.sb.from(TABLE.source).update({ screening: b.screening, screening_reason: b.screening === 'undecided' ? null : reason });
  } else if (b.type === 'evidence') {
    if (b.review !== 'draft' && b.review !== 'approved') return json({ error: 'Unknown review state.' }, 400);
    q = s.sb.from(TABLE.evidence).update({ review: b.review });
  } else return json({ error: 'Unknown item type.' }, 400);
  const { data, error } = await q.eq('id', b.itemId).eq('project_id', id).select('id');
  if (error) return json({ error: 'Could not save. Try again.' }, 500);
  if (!data?.length) return json({ error: 'Not found, or you can only view this project.' }, 404);
  return json({ ok: true });
}

/** DELETE ?type=question|source|evidence|note&itemId=uuid */
export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  const u = new URL(req.url);
  const type = u.searchParams.get('type') as ItemType;
  const itemId = u.searchParams.get('itemId');
  if (!isUuid(id) || !isUuid(itemId) || !(type in TABLE)) return json({ error: 'Not found.' }, 404);
  const s = await session();
  if ('error' in s) return s.error;
  const { data, error } = await s.sb.from(TABLE[type]).delete().eq('id', itemId).eq('project_id', id).select('id');
  if (error) return json({ error: 'Could not delete. Try again.' }, 500);
  if (!data?.length) return json({ error: 'Not found, or you can only view this project.' }, 404);
  return json({ ok: true });
}
