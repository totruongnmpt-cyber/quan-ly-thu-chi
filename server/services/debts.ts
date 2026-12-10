import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { diffDays, nowISO, todayVN } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/errors.js';
import { insertTx, refreshDebtStatus, validateTxBusiness } from './transactions.js';
import { zAmount, zDate, zOptId } from './validation.js';

/**
 * QUY ƯỚC CÔNG NỢ (E7, G7):
 * - RECEIVABLE: người khác nợ mình. PAYABLE: mình nợ người khác.
 * - Dòng tiền công nợ ghi bằng loại giao dịch riêng: DEBT_OUT (tiền ra: cho vay, trả nợ) và DEBT_IN (tiền vào: đi vay, thu nợ).
 *   Hai loại này thay đổi số dư tài khoản nhưng KHÔNG tính vào thu nhập/chi tiêu -> không tính trùng.
 * - Còn phải thu/trả = Số tiền gốc - Tổng thanh toán đã xác nhận.
 */
export const debtSchema = z.object({
  debt_type: z.enum(['RECEIVABLE', 'PAYABLE']),
  person_name: z.string().trim().min(1, 'Nhập tên đối tượng').max(100),
  principal_amount: zAmount,
  start_date: zDate,
  due_date: zDate.nullish(),
  note: z.string().max(1000).nullish(),
  account_id: zOptId, // tài khoản giải ngân/nhận tiền khi phát sinh (tùy chọn)
  record_cash_flow: z.boolean().default(false),
});

export const paymentSchema = z.object({
  amount: zAmount,
  payment_date: zDate,
  account_id: zOptId,
  note: z.string().max(500).nullish(),
});

export function listDebts(ctx: Ctx, filter: { type?: string; status?: string } = {}) {
  const today = todayVN();
  const where = ['d.user_id = :uid'];
  if (filter.type) where.push('d.debt_type = :type');
  if (filter.status) where.push('d.status = :status');
  const rows = ctx.db
    .prepare(
      `SELECT d.*, a.name AS account_name, COALESCE((SELECT SUM(p.amount) FROM debt_payments p WHERE p.debt_id=d.id),0) AS paid_amount,
        (SELECT COUNT(*) FROM debt_payments p WHERE p.debt_id=d.id) AS payment_count
       FROM debts d LEFT JOIN accounts a ON a.id=d.account_id WHERE ${where.join(' AND ')}
       ORDER BY d.status='OPEN' DESC, d.due_date IS NULL, d.due_date, d.id DESC`,
    )
    .all({ uid: ctx.userId, type: filter.type, status: filter.status }) as any[];
  return rows.map((d) => ({
    ...d,
    remaining: d.status === 'CANCELLED' ? 0 : d.principal_amount - d.paid_amount,
    days_to_due: d.due_date ? diffDays(today, d.due_date) : null,
    is_overdue: d.status === 'OPEN' && d.due_date ? d.due_date < today : false,
  }));
}

export function debtTotals(ctx: Ctx) {
  const all = listDebts(ctx, { status: 'OPEN' });
  const inc = all.filter((d) => d.include_in_total !== 0);
  return {
    /** Phần tính vào Tổng tài sản (chỉ các khoản đang bật "Tính vào tổng tài sản"). */
    included_net: inc.reduce((s, d) => s + (d.debt_type === 'RECEIVABLE' ? d.remaining : -d.remaining), 0),
    receivable: all.filter((d) => d.debt_type === 'RECEIVABLE').reduce((s, d) => s + d.remaining, 0),
    payable: all.filter((d) => d.debt_type === 'PAYABLE').reduce((s, d) => s + d.remaining, 0),
    overdue: all.filter((d) => d.is_overdue).length,
  };
}

export function getDebt(ctx: Ctx, id: number) {
  const d = listDebts(ctx).find((x) => x.id === id);
  if (!d) throw notFound('Không tìm thấy khoản công nợ');
  const payments = ctx.db
    .prepare(
      `SELECT p.*, a.name AS account_name FROM debt_payments p LEFT JOIN accounts a ON a.id=p.account_id WHERE p.debt_id=? ORDER BY p.payment_date DESC, p.id DESC`,
    )
    .all(id);
  return { ...d, payments };
}

export function createDebt(ctx: Ctx, input: unknown, opts: { isDemo?: boolean } = {}) {
  const d = debtSchema.parse(input);
  if (d.due_date && d.due_date < d.start_date) throw badRequest('Hạn thanh toán phải sau ngày phát sinh');
  if (d.record_cash_flow && !d.account_id) throw badRequest('Chọn tài khoản để ghi nhận dòng tiền khi phát sinh khoản nợ');
  const now = nowISO();
  return ctx.db.transaction(() => {
    const r = ctx.db
      .prepare(
        `INSERT INTO debts (user_id,debt_type,person_name,principal_amount,start_date,due_date,note,status,account_id,is_demo,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,'OPEN',?,?,?,?)`,
      )
      .run(ctx.userId, d.debt_type, d.person_name, d.principal_amount, d.start_date, d.due_date ?? null, d.note ?? null, d.account_id ?? null, opts.isDemo ? 1 : 0, now, now);
    const id = Number(r.lastInsertRowid);
    if (d.record_cash_flow && d.account_id) {
      const type = d.debt_type === 'RECEIVABLE' ? 'DEBT_OUT' : 'DEBT_IN';
      validateTxBusiness(ctx, { transaction_type: type, transaction_date: d.start_date, account_id: d.account_id });
      const txId = insertTx(ctx, {
        transaction_type: type,
        transaction_date: d.start_date,
        amount: d.principal_amount,
        account_id: d.account_id,
        title: d.debt_type === 'RECEIVABLE' ? `Cho ${d.person_name} vay` : `Vay của ${d.person_name}`,
        counterparty: d.person_name,
        debt_id: id,
        is_demo: opts.isDemo,
      });
      ctx.db.prepare('UPDATE debts SET disbursement_transaction_id=? WHERE id=?').run(txId, id);
    }
    audit(ctx.db, ctx.userId, 'debt', id, 'create', undefined, d);
    return id;
  })();
}

const debtUpdateSchema = debtSchema
  .pick({ person_name: true, principal_amount: true, start_date: true, due_date: true, note: true })
  .extend({ debt_type: z.enum(['RECEIVABLE', 'PAYABLE']).optional(), record_cash_flow: z.boolean().optional(), account_id: zOptId });

const disbTitle = (type: string, person: string) => (type === 'RECEIVABLE' ? `Cho ${person} vay` : `Vay của ${person}`);
const payTitle = (type: string, person: string) => (type === 'RECEIVABLE' ? `Thu nợ từ ${person}` : `Trả nợ cho ${person}`);

/**
 * Sửa khoản công nợ, kể cả khi ghi nhầm:
 * - Đổi loại (đi vay <-> cho vay): đảo chiều mọi giao dịch dòng tiền liên kết (DEBT_IN <-> DEBT_OUT) để số dư đúng lại.
 * - Bật/tắt hoặc đổi tài khoản ghi nhận tiền lúc phát sinh: tạo, sửa hoặc xóa giao dịch giải ngân tương ứng.
 */
export function updateDebt(ctx: Ctx, id: number, input: unknown) {
  const before = getDebt(ctx, id);
  const d = debtUpdateSchema.parse(input);
  if (d.principal_amount < before.paid_amount) throw badRequest('Số tiền gốc không được nhỏ hơn số đã thanh toán');
  if (d.due_date && d.due_date < d.start_date) throw badRequest('Hạn thanh toán phải sau ngày phát sinh');
  const type = d.debt_type ?? before.debt_type;
  const record = d.record_cash_flow ?? !!before.disbursement_transaction_id;
  const accountId = record ? (d.record_cash_flow === undefined ? before.account_id : d.account_id) ?? null : null;
  if (record && !accountId) throw badRequest('Chọn tài khoản để ghi nhận dòng tiền khi phát sinh khoản nợ');
  const now = nowISO();
  ctx.db.transaction(() => {
    ctx.db
      .prepare('UPDATE debts SET debt_type=?, person_name=?, principal_amount=?, start_date=?, due_date=?, note=?, account_id=?, updated_at=? WHERE id=?')
      .run(type, d.person_name, d.principal_amount, d.start_date, d.due_date ?? null, d.note ?? null, record ? accountId : before.account_id, now, id);
    // Giao dịch giải ngân (tiền lúc phát sinh)
    const disbType = type === 'RECEIVABLE' ? 'DEBT_OUT' : 'DEBT_IN';
    let disbId: number | null = before.disbursement_transaction_id ?? null;
    if (disbId && !record) {
      ctx.db.prepare('UPDATE transactions SET deleted_at=?, updated_at=? WHERE id=?').run(now, now, disbId);
      disbId = null;
    } else if (record && accountId) {
      validateTxBusiness(ctx, { transaction_type: disbType, transaction_date: d.start_date, account_id: accountId }, { allowInactive: true });
      if (disbId) {
        ctx.db
          .prepare('UPDATE transactions SET transaction_type=?, amount=?, transaction_date=?, account_id=?, title=?, counterparty=?, updated_at=? WHERE id=?')
          .run(disbType, d.principal_amount, d.start_date, accountId, disbTitle(type, d.person_name), d.person_name, now, disbId);
      } else {
        disbId = insertTx(ctx, { transaction_type: disbType, transaction_date: d.start_date, amount: d.principal_amount, account_id: accountId, title: disbTitle(type, d.person_name), counterparty: d.person_name, debt_id: id });
      }
    }
    ctx.db.prepare('UPDATE debts SET disbursement_transaction_id=? WHERE id=?').run(disbId, id);
    // Đổi loại: đảo chiều các lần thanh toán đã ghi qua tài khoản
    if (type !== before.debt_type) {
      const payType = type === 'RECEIVABLE' ? 'DEBT_IN' : 'DEBT_OUT';
      ctx.db
        .prepare(`UPDATE transactions SET transaction_type=?, title=?, updated_at=? WHERE id IN (SELECT transaction_id FROM debt_payments WHERE debt_id=? AND transaction_id IS NOT NULL)`)
        .run(payType, payTitle(type, d.person_name), now, id);
    }
    refreshDebtStatus(ctx, id);
    audit(ctx.db, ctx.userId, 'debt', id, 'update', before, d);
  })();
}

export function addPayment(ctx: Ctx, debtId: number, input: unknown, opts: { isDemo?: boolean } = {}) {
  const debt = getDebt(ctx, debtId);
  if (debt.status === 'CANCELLED') throw badRequest('Khoản công nợ đã hủy');
  const d = paymentSchema.parse(input);
  if (d.amount > debt.remaining) throw badRequest(`Số tiền thanh toán vượt số còn lại (${debt.remaining.toLocaleString('vi-VN')} ₫)`);
  return ctx.db.transaction(() => {
    let txId: number | null = null;
    if (d.account_id) {
      const type = debt.debt_type === 'RECEIVABLE' ? 'DEBT_IN' : 'DEBT_OUT';
      validateTxBusiness(ctx, { transaction_type: type, transaction_date: d.payment_date, account_id: d.account_id });
      txId = insertTx(ctx, {
        transaction_type: type,
        transaction_date: d.payment_date,
        amount: d.amount,
        account_id: d.account_id,
        title: debt.debt_type === 'RECEIVABLE' ? `Thu nợ từ ${debt.person_name}` : `Trả nợ cho ${debt.person_name}`,
        counterparty: debt.person_name,
        note: d.note ?? null,
        debt_id: debtId,
        is_demo: opts.isDemo,
      });
    }
    const r = ctx.db
      .prepare('INSERT INTO debt_payments (user_id, debt_id, amount, payment_date, account_id, transaction_id, note, created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(ctx.userId, debtId, d.amount, d.payment_date, d.account_id ?? null, txId, d.note ?? null, nowISO());
    refreshDebtStatus(ctx, debtId);
    audit(ctx.db, ctx.userId, 'debt_payment', Number(r.lastInsertRowid), 'create', undefined, { debtId, ...d, txId });
    return Number(r.lastInsertRowid);
  })();
}

export function deletePayment(ctx: Ctx, debtId: number, paymentId: number) {
  const p = ctx.db.prepare('SELECT * FROM debt_payments WHERE id=? AND debt_id=? AND user_id=?').get(paymentId, debtId, ctx.userId) as
    | { transaction_id: number | null }
    | undefined;
  if (!p) throw notFound('Không tìm thấy lần thanh toán');
  ctx.db.transaction(() => {
    if (p.transaction_id) ctx.db.prepare('UPDATE transactions SET deleted_at=?, updated_at=? WHERE id=?').run(nowISO(), nowISO(), p.transaction_id);
    ctx.db.prepare('DELETE FROM debt_payments WHERE id=?').run(paymentId);
    refreshDebtStatus(ctx, debtId);
    audit(ctx.db, ctx.userId, 'debt_payment', paymentId, 'delete', p);
  })();
}

/** Bật/tắt tính khoản công nợ vào Tổng tài sản (phải thu cộng, phải trả trừ). */
export function setDebtInclude(ctx: Ctx, id: number, include: unknown) {
  getDebt(ctx, id);
  ctx.db.prepare('UPDATE debts SET include_in_total=?, updated_at=? WHERE id=?').run(include ? 1 : 0, nowISO(), id);
  audit(ctx.db, ctx.userId, 'debt', id, 'include', undefined, { include: !!include });
}

export function setDebtStatus(ctx: Ctx, id: number, status: 'OPEN' | 'CANCELLED') {
  getDebt(ctx, id);
  ctx.db.prepare('UPDATE debts SET status=?, updated_at=? WHERE id=?').run(status, nowISO(), id);
  if (status === 'OPEN') refreshDebtStatus(ctx, id);
  audit(ctx.db, ctx.userId, 'debt', id, 'status', undefined, { status });
}

/** Xóa khoản nợ: xóa mềm mọi giao dịch dòng tiền liên kết để số dư hoàn nguyên. */
export function deleteDebt(ctx: Ctx, id: number) {
  const d = getDebt(ctx, id);
  ctx.db.transaction(() => {
    ctx.db.prepare('UPDATE transactions SET deleted_at=?, updated_at=? WHERE debt_id=? AND deleted_at IS NULL').run(nowISO(), nowISO(), id);
    ctx.db.prepare('UPDATE transactions SET debt_id=NULL WHERE debt_id=?').run(id);
    ctx.db.prepare('DELETE FROM debt_payments WHERE debt_id=?').run(id);
    ctx.db.prepare('DELETE FROM debts WHERE id=?').run(id);
    audit(ctx.db, ctx.userId, 'debt', id, 'delete', d);
  })();
}
