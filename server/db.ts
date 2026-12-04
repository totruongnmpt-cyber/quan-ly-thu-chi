import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type DB = Database.Database;

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(here, '../database/migrations');

export function openDatabase(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

export function migrate(db: DB): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r: any) => r.version));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  const done: string[] = [];
  for (const f of files) {
    if (applied.has(f)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(f, new Date().toISOString());
    })();
    done.push(f);
  }
  return done;
}

/** Kiểm tra file có phải database MY MONEY CAFÉ hợp lệ (dùng khi restore). */
export function validateDatabaseFile(file: string): { ok: boolean; reason?: string } {
  let db: DB | null = null;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') return { ok: false, reason: 'File database bị lỗi (integrity_check)' };
    const tables = new Set(db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all().map((r: any) => r.name));
    for (const t of ['profiles', 'accounts', 'transactions', 'categories', 'schema_migrations']) {
      if (!tables.has(t)) return { ok: false, reason: `Thiếu bảng ${t}, không phải file sao lưu của app` };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, reason: 'Không đọc được file database: ' + e.message };
  } finally {
    db?.close();
  }
}
