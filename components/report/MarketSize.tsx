'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReportQuery } from '@/lib/report/types';

type Figure = { year: number; kind: 'reported' | 'forecast'; text: string; currency: 'USD' | 'INR'; value: number };
type Source = { title: string; publisher: string; url: string; snippet: string };
type Estimate = { source: Source; figures: Figure[]; cagr: { text: string; value: number } | null };
type Bullet = { text: string; source: Source };
type Market = { name: string; query: string; primary: Estimate | null; others: Estimate[]; outlook: Bullet[]; drivers: Bullet[]; risks: Bullet[]; questions: { q: string; a: string; source: Source | null }[] };
type Res = { status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string; sector: Market | null; industry: Market | null; fetchedAt: string };

const reduce = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** ₹ crore or USD billion, written the way Indian readers expect. */
function money(v: number, cur: 'USD' | 'INR') {
  if (cur === 'INR') return v >= 1e5 ? `₹${(v / 1e5).toFixed(v >= 1e6 ? 0 : 2).replace(/\.?0+$/, '')} lakh crore` : `₹${Math.round(v).toLocaleString('en-IN')} crore`;
  return v >= 1 ? `$${v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 1 : 2).replace(/\.?0+$/, '')} bn` : `$${Math.round(v * 1000)} mn`;
}

/** Yearly path between the published figures, compounding from one to the next (the growth the publisher reports). */
function pathOf(figs: Figure[]) {
  const pts: { year: number; value: number; published: Figure | null }[] = [];
  for (let i = 0; i < figs.length; i++) {
    const a = figs[i], b = figs[i + 1];
    pts.push({ year: a.year, value: a.value, published: a });
    if (!b) break;
    for (let y = a.year + 1; y < b.year; y++) pts.push({ year: y, value: a.value * Math.pow(b.value / a.value, (y - a.year) / (b.year - a.year)), published: null });
  }
  return pts;
}

function useCountUp(target: number, run: boolean) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (reduce()) { setV(target); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1300); setV(target * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const done = setTimeout(() => setV(target), 1600);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [target, run]);
  return v;
}

function Chart({ m, tone, run }: { m: Market; tone: 'sector' | 'industry'; run: boolean }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const e = m.primary!;
  const cur = e.figures[0].currency;
  const figs = e.figures.filter((f) => f.currency === cur);
  const pts = pathOf(figs);
  const W = 520, H = 230, L = 14, R = 14, T = 26, B = 34;
  const minY = pts[0].year, maxY = pts[pts.length - 1].year, span = Math.max(1, maxY - minY);
  const maxV = Math.max(...pts.map((p) => p.value)) * 1.12;
  const x = (y: number) => L + ((y - minY) / span) * (W - L - R);
  const y = (v: number) => T + (1 - v / maxV) * (H - T - B);
  const lastReported = [...figs].reverse().find((f) => f.kind === 'reported');
  const splitYear = lastReported ? lastReported.year : minY;
  const line = (list: typeof pts) => list.map((p, i) => `${i ? 'L' : 'M'}${x(p.year).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
  const solid = pts.filter((p) => p.year <= splitYear);
  const dashed = pts.filter((p) => p.year >= splitYear);
  const area = `${line(pts)}L${x(maxY)} ${H - B}L${x(minY)} ${H - B}Z`;
  const h = hover != null ? pts[hover] : null;
  return (
    <div className="mkChart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${m.name} market in India: ${figs.map((f) => `${f.text} in ${f.year}${f.kind === 'forecast' ? ' (forecast)' : ''}`).join(', ')}. Source: ${e.source.publisher}.`}>
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={tone === 'sector' ? '#3DD6B5' : '#B28CFF'} stopOpacity=".45" /><stop offset="1" stopColor={tone === 'sector' ? '#3DD6B5' : '#B28CFF'} stopOpacity="0" /></linearGradient>
          <linearGradient id={`l${id}`} x1="0" x2="1"><stop offset="0" stopColor={tone === 'sector' ? '#7FF0D6' : '#D7C2FF'} /><stop offset="1" stopColor={tone === 'sector' ? '#3DD6B5' : '#9B6BFF'} /></linearGradient>
        </defs>
        {dashed.length > 1 && <rect className="mkBand" x={x(splitYear)} y={T - 14} width={x(maxY) - x(splitYear)} height={H - B - T + 14} rx={10} />}
        {dashed.length > 1 && <text className="mkBandTxt" x={x(splitYear) + 8} y={T - 2} textAnchor="start">FORECAST</text>}
        {[0.25, 0.5, 0.75].map((k) => <line key={k} x1={L} x2={W - R} y1={T + k * (H - T - B)} y2={T + k * (H - T - B)} className="mkGrid" />)}
        <path d={area} fill={`url(#a${id})`} className={'mkArea' + (run ? ' on' : '')} />
        {solid.length > 1 && <path d={line(solid)} className={'mkLine' + (run ? ' on' : '')} stroke={`url(#l${id})`} pathLength={1} />}
        {dashed.length > 1 && <path d={line(dashed)} className={'mkLine mkDash' + (run ? ' on' : '')} stroke={`url(#l${id})`} />}
        {pts.map((p, i) => (
          <g key={p.year}>
            <rect x={x(p.year) - (W - L - R) / span / 2} y={0} width={(W - L - R) / span} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
            {p.published && <circle cx={x(p.year)} cy={y(p.value)} r={6} className={'mkDot' + (p.published.kind === 'forecast' ? ' fc' : '') + (i === pts.length - 1 ? ' end' : '')} style={{ animationDelay: `${0.5 + i * 0.08}s` }} />}
            {p.published && <text x={Math.min(W - 40, Math.max(40, x(p.year)))} y={y(p.value) - 12} textAnchor="middle" className="mkVal">{money(p.value, cur)}</text>}
          </g>
        ))}
        {figs.map((f) => <text key={f.year} x={Math.min(W - 18, Math.max(18, x(f.year)))} y={H - 12} textAnchor="middle" className="mkYear">{f.year}</text>)}
        {h && <line x1={x(h.year)} x2={x(h.year)} y1={T} y2={H - B} className="mkCross" />}
        {h && <circle cx={x(h.year)} cy={y(h.value)} r={5} className="mkHov" />}
      </svg>
      {h && (
        <p className="mkTip" style={{ left: `${(x(h.year) / W) * 100}%` }} role="status">
          <b>{h.year}</b> {h.published ? `${h.published.text}${h.published.kind === 'forecast' ? ' (forecast)' : ''}` : `about ${money(h.value, cur)}`}
          <small>{h.published ? `Published by ${e.source.publisher}` : 'Between published figures, at the growth rate they imply'}</small>
        </p>
      )}
    </div>
  );
}

function Card({ m, tone, run }: { m: Market | null; tone: 'sector' | 'industry'; run: boolean }) {
  const e = m?.primary;
  const figs = e ? e.figures.filter((f) => f.currency === e.figures[0].currency) : [];
  const now = [...figs].reverse().find((f) => f.kind === 'reported') || figs[0];
  const fut = [...figs].reverse().find((f) => f.kind === 'forecast');
  const shown = useCountUp(now?.value || 0, run && !!now);
  const growth = now && fut && fut.year > now.year ? Math.round((fut.value / now.value - 1) * 100) : null;
  return (
    <article className={'mkCard ' + tone}>
      <p className="mkTag">{tone === 'sector' ? 'Sector' : 'Industry'}</p>
      <h3>{m?.name || '—'}</h3>
      {!e ? (
        <p className="mkNone">No published India market size for {m ? `“${m.name}”` : 'this sector'} came up in search results, so nothing is shown rather than a guess.</p>
      ) : (
        <>
          <div className="mkStats">
            <div><small>Market size {now.year}</small><b className="mkBig" aria-label={now.text}>{money(shown, now.currency)}</b></div>
            {fut && <div><small>Forecast {fut.year}</small><b className="mkFut">{money(fut.value, fut.currency)}</b></div>}
            {(e.cagr || growth != null) && <div><small>{e.cagr ? 'Growth a year (CAGR)' : 'Growth to ' + fut!.year}</small><b className="mkCagr">{e.cagr ? e.cagr.text : `+${growth}%`}</b></div>}
          </div>
          <Chart m={m!} tone={tone} run={run} />
          <p className="mkSrc">Source: <a href={e.source.url} target="_blank" rel="noopener noreferrer nofollow">{e.source.publisher}<span className="sr"> (opens in a new tab)</span> ↗</a> · “{e.source.snippet.length > 170 ? e.source.snippet.slice(0, 170) + '…' : e.source.snippet}”</p>
        </>
      )}
    </article>
  );
}

function Insights({ m, tone }: { m: Market; tone: string }) {
  const list = (title: string, items: Bullet[]) => items.length > 0 && (
    <div className="mkList"><h5>{title}</h5><ul>{items.map((b, i) => <li key={i}>{b.text} <a href={b.source.url} target="_blank" rel="noopener noreferrer nofollow">{b.source.publisher} ↗</a></li>)}</ul></div>
  );
  return (
    <div className={'mkDeep ' + tone}>
      <h4>{tone === 'sector' ? 'Sector' : 'Industry'}: {m.name}</h4>
      {list('Future of this market', m.outlook)}
      {list('What drives demand', m.drivers)}
      {list('What could slow it', m.risks)}
      {m.others.length > 0 && (
        <div className="mkList"><h5>Other published estimates</h5>
          <table className="mkTable">
            <thead><tr><th scope="col">Publisher</th><th scope="col">Figures</th><th scope="col">CAGR</th></tr></thead>
            <tbody>{m.others.map((o) => (
              <tr key={o.source.url}><td><a href={o.source.url} target="_blank" rel="noopener noreferrer nofollow">{o.source.publisher} ↗</a></td><td>{o.figures.map((f) => `${f.text} (${f.year}${f.kind === 'forecast' ? ', forecast' : ''})`).join(' → ')}</td><td>{o.cagr?.text || '—'}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {m.questions.length > 0 && (
        <div className="mkList"><h5>People also ask</h5>
          {m.questions.map((x) => <details key={x.q}><summary>{x.q}</summary><p>{x.a}{x.source && <> <a href={x.source.url} target="_blank" rel="noopener noreferrer nofollow">{x.source.publisher} ↗</a></>}</p></details>)}
        </div>
      )}
    </div>
  );
}

/** Market size and forecast of the keyword's sector and industry in India, from published reports. */
export default function MarketSize({ query }: { query: ReportQuery }) {
  const [res, setRes] = useState<Res | 'loading'>('loading');
  const [seen, setSeen] = useState(false);
  const [deep, setDeep] = useState(false);
  const box = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setRes('loading');
    try {
      const r = await fetch(`/api/report/market?${new URLSearchParams({ q: query.q, region: query.region })}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Market figures did not load.');
      setRes(j);
    } catch (e) {
      setRes({ status: 'error', message: (e as Error).message, sector: null, industry: null, fetchedAt: '' });
    }
  }, [query.q, query.region]);
  useEffect(() => { load(); setDeep(false); }, [load]);
  useEffect(() => {
    const el = box.current; if (!el) return;
    if (!('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el); return () => io.disconnect();
  }, [res]);

  if (res !== 'loading' && res.status === 'not_connected') return null;
  const ok = res !== 'loading' && (res.status === 'ok' || res.status === 'empty') ? res : null;
  const markets = ok ? ([['sector', ok.sector], ['industry', ok.industry]] as const).filter(([, m]) => m) : [];
  const hasDeep = markets.some(([, m]) => m!.outlook.length || m!.drivers.length || m!.risks.length || m!.others.length || m!.questions.length);

  return (
    <section className={'mkSec' + (seen ? ' seen' : '')} id="market" aria-labelledby="mkH" ref={box} aria-busy={res === 'loading'}>
      <div className="mkOrb a" aria-hidden="true" /><div className="mkOrb b" aria-hidden="true" />
      <p className="mkKick"><span aria-hidden="true">◈</span> Market size &amp; forecast · India</p>
      <h2 id="mkH">The market behind “{query.q}”</h2>
      <p className="mkSub">Published market-size figures for the sector and the industry this keyword belongs to. Each number is quoted from the publisher, with a link to the report.</p>

      {res === 'loading' && <div className="mkSkel" role="status" aria-label="Loading market size"><span /><span /></div>}
      {res !== 'loading' && res.status === 'error' && <p className="mkMsg" role="status">{res.message} <button type="button" className="mkLink" onClick={load}>Try again</button></p>}

      {ok && (
        <>
          <div className="mkGridCards">
            {markets.map(([tone, m]) => <Card key={tone} m={m} tone={tone} run={seen} />)}
          </div>
          {hasDeep && (
            <button type="button" className="mkDeepBtn" aria-expanded={deep} aria-controls="mkDeep" onClick={() => setDeep((d) => !d)}>
              <span className="mkSpark" aria-hidden="true">✦</span> {deep ? 'Hide deep insights' : 'Deep insights'} <span aria-hidden="true">{deep ? '▴' : '▾'}</span>
            </button>
          )}
          {deep && (
            <div id="mkDeep" className="mkDeepWrap">
              {markets.map(([tone, m]) => <Insights key={tone} m={m!} tone={tone} />)}
              <p className="mkFine">Figures are quoted word for word from each publisher’s page as it appears in Google results, and only India-market figures are kept. Years between published figures follow the growth rate those figures imply. Forecasts are the publishers’ own projections.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
