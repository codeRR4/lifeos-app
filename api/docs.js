// The synced data. Each doc is one JSON value with a revision number; a write must name the revision it was based on.
import { owner, json, fail } from '../lib/auth.js';
import { query } from '../lib/db.js';

const KEY = /^(food|habits|tasks|journal-\d{4}|pic-board-\d{1,16})$/;
const MAX = 4 * 1024 * 1024;   // Vercel's own limit is 4.5 MB
const keyOf = request => { const k = new URL(request.url).searchParams.get('key'); if (!KEY.test(k || '')) throw fail(400, 'Unknown document'); return k; };
const out = r => ({ rev: r?.rev ?? 0, value: r?.value == null ? null : JSON.parse(r.value) });

export const GET = owner(async request => {
  const q = new URL(request.url).searchParams;
  if (q.get('list') === 'pics') return json(await query("select key, rev, value is null as gone from docs where key like 'pic-%'"));
  const [row] = await query('select rev, value from docs where key = $1', [keyOf(request)]);
  if (row && row.rev === Number(q.get('since'))) return json({ rev: row.rev, same: true });
  return json(out(row));
});
export const PUT = owner(async request => {
  const key = keyOf(request), text = await request.text();
  if (text.length > MAX) throw fail(413, 'Too large to sync');
  let body; try { body = JSON.parse(text); } catch { throw fail(400, 'Not JSON'); }
  if (!Number.isInteger(body?.rev) || body.value === undefined) throw fail(400, 'Missing rev or value');
  const value = body.value === null ? null : JSON.stringify(body.value);   // null marks a deleted picture
  const [saved] = body.rev === 0
    ? await query('insert into docs (key, rev, value) values ($1, 1, $2) on conflict do nothing returning rev', [key, value])
    : await query('update docs set rev = rev + 1, value = $2, updated_at = now() where key = $1 and rev = $3 returning rev', [key, value, body.rev]);
  return saved ? json(saved) : json({ error: 'Changed on another device' }, 409);
});
