'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { LANGS, REGIONS } from '@/lib/shared';
import { reportHref } from '@/lib/report/query';

type Found = { title: string; url: string; description: string; topics: string[]; method: 'ai' | 'text' };
type State =
  | { kind: 'idle' }
  | { kind: 'loading'; address: string }
  | { kind: 'error'; message: string; signIn: boolean }
  | { kind: 'done'; found: Found };

/** Reads one public page and lists the topics it covers. Each topic opens the normal report, so nothing here is a separate dataset. */
export default function SiteAnalysis() {
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [site, setSite] = useState('');
  const [region, setRegion] = useState('All India');
  const [lang, setLang] = useState(LANGS[0].label);
  const [state, setState] = useState<State>({ kind: 'idle' });

  const analyse = async () => {
    const address = site.trim();
    if (!address) { setState({ kind: 'error', message: 'Type a website address first.', signIn: false }); input.current?.focus(); return; }
    setState({ kind: 'loading', address });
    try {
      const res = await fetch('/api/site-topics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: address }) });
      const j = await res.json();
      if (!res.ok) { setState({ kind: 'error', message: j.error || 'Could not read that website.', signIn: !!j.limit && j.plan === 'anon' }); return; }
      setState({ kind: 'done', found: { title: j.site.title || j.site.url, url: j.site.url, description: j.site.description || '', topics: j.topics || [], method: j.method } });
    } catch {
      setState({ kind: 'error', message: 'Network problem. Check your connection and try again.', signIn: false });
    }
  };

  // Move focus to the result once it is on screen, so keyboard and screen-reader users land on it.
  useEffect(() => { if (state.kind === 'done') heading.current?.focus(); }, [state]);

  const busy = state.kind === 'loading';
  return (
    <main className="homePage sitePage">
      <section className="home" aria-labelledby="siteH">
        <div className="homeIn">
          <p className="eyebrow">Analyse a website</p>
          <h1 id="siteH">What is a website about?</h1>
          <p className="lede2">Give the address of one public page. Ask India reads its title, description and headings, lists the topics it covers, and opens a report for the topic you pick.</p>

          <form className="homeForm" aria-label="Analyse a website" onSubmit={(e) => { e.preventDefault(); analyse(); }}>
            <label className="siteLbl" htmlFor="site">Website address</label>
            <div className="homeQ">
              <input ref={input} id="site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="e.g. yourbusiness.in" maxLength={200} autoComplete="url" inputMode="url" enterKeyHint="go" aria-describedby="siteHint" />
              <button className="btn pri" disabled={busy}>{busy ? 'Reading…' : 'Analyse'}</button>
            </div>
            <p className="note" id="siteHint">One page only. Pages that need sign-in or load their text with JavaScript cannot be read.</p>
            <div className="homeOpts">
              <label>Place for the reports<select className="f" value={region} onChange={(e) => setRegion(e.target.value)}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              <label>Language<select className="f" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select></label>
            </div>
          </form>
          <p className="homeAlt">Researching a topic instead? <Link href="/">Search a topic</Link> or <Link href="/sources">find academic sources</Link></p>
        </div>
      </section>

      <section className="siteOut" aria-live="polite" aria-busy={busy}>
        <div className="siteOutIn">
          {state.kind === 'loading' && (
            <div className="siteCard" role="status">
              <p className="sitePending"><span className="status-pill wait">Reading</span> {state.address}</p>
              <ul className="siteGhost" aria-hidden="true"><li /><li /><li /><li /></ul>
            </div>
          )}
          {state.kind === 'error' && (
            <div className="siteCard siteErr" role="alert">
              <h2>We could not list topics for that address</h2>
              <p>{state.message}{state.signIn && <> <Link href="/login">Sign in</Link></>}</p>
              <button type="button" className="btn" onClick={() => input.current?.focus()}>Try another address</button>
            </div>
          )}
          {state.kind === 'done' && (
            <div className="siteCard">
              <p className="eyebrow">Page read</p>
              <h2 ref={heading} tabIndex={-1}>{state.found.title}</h2>
              <p className="siteUrl"><a href={state.found.url} target="_blank" rel="noopener noreferrer nofollow">{state.found.url}<span className="sr"> (opens in a new tab)</span></a></p>
              {state.found.description && <p className="siteDesc">{state.found.description}</p>}
              <p className="note siteHow">
                {state.found.method === 'ai'
                  ? <><span className="status-pill">AI-generated</span> Topics suggested by an AI model from the page text. Check them against the page.</>
                  : <>Topics taken from the page’s title, description and headings.</>}
              </p>
              {state.found.topics.length ? (
                <>
                  <h3 className="siteTH">{state.found.topics.length} topics on this page</h3>
                  <ul className="siteTopics">
                    {state.found.topics.map((t) => (
                      <li key={t}>
                        <Link className="siteTopic" href={reportHref({ q: t, region, lang })}>
                          <b>{t}</b><span>See what India asks</span>
                        </Link>
                        <Link className="lnk" href={`/sources?q=${encodeURIComponent(t)}`}>Sources<span className="sr"> on {t}</span></Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>No clear topics on that page. Try the site’s home page or a product or category page.</p>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="homeHow" aria-labelledby="siteHowH">
        <div className="homeHowIn">
          <h2 id="siteHowH">How website analysis works</h2>
          <ol className="steps3">
            <li><span className="stepN">1</span><h3>Read one page</h3><p>Ask India fetches the public page at the address you give. It does not follow links or sign in.</p></li>
            <li><span className="stepN">2</span><h3>List its topics</h3><p>Topics come from the title, description and headings. When AI is used, the list is labelled as AI-generated.</p></li>
            <li><span className="stepN">3</span><h3>Open a report</h3><p>Each topic opens the normal report: autocomplete suggestions by source, Wikipedia views and published research.</p></li>
          </ol>
        </div>
      </section>
    </main>
  );
}
