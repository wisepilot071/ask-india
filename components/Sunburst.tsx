'use client';
import { useEffect, useRef, useState } from 'react';
import { GROUPS, fmtV, num, type GroupKey, type Row } from '@/lib/shared';

// Two-ring question wheel: inner ring = ways of asking (modifiers), outer ring = each real query.
// Colours are literal (not CSS variables) so the PNG export looks the same as the screen.
const PAL = ['#f28c28', '#25226e', '#0b7c7e', '#e0457b', '#6d5dd3', '#c98a00', '#2f8f5b', '#b85e0c'];
const INK = '#1b1838';

function arc(cx: number, cy: number, a0: number, a1: number, ri: number, ro: number) {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  const p = (r: number, a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
  if (a1 - a0 >= Math.PI * 2 - 1e-6) {
    // Full ring: two halves, since one SVG arc cannot draw a full circle.
    const m = a0 + Math.PI;
    return `M${p(ro, a0)} A${ro},${ro} 0 1 1 ${p(ro, m)} A${ro},${ro} 0 1 1 ${p(ro, a0)} M${p(ri, a0)} A${ri},${ri} 0 1 0 ${p(ri, m)} A${ri},${ri} 0 1 0 ${p(ri, a0)}Z`;
  }
  return `M${p(ro, a0)} A${ro},${ro} 0 ${big} 1 ${p(ro, a1)} L${p(ri, a1)} A${ri},${ri} 0 ${big} 0 ${p(ri, a0)}Z`;
}

export type SunburstProps = {
  group: GroupKey;
  keyword: string;
  byMod: { m: string; rows: (Row & { isNew?: boolean })[] }[];
  focus: string | null;
  onFocus: (m: string | null) => void;
  onQuery: (q: string, m: string) => void;
  svgId?: string;
};

export default function Sunburst({ group, keyword, byMod, focus, onFocus, onQuery, svgId = 'kb-sunburst' }: SunburstProps) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const mods = byMod.filter((x) => x.rows.length && (!focus || x.m === focus));
  const total = mods.reduce((a, x) => a + x.rows.length, 0);
  const H = Math.max(320, Math.min(W, 760));
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 6;
  const r0 = R * 0.27, r1 = R * 0.5;
  const small = W < 560;
  const label = keyword.length > 22 ? keyword.slice(0, 21) + '…' : keyword;

  let a = -Math.PI / 2;
  const unit = total ? (Math.PI * 2) / total : 0;

  return (
    <div ref={box} className="sunbox" style={{ height: W ? H : 320 }}>
      {W > 0 && (
        <svg id={svgId} xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label={`${GROUPS[group].label} wheel for ${keyword}: ${total} searches`} fontFamily="Inter, Arial, sans-serif">
          <rect width={W} height={H} fill="#ffffff" />
          {mods.map((x, i) => {
            const col = PAL[(byMod.findIndex((b) => b.m === x.m)) % PAL.length];
            const a0 = a, a1 = a + unit * x.rows.length; a = a1;
            const mid = (a0 + a1) / 2;
            const span = a1 - a0;
            const showMod = span * ((r0 + r1) / 2) > 26;
            const sum = x.rows.reduce((s, r) => s + num(r.v), 0);
            return (
              <g key={x.m}>
                <g role="button" tabIndex={0} aria-label={`${x.m}: ${x.rows.length} searches, ${fmtV(sum)} a month. ${focus ? 'Show all' : 'Focus'}`}
                  style={{ cursor: 'pointer' }} onClick={() => onFocus(focus ? null : x.m)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFocus(focus ? null : x.m); } }}>
                  <path d={arc(cx, cy, a0, a1, r0, r1)} fill={col} stroke="#fff" strokeWidth={1.5} />
                  {showMod && (
                    <text x={cx + Math.cos(mid) * (r0 + r1) / 2} y={cy + Math.sin(mid) * (r0 + r1) / 2} textAnchor="middle" dominantBaseline="middle"
                      fill="#fff" fontWeight={700} fontSize={small ? 12 : 15}>{x.m}</text>
                  )}
                </g>
                {x.rows.map((r, j) => {
                  const b0 = a0 + unit * j, b1 = b0 + unit, bm = (b0 + b1) / 2;
                  const deg = (bm * 180) / Math.PI;
                  const flip = deg > 90 && deg < 270;
                  const thick = unit * (r1 + 8);
                  const fs = Math.max(8, Math.min(small ? 10.5 : 12.5, thick * 0.8));
                  const maxChars = Math.floor((R - r1 - 14) / (fs * 0.55));
                  const t = r.q.length > maxChars ? r.q.slice(0, Math.max(4, maxChars - 1)) + '…' : r.q;
                  const tx = cx + Math.cos(bm) * (r1 + 8), ty = cy + Math.sin(bm) * (r1 + 8);
                  return (
                    <g key={r.q} role="button" tabIndex={0} aria-label={`${r.q}, ${fmtV(r.v)} searches a month${r.isNew ? ', new' : ''}`}
                      style={{ cursor: 'pointer' }} onClick={() => onQuery(r.q, x.m)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onQuery(r.q, x.m); } }}>
                      <title>{`${r.q} · ${fmtV(r.v)} / month`}</title>
                      <path d={arc(cx, cy, b0, b1, r1, R)} fill={col} fillOpacity={0.16 + Math.min(0.5, Math.log10(num(r.v) + 1) / 10)} stroke="#fff" strokeWidth={1} />
                      {thick >= 7 && (
                        <text x={tx} y={ty} fontSize={fs} fill={INK} dominantBaseline="middle"
                          textAnchor={flip ? 'end' : 'start'} transform={`rotate(${flip ? deg + 180 : deg} ${tx} ${ty})`}>
                          {r.isNew ? '● ' : ''}{t}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          <circle cx={cx} cy={cy} r={r0 - 2} fill="#fff" stroke="#e6e4f2" />
          <text x={cx} y={cy - 8} textAnchor="middle" fontWeight={800} fontSize={Math.max(13, Math.min(22, r0 * 0.2))} fill="#25226e">{label}</text>
          <text x={cx} y={cy + 12} textAnchor="middle" fontSize={12} fill="#5d5a7a">{total} {GROUPS[group].label.toLowerCase()}</text>
          <text x={cx} y={cy + 28} textAnchor="middle" fontSize={11} fill="#8a87a8">{focus ? 'Tap the centre ring to show all' : 'Tap a section to explore'}</text>
          {!total && <text x={cx} y={cy + 60} textAnchor="middle" fontSize={13} fill="#5d5a7a">Nothing to show here</text>}
        </svg>
      )}
    </div>
  );
}
