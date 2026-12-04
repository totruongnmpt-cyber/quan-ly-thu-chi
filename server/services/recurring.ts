import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { addDays, nextOccurrence, nowISO, parts, todayVN, type Frequency } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/errors.js';
import { getTransaction, insertTx, validateTxBusiness } from './transactions.js';
import { zAmount, zDate, zOptId } from './validation.js';

/**
 * Giao dịch định kỳ (E8): KHÔNG tự động ghi thu/chi.
 * Khi đến kỳ (next_due_date <= hôm nay), khoản đó nằm trong danh sách "Chờ xác nhận" và có thông báo.
 * Người dùng bấm Xác nhận -> tạo giao dịch thật và lùi kỳ kế tiếp; Bỏ qua -> chỉ lùi kỳ.
 */
export const recurringSchema = z.object({
  title: z.string().trim().min(1, 'Nhập tên khoản định kỳ').max(120),
  transaction_type: z.enum(['INCOME', 'EXPENSE']),
  amount: zAmount,
  category_id: z.number().int().positive({ message: 'Chọn danh mục' }),
  account_id: z.number().int().positive({ message: 'Chọn tài khoản' }),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY']),
  next_due_date: zDate,
  end_date: zDate.nullish(),
  is_active: z.boolean().default(true),
  note: z.string().max(500).nullish(),
});

export const confirmSchema = z.object({
  amount: zAmount.optional(),
  transaction_date: zDate.optional(),
  account_id: zOptId,
  note: z.string().max(500).nullish(),
});

export function listRecurring(ctx: Ctx) {
  const today = todayVN();
  const rows = ctx.db
    .prepare(
      `SELECT r.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color, a.name AS account_name
       FROM recurring_transactions r LEFT JOIN categories c ON c.id=r.category_id JOIN accounts a ON a.id=r.account_id
       WHERE r.user_id=? ORDER BY r.is_active DESC, r.next_due_date, r.id`,
    )
    .all(ctx.userId) as any[];
  return rows.map((r) => ({ ...r, is_due: !!r.is_active && r.next_due_date <= today }));
}

/** Các khoản đến hạn hoặc sắp đến hạn trong `days` ngày tới. */
export function upcomingRecurring(ctx: Ctx, days = 7) {
  const limit = addDays(todayVN(), days);
  return listRecurring(ctx).filter((r) => r.is_active && r.next_due_date <= limit);
}

function getRecurring(ctx: Ctx, id: number) {
  const r = listRecurring(ctx).find((x) => x.id === id);
  if (!r) throw notFound('Không tìm thấy khoản định kỳ');
  return r;
}

export function createRecurring(ctx: Ctx, input: unknown, opts: { isDemo?: boolean } = {}) {
  const d = recurringSchema.parse(input);
  validateTxBusiness(ctx, { transaction_type: d.transaction_type, transaction_date: d.next_due_date, account_id: d.account_id, category_id: d.category_id });
  if (d.end_date && d.end_date < d.next_due_date) throw badRequest('Ngày kết thúc phải sau kỳ đầu tiên');
  const now = nowISO();
  const r = ctx.db
    .prepare(
      `INSERT INTO recurring_transactions (user_id,title,transaction_type,amount,category_id,account_id,frequency,anchor_day,next_due_date,end_date,is_active,note,is_demo,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(ctx.userId, d.title, d.transaction_type, d.amount, d.category_id, d.account_id, d.frequency, parts(d.next_due_date).d, d.next_due_date, d.end_date ?? null, d.is_active ? 1 : 0, d.note ?? null, opts.isDemo ? 1 : 0, now, now);
  const id = Number(r.lastInsertRowid);
  audit(ctx.db, ctx.userId, 'recurring', id, 'create', undefined, d);
  return id;
}

export function updateRecurring(ctx: Ctx, id: number, input: unknown) {
  const before = getRecurring(ctx, id);
  const d = recurringSchema.parse(input);
  validateTxBusiness(ctx, { transaction_type: d.transaction_type, transaction_date: d.next_due_date, account_id: d.account_id, category_id: d.category_id }, { allowInactive: true });
  ctx.db
    .prepare(
      `UPDATE recurring_transactions SET title=?,transaction_type=?,amount=?,category_id=?,account_id=?,frequency=?,anchor_day=?,next_due_date=?,end_date=?,is_active=?,note=?,updated_at=? WHERE id=?`,
    )
    .run(d.title, d.transaction_type, d.amount, d.category_id, d.account_id, d.frequency, parts(d.next_due_date).d, d.next_due_date, d.end_date ?? null, d.is_active ? 1 : 0, d.note ?? null, nowISO(), id);
  audit(ctx.db, ctx.userId, 'recurring', id, 'update', before, d);
}

export function deleteRecurring(ctx: Ctx, id: number) {
  const r = getRecurring(ctx, id);
  ctx.db.transaction(() => {
    ctx.db.prepare('UPDATE transactions SET recurring_id=NULL WHERE recurring_id=?').run(id);
    ctx.db.prepare('DELETE FROM recurring_transactions WHERE id=?').run(id);
    audit(ctx.db, ctx.userId, 'recurring', id, 'delete', r);
  })();
}

function advance(ctx: Ctx, r: { id: number; next_due_date: string; frequency: Frequency; anchor_day: number | null; end_date: string | null }) {
  const next = nextOccurrence(r.next_due_date, r.frequency, r.anchor_day);
  const active = r.end_date && next > r.end_date ? 0 : 1;
  ctx.db.prepare('UPDATE recurring_transactions SET next_due_date=?, is_active=?, updated_at=? WHERE id=?').run(next, active, nowISO(), r.id);
  return next;
}

/** Xác nhận kỳ hiện tại: tạo giao dịch thật (cho phép chỉnh số tiền/ngày/tài khoản) rồi lùi kỳ. */
export function confirmRecurring(ctx: Ctx, id: number, input: unknown) {
  const r = getRecurring(ctx, id);
  if (!r.is_active) throw badRequest('Khoản định kỳ đang tạm dừng');
  const d = confirmSchema.parse(input ?? {});
  const tx = {
    transaction_type: r.transaction_type,
    transaction_date: d.transaction_date ?? r.next_due_date,
    amount: d.amount ?? r.amount,
    account_id: d.account_id ?? r.account_id,
    category_id: r.category_id,
  };
  validateTxBusiness(ctx, tx);
  const txId = ctx.db.transaction(() => {
    const txId = insertTx(ctx, { ...tx, title: r.title, note: d.note ?? r.note, recurring_id: id });
    const next = advance(ctx, r);
    ctx.db.prepare(`UPDATE notifications SET is_read=1 WHERE user_id=? AND dedupe_key=?`).run(ctx.userId, `recurring:${id}:${r.next_due_date}`);
    audit(ctx.db, ctx.userId, 'recurring', id, 'confirm', { due: r.next_due_date }, { txId, next });
    return txId;
  })();
  return getTransaction(ctx, txId);
}

export function skipRecurring(ctx: Ctx, id: number) {
  const r = getRecurring(ctx, id);
  const next = ctx.db.transaction(() => {
    const next = advance(ctx, r);
    ctx.db.prepare(`UPDATE notifications SET is_read=1 WHERE user_id=? AND dedupe_key=?`).run(ctx.userId, `recurring:${id}:${r.next_due_date}`);
    audit(ctx.db, ctx.userId, 'recurring', id, 'skip', { due: r.next_due_date }, { next });
    return next;
  })();
  return { next_due_date: next };
}
