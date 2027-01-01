// Three-way merge: what both devices had last time (base), what this one has (mine), what the server has (theirs).
// Edits to different things all survive. When both changed the same value, `pick` decides (this device wins by default).
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const NAMES = ['uid', 'id', 'date'];
// The Why answers in Habits are pairs: the first line and the second. Matched by their content, two edits of one line would make three lines, and Habits refuses that and starts empty.
const paired = v => Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'string');
const PAIRS = { social: 1, confidence: 1, sport: 1 };
// Rows are matched by the first name that is unique in all three lists, otherwise by their whole content.
function keyer(lists) {
  const name = NAMES.find(n => lists.every(l => l.every(x => isObj(x) && x[n] != null) && new Set(l.map(x => x[n])).size === l.length));
  return name ? x => 'k' + x[name] : x => JSON.stringify(x);
}
export function merge3(base, mine, theirs, pick = m => m) {
  if (same(mine, theirs) || same(base, theirs)) return mine;
  if (same(base, mine)) return theirs;
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = Object.hasOwn(PAIRS, k) && paired(mine[k]) && paired(theirs[k]) ? [0, 1].map(i => merge3(b[k]?.[i], mine[k][i], theirs[k][i], pick)) : merge3(b[k], mine[k], theirs[k], pick);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [], key = keyer([b, mine, theirs]);
    const [B, M, T] = [b, mine, theirs].map(l => new Map(l.map(x => [key(x), x]))), out = [];
    for (const k of new Set([...T.keys(), ...M.keys()])) {
      const v = merge3(B.get(k), M.get(k), T.get(k), pick);
      if (v !== undefined) out.push(v);
    }
    return out;
  }
  // Deleted on one side, edited on the other: keep the edit.
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;
  return pick(mine, theirs);
}
// Journal text written on two devices at once: keep both.
export const keepBoth = (m, t) => typeof m !== 'string' || typeof t !== 'string' ? m : m.includes(t) ? m : t.includes(m) ? t : `${t}\n\n${m}`;
