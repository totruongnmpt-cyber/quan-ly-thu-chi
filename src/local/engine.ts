// "Máy chủ" chạy ngay trong trình duyệt: SQLite (sql.js) + IndexedDB. Không cần mạng sau lần tải đầu.
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import JSZip from 'jszip';
import type { FileStore } from '../../server/context';
import { idb } from './idb';
import { LocalDb } from './sqlite';

const DB_KEY = 'db:main';
const DB_NAME_IN_ZIP = 'my-money-cafe.db';
const migrations = import.meta.glob('../../database/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

let SQL: SqlJsStatic;
let db: LocalDb;
let dirty = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> = Promise.resolve();
const listeners = new Set<(reason: 'saved' | 'replaced') => void>();

const localChange = new Set<() => void>();
/** Báo có thay đổi dữ liệu do người dùng (để đồng bộ biết cần đẩy lên). */
export function onLocalChange(fn: () => void) {
  localChange.add(fn);
  return () => localChange.delete(fn);
}
export function notifyLocalChange() {
  for (const l of localChange) l();
}

export function onDataChanged(fn: (reason: 'saved' | 'replaced') => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function migrate(d: LocalDb) {
  d.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const applied = new Set(d.prepare('SELECT version FROM schema_migrations').all().map((r) => String(r.version)));
  for (const path of Object.keys(migrations).sort()) {
    const name = path.split('/').pop()!;
    if (applied.has(name)) continue;
    d.transaction(() => {
      d.raw.exec(migrations[path]);
      d.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(name, new Date().toISOString());
    })();
  }
}

function openBytes(bytes?: Uint8Array) {
  const d = new LocalDb(new SQL.Database(bytes));
  d.raw.exec('PRAGMA foreign_keys = ON');
  return d;
}

/** Mở một bản dữ liệu chỉ để xem (trang Quản trị). Nhớ gọi close() khi xong. */
export function openViewer(bytes: Uint8Array) {
  const d = openBytes(bytes);
  migrate(d); // bản của người dùng app cũ: nâng cấu trúc trong bộ nhớ để đọc giống bản mới
  return d;
}

/** Kiểm tra file có phải database MY MONEY CAFÉ hợp lệ. */
export function validateDbBytes(bytes: Uint8Array): string | null {
  let d: LocalDb | null = null;
  try {
    d = openBytes(bytes);
    if (d.pragma('integrity_check', { simple: true }) !== 'ok') return 'File database bị lỗi (integrity_check)';
    const tables = new Set(d.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all().map((r) => String(r.name)));
    for (const t of ['profiles', 'accounts', 'transactions', 'categories', 'schema_migrations']) {
      if (!tables.has(t)) return `Thiếu bảng ${t}, không phải file sao lưu của app`;
    }
    return null;
  } catch (e) {
    return 'Không đọc được file database: ' + (e as Error).message;
  } finally {
    d?.close();
  }
}

function attach(d: LocalDb) {
  d.onWrite = () => {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(() => void persist(), 400);
  };
}

/** Chỉ cho 1 tab dùng dữ liệu tại một thời điểm, tránh 2 tab ghi đè lẫn nhau. */
export function acquireSingleTab(): Promise<boolean> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    locks
      .request('mmc-db', { ifAvailable: true }, (lock) => {
        resolve(!!lock);
        return lock ? new Promise<void>(() => undefined) : undefined;
      })
      .catch(() => resolve(true));
  });
}

let readyP: Promise<void> | null = null;
export function ready() {
  if (!readyP) {
    readyP = (async () => {
      SQL = await initSqlJs({ locateFile: () => wasmUrl });
      const saved = await idb.get<Uint8Array>('kv', DB_KEY);
      db = openBytes(saved ?? undefined);
      migrate(db);
      attach(db);
      if (!saved) await persist(true);
      // Xin trình duyệt giữ dữ liệu lâu dài (không tự xóa khi thiếu bộ nhớ).
      navigator.storage?.persist?.().catch(() => undefined);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void persist();
      });
      window.addEventListener('pagehide', () => void persist());
    })();
  }
  return readyP;
}

export function getDb() {
  return db;
}

/** Ghi file SQLite xuống IndexedDB. Gọi tuần tự để không ghi chồng. */
export function persist(force = false): Promise<void> {
  if (!dirty && !force) return saving;
  dirty = false;
  clearTimeout(timer);
  const bytes = db.raw.export();
  saving = saving.then(async () => {
    await idb.put('kv', DB_KEY, bytes);
    await idb.put('kv', 'db:saved_at', new Date().toISOString());
    for (const l of listeners) l('saved');
  });
  return saving;
}

export function exportDbBytes(): Uint8Array {
  return db.raw.export();
}

/** Thay toàn bộ database (dùng khi khôi phục / tải bản từ Google Drive). */
export async function replaceDb(bytes: Uint8Array) {
  const err = validateDbBytes(bytes);
  if (err) throw new Error(err);
  const next = openBytes(bytes);
  migrate(next);
  db.close();
  db = next;
  attach(db);
  await persist(true);
  for (const l of listeners) l('replaced');
}

/** Bắt đầu một database trống (đổi sang tài khoản chưa có dữ liệu trên máy này). Gọi sau khi đã cất bản cũ. */
export async function resetEmpty() {
  const next = openBytes();
  migrate(next);
  db.close();
  db = next;
  attach(db);
  await persist(true);
  for (const l of listeners) l('replaced');
}

// ---------- Tệp đính kèm ----------
const fileKey = (rel: string) => 'att:' + rel;
let remoteFetcher: ((rel: string) => Promise<Uint8Array | null>) | null = null;
/** Nguồn dự phòng khi ảnh chưa có trên máy (ví dụ tải từ Google Drive). */
export function setRemoteFileFetcher(fn: typeof remoteFetcher) {
  remoteFetcher = fn;
}
export const browserFiles: FileStore & { list(): Promise<string[]> } = {
  async write(rel, data) {
    await idb.put('files', fileKey(rel), data);
    for (const l of listeners) l('saved');
  },
  async read(rel) {
    const local = await idb.get<Uint8Array>('files', fileKey(rel));
    if (local) return local;
    return remoteFetcher ? remoteFetcher(rel) : null;
  },
  async remove(rel) {
    await idb.del('files', fileKey(rel));
  },
  async list() {
    return (await idb.keys('files')).filter((k) => k.startsWith('att:')).map((k) => k.slice(4));
  },
};

// ---------- Sao lưu trên máy ----------
interface Snapshot {
  name: string;
  created_at: string;
  size: number;
  data: Uint8Array; // file SQLite (không kèm ảnh, ảnh vẫn nằm trong kho tệp)
}

function stamp() {
  const vn = new Date(Date.now() + 7 * 3600000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${vn.getUTCFullYear()}${p(vn.getUTCMonth() + 1)}${p(vn.getUTCDate())}-${p(vn.getUTCHours())}${p(vn.getUTCMinutes())}${p(vn.getUTCSeconds())}`;
}

export async function createSnapshot(label: 'manual' | 'auto' | 'before-restore' | 'before-sync' | 'before-account') {
  await persist();
  return storeSnapshotBytes(exportDbBytes(), label);
}

/** Cất một bản database bất kỳ (ví dụ bản trên tài khoản sắp bị ghi đè) vào danh sách sao lưu trên máy. */
export async function storeSnapshotBytes(data: Uint8Array, label: string) {
  const name = `mmc-backup-${stamp()}-${label}.zip`;
  const snap: Snapshot = { name, created_at: new Date().toISOString(), size: data.byteLength, data };
  await idb.put('backups', name, snap);
  await pruneSnapshots();
  return { name, size: data.byteLength };
}

async function pruneSnapshots() {
  const names = (await idb.keys('backups')).sort().reverse();
  // Bản chụp trước khi nối tài khoản / bản trên tài khoản bị thay được giữ riêng, không bị bản tự động đẩy ra.
  const keep = { auto: 7, manual: 10, other: 5, account: 10 };
  const count = { auto: 0, manual: 0, other: 0, account: 0 };
  for (const n of names) {
    const kind = n.endsWith('-auto.zip') ? 'auto' : n.endsWith('-manual.zip') ? 'manual' : /-(before-account|cloud-copy)\.zip$/.test(n) ? 'account' : 'other';
    count[kind]++;
    if (count[kind] > keep[kind]) await idb.del('backups', n);
  }
}

export async function listSnapshots() {
  const out: { name: string; size: number; created_at: string }[] = [];
  for (const n of await idb.keys('backups')) {
    const s = await idb.get<Snapshot>('backups', n);
    if (s) out.push({ name: s.name, size: s.size, created_at: s.created_at });
  }
  return out.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function autoSnapshotIfNeeded() {
  const today = stamp().slice(0, 8);
  const has = (await idb.keys('backups')).some((n) => n.startsWith(`mmc-backup-${today}`) && n.endsWith('-auto.zip'));
  if (!has) await createSnapshot('auto');
}

/** Gói zip đầy đủ (database + ảnh), cùng định dạng với bản máy tính cũ. */
export async function buildBackupZip(dbBytes?: Uint8Array) {
  await persist();
  const zip = new JSZip();
  zip.file(DB_NAME_IN_ZIP, dbBytes ?? exportDbBytes());
  for (const rel of await browserFiles.list()) {
    const f = await browserFiles.read(rel);
    if (f) zip.file('attachments/' + rel, f);
  }
  zip.file('BACKUP_INFO.txt', `MY MONEY CAFE backup\nCreated: ${new Date().toISOString()}\nContents: ${DB_NAME_IN_ZIP} + attachments/\n`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function snapshotZip(name: string) {
  const s = await idb.get<Snapshot>('backups', name);
  if (!s) throw new Error('Không tìm thấy bản sao lưu');
  return buildBackupZip(s.data);
}

/** Khôi phục từ file .zip / .db. Ảnh trong zip được thêm vào kho ảnh (không xóa ảnh hiện có). */
export async function restoreFromFile(name: string, bytes: Uint8Array) {
  const lower = name.toLowerCase();
  let dbBytes: Uint8Array;
  const files: [string, Uint8Array][] = [];
  if (lower.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(bytes);
    const entry = zip.file(DB_NAME_IN_ZIP);
    if (!entry) throw new Error(`File zip không chứa ${DB_NAME_IN_ZIP}`);
    dbBytes = await entry.async('uint8array');
    for (const [path, f] of Object.entries(zip.files)) {
      const m = path.replace(/\\/g, '/').match(/^attachments\/(\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z]{3,4})$/);
      if (m && !f.dir) files.push([m[1], await f.async('uint8array')]);
    }
  } else if (lower.endsWith('.db') || lower.endsWith('.sqlite')) {
    dbBytes = bytes;
  } else {
    throw new Error('Chỉ hỗ trợ file sao lưu .zip hoặc .db');
  }
  const err = validateDbBytes(dbBytes);
  if (err) throw new Error(err);
  const safety = await createSnapshot('before-restore');
  for (const [rel, data] of files) await browserFiles.write(rel, data);
  await replaceDb(dbBytes);
  return { restored: true, safety_backup: safety.name };
}

export async function restoreSnapshot(name: string) {
  const s = await idb.get<Snapshot>('backups', name);
  if (!s) throw new Error('Không tìm thấy bản sao lưu');
  const safety = await createSnapshot('before-restore');
  await replaceDb(s.data);
  return { restored: true, safety_backup: safety.name };
}
