import { z } from 'zod';
import type { Ctx } from '../context.js';
import { audit } from '../lib/audit.js';
import { diffDays, nowISO, todayVN } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/errors.js';
import { percent } from '../lib/money.js';
import { insertTx, syncGoalAmount, validateTxBusiness } from './transactions.js';
import { zAmount, zDate, zOptId } from './validation.js';

/**
 * QUY ƯỚC NGHIỆP VỤ TIẾT KIỆM (E6):
 * - Đóng góp/rút là PHÂN BỔ nội bộ cho mục tiêu, KHÔNG phải khoản chi và KHÔNG làm giảm tổng tài sản.
 * - Nếu mục tiêu có "tài khoản tiết kiệm liên kết" và người dùng chọn "tài khoản nguồn" khác tài khoản đó,
 *   hệ thống tạo 1 giao dịch CHUYỂN TIỀN (TRANSFER) từ nguồn sang tài khoản liên kết (rút thì ngược lại).
 *   Chuyển tiền nội bộ không phải thu/chi, tổng tài sản giữ nguyên.
 * - Không bao giờ vừa tạo khoản chi vừa trừ số dư cho cùng một khoản tiền.
 */
export const goalSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên mục tiêu').max(100),
  target_amount: zAmount,
  start_date: zDate,
  target_date: zDate.nullish(),
  icon: z.string().max(40).default('piggy-bank'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#C9A96E'),
  image_url: z.string().max(500).nullish(),
  account_id: zOptId,
  note: z.string().max(1000).nullish(),
  status: z.enum(['ACTIVE', 'PAUSED', 'COMPLETED']).default('ACTIVE'),
});

export const contributionSchema = z.object({
  kind: z.enum(['DEPOSIT', 'WITHDRAW']),
  amount: zAmount,
  contribution_date: zDate,
  from_account_id: zOptId, // tài khoản nguồn (đóng góp) hoặc tài khoản nhận (rút)
  note: z.string().max(500).nullish(),
});

export function listGoals(ctx: Ctx) {
  const today = todayVN();
  const rows = ctx.db
    .prepare(
      `SELECT g.*, a.name AS account_name FROM savings_goals g LEFT JOIN accounts a ON a.id=g.account_id
       WHERE g.user_id=? ORDER BY CASE g.status WHEN 'ACTIVE' THEN 0 WHEN 'PAUSED' THEN 1 ELSE 2 END, g.target_date IS NULL, g.target_date, g.id`,
    )
    .all(ctx.userId) as any[];
  return rows.map((g) => {
    const remaining = Math.max(g.target_amount - g.current_amount, 0);
    const daysLeft = g.target_date ? diffDays(today, g.target_date) : null;
    const monthsLeft = daysLeft !== null && daysLeft > 0 ? Math.max(Math.ceil(daysLeft / 30.4375), 1) : null;
    return {
      ...g,
      progress: percent(g.current_amount, g.target_amount),
      remaining,
      days_left: daysLeft,
      monthly_needed: monthsLeft && remaining > 0 ? Math.ceil(remaining / monthsLeft) : null,
    };
  });
}

export function getGoal(ctx: Ctx, id: number) {
  const g = listGoals(ctx).find((x) => x.id === id);
  if (!g) throw notFound('Không tìm thấy mục tiêu');
  const contributions = ctx.db
    .prepare(
      `SELECT s.*, a.name AS account_name FROM savings_contributions s LEFT JOIN accounts a ON a.id=s.account_id
       WHERE s.goal_id=? ORDER BY s.contribution_date DESC, s.id DESC`,
    )
    .all(id);
  return { ...g, contributions };
}

function checkGoalAccount(ctx: Ctx, accountId: number | null | undefined) {
  if (!accountId) return;
  const a = ctx.db.prepare('SELECT id FROM accounts WHERE id=? AND user_id=?').get(accountId, ctx.userId);
  if (!a) throw badRequest('Tài khoản liên kết không tồn tại');
}

export function createGoal(ctx: Ctx, input: unknown, opts: { isDemo?: boolean } = {}) {
  const d = goalSchema.parse(input);
  checkGoalAccount(ctx, d.account_id);
  if (d.target_date && d.target_date < d.start_date) throw badRequest('Ngày mục tiêu phải sau ngày bắt đầu');
  const now = nowISO();
  const r = ctx.db
    .prepare(
      `INSERT INTO savings_goals (user_id,name,target_amount,current_amount,start_date,target_date,icon,color,image_url,account_id,note,status,is_demo,created_at,updated_at)
       VALUES (?,?,?,0,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(ctx.userId, d.name, d.target_amount, d.start_date, d.target_date ?? null, d.icon, d.color, d.image_url ?? null, d.account_id ?? null, d.note ?? null, d.status, opts.isDemo ? 1 : 0, now, now);
  const id = Number(r.lastInsertRowid);
  audit(ctx.db, ctx.userId, 'savings_goal', id, 'create', undefined, d);
  return id;
}

export function updateGoal(ctx: Ctx, id: number, input: unknown) {
  const before = getGoal(ctx, id);
  const d = goalSchema.parse(input);
  checkGoalAccount(ctx, d.account_id);
  if (d.target_date && d.target_date < d.start_date) throw badRequest('Ngày mục tiêu phải sau ngày bắt đầu');
  ctx.db
    .prepare(
      `UPDATE savings_goals SET name=?,target_amount=?,start_date=?,target_date=?,icon=?,color=?,image_url=?,account_id=?,note=?,status=?,updated_at=? WHERE id=?`,
    )
    .run(d.name, d.target_amount, d.start_date, d.target_date ?? null, d.icon, d.color, d.image_url ?? null, d.account_id ?? null, d.note ?? null, d.status, nowISO(), id);
  audit(ctx.db, ctx.userId, 'savings_goal', id, 'update', before, d);
}

/** Bật/tắt tính mục tiêu vào Tổng tài sản. Mục tiêu có tài khoản liên kết thì tiền đã nằm trong số dư tài khoản, không tính thêm. */
export function setGoalInclude(ctx: Ctx, id: number, include: unknown) {
  const g = getGoal(ctx, id);
  if (include && g.account_id) throw badRequest('Tiền của mục tiêu này đã nằm trong tài khoản liên kết nên đã được tính vào Tổng tài sản');
  ctx.db.prepare('UPDATE savings_goals SET include_in_total=?, updated_at=? WHERE id=?').run(include ? 1 : 0, nowISO(), id);
  audit(ctx.db, ctx.userId, 'savings_goal', id, 'include', undefined, { include: !!include });
}

export function setGoalStatus(ctx: Ctx, id: number, status: 'ACTIVE' | 'PAUSED' | 'COMPLETED') {
  getGoal(ctx, id);
  ctx.db.prepare('UPDATE savings_goals SET status=?, updated_at=? WHERE id=?').run(status, nowISO(), id);
  audit(ctx.db, ctx.userId, 'savings_goal', id, 'status', undefined, { status });
}

export function addContribution(ctx: Ctx, goalId: number, input: unknown, opts: { isDemo?: boolean } = {}) {
  const goal = getGoal(ctx, goalId);
  const d = contributionSchema.parse(input);
  if (goal.status === 'COMPLETED' && d.kind === 'DEPOSIT') throw badRequest('Mục tiêu đã hoàn thành. Hãy mở lại mục tiêu nếu muốn đóng góp thêm.');
  if (d.kind === 'WITHDRAW' && d.amount > goal.current_amount) throw badRequest('Số tiền rút lớn hơn số đã tích lũy cho mục tiêu');
  return ctx.db.transaction(() => {
    let txId: number | null = null;
    const linked = goal.account_id as number | null;
    if (linked && d.from_account_id && d.from_account_id !== linked) {
      const src = d.kind === 'DEPOSIT' ? d.from_account_id : linked;
      const dst = d.kind === 'DEPOSIT' ? linked : d.from_account_id;
      const tx = { transaction_type: 'TRANSFER' as const, transaction_date: d.contribution_date, amount: d.amount, account_id: src, transfer_to_account_id: dst };
      validateTxBusiness(ctx, tx);
      txId = insertTx(ctx, {
        ...tx,
        title: `${d.kind === 'DEPOSIT' ? 'Góp vào' : 'Rút từ'} mục tiêu: ${goal.name}`,
        note: d.note ?? null,
        savings_goal_id: goalId,
        is_demo: opts.isDemo,
      });
    }
    const r = ctx.db
      .prepare(
        `INSERT INTO savings_contributions (user_id, goal_id, kind, amount, contribution_date, account_id, transaction_id, note, created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      )
      .run(ctx.userId, goalId, d.kind, d.amount, d.contribution_date, d.from_account_id ?? linked ?? null, txId, d.note ?? null, nowISO());
    const current = syncGoalAmount(ctx, goalId);
    if (current >= goal.target_amount && goal.status === 'ACTIVE') {
      ctx.db.prepare(`UPDATE savings_goals SET status='COMPLETED' WHERE id=?`).run(goalId);
    } else if (current < goal.target_amount && goal.status === 'COMPLETED') {
      ctx.db.prepare(`UPDATE savings_goals SET status='ACTIVE' WHERE id=?`).run(goalId);
    }
    audit(ctx.db, ctx.userId, 'savings_contribution', Number(r.lastInsertRowid), 'create', undefined, { goalId, ...d, txId });
    return Number(r.lastInsertRowid);
  })();
}

export function deleteContribution(ctx: Ctx, goalId: number, contributionId: number) {
  const c = ctx.db.prepare('SELECT * FROM savings_contributions WHERE id=? AND goal_id=? AND user_id=?').get(contributionId, goalId, ctx.userId) as
    | { transaction_id: number | null; kind: string; amount: number }
    | undefined;
  if (!c) throw notFound('Không tìm thấy lần đóng góp');
  ctx.db.transaction(() => {
    if (c.transaction_id) ctx.db.prepare('UPDATE transactions SET deleted_at=?, updated_at=? WHERE id=?').run(nowISO(), nowISO(), c.transaction_id);
    ctx.db.prepare('DELETE FROM savings_contributions WHERE id=?').run(contributionId);
    const current = syncGoalAmount(ctx, goalId);
    if (current < 0) throw badRequest('Không thể xóa: số tích lũy của mục tiêu sẽ bị âm');
    audit(ctx.db, ctx.userId, 'savings_contribution', contributionId, 'delete', c);
  })();
}

export function deleteGoal(ctx: Ctx, id: number) {
  const g = getGoal(ctx, id);
  ctx.db.transaction(() => {
    ctx.db
      .prepare(`UPDATE transactions SET deleted_at=?, updated_at=? WHERE savings_goal_id=? AND deleted_at IS NULL`)
      .run(nowISO(), nowISO(), id);
    ctx.db.prepare('UPDATE transactions SET savings_goal_id=NULL WHERE savings_goal_id=?').run(id);
    ctx.db.prepare('DELETE FROM savings_contributions WHERE goal_id=?').run(id);
    ctx.db.prepare('DELETE FROM savings_goals WHERE id=?').run(id);
    audit(ctx.db, ctx.userId, 'savings_goal', id, 'delete', g);
  })();
}
