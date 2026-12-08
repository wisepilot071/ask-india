'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Limits } from '@/lib/shared';

type P = { id: string; name: string; keyword: string; region: string; lang: string; source: string; data_type: string; created_at: string; updated_at: string; folder_id: string | null; team_id: string | null; user_id: string };
type F = { id: string; name: string };
type T = { id: string; name: string };
type Filter = { kind: 'all' } | { kind: 'none' } | { kind: 'folder'; id: string } | { kind: 'team'; id: string };

const typeLabel = (t: string) => (t === 'live' ? 'Live data' : t === 'ai' ? 'AI estimate' : 'Example');

export default function Projects() {
  const [list, setList] = useState<P[] | null>(null);
  const [folders, setFolders] = useState<F[]>([]);
  const [teams, setTeams] = useState<T[]>([]);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [meId, setMeId] = useState('');
  const [err, setErr] = useState('');
  const [signIn, setSignIn] = useState(false);
  const [filter, setFilter] = useState<Filter>({ kind: 'all' });
  const [text, setText] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string; kind: 'project' | 'folder' } | null>(null);
  const [newFolder, setNewFolder] = useState('');

  const load = () => fetch('/api/projects').then(async (r) => {
    const j = await r.json();
    if (r.status === 401) { setSignIn(true); setList([]); return; }
    if (!r.ok) { setErr(j.error || 'Could not load projects.'); setList([]); return; }
    setList(j.projects); setFolders(j.folders); setTeams(j.teams); setLimits(j.limits); setMeId(j.me);
  }).catch(() => { setErr('Network problem.'); setList([]); });
  useEffect(() => { load(); }, []);

  const call = async (url: string, method: string, body?: unknown) => {
    setErr('');
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || 'Something went wrong.'); return false; }
    await load(); return true;
  };

  const shown = useMemo(() => (list || []).filter((p) => {
    if (text && !(p.name + ' ' + p.keyword).toLowerCase().includes(text.toLowerCase())) return false;
    if (filter.kind === 'none') return !p.folder_id && !p.team_id;
    if (filter.kind === 'folder') return p.folder_id === filter.id;
    if (filter.kind === 'team') return p.team_id === filter.id;
    return true;
  }), [list, filter, text]);

  const is = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter);

  return (
    <main className="band">
      <div className="wrap">
        <h1 className="ph">Projects</h1>
        <p className="note">Saved research with its results, hidden items and AI insights.{limits ? ` Your plan keeps ${limits.projects.toLocaleString('en-IN')} projects in up to ${limits.folders} folders.` : ''}</p>
        {signIn && <div className="card" style={{ marginTop: 16 }}><p>Sign in to save and reopen your research.</p><Link className="btn pri" href="/login?next=/projects">Sign in</Link></div>}
        {err && <p className="err" role="alert">{err} {/upgrade/i.test(err) && <Link href="/pricing">See plans</Link>}</p>}
        {!signIn && (
          <div className="split">
            <aside className="side" aria-label="Folders">
              <button type="button" aria-pressed={is({ kind: 'all' })} onClick={() => setFilter({ kind: 'all' })}>All projects <span>{list?.length ?? 0}</span></button>
              <button type="button" aria-pressed={is({ kind: 'none' })} onClick={() => setFilter({ kind: 'none' })}>Not in a folder</button>
              <h3>Folders</h3>
              {folders.map((f) => (
                <div key={f.id} className="sideRow">
                  {renaming?.id === f.id ? (
                    <form onSubmit={async (e) => { e.preventDefault(); if (await call('/api/folders', 'PATCH', { id: f.id, name: renaming.name })) setRenaming(null); }}>
                      <input className="f" value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} aria-label="Folder name" autoFocus />
                    </form>
                  ) : (
                    <button type="button" aria-pressed={is({ kind: 'folder', id: f.id })} onClick={() => setFilter({ kind: 'folder', id: f.id })}>📁 {f.name} <span>{(list || []).filter((p) => p.folder_id === f.id).length}</span></button>
                  )}
                  <button type="button" className="ico" title="Rename" aria-label={`Rename ${f.name}`} onClick={() => setRenaming({ id: f.id, name: f.name, kind: 'folder' })}>✎</button>
                  <button type="button" className="ico" title="Delete folder (projects are kept)" aria-label={`Delete folder ${f.name}`} onClick={() => call('/api/folders?id=' + f.id, 'DELETE').then(() => setFilter({ kind: 'all' }))}>×</button>
                </div>
              ))}
              <form className="newFolder" onSubmit={async (e) => { e.preventDefault(); if (newFolder.trim() && await call('/api/folders', 'POST', { name: newFolder })) setNewFolder(''); }}>
                <input className="f" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="New folder name" aria-label="New folder name" maxLength={60} />
                <button className="btn" type="submit">Add</button>
              </form>
              {teams.length > 0 && <h3>Teams</h3>}
              {teams.map((t) => <button key={t.id} type="button" aria-pressed={is({ kind: 'team', id: t.id })} onClick={() => setFilter({ kind: 'team', id: t.id })}>👥 {t.name}</button>)}
            </aside>
            <div>
              <input className="f" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search your projects" aria-label="Search your projects" />
              {list === null ? <p>Loading…</p> : !shown.length ? (
                <div className="card" style={{ marginTop: 12 }}><p>{list.length ? 'No projects here.' : 'No projects yet. Run a search, then press “Save project”.'}</p><Link className="btn pri" href="/">Start researching</Link></div>
              ) : (
                <div className="plist">
                  {shown.map((p) => (
                    <div className="card" key={p.id}>
                      <div>
                        {renaming?.id === p.id ? (
                          <form onSubmit={async (e) => { e.preventDefault(); if (await call('/api/projects', 'PATCH', { id: p.id, name: renaming.name })) setRenaming(null); }}>
                            <input className="f" value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} aria-label="Project name" autoFocus />
                          </form>
                        ) : <b>{p.name}</b>}
                        <div className="note">{p.region} · {p.lang} · {p.source} · {typeLabel(p.data_type)} · updated {new Date(p.updated_at || p.created_at).toLocaleDateString('en-IN')}
                          {p.team_id && ` · team ${teams.find((t) => t.id === p.team_id)?.name || ''}`}{p.user_id !== meId && ' · shared with you'}</div>
                      </div>
                      <Link className="btn pri" href={`/?project=${p.id}`}>Open</Link>
                      {p.user_id === meId && (
                        <>
                          <label className="sr" htmlFor={'mv-' + p.id}>Move to folder</label>
                          <select id={'mv-' + p.id} className="f mini" value={p.folder_id || ''} onChange={(e) => call('/api/projects', 'PATCH', { id: p.id, folderId: e.target.value || null })}>
                            <option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                          </select>
                          {teams.length > 0 && (
                            <>
                              <label className="sr" htmlFor={'tm-' + p.id}>Share with team</label>
                              <select id={'tm-' + p.id} className="f mini" value={p.team_id || ''} onChange={(e) => call('/api/projects', 'PATCH', { id: p.id, teamId: e.target.value || null })}>
                                <option value="">Just me</option>{teams.map((t) => <option key={t.id} value={t.id}>Team: {t.name}</option>)}
                              </select>
                            </>
                          )}
                          <button className="btn" type="button" onClick={() => setRenaming({ id: p.id, name: p.name, kind: 'project' })}>Rename</button>
                          {confirmId === p.id
                            ? <><button className="btn" type="button" onClick={() => call('/api/projects?id=' + p.id, 'DELETE').then(() => setConfirmId(null))}>Confirm delete</button><button className="btn" type="button" onClick={() => setConfirmId(null)}>Keep</button></>
                            : <button className="btn" type="button" onClick={() => setConfirmId(p.id)}>Delete</button>}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
