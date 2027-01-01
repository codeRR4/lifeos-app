/* Find: which reminders, events, Canvas work, courses and diary entries hold the words typed, in any order, without case and accents. */
// "Café" is found as "cafe", "Mum’s" as "mums".
export const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, '');
const split = q => fold(q).split(/\s+/).filter(Boolean);
// Where a word stands in a text: only where it begins a word, if it does anywhere.
function spots(text, w) {
  const all = []; for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) all.push(i);
  const starts = all.filter(i => !i || !/[\p{L}\p{N}]/u.test(text[i - 1])); return { at: starts.length ? starts : all, start: !!starts.length };
}
// Every word must be there. Best first: the title itself, then all words begin a word of the title, then of what stands beside it (sub), then somewhere inside. Among equals the soonest first, and what is over or done (old) after that, newest first. The diary comes last among equals: its text counts as a sub, not as a title.
// when sorts as text: "2027-01-13T16:30", a day alone, or '' for no date.
export function find(list, q) {
  const ws = split(q); if (!ws.length) return [];
  return list.flatMap(x => {
    x.folded ??= [fold(x.title), fold(x.sub)];   // once per entry, not at every letter
    const rank = x.folded[0] === ws.join(' ') ? -1 : Math.max(...ws.map(w => { const [t, s] = x.folded.map(text => spots(text, w)); return t.start ? 0 : s.start ? 1 : t.at.length || s.at.length ? 2 : 9; }));
    return rank < 9 ? [{ x, rank }] : [];
  }).sort(({ x: a, rank: i }, { x: b, rank: j }) => i - j || !!a.diary - !!b.diary || !!a.old - !!b.old || (a.old ? b.when.localeCompare(a.when) : (a.when || '9').localeCompare(b.when || '9'))).map(h => h.x);
}
// The words typed that do not stand in a text.
export const unseen = (text, q) => { const t = fold(text); return split(q).filter(w => !t.includes(w)).join(' '); };
// About a line of a long text, whole words, around the longest word typed: "my exam" shows the exam.
export function around(text, q, long = 42) {
  const w = split(q).sort((a, b) => b.length - a.length)[0], all = String(text).trim().split(/\s+/), at = all.map(t => spots(fold(t), w)), i = Math.max(0, at.some(s => s.start) ? at.findIndex(s => s.start) : at.findIndex(s => s.at.length));
  if (all[i].length > long) { const [before, hit] = marks(all[i], w)[0], from = hit ? 0 : Math.max(0, [...before].length - 12); return [...all[i]].slice(from, from + Math.max(long, w.length + 12)).join(''); }   // an address, or a language without spaces
  let a = i, b = i + 1, n = all[i].length; const fits = (t, max) => t && n + t.length < max && (n += t.length + 1);
  const back = n + 12; while (fits(all[a - 1], back)) a--;
  while (fits(all[b], long)) b++;
  while (fits(all[a - 1], long)) a--;   // room left at the end of the text
  return all.slice(a, b).join(' ');
}
// The title in pieces, [text, found], as it was written.
export function marks(title, q) {
  const chars = [...title], map = [], on = new Set(); let text = '';
  chars.forEach((c, i) => { for (const f of fold(c)) { text += f; for (let n = f.length; n--;) map.push(i); } });
  for (const w of split(q)) for (const i of spots(text, w).at) for (let n = 0; n < w.length; n++) on.add(map[i + n]);
  const out = []; chars.forEach((c, i) => { const hit = on.has(i) || !fold(c) && on.has(i - 1) && on.has(i + 1); if (out.at(-1)?.[1] === hit) out.at(-1)[0] += c; else out.push([c, hit]); });
  return out;
}
