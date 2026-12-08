import type { Metadata } from 'next';
import Link from 'next/link';
import { FEATURES } from '@/lib/content';

export const metadata: Metadata = { title: 'Features — Ask India', description: 'Everything Ask India does: question research, website analysis, the question wheel, compare over time, alerts, Content Studio, teams and exports.' };

export default function Features() {
  return (
    <main>
      <section className="hero band">
        <div className="wrap">
          <h1>Everything you need to research what India <em>asks</em></h1>
          <p className="lede">From one topic to a full picture of demand, and from a single question to a published draft.</p>
          <p><Link className="go" href="/" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Start a free search</Link> <Link className="btn" href="/sources">Find published sources</Link></p>
        </div>
      </section>
      <section className="band">
        <div className="wrap fgrid">
          {FEATURES.map((f) => (
            <article key={f.id} id={f.id} className="card feat">
              <h2>{f.h}</h2>
              <p>{f.p}</p>
              <span className="pill2">{f.access}</span>
              {f.id === 'alerts' && <p><Link href="/features/alerts">How alerts work →</Link></p>}
              {f.id === 'studio' && <p><Link href="/studio">Open Content Studio →</Link></p>}
              {f.id === 'index' && <p><Link href="/research">Browse the index →</Link></p>}
              {f.id === 'website' && <p><Link href="/?mode=site">Analyse a website →</Link></p>}
              {f.id === 'team' && <p><Link href="/team">Set up a team →</Link></p>}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
