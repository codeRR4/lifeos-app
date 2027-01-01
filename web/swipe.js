/* Swipe a row right to tick it, by touch or pen. The tick box stays put; the text follows the finger and the gap fills with bars. */
export const GO = 72;   // px of travel that ticks
const START = 10, SLACK = 40, PACE = .03;   // px before a direction is chosen, the most the text gives past GO, and how fast it returns (critically damped: home in about 0.2s)
// Finger travel to text travel: the same up to GO, then less and less.
export const pull = d => d <= GO ? Math.max(0, d) : GO + SLACK * (1 - Math.exp((GO - d) / SLACK));
export const unpull = x => x <= GO ? x : GO - SLACK * Math.log(Math.max(.01, 1 - (x - GO) / SLACK));
// How the finger left, from its [ms, px] samples: its speed over the last moment, and how far it is back from its farthest point.
export const lift = (pts, up) => {
  const b = pts.at(-1), a = pts.findLast(([t]) => b[0] - t > 20) || pts[0], gap = b[0] - a[0], ms = b[1] < a[1] ? Math.min(50, gap) : gap;   // capped going back, or a rest would hide the throw; not going forward, or a stall in the page would look like a flick
  return { v: up - b[0] < 50 && ms ? (b[1] - a[1]) / ms : 0, back: Math.max(...pts.map(p => p[1])) - b[1] };   // a finger that rested first has no speed
};
// Decides on release. v is px per ms: a fast flick counts for where it was heading. A flick back cancels, but not the few px a finger rolls as it lifts.
export const commits = (d, v, back) => !(v < -.2 && back > START) && d + (v > .3 && d > 20 ? v * 120 : 0) >= GO;

// show(tick): paint the row as tick.checked says. commit(tick): save it. free(): no row is held any more.
export function swipes({ calm, show, commit, free }) {
  const live = new Set(); let active = null, ended = -1e9;   // live: rows under a finger or on their way back
  const paint = s => { if (calm()) return; s.run.style.clipPath = `inset(0 calc(100% - ${s.x}px) 0 0)`; for (const k of s.kids) k.style.transform = `translateX(${s.x}px)`; };
  const preview = (s, go) => { if (s.tick.checked !== (s.was !== go)) { s.tick.checked = s.was !== go; show(s.tick); } };
  const drop = s => {
    cancelAnimationFrame(s.raf); live.delete(s);
    if (s.run) { s.run.remove(); s.host.classList.remove('swipe'); for (const k of s.kids) k.style.transform = ''; }
    if (!live.size) free();
  };
  const settle = (s, v) => {
    if (calm() || !s.x) return drop(s);
    const x = s.x, t0 = performance.now(), k = Math.max(0, v + PACE * x);   // never below 0, or a hard flick back would overshoot
    const step = () => { const t = performance.now() - t0; s.x = (x + k * t) * Math.exp(-PACE * t); if (s.x < .5) return drop(s); paint(s); s.raf = requestAnimationFrame(step); };
    step();
  };
  const release = (s, v = null, back) => {   // no speed: the gesture was taken away, so nothing is saved
    active = null; if (!s.on) return drop(s);
    ended = performance.now();
    const go = v !== null && s.armed && commits(s.d, v, back);
    preview(s, go); if (go) commit(s.tick);
    settle(s, (v || 0) * (s.x > GO ? 1 - (s.x - GO) / SLACK : 1));
  };
  const stop = () => { if (active) release(active); [...live].forEach(drop); };

  document.addEventListener('pointerdown', e => {
    ended = -1e9;
    if (active) return release(active);   // a second finger
    if (e.pointerType === 'mouse' || !e.isPrimary || e.clientX < 24) return;   // iOS goes back from the left edge
    const host = e.target.closest('.row,.what'), tick = host?.querySelector(':scope>.tick:enabled'); if (!tick) return;
    let s = [...live].find(s => s.host === host);
    if (s) { cancelAnimationFrame(s.raf); s.d = unpull(s.x); s.from = e.clientX - s.d; s.armed = s.d < GO; }   // caught on its way back; it must come back past GO before it can tick again
    else live.add(s = { host, tick, x: 0, d: 0, from: e.clientX + START, armed: true });
    Object.assign(s, { id: e.pointerId, was: tick.checked, x0: e.clientX, y0: e.clientY, pts: [[e.timeStamp, e.clientX]] }); active = s;
  });
  document.addEventListener('pointermove', e => {
    const s = active; if (e.pointerId !== s?.id) return;
    s.pts.push([e.timeStamp, e.clientX]);
    if (!s.on) {
      const dx = e.clientX - s.x0, dy = Math.abs(e.clientY - s.y0);
      if (Math.hypot(dx, dy) < START) return;
      if (dx <= dy) return release(s);   // scrolling, or leftward
      s.on = true; s.kids = [...s.host.children].filter(k => k !== s.tick);
      s.run = document.createElement('i'); s.run.className = 'run'; s.host.append(s.run); s.host.classList.add('swipe');
    }
    s.d = e.clientX - s.from; s.x = pull(s.d); s.armed ||= s.d < GO;
    preview(s, s.armed && s.d >= GO); paint(s);
  });
  // Once a row is held the browser must not count the finger as a pan or a fling, or it swallows a tap that follows quickly. Scrolling never gets here.
  document.addEventListener('touchmove', e => { if (active?.on && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerup', e => {
    if (e.pointerId !== active?.id) return;
    const { v, back } = lift(active.pts, e.timeStamp); release(active, v, back);
  });
  document.addEventListener('pointercancel', e => { if (e.pointerId === active?.id) release(active); });
  document.addEventListener('click', e => { if (e.detail && performance.now() - ended < 400 && e.target.closest('.row,.what')) { e.preventDefault(); e.stopPropagation(); } }, true);   // a drag never opens the row; a key press (detail 0) still does
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('pagehide', stop);
  return { live, stop };
}
