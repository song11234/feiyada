import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, existsSync, copyFileSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { resolve, relative, isAbsolute, join, extname } from 'node:path';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  output: { type: 'string' }, source: { type: 'string', default: 'storage/data/platform.sqlite' },
  'data-root': { type: 'string', default: 'storage/data' }, 'upload-root': { type: 'string', default: 'storage/uploads' },
  'target-uploads': { type: 'string', default: '/var/lib/feiyada/uploads' },
} });
if (!values.output) throw new Error('Usage: node scripts/deploy/export-data.mjs --output <new-directory>');
const output = resolve(values.output);
if (existsSync(output)) throw new Error('Output must be a new directory; existing files are never overwritten.');
const roots = [resolve(values['data-root']), resolve(values['upload-root'])];
const targetUploads = values['target-uploads'];
if (!targetUploads.startsWith('/') || targetUploads.includes('..')) throw new Error('Target uploads must be an absolute Linux path.');
mkdirSync(join(output, 'state', 'data'), { recursive: true });
mkdirSync(join(output, 'state', 'uploads'), { recursive: true });
const source = new DatabaseSync(resolve(values.source), { readOnly: true });
try { await backup(source, join(output, 'state', 'data', 'platform.sqlite')); }
finally { source.close(); }
const db = new DatabaseSync(join(output, 'state', 'data', 'platform.sqlite'));
const credentials = [];
const files = new Map();
let references = 0;
try {
  const check = db.prepare('PRAGMA integrity_check').get();
  if (Object.values(check)[0] !== 'ok') throw new Error('Source database integrity check failed.');
  db.exec('BEGIN IMMEDIATE');
  for (const table of ['media', 'assets', 'ticket_files', 'messages']) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) continue;
    for (const row of db.prepare(`SELECT id,path FROM ${table} WHERE path IS NOT NULL AND path!=''`).all()) {
      const sourcePath = resolve(row.path);
      if (!roots.some(root => { const subpath = relative(root, sourcePath); return subpath !== '..' && !subpath.startsWith('..\\') && !subpath.startsWith('../') && !isAbsolute(subpath); }))
        throw new Error(`Attachment outside data/upload roots: ${sourcePath}`);
      if (!statSync(sourcePath).isFile()) throw new Error(`Missing attachment: ${sourcePath}`);
      // Give each record its own file: deleting one attachment must not remove another record's copy.
      const digest = createHash('sha256').update(`${table}\0${row.id}\0`).update(readFileSync(sourcePath)).digest('hex');
      const extension = /^\.[a-z0-9]{1,8}$/i.test(extname(sourcePath)) ? extname(sourcePath).toLowerCase() : '';
      const filename = digest + extension;
      if (!files.has(filename)) {
        copyFileSync(sourcePath, join(output, 'state', 'uploads', filename));
        files.set(filename, statSync(sourcePath).size);
      }
      db.prepare(`UPDATE ${table} SET path=? WHERE id=?`).run(`${targetUploads}/${filename}`, row.id);
      references++;
    }
  }
  for (const user of db.prepare("SELECT id,username,role,active FROM users WHERE role!='customer'").all()) {
    const password = randomBytes(24).toString('base64url');
    const salt = randomBytes(16).toString('hex');
    db.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt, scryptSync(password, salt, 64).toString('hex'), user.id);
    credentials.push({ username: user.username, role: user.role, active: user.active, password });
  }
  db.exec('DELETE FROM sessions; COMMIT;');
  if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Foreign key check failed.');
} catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
finally { db.close(); }
writeFileSync(join(output, 'staff-credentials.json'), JSON.stringify(credentials, null, 2) + '\n', { mode: 0o600 });
const manifest = { createdAt: new Date().toISOString(), files: files.size, references, bytes: [...files.values()].reduce((a,b) => a+b, 0), targetUploads };
writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ output, ...manifest, credentials: join(output, 'staff-credentials.json') }, null, 2));
