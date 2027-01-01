import { sync, changed, api, storeOf } from '/sync.js';
import { status, TASK, tasksFor, doneCount, canTick, setGoal, putBack, validState, fresh, bodyAt, use } from '/habits/logic.js';
import { pour } from '/habits/water.js';
import { figure, bodyFigs, yearOf, yearGrid } from '/habits/progress.js';
import { swipes } from '/swipe.js';
import { moves, onDay, place, holds, keepTime, swap, lengthOf, endFor, inWords, whole } from '/when.js';
import { strip } from '/strip.js';
import { clashes, freeTimes } from '/free.js';
import { rest, slice } from '/unfold.js';
import { evening } from '/evening.js';
import { keys } from '/keys.js';
import { words, given } from '/words.js';
import { KINDS, parse, text as pattern, next, fits, label, settle, tick as tickOff, reopen, goesOn, start, stop, edited, repeats, KEEP } from '/repeat.js';
import { find, marks, around, unseen } from '/find.js';
import { firstLine, links } from '/note.js';
import { lookBack, firstDays } from '/week.js';
import { slides } from '/slide.js';
import { courseWork, markOf } from '/course.js';
import { service, placeName, directions, verb } from '/join.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = s => new Date(`${s}T12:00:00`);   // noon, so daylight saving never shifts the date
const plus = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
const clock = v => new Date(v).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');   // "11:59 pm" never splits over two lines
const long = s => at(s).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const inline = s => s.replace(/^(Today|Tomorrow|Yesterday)$/, w => w.toLowerCase());   // a day name in the middle of a sentence
const dayName = s => s === today() ? 'Today' : s === plus(today(), 1) ? 'Tomorrow' : s === plus(today(), -1) ? 'Yesterday' : at(s).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const dayYear = s => `${dayName(s)}${s.slice(0, 4) === today().slice(0, 4) || !/\d/.test(dayName(s)) ? '' : ` ${s.slice(0, 4)}`}`;   // never "Tomorrow 2027"
const today = () => iso(new Date());
let toastT, undo, said = 0; const toast = (m, back) => { said++; const t = $('#toast'); t.getAnimations().forEach(a => a.cancel()); t.textContent = m; undo = back; if (back) t.insertAdjacentHTML('beforeend', '<button data-do="undo">Undo</button>'); clearTimeout(toastT); toastT = setTimeout(() => { t.animate({ opacity: 0 }, calm() ? 0 : 170).onfinish = () => t.textContent = ''; }, back ? 1e4 : 4000); };
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* Saved data. Each is one JSON value in localStorage that sync.js keeps equal to the server's. */
const read = key => { try { return JSON.parse(localStorage.getItem(storeOf(key))); } catch { return null; } };
const FULL = 'Could not save. Storage on this device is full or blocked.';
const write = (key, value) => { try { localStorage.setItem(storeOf(key), JSON.stringify(value)); changed(key); return true; } catch { fail(FULL); } };
const tasks = () => { const t = { items: [], canvasDone: {}, ...read('tasks') }; return settle(t); };
const habits = () => { const s = read('habits'); return validState(s) ? use({ ...s, lifts: s.lifts ?? [] }) : null; };
const journalKey = d => `journal-${d.slice(0, 4)}`;

/* Live data, never stored on this device. */
const live = { cal: null, calError: '', canvas: null, canvasError: '', weather: null, course: null, courseError: '' };
const unset = new Set(), why = e => { if (e.status === 501 && location.protocol === 'lifeos:') unset.add(e.message); return e.message; };   // not connected: only the desktop app has a page to do it on
const note = m => `<p class="note">${esc(m)}${unset.has(m) ? ' <a data-id="setup" href="/setup/">Set it up</a>' : ''}</p>`;
let planFrom = today(), writing = today();
const SPAN = 14;
let asked = 0;
async function loadCalendar() {
  const first = planFrom, from = tab() === 'plan' || planFrom < today() ? planFrom : today(), span = [from, plus(planFrom, SPAN)].map(d => +new Date(`${d}T00:00:00`)), n = ++asked;   // only the newest question counts: an older answer may show what has changed since
  try { const r = await api(`/api/calendar?from=${new Date(span[0]).toISOString()}&to=${new Date(span[1]).toISOString()}`); if (n !== asked) return; for (const e of r.events) if (moving.has(e.url)) Object.assign(e, moving.get(e.url).to); live.cal = { ...r, from: first, span }; live.calError = ''; showClash(); }
  catch (e) { if (n !== asked) return; live.calError = why(e); }
  draw();
}
async function loadCanvas() { try { live.canvas = await api('/api/canvas'); live.canvasError = ''; } catch (e) { live.canvasError = why(e); } draw(); }
const courseId = () => location.hash.match(/^#canvas-([\d~]+)$/)?.[1] || '';
let askedCourse = 0;
async function loadCourse() {
  const id = courseId(), n = ++askedCourse; if (!id) return;   // only the newest question counts, as in loadCalendar
  if (live.course?.id !== id) { live.course = null; live.courseError = ''; }
  try { const c = await api(`/api/canvas?course=${id}`); if (n !== askedCourse) return; live.course = { id, ...c }; live.courseError = ''; } catch (e) { if (n !== askedCourse) return; live.courseError = why(e); }
  draw();
}

// The weather outside, for the tile on Today. With no answer the tile is left out.
let weatherAt = 0;
async function loadWeather() { if (Date.now() - weatherAt < 20 * 60e3) return; weatherAt = Date.now(); live.weather = await api('/api/weather').catch(() => null); draw(); }
const CLOUD = 'M6.500 13.500a3.500 3.500 0 0 1-.3-7 5 5 0 0 1 9.500 1.200 3 3 0 0 1-.7 5.800z';
const SKY = {
  clear: ['Clear', 'M10 6.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM10 1.500v2M10 16.500v2M1.500 10h2M16.500 10h2M4 4l1.400 1.400M14.600 14.600 16 16M16 4l-1.400 1.400M5.400 14.600 4 16'],
  stars: ['Clear night', 'M16.500 12A7 7 0 0 1 8 3.500 7 7 0 1 0 16.500 12z'], cloud: ['Cloud', CLOUD], fog: ['Fog', 'M3 6h14M5 10h12M3 14h11'],
  rain: ['Rain', `${CLOUD}M7.500 16l-.8 2M11 16l-.8 2M14.500 16l-.8 2`], snow: ['Snow', `${CLOUD}M7 17h.01M10.500 17h.01M14 17h.01M8.700 19h.01M12.300 19h.01`], storm: ['Storm', `${CLOUD}M11 13.500 9 16.500h3l-2 3`],
};
function weatherTile() {
  const w = live.weather; if (!w?.sky) return '';
  const hour = h => `<li><span>${new Date(h.time).toLocaleTimeString([], { hour: 'numeric' })}</span><svg viewBox="0 0 20 20" role="img" aria-label="${SKY[h.sky]?.[0] || ''}"><path d="${SKY[h.sky]?.[1] || ''}"/></svg><span class="wet">${h.rain >= 10 ? `<i>Chance of rain </i>${h.rain}%` : ''}</span><span>${h.temp}°</span></li>`;
  return `<section class="card sky" aria-label="Weather"><div class="n"><strong>${w.temp}°</strong><div>${esc(w.text)}<small>${esc([w.place, `${w.low}° to ${w.high}°`].filter(Boolean).join(', '))}</small></div></div><ul>${w.hours.map(hour).join('')}</ul><a class="small soft" href="https://open-meteo.com/" target="_blank" rel="noopener">Weather by Open-Meteo</a></section>`;
}

/* An event that was moved shows at its new day at once, and the message says "Moving" until the calendar has it. */
const moving = new Map();   // address: { to: where it should go, real: where the calendar has it, done: what to say then, back: how to undo it, n: its message, job }
const limit = () => ({ signal: AbortSignal.timeout(2e4) });   // no answer after 20 seconds counts as a lost one
const byUrl = url => live.cal?.events.find(e => e.url === url), same = (a, b) => a.start === b.start && a.end === b.end;
async function isAt(url, to) {
  const t = Date.parse(to.start), r = await api(`/api/calendar?from=${new Date(t - 864e5).toISOString()}&to=${new Date(t + 2 * 864e5).toISOString()}`, limit());
  return r.events.some(e => e.url === url && same(e, to));
}
function moveEvent(event, to, done, back) {
  let e = byUrl(event.url); if (!e) live.cal.events.push(e = { ...event });   // its day is not on this page any more
  let m = moving.get(e.url); if (!m) moving.set(e.url, m = { real: { start: e.start, end: e.end } });
  toast(done.replace('Moved', 'Moving'), back); Object.assign(m, { to, done, back, n: said }); Object.assign(e, to); m.job ??= save(e, m); draw();
}
// One change at a time per event. If it was moved again meanwhile, it goes on to the last place asked for.
async function save({ url, allDay }, m) {
  let wrong = '';
  for (let to; !wrong && !same(m.real, to = m.to);) try {
    await api('/api/calendar', { ...limit(), method: 'PUT', keepalive: true, body: JSON.stringify({ url, was: m.real, allDay, ...to }) });   // keepalive: also when the owner goes to another app right away
    m.real = to;
  } catch (err) {   // the answer may be lost and the change made, so the calendar is asked
    let there = await isAt(url, to).catch(() => null);
    if (there === false && !err.status) { await new Promise(ok => setTimeout(ok, 3000)); there = await isAt(url, to).catch(() => null); }   // iCloud may still be busy with it
    const what = m.back ? 'Event not moved' : 'Not undone';
    if (there) m.real = to; else if (there === null) wrong = `Could not check if the event was moved. ${err.message}`; else if (m.to === to) wrong = `${what}. ${err.message}`;
  }
  moving.delete(url); Object.assign(byUrl(url) || {}, m.real); draw(); loadCalendar();
  if (wrong) return tell(wrong, url);
  if (said !== m.n) return;   // a newer message is up
  const t = $('#toast').firstChild; if (t && m.back) t.data = m.done; else toast(m.done, m.back);   // only the words change, so a finger on Undo keeps its button
}

const lastDay = e => e.allDay ? plus(e.end, -1) : iso(new Date(new Date(e.end) - 1));
const firstDay = e => e.allDay ? e.start : iso(new Date(e.start));
const eventsOn = d => (live.cal?.events || []).filter(e => firstDay(e) <= d && (lastDay(e) >= d || firstDay(e) === d)).sort((a, b) => b.allDay - a.allDay || a.start.localeCompare(b.start));
const workRow = (a, ticked) => ({ kind: 'canvas', id: a.id, title: a.title, url: a.url, read: a.read, sub: a.course || 'Canvas', courseId: a.courseId, done: ticked[a.id] || (a.done ? 'canvas' : ''), day: a.due ? iso(new Date(a.due)) : '', time: a.due ? new Date(a.due).toTimeString().slice(0, 5) : '' });
// Reminders and Canvas work in one list.
function todo() {
  const t = tasks();
  return [
    ...t.items.map(x => ({ kind: 'task', id: x.id, title: x.title, day: x.due || '', time: x.time || '', done: x.done, sub: !x.done && KINDS[parse(x.repeat)?.kind] || '', note: x.note })),
    ...(live.canvas?.items || []).map(a => workRow(a, t.canvasDone)),
  ].sort((a, b) => (a.day || '9').localeCompare(b.day || '9') || (a.time || '99').localeCompare(b.time || '99'));
}
// Work due before now says so in words. Colour alone is easy to miss.
const lateBy = (day, time) => { const n = Math.round((at(today()) - at(day)) / 864e5); return n > 0 ? `${n} ${n === 1 ? 'day' : 'days'} overdue` : n === 0 && time && time < local(Date.now()).slice(11) ? `Was due ${clock(`${day}T${time}`)}` : ''; };
// "Very long name v2.pdf" keeps its ending on a narrow screen, because that is where files differ.
// A place to break inside a very long word, never closer than four letters to its end
const long4 = t => esc(String(t ?? '').replace(/\p{L}{14,}/gu, w => [...w].map((c, i, a) => i >= 4 && i <= a.length - 4 ? `\u00ad${c}` : c).join('')));
const fileName = t => { const m = String(t).length > 24 && String(t).match(/^(.+)(.{8}\.[a-z0-9]{2,5})$/i); return m ? `<span class="file" title="${esc(t)}"><span>${esc(m[1])}</span><span>${esc(m[2])}</span></span>` : long4(t); };
// In large text, or a very narrow window, hardly anything of the start would show: then the whole name does, over more lines.
const names = () => { for (const f of document.querySelectorAll('.file')) { f.classList.remove('whole'); const a = f.firstElementChild; f.classList.toggle('whole', a.scrollWidth > a.clientWidth && a.clientWidth < 2 * a.offsetHeight); } };
new ResizeObserver(() => requestAnimationFrame(names)).observe($('#main'));
// Canvas work opens inside LifeOS when it has text to read; files and outside links open in a new tab.
const opens = (x, text) => x.read ? `<button data-do="read" data-id="${esc(x.read)}" data-title="${esc(x.title)}" data-url="${esc(x.url)}">${text}</button>` : `<div>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${text}</a>` : text}</div>`;
const tick = x => `<input type="checkbox" class="tick" data-tick="${x.kind}" data-id="${esc(x.id)}" aria-label="Done: ${esc(x.title)}" ${x.done ? 'checked' : ''} ${x.done === 'canvas' || x.locked ? 'disabled' : ''}>`;
const taskText = (x, text) => x.kind === 'task' ? `<button data-do="task" data-id="${esc(x.id)}">${text}</button>` : opens(x, text);
const mine = x => x?.kind === 'task' ? 'hand' : '';   // reminders the owner wrote are typed, as the Diary is in Habits
const taskKey = x => `${x.kind}-${x.id}`, eventKey = (e, d) => `${e.url}-${e.start}-${d}`;   // the same row keeps its name when the page is redrawn, so it can glide
const bold = (text, q) => marks(text, q).map(([t, on]) => on ? `<b>${esc(t)}</b>` : esc(t)).join('');
// The quiet second line. A note comes last, as its first line, and only the note is cut short. lost: what Find found nowhere but in the note, so the words around it show instead.
const under = (sub, note, lost = '', line = lost ? around(note, lost) : firstLine(note)) => line ? `<small>${sub ? `<span>${esc(sub)},</span> ` : ''}<span class="hand">${lost ? bold(line, lost) : esc(line)}</span></small>` : sub ? `<small>${esc(sub)}</small>` : '';
const taskRow = (x, showDay) => {
  const late = !x.done && x.day && lateBy(x.day, x.time), time = x.time ? clock(`${x.day || today()}T${x.time}`) : '', sub = [x.sub, showDay && time].filter(Boolean).join(', ');
  const text = `<span class="${mine(x)}${x.done ? ' done' : ''}">${fileName(x.title)}</span>${under(sub, x.note)}`;
  const date = late || esc(x.mark) || (showDay ? x.day ? (x.day > plus(today(), 300) ? dayYear : dayName)(x.day) : '' : time || (x.done ? '' : x.day ? 'Any time' : 'Pick a day'));
  return `<li class="row" data-key="${esc(taskKey(x))}">${tick(x)}${taskText(x, text)}<time class="${late ? 'late' : ''}">${x.kind === 'task' && !x.done ? whenBtn(x, date) : date}</time></li>`;
};
// The date of a reminder is a button that moves it (when.js), and so is the time of an event. Canvas dates are the teacher's, and stay words.
const whenBtn = (x, text) => `<button class="when" data-do="when" data-id="${esc(x.id || x.url)}" aria-haspopup="dialog" aria-label="${esc(`${text}, move ${x.title}`)}">${text}</button>`;
const dot = e => `<i class="dot" style="--c:${esc(live.cal.calendars.find(c => c.url === e.calendar)?.color)}"></i>`;
const eventText = (e, text) => `<button data-do="event" data-n="${live.cal.events.indexOf(e)}" data-id="${esc(e.url)}">${text}</button>`;
// An event that runs past midnight is on more than one day, and each day shows its own part.
const eventTime = (e, d) => e.allDay || firstDay(e) < d && lastDay(e) > d ? 'All day' : firstDay(e) < d ? `Until ${clock(e.end)}` : clock(e.start);
const canMove = e => !e.repeats && !e.guests && e.end > e.start;   // a slip of the finger must not write to guests, and the calendar takes no event without a length
// Its meeting can be joined from 10 minutes before the start until the end.
const joins = e => e?.link && !e.allDay && Date.parse(e.start) - Date.now() <= 6e5 && Date.parse(e.end) > Date.now() ? away(e.link, `join ${e.url}`, verb(e.link), `${verb(e.link)} ${e.title}`) : '';
const eventRow = (e, d, more = '') => `<li data-key="${esc(eventKey(e, d))}" class="row ${!e.allDay && Date.parse(e.end) <= Date.now() ? 'over' : ''}">${dot(e)}${eventText(e, `${long4(e.title)}${e.location ? `<small>${esc(placeName(e.location))}</small>` : ''}`)}<time>${canMove(e) ? whenBtn(e, eventTime(e, d)) : eventTime(e, d)}</time>${more}</li>`;
// One day in the order it happens: all day, any time, then by the clock. Finished reminders without a time go last.
const dayItems = (d, evs, due) => [...evs.map(e => ({ e, k: e.allDay ? '0' : firstDay(e) < d ? '2' : `2${local(e.start).slice(11)}` })), ...due.map(x => ({ x, k: x.time ? `2${x.time}` : x.done ? '3' : '1' }))].sort((a, b) => a.k.localeCompare(b.k));
const itemRow = (i, d) => i.e ? eventRow(i.e, d) : taskRow(i.x);
const rows = (items, d) => items.map(i => itemRow(i, d)).join('');
const calNote = () => live.calError ? note(live.calError) : live.cal ? '' : '<p class="soft small">Loading your calendar</p>';

// Out of LifeOS, and only when pressed. Keyed, so it fades in when its time comes (glide).
const away = (href, id, text, label = text) => `<a class="btn" data-id="${id}" data-key="${esc(href)}" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(label)}">${esc(text)}</a>`;
// Only the first number is big, or "1 hr 8 min" reads as 18.
const big = m => m < 60 ? `${m}<i>min</i>` : `${Math.floor(m / 60)}<i>hr${m % 60 ? ` ${m % 60} min` : ''}</i>`;
function nextRow({ e, x }) {
  const start = Date.parse(e ? e.start : `${today()}T${x.time}`), end = e && Date.parse(e.end), now = Date.now(), on = start <= now, times = e && `${clock(e.start)} to ${clock(e.end)}`, own = e ? canMove(e) : x.kind === 'task', sub = [own ? '' : times || clock(start), e ? placeName(e.location) : x.sub].filter(Boolean).join(', ');
  const text = `<strong class="${mine(x)}">${esc((e || x).title)}</strong>${under(sub, x?.note)}`;
  return `<li class="next" data-key="${esc(e ? eventKey(e, today()) : taskKey(x))}"><div class="what">${e ? eventText(e, text) : tick(x) + taskText(x, text)}${own ? `<time>${whenBtn(e || x, times || clock(start))}</time>` : ''}${joins(e)}</div><div class="count"><span>${on ? 'Ends in' : e ? 'Starts in' : 'Due in'}</span><b>${big(Math.max(1, Math.ceil(((on ? end : start) - now) / 6e4)))}</b></div>${on ? `<div class="bar" style="--p:${Math.round((now - start) / (end - start) * 100)}%"></div>` : ''}</li>`;
}
// Today as one list. The line is the time now; whatever comes next, or is on already, sits right under it.
function dayList(evs, due, eve) {
  const now = Date.now(), k = `2${local(now).slice(11)}`, items = dayItems(today(), evs, due), on = i => i.e && !i.e.allDay && i.k <= k && Date.parse(i.e.end) > now;
  const after = [...items.filter(on), ...items.filter(i => i.k > k)], next = after.find(i => i.k < '3' && !i.x?.done);
  const later = (live.cal?.events || []).filter(e => !e.allDay && Date.parse(e.start) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const none = `<li class="next"><div class="what"><div><strong>Nothing left today</strong>${later && !(eve && firstDay(later) <= plus(today(), 1)) ? `<small>Next: ${esc(later.title)}, ${inline(dayName(firstDay(later)))} ${clock(later.start)}</small>` : ''}</div></div></li>`;
  return `<ul>${rows(items.filter(i => i.k <= k && !on(i)), today())}<li class="now" data-key="now"><time>${clock(now).replace(/^[\d:]+/, '<b>$&</b>')}</time></li>${next || !live.cal ? '' : none}${after.map(i => i === next ? nextRow(i) : i.e ? eventRow(i.e, today(), joins(i.e)) : itemRow(i, today())).join('')}</ul>`;
}
// Tomorrow in the rows of Plan, at most four. It is called free only when everything that could be on it is loaded.
const knows = d => live.cal?.span[0] <= Date.now() && live.cal.span[1] >= +new Date(`${plus(d, 1)}T00:00:00`);   // the weeks loaded may still be later ones, from Plan
function tomorrow(d, due) {
  const evs = eventsOn(d), items = dayItems(d, evs, due), more = items.length - 4, first = evs.find(e => !e.allDay && firstDay(e) === d), leads = items.find(i => i.x?.time || i.e === first)?.e;
  const failed = (m, text) => m && !unset.has(m) && text, some = items.length > 0;
  const gap = failed(live.calError, 'Your calendar could not be checked') || !live.calError && !knows(d) && 'Loading your calendar' || failed(live.canvasError, `${some ? '' : 'No events or reminders. '}Canvas could not be checked`) || !live.canvas && !live.canvasError && 'Loading from Canvas' || (some ? '' : 'Nothing planned');
  const open = items.filter(i => i.e || !i.x.done), four = new Set([...open, ...items.filter(i => !open.includes(i))].slice(0, 4)), shown = items.filter(i => four.has(i));   // work that is done never pushes out what is still to come
  return `<section class="card tomorrow" data-key="tomorrow"><div><h2>Tomorrow</h2>${first && shown[0].e !== first ? `<span class="soft small">${leads ? 'First' : 'First event'} at ${clock(first.start)}</span>` : ''}</div>${items.length ? `<ul>${rows(shown, d)}</ul>` : ''}${gap ? `<p class="soft${items.length ? ' small' : ''}">${gap}</p>` : ''}${more > 0 ? `<button data-do="onPlan" data-id="onPlan" data-d="${d}" aria-label="${more} more tomorrow, on Plan">${more} more</button>` : ''}</section>`;
}
// A block with one number. Without a number it is only a name and a line.
const stat = (href, name, line, n, unit, made, part) => n === undefined ? `<a class="stat quiet" href="${href}">${name}<small class="soft">${esc(line)}</small></a>`
  : `<a class="stat" style="--m:url(/habits/${made}.webp)" href="${href}">${name}<div class="line"><div class="n"><strong>${n}</strong><small>${unit}</small></div>${part === undefined ? '' : `<div class="bar" style="--p:${Math.min(100, Math.round(part * 100))}%"></div>`}<small>${esc(line)}</small></div></a>`;
function foodTile() {
  const s = read('food'), d = s?.days?.[today()], g = s?.goals;
  if (!g) return stat('/food/', 'Food', 'Open to set your targets');
  const sum = k => (d?.entries || []).reduce((n, x) => n + (x[k] || 0) * (x.grams || 100) / 100, 0);   // same sum as calculateDayTotals in the food app
  const target = (Number(g.baseCalories) || 2000) + Math.round((Number(d?.burned) || 0) * (typeof g.workoutRollover === 'number' ? g.workoutRollover : 1)), left = target - Math.round(sum('cal'));
  return stat('/food/', 'Food', `${Math.round(sum('protein'))} of ${g.protein} g protein`, Math.abs(left).toLocaleString(), `kcal ${left < 0 ? 'over' : 'left'}`, 'timber', g.protein > 0 ? sum('protein') / g.protein : undefined);
}
function habitsTile() {
  const s = habits();
  if (!s) return stat('/habits/', 'Habits', 'Open to start');
  const t = today(), n = tasksFor(t).length, done = doneCount(s.days[t], t), st = status(s, t);
  const line = s.broke ? 'A day was missed. Open to settle it' : st.phase === 'before' ? `${st.until} ${st.until === 1 ? 'day' : 'days'} until day one` : st.phase === 'settle' ? 'An earlier day is still open' : st.phase === 'held' ? 'On hold today' : `${st.count} ${st.count === 1 ? 'day' : 'days'} in a row`;
  return stat('/habits/', 'Habits', line, done, `of ${n} today`, 'knurl', done / n);
}
// Today's goals, in the names and order of Habits. Each row carries its day, so a tick after midnight cannot land on the wrong one.
function goals() {
  const s = habits(), t = today(); if (!s || !canTick(s, t)) return '';
  const row = k => { const D = s.days[t], on = !!D?.done[k], litres = k === 'water' && !on && D?.water / 2; return `<li class="row" data-key="goal-${k}"><input type="checkbox" class="tick" id="goal-${k}" data-tick="goal" data-id="${k}" data-d="${t}" ${on ? 'checked' : ''}><label for="goal-${k}"><span class="${on ? 'done' : ''}">${esc(TASK[k](t)[0])}</span>${litres ? `<small>${litres} L so far</small>` : ''}</label></li>`; };
  return `<section class="card"><h2>Today’s goals</h2><ul class="goals">${tasksFor(t).map(row).join('')}</ul></section>`;
}
// The last seven days, one column each: reminders done on top, the goals met, and the food under them. Under the days stand the sums of the week, or the day that was tapped. The arrows and a swipe go to the weeks before.
let seenDay = '', ago = 0, agoOn = '', oldest = 0;   // ago: how many weeks back, chosen on the day agoOn. oldest: the first week with anything logged
const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`, ofGoals = g => g.held ? 'on hold' : g.done ? `${g.done} of ${many(g.of, 'goal')}` : '';
const weekName = n => {
  if (!n) return 'Last seven days';
  const z = at(plus(today(), -7 * n)), a = at(plus(iso(z), -6)), far = n > 50, say = (d, month, year) => d.toLocaleDateString([], { day: 'numeric', month, year }), end = say(z, 'short', far ? 'numeric' : undefined);   // the year only where two could be meant
  if (a.getMonth() !== z.getMonth() || !/^\d/.test(end)) return `${say(a, 'short')} to ${end}`;   // "Jan 6 to Jan 12" where the month comes first
  return `${a.getDate()} to ${far ? end : say(z, 'long')}`;
};
// The longest names of the weeks there are, for their room. Two years hold every name there is.
let longFor = '', longest = []; const longNames = () => { const k = `${today()} ${oldest}`; if (longFor !== k) { longFor = k; longest = Array.from({ length: Math.min(oldest, 104) + 1 }, (_, i) => weekName(i)).sort((a, b) => b.length - a.length).slice(0, 4); } return longest; };
// Done copies of repeating reminders go after 90 days, which is where the thirteenth week ends. Before that nothing is said about reminders, rather than too few.
const weekData = () => { const s = habits(), t = today(); return { s, today: t, goals: d => ({ done: doneCount(s?.days[d], d), of: tasksFor(d).length, held: !!s?.days[d]?.hold }), food: read('food'), tasks: tasks().items.filter(x => x.done >= plus(t, -KEEP)) }; };
const weekAt = (n, from) => lookBack(Array.from({ length: 14 }, (_, i) => plus(from.today, i - 13 - 7 * n)), from);
function daysOf({ days }, { s, today: t }) {
  return `<div class="cols">${days.map(({ d, goals: g, food, fed, done }) => `<button data-do="look" data-id="${d}" aria-pressed="${d === seenDay}" class="${d === t ? 'now' : ''}"><small aria-hidden="true">${at(d).toLocaleDateString([], { weekday: 'narrow' })}</small><span aria-hidden="true">${at(d).getDate()}</span><span class="said">${[long(d), ofGoals(g), fed !== null && (fed ? 'within calories' : 'over calories'), done.length && `${many(done.length, 'reminder')} done`].filter(Boolean).join(', ')}${s?.days[d]?.note ? ', diary written' : g.held || g.done || food || done.length ? '' : ', nothing logged'}</span><i class="did" style="--n:${Math.min(4, done.length)}"></i><i class="met ${g.held ? 'held' : g.done ? '' : 'none'}" style="--n:${g.done};--of:${g.of}"></i><i class="fed ${fed ? 'on' : fed === false ? 'off' : ''}"></i></button>`).join('')}</div>`;
}
function week() {
  const from = weekData(), { s, today: t } = from, first = firstDays(from), start = Object.values(first).filter(Boolean).sort()[0]; if (!start || start === t) return '';   // today alone is nothing to look back on
  if (agoOn !== t) { if (ago) seenDay = ''; ago = 0; agoOn = t; }   // a new day
  oldest = Math.floor(Math.round((at(t) - at(start)) / 864e5) / 7); ago = Math.min(ago, oldest);
  const all = weekAt(ago, from), { days, now, before } = all;
  const fig = (k, name, n, unit, was) => `<div><dt><i class="${k}"></i>${name}</dt><dd><b>${n}</b> ${unit}</dd>${was ? `<dd class="soft">${was} the week before</dd>` : ''}</div>`;
  const share = (k, name, a, b) => a?.of ? fig(k, name, a.n, `of ${many(a.of, 'day')}`, b.of && `${b.n} of ${b.of}`) : '';
  const x = days.find(x => x.d === seenDay);
  const sums = (g, f, d) => share('met', 'All goals', ...g) + share('fed', 'Within kcal', ...f) + (d[0] ? fig('did', 'Reminders', d[0], 'done', d[1]) : ''), full = { n: 7, of: 7 }, most = k => first[k] ? [full, full] : [];
  const turn = (to, name, label, on) => icon(name, `data-do="week" data-id="${to}" aria-label="${label}" aria-describedby="week" aria-disabled="${!on}"`);
  const said = sums([now.goals, before.goals], [now.food, before.food], [now.done, before.done]);
  // .room is unseen: the longest name and sums there can be keep their place, so nothing below moves from week to week.
  return `<section class="card week" data-key="weeks"><div class="head"><div class="name"><h2 id="week">${weekName(ago)}</h2>${longNames().map(n => `<h2 class="room" aria-hidden="true">${n}</h2>`).join('')}</div><div class="turns">${turn(1, 'back', 'Week before', ago < oldest)}${turn(-1, 'on', 'Week after', ago)}</div></div><div class="pane"><div class="reel">${daysOf(all, from)}</div></div><div class="sums">${x ? dayWas(x, s) : said ? `<dl data-key="week">${said}</dl>` : '<p class="soft small" data-key="week">Nothing to count in these days.</p>'}${oldest ? `<dl class="room" aria-hidden="true">${sums(most('goals'), most('food'), first.done ? [99, 99] : [])}</dl>` : ''}</div></section>`;
}
// One day in words. Habits and Food cannot open a day from outside, so only the diary, which lists its days, is a link.
function dayWas({ d, goals: g, food: f, done }, s) {
  const D = s?.days[d], left = tasksFor(d).filter(k => !D?.done[k]).map(k => TASK[k](d)[0]), n = v => v.toLocaleString(), litres = ml => Math.round(ml / 100) / 10, line = (k, text) => text ? `<li><i class="${k}"></i><span>${text}</span></li>` : '';
  const goals = g.held ? 'On hold' : !g.done ? '' : left.length ? `${ofGoals(g)}${d === today() ? ' so far' : `. Not ticked: ${esc(left.join(', '))}`}` : `All ${g.of} goals met`;
  const names = done.slice(0, 3).map(x => esc(x.title)).join(', '), more = done.length - 3;
  const lines = line('met', goals) + line('fed', f && `${n(f.cal)} of ${n(f.of)} kcal, ${n(f.protein)} of ${n(f.proteinOf)} g protein${f.water ? `, ${litres(f.water)} of ${litres(f.waterOf)} L water` : ''}`) + line('did', names && `Done: <span class="hand">${names}</span>${more > 0 ? ` and ${more} more` : ''}`);
  return `<div class="was" data-key="week-${d}"><h3>${dayName(d)}</h3>${lines ? `<ul>${lines}</ul>` : D?.note ? '' : '<p class="soft">Nothing logged.</p>'}${D?.note ? `<a href="/habits/#diary" data-id="diary"><u>Diary</u> <span class="hand">${esc(String(D.note).slice(0, 200))}</span></a>` : ''}</div>`;
}
// The year and the body, from Habits. Hidden on phones (style.css).
function progress() {
  const s = habits() || use(fresh()), t = today(), { all, n, full } = yearOf(s, t), b = bodyAt(s, t);
  return `<section class="progress" aria-label="Progress"><a class="stat" href="/habits/#year">Day of the year<div class="n"><strong>${n + 1}</strong><small>of ${all.length} days, ${full} with every goal met</small></div>${yearGrid(s, t)}</a>
    <a class="stat gym" href="/habits/#body">Training<div>${figure(s, b, t, 't')}<div class="figs">${bodyFigs(s, b)}</div></div></a></section>`;
}

const ICON = { back: 'm12.500 4-6 6 6 6', on: 'm7.500 4 6 6-6 6', add: 'M10 3.500v13M3.500 10h13', find: 'M8.500 3a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM12.500 12.500 17 17' };
const icon = (name, attrs, cls = '') => `<button class="icon ${cls}" ${attrs}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${ICON[name]}"/></svg></button>`;
const FIND = icon('find', 'data-do="find" aria-haspopup="dialog" aria-label="Find"');
const ADD = `<button class="wide" data-do="task">Add reminder</button><button class="go wide" data-do="event">Add event</button><span class="adds"><span class="choices" inert><button data-do="event">Event</button><button data-do="task">Reminder</button></span>${icon('add', 'data-do="add" aria-expanded="false" aria-label="Add event or reminder"', 'go add')}</span>`;
// What is dated after the days on Plan. A long list shows its first rows, and the rest once opened, until the owner leaves Plan.
let allLater = false;
const laterBox = xs => { const n = xs.length > 6 ? 5 : 6, more = xs.slice(n), list = xs => `<ul>${xs.map(x => taskRow(x, true)).join('')}</ul>`; return xs.length ? `<section class="card later"><h2>Later</h2><div>${list(xs.slice(0, n))}${more.length ? `<details ${allLater ? 'open' : ''}><summary data-do="more">${more.length} more</summary>${list(more)}</details>` : ''}</div></section>` : ''; };
const range = d => `${at(d).toLocaleDateString([], { day: 'numeric', month: 'short' })} to ${at(plus(d, SPAN - 1)).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
const late = xs => xs.length ? `<section class="late-box folder red"><div class="lid"><h2 class="tab">Overdue</h2>${xs.filter(x => x.kind === 'task').length > 1 ? '<button data-do="allToday">Move all to today</button>' : ''}</div><ul class="entries">${xs.map(x => taskRow(x, true)).join('')}</ul></section>` : '';
// The two weeks as one slider: a stack of blocks per day for its events and the work not done, at most four. Add stands beside the day it will use.
const stripOf = days => `<div class="strip"><div><p aria-hidden="true"></p><div class="track" data-id="strip" tabindex="0" role="slider" aria-label="Day" aria-valuemin="1" aria-valuemax="${days.length}" aria-valuenow="0">${days.map(({ d, evs, due }) => {
  const n = evs.length + due.filter(x => !x.done).length, what = n ? `, ${n} ${n === 1 ? 'thing' : 'things'}` : due.length ? ', all done' : live.cal ? ', nothing planned' : '';   // without the calendar nobody knows
  return `<span data-d="${d}" data-words="${dayName(d)}${what}" data-full="${d === today() ? 'Today, ' : ''}${long(d)}${what}" class="${d === today() ? 'now' : ''}"><small>${at(d).toLocaleDateString([], { weekday: 'narrow' })}</small>${at(d).getDate()}<i style="--n:${Math.min(4, n)}"></i></span>`;
}).join('')}<b class="mark"></b></div></div><div class="new">${ADD}</div></div>`;
const VIEWS = {
  today() {
    const t = today(), all = todo(), overdue = all.filter(x => !x.done && x.day && x.day < t), due = all.filter(x => x.day === t && (!x.done || x.done === t || x.done === 'canvas') || x.day && x.day < t && x.done === t), next = plus(t, 1), evs = eventsOn(t), eve = evening(evs, due, t, Date.now()) && (knows(t) && (live.canvas || live.canvasError) || new Date().getHours() > 17), soon = all.filter(x => !x.done && x.day > (eve ? next : t) && x.day <= plus(t, 7));   // before 6 pm only once it is known that nothing is left
    return `<div class="top"><h1 class="date">${at(t).toLocaleDateString([], { weekday: 'long' })}<small>${at(t).toLocaleDateString([], { day: 'numeric', month: 'long' })}${live.weather?.sky ? `<span class="brief">, ${live.weather.temp}°, ${esc(live.weather.text.toLowerCase())}</span>` : ''}</small></h1><div>${FIND}${ADD}</div></div>
    <div class="two day-first split">${late(overdue)}<div class="days"><section class="card" aria-label="Today">${calNote()}${dayList(evs, due, eve)}</section>${eve ? tomorrow(next, all.filter(x => x.day === next)) : ''}${goals()}${week()}${progress()}${soon.length ? `<section class="card"><h2>Next 7 days</h2><ul>${soon.map(x => taskRow(x, true)).join('')}</ul></section>` : ''}</div>
    <div>${weatherTile()}<div class="pairs">${foodTile()}${habitsTile()}</div></div></div>`;
  },
  plan() {
    const all = todo(), days = Array.from({ length: SPAN }, (_, i) => { const d = plus(planFrom, i); return { d, evs: eventsOn(d), due: all.filter(x => x.day === d) }; }), overdue = all.filter(x => !x.done && x.day && x.day < today()), undated = all.filter(x => !x.day), later = all.filter(x => !x.done && x.day >= today() && x.day > days.at(-1).d);
    return `<div class="top"><h1>Plan<small>${range(planFrom)}</small></h1><div>${FIND}${planFrom === today() ? '' : '<button data-do="shift" data-n="0">Today</button>'}${icon('back', `data-do="shift" data-n="-${SPAN}" aria-label="Two weeks earlier"`)}${icon('on', `data-do="shift" data-n="${SPAN}" aria-label="Two weeks later"`)}</div></div>
    <div class="plan">${stripOf(days)}
    ${calNote()}${live.canvasError && live.canvasError !== live.calError ? note(live.canvasError) : ''}
    <div class="two split">${late(overdue)}
    <section class="days card">${days.map(({ d, evs, due }) => { if (!evs.length && !due.length && d !== today()) return ''; return `<div data-key="day-${d}" class="day ${d === today() ? 'now' : ''}"><h3>${dayName(d)}</h3>${evs.length + due.length ? `<ul>${rows(dayItems(d, evs, due), d)}</ul>` : '<p class="soft">Nothing on today.</p>'}</div>`; }).join('') || '<p class="soft">Nothing in these two weeks.</p>'}</section>
    <div>${laterBox(later)}<section class="card undated"><h2>No date</h2>${undated.length ? `<ul>${undated.map(x => taskRow(x)).join('')}</ul>` : '<p class="soft">Reminders without a date appear here.</p>'}</section></div></div></div>`;
  },
  canvas() {
    const id = courseId(), C = live.canvas, wait = '<p class="soft">Loading from Canvas</p>', off = '<p class="soft">Canvas did not share this. Your teacher may have turned it off.</p>';
    if (id) {
      const c = live.course, name = C?.courses.find(x => x.id === id)?.name || 'Course', n = C?.courses.findIndex(x => x.id === id) ?? -1, turn = (by, icn, label) => icon(icn, `data-do="course" data-id="${by}" aria-label="${label}" aria-describedby="course" aria-disabled="${n < 0 || !C.courses[n + by]}"`);
      // locked: until the to-do list is there, its name for this work is not known, and a tick could be lost
      const ticked = tasks().canvasDone, { open, done } = courseWork((c?.assignments || []).map(a => { const mark = markOf(a); return { ...workRow(a, ticked), done: ticked[a.id] || (mark ? 'canvas' : ''), mark, locked: !C }; }), c ? todo().filter(x => x.courseId === id) : []);
      const list = xs => `<ul>${xs.map(x => taskRow({ ...x, sub: !x.day ? 'No due date' : x.done ? `Due ${inline(dayName(x.day))}` : '', mark: x.done && (x.mark || (x.done === 'canvas' ? 'Done' : 'Marked done')) }, true)).join('')}</ul>`, rest = done.slice(5);
      return `<div class="top of"><div><button data-do="courses">Back to Canvas</button><span>${turn(-1, 'back', 'Course before')}${turn(1, 'on', 'Next course')}</span></div><h1 id="course">${esc(name)}</h1></div>${live.courseError ? note(live.courseError) : ''}${!C && live.canvasError && live.canvasError !== live.courseError ? note(live.canvasError) : ''}
      <div class="two tight"><div><section class="card"><h2>To do</h2><div>${!c ? live.courseError ? '' : wait : `${open.length ? list(open) : ''}${!c.assignments ? open.length + done.length ? off.replace('this', 'the full list') : off : ''}${!C ? live.canvasError ? '' : wait : !c.assignments || open.length ? '' : `<p class="soft">${done.length ? 'Nothing left to do.' : 'No assignments yet.'}</p>`}`}</div></section>
      ${done.length ? `<section class="card"><h2>Done</h2><div>${list(done.slice(0, 5))}${rest.length ? `<details data-n="done"><summary data-id="done">${rest.length} more</summary>${list(rest)}</details>` : ''}</div></section>` : ''}</div>
      <section class="card"><h2>Modules</h2><div>${!c ? live.courseError ? '' : wait : !c.modules ? off : c.modules.length ? c.modules.map((m, i) => `<details data-n="${i}"><summary data-id="module-${i}">${esc(m.name)}</summary>${!m.items ? '<p class="soft">Nothing to show in this module.</p>' : `<ul>${m.items.map(x => x.heading ? `<li><h3>${esc(x.title)}</h3></li>` : `<li class="row plain">${opens(x, fileName(x.title))}</li>`).join('')}</ul>`}</details>`).join('') : '<p class="soft">This course has no modules.</p>'}</div></section></div>`;
    }
    const open = todo().filter(x => x.kind === 'canvas' && !x.done), soonest = c => { const x = open.find(x => x.courseId === c.id), late = x && lateBy(x.day, x.time); return x ? `${long4(x.title)}, ${late ? `<span class="late">${late.replace(/^W/, 'w')}</span>` : inline(dayName(x.day))}` : 'Nothing due soon'; };
    return `<div class="top"><h1>Canvas</h1><div>${FIND}</div></div>${live.canvasError ? note(live.canvasError) : ''}${!C ? live.canvasError ? '' : wait : `
    <div class="two tight"><section class="card"><h2>To do</h2><div>${open.length ? `<ul>${open.map(x => taskRow(x, true)).join('')}</ul>` : '<p class="soft">Nothing left to do.</p>'}</div></section>
    <div><section class="card"><h2>Courses</h2><div>${C.courses.length ? `<ul>${C.courses.map(c => `<li class="row plain"><div><a href="#canvas-${esc(c.id)}" data-id="course-${esc(c.id)}"><span>${esc(c.name)}</span><small>${soonest(c)}</small></a></div><time>${esc([c.grade, c.score != null ? `${c.score}%` : ''].filter(Boolean).join(', '))}</time></li>`).join('')}</ul>` : '<p class="soft">No active courses.</p>'}</div></section>
    <section class="card"><h2>Announcements</h2><div>${!C.announcements ? off : C.announcements.length ? `<ul>${C.announcements.map(a => `<li class="row plain">${opens(a, `<span>${esc(a.title)}</span><small>${esc(a.course)}</small>`)}<time>${a.posted ? esc(dayName(iso(new Date(a.posted)))) : ''}</time></li>`).join('')}</ul>` : '<p class="soft">None in the last two weeks.</p>'}</div></section></div></div>`}`;
  },
  // Not in the menus since the Diary in Habits took over. Still opens at /#journal, so older entries can be read.
  journal() {
    const all = read(journalKey(writing)) || {}, past = Object.keys(all).filter(d => all[d] && d !== writing).sort().reverse();
    return `<div class="top"><h1>Journal<small>${long(writing)}</small></h1><div>${icon('back', `data-do="write" data-d="${plus(writing, -1)}" aria-label="Day before"`)}${icon('on', `data-do="write" data-d="${plus(writing, 1)}" aria-label="Day after" ${writing >= today() ? 'disabled' : ''}`)}</div></div>
    <div class="two"><div><textarea class="write" id="entry" aria-label="Journal for ${long(writing)}" placeholder="${writing === today() ? 'How was today?' : 'How was this day?'} Saves as you type">${esc(all[writing])}</textarea></div>
    <section class="past"><h2>${writing.slice(0, 4)}</h2><div class="card">${past.length ? `<ul>${past.map(d => `<li><button data-do="write" data-d="${d}">${long(d)}<span class="${/^[“"‘'«]/.test(all[d]) ? 'quote' : ''}">${esc(all[d].slice(0, 160))}</span></button></li>`).join('')}</ul>` : '<p class="soft">Earlier entries appear here.</p>'}</div></section></div>`;
  },
};
const tab = () => { const t = courseId() ? 'canvas' : location.hash.slice(1); return VIEWS[t] ? t : 'today'; };
/* Movement. A redraw replaces every element, so each keyed one starts from where it was before and glides to its new place. */
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const keyed = () => new Map([...document.querySelectorAll('#main :is([data-key],section,.pairs a,a.body):not(.ghost)')].map(el => [el.dataset.key || el.getAttribute('aria-label') || el.getAttribute('href') || el.querySelector('h2')?.textContent || 'days', { el, r: el.getBoundingClientRect() }]));
function glide(was) {
  const now = keyed(), shift = new Map();   // how far each one moved; null is new, and what is inside it arrives with it
  const old = [...was].find(([, x]) => x.el.matches('.next')), left = old && now.get(old[0])?.el, ended = old && (!left || left.matches('.over') || left.querySelector('.tick:checked') || old[1].el.querySelector('.when.fresh'));
  for (const [k, { el, r }] of now) {
    let up = shift.get(el.parentElement.closest('section,[data-key]')), before = was.get(k)?.r;
    if (up === null) { shift.set(el, null); continue; }
    up ??= 0;
    // A row just ticked or moved, or the event that just ended, would slide through other text: it fades in at its new place.
    if (el.matches('li') && was.get(k)?.el.querySelector('.fresh') || ended && el === left) { shift.set(el, up); el.animate({ opacity: [0, 1] }, { duration: 200, delay: 140, fill: 'backwards' }); continue; }
    if (!before || Math.abs(before.x - r.x) > 30) { shift.set(el, before ? up : null); el.animate({ opacity: [0, 1] }, 200); continue; }   // more than 30px is another column
    const y = before.y - r.y; shift.set(el, y);
    // What was next has ended: this one waits for it to fold into the line, then opens out of its own row.
    if (ended && el.matches('.next')) el.animate({ opacity: [0, 1], transform: [`translateY(${y - up}px)`, 'none'], clipPath: [`inset(0 0 ${Math.max(0, r.height - before.height)}px)`, 'inset(0)'] }, { duration: 380, delay: 140, easing: EASE, fill: 'backwards' });
    else if (Math.abs(y - up) > 1) el.animate({ transform: [`translateY(${y - up}px)`, 'none'] }, { duration: 300, easing: EASE });
  }
  if (ended) {
    const { el, r } = old[1]; el.classList.add('ghost'); el.inert = true; el.setAttribute('aria-hidden', 'true');
    el.querySelectorAll('[data-id],[data-do]').forEach(x => { delete x.dataset.id; delete x.dataset.do; });
    Object.assign(el.style, { position: 'fixed', margin: 0, left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
    $('#main').prepend(el); el.animate({ opacity: [1, 0], clipPath: ['inset(0)', 'inset(0 0 100%)'] }, { duration: 260, easing: EASE, fill: 'forwards' }).finished.then(() => el.remove(), () => {});
  }
}
/* On a phone the plus opens into its two choices in place. The class on #main is the only state: a redraw keeps it, and new elements start open without moving. */
const isAdding = () => $('#main').classList.contains('adding');
function adding(on) {
  $('#main').classList.toggle('adding', on);
  for (let el = $('.adds'); el && el !== document.body; el = el.parentElement) for (const x of el.parentElement.children) if (x !== el && !x.matches('dialog,script,#toast,.ghost')) x.inert = on;   // all but the plus, wherever it stands
  const b = $('.add'); if (!b) return;
  $('.choices').inert = !on; b.setAttribute('aria-expanded', on); b.setAttribute('aria-label', on ? 'Close' : 'Add event or reminder');
}
const setAdding = on => { adding(on); $(on ? '.choices button' : '.add')?.focus({ preventScroll: true }); };
// Finds a control of the page again after a redraw. A ticked row that left the list hands over to the next one.
function twin(a) {
  if (!a?.closest?.('main') || !(a.dataset.id || a.dataset.do)) return () => {};
  const seen = ':not(details:not([open])>ul *)';   // a row that is folded away cannot take the focus
  const s = `#main ${a.closest('.choices') ? '.choices ' : ''}${a.localName}${a.dataset.id ? `[data-id="${CSS.escape(a.dataset.id)}"]` : ''}${a.dataset.do ? `[data-do="${a.dataset.do}"]` : ''}${a.matches('.tick') ? ':enabled' : ''}${seen}`, nth = [...document.querySelectorAll(s)].indexOf(a);   // an event of several days has a row on each
  const ticks = [...(a.closest('.tomorrow') || $('#main')).querySelectorAll('.tick:enabled')], n = ticks.indexOf(a.dataset.do === 'more' ? [...document.querySelectorAll('.later .tick')][4] : a), near = n < 0 ? [] : [...ticks.slice(n + 1), ...ticks.slice(0, n).reverse()].map(x => `#main .tick[data-id="${CSS.escape(x.dataset.id)}"]:enabled${seen}`);
  return () => document.querySelectorAll(s)[nth] || $(s) || near.map($).find(Boolean) || (n < 0 && a.dataset.do !== 'onPlan' ? undefined : $('#main'));
}
let drawT, owed;
function draw(move) {
  if (!move && finding()) { drawT = clearTimeout(drawT); owed = true; return refind(); }   // the page behind waits, so typing never does
  if (!move && document.activeElement?.id === 'entry') return;   // never redraw under someone typing; see lifeos:synced
  if (move) { allLater = false; seenDay = ''; ago = 0; slide.stop(); swipe.stop(); hold.cancel(); when.close(); picker.fresh(); } else if (swipe.live.size || hold.held() || picker.held || slide.held) { drawT = clearTimeout(drawT); owed = true; return; }   // a finger is on a row, a date, the strip or the week: free() draws once it is let go
  drawT = clearTimeout(drawT); owed = false;
  const t = tab(), was = !move && !calm() && !document.hidden && keyed();
  document.querySelectorAll('#los a,#side a').forEach(a => a.getAttribute('href') === (t === 'today' ? '/' : `/#${t}`) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.title = `${t[0].toUpperCase()}${t.slice(1)}, LifeOS`;
  const back = twin(document.activeElement), eve = () => `${!!$('.tomorrow')} ${document.querySelectorAll('#main .btn').length}`, had = $('#main .days') ? eve() : null;
  const unfolded = move ? [] : [...document.querySelectorAll('#main details[open]')].map(d => d.dataset.n);
  $('#main').innerHTML = VIEWS[t]();
  if (isAdding()) adding(true);
  unfolded.forEach(n => { const d = $(`#main details[data-n="${n}"]`); if (d) d.open = true; });
  if (!move && had !== null && had !== eve() && !dlg.open) still();   // Tomorrow or Join came or went while the page was open: what is under it has moved
  if (move) scrollTo(0, 0);
  names(); picker.placed(); if (was?.size) glide(was);
  if (move) { $('#main').focus({ preventScroll: true }); if (!calm()) $('#main').animate({ opacity: [0, 1] }, { duration: 180, easing: 'ease-out' }); } else back()?.focus({ preventScroll: true });
}

/* Dialogs */
const dlg = $('#dialog');
let from, home, trip;   // from() finds the row the pop-up opened from, home() the control that had the focus, both also after a redraw. trip is the pop-up's own movement
const rowOf = b => {
  const li = b?.closest('#main li'), all = () => [...document.querySelectorAll(li.dataset.key ? `#main [data-key="${CSS.escape(li.dataset.key)}"]:not(.ghost)` : `#main li:has(>[data-id="${CSS.escape(b.dataset.id)}"])`)], n = li && all().indexOf(li);
  return () => li && all()[n];
};
const onRow = () => { const row = calm() ? null : from?.(), { offsetTop: y, height } = visualViewport; return row && slice(rest(row), rest(dlg), Math.max(y, ...['#los', '.strip'].map(s => $(s)?.getBoundingClientRect().bottom || 0)), y + height); };   // what an iPhone's keyboard covers is out of sight
// A pop-up keeps to the part of the screen that is seen, so Save stands above an iPhone's keyboard. Not when zoomed by hand, or while it closes.
const fitDialog = () => {
  const { offsetTop: y, height, scale } = visualViewport, at = scale > 1.01 ? [] : [`${y}px`, `calc(100% - ${y + height}px)`, `${height}px`];
  ['--from', '--to', '--seen'].forEach((k, i) => dlg.style.setProperty(k, at[i] ?? ''));
  // The main button stays in view, unless it would leave no room for a field.
  const act = dlg.querySelector('.act'); if (!act) return;
  const go = act.firstElementChild.offsetHeight, field = dlg.querySelector('input:not([type=checkbox])')?.offsetHeight || 0, keep = go + parseFloat(getComputedStyle(dlg).paddingBottom) + 8, low = keep + field + 8 > dlg.clientHeight;
  dlg.style.setProperty('--tuck', low ? '-99em' : `${go - act.offsetHeight}px`); dlg.style.setProperty('--keep', low ? '8px' : `${keep}px`);
};
const reveal = el => { if (el.matches('.act>:not(:first-child)')) dlg.scrollTop = dlg.scrollHeight; else if (dlg.contains(el) && el !== dlg) el.scrollIntoView({ block: 'nearest' }); };
for (const type of ['resize', 'scroll']) visualViewport.addEventListener(type, () => { if (!dlg.open) return; fitDialog(); if (type === 'resize') reveal(document.activeElement); });
dlg.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) reveal(e.target); });   // not a button being pressed: it would move away under the finger
const bare = () => dlg.querySelectorAll('[type=date],[type=time],[type=datetime-local]').forEach(i => i.classList.toggle('none', !i.value && !i.validity.badInput));   // for Safari (style.css). Half filled in, it stays to be seen
for (const type of ['input', 'focusout']) dlg.addEventListener(type, bare);
// b is the button in the row, or one in the pop-up itself: the next one then takes its place, and still goes back to the same row. Without one, or with the row out of sight, the movement in style.css is all there is.
const show = (html, b) => {
  const a = document.activeElement, within = dlg.contains(b); if (!within) { from = rowOf(b); home = twin(b?.closest('.choices') ? $('.add') : b || (when.contains(a) ? dateOf() : a)); } trip?.cancel(); dlg.innerHTML = html; bare(); dlg.showModal(); names();
  if (within) dlg.getAnimations().forEach(a => a.finish());   // or it keeps the layout of the one before for a moment, and is measured in it
  fitDialog(); dlg.scrollTop = 0;   // focus may have scrolled it down to a button
  const s = within ? null : onRow(); trip = s && dlg.animate({ transform: [s.transform, 'none'], clipPath: [s.clipPath, 'inset(0px)'], opacity: [1, 1] }, { duration: 260, easing: EASE, fill: 'forwards' });   // held, so closing always starts from what is on the screen
};
dlg.addEventListener('close', () => {
  if (dlg.open) return;   // closed and opened again at once
  // The browser cannot give the focus back to what a redraw replaced. It is then still in the closing pop-up, or nowhere. Safari does not focus a tapped button, so there it may be on the whole page.
  const a = document.activeElement; if (!a || a.matches('body,#main') || a.closest('dialog')) (from?.()?.querySelector('button:not(.when)') || home() || $('#main')).focus({ preventScroll: true });
  const s = onRow(); if (!s && !trip) return;
  const { transform, clipPath, opacity } = getComputedStyle(dlg), now = { transform, clipPath: clipPath === 'none' ? 'inset(0px)' : clipPath, opacity };   // read before cancel
  trip?.cancel(); trip = dlg.animate(s ? [now, { opacity, offset: .9 }, { ...s, opacity: 0 }] : [now, { ...now, transform: `${new DOMMatrix(transform).translate(0, 10)}`, opacity: 0 }], { duration: 160, easing: s ? EASE : 'ease-in', fill: 'forwards' });   // on the row it fades last; without one it fades where it is
});
// What went wrong, in the pop-up that asked for it: behind it a toast is neither seen nor read out.
const fail = m => { const says = dlg.open && dlg.querySelector('.err'); if (!says) return toast(m); says.textContent = m; reveal(says); };
const local = v => { const d = new Date(v); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const looking = () => picker.day || today();   // on Plan, something new starts on the day the strip names
function taskDialog(id, b, text = '') {
  const x = tasks().items.find(x => x.id === id) || { title: text, due: looking() < today() ? today() : looking() };
  show(`<h2 id="dialog-title">${id ? 'Edit reminder' : 'New reminder'}</h2><form data-form="task" data-id="${esc(id)}"><label>What<input class="hand" name="title" required maxlength="300" value="${esc(x.title)}"${id ? '' : ' placeholder="Call mum tomorrow 5pm"'}></label>${id ? '' : '<div class="reads"><p hidden><b></b><span><b class="hand"></b></span></p><button type="button" hidden>Keep the words</button><p class="said" role="status"></p></div>'}<div class="pair"><label>Date<input type="date" name="due" value="${esc(x.due)}"></label><label>Time<input type="time" name="time" value="${esc(x.time)}"></label></div>${x.done ? '' : '<div class="again"><label>Repeat<select name="repeat" aria-describedby="after"></select></label><p class="soft small" id="after"></p></div>'}<label>Note<textarea class="hand" name="note" rows="1">${esc(x.note)}</textarea></label><p class="links" hidden></p>${x.done ? `<label class="line"><input type="checkbox" name="done" value="${esc(x.done)}" checked>Done ${esc(inline(dayYear(x.done)))}</label>` : ''}<p class="err" role="alert"></p><div class="act"><button class="go">Save reminder</button>${id ? '<button type="button" data-do="drop">Delete</button>' : ''}<button type="button" data-do="close">Cancel</button></div></form>`, b);
  const form = dlg.querySelector('form'), fill = !x.done && again(form, x.repeat); form.shown = x; if (!id) reads(form, x.due, fill); noted(form);
  if (text) form.elements.title.setSelectionRange(text.length, text.length);
}
// The web addresses in the note stand under it as links, because text in a field cannot be pressed.
function noted({ elements: { note } }) {
  const box = note.parentElement.nextElementSibling; let was = '';
  const look = () => { const html = links(note.value).map(l => `<a href="${esc(l.href)}" title="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.host)}</a>`).join(''); if (html !== was) box.innerHTML = was = html; box.hidden = !html; };
  note.addEventListener('input', look); look();
  note.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.repeat && !e.isComposing) { e.preventDefault(); note.form.requestSubmit(); } });
}
// "/#new=Call mum 5pm" opens New reminder with those words (words.js). Any page can open such an address, so it only fills in the form, one waits at most, and it never comes over a form with work or asked words in it, nor over the journal being written: that is finished first.
// It waits in sessionStorage, so a reload, another app or signing in does not lose it.
const WAITS = 'los:new'; let leaving;
const asking = () => dlg.open && dlg.querySelector('form'), inEntry = () => document.activeElement?.id === 'entry';
function newAsked() {
  const text = given(location.hash); if (text === undefined) return;
  history.replaceState(null, '', inEntry() ? '/#journal' : '/');   // at once, so neither a reload nor Back opens it again
  if (text !== asking()?.asked) sessionStorage.setItem(WAITS, text || sessionStorage.getItem(WAITS) || '');
}
function openAsked() {
  const f = asking(), text = sessionStorage.getItem(WAITS); if (text === null || leaving || f?.touched || f?.asked) return;
  if (inEntry()) return toast('The new reminder opens when you stop writing');
  sessionStorage.removeItem(WAITS); dlg.close(); still(); taskDialog('', undefined, text); asking().asked = text;
}
dlg.addEventListener('input', e => { if (e.target.form) e.target.form.touched = true; });
dlg.addEventListener('close', () => { if (!dlg.open) openAsked(); });
// Safari on an iPhone has no beforeunload, so a press on a link to another page says that this one is going.
document.addEventListener('click', e => { const a = e.target.closest('a[href]'); leaving = a && !a.target && a.pathname !== location.pathname && !e.metaKey && !e.ctrlKey && !e.shiftKey; });
addEventListener('pageshow', e => { if (e.persisted) { leaving = false; openAsked(); } });
LifeOS.unsaved = () => { const f = asking(); return f && !f.touched && f.asked !== undefined ? `#new=${encodeURIComponent(f.asked)}` : ''; };   // signed out meanwhile: asked words nobody has changed go along to the sign-in page and back
// The choices follow the date. A reminder that has a pattern keeps it when its date moves, and the form says so, until another one is chosen. fill(stored) puts in what the typed words say.
function again(form, stored) {
  const { due, time, repeat } = form.elements, box = form.querySelector('.again'), note = box.lastElementChild; let chosen, was;
  const fill = (r = stored) => {
    stored = r; const day = due.value || time.value && today(), none = repeat.disabled = box.firstElementChild.hidden = !/^\d{4}-/.test(day), stops = none && (chosen ?? parse(stored)); box.hidden = none && !stops; if (none) { note.textContent = stops ? 'Without a date it does not repeat' : ''; return; }
    const p = chosen === undefined && parse(stored), moved = p && !fits(stored, day), kind = chosen ?? (p ? p.kind : '');
    const list = Object.keys(KINDS).map(k => p && !moved && k === kind ? stored : pattern(k, day)), low = t => t[0].toLowerCase() + t.slice(1);
    const html = `<option value="">Never</option>${moved ? `<option value="${esc(stored)}">Still ${low(label(stored))}</option>` : ''}${list.map(v => `<option value="${esc(v)}">${label(v)}</option>`).join('')}`;
    if (html !== was) repeat.innerHTML = was = html;
    repeat.value = p ? stored : kind && pattern(kind, day);
    const n = repeat.value && next(repeat.value, day, today()), at = n && (chosen === undefined && time.value === time.defaultValue && n.time || time.value);
    note.textContent = n ? `${moved ? 'Only this one moves. ' : ''}The one after is ${inline(dayYear(n.due))}${at ? `, ${clock(`${n.due}T${at}`)}` : ''}` : '';
  };
  form.addEventListener('input', e => { if (e.target === repeat) chosen = repeat.value.split(' ')[0]; fill(); });
  fill(); return fill;
}
// While a new reminder is typed, the day and time in its words fill the fields. It never writes in What itself, so autocorrect, dictation and the keyboard are left alone.
function reads(form, start, fill) {
  const { title, due, time, repeat } = form.elements, [line, keep, said] = form.querySelector('.reads').children, set = {}; let kept, sayT;
  const say = text => { clearTimeout(sayT); sayT = setTimeout(() => { if (said.textContent !== text) said.textContent = text; }, 900); };   // once the typing rests, not at every letter
  const put = (field, v) => { field.value = v; field.setCustomValidity(''); };   // Safari judges the field before it has emptied it, and would then refuse to save. This makes it look again
  const read = () => {
    if (!title.value.trim()) kept = false;
    const r = kept ? undefined : [repeats, words].reduce((r, f) => r || f(title.value, today(), local(Date.now()).slice(11), start, set), undefined);
    if (!('due' in set) && due.value !== (r?.due ?? start)) put(due, r?.due ?? start);
    if (!('time' in set) && time.value !== (r?.time ?? '')) put(time, r?.time ?? '');
    fill(r?.repeat || '');
    line.hidden = keep.hidden = !r; line.querySelector('.hand').textContent = r?.title ?? '';
    const day = due.value || time.value && today(), on = [day && dayYear(day), time.value && clock(`${day}T${time.value}`), KINDS[parse(repeat.value)?.kind]?.toLowerCase()].filter(Boolean).join(', ') || 'No date'; line.firstChild.textContent = on; form.saves = r && { typed: title.value, title: r.title };
    say(r ? `Saves as ${r.title}, ${on}` : ''); bare();
  };
  form.addEventListener('input', e => { if (e.target !== title) set[e.target.name] = e.target === repeat ? repeat.value.split(' ')[0] : e.target.value; read(); });
  keep.addEventListener('mousedown', e => e.preventDefault());   // the keyboard stays up
  if (title.value) read();
  keep.addEventListener('click', () => { kept = form.touched = true; read(); title.focus(); say('Saves the words as typed'); });
}
/* The days a reminder or an event can move to, in a column that grows out of its date. The cross takes the date's place; the nearest day is next to it, on screen and in the page. */
const when = $('#when');
let near = [];   // the rows on the page that can move: the one being moved, those after it, then those before
function whenDialog(b, keys) {
  const id = b.dataset.id, x = tasks().items.find(x => x.id === id) || byUrl(id), e = x?.url; if (!x || x.done) return;
  const ids = [...document.querySelectorAll('#main .when')].map(b => b.dataset.id), n = ids.indexOf(id); near = [...ids.slice(n), ...ids.slice(0, n).reverse()];
  when.innerHTML = `<button data-do="shut" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button><div class="picks">${moves(today(), e ? firstDay(x) : x.due || '').filter(d => d || !e && !parse(x.repeat)).map(d => `<button data-do="${e ? 'moveEvent' : 'move'}" data-id="${esc(id)}" data-d="${d}">${d ? dayName(d) : 'No date'}</button>`).join('')}<button data-do="${e ? 'otherEvent' : 'other'}" data-id="${esc(id)}">Other day</button></div>`;
  when.setAttribute('aria-label', `Move ${x.title}`);
  b.focus({ preventScroll: true });   // Safari does not focus a tapped button, and the dialog gives focus back to where it was
  const r = b.getBoundingClientRect(), row = b.closest('li').getBoundingClientRect(), left = r.right < row.right - 24, cs = getComputedStyle(when), picks = when.lastElementChild;
  when.classList.remove('up'); when.classList.toggle('left', left); when.classList.toggle('keys', keys); when.style.cssText = `--h:${r.height}px;min-width:${r.width}px`;
  when.showModal();
  const { up, room } = place(r, picks.scrollHeight, 8 + parseFloat(cs.scrollPaddingTop), innerHeight - 8 - parseFloat(cs.scrollPaddingBottom));
  when.classList.toggle('up', up); picks.style.height = `${room}px`;
  when.style.top = `${up ? r.top - room : r.top}px`; when.style.left = `${left ? r.left : r.right - when.getBoundingClientRect().width}px`;
  if (!calm()) {
    const t = { duration: 240, easing: EASE }, cut = `calc(100% - ${r.height}px)`;   // here and not in the CSS, because the direction is known only once it is open
    when.animate({ clipPath: [up ? `inset(${cut} 0 0)` : `inset(0 0 ${cut})`, 'inset(0)'] }, t); picks.animate({ transform: [`translateY(${up ? 8 : -8}px)`, 'none'] }, t);
  }
  picks.firstElementChild.focus({ preventScroll: true });
}
// Says what went wrong, or nothing.
function setWhen(id, to) {
  const t = tasks(), x = t.items.find(x => x.id === id); if (!x) return 'That reminder was deleted';
  const { done, ...rest } = to; if (parse(to.repeat)) delete t.stopped?.[id]; else if ('repeat' in to) stop(t, x);   // not start(): the done ones stay part of the series
  Object.assign(x, rest); if (done) tickOff(t, x, done); if (!write('tasks', t)) return FULL;
  $(`#main .when[data-id="${CSS.escape(id)}"]`)?.classList.add('fresh');   // so the row fades in at its new place (glide)
}
const onlyThis = id => { const x = tasks().items.find(x => x.id === id); return parse(x?.repeat) && !fits(x.repeat, x.due); };
// With done in both, the reminder was also made open again.
const movedTo = (id, was, to, kept = '') => toast((was.done && was.due === to.due ? 'Marked not done' : to.due ? `Moved to ${inline(dayYear(to.due))}${onlyThis(id) ? ', only this one' : ''}` : `Date removed${parse(was.repeat) ? '. It no longer repeats' : ''}`) + (kept && `. ${kept}`), () => {
  const now = tasks().items.find(x => x.id === id); if (now && (now.due !== to.due || now.time !== to.time || was.done && now.done)) return 'Not undone. The reminder was changed again';   // a newer edit, here or on another device, wins
  return setWhen(id, was) || (was.done ? 'Marked done' : 'Moved back');
});
// Scrolls a row or its date to between the bar and the toast, and only as far as it must.
function intoView(el) {
  const { y, h } = rest(el), top = parseFloat(getComputedStyle(el.querySelector('button') || el).scrollMarginTop) || $('#los').getBoundingClientRect().bottom, end = innerHeight - Math.max(100, $('#toast').offsetHeight + 40) - h;   // where it comes to rest, as it may still be gliding
  scrollBy({ top: Math.min(y - top, Math.max(0, y - end)), behavior: calm() ? 'instant' : 'smooth' });
}
// Many reminders at once, all in one write, so a full storage moves none of them. Undo leaves alone what was changed since, here or on another device.
function moveAll(ids) {
  const t = tasks(), rows = t.items.filter(x => ids.includes(x.id) && !x.done && x.due && x.due < today()).map(x => ({ id: x.id, from: { due: x.due, time: x.time || '' }, to: { due: today(), time: keepTime(x.time, local(Date.now()).slice(11)) } }));
  const fade = xs => xs.forEach(el => el?.classList.add('fresh')), n = swap(t.items, rows), bare = rows.filter(r => r.from.time && !r.to.time).length; if (!n || !write('tasks', t)) return;
  fade(document.querySelectorAll('.late-box .tick'));   // so many rows would cross on their way: they fade in at their new place (glide), and so does what stays in the folder
  toast(`Moved ${n} ${n === 1 ? 'reminder' : 'reminders'} to today${bare ? `, ${bare} lost ${bare === 1 ? 'its' : 'their'} time` : ''}`, () => {
    const t = tasks(), back = swap(t.items, rows.map(r => ({ id: r.id, from: r.to, to: r.from }))); if (!back) return 'Not undone. The dates were changed again';
    if (!write('tasks', t)) return null;   // it has said what went wrong
    fade(rows.map(r => $(`#main .when[data-id="${CSS.escape(r.id)}"]`))); return back === n ? 'Moved back' : `Moved ${back} back. ${n - back} changed since`;
  });
}
const dateOf = () => near.map(id => $(`#main .when[data-id="${CSS.escape(id)}"]`)).find(Boolean);
when.addEventListener('close', () => { if (!dlg.open && !$('#main').contains(document.activeElement)) (dateOf() || $('#main')).focus({ preventScroll: true }); });
when.addEventListener('click', e => { if (e.target === when) when.close(); });   // the page around the days. Here and not on the document, or an iPhone sends no click for it
when.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const bs = [...when.querySelectorAll('button')], n = bs.indexOf(document.activeElement), up = when.classList.contains('up') ? 1 : -1;
  const to = { ArrowUp: n + up, ArrowDown: n - up, Home: 1, End: -1, Tab: n + (e.shiftKey ? -1 : 1) }[e.key]; if (to === undefined) return;
  when.classList.add('keys'); e.preventDefault(); bs.at(to % bs.length).focus();   // Tab too, because Safari skips buttons
});
let wide = innerWidth; addEventListener('resize', () => { if (wide !== innerWidth) when.close(); wide = innerWidth; });   // the date it hangs from has moved. Not by height, which changes with Safari's bars
async function readDialog(b, row = b) {
  const { id, title, url } = b.dataset, x = todo().find(x => x.kind === 'canvas' && x.read === id && !x.done && Date.parse(`${x.day}T${x.time}`) > Date.now());
  show(`<h2 id="dialog-title">${fileName(title)}</h2><div class="page"><div class="text" role="status"><p class="soft">Loading from Canvas</p></div><div class="act">${url ? `<a class="go" href="${esc(url)}" target="_blank" rel="noopener">Open in Canvas</a>` : ''}${x ? `<button data-do="plan" data-title="${esc(title)}" data-due="${x.day}T${x.time}">Plan time</button>` : ''}<button data-do="close">Close</button></div></div>`, row);
  const box = dlg.querySelector('.text');
  try {
    const p = await api(`/api/canvas?read=${encodeURIComponent(id)}`), facts = [p.due && `Due ${inline(dayName(iso(new Date(p.due))))}, ${clock(p.due)}`, p.points != null && `${p.points} points`, p.locked].filter(Boolean).join('. ');
    // Written by other people: the sandbox has no scripts and cannot touch LifeOS. White, because teachers' colours assume it.
    const doc = `<!doctype html><base href="${esc(p.base)}" target="_blank"><meta name="viewport" content="width=device-width"><style>body{margin:14px;font:17px/1.45 -apple-system,system-ui,sans-serif;color:#1c1c1e;overflow-wrap:anywhere}img,video,iframe,table{max-width:100%}img{height:auto}</style>${p.html}`;
    box.innerHTML = `${facts ? `<p class="soft">${esc(facts)}</p>` : ''}${p.html ? `<iframe title="${esc(title)}" sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="${esc(doc)}"></iframe>` : '<p>There is no text for this in Canvas.</p>'}`;
  } catch (e) { box.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}
const KEYS = [['1', 'Today'], ['2', 'Plan'], ['3', 'Canvas'], ['4', 'Food'], ['5', 'Habits']], MORE = [['N', 'New reminder'], ['E', 'New event'], ['/', 'Find'], ['Cmd+K', 'Find'], [`${/Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl'}+Z`, 'Undo'], ['?', 'This list']];
const keysDialog = () => show(`<h2 id="dialog-title">Keys</h2><form method="dialog"><div class="hotkeys">${[KEYS, MORE].map(ks => `<ul>${ks.map(([k, what]) => `<li><kbd>${k}</kbd> <span>${what}</span></li>`).join('')}</ul>`).join('')}</div><p class="soft small">1 to 5 and N also work in Food and Habits.</p><div class="act"><button class="go">Close</button></div></form>`);
/* Find. One list of all that is on this device or loaded, made when it opens and again when new data comes in. Nothing is stored and nothing more is loaded. words() is what a row says beside its title, made only for the rows shown. */
const diaryOf = (kind, days, go) => days.filter(([d, text]) => /^\d{4}-\d\d-\d\d$/.test(d) && typeof text === 'string' && text.trim()).map(([d, text]) => ({ key: `${kind}-${d}`, diary: true, title: '', sub: text, hand: 'hand', old: true, when: d, words: () => ({ more: kind === 'diary' ? 'Diary' : 'Journal', side: dayYear(d) }), open: () => go(d) }));
const findable = () => [
  ...(live.canvas?.courses || []).map(c => ({ key: `course-${c.id}`, title: c.name, sub: '', when: '', words: () => ({ side: 'Course' }), open: () => { home = () => {}; location.hash = `#canvas-${c.id}`; } })),
  ...todo().map(x => {
    const on = x.done && x.done !== 'canvas' ? x.done : '';
    return { key: taskKey(x), title: x.title, sub: `${x.sub} ${x.note || ''}`, hand: mine(x), old: !!x.done, when: on || x.day && `${x.day}${x.time && `T${x.time}`}`,
      words: q => {
        const late = !x.done && x.day && lateBy(x.day, x.time), time = !x.done && x.time && clock(`${x.day || today()}T${x.time}`);
        return { late, note: x.note, lost: x.note && unseen(`${x.title} ${x.sub}`, q), more: [x.sub, late && inline(dayYear(x.day)), time].filter(Boolean).join(', '), side: x.done ? `Done${on && ` ${inline(dayYear(on))}`}` : late || (x.day ? dayYear(x.day) : 'No date') };
      },
      open: () => x.kind === 'task' ? taskDialog(x.id) : x.read ? readDialog({ dataset: { id: x.read, title: x.title, url: x.url } }, null) : x.url && window.open(x.url, '_blank', 'noopener') };
  }),
  ...(live.cal?.events || []).map(e => ({ key: eventKey(e, ''), url: e.url, title: e.title, sub: placeName(e.location), old: e.allDay ? lastDay(e) < today() : Date.parse(e.end) <= Date.now(), when: e.allDay ? e.start : local(e.start), words: () => ({ more: [e.allDay ? 'All day' : `${clock(e.start)} to ${clock(e.end)}`, placeName(e.location)].filter(Boolean).join(', '), side: dayYear(firstDay(e)) }), open: () => eventDialog(e) })),
  ...diaryOf('diary', Object.entries(habits()?.days || {}).map(([d, x]) => [d, x?.note]), d => { leaving = true; location.href = `/habits/#diary-${d}`; }),
  ...Object.keys(localStorage).filter(k => /^los:journal-\d{4}$/.test(k)).flatMap(k => diaryOf('journal', Object.entries(read(k.slice(4)) || {}), d => { writing = d; sync(journalKey(d)); if (tab() === 'journal') return draw(true); home = () => {}; location.hash = '#journal'; })),
];
const finding = () => dlg.open && dlg.querySelector('[data-form=find]');
const HITS = 30, DIARY = 10;   // rows at most, and how many of them may be from the diary
let hits = [], refind;   // refind() looks again after new data, and keeps the row that was chosen
function findDialog() {
  show(`<form class="finder" data-form="find"><h2 id="dialog-title" class="said">Find</h2><div class="seek"><input name="q" role="combobox" aria-label="Find" aria-autocomplete="list" aria-controls="hits" aria-expanded="false" placeholder="Find" maxlength="100" enterkeyhint="go" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><button type="button" data-do="close">Close</button></div><div class="hits" tabindex="-1"><ul id="hits" role="listbox" aria-label="Found"></ul><p class="soft small"></p></div><p class="said" role="status"></p></form>`);
  const form = dlg.querySelector('form'), { q } = form.elements, [box, said] = [form.querySelector('.hits'), form.lastElementChild], [ul, note] = box.children; let all = findable(), at = 0, was = '', sayT;
  const choose = n => { at = n; [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === at)); hits[at] ? q.setAttribute('aria-activedescendant', `hit-${at}`) : q.removeAttribute('aria-activedescendant'); };
  const look = () => {
    const found = find(all, q.value), n = found.length, asked = q.value.trim(), diary = found.filter(x => x.diary), cut = new Set(diary.slice(DIARY)), list = found.filter(x => !cut.has(x)); hits = list.slice(0, HITS);
    const html = hits.map((h, i) => { const { more, side, late, note, lost } = h.words(asked); return `<li class="row plain" id="hit-${i}" role="option" data-do="hit" data-n="${i}"><div><span class="${h.hand || ''}">${bold(h.diary ? around(h.sub, asked) : h.title, asked)}</span>${under(more, note, lost)}</div><time class="${late ? 'late' : ''}">${esc(side)}</time></li>`; }).join('');
    if (html !== was) ul.innerHTML = was = html;   // left alone when nothing changed, so a tap on a row is never lost
    ul.hidden = !n; q.setAttribute('aria-expanded', !!n);
    const from = live.cal?.from, missing = [!live.cal && 'your calendar', !live.canvas && 'Canvas'].filter(Boolean).join(' and ');
    note.textContent = [list.length > HITS ? `The first ${HITS} of ${n}. Type more to see fewer.` : cut.size ? `Shows ${DIARY} of ${diary.length} diary entries. Type more to see fewer.` : asked && !n ? `Nothing found for “${asked}”.` : '', `Looks in your reminders, open and done${all.some(x => x.diary) ? ', your diary and journal on this device' : ''}${live.cal ? `, events from ${range(from)}` : ''}${live.canvas ? ', and Canvas work and courses' : ''}.`, missing && `Not in ${missing}, which ${live.calError || live.canvasError ? 'could not be loaded' : 'is still loading'}.`].filter(Boolean).join(' ');
    clearTimeout(sayT); sayT = setTimeout(() => said.textContent = asked ? n ? `${n} found` : 'Nothing found' : '', 900);
  };
  refind = () => {   // an event that got another time is known by its address. In doubt nothing is chosen, so Enter never opens something else
    const h = hits[at]; all = findable(); look(); if (!h) return choose(at);
    const n = hits.findIndex(x => x.key === h.key), same = h.url ? all.filter(x => x.url === h.url) : []; choose(n < 0 && same.length === 1 ? hits.indexOf(same[0]) : n);
  };
  q.addEventListener('input', () => { look(); choose(0); box.scrollTop = 0; });
  q.addEventListener('keydown', e => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!by || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); choose(Math.max(0, Math.min(at + by, hits.length - 1))); ul.children[at]?.scrollIntoView({ block: 'nearest' });
  });
  ul.addEventListener('mousedown', e => e.preventDefault());   // the keyboard stays up, so the row does not move away under the finger
  form.addEventListener('submit', e => { e.preventDefault(); ul.children[at]?.click(); });
  look();
}
// The form knows how long the event is, and Ends follows Starts by that. What else changes sets a new length. With Ends before Starts there is none: then Starts moves alone, and the length is taken once it is left.
const measure = form => { const { start, end, allDay } = form.elements; form.long = lengthOf(start.value, end.value, allDay.checked); };
dlg.addEventListener('input', ({ target: i }) => {
  if (!i.form?.matches('[data-form=event]')) return; if (i.name === 'end') measure(i.form); if (i.name !== 'start') return;
  const { end, allDay } = i.form.elements, to = endFor(i.value, i.form.long, allDay.checked); if (to) { end.value = to; end.setCustomValidity(''); bare(); }   // as in put()
});
dlg.addEventListener('focusout', ({ target: i }) => { if (i.name === 'start' && !(i.form.long > 0)) measure(i.form); });
// What is wrong with the dates of a form, in words. A year of six numbers fits in the field, and is no date.
const NOTE = 2000;   // characters. No maxlength: it would cut a long paste without a word
const amiss = ({ elements: { start, end, allDay, due, note }, shown }) => {
  for (const [name, i] of [['Date', due], ['Starts', start], ['Ends', end]]) if (i?.value && !whole(i.value)) return `${name} needs a year of four numbers.`;
  const size = t => [...(t || '').trim()].length, over = size(note?.value) - Math.max(NOTE, size(shown?.note));   // one that two devices made longer can still be saved
  if (over > 0) return `Note is ${over.toLocaleString()} ${over === 1 ? 'character' : 'characters'} too long.`;
  return start && lengthOf(start.value, end.value, allDay.checked) <= 0 ? allDay.checked ? 'Ends cannot be before Starts.' : 'Ends must be after Starts.' : '';
};
// Under the times of the form: the first event they overlap, and how long it is. It never stops a save.
function showClash() {
  const says = dlg.querySelector('.err'); if (/^(Date|Starts|Ends|Note) /.test(says?.textContent) && !amiss(says.closest('form'))) says.textContent = '';   // put right
  const form = dlg.querySelector('[data-form=event]'); if (!form) return;
  const { start, end, allDay } = form.elements, line = form.querySelector('.clash'), s = Date.parse(start.value), f = Date.parse(end.value), long = lengthOf(start.value, end.value, allDay.checked), timed = !allDay.checked && long > 0, e = timed && clashes(live.cal.events, s, f, editing?.url)[0];
  const hit = long <= 0 ? `Ends ${long || allDay.checked ? 'before' : 'when'} it starts` : e ? `Overlaps <span>${esc(e.title)},</span> <span>${eventTime(e, start.value.slice(0, 10)).replace(/^[AU]/, c => c.toLowerCase())}</span>` : timed && (s < live.cal.span[0] || f > live.cal.span[1]) ? 'Not checked for overlaps' : '', html = `${hit && `<span>${hit}</span>`}${long > 0 ? `<b>${inWords(long, allDay.checked)}</b>` : ''}`; if (line.was !== html) line.innerHTML = line.was = html;   // read out only when it changes
  for (const b of form.querySelectorAll('[data-do=at]')) { b.setAttribute('aria-pressed', !allDay.checked && b.dataset.at === start.value); b.textContent = `${dayName(b.dataset.at.slice(0, 10))}, ${clock(b.dataset.at).replace(/:00(?=\s[ap])/i, '')}`; }   // named here, because midnight may pass
}
dlg.addEventListener('input', showClash);
const oneLine = s => String(s ?? '').trim().replace(/\s*[\r\n]+\s*/g, ', ');   // a field drops line breaks, and "House" and "12 Hall Street" would run together
// The meeting and the way to the place, right under the title, where a phone's keyboard never covers them.
const ways = e => { const to = directions(e?.location), html = `${e?.link ? away(e.link, 'join', `${verb(e.link)} ${service(e.link)}`) : ''}${to ? away(to, 'directions', 'Directions') : ''}`; return html && `<div class="ways">${html}</div>`; };
dlg.addEventListener('input', ({ target: i }) => { const a = i.name === 'location' && dlg.querySelector('[data-id=directions]'), to = a && directions(i.value); if (a) { a.style.visibility = to ? '' : 'hidden'; if (to) a.href = to; } });   // to the place as typed. Its room stays, so nothing moves
let editing = null;
// work: a Canvas item to plan time for, with its title and when it is due.
function eventDialog(e, b, work) {
  if (!live.cal) return toast(live.calError || 'Your calendar is still loading.');
  editing = e ? { ...e, move: moving.get(e.url) } : null;   // as the form shows it; a move may still be on its way
  const cals = live.cal.calendars, cal = cals.find(c => c.url === e?.calendar);
  if (e?.repeats) return show(`<h2 id="dialog-title">${esc(e.title)}</h2><form method="dialog"><p>${esc(dayName(firstDay(e)))}, ${e.allDay ? 'all day' : `${clock(e.start)} to ${clock(e.end)}`}</p>${e.location ? `<p>${esc(e.link ? placeName(e.location) : e.location)}</p>` : ''}${ways(e)}<p class="soft small">This event repeats. Change it in Apple Calendar.</p><div class="act"><button class="go" autofocus>Close</button></div></form>`, b);
  // Asked for: from now until it is due. Loaded: span. What is on in the days between is known only where they meet, and "the next" only from now on.
  const now = Date.now(), [since, until] = live.cal.span, due = work && Date.parse(work.due), free = work && since <= now ? freeTimes(live.cal.events, now, Math.min(due, until)) : [];
  const base = new Date(), day = work ? today() : looking(), soon = day === today(); base.setHours(base.getHours() + 1, 0, 0, 0); if (free.length) base.setTime(free[0]);
  const s = e ? (e.allDay ? `${e.start}T09:00` : local(e.start)) : soon ? local(base) : `${day}T09:00`, f = e ? (e.allDay ? `${lastDay(e)}T10:00` : local(e.end)) : soon ? local(+base + 36e5) : `${day}T10:00`, all = !!e?.allDay, last = localStorage.getItem('los:calendar');
  show(`<h2 id="dialog-title">${e ? 'Edit event' : 'New event'}</h2>${ways(e)}<form data-form="event"><label>Name<input name="title" ${work ? '' : 'autofocus'} required maxlength="300" value="${esc(oneLine((e || work)?.title))}"></label>
  <label class="line"><input type="checkbox" name="allDay" ${all ? 'checked' : ''}>All day</label>
  ${work ? `<div class="free" role="group" aria-label="Free times"><p class="soft small">${free.length ? 'Free before it is due' : due <= now ? 'It is past due.' : since <= now && due <= until ? 'No free hour before it is due.' : 'Free times are not known, because not all days until it is due are loaded.'}</p>${free.map((t, i) => `<button type="button" data-do="at" data-at="${local(t)}" ${i ? '' : 'autofocus'}></button>`).join('')}</div>` : ''}
  <label>Starts<input name="start" required type="${all ? 'date' : 'datetime-local'}" value="${all ? s.slice(0, 10) : s}" data-full="${s}"></label><label>Ends<input name="end" required type="${all ? 'date' : 'datetime-local'}" value="${all ? f.slice(0, 10) : f}" data-full="${f}"></label><p class="soft small clash" role="status"></p>
  <label>Where<input name="location" maxlength="5000" value="${esc(oneLine(e?.location))}"></label>
  ${e ? `<p class="soft small">In ${esc(cal?.name)}</p>` : `<label>Calendar<select name="calendar">${cals.map(c => `<option value="${esc(c.url)}" ${c.url === last ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`}
  <p class="err" role="alert"></p><div class="act"><button class="go">Save event</button>${e ? '<button type="button" data-do="remove">Delete</button>' : ''}<button type="button" data-do="close">Cancel</button></div></form>`, b); measure(dlg.querySelector('form')); showClash();
}
let unsaid = null;   // what went wrong behind an open pop-up, where nobody would see it. Not said if that event is then saved or deleted
const tell = (m, url) => { if (dlg.open) unsaid = { m, url }; else toast(m); };
dlg.addEventListener('close', () => { if (!dlg.open && unsaid) { toast(unsaid.m); unsaid = null; } });
let hands = 0; for (const name of ['pointerdown', 'keydown', 'wheel']) addEventListener(name, () => hands++, { capture: true, passive: true });
// day: where a new event goes. Its row comes with the calendar; Plan goes to it then, unless someone has touched anything since.
async function send(method, body, done, day) {
  const sent = navigator.onLine, e = editing, form = dlg.querySelector('form'), here = () => dlg.open && form.isConnected, n = hands, busy = on => { form.busy = on; dlg.querySelectorAll('button').forEach(b => b.ariaDisabled = on); }; busy(true);   // not disabled, or the focus would fall out of the pop-up
  try { if (e) { await e.move?.job; const { start, end } = e.move?.real || e; Object.assign(body, { url: e.url, was: { title: e.title, location: e.location, start, end } }); } await api('/api/calendar', { ...limit(), method, body: JSON.stringify(body) }); if (unsaid?.url === e?.url) unsaid = null; if (here()) { if (method === 'DELETE') from = null; dlg.close(); } toast(done); loadCalendar().then(() => { if (day && n === hands && !live.calError) picker.show(day); }); }
  catch (err) { if (!err.status && sent) err.message = 'No answer from iCloud. Check your calendar before you try again: it may be saved.'; if (err.status === 409 || !err.status) loadCalendar(); if (!here()) return tell(`${done.replace('Event', 'Event not')}. ${err.message}`, e?.url); busy(false); fail(err.message); }   // left with Escape while it was still saving
}
let stillT; const still = () => { document.body.classList.add('still'); clearTimeout(stillT); stillT = setTimeout(() => document.body.classList.remove('still'), 400); };   // the second tap of a double tap must not land on what is now under the finger
document.addEventListener('mousedown', e => { if (document.body.matches('.still')) e.preventDefault(); });   // nor take the focus, and with it the keyboard, from what just opened
const ACTS = {
  add: () => setAdding(!isAdding()),
  task: b => { dlg.close(); taskDialog(b.dataset.id || '', b); },
  event: b => { dlg.close(); eventDialog(b.dataset.n === undefined ? null : live.cal.events[b.dataset.n], b); },
  close: () => dlg.close(),
  keys: () => keysDialog(),
  look: (b, e) => { seenDay = seenDay === b.dataset.id ? '' : b.dataset.id; if (e.detail) still(); draw(); },
  week: b => { if (b.ariaDisabled !== 'true') slide.step(+b.dataset.id); },
  find: () => findDialog(),
  hit: (b, e) => { const h = hits[b.dataset.n]; if (e.detail) still(); dlg.close(); h.open(); },   // detail 0 is Enter
  more: (b, e) => { e.preventDefault(); b.parentElement.open = allLater = !allLater; picker.stay(); },   // by hand, so the strip hears of it before it sees the page grow
  onPlan: (b, e) => { if (e.detail) still(); location.hash = '#plan'; addEventListener('hashchange', () => picker.show(b.dataset.d), { once: true }); },   // after the listener that draws Plan
  when: (b, e) => whenDialog(b, !e.detail),   // detail 0 is a key press
  shut: () => when.close(),
  move: ({ dataset: { id, d } }) => {
    const x = tasks().items.find(x => x.id === id), { due = '', time = '' } = x || {}; when.close();
    const wrong = x?.done ? 'That reminder is already done' : setWhen(id, { due: d, time: d && time });   // the form cannot hold a time without a date either
    draw(); wrong ? toast(wrong) : movedTo(id, { due, time }, { due: d, time: d && time });
  },
  allToday: (b, e) => {   // the rows in the folder, not what became overdue since it was drawn
    const ids = [...b.closest('.late-box').querySelectorAll('.when')].map(w => w.dataset.id); moveAll(ids); draw();
    still();
    const to = $('#main [data-do=allToday]') || [...document.querySelectorAll('#main .when')].find(w => ids.includes(w.dataset.id)); (to || $('#main')).focus({ preventScroll: true });
    if (to && !e.detail) { if (tab() === 'plan') picker.stay(); intoView(to); }   // by key; for a finger the page stays where it is
  },
  moveEvent: ({ dataset: { id, d } }) => {
    const e = byUrl(id); when.close(); if (!e) return toast('That event is no longer in your calendar');
    const was = { start: e.start, end: e.end }, to = onDay(e, d); moveEvent(e, to, `Moved to ${inline(dayName(d))}`, () => {
      if (!same(byUrl(id) || to, to)) return 'Not undone. The event was changed again';
      moveEvent({ ...e, ...to }, was, 'Moved back'); return null;   // it has its own message
    });
  },
  otherEvent: b => { const e = byUrl(b.dataset.id); when.close(); if (!e) return toast('That event is no longer in your calendar'); eventDialog(e); dlg.querySelector('[name=start]').focus(); },
  other: b => { when.close(); taskDialog(b.dataset.id); dlg.querySelector('[name=due]').focus(); },
  read: b => readDialog(b),
  plan: (b, e) => { if (e.detail) still(); dlg.close(); eventDialog(null, b, b.dataset); if (dlg.open) reveal(document.activeElement); },
  at: b => {   // the length stays as it is in the form. From all day only its hours do
    const { start, end, allDay } = b.form.elements, all = allDay.checked; if (all) allDay.click();
    const long = all ? b.form.long % 864e5 : b.form.long; start.value = b.dataset.at; end.value = endFor(b.dataset.at, long > 0 ? long : 36e5);
    start.setCustomValidity(''); end.setCustomValidity(''); bare(); measure(b.form); showClash(); start.form.touched = true;   // as in put()
  },
  courses: () => { location.hash = '#canvas'; },
  course: b => {   // replace: the browser's Back then leaves the courses at once, however many were looked at
    const { courses } = live.canvas, by = +b.dataset.id, n = courses.findIndex(c => c.id === courseId()), to = n >= 0 && courses[n + by]; if (!to) return;   // not what the button says: presses can come faster than the page is drawn
    turned = { by, id: to.id }; location.replace(`#canvas-${to.id}`);
  },
  drop: () => {
    const t = tasks(), id = dlg.querySelector('form').dataset.id, n = t.items.findIndex(x => x.id === id), gone = t.items[n], had = t.stopped?.[id]; if (!gone) { dlg.close(); return draw(); }
    stop(t, gone, true); t.items.splice(n, 1); if (!write('tasks', t)) return; dlg.close(); draw();   // not saved: the pop-up stays and says why
    toast(!gone.done && parse(gone.repeat) ? 'Reminder deleted. It no longer repeats' : 'Reminder deleted', () => { const t = tasks(); if (had) t.stopped = { ...t.stopped, [id]: had }; else delete t.stopped?.[id]; if (!t.items.some(x => x.id === gone.id)) t.items.splice(n, 0, gone); return write('tasks', t) ? '' : FULL; });
  },
  undo: () => { const m = undo(); if (m !== null) toast(m || 'Reminder restored'); draw(); $('#main').focus({ preventScroll: true }); },
  remove: b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete from iCloud?'; fitDialog(); reveal(b); return; } send('DELETE', {}, 'Event deleted'); },
  shift: b => { planFrom = +b.dataset.n ? plus(planFrom, +b.dataset.n) : today(); picker.fresh(); draw(); loadCalendar(); },
  write: b => { writing = b.dataset.d; draw(true); sync(journalKey(writing)); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]'), chose = isAdding() && b?.dataset.do !== 'add';
  if (chose) setAdding(false);   // a choice, or a tap anywhere else: the rest is inert, so that tap only closes
  if (e.detail) e.target.closest('.act button')?.focus({ preventScroll: true });   // Safari gives a pressed button no focus, and after a save that fails it must be there
  if (b && !b.form?.busy) ACTS[b.dataset.do](b, e);
});
document.addEventListener('keydown', e => {
  if (e.repeat && e.key === 'Enter' && !e.target.matches('textarea') && e.target.closest('.adds,#when,#dialog,.when,.cols,[data-do=allToday]')) return e.preventDefault();   // one press opens; holding it must not also choose
  if (!isAdding()) return;
  if (/^(Arrow|Page|Home|End)/.test(e.key) && !e.altKey && !e.metaKey) e.preventDefault();   // these scroll
  if (e.key === 'Escape') setAdding(false);
  if (e.key === 'Tab') { e.preventDefault(); const bs = [...document.querySelectorAll('.adds button')]; bs[(bs.indexOf(document.activeElement) + (e.shiftKey ? 2 : 1)) % 3].focus(); }   // by hand, because Safari skips buttons
});
keys(k => {
  if (k === 'undo') { const b = $('#toast [data-do=undo]'); b?.click(); return !!b; }
  if (k === '?') ACTS.keys(); else if (k === 'find') findDialog(); else if (k === 'n') taskDialog(''); else if (k === 'e') eventDialog(); else return;
  return true;
});
addEventListener('wheel', e => { const list = e.target.closest('.picks'); if ((isAdding() || when.open && !(list?.scrollHeight > list?.clientHeight)) && !e.ctrlKey) e.preventDefault(); }, { passive: false });   // with ctrl it is a zoom
matchMedia('(min-width:600px)').addEventListener('change', () => { if (isAdding()) { adding(false); $('#main .go.wide').focus(); } });
document.addEventListener('submit', e => {
  const f = e.target, v = Object.fromEntries(new FormData(f));
  if (f.dataset.form === 'task') {
    e.preventDefault(); const no = amiss(f); if (no) return fail(no); const t = tasks(), says = { title: (f.saves?.typed === v.title ? f.saves.title : v.title).trim(), due: v.due || (v.time ? today() : ''), time: v.time, note: f.elements.note.value.trim(), ...f.elements.repeat && { repeat: v.repeat } }; if (!says.title) return;
    let old = t.items.find(x => x.id === f.dataset.id); const reopened = old?.done && f.elements.done && !v.done, was = old && { due: old.due || '', time: old.time || '', ...reopened && { done: old.done } }; if (reopened) old = reopen(t, old);
    const id = old?.id || f.dataset.id || crypto.randomUUID();
    if (old?.done) delete says.repeat;
    const row = edited(old || {}, old ? f.shown : {}, says), moved = old && was.due !== row.due, kept = !old || !row.note || row.note === says.note ? '' : !says.note ? 'The note had changed elsewhere, so it is kept' : row.note !== old.note ? 'The note had changed elsewhere, so both texts are kept' : '';
    if ('repeat' in row) {
      const p = parse(row.repeat), had = parse(old?.repeat); if (old && old.repeat !== row.repeat) was.repeat = old.repeat;
      if (had && !p) stop(t, old); else if (!old || p && (p.kind !== had?.kind || p.slot !== had.slot)) start(t, { id });
    }
    old ? Object.assign(old, row) : t.items.push({ id, ...row, done: v.done || '' });   // done: it was deleted elsewhere while its form was open
    if (!write('tasks', t)) return;   // the pop-up stays and says why
    if (moved) $(`#main .when[data-id="${CSS.escape(id)}"]`)?.classList.add('fresh');   // it fades in at its new place, as in setWhen; gliding, it would seem in view already
    dlg.close(); draw();
    const far = $(`#main .later [data-key="task-${CSS.escape(id)}"]`); if (moved || reopened) movedTo(id, was, row, kept); else if (kept) toast(kept); if (old && !(moved && far)) return;
    if (far) {
      if (!old) toast(`Added to ${inline(dayYear(row.due))}`); const box = far.closest('details'); if (box) box.open = allLater = true; picker.stay();
      return intoView(far);
    }
    if (f.saves || tab() !== 'today' || row.due !== today()) toast(row.due ? `Added to ${inline(dayYear(row.due))}` : 'Added with no date');
    picker.show(row.due);
  } else if (f.dataset.form === 'event') {
    e.preventDefault(); if (f.busy) return; const no = amiss(f); if (no) return fail(no); const allDay = !!v.allDay, body = { title: v.title, location: v.location, allDay, start: allDay ? v.start : new Date(v.start).toISOString(), end: allDay ? plus(v.end, 1) : new Date(v.end).toISOString() };
    for (const k of ['title', 'location']) if (editing && v[k] === oneLine(editing[k])) body[k] = editing[k];   // not touched: as the calendar has it, line breaks and all
    if (editing) return send('PUT', body, 'Event saved');
    try { localStorage.setItem('los:calendar', v.calendar); } catch {}   // full: only the next form does not know it
    send('POST', { ...body, calendar: v.calendar }, `Event added to ${inline(dayName(v.start.slice(0, 10)))}`, v.start.slice(0, 10));
  }
});
const doneOf = ({ tick, id }) => { const t = tasks(); return tick === 'canvas' ? t.canvasDone[id] : t.items.find(x => x.id === id)?.done; };
// Gives back the id of the row it now is: a reminder that repeats leaves a done copy and goes on to its next day.
function setDone({ tick, id }, v) {
  const t = tasks(); let x;
  if (tick === 'canvas') { if (v) t.canvasDone[id] = v; else delete t.canvasDone[id]; }
  else { x = t.items.find(x => x.id === id); if (x && !v !== !x.done) x = v ? tickOff(t, x, v) : reopen(t, x); }
  return write('tasks', t) && x?.id || id;
}
// Says what a tick did, with Undo. A reminder that repeats also says when the next one is.
function saidDone({ tick, id }, was) {
  const now = doneOf({ tick, id }), said = (on, id) => { const next = tick === 'task' && goesOn(tasks(), id); return `${on ? 'Marked done' : 'Marked not done'}${!next ? '' : on ? `. The next one is ${inline(dayYear(next.due))}` : '. The next one stays'}`; };
  toast(said(now, id), () => {
    if (tick === 'task' && !tasks().items.some(x => x.id === id)) return 'That reminder was deleted';
    const back = setDone({ tick, id }, was); return doneOf({ tick, id: back }) === was ? said(was, back) : 'Could not undo that';
  });
}
// Writes what Habits writes for the same tick, and never judges a day: that is left to Habits.
function tickGoal({ id, d }, on) {
  const s = habits(), was = structuredClone(s?.days[d]), had = !!was?.done[id], name = TASK[id](d)[0], said = on => `${name}: marked ${on ? 'done' : 'not done'}`, isOn = () => !!habits()?.days[d]?.done[id];
  if (d !== today()) return toast('It is a new day, so nothing was saved. Open Habits to settle yesterday');
  if (!s || !canTick(s, d)) return toast('Habits has changed, so nothing was saved. Open it to see today');
  const food = id === 'water' && read('food'), ml = () => food.days?.[d]?.waterMl || 0; if (food) pour(food, s, d);   // what was still apart first, so that Undo takes back this tick alone
  const drunk = food && ml(), cups = structuredClone(s.days[d]) ?? {}; setGoal(s, d, id, on); const both = food && pour(food, s, d, { was: cups, tick: on });
  const { water } = s.days[d]; write('habits', s); if (isOn() !== on) return;   // not saved, and the toast says so
  if (both) write('food', food); const added = both && ml() - drunk;
  // What counts the goals follows at once; the rows wait for draw().
  for (const [at, html] of [['.pairs [href="/habits/"]', habitsTile], ['.week', week], ['.progress', progress]]) if ($(at) && !(html === week && slide.held)) $(at).outerHTML = html();   // under a finger the week waits for draw() too
  toast(said(on), () => {   // it names the goal: the message stays up while other boxes are ticked
    const s = habits(), now = s?.days[d]; if (!now || !!now.done[id] !== on || id === 'water' && now.water !== water) return 'Not undone. It was changed again in Habits';
    const food = added && read('food'), both = food && pour(food, s, d, on ? { tick: false } : { tick: true, ml: -added });   // water above 3 litres comes back as well
    if (!both) putBack(s, d, id, was); write('habits', s); if (both && isOn() === had) write('food', food); return isOn() === had ? said(had) : FULL;   // the litres come back too
  });
}
const free = () => { if (owed && !drawT) drawT = setTimeout(draw, 60); };   // after the click that follows a tap, or the row would be gone before it
dlg.addEventListener('close', () => free());   // what Find held back
const showDone = el => el.closest('li').querySelector('strong,button>span,a>span,div>span,label>span').classList.toggle('done', el.checked);
const swipe = swipes({
  calm, show: showDone,
  commit(el) {
    el.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: 'swipe' }));
  },
  free,
});
const hold = holds({ dialog: when, free, open: b => { swipe.stop(); whenDialog(b, false); } });
const picker = strip({ calm, ease: EASE, free });
const slide = slides({
  calm, ease: EASE, free,
  side: by => { const n = ago + by, from = weekData(); return n < 0 || n > oldest ? '' : daysOf(weekAt(n, from), from); },
  // Only the week is drawn again. What is under it moves when a day was open, whose details may be longer than the sums.
  go(by) { const was = seenDay && !calm() && keyed(), focus = twin(document.activeElement); ago += by; seenDay = ''; $('.week').outerHTML = week(); if (was) glide(was); focus()?.focus({ preventScroll: true }); },
});
addEventListener('pagehide', () => { if (ago) { ago = 0; seenDay = ''; draw(); } });   // the browser may keep this page for Back
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.tick) {
    // Saved already. The tick is seen first, and rows only move once the ticking stops, so nothing slides from under a finger.
    if (el.dataset.tick === 'goal') tickGoal(el.dataset, el.checked);
    else {
      const was = doneOf(el.dataset), id = el.dataset.id = setDone(el.dataset, el.checked ? today() : ''), x = el.dataset.tick === 'task' && tasks().items.find(x => x.id === id);
      if (doneOf(el.dataset) !== was && (e.detail === 'swipe' || x && (parse(x.repeat) || goesOn(tasks(), id)))) saidDone({ ...el.dataset }, was);   // unchanged: it could not be saved, and the toast says so. A box ticked by hand says nothing more, unless it repeats
    }
    if (el.dataset.tick === 'task') { const li = el.closest('li'); li.dataset.key = `task-${el.dataset.id}`; for (const b of li.querySelectorAll('[data-id]')) b.dataset.id = el.dataset.id; }   // until the redraw this row is the done one, so its title opens that one
    el.classList.add('fresh'); showDone(el);
    clearTimeout(drawT); drawT = setTimeout(draw, calm() ? 0 : 450);
  } else if (el.name === 'allDay') for (const i of dlg.querySelectorAll('[name=start],[name=end]')) {
    const full = i.type === 'date' ? `${i.value || i.dataset.full.slice(0, 10)}T${i.dataset.full.slice(11)}` : i.value || i.dataset.full; i.dataset.full = full;
    i.value = ''; i.type = el.checked ? 'date' : 'datetime-local'; i.value = el.checked ? full.slice(0, 10) : full; i.setCustomValidity(''); bare(); measure(el.form); showClash();   // as in put()
  }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'entry') return;
  const key = journalKey(writing), all = read(key) || {}; if (e.target.value) all[writing] = e.target.value; else delete all[writing];
  write(key, all);
});
// The press that ended the writing must first reach its button.
const written = () => setTimeout(() => { if (document.querySelector(':active')) return written(); draw(); openAsked(); }, 100);
document.addEventListener('focusout', e => { if (e.target.id === 'entry') written(); });
// Water from another device, once both texts have been checked (apps/habits/water.js).
function joinWater() {
  const s = !document.hidden && LifeOS.fresh('food') && LifeOS.fresh('habits') && habits(), food = s && read('food'), both = food && pour(food, s, today()); if (!both) return false;
  try { for (const [key, v] of [['habits', s], ['food', food]]) if (both[key]) { localStorage.setItem(storeOf(key), JSON.stringify(v)); changed(key); } } catch { return false; }   // full: nobody pressed anything, so nothing is said. Each of the two holds every drink, so it is joined later
  return both.habits || both.food;
}
addEventListener('lifeos:synced', e => {
  if (!joinWater() && !e.detail.changed) return;
  const box = $('#entry');
  if (box && document.activeElement === box) {   // text from another device arrived while typing: show it, keep the cursor
    const v = read(journalKey(writing))?.[writing] ?? '', p = box.selectionStart;
    if (box.value !== v) { box.value = v; box.setSelectionRange(p, p); }
  } else draw();
});
addEventListener('storage', e => { if (e.key === storeOf('habits')) draw(); });   // ticked in Habits in another window
let turned;   // the arrow that was pressed and the course it leads to: it keeps the focus, so it can be pressed again
let listY = 0;   // where Canvas was scrolled to when a course was opened
addEventListener('hashchange', e => { const was = e.oldURL.match(/#canvas(?:-([\d~]+))?$/); if (was && !was[1]) listY = scrollY; newAsked(); if (inEntry() && tab() === 'journal') return openAsked(); if (isAdding()) adding(false); if (tab() !== 'plan' && planFrom !== today()) { planFrom = today(); loadCalendar(); } loadCourse(); draw(true);   // in this order, or the course before is still there
  if (turned && turned.id === courseId()) $(`[data-do=course][data-id="${turned.by}"]`)?.focus({ preventScroll: true }); else turned = undefined;
  if (was?.[1] && location.hash === '#canvas') { scrollTo(0, listY); const a = $(`#main [data-id="course-${was[1]}"]`); if (a) { a.focus({ preventScroll: true }); a.scrollIntoView({ block: 'nearest' }); } }   // back to the course it came from
  openAsked(); });
setInterval(() => { showClash(); if (!document.hidden && !dlg.open && !when.open && tab() === 'today') draw(); }, 60e3);   // moves the time line
const load = () => { loadCalendar(); loadCanvas(); loadCourse(); loadWeather(); };
let day = today();
setInterval(() => { if (document.hidden) return; if (day !== today()) { if (planFrom === day) planFrom = today(); if (writing === day && document.activeElement?.id !== 'entry') writing = today(); day = today(); } load(); }, 5 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (planFrom === day) planFrom = today(); if (writing === day && document.activeElement?.id !== 'entry') writing = today(); day = today(); draw(); load(); } });
newAsked(); draw(); ['tasks', 'food', 'habits', journalKey(today())].forEach(sync); load(); openAsked();
