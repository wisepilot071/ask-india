'use client';
import { useEffect, useMemo, useState } from 'react';
import { csvCell } from '@/lib/sources/format';
import { WIKI_EDITIONS, editionForLang, type WikiArticle, type WikiSeries } from '@/lib/wikipedia-types';

const nf = new Intl.NumberFormat('en-IN');

/** Article views for one Wikipedia article the student chooses. Never mixed with search suggestions. */
export default function WikiCard({ topic, lang }: { topic: string; lang: string }) {
  const [ed, setEd] = useState(editionForLang(lang));
  const [cands, setCands] = useState<WikiArticle[] | null>(null);
  const [pick, setPick] = useState<string>('');
  const [days, setDays] = useState(90);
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

  async function load(title: string, d = days) {
    setBusy(true); setErr('');
    try {
      const r = await fetch(`/api/wikipedia?title=${encodeURIComponent(title)}&ed=${ed}&days=${d}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || 'Could not load article views.'); setSeries(null); } else setSeries(j);
    } finally { setBusy(false); }
  }

  const edName = WIKI_EDITIONS.find((e) => e.code === ed)?.name ?? ed;
  return (
    <section className="card wiki" aria-labelledby="wikih">
      <div className="wikiHead">
        <h2 id="wikih">Wikipedia article views</h2>
        <label className="note">Edition
          <select className="f mini" value={ed} onChange={(e) => setEd(e.target.value)}>{WIKI_EDITIONS.map((e) => <option key={e.code} value={e.code}>{e.name}</option>)}</select>
        </label>
      </div>
      <p className="note">How often one {edName} Wikipedia article was opened each day. This is a separate measure: it counts page loads worldwide, not searches, not unique people, and not India only.</p>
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
      {busy && <p className="note" role="status">Loading daily views…</p>}
      {series && !busy && <Series s={series} days={days} setDays={(d) => { setDays(d); load(series.article.title, d); }} />}
    </section>
  );
}

function Series({ s, days, setDays }: { s: WikiSeries; days: number; setDays: (d: number) => void }) {
  const W = 640, H = 160, P = 4;
  const known = s.points.filter((p) => p.views != null) as { date: string; views: number }[];
  const max = Math.max(1, ...known.map((p) => p.views));
  const path = useMemo(() => {
    let d = '', pen = false;
    s.points.forEach((p, i) => {
      if (p.views == null) { pen = false; return; }
      const x = P + (i / Math.max(1, s.points.length - 1)) * (W - 2 * P);
      const y = H - P - (p.views / max) * (H - 2 * P);
      d += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `; pen = true;
    });
    return d.trim();
  }, [s.points, max]);
  const last = known[known.length - 1];
  const csv = () => {
    const head = ['date_utc', 'views', 'project', 'article', 'access', 'agent', 'granularity', 'source', 'retrieved_at'];
    const rows = s.points.map((p) => [p.date, p.views ?? '', s.article.project, s.article.title, s.access, s.agent, s.granularity, s.source, s.retrievedAt]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `wikipedia-views-${s.article.title.replace(/\W+/g, '-')}-${s.start}-${s.end}.csv`; a.click();
  };
  return (
    <div className="wikiSeries">
      <p className="wikiStat"><b>{s.total != null ? nf.format(s.total) : '–'}</b> views of <a href={s.article.url} target="_blank" rel="noopener noreferrer">{s.article.title}</a> ({s.article.project}) from {s.start} to {s.end} (UTC){last ? <>; latest day {last.date}: {nf.format(last.views)}</> : null}.</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily views of ${s.article.title}, ${s.start} to ${s.end}. Highest day ${nf.format(max)} views. Full numbers are in the table below.`} className="wikiChart" preserveAspectRatio="none">
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} className="axis" />
        <path d={path} className="line" />
      </svg>
      <p className="note wikiAxis"><span>{s.start}</span><span>max {nf.format(max)} / day</span><span>{s.end}</span></p>
      {s.missingDays > 0 && <p className="note">{s.missingDays} day{s.missingDays === 1 ? '' : 's'} had no value from Wikimedia; the line has gaps there rather than zeros.</p>}
      <div className="wikiBtns">
        {[30, 90, 365].map((d) => <button key={d} type="button" className={'chip' + (d === days ? ' on' : '')} aria-pressed={d === days} onClick={() => setDays(d)}>{d} days</button>)}
        <button type="button" className="btn sm" onClick={csv}>Export CSV</button>
      </div>
      <details><summary>Table of daily views</summary>
        <table className="wikiTable"><thead><tr><th scope="col">Date (UTC)</th><th scope="col">Views</th></tr></thead>
          <tbody>{s.points.map((p) => <tr key={p.date}><td>{p.date}</td><td>{p.views == null ? 'no data' : nf.format(p.views)}</td></tr>)}</tbody>
        </table>
      </details>
      <p className="note">Source: Wikimedia pageviews API, all access methods, human users (agent “user”), daily. Retrieved {s.retrievedAt.slice(0, 16).replace('T', ' ')} UTC.</p>
    </div>
  );
}
