import type { Ctx } from '../context.js';
import { addDays, addMonths, eachDay, eachMonth, monthRange, quarterRange, todayVN, yearRange } from '../lib/dates.js';
import { percent } from '../lib/money.js';
import { getAccount, listAccounts, totalAssets } from './accounts.js';
import { budgetSummary, listBudgets } from './budgets.js';
import { categoryWithChildren } from './categories.js';
import { debtTotals, listDebts } from './debts.js';
import { BALANCE_AS_OF, FLOW_FOR_ACCOUNT, VALID } from './ledger.js';
import { upcomingRecurring } from './recurring.js';
import { listGoals } from './savings.js';
import { listTransactions } from './transactions.js';

export interface RangeFilter {
  from: string;
  to: string;
  account_id?: number;
  category_id?: number;
}

/** Chuyển kỳ báo cáo thành khoảng ngày theo giờ Việt Nam. */
export function resolveRange(period?: string, from?: string, to?: string): { from: string; to: string; label: string } {
  const today = todayVN();
  switch (period) {
    case 'last_month': {
      const r = monthRange(addMonths(today, -1, 1));
      return { ...r, label: `Tháng ${r.from.slice(5, 7)}/${r.from.slice(0, 4)}` };
    }
    case 'quarter': {
      const r = quarterRange(today);
      return { ...r, label: `Quý ${Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1}/${today.slice(0, 4)}` };
    }
    case 'year': {
      const r = yearRange(today);
      return { ...r, label: `Năm ${today.slice(0, 4)}` };
    }
    case 'custom':
      if (from && to) return { from, to, label: `${from.split('-').reverse().join('/')} - ${to.split('-').reverse().join('/')}` };
      break;
    default:
      if (period?.startsWith('month:')) {
        const r = monthRange(period.slice(6) + '-01');
        return { ...r, label: `Tháng ${r.from.slice(5, 7)}/${r.from.slice(0, 4)}` };
      }
  }
  const r = monthRange(today);
  return { ...r, label: `Tháng ${r.from.slice(5, 7)}/${r.from.slice(0, 4)}` };
}

function filterSql(ctx: Ctx, f: RangeFilter) {
  const where = [`t.user_id = :uid`, VALID, `t.transaction_date BETWEEN :from AND :to`];
  const params: Record<string, unknown> = { uid: ctx.userId, from: f.from, to: f.to };
  if (f.account_id) {
    where.push('(t.account_id = :acc OR t.transfer_to_account_id = :acc)');
    params.acc = f.account_id;
  }
  if (f.category_id) {
    const ids = categoryWithChildren(ctx, f.category_id);
    where.push(`t.category_id IN (${ids.map((_, i) => ':c' + i).join(',') || 'NULL'})`);
    ids.forEach((id, i) => (params['c' + i] = id));
  }
  return { where: where.join(' AND '), params };
}

/** Tổng thu/chi (G4), dòng tiền ròng & tỷ lệ tiết kiệm (G5). */
export function summary(ctx: Ctx, f: RangeFilter) {
  const { where, params } = filterSql(ctx, f);
  const r = ctx.db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN t.transaction_type='INCOME' THEN t.amount END),0) AS income,
              COALESCE(SUM(CASE WHEN t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense,
              SUM(CASE WHEN t.transaction_type='INCOME' THEN 1 ELSE 0 END) AS income_count,
              SUM(CASE WHEN t.transaction_type='EXPENSE' THEN 1 ELSE 0 END) AS expense_count,
              COUNT(*) AS tx_count
       FROM transactions t WHERE ${where}`,
    )
    .get(params) as { income: number; expense: number; income_count: number | null; expense_count: number | null; tx_count: number };
  const net = r.income - r.expense;
  return {
    income: r.income,
    expense: r.expense,
    net,
    savings_rate: percent(net, r.income), // null khi thu nhập = 0 -> hiển thị "—"
    income_count: r.income_count ?? 0,
    expense_count: r.expense_count ?? 0,
    tx_count: r.tx_count,
  };
}

/** Cơ cấu theo danh mục (gộp danh mục con vào danh mục cha). */
export function byCategory(ctx: Ctx, type: 'INCOME' | 'EXPENSE', f: RangeFilter) {
  const { where, params } = filterSql(ctx, f);
  const rows = ctx.db
    .prepare(
      `SELECT c.id, c.name, c.icon, c.color, c.parent_id, p.name AS parent_name, p.icon AS parent_icon, p.color AS parent_color,
              SUM(t.amount) AS amount, COUNT(*) AS count
       FROM transactions t JOIN categories c ON c.id=t.category_id LEFT JOIN categories p ON p.id=c.parent_id
       WHERE ${where} AND t.transaction_type = :type GROUP BY c.id`,
    )
    .all({ ...params, type }) as any[];
  const groups = new Map<number, { category_id: number; name: string; icon: string; color: string; amount: number; count: number; children: any[] }>();
  for (const r of rows) {
    const key = r.parent_id ?? r.id;
    const g = groups.get(key) ?? {
      category_id: key,
      name: r.parent_id ? r.parent_name : r.name,
      icon: r.parent_id ? r.parent_icon : r.icon,
      color: r.parent_id ? r.parent_color : r.color,
      amount: 0,
      count: 0,
      children: [] as any[],
    };
    g.amount += r.amount;
    g.count += r.count;
    if (r.parent_id) g.children.push({ category_id: r.id, name: r.name, amount: r.amount, count: r.count });
    groups.set(key, g);
  }
  const total = [...groups.values()].reduce((s, g) => s + g.amount, 0);
  return {
    total,
    items: [...groups.values()].sort((a, b) => b.amount - a.amount).map((g) => ({ ...g, pct: percent(g.amount, total) })),
  };
}

/** Chuỗi thời gian thu/chi theo ngày hoặc tháng. Ngày giao dịch đã lưu theo giờ VN nên không lệch ngày. */
export function series(ctx: Ctx, f: RangeFilter, granularity: 'day' | 'month') {
  const { where, params } = filterSql(ctx, f);
  const key = granularity === 'day' ? 't.transaction_date' : 'substr(t.transaction_date,1,7)';
  const rows = ctx.db
    .prepare(
      `SELECT ${key} AS period,
        COALESCE(SUM(CASE WHEN t.transaction_type='INCOME' THEN t.amount END),0) AS income,
        COALESCE(SUM(CASE WHEN t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense
       FROM transactions t WHERE ${where} GROUP BY period`,
    )
    .all(params) as { period: string; income: number; expense: number }[];
  const map = new Map(rows.map((r) => [r.period, r]));
  const periods = granularity === 'day' ? eachDay(f.from, f.to) : eachMonth(f.from, f.to);
  return periods.map((p) => {
    const r = map.get(p);
    const income = r?.income ?? 0;
    const expense = r?.expense ?? 0;
    return { period: p, income, expense, net: income - expense };
  });
}

/** Biến động tổng tài sản tiền (tài khoản đang hoạt động) tại cuối mỗi kỳ. */
export function assetHistory(ctx: Ctx, from: string, to: string, granularity: 'day' | 'month') {
  const flows = ctx.db
    .prepare(
      `SELECT d, SUM(v) AS v FROM (
         SELECT t.transaction_date AS d, CASE WHEN t.transaction_type IN ('INCOME','DEBT_IN') THEN t.amount ELSE -t.amount END AS v
         FROM transactions t JOIN accounts a ON a.id=t.account_id AND a.is_active=1
         WHERE t.user_id=:uid AND ${VALID} AND t.transaction_date <= :to
         UNION ALL
         SELECT t.transaction_date, t.amount FROM transactions t JOIN accounts a ON a.id=t.transfer_to_account_id AND a.is_active=1
         WHERE t.user_id=:uid AND ${VALID} AND t.transaction_type='TRANSFER' AND t.transaction_date <= :to
       ) GROUP BY d ORDER BY d`,
    )
    .all({ uid: ctx.userId, to }) as { d: string; v: number }[];
  const openings = ctx.db
    .prepare(`SELECT opening_date AS d, opening_balance AS v FROM accounts WHERE user_id=? AND is_active=1 ORDER BY opening_date`)
    .all(ctx.userId) as { d: string; v: number }[];
  const ends =
    granularity === 'day'
      ? eachDay(from, to)
      : eachMonth(from, to).map((m) => {
          const end = monthRange(m + '-01').to;
          return end > to ? to : end;
        });
  const events = [...openings, ...flows].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  let i = 0;
  let running = 0;
  return ends.map((end) => {
    while (i < events.length && events[i].d <= end) running += events[i++].v;
    return { period: granularity === 'day' ? end : end.slice(0, 7), total: running };
  });
}

export function topTransactions(ctx: Ctx, f: RangeFilter, type: 'EXPENSE' | 'INCOME', limit = 5) {
  return listTransactions(ctx, { ...f, type, sort: 'amount', order: 'desc', page_size: limit }).items;
}

/** So sánh tháng này / tháng trước / cùng kỳ năm trước (E9 #10). */
export function compareMonths(ctx: Ctx, month: string, f: Partial<RangeFilter> = {}) {
  const cur = monthRange(month + '-01');
  const prev = monthRange(addMonths(month + '-01', -1, 1));
  const ly = monthRange(addMonths(month + '-01', -12, 1));
  const today = todayVN();
  // Nếu là tháng hiện tại, so sánh cùng số ngày đã trôi qua để công bằng (tùy chọn hiển thị).
  const s = (r: { from: string; to: string }) => summary(ctx, { ...f, ...r });
  const catCur = byCategory(ctx, 'EXPENSE', { ...f, ...cur });
  const catPrev = byCategory(ctx, 'EXPENSE', { ...f, ...prev });
  const catLy = byCategory(ctx, 'EXPENSE', { ...f, ...ly });
  const ids = new Set([...catCur.items, ...catPrev.items, ...catLy.items].map((c) => c.category_id));
  const find = (list: typeof catCur, id: number) => list.items.find((c) => c.category_id === id);
  const categories = [...ids]
    .map((id) => {
      const c = find(catCur, id) ?? find(catPrev, id) ?? find(catLy, id)!;
      const current = find(catCur, id)?.amount ?? 0;
      const previous = find(catPrev, id)?.amount ?? 0;
      const last_year = find(catLy, id)?.amount ?? 0;
      return { category_id: id, name: c.name, icon: c.icon, color: c.color, current, previous, last_year, diff_prev: current - previous, diff_prev_pct: percent(current - previous, previous) };
    })
    .sort((a, b) => b.current - a.current);
  return {
    month,
    is_current_month: today >= cur.from && today <= cur.to,
    current: { ...cur, ...s(cur) },
    previous: { ...prev, ...s(prev) },
    last_year: { ...ly, ...s(ly) },
    categories,
  };
}

/** Dòng tiền: tài sản đầu kỳ, tiền vào, tiền ra, tài sản cuối kỳ. */
export function cashflow(ctx: Ctx, f: RangeFilter) {
  const opening = totalAssets(ctx, addDays(f.from, -1));
  const closing = totalAssets(ctx, f.to);
  const r = ctx.db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN t.transaction_type='INCOME' THEN t.amount END),0) AS income,
        COALESCE(SUM(CASE WHEN t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense,
        COALESCE(SUM(CASE WHEN t.transaction_type='DEBT_IN' THEN t.amount END),0) AS debt_in,
        COALESCE(SUM(CASE WHEN t.transaction_type='DEBT_OUT' THEN t.amount END),0) AS debt_out,
        COALESCE(SUM(CASE WHEN t.transaction_type='TRANSFER' THEN t.amount END),0) AS transfers
       FROM transactions t WHERE t.user_id=:uid AND ${VALID} AND t.transaction_date BETWEEN :from AND :to`,
    )
    .get({ uid: ctx.userId, from: f.from, to: f.to }) as { income: number; expense: number; debt_in: number; debt_out: number; transfers: number };
  return { opening_assets: opening, closing_assets: closing, ...r, net_change: closing - opening };
}

export function dashboard(ctx: Ctx, f: RangeFilter) {
  const today = todayVN();
  const s = summary(ctx, f);
  const debts = debtTotals(ctx);
  const spanDays = (Date.parse(f.to) - Date.parse(f.from)) / 86400000;
  const twelveFrom = monthRange(addMonths(f.to, -11, 1)).from;
  const curMonth = today.slice(0, 7);
  const budgetNear = listBudgets(ctx, curMonth).filter((b) => b.level !== 'OK');
  const goals = listGoals(ctx);
  return {
    range: f,
    kpi: {
      ...assetBreakdown(ctx, debts.included_net),
      income: s.income,
      expense: s.expense,
      net: s.net,
      savings_rate: s.savings_rate,
      receivable: debts.receivable,
      payable: debts.payable,
    },
    daily: spanDays <= 92 ? series(ctx, f, 'day') : series(ctx, f, 'month'),
    daily_granularity: spanDays <= 92 ? 'day' : 'month',
    monthly: series(ctx, { ...f, from: twelveFrom }, 'month'),
    expense_by_category: byCategory(ctx, 'EXPENSE', f),
    asset_history: assetHistory(ctx, twelveFrom, f.to < today ? f.to : today, 'month'),
    accounts: listAccounts(ctx),
    recent: listTransactions(ctx, { page_size: 8 }).items,
    upcoming_recurring: upcomingRecurring(ctx, 7),
    budgets_near_limit: budgetNear,
    budget_month: budgetSummary(ctx, curMonth),
    goals: goals.filter((g) => g.status === 'ACTIVE'),
  };
}

const POSITIVE = [
  'Từng khoản nhỏ cũng tạo nên mục tiêu lớn.',
  'Chi tiêu có kế hoạch, tận hưởng cuộc sống trọn vẹn.',
  'Tiết kiệm là dành sự quan tâm cho phiên bản tương lai của mình.',
];

/** Monthly Recap (E10): mọi nhận xét đều dựa trên số liệu, không phán xét. */
export function monthlyRecap(ctx: Ctx, month: string) {
  const cur = monthRange(month + '-01');
  const prevR = monthRange(addMonths(month + '-01', -1, 1));
  const s = summary(ctx, cur);
  const p = summary(ctx, prevR);
  const cats = byCategory(ctx, 'EXPENSE', cur);
  const incomeCats = byCategory(ctx, 'INCOME', cur);
  const big = topTransactions(ctx, cur, 'EXPENSE', 5);
  const goalProgress = ctx.db
    .prepare(
      `SELECT g.id, g.name, g.icon, g.color, g.target_amount, g.current_amount, g.status,
        COALESCE(SUM(CASE WHEN s.kind='DEPOSIT' THEN s.amount ELSE -s.amount END),0) AS month_change
       FROM savings_goals g LEFT JOIN savings_contributions s ON s.goal_id=g.id AND s.contribution_date BETWEEN ? AND ?
       WHERE g.user_id=? GROUP BY g.id ORDER BY month_change DESC`,
    )
    .all(cur.from, cur.to, ctx.userId) as any[];
  const insights: string[] = [];
  if (s.tx_count === 0) insights.push('Tháng này chưa có giao dịch thu/chi nào được ghi nhận.');
  else {
    if (s.income > 0) insights.push(`Bạn giữ lại ${s.savings_rate}% thu nhập (${s.net.toLocaleString('vi-VN')} ₫).`);
    if (cats.items[0]) insights.push(`Danh mục chi nhiều nhất: ${cats.items[0].name}, chiếm ${cats.items[0].pct}% tổng chi.`);
    if (p.expense > 0) {
      const d = s.expense - p.expense;
      insights.push(
        d === 0
          ? 'Tổng chi bằng tháng trước.'
          : `Tổng chi ${d < 0 ? 'giảm' : 'tăng'} ${Math.abs(d).toLocaleString('vi-VN')} ₫ (${Math.abs(percent(d, p.expense) ?? 0)}%) so với tháng trước.`,
      );
    }
    const moved = goalProgress.filter((g) => g.month_change > 0);
    if (moved.length) insights.push(`Đã góp thêm cho ${moved.length} mục tiêu tiết kiệm, tổng ${moved.reduce((a, g) => a + g.month_change, 0).toLocaleString('vi-VN')} ₫.`);
  }
  const message =
    s.tx_count === 0
      ? 'Một tháng mới luôn là khởi đầu đẹp. Ghi lại vài khoản đầu tiên nhé!'
      : s.net > 0
        ? 'Tháng này dòng tiền dương, một nhịp tài chính thật xinh! ' + POSITIVE[Number(month.slice(5)) % 3]
        : 'Tháng này chi nhiều hơn thu một chút, tháng sau mình cùng lên kế hoạch nhẹ nhàng hơn nhé. ' + POSITIVE[Number(month.slice(5)) % 3];
  return {
    month,
    range: cur,
    ...s,
    previous: p,
    diff: { income: s.income - p.income, expense: s.expense - p.expense, net: s.net - p.net },
    top_categories: cats.items.slice(0, 5),
    top_income_sources: incomeCats.items.slice(0, 3),
    big_transactions: big,
    goals: goalProgress,
    insights,
    message,
  };
}

export function debtReport(ctx: Ctx) {
  return { totals: debtTotals(ctx), items: listDebts(ctx) };
}

export function savingsReport(ctx: Ctx) {
  const goals = listGoals(ctx);
  const target = goals.reduce((s, g) => s + g.target_amount, 0);
  const saved = goals.reduce((s, g) => s + g.current_amount, 0);
  return { goals, target, saved, progress: percent(saved, target) };
}

/**
 * Tài chính hiện tại = Tổng có − Tổng nợ.
 * Tổng có = số dư các tài khoản đang dùng (theo loại) + khoản người khác đang nợ mình (cho vay còn lại).
 * Tổng nợ = khoản mình đang nợ người khác (đi vay còn lại). Tài khoản số dư âm (ví dụ thẻ tín dụng) tính vào Tổng nợ.
 */
export function netWorth(ctx: Ctx) {
  const accs = listAccounts(ctx);
  const debts = debtTotals(ctx);
  const groups = new Map<string, { account_type: string; total: number; count: number }>();
  let negative = 0;
  for (const a of accs) {
    if (a.balance < 0) {
      negative += -a.balance;
      continue;
    }
    const g = groups.get(a.account_type) ?? { account_type: a.account_type, total: 0, count: 0 };
    g.total += a.balance;
    g.count++;
    groups.set(a.account_type, g);
  }
  const assets = [...groups.values()];
  const totalAssets = assets.reduce((s, g) => s + g.total, 0) + debts.receivable;
  const totalLiabilities = debts.payable + negative;
  return {
    assets,
    receivable: debts.receivable,
    payable: debts.payable,
    negative_accounts: negative,
    total_assets: totalAssets,
    total_liabilities: totalLiabilities,
    net_worth: totalAssets - totalLiabilities,
  };
}

/** Thu chi theo đối tượng (trường counterparty của giao dịch). */
export function byCounterparty(ctx: Ctx, f: RangeFilter) {
  return ctx.db
    .prepare(
      `SELECT TRIM(t.counterparty) AS name,
        COALESCE(SUM(CASE WHEN t.transaction_type='INCOME' THEN t.amount END),0) AS income,
        COALESCE(SUM(CASE WHEN t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense,
        COUNT(*) AS count
       FROM transactions t
       WHERE t.user_id=:uid AND ${VALID} AND t.transaction_type IN ('INCOME','EXPENSE')
         AND t.counterparty IS NOT NULL AND TRIM(t.counterparty) <> ''
         AND t.transaction_date BETWEEN :from AND :to
       GROUP BY LOWER(TRIM(t.counterparty))
       ORDER BY (income + expense) DESC LIMIT 100`,
    )
    .all({ uid: ctx.userId, from: f.from, to: f.to }) as { name: string; income: number; expense: number; count: number }[];
}

export interface AccountFlow {
  account_id: number;
  name: string;
  account_type: string;
  icon: string;
  color: string;
  is_active: number;
  opening: number;
  income: number;
  expense: number;
  transfer_in: number;
  transfer_out: number;
  debt_in: number;
  debt_out: number;
  closing: number;
  tx_count: number;
}

/**
 * Thu chi theo từng tài khoản trong kỳ.
 * Số dư cuối kỳ = Đầu kỳ + Thu − Chi + Chuyển vào − Chuyển ra + Tiền vào công nợ − Tiền ra công nợ.
 */
export function byAccount(ctx: Ctx, f: Pick<RangeFilter, 'from' | 'to'>, accountId?: number): AccountFlow[] {
  const prevDay = addDays(f.from, -1);
  return ctx.db
    .prepare(
      `SELECT a.id AS account_id, a.name, a.account_type, a.icon, a.color, a.is_active,
        ${BALANCE_AS_OF.replace(/:asOf/g, ':prev')} AS opening,
        ${BALANCE_AS_OF.replace(/:asOf/g, ':to')} AS closing,
        COALESCE(SUM(CASE WHEN t.account_id=a.id AND t.transaction_type='INCOME' THEN t.amount END),0) AS income,
        COALESCE(SUM(CASE WHEN t.account_id=a.id AND t.transaction_type='EXPENSE' THEN t.amount END),0) AS expense,
        COALESCE(SUM(CASE WHEN t.transfer_to_account_id=a.id AND t.transaction_type='TRANSFER' THEN t.amount END),0) AS transfer_in,
        COALESCE(SUM(CASE WHEN t.account_id=a.id AND t.transaction_type='TRANSFER' THEN t.amount END),0) AS transfer_out,
        COALESCE(SUM(CASE WHEN t.account_id=a.id AND t.transaction_type='DEBT_IN' THEN t.amount END),0) AS debt_in,
        COALESCE(SUM(CASE WHEN t.account_id=a.id AND t.transaction_type='DEBT_OUT' THEN t.amount END),0) AS debt_out,
        COUNT(t.id) AS tx_count
       FROM accounts a
       LEFT JOIN transactions t ON (t.account_id=a.id OR t.transfer_to_account_id=a.id) AND ${VALID} AND t.transaction_date BETWEEN :from AND :to
       WHERE a.user_id=:uid ${accountId ? 'AND a.id=:id' : ''}
       GROUP BY a.id ORDER BY a.is_active DESC, a.sort_order, a.id`,
    )
    .all({ uid: ctx.userId, from: f.from, to: f.to, prev: prevDay, ...(accountId ? { id: accountId } : {}) })
    .map((r) => r as AccountFlow);
}

/** Báo cáo riêng một tài khoản trong kỳ: dòng tiền, biểu đồ thu chi + số dư, cơ cấu danh mục. */
export function accountReport(ctx: Ctx, accountId: number, f: RangeFilter) {
  const account = getAccount(ctx, accountId);
  const flow = byAccount(ctx, f, accountId)[0];
  const spanDays = (Date.parse(f.to) - Date.parse(f.from)) / 86400000;
  const granularity: 'day' | 'month' = spanDays <= 92 ? 'day' : 'month';
  const af = { from: f.from, to: f.to, account_id: accountId };
  const s = series(ctx, af, granularity);
  // Số dư cuối mỗi kỳ = đầu kỳ + biến động (gồm cả chuyển khoản, công nợ).
  const moves = ctx.db
    .prepare(
      `SELECT ${granularity === 'day' ? 't.transaction_date' : 'substr(t.transaction_date,1,7)'} AS p, SUM(${FLOW_FOR_ACCOUNT}) AS v
       FROM transactions t JOIN accounts a ON a.id=:id
       WHERE (t.account_id=a.id OR t.transfer_to_account_id=a.id) AND ${VALID} AND t.transaction_date BETWEEN :from AND :to GROUP BY p`,
    )
    .all({ id: accountId, from: f.from, to: f.to }) as { p: string; v: number }[];
  const mv = new Map(moves.map((m) => [m.p, m.v]));
  let bal = flow.opening;
  const balance = s.map((p) => ({ period: p.period, total: (bal += mv.get(p.period) ?? 0) }));
  return {
    account,
    range: f,
    flow,
    granularity,
    series: s,
    balance,
    expense_by_category: byCategory(ctx, 'EXPENSE', af),
    income_by_category: byCategory(ctx, 'INCOME', af),
    top_expenses: topTransactions(ctx, af, 'EXPENSE', 5),
  };
}

/**
 * Tổng tài sản trên Tổng quan = tiền trong các tài khoản đang dùng
 *   + công nợ đang bật "Tính vào tổng tài sản" (phải thu cộng, phải trả trừ, theo số còn lại)
 *   + mục tiêu tiết kiệm đang bật (chỉ mục tiêu không liên kết tài khoản, tránh tính trùng).
 */
export function assetBreakdown(ctx: Ctx, debtIncluded: number) {
  const cash = totalAssets(ctx);
  const r = ctx.db
    .prepare(`SELECT COALESCE(SUM(current_amount),0) AS s FROM savings_goals WHERE user_id=? AND include_in_total=1 AND account_id IS NULL`)
    .get(ctx.userId) as { s: number };
  return { total_assets: cash + debtIncluded + r.s, cash_total: cash, debt_included: debtIncluded, savings_included: r.s };
}
