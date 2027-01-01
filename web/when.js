/* Move a reminder by its date, or an event by its time. A tap opens the days; a press held on it opens them too, and the same finger slides to one and lets go. */
const HOLD = 250, SLOP = 10;   // ms before a press opens the days, and the px it may move until then (more is a scroll or a swipe)
// The days on offer, soonest first, without the one it has. '' is no date. A coming Saturday or Monday is never today.
export function moves(today, has) {
  const t = Date.parse(`${today}T12:00Z`), w = new Date(t).getUTCDay();
  return [...new Set([0, 1, 1 + (12 - w) % 7, 1 + (7 - w) % 7])].sort((a, b) => a - b).map(n => new Date(t + n * 864e5).toISOString().slice(0, 10)).concat('').filter(d => d !== has);
}
// The same event starting on another day: its clock time and its length stay, whatever daylight saving does. An all-day end is the day after the last.
export function onDay({ allDay, start, end }, day) {
  const long = Date.parse(end) - Date.parse(start), s = new Date(start), [y, m, d] = day.split('-');
  if (allDay) return { start: day, end: new Date(Date.parse(day) + long).toISOString().slice(0, 10) };
  s.setFullYear(y, m - 1, d); return { start: s.toISOString(), end: new Date(+s + long).toISOString() };
}
// How long the event form says it lasts: whole days for all day, or milliseconds. 0 or less ends before it starts, and nothing is known (NaN) while a date is half typed: years pass through 0002, 0020 and 0202.
export const whole = v => /^[1-9]\d{3}-/.test(v);
export const lengthOf = (start, end, allDay) => !whole(start) || !whole(end) ? NaN : allDay ? Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1 : Date.parse(end) - Date.parse(start);
// Ends for a new start, as its field takes it, or '' if nothing should move. The length is real time. In autumn an hour comes twice and a field can only mean the first: an end in the second goes by the clock instead, an hour later.
export function endFor(start, long, allDay) {
  if (!whole(start) || !(long > 0)) return '';
  const d = new Date(Date.parse(start) + (allDay ? (long - 1) * 864e5 : long)), text = t => new Date(t).toISOString().slice(0, 16); if (allDay) return text(d).slice(0, 10);
  const to = text(d - d.getTimezoneOffset() * 6e4); return Date.parse(to) < Math.floor(d / 6e4) * 6e4 ? text(Date.parse(`${start}Z`) + long) : to;
}
// "1 hr 30 min"
export function inWords(long, allDay) {
  const m = allDay ? long * 1440 : Math.round(long / 6e4), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return [d && `${d} ${d === 1 ? 'day' : 'days'}`, h && `${h} hr`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ');
}
// The time a reminder keeps when it moves to today: none if it has passed, or it would be overdue again at once.
export const keepTime = (time, now) => time > now ? time : '';
// Gives each reminder its new date and time, but only if it still has the old ones. Says how many.
export const swap = (items, rows) => rows.filter(({ id, from, to }) => { const x = items.find(x => x.id === id), ok = x && (x.due || '') === from.due && (x.time || '') === from.time; if (ok) Object.assign(x, to); return ok; }).length;
// Which way the days open from the button, and how much of their height shows: all, or what fits with half a row at the end, to say there is more. top and bottom are the edges they stay inside.
export const place = (r, height, top, bottom) => { const above = r.top - top, below = bottom - r.bottom, up = above >= height || above >= below, room = up ? above : below; return { up, room: room < height ? 44 * (Math.floor(room / 44 - .5) + .5) : height }; };

// open(button) opens the dialog. free(): no finger is held any more.
export function holds({ dialog, open, free }) {
  let p = null, eat = false;   // eat: the browser may still send a click for the press that opened the days
  const end = () => { if (!p) return; clearTimeout(p.timer); p = null; free(); };
  const cancel = () => { if (p?.open) dialog.close(); end(); };
  const slide = y => {   // a list too long for the screen moves with the finger, so its far end is always in reach
    const list = dialog.querySelector('.picks'), r = list.getBoundingClientRect(), up = dialog.classList.contains('up'), part = ((up ? r.bottom - y : y - r.top) - 22) / (r.height - 44);
    list.scrollTop = (list.scrollHeight - list.clientHeight) * Math.min(1, Math.max(0, part)) * (up ? -1 : 1);
  };
  document.addEventListener('pointerdown', e => {
    if (p && !e.isPrimary) return cancel();   // a second finger
    end();   // a first finger while one is still held: its lift was never reported
    eat = false;
    const b = e.target.closest('.when'); if (!b || e.button || e.ctrlKey || !e.isPrimary) return;
    p = { t: performance.now(), id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(() => { p.open = true; open(b); if (dialog.open) eat = true; else end(); }, HOLD) };
  });
  document.addEventListener('pointermove', e => {
    if (e.pointerId !== p?.id) return;
    if (!p.open) { if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP) end(); return; }
    slide(e.clientY);
    const box = dialog.getBoundingClientRect(), near = e.clientX > box.left - 60 && e.clientX < box.right + 60;   // a thumb drifts sideways
    const b = [...dialog.querySelectorAll('button')].find(b => { const r = b.getBoundingClientRect(); return near && e.clientY >= r.top && e.clientY < r.bottom; });   // the cross comes first, so it wins over days scrolled under it
    if (!p.reached && !b?.closest('.picks')) return;
    p.reached = true; if (b === p.b) return;
    p.b = b; b ? b.focus({ preventScroll: true }) : document.activeElement.blur();
  });
  document.addEventListener('pointerup', e => {
    if (e.pointerId !== p?.id) return;
    const { reached, b } = p; end();
    if (reached) b ? b.click() : dialog.close();
  });
  document.addEventListener('pointercancel', e => { if (e.pointerId === p?.id) cancel(); });
  // Or the page would scroll. An iPhone decides on the first move, so the tremble of a finger that already rests counts as well.
  document.addEventListener('touchmove', e => { if (p && (p.open || performance.now() - p.t > 120) && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', e => { if (eat && e.cancelable) e.preventDefault(); if (!e.touches.length) end(); }, { passive: false });   // no mouse events after a hold: they would move focus to the cross
  document.addEventListener('contextmenu', e => { if (p?.open) e.preventDefault(); });
  document.addEventListener('click', e => { if (eat && e.detail) { eat = false; e.preventDefault(); e.stopPropagation(); } }, true);   // a key press or b.click() has detail 0
  dialog.addEventListener('close', end);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  addEventListener('pagehide', cancel);
  return { held: () => !!p, cancel };
}
