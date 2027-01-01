// The lunch and snacks chosen in Habits go into Food (intoFood in apps/habits/food.js), on every page that syncs both.
import { storeOf, sync, changed } from './sync.js';
import { intoFood } from '/habits/food.js';
import { iso } from '/habits/logic.js';

const read = key => JSON.parse(localStorage.getItem(storeOf(key)) || '{}');
const filled = () => { const F = read('food'); return intoFood(F, read('habits'), iso(new Date())) && F; };
let busy = false;
addEventListener('lifeos:synced', async () => {
  if (busy) return;
  busy = true;
  try {
    // Food is fetched last. An older copy would bring back what was removed or resized on another device.
    if (!filled() || !await sync('habits') || !await sync('food')) return;
    const F = filled(); if (!F) return;
    localStorage.setItem(storeOf('food'), JSON.stringify(F));
  } catch (e) { return console.warn('meals', e); }   // unreadable or full: leave both as they are
  finally { busy = false; }
  dispatchEvent(new CustomEvent('lifeos:synced', { detail: { key: 'food', changed: true } }));   // the open page shows it
  changed('food');
});
