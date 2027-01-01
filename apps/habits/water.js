// Water is counted once. Today's record in Food and today's day in Habits both hold every drink: drinks: { id: ml }. Entries are only ever added and never changed, so the two lists, and those of other devices, join in any order without a loss.
// Food shows the sum, Habits half litres up to its goal of 3 litres. Only today is ever joined. Ids, short because they stay for years:
//   d drink (below 0: taken off)   t ticked by hand, with what was missing   m the goal stands, worked out   x that tick no longer holds, its ml stay   y unticked, its ml go too
//   f counted before there was a list: the largest   o written by a page that knows no list   s evened out when sharing came back   z fills up a sum below 0
import { canTick, tasksFor } from './logic.js';

export const GOAL_ML = 3000;
const GLASS = 500, FULL = GOAL_ML / GLASS;
const num = v => Math.max(0, Math.round(Number(v) || 0));
const halves = ml => Math.min(FULL, Math.floor(ml / GLASS));
// The half litres on a day of Habits.
export const glasses = D => D?.done?.water ? FULL : Math.min(FULL, Math.floor(num(D?.water)));
export const shares = (food, S, d) => !!(food?.goals && S) && food.goals.waterShare !== false && tasksFor(d).includes('water');

function list(...from) {
  const all = {}; for (const x of from) for (const [k, v] of Object.entries(x?.drinks ?? {})) if (/^[dtmxyfosz][\w.-]+$/.test(k) && Number.isFinite(v)) all[k] = k in all ? Math.max(all[k], v) : v;
  const keys = of => Object.keys(all).filter(k => of.includes(k[0])), has = k => Object.hasOwn(all, k), most = ks => Math.max(0, ...ks.map(k => all[k]));
  const open = () => keys('tm').filter(k => !has('x' + k) && !has('y' + k));   // ticks that hold
  const drunk = () => keys('dosz').reduce((n, k) => n + all[k], 0) + most(keys('f'));
  const raw = () => drunk() + most(keys('tm').filter(k => !has('y' + k)));   // of several ticks the largest: each filled up the same gap
  const total = () => Math.max(open().length ? GOAL_ML : 0, raw());
  const own = kind => { const n = new Date(); let k; do k = kind + (n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds()).toString(36) + Math.random().toString(36).slice(2, 5); while (has(k)); return k; };
  const stand = ml => { let n = keys('xy').length, k; do k = `m${n++}.${ml}`; while (has('x' + k) || has('y' + k)); all[k] = ml; };   // the same id wherever it is worked out
  const hold = () => { if (!open().length && raw() >= GOAL_ML) stand(0); };
  const drop = kind => { for (const k of open()) all[kind + k] = 0; };
  return {
    all, total, hold, drunk, open, keys, drop,
    level() { if (open().length && raw() < GOAL_ML) stand(GOAL_ML - drunk()); else if (raw() < 0) all[`z${keys('z').length}.${-raw()}`] = -raw(); },   // what the next drink is added to
    add(ml) { const now = total(); if (ml < 0 && now + ml < GOAL_ML) drop('x'); if (ml = Math.max(-now, ml)) all[own('d')] = ml; },
    tick(to) { if (!open().length) all[own('t')] = Math.max(0, to - drunk()); },
    untick() { if (!open().length) return; drop('y'); if (raw() >= GOAL_ML) all[own('d')] = GOAL_ML - GLASS - raw(); },   // real drinks reached it: down to 2.5 litres
  };
}

// Brings today's water together in both states, in place. Call use(S) first. Gives back which of them changed, or null when nothing is shared.
// ml: drunk just now (below 0: taken off). was: the day in Habits before its water was changed there ({} for none). tick: the goal was ticked or unticked by hand (with ml: that much was there before). start: sharing was just switched on.
export function pour(food, S, d, { ml = 0, was, tick, start } = {}) {
  if (!shares(food, S, d)) return null;
  let r = food.days?.[d], D = S.days[d]; const now = glasses(D), had = was ? glasses(was) : now, L = list(r, D), { all } = L, here = num(r?.waterMl);
  for (const [side, x, v, by] of [['f', r, here, 1], ['h', was ?? D, Math.min(FULL, num((was ?? D)?.water)), GLASS]]) {
    if (x?.waterWas === undefined) { const ml = side === 'h' ? had * GLASS : here; if (ml) all[`f${ml}`] = ml; continue; }
    const at = Math.max(num(x.waterWas), Math.floor(list(x).total() / by));   // the list as well: a merge can bring the sum from one side and waterWas from the other
    if (v > at) all[`o${side}${at}-${v}`] = (v - at) * by;   // only more: less can also be an older text on its way here, and that must not take a drink or a tick away
  }
  if (start) {   // counted apart for a while: the larger of the two
    const to = Math.max(here, had * GLASS); L.hold(); L.level(); if (to < GOAL_ML) L.drop('x');
    const by = to - L.total(); if (by) all[`s${L.keys('s').length}.${by}`] = by;
  }
  L.hold();
  if (tick !== undefined || ml || now !== had) {
    L.level(); const t = L.total();
    if (tick) L.tick(ml ? t + ml : GOAL_ML); else if (tick === false) L.untick();
    else L.add(ml || (now > had ? now - had : now - (had === halves(t) ? Math.floor(t / GLASS) : had)) * GLASS);   // above 3 litres Habits says 3: one less there is 2.5
    L.hold();
  }
  const out = { food: false, habits: false }, t = L.total(), h = halves(t), more = x => Object.keys(all).some(k => x?.drinks?.[k] !== all[k]);
  if (!Object.keys(all).length) return out;
  if (r?.waterMl !== t || r.waterWas !== t || r.waterOff || more(r)) {
    r = (food.days ??= {})[d] ??= { burned: 0, waterMl: 0, weight: null, entries: [] };   // as getDayRecord in Food
    r.waterMl = r.waterWas = t; r.drinks = { ...all }; if (r.waterOff) r.waterOff = false; out.food = true;
  }
  // waterWas is always written with the number beside it, so a merge takes both from the same side.
  const may = canTick(S, d), to = may ? h : D?.water, done = D?.done.water;
  if (may ? D?.water !== h || D.waterWas !== h || more(D) || !!done !== (h === FULL) : now !== had) {   // a day Habits cannot tick keeps its own number: there only a press in Habits is noted
    D = S.days[d] ??= { done: {} };
    D.water = D.waterWas = to ?? 0; D.drinks = { ...all }; out.habits = true;
    if (may && !!done !== (h === FULL)) D.done.water = h === FULL;   // no needless false: it would win over another device's tick
  }
  return out;
}
