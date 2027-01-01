/* Free hours before work is due, and what an event would land on. Only timed events count. Times are in milliseconds. */
const HOUR = 36e5;
export const clashes = (events, start, end, self) => start < end ? events.filter(e => !e.allDay && e.url !== self && start < Date.parse(e.end) && Date.parse(e.start) < end).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)) : [];
// Up to three free hours between from and to, soonest first: the first of each day, and more of the same day only when the days run out. By the clock on the wall, 8 am to 9 pm, so daylight saving never shifts them.
export function freeTimes(events, from, to) {
  const all = [], d = new Date(from), day = t => new Date(t).toDateString();
  days: for (let n = 0; ; n++) for (let half = 16; half <= 40; half++) {
    const t = +new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 0, half * 30);
    if (!(t + HOUR <= to)) break days;   // also when to is no date at all
    if (t >= from && !(t < all.at(-1) + HOUR) && !clashes(events, t, t + HOUR).length) all.push(t);
  }
  return [...new Set([...all.filter((t, i) => !i || day(t) !== day(all[i - 1])), ...all])].slice(0, 3).sort((a, b) => a - b);
}
