import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronRight, Coffee, Eye, EyeOff, HandCoins, ImagePlus, PiggyBank, Plus, Scale, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AssetArea, CategoryBars, CumulativeLines, Donut, Gauge, IncomeExpenseBars, WeekdayBars, token } from '@/components/charts';
import { IconBubble } from '@/components/Icon';
import { PeriodFilter, type PeriodValue } from '@/components/PeriodFilter';
import { Badge, Card, Empty, ErrorBox, Loading, Money, Progress, Spinner, StatCard, clsx, levelTone } from '@/components/ui';
import { Avatar, usePhotoPicker } from '@/features/profile/Photos';
import { ThemeArt } from './ThemeArt';
import { KpiTile } from '@/components/KpiTile';
import { CoffeeArt, CrownBadge, PiggyArt } from './PiggyArt';
import { ThemeScene, hasScene } from './ThemeScene';
import { MAIN_SHORTCUTS, ShortcutGrid } from '@/features/more/Shortcuts';
import { useAction } from '@/hooks/data';
import { useSession } from '@/app/session';
import { currentQuote, greeting } from '@/app/themes';
import { api, qs } from '@/lib/api';
import { dmy, FREQ_LABEL, hourVN, pct, vnd } from '@/lib/format';
import { TxRow } from '@/features/transactions/TxRow';
import { useTxForm } from '@/features/transactions/TxFormProvider';
import type { Account, Budget, CategoryBreakdown, Goal, Recurring, SeriesPoint, Transaction } from '@/types';

interface Dashboard {
  range: { from: string; to: string };
  label: string;
  kpi: { total_assets: number; cash_total: number; debt_included: number; savings_included: number; income: number; expense: number; net: number; savings_rate: number | null; receivable: number; payable: number };
  daily: SeriesPoint[];
  daily_granularity: 'day' | 'month';
  monthly: SeriesPoint[];
  expense_by_category: CategoryBreakdown;
  asset_history: { period: string; total: number }[];
  accounts: Account[];
  recent: Transaction[];
  upcoming_recurring: Recurring[];
  budgets_near_limit: Budget[];
  goals: Goal[];
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="px-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{children}</h2>;
}


const SCRIPT_THEMES = ['coffeehouse', 'women83'];

export function DashboardPage() {
  const { status, settings, refresh } = useSession();
  const hide = settings.hide_amounts === 'true';
  const toggleHide = useAction(() => api.put('/settings', { hide_amounts: !hide }), {});
  const cover = settings.cover_photo;
  const banner = !!cover || hasScene(settings.theme);
  const coverPicker = usePhotoPicker('cover');
  const [period, setPeriod] = useState<PeriodValue>({ period: 'this_month' });
  const [trend, setTrend] = useState<'period' | 'months' | 'assets'>('period');
  const nav = useNavigate();
  const openTx = useTxForm();
  const q = useQuery({ queryKey: ['dashboard', period], queryFn: () => api.get<Dashboard>('/dashboard' + qs(period)) });
  const d = q.data;
  const toTx = (extra: Record<string, unknown> = {}) => nav('/transactions' + qs({ from: d?.range.from, to: d?.range.to, ...extra }));
  const quote = useMemo(() => currentQuote(), []);

  return (
    <div className="space-y-4">
      <div className={clsx('card relative overflow-hidden border-0 bg-gradient-to-br from-primary to-deep text-white', !banner && 'ring-1 ring-gold/60 shadow-[0_12px_30px_-12px_rgb(var(--c-deep)/0.6)]')}>
        {cover ? (
          <div className="relative h-40 md:h-56">
            <img src={cover} alt="" className="h-full w-full object-cover" style={{ objectPosition: 'center 35%' }} />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-primary/90 to-transparent" />
          </div>
        ) : hasScene(settings.theme) ? (
          <ThemeScene theme={settings.theme!} />
        ) : (
          <>
            <svg viewBox="0 0 400 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              <path d="M180 0 C260 60 300 40 400 20 V0 Z" fill="#fff" opacity=".06" />
              <path d="M0 220 C120 170 230 210 400 120 V220 Z" fill="#000" opacity=".08" />
              <path d="M0 200 C140 150 250 190 400 100" stroke="#F3D98B" strokeOpacity=".35" strokeWidth="1.2" fill="none" />
            </svg>
            <ThemeArt theme={settings.theme} />
            {settings.theme === 'coffeehouse' ? <CoffeeArt /> : <PiggyArt />}
          </>
        )}
        <button className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur hover:bg-black/45" onClick={coverPicker.open} aria-label="Đổi ảnh bìa" title="Đổi ảnh bìa">
          {coverPicker.busy ? <Spinner /> : <ImagePlus size={17} />}
        </button>
        {coverPicker.input}
        <div className={clsx('relative px-5 pb-5 md:px-6 md:pb-6', banner ? '-mt-10' : 'pt-5 md:pt-6')}>
          <div className={clsx('flex gap-3', banner ? 'flex-col items-start gap-2' : 'items-center')}>
            <span className="relative shrink-0">
              <Avatar size={banner ? 72 : 58} />
              <CrownBadge />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-white/85">Xin chào, {status?.profile?.display_name}</p>
              <h1 className="font-serif text-lg font-semibold leading-snug md:text-2xl">{greeting(hourVN(), settings.theme)}</h1>
            </div>
          </div>
          <p className="mt-2 flex items-start gap-1.5 pr-10 text-[13px] italic text-white/85">
            <span className="-mt-1 font-serif text-2xl font-bold not-italic leading-none text-gold">“</span>
            <span className={clsx(SCRIPT_THEMES.includes(settings.theme ?? '') && 'font-script text-[17px] not-italic leading-snug text-[#F3DFA8]')}>{quote.text}
              <span className="ml-1.5 whitespace-nowrap text-[11px] not-italic text-white/60">— {quote.by}</span>
            </span>
          </p>
          <div className="mt-3 h-px w-40 bg-white/20" />
          <div className="relative mt-3 flex flex-col items-start gap-3">
            <div>
              <div className="text-xs text-white/75">Tổng tài sản tiền hiện tại (VND)</div>
              <div className="flex items-center gap-2">
                <div className="money num text-3xl font-semibold">{d ? vnd(d.kpi.total_assets) : '...'}</div>
                <button className="rounded-full p-1.5 text-white/80 hover:bg-white/15" onClick={() => toggleHide.mutateAsync().then(() => refresh())} aria-label={hide ? 'Hiện số tiền' : 'Ẩn số tiền'}>
                  {hide ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {d && (d.kpi.debt_included !== 0 || d.kpi.savings_included !== 0) && (
                <Link to="/debts" className="money num mt-0.5 block text-[11px] text-white/75">
                  Tiền trong ví {vnd(d.kpi.cash_total)}
                  {d.kpi.debt_included !== 0 && <> · Công nợ {vnd(d.kpi.debt_included, { sign: true })}</>}
                  {d.kpi.savings_included !== 0 && <> · Tiết kiệm {vnd(d.kpi.savings_included, { sign: true })}</>}
                </Link>
              )}
            </div>
            <button className="btn h-11 bg-white px-5 font-semibold text-primary shadow-[0_6px_16px_-6px_rgb(0_0_0/0.35)] hover:bg-cream" onClick={() => openTx()}>
              <Plus size={18} /> Ghi chép
            </button>
          </div>
        </div>
      </div>

      <div className="card p-4 md:p-5">
        <ShortcutGrid items={MAIN_SHORTCUTS} className="md:grid-cols-8" />
      </div>

      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-deep dark:text-ink">
            <CalendarDays size={22} className="text-primary" /> {d?.label ?? 'Tổng quan'}
          </h2>
          <Link to="/reports" className="chip h-9 px-3.5 font-semibold text-primary shadow-sm">
            Xem chi tiết <ChevronRight size={15} />
          </Link>
        </div>
        <PeriodFilter value={period} onChange={setPeriod} />
      </div>

      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {d && (
        <>
          {/* 1. Chỉ số chính: ô màu */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiTile label="Tổng thu" value={d.kpi.income} icon={<ArrowDownLeft size={16} />} from="rgb(var(--c-income))" onClick={() => toTx({ type: 'INCOME' })} />
            <KpiTile label="Tổng chi" value={d.kpi.expense} icon={<ArrowUpRight size={16} />} from="rgb(var(--c-expense))" onClick={() => toTx({ type: 'EXPENSE' })} />
            <KpiTile label="Còn lại (Thu − Chi)" value={d.kpi.net} sign up icon={<Scale size={16} />} from="rgb(var(--c-gold))" onClick={() => toTx()} />
            <div className="card flex items-center gap-3 p-3">
              <Gauge
                value={d.kpi.savings_rate}
                size={74}
                color={(d.kpi.savings_rate ?? 0) >= 20 ? token('income') : (d.kpi.savings_rate ?? 0) > 0 ? token('gold') : token('expense')}
                label={<span className="text-[13px] font-bold">{pct(d.kpi.savings_rate)}</span>}
              />
              <div className="min-w-0">
                <div className="text-xs font-medium text-muted">Tỷ lệ tiết kiệm</div>
                <div className="text-[11px] leading-snug text-muted">{d.kpi.savings_rate === null ? 'Chưa có thu nhập' : '(Thu − Chi) / Thu. Nên ≥ 20%'}</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Người khác nợ mình" value={<Money value={d.kpi.receivable} />} icon={<HandCoins size={16} />} tone="bg-income/10 text-income" onClick={() => nav('/debts?type=RECEIVABLE')} />
            <StatCard label="Mình nợ người khác" value={<Money value={d.kpi.payable} />} icon={<HandCoins size={16} />} tone="bg-expense/10 text-expense" onClick={() => nav('/debts?type=PAYABLE')} />
          </div>

          {/* 2. Phân tích chi tiêu */}
          <SectionLabel>Phân tích chi tiêu</SectionLabel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Cơ cấu chi tiêu">
              {d.expense_by_category.items.length ? (
                <div className="grid items-center gap-3 sm:grid-cols-[180px_1fr]">
                  <Donut
                    data={d.expense_by_category.items}
                    height={180}
                    onPick={(c) => toTx({ type: 'EXPENSE', category_id: c.category_id })}
                    center={
                      <>
                        <span className="text-[11px] text-muted">Tổng chi</span>
                        <span className="money num text-sm font-semibold">{vnd(d.expense_by_category.total)}</span>
                      </>
                    }
                  />
                  <ul className="space-y-1.5">
                    {d.expense_by_category.items.slice(0, 6).map((c) => (
                      <li key={c.category_id}>
                        <button className="flex w-full items-center gap-2 text-left text-sm hover:text-primary" onClick={() => toTx({ type: 'EXPENSE', category_id: c.category_id })}>
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                          <span className="flex-1 truncate">{c.name}</span>
                          <span className="text-xs text-muted">{pct(c.pct)}</span>
                          <Money value={c.amount} className="w-24 text-right text-xs font-medium" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <Empty title="Chưa có khoản chi" />
              )}
            </Card>
            <Card title="Top danh mục chi nhiều nhất">
              {d.expense_by_category.items.length ? (
                <CategoryBars data={d.expense_by_category.items.slice(0, 6)} onPick={(c) => toTx({ type: 'EXPENSE', category_id: c.category_id })} />
              ) : (
                <Empty title="Chưa có khoản chi" />
              )}
            </Card>
          </div>
          {d.daily_granularity === 'day' && d.daily.some((x) => x.income || x.expense) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Thu, chi cộng dồn trong kỳ">
                <CumulativeLines daily={d.daily} />
                <p className="mt-1 text-[11px] text-muted">Đường chi vượt lên trên đường thu nghĩa là đã tiêu nhiều hơn số tiền kiếm được trong kỳ.</p>
              </Card>
              <Card title="Chi theo thứ trong tuần">
                <WeekdayBars daily={d.daily} />
                <p className="mt-1 text-[11px] text-muted">Cộng tất cả các ngày cùng thứ trong kỳ. Cột đậm là ngày chi nhiều nhất.</p>
              </Card>
            </div>
          )}

          {/* 3. Xu hướng */}
          <SectionLabel>Xu hướng</SectionLabel>
          <Card
            title={trend === 'period' ? (d.daily_granularity === 'day' ? 'Thu và chi theo ngày' : 'Thu và chi theo tháng trong kỳ') : trend === 'months' ? 'Thu và chi 12 tháng' : 'Biến động tài sản'}
            action={
              <div className="flex rounded-full bg-latte/50 p-0.5 text-xs">
                {(
                  [
                    ['period', 'Trong kỳ'],
                    ['months', '12 tháng'],
                    ['assets', 'Tài sản'],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} onClick={() => setTrend(k)} className={clsx('rounded-full px-2.5 py-1 font-medium', trend === k ? 'bg-surface text-ink shadow-sm' : 'text-muted')}>
                    {l}
                  </button>
                ))}
              </div>
            }
          >
            {trend === 'period' &&
              (d.daily.some((x) => x.income || x.expense) ? (
                <IncomeExpenseBars data={d.daily} granularity={d.daily_granularity} onPick={(p) => (d.daily_granularity === 'day' ? nav('/transactions' + qs({ from: p.period, to: p.period })) : undefined)} />
              ) : (
                <Empty title="Chưa có giao dịch trong kỳ" text="Ghi khoản thu hoặc chi đầu tiên để thấy biểu đồ." />
              ))}
            {trend === 'months' && <IncomeExpenseBars data={d.monthly} granularity="month" />}
            {trend === 'assets' && <AssetArea data={d.asset_history} />}
          </Card>

          {/* 4. Kế hoạch và danh sách */}
          <SectionLabel>Kế hoạch & sổ sách</SectionLabel>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Ngân sách sắp chạm giới hạn" action={<Link to="/budgets" className="text-xs font-medium text-primary">Ngân sách</Link>}>
              {d.budgets_near_limit.length ? (
                <ul className="space-y-3">
                  {d.budgets_near_limit.map((b) => (
                    <li key={b.id}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <IconBubble name={b.category_icon} color={b.category_color} size={26} />
                          {b.category_name}
                        </span>
                        <span className="text-xs text-muted">
                          <Money value={b.spent} /> / <Money value={b.amount_limit} /> ({pct(b.pct)})
                        </span>
                      </div>
                      <Progress value={b.pct ?? 100} tone={levelTone(b.level)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Các ngân sách tháng này đều dưới 80%. Bạn đang làm rất tốt!</p>
              )}
            </Card>
            <Card title="Mục tiêu tiết kiệm" action={<Link to="/savings" className="text-xs font-medium text-primary">Xem tất cả</Link>}>
              {d.goals.length ? (
                <ul className="space-y-3">
                  {d.goals.map((g) => (
                    <li key={g.id}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <IconBubble name={g.icon} color={g.color} size={26} />
                          <span className="truncate">{g.name}</span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold">{pct(g.progress)}</span>
                      </div>
                      <Progress value={g.progress} tone="bg-gold" />
                      <div className="mt-1 text-[11px] text-muted">
                        <Money value={g.current_amount} /> / <Money value={g.target_amount} />
                        {g.target_date ? ` · hạn ${dmy(g.target_date)}` : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon={<PiggyBank size={32} />} title="Chưa có mục tiêu" action={<Link to="/savings" className="btn-outline btn-sm">Tạo mục tiêu</Link>} />
              )}
            </Card>
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Giao dịch gần nhất" action={<Link to="/transactions" className="text-xs font-medium text-primary">Xem tất cả</Link>} className="xl:col-span-2">
              {d.recent.length ? (
                <div className="-mx-2">
                  {d.recent.map((t) => (
                    <TxRow key={t.id} t={t} onClick={() => nav(`/transactions/${t.id}`)} />
                  ))}
                </div>
              ) : (
                <Empty icon={<Coffee size={36} />} title="Chưa có giao dịch nào" text="Bắt đầu bằng ly cà phê sáng nay nhé." action={<button className="btn-primary" onClick={() => openTx()}>Ghi chép đầu tiên</button>} />
              )}
            </Card>
            <div className="space-y-4">
              <Card title="Tài khoản" action={<Link to="/accounts" className="text-xs font-medium text-primary">Quản lý</Link>}>
                <ul className="space-y-2">
                  {d.accounts.map((a) => (
                    <li key={a.id}>
                      <Link to={`/accounts/${a.id}`} className="flex items-center gap-3 rounded-xl p-1 hover:bg-latte/40">
                        <IconBubble name={a.icon} color={a.color} size={32} />
                        <span className="flex-1 truncate text-sm">{a.name}</span>
                        <Money value={a.balance} className="text-sm font-semibold" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card title="Sắp đến hạn" action={<Link to="/recurring" className="text-xs font-medium text-primary">Định kỳ</Link>}>
                {d.upcoming_recurring.length ? (
                  <ul className="space-y-2">
                    {d.upcoming_recurring.map((r) => (
                      <li key={r.id} className="flex items-center gap-3">
                        <IconBubble name={r.category_icon} color={r.category_color} size={32} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm">{r.title}</div>
                          <div className="text-[11px] text-muted">
                            {dmy(r.next_due_date)} · {FREQ_LABEL[r.frequency]}
                          </div>
                        </div>
                        <div className="text-right">
                          <Money value={r.amount} type={r.transaction_type === 'INCOME' ? 'income' : 'expense'} className="text-sm font-semibold" />
                          {r.is_due && <div><Badge tone="warning">Chờ xác nhận</Badge></div>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">Không có khoản định kỳ nào trong 7 ngày tới.</p>
                )}
              </Card>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <Wallet size={12} /> Số liệu tính từ giao dịch hợp lệ trong database. Thu/chi không gồm chuyển tiền nội bộ và dòng tiền công nợ.
          </p>
        </>
      )}
    </div>
  );
}
