import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { formatDateVN, nowISO } from '../lib/dates.js';
import { AppError, badRequest, notFound } from '../lib/errors.js';
import { categoryWithChildren } from './categories.js';
import { VALID } from './ledger.js';
import { zAmount, zDate, zOptId } from './validation.js';

export const TX_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER', 'DEBT_IN', 'DEBT_OUT'] as const;
export type TxType = (typeof TX_TYPES)[number];

export const txInputSchema = z.object({
  transaction_type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
  transaction_date: zDate,
  transaction_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullish(),
  amount: zAmount,
  account_id: z.number().int().positive({ message: 'Chọn tài khoản' }),
  category_id: zOptId,
  transfer_to_account_id: zOptId,
  title: z.string().trim().max(200).default(''),
  note: z.string().max(2000).nullish(),
  counterparty: z.string().trim().max(120).nullish(),
  attachment_ids: z.array(z.number().int().positive()).max(10).default([]),
});
export type TxInput = z.infer<typeof txInputSchema>;

export interface TxRow {
  id: number;
  transaction_type: TxType;
  transaction_date: string;
  transaction_time: string | null;
  amount: number;
  account_id: number;
  account_name: string;
  account_color: string;
  category_id: number | null;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  transfer_to_account_id: number | null;
  transfer_to_account_name: string | null;
  title: string;
  note: string | null;
  counterparty: string | null;
  attachment_id: number | null;
  attachment_count: number;
  debt_id: number | null;
  savings_goal_id: number | null;
  recurring_id: number | null;
  status: string;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

const SELECT_TX = `SELECT t.*, a.name AS account_name, a.color AS account_color,
  c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
  ta.name AS transfer_to_account_name,
  (SELECT COUNT(*) FROM attachments at WHERE at.transaction_id = t.id) AS attachment_count
  FROM transactions t
  JOIN accounts a ON a.id = t.account_id
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN accounts ta ON ta.id = t.transfer_to_account_id`;

export interface TxFilters {
  type?: string; // INCOME | EXPENSE | TRANSFER | DEBT
  from?: string;
  to?: string;
  account_id?: number;
  category_id?: number;
  q?: string;
  sort?: 'date' | 'amount' | 'title' | 'created';
  order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
  debt_id?: number;
  savings_goal_id?: number;
  min_amount?: number;
  max_amount?: number;
  has_attachment?: boolean;
}

export function buildTxWhere(ctx: Ctx, f: TxFilters) {
  const where: string[] = ['t.user_id = :uid', VALID];
  const params: Record<string, unknown> = { uid: ctx.userId };
  if (f.type) {
    if (f.type === 'DEBT') where.push(`t.transaction_type IN ('DEBT_IN','DEBT_OUT')`);
    else {
      where.push('t.transaction_type = :type');
      params.type = f.type;
    }
  }
  if (f.from) {
    where.push('t.transaction_date >= :from');
    params.from = f.from;
  }
  if (f.to) {
    where.push('t.transaction_date <= :to');
    params.to = f.to;
  }
  if (f.account_id) {
    where.push('(t.account_id = :acc OR t.transfer_to_account_id = :acc)');
    params.acc = f.account_id;
  }
  if (f.category_id) {
    const ids = categoryWithChildren(ctx, f.category_id);
    where.push(`t.category_id IN (${ids.map((_, i) => `:cat${i}`).join(',') || 'NULL'})`);
    ids.forEach((id, i) => (params[`cat${i}`] = id));
  }
  if (f.debt_id) {
    where.push('t.debt_id = :debt');
    params.debt = f.debt_id;
  }
  if (f.savings_goal_id) {
    where.push('t.savings_goal_id = :goal');
    params.goal = f.savings_goal_id;
  }
  if (f.min_amount) {
    where.push('t.amount >= :minAmt');
    params.minAmt = f.min_amount;
  }
  if (f.max_amount) {
    where.push('t.amount <= :maxAmt');
    params.maxAmt = f.max_amount;
  }
  if (f.has_attachment) where.push('EXISTS (SELECT 1 FROM attachments at WHERE at.transaction_id = t.id)');
  if (f.q?.trim()) {
    where.push(`(t.title LIKE :q OR t.note LIKE :q OR t.counterparty LIKE :q OR c.name LIKE :q OR a.name LIKE :q)`);
    params.q = `%${f.q.trim()}%`;
  }
  return { where: where.join(' AND '), params };
}

export function listTransactions(ctx: Ctx, f: TxFilters) {
  const { where, params } = buildTxWhere(ctx, f);
  const sortCol = { date: 't.transaction_date', amount: 't.amount', title: 't.title', created: 't.created_at' }[f.sort ?? 'date'];
  const order = f.order === 'asc' ? 'ASC' : 'DESC';
  const pageSize = Math.min(Math.max(f.page_size ?? 20, 1), 500);
  const page = Math.max(f.page ?? 1, 1);
  const base = `FROM transactions t JOIN accounts a ON a.id=t.account_id LEFT JOIN categories c ON c.id=t.category_id WHERE ${where}`;
  const agg = ctx.db
    .prepare(
      `SELECT COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN t.transaction_type='INCOME' THEN t.amount END),0) AS income,
        COALESCE(SUM(CASE WHEN t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense,
        COALESCE(SUM(CASE WHEN t.transaction_type='TRANSFER' THEN t.amount END),0) AS transfer ${base}`,
    )
    .get(params) as { total: number; income: number; expense: number; transfer: number };
  const items = ctx.db
    .prepare(
      `${SELECT_TX} WHERE ${where.replace(/\bc\.name\b/g, 'c.name')}
       ORDER BY ${sortCol} ${order}, COALESCE(t.transaction_time,'') ${order}, t.id ${order} LIMIT :limit OFFSET :offset`,
    )
    .all({ ...params, limit: pageSize, offset: (page - 1) * pageSize }) as TxRow[];
  return { items, total: agg.total, page, page_size: pageSize, sums: { income: agg.income, expense: agg.expense, transfer: agg.transfer } };
}

export function getTransaction(ctx: Ctx, id: number) {
  const tx = ctx.db.prepare(`${SELECT_TX} WHERE t.id = ? AND t.user_id = ? AND t.deleted_at IS NULL`).get(id, ctx.userId) as TxRow | undefined;
  if (!tx) throw notFound('Không tìm thấy giao dịch');
  const attachments = ctx.db
    .prepare('SELECT id, file_name, mime_type, file_size, created_at FROM attachments WHERE transaction_id=? ORDER BY id')
    .all(id);
  return { ...tx, attachments };
}

function getActiveAccount(ctx: Ctx, id: number, label: string) {
  const a = ctx.db.prepare('SELECT id, name, opening_date, is_active FROM accounts WHERE id=? AND user_id=?').get(id, ctx.userId) as
    | { id: number; name: string; opening_date: string; is_active: number }
    | undefined;
  if (!a) throw badRequest(`${label} không tồn tại`);
  return a;
}

/** Kiểm tra nghiệp vụ trước khi ghi (dùng chung cho thêm/sửa/import/định kỳ/công nợ). */
export function validateTxBusiness(
  ctx: Ctx,
  d: { transaction_type: TxType; transaction_date: string; account_id: number; category_id?: number | null; transfer_to_account_id?: number | null },
  opts: { allowInactive?: boolean } = {},
) {
  const acc = getActiveAccount(ctx, d.account_id, 'Tài khoản');
  if (!acc.is_active && !opts.allowInactive) throw badRequest(`Tài khoản "${acc.name}" đang ngừng sử dụng`);
  if (d.transaction_date < acc.opening_date) {
    throw badRequest(`Ngày giao dịch trước ngày bắt đầu theo dõi tài khoản "${acc.name}" (${formatDateVN(acc.opening_date)})`);
  }
  if (d.transaction_type === 'TRANSFER') {
    if (!d.transfer_to_account_id) throw badRequest('Chọn tài khoản nhận tiền');
    if (d.transfer_to_account_id === d.account_id) throw badRequest('Tài khoản nguồn và tài khoản nhận phải khác nhau');
    const to = getActiveAccount(ctx, d.transfer_to_account_id, 'Tài khoản nhận');
    if (!to.is_active && !opts.allowInactive) throw badRequest(`Tài khoản "${to.name}" đang ngừng sử dụng`);
    if (d.transaction_date < to.opening_date) {
      throw badRequest(`Ngày giao dịch trước ngày bắt đầu theo dõi tài khoản "${to.name}" (${formatDateVN(to.opening_date)})`);
    }
    if (d.category_id) throw badRequest('Chuyển tiền nội bộ không có danh mục thu/chi');
  } else if (d.transaction_type === 'INCOME' || d.transaction_type === 'EXPENSE') {
    if (!d.category_id) throw badRequest('Chọn danh mục');
    const c = ctx.db.prepare('SELECT type, is_archived, name FROM categories WHERE id=? AND user_id=?').get(d.category_id, ctx.userId) as
      | { type: string; is_archived: number; name: string }
      | undefined;
    if (!c) throw badRequest('Danh mục không tồn tại');
    if (c.type !== d.transaction_type) throw badRequest(`Danh mục "${c.name}" không thuộc loại ${d.transaction_type === 'INCOME' ? 'thu' : 'chi'}`);
  }
}

interface InsertTx {
  transaction_type: TxType;
  transaction_date: string;
  transaction_time?: string | null;
  amount: number;
  account_id: number;
  category_id?: number | null;
  transfer_to_account_id?: number | null;
  title?: string;
  note?: string | null;
  counterparty?: string | null;
  debt_id?: number | null;
  savings_goal_id?: number | null;
  recurring_id?: number | null;
  import_batch_id?: string | null;
  is_demo?: boolean;
}

/** Ghi giao dịch thô (đã kiểm tra). Phải được gọi trong db.transaction của lớp trên nếu cần tính nhất quán. */
export function insertTx(ctx: Ctx, d: InsertTx): number {
  const now = nowISO();
  const r = ctx.db
    .prepare(
      `INSERT INTO transactions (user_id, transaction_type, transaction_date, transaction_time, amount, account_id, category_id,
        transfer_to_account_id, title, note, counterparty, debt_id, savings_goal_id, recurring_id, import_batch_id, is_demo, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      ctx.userId,
      d.transaction_type,
      d.transaction_date,
      d.transaction_time ?? null,
      d.amount,
      d.account_id,
      d.transaction_type === 'TRANSFER' ? null : (d.category_id ?? null),
      d.transaction_type === 'TRANSFER' ? d.transfer_to_account_id : null,
      d.title ?? '',
      d.note ?? null,
      d.counterparty ?? null,
      d.debt_id ?? null,
      d.savings_goal_id ?? null,
      d.recurring_id ?? null,
      d.import_batch_id ?? null,
      d.is_demo ? 1 : 0,
      now,
      now,
    );
  return Number(r.lastInsertRowid);
}

function linkAttachments(ctx: Ctx, txId: number, ids: number[]) {
  const current = ctx.db.prepare('SELECT id, storage_path FROM attachments WHERE transaction_id=?').all(txId) as { id: number; storage_path: string }[];
  for (const a of current) {
    if (!ids.includes(a.id)) {
      ctx.db.prepare('DELETE FROM attachments WHERE id=?').run(a.id);
      removeFile(ctx, a.storage_path);
    }
  }
  for (const id of ids) {
    const a = ctx.db.prepare('SELECT id, transaction_id FROM attachments WHERE id=? AND user_id=?').get(id, ctx.userId) as
      | { id: number; transaction_id: number | null }
      | undefined;
    if (!a) throw badRequest('Ảnh/tệp đính kèm không tồn tại');
    if (a.transaction_id && a.transaction_id !== txId) throw badRequest('Tệp đính kèm đã thuộc giao dịch khác');
    ctx.db.prepare('UPDATE attachments SET transaction_id=? WHERE id=?').run(txId, id);
  }
  ctx.db.prepare('UPDATE transactions SET attachment_id=? WHERE id=?').run(ids[0] ?? null, txId);
}

export function removeFile(ctx: Ctx, storagePath: string) {
  ctx.files.remove(storagePath).catch(() => undefined);
}

export function createTransaction(ctx: Ctx, input: unknown) {
  const d = txInputSchema.parse(input);
  validateTxBusiness(ctx, d);
  const id = ctx.db.transaction(() => {
    const id = insertTx(ctx, d);
    linkAttachments(ctx, id, d.attachment_ids);
    audit(ctx.db, ctx.userId, 'transaction', id, 'create', undefined, d);
    return id;
  })();
  return getTransaction(ctx, id);
}

function assertEditable(tx: TxRow) {
  if (tx.debt_id) throw new AppError(409, 'Giao dịch gắn với khoản công nợ. Hãy chỉnh sửa tại màn hình Công nợ để không sai lệch số còn nợ.', 'LINKED_DEBT');
  if (tx.savings_goal_id) throw new AppError(409, 'Giao dịch gắn với mục tiêu tiết kiệm. Hãy chỉnh sửa tại màn hình Mục tiêu tiết kiệm.', 'LINKED_SAVINGS');
}

export function updateTransaction(ctx: Ctx, id: number, input: unknown) {
  const before = getTransaction(ctx, id);
  assertEditable(before);
  const d = txInputSchema.parse(input);
  validateTxBusiness(ctx, d, { allowInactive: true });
  ctx.db.transaction(() => {
    ctx.db
      .prepare(
        `UPDATE transactions SET transaction_type=?, transaction_date=?, transaction_time=?, amount=?, account_id=?, category_id=?,
          transfer_to_account_id=?, title=?, note=?, counterparty=?, updated_at=? WHERE id=? AND user_id=?`,
      )
      .run(
        d.transaction_type,
        d.transaction_date,
        d.transaction_time ?? null,
        d.amount,
        d.account_id,
        d.transaction_type === 'TRANSFER' ? null : (d.category_id ?? null),
        d.transaction_type === 'TRANSFER' ? d.transfer_to_account_id : null,
        d.title,
        d.note ?? null,
        d.counterparty ?? null,
        nowISO(),
        id,
        ctx.userId,
      );
    linkAttachments(ctx, id, d.attachment_ids);
    audit(ctx.db, ctx.userId, 'transaction', id, 'update', before, d);
  })();
  return getTransaction(ctx, id);
}

/** Xóa mềm. Nếu giao dịch là khoản thanh toán công nợ/đóng góp tiết kiệm thì xóa luôn bản ghi liên kết trong cùng transaction DB. */
export function deleteTransaction(ctx: Ctx, id: number) {
  const tx = getTransaction(ctx, id);
  const disb = ctx.db.prepare('SELECT id FROM debts WHERE disbursement_transaction_id=?').get(id);
  if (disb) throw new AppError(409, 'Đây là giao dịch giải ngân/nhận tiền khi tạo khoản công nợ. Hãy xóa khoản công nợ tại màn hình Công nợ.', 'LINKED_DEBT');
  ctx.db.transaction(() => {
    ctx.db.prepare('UPDATE transactions SET deleted_at=?, updated_at=? WHERE id=?').run(nowISO(), nowISO(), id);
    if (tx.debt_id) {
      ctx.db.prepare('DELETE FROM debt_payments WHERE transaction_id=?').run(id);
      refreshDebtStatus(ctx, tx.debt_id);
    }
    if (tx.savings_goal_id) {
      ctx.db.prepare('DELETE FROM savings_contributions WHERE transaction_id=?').run(id);
      syncGoalAmount(ctx, tx.savings_goal_id);
    }
    audit(ctx.db, ctx.userId, 'transaction', id, 'delete', tx);
  })();
}

export function bulkDeleteTransactions(ctx: Ctx, ids: number[]) {
  let deleted = 0;
  const skipped: { id: number; reason: string }[] = [];
  ctx.db.transaction(() => {
    for (const id of ids) {
      try {
        deleteTransaction(ctx, id);
        deleted++;
      } catch (e) {
        skipped.push({ id, reason: (e as Error).message });
      }
    }
  })();
  return { deleted, skipped };
}

// Các hàm đồng bộ dùng chung với công nợ & tiết kiệm (đặt ở đây để tránh vòng import)
export function refreshDebtStatus(ctx: Ctx, debtId: number) {
  const d = ctx.db.prepare('SELECT principal_amount, status FROM debts WHERE id=?').get(debtId) as { principal_amount: number; status: string } | undefined;
  if (!d || d.status === 'CANCELLED') return;
  const paid = (ctx.db.prepare('SELECT COALESCE(SUM(amount),0) s FROM debt_payments WHERE debt_id=?').get(debtId) as { s: number }).s;
  const status = paid >= d.principal_amount ? 'PAID' : 'OPEN';
  ctx.db.prepare('UPDATE debts SET status=?, updated_at=? WHERE id=?').run(status, nowISO(), debtId);
}

export function syncGoalAmount(ctx: Ctx, goalId: number) {
  const r = ctx.db
    .prepare(`SELECT COALESCE(SUM(CASE WHEN kind='DEPOSIT' THEN amount ELSE -amount END),0) s FROM savings_contributions WHERE goal_id=?`)
    .get(goalId) as { s: number };
  ctx.db.prepare('UPDATE savings_goals SET current_amount=?, updated_at=? WHERE id=?').run(r.s, nowISO(), goalId);
  return r.s;
}
