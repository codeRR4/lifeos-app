// Reads and edits iCalendar text. No network.
import ICAL from 'ical.js';

const when = t => t.isDate ? t.toString().slice(0, 10) : t.toJSDate().toISOString();
const ms = t => t.isDate ? Date.parse(t.toString().slice(0, 10) + 'T00:00:00Z') : t.toJSDate().getTime();
const parse = text => new ICAL.Component(ICAL.parse(text));
const DAY = 864e5;

// Every occurrence that touches [from, to). All-day dates are plain YYYY-MM-DD, and their end is the day after the last.
export function occurrences(text, from, to) {
  const all = parse(text).getAllSubcomponents('vevent'), out = [];
  const masters = all.filter(c => !c.hasProperty('recurrence-id')), moved = all.filter(c => c.hasProperty('recurrence-id'));
  const add = (ev, start, end, repeats) => {
    if (ev.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    // A day of slack for all-day events, whose real start depends on the viewer's time zone.
    const slack = start.isDate ? DAY : 0;
    if (ms(start) - slack < to && Math.max(ms(end), ms(start) + 1) + slack > from) out.push({ title: ev.summary || 'Untitled', location: ev.location || '', start: when(start), end: when(end), allDay: start.isDate, repeats, ...ev.component.hasProperty('attendee') && { guests: true } });
  };
  for (const c of masters) {
    const exceptions = moved.filter(m => m.getFirstPropertyValue('uid') === c.getFirstPropertyValue('uid'));
    const ev = new ICAL.Event(c, { exceptions });
    if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate, false); continue; }
    const it = ev.iterator();
    // shortcut: walks from the first occurrence, fine up to 20,000 repeats; jump ahead if a calendar ever needs more
    for (let n = 0, t; n < 20000 && (t = it.next()) && ms(t) - DAY < to; n++) { const d = ev.getOccurrenceDetails(t); add(d.item, d.startDate, d.endDate, true); }
  }
  const uids = new Set(masters.map(c => c.getFirstPropertyValue('uid')));
  for (const c of moved) if (!uids.has(c.getFirstPropertyValue('uid'))) { const ev = new ICAL.Event(c); add(ev, ev.startDate, ev.endDate, true); }   // invited to one date only
  return out;
}

const time = (v, allDay) => allDay ? ICAL.Time.fromDateString(v) : ICAL.Time.fromJSDate(new Date(v), true);
function fill(c, { title, start, end, allDay, location }) {
  for (const p of ['dtstart', 'dtend', 'duration']) c.removeAllProperties(p);
  for (const [name, v] of [['dtstart', start], ['dtend', end]]) { const p = new ICAL.Property(name); p.setValue(time(v, allDay)); c.addProperty(p); }
  if (title !== undefined) {   // a move sends only the times
    c.updatePropertyWithValue('summary', title);
    if (location) c.updatePropertyWithValue('location', location); else c.removeAllProperties('location');
  }
  c.updatePropertyWithValue('dtstamp', ICAL.Time.now());
}
export function create(uid, fields) {
  const cal = new ICAL.Component('vcalendar'), c = new ICAL.Component('vevent');
  cal.updatePropertyWithValue('version', '2.0'); cal.updatePropertyWithValue('prodid', '-//LifeOS//EN');
  c.updatePropertyWithValue('uid', uid); fill(c, fields); cal.addSubcomponent(c);
  return cal.toString();
}
// Is the event still what the page showed? was holds its times, and from the form also its name and place, as occurrences() gives them.
export function still(text, was) {
  const e = new ICAL.Event(parse(text).getFirstSubcomponent('vevent')), now = { title: e.summary || 'Untitled', location: e.location || '', start: when(e.startDate), end: when(e.endDate) };
  return !!was?.start && !!was.end && Object.keys(was).every(k => was[k] === now[k]);
}
// Changes only what the form shows; notes, alerts and guests in the original stay.
export function edit(text, fields) {
  const cal = parse(text), [c, ...more] = cal.getAllSubcomponents('vevent');
  if (more.length || c.hasProperty('rrule') || c.hasProperty('rdate') || c.hasProperty('recurrence-id')) return null;   // repeating events are view only here
  fill(c, fields); c.updatePropertyWithValue('sequence', (c.getFirstPropertyValue('sequence') || 0) + 1);
  return cal.toString();
}
