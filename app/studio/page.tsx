'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Dialog from '@/components/Dialog';
import { useMe } from '@/components/useMe';
import { mdToHtml } from '@/lib/markdown';
import { STUDIO_FORMATS, STUDIO_LANGUAGES, STUDIO_TONES } from '@/lib/shared';

type DraftRow = { id: string; question: string; format: string; title: string; published_url: string | null; updated_at: string };
type Doc = { id: string | null; question: string; format: string; title: string; meta: string; body: string; publishedUrl: string | null };
const EMPTY: Doc = { id: null, question: '', format: STUDIO_FORMATS[0], title: '', meta: '', body: '', publishedUrl: null };

export default function Studio() {
  const me = useMe();
  const [form, setForm] = useState({ question: '', format: STUDIO_FORMATS[0], tone: STUDIO_TONES[0], language: STUDIO_LANGUAGES[0], words: 900, related: '', notes: '' });
  const [doc, setDoc] = useState<Doc>(EMPTY);
  const [drafts, setDrafts] = useState<DraftRow[] | null>(null);
  const [tab, setTab] = useState<'edit' | 'preview'>('preview');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [wpOpen, setWpOpen] = useState(false);
  const [wp, setWp] = useState({ site: '', username: '', appPassword: '', status: 'draft' });
  const [wpBusy, setWpBusy] = useState(false); const [wpMsg, setWpMsg] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const loadDrafts = () => fetch('/api/studio/drafts').then((r) => (r.ok ? r.json() : { drafts: [] })).then((j) => setDrafts(j.drafts || [])).catch(() => setDrafts([]));

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    let seed: { question?: string; related?: string[] } = {};
    try { seed = JSON.parse(sessionStorage.getItem('kb.studio') || '{}'); } catch { /* ignore */ }
    const qq = p.get('q') || seed.question || '';
    setForm((f) => ({ ...f, question: qq, related: seed.question === qq && seed.related ? seed.related.filter((x) => x !== qq).join('\n') : '' }));
    const id = p.get('draft');
    if (id) openDraft(id);
    loadDrafts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const html = useMemo(() => mdToHtml(doc.body), [doc.body]);
  const signedIn = me?.viewer.signedIn;

  const generate = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (!signedIn) { window.location.href = '/login?next=' + encodeURIComponent('/studio?q=' + encodeURIComponent(form.question)); return; }
    setBusy(true);
    try {
      const r = await fetch('/api/studio/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, related: form.related.split('\n').map((s) => s.trim()).filter(Boolean) }) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error || 'Could not write the draft.'); return; }
      const d = j.draft;
      const faq = d.faq?.length ? `\n\n## Frequently asked questions\n\n${d.faq.map((f: { q: string; a: string }) => `### ${f.q}\n\n${f.a}`).join('\n\n')}` : '';
      setDoc({ id: null, question: form.question, format: form.format, title: d.title, meta: d.metaDescription, body: d.markdown + faq, publishedUrl: null });
      setTab('preview');
      setMsg(`Draft ready${j.remaining != null ? ` · ${j.remaining} drafts left this month` : ''}. Check anything marked [check: …] before publishing.`);
    } catch { setErr('Network problem. Try again.'); }
    finally { setBusy(false); }
  };

  const save = async () => {
    setErr(''); setMsg('');
    const r = await fetch('/api/studio/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: doc.id, question: doc.question, format: doc.format, title: doc.title, metaDescription: doc.meta, body: doc.body, publishedUrl: doc.publishedUrl }) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error || 'Could not save.'); return null; }
    setDoc((d) => ({ ...d, id: j.id })); setMsg('Draft saved.'); loadDrafts(); return j.id as string;
  };
  async function openDraft(id: string) {
    const r = await fetch('/api/studio/drafts?id=' + encodeURIComponent(id));
    const j = await r.json();
    if (!r.ok) { setErr(j.error || 'Could not open.'); return; }
    const d = j.draft;
    setDoc({ id: d.id, question: d.question, format: d.format, title: d.title, meta: d.meta_description || '', body: d.body_md, publishedUrl: d.published_url });
    setTab('preview'); setMsg('');
  }
  const delDraft = async (id: string) => {
    const r = await fetch('/api/studio/drafts?id=' + id, { method: 'DELETE' });
    if (r.ok) { if (doc.id === id) setDoc(EMPTY); loadDrafts(); } else setErr('Could not delete.');
    setConfirmDel(null);
  };

  const download = (text: string, name: string, type: string) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const base = (doc.title || 'draft').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60);
  const fullMd = `# ${doc.title}\n\n${doc.body}`;
  const fullHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${doc.title.replace(/</g, '&lt;')}</title><meta name="description" content="${doc.meta.replace(/"/g, '&quot;')}"></head><body><h1>${doc.title.replace(/</g, '&lt;')}</h1>\n${html}</body></html>`;
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); setMsg('Copied.'); } catch { setErr('Copy was blocked by the browser.'); } };

  const publish = async (e: React.FormEvent) => {
    e.preventDefault(); setWpMsg(''); setWpBusy(true);
    try {
      const r = await fetch('/api/studio/wordpress', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...wp, title: doc.title, html, excerpt: doc.meta }) });
      const j = await r.json();
      if (!r.ok) { setWpMsg(j.error || 'Could not publish.'); return; }
      setWp((w) => ({ ...w, appPassword: '' }));
      setDoc((d) => ({ ...d, publishedUrl: j.link }));
      setWpMsg(j.status === 'publish' ? 'Published.' : 'Sent to WordPress as a draft.');
      if (doc.id) setTimeout(save, 0);
    } catch { setWpMsg('Network problem.'); }
    finally { setWpBusy(false); }
  };

  return (
    <main className="band">
      <div className="wrap">
        <h1 className="ph">Content Studio</h1>
        <p className="note">Turn a real search question into a first draft that answers it directly, for search engines and AI answers. {me && signedIn ? `${me.limits.articlesMonth} drafts a month on your plan.` : ''} {me && !me.features.ai && 'Writing switches on when the site owner adds an Anthropic API key.'}</p>
        <div className="studio">
          <aside>
            <form className="card form" onSubmit={generate}>
              <label>Question or topic<input className="f" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} placeholder="how to choose a laptop for college" maxLength={200} required /></label>
              <label>Format<select className="f" value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>{STUDIO_FORMATS.map((x) => <option key={x}>{x}</option>)}</select></label>
              <div className="two">
                <label>Tone<select className="f" value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })}>{STUDIO_TONES.map((x) => <option key={x}>{x}</option>)}</select></label>
                <label>Language<select className="f" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>{STUDIO_LANGUAGES.map((x) => <option key={x}>{x}</option>)}</select></label>
              </div>
              <label>Length: about {form.words} words<input type="range" min={150} max={2500} step={50} value={form.words} onChange={(e) => setForm({ ...form, words: +e.target.value })} /></label>
              <label>Related questions to answer (one per line)<textarea className="f" rows={4} value={form.related} onChange={(e) => setForm({ ...form, related: e.target.value })} placeholder="Add questions from your Khojbin results" /></label>
              <label>Notes for the writer<textarea className="f" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={600} placeholder="Audience, product to mention, things to avoid…" /></label>
              <button className="btn pri" type="submit" disabled={busy || (me ? !me.features.ai : false)}>{busy ? 'Writing… (up to a minute)' : signedIn === false ? 'Sign in to write' : 'Write draft'}</button>
              {busy && <div className="bar dark"><i /></div>}
            </form>
            <div className="card" style={{ marginTop: 12 }}>
              <h2 style={{ fontSize: 22 }}>Your drafts</h2>
              {!signedIn ? <p className="note">Sign in to save drafts.</p> : drafts === null ? <p>Loading…</p> : !drafts.length ? <p className="note">No saved drafts yet.</p> : (
                <ul className="dlist">{drafts.map((d) => (
                  <li key={d.id}>
                    <button type="button" className="linkish" onClick={() => openDraft(d.id)}>{d.title}</button>
                    <span className="note">{d.format} · {new Date(d.updated_at).toLocaleDateString('en-IN')}{d.published_url ? ' · published' : ''}</span>
                    {confirmDel === d.id
                      ? <span><button className="btn" type="button" onClick={() => delDraft(d.id)}>Delete</button> <button className="btn" type="button" onClick={() => setConfirmDel(null)}>Keep</button></span>
                      : <button type="button" className="ico" aria-label={`Delete ${d.title}`} onClick={() => setConfirmDel(d.id)}>×</button>}
                  </li>
                ))}</ul>
              )}
            </div>
          </aside>
          <section className="card editor" aria-label="Draft">
            {err && <p className="err" role="alert">{err} {/upgrade/i.test(err) && <Link href="/pricing">See plans</Link>}</p>}
            {msg && <p role="status" className="note">{msg}</p>}
            {!doc.body ? (
              <div className="empty"><p>Pick a question from your results (the ✎ button) or type one, then press “Write draft”.</p><Link className="btn" href="/">Find questions to answer</Link></div>
            ) : (
              <>
                <label>Title<input className="f big" value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} /></label>
                <label>Meta description <span className="note">({doc.meta.length}/155)</span><input className="f" value={doc.meta} onChange={(e) => setDoc({ ...doc, meta: e.target.value })} /></label>
                <div className="seg" role="group" aria-label="Editor view">
                  <button type="button" aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>Preview</button>
                  <button type="button" aria-pressed={tab === 'edit'} onClick={() => setTab('edit')}>Edit Markdown</button>
                </div>
                {tab === 'edit'
                  ? <textarea className="f mdEdit" value={doc.body} onChange={(e) => setDoc({ ...doc, body: e.target.value })} aria-label="Draft in Markdown" />
                  : <article className="prose preview" dangerouslySetInnerHTML={{ __html: html }} />}
                <div className="filters" style={{ marginTop: 12 }}>
                  <button className="btn pri" type="button" onClick={save}>{doc.id ? 'Save changes' : 'Save draft'}</button>
                  <button className="btn" type="button" onClick={() => copy(fullMd)}>Copy Markdown</button>
                  <button className="btn" type="button" onClick={() => copy(html)}>Copy HTML</button>
                  <button className="btn" type="button" onClick={() => download(fullMd, base + '.md', 'text/markdown')}>Download .md</button>
                  <button className="btn" type="button" onClick={() => download(fullHtml, base + '.html', 'text/html')}>Download .html</button>
                  <button className="btn" type="button" onClick={() => { setWpMsg(''); setWpOpen(true); }}>Publish to WordPress</button>
                </div>
                {doc.publishedUrl && <p className="note">Published: <a href={doc.publishedUrl} target="_blank" rel="noopener noreferrer">{doc.publishedUrl}</a></p>}
              </>
            )}
          </section>
        </div>
      </div>
      <Dialog open={wpOpen} onClose={() => setWpOpen(false)} title="Publish to WordPress">
        <form className="form" onSubmit={publish}>
          <p className="note">Uses your site’s REST API with an <b>application password</b> (WordPress → Users → Profile → Application passwords). It is used once for this request and not stored.</p>
          <label>Site address<input className="f" value={wp.site} onChange={(e) => setWp({ ...wp, site: e.target.value })} placeholder="https://yourblog.in" required /></label>
          <label>WordPress username<input className="f" value={wp.username} onChange={(e) => setWp({ ...wp, username: e.target.value })} autoComplete="username" required /></label>
          <label>Application password<input className="f" type="password" value={wp.appPassword} onChange={(e) => setWp({ ...wp, appPassword: e.target.value })} autoComplete="off" required /></label>
          <label>Post as<select className="f" value={wp.status} onChange={(e) => setWp({ ...wp, status: e.target.value })}><option value="draft">Draft (review in WordPress first)</option><option value="publish">Published now</option></select></label>
          {wpMsg && <p role="status">{wpMsg}</p>}
          <button className="btn pri" type="submit" disabled={wpBusy}>{wpBusy ? 'Sending…' : 'Send to WordPress'}</button>
        </form>
      </Dialog>
    </main>
  );
}
