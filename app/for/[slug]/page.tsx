import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { USE_CASES } from '@/lib/content';

export function generateStaticParams() { return USE_CASES.map((u) => ({ slug: u.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const u = USE_CASES.find((x) => x.slug === slug);
  return u ? { title: `Ask India for ${u.title}`, description: u.intro } : {};
}

export default async function UseCase({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = USE_CASES.find((x) => x.slug === slug);
  if (!u) notFound();
  return (
    <main>
      <section className="hero band">
        <div className="wrap">
          <p className="note" style={{ color: '#c9c7ff' }}>Ask India for {u.title}</p>
          <h1>{u.headline}</h1>
          <p className="lede">{u.intro}</p>
          <p><Link className="go" href="/" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Try a free search</Link> <Link className="btn" href="/sources">Find published sources</Link></p>
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          <div className="fgrid">{u.points.map((p) => <div key={p.h} className="card feat"><h2>{p.h}</h2><p>{p.p}</p></div>)}</div>
          <h2 className="ph2">Try one of these</h2>
          <div className="chips2">{u.examples.map((e) => <Link key={e} href={`/?q=${encodeURIComponent(e)}`}>{e}</Link>)}</div>
          <h2 className="ph2">Other ways people use Ask India</h2>
          <div className="chips2">{USE_CASES.filter((x) => x.slug !== u.slug).map((x) => <Link key={x.slug} href={`/for/${x.slug}`}>{x.title}</Link>)}</div>
        </div>
      </section>
    </main>
  );
}
