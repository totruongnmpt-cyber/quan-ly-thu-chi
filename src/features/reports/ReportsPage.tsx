import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AssetArea, CompareBars, Donut, IncomeExpenseBars } from '@/components/charts';
import { IconBubble } from '@/components/Icon';
import { PeriodFilter, type PeriodValue } from '@/components/PeriodFilter';
import { Badge, Card, Empty, ErrorBox, Loading, Money, PageHeader, TabBar, Progress, StatCard, clsx, levelTone } from '@/components/ui';
import { useAccounts, useCategories } from '@/hooks/data';
import { api, download, qs } from '@/lib/api';
import { addMonthsYM, dmy, monthLabel, pct, todayVN, vnd } from '@/lib/format';
import { TxRow } from '@/features/transactions/TxRow';
import type { Budget, CategoryBreakdown, Debt, Goal, SeriesPoint, Summary, Transaction } from '@/types';
import { RecapView } from './RecapView';
import { ByAccountView } from './ByAccountView';
import { CalendarView } from './CalendarView';
import { CounterpartyView, NetWorthView } from './NetWorthView';

const TABS = [
  { id: 'overview', label: 'Tổng hợp' },
  { id: 'accounts', label: 'Theo tài khoản' },
  { id: 'networth', label: 'Tài chính hiện tại' },
  { id: 'calendar', label: 'Lịch thu chi' },
  { id: 'counterparty', label: 'Đối tượng thu/chi' },
  { id: 'compare', label: 'So sánh' },
  { id: 'budget', label: 'Ngân sách' },
  { id: 'savings', label: 'Tiết kiệm' },
  { id: 'debts', label: 'Công nợ' },
  { id: 'recap', label: 'Tổng kết tháng' },
];

export function ReportsPage() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'overview';
  return (
    <div>
      <PageHeader
        title="Báo cáo tài chính"
        subtitle="Số liệu tính trực tiếp từ giao dịch trong database, theo giờ Việt Nam"
        actions={
          <button className="btn-outline btn-sm no-print" onClick={() => window.print()}>
            <Printer size={14} /> In / Lưu PDF
          </button>
        }
      />
      <TabBar tabs={TABS} value={tab} onChange={(id) => setSp({ tab: id }, { replace: true })} />
      {tab === 'overview' && <Overview />}
      {tab === 'accounts' && <ByAccountView />}
      {tab === 'networth' && <NetWorthView />}
      {tab === 'calendar' && <CalendarView />}
      {tab === 'counterparty' && <CounterpartyView />}
      {tab === 'compare' && <Compare />}
      {tab === 'budget' && <BudgetReport />}
      {tab === 'savings' && <SavingsReport />}
      {tab === 'debts' && <DebtReport />}
      {tab === 'recap' && <Recap />}
    </div>
  );
}

interface Report {
  range: { from: string; to: string; label: string };
  summary: Summary;
  expense_by_category: CategoryBreakdown;
  income_by_category: CategoryBreakdown;
  series: SeriesPoint[];
  granularity: 'day' | 'month';
  cashflow: { opening_assets: number; closing_assets: number; income: number; expense: number; debt_in: number; debt_out: number; transfers: number; net_change: number };
  asset_history: { period: string; total: number }[];
  top_expenses: Transaction[];
}

function Overview() {
  const [period, setPeriod] = useState<PeriodValue>({ period: 'this_month' });
  const [account, setAccount] = useState('');
  const [category, setCategory] = useState('');
  const { data: accounts = [] } = useAccounts(true);
  const { data: cats = [] } = useCategories(true);
  const nav = useNavigate();
  const params = { ...period, account_id: account, category_id: category };
  const q = useQuery({ queryKey: ['report', params], queryFn: () => api.get<Report>('/reports' + qs(params)) });
  const r = q.data;
  const drill = (extra: Record<string, unknown>) => nav('/transactions' + qs({ from: r?.range.from, to: r?.range.to, account_id: account, ...extra }));
  return (
    <div className="space-y-5">
      <Card className="no-print space-y-3">
        <PeriodFilter value={period} onChange={setPeriod} />
        <div className="flex flex-wrap gap-2">
          <select className="input h-9 w-auto text-sm" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Mọi tài khoản</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="input h-9 w-auto text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Mọi danh mục</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.type === 'INCOME' ? 'Thu · ' : 'Chi · '}
                {c.name}
              </option>
            ))}
          </select>
          <button className="btn-outline btn-sm h-9" onClick={() => download('/reports/export' + qs({ ...params, format: 'xlsx' }))}>
            <Download size={14} /> Xuất Excel
          </button>
          <button className="btn-outline btn-sm h-9" onClick={() => download('/transactions/export' + qs({ from: r?.range.from, to: r?.range.to, account_id: account, category_id: category, format: 'csv' }))}>
            <Download size={14} /> CSV giao dịch
          </button>
        </div>
      </Card>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {r && (
        <>
          <h2 className="section-title">
            {r.range.label} <span className="text-sm font-normal text-muted">({dmy(r.range.from)} – {dmy(r.range.to)})</span>
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Tổng thu" value={<Money value={r.summary.income} type="income" />} sub={`${r.summary.income_count} giao dịch`} onClick={() => drill({ type: 'INCOME' })} />
            <StatCard label="Tổng chi" value={<Money value={r.summary.expense} type="expense" />} sub={`${r.summary.expense_count} giao dịch`} onClick={() => drill({ type: 'EXPENSE' })} />
            <StatCard label="Dòng tiền ròng" value={<Money value={r.summary.net} colored sign />} sub="Thu − Chi" />
            <StatCard label="Tỷ lệ tiết kiệm" value={pct(r.summary.savings_rate)} sub="(Thu − Chi) / Thu × 100%" />
          </div>
          <Card title="Thu chi theo thời gian">
            <IncomeExpenseBars data={r.series} granularity={r.granularity} onPick={(p) => (r.granularity === 'day' ? drill({ from: p.period, to: p.period }) : drill({ from: p.period + '-01', to: p.period + '-31' }))} />
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <CategoryCard title="Chi tiêu theo danh mục" data={r.expense_by_category} onPick={(id) => drill({ type: 'EXPENSE', category_id: id })} />
            <CategoryCard title="Thu nhập theo nguồn" data={r.income_by_category} onPick={(id) => drill({ type: 'INCOME', category_id: id })} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Dòng tiền">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {[
                    ['Tài sản đầu kỳ', r.cashflow.opening_assets, ''],
                    ['+ Thu nhập', r.cashflow.income, 'text-income'],
                    ['− Chi tiêu', -r.cashflow.expense, 'text-expense'],
                    ['+ Tiền vào từ công nợ (đi vay, thu nợ)', r.cashflow.debt_in, ''],
                    ['− Tiền ra cho công nợ (cho vay, trả nợ)', -r.cashflow.debt_out, ''],
                    ['Tài sản cuối kỳ', r.cashflow.closing_assets, 'font-semibold'],
                  ].map(([k, v, cls]) => (
                    <tr key={k as string}>
                      <td className="py-2 text-muted">{k}</td>
                      <td className={clsx('py-2 text-right', cls as string)}>
                        <Money value={v as number} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-muted">Chuyển tiền nội bộ trong kỳ: {vnd(r.cashflow.transfers)} (không ảnh hưởng tổng tài sản). Tài sản tính trên các tài khoản đang hoạt động.</p>
            </Card>
            <Card title="Biến động tài sản">
              <AssetArea data={r.asset_history} granularity={r.granularity} />
            </Card>
          </div>
          <Card title="Khoản chi lớn nhất">
            {r.top_expenses.length ? (
              <div className="-mx-2">
                {r.top_expenses.map((t) => (
                  <TxRow key={t.id} t={t} onClick={() => nav(`/transactions/${t.id}`)} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">Không có khoản chi trong kỳ.</p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export function CategoryCard({ title, data, onPick }: { title: string; data: CategoryBreakdown; onPick: (id: number) => void }) {
  return (
    <Card title={title}>
      {!data.items.length ? (
        <Empty title="Không có dữ liệu" />
      ) : (
        <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
          <Donut data={data.items} height={180} onPick={(d) => d.category_id && onPick(d.category_id)} center={<Money value={data.total} className="text-xs font-semibold" />} />
          <table className="w-full text-sm">
            <tbody>
              {data.items.map((c) => (
                <tr key={c.category_id} className="cursor-pointer hover:bg-latte/30" onClick={() => onPick(c.category_id)}>
                  <td className="py-1.5">
                    <span className="flex items-center gap-2">
                      <IconBubble name={c.icon} color={c.color} size={24} />
                      <span className="truncate">{c.name}</span>
                    </span>
                  </td>
                  <td className="py-1.5 text-right text-xs text-muted">{pct(c.pct)}</td>
                  <td className="py-1.5 text-right">
                    <Money value={c.amount} className="text-xs font-semibold" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function MonthNav({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <button className="btn-outline h-9 w-9 p-0" onClick={() => setMonth(addMonthsYM(month, -1))} aria-label="Tháng trước">
        <ChevronLeft size={16} />
      </button>
      <span className="min-w-36 text-center font-serif text-lg font-semibold">{monthLabel(month)}</span>
      <button className="btn-outline h-9 w-9 p-0" onClick={() => setMonth(addMonthsYM(month, 1))} aria-label="Tháng sau">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

interface CompareData {
  is_current_month: boolean;
  current: Summary & { from: string; to: string };
  previous: Summary & { from: string; to: string };
  last_year: Summary & { from: string; to: string };
  categories: { category_id: number; name: string; icon: string; color: string; current: number; previous: number; last_year: number; diff_prev: number; diff_prev_pct: number | null }[];
}

function Compare() {
  const [month, setMonth] = useState(todayVN().slice(0, 7));
  const q = useQuery({ queryKey: ['compare', month], queryFn: () => api.get<CompareData>(`/reports/compare?month=${month}`) });
  const d = q.data;
  const col = (label: string, s: Summary & { from: string }) => (
    <Card>
      <div className="text-xs font-semibold text-coffee">{label}</div>
      <div className="text-[11px] text-muted">{monthLabel(s.from.slice(0, 7))}</div>
      <div className="mt-2 space-y-1 text-sm">
        <div className="flex justify-between">
          <span className="text-muted">Thu</span> <Money value={s.income} type="income" />
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Chi</span> <Money value={s.expense} type="expense" />
        </div>
        <div className="flex justify-between font-semibold">
          <span>Ròng</span> <Money value={s.net} colored sign />
        </div>
        <div className="flex justify-between text-xs text-muted">
          <span>Tỷ lệ tiết kiệm</span> {pct(s.savings_rate)}
        </div>
      </div>
    </Card>
  );
  return (
    <div>
      <MonthNav month={month} setMonth={setMonth} />
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {d && (
        <div className="space-y-5">
          {d.is_current_month && <p className="text-xs text-muted">Tháng hiện tại chưa kết thúc nên số liệu tháng này chỉ tính đến hôm nay.</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            {col('Tháng này', d.current)}
            {col('Tháng trước', d.previous)}
            {col('Cùng kỳ năm trước', d.last_year)}
          </div>
          <Card title="Chi tiêu theo danh mục">
            {d.categories.length ? (
              <>
                <CompareBars data={d.categories.slice(0, 10)} height={Math.max(200, Math.min(10, d.categories.length) * 44)} />
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="text-left text-xs text-coffee">
                      <tr>
                        <th className="py-2">Danh mục</th>
                        <th className="py-2 text-right">Tháng này</th>
                        <th className="py-2 text-right">Tháng trước</th>
                        <th className="py-2 text-right">Chênh lệch</th>
                        <th className="py-2 text-right">Cùng kỳ năm trước</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {d.categories.map((c) => (
                        <tr key={c.category_id}>
                          <td className="py-2">{c.name}</td>
                          <td className="py-2 text-right"><Money value={c.current} /></td>
                          <td className="py-2 text-right"><Money value={c.previous} /></td>
                          <td className={clsx('py-2 text-right', c.diff_prev > 0 ? 'text-expense' : c.diff_prev < 0 ? 'text-income' : '')}>
                            <Money value={c.diff_prev} sign /> {c.diff_prev_pct !== null && <span className="text-[11px]">({pct(c.diff_prev_pct)})</span>}
                          </td>
                          <td className="py-2 text-right"><Money value={c.last_year} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <Empty title="Không có dữ liệu chi tiêu để so sánh" />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

function BudgetReport() {
  const [month, setMonth] = useState(todayVN().slice(0, 7));
  const q = useQuery({ queryKey: ['budgets', month], queryFn: () => api.get<{ items: Budget[]; limit: number; spent: number; remaining: number; pct: number | null; level: string }>(`/reports/budget?month=${month}`) });
  const d = q.data;
  return (
    <div>
      <MonthNav month={month} setMonth={setMonth} />
      {q.isLoading && <Loading />}
      {d && (
        <Card title="Kế hoạch so với thực tế" action={<button className="btn-outline btn-sm no-print" onClick={() => download(`/budgets/export?month=${month}&format=xlsx`)}><Download size={14} /> Excel</button>}>
          {!d.items.length ? (
            <Empty title="Chưa có ngân sách tháng này" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-xs text-coffee">
                  <tr>
                    <th className="py-2">Danh mục</th>
                    <th className="py-2 text-right">Hạn mức</th>
                    <th className="py-2 text-right">Thực chi</th>
                    <th className="py-2 text-right">Còn lại</th>
                    <th className="w-40 py-2 pl-4">% sử dụng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.items.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2">{b.category_name}</td>
                      <td className="py-2 text-right"><Money value={b.amount_limit} /></td>
                      <td className="py-2 text-right"><Money value={b.spent} /></td>
                      <td className="py-2 text-right"><Money value={b.remaining} colored={b.remaining < 0} /></td>
                      <td className="py-2 pl-4">
                        <div className="flex items-center gap-2">
                          <Progress value={b.pct ?? 100} tone={levelTone(b.level)} className="flex-1" />
                          <span className="w-12 text-right text-xs">{pct(b.pct)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-2">Tổng</td>
                    <td className="py-2 text-right"><Money value={d.limit} /></td>
                    <td className="py-2 text-right"><Money value={d.spent} /></td>
                    <td className="py-2 text-right"><Money value={d.remaining} colored={d.remaining < 0} /></td>
                    <td className="py-2 pl-4 text-right text-xs">{pct(d.pct)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function SavingsReport() {
  const q = useQuery({ queryKey: ['report-savings'], queryFn: () => api.get<{ goals: Goal[]; target: number; saved: number; progress: number | null }>('/reports/savings') });
  const d = q.data;
  if (q.isLoading) return <Loading />;
  if (!d) return null;
  return (
    <Card title="Tiến độ tiết kiệm">
      <div className="mb-4 flex flex-wrap gap-6">
        <div>
          <div className="text-xs text-coffee">Đã tích lũy</div>
          <Money value={d.saved} className="text-xl font-semibold" />
        </div>
        <div>
          <div className="text-xs text-coffee">Tổng mục tiêu</div>
          <Money value={d.target} className="text-xl font-semibold" />
        </div>
        <div>
          <div className="text-xs text-coffee">Tiến độ chung</div>
          <div className="text-xl font-semibold">{pct(d.progress)}</div>
        </div>
      </div>
      {!d.goals.length && <Empty title="Chưa có mục tiêu" />}
      <ul className="space-y-4">
        {d.goals.map((g) => (
          <li key={g.id}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2">
                <IconBubble name={g.icon} color={g.color} size={26} /> {g.name}
                {g.status === 'COMPLETED' && <Badge tone="income">Hoàn thành</Badge>}
                {g.status === 'PAUSED' && <Badge tone="gold">Tạm dừng</Badge>}
              </span>
              <span className="text-xs text-muted">
                {vnd(g.current_amount)} / {vnd(g.target_amount)} · {pct(g.progress)}
                {g.target_date ? ` · hạn ${dmy(g.target_date)}` : ''}
              </span>
            </div>
            <Progress value={g.progress} tone="bg-gold" />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DebtReport() {
  const q = useQuery({ queryKey: ['report-debts'], queryFn: () => api.get<{ totals: { receivable: number; payable: number; overdue: number }; items: Debt[] }>('/reports/debts') });
  const d = q.data;
  if (q.isLoading) return <Loading />;
  if (!d) return null;
  return (
    <Card title="Công nợ" action={<button className="btn-outline btn-sm no-print" onClick={() => download('/debts/export?format=xlsx')}><Download size={14} /> Excel</button>}>
      <div className="mb-4 flex flex-wrap gap-6">
        <div>
          <div className="text-xs text-coffee">Tổng phải thu</div>
          <Money value={d.totals.receivable} type="income" className="text-xl font-semibold" />
        </div>
        <div>
          <div className="text-xs text-coffee">Tổng phải trả</div>
          <Money value={d.totals.payable} type="expense" className="text-xl font-semibold" />
        </div>
        <div>
          <div className="text-xs text-coffee">Quá hạn</div>
          <div className="text-xl font-semibold">{d.totals.overdue}</div>
        </div>
      </div>
      {!d.items.length ? (
        <Empty title="Không có công nợ" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-coffee">
              <tr>
                <th className="py-2">Đối tượng</th>
                <th className="py-2">Loại</th>
                <th className="py-2 text-right">Gốc</th>
                <th className="py-2 text-right">Đã thanh toán</th>
                <th className="py-2 text-right">Còn lại</th>
                <th className="py-2 pl-3">Hạn</th>
                <th className="py-2">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {d.items.map((x) => (
                <tr key={x.id}>
                  <td className="py-2">{x.person_name}</td>
                  <td className="py-2">{x.debt_type === 'RECEIVABLE' ? 'Phải thu' : 'Phải trả'}</td>
                  <td className="py-2 text-right"><Money value={x.principal_amount} /></td>
                  <td className="py-2 text-right"><Money value={x.paid_amount} /></td>
                  <td className="py-2 text-right font-semibold"><Money value={x.remaining} /></td>
                  <td className={clsx('py-2 pl-3', x.is_overdue && 'text-expense')}>{x.due_date ? dmy(x.due_date) : '—'}</td>
                  <td className="py-2">{x.status === 'OPEN' ? (x.is_overdue ? 'Quá hạn' : 'Đang mở') : x.status === 'PAID' ? 'Đã tất toán' : 'Đã hủy'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Recap() {
  const [month, setMonth] = useState(todayVN().slice(0, 7));
  return (
    <div>
      <MonthNav month={month} setMonth={setMonth} />
      <RecapView month={month} />
    </div>
  );
}
