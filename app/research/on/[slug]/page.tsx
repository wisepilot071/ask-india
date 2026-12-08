import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ResearchResults from '@/components/ResearchResults';
import { COLLECTIONS, RESEARCH_QUERY, allBrands, findBrand } from '@/lib/research';
import { readAnyCache } from '@/lib/search-core';
import { flatRows, normKeyword } from '@/lib/shared';

export const revalidate = 3600;

export function generateStaticParams() { return allBrands().map((b) => ({ slug: b.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = findBrand((await params).slug);
  return b ? { title: `${b.keyword}: questions people in India ask — Ask India`, description: `Free customer and market research: what people in India search about ${b.keyword}.` } : {};
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const b = findBrand((await params).slug);
  if (!b) notFound();
  const keyword = normKeyword(b.keyword);
  const q = { keyword, ...RESEARCH_QUERY };
  const hit = await readAnyCache(q);
  const data = hit?.data || null;
  const cols = COLLECTIONS.filter((c) => b.collections.includes(c.slug));
  return (
    <main>
      <section className="band slim">
        <div className="wrap">
          <p className="crumbs"><Link href="/research">Research</Link>{cols.map((c) => <span key={c.slug}> · <Link href={`/research/collections/${c.slug}`}>{c.title}</Link></span>)}</p>
          {!hit && (
            <div className="card warnCard">
              <b>This brand hasn’t been researched yet.</b> Ask India has no collected searches about {b.keyword}, and does not show invented ones.
              {' '}<Link className="btn pri" href={`/?q=${encodeURIComponent(keyword)}`}>Run a live search for {b.keyword}</Link>
            </div>
          )}
          {hit && data && <ResearchResults data={data} dataType={hit.dataType} query={q} fetchedAt={hit.fetchedAt} diff={hit.diff} />}
          <p className="note" style={{ marginTop: 18 }}>{flatRows(data).length} searches shown. <Link href={`/sources?q=${encodeURIComponent(keyword)}`}>Find published sources</Link>. <Link href={`/?q=${encodeURIComponent(keyword)}`}>Open in the explorer</Link> to filter, save, hide items, get AI insights or track this brand weekly.</p>
        </div>
      </section>
    </main>
  );
}
