import type { Ctx } from '../context.js';
import { addDays, addMonths, parts, todayVN, ymd } from '../lib/dates.js';
import { badRequest } from '../lib/errors.js';
import { createAccount } from './accounts.js';
import { createBudget } from './budgets.js';
import { addPayment, createDebt } from './debts.js';
import { createRecurring } from './recurring.js';
import { addContribution, createGoal } from './savings.js';
import { insertTx } from './transactions.js';

/**
 * Bộ dữ liệu DEMO tách biệt: mọi bản ghi có is_demo = 1, tài khoản có hậu tố "(DEMO)".
 * Có thể xóa toàn bộ bằng clearDemo(). Không dùng để giả lập chức năng.
 */
export function hasDemo(ctx: Ctx) {
  return (ctx.db.prepare('SELECT COUNT(*) n FROM accounts WHERE user_id=? AND is_demo=1').get(ctx.userId) as { n: number }).n > 0;
}

export function seedDemo(ctx: Ctx) {
  if (hasDemo(ctx)) throw badRequest('Dữ liệu DEMO đã tồn tại. Hãy xóa trước khi tạo lại.');
  const today = todayVN();
  const start = addMonths(today, -5, 1).slice(0, 8) + '01';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const round = (n: number, step = 1000) => Math.round(n / step) * step;

  ctx.db.transaction(() => {
    const cat = (name: string) => (ctx.db.prepare('SELECT id FROM categories WHERE user_id=? AND name=?').get(ctx.userId, name) as { id: number } | undefined)?.id;
    const bank = createAccount(ctx, { name: 'Vietcombank (DEMO)', account_type: 'BANK', opening_balance: 25_000_000, opening_date: start, icon: 'landmark', color: '#245B45' }, { isDemo: true });
    const ewallet = createAccount(ctx, { name: 'Ví MoMo (DEMO)', account_type: 'EWALLET', opening_balance: 1_200_000, opening_date: start, icon: 'smartphone', color: '#DDA6A5' }, { isDemo: true });
    const cash = createAccount(ctx, { name: 'Ví tiền mặt (DEMO)', account_type: 'CASH', opening_balance: 3_000_000, opening_date: start, icon: 'wallet', color: '#C9A96E' }, { isDemo: true });
    const saving = createAccount(ctx, { name: 'Tiết kiệm online (DEMO)', account_type: 'SAVINGS', opening_balance: 30_000_000, opening_date: start, icon: 'piggy-bank', color: '#795548' }, { isDemo: true });

    const ins = (d: Parameters<typeof insertTx>[1]) => insertTx(ctx, { ...d, is_demo: true });
    const expenseTemplates: [string, string[], [number, number], number][] = [
      ['Cà phê & đồ uống', ['Latte sáng', 'Cold brew', 'Trà đào cam sả', 'Matcha latte'], [45000, 85000], 0.55],
      ['Ăn uống', ['Cơm trưa văn phòng', 'Bún bò', 'Ăn tối cùng bạn', 'Đi chợ', 'Lẩu cuối tuần'], [45000, 450000], 0.8],
      ['Đi lại', ['Grab đi làm', 'Đổ xăng', 'Gửi xe tháng'], [25000, 120000], 0.35],
      ['Mua sắm', ['Đồ gia dụng', 'Sách', 'Văn phòng phẩm'], [120000, 900000], 0.08],
      ['Mỹ phẩm & làm đẹp', ['Kem dưỡng', 'Làm nail', 'Gội đầu dưỡng sinh'], [150000, 750000], 0.06],
      ['Thời trang', ['Váy công sở', 'Giày búp bê', 'Túi xách'], [350000, 1500000], 0.04],
      ['Giải trí', ['Xem phim', 'Netflix', 'Workshop vẽ'], [90000, 350000], 0.06],
      ['Quà tặng', ['Quà sinh nhật bạn', 'Hoa tặng mẹ'], [200000, 600000], 0.03],
    ];
    for (let d = start; d <= today; d = addDays(d, 1)) {
      const { m, d: day } = parts(d);
      if (day === 5) ins({ transaction_type: 'INCOME', transaction_date: d, amount: 22_000_000, account_id: bank.id, category_id: cat('Lương'), title: 'Lương tháng ' + ((m + 10) % 12 + 1) });
      if (day === 20 && rnd() < 0.6) ins({ transaction_type: 'INCOME', transaction_date: d, amount: round(1_500_000 + rnd() * 3_000_000, 100000), account_id: ewallet.id, category_id: cat('Thu nhập phụ'), title: 'Bán hàng online' });
      if (day === 6) ins({ transaction_type: 'EXPENSE', transaction_date: d, amount: 6_500_000, account_id: bank.id, category_id: cat('Nhà cửa'), title: 'Tiền thuê nhà' });
      if (day === 10) ins({ transaction_type: 'EXPENSE', transaction_date: d, amount: round(650_000 + rnd() * 300_000), account_id: bank.id, category_id: cat('Điện & nước'), title: 'Tiền điện nước' });
      if (day === 7) ins({ transaction_type: 'TRANSFER', transaction_date: d, amount: 3_500_000, account_id: bank.id, transfer_to_account_id: cash.id, title: 'Rút tiền mặt' });
      if (day === 8) ins({ transaction_type: 'TRANSFER', transaction_date: d, amount: 3_500_000, account_id: bank.id, transfer_to_account_id: ewallet.id, title: 'Nạp ví MoMo' });
      if (day === 15) ins({ transaction_type: 'EXPENSE', transaction_date: d, amount: 1_200_000, account_id: bank.id, category_id: cat('Gia đình'), title: 'Gửi tiền bố mẹ' });
      for (const [name, titles, [lo, hi], p] of expenseTemplates) {
        if (rnd() < p) {
          ins({
            transaction_type: 'EXPENSE',
            transaction_date: d,
            transaction_time: `${String(7 + Math.floor(rnd() * 14)).padStart(2, '0')}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`,
            amount: round(lo + rnd() * (hi - lo)),
            account_id: name === 'Cà phê & đồ uống' || name === 'Ăn uống' ? pick([cash.id, ewallet.id, cash.id]) : pick([bank.id, ewallet.id]),
            category_id: cat(name),
            title: pick(titles),
          });
        }
      }
    }
    const month = today.slice(0, 7);
    const budgets: [string, number][] = [
      ['Ăn uống', 4_500_000],
      ['Cà phê & đồ uống', 1_200_000],
      ['Mua sắm', 1_500_000],
      ['Mỹ phẩm & làm đẹp', 800_000],
      ['Đi lại', 1_000_000],
      ['Giải trí', 600_000],
    ];
    for (const m of [addMonths(today, -1, 1).slice(0, 7), month]) {
      for (const [name, limit] of budgets) createBudget(ctx, { category_id: cat(name)!, month: m, amount_limit: limit }, { isDemo: true });
    }
    const trip = createGoal(ctx, { name: 'Du lịch Nhật Bản (DEMO)', target_amount: 40_000_000, start_date: start, target_date: addMonths(today, 6, 1), icon: 'plane', color: '#DDA6A5', account_id: saving.id }, { isDemo: true });
    const fund = createGoal(ctx, { name: 'Quỹ dự phòng (DEMO)', target_amount: 60_000_000, start_date: start, target_date: addMonths(today, 12, 1), icon: 'shield', color: '#245B45', account_id: saving.id }, { isDemo: true });
    const laptop = createGoal(ctx, { name: 'Laptop mới (DEMO)', target_amount: 25_000_000, start_date: start, target_date: addMonths(today, 2, 1), icon: 'laptop', color: '#C9A96E' }, { isDemo: true });
    for (let i = 4; i >= 0; i--) {
      const d = addMonths(today, -i, 6) <= today ? addMonths(today, -i, 6) : today;
      if (d < start) continue;
      addContribution(ctx, trip, { kind: 'DEPOSIT', amount: 3_000_000, contribution_date: d, from_account_id: bank.id, note: 'Góp hàng tháng' }, { isDemo: true });
      addContribution(ctx, fund, { kind: 'DEPOSIT', amount: 4_000_000, contribution_date: d, from_account_id: saving.id, note: 'Phân bổ từ tài khoản tiết kiệm' }, { isDemo: true });
      addContribution(ctx, laptop, { kind: 'DEPOSIT', amount: 4_500_000, contribution_date: d, note: 'Phân bổ nội bộ' }, { isDemo: true });
    }
    const lend = createDebt(ctx, { debt_type: 'RECEIVABLE', person_name: 'Lan Anh', principal_amount: 5_000_000, start_date: addMonths(today, -2, 1), due_date: addDays(today, 2), account_id: bank.id, record_cash_flow: true, note: 'Mượn mua điện thoại' }, { isDemo: true });
    addPayment(ctx, lend, { amount: 2_000_000, payment_date: addMonths(today, -1, 1), account_id: bank.id }, { isDemo: true });
    createDebt(ctx, { debt_type: 'PAYABLE', person_name: 'Chị Hương', principal_amount: 3_000_000, start_date: addMonths(today, -1, 12), due_date: addDays(today, 20), account_id: cash.id, record_cash_flow: true }, { isDemo: true });
    const { y, m } = parts(today);
    createRecurring(ctx, { title: 'Lương công ty', transaction_type: 'INCOME', amount: 22_000_000, category_id: cat('Lương')!, account_id: bank.id, frequency: 'MONTHLY', next_due_date: addMonths(ymd(y, m, 5), today >= ymd(y, m, 5) ? 1 : 0, 5) }, { isDemo: true });
    createRecurring(ctx, { title: 'Tiền thuê nhà', transaction_type: 'EXPENSE', amount: 6_500_000, category_id: cat('Nhà cửa')!, account_id: bank.id, frequency: 'MONTHLY', next_due_date: addMonths(ymd(y, m, 6), today >= ymd(y, m, 6) ? 1 : 0, 6) }, { isDemo: true });
    createRecurring(ctx, { title: 'Netflix', transaction_type: 'EXPENSE', amount: 260_000, category_id: cat('Giải trí')!, account_id: ewallet.id, frequency: 'MONTHLY', next_due_date: today }, { isDemo: true });
    createRecurring(ctx, { title: 'Học phí lớp tiếng Nhật', transaction_type: 'EXPENSE', amount: 4_800_000, category_id: cat('Giáo dục')!, account_id: bank.id, frequency: 'QUARTERLY', next_due_date: addDays(today, 3) }, { isDemo: true });
  })();
}

/** Xóa toàn bộ dữ liệu DEMO (và mọi giao dịch nằm trong tài khoản DEMO). */
export function clearDemo(ctx: Ctx) {
  const uid = ctx.userId;
  const r = ctx.db.transaction(() => {
    const demoAcc = `SELECT id FROM accounts WHERE user_id=${uid} AND is_demo=1`;
    const demoGoals = `SELECT id FROM savings_goals WHERE user_id=${uid} AND (is_demo=1 OR account_id IN (${demoAcc}))`;
    const demoDebts = `SELECT id FROM debts WHERE user_id=${uid} AND (is_demo=1 OR account_id IN (${demoAcc}))`;
    ctx.db.exec(`DELETE FROM savings_contributions WHERE goal_id IN (${demoGoals}) OR account_id IN (${demoAcc})`);
    ctx.db.exec(`DELETE FROM debt_payments WHERE debt_id IN (${demoDebts}) OR account_id IN (${demoAcc})`);
    ctx.db.exec(`UPDATE attachments SET transaction_id=NULL WHERE transaction_id IN (SELECT id FROM transactions WHERE user_id=${uid} AND (is_demo=1 OR account_id IN (${demoAcc}) OR transfer_to_account_id IN (${demoAcc})))`);
    const tx = ctx.db
      .prepare(`DELETE FROM transactions WHERE user_id=? AND (is_demo=1 OR account_id IN (${demoAcc}) OR transfer_to_account_id IN (${demoAcc}) OR debt_id IN (${demoDebts}) OR savings_goal_id IN (${demoGoals}))`)
      .run(uid);
    ctx.db.exec(`DELETE FROM recurring_transactions WHERE user_id=${uid} AND (is_demo=1 OR account_id IN (${demoAcc}))`);
    ctx.db.exec(`DELETE FROM budgets WHERE user_id=${uid} AND is_demo=1`);
    ctx.db.exec(`DELETE FROM savings_goals WHERE id IN (${demoGoals})`);
    ctx.db.exec(`DELETE FROM debts WHERE id IN (${demoDebts})`);
    const acc = ctx.db.prepare(`DELETE FROM accounts WHERE user_id=? AND is_demo=1`).run(uid);
    ctx.db.exec(`DELETE FROM notifications WHERE user_id=${uid}`);
    return { transactions: tx.changes, accounts: acc.changes };
  })();
  return r;
}
