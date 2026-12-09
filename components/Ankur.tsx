'use client';
import { useEffect, useRef, useState } from 'react';
import { mdToHtml } from '@/lib/markdown';

/** Ankur ("sprout"): the Ask India helper's mascot. A small original SVG drawing. */
export function AnkurFace({ size = 40, mood = 'idle' }: { size?: number; mood?: 'idle' | 'think' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={'ankurFace ' + mood}>
      <g className="ankLeaves">
        <path d="M31 17C27 7 17 5 11 9c4 8 12 11 20 8Z" fill="#4E9A6B" />
        <path d="M33 17c3-10 13-13 20-9-4 8-12 12-20 9Z" fill="#6DB585" />
        <path d="M32 24V15" stroke="#2F6B4A" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <ellipse cx="32" cy="41" rx="20" ry="18" fill="#7CC28F" />
      <ellipse cx="32" cy="44" rx="14" ry="11" fill="#A6D9B0" />
      <g className="ankEyes">
        <ellipse cx="24.5" cy="37" rx="3" ry="3.6" fill="#202A39" />
        <ellipse cx="39.5" cy="37" rx="3" ry="3.6" fill="#202A39" />
        <circle cx="25.6" cy="35.7" r="1" fill="#fff" />
        <circle cx="40.6" cy="35.7" r="1" fill="#fff" />
      </g>
      <path d="M28 45c2.4 2.2 5.6 2.2 8 0" stroke="#202A39" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="19" cy="44" rx="3" ry="1.8" fill="#F3A99A" opacity=".8" />
      <ellipse cx="45" cy="44" rx="3" ry="1.8" fill="#F3A99A" opacity=".8" />
    </svg>
  );
}

type Msg = { role: 'user' | 'assistant'; text: string; sources?: { title: string; url: string }[]; error?: boolean };
type Ctx = { topic?: string; region?: string; lang?: string; suggestions?: string[] };
declare global { interface Window { __askIndiaContext?: Ctx } }

const STARTERS_REPORT = ['Which of these questions should I write about first?', 'What does the intent label mean?', 'Why are there no search volumes?'];
const STARTERS = ['How do I start a research project?', 'How do I find academic sources?', 'What can Ask India do?'];

/** Floating "Ask Ankur" chat. Answers are AI-written and say so; the current report is passed as context. */
export default function Ankur() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [ctx, setCtx] = useState<Ctx>({});
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (open) { setCtx(window.__askIndiaContext || {}); requestAnimationFrame(() => input.current?.focus()); } }, [open]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [msgs, busy]);

  const close = () => { setOpen(false); requestAnimationFrame(() => launcher.current?.focus()); };
  const send = async (q: string) => {
    const t = q.trim();
    if (t.length < 2 || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', text: t }];
    setMsgs(next); setText(''); setBusy(true);
    try {
      const c = window.__askIndiaContext || {};
      const r = await fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.filter((m) => !m.error).map(({ role, text: x }) => ({ role, text: x })), context: { ...c, page: window.location.pathname + window.location.search } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Ankur could not answer just now.');
      setMsgs((m) => [...m, { role: 'assistant', text: j.answer, sources: j.sources }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', text: (e as Error).message, error: true }]);
    } finally { setBusy(false); }
  };

  const starters = ctx.topic ? STARTERS_REPORT : STARTERS;
  return (
    <>
      <button ref={launcher} type="button" className={'ankLaunch' + (open ? ' hide' : '')} onClick={() => setOpen(true)} aria-label="Ask Ankur" aria-haspopup="dialog" aria-expanded={open}>
        <AnkurFace size={34} /> <span>Ask Ankur</span>
      </button>
      {open && (
        <div className="ankPanel" role="dialog" aria-modal="false" aria-labelledby="ankH" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
          <div className="ankHead">
            <AnkurFace size={44} mood={busy ? 'think' : 'idle'} />
            <div><h2 id="ankH">Ankur</h2><p>Your Ask India helper{ctx.topic ? <> · talking about “{ctx.topic}”</> : ''}</p></div>
            <button type="button" className="ankX" onClick={close} aria-label="Close Ankur">×</button>
          </div>
          <div className="ankLog" ref={log} role="log" aria-live="polite" aria-relevant="additions">
            <div className="ankMsg bot"><p>Hi! I’m Ankur 🌱 Ask me any doubt about your topic, your research or how Ask India works.</p></div>
            {msgs.map((m, i) => (
              <div key={i} className={'ankMsg ' + (m.role === 'user' ? 'me' : 'bot') + (m.error ? ' err' : '')}>
                {m.role === 'user' ? <p>{m.text}</p> : <div dangerouslySetInnerHTML={{ __html: mdToHtml(m.text) }} />}
                {!!m.sources?.length && <details className="ankSrc"><summary>{m.sources.length} web sources</summary><ol>{m.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || s.url}</a></li>)}</ol></details>}
              </div>
            ))}
            {busy && <div className="ankMsg bot typing" role="status"><span className="cdDots" aria-hidden="true"><i /><i /><i /></span><span className="sr">Ankur is typing</span></div>}
            {!msgs.length && (
              <ul className="ankStart" aria-label="Example questions">
                {starters.map((s) => <li key={s}><button type="button" className="chip" onClick={() => send(s)}>{s}</button></li>)}
              </ul>
            )}
          </div>
          <form className="ankForm" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <label className="sr" htmlFor="ankIn">Your question for Ankur</label>
            <textarea id="ankIn" ref={input} rows={1} value={text} maxLength={1500} placeholder="Ask a doubt…" onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }} />
            <button className="btn pri" disabled={busy || text.trim().length < 2} aria-label="Send">Send</button>
          </form>
          <p className="ankNote">Answers are written by AI and can be wrong. Check anything important.</p>
        </div>
      )}
    </>
  );
}
