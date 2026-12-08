'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { browserClient } from '@/lib/supabase/browser';
import { PLAN_LABEL, isPaid } from '@/lib/shared';
import { USE_CASES } from '@/lib/content';
import { useMe } from './useMe';

export function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
      <g transform="translate(20 20)">
        <g fill="#f28c28">{[0, 90, 180, 270].map((r) => <ellipse key={r} rx="4.5" ry="10" transform={`rotate(${r}) translate(0 -9)`} />)}</g>
        <g fill="#3cc7c9">{[45, 135, 225, 315].map((r) => <ellipse key={r} rx="3.5" ry="8" transform={`rotate(${r}) translate(0 -8)`} />)}</g>
        <circle r="5" fill="#fff" />
      </g>
    </svg>
  );
}

function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current) ref.current.open = false; };
    document.addEventListener('click', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
  }, []);
  return (
    <details className="menu" ref={ref}>
      <summary>{label}</summary>
      <div className="menuBox" onClick={() => { if (ref.current) ref.current.open = false; }}>{children}</div>
    </details>
  );
}

export default function Header() {
  const me = useMe();
  const signOut = async () => {
    const sb = browserClient();
    if (sb) await sb.auth.signOut();
    window.location.href = '/';
  };
  const plan = me?.viewer.plan;
  return (
    <header className="top">
      <Link href="/" className="logo"><Logo />Khojbin <small>what India searches</small></Link>
      <nav className="nav" aria-label="Main">
        <Menu label="Research">
          <Link href="/">Search a topic</Link>
          <Link href="/?mode=site">Analyse a website</Link>
          <Link href="/research">Free research index</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/help">Help and FAQ</Link>
        </Menu>
        <Menu label="Features">
          <Link href="/features">All features</Link>
          <Link href="/features/alerts">Listening alerts</Link>
          <Link href="/studio">Content Studio</Link>
          <Link href="/features#compare">Compare over time</Link>
          <Link href="/features#team">Team workspace</Link>
        </Menu>
        <Menu label="Use cases">
          {USE_CASES.map((u) => <Link key={u.slug} href={`/for/${u.slug}`}>{u.title}</Link>)}
        </Menu>
        <Link href="/pricing">Pricing</Link>
        {me?.viewer.signedIn ? (
          <Menu label={plan && isPaid(plan) ? `Account · ${PLAN_LABEL[plan]}` : 'Account'}>
            <span className="menuNote">{me.viewer.email}</span>
            <Link href="/projects">Projects and folders</Link>
            <Link href="/history">Search history</Link>
            <Link href="/alerts">Listening alerts</Link>
            <Link href="/studio">Content Studio drafts</Link>
            <Link href="/team">Team</Link>
            <Link href="/pricing">{plan && isPaid(plan) ? 'Plan and billing' : 'Upgrade'}</Link>
            <button type="button" onClick={signOut}>Sign out</button>
          </Menu>
        ) : me?.features.accounts ? (
          <>
            <Link href="/login">Sign in</Link>
            <Link href="/login" className="pro">Get started free</Link>
          </>
        ) : null}
      </nav>
    </header>
  );
}
