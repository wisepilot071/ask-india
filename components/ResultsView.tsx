'use client';
import { useMemo, useState, type ReactNode } from 'react';
import Sunburst from './Sunburst';
import Dialog from './Dialog';
import { csvCell } from '@/lib/sources/format';
import {
  GROUPS, GROUP_COLOR, GROUP_KEYS, INTENT_LABEL, applyHidden, dataTypeLabel, flatRows, fmtR, fmtV, hasNum, modKey, num, searchUrl,
  type DataType, type Diff, type GroupKey, type Hidden, type ResultData,
} from '@/lib/shared';

export type Q = { keyword: string; region: string; lang: string; source: string };
type Tab = GroupKey | 'insights';
type View = 'wheel' | 'cards' | 'table';
type SortCol = 'q' | 'm' | 'intent' | 'v' | 'cpc' | 'comp';

function Spark({ v }: { v?: number[] }) {
  if (!v || v.length < 2) return <span className="note">–</span>;
  const mx = Math.max(1, ...v), w = 72, h = 22;
  const pts = v.map((x, i) => `${(i / (v.length - 1)) * w},${h - 2 - (x / mx) * (h - 4)}`).join(' ');
  return <svg className="spark" width={w} height={h} aria-label="12-month trend"><polyline points={pts} fill="none" stroke="var(--saf)" strokeWidth="1.6" /></svg>;
}

/** Background strength for the volume chip: stronger for bigger numbers (log scale). */
const heat = (v: number | null) => Math.min(1, Math.log10(num(v) + 1) / 6);

const fmtDate = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function ResultsView(p: {
  data: ResultData; dataType: DataType; query: Q; fetchedAt: string | null; diff: Diff | null; cacheDays: number;
  hidden: Hidden; onHiddenChange?: (h: Hidden) => void; actions?: ReactNode; insightsSlot?: ReactNode;
  onWrite?: (q: string, related: string[]) => void; onTrack?: () => void; titleTag?: 'h1' | 'h2';
}) {
  const { data, dataType, query: q, diff, hidden } = p;
  const [tab, setTab] = useState<Tab>('questions');
  const [view, setView] = useState<View>('wheel');
  const [focus, setFocus] = useState<string | null>(null);
  const [flt, setFlt] = useState(''); const [intentF, setIntentF] = useState(''); const [minV, setMinV] = useState(0);
  const [sort, setSort] = useState<{ c: SortCol; d: number }>({ c: 'v', d: -1 });
  const [picked, setPicked] = useState<{ q: string; m: string } | null>(null);
  const [srcOpen, setSrcOpen] = useState(false); const [hidOpen, setHidOpen] = useState(false);
  const [toast, setToast] = useState('');
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2400); };

  const visible = useMemo(() => applyHidden(data, hidden)!, [data, hidden]);
  const rows = useMemo(() => flatRows(visible), [visible]);
  const newSet = useMemo(() => new Set(diff?.added || []), [diff]);
  const group: GroupKey = tab === 'insights' ? 'questions' : tab;
  const canHide = !!p.onHiddenChange;
  const hiddenCount = hidden.mods.length + hidden.queries.length;

  const shown = useMemo(() => {
    const f = flt.trim().toLowerCase();
    return rows.filter((r) => r.g === group && (!f || r.q.includes(f)) && (!intentF || r.intent === intentF) && (minV <= 0 || num(r.v) >= minV));
  }, [rows, group, flt, intentF, minV]);
  const byMod = useMemo(() => GROUPS[group].mods.map((m) => ({
    m, rows: shown.filter((r) => r.m === m).sort((a, b) => num(b.v) - num(a.v)).map((r) => ({ ...r, isNew: newSet.has(r.q) })),
  })), [shown, group, newSet]);
  const sorted = useMemo(() => {
    const s = shown.slice(); const { c, d } = sort;
    s.sort((a, b) => { const x = a[c] ?? 0, y = b[c] ?? 0; return (typeof x === 'string' ? x.localeCompare(String(y)) : (x as number) - (y as number)) * d; });
    return s;
  }, [shown, sort]);

  const top = rows.slice().sort((a, b) => num(b.v) - num(a.v));
  const preview = rows.filter((r) => r.g === 'questions').sort((a, b) => num(b.v) - num(a.v)).slice(0, 6);
  // Volumes of overlapping searches are not added up: that would not be a market size.
  const withVolume = rows.filter((r) => hasNum(r.v)).length;
  const cpcRows = rows.filter((r) => hasNum(r.cpc));
  const avgCpc = cpcRows.length ? cpcRows.reduce((a, r) => a + num(r.cpc), 0) / cpcRows.length : null;
  const buyPct = rows.length ? Math.round((rows.filter((r) => r.intent === 'buy').length / rows.length) * 100) : 0;
  const ageDays = p.fetchedAt ? Math.floor((Date.now() - new Date(p.fetchedAt).getTime()) / 864e5) : null;
  const refreshIn = ageDays != null ? Math.max(0, p.cacheDays - ageDays) : null;

  const hide = (kind: 'mod' | 'query', v: string) => {
    if (!p.onHiddenChange) return;
    const h = { mods: [...hidden.mods], queries: [...hidden.queries] };
    if (kind === 'mod') h.mods.push(v); else h.queries.push(v);
    p.onHiddenChange(h); setPicked(null); if (kind === 'mod') setFocus(null);
    flash(kind === 'mod' ? 'Branch hidden' : 'Suggestion hidden');
  };
  const unhide = (kind: 'mod' | 'query', v: string) => p.onHiddenChange?.({
    mods: kind === 'mod' ? hidden.mods.filter((x) => x !== v) : hidden.mods,
    queries: kind === 'query' ? hidden.queries.filter((x) => x !== v) : hidden.queries,
  });

  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); flash('Copied'); } catch { flash('Copy was blocked by the browser'); } };
  const fileBase = `askindia-${q.keyword.replace(/[^a-z0-9]+/g, '-')}`;
  const csv = () => {
    // Empty cell = metric not returned (not zero). Cells are escaped against spreadsheet formula injection.
    const head = 'Query,Category,Modifier,Monthly searches (empty = not available),CPC INR (empty = not available),Competition,Intent,Status,Source,Region requested,Language,Data type,Fetched';
    return [head, ...rows.map((r) => [r.q, GROUPS[r.g].label, r.m, r.v, r.cpc, r.comp ?? '', INTENT_LABEL[r.intent], newSet.has(r.q) ? 'New' : '', q.source, q.region, q.lang, dataTypeLabel(dataType), p.fetchedAt || ''].map(csvCell).join(','))].join('\r\n');
  };
  const save = (blob: Blob, name: string) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const downloadCsv = () => save(new Blob(['﻿' + csv()], { type: 'text/csv;charset=utf-8' }), fileBase + '.csv');

  /** Renders the wheel SVG to a 3x PNG with a caption. */
  const downloadPng = async () => {
    const svg = document.getElementById('kb-sunburst') as SVGSVGElement | null;
    if (!svg) { flash('Switch to the wheel view first'); return; }
    const w = svg.width.baseVal.value, h = svg.height.baseVal.value, cap = 44, scale = 3;
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    try { await img.decode(); } catch { flash('Could not draw the image'); return; }
    const c = document.createElement('canvas'); c.width = w * scale; c.height = (h + cap) * scale;
    const ctx = c.getContext('2d')!; ctx.scale(scale, scale);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h + cap);
    ctx.fillStyle = '#25226e'; ctx.font = '700 16px Inter, Arial, sans-serif';
    ctx.fillText(`${GROUPS[group].label} people in ${q.region} search about “${q.keyword}”`, 12, 26);
    ctx.drawImage(img, 0, cap, w, h);
    ctx.fillStyle = '#5d5a7a'; ctx.font = '11px Inter, Arial, sans-serif';
    ctx.fillText(`AskIndia · ${q.source} · ${q.lang} · ${dataTypeLabel(dataType)}${p.fetchedAt ? ' · ' + fmtDate(p.fetchedAt) : ''}`, 12, h + cap - 8);
    c.toBlob((b) => (b ? save(b, `${fileBase}-${group}.png`) : flash('Could not create the image')), 'image/png');
  };

  const th = (c: SortCol, label: string, n = false) => (
    <th className={n ? 'n' : ''} aria-sort={sort.c === c ? (sort.d > 0 ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort((s) => ({ c, d: s.c === c ? -s.d : (n ? -1 : 1) }))}>{label}{sort.c === c ? (sort.d > 0 ? ' ↑' : ' ↓') : ''}</button>
    </th>
  );
  const related = (m: string) => rows.filter((r) => r.g === group && r.m === m).map((r) => r.q).slice(0, 10);
  const Title = p.titleTag || 'h2';
  const pickedRow = picked ? rows.find((r) => r.q === picked.q) : null;

  return (
    <div className="results">
      <div className="sumGrid">
        <div>
          <Title className="sumTitle"><b>{rows.length.toLocaleString('en-IN')}</b> searches people in {q.region === 'All India' ? 'India' : q.region} make about <em>{q.keyword}</em></Title>
          <p className="note">From {q.source} in {q.lang} · <span className={`badge b-${dataType}`}>{dataTypeLabel(dataType)}</span>{p.fetchedAt && dataType !== 'demo' ? ` · collected ${fmtDate(p.fetchedAt)}` : ''}</p>
          {diff && (
            <p className="newline"><span className="newTag">NEW</span> {diff.added.length} new searches since {fmtDate(diff.prevAt)}
              {Object.keys(diff.gone).length ? ` · ${Object.values(diff.gone).reduce((a, x) => a + x.length, 0)} dropped out` : ''}</p>
          )}
          {refreshIn != null && dataType !== 'demo' && <p className="note">Data refreshes in {refreshIn} day{refreshIn === 1 ? '' : 's'}.</p>}
          <div className="sumBtns">
            <button type="button" className="btn" onClick={() => setSrcOpen(true)}>Where does this data come from?</button>
            {p.onTrack && <button type="button" className="btn" onClick={p.onTrack}>Track this topic weekly</button>}
          </div>
        </div>
        {preview.length > 0 && (
          <div className="preview" aria-label="Most searched questions">
            <div className="pvHead">{q.keyword}</div>
            {preview.map((r) => {
              const i = r.q.indexOf(q.keyword);
              return <div key={r.q} className="pvRow"><span className="pvQ">{i >= 0 ? <>{r.q.slice(0, i)}<b>{q.keyword}</b>{r.q.slice(i + q.keyword.length)}</> : r.q}</span><span>{fmtV(r.v)}</span></div>;
            })}
          </div>
        )}
      </div>

      <div className="stats">
        {[[rows.length.toLocaleString('en-IN'), 'Ideas found'], [`${withVolume.toLocaleString('en-IN')} of ${rows.length.toLocaleString('en-IN')}`, 'Ideas with a volume estimate'], [fmtR(avgCpc), 'Avg CPC (where known)'], [buyPct + '%', 'Buying intent'], [top[0] ? fmtV(top[0].v) : '–', 'Top query volume']].map(([b, s]) => (
          <div className="stat" key={s}><b>{b}</b><span>{s}</span></div>
        ))}
      </div>

      <div className="pills" role="tablist" aria-label="Categories">
        {GROUP_KEYS.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={tab === g} onClick={() => { setTab(g); setFocus(null); setPicked(null); }}>
            <i style={{ background: GROUP_COLOR[g] }} /><b>{rows.filter((r) => r.g === g).length}</b> {GROUPS[g].label}
          </button>
        ))}
        {p.insightsSlot && <button type="button" role="tab" aria-selected={tab === 'insights'} onClick={() => setTab('insights')}><i style={{ background: '#25226e' }} />AI insights</button>}
      </div>

      {tab === 'insights' ? p.insightsSlot : (
        <>
          <div className="seg" role="group" aria-label="View">
            {(['wheel', 'cards', 'table'] as View[]).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v === 'wheel' ? 'Wheel' : v === 'cards' ? 'Data cards' : 'Table'}</button>
            ))}
          </div>

          <div className="filters">
            <label className="sr" htmlFor="flt">Filter</label>
            <input id="flt" value={flt} onChange={(e) => setFlt(e.target.value)} placeholder="Filter, e.g. price, hindi, near me" />
            <label className="sr" htmlFor="it">Intent</label>
            <select id="it" value={intentF} onChange={(e) => setIntentF(e.target.value)}><option value="">All intents</option><option value="info">Learn</option><option value="buy">Buy</option><option value="local">Local</option><option value="nav">Brand</option></select>
            <label className="sr" htmlFor="mv">Minimum searches</label>
            <select id="mv" value={minV} onChange={(e) => setMinV(+e.target.value)}><option value={0}>Any volume</option><option value={100}>100+ / month</option><option value={1000}>1k+ / month</option><option value={10000}>10k+ / month</option></select>
            <button className="btn" type="button" onClick={() => copy(shown.map((r) => `${r.q}\t${hasNum(r.v) ? r.v : ''}`).join('\n'))}>Copy list</button>
            <button className="btn" type="button" onClick={downloadCsv}>Export CSV</button>
            <button className="btn" type="button" onClick={view === 'wheel' ? downloadPng : () => { setView('wheel'); flash('Wheel shown: press Export image again'); }}>Export image</button>
            {canHide && hiddenCount > 0 && <button className="btn" type="button" onClick={() => setHidOpen(true)}>Hidden ({hiddenCount})</button>}
            {p.actions}
          </div>

          {!shown.length ? <div className="empty">No searches match. Clear the filter, lower the minimum volume or show hidden items.</div>
            : view === 'wheel' ? (
              <div className="wheelPanel">
                <Sunburst group={group} keyword={q.keyword} byMod={byMod} focus={focus} onFocus={setFocus} onQuery={(qq, m) => setPicked({ q: qq, m })} />
                {picked && pickedRow && (
                  <div className="picked" role="status">
                    <div><b>{picked.q}</b> {newSet.has(picked.q) && <span className="newTag">NEW</span>}
                      <div className="note">{fmtV(pickedRow.v)} searches a month · CPC {fmtR(pickedRow.cpc)} · {INTENT_LABEL[pickedRow.intent]}</div></div>
                    <a className="btn" href={searchUrl(q.source, picked.q)} target="_blank" rel="noopener noreferrer">See results</a>
                    <a className="btn" href={`/sources?q=${encodeURIComponent(picked.q)}`}>Find evidence for this question</a>
                    {p.onWrite && <button className="btn" type="button" onClick={() => p.onWrite!(picked.q, related(picked.m))}>Write about it</button>}
                    {canHide && <button className="btn" type="button" onClick={() => hide('query', picked.q)}>Hide</button>}
                    {canHide && <button className="btn" type="button" onClick={() => hide('mod', modKey(group, picked.m))}>Hide “{picked.m}” branch</button>}
                    <button className="btn" type="button" aria-label="Close" onClick={() => setPicked(null)}>×</button>
                  </div>
                )}
              </div>
            ) : view === 'table' ? (
              <div className="scroll">
                <table className="stack">
                  <thead><tr>{th('q', 'Query')}{th('m', 'Modifier')}{th('intent', 'Intent')}{th('v', 'Searches / month', true)}{th('cpc', 'CPC', true)}{th('comp', 'Competition', true)}<th>Trend</th>{(canHide || p.onWrite) && <th><span className="sr">Actions</span></th>}</tr></thead>
                  <tbody>{sorted.map((r) => (
                    <tr key={r.g + r.m + r.q}>
                      <td data-l="Query">{newSet.has(r.q) && <span className="newTag">NEW</span>}<a href={searchUrl(q.source, r.q)} target="_blank" rel="noopener noreferrer">{r.q}</a></td>
                      <td data-l="Modifier">{r.m}</td>
                      <td data-l="Intent"><span className={`tag t-${r.intent}`} style={{ margin: 0 }}>{INTENT_LABEL[r.intent]}</span></td>
                      <td data-l="Searches" className="n">{fmtV(r.v)}</td>
                      <td data-l="CPC" className="n">{fmtR(r.cpc)}</td>
                      <td data-l="Competition" className="n">{r.comp != null ? `${r.comp}/100` : '–'}</td>
                      <td data-l="Trend"><Spark v={r.trend} /></td>
                      {(canHide || p.onWrite) && <td data-l="Actions" className="acts">
                        {p.onWrite && <button type="button" className="ico" title="Write about it" aria-label={`Write about ${r.q}`} onClick={() => p.onWrite!(r.q, related(r.m))}>✎</button>}
                        {canHide && <button type="button" className="ico" title="Hide" aria-label={`Hide ${r.q}`} onClick={() => hide('query', r.q)}>×</button>}
                      </td>}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : (
              <div className="grid">
                {byMod.map(({ m, rows: list }) => {
                  const gone = diff?.gone[modKey(group, m)] || [];
                  if (!list.length && !gone.length) return null;
                  return (
                    <div key={m} className={'grp' + (focus === m ? ' sel' : '')}>
                      <h3>{m}<small>{list.length} · {list.filter((r) => hasNum(r.v)).length} with volume
                        {canHide && <button type="button" className="ico" title={`Hide the ${m} branch`} aria-label={`Hide the ${m} branch`} onClick={() => hide('mod', modKey(group, m))}>×</button>}</small></h3>
                      <div className="cardHead"><span>Keyword</span><span>Searches</span><span>CPC</span></div>
                      {list.map((r) => (
                        <div className="row r3" key={r.q}>
                          <span className="rq">{r.isNew && <span className="newTag">NEW</span>}<a href={searchUrl(q.source, r.q)} target="_blank" rel="noopener noreferrer">{r.q}</a>
                            {p.onWrite && <button type="button" className="ico" title="Write about it" aria-label={`Write about ${r.q}`} onClick={() => p.onWrite!(r.q, related(m))}>✎</button>}
                            {canHide && <button type="button" className="ico" title="Hide" aria-label={`Hide ${r.q}`} onClick={() => hide('query', r.q)}>×</button>}</span>
                          <span className="vol" style={{ background: `color-mix(in srgb, var(--saf) ${Math.round(heat(r.v) * 45)}%, transparent)` }}>{fmtV(r.v)}</span>
                          <span className="vol">{fmtR(r.cpc)}</span>
                        </div>
                      ))}
                      {gone.map((g) => <div className="row r3 gone" key={'g' + g}><span className="rq"><span className="goneTag">GONE</span>{g}</span><span className="vol">–</span><span className="vol">–</span></div>)}
                    </div>
                  );
                })}
              </div>
            )}
        </>
      )}

      <Dialog open={srcOpen} onClose={() => setSrcOpen(false)} title="Where does this data come from?">
        {dataType === 'live' ? (
          <p>AskIndia sends your topic, combined with question words, prepositions, comparisons, letters and numbers, to {q.source} autocomplete for {q.region}, then looks up each suggestion’s monthly searches, cost per click and competition in Google Ads keyword data (through DataForSEO){p.fetchedAt ? `, on ${fmtDate(p.fetchedAt)}` : ''}. Volumes are Google Ads monthly-average estimates, rounded, for the location Google Ads applied. A “–” means no estimate was returned, which is not the same as zero. Volumes of different suggestions overlap, so they should not be added together.</p>
        ) : dataType === 'ai' ? (
          <p>These searches and numbers are <b>estimates written by an AI model</b> that was asked how people in {q.region} search {q.source === 'AI assistants' ? 'AI assistants' : q.source} about “{q.keyword}”. Use them to explore ideas and direction; check volumes in a keyword tool before you cite them.</p>
        ) : (
          <p>This project was saved by an older version of AskIndia with <b>example data</b> built from templates. Those searches and numbers are not real. Run the search again to collect real data.</p>
        )}
        <p className="note">When the same search was collected before, AskIndia compares the two and marks what is new (NEW) and what dropped out (GONE).</p>
      </Dialog>

      <Dialog open={hidOpen} onClose={() => setHidOpen(false)} title="Hidden from this research">
        {!hiddenCount ? <p>Nothing hidden.</p> : (
          <div className="hidList">
            {hidden.mods.map((k) => { const [g, m] = k.split(':'); return <div key={k} className="row"><span>Branch: <b>{m}</b> <span className="note">({GROUPS[g as GroupKey]?.label})</span></span><button className="btn" type="button" onClick={() => unhide('mod', k)}>Show</button></div>; })}
            {hidden.queries.map((x) => <div key={x} className="row"><span>{x}</span><button className="btn" type="button" onClick={() => unhide('query', x)}>Show</button></div>)}
            <button className="btn pri" type="button" onClick={() => { p.onHiddenChange?.({ mods: [], queries: [] }); setHidOpen(false); }}>Show everything</button>
          </div>
        )}
      </Dialog>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
