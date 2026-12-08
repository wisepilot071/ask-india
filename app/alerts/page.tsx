'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AI_SOURCE, LANGS, REGIONS, SOURCES } from '@/lib/shared';

type A = { id: string; keyword: string; region: string; lang: string; source: string; last_new: string[] | null; last_run_at: string | null; last_error: string | null; created_at: string };

export default function Alerts() {
  const [list, setList] = useState<A[] | null>(null);
  const [meta, setMeta] = useState<{ limit: number; email: boolean; to: string | null }>({ limit: 0, email: false, to: null });
  const [signIn, setSignIn] = useState(false);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [f, setF] = useState({ keyword: '', region: 'All India', lang: LANGS[0].label, source: 'Google' });
  const [busy, setBusy] = useState(false);

  const load = () => fetch('/api/alerts').then(async (r) => {
    const j = await r.json();
    if (r.status === 401) { setSignIn(true); setList([]); return; }
    if (!r.ok) { setErr(j.error || 'Could not load.'); setList([]); return; }
    setList(j.alerts); setMeta({ limit: j.limit, email: j.email, to: j.to });
  }).catch(() => { setErr('Network problem.'); setList([]); });
  useEffect(() => { load(); }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setOk(''); setBusy(true);
    const r = await fetch('/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) { setErr(j.error || 'Could not add.'); return; }
    setOk(`Now tracking “${f.keyword}”.`); setF({ ...f, keyword: '' }); load();
  };
  const del = async (id: string) => { const r = await fetch('/api/alerts?id=' + id, { method: 'DELETE' }); if (r.ok) load(); else setErr('Could not remove.'); };

  return (
    <main className="band">
      <div className="page">
        <h1>Listening alerts</h1>
        <p className="note">Khojbin checks each topic once a week and {meta.email ? <>emails {meta.to || 'you'} the new questions</> : 'lists the new questions here (email is not switched on for this site yet)'}. <Link href="/features/alerts">How alerts work</Link></p>
        {signIn ? <div className="card"><p>Sign in to track topics.</p><Link className="btn pri" href="/login?next=/alerts">Sign in</Link></div> : (
          <>
            <form className="card form grid4" onSubmit={add}>
              <label>Topic<input className="f" value={f.keyword} onChange={(e) => setF({ ...f, keyword: e.target.value })} placeholder="your brand or topic" maxLength={60} required /></label>
              <label>Region<select className="f" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              <label>Language<select className="f" value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value })}>{LANGS.map((l) => <option key={l.label}>{l.label}</option>)}</select></label>
              <label>Source<select className="f" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>{SOURCES.map((s) => <option key={s} value={s}>{s === AI_SOURCE ? 'AI assistants' : s}</option>)}</select></label>
              <button className="btn pri" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Track topic'}</button>
              <p className="note">{list ? `${list.length} of ${meta.limit} topics used.` : ''}</p>
            </form>
            {err && <p className="err" role="alert">{err} {/upgrade/i.test(err) && <Link href="/pricing">See plans</Link>}</p>}
            {ok && <p role="status">{ok}</p>}
            {list === null ? <p>Loading…</p> : !list.length ? <p className="note" style={{ marginTop: 12 }}>No topics tracked yet.</p> : (
              <div className="plist">
                {list.map((a) => (
                  <div key={a.id} className="card alertCard">
                    <div>
                      <b>{a.keyword}</b>
                      <div className="note">{a.region} · {a.lang} · {a.source} · {a.last_run_at ? `last checked ${new Date(a.last_run_at).toLocaleDateString('en-IN')}` : 'first check on the next weekly run'}</div>
                      {a.last_error && <div className="err">Last check failed: {a.last_error}</div>}
                      {a.last_new && a.last_new.length > 0 && (
                        <details><summary>{a.last_new.length} new questions at the last check</summary><ul>{a.last_new.slice(0, 50).map((q) => <li key={q}>{q}</li>)}</ul></details>
                      )}
                      {a.last_run_at && a.last_new && !a.last_new.length && <div className="note">No new questions at the last check.</div>}
                    </div>
                    <Link className="btn" href={`/?q=${encodeURIComponent(a.keyword)}`}>Open</Link>
                    <button className="btn" type="button" onClick={() => del(a.id)}>Stop tracking</button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
