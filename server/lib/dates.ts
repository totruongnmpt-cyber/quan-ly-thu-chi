export const TZ = 'Asia/Ho_Chi_Minh';

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtTime = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function todayVN(now: Date = new Date()): string {
  return fmt.format(now);
}
export function nowTimeVN(now: Date = new Date()): string {
  return fmtTime.format(now);
}
export function hourVN(now: Date = new Date()): number {
  return Number(fmtTime.format(now).slice(0, 2));
}
export const nowISO = () => new Date().toISOString();

export function isValidDate(s: unknown): boolean {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function parts(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
}

export function addDays(date: string, n: number): string {
  const { y, m, d } = parts(date);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Cộng tháng, giữ ngày gốc anchorDay nếu có (ví dụ 31 -> 28/29/30 ở tháng ngắn). */
export function addMonths(date: string, n: number, anchorDay?: number | null): string {
  const { y, m, d } = parts(date);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(anchorDay ?? d, daysInMonth(ny, nm));
  return ymd(ny, nm, day);
}

export function monthRange(date: string) {
  const { y, m } = parts(date);
  return { from: ymd(y, m, 1), to: ymd(y, m, daysInMonth(y, m)) };
}
export function quarterRange(date: string) {
  const { y, m } = parts(date);
  const qStart = Math.floor((m - 1) / 3) * 3 + 1;
  return { from: ymd(y, qStart, 1), to: ymd(y, qStart + 2, daysInMonth(y, qStart + 2)) };
}
export function yearRange(date: string) {
  const { y } = parts(date);
  return { from: ymd(y, 1, 1), to: ymd(y, 12, 31) };
}

export function diffDays(a: string, b: string): number {
  const pa = parts(a), pb = parts(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export function eachMonth(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = monthRange(from).from; d <= to; d = addMonths(d, 1, 1)) out.push(d.slice(0, 7));
  return out;
}

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export function nextOccurrence(date: string, freq: Frequency, anchorDay?: number | null): string {
  switch (freq) {
    case 'DAILY': return addDays(date, 1);
    case 'WEEKLY': return addDays(date, 7);
    case 'MONTHLY': return addMonths(date, 1, anchorDay);
    case 'QUARTERLY': return addMonths(date, 3, anchorDay);
    case 'YEARLY': return addMonths(date, 12, anchorDay);
  }
}

export const formatDateVN = (date: string) => {
  const { y, m, d } = parts(date);
  return `${pad(d)}/${pad(m)}/${y}`;
};
