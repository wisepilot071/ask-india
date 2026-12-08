'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Wheel from './Wheel';
import ResultsView, { type Q } from './ResultsView';
import Dialog from './Dialog';
import { requireSignIn, useMe } from './useMe';
import {
  AI_SOURCE, LANGS, REGIONS, SOURCES, diffData, flatRows, normKeyword, normaliseData, num,
  type DataType, type Diff, type Hidden, type Insights, type ResultData, type SearchResponse,
} from '@/lib/shared';

const EXAMPLES = ['toys', 'second hand books', 'upsc coaching', 'electric scooter', 'cloud kitchen'];
const NO_HIDDEN: Hidden = { mods: [], queries: [] };
type Project = { id: string; name: string; mine: boolean; data: ResultData; fetchedAt: string | null };
type Folder = { id: string; name: string };
type Team = { id: string; name: string };

export default function Explorer() {
  const me = useMe();
  const [mode, setMode] = useState<'keyword' | 'site'>('keyword');
  const [kw, setKw] = useState('');
  const [site, setSite] = useState('');
  const [siteRes, setSiteRes] = useState<{ title: string; url: string; topics: string[]; method: string } | null>(null);
  const [region, setRegion] = useState<string>('All India');
  const [lang, setLang] = useState(LANGS[0].label);
  const [source, setSource] = useState<string>('Google');
  const [q, setQ] = useState<Q>({ keyword: '', region: 'All India', lang: LANGS[0].label, source: 'Google' });
  const [data, setData] = useState<ResultData | null>(null);
  const [dataType, setDataType] = useState<DataType>('live');
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [diff, setDiff] = useState<Diff | null>(null);
  const [hidden, setHidden] = useState<Hidden>(NO_HIDDEN);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false); const [insBusy, setInsBusy] = useState(false);
  const [status, setStatus] = useState(''); const [needSignIn, setNeedSignIn] = useState(false);
  /** Set when a real search could not be answered: no data is shown, and nothing invented is put in its place. */
  const [unavailable, setUnavailable] = useState<{ keyword: string; message: string } | null>(null);
  const [insErr, setInsErr] = useState('');
  const [toast, setToast] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveForm, setSaveForm] = useState({ name: '', folderId: '', teamId: '' });
  const [lists, setLists] = useState<{ folders: Folder[]; teams: Team[] }>({ folders: [], teams: [] });
  const [saveErr, setSaveErr] = useState('');

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2600); };

  const apply = (sr: SearchResponse, qq: Q) => {
    setData(sr.data); setDataType(sr.dataType); setFetchedAt(sr.fetchedAt); setDiff(sr.diff); setInsights(null); setHidden(NO_HIDDEN); setQ(qq);
  };

  const run = useCallback(async (keyword: string, opts: { r?: string; l?: string; s?: string; refresh?: boolean } = {}) => {
    const qq: Q = { keyword: normKeyword(keyword), region: opts.r ?? region, lang: opts.l ?? lang, source: opts.s ?? source };
    if (qq.keyword.length < 2) { setStatus('Type a topic first.'); return; }
    setBusy(true); setNeedSignIn(false); setUnavailable(null);
    setStatus(opts.refresh ? `Collecting fresh data for “${qq.keyword}” to compare…` : `Collecting what India asks about “${qq.keyword}”…`);
    try {
      const res = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...qq, refresh: !!opts.refresh }) });
      const j = await res.json();
      if (!res.ok) {
        setStatus(j.error || 'Search failed.'); setNeedSignIn(!!j.limit && j.plan === 'anon');
        if (j.unavailable) {
          // Do not leave an earlier report on screen under a new search.
          if (!opts.refresh) { setData(null); setProject(null); setQ(qq); setDiff(null); }
          setUnavailable({ keyword: qq.keyword, message: j.error });
        }
        return;
      }
      const sr = j as SearchResponse;
      if (opts.refresh && project) {
        // Compare with what the project saved, not just the last shared snapshot.
        sr.diff = diffData(project.data, sr.data, project.fetchedAt || new Date(0).toISOString());
        const keepHidden = hidden;
        apply(sr, qq); setHidden(keepHidden);
        setStatus(`${sr.diff.added.length} new and ${Object.values(sr.diff.gone).reduce((a, x) => a + x.length, 0)} dropped-out searches since you saved “${project.name}”.`);
        return;
      }
      setProject(null); apply(sr, qq);
      const n = flatRows(sr.data).length;
      setStatus(`${n} ideas${sr.cached ? ' (from cache)' : ''}${sr.remaining != null ? ` · ${sr.remaining} searches left today` : ''}${sr.note ? ` · ${sr.note}` : ''}`);
      const u = new URL(window.location.href); u.search = ''; u.searchParams.set('q', qq.keyword);
      if (qq.region !== 'All India') u.searchParams.set('region', qq.region);
      if (qq.source !== 'Google') u.searchParams.set('source', qq.source);
      window.history.replaceState(null, '', u);
    } catch { setStatus('Network problem. Check your connection and try again.'); }
    finally { setBusy(false); }
  }, [region, lang, source, project, hidden]);

  const analyseSite = async () => {
    if (!site.trim()) { setStatus('Type a website address first.'); return; }
    setBusy(true); setSiteRes(null); setNeedSignIn(false); setStatus('Reading the website…');
    try {
      const res = await fetch('/api/site-topics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: site }) });
      const j = await res.json();
      if (!res.ok) { setStatus(j.error || 'Could not read that website.'); setNeedSignIn(!!j.limit && j.plan === 'anon'); return; }
      setSiteRes({ title: j.site.title || j.site.url, url: j.site.url, topics: j.topics, method: j.method });
      setStatus(j.topics.length ? `Found ${j.topics.length} topics. Pick one to see what India asks about it.` : 'No clear topics found on that page. Try another page of the site.');
    } catch { setStatus('Network problem. Try again.'); }
    finally { setBusy(false); }
  };

  // First screen: a saved project, a shared ?q= link, or an empty start (no invented example data).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const pid = p.get('project'), qq = p.get('q');
    const r = p.get('region'), s = p.get('source');
    if (p.get('mode') === 'site') setMode('site');
    if (pid) {
      fetch('/api/projects?id=' + encodeURIComponent(pid)).then((x) => x.json()).then((j) => {
        if (!j.project) { setStatus(j.error || 'Project not found.'); return; }
        const pr = j.project;
        const d = normaliseData(pr.data);
        setKw(pr.keyword); setRegion(pr.region); setLang(pr.lang); setSource(pr.source);
        setQ({ keyword: pr.keyword, region: pr.region, lang: pr.lang, source: pr.source });
        setData(d); setDataType(pr.data_type); setInsights(pr.insights); setHidden(pr.hidden || NO_HIDDEN);
        setFetchedAt(pr.fetched_at || pr.created_at); setDiff(null);
        setProject({ id: pr.id, name: pr.name, mine: j.mine, data: d, fetchedAt: pr.fetched_at || pr.created_at });
        setStatus(`Opened project “${pr.name}”.`);
      }).catch(() => setStatus('Could not open the project.'));
    } else if (qq) {
      setKw(qq);
      const rr = r && (REGIONS as readonly string[]).includes(r) ? r : undefined, ss = s && (SOURCES as readonly string[]).includes(s) ? s : undefined;
      if (rr) setRegion(rr); if (ss) setSource(ss);
      run(qq, { r: rr, s: ss });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hidden items are saved with an open project.
  const changeHidden = (h: Hidden) => {
    setHidden(h);
    if (project) fetch('/api/projects', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: project.id, hidden: h }) }).catch(() => {});
  };

  const openSave = async () => {
    if (await requireSignIn()) return;
    setSaveErr(''); setSaveForm({ name: `${q.keyword} · ${q.region}`, folderId: '', teamId: '' }); setSaveOpen(true);
    const j = await fetch('/api/projects').then((r) => r.json()).catch(() => null);
    if (j) setLists({ folders: j.folders || [], teams: j.teams || [] });
  };
  const doSave = async () => {
    setSaveErr('');
    const res = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: saveForm.name, ...q, data, dataType, insights, hidden, fetchedAt, folderId: saveForm.folderId || null, teamId: saveForm.teamId || null }) });
    const j = await res.json();
    if (!res.ok) { setSaveErr(j.error || 'Could not save'); return; }
    setSaveOpen(false);
    setProject({ id: j.id, name: saveForm.name, mine: true, data: data!, fetchedAt });
    const u = new URL(window.location.href); u.search = ''; u.searchParams.set('project', j.id); window.history.replaceState(null, '', u);
    flash('Saved to your projects');
  };
  const updateProject = async () => {
    if (!project || !data) return;
    const res = await fetch('/api/projects', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: project.id, data, dataType, fetchedAt, hidden, insights }) });
    if (res.ok) { setProject({ ...project, data, fetchedAt }); setDiff(null); flash('Project updated with the fresh data'); }
    else flash((await res.json()).error || 'Could not update');
  };

  const track = async () => {
    if (await requireSignIn()) return;
    const res = await fetch('/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
    const j = await res.json();
    flash(res.ok ? 'Tracking this topic. See it under Alerts.' : j.error || 'Could not set up the alert');
  };

  const write = (question: string, related: string[]) => {
    try { sessionStorage.setItem('kb.studio', JSON.stringify({ question, related, topic: q.keyword })); } catch { /* private mode */ }
    window.location.href = '/studio?q=' + encodeURIComponent(question);
  };

  const getInsights = async () => {
    setInsBusy(true); setInsErr('');
    try {
      const top80 = flatRows(data).sort((a, b) => num(b.v) - num(a.v)).slice(0, 80).map(({ q: qq, v, intent }) => ({ q: qq, v, intent }));
      const res = await fetch('/api/insights', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keyword: q.keyword, region: q.region, source: q.source, rows: top80, dataType }) });
      const j = await res.json();
      if (!res.ok) setInsErr(j.error || 'Could not get insights.');
      else {
        setInsights(j.insights);
        if (project) fetch('/api/projects', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: project.id, insights: j.insights }) }).catch(() => {});
      }
    } catch { setInsErr('Network problem. Try again.'); }
    finally { setInsBusy(false); }
  };
  const brief = () => insights ? `AskIndia brief: ${q.keyword} (${q.region}, ${q.source})\n\n${insights.summary}\n\nPain points:\n- ${insights.painPoints.join('\n- ')}\n\nWho is searching:\n- ${insights.audiences.join('\n- ')}\n\nContent ideas:\n- ${insights.contentIdeas.join('\n- ')}\n\nBusiness ideas:\n- ${insights.businessIdeas.join('\n- ')}\n\nSeasonality: ${insights.seasonality}\nMarket size: ${insights.marketSize}\nNote: ${insights.cautions}` : '';
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); flash('Copied'); } catch { flash('Copy was blocked by the browser'); } };

  const insightsSlot = !insights ? (
    <div className="empty">
      <p>Turn these searches into a research brief: pain points, audiences, content and business ideas, seasonality and a cautious market-size estimate.</p>
      <button className="btn pri" type="button" onClick={getInsights} disabled={insBusy || (me ? !me.features.ai : false)}>{insBusy ? 'Thinking…' : 'Generate AI insights'}</button>
      {me && !me.features.ai && <p className="note">AI insights switch on when the site owner adds an Anthropic API key.</p>}
      {insErr && <p className="err">{insErr} {/Sign in/.test(insErr) && <Link href="/login">Sign in</Link>}</p>}
    </div>
  ) : (
    <div className="ins">
      <div className="grp lead"><h3>What the demand says</h3><p>{insights.summary}</p></div>
      <div className="grp"><h3>Pain points</h3><ul>{insights.painPoints.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
      <div className="grp"><h3>Who is searching</h3><ul>{insights.audiences.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
      <div className="grp"><h3>Content ideas</h3><ul>{insights.contentIdeas.map((x, i) => <li key={i}><button type="button" className="linkish" onClick={() => write(x, [])}>{x}</button></li>)}</ul></div>
      <div className="grp"><h3>Business ideas</h3><ul>{insights.businessIdeas.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
      <div className="grp"><h3>Seasonality in India</h3><p>{insights.seasonality}</p><h3 style={{ marginTop: 12 }}>Market size</h3><p>{insights.marketSize}</p></div>
      <div className="grp"><h3>Before you cite this</h3><p>{insights.cautions}</p><button className="btn" type="button" onClick={() => copy(brief())}>Copy brief</button></div>
    </div>
  );

  const canCompare = !!me?.limits.compare;
  const actions = (
    <>
      {project ? (
        <>
          <span className="pill2">Project: {project.name}</span>
          <button className="btn" type="button" disabled={busy || !canCompare} onClick={() => run(q.keyword, { r: q.region, l: q.lang, s: q.source, refresh: true })}
            title={canCompare ? 'Fetch fresh data and mark what changed' : 'Sign in to refresh and compare'}>Refresh &amp; compare</button>
          {diff && project.mine !== false && <button className="btn pri" type="button" onClick={updateProject}>Update project</button>}
        </>
      ) : <button className="btn pri" type="button" onClick={openSave} disabled={!data}>Save project</button>}
    </>
  );

  return (
    <>
      <section className="hero band">
        <div className="wrap heroGrid">
          <div>
            <h1>What are you <em>researching</em>?</h1>
            <p className="lede">Start with a topic or a website. See the questions people in India search, find published papers and reports on it, and keep the evidence for your project. Every number says where it came from.</p>
            <div className="modes" role="tablist" aria-label="What to research">
              <button type="button" role="tab" aria-selected={mode === 'keyword'} onClick={() => setMode('keyword')}>Search a topic</button>
              <button type="button" role="tab" aria-selected={mode === 'site'} onClick={() => setMode('site')}>Analyse a website</button>
            </div>
            <form className="q" onSubmit={(e) => { e.preventDefault(); if (mode === 'site') analyseSite(); else run(kw); }}>
              {mode === 'keyword' ? (
                <div className="qrow">
                  <label className="sr" htmlFor="kw">Topic or keyword</label>
                  <input id="kw" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="e.g. toys, second hand books, upsc coaching" maxLength={60} autoComplete="off" />
                  <button className="go" type="submit" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button>
                </div>
              ) : (
                <div className="qrow">
                  <label className="sr" htmlFor="site">Website address</label>
                  <input id="site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourbusiness.in" maxLength={200} autoComplete="url" inputMode="url" />
                  <button className="go" type="submit" disabled={busy}>{busy ? 'Reading…' : 'Analyse'}</button>
                </div>
              )}
              <div className="opts">
                <label>Region<select value={region} onChange={(e) => setRegion(e.target.value)}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
                <label>Language<select value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select></label>
                <label>Source<select value={source} onChange={(e) => setSource(e.target.value)}>{SOURCES.map((s) => <option key={s} value={s}>{s === AI_SOURCE ? 'AI assistants (ChatGPT etc.)' : s}</option>)}</select></label>
              </div>
              {mode === 'site' && siteRes && (
                <div className="chips"><span>Topics on {siteRes.title.slice(0, 40)}:</span>{siteRes.topics.map((t) => <button key={t} type="button" onClick={() => { setKw(t); setMode('keyword'); run(t); }}>{t}</button>)}</div>
              )}
              {mode === 'keyword' && <div className="chips"><span>Run a real search:</span>{EXAMPLES.map((x) => <button key={x} type="button" onClick={() => { setKw(x); run(x); }}>{x}</button>)}</div>}
              {busy && <div className="bar"><i /></div>}
              <div className="status" role="status">{status}{needSignIn && <> <Link href="/login">Sign in</Link></>}</div>
            </form>
          </div>
          {data ? (
            <div className="wheelBox">
              <Wheel data={data} group="questions" keyword={q.keyword} selected={null} onPick={() => document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' })} />
              <div className="wcap"><span>Petal length = Google Ads monthly-search estimate for each way of asking (– = not available).</span><span>{flatRows(data).filter((r) => r.g === 'questions').length} questions</span></div>
            </div>
          ) : (
            <div className="startBox" aria-label="Three ways into your research">
              <ol>
                <li><b>Questions people ask</b><span>Autocomplete questions for India, by region and language, with Google Ads estimates when a search-data provider is connected.</span></li>
                <li><b>Published evidence</b><span>Papers, reports and datasets from OpenAlex, with DOI lookups through Crossref. <Link href={kw.trim() ? `/sources?q=${encodeURIComponent(kw.trim())}` : '/sources'}>Find sources</Link></span></li>
                <li><b>Your workspace</b><span>Save searches as projects, compare them over time and export with the source of every number.</span></li>
              </ol>
            </div>
          )}
        </div>
      </section>

      <section className="band" id="results">
        <div className="wrap">
          {unavailable ? (
            <div className="card warnCard" role="status">
              <h2 className="ph2" style={{ marginTop: 0 }}>No search questions for “{unavailable.keyword}” yet</h2>
              <p>{unavailable.message}</p>
              <p>AskIndia does not show made-up searches in their place.</p>
              <p><Link className="btn pri" href={`/sources?q=${encodeURIComponent(unavailable.keyword)}`}>Find published sources on “{unavailable.keyword}”</Link></p>
            </div>
          ) : !data ? <div className="empty">Search a topic to see what India asks, or <Link href="/sources">find published sources</Link>.</div> : (
            <ResultsView data={data} dataType={dataType} query={q} fetchedAt={fetchedAt} diff={diff} cacheDays={me?.cacheDays ?? 30}
              hidden={hidden} onHiddenChange={changeHidden} actions={actions} insightsSlot={insightsSlot} onWrite={write}
              onTrack={dataType === 'demo' ? undefined : track} />
          )}
        </div>
      </section>

      <section className="band how" id="how">
        <div className="wrap">
          <h2>How AskIndia finds the questions</h2>
          <div className="steps">
            <div><b>Expand</b>Your topic is combined with question words (what, why, kya, kaise), prepositions, comparisons, every letter a–z and every digit 0–9.</div>
            <div><b>Collect</b>Each phrase goes to Google, YouTube or Google Shopping autocomplete for your region and language, so you see what people actually type.</div>
            <div><b>Score</b>Each idea gets a Google Ads monthly-search estimate, CPC in rupees, competition and a 12-month trend when the provider returns them. Missing numbers stay missing.</div>
            <div><b>Act</b>Compare over time, get weekly alerts, turn questions into drafts in Content Studio, and AI insights for your project.</div>
          </div>
          <p className="note" style={{ marginTop: 16 }}>Autocomplete suggestions and Google Ads estimates come through DataForSEO when it is connected. “AI-generated estimate” results are modelled, not observed: use them for direction, never as citations. Search interest is not proof of demand or market size.</p>
        </div>
      </section>

      <Dialog open={saveOpen} onClose={() => setSaveOpen(false)} title="Save as a project">
        <form className="form" onSubmit={(e) => { e.preventDefault(); doSave(); }}>
          <label>Name<input className="f" value={saveForm.name} onChange={(e) => setSaveForm({ ...saveForm, name: e.target.value })} maxLength={80} required /></label>
          <label>Folder<select className="f" value={saveForm.folderId} onChange={(e) => setSaveForm({ ...saveForm, folderId: e.target.value })}>
            <option value="">No folder</option>{lists.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          {lists.teams.length > 0 && <label>Share with<select className="f" value={saveForm.teamId} onChange={(e) => setSaveForm({ ...saveForm, teamId: e.target.value })}>
            <option value="">Just me</option>{lists.teams.map((t) => <option key={t.id} value={t.id}>Team: {t.name}</option>)}</select></label>}
          <p className="note">Make folders on the <Link href="/projects">Projects</Link> page. Hidden items and AI insights are saved too.</p>
          {saveErr && <p className="err">{saveErr}</p>}
          <button className="btn pri" type="submit">Save</button>
        </form>
      </Dialog>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
