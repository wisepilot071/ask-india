'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReportQuery } from '@/lib/report/types';

type Item = {
  pos: number; asin: string; title: string; brand: string; sponsored: boolean; price: number | null; oldPrice: number | null;
  rating: number | null; reviews: number | null; badges: string[]; bought: number | null; boughtLabel: string; image: string | null; link: string;
};
type Insights = {
  results: number; organic: number; sponsored: number; adShare: number;
  price: { min: number; median: number; max: number; buckets: { from: number; to: number; count: number }[] } | null;
  avgRating: number | null; medianReviews: number | null; bigReviewShare: number; bestSellers: number; choice: number; deals: number;
  boughtTotal: number; boughtListings: number; brands: { name: string; count: number }[]; leaderShare: number;
  competition: { score: number; level: 'Low' | 'Medium' | 'High' };
};
type Res = { status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string; items: Item[]; insights: Insights | null; read: string | null; fetchedAt: string };

const BRAND_COLORS = ['#FFB347', '#7FD1AE', '#8FB8FF', '#F28DB2', '#C9A7F5', '#5D6B85'];
const rupee = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const compact = (n: number) => (n >= 1e5 ? `${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1).replace(/\.0$/, '')}L` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '')}K` : String(n));
const reduce = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to a number once it scrolls into view. */
function useCountUp(target: number, run: boolean) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (reduce()) { setV(target); return; }
    let raf = 0; const t0 = performance.now(), dur = 1200;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); setV(Math.round(target * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return v;
}

function Gauge({ score, level, run }: { score: number; level: string; run: boolean }) {
  const shown = useCountUp(score, run);
  const angle = -90 + (shown / 100) * 180;
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => [100 + 80 * Math.cos(((a - 180) * Math.PI) / 180), 100 + 80 * Math.sin(((a - 180) * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0} ${y0}A80 80 0 0 1 ${x1} ${y1}`;
  };
  return (
    <svg viewBox="0 0 200 120" className="amzGauge" role="img" aria-label={`Competition ${score} out of 100: ${level}`}>
      <defs>
        <linearGradient id="amzG" x1="0" x2="1"><stop offset="0" stopColor="#7FD1AE" /><stop offset=".5" stopColor="#FFB347" /><stop offset="1" stopColor="#FF6B5B" /></linearGradient>
      </defs>
      <path d={arc(0, 180)} stroke="#FFFFFF1F" strokeWidth={16} fill="none" strokeLinecap="round" />
      <path d={arc(0, 180)} stroke="url(#amzG)" strokeWidth={16} fill="none" strokeLinecap="round" pathLength={100} strokeDasharray={`${shown} 100`} />
      <g transform={`rotate(${angle} 100 100)`}><line x1={100} y1={100} x2={100} y2={34} stroke="#fff" strokeWidth={3} strokeLinecap="round" /></g>
      <circle cx={100} cy={100} r={7} fill="#fff" />
      <text x={100} y={86} textAnchor="middle" className="amzGaugeNum">{shown}</text>
    </svg>
  );
}

/** Amazon.in for the keyword: who holds page 1, what it costs, how much it sells and how hard it is to get in. */
export default function AmazonSnapshot({ query }: { query: ReportQuery }) {
  const [res, setRes] = useState<Res | 'loading'>('loading');
  const [find, setFind] = useState('');
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setRes('loading');
    try {
      const r = await fetch(`/api/report/amazon?${new URLSearchParams({ q: query.q, region: query.region })}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Amazon.in did not answer.');
      setRes(j);
    } catch (e) {
      setRes({ status: 'error', message: (e as Error).message, items: [], insights: null, read: null, fetchedAt: '' });
    }
  }, [query.q, query.region]);
  useEffect(() => { load(); setFind(''); }, [load]);
  // Animations start when the section scrolls into view.
  useEffect(() => {
    const el = box.current; if (!el) return;
    if (!('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(el); return () => io.disconnect();
  }, [res]);

  const ok = res !== 'loading' && res.status === 'ok' && res.insights ? res : null;
  const s = ok?.insights;
  const demand = useCountUp(s?.boughtTotal || 0, seen && !!s);
  const hits = useMemo(() => {
    const t = find.trim().toLowerCase();
    if (!ok || t.length < 2) return null;
    return ok.items.filter((i) => i.asin.toLowerCase() === t || i.title.toLowerCase().includes(t));
  }, [find, ok]);

  if (res !== 'loading' && res.status === 'not_connected') return null;
  const maxBucket = s?.price ? Math.max(...s.price.buckets.map((b) => b.count)) : 1;
  const pos = (n: number) => (s?.price && s.price.max > s.price.min ? ((n - s.price.min) / (s.price.max - s.price.min)) * 100 : 50);

  return (
    <section className={'amz' + (seen ? ' seen' : '')} id="amazon" aria-labelledby="amzH" ref={box} aria-busy={res === 'loading'}>
      <div className="amzGlow" aria-hidden="true" />
      <p className="amzKick"><span aria-hidden="true">◆</span> Amazon.in keyword snapshot</p>
      <h2 id="amzH">Who wins “{query.q}” on Amazon.in</h2>
      <p className="amzSub">Read from Amazon.in’s first results page{ok ? `, ${new Date(ok.fetchedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}. Amazon does not publish search counts, so demand is shown with its own “bought in past month” labels.</p>

      {res === 'loading' && <div className="amzSkel" role="status" aria-label="Loading Amazon.in"><span /><span /><span /></div>}
      {res !== 'loading' && res.status === 'error' && <p className="amzMsg" role="status">{res.message} <button type="button" className="amzLink" onClick={load}>Try again</button></p>}
      {res !== 'loading' && res.status === 'empty' && <p className="amzMsg">Amazon.in shows no products for this keyword.</p>}

      {ok && s && (
        <>
          <div className="amzTop">
            <div className="amzTile amzComp">
              <h3>Competition</h3>
              <Gauge score={s.competition.score} level={s.competition.level} run={seen} />
              <p className={'amzLevel ' + s.competition.level.toLowerCase()}>{s.competition.level}</p>
              <p className="amzFine">{s.medianReviews != null ? `Typical page-1 product has ${s.medianReviews.toLocaleString('en-IN')} ratings` : 'Few ratings on page 1'}</p>
            </div>
            <div className="amzTile amzDemand">
              <h3>Demand on page 1</h3>
              {s.boughtTotal > 0 ? (
                <>
                  <p className="amzBig" aria-label={`${s.boughtTotal.toLocaleString('en-IN')} plus bought in the past month`}>{demand.toLocaleString('en-IN')}+</p>
                  <p className="amzFine">bought in the past month, across {s.boughtListings} of {s.results} listings (Amazon’s own labels, a lower bound)</p>
                </>
              ) : (
                <><p className="amzBig">—</p><p className="amzFine">Amazon shows no “bought in past month” labels here today</p></>
              )}
            </div>
            <div className="amzTile amzPrice">
              <h3>Price on page 1</h3>
              {s.price ? (
                <>
                  <div className="amzHist" aria-hidden="true">
                    {s.price.buckets.map((b, i) => <i key={i} style={{ height: `${Math.max(6, (b.count / maxBucket) * 100)}%`, transitionDelay: `${i * 70}ms` }} title={`${rupee(b.from)}–${rupee(b.to)}: ${b.count}`} />)}
                  </div>
                  <div className="amzRange" aria-hidden="true"><span className="amzPin" style={{ left: `${pos(s.price.median)}%` }} /></div>
                  <p className="amzRangeTxt"><span>{rupee(s.price.min)}</span><b>Typical {rupee(s.price.median)}</b><span>{rupee(s.price.max)}</span></p>
                </>
              ) : <p className="amzFine">No prices shown on page 1</p>}
            </div>
          </div>

          <div className="amzTile amzBrands">
            <div className="amzRow"><h3>Who holds page 1</h3><p className="amzFine">{s.brands[0] && s.brands[0].name !== 'Others' ? `${s.brands[0].name} has ${s.leaderShare}% of the organic spots` : 'No single brand leads'}</p></div>
            <div className="amzStack" role="img" aria-label={s.brands.map((b) => `${b.name} ${b.count}`).join(', ')}>
              {s.brands.map((b, i) => <span key={b.name} style={{ flexGrow: b.count, background: b.name === 'Others' ? BRAND_COLORS[5] : BRAND_COLORS[i % 5], transitionDelay: `${i * 90}ms` }} />)}
            </div>
            <ul className="amzLegend">
              {s.brands.map((b, i) => <li key={b.name}><i style={{ background: b.name === 'Others' ? BRAND_COLORS[5] : BRAND_COLORS[i % 5] }} aria-hidden="true" />{b.name} <b>{b.count}</b></li>)}
            </ul>
          </div>

          <ul className="amzBadges">
            <li><b>{s.bestSellers}</b> Best seller</li>
            <li><b>{s.choice}</b> Amazon’s Choice</li>
            <li><b>{s.deals}</b> deals running</li>
            <li><b>{s.avgRating ?? '—'}★</b> average rating</li>
            <li><b>{s.adShare}%</b> sponsored listings</li>
          </ul>

          <div className="amzTile amzShelfBox">
            <div className="amzRow">
              <h3>Page 1, in order</h3>
              <label className="amzFind">
                <span>Find your product’s rank</span>
                <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Brand, product name or ASIN" />
              </label>
            </div>
            <p className="amzFindOut" aria-live="polite">
              {hits == null ? 'Type a brand, a word from your product name, or its ASIN to see where it sits.'
                : hits.length ? `Found at ${hits.map((h) => `#${h.pos}${h.sponsored ? ' (ad)' : ''}`).join(', ')} of ${ok.items.length} on page 1.`
                  : `Not on page 1 for “${query.q}” today (${ok.items.length} listings checked).`}
            </p>
            <ol className="amzShelf">
              {ok.items.map((i, k) => {
                const hit = hits?.some((h) => h.pos === i.pos);
                const best = i.badges.some((b) => /best ?seller|choice/i.test(b));
                return (
                  <li key={i.asin || i.pos} className={(i.sponsored ? 'ad ' : '') + (hit ? 'hit ' : '') + (hits && !hit ? 'dim ' : '') + (best ? 'best' : '')} style={{ transitionDelay: `${Math.min(k, 24) * 25}ms` }}>
                    <a href={i.link} target="_blank" rel="noopener noreferrer nofollow" title={i.title}>
                      <span className="amzPos">#{i.pos}</span>
                      {i.image
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={i.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
                        : <span className="amzNoImg" aria-hidden="true">{i.brand.slice(0, 1)}</span>}
                      {i.sponsored && <span className="amzAd">Ad</span>}
                      {best && <span className="amzStar" aria-hidden="true">★</span>}
                      <span className="amzShelfTxt">{i.price != null ? rupee(i.price) : ''}{i.rating ? ` · ${i.rating}★` : ''}</span>
                      <span className="sr">{i.title}{i.sponsored ? ', sponsored' : ''} (opens Amazon.in)</span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>

          {ok.read && (
            <div className="amzRead">
              <span className="amzReadIcon" aria-hidden="true">✦</span>
              <div><h3>Quick read</h3><p>{ok.read}</p></div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
