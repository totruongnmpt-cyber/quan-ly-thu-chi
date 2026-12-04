/** Biểu thức tính tiền cho bàn phím ở màn hình Ghi chép. Tiền là số nguyên đồng. */
export const OPS = '+−×÷';
const MAX_AMOUNT = 999_999_999_999;

/** Chuẩn hóa chuỗi gõ tay: bỏ dấu chấm/khoảng trắng, đổi * x / - thành × ÷ −, bỏ phép tính thừa. */
export function normalizeExpr(raw: string): string {
  const s = raw
    .replace(/[.\s,]/g, '')
    .replace(/[*xX]/g, '×')
    .replace(/[/:]/g, '÷')
    .replace(/-/g, '−')
    .replace(/[^\d+−×÷]/g, '')
    .replace(/[+−×÷]+(?=[+−×÷])/g, '')
    .replace(/^[+−×÷]+/, '');
  return s.replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, '').slice(0, 12));
}

/** "50000+20000" -> "50.000 + 20.000" */
export function formatExpr(expr: string): string {
  return expr.replace(/\d+/g, (d) => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.')).replace(/([+−×÷])/g, ' $1 ').trimEnd();
}

/** Tính biểu thức (nhân chia trước, cộng trừ sau), làm tròn đến đồng. Không hợp lệ hoặc ≤ 0 thì trả null. */
export function evalAmount(expr: string): number | null {
  const tokens = expr.match(/\d+|[+−×÷]/g);
  if (!tokens) return null;
  if (OPS.includes(tokens[tokens.length - 1])) tokens.pop();
  if (!tokens.length) return null;
  const terms: number[] = [Number(tokens[0])];
  const signs: string[] = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const n = Number(tokens[i + 1]);
    if (op === '×') terms[terms.length - 1] *= n;
    else if (op === '÷') {
      if (n === 0) return null;
      terms[terms.length - 1] /= n;
    } else {
      signs.push(op);
      terms.push(n);
    }
  }
  let total = terms[0];
  signs.forEach((op, i) => (total = op === '+' ? total + terms[i + 1] : total - terms[i + 1]));
  const r = Math.round(total);
  return Number.isFinite(r) && r > 0 && r <= MAX_AMOUNT ? r : null;
}
