/* The picture of the week on Today, slid sideways by touch or pen: it follows the finger, with the weeks on both sides next to it. One week per swipe. */
import { GO, pull, lift, commits } from './swipe.js';
const START = 10, GAP = 12;   // px before a direction is chosen, and between two weeks

// side(by): the picture that many weeks further back, or nothing. go(by): show that week. free(): the picture is at rest, so the page may be redrawn.
export function slides({ calm, ease, side, go, free }) {
  let active = null, run = null, reel = null, x = 0, ended = -1e9;   // run: its way to rest. x: where the picture is
  const wide = () => reel.parentElement.clientWidth + GAP;
  const put = v => { x = v; if (!calm()) reel.style.transform = v ? `translateX(${v}px)` : ''; };
  const open = () => {
    if (calm() || reel.parentElement.matches('.moving')) return;
    reel.parentElement.classList.add('moving');
    for (const by of [1, -1]) reel.insertAdjacentHTML('beforeend', `<div class="side" inert aria-hidden="true" style="left:${-by * wide()}px">${side(by)}</div>`);
  };
  const halt = () => { if (!run) return; const v = new DOMMatrix(getComputedStyle(reel).transform).e; run.onfinish = null; run.cancel(); run = null; put(v); };
  const rest = () => { run = null; if (reel) { put(0); reel.parentElement.classList.remove('moving'); reel.querySelectorAll('.side').forEach(el => el.remove()); } free(); };
  const settle = () => {
    if (calm() || !x) return rest();
    const from = x; put(0); run = reel.animate({ transform: [`translateX(${from}px)`, 'none'] }, { duration: 260, easing: ease }); run.onfinish = rest;
  };
  // The new week starts where it was seen beside the old one, so nothing jumps, also when the last step was still on its way.
  const step = by => {
    if (active) stop(); halt(); reel = document.querySelector('.reel'); if (!reel) return;   // not the last one: a redraw may have replaced it
    const from = x - by * wide(); go(by); reel = document.querySelector('.reel'); x = 0; if (!reel || calm()) return rest();
    open(); put(from); settle();
  };
  const release = () => { const s = active; active = null; if (s.on) ended = performance.now(); settle(); };   // taken away: back to the week it was
  const stop = () => { active = null; if (run) { run.onfinish = null; run.cancel(); } if (reel) rest(); };

  document.addEventListener('pointerdown', e => {
    ended = -1e9; if (active) return release();   // a second finger
    const el = e.target.closest('.pane')?.firstElementChild; if (!el || e.pointerType === 'mouse' || !e.isPrimary || e.clientX < 24) return;   // iOS goes back from the left edge
    halt(); reel = el; active = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pts: [[e.timeStamp, 0]] };
  });
  document.addEventListener('pointermove', e => {
    const s = active; if (e.pointerId !== s?.id) return;
    const dx = e.clientX - s.x0, dy = Math.abs(e.clientY - s.y0); s.pts.push([e.timeStamp, dx]);
    if (!s.on) {
      if (Math.hypot(dx, dy) < START) return;
      if (Math.abs(dx) <= dy) return release();   // scrolling the page
      s.on = true; s.from = e.clientX - x; s.has = { 1: side(1), '-1': side(-1) }; open();
    }
    const v = e.clientX - s.from, by = Math.sign(v); put(!by || s.has[by] ? v : by * (pull(GO + Math.abs(v)) - GO));   // with no week there it gives a little and stops
  });
  document.addEventListener('touchmove', e => { if (active?.on && e.cancelable) e.preventDefault(); }, { passive: false });   // as in swipe.js
  document.addEventListener('pointerup', e => {
    const s = active; if (e.pointerId !== s?.id) return;
    const dx = e.clientX - s.x0, by = Math.sign(dx), { v, back } = lift(s.pts.map(([t, d]) => [t, d * by]), e.timeStamp); release();   // this finger's own travel, so a quick second swipe counts too
    if (s.on && commits(Math.abs(dx), v, back) && s.has[by]) step(by);
  });
  document.addEventListener('pointercancel', e => { if (e.pointerId === active?.id) release(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && active) release(); });
  document.addEventListener('click', e => { if (e.detail && performance.now() - ended < 400 && e.target.closest('.pane')) { e.preventDefault(); e.stopPropagation(); } }, true);   // a slide never opens a day
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('pagehide', stop);
  return { get held() { return !!(active || run); }, step, stop };
}
