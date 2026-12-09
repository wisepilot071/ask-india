'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LANGS, REGIONS } from '@/lib/shared';
import { SOURCE_LABEL, type SourceId } from '@/lib/report/types';
import { SourceMarker } from './report/SourceMarker';
import RecentSearches from './RecentSearches';

const EXAMPLES = {
  topic: ['toys', 'second hand books', 'upsc coaching', 'electric scooter', 'cloud kitchen'],
  sources: ['Do electronic toys improve preschool learning?', 'screen time and sleep in Indian adolescents', 'mid-day meal scheme school attendance'],
};
const SHOWN: SourceId[] = ['google', 'youtube', 'google_shopping', 'bing', 'duckduckgo', 'amazon'];

export default function HomeSearch() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All India');
  const [lang, setLang] = useState(LANGS[0].label);
  const [mode, setMode] = useState<'topic' | 'sources'>('topic');
  const [going, setGoing] = useState('');
  const go = (kw: string) => {
    const k = kw.trim();
    if (k.length < 2) { input.current?.focus(); return; }
    setGoing(k);
    if (mode === 'sources') {
      const doi = k.match(/10\.\d{4,9}\/\S+/);
      router.push(doi ? '/sources?doi=' + encodeURIComponent(doi[0]) : '/sources?q=' + encodeURIComponent(k));
      return;
    }
    const u = new URLSearchParams({ q: k });
    if (region !== 'All India') u.set('region', region);
    if (lang !== LANGS[0].label) u.set('lang', lang);
    router.push('/report?' + u.toString());
  };
  const pick = (m: 'topic' | 'sources') => { setMode(m); setGoing(''); };
  return (
    <main className="homePage">
      <section className="home" aria-labelledby="homeH">
        <div className="homeIn">
          <p className="eyebrow">A free research desk for students in India</p>
          <h1 id="homeH">What are you researching?</h1>
          <p className="lede2">Start from what people in India search, or go straight to published research. Keep the passages that answer your question, and export a brief with references.</p>

          <form className="homeForm" role="search" aria-label="Start your research" onSubmit={(e) => { e.preventDefault(); go(q); }}>
            <fieldset className="homeMode">
              <legend className="sr">What do you want to do?</legend>
              <label className={mode === 'topic' ? 'on' : ''}>
                <input type="radio" name="mode" checked={mode === 'topic'} onChange={() => pick('topic')} />
                <b>Explore a topic</b><small>What people in India search and ask</small>
              </label>
              <label className={mode === 'sources' ? 'on' : ''}>
                <input type="radio" name="mode" checked={mode === 'sources'} onChange={() => pick('sources')} />
                <b>Find academic sources</b><small>Papers and reports, or paste a DOI</small>
              </label>
            </fieldset>
            <div className="homeQ">
              <label className="sr" htmlFor="hq">{mode === 'topic' ? 'Topic or keyword' : 'Research question, keywords or DOI'}</label>
              <input ref={input} id="hq" value={q} onChange={(e) => setQ(e.target.value)} placeholder={mode === 'topic' ? 'A topic, e.g. toys' : 'A question, keywords or a DOI'} maxLength={mode === 'topic' ? 60 : 300} autoComplete="off" enterKeyHint="search" />
              <button className="btn pri" disabled={!!going}>{going ? 'Opening…' : mode === 'topic' ? 'Explore' : 'Find sources'}</button>
            </div>
            {mode === 'topic' && (
              <div className="homeOpts">
                <label>Place<select className="f" value={region} onChange={(e) => setRegion(e.target.value)}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
                <label>Language<select className="f" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select></label>
              </div>
            )}
            <div className="tryRow">
              <span className="tryLbl" id="tryL">Try</span>
              <ul aria-labelledby="tryL">
                {EXAMPLES[mode].map((x) => <li key={x}><button type="button" className="chip" onClick={() => { setQ(x); go(x); }}>{x}</button></li>)}
              </ul>
            </div>
          </form>
          <p className="homeAlt">Researching a company? <Link href="/?mode=site">Analyse a website</Link></p>
        </div>
      </section>

      <RecentSearches />

      <section className="homeHow" aria-labelledby="howH" id="how">
        <div className="homeHowIn">
          <h2 id="howH">How a project comes together</h2>
          <ol className="steps3">
            <li><span className="stepN">1</span><h3>See what people ask</h3><p>Autocomplete suggestions from search boxes, grouped into questions, comparisons and A–Z. Each row names its source and when it was fetched.</p></li>
            <li><span className="stepN">2</span><h3>Find the research</h3><p>Look up papers in OpenAlex and Crossref, check access and retraction notices, and save the ones you will read.</p></li>
            <li><span className="stepN">3</span><h3>Keep the evidence</h3><p>Save the exact passage behind each point. Ask India checks it word for word, then exports a brief with references.</p></li>
          </ol>
          <div className="homeSrc">
            <p className="note">Suggestions come from</p>
            <ul>{SHOWN.map((id) => <li key={id}><SourceMarker id={id} /> {id === 'amazon' ? 'Amazon India' : SOURCE_LABEL[id]}</li>)}<li><span className="mkW" aria-hidden="true" /> Wikipedia article views</li></ul>
            <p className="note">No search volumes or estimates. A number is shown only when a source returned it.</p>
          </div>
          <p className="homeMore"><Link href="/workspace">Your research projects</Link><span aria-hidden="true"> · </span><Link href="/sources">Find academic sources</Link><span aria-hidden="true"> · </span><Link href="/help">Help</Link></p>
        </div>
      </section>
    </main>
  );
}
