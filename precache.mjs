// What the service worker saves: every built file with its hash, so a new file is never forgotten. Not the login page (nothing else opens before the password) and not the worker itself.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';

export const precache = dir => Object.fromEntries(readdirSync(dir, { recursive: true }).map(f => f.replaceAll('\\', '/')).sort()
  .filter(f => statSync(`${dir}/${f}`).isFile() && !/^login\/|^sw\.js$|\.txt$/.test(f))
  .map(f => [`/${f.replace(/(^|\/)index\.html$/, '$1')}`, createHash('sha256').update(readFileSync(`${dir}/${f}`)).digest('base64')]));
