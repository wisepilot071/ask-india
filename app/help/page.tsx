import type { Metadata } from 'next';
import Link from 'next/link';
import { FAQ } from '@/lib/content';
import { limitsFor } from '@/lib/server-utils';

export const metadata: Metadata = { title: 'Help and FAQ — Ask India', description: 'Answers about Ask India data sources, fair-use limits, published sources, alerts, teams and Content Studio.' };

export const dynamic = 'force-dynamic';

export default function Help() {
  const support = process.env.SUPPORT_EMAIL;
  const anon = limitsFor('anon'), acct = limitsFor('free');
  const yes = (b: boolean) => (b ? 'Yes' : 'No');
  const rows: [string, string | number, string | number][] = [
    ['New topic searches a day', anon.searchesDay, acct.searchesDay],
    ['AI-assistant questions a month', anon.aiSourceMonth, acct.aiSourceMonth],
    ['AI insights a day', anon.insightsDay, acct.insightsDay],
    ['Content Studio drafts a month', anon.articlesMonth, acct.articlesMonth],
    ['Saved projects', anon.projects, acct.projects],
    ['Folders', anon.folders, acct.folders],
    ['Tracked topics (alerts)', anon.alerts, acct.alerts],
    ['Members per team', '–', acct.seats],
    ['Refresh and compare saved projects', yes(anon.compare), yes(acct.compare)],
    ['Search history', yes(anon.history), yes(acct.history)],
  ];
  return (
    <main className="band">
      <div className="page">
        <h1>Help and FAQ</h1>
        <div className="faq">
          {FAQ.map((f) => <details key={f.q} className="card"><summary>{f.q}</summary><p>{f.a}</p></details>)}
        </div>
        <div className="card" id="limits" style={{ marginTop: 18 }}>
          <h2>Fair-use limits</h2>
          <p>Ask India is free: there are no plans, upgrades or payments. These limits protect shared capacity and the paid search-data and AI services behind some features. Opening a cached search, a saved project or a published-source search does not use a search.</p>
          <table className="limitsTable">
            <thead><tr><th>Limit</th><th className="n">Signed out</th><th className="n">Free account</th></tr></thead>
            <tbody>
              {rows.map(([label, a, b]) => <tr key={label}><td>{label}</td><td className="n">{a}</td><td className="n">{b}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="card" style={{ marginTop: 18 }}>
          <h2>Still stuck?</h2>
          <p>{support ? <>Email <a href={`mailto:${support}`}>{support}</a> and include the search or page you were on.</> : 'Contact the person who runs this Ask India site.'}</p>
          <p className="note"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
        </div>
      </div>
    </main>
  );
}
