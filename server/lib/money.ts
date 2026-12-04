/**
 * Tiền được lưu và tính bằng số nguyên đồng VND (integer).
 * Number trong JS biểu diễn chính xác số nguyên tới 2^53-1 (~9 triệu tỷ),
 * ta giới hạn mỗi số tiền ở 1.000.000.000.000.000 đ (1 triệu tỷ) và kiểm tra tổng bằng Number.isSafeInteger.
 */
export const MAX_AMOUNT = 1_000_000_000_000_000;

export function assertMoney(n: unknown, field = 'Số tiền', { allowZero = false } = {}): number {
  if (typeof n !== 'number' || !Number.isInteger(n)) throw new Error(`${field} phải là số nguyên đồng`);
  if (allowZero ? n < 0 : n <= 0) throw new Error(`${field} phải ${allowZero ? 'không âm' : 'lớn hơn 0'}`);
  if (n > MAX_AMOUNT) throw new Error(`${field} vượt giới hạn cho phép`);
  return n;
}

/** Cộng an toàn: ném lỗi nếu vượt Number.MAX_SAFE_INTEGER thay vì làm tròn âm thầm. */
export function safeSum(values: number[]): number {
  let s = 0;
  for (const v of values) {
    s += v;
    if (!Number.isSafeInteger(s)) throw new Error('Tổng tiền vượt giới hạn tính toán an toàn');
  }
  return s;
}

/** Tỷ lệ phần trăm làm tròn 1 chữ số thập phân (chỉ dùng để hiển thị). null khi mẫu số = 0. */
export function percent(numerator: number, denominator: number): number | null {
  if (!denominator) return null;
  return Math.round((numerator * 1000) / denominator) / 10;
}

/** Parse chuỗi tiền dạng "1.250.000", "1,250,000", "1250000 ₫", "-500.000". Trả về integer hoặc null. */
export function parseMoneyString(input: unknown): number | null {
  if (typeof input === 'number') return Number.isInteger(input) ? input : null;
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/[₫đ\s]|VND|vnd/g, '');
  if (!s) return null;
  const neg = s.startsWith('-') || (s.startsWith('(') && s.endsWith(')'));
  s = s.replace(/[-()+]/g, '');
  // Bỏ dấu phân cách hàng nghìn (. hoặc ,). Nếu có phần thập phân khác ",00"/".00" -> không hợp lệ (không làm tròn âm thầm)
  const decMatch = s.match(/^([\d.,]+?)[.,](\d{1,2})$/);
  if (decMatch && !/^(\d{1,3}([.,]\d{3})+)$/.test(s)) {
    if (/^0+$/.test(decMatch[2])) s = decMatch[1];
    else return null;
  }
  if (!/^[\d.,]+$/.test(s)) return null;
  const digits = s.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  if (!Number.isSafeInteger(n)) return null;
  return neg ? -n : n;
}

export function formatVND(n: number): string {
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' ₫';
}
