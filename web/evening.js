/* When Today also shows tomorrow: from 6 pm, or earlier once something with a time was on today and none of it is left. So not just after midnight, nor in the morning of an empty day. */
export function evening(events, work, day, now) {
  const at = new Date(now).toTimeString().slice(0, 5), timed = events.filter(e => !e.allDay), due = work.filter(x => x.time && x.day === day), began = new Date(now).setHours(0, 0, 0, 0);
  return at >= '18:00' || (due.length > 0 || timed.some(e => Date.parse(e.start) >= began)) && !timed.some(e => Date.parse(e.end) > now) && !due.some(x => !x.done && x.time > at);
}
