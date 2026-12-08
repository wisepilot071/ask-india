// One colour and one marker shape per source, used in lists, legends and charts so a source is
// recognisable without relying on colour alone.
import type { SourceId } from '@/lib/report/types';

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'cross' | 'ring' | 'star';

export const SOURCE_STYLE: Partial<Record<SourceId, { color: string; shape: MarkerShape }>> = {
  google: { color: '#245B4D', shape: 'circle' },
  youtube: { color: '#A34732', shape: 'square' },
  google_shopping: { color: '#805915', shape: 'diamond' },
  bing: { color: '#365B9A', shape: 'triangle' },
  duckduckgo: { color: '#764988', shape: 'cross' },
  amazon: { color: '#625349', shape: 'ring' },
  gemini: { color: '#505B6C', shape: 'star' },
};

/** Draws a marker centred on (0,0) with the given radius. For use inside an existing <svg>. */
export function markerPath(shape: MarkerShape, r: number): React.ReactNode {
  switch (shape) {
    case 'circle': return <circle r={r} />;
    case 'square': return <rect x={-r * 0.88} y={-r * 0.88} width={r * 1.76} height={r * 1.76} />;
    case 'diamond': return <path d={`M0 ${-r * 1.15}L${r * 1.15} 0L0 ${r * 1.15}L${-r * 1.15} 0Z`} />;
    case 'triangle': return <path d={`M0 ${-r * 1.1}L${r * 1.05} ${r * 0.85}L${-r * 1.05} ${r * 0.85}Z`} />;
    case 'cross': return <path d={`M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}`} fill="none" stroke="currentColor" strokeWidth={r * 0.55} strokeLinecap="round" />;
    case 'ring': return <circle r={r * 0.78} fill="none" stroke="currentColor" strokeWidth={r * 0.45} />;
    case 'star': return <path d={`M0 ${-r * 1.2}C${r * .2} ${-r * .3} ${r * .3} ${-r * .2} ${r * 1.2} 0C${r * .3} ${r * .2} ${r * .2} ${r * .3} 0 ${r * 1.2}C${-r * .2} ${r * .3} ${-r * .3} ${r * .2} ${-r * 1.2} 0C${-r * .3} ${-r * .2} ${-r * .2} ${-r * .3} 0 ${-r * 1.2}Z`} />;
  }
}

/** A standalone marker. Decorative: always place the source name in text beside it. */
export function SourceMarker({ id, size = 12 }: { id: SourceId; size?: number }) {
  const st = SOURCE_STYLE[id] ?? { color: '#596579', shape: 'circle' as const };
  return (
    <svg width={size} height={size} viewBox="-6 -6 12 12" aria-hidden="true" className="mk" style={{ color: st.color, flex: 'none' }} fill="currentColor">
      {markerPath(st.shape, 4.4)}
    </svg>
  );
}
