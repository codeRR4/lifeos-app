import { sync } from './sync.js';
import { keys } from './keys.js';
import './meals.js';
if (location.pathname.startsWith('/food/')) ['food', 'habits'].forEach(sync);   // Habits for its lunch and snacks
// N opens New reminder on Today; the home pages do that themselves (app.js). 1 to 5 press the tabs of the bar. The one that is open stays as it is, but from a course 3 goes back to Canvas.
keys(k => {
  if (k === 'n' && location.pathname !== '/') { location.href = '/#new'; return true; }
  const a = document.querySelectorAll('#los a')[k - 1]; if (!a) return;
  if (a.hash ? a.href !== location.href : !a.hasAttribute('aria-current')) a.click();
  return true;
});
// With very large text the tabs stand in more rows, and the page starts below them. The look of the bar sets --los; this only makes it larger.
const bar = document.querySelector('#los');
const rows = () => {
  const root = document.documentElement.style; root.removeProperty('--los');
  const h = bar.offsetHeight; if (h > parseFloat(getComputedStyle(bar).minHeight) + 1) root.setProperty('--los', `${h}px`);
};
rows(); addEventListener('resize', rows); new ResizeObserver(() => requestAnimationFrame(rows)).observe(bar);
navigator.serviceWorker?.register('/sw.js').catch(() => {});
// Safari gives a clicked button no focus, so it takes the focus a script then sets (a pop-up opening or closing) for keyboard focus and draws the ring. After a press by mouse or finger the ring waits for the next key (shell.css).
// A page that loses the focus (to a frame, the browser's own bar) misses that key, so there the wait ends too. A modifier alone moves nothing.
const press = e => /^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key) || document.documentElement.toggleAttribute('data-pressed', e.type === 'pointerdown');
for (const t of ['pointerdown', 'keydown']) addEventListener(t, press, true);
addEventListener('blur', press);
