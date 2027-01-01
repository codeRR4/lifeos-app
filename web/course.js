/* One course from Canvas: its open work, soonest first, and what is done, latest first. */
const key = (x, last) => `${x.day || last} ${x.time || ''}`;
// Canvas may name the same work differently in its two lists. Then the link tells, or title and time together, but only when one fits on each side: twice on the page is better than not at all.
const kind = x => x.id.replace(/-.*/, '');
const isPart = k => k.id.startsWith('sub_assignment-'), LINKS = [(r, k) => !!r.read && r.read === k.read || !!r.url && r.url === k.url, (r, k) => !!r.day && r.title === k.title && key(r) === key(k) && kind(r) !== kind(k) && (r.mark ? !!k.done : k.done !== 'canvas')];   // two ids of one kind are two works, and open work never hides behind work Canvas calls done
function pairs(rows, known) {
  const of = new Map(), used = new Set(), join = (r, k) => { of.set(r, k); used.add(k); };
  for (const r of rows) { const k = known.find(k => k.id === r.id); if (k) join(r, k); }
  for (const same of LINKS) for (const r of rows) {
    const ks = known.filter(k => !isPart(k) && same(r, k)), [k] = ks;
    if (ks.length === 1 && !of.has(r) && !used.has(k) && rows.filter(r => same(r, k)).length === 1) join(r, k);
  }
  return { of, used };
}
// rows: the assignments of the course. known: its items in the to-do list, which also hold what is no assignment (a page to read) and what the owner ticked. A joined row is the item of that list, so a tick counts on every page.
export function courseWork(rows, known) {
  const drop = new Set();
  for (const r of rows) {   // a discussion with checkpoints: its parts stand for it, until Canvas calls all of it done. One part alone may not be all
    const parts = known.filter(k => isPart(k) && (LINKS[0](r, k) || r.id.startsWith('discussion_topic-') && k.read?.endsWith(`/discussion_topics/${r.id.slice(17)}`)));
    if (parts.length > 1) for (const x of r.mark && parts.every(k => k.done === 'canvas') ? parts : [r]) drop.add(x);
  }
  rows = rows.filter(r => !drop.has(r)); known = known.filter(k => !drop.has(k));
  const { of, used } = pairs(rows, known), all = [...rows.map(r => { const k = of.get(r); return k ? { ...r, ...k, done: k.done || (r.mark ? 'canvas' : '') } : r; }), ...known.filter(k => !used.has(k))];
  return { open: all.filter(x => !x.done).sort((a, b) => key(a, '9').localeCompare(key(b, '9'))), done: all.filter(x => x.done).sort((a, b) => key(b, '').localeCompare(key(a, ''))) };
}
// What Canvas says of an assignment that is done. Anything else is open: missing or unknown is not done.
export const markOf = a => a.score != null ? `${a.score}${a.points != null ? ` / ${a.points}` : ''}` : a.grade || (/^(Submitted|Excused)$/.test(a.state) ? a.state : '');
