import type { Ctx } from '../context.js';
import { formatDateVN, nowISO, todayVN } from '../lib/dates.js';
import { formatVND } from '../lib/money.js';
import { listBudgets } from './budgets.js';
import { listDebts } from './debts.js';
import { listRecurring } from './recurring.js';

function push(ctx: Ctx, n: { title: string; message: string; type: string; link?: string; key: string }) {
  ctx.db
    .prepare(
      `INSERT INTO notifications (user_id, title, message, notification_type, link, dedupe_key, is_read, created_at)
       VALUES (?,?,?,?,?,?,0,?) ON CONFLICT(user_id, dedupe_key) DO NOTHING`,
    )
    .run(ctx.userId, n.title, n.message, n.type, n.link ?? null, n.key, nowISO());
}

/** Quét dữ liệu và tạo thông báo mới (không trùng lặp nhờ dedupe_key). */
export function refreshNotifications(ctx: Ctx) {
  const today = todayVN();
  const month = today.slice(0, 7);

  for (const r of listRecurring(ctx)) {
    if (r.is_active && r.next_due_date <= today) {
      push(ctx, {
        title: r.transaction_type === 'INCOME' ? 'Khoản thu định kỳ đến kỳ' : 'Khoản chi định kỳ đến hạn',
        message: `${r.title}: ${formatVND(r.amount)} (kỳ ${formatDateVN(r.next_due_date)}). Hãy xác nhận khi đã phát sinh.`,
        type: 'RECURRING',
        link: '/recurring',
        key: `recurring:${r.id}:${r.next_due_date}`,
      });
    }
  }

  for (const d of listDebts(ctx, { status: 'OPEN' })) {
    if (d.due_date && d.days_to_due !== null && d.days_to_due <= 3) {
      const who = d.debt_type === 'RECEIVABLE' ? `${d.person_name} nợ bạn` : `Bạn nợ ${d.person_name}`;
      push(ctx, {
        title: d.days_to_due < 0 ? 'Khoản công nợ đã quá hạn' : 'Khoản công nợ sắp đến hạn',
        message: `${who} ${formatVND(d.remaining)}, hạn ${formatDateVN(d.due_date)}.`,
        type: 'DEBT',
        link: '/debts',
        key: `debt:${d.id}:${d.due_date}:${d.days_to_due < 0 ? 'overdue' : 'soon'}`,
      });
    }
  }

  for (const b of listBudgets(ctx, month)) {
    const thresholds: [string, string][] = [];
    if (b.level === 'OVER') thresholds.push(['100', 'đã vượt hạn mức']);
    else if (b.level === 'DANGER') thresholds.push(['90', 'đã dùng trên 90%']);
    else if (b.level === 'WARNING') thresholds.push(['80', 'đã dùng 80%']);
    for (const [th, text] of thresholds) {
      push(ctx, {
        title: `Ngân sách ${b.category_name}`,
        message: `Ngân sách ${b.category_name} tháng ${month.split('-').reverse().join('/')} ${text}: ${formatVND(b.spent)} / ${formatVND(b.amount_limit)}.`,
        type: 'BUDGET',
        link: '/budgets',
        key: `budget:${b.id}:${th}`,
      });
    }
  }
}

export function listNotifications(ctx: Ctx, limit = 50) {
  refreshNotifications(ctx);
  const items = ctx.db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY is_read, id DESC LIMIT ?').all(ctx.userId, limit);
  const unread = (ctx.db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND is_read=0').get(ctx.userId) as { n: number }).n;
  return { items, unread };
}

export function markRead(ctx: Ctx, id?: number) {
  if (id) ctx.db.prepare('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?').run(id, ctx.userId);
  else ctx.db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(ctx.userId);
}
