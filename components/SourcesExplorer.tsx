'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ACCESS_LABEL, PROVIDER_LABEL, SOURCE_TYPES, type SourceRecord, type SourceSearchResponse } from '@/lib/sources/types';
import SaveToProject from './SaveToProject';
import { doiUrl, normalizeDoi, toBibTeX, toRIS, toSourcesCsv } from '@/lib/sources/format';

type Filters = { q: string; from: string; to: string; oa: boolean; type: string };
const EMPTY: Filters = { q: '', from: '', to: '', oa: false, type: '' };
const THIS_YEAR = new Date().getFullYear();

const fmtDateTime = (s: string) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtCount = (n: number) => n.toLocaleString('en-IN');

function readUrl(): { f: Filters; page: number; doi: string } {
  const p = new URLSearchParams(window.location.search);
  return {
    f: { q: p.get('q') || '', from: p.get('from') || '', to: p.get('to') || '', oa: p.get('oa') === '1', type: p.get('type') || '' },
    page: Math.max(1, Number(p.get('page')) || 1),
    doi: p.get('doi') || '',
  };
}

function toQuery(f: Filters, page: number) {
  const p = new URLSearchParams();
  p.set('q', f.q.trim());
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.oa) p.set('oa', '1');
  if (f.type) p.set('type', f.type);
  if (page > 1) p.set('page', String(page));
  return p.toString();
}

export default function SourcesExplorer() {
  const [f, setF] = useState<Filters>(EMPTY);
  const [res, setRes] = useState<SourceSearchResponse | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Record<string, SourceRecord>>({});
  const [doi, setDoi] = useState('');
  const [doiRes, setDoiRes] = useState<{ record: SourceRecord; notes: string[] } | null>(null);
  const [doiErr, setDoiErr] = useState('');
  const [doiBusy, setDoiBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  const search = useCallback(async (ff: Filters, pg: number, push = true) => {
    const q = ff.q.trim();
    if (q.length < 2) { setError('Type a topic or question of at least 2 letters.'); return; }
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    setBusy(true); setError(''); setStatus(`Searching OpenAlex for “${q}”…`);
    const qs = toQuery(ff, pg);
    if (push) window.history.pushState(null, '', '/sources?' + qs);
    try {
      const r = await fetch('/api/sources/search?' + qs, { signal: c.signal });
      const j = await r.json();
      if (!r.ok) { setRes(null); setError(j.error || 'The search did not work.'); setStatus(''); return; }
      setRes(j as SourceSearchResponse); setPage(pg);
      const total = (j as SourceSearchResponse).total;
      setStatus(total === 0 ? `No published works matched “${q}”.` : `${total != null ? fmtCount(total) : 'Some'} works matched. Showing ${(pg - 1) * j.perPage + 1}–${(pg - 1) * j.perPage + j.results.length}.`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setError('Network problem. Check your connection and try again.'); setStatus('');
    } finally { if (ctrl.current === c) setBusy(false); }
  }, []);

  const lookup = useCallback(async (raw: string, push = true) => {
    setDoiErr(''); setDoiRes(null);
    const d = normalizeDoi(raw);
    if (!d) { setDoiErr('That is not a DOI. A DOI starts with 10. and a slash, like 10.1038/nature12373.'); return; }
    setDoiBusy(true);
    if (push) { const u = new URL(window.location.href); u.searchParams.set('doi', d); window.history.pushState(null, '', u); }
    try {
      const r = await fetch('/api/sources/doi?doi=' + encodeURIComponent(d));
      const j = await r.json();
      if (!r.ok) setDoiErr(j.error || 'The lookup did not work.');
      else setDoiRes(j);
    } catch { setDoiErr('Network problem. Try again.'); }
    finally { setDoiBusy(false); }
  }, []);

  // Restore filters from the address on first load and on back/forward.
  useEffect(() => {
    const restore = () => {
      const { f: ff, page: pg, doi: d } = readUrl();
      setF(ff);
      if (ff.q.trim().length >= 2) search(ff, pg, false); else { setRes(null); setStatus(''); }
      if (d) { setDoi(d); lookup(d, false); }
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [search, lookup]);

  const toggle = (r: SourceRecord) => setSelected((s) => {
    const n = { ...s };
    if (n[r.id]) delete n[r.id]; else n[r.id] = r;
    return n;
  });
  const chosen = Object.values(selected);
  const download = (text: string, name: string, type: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const base = 'askindia-sources-' + new Date().toISOString().slice(0, 10);

  const activeChips = [
    f.from && `From ${f.from}`, f.to && `To ${f.to}`, f.oa && 'Open copy listed', f.type && `Type: ${f.type}`,
  ].filter(Boolean) as string[];

  return (
    <main>
      <section className="band slim">
        <div className="wrap">
          <h1 className="ph">Find published sources</h1>
          <p className="note srcLede">Search papers, reports, books and datasets in <a href="https://openalex.org" target="_blank" rel="noopener noreferrer">OpenAlex</a>, an open index of scholarly works, or look up a DOI through <a href="https://www.crossref.org" target="_blank" rel="noopener noreferrer">Crossref</a>. Ask India shows what the index reports about access and retractions; it does not read paywalled text or vouch for a source’s quality.</p>

          <form className="srcForm" role="search" onSubmit={(e) => { e.preventDefault(); search(f, 1); }}>
            <div className="qrow light">
              <label className="sr" htmlFor="srcq">Topic or research question</label>
              <input id="srcq" className="f" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="e.g. toy market India, second hand books students" maxLength={200} autoComplete="off" />
              <button className="btn pri" type="submit" disabled={busy}>{busy ? 'Searching…' : 'Search sources'}</button>
            </div>
            <fieldset className="srcFilters">
              <legend className="sr">Filters</legend>
              <label>From year<input className="f mini" type="number" inputMode="numeric" min={1800} max={THIS_YEAR} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} placeholder="any" /></label>
              <label>To year<input className="f mini" type="number" inputMode="numeric" min={1800} max={THIS_YEAR} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} placeholder="any" /></label>
              <label>Type<select className="f mini" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">Any type</option>{SOURCE_TYPES.map((t) => <option key={t} value={t}>{t.replace('-', ' ')}</option>)}</select></label>
              <label className="chk"><input type="checkbox" checked={f.oa} onChange={(e) => setF({ ...f, oa: e.target.checked })} /> Only works with an open copy listed</label>
              {activeChips.length > 0 && <button type="button" className="btn" onClick={() => { const n = { ...EMPTY, q: f.q }; setF(n); if (n.q.trim().length >= 2) search(n, 1); }}>Reset filters</button>}
            </fieldset>
          </form>
          <div className="srcStatus" role="status" aria-live="polite">{status}</div>
          {error && <p className="err" role="alert">{error}</p>}

          <details className="card doiBox" open={!!doiRes || !!doiErr || undefined}>
            <summary>Look up a DOI</summary>
            <form className="qrow light" onSubmit={(e) => { e.preventDefault(); lookup(doi); }}>
              <label className="sr" htmlFor="doi">DOI or doi.org link</label>
              <input id="doi" className="f" value={doi} onChange={(e) => setDoi(e.target.value)} placeholder="10.1038/nature12373 or https://doi.org/…" maxLength={300} autoComplete="off" />
              <button className="btn" type="submit" disabled={doiBusy}>{doiBusy ? 'Looking up…' : 'Look up'}</button>
            </form>
            {doiErr && <p className="err" role="alert">{doiErr}</p>}
            {doiRes && (
              <div className="doiResult">
                {doiRes.notes.map((n) => <p key={n} className="note">{n}</p>)}
                <SourceCard r={doiRes.record} checked={!!selected[doiRes.record.id]} onToggle={() => toggle(doiRes.record)} />
              </div>
            )}
          </details>
        </div>
      </section>

      <section className="band" aria-label="Results">
        <div className="wrap">
          {chosen.length > 0 && (
            <div className="selBar" role="region" aria-label="Selected sources">
              <b>{chosen.length} selected</b>
              <button className="btn" type="button" onClick={() => download(toBibTeX(chosen), base + '.bib', 'application/x-bibtex;charset=utf-8')}>Export BibTeX</button>
              <button className="btn" type="button" onClick={() => download(toRIS(chosen), base + '.ris', 'application/x-research-info-systems;charset=utf-8')}>Export RIS</button>
              <button className="btn" type="button" onClick={() => download('﻿' + toSourcesCsv(chosen), base + '.csv', 'text/csv;charset=utf-8')}>Export CSV</button>
              <button className="btn" type="button" onClick={() => setSelected({})}>Clear selection</button>
              <span className="note">Exports keep where each record came from and when. Check details against the publisher before citing.</span>
            </div>
          )}
          {!res && !busy && !error && (
            <div className="empty">Search a topic to see published papers, reports and datasets. Try <Link href="/sources?q=toy%20industry%20india">toy industry india</Link> or <Link href="/sources?q=used%20textbooks%20students">used textbooks students</Link>.</div>
          )}
          {busy && !res && <div className="srcSkeleton" aria-hidden="true"><i /><i /><i /></div>}
          {res && res.results.length === 0 && (
            <div className="empty">No works matched. Try fewer or broader words{activeChips.length ? ', or reset the filters' : ''}.</div>
          )}
          {res && res.results.length > 0 && (
            <>
              <p className="note">Ordered by OpenAlex relevance to your words, not by quality. Retrieved {fmtDateTime(res.fetchedAt)}.</p>
              <ol className="srcList" aria-busy={busy}>
                {res.results.map((r) => <li key={r.id + r.providerId}><SourceCard r={r} checked={!!selected[r.id]} onToggle={() => toggle(r)} /></li>)}
              </ol>
              <nav className="pager" aria-label="Pages">
                <button className="btn" type="button" disabled={busy || page <= 1} onClick={() => search(f, page - 1)}>Previous</button>
                <span className="note">Page {page}{res.total != null ? ` of ${fmtCount(Math.min(20, Math.ceil(res.total / res.perPage)))}` : ''}</span>
                <button className="btn" type="button" disabled={busy || page >= 20 || (res.total != null && page * res.perPage >= res.total)} onClick={() => search(f, page + 1)}>Next</button>
              </nav>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function SourceCard({ r, checked, onToggle }: { r: SourceRecord; checked: boolean; onToggle: () => void }) {
  const authors = r.authors.length ? r.authors.slice(0, 4).join(', ') + (r.authorCount > 4 ? ` and ${r.authorCount - 4} more` : '') : 'Authors not listed';
  const link = r.landingUrl || (r.doi ? doiUrl(r.doi) : null);
  const titleId = 'src-' + r.id.replace(/[^a-z0-9]/gi, '-');
  return (
    <article className={'card srcCard' + (r.retracted ? ' retracted' : '')} aria-labelledby={titleId}>
      <div className="srcHead">
        <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`Select “${r.title}” for export`} />
        <h2 id={titleId} className="srcTitle">{link ? <a href={link} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h2>
      </div>
      <p className="srcMeta">{authors}{r.year ? ` · ${r.year}` : ''}{r.venue ? <> · <i>{r.venue}</i></> : ''}{r.publisher && r.publisher !== r.venue ? ` · ${r.publisher}` : ''}</p>
      <p className="srcBadges">
        {r.retracted === true && <span className="sbadge bad">Retracted</span>}
        {r.flags.map((x) => <span key={x} className="sbadge bad">{x}</span>)}
        <span className={'sbadge ' + (r.access === 'open_copy_listed' ? 'ok' : '')}>{ACCESS_LABEL[r.access]}</span>
        {r.type && <span className="sbadge">{r.type.replace('-', ' ')}</span>}
        {r.language && r.language !== 'en' && <span className="sbadge">Language: {r.language}</span>}
        {r.citedBy != null && <span className="sbadge">Cited by {fmtCount(r.citedBy)} <span className="sr">(count from {PROVIDER_LABEL[r.provider]})</span></span>}
      </p>
      {r.updates.length > 0 && (
        <ul className="srcUpdates">
          {r.updates.map((u, i) => <li key={i}><b>{u.type[0].toUpperCase() + u.type.slice(1)}</b>{u.date ? ` on ${u.date}` : ''}{u.doi ? <> · <a href={doiUrl(u.doi)} target="_blank" rel="noopener noreferrer">notice</a></> : ''}{u.source ? ` (listed by ${u.source})` : ''}</li>)}
        </ul>
      )}
      {r.abstract ? (
        <details className="srcAbs"><summary>Abstract</summary><p>{r.abstract}</p><p className="note">Abstract text as supplied by {PROVIDER_LABEL[r.origins.abstract || r.provider]}. It is not the full paper: check the method and findings in the full text before relying on them.</p></details>
      ) : <p className="note">No abstract was supplied by the index.</p>}
      <p className="srcLinks">
        {r.openUrl && <a className="btn" href={r.openUrl} target="_blank" rel="noopener noreferrer">Open copy (as listed)</a>}
        {r.doi && <a className="btn" href={doiUrl(r.doi)} target="_blank" rel="noopener noreferrer">DOI: {r.doi}</a>}
        <SaveToProject payload={{ type: 'source', sourceKey: r.id }} newTitle={r.title} />
      </p>
      <p className="note srcProv">
        Record from {PROVIDER_LABEL[r.provider]} {r.providerId !== r.doi ? r.providerId : ''}{r.origins.access && r.origins.access !== r.provider ? `, access status from ${PROVIDER_LABEL[r.origins.access]}` : ''}, retrieved {fmtDateTime(r.fetchedAt)}.
        {r.retracted === null && ' Retraction status not reported by this index.'}
        {r.retracted === false && ` ${PROVIDER_LABEL[r.origins.retraction || r.provider]} reports no retraction; that check is not exhaustive.`}
      </p>
    </article>
  );
}
