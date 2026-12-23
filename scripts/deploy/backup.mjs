import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync, existsSync } from 'node:fs';
import { resolve, join, relative, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';

// Run while the service is stopped: this keeps attachments and the SQLite snapshot consistent.
const database = resolve(process.env.DATA_DIR || '/var/lib/feiyada/data', 'platform.sqlite');
const uploads = resolve(process.env.UPLOAD_DIR || '/var/lib/feiyada/uploads');
const root = resolve(process.env.BACKUP_DIR || '/var/backups/feiyada');
const keep = Number(process.env.BACKUP_KEEP || 7);
if (!Number.isInteger(keep) || keep < 1) throw new Error('BACKUP_KEEP must be a positive integer.');
const name = `backup-${new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')}`;
const staging = join(root, `.${name}`);
const destination = join(root, name);
mkdirSync(staging, { recursive: true, mode: 0o700 });
try {
  const db = new DatabaseSync(database, { readOnly: true });
  try { await backup(db, join(staging, 'platform.sqlite')); } finally { db.close(); }
  const snapshot = new DatabaseSync(join(staging, 'platform.sqlite'), { readOnly: true });
  try {
    if (Object.values(snapshot.prepare('PRAGMA integrity_check').get())[0] !== 'ok') throw new Error('Backup integrity check failed.');
    if (snapshot.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Backup foreign key check failed.');
  } finally { snapshot.close(); }
  const archive = spawnSync('tar', ['-czf', join(staging, 'uploads.tar.gz'), '-C', uploads, '.'], { encoding: 'utf8' });
  if (archive.status !== 0) throw new Error(archive.stderr || 'Attachment archive failed');
  writeFileSync(join(staging, 'manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), database, uploads }, null, 2) + '\n');
  renameSync(staging, destination);
  // The uploader must return success only after a separate storage service has accepted the complete backup.
  const uploader = process.env.BACKUP_UPLOAD_COMMAND;
  if (uploader) {
    if (!isAbsolute(uploader)) throw new Error('BACKUP_UPLOAD_COMMAND must be an absolute executable path.');
    const result = spawnSync(uploader, [destination], { stdio: 'inherit' });
    if (result.status !== 0) throw new Error('Offsite backup upload failed; existing backups have been retained.');
  }
  const backups = readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory() && /^backup-\d{4}-\d\d-\d\dT/.test(x.name)).map(x => x.name).sort().reverse();
  for (const expired of backups.slice(keep)) {
    const target = resolve(root, expired);
    const subpath = relative(root, target);
    if (!subpath || subpath.startsWith('..') || isAbsolute(subpath)) throw new Error('Unsafe backup retention path.');
    rmSync(target, { recursive: true });
  }
  console.log(JSON.stringify({ backup: destination, offsiteUploaded: Boolean(uploader) }));
} catch (error) {
  // Keep incomplete staging for diagnosis; it is never counted as a completed backup.
  console.error(error.message);
  process.exitCode = 1;
}
