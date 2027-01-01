// iCloud Calendar over CalDAV, with an app-specific password (Apple offers no other way in).
import { randomUUID } from 'node:crypto';
import { createDAVClient } from 'tsdav';
import { fail } from './auth.js';
import { occurrences, create, edit, still } from './ics.js';

let session, who;
async function open() {
  const { APPLE_ID, APPLE_APP_PASSWORD, CALDAV_URL = 'https://caldav.icloud.com' } = process.env;
  if (!APPLE_ID || !APPLE_APP_PASSWORD) throw fail(501, 'Your iCloud calendar is not connected yet.');
  const now = `${APPLE_ID}\0${APPLE_APP_PASSWORD}`; if (who !== now) { who = now; session = null; }   // the desktop app can change them while it runs
  session ??= (async () => {
    const dav = await createDAVClient({ serverUrl: CALDAV_URL, credentials: { username: APPLE_ID, password: APPLE_APP_PASSWORD }, authMethod: 'Basic', defaultAccountType: 'caldav' });
    const calendars = (await dav.fetchCalendars()).filter(c => c.components?.includes('VEVENT'));
    return { dav, calendars, at: Date.now() };
  })().catch(e => { session = null; console.error(e); throw fail(502, 'iCloud refused the connection. Check the Apple ID and app-specific password.'); });
  const s = await session;
  if (Date.now() - s.at > 10 * 60e3) { session = null; return open(); }   // notice new or renamed calendars
  return s;
}
const nameOf = c => typeof c.displayName === 'string' ? c.displayName : 'Calendar';
const stale = () => fail(409, 'This event changed in Apple Calendar. Reopen it and try again.');
const check = r => { if (r.status === 412) throw stale(); if (!r.ok) throw fail(502, `iCloud did not save that (${r.status}).`); };
// The login goes out with every request, so only addresses inside the owner's own calendars are allowed.
function inside(s, url) {
  const u = URL.canParse(url || '') && new URL(url).href, c = u && s.calendars.find(c => u.startsWith(c.url) && u !== c.url);
  if (!c) throw fail(400, 'That event is not in your calendars.');
  return c;
}
export async function events(from, to) {
  const { dav, calendars } = await open();
  const lists = await Promise.all(calendars.map(async c => (await dav.fetchCalendarObjects({ calendar: c, timeRange: { start: from.toISOString(), end: to.toISOString() } }))
    .flatMap(o => { try { return occurrences(o.data, +from, +to).map(e => ({ ...e, url: o.url, calendar: c.url })); } catch (e) { console.error('Skipped an unreadable event', e.message); return []; } })));
  return { calendars: calendars.map(c => ({ url: c.url, name: nameOf(c), color: /^#[0-9a-f]{6}/i.exec(c.calendarColor || '')?.[0] || '#B6A8D6' })), events: lists.flat() };
}
const known = was => { if (!was) throw fail(409, 'LifeOS was updated. Reload the page and try again.'); };   // a page from before `was` existed
export async function add(calendar, fields) {
  const { dav, calendars } = await open(), c = calendars.find(c => c.url === calendar), uid = randomUUID();
  if (!c) throw fail(400, 'Choose one of your calendars.');
  check(await dav.createCalendarObject({ calendar: c, filename: `${uid}.ics`, iCalString: create(uid, fields) }));
}
// was: the event as the page showed it. The version read here goes out with the write, so a change in between is refused too.
export async function change(url, was, fields) {
  known(was);
  const s = await open(), calendar = inside(s, url);
  const [o] = await s.dav.fetchCalendarObjects({ calendar, objectUrls: [url] });
  if (!o?.data) throw fail(404, 'That event no longer exists.');
  const data = edit(o.data, fields);
  if (!data) throw fail(400, 'Repeating events can only be changed in Apple Calendar.');
  if (!o.etag || !still(o.data, was)) throw stale();
  check(await s.dav.updateCalendarObject({ calendarObject: { url, etag: o.etag, data } }));
}
export async function remove(url, was) {
  known(was);
  const s = await open(), calendar = inside(s, url);
  const [o] = await s.dav.fetchCalendarObjects({ calendar, objectUrls: [url] });
  if (!o?.data) throw fail(404, 'That event no longer exists.');
  if (/^(RRULE|RDATE|RECURRENCE-ID)/m.test(o.data.split('BEGIN:VEVENT').slice(1).join())) throw fail(400, 'Repeating events can only be deleted in Apple Calendar.');
  if (!o.etag || !still(o.data, was)) throw stale();
  check(await s.dav.deleteCalendarObject({ calendarObject: { url, etag: o.etag } }));
}
