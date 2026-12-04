import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { nowISO, todayVN } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { MAX_AMOUNT } from '../lib/money.js';
import { BALANCE_AS_OF } from './ledger.js';
import { zDate } from './validation.js';

export const ACCOUNT_TYPES = ['CASH', 'BANK', 'EWALLET', 'SAVINGS', 'OTHER'] as const;

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên tài khoản').max(80),
  account_type: z.enum(ACCOUNT_TYPES),
  opening_balance: z.number().int('Số tiền phải là số nguyên đồng').min(-MAX_AMOUNT).max(MAX_AMOUNT),
  opening_date: zDate,
  icon: z.string().max(40).default('wallet'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#245B45'),
  note: z.string().max(500).nullish(),
  is_active: z.boolean().default(true),
});

export interface AccountRow {
  id: number;
  name: string;
  account_type: string;
  opening_balance: number;
  opening_date: string;
  icon: string;
  color: string;
  note: string | null;
  is_active: number;
  is_demo: number;
  balance: number;
  tx_count: number;
}

export function listAccounts(ctx: Ctx, opts: { includeInactive?: boolean; asOf?: string } = {}): AccountRow[] {
  return ctx.db
    .prepare(
      `SELECT a.*, ${BALANCE_AS_OF} AS balance,
        (SELECT COUNT(*) FROM transactions t WHERE (t.account_id=a.id OR t.transfer_to_account_id=a.id) AND t.deleted_at IS NULL) AS tx_count
       FROM accounts a WHERE a.user_id = :uid ${opts.includeInactive ? '' : 'AND a.is_active = 1'}
       ORDER BY a.is_active DESC, a.sort_order, a.id`,
    )
    .all({ uid: ctx.userId, asOf: opts.asOf ?? '9999-12-31' }) as AccountRow[];
}

export function getAccount(ctx: Ctx, id: number): AccountRow {
  const row = ctx.db
    .prepare(
      `SELECT a.*, ${BALANCE_AS_OF} AS balance,
        (SELECT COUNT(*) FROM transactions t WHERE (t.account_id=a.id OR t.transfer_to_account_id=a.id) AND t.deleted_at IS NULL) AS tx_count
       FROM accounts a WHERE a.id = :id AND a.user_id = :uid`,
    )
    .get({ id, uid: ctx.userId, asOf: '9999-12-31' }) as AccountRow | undefined;
  if (!row) throw notFound('Không tìm thấy tài khoản');
  return row;
}

/** Tổng tài sản tiền = tổng số dư các tài khoản đang hoạt động (G3). */
export function totalAssets(ctx: Ctx, asOf = '9999-12-31'): number {
  const r = ctx.db
    .prepare(`SELECT COALESCE(SUM(${BALANCE_AS_OF}),0) AS total FROM accounts a WHERE a.user_id=:uid AND a.is_active=1`)
    .get({ uid: ctx.userId, asOf }) as { total: number };
  return r.total;
}

export function createAccount(ctx: Ctx, input: unknown, opts: { isDemo?: boolean } = {}) {
  const d = accountSchema.parse(input);
  const now = nowISO();
  const r = ctx.db
    .prepare(
      `INSERT INTO accounts (user_id,name,account_type,opening_balance,opening_date,icon,color,note,is_active,is_demo,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(ctx.userId, d.name, d.account_type, d.opening_balance, d.opening_date, d.icon, d.color, d.note ?? null, d.is_active ? 1 : 0, opts.isDemo ? 1 : 0, now, now);
  const id = Number(r.lastInsertRowid);
  audit(ctx.db, ctx.userId, 'account', id, 'create', undefined, d);
  return getAccount(ctx, id);
}

export function updateAccount(ctx: Ctx, id: number, input: unknown) {
  const before = getAccount(ctx, id);
  const d = accountSchema.parse(input);
  if (d.opening_date > before.opening_date) {
    const early = ctx.db
      .prepare(
        `SELECT MIN(transaction_date) AS d FROM transactions WHERE (account_id=? OR transfer_to_account_id=?) AND deleted_at IS NULL`,
      )
      .get(id, id) as { d: string | null };
    if (early.d && early.d < d.opening_date) {
      throw badRequest(`Đã có giao dịch từ ngày ${early.d.split('-').reverse().join('/')}, ngày bắt đầu theo dõi không được sau ngày đó`);
    }
  }
  ctx.db
    .prepare(
      `UPDATE accounts SET name=?,account_type=?,opening_balance=?,opening_date=?,icon=?,color=?,note=?,is_active=?,updated_at=? WHERE id=? AND user_id=?`,
    )
    .run(d.name, d.account_type, d.opening_balance, d.opening_date, d.icon, d.color, d.note ?? null, d.is_active ? 1 : 0, nowISO(), id, ctx.userId);
  audit(ctx.db, ctx.userId, 'account', id, 'update', before, d);
  return getAccount(ctx, id);
}

export function deleteAccount(ctx: Ctx, id: number) {
  const acc = getAccount(ctx, id);
  const used = ctx.db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM transactions WHERE account_id=:id OR transfer_to_account_id=:id)
            + (SELECT COUNT(*) FROM recurring_transactions WHERE account_id=:id)
            + (SELECT COUNT(*) FROM debts WHERE account_id=:id)
            + (SELECT COUNT(*) FROM savings_goals WHERE account_id=:id)
            + (SELECT COUNT(*) FROM savings_contributions WHERE account_id=:id)
            + (SELECT COUNT(*) FROM debt_payments WHERE account_id=:id) AS n`,
    )
    .get({ id }) as { n: number };
  if (used.n > 0) throw conflict('Tài khoản đã có dữ liệu liên quan nên không thể xóa. Hãy chuyển sang "Ngừng sử dụng" để giữ lịch sử.');
  ctx.db.prepare('DELETE FROM accounts WHERE id=? AND user_id=?').run(id, ctx.userId);
  audit(ctx.db, ctx.userId, 'account', id, 'delete', acc);
}

export function defaultOpeningDate() {
  return todayVN();
}

/**
 * Điều chỉnh số dư: ghi một giao dịch thu (nếu số thực tế lớn hơn) hoặc chi (nếu nhỏ hơn) bằng phần chênh lệch,
 * vào danh mục "Điều chỉnh số dư" (tự tạo nếu chưa có). Không sửa số dư đầu kỳ, nên lịch sử vẫn khớp.
 */
export function adjustBalance(ctx: Ctx, id: number, input: { actual_balance?: unknown; date?: unknown; note?: unknown }, create: (ctx: Ctx, tx: unknown) => unknown) {
  const acc = getAccount(ctx, id);
  // Ô trống/null không được hiểu thành 0 (sẽ ghi một khoản chi bằng toàn bộ số dư).
  const actual = typeof input.actual_balance === 'number' ? input.actual_balance : NaN;
  if (!Number.isInteger(actual) || Math.abs(actual) > MAX_AMOUNT) throw badRequest('Số dư thực tế phải là số nguyên đồng');
  const diff = actual - acc.balance;
  if (diff === 0) throw badRequest('Số dư thực tế bằng số dư trong app, không cần điều chỉnh');
  const type = diff > 0 ? 'INCOME' : 'EXPENSE';
  const name = 'Điều chỉnh số dư';
  const found = ctx.db.prepare('SELECT id FROM categories WHERE user_id=? AND type=? AND name=? AND parent_id IS NULL').get(ctx.userId, type, name) as { id: number } | undefined;
  const now = nowISO();
  const catId = found?.id ?? Number(
    ctx.db
      .prepare('INSERT INTO categories (user_id, name, type, icon, color, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(ctx.userId, name, type, 'scale', '#747474', 999, now, now).lastInsertRowid,
  );
  return create(ctx, {
    transaction_type: type,
    transaction_date: typeof input.date === 'string' && input.date ? input.date : todayVN(),
    amount: Math.abs(diff),
    account_id: id,
    category_id: catId,
    title: `Điều chỉnh số dư ${acc.name}`,
    note: typeof input.note === 'string' && input.note.trim() ? input.note.trim() : `Số dư trong app ${acc.balance} → thực tế ${actual}`,
  });
}
