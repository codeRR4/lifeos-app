// Keeps a localStorage entry and its server copy the same. The app reads and writes localStorage as usual, then calls changed(key).
import { merge3, keepBoth } from './merge.js';

const STORE = { food: 'nomsflow_v2_au_state', habits: 'lifeos-habits' };
export const storeOf = key => STORE[key] || `los:${key}`;
const watched = new Set(), okAt = {}, timers = {};
let failed = false;

// What the server and this device last agreed on. In IndexedDB, because localStorage is only about 5 MB.
const db = new Promise((ok, no) => { const r = indexedDB.open('lifeos', 1); r.onupgradeneeded = () => r.result.createObjectStore('base'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
db.catch(() => {});
const base = async (mode, fn) => { const s = (await db).transaction('base', mode).objectStore('base'); return new Promise((ok, no) => { const r = fn(s); s.transaction.oncomplete = () => ok(r.result); s.transaction.onabort = s.transaction.onerror = () => no(s.transaction.error); }); };

const lost = () => { throw new Error('No connection. Try again when you are online.'); };   // the browser's own words are not for people
export async function api(path, init) {
  const r = await fetch(path, { cache: 'no-store', ...init }).catch(lost);
  if (r.status === 401) { location.href = `/login/${LifeOS.unsaved?.() || ''}`; throw new Error('Signed out'); }
  const body = await r.json().catch(() => r.ok ? lost() : {});   // a good answer that was cut off is a lost one
  if (!r.ok) throw Object.assign(new Error(body.error || 'Could not reach LifeOS'), { status: r.status });
  return body;
}
const put = (key, rev, value) => api(`/api/docs?key=${key}`, { method: 'PUT', body: JSON.stringify({ rev, value }) });
const parse = raw => { try { return raw ? JSON.parse(raw) : undefined; } catch { return undefined; } };

// The agreed copy counts only while the text it was agreed on is still here. If a browser drops the text and keeps the copy, an app starts empty, and what is missing would look deleted and go from the server too.
// So a mark stands beside the text and goes when the text goes. A copy from before there were marks (no `marked`) counts, unless the text was once seen missing: then the mark is 'lost'.
const mark = key => `los:agreed:${key}`;
const see = key => { if (parse(localStorage.getItem(storeOf(key))) === undefined) try { localStorage.setItem(mark(key), 'lost'); } catch { localStorage.removeItem(mark(key)); } return localStorage.getItem(mark(key)); };
const agree = async (key, m) => {
  let marked = true; try { localStorage.setItem(mark(key), 'yes'); } catch { marked = false; }   // no room for the mark: as before
  await base('readwrite', s => s.put({ ...m, marked }, key));
};

async function run(key) {
  const store = storeOf(key);
  let m = { ...(await base('readonly', s => s.get(key)) || { rev: 0 }), kept: true }, changed = false;
  for (let i = 0; i < 6; i++) {
    const asked = m.rev, remote = await api(`/api/docs?key=${key}&since=${asked}`);
    const seen = see(key), mine = parse(localStorage.getItem(store));   // read after the wait, so an edit made meanwhile is included
    if (m.rev && (mine === undefined || (m.marked ? seen !== 'yes' : m.kept && seen === 'lost'))) { m = { rev: 0 }; if (asked) continue; }
    let value = mine;
    if (!remote.same && remote.value !== null) {
      // First sync on this device: there is no shared past, so the server wins any clash.
      const pick = key.startsWith('journal') ? keepBoth : m.base === undefined ? (_, t) => t : undefined;
      value = mine === undefined ? remote.value : merge3(m.base, mine, remote.value, pick);
      if (JSON.stringify(value) !== JSON.stringify(mine)) { localStorage.setItem(store, JSON.stringify(value)); changed = true; dispatchEvent(new CustomEvent('lifeos:synced', { detail: { key, changed: true } })); }
      m = { rev: remote.rev, base: remote.value };
    }
    if (value !== undefined && JSON.stringify(value) !== JSON.stringify(m.base)) {
      try { m = { rev: (await put(key, m.rev, value)).rev, base: value }; }
      catch (e) { if (e.status === 409) continue; throw e; }
    }
    await agree(key, m);
    return changed;
  }
  throw new Error('Too many changes at once');
}
export async function sync(key) {
  watched.add(key); see(key); let done = false;
  try {
    // One tab at a time, or two tabs could each push from the same starting point.
    await navigator.locks.request(`lifeos-${key}`, () => run(key));
    okAt[key] = Date.now(); failed = false; done = true;
    dispatchEvent(new CustomEvent('lifeos:synced', { detail: { key, changed: false } }));
  } catch (e) { console.warn('sync', key, e); failed = true; }
  document.documentElement.toggleAttribute('data-unsynced', failed);
  return done;
}
export const changed = key => { clearTimeout(timers[key]); timers[key] = setTimeout(() => { delete timers[key]; sync(key); }, 500); };
export const fresh = key => Date.now() - (okAt[key] || 0) < 150e3;   // just checked with the server

const all = () => { if (!document.hidden) watched.forEach(sync); };
setInterval(all, 60e3);
addEventListener('online', all);
document.addEventListener('visibilitychange', () => { if (!document.hidden) all(); else for (const k in timers) { clearTimeout(timers[k]); delete timers[k]; sync(k); } });
globalThis.LifeOS = { sync, changed, fresh, api, put };
