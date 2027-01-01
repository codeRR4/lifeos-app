/* A day and a time typed with a new reminder: "Call the bank tomorrow 5pm". Careful before clever: only at the end or the start of the text, and in doubt the words stay in the title. */
export const WEEK = 'mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?';
export const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], N = `[1-9]\\d{0,2}|an?|${COUNT.slice(1).join('|')}`;
const ORD = '\\d{1,2}(?:st|nd|rd|th)', TOMORROW = 'tomm?orr?ow|tmrw|tmr|tmw|tomoz|2moro', PARTS = 'morning|arvo|afternoon|evening|night';
const DATE = `(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s*(?:of\\s+)?(?:${MONTH})(?:,?\\s+20\\d\\d)?|(?:${MONTH})\\s*\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+20\\d\\d)?|\\d{1,2}/\\d{1,2}/(?:20)?\\d\\d|20\\d\\d-\\d\\d-\\d\\d|the\\s+${ORD}`;
const PRE = '(?:due\\s+)?(?:(?:on|by)\\s+)?', NAMED = `(?:(?:this|next|nxt)\\s+)?(?:${WEEK})|today|${TOMORROW}`;
const PARTDAY = `${PRE}(?:(?:${NAMED}|this)\\s+(?:${PARTS})|tonight)`;
// 5/2 and 20th need a weekday, "due" or "the": alone they are a score, a sum or a birthday.
const DAY = `${PARTDAY}|due\\s+\\d{1,2}/\\d{1,2}|${PRE}(?:(?:${WEEK}),?\\s+(?:${DATE}|\\d{1,2}/\\d{1,2}|${ORD})|${DATE}|${NAMED}|(?:the\\s+)?day\\s+after\\s+(?:${TOMORROW}))|in\\s+(?:${N})\\s*(?:days?|weeks?)`;
export const TIME = `(?:due\\s+)?(?:(?:(?:at|by)\\s+|@\\s*)?(?:noon|midday|(?:1[0-2]|0?[1-9])(?:[:.]?[0-5]\\d)?\\s*[ap]\\.?m\\.?|(?:[01]?\\d|2[0-3]):[0-5]\\d|(?:1[0-2]|[1-9])\\s+o['’]?clock)|(?:at\\s+|@\\s*)(?:[01]?\\d|2[0-3]))`;
const SOON = `in\\s+(?:${N})\\s*(?:hours?|hrs?|minutes?|mins?)`;
// bare is a time only at the end of the text, right after a part of a day: "friday night 8".
const PART = { day: DAY, time: TIME, soon: SOON, partday: PARTDAY, bare: '1?\\d(?::[0-5]\\d)?' };
const SHAPES = [['day', 'time'], ['time', 'day'], ['soon'], ['day'], ['time']];
const both = kinds => kinds.map(k => `(${PART[k]})`).join('[\\s,]+');
const ENDS = [['partday', 'bare'], ...SHAPES].map(k => [k, new RegExp(`(?:^|[\\s,;:])${both(k)}([\\s.,;!?\\p{Extended_Pictographic}\\p{Emoji_Modifier}\u200d\ufe0f]*)$`, 'iu')]), STARTS = SHAPES.map(k => [k, new RegExp(`^${both(k)}(?=[\\s,;:])`, 'iu')]);
const find = (list, s, not) => { for (const [k, re] of list) { const m = !k.some(not) && s.match(re); if (m) return [k, m]; } };   // the longest first
// Words that belong to what follows them: "before Friday", "every Friday", "9am to 5pm", "Black Friday", "where I sat".
export const HOLDS = /(?:^|\s)(?:an?|the|and|or|to|till?|until|from|since|before|b4|after|for|of|with|about|re|between|than|every|each|first|second|other|following|last|some|is|are|was|were|my|our|your|i|we|he|she|they|who|mrs?|ms|dr|prof|black|good|easter|cyber|super|(?:a|the|next|nxt|this|every|\d+|two)\s+(?:weeks?|wks?|weekend|wkend|month|fortnight))$|[-–—/&+]$/i;
const COUNTED = /(?:^|\s)(?:chapter|ch|page|pages|part|week|wk|unit|version|room|step|no|number|level|question|section|module)$/i;   // "Read chapter 5 May" is not the fifth of May
export const FOLLOWS = /^\s*(?:(?:morning|afternoon|arvo|evening|night|week|wk|fortnight|to|till?|until|and|or|is|was)\b|[-–—/&+])/i;   // "Friday night dinner", "Monday to Friday"
const WEAK = /^(?:sat|sun|wed|noon|midday|(?:at\s+|@\s*)\d+|(?:\d.*)?(?:may|mar(?:ch)?)(?:[\s\d].*)?)$/i;   // at the start these can be something else: "Sat exam prep", "March 5 miles"
// Anything that could be a day. With only a time understood, it would be saved confidently on the wrong one.
const LOOKS = new RegExp(`(?<![a-z])(?:(?:${WEEK})s?|(?:2|to?)m+[orw]+z?s?|[a-z]*(?<!birth|holi|b)days?|daily|\\d+\\s*[dw]|(?:to|mid)?nights?|fortnight(?:s|ly)?|mornings?|arvos?|afternoons?|evenings?|(?:week|wk)(?:end)?s?|weekly|month(?:s|ly)?|eve|next|eod|christmas|xmas|easter|nye|jan(?:uary)?|feb(?:ruary)?|mar|apr(?:il)?|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:may|march)\\s*\\d+|(?:in|of)\\s+(?:may|march)|on\\s+(?:the\\s+)?\\d+)(?![a-z])|\\d\\s*(?:st|nd|rd|th|may|march)(?![a-z])|\\d[-/.]\\d`, 'i');

// The words an address brings for a new reminder: "#new=Call%20mum". '' for "#new" alone, nothing for any other address. Anyone can write one, so what cannot be decoded stays as it is and the length is the field's own.
export const given = hash => hash.match(/^#new(?:=|$)([^]*)/)?.[1].replace(/(?:%[\da-f]{2})+/gi, s => { try { return decodeURIComponent(s); } catch { return s; } }).replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 300).replace(/[\ud800-\udbff]$/, '');

export const plus = (day, n) => new Date(Date.parse(`${day}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const weekday = day => new Date(`${day}T12:00Z`).getUTCDay();
export const nth = (list, s) => list.indexOf(s.slice(0, 3).toLowerCase());
const count = s => +s || Math.max(1, COUNT.indexOf(s.toLowerCase()));
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// The day the words name, or nothing when there is no such day.
function dayOf(s, today) {
  let m;
  if (new RegExp(`today|tonight|this\\s+(?:${PARTS})$`, 'i').test(s)) return today;
  if (new RegExp(TOMORROW, 'i').test(s)) return plus(today, /day\s+after/i.test(s) ? 2 : 1);
  if (m = s.match(new RegExp(`^in\\s+(${N})\\s*([dw])`, 'i'))) return plus(today, count(m[1]) * (/w/i.test(m[2]) ? 7 : 1));
  const wd = s.match(new RegExp(`(?:^|\\s)(${WEEK})(?=[\\s,]|$)`, 'i')), n = wd && nth(DAYS, wd[1]), months = [today.slice(0, 7), plus(`${today.slice(0, 7)}-28`, 9).slice(0, 7)];
  let d, mo, y;
  if (m = s.match(/(\d+)\/(\d+)(?:\/(\d+))?/)) [d, mo, y] = [m[1], m[2], m[3] && 2000 + m[3] % 100];
  else if (m = s.match(/(20\d\d)-(\d\d)-(\d\d)/)) [, y, mo, d] = m;
  else if (m = s.match(new RegExp(`(?<![a-z])(${MONTH})(?![a-z])`, 'i'))) { mo = nth(MONTHS, m[1]) + 1; y = s.match(/20\d\d$/)?.[0]; d = s.match(/(?<!\d)(\d{1,2})(?!\d)/)[1]; }
  else if (m = s.match(/(\d+)(?:st|nd|rd|th)/i)) d = m[1];
  else return plus(today, (n - weekday(today) + 6) % 7 + 1);
  for (const month of mo ? (y ? [y] : [+today.slice(0, 4), +today.slice(0, 4) + 1]).map(y => `${y}-${String(mo).padStart(2, '0')}`) : months) {
    const day = `${month}-${String(d).padStart(2, '0')}`, t = new Date(`${day}T12:00Z`);
    if (+t && t.toISOString().slice(0, 10) === day && day >= today) return !wd || weekday(day) === n ? day : undefined;
  }
}
// The time, or nothing when it could be morning or evening. Without am or pm, 1 to 5 is the afternoon and 6 to 9 stays unsure; 10 and later, or 05:30, are read as written.
export function timeOf(s, after, part) {
  if (/noon|midday/i.test(s)) return '12:00';
  const [, hh, mm = '00', ap] = s.match(/(\d{1,2}?)(?:[:.]?([0-5]\d))?(?!\d)\s*([ap])?/i); let h = +hh;
  if (ap) h = h % 12 + (/p/i.test(ap) ? 12 : 0);
  else if (/night|evening/i.test(part)) { if (h < 5 || h === 12) return; if (h < 12) h += 12; }
  else if (/arvo|afternoon/i.test(part)) { if (h > 6 && h < 12) return; if (h < 7) h += 12; }
  else if (/morning/i.test(part)) { if (h > 11) return; }
  else if (h && h < 10 && hh[0] !== '0') { if (h > 5 || !after && !/at|by|@|clock/i.test(s)) return; h += 12; }   // "John 3:16" is not a time
  return `${String(h).padStart(2, '0')}:${mm}`;
}

// What a reminder's text says: { title, due, time }, or nothing when no day or time was understood. today is 2027-01-13, now is 10:20.
// start: the day the form opened on, kept when only a time was typed. set: a date or time chosen by hand; words that say something else stay in the title.
export function words(text, today, now, start = today, set = {}) {
  let title = text.trim(), due, time, took = false;
  const fits = (k, v) => set[k] === undefined || set[k] === v;
  for (const end of [true, false]) {
    const hit = find(end ? ENDS : STARTS, title, k => due && k !== 'time' || time && k !== 'day'); if (!hit) continue;
    const [kinds, m] = hit;
    const parts = m.slice(1, kinds.length + 1), at = kinds.findIndex(k => /day/.test(k)), day = parts[at], clock = kinds[0] !== 'soon' && parts.find((_, i) => i !== at), part = day?.match(new RegExp(`(?:to)?(?:${PARTS})$`, 'i'))?.[0].toLowerCase(), alone = parts.length === 1;
    const rest = (end ? title.slice(0, m.index) : title.slice(m[0].length)).trim(), bare = rest.replace(end ? /[\s,;:]+$/ : /^[\s,;:]+/, '');
    if (!/[\p{L}\p{N}]/u.test(bare)) return;   // the title is never empty
    const twice = find(end ? ENDS : STARTS, bare, () => false);   // "Gym Monday, Friday"
    if (end) { if (twice || HOLDS.test(bare) || /^\d+(?![\d:.]|\s*[ap]\.?m)/i.test(parts[0]) && COUNTED.test(bare)) return; }
    else if (twice || FOLLOWS.test(rest) || alone && WEAK.test(parts[0]) && !/^[,;:]/.test(rest) || alone && part && part !== 'tonight') continue;
    let d = day && dayOf(day, today), t = clock && timeOf(clock, at === 0, part);
    if (day && !d || t < '12:00' && /night|evening/i.test(part)) return;   // "tonight 1am" is tomorrow, or a slip
    if (kinds[0] === 'soon') {
      const min = +now.slice(0, 2) * 60 + +now.slice(3) + count(parts[0].match(new RegExp(`^in\\s+(${N})`, 'i'))[1]) * (/h(?:ou)?rs?$/i.test(parts[0]) ? 60 : 1);
      d = plus(today, Math.floor(min / 1440)); t = `${String(Math.floor(min % 1440 / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      if (!fits('due', d) || !fits('time', t)) continue;
    }
    if (d && !fits('due', d)) d = undefined;
    if (t && !fits('time', t)) t = undefined;
    if (!d && !t) continue;
    const left = parts.map((x, i) => kinds[i] === 'soon' ? '' : i === at ? (d ? t || part === 'tonight' ? '' : part : x) : t ? '' : x).filter(Boolean);   // "Footy sat arvo" keeps the arvo until a time says it better
    title = (end ? [bare, ...left] : [...left, bare]).join(' ');
    const tail = end && m.at(-1).replace(/[\s.,;]/g, ''); if (tail) title += /^[!?]/.test(tail) ? tail : ` ${tail}`; due ||= d; time ||= t; took = true;
  }
  if (!took || !due && set.due === undefined && LOOKS.test(title)) return;
  if (/^\p{Lu}/u.test(text.trim())) title = title.replace(/^\p{Ll}(?=[^\p{Lu}\s]*(?:\s|$))/u, c => c.toUpperCase());   // "Tomorrow call the bank", but not iPhone
  if (!due) due = set.due ?? (time && start === today && time <= now ? plus(today, 1) : start);
  return { title, due, time: time || '' };
}
