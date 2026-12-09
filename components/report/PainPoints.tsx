'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ReportQuery } from '@/lib/report/types';

type Topic = { topic: string; negative: number; total: number; share: number; products: number };
type Pain = { rank: number; text: string; topic: string; stars: number | null; product: string; productLink: string; link: string | null; date: string | null };
type Res = {
  status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string;
  topics: Topic[]; complaints: Pain[]; products: { title: string; link: string; rating: number | null; reviews: number | null }[]; fetchedAt: string;
};

const NEG = /\b(worst|bad|poor|not (?:working|good|worth|charging|connecting)|stopped|stops|dead|died|broke|broken|defect\w*|damag\w*|issue|issues|problem\w*|waste|useless|disappoint\w*|regret|return\w*|refund|fake|cheap|hurts?|pain\w*|low (?:battery|volume|sound|bass|quality|backup|mic)|too low|disconnect\w*|drops?|lagg?(?:s|ing|y)?|faulty|failed|fails?|never|don'?t buy|not recommended|uncomfortable|loose|falls? out|heat\w*|smell\w*|leak\w*|tear\w*|fade\w*|shrink\w*|small|tight|late|missing|wrong|torn)\b/gi;

/** Wraps the complaint words in a highlighter mark that sweeps in. */
function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, k = 0;
  for (const m of text.matchAll(NEG)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push(<mark key={k} style={{ animationDelay: `${300 + k * 160}ms` }}>{m[0]}</mark>);
    last = m.index! + m[0].length; k++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Top 10 pain points buyers raise in Amazon.in reviews of the keyword's top products. */
export default function PainPoints({ query }: { query: ReportQuery }) {
  const [res, setRes] = useState<Res | 'loading'>('loading');
  const [seen, setSeen] = useState(false);
  const [more, setMore] = useState(false);
  const box = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setRes('loading');
    try {
      const r = await fetch(`/api/report/pain-points?${new URLSearchParams({ q: query.q, region: query.region })}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Reviews did not load.');
      setRes(j);
    } catch (e) {
      setRes({ status: 'error', message: (e as Error).message, topics: [], complaints: [], products: [], fetchedAt: '' });
    }
  }, [query.q, query.region]);
  useEffect(() => { load(); setMore(false); }, [load]);
  useEffect(() => {
    const el = box.current; if (!el) return;
    if (!('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el); return () => io.disconnect();
  }, [res]);

  if (res !== 'loading' && res.status === 'not_connected') return null;
  const ok = res !== 'loading' && res.status === 'ok' ? res : null;
  // The quotes animate in each time they are opened.
  const maxNeg = ok?.topics[0]?.negative || 1;

  return (
    <section className={'pain' + (seen ? ' seen' : '')} id="pain-points" aria-labelledby="painH" ref={box} aria-busy={res === 'loading'}>
      <div className="painPulse" aria-hidden="true" />
      <p className="painKick"><span aria-hidden="true">⚠</span> Pain points</p>
      <h2 id="painH">What buyers complain about in “{query.q}”</h2>
      <p className="painSub">From Amazon.in reviews of the top {ok?.products.length || 3} products for this keyword. Use them to pick what to fix, compare or write about.</p>

      {res === 'loading' && <div className="painSkel" role="status" aria-label="Loading pain points"><span /><span /><span /><span /></div>}
      {res !== 'loading' && res.status === 'error' && <p className="painMsg" role="status">{res.message} <button type="button" className="painLink" onClick={load}>Try again</button></p>}
      {res !== 'loading' && res.status === 'empty' && <p className="painMsg">Buyers on Amazon.in have not raised clear pain points for this keyword yet.</p>}

      {ok && (
        <>
          {ok.topics.length > 0 && (
            <div className="painTopics">
              <h3>Biggest pain points</h3>
              <ol>
                {ok.topics.map((t, i) => (
                  <li key={t.topic}>
                    <span className="painTopic">{t.topic}</span>
                    <span className="painBar" aria-hidden="true"><i style={{ width: `${Math.max(6, (t.negative / maxNeg) * 100)}%`, transitionDelay: `${i * 90}ms` }} /></span>
                    <span className="painNum"><b>{t.negative.toLocaleString('en-IN')}</b> complaints{t.share ? ` · ${t.share}% negative` : ''}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {ok.complaints.length > 0 && (
            <button type="button" className="painMore" aria-expanded={more} aria-controls="painQuotes" onClick={() => setMore((m) => !m)}>
              {more ? 'Hide what buyers said' : `View more: top ${ok.complaints.length} complaints in buyers’ words`} <span aria-hidden="true">{more ? '▴' : '▾'}</span>
            </button>
          )}
          {ok.complaints.length > 0 && more && (
            <div id="painQuotes" className="painQuotes">
              <h3 className="painListH">Top {ok.complaints.length} pain points in buyers’ words</h3>
              <ol className="painList">
                {ok.complaints.map((c, i) => (
                  <li key={c.rank} style={{ animationDelay: `${i * 70}ms` }}>
                    <span className="painRank" aria-hidden="true">{c.rank}</span>
                    <div>
                      <p className="painTags">
                        <span className="painTag">{c.topic}</span>
                        {c.stars != null && <span className="painStars" aria-label={`${c.stars} out of 5 stars`}>{'★'.repeat(c.stars)}<s>{'★'.repeat(5 - c.stars)}</s></span>}
                      </p>
                      <blockquote>“{highlight(c.text)}”</blockquote>
                      <p className="painFrom">
                        On <a href={c.productLink} target="_blank" rel="noopener noreferrer nofollow">{c.product}</a>
                        {c.date ? ` · ${c.date}` : ''}
                        {c.link && <> · <a href={c.link} target="_blank" rel="noopener noreferrer nofollow">Read the review</a></>}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </section>
  );
}
