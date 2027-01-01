/* Keys for the Mac and for an iPad with a keyboard. */
// The shortcut a key press stands for, or nothing. By the letter it types, so every keyboard layout works; some need Shift for a digit.
export function named(e) {
  const k = e.key?.toLowerCase(); if (e.repeat || e.isComposing || e.defaultPrevented || e.altKey) return '';
  if (e.metaKey || e.ctrlKey) return !e.shiftKey && e.metaKey !== e.ctrlKey && { z: 'undo', k: 'find' }[k] || '';
  if (k === '/') return 'find';   // with Shift on many keyboards
  return /^[1-6?]$/.test(k) || /^[ne]$/.test(k) && !e.shiftKey ? k : '';
}
const FIELD = 'input:not([type=checkbox]),select,textarea';
// act(key) says whether it did something; if not, the press stays the browser's.
export function keys(act) {
  let held = false, used; for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(n, e => { held = e.buttons & 1 && !e.ctrlKey; }, true);   // a right click, with ctrl on a Mac, may never end in a pointerup
  document.addEventListener('keydown', e => {
    if (e.repeat && e.key === (used ?? e.key)) return e.preventDefault(); used = '';   // held down, it would fill the field that just opened, also when the press began on the page before this one
    const k = named(e); if (!k || held || e.target.isContentEditable || e.target.closest(FIELD)) return;
    if (document.querySelector('dialog[open]') || document.querySelector('#los').inert) return;   // every pop-up that is no dialog, and the open plus, make the bar inert
    if (act(k)) { e.preventDefault(); used = e.key; }
  });
}
