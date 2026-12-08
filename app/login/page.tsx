'use client';
import { useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';

export default function Login() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const sb = browserClient();
  const next = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') || '/' : '/';
  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` : undefined;

  if (!sb) return <main className="band"><div className="page"><h1>Sign in</h1><p>Accounts are not set up on this site yet. Add the Supabase keys to turn them on.</p></div></main>;

  const google = async () => {
    setErr('');
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) setErr('Google sign-in is not available right now. Use your email instead.');
  };
  const magic = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Enter a valid email address.'); return; }
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
    setBusy(false);
    if (error) setErr('Could not send the link. Try again in a minute.');
    else setMsg('Check your inbox for a sign-in link. It works once and expires in an hour.');
  };

  return (
    <main className="band">
      <div className="page" style={{ maxWidth: 460 }}>
        <h1>Sign in to AskIndia</h1>
        <p className="note">Get more free searches each day and save your research as projects. Sign in with your college email (.ac.in or .edu.in) to be marked as a student.</p>
        <div className="card" style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          <button className="btn" type="button" onClick={google}>Continue with Google</button>
          <form onSubmit={magic} style={{ display: 'grid', gap: 8 }}>
            <label htmlFor="em" className="note">Or get a sign-in link by email</label>
            <input id="em" className="f" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@college.ac.in" autoComplete="email" />
            <button className="btn pri" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Email me a link'}</button>
          </form>
          {msg && <p role="status">{msg}</p>}
          {err && <p className="err" role="alert">{err}</p>}
        </div>
      </div>
    </main>
  );
}
