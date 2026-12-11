// Đồng bộ qua tài khoản (tên đăng nhập + mật khẩu) dùng Firebase: Authentication + Firestore, gọi bằng REST.
// Cả file SQLite là "bản dữ liệu", cắt thành nhiều mảnh (mỗi tài liệu Firestore tối đa 1 MB).
// Nguyên tắc an toàn:
//  - Lần đầu nối tài khoản: tự chụp bản sao lưu trên máy trước mọi thao tác.
//  - Không bao giờ tự ghi đè khi cả máy này và tài khoản đều có dữ liệu: hỏi người dùng giữ bản nào,
//    bản còn lại được cất vào danh sách sao lưu trên máy.
//  - Bản mới chỉ "có hiệu lực" khi tất cả mảnh đã lên xong và mã kiểm tra (SHA-256) khớp; tải về cũng kiểm tra lại.
//  - Ghi có điều kiện: nếu máy khác vừa đẩy bản mới thì lần ghi này bị từ chối, không đè mất.
import { idb } from './idb';
import * as engine from './engine';
import { exclusive } from './router';
import { FIREBASE_CONFIG } from './firebaseConfig';
import { adoptBytesKeepingSessions, disconnectDrive, getSyncState as getDriveState, type SyncPhase } from './drive';

const CHUNK = 600_000; // byte mỗi mảnh (base64 ~800 KB, dưới giới hạn 1 MB của Firestore)
const PER_COMMIT = 8;
const EMAIL_DOMAIN = 'quanlythuchi.app';

interface FbConfig {
  apiKey: string;
  projectId: string;
}
const cfg = (): FbConfig => (window as unknown as { __MMC_FIREBASE__?: FbConfig }).__MMC_FIREBASE__ ?? FIREBASE_CONFIG;
export const cloudConfigured = () => !!cfg().apiKey && !!cfg().projectId;

export interface CloudState {
  phase: SyncPhase;
  login: string | null;
  lastSync: string | null;
  message?: string;
  conflict?: { remoteTime: string; remoteDevice: string };
  admin?: boolean; // tài khoản đang đăng nhập có quyền quản trị (Firestore Rules cho phép liệt kê người dùng)
}

interface Meta {
  enabled: boolean;
  uid: string | null;
  login: string | null;
  refreshToken: string | null;
  baseVersion: string | null; // bản trên tài khoản ở lần đồng bộ gần nhất
  dirty: boolean;
  lastSync: string | null;
  uploaded: string[];
  email?: string | null; // email thật của tài khoản Firebase (tên đăng nhập chưa gắn email: ...@quanlythuchi.app)
  recoveryPending?: string | null; // email khôi phục đã gửi thư xác nhận, chờ bấm link
}

const META_KEY = 'cloud:meta';
let meta: Meta = { enabled: false, uid: null, login: null, refreshToken: null, baseVersion: null, dirty: false, lastSync: null, uploaded: [] };
let state: CloudState = { phase: 'off', login: null, lastSync: null };
const subs = new Set<(s: CloudState) => void>();
let pendingRemote: { head: Head; bytes: Uint8Array } | null = null;

function set(p: Partial<CloudState>) {
  state = { ...state, ...p, login: meta.login, lastSync: meta.lastSync };
  for (const s of subs) s(state);
}
export const getCloudState = () => state;
export function subscribeCloud(fn: (s: CloudState) => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}
const saveMeta = () => idb.put('kv', META_KEY, meta);

// ---------- Tên đăng nhập ----------
/** "thao" -> thao@quanlythuchi.app; nếu nhập email thật thì dùng luôn (để lấy lại mật khẩu qua email). */
export function loginToEmail(login: string): string {
  const s = login.trim().toLowerCase();
  if (s.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new Error('Email không đúng dạng');
    return s;
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(s)) throw new Error('Tên đăng nhập 3–32 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch ngang, gạch dưới');
  return `${s}@${EMAIL_DOMAIN}`;
}
const displayLogin = (email: string) => (email.endsWith('@' + EMAIL_DOMAIN) ? email.slice(0, -EMAIL_DOMAIN.length - 1) : email);
const isUsername = (login: string) => !login.trim().includes('@');
const fakeEmail = (email: string | null | undefined) => !email || email.endsWith('@' + EMAIL_DOMAIN);

/** d***n@gmail.com: hiện vừa đủ để người dùng nhận ra email của mình. */
export function maskEmail(email: string) {
  const [u, d] = email.split('@');
  return (u.length <= 2 ? u[0] + '*' : u[0] + '***' + u[u.length - 1]) + '@' + d;
}

// ---------- Email khôi phục ----------
// Tài khoản tạo bằng tên đăng nhập có email giả nên Firebase không gửi được thư đặt lại mật khẩu.
// Gắn email khôi phục = đổi email của tài khoản Firebase sang email thật (qua link xác nhận), UID và dữ liệu giữ nguyên.
// Bảng logins/{tên đăng nhập} -> email giúp vẫn đăng nhập và lấy lại mật khẩu bằng tên đăng nhập.
// Firestore Rules: ai biết tên đăng nhập thì đọc được email này (không liệt kê được cả bảng, không đọc được mật khẩu);
// chỉ chính chủ được tạo/sửa (lúc tạo phải đang đăng nhập đúng tên đó).
/** Các email có thể đang gắn với tên đăng nhập: email mới nhất trước, rồi email đã xác nhận trước đó. */
async function lookupLogin(name: string): Promise<string[]> {
  let res: Response;
  try {
    res = await fetch(`${API()}/logins/${encodeURIComponent(name)}?key=${encodeURIComponent(cfg().apiKey)}`);
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng.');
  }
  if (!res.ok) return []; // 404: chưa gắn email; 403: Rules chưa cập nhật -> coi như chưa gắn
  const f = ((await res.json().catch(() => ({}))) as FsDoc).fields ?? {};
  return [...new Set([f.email?.stringValue, f.prev?.stringValue].filter((x): x is string => !!x && x.includes('@')))];
}

// ---------- Xác thực ----------
class AuthError extends Error {}
class PreconditionError extends Error {}

const AUTH_MSG: Record<string, string> = {
  EMAIL_EXISTS: 'Tên đăng nhập này đã có người dùng. Nếu là của bạn, hãy chọn "Đăng nhập".',
  INVALID_LOGIN_CREDENTIALS: 'Sai tên đăng nhập hoặc mật khẩu',
  EMAIL_NOT_FOUND: 'Sai tên đăng nhập hoặc mật khẩu',
  INVALID_PASSWORD: 'Sai tên đăng nhập hoặc mật khẩu',
  USER_DISABLED: 'Tài khoản đã bị khóa',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Thử sai quá nhiều lần. Hãy đợi vài phút rồi thử lại.',
  OPERATION_NOT_ALLOWED: 'Dự án Firebase chưa bật đăng nhập Email/Password',
  CONFIGURATION_NOT_FOUND: 'Dự án Firebase chưa bật Authentication',
  TOKEN_EXPIRED: 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại',
  INVALID_REFRESH_TOKEN: 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại',
  USER_NOT_FOUND: 'Tài khoản không còn tồn tại',
};
function authMessage(code: string) {
  const key = code.split(' ')[0].split(':')[0];
  if (key.startsWith('WEAK_PASSWORD')) return 'Mật khẩu quá yếu (tối thiểu 8 ký tự)';
  if (key === 'API_KEY_INVALID' || code.includes('API key not valid')) return 'Cấu hình Firebase của app không đúng (apiKey)';
  return AUTH_MSG[key] ?? 'Đăng nhập lỗi: ' + code;
}

async function authPost(path: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}?key=${encodeURIComponent(cfg().apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ đăng nhập. Kiểm tra mạng.');
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(authMessage(j?.error?.message ?? String(res.status)));
  return j as { idToken: string; refreshToken: string; localId: string; email: string; expiresIn: string };
}

let idToken: { v: string; exp: number } | null = null;

async function token(): Promise<string> {
  if (idToken && idToken.exp > Date.now() + 60_000) return idToken.v;
  if (!meta.refreshToken) throw new AuthError('Cần đăng nhập lại tài khoản');
  let res: Response;
  try {
    res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg().apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: meta.refreshToken }).toString(),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng.');
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      meta.refreshToken = null;
      await saveMeta();
      throw new AuthError(authMessage(j?.error?.message ?? 'TOKEN_EXPIRED'));
    }
    throw new Error('Máy chủ đăng nhập báo lỗi ' + res.status);
  }
  idToken = { v: j.id_token, exp: Date.now() + Number(j.expires_in ?? 3600) * 1000 };
  if (j.refresh_token && j.refresh_token !== meta.refreshToken) {
    meta.refreshToken = j.refresh_token;
    await saveMeta();
  }
  return idToken.v;
}

// ---------- Firestore (REST) ----------
const root = () => `projects/${cfg().projectId}/databases/(default)/documents`;
const API = () => `https://firestore.googleapis.com/v1/${root()}`;
const userPath = (p: string, uid = meta.uid) => `users/${uid}/${p}`;
const fullName = (p: string, uid = meta.uid) => `${root()}/${userPath(p, uid)}`;

type FsValue = { stringValue?: string; integerValue?: string; bytesValue?: string };
type FsDoc = { name: string; fields?: Record<string, FsValue>; updateTime?: string };

async function fs(path: string, init: RequestInit = {}): Promise<Response | null> {
  const t = await token();
  let res: Response;
  try {
    res = await fetch(`${API()}${path}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } });
  } catch {
    throw new Error('Không kết nối được máy chủ đồng bộ. Kiểm tra mạng.');
  }
  if (res.status === 404 && (!init.method || init.method === 'GET')) return null;
  if (res.status === 401) {
    idToken = null;
    throw new AuthError('Phiên đăng nhập đã hết hạn');
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    const status: string = j?.error?.status ?? '';
    const msg: string = j?.error?.message ?? '';
    if (status === 'FAILED_PRECONDITION' || status === 'ALREADY_EXISTS' || status === 'ABORTED' || (status === 'NOT_FOUND' && /no entity|not found/i.test(msg))) throw new PreconditionError(msg);
    if (res.status === 403) throw new Error('Máy chủ từ chối truy cập (kiểm tra Firestore Rules)');
    if (status === 'RESOURCE_EXHAUSTED') throw new Error('Đã dùng hết hạn mức miễn phí trong ngày của Firebase. Dữ liệu vẫn an toàn trên máy, sẽ đồng bộ lại sau.');
    throw new Error(`Máy chủ đồng bộ báo lỗi ${res.status}${msg ? ': ' + msg : ''}`);
  }
  return res;
}

function b64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function sha256(bytes: Uint8Array) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const rid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

interface Write {
  update?: { name: string; fields: Record<string, FsValue> };
  updateMask?: { fieldPaths: string[] };
  delete?: string;
  currentDocument?: { exists?: boolean; updateTime?: string };
}
async function commit(writes: Write[]) {
  if (writes.length) await fs(':commit', { method: 'POST', body: JSON.stringify({ writes }) });
}
async function batchGet(paths: string[], uid = meta.uid): Promise<Map<string, FsDoc | null>> {
  const out = new Map<string, FsDoc | null>();
  for (let i = 0; i < paths.length; i += 20) {
    const part = paths.slice(i, i + 20);
    const res = await fs(':batchGet', { method: 'POST', body: JSON.stringify({ documents: part.map((p) => fullName(p, uid)) }) });
    const arr = (await res!.json()) as { found?: FsDoc; missing?: string }[];
    for (const r of arr) {
      if (r.found) out.set(r.found.name, r.found);
      else if (r.missing) out.set(r.missing, null);
    }
  }
  return out;
}

/** Cắt dữ liệu thành mảnh và ghi (chưa có hiệu lực cho tới khi "head" trỏ tới). */
async function writeChunks(prefix: string, bytes: Uint8Array) {
  const n = Math.max(1, Math.ceil(bytes.length / CHUNK));
  for (let i = 0; i < n; i += PER_COMMIT) {
    const writes: Write[] = [];
    for (let k = i; k < Math.min(n, i + PER_COMMIT); k++) writes.push({ update: { name: fullName(`${prefix}~${k}`), fields: { data: { bytesValue: b64(bytes.subarray(k * CHUNK, (k + 1) * CHUNK)) } } } });
    await commit(writes);
  }
  return n;
}
async function readChunks(prefix: string, n: number, uid = meta.uid) {
  const paths = Array.from({ length: n }, (_, k) => `${prefix}~${k}`);
  const docs = await batchGet(paths, uid);
  const parts = paths.map((p) => {
    const d = docs.get(fullName(p, uid));
    const v = d?.fields?.data?.bytesValue;
    if (v === undefined) throw new Error('Thiếu một phần dữ liệu trên máy chủ, chưa thay đổi gì trên máy này');
    return unb64(v);
  });
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
async function deleteChunks(prefix: string, n: number) {
  const writes = Array.from({ length: n }, (_, k) => ({ delete: fullName(`${prefix}~${k}`) }));
  for (let i = 0; i < writes.length; i += 100) await commit(writes.slice(i, i + 100));
}

// ---------- Bản dữ liệu trên tài khoản ----------
interface Head {
  version: string;
  chunks: number;
  size: number;
  sha: string;
  device: string;
  updatedAt: string;
  updateTime: string; // do Firestore cấp, dùng làm điều kiện ghi
  hasProfile?: boolean;
}

async function getHead(): Promise<Head | null> {
  const res = await fs(`/${userPath('sync/head')}`);
  if (!res) return null;
  const d = (await res.json()) as FsDoc;
  const f = d.fields ?? {};
  return {
    version: f.version?.stringValue ?? '',
    chunks: Number(f.chunks?.integerValue ?? 0),
    size: Number(f.size?.integerValue ?? 0),
    sha: f.sha?.stringValue ?? '',
    device: f.device?.stringValue ?? '',
    updatedAt: f.updatedAt?.stringValue ?? d.updateTime ?? '',
    updateTime: d.updateTime ?? '',
    hasProfile: !!f.login?.stringValue,
  };
}

async function downloadHead(h: Head) {
  const bytes = await readChunks(`db/${h.version}`, h.chunks);
  if (bytes.length !== h.size || (await sha256(bytes)) !== h.sha) throw new Error('Dữ liệu tải về không khớp mã kiểm tra, chưa thay đổi gì trên máy này. Hãy thử lại.');
  const err = engine.validateDbBytes(bytes);
  if (err) throw new Error('Bản trên tài khoản không đọc được: ' + err);
  return bytes;
}

/** Thông tin hiển thị ở trang Quản trị: tên đăng nhập, tên hiển thị, số giao dịch. */
function profileFields(): Record<string, FsValue> {
  const db = engine.getDb();
  const p = db.prepare('SELECT display_name FROM profiles ORDER BY id LIMIT 1').get() as { display_name: string } | undefined;
  const c = db.prepare('SELECT COUNT(*) n FROM transactions WHERE deleted_at IS NULL').get() as { n: number } | undefined;
  return {
    login: { stringValue: meta.login ?? '' },
    name: { stringValue: p?.display_name ?? '' },
    txCount: { integerValue: String(c?.n ?? 0) },
  };
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Điện thoại Android';
  if (/iPhone|iPad/i.test(ua)) return 'iPhone/iPad';
  if (/Windows/i.test(ua)) return 'Máy tính Windows';
  if (/Mac OS/i.test(ua)) return 'Máy Mac';
  return 'Máy khác';
}

/** Đẩy bản trên máy lên. prev = bản đang có trên tài khoản (null nếu chưa có). Ném PreconditionError nếu máy khác vừa đẩy bản mới. */
async function pushLocal(prev: Head | null, verify: boolean) {
  let profile: Record<string, FsValue> = {};
  const bytes = await exclusive(async () => {
    await engine.persist();
    meta.dirty = false; // thay đổi phát sinh sau thời điểm này sẽ đặt lại cờ
    profile = profileFields();
    return engine.exportDbBytes();
  });
  const version = rid();
  try {
    const sha = await sha256(bytes);
    const n = await writeChunks(`db/${version}`, bytes);
    const fields: Record<string, FsValue> = {
      version: { stringValue: version },
      chunks: { integerValue: String(n) },
      size: { integerValue: String(bytes.length) },
      sha: { stringValue: sha },
      device: { stringValue: deviceName() },
      updatedAt: { stringValue: new Date().toISOString() },
      ...profile,
    };
    try {
      await commit([{ update: { name: fullName('sync/head'), fields }, currentDocument: prev ? { updateTime: prev.updateTime } : { exists: false } }]);
    } catch (e) {
      await deleteChunks(`db/${version}`, n).catch(() => undefined);
      throw e;
    }
    meta.baseVersion = version;
    await saveMeta();
    if (verify) {
      const h = await getHead();
      if (!h || h.version !== version || (await sha256(await readChunks(`db/${version}`, n))) !== sha) throw new Error('Kiểm tra lại sau khi tải lên không khớp. Dữ liệu trên máy vẫn nguyên vẹn, hãy bấm đồng bộ lại.');
    }
    if (prev) await deleteChunks(`db/${prev.version}`, prev.chunks).catch(() => undefined);
  } catch (e) {
    meta.dirty = true;
    throw e;
  }
}

let adopting = false;
async function adoptRemote(h: Head, bytes: Uint8Array) {
  adopting = true;
  try {
    await adoptBytesKeepingSessions(bytes, () => {
      meta.baseVersion = h.version;
      meta.dirty = false;
    });
  } finally {
    adopting = false;
  }
  await saveMeta();
}

function isInitialized(): boolean {
  return !!engine.getDb().prepare('SELECT id FROM profiles LIMIT 1').get();
}

function hasUserData(): boolean {
  const r = engine.getDb().prepare('SELECT (SELECT COUNT(*) FROM transactions) + (SELECT COUNT(*) FROM budgets) + (SELECT COUNT(*) FROM debts) + (SELECT COUNT(*) FROM savings_goals) AS n').get() as { n: number };
  return r.n > 0;
}

// ---------- Ảnh chứng từ ----------
const fileKey = (rel: string) => rel.replace(/\//g, '_');

async function syncAttachments() {
  const local = await engine.browserFiles.list();
  const uploaded = new Set(meta.uploaded);
  for (const rel of local.filter((r) => !uploaded.has(r))) {
    const data = await engine.browserFiles.read(rel);
    if (data) {
      const key = fileKey(rel);
      const exists = await fs(`/${userPath('files/' + key)}`);
      if (!exists) {
        const n = await writeChunks(`filechunks/${key}`, data);
        try {
          await commit([{ update: { name: fullName('files/' + key), fields: { chunks: { integerValue: String(n) }, size: { integerValue: String(data.length) } } }, currentDocument: { exists: false } }]);
        } catch (e) {
          if (!(e instanceof PreconditionError)) throw e;
        }
      }
    }
    uploaded.add(rel);
    meta.uploaded = [...uploaded];
    await saveMeta();
  }
}

export async function fetchRemoteAttachment(rel: string): Promise<Uint8Array | null> {
  if (!meta.enabled || !navigator.onLine) return null;
  try {
    const key = fileKey(rel);
    const res = await fs(`/${userPath('files/' + key)}`);
    if (!res) return null;
    const d = (await res.json()) as FsDoc;
    const data = await readChunks(`filechunks/${key}`, Number(d.fields?.chunks?.integerValue ?? 1));
    await engine.browserFiles.write(rel, data);
    meta.uploaded = [...new Set([...meta.uploaded, rel])];
    await saveMeta();
    return data;
  } catch {
    return null;
  }
}

// ---------- Đồng bộ ----------
let running: Promise<void> | null = null;

export function cloudSyncNow(): Promise<void> {
  if (!meta.enabled || !cloudConfigured()) return Promise.resolve();
  if (state.phase === 'conflict') return Promise.resolve();
  if (running) return running;
  running = (async () => {
    if (!navigator.onLine) return set({ phase: 'offline', message: 'Đang offline. Dữ liệu vẫn lưu trên máy, sẽ đồng bộ khi có mạng.' });
    if (!meta.refreshToken) return set({ phase: 'need-tap', message: 'Cần đăng nhập lại tài khoản trong Cài đặt → Xuất & sao lưu' });
    set({ phase: 'syncing', message: 'Đang đồng bộ...' });
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await syncOnce();
          break;
        } catch (e) {
          if (e instanceof PreconditionError && attempt < 2) continue; // máy khác vừa đẩy bản mới: xét lại từ đầu
          throw e;
        }
      }
      if (state.phase === 'conflict') return;
      await syncAttachments();
      meta.lastSync = new Date().toISOString();
      await saveMeta();
      set({ phase: 'idle', message: undefined, conflict: undefined });
    } catch (e) {
      await saveMeta();
      if (e instanceof AuthError) return set({ phase: 'need-tap', message: e.message + '. Vào Cài đặt → Xuất & sao lưu để đăng nhập lại.' });
      set({ phase: navigator.onLine ? 'error' : 'offline', message: (e as Error).message });
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

async function syncOnce() {
  const head = await getHead();
  const firstTime = meta.baseVersion === null;
  if (firstTime) await exclusive(() => engine.createSnapshot('before-account'));
  if (!head) {
    // Máy mới chưa thiết lập: không đẩy bản rỗng lên tài khoản
    if (!isInitialized()) return set({ message: 'Tài khoản chưa có dữ liệu' });
    await pushLocal(null, firstTime);
    return;
  }
  if (firstTime && (await sha256(await exclusive(async () => (await engine.persist(), engine.exportDbBytes())))) === head.sha) {
    // Máy này đang giữ đúng bản trên tài khoản
    meta.baseVersion = head.version;
    meta.dirty = false;
    await saveMeta();
    return;
  }
  const remoteChanged = head.version !== meta.baseVersion;
  const localChanged = firstTime ? hasUserData() : meta.dirty;
  if (remoteChanged && !localChanged) {
    await adoptRemote(head, await downloadHead(head));
  } else if (!remoteChanged && localChanged) {
    await pushLocal(head, false);
  } else if (remoteChanged && localChanged) {
    pendingRemote = { head, bytes: await downloadHead(head) };
    set({ phase: 'conflict', message: 'Dữ liệu trên máy này và trên tài khoản đều có thay đổi mới', conflict: { remoteTime: head.updatedAt, remoteDevice: head.device } });
  } else if (!head.hasProfile) {
    // Tài khoản tạo từ bản cũ: bổ sung tên đăng nhập/tên hiển thị cho trang Quản trị, không đổi dữ liệu.
    await commit([{ update: { name: fullName('sync/head'), fields: profileFields() }, updateMask: { fieldPaths: ['login', 'name', 'txCount'] }, currentDocument: { updateTime: head.updateTime } }]).catch(() => undefined);
  }
}

// ---------- Quản trị (chỉ đọc) ----------
export interface AdminUser {
  uid: string;
  login: string;
  name: string;
  device: string;
  updatedAt: string;
  size: number;
  txCount: number | null;
  version: string;
  chunks: number;
  sha: string;
}

/** Hỏi thử máy chủ xem tài khoản này có quyền quản trị không (1 lượt đọc). Không có quyền thì ẩn trang Quản trị. */
async function probeAdmin() {
  const login = meta.login;
  let ok: boolean;
  try {
    await fs(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'sync', allDescendants: true }], limit: 1 } }) });
    ok = true;
  } catch {
    ok = false;
  }
  if (meta.login === login && meta.enabled) set({ admin: ok });
}

/** Danh sách mọi tài khoản đã đồng bộ. Chỉ chạy được khi Firestore Rules cho phép tài khoản đang đăng nhập là admin. */
export async function adminListUsers(): Promise<AdminUser[]> {
  if (!meta.enabled) throw new Error('Hãy đăng nhập tài khoản admin ở Cài đặt → Tài khoản đồng bộ');
  let res: Response | null;
  try {
    res = await fs(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'sync', allDescendants: true }] } }) });
  } catch (e) {
    if (/từ chối truy cập/.test((e as Error).message)) throw new Error(`Tài khoản "${meta.login}" chưa có quyền quản trị. Cần cập nhật Firestore Rules theo hướng dẫn.`, { cause: e });
    throw e;
  }
  const rows = (await res!.json()) as { document?: FsDoc }[];
  const out: AdminUser[] = [];
  for (const r of rows) {
    const d = r.document;
    const m = d?.name.match(/\/users\/([^/]+)\/sync\/head$/);
    if (!d || !m) continue;
    const f = d.fields ?? {};
    out.push({
      uid: m[1],
      login: displayLogin(f.login?.stringValue ?? ''),
      name: f.name?.stringValue ?? '',
      device: f.device?.stringValue ?? '',
      updatedAt: f.updatedAt?.stringValue ?? d.updateTime ?? '',
      size: Number(f.size?.integerValue ?? 0),
      txCount: f.txCount?.integerValue !== undefined ? Number(f.txCount.integerValue) : null,
      version: f.version?.stringValue ?? '',
      chunks: Number(f.chunks?.integerValue ?? 0),
      sha: f.sha?.stringValue ?? '',
    });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Tải bản dữ liệu của một người dùng về bộ nhớ để xem (không lưu vào máy, không ghi lên tài khoản của họ). */
export async function adminLoadUser(u: AdminUser): Promise<Uint8Array> {
  const bytes = await readChunks(`db/${u.version}`, u.chunks, u.uid);
  if (bytes.length !== u.size || (await sha256(bytes)) !== u.sha) throw new Error('Dữ liệu tải về không khớp mã kiểm tra (có thể người dùng vừa đồng bộ). Hãy tải lại danh sách.');
  const err = engine.validateDbBytes(bytes);
  if (err) throw new Error('Không đọc được dữ liệu: ' + err);
  return bytes;
}

/** Chọn bản giữ lại khi xung đột. Bản không được chọn được cất vào danh sách sao lưu trên máy này. */
export async function resolveCloudConflict(keep: 'local' | 'remote') {
  const pr = pendingRemote;
  if (!pr) {
    set({ phase: 'idle', conflict: undefined });
    return cloudSyncNow();
  }
  // Giữ hộp thoại mở cho tới khi xong hẳn
  set({ message: 'Đang xử lý...' });
  try {
    if (keep === 'local') {
      await engine.storeSnapshotBytes(pr.bytes, 'cloud-copy');
      await pushLocal(pr.head, meta.baseVersion === null);
    } else {
      await exclusive(() => engine.createSnapshot('before-account'));
      await adoptRemote(pr.head, pr.bytes);
    }
    pendingRemote = null;
    meta.lastSync = new Date().toISOString();
    await saveMeta();
    set({ phase: 'idle', message: undefined, conflict: undefined });
    window.dispatchEvent(new CustomEvent('mmc:backups-changed'));
    await syncAttachments().catch(() => undefined);
  } catch (e) {
    if (e instanceof PreconditionError) {
      pendingRemote = null;
      set({ phase: 'idle', conflict: undefined });
      return cloudSyncNow();
    }
    set({ phase: 'conflict', message: (e as Error).message });
  }
}

// ---------- Đổi tài khoản trên cùng một máy ----------
/** Dữ liệu của một tài khoản được cất riêng trên máy khi chuyển sang tài khoản khác. */
interface Parked {
  bytes: Uint8Array;
  baseVersion: string | null;
  dirty: boolean;
  uploaded: string[];
  login: string | null;
  at: string;
}
const parkKey = (uid: string | null) => `cloud:parked:${uid ?? 'local'}`;

/** Tài khoản lần gần nhất dùng trên máy này (kể cả đã đăng xuất). */
export const lastLogin = () => meta.login;

/**
 * Chuyển dữ liệu trên máy sang tài khoản khác mà không trộn lẫn:
 * cất bản đang dùng (kèm một bản sao lưu), rồi lấy lại bản đã cất của tài khoản mới, hoặc bắt đầu trống
 * để lần đồng bộ sau tải dữ liệu của tài khoản đó về. Không đẩy dữ liệu tài khoản này lên tài khoản kia.
 */
async function switchLocalData(from: string | null, to: string) {
  adopting = true;
  try {
    await exclusive(async () => {
      await engine.persist();
      const cur: Parked = { bytes: engine.exportDbBytes(), baseVersion: meta.baseVersion, dirty: meta.dirty, uploaded: meta.uploaded, login: meta.login, at: new Date().toISOString() };
      await idb.put('kv', parkKey(from), cur);
      await engine.createSnapshot('before-account');
      const parked = await idb.get<Parked>('kv', parkKey(to));
      if (parked) {
        await engine.replaceDb(parked.bytes);
        meta.baseVersion = parked.baseVersion;
        meta.dirty = parked.dirty;
        meta.uploaded = parked.uploaded ?? [];
        await idb.del('kv', parkKey(to));
      } else {
        await engine.resetEmpty();
        meta.baseVersion = null;
        meta.dirty = false;
        meta.uploaded = [];
      }
    });
  } finally {
    adopting = false;
  }
  window.dispatchEvent(new CustomEvent('mmc:data-replaced'));
  window.dispatchEvent(new CustomEvent('mmc:backups-changed'));
}

/**
 * Đăng nhập hoặc tạo tài khoản rồi đồng bộ. Không xóa dữ liệu nào.
 * separate = true: dữ liệu đang có trên máy luôn được cất riêng, không đưa lên tài khoản đăng nhập (dùng ở màn hình khóa).
 */
export async function signInCloud(login: string, password: string, create: boolean, separate = false) {
  if (!cloudConfigured()) throw new Error('App chưa được cấu hình Firebase');
  const email = loginToEmail(login);
  if (create && password.length < 8) throw new Error('Mật khẩu tối thiểu 8 ký tự');
  const name = isUsername(login) ? login.trim().toLowerCase() : null;
  const mapped = name ? await lookupLogin(name) : [];
  if (create && mapped.length) throw new Error(AUTH_MSG.EMAIL_EXISTS);
  // Tên đăng nhập đã gắn email khôi phục: thử email thật trước; email mới chưa xác nhận thì tài khoản vẫn dùng email cũ
  const candidates = create ? [email] : [...new Set([...mapped, email])];
  let r: Awaited<ReturnType<typeof authPost>> | null = null;
  for (let i = 0; i < candidates.length && !r; i++) {
    try {
      r = await authPost(create ? 'accounts:signUp' : 'accounts:signInWithPassword', { email: candidates[i], password, returnSecureToken: true });
    } catch (e) {
      if (i === candidates.length - 1 || (e as Error).message !== AUTH_MSG.INVALID_LOGIN_CREDENTIALS) throw e;
    }
  }
  if (!r) throw new Error(AUTH_MSG.INVALID_LOGIN_CREDENTIALS);
  if (meta.uid !== r.localId) {
    if (isInitialized() && (meta.uid !== null || separate)) {
      meta.enabled = false; // dừng đồng bộ tài khoản cũ trong lúc chuyển
      // Máy đang giữ dữ liệu của tài khoản khác: cất riêng, không trộn sang tài khoản này
      await switchLocalData(meta.uid, r.localId);
    } else {
      // Máy chưa nối tài khoản nào: lần đầu nối (sẽ hỏi nếu cả hai bên có dữ liệu)
      meta.baseVersion = null;
      meta.uploaded = [];
    }
  }
  meta.uid = r.localId;
  meta.login = name ?? displayLogin(r.email ?? email);
  meta.email = r.email ?? email;
  if (meta.recoveryPending && meta.recoveryPending === meta.email) meta.recoveryPending = null;
  meta.refreshToken = r.refreshToken;
  meta.enabled = true;
  idToken = { v: r.idToken, exp: Date.now() + Number(r.expiresIn ?? 3600) * 1000 };
  await saveMeta();
  engine.setRemoteFileFetcher(fetchRemoteAttachment);
  set({ phase: 'idle', message: undefined, admin: false });
  void probeAdmin();
  await cloudSyncNow();
  // Đồng bộ tài khoản thay cho Google Drive (bản trên Drive vẫn giữ nguyên, không xóa).
  if (getDriveState().phase !== 'off' && (state.phase === 'idle' || state.phase === 'conflict')) await disconnectDrive().catch(() => undefined);
  return state;
}

/** Gửi thư đặt lại mật khẩu. Nhập tên đăng nhập (đã gắn email khôi phục) hoặc email. Trả về email đã che bớt. */
export async function sendPasswordReset(login: string) {
  let emails = [loginToEmail(login)];
  if (fakeEmail(emails[0])) {
    emails = await lookupLogin(login.trim().toLowerCase());
    if (!emails.length) throw new Error('Tài khoản này chưa gắn email khôi phục nên không gửi được thư lấy lại mật khẩu. Nhờ người quản trị hỗ trợ.');
  }
  // Nếu vừa đổi email mà chưa xác nhận, gửi cả email cũ; Firebase chỉ gửi tới email đúng của tài khoản.
  for (const email of emails) await authPost('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email });
  return emails.map(maskEmail).join(' hoặc ');
}

export interface RecoveryInfo {
  email: string | null; // email khôi phục đã xác nhận (null: chưa có)
  pending: string | null; // đang chờ xác nhận
  canSet: boolean; // tài khoản đăng nhập bằng tên đăng nhập
}
export function getRecoveryInfo(): RecoveryInfo {
  return { email: fakeEmail(meta.email) ? null : meta.email ?? null, pending: meta.recoveryPending ?? null, canSet: !!meta.login && isUsername(meta.login) };
}

/** Hỏi lại Firebase email hiện tại của tài khoản (sau khi người dùng bấm link xác nhận). */
export async function refreshRecoveryInfo(): Promise<RecoveryInfo> {
  if (!meta.enabled || !meta.refreshToken) return getRecoveryInfo();
  const t = await token().catch(() => null);
  if (!t) return getRecoveryInfo();
  const j = (await authPost('accounts:lookup', { idToken: t }).catch(() => null)) as unknown as { users?: { email?: string }[] } | null;
  const email = j?.users?.[0]?.email;
  if (email && email !== meta.email) {
    meta.email = email;
    if (meta.recoveryPending === email) meta.recoveryPending = null;
    await saveMeta();
  }
  return getRecoveryInfo();
}

/**
 * Gắn (hoặc đổi) email khôi phục cho tài khoản đang đăng nhập bằng tên đăng nhập.
 * Ghi bảng logins trước, rồi Firebase gửi link xác nhận tới email mới; bấm link thì email tài khoản mới đổi.
 * Tên đăng nhập, UID và dữ liệu không đổi. Sau khi xác nhận, các máy có thể phải đăng nhập lại.
 */
export async function setRecoveryEmail(input: string) {
  const email = input.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('@' + EMAIL_DOMAIN)) throw new Error('Email không đúng dạng');
  await refreshRecoveryInfo();
  if (!meta.login || !isUsername(meta.login)) throw new Error('Chỉ tài khoản đăng nhập bằng tên đăng nhập mới cần gắn email khôi phục');
  const name = meta.login;
  try {
    await fs(`/logins/${encodeURIComponent(name)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        fields: { uid: { stringValue: meta.uid ?? '' }, email: { stringValue: email }, prev: { stringValue: fakeEmail(meta.email) ? '' : meta.email! }, login: { stringValue: name } },
      }),
    });
  } catch (e) {
    if (/từ chối truy cập/.test((e as Error).message)) throw new Error('Máy chủ chưa cho lưu email khôi phục. Người quản trị cần cập nhật Firestore Rules (xem hướng dẫn Phần I).', { cause: e });
    throw e;
  }
  try {
    await authPost('accounts:sendOobCode', { requestType: 'VERIFY_AND_CHANGE_EMAIL', idToken: await token(), newEmail: email });
  } catch (e) {
    const m = (e as Error).message;
    if (m === AUTH_MSG.EMAIL_EXISTS) throw new Error('Email này đã gắn với một tài khoản khác', { cause: e });
    if (/CREDENTIAL_TOO_OLD|requires-recent-login/i.test(m)) throw new Error('Vì lý do bảo mật, hãy đăng xuất rồi đăng nhập lại, sau đó gắn email.', { cause: e });
    throw e;
  }
  meta.recoveryPending = email;
  await saveMeta();
}

export async function changeCloudPassword(newPassword: string) {
  if (newPassword.length < 8) throw new Error('Mật khẩu tối thiểu 8 ký tự');
  const r = await authPost('accounts:update', { idToken: await token(), password: newPassword, returnSecureToken: true });
  meta.refreshToken = r.refreshToken;
  idToken = { v: r.idToken, exp: Date.now() + Number(r.expiresIn ?? 3600) * 1000 };
  await saveMeta();
}

/** Đăng xuất: dữ liệu trên máy và trên tài khoản giữ nguyên. */
export async function signOutCloud() {
  meta.enabled = false;
  meta.refreshToken = null;
  idToken = null;
  pendingRemote = null;
  await saveMeta();
  set({ phase: 'off', message: undefined, conflict: undefined, admin: false });
}

let timer: ReturnType<typeof setTimeout> | undefined;
export async function initCloud() {
  const saved = await idb.get<Meta>('kv', META_KEY);
  if (saved) meta = { ...meta, ...saved };
  engine.onDataChanged((reason) => {
    // Khôi phục bản sao lưu trên máy khi đang dùng tài khoản: không tự đè lên tài khoản, lần đồng bộ sau sẽ hỏi giữ bản nào.
    if (reason === 'replaced' && meta.enabled && !adopting) {
      meta.baseVersion = null;
      void saveMeta();
    }
  });
  engine.onLocalChange(() => {
    if (!meta.enabled) return;
    meta.dirty = true;
    void saveMeta();
    clearTimeout(timer);
    timer = setTimeout(() => void cloudSyncNow(), 4000);
  });
  window.addEventListener('online', () => void cloudSyncNow());
  window.addEventListener('offline', () => meta.enabled && set({ phase: 'offline', message: 'Đang offline. Dữ liệu vẫn lưu trên máy.' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void cloudSyncNow();
  });
  set({ phase: meta.enabled ? 'idle' : 'off' });
  if (meta.enabled) {
    engine.setRemoteFileFetcher(fetchRemoteAttachment);
    void probeAdmin();
    void cloudSyncNow();
  }
}
