'use client';
import { useState } from 'react';
import Dialog from '@/components/Dialog';
import { mdToHtml } from '@/lib/markdown';
import { STUDIO_FORMATS, STUDIO_LANGUAGES, STUDIO_TONES } from '@/lib/shared';

type Draft = { title: string; metaDescription: string; slug: string; outline: string[]; markdown: string; faq: { q: string; a: string }[] };

const LENGTHS = [{ label: 'Short (about 400 words)', v: 400 }, { label: 'Medium (about 900 words)', v: 900 }, { label: 'Long (about 1,500 words)', v: 1500 }];

/** Writes a first draft that answers one question from the report. The draft marks facts to check with [check: …]. */
export default function ContentDialog({ question, related, onClose }: { question: string | null; related: string[]; onClose: () => void }) {
  const [format, setFormat] = useState(STUDIO_FORMATS[0]);
  const [tone, setTone] = useState(STUDIO_TONES[2]);
  const [language, setLanguage] = useState(STUDIO_LANGUAGES[0]);
  const [words, setWords] = useState(900);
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
      const r = await fetch('/api/studio/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, format, tone, language, words, related: related.slice(0, 12) }) });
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
  const copy = async () => { await navigator.clipboard.writeText(full); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([full], { type: 'text/markdown' }));
    a.download = `${draft?.slug || 'askindia-draft'}.md`;
    a.click(); URL.revokeObjectURL(a.href);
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
          <div className="cdGo">
            <button className="btn pri" disabled={busy}>{busy ? 'Writing… (up to a minute)' : 'Write draft'}</button>
            <span className="note">Written by an AI model. Check every fact marked [check: …] before you use it.</span>
          </div>
          {err && <p className="err" role="alert">{err}</p>}
        </form>
      )}
      {draft && (
        <div className="cdOut">
          <div className="cdBar">
            <button type="button" className="btn pri" onClick={copy}>{copied ? 'Copied' : 'Copy Markdown'}</button>
            <button type="button" className="btn" onClick={download}>Download .md</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Change settings</button>
          </div>
          {draft.metaDescription && <p className="note"><b>Meta description:</b> {draft.metaDescription}</p>}
          <article className="md">
            <h2>{draft.title}</h2>
            <div dangerouslySetInnerHTML={{ __html: mdToHtml(body) }} />
            {draft.faq.length > 0 && <><h3>FAQ</h3>{draft.faq.map((f) => <div key={f.q}><p><b>{f.q}</b></p><p>{f.a}</p></div>)}</>}
          </article>
        </div>
      )}
    </Dialog>
  );
}
