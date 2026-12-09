'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { LANGS } from '@/lib/shared';

export type Recent = { q: string; region: string; lang: string; at: string; count?: number };
const KEY = 'askindia.recent.v1';
const MAX = 100;

const LANG_CODE: Record<string, string> = { 'English + Hinglish': 'EN-IN', English: 'EN-IN', Hindi: 'HI-IN', Tamil: 'TA-IN', Telugu: 'TE-IN', Bengali: 'BN-IN', Marathi: 'MR-IN' };
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function readRecent(): Recent[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Called by the report when a topic opens. Stored only in this browser. */
export function rememberSearch(r: Omit<Recent, 'at'>) {
  try {
    const key = (x: Recent | Omit<Recent, 'at'>) => `${x.q.toLowerCase()}|${x.region}|${x.lang}`;
    const list = readRecent().filter((x) => key(x) !== key(r));
    localStorage.setItem(KEY, JSON.stringify([{ ...r, at: new Date().toISOString() }, ...list].slice(0, MAX)));
  } catch { /* private mode or storage full */ }
}
export function reportUrl(r: Pick<Recent, 'q' | 'region' | 'lang'>, fresh = false) {
  const u = new URLSearchParams({ q: r.q });
  if (r.region !== 'All India') u.set('region', r.region);
  if (r.lang !== LANGS[0].label) u.set('lang', r.lang);
  if (fresh) u.set('fresh', '1');
  return '/report?' + u.toString();
}

function RowMenu({ r, onRemove }: { r: Recent; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off);
  }, [open]);
  return (
    <div className="rsMenu" ref={box} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <button type="button" className="rsDots" aria-haspopup="true" aria-expanded={open} aria-label={`More actions for ${r.q}`} onClick={() => setOpen((v) => !v)}>⋮</button>
      {open && (
        <ul className="rsPop">
          <li><Link href={`/sources?q=${encodeURIComponent(r.q)}`}>Find academic sources</Link></li>
          <li><Link href={reportUrl(r) + '#products'}>See top products</Link></li>
          <li><button type="button" onClick={() => { setOpen(false); onRemove(); }}>Remove from this list</button></li>
        </ul>
      )}
    </div>
  );
}

/** "Your recent searches" on the home page: open, update (fetch live data now) or remove. */
export default function RecentSearches() {
  const [list, setList] = useState<Recent[] | null>(null);
  const [per, setPer] = useState(10);
  const [page, setPage] = useState(0);
  useEffect(() => { setList(readRecent()); }, []);
  if (!list || !list.length) return null;
  const pages = Math.max(1, Math.ceil(list.length / per));
  const p = Math.min(page, pages - 1);
  const rows = list.slice(p * per, p * per + per);
  const save = (l: Recent[]) => { setList(l); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* ignore */ } };

  return (
    <section className="recent" aria-labelledby="recentH">
      <div className="recentIn">
        <div className="recentHead">
          <h2 id="recentH">Your recent searches</h2>
          <button type="button" className="lnk" onClick={() => save([])}>Clear all</button>
        </div>
        <p className="note">Kept in this browser only. “Update” fetches live suggestions now instead of the saved daily copy.</p>
        <div className="scroll rsBox" tabIndex={0} role="region" aria-label="Recent searches">
          <table className="rsTable">
            <thead><tr><th scope="col">Topic</th><th scope="col">Place</th><th scope="col">Language</th><th scope="col">Last opened</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.q}|${r.region}|${r.lang}`}>
                  <td><Link className="rsTopic" href={reportUrl(r)}>{r.q}</Link>{r.count != null && <span className="note"> · {r.count} suggestions</span>}</td>
                  <td>{r.region}</td>
                  <td><span className="rsLang"><span className="rsFlag" aria-hidden="true" />{LANG_CODE[r.lang] || r.lang}</span><span className="sr"> ({r.lang})</span></td>
                  <td>{day(r.at)}</td>
                  <td className="rsAct">
                    <Link className="btn sm" href={reportUrl(r, true)} aria-label={`Update ${r.q} with live data`}>↻ Update</Link>
                    <RowMenu r={r} onRemove={() => save(list.filter((x) => x !== r))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <nav aria-label="Recent searches pages" className="pgNav">
            <button type="button" className="pgBtn" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">‹</button>
            {Array.from({ length: pages }, (_, i) => <button key={i} type="button" className={'pgBtn' + (i === p ? ' on' : '')} aria-current={i === p ? 'page' : undefined} onClick={() => setPage(i)}>{i + 1}</button>).slice(Math.max(0, p - 3), p + 4)}
            <button type="button" className="pgBtn" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page">›</button>
          </nav>
          <label className="pgPer">Show <select className="f mini" value={per} onChange={(e) => { setPer(+e.target.value); setPage(0); }}>{[10, 20, 50].map((n) => <option key={n}>{n}</option>)}</select> per page</label>
          <span className="note">Showing {p * per + 1}–{Math.min(list.length, p * per + per)} of {list.length}</span>
        </div>
      </div>
    </section>
  );
}
