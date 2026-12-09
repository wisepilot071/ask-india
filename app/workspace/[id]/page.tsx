'use client';
import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { csvCell, doiUrl, toBibTeX, toRIS } from '@/lib/sources/format';
import { apaReference, briefMarkdown, inText } from '@/lib/workspace/export';
import {
  FROM_LABEL, KIND_LABEL, METHODS, RELATION_LABEL, SCREENING_LABEL,
  type Evidence, type EvidenceKind, type Method, type ProjectDetail, type Relation, type SavedSource, type Screening,
} from '@/lib/workspace/types';
import '../../workspace.css';

const ACCESS: Record<SavedSource['access'], string> = { open_copy_listed: 'Open copy listed', abstract_only: 'Abstract only', metadata_only: 'Record details only' };
const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function download(text: string, name: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [d, setD] = useState<ProjectDetail | null>(null);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [passage, setPassage] = useState<{ sourceId: string; excerpt: string | null; n: number } | null>(null);
  const api = `/api/workspace/${id}`;

  const load = useCallback(async () => {
    const r = await fetch(api, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { router.replace(`/login?next=/workspace/${id}`); return; }
    if (!r.ok) { setErr(j.error || 'Could not load the project.'); return; }
    setD(j); setErr('');
  }, [api, id, router]);
  useEffect(() => { load(); }, [load]);

  const call = useCallback(async (method: string, path: string, body?: unknown, done?: string) => {
    setStatus('Saving…');
    const r = await fetch(api + path, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setStatus(''); return j.error || 'Could not save.'; }
    await load(); setStatus(done || 'Saved'); setTimeout(() => setStatus(''), 2500);
    return null;
  }, [api, load]);

  if (err) return <main className="band"><div className="wrap ws"><p className="err" role="alert">{err}</p><Link href="/workspace">Back to your projects</Link></div></main>;
  if (!d) return <main className="band"><div className="wrap ws"><p className="note" role="status">Loading project…</p></div></main>;
  const canEdit = d.project.role !== 'viewer';
  const slug = d.project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project';
  const kept = d.sources.filter((s) => s.screening !== 'excluded');

  return (
    <main className="band"><div className="wrap ws">
      <p className="crumbs"><Link href="/workspace">Research projects</Link> /</p>
      <Header d={d} canEdit={canEdit} save={(b) => call('PATCH', '', b)} />
      <p className="wsStatus" role="status" aria-live="polite">{status}</p>

      <div className="wsCols">
        <div className="wsMain">
          <Questions d={d} canEdit={canEdit} call={call} />
          <Sources d={d} canEdit={canEdit} call={call} passage={passage} />
          <EvidenceList d={d} canEdit={canEdit} call={call} onShow={(sourceId, excerpt) => setPassage((p) => ({ sourceId, excerpt, n: (p?.n ?? 0) + 1 }))} />
          <Notes d={d} canEdit={canEdit} call={call} />
        </div>
        <aside className="wsSide" aria-label="Project summary and export">
          <div className="card wsQCard">
            <p className="eyebrow">Your question</p>
            <p className="wsQ sm">{d.project.question || <span className="note">No research question yet.</span>}</p>
            <ul className="wsCounts">
              <li><b>{d.questions.length}</b> sub-question{d.questions.length === 1 ? '' : 's'}</li>
              <li><b>{kept.length}</b> source{kept.length === 1 ? '' : 's'} kept</li>
              <li><b>{d.evidence.length}</b> evidence</li>
              <li><b>{d.notes.length}</b> note{d.notes.length === 1 ? '' : 's'}</li>
            </ul>
            <p className="note wsSaved">{status ? status : `All changes saved · ${fmt(d.project.updated_at)}`}</p>
          </div>
          <div className="card">
            <h2>Export</h2>
            <p className="note">{kept.length} source{kept.length === 1 ? '' : 's'} kept · {d.evidence.length} evidence item{d.evidence.length === 1 ? '' : 's'}</p>
            <button className="btn pri" type="button" onClick={() => download(briefMarkdown(d), `${slug}-brief.md`, 'text/markdown;charset=utf-8')}>Brief with references (.md)</button>
            <button className="btn" type="button" disabled={!kept.length} onClick={() => download(toBibTeX(kept.map((s) => s.record)), `${slug}.bib`, 'application/x-bibtex;charset=utf-8')}>Bibliography (BibTeX)</button>
            <button className="btn" type="button" disabled={!kept.length} onClick={() => download(toRIS(kept.map((s) => s.record)), `${slug}.ris`, 'application/x-research-info-systems;charset=utf-8')}>Bibliography (RIS)</button>
            <button className="btn" type="button" disabled={!d.evidence.length} onClick={() => download('﻿' + evidenceCsv(d), `${slug}-evidence.csv`, 'text/csv;charset=utf-8')}>Evidence table (CSV)</button>
            <p className="note">References are built only from what OpenAlex and Crossref returned. Check them against the papers before you submit.</p>
          </div>
          <div className="card">
            <h2>Find more</h2>
            <Link className="btn" href={`/sources?q=${encodeURIComponent(d.project.question || d.project.title)}`}>Search academic sources</Link>
            <Link className="btn" href={`/report?q=${encodeURIComponent((d.project.question || d.project.title).split(/\s+/).slice(0, 4).join(' '))}`}>See what India asks</Link>
          </div>
          {d.project.role === 'owner' && <DeleteProject onDelete={async () => { const e = await call('DELETE', ''); if (!e) router.push('/workspace'); else setStatus(e); }} />}
        </aside>
      </div>
    </div></main>
  );
}

type Call = (method: string, path: string, body?: unknown, done?: string) => Promise<string | null>;

function Header({ d, canEdit, save }: { d: ProjectDetail; canEdit: boolean; save: (b: object) => Promise<string | null> }) {
  const [editing, setEditing] = useState(false);
  const [t, setT] = useState(d.project.title);
  const [q, setQ] = useState(d.project.question || '');
  const [m, setM] = useState<Method>(d.project.method);
  const [e, setE] = useState('');
  if (!editing) return (
    <header className="wsHead">
      <h1>{d.project.title}</h1>
      <p className="wsQ">{d.project.question || <span className="note">No research question yet.</span>}</p>
      <p className="note">{METHODS.find((x) => x.id === d.project.method)?.label} · {d.project.role === 'owner' ? 'Private to you' : `Shared with you as ${d.project.role}`} · updated {fmt(d.project.updated_at)}</p>
      {canEdit && <button type="button" className="btn" onClick={() => setEditing(true)}>Edit name and question</button>}
    </header>
  );
  return (
    <form className="wsHead card" onSubmit={async (ev) => { ev.preventDefault(); const r = await save({ title: t, question: q, method: m }); if (r) setE(r); else setEditing(false); }}>
      <label>Project name<input className="f" value={t} onChange={(x) => setT(x.target.value)} maxLength={160} required /></label>
      <label>Research question<textarea className="f" rows={3} value={q} onChange={(x) => setQ(x.target.value)} maxLength={600} /></label>
      <label>Kind of project<select className="f" value={m} onChange={(x) => setM(x.target.value as Method)}>{METHODS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      {e && <p className="err" role="alert">{e}</p>}
      <div className="wsBtns"><button className="btn pri">Save</button><button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button></div>
    </form>
  );
}

function Questions({ d, canEdit, call }: { d: ProjectDetail; canEdit: boolean; call: Call }) {
  const [t, setT] = useState('');
  const [e, setE] = useState('');
  return (
    <section className="card" aria-labelledby="qh">
      <h2 id="qh">Questions <span className="count">{d.questions.length}</span></h2>
      <p className="note">Sub-questions to answer, from your own thinking or from what people search.</p>
      <ul className="wsRows">
        {d.questions.map((q) => (
          <li key={q.id}>
            <span>{q.text}</span>
            <small className="note">{q.origin.kind === 'suggestion' ? `Search suggestion for “${q.origin.seed}” · ${q.origin.sources.join(', ')}${q.origin.retrievedAt ? ` · ${q.origin.retrievedAt.slice(0, 10)}` : ''}` : q.origin.kind === 'ai_prompt' ? `AI-generated prompt (${q.origin.model})` : 'Your question'}</small>
            {canEdit && <button type="button" className="lnk" onClick={() => call('DELETE', `/items?type=question&itemId=${q.id}`, undefined, 'Question removed')}>Remove</button>}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form className="wsInline" onSubmit={async (ev) => { ev.preventDefault(); const r = await call('POST', '/items', { type: 'question', text: t, origin: { kind: 'student' } }, 'Question added'); if (r) setE(r); else { setT(''); setE(''); } }}>
          <label className="sr" htmlFor="newq">New question</label>
          <input id="newq" className="f" value={t} onChange={(x) => setT(x.target.value)} maxLength={400} placeholder="Add a sub-question" />
          <button className="btn" disabled={!t.trim()}>Add</button>
        </form>
      )}
      {e && <p className="err" role="alert">{e}</p>}
    </section>
  );
}

type Passage = { sourceId: string; excerpt: string | null; n: number } | null;

function Sources({ d, canEdit, call, passage }: { d: ProjectDetail; canEdit: boolean; call: Call; passage: Passage }) {
  return (
    <section className="card" aria-labelledby="sh">
      <h2 id="sh">Sources <span className="count">{d.sources.length}</span></h2>
      {!d.sources.length && <p className="note">No sources yet. <Link href={`/sources?q=${encodeURIComponent(d.project.question || d.project.title)}`}>Search academic sources</Link> and press “Save to project”.</p>}
      <ol className="wsSources">
        {d.sources.map((s) => <SourceItem key={s.id} s={s} d={d} canEdit={canEdit} call={call} passage={passage?.sourceId === s.id ? passage : null} />)}
      </ol>
    </section>
  );
}

/** The abstract with the cited excerpt marked. Matching ignores spacing and case, like the server check. */
function Highlighted({ text, excerpt }: { text: string; excerpt: string | null }) {
  if (!excerpt) return <>{text}</>;
  const words = excerpt.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const m = new RegExp(words.join('\\s+'), 'i').exec(text);
  if (!m) return <>{text}</>;
  return <>{text.slice(0, m.index)}<mark>{m[0]}</mark>{text.slice(m.index + m[0].length)}</>;
}

function SourceItem({ s, d, canEdit, call, passage }: { s: SavedSource; d: ProjectDetail; canEdit: boolean; call: Call; passage: Passage }) {
  const r = s.record;
  const itemRef = useRef<HTMLLIElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const [absOpen, setAbsOpen] = useState(false);
  useEffect(() => {
    if (!passage) return;
    setAbsOpen(true);
    requestAnimationFrame(() => { itemRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); headRef.current?.focus({ preventScroll: true }); });
  }, [passage]);
  const [adding, setAdding] = useState(false);
  const [reason, setReason] = useState(s.screening_reason || '');
  const [screen, setScreen] = useState<Screening>(s.screening);
  const [e, setE] = useState('');
  const absRef = useRef<HTMLParagraphElement>(null);
  const warn = r.retracted || r.updates?.some((u) => /retract|concern/i.test(u.type));
  const link = r.doi ? doiUrl(r.doi) : r.landingUrl;
  return (
    <li ref={itemRef} className={'wsSource' + (s.screening === 'excluded' ? ' out' : '') + (passage ? ' cited' : '')}>
      <h3 ref={headRef} tabIndex={-1}>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h3>
      <p className="note">{inText(s)}{r.venue ? ` · ${r.venue}` : ''} · <b className={'acc ' + s.access}>{ACCESS[s.access]}</b>{r.openUrl && <> · <a href={r.openUrl} target="_blank" rel="noopener noreferrer">open copy</a></>}</p>
      {warn && <p className="err">This work has a retraction or concern notice. Check it before you rely on it.</p>}
      {r.abstract
        ? <details open={absOpen} onToggle={(e) => setAbsOpen((e.currentTarget as HTMLDetailsElement).open)}><summary>Abstract (from {r.origins.abstract || r.provider})</summary><p ref={absRef} className="wsAbs"><Highlighted text={r.abstract} excerpt={passage?.excerpt ?? null} /></p></details>
        : <p className="note">No abstract was returned for this source, so excerpts cannot be checked. Read the paper and save your point without an excerpt.</p>}
      <p className="note">Saved {fmt(s.saved_at)} · record from {r.provider}, retrieved {r.fetchedAt.slice(0, 10)}</p>
      {canEdit ? (
        <form className="wsScreen" onSubmit={async (ev) => { ev.preventDefault(); const x = await call('PATCH', '/items', { type: 'source', itemId: s.id, screening: screen, reason }, 'Screening saved'); setE(x || ''); }}>
          <label>Decision<select className="f mini" value={screen} onChange={(x) => setScreen(x.target.value as Screening)}>{(Object.keys(SCREENING_LABEL) as Screening[]).map((k) => <option key={k} value={k}>{SCREENING_LABEL[k]}</option>)}</select></label>
          {screen !== 'undecided' && <label>Reason{screen === 'excluded' ? '' : ' (optional)'}<input className="f mini" value={reason} onChange={(x) => setReason(x.target.value)} maxLength={400} placeholder={screen === 'excluded' ? 'e.g. studies adults, not preschoolers' : ''} /></label>}
          <button className="btn">Save decision</button>
          <button type="button" className="btn" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>{adding ? 'Close' : 'Add evidence'}</button>
          <button type="button" className="lnk" onClick={() => call('DELETE', `/items?type=source&itemId=${s.id}`, undefined, 'Source removed')}>Remove</button>
        </form>
      ) : <p className="note">{SCREENING_LABEL[s.screening]}{s.screening_reason ? `: ${s.screening_reason}` : ''}</p>}
      {e && <p className="err" role="alert">{e}</p>}
      {adding && <AddEvidence s={s} d={d} call={call} absRef={absRef} onDone={() => setAdding(false)} />}
    </li>
  );
}

function AddEvidence({ s, d, call, absRef, onDone }: { s: SavedSource; d: ProjectDetail; call: Call; absRef: React.RefObject<HTMLParagraphElement | null>; onDone: () => void }) {
  const hasAbs = !!s.record.abstract;
  const [claim, setClaim] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [kind, setKind] = useState<EvidenceKind>(hasAbs ? 'quote' : 'observation');
  const [relation, setRelation] = useState<Relation>('supports');
  const [qid, setQid] = useState('');
  const [e, setE] = useState('');
  const useSelection = () => {
    const sel = window.getSelection();
    if (sel && absRef.current && sel.anchorNode && absRef.current.contains(sel.anchorNode)) setExcerpt(sel.toString().trim());
    else setE('Open the abstract above and select the words you want first.');
  };
  return (
    <form className="wsEv" onSubmit={async (ev) => {
      ev.preventDefault();
      const r = await call('POST', '/items', { type: 'evidence', sourceId: s.id, claim, excerpt: kind === 'observation' ? '' : excerpt, kind, relation, questionId: qid || null }, 'Evidence saved');
      if (r) setE(r); else onDone();
    }}>
      <label>The point this backs up<textarea className="f" rows={2} value={claim} onChange={(x) => setClaim(x.target.value)} maxLength={600} required placeholder="e.g. Electronic toys reduced parent–child talk compared with books." /></label>
      <div className="wsBtns">
        <label>Type<select className="f mini" value={kind} onChange={(x) => setKind(x.target.value as EvidenceKind)}>
          {(['quote', 'paraphrase', 'observation'] as EvidenceKind[]).map((k) => <option key={k} value={k} disabled={k === 'quote' && !hasAbs}>{KIND_LABEL[k]}</option>)}
        </select></label>
        <label>Relation<select className="f mini" value={relation} onChange={(x) => setRelation(x.target.value as Relation)}>{(Object.keys(RELATION_LABEL) as Relation[]).map((k) => <option key={k} value={k}>{RELATION_LABEL[k]}</option>)}</select></label>
        {d.questions.length > 0 && <label>Question<select className="f mini" value={qid} onChange={(x) => setQid(x.target.value)}><option value="">None</option>{d.questions.map((q) => <option key={q.id} value={q.id}>{q.text.slice(0, 60)}</option>)}</select></label>}
      </div>
      {kind !== 'observation' && hasAbs && (
        <label>Exact words from the abstract{kind === 'paraphrase' ? ' (optional)' : ''}
          <textarea className="f" rows={3} value={excerpt} onChange={(x) => setExcerpt(x.target.value)} maxLength={2000} />
          <button type="button" className="btn" onClick={useSelection}>Use text I selected in the abstract</button>
        </label>
      )}
      <p className="note">Ask India checks the excerpt word for word against the abstract it saved. It cannot check full texts yet.</p>
      {e && <p className="err" role="alert">{e}</p>}
      <button className="btn pri">Save evidence</button>
    </form>
  );
}

function EvidenceList({ d, canEdit, call, onShow }: { d: ProjectDetail; canEdit: boolean; call: Call; onShow: (sourceId: string, excerpt: string | null) => void }) {
  const src = useMemo(() => new Map(d.sources.map((s) => [s.id, s])), [d.sources]);
  const q = useMemo(() => new Map(d.questions.map((x) => [x.id, x])), [d.questions]);
  return (
    <section className="card" aria-labelledby="eh">
      <h2 id="eh">Evidence <span className="count">{d.evidence.length}</span></h2>
      {!d.evidence.length && <p className="note">Open a source and press “Add evidence” to tie a point to the exact words that back it.</p>}
      <ul className="wsRows ev">
        {d.evidence.map((e: Evidence) => {
          const s = src.get(e.source_id);
          return (
            <li key={e.id} className={'rel-' + e.relation}>
              <span><b className="relTag">{RELATION_LABEL[e.relation]}</b> {e.claim}</span>
              {e.excerpt && <blockquote>“{e.excerpt}”</blockquote>}
              <small className="note">{s ? <button type="button" className="cite" onClick={() => onShow(s.id, e.excerpt_from === 'abstract' ? e.excerpt : null)} aria-label={`${inText(s)}: show the supporting passage`}>{inText(s)}</button> : 'source removed'} · {KIND_LABEL[e.kind]} {FROM_LABEL[e.excerpt_from]}{e.excerpt_from === 'abstract' ? ' (checked word for word)' : ''}{e.question_id && q.get(e.question_id) ? ` · for “${q.get(e.question_id)!.text.slice(0, 50)}”` : ''} · {e.review === 'approved' ? 'Approved' : 'Draft'}</small>
              {canEdit && <span className="wsBtns">
                <button type="button" className="lnk" onClick={() => call('PATCH', '/items', { type: 'evidence', itemId: e.id, review: e.review === 'approved' ? 'draft' : 'approved' })}>{e.review === 'approved' ? 'Mark as draft' : 'Approve'}</button>
                <button type="button" className="lnk" onClick={() => call('DELETE', `/items?type=evidence&itemId=${e.id}`, undefined, 'Evidence removed')}>Remove</button>
              </span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Notes({ d, canEdit, call }: { d: ProjectDetail; canEdit: boolean; call: Call }) {
  const [t, setT] = useState('');
  const [e, setE] = useState('');
  return (
    <section className="card" aria-labelledby="nh">
      <h2 id="nh">Notes <span className="count">{d.notes.length}</span></h2>
      <ul className="wsRows">
        {d.notes.map((n) => <li key={n.id}><span className="pre">{n.body}</span><small className="note">{fmt(n.created_at)}</small>{canEdit && <button type="button" className="lnk" onClick={() => call('DELETE', `/items?type=note&itemId=${n.id}`, undefined, 'Note removed')}>Remove</button>}</li>)}
      </ul>
      {canEdit && (
        <form onSubmit={async (ev) => { ev.preventDefault(); const r = await call('POST', '/items', { type: 'note', body: t }, 'Note added'); if (r) setE(r); else { setT(''); setE(''); } }}>
          <label className="sr" htmlFor="newn">New note</label>
          <textarea id="newn" className="f" rows={3} value={t} onChange={(x) => setT(x.target.value)} maxLength={5000} placeholder="Write a note" />
          <button className="btn" disabled={!t.trim()}>Add note</button>
        </form>
      )}
      {e && <p className="err" role="alert">{e}</p>}
    </section>
  );
}

function DeleteProject({ onDelete }: { onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="card">
      {!sure ? <button type="button" className="btn" onClick={() => setSure(true)}>Delete project</button> : (
        <>
          <p>This removes the project and everything saved in it. It cannot be undone.</p>
          <div className="wsBtns"><button type="button" className="btn danger" onClick={onDelete}>Delete for good</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button></div>
        </>
      )}
    </div>
  );
}

function evidenceCsv(d: ProjectDetail): string {
  const src = new Map(d.sources.map((s) => [s.id, s]));
  const q = new Map(d.questions.map((x) => [x.id, x.text]));
  const head = ['claim', 'relation', 'type', 'excerpt', 'excerpt_checked_against', 'question', 'source', 'reference', 'doi', 'access', 'review', 'saved_at'];
  const rows = d.evidence.map((e) => {
    const s = src.get(e.source_id);
    return [e.claim, e.relation, e.kind, e.excerpt ?? '', e.excerpt_from, e.question_id ? q.get(e.question_id) ?? '' : '', s ? inText(s) : '', s ? apaReference(s.record) : '', s?.doi ?? '', s?.access ?? '', e.review, e.created_at];
  });
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
