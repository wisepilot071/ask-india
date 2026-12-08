'use client';
import { MOD_LABEL, type KeywordIdea, type ModGroup } from '@/lib/report/types';

const ORDER: ModGroup[] = ['questions', 'prepositions', 'comparisons', 'alphabet', 'related'];
const COLOR: Record<ModGroup, string> = { questions: '#245B4D', prepositions: '#365B9A', comparisons: '#A34732', alphabet: '#805915', related: '#764988' };
const HINT: Record<ModGroup, string> = {
  questions: 'who, what, how, kya, kaise…', prepositions: 'for, with, near, without…', comparisons: 'vs, or, like…', alphabet: 'topic + a, b, c…', related: 'the topic on its own',
};

/**
 * A ring of the kinds of suggestion found. Arc length = number of returned ideas in that kind.
 * Every arc has a matching button in the legend, which is the keyboard and screen reader route.
 */
export default function TopicWheel({ ideas, group, onGroup, topic }: { ideas: KeywordIdea[]; group: ModGroup | 'all'; onGroup: (g: ModGroup | 'all') => void; topic: string }) {
  const counts = ORDER.map((g) => ideas.filter((i) => i.group === g).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const R = 92, r = 56, gap = total ? 0.012 : 0;
  let a0 = -Math.PI / 2;
  const arcs = ORDER.map((g, i) => {
    const frac = total ? counts[i] / total : 0;
    const a1 = a0 + frac * Math.PI * 2;
    const s = a0 + (frac ? gap : 0), e = a1 - (frac ? gap : 0);
    a0 = a1;
    if (frac <= 0) return null;
    const big = e - s > Math.PI ? 1 : 0;
    const p = (rad: number, ang: number) => `${(rad * Math.cos(ang)).toFixed(2)} ${(rad * Math.sin(ang)).toFixed(2)}`;
    const d = frac >= 0.999
      ? `M${p(R, 0)}A${R} ${R} 0 1 1 ${p(R, Math.PI)}A${R} ${R} 0 1 1 ${p(R, 0)}M${p(r, 0)}A${r} ${r} 0 1 0 ${p(r, Math.PI)}A${r} ${r} 0 1 0 ${p(r, 0)}Z`
      : `M${p(R, s)}A${R} ${R} 0 ${big} 1 ${p(R, e)}L${p(r, e)}A${r} ${r} 0 ${big} 0 ${p(r, s)}Z`;
    return { g, d };
  });
  const shown = group === 'all' ? total : counts[ORDER.indexOf(group)];
  return (
    <div className="wheel">
      <svg viewBox="-100 -100 200 200" className="wheelSvg" aria-hidden="true">
        {arcs.map((a) => a && (
          <path key={a.g} d={a.d} fill={COLOR[a.g]} className={'arc' + (group !== 'all' && group !== a.g ? ' dim' : '') + (group === a.g ? ' on' : '')} onClick={() => onGroup(group === a.g ? 'all' : a.g)} />
        ))}
        {!total && <circle r={(R + r) / 2} fill="none" stroke="#E8E0D1" strokeWidth={R - r} />}
        <text y="-6" textAnchor="middle" className="wheelN">{shown}</text>
        <text y="14" textAnchor="middle" className="wheelL">{group === 'all' ? 'suggestions' : MOD_LABEL[group].toLowerCase()}</text>
      </svg>
      <div className="wheelLegend">
        <p className="note">Kinds of suggestion for “{topic}”. Choose one to filter the list and table too.</p>
        <ul>
          <li><button type="button" className={'legBtn' + (group === 'all' ? ' on' : '')} aria-pressed={group === 'all'} onClick={() => onGroup('all')}><span className="sw all" aria-hidden="true" /> All kinds <b>{total}</b></button></li>
          {ORDER.map((g, i) => (
            <li key={g}>
              <button type="button" className={'legBtn' + (group === g ? ' on' : '')} aria-pressed={group === g} disabled={!counts[i]} onClick={() => onGroup(g)}>
                <span className="sw" style={{ background: COLOR[g] }} aria-hidden="true" /> {MOD_LABEL[g]} <small>{HINT[g]}</small> <b>{counts[i]}</b>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
