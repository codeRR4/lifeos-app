import { owner, json, fail } from '../lib/auth.js';
import { events, add, change, remove } from '../lib/caldav.js';

const DATE = /^\d{4}-\d\d-\d\d$/;
function fields(b, move) {   // move: only the times change, so a long place or a missing name stays as it is
  // a meeting link can be long: cut, it would be broken in iCloud too
  const text = (k, n) => typeof b?.was?.[k] === 'string' && b[k] === b.was[k] ? b[k] : String(b?.[k] ?? '').trim().slice(0, n);   // not changed: every letter stays
  const title = text('title', 300), location = text('location', 5000), allDay = !!b?.allDay, { start, end } = b || {};
  const ok = v => typeof v === 'string' && (allDay ? DATE.test(v) : v.endsWith('Z')) && !isNaN(Date.parse(v));
  if (!title && !move) throw fail(400, 'Give the event a name.');
  if (!ok(start) || !ok(end) || Date.parse(end) <= Date.parse(start)) throw fail(400, 'The end must be after the start.');
  return move ? { allDay, start, end } : { title, location, allDay, start, end };
}
const body = r => r.json().catch(() => { throw fail(400, 'Not JSON'); });

export const GET = owner(async request => {
  const q = new URL(request.url).searchParams, from = new Date(q.get('from')), to = new Date(q.get('to'));
  if (!(to > from) || to - from > 100 * 864e5) throw fail(400, 'Bad dates');
  return json(await events(from, to));
});
export const POST = owner(async request => { const b = await body(request); await add(b.calendar, fields(b)); return json({ ok: true }); });
export const PUT = owner(async request => { const b = await body(request); await change(b.url, b.was, fields(b, b?.title === undefined)); return json({ ok: true }); });
export const DELETE = owner(async request => { const b = await body(request); await remove(b.url, b.was); return json({ ok: true }); });
