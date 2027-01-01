/* Reminders that repeat. One optional text on a reminder, `repeat`: the kind, the day of the pattern this one stands for, and the time of the pattern: "week 2027-01-18 16:30".
   That day stays when only this one is moved. It may be a day the month does not have: "month 2027-02-31" is the 31st, and falls on the 28th. " >" at the end: a done copy. */
import { WEEK, MONTH, TIME, HOLDS, FOLLOWS, DAYS, plus, weekday, nth, timeOf } from './words.js';
import { keepBoth } from './merge.js';

export const KINDS = { day: 'Daily', weekday: 'Weekdays', week: 'Weekly', fortnight: 'Every 2 weeks', month: 'Monthly', year: 'Yearly' };
// Text this version does not know is kept and does nothing.
export const parse = r => { const m = /^(day|weekday|week|fortnight|month|year) (\d{4}-\d\d-\d\d)(?: (\d\d:\d\d))?( >)?$/.exec(r || ''); return m && { kind: m[1], slot: m[2], time: m[3] || '', passed: !!m[4] }; };
export const text = (kind, slot, time) => [kind, slot, time].filter(Boolean).join(' ');
const real = s => { const [y, m, d] = s.split('-'), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return d > last ? `${y}-${m}-${last}` : s; };
const step = (kind, s) => {
  const [y, m, d] = s.split('-');
  if (kind === 'month') return `${plus(`${y}-${m}-28`, 9).slice(0, 7)}-${d}`;
  if (kind === 'year') return `${+y + 1}-${m}-${d}`;
  do s = plus(s, { week: 7, fortnight: 14 }[kind] || 1); while (kind === 'weekday' && weekday(s) % 6 === 0);
  return s;
};
const ahead = ({ kind, slot }, ok) => { while (slot < '9990' && !ok(real(slot))) slot = step(kind, slot); return slot; };   // a slip in the year must not count for ever
// The next one: after this one and after the day it was moved to, and not before the day it was done.
export function next(repeat, due, done) {
  const p = parse(repeat), far = /month|year/.test(p.kind) ? 0 : Math.floor((Date.parse(due > done ? due : done) - Date.parse(p.slot)) / 864e5 / 14) - 1;   // whole fortnights at once, so a very old one is quick
  const s = ahead({ ...p, slot: step(p.kind, far > 0 ? plus(p.slot, far * 14) : p.slot) }, d => d > (due || '') && d >= done);
  return { due: real(s), time: p.time, repeat: text(p.kind, s, p.time) };
}
// Whether a day belongs to the pattern. Every day does for a daily one.
export function fits(repeat, day) {
  const { kind, slot } = parse(repeat), days = (Date.parse(day) - Date.parse(real(slot))) / 864e5;
  return kind === 'week' ? days % 7 === 0 : kind === 'fortnight' ? days % 14 === 0 : kind === 'month' ? real(day.slice(0, 8) + slot.slice(8)) === day : kind === 'year' ? real(day.slice(0, 4) + slot.slice(4)) === day : true;
}
export function label(repeat) {
  const { kind, slot } = parse(repeat), d = +slot.slice(8), say = o => new Date(`${slot.slice(5) === '02-29' ? '2028-02-29' : real(slot)}T12:00Z`).toLocaleDateString('en-AU', { ...o, timeZone: 'UTC' });
  const th = d % 10 < 4 && (d < 10 || d > 20) && ['', 'st', 'nd', 'rd'][d % 10] || 'th';
  return { day: 'Every day', weekday: 'On weekdays', week: `Every week on ${say({ weekday: 'long' })}`, fortnight: `Every 2 weeks on ${say({ weekday: 'long' })}`, month: `Every month on the ${d}${th}`, year: `Every year on ${say({ day: 'numeric', month: 'long' })}` }[kind];
}

/* The open reminder keeps its row and its id for good: a tick files a done copy and moves the row on, so there is never a second open one, and edits made on two devices meet in one row.
   The copy's id holds the row, the day it stood for and the day it was done, so two devices make the same one. t.stopped says which rows were deleted ("gone") or no longer repeat (since which day), so a tick elsewhere cannot bring them back. */
export const KEEP = 90;   // days that done copies are kept: a daily one stays under 100 rows, about 15 KB
const rowOf = id => /^(.+)@\d{4}-\d\d-\d\d@\d{4}-\d\d-\d\d$/.exec(id)?.[1];
const drop = (items, x) => { const i = items.indexOf(x); if (i >= 0) items.splice(i, 1); };
const copiesOf = (items, id) => items.filter(y => y.done && rowOf(y.id) === id && parse(y.repeat)?.passed);
// Moves the row past everything its copies say is done.
function onward(x, copies) {
  const top = f => copies.reduce((m, c) => f(c) > m ? f(c) : m, ''), over = top(c => c.due > real(parse(c.repeat).slot) ? c.due : real(parse(c.repeat).slot)), done = top(c => c.done), at = real(parse(x.repeat).slot);
  if (over >= at || done > at) Object.assign(x, next(x.repeat, over, done));
}
// The row that a done copy belongs to, if it still repeats.
export const goesOn = (t, id) => t.items.find(y => y.id === rowOf(id) && !y.done && parse(y.repeat));
// Ticks a reminder and gives back the row that is now done.
export function tick(t, x, day) {
  const p = parse(x.repeat); if (!p || p.passed) { x.done = day; return x; }
  const c = { ...x, id: `${x.id}@${p.slot}@${day}`, done: day, repeat: `${x.repeat} >` };
  for (const y of t.items.filter(y => y.id === c.id || y.done < plus(day, -KEEP) && copiesOf([y], x.id).length)) drop(t.items, y);
  t.items.push(c); x.done = ''; onward(x, copiesOf(t.items, x.id)); return c;
}
// Opens a done one again and gives back the open row. The last one done goes back into its row, unless that was changed since: then the row stays, and this one opens beside it and does not repeat.
export function reopen(t, x) {
  const p = parse(x.repeat);
  if (p?.passed && x.done) {
    const row = goesOn(t, x.id), copies = copiesOf(t.items, rowOf(x.id)), was = { ...x, id: row?.id, done: '', repeat: x.repeat.slice(0, -2) }, then = { ...was }, still = { ...was };
    onward(then, copies); onward(still, copies.filter(c => c !== x));
    if (row && ['title', 'due', 'time', 'repeat', 'note'].every(k => (row[k] || '') === (then[k] || '')) && still.repeat === was.repeat) { drop(t.items, x); return Object.assign(row, was); }
    delete x.repeat;
  }
  x.done = ''; return x;
}
// Call it with the row still in the list and still repeating.
export const stop = (t, x, gone) => { if (!x.done && parse(x.repeat)) t.stopped = { ...t.stopped, [x.id]: gone ? 'gone' : parse(x.repeat).slot }; };
// A pattern given by hand counts from its own day: what was done before no longer moves it.
export const start = (t, x) => { delete t.stopped?.[x.id]; for (const c of copiesOf(t.items, x.id)) delete c.repeat; };
// What a saved form changes: only what differs from what it showed, because the reminder may have been ticked or moved elsewhere while it was open.
// A note that was changed in both places is kept twice, or a long text would be lost.
// A new time counts for the ones after too; a time that only this one lost does not.
export function edited(now, shown, said) {
  const has = (a, b) => (a || '') === (b || ''), keep = k => has(said[k], shown[k]) ? now[k] ?? '' : said[k], row = { title: keep('title'), due: keep('due'), time: keep('time'), ...'note' in said && { note: (has(said.note, shown.note) || has(now.note, shown.note) ? keep('note') : keepBoth(said.note, now.note)) || undefined } }; if (!('repeat' in said)) return row;
  const chosen = !has(said.repeat, parse(shown.repeat) && shown.repeat), r = chosen ? said.repeat : now.repeat, p = parse(r);
  return { ...row, repeat: p && (chosen || !has(said.time, shown.time)) ? text(p.kind, p.slot, row.time) : r || undefined };
}
// Puts the list in order, the same way on every device. Called on every read, so it also mends what a merge or an older version left.
export function settle(t) {
  const { items } = t, all = new Map();
  for (const x of [...items]) {
    if (t.stopped?.[x.id] === 'gone') { drop(items, x); continue; }   // deleted here, changed elsewhere: it stays deleted, or a series would come back
    const p = parse(x.repeat); if (!p) continue;
    if (p.passed && !x.done) { delete x.repeat; continue; }   // opened again by an older version
    const id = p.passed && rowOf(x.id); if (id) all.set(id, [...all.get(id) || [], x]);
  }
  for (const x of [...items]) {
    const p = parse(x.repeat); if (!p || p.passed) continue;
    let copies = all.get(x.id) || []; const end = t.stopped?.[x.id];
    if (end) { if (copies.some(c => parse(c.repeat).slot >= end)) drop(items, x); else delete x.repeat; continue; }   // the last one was ticked elsewhere: nothing is left to do
    if (x.done) { if (copies.some(c => c.done === x.done)) x.done = ''; else { tick(t, x, x.done); copies = copiesOf(items, x.id); } }   // ticked by an older version, or before another device gave it a pattern; perhaps the same one that was ticked here
    onward(x, copies);
    for (const c of copies) if (copies.some(d => parse(d.repeat).slot === parse(c.repeat).slot && d.done > c.done)) drop(items, c);   // the same one, ticked on two devices on different days
    for (const y of items.filter(y => !y.done && !y.repeat && y.title === x.title && (y.note || '') === (x.note || '') && y.id.startsWith(`${x.id}@${parse(x.repeat).slot}@`))) drop(items, y);   // opened again on two devices, beside its row on one and into it on the other
  }
  return t;
}

/* The same in typed words: "Water plants every Sunday", "Rent every month on the 1st", "Pills daily 8am". In doubt nothing is understood, as in words.js. */
const E = '(?:every|each)', TH = '\\d{1,2}(?:st|nd|rd|th)', ON = `(?:\\s+on\\s+(?:${WEEK}))?`, DATE = `(?:the\\s+)?(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTH})|(?:${MONTH})\\s+\\d{1,2}(?:st|nd|rd|th)?)`;
const SAID = Object.entries({
  day: `${E}\\s+day|everyday|daily`, weekday: `${E}\\s+weekday|(?:on\\s+)?weekdays`,
  week: `${E}\\s+(?:${WEEK})|on\\s+(?:mon|tues|wednes|thurs|fri|satur|sun)days|(?:${E}\\s+week|weekly)${ON}`,
  fortnight: `every\\s+other\\s+(?:${WEEK})|(?:${E}\\s+fortnight|every\\s+(?:2|two|other|second)\\s+weeks?|fortnightly)${ON}`,
  month: `(?:${E}\\s+month|monthly)(?:(?:\\s+on)?\\s+the\\s+${TH})?|(?:on\\s+)?the\\s+${TH}\\s+of\\s+${E}\\s+month|${E}\\s+${TH}\\s+of\\s+the\\s+month`,
  year: `(?:${E}\\s+year|yearly|annually)(?:\\s+on\\s+${DATE})?|(?:on\\s+)?${DATE}\\s+${E}\\s+year`,
}).map(([kind, s]) => [kind, new RegExp(`(?:^|[\\s,;:])(?:(${TIME})[\\s,]+)?(${s})(?:[\\s,]+(${TIME}))?[\\s.,]*$`, 'i'), new RegExp(`^(${s})(?:[\\s,]+(${TIME}))?([\\s,;:]+)(?=\\S)`, 'i')]);
// What is left may not name another day or time: "Gym Monday, every Friday", "Meds 8am 6pm daily".
const MORE = new RegExp(`(?<![a-z])(?:(?:${WEEK})s?|today|tonight|tomorrow|every|daily|weekdays?|weekends?|weekly|monthly|until|till|except|not|almost|nearly|once|twice|times|\\d+\\s*[x×]|[x×]\\s*\\d+|\\d{1,2}\\s*(?:st|nd|rd|th|${MONTH})|(?:${MONTH})\\s*\\d+)(?![a-z])|\\d\\s*[ap]\\.?m\\b|\\d:\\d\\d`, 'i');
// Like words(): { title, due, time, repeat }. set.repeat is a kind chosen by hand, or '' for never.
export function repeats(typed, today, now, start = today, set = {}) {
  const all = typed.trim();
  for (const [kind, end, begin] of SAID) {
    let m = all.match(end), title, said, clock, late;
    if (m) { title = all.slice(0, m.index).replace(/[\s,;:]+$/, ''); said = m[2]; clock = m[1] || m[3]; late = !m[1]; if (m[1] && m[3] || HOLDS.test(title) || /\sby$/i.test(title)) return; }
    else if (m = all.match(begin)) { title = all.slice(m[0].length); [, said, clock] = m; late = true; if (!/^(?:every|each)/i.test(said) || FOLLOWS.test(title) || !clock && !m[3].includes(',') && (kind === 'day' || new RegExp(`(?:week|month|year|fortnight)$`, 'i').test(said))) return; }
    else continue;
    if (!/[\p{L}\p{N}]/u.test(title) || MORE.test(title) || set.repeat !== undefined && set.repeat !== kind) return;
    let time = clock && timeOf(clock, late); if (set.time !== undefined && set.time !== time) time = undefined;
    if (clock && !time) title += ` ${clock}`;
    const hour = set.time ?? time ?? '', from = set.due || (hour && start === today && hour <= now ? plus(today, 1) : start);
    const wd = /week|fortnight/.test(kind) && said.match(new RegExp(`(?:^|\\s)(${WEEK})s?$`, 'i')), n = said.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th|\\s+(?:of\\s+)?(?:${MONTH})|$)`, 'i'))?.[1].padStart(2, '0'), mo = kind === 'year' && said.match(new RegExp(`(?<![a-z])(${MONTH})(?![a-z])`, 'i'));
    let slot = from;
    if (kind === 'weekday') while (weekday(slot) % 6 === 0) slot = plus(slot, 1);
    if (wd && kind !== 'weekday') slot = plus(from, (nth(DAYS, wd[1]) - weekday(from) + 7) % 7);
    if (n && (kind === 'month' || mo)) {
      const M = mo && String(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(mo[1].slice(0, 3).toLowerCase()) + 1).padStart(2, '0');
      if (n < 1 || n > (mo ? +real(`2028-${M}-31`).slice(8) : 31)) return;
      slot = ahead({ kind, slot: mo ? `${from.slice(0, 4)}-${M}-${n}` : `${from.slice(0, 7)}-${n}` }, d => d >= from);
    }
    if (set.due !== undefined && real(slot) !== set.due) return;
    if (/^\p{Lu}/u.test(all)) title = title.replace(/^\p{Ll}(?=[^\p{Lu}\s]*(?:\s|$))/u, c => c.toUpperCase());
    return { title, due: real(slot), time: time || '', repeat: text(kind, slot) };
  }
}
