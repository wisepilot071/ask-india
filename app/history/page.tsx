'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type H = { id: number; keyword: string; region: string; lang: string; source: string; data_type: string; idea_count: number; created_at: string };

export default function History() {
  const [list, setList] = useState<H[] | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [err, setErr] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);

  const load = () => fetch('/api/history').then(async (r) => {
    const j = await r.json();
    if (r.status === 401) { setSignIn(true); setList([]); return; }
    if (!r.ok) { setErr(j.error || 'Could not load.'); setList([]); return; }
    setList(j.history);
  }).catch(() => { setErr('Network problem.'); setList([]); });
  useEffect(() => { load(); }, []);

  const del = async (id?: number) => {
    const r = await fetch('/api/history' + (id ? '?id=' + id : ''), { method: 'DELETE' });
    if (!r.ok) setErr('Could not delete.'); else load();
    setConfirmAll(false);
  };
  const href = (h: H) => `/?q=${encodeURIComponent(h.keyword)}${h.region !== 'All India' ? '&region=' + encodeURIComponent(h.region) : ''}${h.source !== 'Google' ? '&source=' + encodeURIComponent(h.source) : ''}`;

  return (
    <main className="band">
      <div className="page">
        <h1>Search history</h1>
        <p className="note">Every search you ran while signed in. Opening one again is free while its data is cached.</p>
        {signIn && <div className="card"><p>Sign in to keep a history of your searches.</p><Link className="btn pri" href="/login?next=/history">Sign in</Link></div>}
        {err && <p className="err">{err}</p>}
        {list && list.length > 0 && (
          <p>{confirmAll ? <><button className="btn" type="button" onClick={() => del()}>Yes, clear all history</button> <button className="btn" type="button" onClick={() => setConfirmAll(false)}>Keep it</button></>
            : <button className="btn" type="button" onClick={() => setConfirmAll(true)}>Clear history</button>}</p>
        )}
        {list === null ? <p>Loading…</p> : !signIn && !list.length ? <div className="card"><p>No searches yet.</p><Link className="btn pri" href="/">Search a topic</Link></div> : (
          <div className="plist">
            {list.map((h) => (
              <div key={h.id} className="card">
                <div><b>{h.keyword}</b><div className="note">{h.region} · {h.lang} · {h.source} · {h.idea_count} ideas · {new Date(h.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div></div>
                <Link className="btn pri" href={href(h)}>Open</Link>
                <button className="btn" type="button" aria-label={`Remove ${h.keyword} from history`} onClick={() => del(h.id)}>Remove</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
