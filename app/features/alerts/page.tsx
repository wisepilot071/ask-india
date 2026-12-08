import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Listening alerts — Ask India', description: 'Get a weekly email with the new questions people in India start asking about the topics and brands you track.' };

const USES = [
  { h: 'Brand reputation', p: 'Know when new worries, complaints or comparisons start appearing next to your brand or product name.' },
  { h: 'Competitor moves', p: 'Track a competitor and see the questions their launches, price changes and outages create.' },
  { h: 'Seasonal demand', p: 'Catch festive, exam-season and monsoon questions as they start, not after they peak.' },
  { h: 'Content pipeline', p: 'Every new question is a post, video or FAQ entry waiting to be written. Send it to Content Studio.' },
];

export default function AlertsFeature() {
  return (
    <main>
      <section className="hero band">
        <div className="wrap">
          <p><Link href="/features" className="back">← All features</Link></p>
          <h1>Listening <em>alerts</em></h1>
          <p className="lede">Search data is a snapshot. Alerts keep watching: pick a topic and Ask India checks it every week, then emails you the questions people have started asking since last time.</p>
          <p><Link className="go" href="/alerts" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Set up an alert</Link></p>
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          <div className="steps">
            <div><b>1. Pick a topic</b>A keyword or brand, with the region, language and source you care about.</div>
            <div><b>2. Weekly check</b>Every Monday morning (IST) Ask India collects the searches again and compares them with last time.</div>
            <div><b>3. Email digest</b>One email lists the new questions for all your topics. No news, no email.</div>
            <div><b>4. Act on it</b>Open the topic in the explorer, save it, or turn a question into a draft.</div>
          </div>
          <h2 className="ph2">How teams use alerts</h2>
          <div className="fgrid">{USES.map((u) => <div key={u.h} className="card feat"><h3>{u.h}</h3><p>{u.p}</p></div>)}</div>
          <p className="note" style={{ marginTop: 16 }}>A free account can track up to 5 topics. See the <Link href="/help#limits">fair-use limits</Link>.</p>
        </div>
      </section>
    </main>
  );
}
