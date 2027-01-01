import '/sync.js';
import { merge3 } from '/merge.js';
import { ME } from './me.js';
import { use, setPlan, lastWeek, inProgram, GOAL, START_KG, TARGET_KG, iso, toDate, addDays, daysBetween, session, TASK, tasksFor, doneCount, setGoal, keepRun, isClosed, status, enforce, concede, excuse, best, fresh, validState, bodyAt, sessionsOf, target, LIFTS, PROGRAM, MUSCLES } from './logic.js';
import { pour, glasses } from './water.js';
import { RECIPES, SNACKS, dayTarget, dayFood, lunchOn } from './food.js';
import { pc, heat, firstLog, figure as drawFigure, bodyFigs, yearOf, yearGrid } from './progress.js';

const demo = globalThis.habitsDemo;          // set only by the prototype
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const nice = d => toDate(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const KEY = 'lifeos-habits', FOOD = 'nomsflow_v2_au_state';   // the second belongs to Food: web/meals.js writes the lunch and snacks there and save() today's water (water.js), nothing else does

/* storage: text in localStorage, pictures in IndexedDB. web/sync.js copies the text to the server. */
const parse = raw => { try { const s = JSON.parse(raw); if (validState(s)) return { ...s, lifts: s.lifts ?? [] }; } catch {} };
const read = () => {
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  const s = parse(raw); if (s) return s;
  localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw);   // never overwrite data we could not read
  return fresh();
};
const readAim = () => { try { return dayTarget(demo ? null : JSON.parse(localStorage.getItem(FOOD))?.goals); } catch { return dayTarget(); } };
const mem = new Map();
const idb = demo ? null : new Promise((ok, no) => {
  const r = indexedDB.open(KEY, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('pics');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const pics = async (mode, fn) => {
  const store = (await idb).transaction('pics', mode).objectStore('pics');
  return new Promise((ok, no) => { const r = fn(store); store.transaction.oncomplete = () => ok(r.result); store.transaction.onabort = store.transaction.onerror = () => no(store.transaction.error); });
};
const putPic = async (k, v) => { if (!demo) await pics('readwrite', s => s.put(v, k)); mem.set(k, v); if (!demo) cloudPic(k, v).catch(() => {}); };   // a failed upload is retried by syncPics
const dropPic = async k => { if (!demo) await cloudPic(k, null); if (!demo) await pics('readwrite', s => s.delete(k)); mem.delete(k); };
// A picture never changes once added, so its server copy is either the picture or null for deleted.
const cloudPic = async (k, value) => {
  const { rev } = await LifeOS.api(`/api/docs?key=pic-${k}`);
  await LifeOS.put(`pic-${k}`, rev, value);
};
async function syncPics() {
  const cloud = new Map((await LifeOS.api('/api/docs?list=pics')).map(r => [r.key.slice(4), r]));
  for (const [k, r] of cloud) {
    if (r.gone) { if (mem.has(k)) { await pics('readwrite', s => s.delete(k)); mem.delete(k); } }
    else if (!mem.has(k)) { const { value } = await LifeOS.api(`/api/docs?key=pic-${k}`); await pics('readwrite', s => s.put(value, k)); mem.set(k, value); }
  }
  for (const [k, v] of mem) if (!cloud.has(k)) await cloudPic(k, v);
}
async function loadPics() {
  const [ks, vs] = [await pics('readonly', s => s.getAllKeys()), await pics('readonly', s => s.getAll())];
  ks.forEach((k, i) => mem.set(k, vs[i]));
}
const shrink = async file => {
  const b = await createImageBitmap(file), k = Math.min(1, 1100 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .82);
};

let S = use(demo ? demo.state('mid') : read()), aim = readAim(), met = JSON.stringify(S);   // met: what this page and the storage last had in common
// Brings in what Today, another window or the sync has stored since. What only this page has stays: work a full storage refused.
// Who calls it draws at once, so that S and the screen agree before the next key or press.
let composing = false;   // Japanese, Chinese or accents being put together: the field must not be touched
const news = () => { const raw = demo ? null : localStorage.getItem(KEY); return raw && raw !== met && parse(raw) ? raw : null; };
const take = () => {
  const raw = !composing && news(); if (!raw) return false;
  const stored = parse(raw); S = use(keepRun(merge3(parse(met), S, stored), stored)); met = raw; return true;
};
// Draws around the person typing: the same field, what is typed and not saved yet, and the caret come back.
function show() {
  const a = typing() && document.activeElement, old = a && a.value, p = a && a.selectionStart, back = [...document.querySelectorAll('textarea[id],input[id]:not([type=checkbox],[type=range],[type=file])')].filter(x => x.value !== x.defaultValue);
  render();
  for (const x of back) { const el = document.getElementById(x.id); if (el && el.defaultValue === x.defaultValue) el.value = x.value; }   // another default: it was saved, and S knows better
  if (!a) return;
  if (a.id === 'note-yesterday') { const b = [...document.querySelectorAll(`[data-do=edit][data-d="${a.dataset.d}"]`)].find(b => !b.closest('[inert]')); if (b) { const f = b.closest('details'); if (f) f.open = true; DO.edit(b); } }   // its folder is closed after a redraw, and a field in there takes no focus
  const el = document.getElementById(a.id); if (!el) return;
  el.focus({ preventScroll: true });
  if (p !== null) { const n = el.value.startsWith(old.slice(0, p)) ? p : Math.max(0, el.value.length - old.length + p); el.setSelectionRange(n, n); }   // number and date fields have no caret to read
  if (el.dataset.lift) el.addEventListener('blur', () => { if (el.isConnected) logLift(el.dataset.lift, +el.dataset.set); }, { once: true });   // sets are saved on change, and the browser no longer sees one
}
const meet = () => { const had = take(); if (had) show(); return had; };
let owed = false;   // never redraw over something being typed
const typing = () => document.activeElement?.matches('textarea,input:not([type=checkbox],[type=range],[type=file])');
const redraw = () => { if (typing()) owed = true; else { owed = false; render(); } };
const now = () => demo ? demo.now() : new Date();
let today = iso(now()), closing = false, timer, seen = null, dayAt = null, picked = null, split = null, worked = {}, choice = {};
const state = () => S.broke ? { phase: 'reset', count: 0 } : status(S, today);
const larder = () => { try { return JSON.parse(localStorage.getItem(FOOD)); } catch { return null; } };
// Water changed here since the last save goes to Food too, and what Food knows comes back. typed: a key in a text field, so Food, which is large, is not read for nothing.
let full = false, byHand;   // full: it did not fit, so only the next press tries again. byHand: the day whose water goal was ticked or unticked, and which
const save = typed => {
  if (demo || composing && news()) return;
  const had = take(), was = JSON.parse(met).days[today] ?? {}, cups = glasses(S.days[today]), before = structuredClone(S.days[today]);
  const tick = byHand?.d === today && !!S.days[today]?.done.water === byHand.on ? byHand.on : undefined;   // a tick that could not be saved may have been changed since, or be yesterday's
  const food = today === iso(new Date()) && !(typed && cups === glasses(was)) && larder(), both = food && pour(food, S, today, { was, tick }), raw = JSON.stringify(S);
  try {
    localStorage.setItem(KEY, raw); met = raw; full = false; byHand = undefined; LifeOS.changed('habits');
    if (both?.food) { localStorage.setItem(FOOD, JSON.stringify(food)); LifeOS.changed('food'); }   // if only this fails, Food gets the drinks from Habits later
  } catch { full = true; if (met !== raw) { if (before) S.days[today] = before; else delete S.days[today]; } toast('Could not save. Storage on this device is full or blocked.'); }
  if (had || glasses(S.days[today]) !== cups) show();
};
const day = (d = today) => (S.days[d] ??= { done: {} });
let toastT; const toast = m => { $('#toast').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').textContent = '', 4500); };

const task = (t, d) => TASK[t](d, aim).map(esc);
const SIDES = ME.sides;

/* The voice: hard on the choice, never on the body or the person. */
function voice(st) {
  const h = now().getHours(), left = tasksFor(today).length - doneCount(S.days[today], today), n = st.count + 1, top = best(S);
  if (st.phase === 'before') return ME.say.before;
  if (st.phase === 'settle') return `${nice(st.date)} is still open. Tick what you did and forgot to log. If it isn’t complete by midnight tonight, you go back to 0.`;
  if (st.phase === 'reset') return S.broke.len ? `${plural(S.broke.len, 'day')} gone. ${nice(S.broke.date)} ended with work undone, and that was your call. Start again today.` : `${nice(S.broke.date)} ended with work undone. You are still at 0. Start today.`;
  if (st.phase === 'held') return 'Today is on hold. Rest properly. Your run is safe and picks up where you left it.';
  if (st.phase === 'finished') return ME.say.finished(GOAL);
  if (st.phase === 'closed') return top && st.count > top && st.count - 1 === top ? `${st.count} days. That is further than you have ever gone. You have never been here before.` : `Day ${st.count} is closed. You said you would and you did.`;
  if (h >= 20 && left) return `${plural(left, 'task')} between you and a clean day. ${ME.say.late}`;
  if (n === 1) return st.count === 0 && S.chains.length > ME.chains.length ? 'Back to one. You know what this costs now, so make it the last time.' : ME.say.first;
  if (n < 8) return 'Excitement gets you through the first week. Build the routine before it runs out.';
  if (n < 22) return `You are ${n - 1} in. The novelty is gone and the work is the same. Do it anyway.`;
  if (n < 50) return `You have ${n - 1} days in the bank and no wish to earn them twice. Skip one task tonight and tomorrow is day one.`;
  if (n <= top) return `${ME.say.near} You are ${plural(top - n + 1, 'day')} from beating that version of yourself.`;
  return `${top ? 'Past your best. ' : ''}${plural(GOAL - n + 1, 'day')} left, today included. ${ME.say.past}`;
}

/* Bars of steel, one per closed day. Today's bar heats up as tasks close. */
function bars(st) {
  const frac = st.phase === 'open' ? doneCount(S.days[today], today) / tasksFor(today).length : 0, top = best(S);
  const marks = [...ME.marks.filter(n => Math.abs(top - n) > GOAL * .08).map(n => [n, n]), [top, `${top} last best`], [GOAL, GOAL]].sort((a, b) => a[0] - b[0]).filter(([n]) => n > 0 && n <= GOAL && (n === GOAL || GOAL - n > GOAL / 15));
  return `<div class="run ${closing ? 'closing' : ''}" role="img" aria-label="${st.count} of ${GOAL} days closed.${top ? ` Last best, ${top}.` : ''}"><div class="bars${GOAL > 120 ? ' long' : ''}">${Array.from({ length: GOAL }, (_, i) => `<i class="${st.phase === 'reset' && i < S.broke.len ? 'lost' : i < st.count ? 'done' : i === st.count && ['open', 'settle', 'held'].includes(st.phase) ? 'now' : ''}${i === top - 1 ? ' top' : ''}${closing && i === st.count - 1 ? ' new' : ''}" style="--i:${i};--p:${frac}"></i>`).join('')}</div>
    <div class="marks">${marks.map(([n, t]) => `<span style="left:${(n - .5) / GOAL * 100}%">${t}</span>`).join('')}</div></div>`;
}

const small = matchMedia('(max-width:979px)');   // phones and tablets get the swipe layout
const roomy = matchMedia('(min-width:700px) and (min-height:700px)');   // a tablet held upright: the year fits there, not on a phone
const stage = () => $(small.matches ? '#hero-m' : '#hero');
const headline = st => ({ before: ['Days until day one', st.until], reset: ['Reset to', 0], settle: ['Unanswered, day', st.count + 1], open: ['Day', st.count + 1], closed: ['Closed, day', st.count], held: ['On hold after day', st.count], finished: ['Finished, day', GOAL] })[st.phase];
function hero(st) {
  if (small.matches) {
    if ($('#mini')) $('#mini').innerHTML = figure(bodyAt(S, today), today, 't');
    return stage() && figureHero();
  }
  if (tab() === 'body') return figureHero();
  if (tab() !== 'today') return $('#hero').innerHTML = '';
  const b = bodyAt(S, today), [label, num] = headline(st);
  $('#hero').innerHTML = `<h1 class="count"><span>${label}</span><b>${num}</b></h1><p class="say">${esc(voice(st))}</p>
    <a class="mini" href="#body">${figure(b, today)}<div class="figs">${bodyFigs(S, b)}</div></a>${bars(st)}`;
}
/* Countdown to midnight on a 24-hour dial. The lit arc is the day you have left, and it burns down to 12 am at the top. */
$('#ticks').innerHTML = Array.from({ length: 24 }, (_, i) => `<path d="M0 ${i % 6 ? -48 : -44}V-53" transform="rotate(${i * 15})" ${i ? '' : 'class="mid"'}/>`).join('');
function tick() {
  const st = state(), d = now(), gone = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(), s = 86400 - gone, two = n => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), live = ['open', 'settle', 'reset'].includes(st.phase);
  $('#led').textContent = `${two(h)}:${two(m)}:${two(s % 60)}`;
  $('#hand').setAttribute('transform', `rotate(${gone / 240})`);
  $('#sec').setAttribute('transform', `rotate(${(gone % 60) * 6})`);
  $('#arc').setAttribute('stroke-dasharray', `${s / 60} 1440`); $('#arc').setAttribute('stroke-dashoffset', -gone / 60);
  $('#until').textContent = { before: `Starts ${nice(S.start)}`, open: '', reset: '', settle: 'to settle yesterday', closed: 'Today is closed', held: 'On hold', finished: 'Finished' }[st.phase];
  $('#timer').dataset.state = !live ? 'calm' : s <= 10800 ? 'alarm' : 'live';
  $('#timer').setAttribute('aria-label', `${h} hours ${m} minutes until midnight`);
}

/* The body: muscles run cold to hot, reaching full heat at +25% strength. Fat fills out the outline, most at the belly, thighs and face. */
const one = l => LIFTS[l.id][1] === 'body' ? `${l.reps} with ${l.kg}` + '\u00a0kg\u00a0help' : `${l.kg}\u00a0kg\u00a0×\u00a0${l.reps}`;
const setsOf = sets => sets.length > 1 && sets.every(l => l.kg === sets[0].kg) ? one({ ...sets[0], reps: sets.map(l => l.reps).join(' and ') }) : sets.map(one).join(', ');
const firstDay = () => firstLog(S) ?? today;
const figure = (b, date, k) => drawFigure(S, b, date, k, worked, picked);
const KEY_BAR = `<div class="key"><i></i><div><span>Cold: your first set</span><span>+12%</span><span>Hot: +25% stronger</span></div><p>Grey: nothing logged. White outline: trained that day. Pale line: your starting shape.</p></div>`;
const detail = (b, m) => Object.entries(b.lifts).filter(([id]) => LIFTS[id][2].includes(m)).map(([id, l]) => l.n > 1 ? `${LIFTS[id][0]}: ${one(l.first)}, now ${one(l.now)}` : `${LIFTS[id][0]}: ${one(l.now)} to beat`);
const TRAINED = new Set(Object.values(LIFTS).flatMap(l => l[2]));
function bodyWords(b) {
  const lost = Math.round((bodyAt(S, firstDay()).kg - b.kg) * 10) / 10, ranked = Object.entries(b.gain).sort((a, c) => c[1] - a[1]), [top] = ranked, low = ranked.at(-1);
  const title = !ranked.length && !S.log.length ? 'Nothing proven yet' : Math.abs(lost) < .1 ? 'Where you start' : `${Math.abs(lost)} kg ${lost > 0 ? 'lighter' : 'heavier'}`;
  if (picked) return [title, `${MUSCLES[picked]}${b.gain[picked] == null ? TRAINED.has(picked) ? ': no lifts logged. It stays grey until you train it.' : ': nothing in your program trains this directly.' : ` ${pc(b.gain[picked])}. ${detail(b, picked).join('. ')}.`}`];
  if (!ranked.length) return [title, 'Every muscle is grey until you log a lift, and it only heats up when you beat your first set.'];
  if (top[1] < .005) return [title, 'You have set your baseline. Beat it and the muscles start to heat up.'];
  return [title, `Strongest gain: ${MUSCLES[top[0]].toLowerCase()}, ${pc(top[1])}. Weak link: ${MUSCLES[low[0]].toLowerCase()}, ${pc(low[1])}. Do the weak one first next session.`];
}
function figureHero() {
  const a = firstDay(), span = Math.round((toDate(today) - toDate(a)) / 864e5), date = seen ?? today, b = bodyAt(S, date), [h, p] = bodyWords(b);
  stage().innerHTML = `<div id="stage">${figure(b, date)}</div>
    ${span > 0 ? `<label class="replay"><span>${nice(a)}</span><input type="range" id="replay" min="0" max="${span}" value="${Math.round((toDate(date) - toDate(a)) / 864e5)}" aria-label="Replay your body from the first log to today"><span id="when">${date === today ? 'Today' : nice(date)}</span></label>` : ''}
    ${KEY_BAR}<div class="words"><h1>${h}</h1><p class="say">${p}</p></div>`;
  worked = {};
}
// Dragging redraws the figure and words only, so the slider keeps its grip.
function replay(n) {
  const a = firstDay(); seen = addDays(a, n); if (seen >= today) seen = null;
  const date = seen ?? today, b = bodyAt(S, date), [h, p] = bodyWords(b);
  $('#stage').innerHTML = figure(b, date); if ($('#when')) $('#when').textContent = seen ? nice(seen) : 'Today'; $('.words h1').textContent = h; $('.words .say').textContent = p;
}
const muscleRows = b => Object.entries(MUSCLES).sort((x, y) => (b.gain[y[0]] ?? -9) - (b.gain[x[0]] ?? -9)).map(([m, name]) => `<li><i style="background:${heat(b.gain[m])}"></i><div><b>${name}</b><span>${detail(b, m).join('<br>') || (TRAINED.has(m) ? 'Not logged' : 'Nothing in your program trains this directly')}</span></div><strong>${b.gain[m] == null ? '–' : pc(b.gain[m])}</strong></li>`).join('');
const lastOf = id => sessionsOf(S, id, addDays(today, -1)).at(-1);
// Under each lift: what to beat, then how today compares once sets go in.
function liftNote(id) {
  const last = lastOf(id), now = S.lifts.filter(l => l.id === id && l.date === today).sort((a, b) => (a.set ?? 1) - (b.set ?? 1));
  if (!last || !now.length) return target(id, last);
  const less = LIFTS[id][1] === 'body', cmp = now.map(l => { const p = last.sets.find(x => (x.set ?? 1) === (l.set ?? 1)); if (!p) return 'extra set'; const kg = Math.round((less ? p.kg - l.kg : l.kg - p.kg) * 10) / 10, r = l.reps - p.reps;
    return [kg && `${kg > 0 ? '+' : '−'}${Math.abs(kg)} kg${less ? (kg > 0 ? ' harder' : ' easier') : ''}`, r && `${r > 0 ? '+' : '−'}${plural(Math.abs(r), 'rep')}`].filter(Boolean).join(', ') || 'matched'; });
  return now.map((l, i) => `Set ${l.set ?? 1}: ${cmp[i]}`).join('. ');
}
function logLift(id, set) {
  const kgEl = $(`#k-${id}-${set}`), repEl = $(`#n-${id}-${set}`), reps = Math.round(+repEl.value), name = LIFTS[id][0], body = LIFTS[id][1] === 'body';
  const old = S.lifts.findIndex(l => l.id === id && l.date === today && (l.set ?? 1) === set);
  if (!reps) { if (old < 0) return; S.lifts.splice(old, 1); }
  else {
    // Weight left blank means the same as the greyed-out number in the box.
    if (kgEl.value === '' && kgEl.placeholder !== '') kgEl.value = kgEl.placeholder;
    if (kgEl.value === '' && !body) { toast('Add the weight for that set.'); return kgEl.focus(); }
    const kg = +kgEl.value;
    if (!(reps > 0 && reps <= 100 && kg >= 0 && kg <= 700) || (!body && !kg)) return toast('Check that set. Those numbers look wrong.');
    const l = { date: today, id, set, kg, reps }, before = bodyAt(S, today);
    for (const m of LIFTS[id][2]) worked[m] = heat(before.gain[m]);
    old < 0 ? S.lifts.push(l) : S.lifts[old] = l;
    if (set === 1) $(`#k-${id}-2`).placeholder = kg;
    const p = lastOf(id)?.sets.find(x => (x.set ?? 1) === set);
    toast(!p ? `${name}: baseline set.` : (body ? kg < p.kg || (kg === p.kg && reps > p.reps) : kg > p.kg || (kg === p.kg && reps > p.reps)) ? `${name}: beat last time.` : `${name}: ${kg === p.kg && reps === p.reps ? 'matched last time.' : 'logged.'}`);
  }
  const after = bodyAt(S, today);
  seen = null; save(); hero(state()); if ($('#muscles')) { $('#muscles').innerHTML = muscleRows(after); $('#body-figs').innerHTML = bodyFigs(S, after); } $(`#p-${id}`).textContent = liftNote(id);
}
function liftRow([label, ids, opt]) {
  const keys = Object.keys(ids), used = S.lifts.filter(l => ids[l.id] != null).sort((a, b) => a.date < b.date ? -1 : 1).at(-1)?.id;
  const id = choice[label] ?? used ?? keys[0], body = LIFTS[id][1] === 'body', last = lastOf(id), past = sessionsOf(S, id, addDays(today, -1)).slice(-6).toReversed();
  const at = n => S.lifts.find(l => l.id === id && l.date === today && (l.set ?? 1) === n);
  const cell = n => { const t = at(n), ghost = (n === 2 && at(1)) || last?.sets.find(l => (l.set ?? 1) === n) || last?.sets[0], g2 = last?.sets.find(l => (l.set ?? 1) === n);
    return `<label>${n === 1 ? 'Set 1' : 'Set 2'}, ${body ? 'help kg' : 'kg'}<input id="k-${id}-${n}" data-lift="${id}" data-set="${n}" type="number" inputmode="decimal" min="0" max="700" step="any" value="${t ? t.kg : ''}" placeholder="${ghost ? ghost.kg : ''}"></label><label>Reps<input id="n-${id}-${n}" data-lift="${id}" data-set="${n}" type="number" inputmode="numeric" min="0" max="100" value="${t ? t.reps : ''}" placeholder="${g2 ? g2.reps : ''}"></label>`; };
  return `<div class="lift"><div><h3>${label}${opt ? '<span> optional</span>' : ''}</h3>${keys.length > 1 ? `<div class="pick" role="group" aria-label="${label}">${keys.map(k => `<button id="c-${k}" data-do="choose" data-slot="${label}" data-id="${k}" aria-pressed="${k === id}">${ids[k]}</button>`).join('')}</div>` : ''}
    <p id="p-${id}" class="note">${liftNote(id)}</p>${past.length ? `<details><summary>Last: ${setsOf(last.sets)}</summary><ul>${past.map(x => `<li><time>${nice(x.date)}</time>${setsOf(x.sets)}</li>`).join('')}</ul></details>` : ''}</div><div class="sets">${cell(1)}${cell(2)}</div></div>`;
}

// Yesterday's entry stays open for a day, so writing it after midnight still counts. Older ones are fixed.
const editYesterday = d => d === addDays(today, -1) ? `<button class="text edit" data-do="edit" data-d="${d}">${S.days[d]?.note ? 'Edit' : 'Write'} yesterday’s entry</button>` : '';
let just = '';
const taskRow = (t, d, n) => {
  const [name, sub] = task(t, d), D = S.days[d], on = !!D?.done?.[t], id = `t-${t}-${d}`;
  let more = '', act = '';
  if (t === 'w1' && d === today) more = !session(d).moves.length ? '' : `<details><summary>See the session</summary><ul>${session(d).moves.map(m => `<li>${m}</li>`).join('')}</ul>${inProgram(session(d).name) ? '<a href="#body">Log your sets</a>' : ''}</details>`;
  if (t === 'water' && d === today) more = `<div class="glass" role="group" aria-label="Water drunk">${[1, 2, 3, 4, 5, 6].map(i => `<button id="g${i}" data-do="water" data-n="${i}" aria-pressed="${(D?.water || 0) >= i}" aria-label="${i / 2} litres">${i / 2}</button>`).join('')}</div>`;
  if (t === 'w1' && d === today && inProgram(session(d).name)) act = '<button class="phone" data-do="go" data-tab="1" data-seg="Log">Log</button>';
  if (t === 'water' && d === today) act = `<div class="phone pour"><button id="pour-less" data-do="pour" data-n="-1" aria-label="Take off 500 ml">−</button><b>${(D?.water || 0) / 2} L</b><button id="pour-more" data-do="pour" data-n="1" aria-label="Add 500 ml">+</button></div>`;
  return `<div class="task t-${t} ${on ? 'on' : ''} ${just === t ? 'just' : ''}"><input type="checkbox" id="${id}" data-t="${t}" data-d="${d}" ${on ? 'checked' : ''}><label for="${id}"><b>${name}</b><span>${sub}</span></label>${act}<i class="mat m-${t}"></i>${more}</div>`;
};
const PLATE = ['red', 'blue', 'yellow', 'green', 'white'];   // bumper plate colours, one folder a week
const weekNow = st => Math.floor(Math.max(0, st.count - (st.phase === 'closed' ? 1 : 0)) / 7);
// One line from the person’s own reasons, a different one each day.
const reason = side => Object.values(S.why)[toDate(today).getDate() % 3][side];

/* Food: flip through lunches, choose one, and add snacks until the day is covered. */
const food = { tab: 'Lunch', see: null, part: 'Ingredients', serves: 1, page: 0 };
const meal = () => lunchOn(S, today);   // null from Saturday until a new one is chosen
const flip = (act, n, names) => `<div class="steps">${[[n - 1, 'Back'], [n + 1, 'Next']].map(([k, w]) => names[k] ? `<button id="${act}-${w}" data-do="${act}" data-n="${k}"><span>${w}</span>${names[k]}</button>` : '<i></i>').join(`<b>${n + 1} of ${names.length}</b>`)}</div>`;
function lunchView() {
  const ids = Object.keys(RECIPES), id = food.see ?? (RECIPES[S.meal] ? S.meal : ids[0]), r = RECIPES[id], on = id === meal();
  const amount = ([q, unit, name]) => `<li><b>${q * food.serves}${unit ? `\u00a0${unit}` : ''}</b>${name}</li>`;
  return `<section class="lunch"><h2>${ME.lunch}</h2>
    <div class="menu" role="group" aria-label="Lunches">${ids.map((k, i) => `<button id="menu-${k}" data-do="recipe" data-n="${i}" aria-pressed="${k === id}">${RECIPES[k].name}${k === meal() ? ' (yours)' : ''}</button>`).join('')}</div>
    <div class="folder white"><span class="tab">${r.name}</span><button class="go cook" data-do="cook" data-id="${id}" ${on ? 'disabled' : ''}>${on ? 'Chosen' : 'Choose'}</button><div class="sheet card ${food.part.toLowerCase()}"><dl class="macros">${[['kcal', r.kcal.toLocaleString('en-AU')], ['protein', `${r.p} g`], ['carbs', `${r.c} g`], ['fat', `${r.f} g`], ['fibre', `${r.fibre} g`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <p class="rich">${r.time}. Rich in ${r.micros}.</p>
      <div class="pick" role="group" aria-label="Show">${['Ingredients', 'Method'].map(p => `<button id="part-${p}" data-do="part" data-part="${p}" aria-pressed="${food.part === p}">${p}</button>`).join('')}<button id="serves" class="serves" data-do="serves">For ${food.serves}. Make it ${food.serves === 1 ? 4 : 1}</button></div>
      ${food.part === 'Ingredients' ? `<ul class="items">${r.items.map(amount).join('')}</ul>` : `<ol>${r.steps.map(x => `<li>${x}</li>`).join('')}</ol><p>${r.keep}</p>`}
      </div></div>
    ${flip('recipe', ids.indexOf(id), ids.map(k => RECIPES[k].name))}</section>`;
}
function snackView() {
  const mine = Array.isArray(S.days[today]?.snacks) ? S.days[today].snacks : [], day = dayFood(meal(), mine, aim), lunch = RECIPES[meal()]?.name ?? 'No lunch chosen this week', all = Object.entries(SNACKS), per = !small.matches ? all.length : innerHeight <= 700 ? 3 : 4;
  const pages = Math.ceil(all.length / per), n = Math.min(food.page, pages - 1);
  return `<section class="snacks"><h2>Snacks around it</h2><div class="sum"><p><b>${day.kcal.toLocaleString('en-AU')}</b> of ${aim.kcal.toLocaleString('en-AU')} kcal</p><p><b>${day.p} g</b> of ${aim.p} g protein</p><i style="--w:${Math.min(1, day.p / aim.p)}"></i></div>
    <p class="soft"><span>${lunch} plus ${mine.length ? plural(mine.length, 'snack') : 'no snacks yet'}. </span>${day.say}</p>
    <div class="picks">${all.slice(n * per, n * per + per).map(([id, x]) => `<button id="snack-${id}" data-do="snack" data-id="${id}" aria-pressed="${mine.includes(id)}"><b>${x.name}</b><span>${x.what}</span><em>${x.kcal} kcal<br>${x.p} g protein</em></button>`).join('')}</div>
    ${pages > 1 ? flip('snackpage', n, Array.from({ length: pages }, (_, i) => `Snacks ${i * per + 1} to ${Math.min(all.length, (i + 1) * per)}`)) : ''}</section>`;
}

/* The year: one stack a day, one block a goal. Pointing at a day, or moving the slider, reads it out. */
function dayWords(d) {
  if (d > today) return ['Still to come', ''];
  if (S.days[d]?.hold) return ['On hold', ''];
  const ts = tasksFor(d);
  return [`${doneCount(S.days[d], d)} of ${ts.length} goals${d === today ? ' so far' : ''}`, `<span class="mats" aria-hidden="true">${ts.map(t => `<i class="mat m-${t} ${S.days[d]?.done?.[t] ? 'on' : ''}"></i>`).join('')}</span>`];
}
const dayRead = d => { const [words, mats] = dayWords(d); return `<b>${words}</b><span>${d === today ? 'Today' : nice(d)}</span>${mats}`; };
function pointAt(d) {
  dayAt = d === today ? null : d;
  $('#day-read').innerHTML = dayRead(d);
  $('.year .at')?.classList.remove('at'); $(`.year [data-day="${d}"]`).classList.add('at');
  const r = $('#day-slide'); if (r && d <= today) { r.value = daysBetween(`${today.slice(0, 4)}-01-01`, d); r.setAttribute('aria-valuetext', `${nice(d)}, ${dayWords(d)[0]}`); }
}

/* The person's own plan, only in a copy where ME.ask is set. What is typed stays in `planDraft` until it is saved. */
let planDraft = null;
const askPlan = () => ME.ask && !S.plan ? `<div class="bar"><p>This is an example plan. Make it yours: how long, and which days.</p><button class="go" id="ask" data-do="plan">Set your plan</button></div>` : '';
function planForm() {
  const v = planDraft ?? { goal: GOAL, kg: START_KG, target: TARGET_KG, ...Object.fromEntries(lastWeek().flatMap((w, i) => [[`n${i}`, w.name], [`t${i}`, w.two]])) };
  const box = (k, rest) => `<input id="pl-${k}" name="${k}" value="${esc(v[k])}" ${rest}>`, num = (k, label, lo, hi, rest = 'required') => `<label>${label}${box(k, `type="number" inputmode="${rest === 'required' ? 'numeric' : 'decimal'}" min="${lo}" max="${hi}" ${rest}`)}</label>`;
  const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `<section class="mine"><h2>Your plan</h2><p>Changes count from today, or from tomorrow once today is closed. Earlier days keep the week they had. Calories and protein are set in Food, under Settings.</p>
    <form class="log" id="plan-form">${num('goal', 'Length of the run, days', 7, 365)}${num('kg', 'Starting weight, kg (optional)', 30, 300, 'step="0.1"')}${num('target', 'Target weight, kg (optional)', 30, 300, 'step="0.1"')}
      <div class="days"><span></span><span>Session</span><span>Second workout (optional)</span>${[1, 2, 3, 4, 5, 6, 0].map(i => `<b>${D[i].slice(0, 3)}</b>${box(`n${i}`, `list="sessions" maxlength="40" required autocomplete="off" aria-label="${D[i]}, session"`)}${box(`t${i}`, `maxlength="60" autocomplete="off" aria-label="${D[i]}, second workout, optional"`)}`).join('')}</div>
      <datalist id="sessions">${[...Object.keys(PROGRAM), 'Run', 'Sport', 'Rest'].map(n => `<option value="${n}">`).join('')}</datalist>
      <p class="soft">Push, Pull and Legs come with their lifts. Any other name is yours to fill.</p><button class="go" id="pl-save">Save plan</button></form></section>`;
}
function savePlan(f) {
  // A week saved from old data could undo a day closed on another device.
  if (!demo && !LifeOS.fresh('habits')) return toast('LifeOS could not read your saved days. Try again in a moment.');
  const v = Object.fromEntries(new FormData(f)), num = k => v[k] === '' ? null : +v[k];
  const no = setPlan(S, today, { goal: num('goal'), kg: num('kg'), target: num('target'), days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [i, { name: v[`n${i}`], two: v[`t${i}`] }])) });
  if (no) return toast(no);
  planDraft = null; save(); render(); toast(S.plan.weeks.some(w => w.date > today) ? 'Plan saved. The new week counts from tomorrow.' : 'Plan saved.');
}

const VIEWS = {
  year() {
    const { y, all, n, full } = yearOf(S, today), at = dayAt ?? today;
    return `<section class="year"><h1 class="count"><span>Day</span><b>${n + 1}</b><span>of ${all.length} in ${y}</span></h1>
      <div class="told"><p id="day-read">${dayRead(at)}</p>
        ${n ? `<label class="replay"><span>1 Jan</span><input type="range" id="day-slide" min="0" max="${n}" value="${at > today ? n : daysBetween(`${y}-01-01`, at)}" aria-label="Day to read" aria-valuetext="${nice(at)}, ${dayWords(at)[0]}"><span>Today</span></label>` : ''}
        <div class="figs"><div><b>${full}</b><span>${full === 1 ? 'day' : 'days'} with every goal met</span></div><div><b>${all.length - n - 1}</b><span>${all.length - n - 1 === 1 ? 'day' : 'days'} left this year</span></div></div></div>
      ${yearGrid(S, today, at)}
      <p class="how">One block is one goal. Solid steel is a day with every goal met. A thin line is a day on hold.</p></section>`;
  },
  today(st) {
    const list = d => `<div class="tasks">${tasksFor(d).map(t => taskRow(t, d)).join('')}</div>`;
    if (st.phase === 'settle') return `<section><h2>Settle ${nice(st.date)}</h2><p>Tick only what you really did. You have until midnight tonight.</p>${list(st.date)}
      <div class="row"><button class="alarm" data-do="concede">I missed it. Back to 0</button><button data-do="hold" data-d="${st.date}">I was ill or injured</button></div></section>`;
    if (st.phase === 'reset') { const { date, len } = S.broke, undone = tasksFor(date).filter(t => !S.days[date]?.done?.[t]).map(t => task(t, date)[0].toLowerCase());
      return `<section class="folder red"><span class="tab">Back to 0</span><div class="sheet"><div><p><b>Unticked on ${nice(date)}</b><br>${undone.join(', ')}</p><p>Eat normally today. No skipped meals and no extra sessions to pay it back.</p></div>
      <div>${len ? `<label for="broke">What did you choose over ${plural(len, 'day')} of work?</label><textarea id="broke"></textarea>` : '<p>Nothing to look back at. Just start.</p><i></i>'}
      <div class="row"><button class="go" data-do="restart">Start day one</button><button data-do="excuse">I was ill or injured</button></div></div></div></section>`; }
    if (st.phase === 'finished') return `<section><h2>What you earned</h2><p class="hand big">${esc(S.why.confidence[1])}</p><p>${esc(S.rewards[GOAL])}. Go and get it.</p></section><section><h2>Next: day ${GOAL + 1} onwards</h2><p>${ME.next}</p></section>`;
    if (st.phase === 'held') return `<section><h2>Recover</h2><p>A held day does not count and does not break your run. If you are in pain or this lasts, see a doctor.</p><button data-do="hold" data-d="${today}">Take today off hold</button></section>`;
    const y = S.days[addDays(today, -1)]?.note, next = addDays(today, 1), before = st.phase === 'before', left = tasksFor(today).length - doneCount(S.days[today], today);
    return `<section><div class="bar"><h2>${before ? 'Practice run' : st.phase === 'closed' ? 'All of it, done' : `${left} to go`}</h2><button class="alarm" data-do="slip">I’m about to slip</button></div>
      ${before ? `<p>This does not count towards the ${GOAL}. See how many you can close anyway.</p>` : ''}
      ${list(today)}
      ${before ? '' : `<button class="text" data-do="hold" data-d="${today}">Ill or injured today</button>`}</section>
    <section class="folder ${PLATE[weekNow(st) % 5]}"><span class="tab">Tonight’s audit</span><div class="sheet">
      <div>${y ? `<p>Last night you told yourself</p><p class="hand">${esc(y)}</p>` : `<p>${st.phase === 'closed' ? 'What today bought you' : 'What today is for'}</p><p class="hand">${esc(reason(1))}</p>`}${editYesterday(addDays(today, -1))}</div>
      <div><label for="note">Where did you fall short of your own standard today, and what will you do about it tomorrow?</label>
      <textarea id="note" data-bind="note" placeholder="Be specific. You will read this in the morning.">${esc(S.days[today]?.note)}</textarea>
      <p>Tomorrow: ${esc(session(next).name.toLowerCase())}. Pack the bag, fill the bottle, put the book by the bed.</p></div></div></section>
    ${before ? `<section><label for="start"><b>Day one</b></label><input type="date" id="start" data-bind="start" value="${S.start}" min="${today}" style="max-width:220px"></section>` : ''}`;
  },
  body() {
    const b = bodyAt(S, today), name = split ?? (inProgram(session(today).name) ? session(today).name : 'Push');
    return `<section><h2>Log your sets</h2><div class="split" role="group" aria-label="Session">${Object.keys(PROGRAM).map(n => `<button id="s-${n}" data-do="split" data-n="${n}" aria-pressed="${n === name}">${n}</button>`).join('')}</div>
      <p class="soft">Two sets to failure, 6 to 10 reps. Grey numbers are last session. Leave the weight blank to repeat it.</p>
      <div class="lifts">${PROGRAM[name].map(liftRow).join('')}</div></section>
    <section><h2>Weigh in</h2>${S.log.filter(l => l.kg != null).length > 1 ? `<svg id="chart" role="img" aria-label="Weight over time${TARGET_KG ? ` against the ${TARGET_KG} kg target` : ''}"></svg>` : '<p>Log your weight twice and your trend appears here. Weigh in three or more mornings a week.</p>'}
      <form class="log" id="log"><label>Weight, kg<input id="l-kg" name="kg" type="number" inputmode="decimal" step="0.1" min="40" max="250"></label><label>Waist, cm<input id="l-waist" name="waist" type="number" inputmode="decimal" step="0.5" min="40" max="200"></label><label>Pull-ups<input id="l-pull" name="pull" type="number" inputmode="numeric" min="0" max="100"></label><button class="go">Save numbers</button></form></section>
    <section><h2>Since your first log</h2><div class="figs" id="body-figs">${bodyFigs(S, b)}</div><ul class="muscles" id="muscles">${muscleRows(b)}</ul></section>
    <section><h2>What the figure can and can’t tell you</h2><p>Heat compares your best set from the last three sessions with your first session, so it shows strength, not muscle size. The fat follows your weight and assumes you keep the muscle you started with${START_KG ? ` at ${START_KG} kg and` : ', at'} about 20% fat. The belly, thighs and face are drawn fuller than life so a few kilos show, and nobody can predict where you will lose it first. Your waist and your own photos are the check.</p></section>`;
  },
  diary(st) {
    const weeks = [], old = Object.keys(S.days).filter(d => d < S.start && (S.days[d].note || doneCount(S.days[d], d))).sort();
    let n = 0;
    for (let d = S.start; d <= today && n <= GOAL; d = addDays(d, 1)) { const held = S.days[d]?.hold, num = held ? 0 : ++n; if (num > GOAL) break; const w = Math.floor((n - (held ? 0 : 1)) / 7); (weeks[w] ??= []).push([d, num]); }
    const entry = ([d, num]) => `<li${d === sought ? ' id="sought" class="full" tabindex="-1"' : ''}><b>${num || '–'}</b><time>${nice(d)}</time><p class="hand">${esc(S.days[d]?.note) || (S.days[d]?.hold ? 'On hold.' : d === today ? 'Not written yet.' : 'Nothing written.')}</p>${editYesterday(d)}<span class="mats" role="img" aria-label="${doneCount(S.days[d], d)} of ${tasksFor(d).length} tasks">${tasksFor(d).map(t => `<i class="mat m-${t} ${S.days[d]?.done?.[t] ? 'on' : ''}"></i>`).join('')}</span></li>`;
    const folder = (c, tabName, items, open, has = items.includes('<li id="sought"')) => `<details class="folder ${c}" name="week" ${has || open && !sought ? 'open' : ''}><summary><span class="tab">${tabName}</span></summary><ol class="entries${has ? ' one' : ''}" data-do="entry">${items}</ol></details>`;
    return `<section><h2>Diary</h2>${weeks.length || old.length ? '' : `<p>Your first folder opens on ${nice(S.start)}. Each night’s audit is filed here, a folder a week.</p>`}
      <div class="cabinet">${weeks.map((w, i) => folder(PLATE[i % 5], `Week ${i + 1}`, w.toReversed().map(entry).join(''), i === weeks.length - 1)).toReversed().join('')}
      ${Array.from({ length: Math.ceil(old.length / 7) }, (_, i) => old.toReversed().slice(i * 7, i * 7 + 7)).map(w => folder('black', `Before this run, from ${toDate(w.at(-1)).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`, w.map(d => entry([d, 0])).join(''))).join('')}
      ${!S.chains.length ? '' : folder('rust', 'Runs you broke', S.chains.map(c => `<li><b>${c.about ? '~' : ''}${c.len}</b><time>${nice(c.end)} ${c.end.slice(0, 4)}</time><p class="hand">${esc(c.why || 'No reason written.')}</p></li>`).toReversed().join(''), !weeks.length)}</div></section>`;
  },
  why() {
    const board = [...mem.keys()].filter(k => k.startsWith('board-')).sort();
    return `<section><h2>The other side</h2><p>These are starting drafts. Rewrite them in your own words. They come back on your daily page and whenever you are about to slip.</p>
    <div class="sides"><div class="heads" aria-hidden="true"><span></span><span>${ME.quit[0]}</span><span>When I finish</span></div>${Object.entries(SIDES).map(([k, name]) => `<div><h3>${name}</h3>${[ME.quit[0], 'When I finish'].map((l, i) => `<label><span>${l}</span><textarea id="y-${k}-${i}" class="hand" data-why="${k}" data-n="${i}" aria-label="${name}: ${l}">${esc(S.why[k][i])}</textarea></label>`).join('')}</div>`).join('')}</div></section>
    <section class="folder white"><span class="tab">A letter for your worst day</span><div class="sheet one"><label for="letter">Write it while you still mean it. It opens when you press “I’m about to slip”.</label><textarea id="letter" class="hand" data-bind="letter" style="min-height:220px" placeholder="${ME.letter}">${esc(S.letter)}</textarea></div></section>
    <section class="board"><h2>What it looks like</h2><p>Real pictures only: places, clothes, people, the body you are building.</p>${board.length ? `<div class="photos" style="--cols:${Math.max(2, Math.ceil(Math.sqrt(board.length)))}">${board.map(k => `<figure><img decoding="sync" src="${mem.get(k)}" alt="From your board"><button data-do="unpin" data-k="${k}" aria-label="Remove picture">✕</button></figure>`).join('')}</div>` : ''}<span class="btn file">Add picture<input type="file" accept="image/*" id="board" aria-label="Add a picture to your board"></span></section>
    <section><h2>What you get for it</h2><p>Suggestions to change. The rule is that you buy nothing on this list early.</p><div class="links">${Object.keys(S.rewards).filter(n => n <= GOAL).map(n => `<div><b>${esc(n)}</b><input id="r-${esc(n)}" data-reward="${esc(n)}" aria-label="Reward at day ${esc(n)}" value="${esc(S.rewards[n])}"></div>`).join('')}</div></section>`;
  },
  plan() {
    const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return `<section><h2>The plan</h2><dl>${[1, 2, 3, 4, 5, 6, 0].map(i => { const w = lastWeek()[i]; return `<div><dt>${D[i]}</dt><dd><b>${esc(w.name)}</b><br><span class="soft">${w.moves.map(m => `${m}.`).join(' ')}${w.two ? ` Then ${esc(w.two)}.` : ''}</span></dd></div>`; }).join('')}</dl><p class="soft">When both sets reach 10, add weight or take help off. Failure means your form breaks, not your back, so stop RDLs there.</p></section>
    ${ME.ask ? planForm() : ''}${lunchView()}${snackView()}
    <section><h2>The rules</h2><ul><li>Every task, every day. You have until the next midnight to tick what you forgot. After that, anything unticked puts you back to 0.</li><li>Never pay for a slip with skipped meals or extra training.</li><li>Ill or injured days go on hold. Health comes before the run.</li><li>If eating feels out of control, or keeps swinging between strict and bingeing, see a GP or dietitian.</li></ul></section>
    <section><h2>Reminders</h2><p>Adds three daily alerts to your calendar for the ${GOAL} days: 7 am start, 1 pm lunch, 8:30 pm audit.</p><button data-do="ics">Download calendar reminders</button></section>
    <section><h2>Backup</h2><p>Everything is kept on this computer, your Why pictures included. ${ME.backup}</p><div class="row"><button data-do="export">Download backup</button><span class="btn file">Restore backup<input type="file" id="import" accept=".json,application/json" aria-label="Restore a backup file"></span></div></section>`;
  },
};

function chart() {
  const el = $('#chart'); if (!el || !el.clientWidth) return;
  const pts = S.log.filter(l => l.kg != null), W = el.clientWidth, H = el.clientHeight, t = d => +toDate(d);
  const lo = Math.min(TARGET_KG ?? Infinity, ...pts.map(p => p.kg)) - 1, hi = Math.max(TARGET_KG > START_KG ? TARGET_KG : 0, ...pts.map(p => p.kg)) + 1, a = t(pts[0].date), b = t(pts.at(-1).date);
  const x = d => 8 + (t(d) - a) / (b - a || 1) * (W - 60), y = v => 12 + (hi - v) / (hi - lo) * (H - 40), l = pts.at(-1);
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.innerHTML = `${TARGET_KG ? `<line x1="0" x2="${W}" y1="${y(TARGET_KG)}" y2="${y(TARGET_KG)}" stroke="#55534e"/><text x="0" y="${y(TARGET_KG) + 18}">Target ${TARGET_KG} kg</text>` : ''}<polyline points="${pts.map(p => `${x(p.date)},${y(p.kg)}`).join(' ')}" fill="none" stroke="#d9d6ce" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(l.date)}" cy="${y(l.kg)}" r="6" fill="#e5412f"/><text x="${x(l.date) + 11}" y="${y(l.kg) + 5}">${l.kg}</text>`;
}
new ResizeObserver(chart).observe($('#main'));
new ResizeObserver(chart).observe($('#pager'));

const TABS = { today: 'Today', year: 'Year', body: 'Body', diary: 'Diary', why: 'Why', plan: 'Plan' };
const tab = () => { const t = location.hash.slice(1).replace(/^diary-.*/, 'diary'); return TABS[t] ? t : 'today'; };

/* Small screens: three tabs side by side in a native swipe scroller. Every screen fits the display,
   so long views show one section, or one step of a section, at a time. Built from the same VIEWS as desktop. */
const at = {}, segs = [null, null, null], M_TABS = ['Today', 'Train', 'Diary'];
const pageAt = () => Math.round($('#pager').scrollLeft / ($('#pager').clientWidth || 1));
const todayNames = st => ({ reset: ['Reset'], settle: ['Settle'], finished: ['Earned', 'Next'], held: ['Recover'], before: ['Tasks', 'Audit', 'Start'] })[st.phase] ?? ['Tasks', 'Audit'];
function screens(t, st) {   // name: [view, section numbers, selector that splits a section into steps]
  if (t === 0) return { ...Object.fromEntries(todayNames(st).map((n, i) => [n, ['today', [i]]])), Food: ['plan', [(food.tab === 'Lunch' ? 1 : 2) + ME.ask]] };
  if (t === 1) return { Log: ['body', [0], '.lift'], Body: null, Muscles: ['body', [2, 3]], Weight: ['body', [1]], Week: ['plan', [0], 'dl>div'] };
  return { Entries: ['diary', [0], 'details'], ...(roomy.matches && { Year: ['year', [0]] }), Why: ['why', [0, 1, 2, 3], '.sides>div:not(.heads)'], Setup: ['plan', ME.ask ? [1, 4, 5, 6] : [3, 4, 5]] };
}
const stepName = el => el.querySelector('h2,h3,.tab,dt')?.firstChild.textContent ?? '';
function panel(t) {
  const st = state(), all = screens(t, st), names = Object.keys(all), name = names.includes(segs[t]) ? segs[t] : names[0], el = $('#pager').children[t];
  const focus = el.contains(document.activeElement) && document.activeElement.id, draft = $('#broke')?.value;
  const body = document.createElement('div'); body.className = 'screen'; body.dataset.name = name;
  if (name === 'Body') body.innerHTML = '<div id="hero-m"></div>';
  else {
    const [view, nums, split] = all[name], box = document.createElement('template'); box.innerHTML = VIEWS[view](st);
    const secs = nums.map(n => box.content.children[n]);
    let steps = secs.flatMap(x => split && x.querySelector(split) ? [...x.querySelectorAll(split)] : [x]);
    const pickFood = document.createElement('div'); pickFood.className = 'split'; pickFood.innerHTML = ['Lunch', 'Snacks'].map(k => `<button id="food-${k}" data-do="foodtab" data-tab="${k}" aria-pressed="${k === food.tab}">${k}</button>`).join('');
    const top = name === 'Log' ? secs[0].querySelector('.split') : name === 'Food' ? pickFood : null, foot = name === 'Week' ? secs[0].querySelector(':scope>p') : null;
    at[name] ??= name === 'Week' ? (toDate(today).getDay() + 6) % 7 : 0;
    const due = name === 'Entries' && sought ? steps.findIndex(x => x.querySelector('#sought')) : -1; if (due >= 0) at[name] = due;
    const n = at[name] = Math.min(at[name], steps.length - 1);
    steps[n].querySelectorAll('details').forEach(d => d.open = true); if (steps[n].matches('details')) steps[n].open = true;
    if (t === 0 && !n && name === todayNames(st)[0]) { let [label, num] = headline(st); const left = tasksFor(today).length - doneCount(S.days[today], today);
      if (st.phase === 'open') label = `${left} to go on day`;
      steps[n].querySelector('.bar')?.remove();
      body.innerHTML = `<div class="now"><h1 class="count"><span>${label}</span><b>${num}</b></h1><p class="say">${esc(voice(st))}</p>${['reset', 'settle'].includes(st.phase) ? '' : `<button id="mini" data-do="go" data-tab="1" data-seg="Body" aria-label="Open Body">${figure(bodyAt(S, today), today, 't')}</button>`}</div>${bars(st)}`; }
    if (t === 0 && name === names[0]) body.insertAdjacentHTML('afterbegin', askPlan());
    if (top) body.append(top);
    body.append(steps[n]); if (foot) body.append(foot);
    if (name === 'Audit' && st.phase !== 'before') body.insertAdjacentHTML('beforeend', `<button class="text" data-do="hold" data-d="${today}">Ill or injured today</button>`);
    if (steps.length > 1) body.insertAdjacentHTML('beforeend', `<div class="steps">${[[n - 1, 'Back'], [n + 1, 'Next']].map(([k, w]) => steps[k] ? `<button data-do="step" id="step-${w}-${t}" data-key="${name}" data-n="${k}"><span>${w}</span>${esc(stepName(steps[k]))}</button>` : '<i></i>').join(`<b>${n + 1} of ${steps.length}</b>`)}</div>`);
  }
  el.innerHTML = `<div class="segs" role="group" aria-label="${M_TABS[t]}">${names.map(k => `<button data-do="seg" id="seg-${t}-${k}" data-tab="${t}" data-seg="${k}" aria-pressed="${k === name}">${k}</button>`).join('')}${t ? '' : '<button class="alarm" data-do="slip">About to slip</button>'}</div>`;
  el.append(body);
  if (name === 'Body') figureHero();
  if (!el.querySelector('h1')) el.insertAdjacentHTML('afterbegin', `<h1 class="sr">${name}</h1>`);
  if (draft && $('#broke')) $('#broke').value = draft;
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  if ($('#chart')) chart(); tick();
}
function mark() {
  const p = $('#pager').scrollLeft / ($('#pager').clientWidth || 1), n = Math.round(p);
  $('#nav').style.setProperty('--at', p);
  [...$('#nav').children].forEach((b, i) => b.toggleAttribute('aria-current', i === n));
  [...$('#pager').children].forEach((x, i) => x.inert = i !== n);
}
function go(t, seg, now) {
  if (seg) segs[t] = seg;
  panel(t);
  $('#pager').scrollTo({ left: t * $('#pager').clientWidth, behavior: now || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
}
$('#pager').addEventListener('scroll', () => { mark(); if (sought && pageAt() !== 2) { sought = null; panel(2); } }, { passive: true });   // once left, the Diary is whole again
const ROUTE = { year: [2, 'Year'], body: [1, 'Body'], diary: [2, 'Entries'], why: [2, 'Why'], plan: [1, 'Week'] };

// "#diary-2027-01-04" is a day found in LifeOS: its folder opens there, and on a phone its entry stands open.
let sought = null;
function seek() {
  const d = location.hash.match(/^#diary-(\d{4}-\d\d-\d\d)$/)?.[1]; sought = d; if (!VIEWS.diary().includes('<li id="sought"')) sought = null;   // the diary lists no days after the goal
}
// The focus waits for the page, and goes to the day only when it was asked for. A redraw gives it back by its id.
function toSought() {
  if (!sought) return; if (small.matches) { mark(); document.documentElement.toggleAttribute('data-pressed', true); }   // or the page in view is still inert. Only this entry shows there, so its ring waits for a key (shell.js)
  const li = $('#sought'); li?.focus({ preventScroll: true }); li?.scrollIntoView({ block: 'center', behavior: 'instant' });
}

let waiting = false;
function render(move) {
  // Only a device that has just checked with the server may reset the run: old data here could be missing ticks made elsewhere.
  waiting = !demo && !LifeOS.fresh('habits');
  take();   // never judge a day by an old copy
  if (!waiting && enforce(S, today)) save();
  document.body.classList.toggle('small', small.matches);
  if (small.matches) {
    if (move) segs[0] = null;   // a new day opens on what needs answering
    $('#hero').innerHTML = $('#main').innerHTML = '';
    if (!$('#nav button')) $('#nav').innerHTML = M_TABS.map((n, i) => `<button data-do="go" data-tab="${i}">${n}</button>`).join('');
    [0, 1, 2].forEach(panel); mark();
    return;
  }
  [...$('#pager').children].forEach(x => x.innerHTML = '');
  const focus = document.activeElement?.id, open = !!$('.task details')?.open, st = state(), t = tab(), draft = $('#broke')?.value;
  document.body.dataset.tab = t;
  hero(st);
  $('#main').innerHTML = (t === 'today' ? askPlan() : '') + VIEWS[t](st); tick();
  $('#nav').innerHTML = Object.entries(TABS).map(([k, v]) => `<a href="#${k}" ${k === t ? 'aria-current="page"' : ''}>${v}</a>`).join('');
  if (draft && $('#broke')) $('#broke').value = draft;
  if (open && !move && $('.task details')) $('.task details').open = true;
  if (move) { scrollTo(0, 0); $('#main').focus({ preventScroll: true }); } else if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  chart();
}
function commit(was) {
  const st = state();
  closing = was !== 'closed' && was !== 'finished' && (st.phase === 'closed' || st.phase === 'finished');
  save(); render(); just = '';
  if (closing) { navigator.vibrate?.([40, 60, 120]); closing = false; }
}

function slip() {
  const st = state(), k = Object.keys(SIDES)[now().getMinutes() % 3], end = Date.now() + 6e5;
  $('#slip').innerHTML = `<div><h1 id="slip-title">Give it ten minutes</h1><div id="clock">10:00</div>
    <p class="big">${st.count ? `You have ${plural(st.count, 'day')} closed. Do this, and tomorrow you are standing at day one again.` : 'No days closed yet. Decide now whether you are someone who finishes day one.'}</p>
    ${S.letter ? `<p class="hand" style="white-space:pre-wrap">${esc(S.letter)}</p>` : ''}
    <div class="two"><p><b>${ME.quit[1]}</b><br>${esc(S.why[k][0])}</p><p><b>When you finish</b><br>${esc(S.why[k][1])}</p></div>
    <p class="soft">If you are truly hungry, eat. Yoghurt with oats, or eggs on toast, is on plan. If it is the workout, put your shoes on and start with five easy minutes.</p>
    <button class="go" data-do="held-on">I held the line</button></div>`;
  clearInterval(timer);
  timer = setInterval(() => { const s = Math.max(0, Math.round((end - Date.now()) / 1e3)); $('#clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (!s) clearInterval(timer); }, 500);
  $('#slip').showModal();
}
$('#slip').addEventListener('close', () => clearInterval(timer));

const download = (name, type, text) => {
  if (demo) return toast('Downloads work in the deployed app, not in this prototype.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};
const DO = {
  water(b) { const D = day(), n = +b.dataset.n, was = state().phase; D.water = D.water === n ? n - 1 : n; D.done.water = D.water === 6; just = D.done.water ? 'water' : ''; commit(was); },
  pour(b) { const D = day(), was = state().phase; D.water = Math.min(6, Math.max(0, (D.water || 0) + +b.dataset.n)); D.done.water = D.water === 6; just = D.done.water ? 'water' : ''; commit(was); },
  edit(b) {
    const t = Object.assign(document.createElement('textarea'), { id: 'note-yesterday', className: 'hand', value: S.days[b.dataset.d]?.note ?? '' });
    t.dataset.bind = 'note'; t.dataset.d = b.dataset.d; t.setAttribute('aria-label', 'Yesterday’s entry');
    b.previousElementSibling.replaceWith(t); b.remove(); t.focus();
  },
  entry(b, e) { if (small.matches && !e.target.closest('textarea')) { const li = e.target.closest('li'); if (li) { b.classList.toggle('one'); li.classList.toggle('full'); sought = null; } } },
  plan() { if (small.matches) { at.Setup = 0; return go(2, 'Setup'); } addEventListener('hashchange', () => $('#pl-goal').focus(), { once: true }); location.hash = 'plan'; },
  go(b) { go(+b.dataset.tab, b.dataset.seg); },
  seg(b) { sought = null; go(+b.dataset.tab, b.dataset.seg); },
  step(b) { sought = null; at[b.dataset.key] = +b.dataset.n; panel(pageAt()); },
  hold(b) { const D = day(b.dataset.d); D.hold = !D.hold; save(); render(); },
  foodtab(b) { food.tab = b.dataset.tab; render(); },
  recipe(b) { food.see = Object.keys(RECIPES)[b.dataset.n]; food.part = 'Ingredients'; render(); },
  part(b) { food.part = b.dataset.part; render(); },
  serves() { food.serves = food.serves === 1 ? 4 : 1; render(); },
  cook(b) { S.meal = b.dataset.id; S.mealAt = today; save(); render(); toast(`${RECIPES[S.meal].name} is your lunch until Friday. Food counts it every day.`); },
  snackpage(b) { food.page = +b.dataset.n; render(); },
  snack(b) { const D = day(), had = Array.isArray(D.snacks) ? D.snacks : [], id = b.dataset.id; D.snacks = had.includes(id) ? had.filter(x => x !== id) : [...had, id]; save(); render(); },
  concede() { concede(S, today); save(); render(true); },
  restart() {
    const c = S.chains.findLast(c => c.end === S.broke.date), box = $('#broke');
    if (c && box) c.why = box.value.trim();
    if (box) box.value = '';
    S.broke = null; save(); render(true);
  },
  excuse() { excuse(S, today); save(); render(true); toast('That day is on hold. Your run is back.'); },
  slip,
  choose(b) { choice[b.dataset.slot] = b.dataset.id; render(); },
  split(b) { split = b.dataset.n; at.Log = 0; render(); },
  'held-on'() { $('#slip').close(); toast('Good. Your run holds.'); },
  async unpin(b) { try { await dropPic(b.dataset.k); } catch { return toast('Could not delete it. Check your connection and try again.'); } render(); },
  ics() {
    const from = today > S.start ? today : S.start, d = from.replaceAll('-', ''), until = addDays(from, GOAL - state().count).replaceAll('-', '');
    const ev = [['070000', 'LifeOS: photo, water, first session'], ['130000', 'LifeOS: lunch on plan, 1.5 litres down'], ['203000', 'LifeOS: close the day and do the audit']];
    download('lifeos-habits-reminders.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LifeOS//EN', ...ev.flatMap(([t, s]) => ['BEGIN:VEVENT', `UID:lifeos-habits-${t}@local`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T${t}`, 'DURATION:PT10M', `RRULE:FREQ=DAILY;UNTIL:${until}T000000`.replace('UNTIL:', 'UNTIL='), `SUMMARY:${s}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${s}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n'));
  },
  export() { download(`lifeos-habits-${today}.json`, 'application/json', JSON.stringify({ state: S, pics: Object.fromEntries(mem) })); },
};
document.addEventListener('click', e => { const p = e.target.closest('.plate[data-m]'); if (p || (picked && e.target.closest('#stage'))) { picked = p && p.dataset.m !== picked ? p.dataset.m : null; return hero(state()); }
  const b = e.target.closest('[data-do]'); if (!b) return;
  const had = take();   // before the action, or save() would put the stored run over what it did
  try { Promise.resolve(DO[b.dataset.do](b, e)).catch(() => toast('That did not save. Try again.')); } finally { if (had) show(); }
});
document.addEventListener('pointerover', e => {
  const d = e.target.dataset?.day;
  if (d) pointAt(d); else if (dayAt && e.pointerType === 'mouse' && $('.year') && !e.target.closest('.yr,.told')) pointAt(today);
});
document.addEventListener('input', e => {
  if (e.target.id === 'replay') return replay(+e.target.value);
  if (e.target.id === 'day-slide') return pointAt(addDays(`${today.slice(0, 4)}-01-01`, +e.target.value));
  const el = e.target, { bind, why, n, reward } = el.dataset;
  if (el.form?.id === 'plan-form') return planDraft = Object.fromEntries(new FormData(el.form));
  if (bind === 'note') day(el.dataset.d)[bind] = el.value; else if (bind === 'letter') S.letter = el.value;
  else if (why) S.why[why][n] = el.value; else if (reward) S.rewards[reward] = el.value; else return;
  save(true);
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.lift) return logLift(el.dataset.lift, +el.dataset.set);
  if (el.dataset.t) {
    const was = state().phase;
    setGoal(S, el.dataset.d, el.dataset.t, el.checked); if (el.dataset.t === 'water' && el.dataset.d === today) byHand = { d: today, on: el.checked }; just = el.checked ? el.dataset.t : '';
    return commit(was);
  }
  if (el.dataset.bind === 'start') { if (el.value >= today) { S.start = el.value; save(); render(); } return; }
  const file = el.files?.[0]; if (!file) return;
  try {
    if (el.id === 'import') {
      const x = JSON.parse(await file.text()), ps = Object.entries(x.pics || {});
      if (!validState(x.state) || !ps.every(([k, v]) => /^board-\d+$/.test(k) && /^data:image\/jpeg;base64,[\w+/=]+$/.test(v))) throw 0;
      if (el.dataset.sure !== file.name + file.size) { el.dataset.sure = file.name + file.size; el.value = ''; return toast('This replaces everything here. Choose the same file again to confirm.'); }
      for (const [k, v] of ps) await putPic(k, v);
      for (const k of [...mem.keys()]) if (!(k in (x.pics || {}))) await dropPic(k);
      S = use({ ...x.state, lifts: x.state.lifts ?? [] }); save(); render(); return toast('Backup restored.');
    }
    await putPic(`board-${Date.now()}`, await shrink(file)); render();
  } catch { toast(el.id === 'import' ? 'That is not a LifeOS backup. Nothing changed.' : 'That picture could not be saved. Try a JPEG or PNG.'); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'plan-form') return savePlan(e.target);
  const row = { date: today }; for (const [k, v] of new FormData(e.target)) if (v !== '') row[k] = +v;
  if (Object.keys(row).length === 1) return toast('Enter at least one number.');
  const old = S.log.find(l => l.date === today); old ? Object.assign(old, row) : S.log.push(row);
  save(); render(); toast('Numbers saved.');
});
if (location.hash === '#proof') location.hash = '#diary';
addEventListener('hashchange', () => { picked = seen = dayAt = null; seek(); render(true); if (small.matches && ROUTE[tab()]) go(...ROUTE[tab()], !!sought); toSought(); });
small.addEventListener('change', () => { $('#nav').innerHTML = ''; render(true); });
roomy.addEventListener('change', () => { if (small.matches) render(); });
addEventListener('storage', e => { if (e.key === KEY && !demo) meet(); });   // second tab open
addEventListener('compositionstart', () => composing = true);
addEventListener('compositionend', () => { composing = false; setTimeout(() => { if (news()) save(); }); });   // after its last input event
const beat = () => { const d = iso(now()); if (d !== today) { today = d; dayAt = null; render(true); LifeOS?.sync('habits'); } else tick(); };
setInterval(beat, 1000); document.addEventListener('visibilitychange', beat);

demo?.mount((state) => { S = use(state); Object.assign(food, { tab: 'Lunch', see: null, page: 0 }); picked = seen = split = null; choice = {}; for (const k in at) delete at[k]; today = iso(now()); render(true); });
seek(); render();
if (small.matches && ROUTE[tab()]) go(...ROUTE[tab()], !!sought);
toSought();
if (!demo) {
  loadPics().then(syncPics).then(() => { if (!document.activeElement?.matches('textarea,input')) render(); }).catch(e => console.warn('pictures', e));
  const newAim = () => { const a = readAim(); if (a.kcal === aim.kcal && a.p === aim.p) return; aim = a; redraw(); };
  addEventListener('storage', e => { if (e.key === FOOD) newAim(); });   // changed in Food in another tab
  addEventListener('lifeos:synced', e => { if (e.detail.key === 'food' && e.detail.changed) newAim(); if (e.detail.key !== 'habits') return; if (!meet() && waiting) redraw(); });
  // Water that came from another device, once both texts have been checked. Only in the window being looked at: two that write at the same moment cannot see each other.
  addEventListener('lifeos:synced', () => { if (document.hidden || full || today !== iso(new Date()) || !LifeOS.fresh('food') || !LifeOS.fresh('habits')) return; meet(); const both = pour(larder(), structuredClone(S), today); if (both?.food || both?.habits) save(); });
  // Kept by the browser while Today was open, this page hears nothing of the goals ticked there. Its next save would undo them.
  const again = () => { if (!document.hidden) meet(); };
  addEventListener('pageshow', again); document.addEventListener('visibilitychange', again);
  document.addEventListener('focusout', () => setTimeout(() => { if (owed) redraw(); }, 300));
  LifeOS.sync('habits'); LifeOS.sync('food');
  navigator.storage?.persist?.();
}
