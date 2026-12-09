'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { INTENT_NAME, MOD_LABEL, SOURCE_LABEL, type KeywordIdea, type Section } from '@/lib/report/types';
import SaveToProject from '../SaveToProject';
import { SourceMarker } from './SourceMarker';

const stamp = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Details for one suggestion. A side panel on wide screens (the list stays visible and usable);
 * a full-width sheet on phones. Escape closes it and focus goes back to the row that opened it.
 */
export default function DetailPanel({ idea, section, seed, origin, onClose, onWrite, returnTo }: {
  idea: KeywordIdea; section: Section | null; seed: string; origin: Record<string, unknown>;
  onClose: () => void; onWrite: (q: string) => void; returnTo: HTMLElement | null;
}) {
  const box = useRef<HTMLElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { closeBtn.current?.focus({ preventScroll: true }); }, [idea.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  const close = () => { onClose(); requestAnimationFrame(() => returnTo?.focus({ preventScroll: true })); };
  const name = idea.source === 'amazon' ? 'Amazon India' : SOURCE_LABEL[idea.source];

  return (
    <>
      <div className="panelScrim" onClick={close} aria-hidden="true" />
      <aside ref={box} className="panel" role="dialog" aria-modal="false" aria-labelledby="panelH">
        <div className="panelHead">
          <p className="eyebrow">Search suggestion</p>
          <button ref={closeBtn} type="button" className="panelX" onClick={close} aria-label="Close details">×</button>
        </div>
        <h2 id="panelH" className="panelQ">{idea.text}</h2>
        <dl className="panelMeta">
          <div><dt>Source</dt><dd><SourceMarker id={idea.source} /> {name} autocomplete</dd></div>
          <div><dt>Found with</dt><dd>“{seed}”{idea.group !== 'related' && idea.modifier ? <> + “{idea.modifier}”</> : null} · {MOD_LABEL[idea.group]}</dd></div>
          <div><dt>Fetched</dt><dd>{section ? <>{stamp(section.fetchedAt)}{section.cached ? ' · saved copy, refreshed daily' : ''}</> : '–'}</dd></div>
          <div><dt>Place</dt><dd>{section ? `${section.locationApplied || 'not reported by the source'}${section.locationApplied !== section.locationRequested ? ` (asked for ${section.locationRequested})` : ''}` : '–'}</dd></div>
          <div><dt>Intent</dt><dd>{INTENT_NAME[idea.intent]} <span className="note">guessed from the wording</span></dd></div>
          {section?.provider && <div><dt>Collected via</dt><dd>{section.provider}{section.method ? ` · ${section.method}` : ''}</dd></div>}
        </dl>
        <p className="note">An autocomplete suggestion shows that people commonly type this. It is not a count of searches.</p>
        <div className="panelActs">
          <SaveToProject label="Save to project" payload={{ type: 'question', text: idea.text, origin }} newTitle={idea.text} />
          <Link className="btn pri" href={`/sources?q=${encodeURIComponent(idea.text)}`}>Find evidence</Link>
        </div>
        <div className="panelActs sub">
          <Link className="btn" href={`/report?q=${encodeURIComponent(idea.text.slice(0, 60))}`}>Explore as a topic</Link>
          <button type="button" className="btn" onClick={() => onWrite(idea.text)}>Draft content</button>
          <button type="button" className="btn" onClick={async () => { await navigator.clipboard.writeText(idea.text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? 'Copied' : 'Copy text'}</button>
        </div>
        <p className="sr" role="status">{copied ? 'Suggestion copied' : ''}</p>
      </aside>
    </>
  );
}
