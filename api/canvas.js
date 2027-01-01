import { owner, json } from '../lib/auth.js';
import { overview, course, read } from '../lib/canvas.js';

export const GET = owner(async request => {
  const q = new URL(request.url).searchParams;
  return json(await (q.has('read') ? read(q.get('read')) : q.has('course') ? course(q.get('course')) : overview()));
});
