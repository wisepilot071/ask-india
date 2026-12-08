'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type M = { id: number; email: string; role: string; status: string; user_id: string | null };
type T = { id: string; name: string; owner: boolean; members: M[] };
type Data = { me: string; seats: number; teams: T[]; invites: { teamId: string; name: string }[] };

export default function Team() {
  const [d, setD] = useState<Data | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [name, setName] = useState('');
  const [invite, setInvite] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = () => fetch('/api/team').then(async (r) => {
    const j = await r.json();
    if (r.status === 401) { setSignIn(true); return; }
    if (!r.ok) { setErr(j.error || 'Could not load.'); return; }
    setD(j);
  }).catch(() => setErr('Network problem.'));
  useEffect(() => { load(); }, []);

  const post = async (body: Record<string, unknown>, done?: string) => {
    setErr(''); setOk('');
    const r = await fetch('/api/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error || 'Something went wrong.'); return null; }
    if (done) setOk(done); load(); return j;
  };
  const del = async (q: string) => {
    setErr('');
    const r = await fetch('/api/team?' + q, { method: 'DELETE' });
    const j = await r.json();
    if (!r.ok) setErr(j.error || 'Could not remove.'); else load();
    setConfirm(null);
  };

  if (signIn) return <main className="band"><div className="page"><h1>Team</h1><div className="card"><p>Sign in to create or join a team.</p><Link className="btn pri" href="/login?next=/team">Sign in</Link></div></div></main>;

  return (
    <main className="band">
      <div className="page">
        <h1>Team workspace</h1>
        <p className="note">Share projects with classmates or colleagues. Everyone in a team can open and update the projects saved to it. {d ? `Your plan has ${d.seats} seat${d.seats === 1 ? '' : 's'} per team.` : ''}</p>
        {err && <p className="err" role="alert">{err} {/upgrade|Growth/i.test(err) && <Link href="/pricing">See plans</Link>}</p>}
        {ok && <p role="status">{ok}</p>}
        {d?.invites.map((i) => (
          <div key={i.teamId} className="card inviteCard">
            <span>You are invited to <b>{i.name}</b>.</span>
            <button className="btn pri" type="button" onClick={() => post({ action: 'accept', teamId: i.teamId }, `You joined ${i.name}.`)}>Accept</button>
            <button className="btn" type="button" onClick={() => post({ action: 'decline', teamId: i.teamId }, 'Invite declined.')}>Decline</button>
          </div>
        ))}
        {d === null ? <p>Loading…</p> : (
          <>
            {d.teams.map((t) => (
              <section key={t.id} className="card teamCard">
                <h2>{t.name} {t.owner && <span className="pill2">Owner</span>}</h2>
                <ul className="members">
                  {t.members.map((m) => (
                    <li key={m.id}>
                      <span>{m.email} <span className="note">· {m.role}{m.status === 'invited' ? ' · invite sent' : ''}</span></span>
                      {t.owner && m.role !== 'owner' && <button className="btn" type="button" onClick={() => del(`teamId=${t.id}&memberId=${m.id}`)}>{m.status === 'invited' ? 'Cancel invite' : 'Remove'}</button>}
                    </li>
                  ))}
                </ul>
                {t.owner ? (
                  <>
                    <form className="inline" onSubmit={async (e) => {
                      e.preventDefault();
                      const j = await post({ action: 'invite', teamId: t.id, email: invite[t.id] || '' });
                      if (j) { setOk(j.emailed ? 'Invite emailed.' : `Invite created. Email isn't switched on, so send them this link and ask them to sign in with that email: ${j.link}`); setInvite({ ...invite, [t.id]: '' }); }
                    }}>
                      <label className="sr" htmlFor={'inv-' + t.id}>Email to invite</label>
                      <input id={'inv-' + t.id} className="f" type="email" value={invite[t.id] || ''} onChange={(e) => setInvite({ ...invite, [t.id]: e.target.value })} placeholder="teammate@college.ac.in" required />
                      <button className="btn pri" type="submit">Invite</button>
                    </form>
                    <p className="note">{t.members.length} of {d.seats} seats used.</p>
                    {confirm === t.id
                      ? <p><button className="btn" type="button" onClick={() => del(`teamId=${t.id}`)}>Yes, delete this team</button> <button className="btn" type="button" onClick={() => setConfirm(null)}>Keep it</button> <span className="note">Projects stay with the people who saved them.</span></p>
                      : <button className="btn" type="button" onClick={() => setConfirm(t.id)}>Delete team</button>}
                  </>
                ) : <button className="btn" type="button" onClick={() => post({ action: 'leave', teamId: t.id }, `You left ${t.name}.`)}>Leave team</button>}
              </section>
            ))}
            <form className="card form" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: 'create', name }, 'Team created.')) setName(''); }}>
              <h2>Create a team</h2>
              <label>Team name<input className="f" value={name} onChange={(e) => setName(e.target.value)} placeholder="Marketing project group" maxLength={60} /></label>
              <button className="btn pri" type="submit">Create team</button>
              {d.seats < 2 && <p className="note">Teams come with the Growth and Business plans. You can still accept invites on any plan.</p>}
            </form>
          </>
        )}
      </div>
    </main>
  );
}
