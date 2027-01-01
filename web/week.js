/* The weeks on Today: what each day holds, and how the seven compare with the seven before. It only reads. */
// A day's food against the day's target, added up as Food does (calculateDayTotals in apps/food/index.html). ok: the calories stayed within it. Food's own run of days also asks for water; here that is left to the goals.
// No food logged is no day at all, and neither is one with only the lunch that Habits fills in by itself.
export function foodDay(food, d) {
  const r = food?.days?.[d], g = food?.goals || {}, all = Array.isArray(r?.entries) ? r.entries.filter(Boolean) : []; if (all.every(x => /^habits-.*-lunch$/.test(x.uid))) return null;
  const sum = k => all.reduce((n, x) => n + (x[k] || 0) * ((x.grams || 100) / 100), 0);
  const cal = Math.round(sum('cal')), of = (Number(g.baseCalories) || 2000) + Math.round((Number(r.burned) || 0) * (typeof g.workoutRollover === 'number' ? g.workoutRollover : 1));
  const water = Math.max(0, Math.round(Number(r.waterMl) || 0)), waterOf = r.waterWas !== undefined && !r.waterOff ? 3000 : Math.max(500, Math.round(Number(g.waterMl) || 2500));   // joined with Habits: its 3 litres
  return { cal, of, protein: Math.round(sum('protein')), proteinOf: Number(g.protein) || 100, water, waterOf, ok: cal <= of };
}
// The first day with anything logged, of each kind.
export function firstDays({ s, goals, food, tasks, today }) {
  const first = (xs, ok) => xs.filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && d <= today && ok(d)).sort()[0];
  return { goals: first(Object.keys(s?.days || {}), d => goals(d).done || goals(d).held), note: first(Object.keys(s?.days || {}), d => s.days[d]?.note), food: first(Object.keys(food?.days || {}), d => foodDay(food, d)), done: first(tasks.map(x => x.done), () => true) };
}
// dates: fourteen, the last seven are the week shown. goals(d): { done, of, held }, from Habits. tasks: the reminders.
// Only days with something logged count, so a gap is never a miss. Today's goals count once all are met. Its food waits until the day is over, because every breakfast is within the target.
export function lookBack(dates, { goals, food, tasks, today }) {
  const all = dates.map(d => {
    const g = goals(d), f = foodDay(food, d), met = g.held || !g.done ? null : g.done >= g.of, open = d === today;
    return { d, goals: g, food: f, met: open && !met ? null : met, fed: open ? null : f?.ok ?? null, done: tasks.filter(x => x.done === d) };
  });
  const share = (xs, k) => { const known = xs.filter(x => x[k] !== null); return { n: known.filter(x => x[k]).length, of: known.length }; };
  const sums = xs => ({ goals: share(xs, 'met'), food: share(xs, 'fed'), done: xs.reduce((n, x) => n + x.done.length, 0) });
  const days = all.slice(-7), before = all.slice(0, -7);
  return { days, now: sums(days), before: sums(before) };
}
