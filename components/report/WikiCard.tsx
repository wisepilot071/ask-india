'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { csvCell } from '@/lib/sources/format';
import { WIKI_EDITIONS, editionForLang, type WikiArticle, type WikiSeries } from '@/lib/wikipedia-types';

const nf = new Intl.NumberFormat('en-IN');
const RANGES = [30, 90, 180, 365];
const dlong = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dshort = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Article views for one Wikipedia article the student chooses. Never mixed with search suggestions. */
export default function WikiCard({ topic, lang }: { topic: string; lang: string }) {
  const [ed, setEd] = useState(editionForLang(lang));
  const [cands, setCands] = useState<WikiArticle[] | null>(null);
  const [pick, setPick] = useState<string>('');
  const [days, setDays] = useState(90);
  const [compare, setCompare] = useState(false);
  const [series, setSeries] = useState<WikiSeries | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setCands(null); setPick(''); setSeries(null); setErr('');
    fetch(`/api/wikipedia?q=${encodeURIComponent(topic)}&ed=${ed}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!live) return;
      if (!r.ok) { setErr(j.error || 'Wikipedia could not be reached.'); setCands([]); return; }
      setCands(j.candidates);
    }).catch(() => { if (live) { setErr('Wikipedia could not be reached.'); setCands([]); } });
    return () => { live = false; };
  }, [topic, ed]);

  async function load(title: string, d = days, cmp = compare) {
    setBusy(true); setErr('');
    try {
      // The prior period comes from the same request: twice the range, split in two.
      const want = cmp ? Math.min(d * 2, 366) : d;
      const r = await fetch(`/api/wikipedia?title=${encodeURIComponent(title)}&ed=${ed}&days=${want}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || 'Could not load article views.'); setSeries(null); } else setSeries(j);
    } finally { setBusy(false); }
  }

  const edName = WIKI_EDITIONS.find((e) => e.code === ed)?.name ?? ed;
  const canCompare = days * 2 <= 366;
  return (
    <section className="card wiki" id="wiki" aria-labelledby="wikih">
      <div className="wikiHead">
        <div>
          <p className="eyebrow">A separate measure</p>
          <h2 id="wikih">Wikipedia article views</h2>
        </div>
        <label className="fl">Edition
          <select className="f mini" value={ed} onChange={(e) => setEd(e.target.value)}>{WIKI_EDITIONS.map((e) => <option key={e.code} value={e.code}>{e.name}</option>)}</select>
        </label>
      </div>
      <p className="note">How often one {edName} Wikipedia article was opened each day. It counts page loads by people worldwide, not searches, not unique readers, and not India only, so it is shown apart from the search suggestions above.</p>
      {cands === null && <p className="note" role="status">Finding matching articles…</p>}
      {cands && cands.length > 0 && (
        <fieldset className="wikiPick">
          <legend>Choose the article that matches your topic</legend>
          {cands.map((c) => (
            <label key={c.pageId} className={pick === c.title ? 'on' : ''}>
              <input type="radio" name="wiki" value={c.title} checked={pick === c.title} onChange={() => { setPick(c.title); load(c.title); }} />
              <b>{c.title}</b>{c.description && <small>{c.description}</small>}
            </label>
          ))}
        </fieldset>
      )}
      {cands && cands.length === 0 && !err && <p className="note">No {edName} Wikipedia article matched “{topic}”.</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {pick && (
        <div className="wikiCtl">
          <div className="seg" role="group" aria-label="Date range">
            {RANGES.map((d) => <button key={d} type="button" className={d === days ? 'on' : ''} aria-pressed={d === days} onClick={() => { setDays(d); const c = compare && d * 2 <= 366; setCompare(c); load(pick, d, c); }}>{d === 365 ? '1 year' : `${d} days`}</button>)}
          </div>
          <label className={'chk' + (canCompare ? '' : ' off')}><input type="checkbox" checked={compare && canCompare} disabled={!canCompare} onChange={(e) => { setCompare(e.target.checked); load(pick, days, e.target.checked); }} /> Compare with the previous {days} days</label>
        </div>
      )}
      {busy && !series && <div className="chartGhost" role="status"><span className="sr">Loading daily views…</span></div>}
      {series && <Series s={series} days={days} compare={compare && canCompare} busy={busy} edName={edName} />}
    </section>
  );
}

type Pt = { date: string; views: number | null };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function Series({ s, days, compare, busy, edName }: { s: WikiSeries; days: number; compare: boolean; busy: boolean; edName: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  // The last day read on the chart stays marked in the data table after focus leaves the chart.
  const [lastRead, setLastRead] = useState<number | null>(null);
  useEffect(() => { if (active != null) setLastRead(active); }, [active]);
  const [table, setTable] = useState(false);
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // When comparing, the response covers two periods back to back; split it.
  const cur: Pt[] = compare && s.points.length > days ? s.points.slice(-days) : s.points.slice(-days);
  const prior: Pt[] | null = compare && s.points.length >= days * 2 ? s.points.slice(-days * 2, -days) : null;
  const sum = (xs: Pt[]) => xs.reduce((a, p) => a + (p.views ?? 0), 0);
  const known = cur.filter((p) => p.views != null) as { date: string; views: number }[];
  const missing = cur.length - known.length;
  const top = niceMax(Math.max(1, ...known.map((p) => p.views), ...(prior ?? []).map((p) => p.views ?? 0)));

  const H = W < 480 ? 200 : 240, ML = W < 480 ? 44 : 56, MR = 12, MT = 14, MB = 30;
  const x = (i: number) => ML + (i / Math.max(1, cur.length - 1)) * (W - ML - MR);
  const y = (v: number) => MT + (1 - v / top) * (H - MT - MB);
  const path = (pts: Pt[]) => {
    let d = '', pen = false;
    pts.forEach((p, i) => { if (p.views == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.views).toFixed(1)}`; pen = true; });
    return d;
  };
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const xTicks = useMemo(() => {
    const n = W < 480 ? 3 : 5;
    return Array.from({ length: n }, (_, k) => Math.round((k / (n - 1)) * (cur.length - 1)));
  }, [W, cur.length]);

  const pointAt = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect(); if (!r) return;
    const px = ((clientX - r.left) / r.width) * W;
    const i = Math.round(((px - ML) / (W - ML - MR)) * (cur.length - 1));
    setActive(Math.min(cur.length - 1, Math.max(0, i)));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const last = cur.length - 1;
    const i = active ?? last;
    const to = e.key === 'ArrowRight' ? Math.min(last, i + 1) : e.key === 'ArrowLeft' ? Math.max(0, i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'PageUp' ? Math.max(0, i - 7) : e.key === 'PageDown' ? Math.min(last, i + 7) : null;
    if (to != null) { e.preventDefault(); setActive(to); }
    if (e.key === 'Escape') setActive(null);
  };
  const a = active != null ? cur[active] : null;
  const ap = active != null && prior ? prior[active] : null;
  const say = a ? `${dlong(a.date)}: ${a.views == null ? 'no data' : nf.format(a.views) + ' views'}${ap ? `; previous period ${ap.views == null ? 'no data' : nf.format(ap.views)}` : ''}` : '';

  const csv = () => {
    const head = ['date_utc', 'series', 'unit', 'views', 'project', 'article', 'access', 'agent', 'granularity', 'source', 'retrieved_at'];
    const rows = [
      ...cur.map((p) => [p.date, 'Wikipedia article views', 'views per day', p.views ?? '', s.article.project, s.article.title, s.access, s.agent, s.granularity, s.source, s.retrievedAt]),
      ...(prior ?? []).map((p) => [p.date, 'Comparable prior period', 'views per day', p.views ?? '', s.article.project, s.article.title, s.access, s.agent, s.granularity, s.source, s.retrievedAt]),
    ];
    const el = document.createElement('a');
    el.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    el.download = `wikipedia-views-${s.article.title.replace(/\W+/g, '-')}-${cur[0]?.date}-${cur[cur.length - 1]?.date}.csv`; el.click();
  };

  if (!cur.length) return <p className="note">Wikimedia returned no days for this range.</p>;
  const start = cur[0].date, end = cur[cur.length - 1].date;
  return (
    <div className={'wikiSeries' + (busy ? ' busy' : '')}>
      <div className="wikiStats">
        <p><span className="note">Article</span><a href={s.article.url} target="_blank" rel="noopener noreferrer">{s.article.title}</a><span className="note">{edName} Wikipedia</span></p>
        <p><span className="note">{dlong(start)} – {dlong(end)} (UTC)</span><b className="kv">{nf.format(sum(cur))}</b><span className="note">views{prior ? <> · previous {days} days {nf.format(sum(prior))}</> : null}</span></p>
      </div>
      <div className="legend" aria-hidden="true">
        <span><i className="lgLine" /> Daily article views</span>
        {prior && <span><i className="lgLine dash" /> Comparable prior period ({dshort(prior[0].date)} – {dshort(prior[prior.length - 1].date)})</span>}
      </div>
      <div className="chartBox" ref={wrap}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="wikiChart" role="application" tabIndex={0}
          aria-label={`Chart: daily article views of ${s.article.title}, ${dlong(start)} to ${dlong(end)}. Use left and right arrow keys to read each day.`}
          onKeyDown={onKey} onPointerMove={(e) => pointAt(e.clientX)} onPointerDown={(e) => pointAt(e.clientX)} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }} onBlur={() => setActive(null)}>
          <rect x={ML} y={MT} width={W - ML - MR} height={H - MT - MB} className="plot" />
          {yTicks.map((v) => <g key={v}><line x1={ML} x2={W - MR} y1={y(v)} y2={y(v)} className="gridL" /><text x={ML - 8} y={y(v) + 4} textAnchor="end" className="tickT">{v >= 10000 ? `${nf.format(v / 1000)}k` : nf.format(v)}</text></g>)}
          {xTicks.map((i) => <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === cur.length - 1 ? 'end' : 'middle'} className="tickT">{dshort(cur[i].date)}</text>)}
          <text transform={`translate(12 ${MT + (H - MT - MB) / 2}) rotate(-90)`} textAnchor="middle" className="axisT">Daily article views</text>
          <g key={`${start}-${days}-${compare}`} className="seriesG">
            {prior && <path d={path(prior)} className="lnPrior" />}
            <path d={path(cur)} className="lnMain" />
          </g>
          {a && (
            <g>
              <line x1={x(active!)} x2={x(active!)} y1={MT} y2={H - MB} className="cursor" />
              {a.views != null && <circle cx={x(active!)} cy={y(a.views)} r={4.5} className="dotMain" />}
              {ap?.views != null && <rect x={x(active!) - 3.5} y={y(ap.views) - 3.5} width={7} height={7} className="dotPrior" />}
            </g>
          )}
        </svg>
        {a && (
          <div className="tip" style={{ left: `${(x(active!) / W) * 100}%`, transform: `translateX(${x(active!) / W < 0.25 ? -8 : x(active!) / W > 0.75 ? -92 : -50}%)` }} aria-hidden="true">
            <b>{dlong(a.date)}</b>
            <span><i className="lgLine" /> {a.views == null ? 'No data' : `${nf.format(a.views)} views`}</span>
            {ap && <span><i className="lgLine dash" /> {ap.views == null ? 'No data' : `${nf.format(ap.views)} views`} <small>({dshort(ap.date)})</small></span>}
          </div>
        )}
      </div>
      <p className="sr" role="status" aria-live="polite">{say}</p>
      {missing > 0 && <p className="note">{missing} day{missing === 1 ? '' : 's'} had no value from Wikimedia. The line breaks there rather than dropping to zero.</p>}
      <div className="wikiBtns">
        <button type="button" className="btn sm" aria-expanded={table} aria-controls="wikiTable" onClick={() => setTable((v) => !v)}>{table ? 'Hide data table' : 'View data table'}</button>
        <button type="button" className="btn sm" onClick={csv}>Export CSV</button>
      </div>
      {table && (
        <div className="scroll tableBox" id="wikiTable" tabIndex={0} role="region" aria-label="Daily article views, data table">
          <table className="wikiTable">
            <caption className="sr">Daily article views of {s.article.title}</caption>
            <thead><tr><th scope="col">Date (UTC)</th><th scope="col" className="n">Views</th>{prior && <th scope="col" className="n">Previous period</th>}</tr></thead>
            <tbody>{cur.map((p, i) => <tr key={p.date} className={(active ?? lastRead) === i ? 'sel' : ''}><td>{dlong(p.date)}</td><td className="n">{p.views == null ? 'no data' : nf.format(p.views)}</td>{prior && <td className="n">{prior[i]?.views == null ? 'no data' : nf.format(prior[i].views!)}</td>}</tr>)}</tbody>
          </table>
        </div>
      )}
      <p className="note">Source: Wikimedia pageviews API, all access methods, human users (agent “user”), daily, UTC. Retrieved {s.retrievedAt.slice(0, 16).replace('T', ' ')} UTC.</p>
    </div>
  );
}
