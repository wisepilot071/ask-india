'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import type { ProjectSummary } from '@/lib/workspace/types';

type Payload = { type: 'source'; sourceKey: string } | { type: 'question'; text: string; origin: Record<string, unknown> };

/** One shared cache of the user's projects per page view, so many buttons do not refetch. */
let cache: Promise<{ ok: true; projects: ProjectSummary[] } | { ok: false; kind: string; error: string }> | null = null;
function projects(fresh = false) {
  if (!cache || fresh) {
    cache = fetch('/api/workspace', { cache: 'no-store' }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      return r.ok ? { ok: true as const, projects: j.projects as ProjectSummary[] } : { ok: false as const, kind: j.kind || 'error', error: j.error || 'Could not load projects.' };
    }).catch(() => ({ ok: false as const, kind: 'error', error: 'Could not reach Ask India.' }));
  }
  return cache;
}

export default function SaveToProject({ payload, label = 'Save to project', newTitle, compact }: { payload: Payload; label?: string; newTitle: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'signed_out' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [saved, setSaved] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!open) return;
    setState('loading');
    projects().then((r) => {
      if (r.ok) { setList(r.projects.filter((p) => p.role !== 'viewer')); setState('idle'); }
      else { setState(r.kind === 'signed_out' ? 'signed_out' : 'error'); setMsg(r.error); }
    });
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  async function saveTo(id: string, title: string) {
    setBusy(true); setMsg('');
    const r = await fetch(`/api/workspace/${id}/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg(j.error || 'Could not save.'); return; }
    setSaved({ id, title }); setOpen(false);
    setMsg(j.already ? `Already in “${title}”.` : `Saved to “${title}”.`);
  }
  async function createAndSave() {
    setBusy(true); setMsg('');
    const r = await fetch('/api/workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: newTitle.slice(0, 160) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); setMsg(j.error || 'Could not create a project.'); return; }
    projects(true);
    await saveTo(j.id, newTitle.slice(0, 160));
  }

  return (
    <div className="s2p" ref={box}>
      <button type="button" className={compact ? 'lnk' : 'btn'} aria-expanded={open} aria-controls={uid} onClick={() => setOpen((v) => !v)} disabled={busy}>
        {busy ? 'Saving…' : label}
      </button>
      {open && (
        <div className="s2pMenu card" id={uid} role="dialog" aria-label="Choose a project">
          {state === 'loading' && <p className="note">Loading your projects…</p>}
          {state === 'signed_out' && <p>Projects need a free account. <Link href={`/login?next=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/')}`}>Sign in</Link></p>}
          {state === 'error' && <p className="err">{msg}</p>}
          {state === 'idle' && list && (
            <ul>
              {list.map((p) => <li key={p.id}><button type="button" onClick={() => saveTo(p.id, p.title)}>{p.title}</button></li>)}
              <li><button type="button" className="new" onClick={createAndSave}>+ New project “{newTitle.slice(0, 40)}”</button></li>
            </ul>
          )}
        </div>
      )}
      {msg && !open && <span className="note s2pMsg" role="status">{msg}{saved && <> <Link href={`/workspace/${saved.id}`}>Open</Link></>}</span>}
    </div>
  );
}
