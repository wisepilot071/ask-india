'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { METHODS, type Method, type ProjectSummary } from '@/lib/workspace/types';
import '../workspace.css';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function WorkspaceList() {
  const router = useRouter();
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'signed_out' | 'not_configured' | 'error'>('loading');
  const [msg, setMsg] = useState('');
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [method, setMethod] = useState<Method>('literature_review');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('q')) { setTitle(p.get('q')!.slice(0, 160)); setQuestion(p.get('q')!.slice(0, 600)); }
    fetch('/api/workspace').then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) { setList(j.projects); setState('ok'); return; }
      setMsg(j.error || 'Could not load your projects.');
      setState(j.kind === 'signed_out' ? 'signed_out' : j.kind === 'not_configured' ? 'not_configured' : 'error');
    }).catch(() => { setState('error'); setMsg('Could not reach Ask India. Check your connection.'); });
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('');
    const r = await fetch('/api/workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, question, method }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) router.push(`/workspace/${j.id}`); else setMsg(j.error || 'Could not create the project.');
  }

  return (
    <main className="band"><div className="wrap ws">
      <p className="eyebrow">Your research</p>
      <h1>Research projects</h1>
      <p className="lede2">Keep your question, the sources you found, the exact passages that back each point, and your notes in one place. Export a brief with references when you are done.</p>

      {state === 'loading' && <p className="note" role="status">Loading your projects…</p>}
      {state === 'signed_out' && (
        <div className="card wsEmpty">
          <h2>Sign in to keep your research</h2>
          <p>Searching is free without an account. Projects need one so only you (and people you invite) can see your work.</p>
          <Link className="btn pri" href="/login?next=/workspace">Sign in or create a free account</Link>
        </div>
      )}
      {(state === 'not_configured' || state === 'error') && <p className="err" role="alert">{msg}</p>}

      {state === 'ok' && (
        <div className="wsGrid">
          <form className="card wsNew" onSubmit={create} aria-labelledby="newh">
            <h2 id="newh">Start a project</h2>
            <label>Project name<input className="f" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required placeholder="e.g. Electronic toys and preschool learning" /></label>
            <label>Research question <span className="note">(you can change it later)</span>
              <textarea className="f" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={600} placeholder="Do electronic toys improve preschool learning?" />
            </label>
            <fieldset className="wsMethods"><legend>Kind of project</legend>
              {METHODS.map((m) => (
                <label key={m.id} className={method === m.id ? 'on' : ''}>
                  <input type="radio" name="method" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} />
                  <b>{m.label}</b><small>{m.hint}</small>
                </label>
              ))}
            </fieldset>
            {msg && <p className="err" role="alert">{msg}</p>}
            <button className="btn pri" disabled={busy}>{busy ? 'Creating…' : 'Create project'}</button>
          </form>

          <section aria-labelledby="listh">
            <h2 id="listh" className="wsH2">{list?.length ? `${list.length} project${list.length === 1 ? '' : 's'}` : 'No projects yet'}</h2>
            {!list?.length && <p className="note">Your first project will appear here. You can also save sources from <Link href="/sources">Find academic sources</Link> or questions from a topic report straight into a project.</p>}
            <ul className="wsList">
              {list?.map((p) => (
                <li key={p.id}>
                  <Link href={`/workspace/${p.id}`} className="card wsItem">
                    <b>{p.title}</b>
                    {p.question && <span>{p.question}</span>}
                    <small className="note">{METHODS.find((m) => m.id === p.method)?.label} · {p.role === 'owner' ? 'yours' : `shared with you (${p.role})`} · updated {fmt(p.updated_at)}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div></main>
  );
}
