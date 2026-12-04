export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

// Toàn bộ "API" chạy ngay trong trình duyệt (src/local), không gọi mạng.
import { FileOut, LocalError, handle } from '@/local/router';

function formToObject(fd: FormData) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k === 'files') ((o.files as unknown[]) ??= []).push(v);
    else o[k] = v;
  }
  return o;
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  try {
    const data = await handle(method, url, body instanceof FormData ? formToObject(body) : body === undefined ? undefined : structuredClone(body));
    return data as T;
  } catch (e) {
    const le = e instanceof LocalError ? e : new LocalError(500, (e as Error)?.message ?? 'Có lỗi xảy ra');
    const err = new ApiError(le.status, le.message, le.code);
    if (le.status === 401 && !url.startsWith('/auth/')) window.dispatchEvent(new CustomEvent('mmc:unauthorized', { detail: err.code }));
    throw err;
  }
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body?: unknown) => request<T>('POST', url, body ?? {}),
  put: <T>(url: string, body?: unknown) => request<T>('PUT', url, body ?? {}),
  del: <T>(url: string) => request<T>('DELETE', url),
  upload: <T>(url: string, fd: FormData) => request<T>('POST', url, fd),
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

type SaveBridge = { saveFile(name: string, mime: string, base64: string): void };
export const androidBridge = () => (window as unknown as { MMCAndroid?: SaveBridge }).MMCAndroid;

export async function saveBlob(blob: Blob, name: string) {
  const bridge = androidBridge();
  if (bridge) {
    // Bản APK: mở hộp thoại "Lưu vào..." của Android
    bridge.saveFile(name, blob.type || 'application/octet-stream', await blobToBase64(blob));
    return;
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}

/** Tạo file (Excel/CSV/zip...) ngay trên máy rồi cho trình duyệt lưu về. */
export async function download(url: string) {
  try {
    const out = await request<FileOut>('GET', url);
    if (!(out instanceof FileOut)) throw new Error('Không tạo được file');
    saveBlob(new Blob([out.data as BlobPart], { type: out.type }), out.name);
  } catch (e) {
    window.dispatchEvent(new CustomEvent('mmc:toast', { detail: { message: (e as Error).message, tone: 'error' } }));
  }
}

/** Lấy file (ảnh chứng từ) dạng Blob. */
export async function fetchFile(url: string) {
  const out = await request<FileOut>('GET', url);
  return { blob: new Blob([out.data as BlobPart], { type: out.type }), name: out.name };
}

export function qs(params: object) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params as Record<string, unknown>)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const str = s.toString();
  return str ? '?' + str : '';
}
