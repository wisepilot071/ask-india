'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReportQuery } from '@/lib/report/types';

type Point = { t: string; label: string; v: number; partial?: boolean };
type Res = { status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string; points: Point[]; geo: string; geoLabel: string; fetchedAt: string };

const W = 800, H = 240, PL = 34, PR = 16, PT = 30, PB = 30;
const mon = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'short' });
const wk = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/** Google Trends for the searched keyword: 12 months of weekly interest, the busiest week highlighted. */
export default function TrendsCard({ query }: { query: ReportQuery }) {
  const [res, setRes] = useState<Res | 'loading'>('loading');
  const [hover, setHover] = useState<number | null>(null);
  const load = useCallback(async () => {
    setRes('loading');
    try {
      const r = await fetch(`/api/report/trends?${new URLSearchParams({ q: query.q, region: query.region })}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Google Trends did not answer.');
      setRes(j);
    } catch (e) {
      setRes({ status: 'error', message: (e as Error).message, points: [], geo: 'IN', geoLabel: 'India', fetchedAt: '' });
    }
  }, [query.q, query.region]);
  useEffect(() => { load(); }, [load]);

  const m = useMemo(() => {
    if (res === 'loading' || res.status !== 'ok') return null;
    const p = res.points, n = p.length;
    const x = (i: number) => PL + (i * (W - PL - PR)) / Math.max(1, n - 1);
    const y = (v: number) => PT + ((100 - v) * (H - PT - PB)) / 100;
    const line = p.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.v).toFixed(1)}`).join('');
    const area = `${line}L${x(n - 1)} ${H - PB}L${x(0)} ${H - PB}Z`;
    const peak = p.reduce((b, d, i) => (d.v > p[b].v ? i : b), 0);
    const full = p.filter((d) => !d.partial).map((d) => d.v);
    const recent = avg(full.slice(-4)), yearAgo = avg(full.slice(0, 4));
    const last8 = avg(full.slice(-8)), prev8 = avg(full.slice(-16, -8));
    const dir = prev8 === 0 ? (last8 > 0 ? 'Rising' : 'Steady') : last8 > prev8 * 1.1 ? 'Rising' : last8 < prev8 * 0.9 ? 'Falling' : 'Steady';
    const change = yearAgo > 0 ? Math.round(((recent - yearAgo) / yearAgo) * 100) : null;
    const ticks = p.map((d, i) => ({ i, d })).filter(({ d, i }) => i > 0 && mon(d.t) !== mon(p[i - 1].t)).filter((_, k) => k % 2 === 0);
    return { p, n, x, y, line, area, peak, dir, change, mean: Math.round(avg(full)), ticks };
  }, [res]);

  if (res !== 'loading' && res.status === 'not_connected') return null;
  return (
    <section className="trendCard" id="trends" aria-labelledby="trendH">
      <p className="trendKick"><span className="trendLive" aria-hidden="true" /> Google Trends · last 12 months</p>
      <h2 id="trendH">How interest in “{query.q}” moved</h2>
      <p className="note">{res !== 'loading' && res.geoLabel !== 'India' ? `Searches in ${res.geoLabel}` : 'Searches across India'}, week by week. 100 is the busiest week of the year.</p>

      {res === 'loading' && <div className="trendSkel" role="status" aria-label="Loading Google Trends"><span /></div>}
      {res !== 'loading' && res.status === 'error' && (
        <p className="note pad" role="status">{res.message} {<button type="button" className="lnk" onClick={load}>Try again</button>}</p>
      )}
      {res !== 'loading' && res.status === 'empty' && <p className="note pad">Not enough people searched for this in the last 12 months for Google Trends to draw a line.</p>}

      {m && (
        <>
          <ul className="trendStats">
            <li className="ts1"><small>Busiest week</small><b>{wk(m.p[m.peak].t)}</b></li>
            <li className={'ts2' + (m.change == null ? '' : m.change >= 0 ? ' up' : ' down')}><small>Now vs a year ago</small><b>{m.change == null ? 'New this year' : `${m.change >= 0 ? '▲ +' : '▼ −'}${Math.abs(m.change)}%`}</b></li>
            <li className="ts3"><small>12-month average</small><b>{m.mean} / 100</b></li>
            <li className={'ts4 ' + m.dir.toLowerCase()}><small>Last 2 months</small><b>{m.dir === 'Rising' ? '↗ Rising' : m.dir === 'Falling' ? '↘ Falling' : '→ Steady'}</b></li>
          </ul>
          <figure className="trendFig">
            <svg viewBox={`0 0 ${W} ${H}`} className="trendSvg" role="img"
              aria-label={`Google Trends for ${query.q}: busiest week ${wk(m.p[m.peak].t)}, average ${m.mean} out of 100, ${m.dir.toLowerCase()} over the last two months.`}
              onMouseLeave={() => setHover(null)}>
              <defs>
                <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#E07A5F" stopOpacity=".42" />
                  <stop offset="60%" stopColor="#F2CC8F" stopOpacity=".25" />
                  <stop offset="100%" stopColor="#F2CC8F" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="trendLine" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0%" stopColor="#2F6B53" /><stop offset="60%" stopColor="#C4572F" /><stop offset="100%" stopColor="#A34732" />
                </linearGradient>
              </defs>
              {[0, 50, 100].map((v) => (
                <g key={v}><line x1={PL} x2={W - PR} y1={m.y(v)} y2={m.y(v)} className="trendGrid" /><text x={PL - 8} y={m.y(v) + 4} textAnchor="end" className="trendAx">{v}</text></g>
              ))}
              {m.ticks.map(({ i, d }) => <text key={i} x={m.x(i)} y={H - 8} textAnchor="middle" className="trendAx">{mon(d.t)}</text>)}
              <path d={m.area} fill="url(#trendFill)" className="trendArea" />
              <path d={m.line} fill="none" stroke="url(#trendLine)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" className="trendPath" pathLength={1} />
              <g className="trendPeak">
                <circle cx={m.x(m.peak)} cy={m.y(m.p[m.peak].v)} r={12} className="trendPulse" />
                <circle cx={m.x(m.peak)} cy={m.y(m.p[m.peak].v)} r={5.5} className="trendDot" />
              </g>
              {hover != null && (
                <g pointerEvents="none">
                  <line x1={m.x(hover)} x2={m.x(hover)} y1={PT} y2={H - PB} className="trendCursor" />
                  <circle cx={m.x(hover)} cy={m.y(m.p[hover].v)} r={5} className="trendDot" />
                  <g transform={`translate(${Math.min(Math.max(m.x(hover) - 75, PL), W - PR - 150)} 2)`}>
                    <rect width={150} height={24} rx={6} className="trendTipBox" />
                    <text x={75} y={16} textAnchor="middle" className="trendTipTxt">{wk(m.p[hover].t)} · {m.p[hover].v}</text>
                  </g>
                </g>
              )}
              {m.p.map((_, i) => (
                <rect key={i} x={m.x(i) - (W - PL - PR) / m.n / 2} y={PT} width={(W - PL - PR) / m.n} height={H - PT - PB} fill="transparent" onMouseEnter={() => setHover(i)} />
              ))}
            </svg>
          </figure>
          <details className="trendData">
            <summary>See the weekly numbers</summary>
            <div className="scroll" tabIndex={0} role="region" aria-label="Weekly Google Trends numbers">
              <table className="rsTable">
                <thead><tr><th scope="col">Week</th><th scope="col">Interest (0–100)</th></tr></thead>
                <tbody>{m.p.map((d) => <tr key={d.t}><td>{d.label}{d.partial ? ' (so far)' : ''}</td><td>{d.v}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
