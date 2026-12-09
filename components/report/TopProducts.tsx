'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReportQuery } from '@/lib/report/types';

type Product = { rank: number; name: string; brand: string; price: string | null; store: string; why: string; link: { label: string; url: string }; image?: string | null; asin?: string; pos?: number };
type PageItem = { pos: number; asin: string; title: string; sponsored: boolean };
type Result = { status: 'ok' | 'empty' | 'error' | 'not_connected'; message?: string; products: Product[]; sources: { title: string; url: string }[]; generatedAt: string; model: string | null; page?: PageItem[] };

const TINTS = ['#E3EEE7', '#F6E3DC', '#F4E9C8', '#E2E8F4', '#EDE3F1'];
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Popular products in Indian stores for the topic. Found by an AI model using Google Search; not a sales ranking. */
type Store = 'all' | 'amazon';
const STORE_TABS: { id: Store; label: string }[] = [{ id: 'all', label: 'All stores' }, { id: 'amazon', label: 'Amazon.in' }];

export default function TopProducts({ query }: { query: ReportQuery }) {
  const [store, setStore] = useState<Store>('all');
  const [res, setRes] = useState<Result | 'loading'>('loading');
  const [find, setFind] = useState('');
  const load = useCallback(async () => {
    setRes('loading');
    try {
      const u = new URLSearchParams({ q: query.q, region: query.region });
      if (store === 'amazon') u.set('store', 'amazon');
      const r = await fetch('/api/report/products?' + u.toString());
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not load products.');
      setRes(j);
    } catch (e) {
      setRes({ status: 'error', message: (e as Error).message, products: [], sources: [], generatedAt: new Date().toISOString(), model: null });
    }
  }, [query.q, query.region, store]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setFind(''); }, [query.q, store]);

  // Rank finder (Amazon.in): matches a brand, words from the product name, or an ASIN against Amazon's page 1.
  const hits = useMemo(() => {
    const t = find.trim().toLowerCase();
    if (res === 'loading' || !res.page || t.length < 2) return null;
    const words = t.split(/\s+/);
    return res.page.filter((i) => i.asin.toLowerCase() === t || words.every((w) => i.title.toLowerCase().includes(w)));
  }, [find, res]);
  const hitAsins = new Set(hits?.map((h) => h.asin) || []);

  return (
    <section className="prodCard" aria-labelledby="prodH" id="products" aria-busy={res === 'loading'}>
      <div className="prodHead">
        <div>
          <h2 id="prodH">Top 10 products in India</h2>
          <p className="note">{store === 'amazon' ? 'Top results on Amazon.in' : 'Top products in Indian stores'} for “{query.q}”{store === 'all' && query.region !== 'All India' ? `, for a shopper in ${query.region}` : ''}.</p>
        </div>
        <div className="prodSwitch" role="group" aria-label="Which store">
          {STORE_TABS.map((t) => (
            <button key={t.id} type="button" className={'prodTab' + (store === t.id ? ' on' : '') + (t.id === 'amazon' ? ' amzTab' : '')} aria-pressed={store === t.id} onClick={() => setStore(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>

      {res === 'loading' && (
        <ol className="prodRow" aria-label="Loading products">
          {Array.from({ length: 6 }, (_, i) => <li key={i} className="prod ghost" aria-hidden="true"><span className="prodImg" /><span className="skelLine" /><span className="skelLine short" /></li>)}
        </ol>
      )}
      {res !== 'loading' && (res.status === 'error' || res.status === 'not_connected') && (
        <p className="note pad" role="status">{res.message} {res.status === 'error' && <button type="button" className="lnk" onClick={load}>Try again</button>}</p>
      )}
      {res !== 'loading' && res.status === 'empty' && <p className="note pad">No products came up for this topic. It may not be something people buy.</p>}
      {res !== 'loading' && res.status === 'ok' && (
        <>
          {store === 'amazon' && res.page && (
            <div className="rankFind">
              <label>
                <span>Find your product’s rank on Amazon.in</span>
                <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Brand, product name or ASIN" />
              </label>
              <p aria-live="polite">
                {hits == null ? 'Type a brand, words from your product name, or its ASIN.'
                  : hits.length ? `Found at ${hits.slice(0, 6).map((h) => `#${h.pos}${h.sponsored ? ' (ad)' : ''}`).join(', ')} of ${res.page.length} on Amazon.in page 1${hits.some((h) => !h.sponsored && res.products.some((p) => p.asin === h.asin)) ? '' : ', outside the top 10 below'}.`
                    : `Not on Amazon.in page 1 for “${query.q}” today (${res.page.length} listings checked).`}
              </p>
            </div>
          )}
          <ol className="prodRow">
            {res.products.map((p, i) => (
              <li key={store + p.name} className={'prod' + (hits && p.asin ? (hitAsins.has(p.asin) ? ' hit' : ' dim') : '')} style={{ animationDelay: `${Math.min(i, 9) * 30}ms` }}>
                <span className={'prodImg' + (p.image ? ' photo' : '')} style={{ background: p.image ? '#fff' : TINTS[i % TINTS.length] }} aria-hidden="true">
                  {p.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    : <b>{(p.brand || p.name).slice(0, 1).toUpperCase()}</b>}
                  <i>#{p.rank}</i>
                  {p.pos && p.pos !== p.rank && <em title="Position on Amazon.in page 1, ads included">Amazon #{p.pos}</em>}
                </span>
                <span className="prodRank sr">Rank {p.rank}</span>
                <a className="prodName" href={p.link.url} target="_blank" rel="noopener noreferrer nofollow" title={p.name}>{p.name}<span className="sr"> ({p.link.label}, opens in a new tab)</span></a>
                {p.brand && <span className="prodBrand">{p.brand}</span>}
                {p.price ? <span className="prodPrice">{p.price}</span> : <a className="prodCheck" href={p.link.url} target="_blank" rel="noopener noreferrer nofollow">See today’s price<span className="sr"> for {p.name} on {p.link.label}</span> ↗</a>}
                <span className="prodStore">{p.store}</span>
                {p.why && <span className="prodWhy">{p.why}</span>}
              </li>
            ))}
          </ol>
          <p className="note prodNote">
            {res.products.some((p) => p.price) ? `Prices as listed on ${day(res.generatedAt)}. ` : ''}Tap a product to see it in the store.
          </p>
        </>
      )}
    </section>
  );
}
