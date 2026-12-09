'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LANGS, REGIONS } from '@/lib/shared';
import { csvCell } from '@/lib/sources/format';
import { mdToHtml } from '@/lib/markdown';
import {
  INTENT_NAME, INTENT_SHORT, MOD_LABEL, SECTION_KINDS, SOURCE_FAMILY, SOURCE_LABEL,
  type AiPrompt, type AiResponse, type Family, type Intent4, type KeywordIdea, type ModGroup, type ReportQuery, type Section, type SectionKind, type SourceId,
} from '@/lib/report/types';
import { SourceIcon } from './SourceIcon';
import { SourceMarker } from './SourceMarker';
import ContentDialog from './ContentDialog';
import WikiCard from './WikiCard';
import DetailPanel from './DetailPanel';
import SourceCompare, { sourceName } from './SourceCompare';
import TopicWheel from './TopicWheel';
import SourceSunburst, { type MapGroup } from './SourceSunburst';
import TopProducts from './TopProducts';
import TrendsCard from './TrendsCard';
import AmazonSnapshot from './AmazonSnapshot';
import PainPoints from './PainPoints';
import { rememberSearch } from '../RecentSearches';

type Tab = 'all' | 'search' | 'social' | 'shopping' | 'ai';
type View = 'list' | 'table' | 'wheel' | 'map';
type Load = Section | 'loading';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All suggestions' }, { id: 'search', label: 'Web' }, { id: 'social', label: 'Video' },
  { id: 'shopping', label: 'Shopping' }, { id: 'ai', label: 'AI prompts' },
];
/** Suggestion sources per tab. TikTok and Instagram are listed in provenance only: Ask India cannot read them. */
const TAB_SOURCES: Record<Exclude<Tab, 'all' | 'ai'>, SourceId[]> = {
  search: ['google', 'bing', 'duckduckgo'], social: ['youtube'], shopping: ['google_shopping', 'amazon'],
};
const SOURCE_SECTION: Partial<Record<SourceId, SectionKind>> = {
  google: 'google', bing: 'bing', duckduckgo: 'ddg', youtube: 'youtube', google_shopping: 'shop', amazon: 'amazon', gemini: 'ai',
};
const SECTION_NAME: Record<SectionKind, string> = { google: 'Google', youtube: 'YouTube', shop: 'Google Shopping', bing: 'Bing', ddg: 'DuckDuckGo', amazon: 'Amazon India', ai: 'AI prompts' };
const INTENTS: Intent4[] = ['informational', 'commercial', 'navigational', 'transactional'];
const GROUP_ORDER: ModGroup[] = ['questions', 'prepositions', 'comparisons', 'alphabet', 'related'];
const VIEWS: { id: View; label: string }[] = [{ id: 'list', label: 'List' }, { id: 'table', label: 'Table' }, { id: 'wheel', label: 'Topic wheel' }, { id: 'map', label: 'Source map' }];
const FIRST = 10;
const PER_PAGE = [20, 50, 100];

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const listNames = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function useNarrow(px = 760) {
  const [n, setN] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(`(max-width:${px}px)`);
    const on = () => setN(m.matches); on();
    m.addEventListener('change', on); return () => m.removeEventListener('change', on);
  }, [px]);
  return n;
}

function Intents({ list }: { list: Intent4[] }) {
  return <span className="ints">{list.map((i) => <abbr key={i} className={'int ' + i} title={`${INTENT_NAME[i]} (guessed from wording)`}>{INTENT_SHORT[i]}</abbr>)}</span>;
}

function AiRow({ p, region, onWrite }: { p: AiPrompt; region: string; onWrite: (q: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<AiResponse | null>(null);
  const ask = async () => {
    setOpen(true);
    if (res || busy) return;
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/report/ai-response', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: p.text, region }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The AI model could not answer.');
      setRes(j);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <li className="row aiRow">
      <div className="rMain">
        <SourceIcon id={p.model} size={18} />
        <div className="rText">
          <span className="q">{p.text}</span>
          {p.angle && <span className="note">{p.angle}</span>}
        </div>
        <div className="rAct">
          <button type="button" className="btn sm" aria-expanded={open} onClick={() => (open ? setOpen(false) : ask())}>{open ? 'Hide answer' : 'Get AI answer'}</button>
          <button type="button" className="btn sm" onClick={() => onWrite(p.text)}>✦ Generate content</button>
        </div>
      </div>
      {open && (
        <div className="aiAns" aria-live="polite">
          {busy && <p className="note">Asking {SOURCE_LABEL[p.model]}…</p>}
          {err && <p className="err">{err}</p>}
          {res && (
            <>
              <div className="aiMeta">
                <span className="tag">{SOURCE_LABEL[res.model]} · {res.modelId}</span>
                {res.sentiment && <span className={'tag sent ' + res.sentiment} title={res.sentimentReason || undefined}>Tone: {res.sentiment}</span>}
                <span className={'status-pill ' + (res.grounded ? 'ok' : 'warn')}>{res.grounded ? 'Checked against Google Search' : 'Not checked against web search'}</span>
              </div>
              <div className="md small" dangerouslySetInnerHTML={{ __html: mdToHtml(res.answer) }} />
              {res.brands.length > 0 && <p className="brands"><b>Brands named:</b> {res.brands.map((b) => <span key={b.name} className="tag">{b.name}{b.mentions > 1 ? ` ×${b.mentions}` : ''}</span>)}</p>}
              {res.sources.length > 0 && <div className="srcs"><b>Web sources the model used</b><ol>{res.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || s.url}</a></li>)}</ol></div>}
              <p className="note">One AI answer, generated {day(res.generatedAt)}. Ask again and it may differ.</p>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default function Report({ query }: { query: ReportQuery }) {
  const router = useRouter();
  const narrow = useNarrow();
  const [secs, setSecs] = useState<Record<SectionKind, Load>>(() => Object.fromEntries(SECTION_KINDS.map((k) => [k, 'loading'])) as Record<SectionKind, Load>);
  const [tab, setTab] = useState<Tab>('all');
  const [view, setView] = useState<View>('list');
  const [src, setSrc] = useState<SourceId | 'all'>('all');
  const [group, setGroup] = useState<ModGroup | 'all'>('all');
  const [intent, setIntent] = useState<Intent4 | 'all'>('all');
  const [text, setText] = useState('');
  const [sort, setSort] = useState<'source' | 'az'>('source');
  const [writeQ, setWriteQ] = useState<string | null>(null);
  const [form, setForm] = useState(query);
  const [linkCopied, setLinkCopied] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const keepScroll = useRef<number | null>(null);
  // Results start short; "View all" opens pages of 20, 50 or 100.
  const [paged, setPaged] = useState(false);
  const [per, setPer] = useState(20);
  const [page, setPage] = useState(0);
  const listTop = useRef<HTMLHeadingElement>(null);
  const fresh = useRef(false);

  const load = useCallback(async (kind: SectionKind) => {
    setSecs((s) => ({ ...s, [kind]: 'loading' }));
    const u = new URLSearchParams({ kind, q: query.q, region: query.region, lang: query.lang });
    if (fresh.current) u.set('fresh', '1');
    try {
      const r = await fetch('/api/report/section?' + u.toString());
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not load');
      setSecs((s) => ({ ...s, [kind]: j }));
    } catch (e) {
      setSecs((s) => ({ ...s, [kind]: { kind, status: 'error', message: (e as Error).message, ideas: [], prompts: [], provider: null, method: null, fetchedAt: new Date().toISOString(), locationRequested: query.region, locationApplied: null } }));
    }
  }, [query]);

  // Restore view state from the address bar once, then keep it there so a shared link opens the same view.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get('tab') as Tab | null; if (t && TABS.some((x) => x.id === t)) setTab(t);
    const v = p.get('view') as View | null; if (v && VIEWS.some((x) => x.id === v)) setView(v);
    const g = p.get('type') as ModGroup | null; if (g && GROUP_ORDER.includes(g)) setGroup(g);
  }, []);
  // An "Update" link (?fresh=1) fetches live data once; the flag is then dropped from the address.
  useLayoutEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.get('fresh') === '1') { fresh.current = true; u.searchParams.delete('fresh'); window.history.replaceState(window.history.state, '', u); }
  }, []);
  useEffect(() => { setForm(query); SECTION_KINDS.forEach((k) => load(k)); setSelId(null); setPanelOpen(false); const t = setTimeout(() => { fresh.current = false; }, 0); return () => clearTimeout(t); }, [query, load]);
  useEffect(() => {
    const u = new URL(window.location.href);
    const set = (k: string, v: string, def: string) => (v === def ? u.searchParams.delete(k) : u.searchParams.set(k, v));
    set('tab', tab, 'all'); set('view', view, 'list'); set('type', group, 'all');
    window.history.replaceState(window.history.state, '', u);
  }, [tab, view, group]);
  // Switching views keeps the reader where they were.
  useLayoutEffect(() => { if (keepScroll.current != null) { window.scrollTo({ top: keepScroll.current }); keepScroll.current = null; } }, [view]);

  const done = useMemo(() => SECTION_KINDS.map((k) => secs[k]).filter((s): s is Section => s !== 'loading'), [secs]);
  const loading = SECTION_KINDS.filter((k) => secs[k] === 'loading');
  const ideas = useMemo(() => done.flatMap((s) => s.ideas), [done]);
  const prompts = useMemo(() => (secs.ai !== 'loading' ? secs.ai.prompts : []), [secs.ai]);
  const okSections = done.filter((s) => s.status === 'ok' || s.status === 'empty');
  const latest = okSections.map((s) => s.fetchedAt).sort().pop();
  const stale = okSections.some((s) => s.cached);
  const applied = [...new Set(okSections.filter((s) => s.kind !== 'ai').map((s) => s.locationApplied).filter(Boolean))] as string[];
  const secOf = (id: SourceId): Section | null => { const s = secs[SOURCE_SECTION[id] ?? 'google']; return typeof s === 'object' ? s : null; };
  const originFor = (r: KeywordIdea) => {
    const ok = secOf(r.source);
    return { kind: 'suggestion', seed: query.q, sources: [r.source], retrievedAt: ok?.fetchedAt ?? null, locale: ok?.locationApplied ?? null };
  };

  const inTab = useCallback((i: KeywordIdea, t: Tab) => t === 'all' || (t !== 'ai' && SOURCE_FAMILY[i.source] === (t as Family)), []);
  const tabCount = (t: Tab) => (t === 'ai' ? prompts.length : ideas.filter((i) => inTab(i, t)).length);
  const tabLoading = (t: Tab) => (t === 'ai' ? secs.ai === 'loading' : t === 'all' ? loading.some((k) => k !== 'ai') : TAB_SOURCES[t].some((id) => secs[SOURCE_SECTION[id]!] === 'loading'));

  const visibleIdeas = useMemo(() => {
    let list = ideas.filter((i) => inTab(i, tab));
    if (src !== 'all') list = list.filter((i) => i.source === src);
    if (group !== 'all') list = list.filter((i) => i.group === group);
    if (intent !== 'all') list = list.filter((i) => i.intent === intent);
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((i) => i.text.toLowerCase().includes(t)); }
    return sort === 'az' ? [...list].sort((a, b) => a.text.localeCompare(b.text)) : list;
  }, [ideas, tab, src, group, intent, text, sort, inTab]);
  const wheelIdeas = useMemo(() => {
    let list = ideas.filter((i) => inTab(i, tab));
    if (src !== 'all') list = list.filter((i) => i.source === src);
    if (intent !== 'all') list = list.filter((i) => i.intent === intent);
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((i) => i.text.toLowerCase().includes(t)); }
    return list;
  }, [ideas, tab, src, intent, text, inTab]);
  const visiblePrompts = useMemo(() => {
    let list = prompts;
    if (intent !== 'all') list = list.filter((p) => p.intents.includes(intent));
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((p) => p.text.toLowerCase().includes(t)); }
    return list;
  }, [prompts, intent, text]);

  const groupsHere = GROUP_ORDER.filter((g) => ideas.some((i) => inTab(i, tab) && i.group === g));
  const related = useMemo(() => ideas.filter((i) => i.group === 'questions').slice(0, 12).map((i) => i.text), [ideas]);
  const questionCount = ideas.filter((i) => i.group === 'questions').length;
  const answering = okSections.filter((s) => (s.kind === 'ai' ? s.prompts.length : s.ideas.length) > 0).length;
  const selected = selId ? ideas.find((i) => i.id === selId) ?? null : null;
  const activeFilters = (group !== 'all' ? 1 : 0) + (intent !== 'all' ? 1 : 0) + (sort !== 'source' ? 1 : 0) + (src !== 'all' ? 1 : 0);

  // Paging: a new filter, tab or topic starts again at page one.
  useEffect(() => { setPage(0); }, [tab, src, group, intent, text, sort, query]);
  const pages = Math.max(1, Math.ceil(visibleIdeas.length / per));
  const pg = Math.min(page, pages - 1);
  const shownIdeas = paged ? visibleIdeas.slice(pg * per, pg * per + per) : visibleIdeas.slice(0, FIRST);
  const goPage = (n: number) => { setPage(n); listTop.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const mapIdeas = useMemo(() => {
    let list = ideas;
    if (intent !== 'all') list = list.filter((i) => i.intent === intent);
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((i) => i.text.toLowerCase().includes(t)); }
    return list;
  }, [ideas, intent, text]);

  // Ankur (the helper chat) reads what is on screen; recent searches remember this topic.
  useEffect(() => {
    window.__askIndiaContext = { topic: query.q, region: query.region, lang: query.lang, suggestions: visibleIdeas.slice(0, 40).map((i) => i.text) };
    return () => { window.__askIndiaContext = undefined; };
  }, [query, visibleIdeas]);
  useEffect(() => {
    if (loading.length) return;
    rememberSearch({ q: query.q, region: query.region, lang: query.lang, count: ideas.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading.length, query]);

  // What is ready and what is not, for the sources in the current tab. Retry is scoped to the failing source.
  const tabStatus = (() => {
    if (tab === 'ai') return null;
    const ids = tab === 'all' ? (['google', 'youtube', 'google_shopping', 'bing', 'duckduckgo', 'amazon'] as SourceId[]) : TAB_SOURCES[tab];
    const st = ids.map((id) => ({ id, s: secs[SOURCE_SECTION[id]!] }));
    const off = st.filter((x) => x.s !== 'loading' && x.s.status !== 'ok' && x.s.status !== 'empty');
    const ready = st.filter((x) => x.s !== 'loading' && (x.s.status === 'ok' || x.s.status === 'empty') && x.s.ideas.length);
    const empty = st.filter((x) => x.s !== 'loading' && x.s.status === 'empty');
    const wait = st.filter((x) => x.s === 'loading');
    return { off, ready, empty, wait };
  })();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = form.q.trim();
    if (q.length < 2) return;
    const u = new URLSearchParams({ q });
    if (form.region !== 'All India') u.set('region', form.region);
    if (form.lang !== LANGS[0].label) u.set('lang', form.lang);
    router.push('/report?' + u.toString());
  };

  const exportCsv = () => {
    const head = ['source', 'type', 'text', 'group', 'modifier', 'intent', 'intent_method', 'place_used', 'fetched_at', 'collected_via'];
    const lines = [head.join(',')];
    for (const i of visibleIdeas) {
      const s = secOf(i.source);
      lines.push([sourceName(i.source), 'search suggestion', i.text, MOD_LABEL[i.group], i.modifier, i.intent, 'wording rules', s?.locationApplied || '', s?.fetchedAt || '', s ? `${s.provider} – ${s.method}` : ''].map(csvCell).join(','));
    }
    if (tab === 'ai') {
      const s = secs.ai !== 'loading' ? secs.ai : null;
      for (const p of visiblePrompts) lines.push([SOURCE_LABEL[p.model], 'AI prompt (generated example)', p.text, '', '', p.intents.join(' '), 'model', s?.locationApplied || '', s?.fetchedAt || '', p.modelId].map(csvCell).join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `askindia-${query.q.replace(/\s+/g, '-')}-${tab}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  const chooseTab = (t: Tab, focus = false) => {
    setTab(t); setSrc('all'); setGroup('all');
    if (focus) tabRefs.current[t]?.focus();
  };
  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    const n = TABS.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to >= 0) { e.preventDefault(); chooseTab(TABS[to].id, true); }
  };
  const chooseView = (v: View) => { keepScroll.current = window.scrollY; setView(v); };
  const openIdea = (i: KeywordIdea, el: HTMLElement) => { opener.current = el; setSelId(i.id); setPanelOpen(true); };

  const allOff = done.length === SECTION_KINDS.length && okSections.length === 0;
  const skel = <span className="skel" aria-hidden="true" />;

  const filterControls = (
    <>
      <div className="seg" role="group" aria-label="Kind of suggestion">
        <button type="button" aria-pressed={group === 'all'} className={group === 'all' ? 'on' : ''} onClick={() => setGroup('all')}>All kinds</button>
        {groupsHere.map((g) => <button type="button" key={g} aria-pressed={group === g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>{MOD_LABEL[g]}</button>)}
      </div>
      <label className="fl">Intent
        <select className="f mini" value={intent} onChange={(e) => setIntent(e.target.value as Intent4 | 'all')}>
          <option value="all">Any intent</option>{INTENTS.map((i) => <option key={i} value={i}>{INTENT_NAME[i]}</option>)}
        </select>
      </label>
      <label className="fl">Order
        <select className="f mini" value={sort} onChange={(e) => setSort(e.target.value as 'source' | 'az')}>
          <option value="source">By source and kind</option><option value="az">A to Z</option>
        </select>
      </label>
    </>
  );

  const srcChips = tab !== 'all' && tab !== 'ai' && (
    <div className="srcRow" role="group" aria-label="Show one source">
      <button type="button" aria-pressed={src === 'all'} className={'chip' + (src === 'all' ? ' on' : '')} onClick={() => setSrc('all')}>All {TABS.find((t) => t.id === tab)!.label.toLowerCase()} sources</button>
      {TAB_SOURCES[tab].map((id) => {
        const s = secs[SOURCE_SECTION[id]!];
        const off = s !== 'loading' && s.status !== 'ok' && s.status !== 'empty';
        return (
          <button key={id} type="button" aria-pressed={src === id} className={'chip' + (src === id ? ' on' : '')} disabled={off || s === 'loading'} onClick={() => setSrc(id)}>
            <SourceMarker id={id} /> {sourceName(id)}
            <span className="cnt">{s === 'loading' ? 'loading' : off ? 'unavailable' : ideas.filter((i) => i.source === id).length}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <main className={'rep' + (panelOpen && selected ? ' withPanel' : '')}>
      <form className="rSearch" onSubmit={submit} role="search" aria-label="Search another topic">
        <label className="sr" htmlFor="rq">Topic</label>
        <input id="rq" className="f" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} maxLength={60} />
        <label className="sr" htmlFor="rr">Place</label>
        <select id="rr" className="f" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select>
        <label className="sr" htmlFor="rl">Language</label>
        <select id="rl" className="f" value={form.lang} onChange={(e) => setForm({ ...form, lang: e.target.value })}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select>
        <button className="btn pri">Search</button>
      </form>

      <header className="rHead">
        <div className="rTitle">
          <p className="eyebrow">Topic report</p>
          <h1>{query.q}</h1>
          <dl className="rMeta">
            <div><dt>Place</dt><dd>{query.region}{applied.some((x) => x !== query.region && !(query.region === 'All India' && x === 'India')) ? <> · sources reported {applied.join(', ')}</> : null}</dd></div>
            <div><dt>Language</dt><dd>{query.lang}</dd></div>
            <div><dt>Last fetched</dt><dd>{latest ? <>{time(latest)}{stale && <span className="status-pill warn">Saved copy, refreshed daily</span>}</> : loading.length ? 'fetching now…' : '–'}</dd></div>
          </dl>
        </div>
        <div className="rActs">
          <button type="button" className="btn" onClick={exportCsv} disabled={!done.length}>Export CSV</button>
          <button type="button" className="btn" onClick={async () => { await navigator.clipboard.writeText(window.location.href); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 2000); }}>{linkCopied ? 'Link copied' : 'Copy link'}</button>
        </div>
      </header>

      <dl className="kpis4">
        <div><dt>Questions found</dt><dd><b className="kv">{secs.google === 'loading' ? skel : questionCount}</b><small>who, what, how, kya, kaise…</small></dd></div>
        <div><dt>Search suggestions</dt><dd><b className="kv">{loading.length && !ideas.length ? skel : ideas.length}</b><small>across all search boxes</small></dd></div>
        <div><dt>Sources answering</dt><dd><b className="kv">{loading.length ? skel : `${answering} of ${SECTION_KINDS.length}`}</b><small>{loading.length ? `${loading.length} still loading` : 'see Suggestions by source'}</small></dd></div>
        <div><dt>Updated</dt><dd><b className="kv">{loading.length && !latest ? skel : latest ? day(latest) : '–'}</b><small>{stale ? 'Saved copy, refreshed daily' : latest ? 'Fetched just now' : 'Nothing fetched'}</small></dd></div>
      </dl>

      <nav className="entry" aria-label="Other evidence for this topic">
        <a href="#wiki" className="entryCard"><span className="mkW" aria-hidden="true" /><span><b>Wikipedia article views</b><small>Daily views of the article you choose</small></span></a>
        <Link href={`/sources?q=${encodeURIComponent(query.q)}`} className="entryCard"><span className="mkA" aria-hidden="true">§</span><span><b>Academic sources</b><small>Papers from OpenAlex and Crossref</small></span></Link>
      </nav>

      <TrendsCard query={query} />
      <AmazonSnapshot query={query} />
      <PainPoints query={query} />
      <TopProducts query={query} />

      {allOff && (
        <div className="emptyCard" role="status">
          <h2>No live data for this search right now</h2>
          <p>Ask India only shows real search suggestions, so nothing is filled in. {done.find((s) => s.message)?.message}</p>
          <a className="btn" href={`/sources?q=${encodeURIComponent(query.q)}`}>Search published sources instead</a>
        </div>
      )}

      <div className="bench">
        <div className="benchMain">
          <div className="tabStrip">
            <div className="tabs" role="tablist" aria-label="Suggestion sources">
              {TABS.map((t, i) => (
                <button key={t.id} ref={(el) => { tabRefs.current[t.id] = el; }} id={'tab-' + t.id} type="button" role="tab" aria-selected={tab === t.id} aria-controls="tabpanel" tabIndex={tab === t.id ? 0 : -1}
                  className={'tab' + (tab === t.id ? ' on' : '') + (t.id === 'ai' ? ' tabAi' : '')} onClick={() => chooseTab(t.id)} onKeyDown={(e) => onTabKey(e, i)}>
                  {t.label}<span className="cnt">{tabLoading(t.id) && !tabCount(t.id) ? '…' : tabCount(t.id)}</span>
                </button>
              ))}
            </div>
          </div>

          <div id="tabpanel" role="tabpanel" aria-labelledby={'tab-' + tab} className="tabBody" key={tab}>
            {tabStatus && (tabStatus.off.length > 0 || tabStatus.wait.length > 0) && (
              <div className={'srcNotice' + (tabStatus.off.length ? ' warn' : '')} role="status">
                {tabStatus.off.length > 0 && <p>
                  <b>{listNames(tabStatus.off.map((x) => sourceName(x.id)))} {tabStatus.off.length === 1 ? 'is' : 'are'} {tabStatus.off.every((x) => x.s !== 'loading' && x.s.status === 'not_connected') ? 'not connected' : 'temporarily unavailable'}.</b>{' '}
                  {tabStatus.ready.length > 0 ? `${listNames(tabStatus.ready.map((x) => sourceName(x.id)))} suggestions are ready.` : tabStatus.wait.length ? '' : 'No other source in this tab returned suggestions.'}
                  {tabStatus.off.filter((x) => x.s !== 'loading' && x.s.status !== 'not_connected').map((x) => <button key={x.id} type="button" className="lnk" onClick={() => load(SOURCE_SECTION[x.id]!)}>Retry {sourceName(x.id)}</button>)}
                </p>}
                {tabStatus.wait.length > 0 && <p className="note">Still loading {listNames(tabStatus.wait.map((x) => sourceName(x.id)))}. Results below update as each one arrives.</p>}
              </div>
            )}

            {tab === 'ai' ? (
              <section className="block" aria-labelledby="aiH">
                <div className="secHead">
                  <h2 id="aiH">AI prompts <span className="status-pill wait">Generated, not search data</span></h2>
                  <p className="note">Example prompts written by {secs.ai !== 'loading' && secs.ai.provider ? secs.ai.provider : 'an AI model'} to show how people might ask an AI assistant about this topic. They are not counts of real usage and are kept out of every suggestion count.</p>
                </div>
                {secs.ai === 'loading' && <ul className="rows" aria-hidden="true">{[0, 1, 2].map((i) => <li key={i} className="row ghost"><span className="skelLine" /></li>)}</ul>}
                {secs.ai !== 'loading' && secs.ai.status !== 'ok' && <p className="note pad">{secs.ai.message || 'No prompts yet.'}</p>}
                <ul className="rows">{visiblePrompts.map((p) => <AiRow key={p.id} p={p} region={query.region} onWrite={setWriteQ} />)}</ul>
              </section>
            ) : (
              <section className="block" aria-labelledby="kwH">
                <div className="secHead">
                  <h2 id="kwH" ref={listTop}>{tab === 'all' ? 'What people type' : `${TABS.find((t) => t.id === tab)!.label} suggestions`}</h2>
                  <p className="note" aria-live="polite">{visibleIdeas.length} shown{activeFilters ? ` · ${activeFilters} filter${activeFilters === 1 ? '' : 's'} on` : ''}</p>
                </div>
                {srcChips}
                <div className="toolRow">
                  <label className="sr" htmlFor="ft">Filter words</label>
                  <input id="ft" className="f mini grow" type="search" placeholder="Filter words…" value={text} onChange={(e) => setText(e.target.value)} />
                  {narrow
                    ? <button type="button" className="btn" onClick={() => sheet.current?.showModal()} aria-haspopup="dialog">Filters{activeFilters ? ` (${activeFilters})` : ''}</button>
                    : filterControls}
                  <div className="viewSw" role="group" aria-label="View">
                    {VIEWS.map((v) => <button key={v.id} type="button" aria-pressed={view === v.id} className={view === v.id ? 'on' : ''} onClick={() => chooseView(v.id)}>{v.label}</button>)}
                  </div>
                </div>

                <div className="viewBody" key={view}>
                  {view === 'wheel' && <TopicWheel ideas={wheelIdeas} group={group} onGroup={setGroup} topic={query.q} />}
                  {view === 'map' && <SourceSunburst topic={query.q} ideas={mapIdeas} prompts={visiblePrompts}
                    onPickIdea={openIdea} onPickPrompt={(t) => setWriteQ(t)} onPickGroup={(g: MapGroup) => { chooseTab(g === 'ai' ? 'ai' : g); }} />}
                  {view === 'map' ? null : view === 'table' ? (
                    <div className="scroll">
                      <table className="ideaTable">
                        <caption className="sr">Search suggestions for {query.q}</caption>
                        <thead><tr><th scope="col">Suggestion</th><th scope="col">Source</th><th scope="col">Kind</th><th scope="col">Intent</th><th scope="col">Content</th></tr></thead>
                        <tbody>
                          {shownIdeas.map((r) => (
                            <tr key={r.id} className={selId === r.id ? 'sel' : ''} aria-selected={selId === r.id}>
                              <td><button type="button" className="rOpen" onClick={(e) => openIdea(r, e.currentTarget)}>{r.text}</button></td>
                              <td><span className="srcCell"><SourceMarker id={r.source} /> {sourceName(r.source)}</span></td>
                              <td>{MOD_LABEL[r.group]}</td>
                              <td><Intents list={[r.intent]} /></td>
                              <td><button type="button" className="genBtn" onClick={() => setWriteQ(r.text)} aria-label={`Generate content for ${r.text}`}><span aria-hidden="true">✦</span> Generate content</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <ul className="rows" aria-label="Suggestions">
                      {shownIdeas.map((r, ri) => (
                        <li style={{ animationDelay: `${Math.min(ri, 12) * 18}ms` }} key={r.id} className={'row' + (selId === r.id ? ' sel' : '')}>
                          <div className="rMain">
                            <SourceMarker id={r.source} />
                            <div className="rText">
                              <button type="button" className="rOpen" aria-current={selId === r.id ? 'true' : undefined} onClick={(e) => openIdea(r, e.currentTarget)}>{r.text}</button>
                              <span className="note">{sourceName(r.source)} · {MOD_LABEL[r.group]}{r.group !== 'related' && r.modifier ? ` · “${r.modifier}”` : ''}</span>
                            </div>
                            <Intents list={[r.intent]} />
                            <div className="rAct">
                              <button type="button" className="genBtn" onClick={() => setWriteQ(r.text)} aria-label={`Generate content for ${r.text}`}><span aria-hidden="true">✦</span> <span className="genTxt">Generate content</span></button>
                            </div>
                          </div>
                        </li>
                      ))}
                      {!visibleIdeas.length && tabLoading(tab) && [0, 1, 2, 3].map((i) => <li key={'g' + i} className="row ghost" aria-hidden="true"><span className="skelLine" /></li>)}
                    </ul>
                  )}
                  {!visibleIdeas.length && !tabLoading(tab) && (ideas.some((i) => inTab(i, tab))
                    ? <p className="note pad">Nothing matches these filters. <button type="button" className="lnk" onClick={() => { setGroup('all'); setIntent('all'); setText(''); setSrc('all'); }}>Clear filters</button></p>
                    : <p className="note pad">No search suggestions could be loaded here right now. Nothing has been filled in.</p>)}
                  {view !== 'wheel' && view !== 'map' && visibleIdeas.length > FIRST && (
                    <div className="pager">
                      {!paged ? (
                        <>
                          <button type="button" className="btn pri viewAll" onClick={() => setPaged(true)}>☰ View all {visibleIdeas.length} results</button>
                          <span className="note">Showing {FIRST} of {visibleIdeas.length}</span>
                        </>
                      ) : (
                        <>
                          <nav className="pgNav" aria-label="Result pages">
                            <button type="button" className="pgBtn" disabled={pg === 0} onClick={() => goPage(pg - 1)} aria-label="Previous page">‹</button>
                            {Array.from({ length: pages }, (_, i) => i).filter((i) => i === 0 || i === pages - 1 || Math.abs(i - pg) <= 2).map((i, k, arr) => (
                              <span key={i} className="pgWrap">
                                {k > 0 && i - arr[k - 1] > 1 && <span className="pgGap" aria-hidden="true">…</span>}
                                <button type="button" className={'pgBtn' + (i === pg ? ' on' : '')} aria-current={i === pg ? 'page' : undefined} onClick={() => goPage(i)}>{i + 1}</button>
                              </span>
                            ))}
                            <button type="button" className="pgBtn" disabled={pg >= pages - 1} onClick={() => goPage(pg + 1)} aria-label="Next page">›</button>
                          </nav>
                          <label className="pgPer">Show <select className="f mini" value={per} onChange={(e) => { setPer(+e.target.value); setPage(0); }}>{PER_PAGE.map((n) => <option key={n}>{n}</option>)}</select> per page</label>
                          <span className="note">Showing {pg * per + 1}–{Math.min(visibleIdeas.length, pg * per + per)} of {visibleIdeas.length}</span>
                          <button type="button" className="lnk" onClick={() => { setPaged(false); goPage(0); }}>Show fewer</button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>

        <aside className="benchRail" aria-label="Report overview">
          <SourceCompare secs={secs} onRetry={load} picked={src} onPick={(id) => {
            const fam = SOURCE_FAMILY[id] as Tab;
            setTab(fam); setSrc((cur) => (cur === id && tab === fam ? 'all' : id)); setGroup('all');
          }} />
          <section className="railCard">
            <h2>AI prompts</h2>
            <p className="note">{secs.ai === 'loading' ? 'Loading…' : `${prompts.length} generated examples, labelled and kept apart from the counts above.`}</p>
            {prompts.length > 0 && <button type="button" className="lnk" onClick={() => chooseTab('ai', true)}>Open AI prompts</button>}
          </section>
        </aside>
      </div>

      <WikiCard topic={query.q} lang={query.lang} />

      <section className="prov" aria-labelledby="provH">
        <h2 id="provH">Where this data comes from</h2>
        <ul>
          {done.map((s) => (
            <li key={s.kind}>
              <b>{SECTION_NAME[s.kind]}</b>
              {s.status === 'ok' || s.status === 'empty'
                ? <> — {s.provider}: {s.method}. Place asked: {s.locationRequested}; place used: {s.locationApplied || 'not reported'}. Fetched {day(s.fetchedAt)}{s.status === 'empty' ? '. Returned nothing.' : '.'}</>
                : <> — {s.status === 'not_connected' ? 'not connected' : 'not available'}{s.message ? `: ${s.message}` : ''} {s.status !== 'not_connected' && <button type="button" className="lnk" onClick={() => load(s.kind)}>Try again</button>}</>}
            </li>
          ))}
          <li><b>TikTok, Instagram, ChatGPT</b> — not available yet.</li>
        </ul>
        <p className="note">Suggestions are what each search box offers as people type; they show what is commonly searched, not how often. Intent labels are guessed from wording. Ask India shows no search volumes, so nothing here is an estimate.</p>
      </section>

      <dialog ref={sheet} className="sheet" aria-labelledby="sheetH" onClick={(e) => { if (e.target === sheet.current) sheet.current?.close(); }}>
        <div className="sheetIn">
          <div className="sheetHead"><h2 id="sheetH">Filters</h2><button type="button" className="panelX" onClick={() => sheet.current?.close()} aria-label="Close filters">×</button></div>
          {filterControls}
          <div className="sheetActs">
            <button type="button" className="btn" onClick={() => { setGroup('all'); setIntent('all'); setSort('source'); }}>Clear</button>
            <button type="button" className="btn pri" onClick={() => sheet.current?.close()}>Show {visibleIdeas.length} suggestions</button>
          </div>
        </div>
      </dialog>

      {panelOpen && selected && (
        <DetailPanel idea={selected} section={secOf(selected.source)} seed={query.q} origin={originFor(selected)} returnTo={opener.current}
          onClose={() => setPanelOpen(false)} onWrite={setWriteQ} />
      )}
      <ContentDialog question={writeQ} related={related} onClose={() => setWriteQ(null)} />
    </main>
  );
}
