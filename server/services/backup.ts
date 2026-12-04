import AdmZip from 'adm-zip';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attachmentsDir, backupsDir } from '../config.js';
import { validateDatabaseFile } from '../db.js';
import { badRequest } from '../lib/errors.js';
import type { Store } from '../store.js';

const DB_NAME = 'my-money-cafe.db';

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  // dùng giờ Việt Nam cho tên file dễ đọc
  const vn = new Date(d.getTime() + 7 * 3600000);
  return `${vn.getUTCFullYear()}${p(vn.getUTCMonth() + 1)}${p(vn.getUTCDate())}-${p(vn.getUTCHours())}${p(vn.getUTCMinutes())}${p(vn.getUTCSeconds())}`;
}

/** Tạo file sao lưu .zip gồm database (bản chụp nhất quán qua SQLite backup API) và thư mục ảnh chứng từ. */
export async function createBackup(store: Store, label = 'manual'): Promise<{ file: string; name: string; size: number }> {
  const dir = backupsDir(store.dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mmc-backup-'));
  try {
    const tmpDb = path.join(tmp, DB_NAME);
    await store.db.backup(tmpDb);
    const zip = new AdmZip();
    zip.addLocalFile(tmpDb);
    const att = attachmentsDir(store.dataDir);
    if (fs.existsSync(att)) zip.addLocalFolder(att, 'attachments');
    zip.addFile(
      'BACKUP_INFO.txt',
      Buffer.from(`MY MONEY CAFE backup\nCreated: ${new Date().toISOString()}\nLabel: ${label}\nContents: ${DB_NAME} + attachments/\n`, 'utf8'),
    );
    const name = `mmc-backup-${stamp()}-${label}.zip`;
    const file = path.join(dir, name);
    zip.writeZip(file);
    return { file, name, size: fs.statSync(file).size };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export function listBackups(store: Store) {
  const dir = backupsDir(store.dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^mmc-backup-.*\.zip$/.test(f))
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f, size: st.size, created_at: st.mtime.toISOString() };
    })
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export function backupPath(store: Store, name: string) {
  if (!/^mmc-backup-[\w-]+\.zip$/.test(name)) throw badRequest('Tên file sao lưu không hợp lệ');
  const file = path.join(backupsDir(store.dataDir), name);
  if (!fs.existsSync(file)) throw badRequest('Không tìm thấy file sao lưu');
  return file;
}

/** Giữ lại N bản sao lưu tự động gần nhất. */
export function pruneAutoBackups(store: Store, keep = 14) {
  const autos = listBackups(store).filter((b) => b.name.endsWith('-auto.zip'));
  for (const b of autos.slice(keep)) fs.rmSync(path.join(backupsDir(store.dataDir), b.name), { force: true });
}

/** Sao lưu tự động tối đa 1 lần/ngày. */
export async function autoBackupIfNeeded(store: Store) {
  const today = stamp().slice(0, 8);
  const exists = listBackups(store).some((b) => b.name.startsWith(`mmc-backup-${today}`) && b.name.endsWith('-auto.zip'));
  const hasProfile = store.db.prepare(`SELECT COUNT(*) n FROM profiles`).get() as { n: number };
  if (!exists && hasProfile.n > 0) {
    await createBackup(store, 'auto');
    pruneAutoBackups(store);
  }
}

/**
 * Khôi phục từ file .zip (sao lưu của ứng dụng) hoặc file .db.
 * Trước khi ghi đè luôn tạo bản sao lưu "before-restore" của dữ liệu hiện tại.
 */
export async function restoreBackup(store: Store, input: { buffer: Buffer; originalname: string }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mmc-restore-'));
  try {
    let dbPath: string;
    let attachmentsPath: string | null = null;
    const lower = input.originalname.toLowerCase();
    if (lower.endsWith('.zip')) {
      const zip = new AdmZip(input.buffer);
      for (const e of zip.getEntries()) {
        const target = path.resolve(tmp, e.entryName);
        if (!target.startsWith(path.resolve(tmp) + path.sep)) throw badRequest('File sao lưu chứa đường dẫn không hợp lệ');
      }
      zip.extractAllTo(tmp, true);
      dbPath = path.join(tmp, DB_NAME);
      if (!fs.existsSync(dbPath)) throw badRequest(`File zip không chứa ${DB_NAME}`);
      const att = path.join(tmp, 'attachments');
      if (fs.existsSync(att)) attachmentsPath = att;
    } else if (lower.endsWith('.db') || lower.endsWith('.sqlite')) {
      dbPath = path.join(tmp, DB_NAME);
      fs.writeFileSync(dbPath, input.buffer);
    } else {
      throw badRequest('Chỉ hỗ trợ file sao lưu .zip hoặc .db');
    }
    const check = validateDatabaseFile(dbPath);
    if (!check.ok) throw badRequest(check.reason ?? 'File sao lưu không hợp lệ');

    const safety = await createBackup(store, 'before-restore');
    store.db.close();
    try {
      for (const suffix of ['', '-wal', '-shm']) fs.rmSync(store.file + suffix, { force: true });
      fs.copyFileSync(dbPath, store.file);
      if (attachmentsPath) {
        const att = attachmentsDir(store.dataDir);
        fs.rmSync(att, { recursive: true, force: true });
        fs.cpSync(attachmentsPath, att, { recursive: true });
      }
    } finally {
      store.reopen();
    }
    return { restored: true, safety_backup: safety.name };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Xuất toàn bộ dữ liệu cá nhân dạng JSON (trừ mật khẩu & phiên). */
export function exportAllJson(store: Store) {
  const db = store.db;
  const tables = [
    'profiles',
    'accounts',
    'categories',
    'transactions',
    'attachments',
    'budgets',
    'budget_history',
    'savings_goals',
    'savings_contributions',
    'debts',
    'debt_payments',
    'recurring_transactions',
    'notifications',
    'app_settings',
    'audit_logs',
  ];
  const out: Record<string, unknown> = { app: 'MY MONEY CAFÉ', exported_at: new Date().toISOString(), money_unit: 'VND (integer)' };
  for (const t of tables) {
    const rows = db.prepare(`SELECT * FROM ${t}`).all() as Record<string, unknown>[];
    out[t] = t === 'profiles' ? rows.map(({ password_hash: _p, ...r }) => r) : rows;
  }
  return out;
}
