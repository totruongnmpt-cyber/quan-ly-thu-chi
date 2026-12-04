import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 as nobleSha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { DB } from '../db.js';
import { isValidDate, nowISO, todayVN } from '../lib/dates.js';
import { AppError, badRequest } from '../lib/errors.js';
import { DEFAULT_EXPENSE, DEFAULT_INCOME } from '../../database/seeds/default-categories.js';
import { assertMoney } from '../lib/money.js';

// Băm mật khẩu bằng scrypt (thư viện thuần JS, chạy được cả Node lẫn trình duyệt). Định dạng tương thích bản cũ.
const SCRYPT_N = 16384;
const SESSION_DAYS = 7;

const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (b: Uint8Array) => toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (s: string) => new TextEncoder().encode(s);

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scrypt(enc(password), salt, { N: SCRYPT_N, r: 8, p: 1, dkLen: 64 });
  return ['scrypt', SCRYPT_N, toB64(salt), toB64(hash)].join('$');
}

export function verifyPassword(password: string, stored: string): boolean {
  const [alg, n, saltB64, hashB64] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const expected = fromB64(hashB64);
  const actual = scrypt(enc(password), fromB64(saltB64), { N: Number(n), r: 8, p: 1, dkLen: expected.length });
  let diff = expected.length ^ actual.length;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

const sha256 = (s: string) => bytesToHex(nobleSha256(enc(s)));

export interface Profile {
  id: number;
  display_name: string;
  avatar_url: string | null;
  preferred_currency: string;
  timezone: string;
  created_at: string;
}

export function getProfile(db: DB): Profile | undefined {
  return db
    .prepare('SELECT id, display_name, avatar_url, preferred_currency, timezone, created_at FROM profiles ORDER BY id LIMIT 1')
    .get() as Profile | undefined;
}

export function getSetting(db: DB, userId: number, key: string): string | null {
  const r = db.prepare('SELECT setting_value FROM app_settings WHERE user_id=? AND setting_key=?').get(userId, key) as
    | { setting_value: string | null }
    | undefined;
  return r ? r.setting_value : null;
}

export function getAllSettings(db: DB, userId: number): Record<string, string | null> {
  const rows = db.prepare('SELECT setting_key, setting_value FROM app_settings WHERE user_id=?').all(userId) as {
    setting_key: string;
    setting_value: string | null;
  }[];
  return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
}

/** Ảnh cá nhân (ảnh đại diện, ảnh bìa) lưu dạng data URL JPEG/WebP đã nén trên máy, tối đa ~700 KB. */
export const PHOTO_KEYS = ['avatar_photo', 'cover_photo'] as const;
const PHOTO_MAX = 700_000;
export function cleanPhoto(v: unknown): string | null {
  if (v === null || v === '' || v === undefined) return null;
  if (typeof v !== 'string' || !/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(v)) throw badRequest('Ảnh không hợp lệ');
  if (v.length > PHOTO_MAX) throw badRequest('Ảnh quá lớn, hãy chọn ảnh khác');
  return v;
}

export function setSetting(db: DB, userId: number, key: string, value: string | null) {
  db.prepare(
    `INSERT INTO app_settings (user_id, setting_key, setting_value, updated_at) VALUES (?,?,?,?)
     ON CONFLICT(user_id, setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=excluded.updated_at`,
  ).run(userId, key, value, nowISO());
}

export function autoLockMinutes(db: DB, userId: number): number {
  const v = Number(getSetting(db, userId, 'auto_lock_minutes') ?? 15);
  return Number.isFinite(v) && v >= 0 ? v : 15;
}

export function createSession(db: DB, userId: number): string {
  const token = b64url(randomBytes(32));
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  db.prepare('INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at) VALUES (?,?,?,?,?)').run(
    sha256(token),
    userId,
    now.toISOString(),
    now.toISOString(),
    expires.toISOString(),
  );
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now.toISOString());
  return token;
}

/** Trả về userId nếu phiên hợp lệ; ném 401 LOCKED nếu quá thời gian không hoạt động. */
export function validateSession(db: DB, token: string | undefined, touch = true): number {
  if (!token) throw new AppError(401, 'Vui lòng đăng nhập', 'UNAUTHENTICATED');
  const id = sha256(token);
  const s = db.prepare('SELECT * FROM sessions WHERE id=?').get(id) as
    | { user_id: number; last_seen_at: string; expires_at: string }
    | undefined;
  if (!s) throw new AppError(401, 'Phiên đăng nhập không hợp lệ', 'UNAUTHENTICATED');
  const now = new Date();
  if (s.expires_at < now.toISOString()) {
    db.prepare('DELETE FROM sessions WHERE id=?').run(id);
    throw new AppError(401, 'Phiên đăng nhập đã hết hạn', 'UNAUTHENTICATED');
  }
  const lockMin = autoLockMinutes(db, s.user_id);
  if (lockMin > 0 && now.getTime() - new Date(s.last_seen_at).getTime() > lockMin * 60000) {
    db.prepare('DELETE FROM sessions WHERE id=?').run(id);
    throw new AppError(401, 'Ứng dụng đã tự khóa do không hoạt động', 'LOCKED');
  }
  if (touch) db.prepare('UPDATE sessions SET last_seen_at=? WHERE id=?').run(now.toISOString(), id);
  return s.user_id;
}

export function destroySession(db: DB, token: string | undefined) {
  if (token) db.prepare('DELETE FROM sessions WHERE id=?').run(sha256(token));
}

// Chống dò mật khẩu: sau 5 lần sai, khóa 30 giây rồi tăng dần (tối đa 15 phút).
const failures = { count: 0, until: 0 };
export function login(db: DB, password: string): { userId: number; token: string } {
  const now = Date.now();
  if (failures.until > now) {
    throw new AppError(
      429,
      `Nhập sai quá nhiều lần. Thử lại sau ${Math.ceil((failures.until - now) / 1000)} giây`,
      'TOO_MANY_ATTEMPTS',
    );
  }
  const p = db.prepare('SELECT id, password_hash FROM profiles ORDER BY id LIMIT 1').get() as
    | { id: number; password_hash: string }
    | undefined;
  if (!p) throw new AppError(400, 'Ứng dụng chưa được khởi tạo', 'NOT_INITIALIZED');
  if (!verifyPassword(String(password ?? ''), p.password_hash)) {
    failures.count++;
    if (failures.count >= 5) failures.until = now + Math.min(30000 * 2 ** (failures.count - 5), 15 * 60000);
    throw new AppError(401, 'Mật khẩu không đúng', 'BAD_PASSWORD');
  }
  failures.count = 0;
  failures.until = 0;
  return { userId: p.id, token: createSession(db, p.id) };
}
export function resetLoginThrottle() {
  failures.count = 0;
  failures.until = 0;
}

export interface SetupInput {
  display_name: string;
  password: string;
  cash_opening_balance: number;
  opening_date?: string;
  theme?: string;
}

/**
 * Thêm các danh mục gợi ý còn thiếu (so khớp theo tên, loại và danh mục cha). Không sửa hay xóa danh mục sẵn có.
 * Dùng cho lần khởi tạo và cho nút "Bổ sung danh mục gợi ý" với người đã có dữ liệu. Trả về số danh mục đã thêm.
 */
export function addSuggestedCategories(db: DB, userId: number): number {
  const now = nowISO();
  const find = db.prepare('SELECT id FROM categories WHERE user_id=? AND type=? AND name=? AND COALESCE(parent_id,0)=? LIMIT 1');
  const ins = db.prepare(
    'INSERT INTO categories (user_id, name, type, parent_id, icon, color, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
  );
  let added = 0;
  const put = (name: string, type: string, parent: number | null, icon: string, color: string, order: number) => {
    const ex = find.get(userId, type, name, parent ?? 0) as { id: number } | undefined;
    if (ex) return ex.id;
    added++;
    return Number(ins.run(userId, name, type, parent, icon, color, order, now, now).lastInsertRowid);
  };
  for (const [type, list] of [['INCOME', DEFAULT_INCOME], ['EXPENSE', DEFAULT_EXPENSE]] as const) {
    list.forEach((c, i) => {
      const pid = put(c.name, type, null, c.icon, c.color, i);
      (c.children ?? []).forEach((ch, j) => put(ch.name, type, pid, ch.icon, ch.color ?? c.color, j));
    });
  }
  return added;
}

export function seedDefaultCategories(db: DB, userId: number) {
  addSuggestedCategories(db, userId);
  setSetting(db, userId, 'cat_seed_v', String(CAT_SEED_V));
}

/** Phiên bản bộ danh mục gợi ý. Tăng khi thêm danh mục con mới cho người đang dùng. */
const CAT_SEED_V = 2;
const NEW_CHILDREN: Record<number, { type: string; parent: string; children: string[] }[]> = {
  2: [{ type: 'EXPENSE', parent: 'Ăn uống', children: ['Nhà hàng', 'Sinh nhật', 'Liên hoan'] }],
};

/**
 * Người đang dùng: chỉ thêm các danh mục con mới của phiên bản sau (một lần), dưới danh mục cha sẵn có.
 * Không thêm lại danh mục người dùng đã xóa từ trước, không sửa danh mục cũ. Trả về số danh mục đã thêm.
 */
export function upgradeSuggestedCategories(db: DB, userId: number): number {
  const cur = Number(getSetting(db, userId, 'cat_seed_v') ?? 1);
  if (cur >= CAT_SEED_V) return 0;
  const now = nowISO();
  let added = 0;
  for (let v = cur + 1; v <= CAT_SEED_V; v++) {
    for (const g of NEW_CHILDREN[v] ?? []) {
      const parent = db.prepare('SELECT id, color FROM categories WHERE user_id=? AND type=? AND name=? AND parent_id IS NULL LIMIT 1').get(userId, g.type, g.parent) as { id: number; color: string } | undefined;
      if (!parent) continue;
      const seed = [...DEFAULT_INCOME, ...DEFAULT_EXPENSE].find((c) => c.name === g.parent);
      const max = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories WHERE parent_id=?').get(parent.id) as { m: number }).m;
      g.children.forEach((name, i) => {
        if (db.prepare('SELECT 1 FROM categories WHERE user_id=? AND type=? AND name=? AND parent_id=?').get(userId, g.type, name, parent.id)) return;
        const icon = seed?.children?.find((c) => c.name === name)?.icon ?? 'circle';
        db.prepare('INSERT INTO categories (user_id, name, type, parent_id, icon, color, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)').run(userId, name, g.type, parent.id, icon, parent.color, max + 1 + i, now, now);
        added++;
      });
    }
  }
  setSetting(db, userId, 'cat_seed_v', String(CAT_SEED_V));
  return added;
}

export function setupApp(db: DB, input: SetupInput): { userId: number; token: string } {
  if (getProfile(db)) throw new AppError(409, 'Ứng dụng đã được khởi tạo', 'ALREADY_INITIALIZED');
  if (!input.display_name?.trim()) throw badRequest('Vui lòng nhập tên hiển thị');
  if (!input.password || input.password.length < 6) throw badRequest('Mật khẩu/PIN tối thiểu 6 ký tự');
  try {
    assertMoney(input.cash_opening_balance, 'Số dư tiền mặt ban đầu', { allowZero: true });
  } catch (e) {
    throw badRequest((e as Error).message);
  }
  const openingDate = input.opening_date && isValidDate(input.opening_date) ? input.opening_date : todayVN();
  const now = nowISO();
  const userId = db.transaction(() => {
    const r = db
      .prepare('INSERT INTO profiles (display_name, password_hash, created_at, updated_at) VALUES (?,?,?,?)')
      .run(input.display_name.trim(), hashPassword(input.password), now, now);
    const uid = Number(r.lastInsertRowid);
    seedDefaultCategories(db, uid);
    db.prepare(
      `INSERT INTO accounts (user_id, name, account_type, opening_balance, opening_date, icon, color, created_at, updated_at)
       VALUES (?, 'Tiền mặt', 'CASH', ?, ?, 'wallet', '#245B45', ?, ?)`,
    ).run(uid, input.cash_opening_balance, openingDate, now, now);
    if (input.theme) setSetting(db, uid, 'theme', input.theme);
    setSetting(db, uid, 'auto_lock_minutes', '15');
    return uid;
  })();
  return { userId, token: createSession(db, userId) };
}

export function changePassword(db: DB, userId: number, oldPw: string, newPw: string) {
  const p = db.prepare('SELECT password_hash FROM profiles WHERE id=?').get(userId) as { password_hash: string };
  if (!verifyPassword(String(oldPw ?? ''), p.password_hash)) throw new AppError(400, 'Mật khẩu hiện tại không đúng', 'BAD_PASSWORD');
  if (!newPw || newPw.length < 6) throw badRequest('Mật khẩu mới tối thiểu 6 ký tự');
  db.prepare('UPDATE profiles SET password_hash=?, updated_at=? WHERE id=?').run(hashPassword(newPw), nowISO(), userId);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
}
