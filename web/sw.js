// A page first asks which release is online, so a deploy shows at once. The same release, or no answer in 4 seconds: all from the saved copy. Only the files in FILES are ever saved, so never /api/ (private) or /login/.
const FILES = {}, CACHE = 'lifeos-BUILD';   // build.mjs fills in both: every file of this release with its hash
const NEEDED = /(\/|\.js|\.css)$/;   // without a picture, a font or the food list the app still works
const key = path => `${path}?${FILES[path]}`, saved = async path => (await caches.open(CACHE)).match(key(path));
const save = async path => {
  // An unchanged file is copied from the release before. The hash refuses a file of another release and any error page; a redirect means signed out.
  const r = await caches.match(key(path)) || await fetch(path, { cache: 'no-cache', redirect: 'error', integrity: `sha256-${FILES[path]}`, headers: { 'x-vercel-skip-toolbar': '1' } });
  await (await caches.open(CACHE)).put(key(path), r);
};
// Saves what is not there yet. What did arrive stays, so the next try only fetches the rest.
const fill = async () => {
  const have = new Set((await (await caches.open(CACHE)).keys()).map(r => r.url)), todo = Object.keys(FILES).filter(p => !have.has(new URL(key(p), location).href));
  const done = await Promise.allSettled(todo.map(save)), bad = done.find((r, i) => r.reason && NEEDED.test(todo[i]));
  if (bad) throw bad.reason;
};
// A new release takes over only while no page is being opened. The browser stops an old worker that is still busy 5 seconds after skipWaiting, and the page it was answering then hangs or gets the files of the new release.
let busy = 0;   // pages being opened, and for 2 seconds after that, while they ask for their files
const calm = () => new Promise(ok => {
  if (!registration.active) return ok();
  const c = new MessageChannel(); c.port1.onmessage = ok; registration.active.postMessage('may I', [c.port2]);
  setTimeout(ok, 3e4);   // a worker from before this rule never answers
});
addEventListener('message', e => e.waitUntil((async () => { while (busy) await new Promise(ok => setTimeout(ok, 100)); e.ports[0].postMessage('yes'); })()));
// A release that is not complete does not install: the one before keeps working, and the next visit tries again.
addEventListener('install', e => e.waitUntil(fill().then(calm).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
// A page and its files come from one place, or two releases would mix. ours: page -> true for the saved copy, false for the network.
const ours = new Map();
let last;   // for a page this worker does not know: opened before it started, or in a browser without resultingClientId
const slow = () => new Promise((_, no) => setTimeout(no, 4000));
// The server's own sw.js names its release. Signed out, it is a redirect, so the page goes to the network and on to the login.
const same = async () => { const r = await fetch('/sw.js', { cache: 'no-cache', redirect: 'manual' }); return r.ok && (await r.text()).includes(`'${CACHE}'`); };
const open = async (e, path) => {
  const late = slow();
  let r;
  try { if (!await Promise.race([same(), late])) r = await Promise.race([fetch(e.request), late]); } catch {}
  const copy = r ? undefined : await saved(path);
  ours.set(e.resultingClientId, last = !!copy);
  return r || copy || fetch(e.request);
};
const file = async (e, path) => {
  const mine = ours.get(e.clientId) ?? await (last ??= Promise.race([same(), slow()]).catch(() => true));
  return mine && await saved(path) || fetch(e.request);
};
addEventListener('fetch', e => {
  const u = new URL(e.request.url), path = u.pathname, page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin || !Object.hasOwn(FILES, path)) return;
  if (page) { busy++; const done = () => setTimeout(() => busy--, 2000), r = open(e, path); r.then(done, done); e.respondWith(r); } else e.respondWith(file(e, path));
  if (page) e.waitUntil(fill().catch(() => {}));   // a picture that was missing at install
});
