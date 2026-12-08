'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LANGS, REGIONS } from '@/lib/shared';
import { FamilyIcon, SourceIcon } from './report/SourceIcon';
import type { SourceId } from '@/lib/report/types';

const EXAMPLES = ['toys', 'second hand books', 'upsc coaching', 'electric scooter', 'cloud kitchen'];
const SHOWN: SourceId[] = ['google', 'youtube', 'google_shopping', 'bing', 'duckduckgo', 'gemini'];

export default function HomeSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All India');
  const [lang, setLang] = useState(LANGS[0].label);
  const go = (kw: string) => {
    const k = kw.trim();
    if (k.length < 2) return;
    const u = new URLSearchParams({ q: k });
    if (region !== 'All India') u.set('region', region);
    if (lang !== LANGS[0].label) u.set('lang', lang);
    router.push('/report?' + u.toString());
  };
  return (
    <main>
      <section className="home">
        <div className="homeIn">
          <p className="eyebrow">Free for students</p>
          <h1>See what India asks about any topic</h1>
          <p className="lede2">What people type into Google, YouTube, Google Shopping, Bing and DuckDuckGo, and how they ask AI assistants, each marked with where it came from. Free, no sign-up.</p>
          <form className="homeForm" role="search" onSubmit={(e) => { e.preventDefault(); go(q); }}>
            <div className="homeQ">
              <label className="sr" htmlFor="hq">Topic or keyword</label>
              <input id="hq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a topic, e.g. toys" maxLength={60} autoComplete="off" />
              <button className="btn pri">Search</button>
            </div>
            <div className="homeOpts">
              <label>Place<select className="f" value={region} onChange={(e) => setRegion(e.target.value)}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              <label>Language<select className="f" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select></label>
            </div>
          </form>
          <p className="tryRow"><span className="note">Try</span>{EXAMPLES.map((x) => <button key={x} type="button" className="chip" onClick={() => go(x)}>{x}</button>)}</p>
          <ul className="srcStrip" aria-label="Sources">
            {SHOWN.map((id) => <li key={id}><SourceIcon id={id} size={22} /></li>)}
          </ul>
        </div>
      </section>
      <section className="homeCards" id="how">
        <div><FamilyIcon id="search" /><h2>Searches and questions</h2><p>What Google, Bing and DuckDuckGo suggest after who, what, how, kya, kaise, vs, for and every letter of the alphabet.</p></div>
        <div><FamilyIcon id="ai" /><h2>AI prompts</h2><p>How people might ask an AI assistant about your topic. Get a real AI answer and see its tone and the brands it names.</p></div>
        <div><FamilyIcon id="shopping" /><h2>Shopping and video</h2><p>What people type into Google Shopping and YouTube, so you see buying questions and how-to searches.</p></div>
        <div><FamilyIcon id="all" /><h2>Write and cite</h2><p>Turn any question into a draft, then <Link href="/sources">find published sources</Link> to back it up.</p></div>
      </section>
      <p className="homeMore note">Need something else? <Link href="/?mode=site">Analyse a website</Link> · <Link href="/research">Research index</Link> · <Link href="/help">Help</Link></p>
    </main>
  );
}
