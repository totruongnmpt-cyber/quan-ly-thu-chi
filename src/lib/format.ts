export const TZ = 'Asia/Ho_Chi_Minh';

/** Định dạng tiền theo chuẩn Việt Nam: 1.250.000 ₫ (tiền luôn là số nguyên đồng). */
export function vnd(n: number | null | undefined, opts: { sign?: boolean; unit?: boolean } = {}): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const s = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = n < 0 ? '-' : opts.sign && n > 0 ? '+' : '';
  return `${sign}${s}${opts.unit === false ? '' : ' ₫'}`;
}

/** Rút gọn cho trục biểu đồ: 1,2tr / 350k / 1,5 tỷ */
export function compact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e9) return sign + trimZero((a / 1e9).toFixed(1)) + ' tỷ';
  if (a >= 1e6) return sign + trimZero((a / 1e6).toFixed(1)) + 'tr';
  if (a >= 1e3) return sign + Math.round(a / 1e3) + 'k';
  return sign + a;
}
const trimZero = (s: string) => s.replace(/\.0$/, '').replace('.', ',');

export function pct(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return n.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%';
}

/** Chỉ giữ chữ số; trả về số nguyên hoặc null. */
export function parseAmountInput(s: string): number | null {
  const digits = s.replace(/\D/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}
export function formatAmountInput(s: string): string {
  const digits = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const todayVN = () => dateFmt.format(new Date());
export const nowTimeVN = () => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
export const hourVN = () => Number(nowTimeVN().slice(0, 2));

/** YYYY-MM-DD -> dd/MM/yyyy */
export function dmy(d: string | null | undefined): string {
  if (!d) return '';
  const [y, m, day] = d.slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
}
export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  return `Tháng ${Number(m)}/${y}`;
}
export function shortMonth(ym: string): string {
  const [y, m] = ym.split('-');
  return `T${Number(m)}/${y.slice(2)}`;
}
const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
export function weekday(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
}
export function relativeDay(d: string): string {
  const t = todayVN();
  if (d === t) return 'Hôm nay';
  const [y, m, day] = t.split('-').map(Number);
  const yest = new Date(Date.UTC(y, m - 1, day - 1)).toISOString().slice(0, 10);
  if (d === yest) return 'Hôm qua';
  return `${weekday(d)}, ${dmy(d)}`;
}
export function addMonthsYM(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

export const TX_TYPE_LABEL: Record<string, string> = {
  INCOME: 'Thu',
  EXPENSE: 'Chi',
  TRANSFER: 'Chuyển tiền',
  DEBT_IN: 'Công nợ (vào)',
  DEBT_OUT: 'Công nợ (ra)',
};
export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  CASH: 'Tiền mặt',
  BANK: 'Ngân hàng',
  EWALLET: 'Ví điện tử',
  SAVINGS: 'Tiết kiệm',
  OTHER: 'Khác',
};
export const FREQ_LABEL: Record<string, string> = {
  DAILY: 'Hàng ngày',
  WEEKLY: 'Hàng tuần',
  MONTHLY: 'Hàng tháng',
  QUARTERLY: 'Hàng quý',
  YEARLY: 'Hàng năm',
};

/** Dấu và màu theo loại giao dịch (góc nhìn tài khoản nguồn). */
export function txSign(type: string): 1 | -1 | 0 {
  if (type === 'INCOME' || type === 'DEBT_IN') return 1;
  if (type === 'EXPENSE' || type === 'DEBT_OUT') return -1;
  return 0;
}
