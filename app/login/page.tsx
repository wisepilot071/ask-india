'use client';
import { useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup' | 'link'>('signin');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const sb = browserClient();
  const rawNext = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') || '/workspace' : '/workspace';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/workspace';
  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` : undefined;

  if (!sb) return <main className="band"><div className="page"><h1>Sign in</h1><p>Accounts are not set up on this site yet.</p></div></main>;

  const google = async () => {
    setErr('');
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) setErr('Google sign-in is not available right now. Use your email instead.');
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Enter a valid email address.'); return; }
    if (mode !== 'link' && password.length < 8) { setErr('Use a password of at least 8 characters.'); return; }
    setBusy(true);
    try {
      if (mode === 'link') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
        if (error) setErr('Could not send the link. Try again in a minute, or use a password.');
        else setMsg('Check your inbox for a sign-in link. It works once and expires in an hour.');
      } else if (mode === 'signin') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) setErr(/confirm/i.test(error.message) ? 'Confirm your email first: open the link we sent you.' : 'That email and password do not match an account.');
        else window.location.assign(next);
      } else {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) setErr(/registered|exists/i.test(error.message) ? 'An account with this email already exists. Sign in instead.' : 'Could not create the account. Try again in a minute.');
        else if (data.session) window.location.assign(next);
        else setMsg('Account created. Open the confirmation link we emailed you, then sign in.');
      }
    } finally { setBusy(false); }
  };

  return (
    <main className="band">
      <div className="page" style={{ maxWidth: 460 }}>
        <h1>{mode === 'signup' ? 'Create your free account' : 'Sign in to Ask India'}</h1>
        <p className="note">An account keeps your research projects, saved sources and evidence private to you. Searching works without one. Use your college email (.ac.in or .edu.in) to be marked as a student.</p>
        <div className="card" style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          <form onSubmit={submit} style={{ display: 'grid', gap: 8 }}>
            <label htmlFor="em" className="note">Email</label>
            <input id="em" className="f" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@college.ac.in" autoComplete="email" required />
            {mode !== 'link' && <>
              <label htmlFor="pw" className="note">Password</label>
              <input id="pw" className="f" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required />
            </>}
            <button className="btn pri" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Email me a link'}</button>
          </form>
          <p className="note" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {mode !== 'signin' && <button type="button" className="lnk" onClick={() => setMode('signin')}>Sign in with a password</button>}
            {mode !== 'signup' && <button type="button" className="lnk" onClick={() => setMode('signup')}>Create an account</button>}
            {mode !== 'link' && <button type="button" className="lnk" onClick={() => setMode('link')}>Email me a sign-in link instead</button>}
          </p>
          <button className="btn" type="button" onClick={google}>Continue with Google</button>
          {msg && <p role="status">{msg}</p>}
          {err && <p className="err" role="alert">{err}</p>}
        </div>
      </div>
    </main>
  );
}
