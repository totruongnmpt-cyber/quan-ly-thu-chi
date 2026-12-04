// Đồng bộ qua Google Drive của chính người dùng (thư mục ẩn appDataFolder, chỉ app này đọc được).
// Cách làm: cả file SQLite là "bản dữ liệu". Ảnh chứng từ đẩy lên từng file một, tải về khi cần xem.
// Nếu cả máy này và Drive cùng có thay đổi mới -> hỏi người dùng giữ bản nào, bản còn lại được lưu lại làm bản sao lưu.
import { idb } from './idb';
import * as engine from './engine';
import { exclusive } from './router';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const DATA_FILE = 'mmc-data.db';
const attName = (rel: string) => 'att-' + rel.replace(/\//g, '_');

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'need-tap' | 'offline' | 'error' | 'conflict';
export interface SyncState {
  phase: SyncPhase;
  clientId: string | null;
  lastSync: string | null;
  message?: string;
  conflict?: { remoteTime: string };
  /** Bản Android: mã để nhập ở google.com/device */
  device?: { code: string; url: string };
}

interface Meta {
  clientId: string | null;
  enabled: boolean;
  baseMd5: string | null; // bản trên Drive ở lần đồng bộ gần nhất
  dirty: boolean; // máy này có thay đổi chưa đẩy lên
  lastSync: string | null;
  uploaded: string[]; // ảnh đã có trên Drive
  clientSecret?: string | null; // chỉ bản Android (client loại TV)
  refreshToken?: string | null; // chỉ bản Android
}

const META_KEY = 'sync:meta';
let meta: Meta = { clientId: null, enabled: false, baseMd5: null, dirty: false, lastSync: null, uploaded: [] };
let state: SyncState = { phase: 'off', clientId: null, lastSync: null };
const subs = new Set<(s: SyncState) => void>();
let pendingRemote: { id: string; md5: string; bytes: Uint8Array; time: string } | null = null;

function set(p: Partial<SyncState>) {
  state = { ...state, ...p, clientId: meta.clientId, lastSync: meta.lastSync };
  for (const s of subs) s(state);
}
export const getSyncState = () => state;
export function subscribeSync(fn: (s: SyncState) => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}
const saveMeta = () => idb.put('kv', META_KEY, meta);

// ---------- Bản Android (APK): cầu nối Java ----------
interface AndroidBridge {
  httpPostAsync(id: string, url: string, body: string): void;
  openUrl(url: string): void;
  saveFile(name: string, mime: string, base64: string): void;
}
const android = () => (window as unknown as { MMCAndroid?: AndroidBridge }).MMCAndroid;
export const isAndroidApp = () => !!android();
const pendingHttp = new Map<string, (r: { status: number; body: string }) => void>();
(window as unknown as { __mmcHttp: (id: string, json: string) => void }).__mmcHttp = (id, json) => {
  pendingHttp.get(id)?.(JSON.parse(json));
  pendingHttp.delete(id);
};
/** POST form tới máy chủ OAuth của Google qua Java (tránh giới hạn CORS của WebView). */
function oauthPost(url: string, params: Record<string, string>): Promise<{ status: number; json: any }> {
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    pendingHttp.set(id, (r) => {
      let json: any = {};
      try {
        json = JSON.parse(r.body);
      } catch {
        /* bỏ qua */
      }
      resolve({ status: r.status, json });
    });
    android()!.httpPostAsync(id, url, new URLSearchParams(params).toString());
  });
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function androidAccessToken(): Promise<string | null> {
  const c = cachedToken();
  if (c) return c;
  if (!meta.refreshToken || !meta.clientId) return null;
  const r = await oauthPost('https://oauth2.googleapis.com/token', {
    client_id: meta.clientId,
    client_secret: meta.clientSecret ?? '',
    grant_type: 'refresh_token',
    refresh_token: meta.refreshToken,
  });
  if (r.status === 200 && r.json.access_token) {
    storeToken(r.json.access_token, r.json.expires_in ?? 3600);
    return r.json.access_token;
  }
  if (r.json.error === 'invalid_grant') {
    meta.refreshToken = null;
    await saveMeta();
  }
  return null;
}

const currentToken = () => (isAndroidApp() ? androidAccessToken() : Promise.resolve(cachedToken()));

let deviceCancelled = false;
export function cancelDeviceLogin() {
  deviceCancelled = true;
  set({ device: undefined });
}

/** Bản Android: đăng nhập bằng mã (google.com/device). Chỉ cần làm 1 lần, có refresh token nên không phải bấm lại. */
export async function connectDriveAndroid(clientId: string, clientSecret: string) {
  const id = clientId.trim();
  const secret = clientSecret.trim();
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) throw new Error('Mã Client ID không đúng dạng (phải kết thúc bằng .apps.googleusercontent.com)');
  if (!secret) throw new Error('Chưa nhập Client secret');
  if (!navigator.onLine) throw new Error('Cần có mạng để kết nối Google Drive');
  if (meta.clientId !== id) {
    meta.baseMd5 = null;
    meta.uploaded = [];
  }
  meta.clientId = id;
  meta.clientSecret = secret;
  const d = await oauthPost('https://oauth2.googleapis.com/device/code', { client_id: id, scope: SCOPE });
  if (d.status !== 200) {
    if (d.json.error === 'invalid_client') throw new Error('Google không nhận mã này. Mã cho bản Android phải tạo loại "TVs and Limited Input devices".');
    throw new Error(d.json.error_description || d.json.error || 'Không kết nối được Google (lỗi ' + d.status + ')');
  }
  deviceCancelled = false;
  set({ device: { code: d.json.user_code, url: d.json.verification_url ?? 'https://www.google.com/device' } });
  let interval = (d.json.interval ?? 5) * 1000;
  const deadline = Date.now() + (d.json.expires_in ?? 1800) * 1000;
  while (Date.now() < deadline) {
    await sleep(interval);
    if (deviceCancelled) throw new Error('Đã hủy kết nối');
    const t = await oauthPost('https://oauth2.googleapis.com/token', {
      client_id: id,
      client_secret: secret,
      device_code: d.json.device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (t.status === 200 && t.json.access_token) {
      storeToken(t.json.access_token, t.json.expires_in ?? 3600);
      meta.refreshToken = t.json.refresh_token ?? meta.refreshToken ?? null;
      meta.enabled = true;
      await saveMeta();
      set({ device: undefined, phase: 'idle' });
      await syncNow(true);
      return;
    }
    const err = t.json.error;
    if (err === 'authorization_pending') continue;
    if (err === 'slow_down') {
      interval += 5000;
      continue;
    }
    set({ device: undefined });
    if (err === 'access_denied') throw new Error('Bạn đã không cho phép truy cập Google Drive');
    if (err === 'expired_token') throw new Error('Mã đã hết hạn, hãy bấm kết nối lại');
    if (err === 'invalid_client') throw new Error('Client secret không đúng');
    throw new Error(t.json.error_description || err || 'Google báo lỗi ' + t.status);
  }
  set({ device: undefined });
  throw new Error('Mã đã hết hạn, hãy bấm kết nối lại');
}

export function openDeviceUrl(url: string) {
  android()?.openUrl(url);
}

// ---------- Token Google ----------
const TOKEN_KEY = 'mmc_gtoken';
function cachedToken(): string | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as { v: string; exp: number } | null;
    return t && t.exp > Date.now() + 60_000 ? t.v : null;
  } catch {
    return null;
  }
}
function storeToken(v: string, expiresIn: number) {
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ v, exp: Date.now() + expiresIn * 1000 }));
  } catch {
    /* bỏ qua */
  }
}
function clearToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* bỏ qua */
  }
}

interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(cfg: {
        client_id: string;
        scope: string;
        callback: (r: { access_token?: string; expires_in?: number; error?: string; error_description?: string }) => void;
        error_callback?: (e: { type: string; message?: string }) => void;
      }): { requestAccessToken(o?: { prompt?: string }): void };
      revoke(token: string, cb?: () => void): void;
    };
  };
}
declare global {
  interface Window {
    google?: Gis;
  }
}

let gisP: Promise<Gis> | null = null;
function loadGis(): Promise<Gis> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  if (!gisP) {
    gisP = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => (window.google ? resolve(window.google) : reject(new Error('Không tải được thư viện đăng nhập Google')));
      s.onerror = () => {
        gisP = null;
        reject(new Error('Không kết nối được tới Google. Kiểm tra mạng.'));
      };
      document.head.appendChild(s);
    });
  }
  return gisP;
}

/** Xin quyền truy cập Drive. Cần gọi từ một cú bấm của người dùng (trình duyệt chặn cửa sổ bật lên tự động). */
async function requestToken(prompt: '' | 'consent'): Promise<string> {
  if (!meta.clientId) throw new Error('Chưa nhập mã Client ID của Google');
  const g = await loadGis();
  return new Promise((resolve, reject) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: meta.clientId!,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || 'Google từ chối cấp quyền'));
        storeToken(r.access_token, r.expires_in ?? 3600);
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Bạn đã đóng cửa sổ đăng nhập Google' : e.type === 'popup_failed_to_open' ? 'Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên.' : e.message || e.type)),
    });
    client.requestAccessToken({ prompt });
  });
}

// ---------- Drive API ----------
class DriveAuthError extends Error {}

async function drive(token: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    clearToken();
    throw new DriveAuthError('Phiên Google đã hết hạn');
  }
  if (!res.ok) {
    let msg = `Google Drive báo lỗi ${res.status}`;
    try {
      const j = await res.json();
      msg += ': ' + (j.error?.message ?? '');
    } catch {
      /* bỏ qua */
    }
    if (res.status === 403 && /quota|storage/i.test(msg)) msg = 'Google Drive đã đầy dung lượng';
    throw new Error(msg);
  }
  return res;
}

interface DriveFile {
  id: string;
  name: string;
  md5Checksum?: string;
  modifiedTime: string;
}

async function listFiles(token: string, q: string): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken = '';
  do {
    const u = `${API}/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,md5Checksum,modifiedTime)&q=${encodeURIComponent(q)}${pageToken ? '&pageToken=' + pageToken : ''}`;
    const j = await (await drive(token, u)).json();
    out.push(...j.files);
    pageToken = j.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

async function download(token: string, id: string) {
  return new Uint8Array(await (await drive(token, `${API}/files/${id}?alt=media`)).arrayBuffer());
}

async function createFile(token: string, name: string, data: Uint8Array): Promise<DriveFile> {
  const boundary = 'mmc' + Math.random().toString(36).slice(2);
  const metaPart = JSON.stringify({ name, parents: ['appDataFolder'] });
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`, data as BlobPart, `\r\n--${boundary}--`]);
  const res = await drive(token, `${UPLOAD}/files?uploadType=multipart&fields=id,name,md5Checksum,modifiedTime`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return res.json();
}

async function updateFile(token: string, id: string, data: Uint8Array): Promise<DriveFile> {
  const res = await drive(token, `${UPLOAD}/files/${id}?uploadType=media&fields=id,name,md5Checksum,modifiedTime`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: data as BlobPart,
  });
  return res.json();
}

// ---------- Đồng bộ ----------
function hasUserData(): boolean {
  const r = engine.getDb().prepare('SELECT (SELECT COUNT(*) FROM transactions) + (SELECT COUNT(*) FROM budgets) + (SELECT COUNT(*) FROM debts) + (SELECT COUNT(*) FROM savings_goals) AS n').get() as { n: number };
  return r.n > 0;
}

/** Thay database bằng bản từ Drive nhưng giữ phiên đăng nhập hiện tại của máy này. */
async function adoptRemote(bytes: Uint8Array, md5: string) {
  await adoptBytesKeepingSessions(bytes, () => {
    meta.baseMd5 = md5;
    meta.dirty = false;
  });
}

/** Thay database bằng bản tải về (Drive hoặc tài khoản), giữ phiên mở khóa của máy này. */
export async function adoptBytesKeepingSessions(bytes: Uint8Array, after?: () => void) {
  await exclusive(async () => {
    const sessions = engine.getDb().prepare('SELECT * FROM sessions').all() as Record<string, unknown>[];
    await engine.replaceDb(bytes);
    const d = engine.getDb();
    const p = d.prepare('SELECT id FROM profiles ORDER BY id LIMIT 1').get() as { id: number } | undefined;
    if (p) {
      for (const s of sessions) {
        d.prepare('INSERT OR REPLACE INTO sessions (id, user_id, created_at, last_seen_at, expires_at) VALUES (?,?,?,?,?)').run(s.id, p.id, s.created_at, s.last_seen_at, s.expires_at);
      }
    }
    await engine.persist(true);
    after?.();
  });
  window.dispatchEvent(new CustomEvent('mmc:data-replaced'));
}

async function pushLocal(token: string, existing: DriveFile | undefined) {
  const bytes = await exclusive(async () => {
    await engine.persist();
    meta.dirty = false; // thay đổi phát sinh sau thời điểm này sẽ đặt lại cờ
    return engine.exportDbBytes();
  });
  try {
    const f = existing ? await updateFile(token, existing.id, bytes) : await createFile(token, DATA_FILE, bytes);
    meta.baseMd5 = f.md5Checksum ?? null;
  } catch (e) {
    meta.dirty = true;
    throw e;
  }
}

async function syncAttachments(token: string) {
  const local = await engine.browserFiles.list();
  const uploaded = new Set(meta.uploaded);
  const todo = local.filter((r) => !uploaded.has(r));
  if (!todo.length) return;
  const remote = new Set((await listFiles(token, "name contains 'att-'")).map((f) => f.name));
  for (const rel of todo) {
    if (!remote.has(attName(rel))) {
      const data = await engine.browserFiles.read(rel);
      if (data) await createFile(token, attName(rel), data);
    }
    uploaded.add(rel);
    meta.uploaded = [...uploaded];
    await saveMeta();
  }
}

/** Tải ảnh chứng từ từ Drive khi máy này chưa có (ảnh chụp trên máy khác). */
export async function fetchRemoteAttachment(rel: string): Promise<Uint8Array | null> {
  const token = meta.enabled ? await currentToken() : null;
  if (!token || !navigator.onLine) return null;
  try {
    const f = (await listFiles(token, `name = '${attName(rel)}'`))[0];
    if (!f) return null;
    const data = await download(token, f.id);
    await engine.browserFiles.write(rel, data);
    meta.uploaded = [...new Set([...meta.uploaded, rel])];
    await saveMeta();
    return data;
  } catch {
    return null;
  }
}

let running: Promise<void> | null = null;

/** Đồng bộ. interactive = người dùng vừa bấm (được phép mở cửa sổ đăng nhập Google). */
export function syncNow(interactive = false): Promise<void> {
  if (!meta.enabled || !meta.clientId) return Promise.resolve();
  if (state.phase === 'conflict' && !interactive) return Promise.resolve();
  if (running) return running;
  running = (async () => {
    if (!navigator.onLine) return set({ phase: 'offline', message: 'Đang offline. Dữ liệu vẫn lưu trên máy, sẽ đồng bộ khi có mạng.' });
    let token = await currentToken();
    if (!token && isAndroidApp()) return set({ phase: 'need-tap', message: 'Cần kết nối lại Google Drive trong Cài đặt → Xuất & sao lưu' });
    if (!token) {
      if (!interactive) return set({ phase: 'need-tap', message: 'Bấm để đăng nhập Google và đồng bộ' });
      try {
        token = await requestToken('');
      } catch (e) {
        return set({ phase: 'need-tap', message: (e as Error).message });
      }
    }
    set({ phase: 'syncing', message: 'Đang đồng bộ...' });
    try {
      const remote = (await listFiles(token, `name = '${DATA_FILE}'`))[0];
      if (!remote) {
        await pushLocal(token, undefined);
      } else {
        const remoteChanged = remote.md5Checksum !== meta.baseMd5;
        const firstTime = meta.baseMd5 === null;
        const localChanged = firstTime ? hasUserData() : meta.dirty;
        if (remoteChanged && !localChanged) {
          await adoptRemote(await download(token, remote.id), remote.md5Checksum ?? '');
        } else if (!remoteChanged && localChanged) {
          await pushLocal(token, remote);
        } else if (remoteChanged && localChanged) {
          pendingRemote = { id: remote.id, md5: remote.md5Checksum ?? '', bytes: await download(token, remote.id), time: remote.modifiedTime };
          await saveMeta();
          return set({ phase: 'conflict', message: 'Dữ liệu trên máy này và trên Google Drive đều có thay đổi mới', conflict: { remoteTime: remote.modifiedTime } });
        }
      }
      await syncAttachments(token);
      meta.lastSync = new Date().toISOString();
      await saveMeta();
      set({ phase: 'idle', message: undefined, conflict: undefined });
    } catch (e) {
      await saveMeta();
      if (e instanceof DriveAuthError) return set({ phase: 'need-tap', message: 'Phiên Google hết hạn. Bấm để đồng bộ lại.' });
      set({ phase: navigator.onLine ? 'error' : 'offline', message: (e as Error).message });
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Giải quyết xung đột. Bản không được chọn vẫn được giữ lại làm bản sao lưu. */
export async function resolveConflict(keep: 'local' | 'remote') {
  if (!pendingRemote) return syncNow(true);
  let token = await currentToken();
  if (!token && isAndroidApp()) return set({ phase: 'conflict', message: 'Cần kết nối lại Google Drive trong Cài đặt' });
  if (!token) token = await requestToken('');
  const pr = pendingRemote;
  set({ phase: 'syncing', message: 'Đang xử lý...' });
  try {
    if (keep === 'local') {
      // Cất bản trên Drive thành file sao lưu rồi đẩy bản máy này lên
      await createFile(token, `mmc-conflict-${new Date().toISOString().replace(/[:.]/g, '-')}.db`, pr.bytes);
      await pushLocal(token, { id: pr.id, name: DATA_FILE, modifiedTime: pr.time });
    } else {
      await exclusive(() => engine.createSnapshot('before-sync'));
      await adoptRemote(pr.bytes, pr.md5);
    }
    pendingRemote = null;
    meta.lastSync = new Date().toISOString();
    await saveMeta();
    set({ phase: 'idle', message: undefined, conflict: undefined });
    await syncAttachments(token).catch(() => undefined);
  } catch (e) {
    set({ phase: 'conflict', message: (e as Error).message });
  }
}

export async function connectDrive(clientId: string) {
  const id = clientId.trim();
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) throw new Error('Mã Client ID không đúng dạng (phải kết thúc bằng .apps.googleusercontent.com)');
  if (meta.clientId !== id) {
    meta.baseMd5 = null;
    meta.uploaded = [];
  }
  meta.clientId = id;
  await requestToken('consent');
  meta.enabled = true;
  await saveMeta();
  set({ phase: 'idle' });
  await syncNow(true);
}

export async function disconnectDrive() {
  const t = cachedToken();
  if (isAndroidApp()) {
    const rt = meta.refreshToken;
    if (rt) void oauthPost('https://oauth2.googleapis.com/revoke', { token: rt });
    meta.refreshToken = null;
  } else if (t) window.google?.accounts.oauth2.revoke(t);
  clearToken();
  meta.enabled = false;
  meta.baseMd5 = null;
  meta.uploaded = [];
  await saveMeta();
  set({ phase: 'off', message: undefined });
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Khởi động: đọc cấu hình, nghe thay đổi để tự đồng bộ. */
export async function initSync() {
  const saved = await idb.get<Meta>('kv', META_KEY);
  if (saved) meta = { ...meta, ...saved };
  engine.setRemoteFileFetcher(fetchRemoteAttachment);
  engine.onLocalChange(() => {
    meta.dirty = true;
    void saveMeta();
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(false), 4000);
  });
  window.addEventListener('online', () => void syncNow(false));
  window.addEventListener('offline', () => meta.enabled && set({ phase: 'offline', message: 'Đang offline. Dữ liệu vẫn lưu trên máy.' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow(false);
  });
  set({ phase: meta.enabled ? 'idle' : 'off' });
  if (meta.enabled) void syncNow(false);
}
