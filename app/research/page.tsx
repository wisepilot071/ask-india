import type { Metadata } from 'next';
import Link from 'next/link';
import { CATEGORIES, COLLECTIONS, allBrands } from '@/lib/research';

export const metadata: Metadata = {
  title: 'Free research index: what India asks about brands — Ask India',
  description: 'Free market research on what people in India search about well-known brands in travel, education, finance, food, auto, tech, media and more.',
};

export default function ResearchIndex() {
  const brands = allBrands();
  return (
    <main>
      <section className="hero band">
        <div className="wrap">
          <p><Link href="/" className="back">← Run your own search</Link></p>
          <h1>Ask India Research Index</h1>
          <p className="lede">Free market research on {brands.length} brands India searches for. Pick a collection to see every brand in it, then open a brand to see the questions people ask about it.</p>
          <div className="kpis">
            <div><b>{COLLECTIONS.length}</b><span>Collections</span></div>
            <div><b>{brands.length}</b><span>Brands tracked</span></div>
            <div><b>{CATEGORIES.length}</b><span>Categories</span></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          <p className="note" style={{ maxWidth: '80ch' }}>Working on a pitch, a competitor study or a college case? Each brand page shows the questions, comparisons and searches around that brand across India, with monthly volumes when live data has been collected. Pages show the date their data was collected.</p>
          <nav className="catNav" aria-label="Categories">{CATEGORIES.map((c) => <a key={c} href={`#${c.toLowerCase()}`}>{c}</a>)}</nav>
          {CATEGORIES.map((cat) => (
            <div key={cat} id={cat.toLowerCase()} className="catBlock">
              <h2>{cat}</h2>
              <div className="cgrid">
                {COLLECTIONS.filter((c) => c.category === cat).map((c) => (
                  <Link key={c.slug} href={`/research/collections/${c.slug}`} className="ccard">
                    <b>{c.title}</b><span>{c.blurb}</span><small>{c.keywords.length} brands →</small>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
