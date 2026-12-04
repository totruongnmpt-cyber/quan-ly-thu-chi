import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { nowISO } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên danh mục').max(60),
  type: z.enum(['INCOME', 'EXPENSE']),
  parent_id: z.number().int().positive().nullish(),
  icon: z.string().max(40).default('circle'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#795548'),
  is_archived: z.boolean().default(false),
});

export interface CategoryRow {
  id: number;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  parent_id: number | null;
  icon: string;
  color: string;
  is_archived: number;
  usage_count: number;
}

export function listCategories(ctx: Ctx, opts: { includeArchived?: boolean } = {}): CategoryRow[] {
  return ctx.db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM transactions t WHERE t.category_id=c.id AND t.deleted_at IS NULL) AS usage_count
       FROM categories c WHERE c.user_id=? ${opts.includeArchived ? '' : 'AND c.is_archived=0'}
       ORDER BY c.type, COALESCE(c.parent_id, c.id), c.parent_id IS NOT NULL, c.sort_order, c.id`,
    )
    .all(ctx.userId) as CategoryRow[];
}

export function getCategory(ctx: Ctx, id: number): CategoryRow {
  const r = ctx.db.prepare('SELECT c.*, 0 AS usage_count FROM categories c WHERE id=? AND user_id=?').get(id, ctx.userId) as
    | CategoryRow
    | undefined;
  if (!r) throw notFound('Không tìm thấy danh mục');
  return r;
}

/** id danh mục và toàn bộ danh mục con (dùng cho lọc/ngân sách). */
export function categoryWithChildren(ctx: Ctx, id: number): number[] {
  const rows = ctx.db
    .prepare(
      `WITH RECURSIVE tree(id) AS (SELECT id FROM categories WHERE id=? AND user_id=?
        UNION ALL SELECT c.id FROM categories c JOIN tree ON c.parent_id = tree.id) SELECT id FROM tree`,
    )
    .all(id, ctx.userId) as { id: number }[];
  return rows.map((r) => r.id);
}

function checkParent(ctx: Ctx, parentId: number | null | undefined, type: string, selfId?: number) {
  if (!parentId) return;
  const p = getCategory(ctx, parentId);
  if (p.type !== type) throw badRequest('Danh mục cha phải cùng loại thu/chi');
  if (p.parent_id) throw badRequest('Chỉ hỗ trợ 2 cấp danh mục (cha - con)');
  if (selfId && parentId === selfId) throw badRequest('Danh mục không thể là cha của chính nó');
}

export function createCategory(ctx: Ctx, input: unknown) {
  const d = categorySchema.parse(input);
  checkParent(ctx, d.parent_id, d.type);
  const now = nowISO();
  const r = ctx.db
    .prepare(
      `INSERT INTO categories (user_id,name,type,parent_id,icon,color,is_archived,sort_order,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,(SELECT COALESCE(MAX(sort_order),0)+1 FROM categories WHERE user_id=?),?,?)`,
    )
    .run(ctx.userId, d.name, d.type, d.parent_id ?? null, d.icon, d.color, d.is_archived ? 1 : 0, ctx.userId, now, now);
  const id = Number(r.lastInsertRowid);
  audit(ctx.db, ctx.userId, 'category', id, 'create', undefined, d);
  return getCategory(ctx, id);
}

export function updateCategory(ctx: Ctx, id: number, input: unknown) {
  const before = getCategory(ctx, id);
  const d = categorySchema.parse(input);
  if (d.type !== before.type) {
    const used = ctx.db.prepare('SELECT COUNT(*) n FROM transactions WHERE category_id=?').get(id) as { n: number };
    if (used.n > 0) throw badRequest('Danh mục đã có giao dịch, không thể đổi loại thu/chi');
  }
  checkParent(ctx, d.parent_id, d.type, id);
  if (d.parent_id) {
    const kids = ctx.db.prepare('SELECT COUNT(*) n FROM categories WHERE parent_id=?').get(id) as { n: number };
    if (kids.n > 0) throw badRequest('Danh mục đang có danh mục con nên không thể trở thành danh mục con');
  }
  ctx.db
    .prepare('UPDATE categories SET name=?,type=?,parent_id=?,icon=?,color=?,is_archived=?,updated_at=? WHERE id=? AND user_id=?')
    .run(d.name, d.type, d.parent_id ?? null, d.icon, d.color, d.is_archived ? 1 : 0, nowISO(), id, ctx.userId);
  audit(ctx.db, ctx.userId, 'category', id, 'update', before, d);
  return getCategory(ctx, id);
}

/** Chỉ xóa cứng khi chưa được dùng; nếu đã dùng phải lưu trữ (ẩn). */
export function deleteCategory(ctx: Ctx, id: number) {
  const c = getCategory(ctx, id);
  const used = ctx.db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM transactions WHERE category_id=:id)
            + (SELECT COUNT(*) FROM budgets WHERE category_id=:id)
            + (SELECT COUNT(*) FROM recurring_transactions WHERE category_id=:id)
            + (SELECT COUNT(*) FROM categories WHERE parent_id=:id) AS n`,
    )
    .get({ id }) as { n: number };
  if (used.n > 0) throw conflict('Danh mục đã được sử dụng nên không thể xóa. Bạn có thể ẩn (lưu trữ) danh mục này.');
  ctx.db.prepare('DELETE FROM categories WHERE id=? AND user_id=?').run(id, ctx.userId);
  audit(ctx.db, ctx.userId, 'category', id, 'delete', c);
}
