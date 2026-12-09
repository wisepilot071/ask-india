'use client';
import { useMemo, useRef, useState } from 'react';
import type { AiPrompt, KeywordIdea, SourceId } from '@/lib/report/types';

export type MapGroup = 'search' | 'social' | 'shopping' | 'ai';
type Item = { id: string; text: string; idea?: KeywordIdea };
type Group = { id: MapGroup; label: string; icon: string; inner: string; outer: string; edge: string; total: number; items: Item[] };

const GROUPS: { id: MapGroup; label: string; icon: string; inner: string; outer: string; edge: string; sources: SourceId[] }[] = [
  { id: 'search', label: 'Search engines', icon: 'M10.5 3a7.5 7.5 0 0 1 5.96 12.06l4.24 4.24-1.4 1.4-4.24-4.24A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z', inner: '#F0B9A4', outer: '#FBE4DA', edge: '#A34732', sources: ['google', 'bing', 'duckduckgo'] },
  { id: 'social', label: 'Video & social', icon: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm6 4v6l5-3-5-3Z', inner: '#AFC6EC', outer: '#E1EAF8', edge: '#365B9A', sources: ['youtube'] },
  { id: 'shopping', label: 'Shopping', icon: 'M7 6V5a5 5 0 0 1 10 0v1h3l-1 15H5L4 6h3Zm2 0h6V5a3 3 0 0 0-6 0v1Z', inner: '#F4DB9C', outer: '#FBF1D6', edge: '#805915', sources: ['google_shopping', 'amazon'] },
  { id: 'ai', label: 'AI models', icon: 'M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2Zm6 12 .9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9L18 14Z', inner: '#CDB9E0', outer: '#EFE7F6', edge: '#764988', sources: [] },
];
const PER_GROUP = 12;
const C = 360, R0 = 92, R1 = 178, R2 = 352;

const pt = (r: number, a: number) => [C + r * Math.sin(a), C - r * Math.cos(a)] as const;
function arc(r0: number, r1: number, a0: number, a1: number) {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
}
const short = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);

/** A two-ring map: source groups inside, their suggestions outside. The list below it carries the same items for keyboard and screen readers. */
export default function SourceSunburst({ topic, ideas, prompts, onPickIdea, onPickGroup, onPickPrompt }: {
  topic: string; ideas: KeywordIdea[]; prompts: AiPrompt[];
  onPickIdea: (i: KeywordIdea, el: HTMLElement) => void; onPickGroup: (g: MapGroup) => void; onPickPrompt: (text: string) => void;
}) {
  const fig = useRef<HTMLElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const groups: Group[] = useMemo(() => GROUPS.map((g) => {
    const all: Item[] = g.id === 'ai'
      ? prompts.map((p) => ({ id: p.id, text: p.text }))
      : ideas.filter((i) => g.sources.includes(i.source)).map((i) => ({ id: i.id, text: i.text, idea: i }));
    // Same wording from two engines shows once in the map.
    const seen = new Set<string>();
    const items = all.filter((x) => { const k = x.text.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, PER_GROUP);
    return { ...g, total: all.length, items };
  }).filter((g) => g.items.length), [ideas, prompts]);

  const n = groups.reduce((a, g) => a + g.items.length, 0);
  if (!n) return <p className="note pad">Nothing to map with these filters.</p>;
  const step = (2 * Math.PI) / n;
  let k = 0;
  const pick = (g: Group, it: Item, el: HTMLElement) => (it.idea ? onPickIdea(it.idea, el) : onPickPrompt(it.text));

  return (
    <figure className="sun" ref={fig} tabIndex={-1} aria-labelledby="sunCap">
      <figcaption id="sunCap" className="sr">Map of suggestions for {topic} by source group</figcaption>
      <svg viewBox="0 0 720 720" className="sunSvg" aria-hidden="true">
        {groups.map((g, gi) => {
          const a0 = k * step, a1 = (k + g.items.length) * step;
          const mid = (a0 + a1) / 2;
          const [lx, ly] = pt((R0 + R1) / 2 + 4, mid);
          const outer = g.items.map((it, i) => {
            const b0 = (k + i) * step, b1 = (k + i + 1) * step, bm = (b0 + b1) / 2;
            const deg = (bm * 180) / Math.PI;
            const flip = deg > 180;
            const [tx, ty] = pt(R1 + 10, bm);
            const rot = flip ? deg + 90 : deg - 90;
            const on = hover === it.id;
            return (
              <g key={it.id} className={'sunSeg' + (on ? ' on' : '')} onMouseEnter={() => setHover(it.id)} onMouseLeave={() => setHover(null)}
                onClick={() => fig.current && pick(g, it, fig.current)}>
                <path d={arc(R1, R2, b0, b1)} fill={on ? g.inner : g.outer} stroke="#FFFCF6" strokeWidth={1.5} />
                <text x={tx} y={ty} transform={`rotate(${rot} ${tx} ${ty})`} textAnchor={flip ? 'end' : 'start'} dominantBaseline="middle" className="sunTxt">{short(it.text, 24)}</text>
                <title>{it.text}</title>
              </g>
            );
          });
          k += g.items.length;
          return (
            <g key={g.id} className="sunGrp" style={{ animationDelay: `${gi * 40}ms` }}>
              <g className="sunInner" onClick={() => onPickGroup(g.id)}>
                <path d={arc(R0, R1, a0, a1)} fill={g.inner} stroke="#FFFCF6" strokeWidth={2} />
                <path d={g.icon} transform={`translate(${lx - 12} ${ly - 30})`} fill={g.edge} />
                <text x={lx} y={ly + 8} textAnchor="middle" className="sunLbl">{a1 - a0 > 0.5 ? g.label : ''}</text>
                <text x={lx} y={ly + 26} textAnchor="middle" className="sunCnt">{a1 - a0 > 0.5 ? g.total : ''}</text>
              </g>
              {outer}
            </g>
          );
        })}
        <circle cx={C} cy={C} r={R0 - 2} fill="#FFFCF6" />
        <text x={C} y={C - 6} textAnchor="middle" className="sunTopic">{short(topic, 18)}</text>
        <text x={C} y={C + 16} textAnchor="middle" className="sunCnt">{n} shown</text>
      </svg>
      <div className="sunKey">
        {groups.map((g) => (
          <details key={g.id} className="sunList">
            <summary><span className="sunDot" style={{ background: g.inner, borderColor: g.edge }} aria-hidden="true" /> {g.label} <span className="note">{g.items.length} of {g.total}</span></summary>
            <ul>{g.items.map((it) => <li key={it.id}><button type="button" className="linkish" onClick={(e) => pick(g, it, e.currentTarget)}>{it.text}</button></li>)}</ul>
            <button type="button" className="lnk" onClick={() => onPickGroup(g.id)}>Open all {g.total} in the {g.id === 'ai' ? 'AI prompts' : g.label} tab</button>
          </details>
        ))}
      </div>
      <p className="note">Up to {PER_GROUP} suggestions per group; repeated wording appears once. Each slice is one suggestion, not a measure of how often it is searched.</p>
    </figure>
  );
}
