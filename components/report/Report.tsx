'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LANGS, REGIONS, fmtV } from '@/lib/shared';
import { csvCell } from '@/lib/sources/format';
import { mdToHtml } from '@/lib/markdown';
import {
  FAMILY_LABEL, INTENT_NAME, INTENT_SHORT, MOD_LABEL, SECTION_KINDS, SOURCE_FAMILY, SOURCE_LABEL,
  type AiPrompt, type AiResponse, type Family, type Intent4, type KeywordIdea, type ModGroup, type Product, type ReportQuery, type Section, type SectionKind, type SourceId,
} from '@/lib/report/types';
import { FamilyIcon, SourceIcon } from './SourceIcon';
import ContentDialog from './ContentDialog';

type Tab = 'all' | Family;
type Load = Section | 'loading';

const TABS: Tab[] = ['all', 'ai', 'search', 'social', 'shopping'];
/** Sources AskIndia shows in each family, including ones with no data provider yet. */
const FAMILY_SOURCES: Record<Family, SourceId[]> = {
  ai: ['gemini', 'chatgpt'],
  search: ['google', 'google_paa', 'bing'],
  social: ['youtube', 'tiktok', 'instagram'],
  shopping: ['google_shopping', 'amazon'],
};
/** Which report section supplies each source. */
const SOURCE_SECTION: Partial<Record<SourceId, SectionKind>> = {
  google: 'google', google_paa: 'serp', bing: 'bing', youtube: 'youtube', amazon: 'amazon', google_shopping: 'serp', gemini: 'ai',
};
const NOT_CONNECTED: Partial<Record<SourceId, string>> = {
  tiktok: 'TikTok search data is not connected yet.',
  instagram: 'Instagram search data is not connected yet.',
  chatgpt: 'ChatGPT answers are not connected yet.',
};
const INTENTS: Intent4[] = ['informational', 'commercial', 'navigational', 'transactional'];
const GROUP_ORDER: ModGroup[] = ['questions', 'prepositions', 'comparisons', 'paa', 'related'];

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const money = (v: number | null, cur: string | null, text: string | null) => {
  if (text) return text;
  if (v === null) return null;
  if (cur === 'INR' || cur === '₹') return '₹' + v.toLocaleString('en-IN');
  return `${cur ? cur + ' ' : ''}${v.toLocaleString('en-IN')}`;
};

function Intents({ list }: { list: (Intent4 | null)[] }) {
  return <span className="ints">{list.filter(Boolean).map((i) => <abbr key={i} className={'int ' + i} title={INTENT_NAME[i!]}>{INTENT_SHORT[i!]}</abbr>)}</span>;
}

function Spark({ pts }: { pts: (number | null)[] }) {
  const v = pts.map((x) => x ?? 0);
  if (v.length < 2 || !v.some(Boolean)) return null;
  const max = Math.max(...v), w = 90, h = 26;
  const d = v.map((x, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * w).toFixed(1)},${(h - 2 - (x / max) * (h - 4)).toFixed(1)}`).join('');
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="spark" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;
}

function ProductStrip({ products, q, sources }: { products: Product[]; q: string; sources: Section[] }) {
  if (!products.length) return null;
  const fetched = sources.map((s) => s.fetchedAt).sort()[0];
  return (
    <section className="prodBox" aria-labelledby="prodH">
      <div className="secHead">
        <h2 id="prodH">Top {products.length} products for “{q}”</h2>
        <span className="note">In the order the store showed them{fetched ? ` · ${when(fetched)}` : ''}. Prices can change.</span>
      </div>
      <ol className="prods">
        {products.map((p) => (
          <li key={p.source + p.rank + p.title} className="prod">
            <span className="rank">{p.rank}</span>
            <div className="pImg">
              {p.imageUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                : <SourceIcon id={p.source} size={40} label={false} />}
            </div>
            <div className="pBody">
              <p className="pTitle" title={p.title}>{p.title}</p>
              <p className="pPrice">{money(p.price, p.currency, p.priceText) || <span className="note">Price not shown</span>}</p>
              <p className="pMeta">
                <SourceIcon id={p.source} size={16} />
                <span>{p.merchant || SOURCE_LABEL[p.source]}</span>
                {p.rating !== null && <span>★ {p.rating.toFixed(1)}{p.reviews ? ` (${fmtV(p.reviews)})` : ''}</span>}
              </p>
              {p.url && <a className="pLink" href={p.url} target="_blank" rel="noopener noreferrer nofollow">View product<span className="sr"> {p.title} (opens in a new tab)</span> ↗</a>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function AiRow({ p, region, onWrite }: { p: AiPrompt; region: string; onWrite: (q: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<AiResponse | null>(null);
  const [copied, setCopied] = useState(false);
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
          <button type="button" className="ico" title="Copy prompt" aria-label="Copy prompt" onClick={async () => { await navigator.clipboard.writeText(p.text); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? '✓' : '⧉'}</button>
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

function IdeaRow({ r, onWrite }: { r: KeywordIdea; onWrite: (q: string) => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const hasDetail = !!(r.detail && (r.detail.snippet || r.detail.url));
  return (
    <li className="row">
      <div className="rMain">
        <SourceIcon id={r.source} />
        <div className="rText">
          {hasDetail
            ? <button type="button" className="q linkish" aria-expanded={open} onClick={() => setOpen(!open)}>{r.text}</button>
            : <span className="q">{r.text}</span>}
          <span className="note">{MOD_LABEL[r.group]}{r.group !== 'paa' && r.group !== 'related' ? ` · “${r.modifier}”` : ''}</span>
        </div>
        <Intents list={[r.intent]} />
        <span className="num nv" title={r.volume === null ? 'Not returned by the source' : r.volumeSource === 'amazon' ? 'Amazon monthly searches' : 'Google Ads monthly searches'}>{fmtV(r.volume)}</span>
        <span className="num nc" title={r.cpcUsd !== null ? `US$${r.cpcUsd.toFixed(2)} from Google Ads` : 'Not returned by the source'}>{r.cpcInr === null ? '–' : '₹' + r.cpcInr.toFixed(2)}</span>
        <div className="rAct">
          <button type="button" className="btn sm" onClick={() => onWrite(r.text)}>Generate content</button>
          <a className="ico" title="Find published evidence" aria-label={`Find published evidence for ${r.text}`} href={`/sources?q=${encodeURIComponent(r.text)}`}>📚</a>
          <button type="button" className="ico" title="Copy" aria-label={`Copy ${r.text}`} onClick={async () => { await navigator.clipboard.writeText(r.text); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? '✓' : '⧉'}</button>
        </div>
      </div>
      {open && r.detail && (
        <div className="paaBox">
          {r.detail.snippet && <p>{r.detail.snippet}</p>}
          {r.detail.url && <a href={r.detail.url} target="_blank" rel="noopener noreferrer nofollow">{r.detail.title || r.detail.url} ↗</a>}
        </div>
      )}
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
  const [sort, setSort] = useState<'volume' | 'az'>('volume');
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
      setSecs((s) => ({ ...s, [kind]: { kind, status: 'error', message: (e as Error).message, ideas: [], products: [], prompts: [], provider: null, method: null, fetchedAt: new Date().toISOString(), locationRequested: query.region, locationApplied: null } }));
    }
  }, [query]);

  useEffect(() => { setForm(query); SECTION_KINDS.forEach((k) => load(k)); setTab('all'); setSrc('all'); }, [query, load]);

  const done = useMemo(() => SECTION_KINDS.map((k) => secs[k]).filter((s): s is Section => s !== 'loading'), [secs]);
  const loading = SECTION_KINDS.filter((k) => secs[k] === 'loading');
  const google = secs.google !== 'loading' ? secs.google : null;
  const seed = google?.seed || null;
  const gLoading = secs.google === 'loading';
  const gOk = !!google && (google.status === 'ok' || google.status === 'empty');

  const ideas = useMemo(() => {
    const out: KeywordIdea[] = [];
    const seen = new Set<string>();
    for (const s of done) for (const i of s.ideas) { if (!seen.has(i.id)) { seen.add(i.id); out.push(i); } }
    return out;
  }, [done]);
  const prompts = useMemo(() => (secs.ai !== 'loading' ? secs.ai.prompts : []), [secs.ai]);
  const products = useMemo(() => {
    const serp = secs.serp !== 'loading' ? secs.serp.products : [];
    const amz = secs.amazon !== 'loading' ? secs.amazon.products : [];
    const list = serp.length >= 6 ? serp : [...serp, ...amz];
    return list.slice(0, 10).map((p, i) => ({ ...p, rank: i + 1 }));
  }, [secs.serp, secs.amazon]);

  const countFor = (id: SourceId) => (id === 'gemini' ? prompts.length : id === 'google_shopping' ? products.filter((p) => p.source === 'google_shopping').length : ideas.filter((i) => i.source === id).length);
  const famCount = (f: Family) => FAMILY_SOURCES[f].reduce((n, id) => n + countFor(id), 0) + (f === 'shopping' ? products.filter((p) => p.source === 'amazon').length : 0);
  const tabCount = (t: Tab) => (t === 'all' ? (['ai', 'search', 'social', 'shopping'] as Family[]).reduce((n, f) => n + famCount(f), 0) : famCount(t));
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
    return [...list].sort(sort === 'az' ? (a, b) => a.text.localeCompare(b.text) : (a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  }, [ideas, tab, src, group, intent, text, sort]);
  const visiblePrompts = useMemo(() => {
    let list = prompts;
    if (intent !== 'all') list = list.filter((p) => p.intents.includes(intent));
    if (text.trim()) { const t = text.trim().toLowerCase(); list = list.filter((p) => p.text.toLowerCase().includes(t)); }
    return list;
  }, [prompts, intent, text]);

  const groupsHere = GROUP_ORDER.filter((g) => ideas.some((i) => (tab === 'all' || SOURCE_FAMILY[i.source] === tab) && i.group === g));
  const related = useMemo(() => ideas.filter((i) => i.group === 'questions' || i.group === 'paa').slice(0, 12).map((i) => i.text), [ideas]);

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
    const head = ['source', 'type', 'text', 'group', 'modifier', 'intent', 'intent_source', 'monthly_searches', 'volume_source', 'cpc_inr', 'cpc_usd', 'competition_index', 'location', 'fetched_at', 'provider'];
    const meta = (k: SectionKind | undefined) => { const s = k ? secs[k] : null; return s && s !== 'loading' ? s : null; };
    const lines = [head.join(',')];
    for (const i of visibleIdeas) {
      const s = meta(SOURCE_SECTION[i.source]);
      lines.push([SOURCE_LABEL[i.source], 'keyword', i.text, MOD_LABEL[i.group], i.modifier, i.intent || '', i.intentSource || '', i.volume ?? '', i.volumeSource || '', i.cpcInr ?? '', i.cpcUsd ?? '', i.competition ?? '', s?.locationApplied || '', s?.fetchedAt || '', s ? `${s.provider} – ${s.method}` : ''].map(csvCell).join(','));
    }
    if (tab === 'all' || tab === 'ai') {
      const s = meta('ai');
      for (const p of visiblePrompts) lines.push([SOURCE_LABEL[p.model], 'ai prompt (generated example)', p.text, '', '', p.intents.join(' '), 'model', '', '', '', '', '', s?.locationApplied || '', s?.fetchedAt || '', `${p.modelId}`].map(csvCell).join(','));
    }
    if (tab === 'all' || tab === 'shopping') {
      for (const p of products) lines.push([SOURCE_LABEL[p.source], 'product', p.title, `rank ${p.rank}`, p.merchant || '', '', '', '', '', p.currency === 'INR' ? p.price ?? '' : '', '', '', '', '', p.url || ''].map(csvCell).join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `askindia-${query.q.replace(/\s+/g, '-')}-${tab}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  const allOff = done.length === SECTION_KINDS.length && done.every((s) => s.status === 'not_connected' || s.status === 'unavailable' || s.status === 'error');
  const showIdeas = tab !== 'ai';
  const showPrompts = tab === 'all' || tab === 'ai';
  const showProducts = tab === 'all' || tab === 'shopping';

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
        <div><dt>Searches / month</dt><dd><b className="kv">{gLoading ? <span className="skel" /> : fmtV(seed?.volume ?? null)}</b><small>{gOk ? `Google Ads · ${google?.locationApplied || query.region}` : 'Google data not available'}</small>{seed && <Spark pts={seed.trend.map((t) => t.volume)} />}</dd></div>
        <div><dt>Cost per click</dt><dd><b className="kv">{gLoading ? <span className="skel" /> : seed?.cpcInr != null ? '₹' + seed.cpcInr.toFixed(2) : '–'}</b><small>{seed?.cpcUsd != null ? `US$${seed.cpcUsd.toFixed(2)} from Google Ads` : gOk ? 'Google Ads' : 'Google data not available'}</small></dd></div>
        <div><dt>Ad competition</dt><dd><b className="kv">{gLoading ? <span className="skel" /> : seed?.competitionLevel ? seed.competitionLevel.toLowerCase() : '–'}</b><small>{seed?.competition != null ? `index ${seed.competition}/100` : gOk ? 'Google Ads' : 'Google data not available'}</small></dd></div>
        <div><dt>Updated</dt><dd><b className="kv">{gLoading ? <span className="skel" /> : gOk ? when(google!.fetchedAt) : '–'}</b><small>{!gOk ? 'Nothing fetched from Google' : google?.cached ? 'Saved copy, refreshed weekly' : 'Fetched just now'}</small></dd></div>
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
                <span className="cnt">{st.state === 'loading' ? '…' : st.state === 'off' ? 'not connected' : countFor(id)}</span>
              </button>
            );
          })}
        </div>
      )}

      {loading.length > 0 && <p className="loadingNote" aria-live="polite"><span className="dot" /> Loading {loading.length} of {SECTION_KINDS.length} sources…</p>}

      {allOff && (
        <div className="emptyCard">
          <h2>No live data for this search right now</h2>
          <p>AskIndia only shows real search data, so nothing is filled in. {done.find((s) => s.message)?.message}</p>
          <a className="btn" href={`/sources?q=${encodeURIComponent(query.q)}`}>Search published sources instead</a>
        </div>
      )}

      {showProducts && <ProductStrip products={tab === 'shopping' && src !== 'all' ? products.filter((p) => p.source === src) : products} q={query.q} sources={[secs.serp, secs.amazon].filter((s): s is Section => s !== 'loading')} />}

      {showPrompts && (prompts.length > 0 || (tab === 'ai' && secs.ai !== 'loading')) && (
        <section className="block" aria-labelledby="aiH">
          <div className="secHead">
            <h2 id="aiH"><FamilyIcon id="ai" /> AI prompts</h2>
            <span className="note">Example prompts written by {secs.ai !== 'loading' && secs.ai.provider ? secs.ai.provider : 'an AI model'} for this topic. They show how people ask AI assistants; they are not counts of real usage.</span>
          </div>
          {secs.ai !== 'loading' && secs.ai.status !== 'ok' && <p className="note">{secs.ai.message || 'No prompts yet.'}</p>}
          <ul className="rows">
            {(tab === 'all' ? visiblePrompts.slice(0, 5) : visiblePrompts).map((p) => <AiRow key={p.id} p={p} region={query.region} onWrite={setWriteQ} />)}
          </ul>
          {tab === 'all' && visiblePrompts.length > 5 && <button type="button" className="linkish more" onClick={() => setTab('ai')}>See all {visiblePrompts.length} AI prompts →</button>}
        </section>
      )}

      {showIdeas && (
        <section className="block" aria-labelledby="kwH">
          <div className="secHead">
            <h2 id="kwH"><FamilyIcon id={tab === 'all' ? 'search' : tab} /> {tab === 'all' ? 'Searches and questions' : tab === 'shopping' ? 'Shopping searches' : `${FAMILY_LABEL[tab]} searches`}</h2>
            <span className="note">{visibleIdeas.length} shown</span>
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
            <select id="fs" className="f mini" value={sort} onChange={(e) => setSort(e.target.value as 'volume' | 'az')}>
              <option value="volume">Most searched first</option><option value="az">A to Z</option>
            </select>
          </div>
          <div className="rowHead" aria-hidden="true"><span>Source</span><span>Search</span><span>Intent</span><span>Searches/mo</span><span>CPC</span><span /></div>
          <ul className="rows">
            {visibleIdeas.slice(0, 300).map((r) => <IdeaRow key={r.id} r={r} onWrite={setWriteQ} />)}
          </ul>
          {!visibleIdeas.length && !loading.length && (ideas.length
            ? <p className="note pad">Nothing matches these filters.</p>
            : <p className="note pad">No search data could be loaded for this topic right now. {done.find((x) => x.kind !== 'ai' && x.message)?.message} Nothing has been filled in.</p>)}
          {visibleIdeas.length > 300 && <p className="note pad">Showing the first 300. Export CSV for all {visibleIdeas.length}.</p>}
        </section>
      )}

      <section className="prov" aria-labelledby="provH">
        <h2 id="provH">Where this data comes from</h2>
        <ul>
          {done.map((s) => (
            <li key={s.kind}>
              <b>{({ google: 'Google', serp: 'Google results page', bing: 'Bing', youtube: 'YouTube', amazon: 'Amazon', ai: 'AI prompts' } as Record<SectionKind, string>)[s.kind]}</b>
              {s.status === 'ok' || s.status === 'empty'
                ? <> — {s.provider}: {s.method}. Place asked: {s.locationRequested}; place used: {s.locationApplied || 'not reported'}. Fetched {when(s.fetchedAt)}{s.status === 'empty' ? '. Returned nothing.' : '.'}{s.message ? ` ${s.message}` : ''}</>
                : <> — {s.status === 'not_connected' ? 'not connected' : 'not available'}{s.message ? `: ${s.message}` : ''} {s.status !== 'not_connected' && <button type="button" className="linkish" onClick={() => load(s.kind)}>Try again</button>}</>}
            </li>
          ))}
          <li><b>TikTok, Instagram, ChatGPT</b> — not connected yet.</li>
        </ul>
        <p className="note">Intent labels come from DataForSEO’s intent model where marked, otherwise from wording rules. A “–” means the source returned no number; it is never a zero.</p>
      </section>

      <ContentDialog question={writeQ} related={related} onClose={() => setWriteQ(null)} />
    </main>
  );
}
