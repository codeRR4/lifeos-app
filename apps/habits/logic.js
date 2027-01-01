// Rules: dates, what a day requires, and where the chain stands. They follow the plan last given to use().
import { ME } from './me.js';
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Noon, so a daylight-saving change can never shift the date.
export const toDate = s => new Date(`${s}T12:00:00`);
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);

// Lifts: [name, kind, muscles]. load = weight lifted, body = bodyweight less any help. Never reuse an id: saved sets point at it.
export const LIFTS = {
  inclinedb: ['Incline press, dumbbell', 'load', ['chest', 'shoulders']], inclinemc: ['Incline press, machine', 'load', ['chest', 'shoulders']],
  bench: ['Flat press', 'load', ['chest', 'triceps']], press: ['Shoulder press', 'load', ['shoulders', 'triceps']], fly: ['Chest fly', 'load', ['chest']],
  lateral: ['Lateral raise', 'load', ['shoulders']], ext: ['Overhead triceps extension', 'load', ['triceps']],
  pulldown: ['Lat pulldown', 'load', ['lats', 'biceps']], pullup: ['Assisted pull-up', 'body', ['lats', 'biceps']],
  tbar: ['T-bar row', 'load', ['upper', 'lats']], chestrow: ['Chest-supported row', 'load', ['upper', 'lats']], latrow: ['Lat row', 'load', ['lats']],
  curl: ['Dumbbell curl', 'load', ['biceps', 'forearms']], preacher: ['Preacher curl', 'load', ['biceps']], reardelt: ['Rear delt fly', 'load', ['shoulders', 'upper']],
  legcurl: ['Hamstring curl', 'load', ['hams']], rdl: ['RDL', 'load', ['hams', 'glutes', 'lower']], quadext: ['Quad extension', 'load', ['quads']],
  legpress: ['Leg press', 'load', ['quads', 'glutes']], split: ['Bulgarian split squat', 'load', ['quads', 'glutes']], calf: ['Calf raise', 'load', ['calves']],
  adductor: ['Adductor', 'load', ['adductors']], abductor: ['Abductor', 'load', ['glutes']],
};
// Each slot: [name, lifts to choose from, optional]. Two sets to failure, 6 to 10 reps.
export const PROGRAM = {
  Push: [['Incline press', { inclinedb: 'Dumbbell', inclinemc: 'Machine' }], ['Flat press', { bench: '' }, true], ['Shoulder press', { press: '' }, true], ['Chest fly', { fly: '' }], ['Lateral raise', { lateral: '' }], ['Overhead triceps extension', { ext: '' }]],
  Pull: [['Vertical pull', { pulldown: 'Lat pulldown', pullup: 'Assisted pull-up' }], ['Upper back row', { tbar: 'T-bar', chestrow: 'Chest-supported' }], ['Lat row', { latrow: '' }], ['Dumbbell curl', { curl: '' }], ['Preacher curl', { preacher: '' }], ['Rear delt fly', { reardelt: '' }, true]],
  Legs: [['Hamstrings', { legcurl: 'Curl', rdl: 'RDL' }], ['Quad extension', { quadext: '' }], ['Leg press or split squat', { legpress: 'Leg press', split: 'Bulgarian split squat' }, true], ['Calf raise', { calf: '' }], ['Inner and outer thigh', { adductor: 'Adductor', abductor: 'Abductor' }, true]],
};
export const inProgram = name => Object.hasOwn(PROGRAM, name);
const moves = name => ['Two sets each, to failure, 6–10 reps', ...PROGRAM[name].map(([n, ids, opt]) => `${Object.keys(ids).length > 1 && !/ or /.test(n) ? `${n}: ${Object.values(ids).join(' or ')}` : n}${opt ? ' (optional)' : ''}`)];
// S.plan, once a person has set one: { goal, kg, target, weeks: [{ date, days: { 0..6: { name, two } } }] }.
// A week counts from its date until the next one, so a change never touches the days before it. Call use(S) wherever S is read.
const day = w => ({ name: w.name, two: w.two || null, moves: inProgram(w.name) ? moves(w.name) : ME.week.find(x => x.name === w.name)?.moves ?? [] });
const WEEK = ME.week.map(day);
export let GOAL, START_KG, TARGET_KG;
let weeks;
export function use(S) {
  const p = S.plan;
  [GOAL, START_KG, TARGET_KG] = p ? [p.goal, p.kg ?? null, p.target ?? null] : [ME.goal, ME.kg, ME.target];
  weeks = (p?.weeks ?? []).map(w => ({ date: w.date, days: Array.from({ length: 7 }, (_, i) => day(w.days[i])) })).sort((a, b) => a.date < b.date ? 1 : -1);
  return S;
}
use({});
export const lastWeek = () => weeks[0]?.days ?? WEEK;
export const session = date => (weeks.find(w => w.date <= date)?.days ?? WEEK)[toDate(date).getDay()];
export const tasksFor = date => ['w1', ...(session(date).two ? ['w2'] : []), 'food', 'water', 'read', 'photo'];
// What each goal is called on a day: name, explanation. Plain text, partly the person's own, so escape it. aim: the targets from Food, for the explanation.
export const TASK = {
  w1: d => [session(d).name, /^rest$/i.test(session(d).name) ? 'Recovery is the work today' : session(d).two ? 'Workout one, 45 minutes or more' : 'One session today'],
  w2: d => [session(d).two, 'Workout two, 3 hours or more after the first'],
  food: (d, aim) => ['Food on plan', aim ? ME.food(aim) : ''],
  water: () => ['3 litres of water', ''],
  read: () => ['10 pages', ''],
  photo: () => ['Progress photo', 'Taken and kept in your own camera roll'],
};
export const doneCount = (day, date) => tasksFor(date).filter(t => day?.done?.[t]).length;
// Every day of a year in order, with the goals met on it.
export function yearDays(S, year) {
  const all = [];
  for (let d = `${year}-01-01`; d.startsWith(year); d = addDays(d, 1)) all.push({ date: d, done: doneCount(S.days[d], d), of: tasksFor(d).length, hold: !!S.days[d]?.hold });
  return all;
}
export const isClosed = (day, date) => !day?.hold && doneCount(day, date) === tasksFor(date).length;

// phase: before | settle (yesterday ended open, see enforce) | open | closed | held | finished
export function status(S, today) {
  if (today < S.start) return { phase: 'before', count: 0, until: daysBetween(today, S.start) };
  let count = 0;
  for (let d = S.start; d < today; d = addDays(d, 1)) {
    if (S.days[d]?.hold) continue;
    if (!isClosed(S.days[d], d)) return { phase: 'settle', count, date: d };
    if (++count === GOAL) return { phase: 'finished', count, date: d };
  }
  if (S.days[today]?.hold) return { phase: 'held', count };
  if (!isClosed(S.days[today], today)) return { phase: 'open', count };
  return { phase: ++count === GOAL ? 'finished' : 'closed', count, date: today };
}

// Whether today's goals can be ticked outside Habits: only while its daily page counts them and nothing waits for an answer there.
export const canTick = (S, today) => !S.broke && ['open', 'closed'].includes(status(S, today).phase);
// One goal ticked or unticked by hand. For water that is all of it or none, in half litres.
export function setGoal(S, date, t, on) {
  const D = S.days[date] ??= { done: {} };
  D.done[t] = on; if (t === 'water') D.water = on ? 6 : 0;
}
// Undoes setGoal: was is the day before it. What was not there goes again, because a false would win over another device's tick.
// The day itself stays, even empty: without it a merge takes the other device's whole day, and the undone tick with it.
export function putBack(S, date, t, was) {
  const D = S.days[date], put = (o, k, v) => { if (v === undefined) delete o[k]; else o[k] = v; };
  put(D.done, t, was?.done[t]); if (t === 'water') put(D, 'water', was?.water);
}

// The rule: a day that ends with anything unticked resets the run to 0, unless it is on hold for illness or injury.
// Yesterday can still be ticked until the next midnight. After that, or once the miss is owned, the reset stands.
// S.broke keeps what was lost until it is acknowledged, so an ill day can still be put right.
function lose(S, st) {
  if (st.count) S.chains.push({ len: st.count, end: st.date, why: '' });
  if (st.count || !S.broke) S.broke = { date: st.date, len: st.count, start: S.start };
  S.start = addDays(st.date, 1);
}
export function enforce(S, today) {
  let changed = false;
  for (let st; (st = status(S, today)).phase === 'settle'; changed = true) {
    const worthSettling = st.count || doneCount(S.days[st.date], st.date);
    if (st.date === addDays(today, -1) && worthSettling) break;
    lose(S, st);
  }
  return changed;
}
export function concede(S, today) { const st = status(S, today); if (st.phase === 'settle') lose(S, st); }
export function excuse(S, today) {
  const b = S.broke;
  (S.days[b.date] ??= { done: {} }).hold = true;
  if (b.len) S.chains.splice(S.chains.findLastIndex(c => c.end === b.date), 1);
  S.start = b.start; S.broke = null;
  enforce(S, today);   // later unticked days still count
}
// The run comes whole from the storage: a reset that was never saved was judged on old ticks, and is judged again.
export const keepRun = (S, { start, broke, chains }) => ({ ...S, start, broke, chains });
export const best = S => Math.max(0, ...S.chains.map(c => c.len));

export const MUSCLES = { chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms', lats: 'Lats', upper: 'Upper back', lower: 'Lower back', core: 'Core', glutes: 'Glutes', quads: 'Quads', adductors: 'Adductors', hams: 'Hamstrings', calves: 'Calves' };
// Without a stated starting weight, the first weigh-in stands in for it, and before that an ordinary body.
const known = S => START_KG ?? S.log.find(l => l.kg != null)?.kg, startKg = S => known(S) ?? 80;

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Average of the last three weigh-ins, so one salty dinner does not move the figure.
export const weightAt = (S, date) => { const w = S.log.filter(l => l.kg != null && l.date <= date).slice(-3).map(l => l.kg); return w.length ? mean(w) : startKg(S); };
export function score(S, l) {
  const reps = 1 + l.reps / 30;   // Epley: turns any set into a one-rep estimate
  if (LIFTS[l.id][1] === 'load') return l.kg * reps;
  const bw = weightAt(S, l.date); return Math.max(1, bw - l.kg) / bw * reps;
}
// Past sessions of one lift, oldest first: { date, sets }, sets in order.
export function sessionsOf(S, id, date) {
  const by = {};
  for (const l of S.lifts) if (l.id === id && l.date <= date) (by[l.date] ??= []).push(l);
  return Object.keys(by).sort().map(d => ({ date: d, sets: by[d].sort((a, b) => (a.set ?? 1) - (b.set ?? 1)) }));
}
// Double progression inside 6 to 10 reps.
export function target(id, last) {
  if (!last) return 'First time: pick a weight you fail at between 6 and 10';
  const body = LIFTS[id][1] === 'body', r = last.sets.map(l => l.reps);
  if (r[0] < 6) return body ? 'Under 6 last time: use a little more help' : 'Under 6 last time: drop the weight a little';
  if (r.length > 1 && r.every(n => n >= 10)) return body && !last.sets[0].kg ? 'Full bodyweight for 10 and 10: beat it' : body ? 'Both sets hit 10: take some help off' : 'Both sets hit 10: go up in weight';
  return 'Same weight, one more rep';
}
// Everything the figure shows on a date. Gain compares the best set of the last three sessions with the first session.
// The start counts as about 20% fat.
export function bodyAt(S, date) {
  const kg = weightAt(S, date), fat = Math.max(5, kg - startKg(S) * .8), lifts = {}, gain = {};
  const top = sets => sets.reduce((a, b) => score(S, b) > score(S, a) ? b : a);
  for (const id in LIFTS) {
    const all = sessionsOf(S, id, date);
    if (!all.length) continue;
    const first = top(all[0].sets), now = top(all.slice(-3).flatMap(x => x.sets));
    lifts[id] = { first, now, gain: score(S, now) / score(S, first) - 1, n: all.length };
  }
  for (const m in MUSCLES) {
    const ls = Object.keys(lifts).filter(id => LIFTS[id][2].includes(m)).map(id => lifts[id]), proven = ls.filter(l => l.n > 1);
    if (ls.length) gain[m] = proven.length ? mean(proven.map(l => l.gain)) : 0;   // trying a new machine must not cool a muscle down
  }
  return { kg, fat, pct: known(S) ? fat / kg : null, lifts, gain };
}

export const fresh = () => ({
  v: 1, start: ME.start ?? addDays(iso(new Date()), 1), days: {}, log: [], lifts: [],
  chains: structuredClone(ME.chains), why: structuredClone(ME.why), letter: '', rewards: { ...ME.rewards },
});

// Saves a new plan in S, or says in words why not. The week counts from today, or from tomorrow when today is already closed.
export function setPlan(S, today, { days, ...rest }) {
  use(S);
  const from = isClosed(S.days[today], today) ? addDays(today, 1) : today, old = S.plan?.weeks ?? [], was = status(S, today), had = GOAL;
  const tidy = Object.fromEntries(Object.entries(days).map(([i, { name, two }]) => [i, { name: Object.keys(PROGRAM).find(k => k.toLowerCase() === name.trim().toLowerCase()) ?? name.trim(), two: two.trim() }]));
  const same = old.length && lastWeek().every((w, i) => w.name === tidy[i].name && (w.two ?? '') === tidy[i].two);
  const plan = { ...rest, weeks: same ? old : [...old.filter(w => w.date < from), { date: from, days: tidy }] };
  if (!validPlan(plan)) return 'Check the plan. Every day needs a session, and the numbers must make sense.';
  const now = status(use({ ...S, plan }), today);
  if (now.count < was.count || (now.phase === 'settle' && was.phase !== 'settle')) {
    use(S);
    return was.phase === 'finished' && plan.goal > had ? 'This run is finished, so its length stays as it is.' : `You have closed ${was.count} days. The run can’t be shorter than that.`;
  }
  // The reward for the last day moves with the last day.
  if (plan.goal !== had && S.rewards[had] != null && S.rewards[plan.goal] == null) { S.rewards[plan.goal] = S.rewards[had]; delete S.rewards[had]; }
  S.plan = plan;
  return '';
}

const dateRe = /^\d{4}-\d\d-\d\d$/;
const obj = o => o && typeof o === 'object' && !Array.isArray(o);
function validPlan(p) {
  const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi, whole = (...a) => num(...a) && Number.isInteger(a[0]), text = (v, max) => typeof v === 'string' && v.length <= max;
  return !!(obj(p) && whole(p.goal, 7, 365) && [p.kg, p.target].every(v => v == null || num(v, 30, 300))
    && Array.isArray(p.weeks) && p.weeks.length && p.weeks.every(w => obj(w) && typeof w.date === 'string' && dateRe.test(w.date) && obj(w.days) && Object.keys(w.days).join('') === '0123456'
      && Object.values(w.days).every(d => obj(d) && text(d.name, 40) && d.name.trim() && text(d.two, 60)))
    && new Set(p.weeks.map(w => w.date)).size === p.weeks.length);
}
export function validState(x) {
  return !!(obj(x) && x.v === 1 && dateRe.test(x.start) && obj(x.days) && Object.entries(x.days).every(([k, d]) => dateRe.test(k) && obj(d) && obj(d.done))
    && Array.isArray(x.log) && x.log.every(l => obj(l) && dateRe.test(l.date) && ['kg', 'waist', 'pull'].every(k => l[k] == null || Number.isFinite(l[k])))
    && (x.lifts === undefined || Array.isArray(x.lifts) && x.lifts.every(l => obj(l) && dateRe.test(l.date) && /^[a-z]+$/.test(l.id) && [undefined, 1, 2].includes(l.set) && l.kg >= 0 && Number.isFinite(l.kg) && Number.isInteger(l.reps) && l.reps > 0)) && Array.isArray(x.chains) && x.chains.every(c => obj(c) && Number.isInteger(c.len) && dateRe.test(c.end))
    && (x.broke == null || obj(x.broke) && dateRe.test(x.broke.date) && dateRe.test(x.broke.start) && Number.isInteger(x.broke.len)) && obj(x.why) && ['social', 'confidence', 'sport'].every(k => Array.isArray(x.why[k]) && x.why[k].length === 2) && obj(x.rewards) && typeof x.letter === 'string' && (x.plan === undefined || validPlan(x.plan)));
}
