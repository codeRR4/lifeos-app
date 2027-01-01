// The synced data, in one file on this computer. Takes the few Postgres queries that api/docs.js sends.
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(process.env.LIFEOS_DB);
db.exec('pragma journal_mode = wal; create table if not exists docs (key text primary key, rev int not null, value text, updated_at text)');
db.function('now', () => new Date().toISOString());
export const query = async (text, args = []) => db.prepare(text).all(Object.fromEntries(args.map((v, i) => [`$${i + 1}`, v])));
