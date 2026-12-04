import type { Ctx } from '../context.js';
import { addMonths, daysInMonth, formatDateVN, monthRange, parts, todayVN } from '../lib/dates.js';
import { formatVND, percent } from '../lib/money.js';
import { listAccounts, totalAssets } from './accounts.js';
import { listBudgets } from './budgets.js';
import { listDebts } from './debts.js';
import { byCategory, summary } from './reports.js';
import { listGoals } from './savings.js';

/**
 * Trợ lý tài chính nội bộ (phần J): chỉ truy vấn database và tính toán, không gọi AI bên ngoài,
 * không tạo/sửa/xóa dữ liệu. Mọi câu trả lời nêu rõ khoảng thời gian phân tích.
 */
export interface AssistantAnswer {
  intent: string;
  question: string;
  answer: string;
  period?: string;
  bullets?: string[];
  link?: { label: string; to: string };
}

export const SUGGESTED_QUESTIONS = [
  'Tháng này tôi đã chi bao nhiêu?',
  'Tôi đã nhận được bao nhiêu thu nhập tháng này?',
  'Danh mục nào chi nhiều nhất?',
  'So sánh chi tiêu tháng này và tháng trước',
  'Tôi còn bao nhiêu tiền trong các tài khoản?',
  'Khoản nào sắp vượt ngân sách?',
  'Những khoản nợ nào sắp đến hạn?',
  'Mục tiêu tiết kiệm nào gần hoàn thành?',
  'Nếu giữ mức chi tiêu hiện tại, cuối tháng còn bao nhiêu?',
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

export function ask(ctx: Ctx, question: string): AssistantAnswer {
  const q = norm(question);
  const today = todayVN();
  const month = today.slice(0, 7);
  const isLastMonth = has(q, 'thang truoc') && !has(q, 'so sanh', 'voi thang truoc');
  const range = isLastMonth ? monthRange(addMonths(today, -1, 1)) : monthRange(today);
  const label = `${formatDateVN(range.from)} - ${formatDateVN(isLastMonth ? range.to : today < range.to ? today : range.to)}`;
  const base = { question };

  if (has(q, 'so sanh', 'tang hay giam', 'khac thang truoc')) {
    const cur = monthRange(today);
    const prev = monthRange(addMonths(today, -1, 1));
    const dayNow = parts(today).d;
    const prevSameDay = `${prev.from.slice(0, 8)}${String(Math.min(dayNow, daysInMonth(parts(prev.from).y, parts(prev.from).m))).padStart(2, '0')}`;
    const a = summary(ctx, { from: cur.from, to: today });
    const b = summary(ctx, { from: prev.from, to: prevSameDay });
    const bFull = summary(ctx, prev);
    const d = a.expense - b.expense;
    return {
      ...base,
      intent: 'compare',
      period: `${formatDateVN(cur.from)} - ${formatDateVN(today)} so với ${formatDateVN(prev.from)} - ${formatDateVN(prevSameDay)}`,
      answer:
        b.expense === 0 && a.expense === 0
          ? 'Chưa có dữ liệu chi tiêu ở cả hai kỳ để so sánh.'
          : `Đến hôm nay bạn đã chi ${formatVND(a.expense)}, ${d === 0 ? 'bằng' : d > 0 ? `nhiều hơn ${formatVND(d)}` : `ít hơn ${formatVND(-d)}`} so với cùng thời điểm tháng trước (${formatVND(b.expense)}).`,
      bullets: [`Cả tháng trước chi: ${formatVND(bFull.expense)}`, `Thu nhập tháng này: ${formatVND(a.income)} (tháng trước cùng kỳ: ${formatVND(b.income)})`],
      link: { label: 'Xem báo cáo so sánh', to: '/reports?tab=compare' },
    };
  }

  if (has(q, 'cuoi thang', 'du bao', 'giu muc', 'con bao nhieu') && has(q, 'cuoi thang', 'du bao', 'giu muc')) {
    const cur = monthRange(today);
    const s = summary(ctx, { from: cur.from, to: today });
    const day = parts(today).d;
    const total = daysInMonth(parts(today).y, parts(today).m);
    const assets = totalAssets(ctx);
    if (s.expense_count === 0) {
      return { ...base, intent: 'forecast', period: label, answer: 'Tháng này chưa có khoản chi nào nên chưa đủ dữ liệu để ước tính.' };
    }
    const dailyAvg = Math.round(s.expense / day);
    const projectedRemainingSpend = dailyAvg * (total - day);
    const projected = assets - projectedRemainingSpend;
    return {
      ...base,
      intent: 'forecast',
      period: label,
      answer: `Nếu giữ mức chi trung bình ${formatVND(dailyAvg)}/ngày cho ${total - day} ngày còn lại, cuối tháng tổng tiền ước còn khoảng ${formatVND(projected)}.`,
      bullets: [
        `Tổng tiền hiện có: ${formatVND(assets)}`,
        `Đã chi ${day} ngày đầu tháng: ${formatVND(s.expense)}`,
        `Dự kiến chi thêm: ${formatVND(projectedRemainingSpend)}`,
        'Ước tính chưa tính các khoản thu sắp tới và khoản định kỳ chưa xác nhận.',
      ],
    };
  }

  if (has(q, 'ngan sach', 'vuot')) {
    const items = listBudgets(ctx, month);
    if (!items.length) return { ...base, intent: 'budget', period: `Tháng ${month.split('-').reverse().join('/')}`, answer: 'Bạn chưa đặt ngân sách cho tháng này.', link: { label: 'Tạo ngân sách', to: '/budgets' } };
    const near = items.filter((b) => b.level !== 'OK').sort((a, b) => (b.pct ?? 999) - (a.pct ?? 999));
    return {
      ...base,
      intent: 'budget',
      period: `Tháng ${month.split('-').reverse().join('/')}`,
      answer: near.length ? `Có ${near.length} ngân sách đã dùng từ 80% trở lên.` : 'Tất cả ngân sách đều dưới 80%, bạn đang kiểm soát rất tốt.',
      bullets: near.map((b) => `${b.category_name}: ${formatVND(b.spent)} / ${formatVND(b.amount_limit)} (${b.pct ?? '—'}%)`),
      link: { label: 'Mở Ngân sách', to: '/budgets' },
    };
  }

  if (has(q, 'no', 'cho vay', 'di vay', 'den han')) {
    const open = listDebts(ctx, { status: 'OPEN' });
    const soon = open.filter((d) => d.due_date && d.days_to_due !== null && d.days_to_due <= 14);
    return {
      ...base,
      intent: 'debt',
      period: `Tính đến ${formatDateVN(today)}`,
      answer: open.length
        ? soon.length
          ? `Có ${soon.length} khoản công nợ đã quá hạn hoặc đến hạn trong 14 ngày tới.`
          : `Không có khoản nào đến hạn trong 14 ngày tới (đang theo dõi ${open.length} khoản).`
        : 'Bạn không có khoản công nợ nào đang mở.',
      bullets: soon.map(
        (d) => `${d.debt_type === 'RECEIVABLE' ? `${d.person_name} nợ bạn` : `Bạn nợ ${d.person_name}`} ${formatVND(d.remaining)}, hạn ${formatDateVN(d.due_date)}${d.is_overdue ? ' (quá hạn)' : ''}`,
      ),
      link: { label: 'Mở Công nợ', to: '/debts' },
    };
  }

  if (has(q, 'tiet kiem', 'muc tieu')) {
    const goals = listGoals(ctx).filter((g) => g.status !== 'COMPLETED');
    if (!goals.length) return { ...base, intent: 'savings', answer: 'Bạn chưa có mục tiêu tiết kiệm nào đang thực hiện.', link: { label: 'Tạo mục tiêu', to: '/savings' } };
    const sorted = [...goals].sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0));
    return {
      ...base,
      intent: 'savings',
      period: `Tính đến ${formatDateVN(today)}`,
      answer: `Mục tiêu gần hoàn thành nhất là "${sorted[0].name}" với ${sorted[0].progress}% (còn ${formatVND(sorted[0].remaining)}).`,
      bullets: sorted.map((g) => `${g.name}: ${formatVND(g.current_amount)} / ${formatVND(g.target_amount)} (${g.progress}%)`),
      link: { label: 'Mở Mục tiêu tiết kiệm', to: '/savings' },
    };
  }

  if (has(q, 'tai khoan', 'con bao nhieu tien', 'so du', 'tong tien', 'tai san')) {
    const accs = listAccounts(ctx);
    return {
      ...base,
      intent: 'balance',
      period: `Tính đến ${formatDateVN(today)}`,
      answer: `Tổng tiền trong ${accs.length} tài khoản đang hoạt động: ${formatVND(totalAssets(ctx))}.`,
      bullets: accs.map((a) => `${a.name}: ${formatVND(a.balance)}`),
      link: { label: 'Mở Tài khoản & Ví', to: '/accounts' },
    };
  }

  if (has(q, 'danh muc', 'nhieu nhat', 'chi vao dau', 'tieu vao')) {
    const r = byCategory(ctx, 'EXPENSE', { from: range.from, to: range.to });
    if (!r.items.length) return { ...base, intent: 'top_category', period: label, answer: 'Chưa có khoản chi nào trong kỳ này.' };
    return {
      ...base,
      intent: 'top_category',
      period: label,
      answer: `Bạn chi nhiều nhất cho "${r.items[0].name}": ${formatVND(r.items[0].amount)} (${r.items[0].pct}% tổng chi).`,
      bullets: r.items.slice(0, 5).map((c, i) => `${i + 1}. ${c.name}: ${formatVND(c.amount)} (${c.pct}%)`),
      link: { label: 'Xem giao dịch', to: `/transactions?type=EXPENSE&category_id=${r.items[0].category_id}&from=${range.from}&to=${range.to}` },
    };
  }

  if (has(q, 'thu nhap', 'nhan duoc', 'luong', 'kiem duoc', 'thu bao nhieu')) {
    const s = summary(ctx, range);
    const src = byCategory(ctx, 'INCOME', range);
    return {
      ...base,
      intent: 'income',
      period: label,
      answer: s.income ? `Bạn đã nhận ${formatVND(s.income)} thu nhập từ ${s.income_count} giao dịch.` : 'Chưa có khoản thu nhập nào trong kỳ này.',
      bullets: src.items.map((c) => `${c.name}: ${formatVND(c.amount)}`),
      link: { label: 'Xem các khoản thu', to: `/transactions?type=INCOME&from=${range.from}&to=${range.to}` },
    };
  }

  if (has(q, 'chi', 'tieu', 'xai', 'mua')) {
    const s = summary(ctx, range);
    return {
      ...base,
      intent: 'expense',
      period: label,
      answer: s.expense ? `Bạn đã chi ${formatVND(s.expense)} qua ${s.expense_count} giao dịch.` : 'Chưa có khoản chi nào trong kỳ này.',
      bullets: s.income ? [`Thu nhập cùng kỳ: ${formatVND(s.income)}`, `Tỷ lệ tiết kiệm: ${percent(s.net, s.income)}%`] : undefined,
      link: { label: 'Xem các khoản chi', to: `/transactions?type=EXPENSE&from=${range.from}&to=${range.to}` },
    };
  }

  return {
    ...base,
    intent: 'unknown',
    answer: 'Mình chưa hiểu câu hỏi này. Bạn thử một trong các câu gợi ý bên dưới nhé (trợ lý chỉ trả lời dựa trên dữ liệu trong ứng dụng).',
  };
}
