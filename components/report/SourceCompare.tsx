'use client';
import { SOURCE_LABEL, type Section, type SectionKind, type SourceId } from '@/lib/report/types';
import { SourceMarker, SOURCE_STYLE } from './SourceMarker';

export const SUGGEST_KINDS: { kind: SectionKind; id: SourceId }[] = [
  { kind: 'google', id: 'google' }, { kind: 'youtube', id: 'youtube' }, { kind: 'shop', id: 'google_shopping' },
  { kind: 'bing', id: 'bing' }, { kind: 'ddg', id: 'duckduckgo' }, { kind: 'amazon', id: 'amazon' },
];
export const sourceName = (id: SourceId) => (id === 'amazon' ? 'Amazon India' : SOURCE_LABEL[id]);

/**
 * Horizontal bars: how many distinct suggestions each search box returned for this topic.
 * A failed source keeps its row with a status and a retry, never a zero-length bar.
 */
export default function SourceCompare({ secs, onRetry, onPick, picked }: {
  secs: Record<SectionKind, Section | 'loading'>; onRetry: (k: SectionKind) => void; onPick: (id: SourceId) => void; picked: SourceId | 'all';
}) {
  const counts = SUGGEST_KINDS.map(({ kind }) => { const s = secs[kind]; return s !== 'loading' && (s.status === 'ok' || s.status === 'empty') ? s.ideas.length : 0; });
  const max = Math.max(1, ...counts);
  return (
    <section className="railCard" aria-labelledby="cmpH">
      <h2 id="cmpH">Suggestions by source</h2>
      <p className="note">Distinct suggestions each search box returned for this topic and its question words. Not search volume.</p>
      <ul className="bars">
        {SUGGEST_KINDS.map(({ kind, id }, i) => {
          const s = secs[kind];
          const st = SOURCE_STYLE[id]!;
          if (s === 'loading') return (
            <li key={kind} className="barRow wait"><span className="barName"><SourceMarker id={id} /> {sourceName(id)}</span><span className="barTrack"><span className="barGhost" /></span><span className="status-pill wait">Loading</span></li>
          );
          const ok = s.status === 'ok' || s.status === 'empty';
          if (!ok) return (
            <li key={kind} className="barRow off">
              <span className="barName"><SourceMarker id={id} /> {sourceName(id)}</span>
              <span className="barMsg">{s.status === 'not_connected' ? 'Not connected' : 'Temporarily unavailable'}</span>
              {s.status !== 'not_connected' ? <button type="button" className="lnk" onClick={() => onRetry(kind)} aria-label={`Try ${sourceName(id)} again`}>Retry</button> : <span />}
            </li>
          );
          const n = counts[i];
          return (
            <li key={kind} className={'barRow' + (picked === id ? ' on' : '')}>
              <button type="button" className="barBtn" onClick={() => onPick(id)} aria-pressed={picked === id} aria-label={`${sourceName(id)}: ${n} suggestions. Show only ${sourceName(id)}`}>
                <span className="barName"><SourceMarker id={id} /> {sourceName(id)}</span>
                <span className="barTrack" aria-hidden="true">{n > 0 && <span className="barFill" style={{ width: `${(n / max) * 100}%`, background: st.color }} />}</span>
                <span className="barN">{n === 0 ? 'none' : n}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
