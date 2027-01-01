/* The strip of days on Plan. A finger, a click or the keys move the marker and the list goes to that day; scrolling the list moves the marker. */
const START = 8, EDGE = 24;   // px before a finger is sliding, not tapping or scrolling; and the left edge, where iOS goes back
// Where the middle of the marker is under a finger, counted in days: 0 is the middle of the first, 1.5 the edge between the second and the third.
export const along = (x, width, n) => Math.min(n - 1, Math.max(0, x / width * n - .5));
// Which day is being read at scroll y. at: the scroll that puts each day right under the strip.
// The last days may never get there, so they share what is left to scroll after the last one that does.
export function reading(at, y, max) {
  if (max <= 0) return 0;
  const k = Math.max(0, at.findLastIndex(s => s <= max)), base = Math.min(max, Math.max(0, at[k]));
  return Math.max(0, at.findLastIndex((s, i) => y >= (i <= k ? s : base + (max - base) * (i - k) / (at.length - 1 - k)) - 1));
}
const STEP = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7, Home: -99, End: 99 };

// free(): nothing is held or settling any more, so the page may be redrawn.
export function strip({ calm, ease, free }) {
  let active = null, timer = 0, raf = 0, still = 0, moved = -1e9;   // moved: when the page last scrolled by hand
  let chosen = '', rest = 0, gliding = false;   // the day someone chose, the scroll it rests at, and whether the page is still on its way there
  let kept = false;   // the page was where the owner wanted it when the list changed, so it is not brought back to that day
  let aim = '', wide = innerWidth, turned = -1e9;   // the layout that rest was worked out for; and when the page last changed width
  let seen = null, hang = 0, keys = true;   // where the title and the strip stay on screen during a slide, and how far that is below the place where the strip sticks
  const plan = () => document.querySelector('.plan'), $ = s => document.querySelector(`.plan ${s}`), track = () => $('.track'), cells = () => [...track().querySelectorAll('[data-d]')], listed = () => [...document.querySelectorAll('.plan .day')];
  const max = () => document.scrollingElement.scrollHeight - Math.max(document.scrollingElement.clientHeight, innerHeight);   // the larger, because Safari's bars come and go
  const top = () => Math.max(0, Math.min(max(), scrollY));   // Safari scrolls past both ends and springs back
  // Not where it is seen, because a row gliding to its place is not there yet. All the way up, because whatever glides around it counts as its parent for as long as it moves.
  const under = el => { let y = -parseFloat(getComputedStyle(el).scrollMarginTop); for (; el; el = el.offsetParent) y += el.offsetTop; return y; };
  const now = () => track().getAttribute('aria-valuenow') - 1;
  const paint = (i, x = i) => {
    $('.mark').style.setProperty('--x', x); if (i === now()) return;
    const c = cells()[i].dataset, t = track(); t.setAttribute('aria-valuenow', i + 1); t.setAttribute('aria-valuetext', c.full); $('.strip p').textContent = c.words;
  };
  const head = () => [document.querySelector('.top'), $('.strip')], list = () => [...plan().children].slice(1), tops = () => head().map(el => el.getBoundingClientRect().top);
  const loose = () => { for (const el of [...head(), ...list()]) { el.style.transform = ''; el.getAnimations().forEach(a => a.cancel()); } };
  const jump = y => scrollTo({ top: y, behavior: 'instant' });
  // A slide begins: what is above the list stays where it is seen now, also when it was still easing up from the last slide.
  const grab = () => {
    const at = tops(); loose(); hang = at[1] - parseFloat(getComputedStyle($('.strip')).top);
    if (hang > 1) seen = at; else hang = 0;
    plan().classList.toggle('sliding', !!seen);
  };
  const pin = y => {
    jump(y); if (!seen) return;
    const h = head(); for (const el of h) el.style.transform = '';
    tops().forEach((t, k) => { h[k].style.transform = `translateY(${seen[k] - t}px)`; });
  };
  // The slide is over: the page goes to its true place, and title, strip and list ease there from where they were seen, as one.
  const land = (y, whole) => {
    if (!seen) return jump(y);
    const from = tops(), y0 = scrollY; loose(); jump(y); seen = null; hang = 0;
    if (calm()) return;
    const [t, d] = tops().map((v, k) => from[k] - v), ride = (el, a, b) => { if (Math.abs(a) > .5) el.animate({ transform: [`translateY(${a}px)`, `translateY(${b}px)`] }, { duration: 200, easing: ease }); };
    const [title, bar] = head(); ride(title, t, t - d); ride(bar, d, 0);   // the title's true place may be far above; it only has to leave with the strip
    if (whole) for (const el of list()) ride(el, scrollY - y0, 0);
  };
  const quiet = on => { plan().classList.toggle('picking', on); for (const el of listed()) el.classList.toggle('at', el.dataset.key === `day-${chosen}`); };
  const target = d => { const all = listed(); return all.find(x => x.dataset.key >= `day-${d}`) || all.at(-1); };   // a day with nothing on it is not in the list
  const spot = (el, up = 0) => el ? Math.max(0, Math.min(max(), under(el) - up)) : top();
  const layout = el => `${el && under(el)} ${document.scrollingElement.scrollHeight}`;   // not the window's height, or Safari's bars would move the page
  const go = (d, glide) => {
    chosen = d; kept = false; const el = target(d); rest = spot(el); aim = layout(el); gliding = glide && Math.abs(scrollY - rest) > 1;
    if (gliding) { scrollTo({ top: rest, behavior: 'smooth' }); arrive(600); } else { pin(spot(el, hang)); if (!hang) rest = top(); }
  };
  const settle = ms => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; if (track()) { quiet(false); if (!seen) plan().classList.remove('sliding'); } sync(); if (!active) free(); }, ms); };
  const choose = (i, glide) => { paint(i); go(cells()[i].dataset.d, glide && !calm()); if (!calm()) quiet(true); settle(calm() ? 0 : 450); };
  const cancel = () => {
    const a = active; active = null;
    if (a.on) { ({ chosen, rest, kept } = a.was); land(a.was.y); paint(a.was.i); track().classList.remove('held'); }
    settle(a.on && !calm() ? 240 : 0);
  };
  // Until the first day has reached the strip nothing is being read yet, and the strip starts at its beginning.
  const read = () => {
    const all = listed(), at = all.map(under), m = max(); if (m <= 0 || !at.length || top() < Math.min(at[0], m) - 1) return 0;
    return cells().findIndex(c => all[reading(at, top(), m)].dataset.key === `day-${c.dataset.d}`);
  };
  /* The one rule, after every scroll, redraw and change of layout: the marker names the day someone chose, and that day is under the strip, or else the day being read.
     A choice lasts while the page is where it was put. What moves the page or the day without anyone scrolling (rows or fonts that arrive, a turned screen) is made good at once. */
  const sync = () => {
    raf = 0; if (active || !track()) return;
    const near = (a, b) => Math.abs(a - b) <= 1, i = cells().findIndex(c => c.dataset.d === chosen), el = i < 0 ? null : target(chosen);
    if (i >= 0 && (gliding || near(top(), rest) || near(top(), spot(el)) || rest > max() && near(top(), max()) || performance.now() - turned < 300)) {
      if (!timer && !kept && aim !== layout(el)) go(chosen, gliding); else if (!gliding) rest = top(); else if (near(scrollY, rest)) gliding = false;
      return paint(i);
    }
    chosen = ''; gliding = kept = false; paint(read());
  };
  // No scrolling for a while: a glide is over, wherever it ended. By hand, because older Safari has no scrollend.
  const arrive = ms => { clearTimeout(still); still = setTimeout(() => { if (!gliding) return; gliding = false; if (rest >= max() - 1 && top() > rest - 120) rest = top(); sync(); }, ms); };   // 120: Safari's bars can hold the end of the page back
  const scrolled = () => { raf ||= requestAnimationFrame(sync); if (gliding) arrive(200); };
  // The dates, and then the letters, are left out when they would touch, on a very narrow screen or in very large text. What is scrolled to stops below the strip, however tall that is.
  const fit = () => {
    const t = track(), r = document.createRange(), wide = (n, room) => cells().some(c => { r.selectNodeContents(c.childNodes[n]); return r.getBoundingClientRect().width > c.clientWidth - room; }); if (!t) return;
    t.classList.remove('tight', 'bare'); t.classList.toggle('tight', wide(1, 2)); t.classList.toggle('bare', wide(0, 0));
    plan().style.setProperty('--strip', `${$('.strip').offsetHeight + 8}px`);
  };
  const sizes = new ResizeObserver(() => { sync(); requestAnimationFrame(fit); });   // runs before the page is painted, so nothing is seen in the wrong place. What fit() changes would set it off again, so that waits a frame

  document.addEventListener('pointerdown', e => {
    if (active) return cancel();   // a second finger
    const t = e.target.closest('.track'); if (!t || !e.isPrimary || e.button) return;
    t.setPointerCapture(e.pointerId);
    active = { id: e.pointerId, t, x0: e.clientX, y0: e.clientY, stops: e.pointerType !== 'mouse' && performance.now() - moved < 60, was: { chosen, rest, kept, i: now(), y: gliding ? rest : top() } };
  });
  document.addEventListener('pointermove', e => {
    const a = active; if (e.pointerId !== a?.id) return;
    if (!a.on) {
      const dx = Math.abs(e.clientX - a.x0), dy = Math.abs(e.clientY - a.y0), mouse = e.pointerType === 'mouse';
      if (Math.hypot(dx, dy) < (mouse ? 3 : START)) return;
      if (!mouse && (dx <= dy || a.x0 < EDGE)) return cancel();   // scrolling the page, or going back
      a.on = true; a.t.classList.add('held'); clearTimeout(timer); timer = 0; grab();
    }
    const r = a.t.getBoundingClientRect(), all = cells(), x = along(e.clientX - r.left, r.width, all.length), i = Math.round(x);
    if (i !== a.i) { a.i = i; go(all[i].dataset.d); quiet(true); }
    paint(i, x);
  });
  document.addEventListener('touchmove', e => { if (active?.on && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', e => { if (e.cancelable && e.target.closest('.track')) e.preventDefault(); }, { passive: false });   // no click follows, or it would land on whatever row the page has just brought under the finger
  document.addEventListener('dragstart', e => { if (active) e.preventDefault(); });   // with text selected on the page, a mouse would drag that text away
  document.addEventListener('pointerup', e => {
    const a = active; if (e.pointerId !== a?.id) return;
    const r = a.t.getBoundingClientRect(); if (a.stops && !a.on) return cancel();   // this touch only stopped a page that was still rolling
    active = null; a.t.classList.remove('held'); a.t.focus({ preventScroll: true });   // by hand, so the arrow keys work after a click in Safari too
    if (!a.on) return choose(Math.round(along(e.clientX - r.left, r.width, cells().length)), true);
    paint(a.i); land(rest, true); rest = top(); settle(calm() ? 0 : 240);
  });
  document.addEventListener('pointercancel', e => { if (e.pointerId === active?.id) cancel(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && active) cancel(); });
  addEventListener('pagehide', () => { if (active) cancel(); });
  // Someone scrolls while the page is still on its way: it is theirs now.
  const scrolls = e => e.type !== 'keydown' ? e.deltaY !== 0 : !document.querySelector('dialog[open]') && (/^(Arrow|Page|Home|End)/.test(e.key) || e.key === ' ' && !e.target.closest('button,input'));   // space presses those
  for (const name of ['wheel', 'touchmove', 'keydown']) addEventListener(name, e => { if (scrolls(e)) { gliding = false; turned = -1e9; } }, { passive: true, capture: true });
  // The ring is for the keys only. Browsers also show it when a click is given focus by hand, or after a redraw.
  const ring = on => { keys = on; track()?.classList.toggle('keys', on); };
  addEventListener('pointerdown', () => ring(false), true);
  addEventListener('keydown', e => { if (!e.altKey && !e.ctrlKey && !e.metaKey) ring(true); }, true);
  addEventListener('scroll', () => { if (!gliding && !active) moved = performance.now(); scrolled(); }, { passive: true });
  addEventListener('resize', () => {
    fit();   // before anything is measured
    if (wide !== innerWidth) { wide = innerWidth; if (active) cancel(); if (kept) chosen = ''; turned = performance.now(); }
    sync();
  });
  document.addEventListener('keydown', e => {
    if (active && e.key === 'Escape') { e.preventDefault(); return cancel(); }
    const step = STEP[e.key]; if (!step || e.altKey || e.ctrlKey || e.metaKey || !e.target.closest('.track')) return;
    e.preventDefault(); if (active) return;
    choose(Math.max(0, Math.min(cells().length - 1, now() + step)), !e.repeat);   // a held key must not wait for each glide
  });
  return {
    get held() { return !!(active || timer); },
    get day() { return track() && cells()[now()]?.dataset.d; },   // the day the strip names
    show(d) { const i = track() ? cells().findIndex(c => c.dataset.d === d) : -1; if (i >= 0) choose(i, true); },   // as if that day was tapped
    stay() { kept = true; if (!gliding) { chosen = cells()[now()].dataset.d; rest = top(); } },   // the list has just grown or shrunk by hand: page and marker stay, until someone scrolls
    // Another page or other weeks: nothing is chosen.
    fresh() { active = null; clearTimeout(timer); timer = 0; gliding = kept = false; seen = null; hang = 0; chosen = ''; },
    // After a redraw, and before rows are seen to move.
    placed() {
      sizes.disconnect(); if (!track()) return;
      const m = $('.mark'); ring(keys); m.style.transition = 'none'; fit(); sync(); m.offsetWidth; m.style.transition = '';
      for (const el of [document.documentElement, ...plan().querySelectorAll('section,.day')]) sizes.observe(el);
    },
  };
}
