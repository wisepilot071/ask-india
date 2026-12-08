import type { Metadata } from 'next';
import Link from 'next/link';
import { FAQ } from '@/lib/content';

export const metadata: Metadata = { title: 'Help and FAQ — Khojbin', description: 'Answers about Khojbin data sources, limits, plans, alerts, teams and Content Studio.' };

export default function Help() {
  const support = process.env.SUPPORT_EMAIL;
  return (
    <main className="band">
      <div className="page">
        <h1>Help and FAQ</h1>
        <div className="faq">
          {FAQ.map((f) => <details key={f.q} className="card"><summary>{f.q}</summary><p>{f.a}</p></details>)}
        </div>
        <div className="card" style={{ marginTop: 18 }}>
          <h2>Still stuck?</h2>
          <p>{support ? <>Email <a href={`mailto:${support}`}>{support}</a> and include the search or page you were on.</> : 'Contact the person who runs this Khojbin site.'}</p>
          <p className="note"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
        </div>
      </div>
    </main>
  );
}
