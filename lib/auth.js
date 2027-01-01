// One owner, one password. The session cookie is an expiry date signed with a key made from both secrets,
// so changing LIFEOS_PASSWORD signs every device out.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

const DAYS = 180;
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
export const configured = () => (process.env.LIFEOS_PASSWORD || '').length >= 12 && (process.env.SESSION_SECRET || '').length >= 32;
const sign = exp => createHmac('sha256', process.env.SESSION_SECRET + '\0' + process.env.LIFEOS_PASSWORD).update(String(exp)).digest('base64url');

export const passwordOk = p => configured() && same(String(p), process.env.LIFEOS_PASSWORD);
export function newCookie(now = Date.now()) {
  const exp = now + DAYS * 864e5;
  return `los=${exp}.${sign(exp)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}
export function signedIn(request, now = Date.now()) {
  if (!configured()) return false;
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)los=(\d+)\.([\w-]+)/);
  return !!m && Number(m[1]) > now && same(m[2], sign(m[1]));
}
export const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', ...headers } });
// Second lock behind middleware.js, on every handler that touches private data.
export const owner = fn => async request => {
  if (!signedIn(request)) return json({ error: 'Signed out' }, 401);
  try { return await fn(request); }
  catch (e) { console.error(e); return json({ error: e.expose ? e.message : 'Something went wrong on the server.' }, e.status || 500); }
};
export const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
