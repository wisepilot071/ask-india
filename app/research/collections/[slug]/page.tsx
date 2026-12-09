import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { COLLECTIONS, RESEARCH_QUERY, brandSlug, findCollection } from '@/lib/research';
import { adminClient } from '@/lib/supabase/server';
import { cacheKey } from '@/lib/search-core';
import { flatRows, fmtV, normKeyword, normaliseData } from '@/lib/shared';

export const revalidate = 3600;

export function generateStaticParams() { return COLLECTIONS.map((c) => ({ slug: c.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = findCollection((await params).slug);
  return c ? { title: `${c.title}: what India searches — Ask India`, description: `Free research on ${c.keywords.length} ${c.title.toLowerCase()}: the questions people in India ask about each one.` } : {};
}

/** Count of searches per brand from the shared cache, when the brand has been researched. */
async function counts(keywords: string[]) {
  const admin = adminClient();
  const out = new Map<string, number>();
  if (!admin) return out;
  const keys = keywords.map((k) => ({ k, key: cacheKey({ keyword: normKeyword(k), ...RESEARCH_QUERY }) }));
  const { data } = await admin.from('search_cache').select('key, data').in('key', keys.map((x) => x.key));
  for (const row of data || []) {
    const k = keys.find((x) => x.key === row.key)?.k;
    if (k) out.set(k, flatRows(normaliseData(row.data)).length);
  }
  return out;
}

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = findCollection((await params).slug);
  if (!c) notFound();
  const n = await counts(c.keywords);
  const sorted = [...c.keywords].sort((a, b) => a.localeCompare(b));
  const letters = [...new Set(sorted.map((k) => (/[a-z]/.test(k[0]) ? k[0].toUpperCase() : '#')))];
  return (
    <main>
      <section className="hero band">
        <div className="wrap">
          <p><Link href="/research" className="back">← All research</Link></p>
          <h1>{c.title}</h1>
          <p className="lede">{c.blurb}</p>
          <div className="kpis"><div><b>{c.keywords.length}</b><span>Brands tracked</span></div><div><b>{c.category}</b><span>Category</span></div></div>
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          <nav className="letters" aria-label="Jump to letter">{letters.map((l) => <a key={l} href={`#l-${l}`}>{l}</a>)}</nav>
          {letters.map((l) => {
            const list = sorted.filter((k) => (/[a-z]/.test(k[0]) ? k[0].toUpperCase() : '#') === l);
            return (
              <div key={l} id={`l-${l}`} className="letterBlock">
                <h2><span className="lbadge">{l}</span><small>{list.length} brand{list.length === 1 ? '' : 's'}</small></h2>
                <div className="kgrid">
                  {list.map((k) => (
                    <Link key={k} href={`/research/on/${brandSlug(k)}`} className="kcard">
                      <span>{k}</span><small>{n.has(k) ? `${fmtV(n.get(k)!)} searches` : 'Open'}</small><i aria-hidden="true">→</i>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
