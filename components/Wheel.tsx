'use client';
import { useEffect, useRef, useState } from 'react';
import { GROUPS, fmtV, num, type GroupKey, type ResultData } from '@/lib/shared';

// Rangoli wheel: one petal per modifier, length = total searches, dots = individual queries.
export default function Wheel({ data, group, keyword, selected, onPick }: {
  data: ResultData | null; group: GroupKey; keyword: string; selected: string | null; onPick: (m: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const { w: W, h: H } = size;
  const mods = GROUPS[group].mods;
  const d = data?.[group] || {};
  const sums = mods.map((m) => (d[m] || []).reduce((a, r) => a + num(r.v), 0));
  const mx = Math.max(1, ...sums);
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2, small = W < 520;
  const r0 = R * 0.2, maxL = R * (small ? 0.5 : 0.56), N = mods.length;
  const short = keyword.length > 18 ? keyword.slice(0, 17) + '…' : keyword || 'your topic';

  return (
    <div className="fig" ref={box}>
      {W > 0 && (
        <svg role="img" aria-label={`${GROUPS[group].label} wheel for ${keyword}`} viewBox={`0 0 ${W} ${H}`}>
          <circle cx={cx} cy={cy} r={R * 0.86} fill="none" stroke="#ffffff22" strokeDasharray="2 6" />
          <circle cx={cx} cy={cy} r={r0 + maxL * 0.5} fill="none" stroke="#ffffff14" />
          {mods.map((m, i) => {
            const a = (i / N) * Math.PI * 2 - Math.PI / 2;
            const L = sums[i] ? Math.max(0.18, Math.sqrt(sums[i] / mx)) * maxL : maxL * 0.12;
            const wd = Math.min(R * 0.16, ((Math.PI * 2 * (r0 + L * 0.45)) / N) * 0.42);
            const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
            const x0 = cx + ca * r0, y0 = cy + sa * r0, x1 = cx + ca * (r0 + L), y1 = cy + sa * (r0 + L);
            const xm = cx + ca * (r0 + L * 0.55), ym = cy + sa * (r0 + L * 0.55);
            const col = i % 2 ? '#3cc7c9' : '#f28c28';
            const sel = selected === m;
            const lr = r0 + maxL + R * 0.1;
            const showLabel = !small || i % 2 === 0 || N < 16;
            const anchor = Math.abs(ca) < 0.25 ? 'middle' : ca > 0 ? 'start' : 'end';
            const rows = d[m] || [];
            return (
              <g key={m} tabIndex={0} role="button" aria-label={`${m}: ${fmtV(sums[i])} searches`} style={{ cursor: 'pointer' }}
                onClick={() => onPick(m)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(m); } }}>
                <path d={`M${x0},${y0} Q${xm + px * wd},${ym + py * wd} ${x1},${y1} Q${xm - px * wd},${ym - py * wd} ${x0},${y0}Z`}
                  fill={col} fillOpacity={sel ? 0.95 : 0.55} stroke={sel ? '#fff' : col} strokeWidth={sel ? 2 : 1} />
                {rows.map((r, j) => {
                  const rr = r0 + L * ((j + 1) / (rows.length + 1));
                  return <circle key={j} cx={cx + ca * rr} cy={cy + sa * rr} r={2 + Math.min(4, Math.log10(num(r.v) + 1))} fill="#fff" fillOpacity={0.85} />;
                })}
                {showLabel && (
                  <text x={cx + ca * lr} y={cy + sa * lr} textAnchor={anchor} dominantBaseline="middle" fill={sel ? '#ffb366' : '#e8e6ff'}
                    fontSize={small ? 12 : 13} fontWeight={sel ? 700 : 500}>{m}</text>
                )}
              </g>
            );
          })}
          <circle cx={cx} cy={cy} r={r0 * 0.92} fill="#fff" />
          <text x={cx} y={cy - 6} textAnchor="middle" fontFamily="'Baloo 2', sans-serif" fontWeight={800} fontSize={Math.max(13, r0 * 0.24)} fill="#25226e">{short}</text>
          <text x={cx} y={cy + r0 * 0.3} textAnchor="middle" fontSize={12} fill="#5d5a7a">{GROUPS[group].label}</text>
        </svg>
      )}
    </div>
  );
}
