import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Download, Landmark, Scale } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AssetArea, IncomeExpenseBars } from '@/components/charts';
import { Card, ErrorBox, Loading, Money, clsx } from '@/components/ui';
import { KpiTile } from '@/components/KpiTile';
import { CategoryCard, MonthNav } from '@/features/reports/ReportsPage';
import { TxRow } from '@/features/transactions/TxRow';
import { api, download, qs } from '@/lib/api';
import { dmy, pct, todayVN } from '@/lib/format';
import type { CategoryBreakdown, SeriesPoint, Transaction } from '@/types';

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

interface AccountReportData {
  range: { from: string; to: string; label: string };
  flow: AccountFlow;
  granularity: 'day' | 'month';
  series: SeriesPoint[];
  balance: { period: string; total: number }[];
  expense_by_category: CategoryBreakdown;
  income_by_category: CategoryBreakdown;
  top_expenses: Transaction[];
}

/** Báo cáo thu chi riêng của một tài khoản, xem theo từng tháng. */
export function AccountReport({ accountId }: { accountId: number }) {
  const [month, setMonth] = useState(todayVN().slice(0, 7));
  const nav = useNavigate();
  const params = { period: `month:${month}` };
  const q = useQuery({ queryKey: ['account-report', accountId, month], queryFn: () => api.get<AccountReportData>(`/reports/account/${accountId}` + qs(params)) });
  const r = q.data;
  const drill = (extra: Record<string, unknown>) => nav('/transactions' + qs({ from: r?.range.from, to: r?.range.to, account_id: accountId, ...extra }));
  const f = r?.flow;
  const net = f ? f.income - f.expense : 0;
  const rate = f && f.income > 0 ? Math.round((net / f.income) * 1000) / 10 : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonthNav month={month} setMonth={setMonth} />
        {r && (
          <button className="btn-outline btn-sm mb-4 no-print" onClick={() => download('/transactions/export' + qs({ from: r.range.from, to: r.range.to, account_id: accountId, format: 'xlsx' }))}>
            <Download size={14} /> Xuất Excel tháng
          </button>
        )}
      </div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {r && f && (
        <>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
            <KpiTile label="Thu" value={f.income} icon={<ArrowDownLeft size={16} />} variant="solid" from="rgb(var(--c-income))" onClick={() => drill({ type: 'INCOME' })} />
            <KpiTile label="Chi" value={f.expense} icon={<ArrowUpRight size={16} />} variant="solid" from="rgb(var(--c-expense))" onClick={() => drill({ type: 'EXPENSE' })} />
            <KpiTile label="Thu − Chi" value={net} sign up variant="solid" icon={<Scale size={16} />} from="rgb(var(--c-gold))" onClick={() => drill({})} />
          </div>
          <p className="-mt-1 border-l-[3px] border-primary pl-2 text-[11px] text-muted">
            {r.range.label} ({dmy(r.range.from)} – {dmy(r.range.to)}) · {f.tx_count} giao dịch · Tỷ lệ giữ lại {pct(rate)}. Đơn vị: đồng.
          </p>

          <Card title="Dòng tiền của tài khoản" band={<Landmark size={20} />}>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {(
                  [
                    ['Số dư đầu tháng', f.opening, 'font-semibold', true],
                    ['+ Thu', f.income, 'text-income', true],
                    ['− Chi', -f.expense, 'text-expense', true],
                    ['+ Nhận chuyển khoản từ tài khoản khác', f.transfer_in, '', f.transfer_in !== 0],
                    ['− Chuyển sang tài khoản khác', -f.transfer_out, '', f.transfer_out !== 0],
                    ['+ Tiền vào từ công nợ (đi vay, thu nợ)', f.debt_in, '', f.debt_in !== 0],
                    ['− Tiền ra cho công nợ (cho vay, trả nợ)', -f.debt_out, '', f.debt_out !== 0],
                    ['Số dư cuối tháng', f.closing, 'font-semibold', true],
                  ] as [string, number, string, boolean][]
                )
                  .filter((x) => x[3])
                  .map(([k, v, cls]) => (
                    <tr key={k}>
                      <td className="py-2 text-muted">{k}</td>
                      <td className={clsx('py-2 text-right', cls)}>
                        <Money value={v} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-muted">Cuối tháng = Đầu tháng + Thu − Chi ± Chuyển khoản ± Công nợ. Chuyển khoản giữa các tài khoản của mình không tính là thu hay chi.</p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Thu chi theo ngày">
              <IncomeExpenseBars data={r.series} granularity={r.granularity} height={210} onPick={(p) => drill(r.granularity === 'day' ? { from: p.period, to: p.period } : { from: p.period + '-01', to: p.period + '-31' })} />
            </Card>
            <Card title="Số dư theo ngày">
              <AssetArea data={r.balance} granularity={r.granularity} height={210} name="Số dư" />
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <CategoryCard title="Chi theo danh mục" data={r.expense_by_category} onPick={(id) => drill({ type: 'EXPENSE', category_id: id })} />
            <CategoryCard title="Thu theo nguồn" data={r.income_by_category} onPick={(id) => drill({ type: 'INCOME', category_id: id })} />
          </div>

          <Card title="Khoản chi lớn nhất trong tháng">
            {r.top_expenses.length ? (
              <div className="-mx-2">
                {r.top_expenses.map((t) => (
                  <TxRow key={t.id} t={t} onClick={() => nav(`/transactions/${t.id}`)} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">Không có khoản chi trong tháng.</p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
