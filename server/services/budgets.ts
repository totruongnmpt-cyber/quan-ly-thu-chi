import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { addMonths, monthRange, nowISO } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { MAX_AMOUNT, percent } from '../lib/money.js';
import { VALID } from './ledger.js';

export const budgetSchema = z.object({
  category_id: z.number().int().positive({ message: 'Chọn danh mục' }),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Tháng không hợp lệ (YYYY-MM)'),
  amount_limit: z.number().int('Hạn mức phải là số nguyên đồng').min(0, 'Hạn mức không âm').max(MAX_AMOUNT),
  note: z.string().max(500).nullish(),
});

export type BudgetLevel = 'OK' | 'WARNING' | 'DANGER' | 'OVER';

/** Cảnh báo theo ngưỡng 80% / 90% / 100% (G6, E5). Hạn mức 0: có chi là vượt. */
export function budgetLevel(spent: number, limit: number): { pct: number | null; level: BudgetLevel } {
  if (limit === 0) return { pct: null, level: spent > 0 ? 'OVER' : 'OK' };
  const pct = percent(spent, limit) as number;
  const level: BudgetLevel = spent >= limit ? 'OVER' : spent * 10 >= limit * 9 ? 'DANGER' : spent * 10 >= limit * 8 ? 'WARNING' : 'OK';
  return { pct, level };
}

export interface BudgetRow {
  id: number;
  category_id: number;
  category_name: string;
  category_icon: string;
  category_color: string;
  period_start: string;
  period_end: string;
  amount_limit: number;
  spent: number;
  remaining: number;
  pct: number | null;
  level: BudgetLevel;
  note: string | null;
}

/** Chi phí đã ghi nhận = tổng EXPENSE hợp lệ của danh mục + danh mục con trong kỳ. */
export function listBudgets(ctx: Ctx, month: string): BudgetRow[] {
  const { from } = monthRange(month + '-01');
  const rows = ctx.db
    .prepare(
      `SELECT b.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
        COALESCE((SELECT SUM(t.amount) FROM transactions t
          WHERE t.user_id=b.user_id AND ${VALID} AND t.transaction_type='EXPENSE'
            AND t.transaction_date BETWEEN b.period_start AND b.period_end
            AND (t.category_id = b.category_id OR t.category_id IN (SELECT id FROM categories WHERE parent_id=b.category_id))),0) AS spent
       FROM budgets b JOIN categories c ON c.id=b.category_id
       WHERE b.user_id=? AND b.period_start=? ORDER BY c.sort_order, c.id`,
    )
    .all(ctx.userId, from) as Omit<BudgetRow, 'remaining' | 'pct' | 'level'>[];
  return rows.map((r) => ({ ...r, remaining: r.amount_limit - r.spent, ...budgetLevel(r.spent, r.amount_limit) }));
}

export function budgetSummary(ctx: Ctx, month: string) {
  const items = listBudgets(ctx, month);
  const limit = items.reduce((s, b) => s + b.amount_limit, 0);
  const spent = items.reduce((s, b) => s + b.spent, 0);
  return { items, limit, spent, remaining: limit - spent, ...budgetLevel(spent, limit) };
}

function getBudget(ctx: Ctx, id: number) {
  const b = ctx.db.prepare('SELECT * FROM budgets WHERE id=? AND user_id=?').get(id, ctx.userId) as
    | { id: number; amount_limit: number; category_id: number; period_start: string }
    | undefined;
  if (!b) throw notFound('Không tìm thấy ngân sách');
  return b;
}

export function createBudget(ctx: Ctx, input: unknown, opts: { isDemo?: boolean } = {}) {
  const d = budgetSchema.parse(input);
  const cat = ctx.db.prepare('SELECT type, parent_id FROM categories WHERE id=? AND user_id=?').get(d.category_id, ctx.userId) as
    | { type: string; parent_id: number | null }
    | undefined;
  if (!cat) throw badRequest('Danh mục không tồn tại');
  if (cat.type !== 'EXPENSE') throw badRequest('Ngân sách chỉ áp dụng cho danh mục chi');
  const { from, to } = monthRange(d.month + '-01');
  const exists = ctx.db.prepare('SELECT id FROM budgets WHERE user_id=? AND category_id=? AND period_start=?').get(ctx.userId, d.category_id, from);
  if (exists) throw conflict('Danh mục này đã có ngân sách trong tháng. Hãy sửa hạn mức thay vì tạo mới.');
  const now = nowISO();
  const id = ctx.db.transaction(() => {
    const r = ctx.db
      .prepare(
        `INSERT INTO budgets (user_id, category_id, period_type, period_start, period_end, amount_limit, note, is_demo, created_at, updated_at)
         VALUES (?,?,'MONTH',?,?,?,?,?,?,?)`,
      )
      .run(ctx.userId, d.category_id, from, to, d.amount_limit, d.note ?? null, opts.isDemo ? 1 : 0, now, now);
    const id = Number(r.lastInsertRowid);
    ctx.db.prepare('INSERT INTO budget_history (budget_id, old_limit, new_limit, changed_at) VALUES (?,?,?,?)').run(id, null, d.amount_limit, now);
    audit(ctx.db, ctx.userId, 'budget', id, 'create', undefined, d);
    return id;
  })();
  return id;
}

export function updateBudget(ctx: Ctx, id: number, input: unknown) {
  const before = getBudget(ctx, id);
  const d = z.object({ amount_limit: budgetSchema.shape.amount_limit, note: budgetSchema.shape.note }).parse(input);
  const now = nowISO();
  ctx.db.transaction(() => {
    ctx.db.prepare('UPDATE budgets SET amount_limit=?, note=?, updated_at=? WHERE id=?').run(d.amount_limit, d.note ?? null, now, id);
    if (before.amount_limit !== d.amount_limit) {
      ctx.db.prepare('INSERT INTO budget_history (budget_id, old_limit, new_limit, changed_at) VALUES (?,?,?,?)').run(id, before.amount_limit, d.amount_limit, now);
    }
    audit(ctx.db, ctx.userId, 'budget', id, 'update', before, d);
  })();
}

export function budgetHistory(ctx: Ctx, id: number) {
  getBudget(ctx, id);
  return ctx.db.prepare('SELECT * FROM budget_history WHERE budget_id=? ORDER BY id DESC').all(id);
}

export function deleteBudget(ctx: Ctx, id: number) {
  const b = getBudget(ctx, id);
  ctx.db.prepare('DELETE FROM budgets WHERE id=?').run(id);
  audit(ctx.db, ctx.userId, 'budget', id, 'delete', b);
}

/** Sao chép ngân sách tháng trước sang tháng chỉ định; bỏ qua danh mục đã có. */
export function copyPreviousMonth(ctx: Ctx, month: string) {
  const prev = addMonths(month + '-01', -1).slice(0, 7);
  const prevItems = listBudgets(ctx, prev);
  if (!prevItems.length) throw badRequest('Tháng trước chưa có ngân sách để sao chép');
  let copied = 0;
  let skipped = 0;
  ctx.db.transaction(() => {
    for (const b of prevItems) {
      const { from } = monthRange(month + '-01');
      const exists = ctx.db.prepare('SELECT id FROM budgets WHERE user_id=? AND category_id=? AND period_start=?').get(ctx.userId, b.category_id, from);
      if (exists) {
        skipped++;
        continue;
      }
      createBudget(ctx, { category_id: b.category_id, month, amount_limit: b.amount_limit, note: b.note });
      copied++;
    }
  })();
  return { copied, skipped };
}
