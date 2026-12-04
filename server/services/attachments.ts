import type { Ctx } from '../context.js';
import { nowISO, todayVN } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/errors.js';

export const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** Kiểm tra chữ ký file (magic bytes) để tránh giả mạo đuôi/mime. */
export function sniff(buf: Uint8Array): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((v, i) => buf[i] === v)) return 'image/png';
  if (ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WEBP') return 'image/webp';
  if (ascii(buf, 0, 4) === '%PDF') return 'application/pdf';
  if (ascii(buf, 0, 3) === 'GIF') return 'image/gif';
  if (ascii(buf, 4, 8) === 'ftyp') {
    const brand = ascii(buf, 8, 12);
    if (/^(heic|heix|hevc|mif1|msf1|heim|heis)$/.test(brand)) return brand === 'mif1' ? 'image/heif' : 'image/heic';
  }
  return null;
}

/** Đường dẫn lưu tệp an toàn: chỉ gồm năm/tháng/uuid.đuôi. */
export const isSafeRel = (rel: string) => /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z]{3,4}$/.test(rel);

export async function saveAttachment(ctx: Ctx, file: { originalname: string; buffer: Uint8Array; size: number }) {
  const mime = sniff(file.buffer);
  if (!mime || !ALLOWED_MIME[mime]) throw badRequest('Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, HEIC, GIF) hoặc PDF');
  const [y, m] = todayVN().split('-');
  const rel = `${y}/${m}/${globalThis.crypto.randomUUID()}${ALLOWED_MIME[mime]}`;
  await ctx.files.write(rel, file.buffer);
  const base = file.originalname.split(/[\\/]/).pop() ?? '';
  const safeName = base.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) || 'file';
  const r = ctx.db
    .prepare('INSERT INTO attachments (user_id, file_name, storage_path, mime_type, file_size, created_at) VALUES (?,?,?,?,?,?)')
    .run(ctx.userId, safeName, rel, mime, file.size, nowISO());
  return { id: Number(r.lastInsertRowid), file_name: safeName, mime_type: mime, file_size: file.size };
}

export async function getAttachmentFile(ctx: Ctx, id: number) {
  const a = ctx.db.prepare('SELECT * FROM attachments WHERE id=? AND user_id=?').get(id, ctx.userId) as
    | { storage_path: string; mime_type: string; file_name: string }
    | undefined;
  if (!a || !isSafeRel(a.storage_path)) throw notFound('Không tìm thấy tệp');
  const data = await ctx.files.read(a.storage_path);
  if (!data) throw notFound('Tệp chưa có trên máy này (chờ đồng bộ) hoặc đã bị xóa');
  return { data, mime: a.mime_type, name: a.file_name, rel: a.storage_path };
}

/** Dọn các tệp đã tải lên nhưng không gắn vào giao dịch nào sau 24 giờ. */
export async function cleanupOrphanAttachments(ctx: Ctx) {
  const cutoff = new Date(Date.now() - 86400000).toISOString();
  const rows = ctx.db.prepare('SELECT id, storage_path FROM attachments WHERE transaction_id IS NULL AND created_at < ?').all(cutoff) as {
    id: number;
    storage_path: string;
  }[];
  for (const r of rows) {
    ctx.db.prepare('DELETE FROM attachments WHERE id=?').run(r.id);
    await ctx.files.remove(r.storage_path).catch(() => undefined);
  }
  return rows.length;
}
