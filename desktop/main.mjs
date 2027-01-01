// LifeOS as an app for Mac and Windows. The pages and functions run at lifeos://app inside this program: nothing listens on the network, and no other program can reach them.
import { app, BrowserWindow, dialog, Menu, protocol, safeStorage, session, shell } from 'electron';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const HOME = 'lifeos://app', ROOT = join(import.meta.dirname, '..'), DIST = join(ROOT, 'dist');
const NAMES = ['APPLE_ID', 'APPLE_APP_PASSWORD', 'CANVAS_URL', 'CANVAS_TOKEN', 'GEMINI_API_KEY', 'CALORIE_API_KEY', 'USDA_API_KEY'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const MAC = process.platform === 'darwin';
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

protocol.registerSchemesAsPrivileged([{ scheme: 'lifeos', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (process.env.LIFEOS_HOME) app.setPath('userData', process.env.LIFEOS_HOME);   // for trying it out with invented data
if (!app.requestSingleInstanceLock()) app.exit();

/* The connections' passwords and keys: one file, locked with a key that the Mac's keychain or Windows keeps. Written only when something is connected. */
const FILE = join(app.getPath('userData'), 'connections');
let kept = { values: {}, place: null }, saving = Promise.resolve();
async function keep(next) {
  writeFileSync(`${FILE}.new`, await safeStorage.encryptStringAsync(JSON.stringify(next)), { mode: 0o600 });
  renameSync(`${FILE}.new`, FILE); kept = next;
  for (const n of NAMES) if (next.values[n]) process.env[n] = next.values[n]; else delete process.env[n];
}
async function open() {
  for (const n of NAMES) delete process.env[n];
  // The functions still want a password and a cookie. New ones each time: only this program ever holds them.
  Object.assign(process.env, { SESSION_SECRET: randomBytes(32).toString('hex'), LIFEOS_PASSWORD: randomBytes(32).toString('hex'), LIFEOS_DB: join(app.getPath('userData'), 'lifeos.db') });
  if (!existsSync(FILE)) return;
  try { kept = JSON.parse((await safeStorage.decryptStringAsync(readFileSync(FILE))).result); Object.assign(process.env, kept.values); }
  catch (e) {
    console.error('Could not open the connections file', e.message);
    if (dialog.showMessageBoxSync({ type: 'warning', message: 'LifeOS could not open your saved connections', detail: 'Your reminders, habits, food and diary are fine. ' + (MAC ? 'If you pressed Deny when macOS asked about the keychain, quit and open LifeOS again.' : 'Quit and open LifeOS again.') + ' Or go on without connections and set them up again.', buttons: ['Quit', 'Go on without them'], defaultId: 0, cancelId: 0 }) === 0) app.exit();
  }
}
const status = () => json({ set: Object.fromEntries(NAMES.map(n => [n, !!kept.values[n]])), place: kept.place?.name || '' });
async function setup(request) {
  if (request.method === 'GET') return status();
  let found;
  const body = await request.json().catch(() => null), names = Object.keys(body || {});
  if (request.method !== 'PUT' || !names.length || !names.every(n => (n === 'place' || NAMES.includes(n)) && typeof body[n] === 'string' && body[n].length < 2000)) return json({ error: 'LifeOS did not understand that. Try again.' }, 400);
  if ('place' in body) {
    const name = body.place.trim();
    if (!name) found = null;
    else {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8e3) }).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!r) return json({ error: 'Could not look up the town. Check your connection and try again.' }, 502);
      const p = r.results?.[0]; if (!p) return json({ error: 'No town with that name. Check the spelling.' }, 400);
      found = { name: p.name, lat: +p.latitude.toFixed(1), lon: +p.longitude.toFixed(1) };
    }
  }
  // One save at a time, each from what the last one left, or two quick ones would lose a key.
  const saved = saving.then(() => keep({ values: { ...kept.values, ...Object.fromEntries(NAMES.filter(n => n in body).map(n => [n, body[n].trim()])) }, place: found === undefined ? kept.place : found }));
  saving = saved.catch(() => {});
  try { await saved; } catch (e) { console.error(e.message); return json({ error: MAC ? 'macOS did not let LifeOS save that. Allow it to use the keychain, then try again.' : 'Windows did not let LifeOS save that. Try again.' }, 500); }
  return status();
}

/* What Vercel does for the website: files, functions, the signed-in cookie. */
let newCookie;
async function serve(request) {
  const url = new URL(request.url);
  if (url.host !== 'app') return new Response('Not found', { status: 404 });
  if (!url.pathname.startsWith('/api/')) {
    let f = normalize(join(DIST, decodeURIComponent(url.pathname))); if (url.pathname.endsWith('/')) f = join(f, 'index.html');
    if (!f.startsWith(DIST)) return new Response('Not found', { status: 404 });
    try { return new Response(await readFile(f), { headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' } }); }
    catch { return new Response('Not found', { status: 404 }); }
  }
  const headers = new Headers(request.headers);
  headers.set('host', 'app'); headers.set('sec-fetch-site', 'same-origin');   // true: `ours` has turned the rest away
  headers.set('cookie', newCookie().split(';')[0]);
  if (kept.place) { headers.set('x-vercel-ip-latitude', kept.place.lat); headers.set('x-vercel-ip-longitude', kept.place.lon); headers.set('x-vercel-ip-city', encodeURIComponent(kept.place.name)); }
  const name = url.pathname.slice(5);
  if (name === 'setup') return setup(request);
  const fn = Object.hasOwn(API, name) && (await import(API[name]))[request.method];
  if (!fn) return new Response('Not found', { status: 404 });
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  if (body) headers.set('content-length', body.byteLength);
  return fn(new Request(`https://app${url.pathname}${url.search}`, { method: request.method, headers, body }));
}
const API = { calendar: '../api/calendar.js', calorie: '../api/calorie.mjs', canvas: '../api/canvas.js', docs: '../api/docs.js', gemini: '../api/gemini.mjs', usda: '../api/usda.mjs', weather: '../api/weather.js' };

// Only LifeOS's own pages may use the functions: not a page from Canvas. Without a known frame, as for a page that has just closed, only a save passes: a stranger cannot send PUT or DELETE here.
const ours = d => { try { if (d.frame) return d.frame.origin === HOME; } catch { /* closed */ } return ['PUT', 'DELETE'].includes(d.method); };
const inside = u => { try { const { protocol: p, host } = new URL(u); return p === 'lifeos:' && host === 'app'; } catch { return false; } };
const outside = u => { if (/^(https?|mailto):/.test(u)) shell.openExternal(u); };
function show(path = '/') {
  const [had] = BrowserWindow.getAllWindows();
  if (had) { if (had.isMinimized()) had.restore(); had.focus(); if (path !== '/') had.loadURL(HOME + path); return; }
  const w = new BrowserWindow({ width: 1280, height: 860, minWidth: 360, minHeight: 480, backgroundColor: '#10100f', title: 'LifeOS', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  w.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', e => { if (!inside(e.url)) { e.preventDefault(); outside(e.url); } });
  w.webContents.on('will-frame-navigate', e => { if (!e.isMainFrame && inside(e.url)) e.preventDefault(); });
  w.loadURL(HOME + path);
}

app.on('second-instance', () => show());
app.on('activate', () => show());
app.on('window-all-closed', () => { if (!MAC) app.quit(); });
app.whenReady().then(async () => {
  await open();
  ({ newCookie } = await import('../lib/auth.js'));
  protocol.handle('lifeos', r => serve(r).catch(e => { console.error(e); return json({ error: 'Something went wrong.' }, 500); }));
  session.defaultSession.webRequest.onBeforeRequest({ urls: [`${HOME}/api/*`] }, (d, done) => done({ cancel: !ours(d) }));
  session.defaultSession.setPermissionRequestHandler((w, what, done, { requestingUrl }) => done(inside(requestingUrl) && ['media', 'clipboard-sanitized-write', 'persistent-storage'].includes(what)));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(MAC ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Set up connections', click: () => show('/setup/') }, { label: 'Show my data', click: () => shell.showItemInFolder(process.env.LIFEOS_DB) }, { type: 'separator' }, { role: 'close' }] },
    { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' },
  ]));
  show();
});
