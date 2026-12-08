'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LANGS, REGIONS } from '@/lib/shared';
import { csvCell } from '@/lib/sources/format';
import { mdToHtml } from '@/lib/markdown';
import {
  FAMILY_LABEL, INTENT_NAME, INTENT_SHORT, MOD_LABEL, SECTION_KINDS, SOURCE_FAMILY, SOURCE_LABEL,
  type AiPrompt, type AiResponse, type Family, type Intent4, type KeywordIdea, type ModGroup, type ReportQuery, type Section, type SectionKind, type SourceId,
} from '@/lib/report/types';
import { FamilyIcon, SourceIcon } from './SourceIcon';
import ContentDialog from './ContentDialog';
import SaveToProject from '../SaveToProject';
import WikiCard from './WikiCard';

type Tab = 'all' | Family;
type Load = Section | 'loading';

const TABS: Tab[] = ['all', 'ai', 'search', 'social', 'shopping'];
/** Sources shown in each family, including ones Ask India cannot read yet. */
const FAMILY_SOURCES: Record<Family, SourceId[]> = {
  ai: ['gemini', 'chatgpt'],
  search: ['google', 'bing', 'duckduckgo'],
  social: ['youtube', 'tiktok', 'instagram'],
  shopping: ['google_shopping', 'amazon'],
};
const SOURCE_SECTION: Partial<Record<SourceId, SectionKind>> = {
  google: 'google', bing: 'bing', duckduckgo: 'ddg', youtube: 'youtube', google_shopping: 'shop', amazon: 'amazon', gemini: 'ai',
};
const SECTION_NAME: Record<SectionKind, string> = { google: 'Google', youtube: 'YouTube', shop: 'Google Shopping', bing: 'Bing', ddg: 'DuckDuckGo', amazon: 'Amazon India', ai: 'AI prompts' };
const NOT_CONNECTED: Partial<Record<SourceId, string>> = {
  tiktok: 'TikTok search suggestions are not available yet.',
  instagram: 'Instagram search suggestions are not available yet.',
  chatgpt: 'ChatGPT answers are not connected yet.',
};
const INTENTS: Intent4[] = ['informational', 'commercial', 'navigational', 'transactional'];
const GROUP_ORDER: ModGroup[] = ['questions', 'prepositions', 'comparisons', 'alphabet', 'related'];

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function Intents({ list }: { list: Intent4[] }) {
  return <span className="ints">{list.map((i) => <abbr key={i} className={'int ' + i} title={INTENT_NAME[i]}>{INTENT_SHORT[i]}</abbr>)}</span>;
}

function CopyBtn({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="ico" title="Copy" aria-label={label} onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1200); }}>{done ? '✓' : '⧉'}</button>;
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
        <SourceIcon id={p.model} />
        <div className="rText">
          <span className="q">{p.text}</span>
          {p.angle && <span className="note">{p.angle}</span>}
        </div>
        <Intents list={p.intents} />
        <div className="rAct">
          <button type="button" className="btn sm" aria-expanded={open} onClick={() => (open ? setOpen(false) : ask())}>{open ? 'Hide answer' : 'Get AI response'}</button>
          <button type="button" className="btn sm" onClick={() => onWrite(p.text)}>Generate content</button>
          <CopyBtn text={p.text} label="Copy prompt" />
        </div>
      </div>
      {open && (
        <div className="aiAns" aria-live="polite">
          {busy && <p className="note">Asking {SOURCE_LABEL[p.model]}…</p>}
          {err && <p className="err">{err}</p>}
          {res && (
            <>
              <div className="aiMeta">
                <span className="tag"><SourceIcon id={res.model} size={16} /> {SOURCE_LABEL[res.model]} · {res.modelId}</span>
                {res.sentiment && <span className={'tag sent ' + res.sentiment} title={res.sentimentReason || undefined}>Tone: {res.sentiment}</span>}
                <span className={'tag ' + (res.grounded ? 'ok' : 'warn')}>{res.grounded ? 'Checked against Google Search' : 'Not checked against web search'}</span>
              </div>
              <div className="md small" dangerouslySetInnerHTML={{ __html: mdToHtml(res.answer) }} />
              {res.brands.length > 0 && (
                <p className="brands"><b>Brands named:</b> {res.brands.map((b) => <span key={b.name} className="tag">{b.name}{b.mentions > 1 ? ` ×${b.mentions}` : ''}</span>)}</p>
              )}
              {res.sources.length > 0 && (
                <div className="srcs"><b>Web sources the model used</b><ol>{res.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || s.url}</a></li>)}</ol></div>
              )}
              <p className="note">One AI answer, generated {when(res.generatedAt)}. Ask again and it may differ. Brands are listed only when their name appears in the answer.</p>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function IdeaRow({ r, onWrite, origin }: { r: KeywordIdea; onWrite: (q: string) => void; origin: Record<string, unknown> }) {
  return (
    <li className="row">
      <div className="rMain">
        <SourceIcon id={r.source} />
        <div className="rText">
          <span className="q">{r.text}</span>
          <span className="note">{MOD_LABEL[r.group]}{r.group !== 'related' ? ` · “${r.modifier}”` : ''}</span>
        </div>
        <Intents list={[r.intent]} />
        <div className="rAct">
          <button type="button" className="btn sm" onClick={() => onWrite(r.text)}>Generate content</button>
          <a className="ico" title="Find published evidence" aria-label={`Find published evidence for ${r.text}`} href={`/sources?q=${encodeURIComponent(r.text)}`}>📚</a>
          <SaveToProject compact label="Save" payload={{ type: 'question', text: r.text, origin }} newTitle={r.text} />
          <CopyBtn text={r.text} label={`Copy ${r.text}`} />
        </div>
      </div>
    </li>
  );
}

export default function Report({ query }: { query: ReportQuery }) {
  const router = useRouter();
  const [secs, setSecs] = useState<Record<SectionKind, Load>>(() => Object.fromEntries(SECTION_KINDS.map((k) => [k, 'loading'])) as Record<SectionKind, Load>);
  const [tab, setTab] = useState<Tab>('all');
  const [src, setSrc] = useState<SourceId | 'all'>('all');
  const [group, setGroup] = useState<ModGroup | 'all'>('all');
  const [intent, setIntent] = useState<Intent4 | 'all'>('all');
  const [text, setText] = useState('');
  const [sort, setSort] = useState<'source' | 'az'>('source');
  const [writeQ, setWriteQ] = useState<string | null>(null);
  const [form, setForm] = useState(query);
  const [linkCopied, setLinkCopied] = useState(false);

  const load = useCallback(async (kind: SectionKind) => {
    setSecs((s) => ({ ...s, [kind]: 'loading' }));
    const u = new URLSearchParams({ kind, q: query.q, region: query.region, lang: query.lang });
    try {
      const r = await fetch('/api/report/section?' + u.toString());
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not load');
      setSecs((s) => ({ ...s, [kind]: j }));
    } catch (e) {
      setSecs((s) => ({ ...s, [kind]: { kind, status: 'error', message: (e as Error).message, ideas: [], prompts: [], provider: null, method: null, fetchedAt: new Date().toISOString(), locationRequested: query.region, locationApplied: null } }));
    }
  }, [query]);

  useEffect(() => { setForm(query); SECTION_KINDS.forEach((k) => load(k)); setTab('all'); setSrc('all'); }, [query, load]);

  const done = useMemo(() => SECTION_KINDS.map((k) => secs[k]).filter((s): s is Section => s !== 'loading'), [secs]);
  const loading = SECTION_KINDS.filter((k) => secs[k] === 'loading');
  const ideas = useMemo(() => done.flatMap((s) => s.ideas), [done]);
  const prompts = useMemo(() => (secs.ai !== 'loading' ? secs.ai.prompts : []), [secs.ai]);
  const okSections = done.filter((s) => s.status === 'ok' || s.status === 'empty');
  const latest = okSections.map((s) => s.fetchedAt).sort().pop();
  const originFor = (r: KeywordIdea) => {
    const sec = secs[SOURCE_SECTION[r.source] ?? 'google'];
    const ok = typeof sec === 'object' ? sec : null;
    return { kind: 'suggestion', seed: query.q, sources: [r.source], retrievedAt: ok?.fetchedAt ?? null, locale: ok?.locationApplied ?? null };
  };

  const countFor = (id: SourceId) => (id === 'gemini' ? prompts.length : ideas.filter((i) => i.source === id).length);
  const famCount = (f: Family) => FAMILY_SOURCES[f].reduce((n, id) => n + countFor(id), 0);
  const tabCount = (t: Tab) => (t === 'all' ? ideas.length + prompts.length : famCount(t));
  const tabLoading = (t: Tab) => (t === 'all' ? loading.length > 0 : FAMILY_SOURCES[t].some((id) => SOURCE_SECTION[id] && secs[SOURCE_SECTION[id]!] === 'loading'));

  const sourceState = (id: SourceId): { state: 'loading' | 'ok' | 'off'; msg?: string } => {
    if (NOT_CONNECTED[id]) return { state: 'off', msg: NOT_CONNECTED[id] };
    const k = SOURCE_SECTION[id];
    const s = k ? secs[k] : null;
    if (!s || s === 'loading') return { state: 'loading' };
    if (s.status === 'ok' || s.status === 'empty') return { state: 'ok', msg: s.message };
    return { state: 'off', msg: s.message || 'Not available right now.' };
  };

  const visibleIdeas = useMemo(() => {
    let list = ideas;
    if (tab !== 'all') list = list.filter((i) => SOURCE_FAMILY[i.source] === tab);
    if (src !== 'all') list = list.filter((i) => i.source === src);
    if (group !== 'all') list = list.filter((i) => i.group === group);
    if (intent !== 'all') list = list.filter((i) => i.intent === intent);
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((i) => i.text.includes(t)); }
    return sort === 'az' ? [...list].sort((a, b) => a.text.localeCompare(b.text)) : list;
  }, [ideas, tab, src, group, intent, text, sort]);
  const visiblePrompts = useMemo(() => {
    let list = prompts;
    if (intent !== 'all') list = list.filter((p) => p.intents.includes(intent));
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((p) => p.text.toLowerCase().includes(t)); }
    return list;
  }, [prompts, intent, text]);

  const groupsHere = GROUP_ORDER.filter((g) => ideas.some((i) => (tab === 'all' || SOURCE_FAMILY[i.source] === tab) && i.group === g));
  const related = useMemo(() => ideas.filter((i) => i.group === 'questions').slice(0, 12).map((i) => i.text), [ideas]);
  const questionCount = ideas.filter((i) => i.group === 'questions').length;
  const answering = okSections.filter((s) => (s.kind === 'ai' ? s.prompts.length : s.ideas.length) > 0).length;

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
    const meta = (k: SectionKind | undefined) => { const s = k ? secs[k] : null; return s && s !== 'loading' ? s : null; };
    const lines = [head.join(',')];
    for (const i of visibleIdeas) {
      const s = meta(SOURCE_SECTION[i.source]);
      lines.push([SOURCE_LABEL[i.source], 'search suggestion', i.text, MOD_LABEL[i.group], i.modifier, i.intent, 'wording rules', s?.locationApplied || '', s?.fetchedAt || '', s ? `${s.provider} – ${s.method}` : ''].map(csvCell).join(','));
    }
    if (tab === 'all' || tab === 'ai') {
      const s = meta('ai');
      for (const p of visiblePrompts) lines.push([SOURCE_LABEL[p.model], 'AI prompt (generated example)', p.text, '', '', p.intents.join(' '), 'model', s?.locationApplied || '', s?.fetchedAt || '', p.modelId].map(csvCell).join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `askindia-${query.q.replace(/\s+/g, '-')}-${tab}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  const allOff = done.length === SECTION_KINDS.length && okSections.length === 0;
  const showIdeas = tab !== 'ai';
  const showPrompts = tab === 'all' || tab === 'ai';
  const skel = <span className="skel" />;

  return (
    <main className="rep">
      <form className="rSearch" onSubmit={submit} role="search">
        <label className="sr" htmlFor="rq">Topic</label>
        <input id="rq" className="f" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} maxLength={60} />
        <label className="sr" htmlFor="rr">Place</label>
        <select id="rr" className="f" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select>
        <label className="sr" htmlFor="rl">Language</label>
        <select id="rl" className="f" value={form.lang} onChange={(e) => setForm({ ...form, lang: e.target.value })}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select>
        <button className="btn pri">Search</button>
      </form>

      <header className="rHead">
        <div>
          <p className="eyebrow">What India asks about</p>
          <h1>{query.q}</h1>
          <p className="note">{query.region} · {query.lang}</p>
        </div>
        <div className="rActs">
          <button type="button" className="btn" onClick={exportCsv} disabled={!done.length}>Export CSV</button>
          <button type="button" className="btn" onClick={async () => { await navigator.clipboard.writeText(window.location.href); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 1500); }}>{linkCopied ? 'Link copied' : 'Copy link'}</button>
          <a className="btn" href={`/sources?q=${encodeURIComponent(query.q)}`}>Published sources</a>
        </div>
      </header>

      <dl className="kpis4">
        <div><dt>Questions found</dt><dd><b className="kv">{secs.google === 'loading' ? skel : questionCount}</b><small>who, what, how, kya, kaise…</small></dd></div>
        <div><dt>Search suggestions</dt><dd><b className="kv">{loading.length && !ideas.length ? skel : ideas.length}</b><small>across all search boxes</small></dd></div>
        <div><dt>Sources answering</dt><dd><b className="kv">{loading.length ? skel : `${answering} of ${SECTION_KINDS.length}`}</b><small>{loading.length ? 'loading…' : 'see the list at the bottom'}</small></dd></div>
        <div><dt>Updated</dt><dd><b className="kv">{loading.length && !latest ? skel : latest ? when(latest) : '–'}</b><small>{okSections.some((s) => s.cached) ? 'Saved copy, refreshed daily' : latest ? 'Fetched just now' : 'Nothing fetched'}</small></dd></div>
      </dl>

      <div className="tabs" role="tablist" aria-label="Sources">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => { setTab(t); setSrc('all'); setGroup('all'); }}>
            <FamilyIcon id={t} /> {t === 'all' ? 'All' : FAMILY_LABEL[t]}
            <span className="cnt">{tabLoading(t) && !tabCount(t) ? '…' : tabCount(t)}</span>
          </button>
        ))}
      </div>

      {tab !== 'all' && (
        <div className="srcRow" aria-label="Sources in this tab">
          <button type="button" className={'chip' + (src === 'all' ? ' on' : '')} onClick={() => setSrc('all')}>All {FAMILY_LABEL[tab].toLowerCase()}</button>
          {FAMILY_SOURCES[tab].map((id) => {
            const st = sourceState(id);
            return (
              <button key={id} type="button" className={'chip' + (src === id ? ' on' : '') + (st.state === 'off' ? ' off' : '')} disabled={st.state === 'off'} title={st.msg} onClick={() => setSrc(id)}>
                <SourceIcon id={id} size={18} label={false} /> {SOURCE_LABEL[id]}
                <span className="cnt">{st.state === 'loading' ? '…' : st.state === 'off' ? 'not available' : countFor(id)}</span>
              </button>
            );
          })}
        </div>
      )}

      {loading.length > 0 && <p className="loadingNote" aria-live="polite"><span className="dot" /> Loading {loading.length} of {SECTION_KINDS.length} sources…</p>}

      {allOff && (
        <div className="emptyCard">
          <h2>No live data for this search right now</h2>
          <p>Ask India only shows real search suggestions, so nothing is filled in. {done.find((s) => s.message)?.message}</p>
          <a className="btn" href={`/sources?q=${encodeURIComponent(query.q)}`}>Search published sources instead</a>
        </div>
      )}

      {showPrompts && (prompts.length > 0 || (tab === 'ai' && secs.ai !== 'loading')) && (
        <section className="block" aria-labelledby="aiH">
          <div className="secHead">
            <h2 id="aiH"><FamilyIcon id="ai" /> AI prompts</h2>
            <span className="note">Example prompts written by {secs.ai !== 'loading' && secs.ai.provider ? secs.ai.provider : 'an AI model'} for this topic. They show how people ask AI assistants; they are not counts of real usage.</span>
          </div>
          {secs.ai !== 'loading' && secs.ai.status !== 'ok' && <p className="note pad">{secs.ai.message || 'No prompts yet.'}</p>}
          <ul className="rows">
            {(tab === 'all' ? visiblePrompts.slice(0, 5) : visiblePrompts).map((p) => <AiRow key={p.id} p={p} region={query.region} onWrite={setWriteQ} />)}
          </ul>
          {tab === 'all' && visiblePrompts.length > 5 && <button type="button" className="linkish more" onClick={() => setTab('ai')}>See all {visiblePrompts.length} AI prompts →</button>}
        </section>
      )}

      {showIdeas && (
        <section className="block" aria-labelledby="kwH">
          <div className="secHead">
            <h2 id="kwH"><FamilyIcon id={tab === 'all' ? 'search' : tab} /> {tab === 'all' ? 'What people type' : `${FAMILY_LABEL[tab]} suggestions`}</h2>
            <span className="note">{visibleIdeas.length} shown · suggestions the search box offers as people type</span>
          </div>
          <div className="filters">
            <label className="sr" htmlFor="ft">Filter</label>
            <input id="ft" className="f mini" placeholder="Filter words…" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="seg" role="group" aria-label="Type">
              <button type="button" className={group === 'all' ? 'on' : ''} onClick={() => setGroup('all')}>All</button>
              {groupsHere.map((g) => <button type="button" key={g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>{MOD_LABEL[g]}</button>)}
            </div>
            <label className="sr" htmlFor="fi">Intent</label>
            <select id="fi" className="f mini" value={intent} onChange={(e) => setIntent(e.target.value as Intent4 | 'all')}>
              <option value="all">Any intent</option>{INTENTS.map((i) => <option key={i} value={i}>{INTENT_NAME[i]}</option>)}
            </select>
            <label className="sr" htmlFor="fs">Sort</label>
            <select id="fs" className="f mini" value={sort} onChange={(e) => setSort(e.target.value as 'source' | 'az')}>
              <option value="source">By source and type</option><option value="az">A to Z</option>
            </select>
          </div>
          <div className="rowHead" aria-hidden="true"><span>Source</span><span>Suggestion</span><span>Intent</span><span /></div>
          <ul className="rows">
            {visibleIdeas.slice(0, 400).map((r) => <IdeaRow key={r.id} r={r} onWrite={setWriteQ} origin={originFor(r)} />)}
          </ul>
          {!visibleIdeas.length && !loading.length && (ideas.length
            ? <p className="note pad">Nothing matches these filters.</p>
            : <p className="note pad">No search suggestions could be loaded for this topic right now. Nothing has been filled in.</p>)}
          {visibleIdeas.length > 400 && <p className="note pad">Showing the first 400. Export CSV for all {visibleIdeas.length}.</p>}
        </section>
      )}

      <WikiCard topic={query.q} lang={query.lang} />

      <section className="prov" aria-labelledby="provH">
        <h2 id="provH">Where this data comes from</h2>
        <ul>
          {done.map((s) => (
            <li key={s.kind}>
              <b>{SECTION_NAME[s.kind]}</b>
              {s.status === 'ok' || s.status === 'empty'
                ? <> — {s.provider}: {s.method}. Place asked: {s.locationRequested}; place used: {s.locationApplied || 'not reported'}. Fetched {when(s.fetchedAt)}{s.status === 'empty' ? '. Returned nothing.' : '.'}</>
                : <> — {s.status === 'not_connected' ? 'not connected' : 'not available'}{s.message ? `: ${s.message}` : ''} {s.status !== 'not_connected' && <button type="button" className="linkish" onClick={() => load(s.kind)}>Try again</button>}</>}
            </li>
          ))}
          <li><b>TikTok, Instagram, ChatGPT</b> — not available yet.</li>
        </ul>
        <p className="note">Suggestions are what each search box offers as people type; they show what is commonly searched, not how often. Intent labels are guessed from wording. Ask India shows no search volumes, so nothing here is an estimate.</p>
      </section>

      <ContentDialog question={writeQ} related={related} onClose={() => setWriteQ(null)} />
    </main>
  );
}
