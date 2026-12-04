import { describe, expect, it } from 'vitest';
import { evalAmount, formatExpr, normalizeExpr } from '../src/lib/calc.js';

describe('Bàn phím tính tiền', () => {
  it('nhân chia trước, cộng trừ sau', () => {
    expect(evalAmount('50000+20000×2')).toBe(90_000);
    expect(evalAmount('100000−20000÷4')).toBe(95_000);
    expect(evalAmount('35000×3+15000')).toBe(120_000);
  });
  it('chia lẻ làm tròn đến đồng', () => {
    expect(evalAmount('100000÷3')).toBe(33_333);
    expect(evalAmount('200000÷3')).toBe(66_667);
  });
  it('bỏ qua phép tính thừa ở cuối', () => {
    expect(evalAmount('50000+')).toBe(50_000);
  });
  it('kết quả không hợp lệ trả về null (không lưu được)', () => {
    expect(evalAmount('')).toBeNull();
    expect(evalAmount('0')).toBeNull();
    expect(evalAmount('5000÷0')).toBeNull();
    expect(evalAmount('20000−50000')).toBeNull();
    expect(evalAmount('20000−20000')).toBeNull();
    expect(evalAmount('999999999999×10')).toBeNull();
  });
  it('gõ tay: bỏ dấu chấm, đổi * x / - thành phép tính', () => {
    expect(normalizeExpr('50.000*2')).toBe('50000×2');
    expect(normalizeExpr('100.000 / 4 - 5.000')).toBe('100000÷4−5000');
    expect(normalizeExpr('+-50000')).toBe('50000');
    expect(normalizeExpr('007')).toBe('7');
    expect(formatExpr('50000+20000×2')).toBe('50.000 + 20.000 × 2');
  });
});
