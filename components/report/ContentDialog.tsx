'use client';
import { useState } from 'react';
import Dialog from '@/components/Dialog';
import { mdToHtml } from '@/lib/markdown';
import { STUDIO_FORMATS, STUDIO_LANGUAGES, STUDIO_TONES } from '@/lib/shared';

type Draft = { title: string; metaDescription: string; slug: string; outline: string[]; markdown: string; faq: { q: string; a: string }[]; sources?: { title: string; url: string }[]; researched?: boolean; model?: string };

const LENGTHS = [{ label: 'Short (about 400 words)', v: 400 }, { label: 'Medium (about 900 words)', v: 900 }, { label: 'Long (about 1,500 words)', v: 1500 }];

/** Writes a first draft that answers one question from the report. The draft marks facts to check with [check: …]. */
export default function ContentDialog({ question, topic, related, onClose }: { question: string | null; topic?: string; related: string[]; onClose: () => void }) {
  const [format, setFormat] = useState(STUDIO_FORMATS[0]);
  const [tone, setTone] = useState(STUDIO_TONES[2]);
  const [language, setLanguage] = useState(STUDIO_LANGUAGES[0]);
  const [words, setWords] = useState(900);
  const [audience, setAudience] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [copied, setCopied] = useState(false);

  const close = () => { setDraft(null); setErr(''); setBusy(false); onClose(); };

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question) return;
    setBusy(true); setErr(''); setDraft(null);
    try {
      const r = await fetch('/api/studio/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, topic, format, tone, language, words, audience, related: related.slice(0, 12) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The writer could not finish. Try again.');
      setDraft(j.draft);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally { setBusy(false); }
  };

  // The model sometimes repeats the title as a leading H1 inside the body; the title is shown once.
  const body = draft ? draft.markdown.replace(/^\s*#\s+[^\n]*\n+/, '') : '';
  const full = draft ? `# ${draft.title}\n\n${body}${draft.faq.length ? '\n\n## FAQ\n\n' + draft.faq.map((f) => `**${f.q}**\n\n${f.a}`).join('\n\n') : ''}` : '';
  const srcMd = draft?.sources?.length ? '\n\n## Sources\n\n' + draft.sources.map((x, i) => `${i + 1}. [${x.title || x.url}](${x.url})`).join('\n') : '';
  const html = draft ? `<h1>${draft.title.replace(/</g, '&lt;')}</h1>\n` + mdToHtml(full.replace(/^# [^\n]*\n+/, '') + srcMd) : '';
  const [copiedWhat, setCopiedWhat] = useState('');
  const copy = async (t: string, what: string) => {
    try { await navigator.clipboard.writeText(t); setCopiedWhat(what); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setErr('Copy was blocked by the browser.'); }
  };
  const download = (t: string, ext: string, type: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([t], { type }));
    a.download = `${draft?.slug || 'askindia-draft'}.${ext}`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <Dialog open={!!question} onClose={close} title="Generate content" wide>
      <p className="cdQ"><span className="note">Answering</span><br /><b>{question}</b></p>
      {!draft && (
        <form className="cdForm" onSubmit={run}>
          <label>Format<select className="f" value={format} onChange={(e) => setFormat(e.target.value)}>{STUDIO_FORMATS.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Tone<select className="f" value={tone} onChange={(e) => setTone(e.target.value)}>{STUDIO_TONES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Language<select className="f" value={language} onChange={(e) => setLanguage(e.target.value)}>{STUDIO_LANGUAGES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Length<select className="f" value={words} onChange={(e) => setWords(+e.target.value)}>{LENGTHS.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</select></label>
          <label className="cdWide">Who is it for? <span className="note">(optional)</span><input className="f" value={audience} onChange={(e) => setAudience(e.target.value)} maxLength={160} placeholder="e.g. parents of toddlers in Bengaluru, college students on a budget" /></label>
          <div className="cdGo">
            <button className="btn pri" disabled={busy}>{busy ? 'Writing… (up to a minute)' : 'Write draft'}</button>
            <span className="note">An AI model searches the web first, then writes. Check every fact marked [check: …] before you use it.</span>
          </div>
          {err && <p className="err" role="alert">{err}</p>}
          {busy && <div className="cdWait" role="status"><span className="cdDots" aria-hidden="true"><i /><i /><i /></span> Researching and writing your {format.toLowerCase()}…</div>}
        </form>
      )}
      {draft && (
        <div className="cdOut">
          <div className="cdBar">
            <button type="button" className="btn pri" onClick={() => copy(full + srcMd, 'md')}>{copied && copiedWhat === 'md' ? 'Copied' : 'Copy Markdown'}</button>
            <button type="button" className="btn" onClick={() => copy(html, 'html')}>{copied && copiedWhat === 'html' ? 'Copied' : 'Copy HTML'}</button>
            <button type="button" className="btn" onClick={() => download(full + srcMd, 'md', 'text/markdown')}>Download .md</button>
            <button type="button" className="btn" onClick={() => download(`<!doctype html><meta charset="utf-8"><title>${draft.title.replace(/</g, '&lt;')}</title>${html}`, 'html', 'text/html')}>Download .html</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Change settings</button>
          </div>
          <p className="cdMeta">
            <span className="status-pill">{draft.model ? `Written by ${draft.model}` : 'AI-written'}</span>
            {draft.researched ? <span className="status-pill ok">Researched on the web · {draft.sources!.length} sources</span> : <span className="status-pill warn">Not checked against the web</span>}
            <span className="note">{format} · {tone} · {language}</span>
          </p>
          {draft.metaDescription && <p className="note"><b>Meta description:</b> {draft.metaDescription}</p>}
          <article className="md">
            <h2>{draft.title}</h2>
            <div dangerouslySetInnerHTML={{ __html: mdToHtml(body) }} />
            {draft.faq.length > 0 && <><h3>FAQ</h3>{draft.faq.map((f) => <div key={f.q}><p><b>{f.q}</b></p><p>{f.a}</p></div>)}</>}
          </article>
          {!!draft.sources?.length && (
            <div className="cdSrc"><h3>Web pages the writer used</h3>
              <ol>{draft.sources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer nofollow">{x.title || x.url}<span className="sr"> (opens in a new tab)</span></a></li>)}</ol>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
