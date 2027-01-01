// The body figure and the year grid, drawn the same way in Habits and on Today.
import { toDate, daysBetween, yearDays, isClosed, bodyAt, LIFTS, MUSCLES } from './logic.js';
import { OUTLINE, FRONT, BACK, SOFT } from './anatomy.js';

export const pc = g => `${g < -.005 ? '−' : g >= .005 ? '+' : ''}${Math.abs(Math.round(g * 100))}%`;
export const firstLog = S => [...S.log, ...S.lifts].map(l => l.date).sort()[0];
const HEAT = [[43, 74, 178], [112, 48, 168], [203, 49, 106], [242, 113, 40], [255, 214, 82]];
export const heat = g => {   // no lifts logged is grey, a first set is cold
  if (g == null) return '#302f2c';
  const v = Math.min(1, Math.max(0, g) / .25) * 4, i = Math.min(3, Math.floor(v));
  return `rgb(${HEAT[i].map((c, k) => Math.round(c + (HEAT[i + 1][k] - c) * (v - i))).join(' ')})`;
};
// From 0, lean, to 1, the softest the drawing goes before it is stretched.
const softness = fat => Math.min(1.3, Math.max(0, (fat - 7) / 13.2));
// The stomach: as wide as the waist, fading in below the ribs, hanging over at the bottom.
function paunch(cx, f) {
  const half = y => 102 + 56 * f * Math.exp(-(((y - 610) / 88) ** 2)), ys = Array.from({ length: 14 }, (_, k) => 455 + k * 16), low = 668 + 10 * f, hang = 706 + 50 * f;
  const d = `M${ys.map(y => `${cx - half(y)} ${y}`).join('L')}Q${cx - half(low) * .8} ${hang} ${cx} ${hang}Q${cx + half(low) * .8} ${hang} ${cx + half(low)} ${ys.at(-1)}L${ys.toReversed().map(y => `${cx + half(y)} ${y}`).join('L')}Z`;
  return `<g opacity="${Math.min(1, f ** 1.35).toFixed(2)}"><path d="${d}" fill="url(#gut)"/><ellipse cx="${cx - 22}" cy="${585 + 6 * f}" rx="${62 + 26 * f}" ry="${58 + 14 * f}" fill="url(#shine)"/>
    <path d="M${cx - half(low) * .93} ${low - 4}Q${cx - half(low) * .7} ${hang} ${cx} ${hang}Q${cx + half(low) * .7} ${hang} ${cx + half(low) * .93} ${low - 4}" fill="none" stroke="#5d5345" stroke-width="${2 + 4 * f}" stroke-linecap="round"/>
    <path d="M${cx - 7 - 5 * f} ${634 + 10 * f}q${7 + 5 * f} ${5 + 5 * f} ${14 + 10 * f} 0" fill="none" stroke="#5d5345" stroke-width="5" stroke-linecap="round"/></g>`;
}
const softPath = (i, f) => `M${SOFT[i].map(([x, y, dx, dy]) => `${(x + dx * f).toFixed(1)} ${(y + dy * f).toFixed(1)}`).join('L')}Z`;
export function figure(S, b, date, k = '', worked = {}, picked = null) {
  const f = softness(b.fat), f0 = softness(bodyAt(S, firstLog(S) ?? date).fat);
  const hot = new Set(S.lifts.filter(l => l.date === date).flatMap(l => LIFTS[l.id]?.[2] ?? []));
  const side = (i, parts) => {
    const cx = i ? 1088 : 364, whole = `${OUTLINE[i]} ${parts.at(-1)[1]}`, shape = softPath(i, f);   // the last part is the hair, which the outline leaves out
    const pad = (x, y, rx, ry, o) => `<ellipse cx="${cx + x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#pad)" opacity="${Math.min(1, o * f).toFixed(2)}"/>`, both = (x, ...r) => pad(-x, ...r) + pad(x, ...r);
    const soft = i
      ? both(60, 590, 62 + 34 * f, 62 + 20 * f, 1) + both(56, 700, 72, 70, .6) + both(74, 830, 58, 125, .75) + both(0, 235, 50, 26, .8)
      : both(52, 412, 54, 36, .45) + both(74, 815, 58, 135, .8) + pad(0, 264, 54, 30, 1) + paunch(cx, f);
    // Skin, not muscle: the face shows fat as a rounder jaw and a second chin.
    const line = (d, w, o = 1) => `<path d="${d}" fill="none" stroke="#5d5345" stroke-width="${w}" stroke-linecap="round" opacity="${Math.min(1, Math.max(0, o)).toFixed(2)}"/>`;
    const face = i ? line(`M${cx - 34} 262Q${cx} ${272 + 6 * f} ${cx + 34} 262`, 4, f)
      : line(`M${cx - 36} 180h20M${cx + 16} 180h20`, 5) + line(`M${cx - 32} 193h12M${cx + 20} 193h12`, 5) + line(`M${cx - 6} 212h12`, 4, .7) + line(`M${cx - 15} 231h30`, 4)
        + line(`M${cx - 53} 214Q${cx - 44} 250 ${cx} 257Q${cx + 44} 250 ${cx + 53} 214`, 3.5, 1.1 - f * .55) + line(`M${cx - 36 - 8 * f} ${262 + 3 * f}Q${cx} ${276 + 14 * f} ${cx + 36 + 8 * f} ${262 + 3 * f}`, 4, f * 1.1);
    return `<g transform="translate(${i ? -40 : 0})"><clipPath id="s${k}${i}"><path d="${shape}"/></clipPath>
      ${f0 > f + .02 ? `<path d="${softPath(i, f0)}" fill="#d9cfbb" fill-opacity=".13" stroke="#d9cfbb" stroke-opacity=".6" stroke-width="2.5"/>` : ''}
      <path d="${shape}" fill="#d9cfbb"/><path d="${parts.at(-1)[1]}" fill="#d9cfbb" stroke="#d9cfbb" stroke-width="7"/>
      <path d="${whole}" fill="#0a0a09"/>
      ${parts.map(([m, d], n) => { const c = m ? heat(b.gain[m]) : n === parts.length - 2 ? '#d9cfbb' : '#232220', from = worked[m];
        return `<path class="plate${from && from !== c ? ' gain' : ''}" ${m ? `data-m="${m}"` : ''} d="${d}" fill="${c}" ${from && from !== c ? `style="--from:${from}"` : ''}/>`; }).join('')}
      <path d="${whole}" fill="url(#scratch)" class="scratch"/><g clip-path="url(#s${k}${i})" pointer-events="none"><path d="${OUTLINE[i]}" fill="#d9cfbb" opacity="${(.13 * f).toFixed(2)}"/>${soft}</g><g pointer-events="none">${i ? '' : `<path d="${parts.at(-2)[1]}" fill="#d9cfbb" stroke="#d9cfbb" stroke-width="10"/><path d="${parts.at(-1)[1]}" fill="#232220"/>`}${face}</g>
      ${parts.filter(([m]) => m && (hot.has(m) || m === picked)).map(([m, d]) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${m === picked ? 7 : 3}" pointer-events="none"/>`).join('')}</g>`;
  };
  return `<svg ${k ? '' : 'id="figure"'} class="figure" viewBox="22 80 1374 1300" role="img" aria-label="Front and back of your body. ${b.pct == null ? '' : `About ${Math.round(b.pct * 100)}% body fat. `}${Object.entries(b.gain).map(([m, g]) => `${MUSCLES[m]} ${pc(g)}`).join(', ') || 'No lifts logged'}.">
  <defs><radialGradient id="pad"><stop offset=".35" stop-color="#d9cfbb"/><stop offset="1" stop-color="#d9cfbb" stop-opacity="0"/></radialGradient><linearGradient id="gut" x2="0" y2="1"><stop stop-color="#d9cfbb" stop-opacity="0"/><stop offset=".3" stop-color="#d9cfbb" stop-opacity=".92"/><stop offset=".62" stop-color="#d9cfbb"/><stop offset="1" stop-color="#a99d86"/></linearGradient><radialGradient id="shine"><stop stop-color="#f4eddf"/><stop offset="1" stop-color="#f4eddf" stop-opacity="0"/></radialGradient><pattern id="scratch" patternUnits="userSpaceOnUse" width="960" height="320"><image href="/habits/steel.webp" width="960" height="320"/></pattern></defs>${side(0, FRONT)}${side(1, BACK)}</svg>`;
}
export const bodyFigs = (S, b) => { const g = Object.values(b.gain), w = S.log.filter(l => l.waist != null), dw = w.length > 1 ? Math.round((w.at(-1).waist - w[0].waist) * 10) / 10 : null;
  return [[b.pct == null ? '–' : `${Math.round(b.pct * 100)}%`, 'body fat, estimated'], [dw == null ? '–' : `${dw < 0 ? '−' : dw > 0 ? '+' : ''}${Math.abs(dw)}`, 'cm waist since start'], [g.length ? pc(g.reduce((x, y) => x + y, 0) / g.length) : '–', 'strength since start'], [S.log.findLast(l => l.pull != null)?.pull ?? '–', 'pull-ups, unassisted']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join(''); };

export function yearOf(S, today) {
  const y = today.slice(0, 4), all = yearDays(S, y);
  return { y, all, n: daysBetween(`${y}-01-01`, today), full: all.filter(x => isClosed(S.days[x.date], x.date)).length };
}
// One row a month, one stack a day, one block a goal met. The day in `at` is outlined.
export function yearGrid(S, today, at) {
  const { y, all, full } = yearOf(S, today), months = Array.from({ length: 12 }, (_, m) => all.filter(x => +x.date.slice(5, 7) === m + 1));
  const cell = x => `<i data-day="${x.date}" class="${x.date > today ? 'later' : x.hold ? 'held' : x.date === today ? 'now' : x.done === x.of ? 'full' : ''}${x.date === at ? ' at' : ''}" style="--n:${x.done};--of:${x.of};--d:${+x.date.slice(8)}"></i>`;
  return `<div class="yr" role="img" aria-label="${full} ${full === 1 ? 'day' : 'days'} with every goal met in ${y}."><p>${[1, 8, 15, 22, 29].map(d => `<span style="--d:${d}">${d}</span>`).join('')}</p>${months.map(m => `<div><span>${toDate(m[0].date).toLocaleDateString('en-AU', { month: 'short' })}</span>${m.map(cell).join('')}</div>`).join('')}</div>`;
}
