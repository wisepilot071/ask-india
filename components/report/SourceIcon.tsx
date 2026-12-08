// Small original glyph badges that say where a row came from. Simple shapes in each source's colour,
// not copies of the services' logos. Always paired with a text label or aria-label.
import type { Family, SourceId } from '@/lib/report/types';
import { FAMILY_LABEL, SOURCE_LABEL } from '@/lib/report/types';

type Glyph = { bg: string; fg: string; draw: React.ReactNode };

const letter = (t: string, size = 12) => <text x="10" y="14.2" textAnchor="middle" fontSize={size} fontWeight="700" fontFamily="Inter,system-ui,sans-serif" fill="currentColor">{t}</text>;

const GLYPHS: Record<SourceId, Glyph> = {
  google: { bg: '#E8F0FE', fg: '#1A56C4', draw: letter('G') },
  duckduckgo: { bg: '#FDEBE3', fg: '#B3401A', draw: <><circle cx="10" cy="10" r="5.6" stroke="currentColor" strokeWidth="1.5" fill="none" /><circle cx="11.4" cy="8.6" r="1.1" fill="currentColor" /></> },
  bing: { bg: '#E0F2EF', fg: '#00695C', draw: letter('b', 13) },
  youtube: { bg: '#FDE8E7', fg: '#C4231B', draw: <path d="M8 6.5v7l6-3.5z" fill="currentColor" /> },
  tiktok: { bg: '#ECECEC', fg: '#1F1F1F', draw: <path d="M11 5v7.2a2.2 2.2 0 1 1-1.6-2.1M11 5c.4 1.6 1.6 2.6 3.2 2.7" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /> },
  instagram: { bg: '#FCE7F1', fg: '#B0265F', draw: <><rect x="5" y="5" width="10" height="10" rx="3" stroke="currentColor" strokeWidth="1.5" fill="none" /><circle cx="10" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.5" fill="none" /></> },
  google_shopping: { bg: '#E8F0FE', fg: '#1A56C4', draw: <><path d="M5.5 8h9l-.8 7h-7.4z" fill="currentColor" /><path d="M8 8V7a2 2 0 0 1 4 0v1" stroke="currentColor" strokeWidth="1.4" fill="none" /></> },
  amazon: { bg: '#FFF1DB', fg: '#8A4B00', draw: <>{letter('a', 12)}<path d="M6 15.2c2.6 1.3 5.4 1.3 8 0" stroke="currentColor" strokeWidth="1.2" fill="none" strokeLinecap="round" /></> },
  gemini: { bg: '#EEEBFD', fg: '#4B3BC4', draw: <path d="M10 3.8c.5 3.3 2.9 5.7 6.2 6.2-3.3.5-5.7 2.9-6.2 6.2-.5-3.3-2.9-5.7-6.2-6.2 3.3-.5 5.7-2.9 6.2-6.2z" fill="currentColor" /> },
  chatgpt: { bg: '#E3F4EE', fg: '#0B6E4F', draw: <path d="M5 6.5h10v6H9.5L7 15v-2.5H5z" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round" /> },
  claude: { bg: '#FBE9E2', fg: '#9A3D1F', draw: <path d="M10 4.5v11M4.8 7.3l10.4 5.4M4.8 12.7l10.4-5.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /> },
};

export function SourceIcon({ id, size = 20, label = true }: { id: SourceId; size?: number; label?: boolean }) {
  const g = GLYPHS[id];
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className="srcIco" role={label ? 'img' : undefined} aria-label={label ? SOURCE_LABEL[id] : undefined} aria-hidden={label ? undefined : true} style={{ color: g.fg, flex: 'none' }}>
      {label && <title>{SOURCE_LABEL[id]}</title>}
      <rect width="20" height="20" rx="6" fill={g.bg} />
      {g.draw}
    </svg>
  );
}

const FAMILY_PATH: Record<Family | 'all', React.ReactNode> = {
  all: <><rect x="3" y="3" width="6" height="6" rx="1.5" /><rect x="11" y="3" width="6" height="6" rx="1.5" /><rect x="3" y="11" width="6" height="6" rx="1.5" /><rect x="11" y="11" width="6" height="6" rx="1.5" /></>,
  ai: <path d="M10 2.5c.6 3.9 3.6 6.9 7.5 7.5-3.9.6-6.9 3.6-7.5 7.5-.6-3.9-3.6-6.9-7.5-7.5 3.9-.6 6.9-3.6 7.5-7.5z" />,
  search: <><circle cx="8.5" cy="8.5" r="5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12.3 12.3l4.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></>,
  social: <path d="M10 16.5s-6-3.6-6-8a3.4 3.4 0 0 1 6-2.2 3.4 3.4 0 0 1 6 2.2c0 4.4-6 8-6 8z" />,
  shopping: <><path d="M4 7h12l-1 10H5z" /><path d="M7.5 7V6a2.5 2.5 0 0 1 5 0v1" fill="none" stroke="currentColor" strokeWidth="1.6" /></>,
};

export function FamilyIcon({ id }: { id: Family | 'all' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" style={{ flex: 'none' }}>
      <title>{id === 'all' ? 'All sources' : FAMILY_LABEL[id]}</title>
      {FAMILY_PATH[id]}
    </svg>
  );
}
