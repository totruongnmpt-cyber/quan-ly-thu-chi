import { useQuery } from '@tanstack/react-query';
import { Banknote, ChevronRight, HandCoins, Landmark, PiggyBank, Smartphone, Wallet, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PeriodFilter, type PeriodValue } from '@/components/PeriodFilter';
import { Card, Empty, ErrorBox, Loading, Money } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { ACCOUNT_TYPE_LABEL } from '@/lib/format';

interface NetWorth {
  assets: { account_type: string; total: number; count: number }[];
  receivable: number;
  payable: number;
  negative_accounts: number;
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
}

const TYPE_ICON: Record<string, [LucideIcon, string]> = {
  CASH: [Banknote, '#4F6B3F'],
  BANK: [Landmark, '#44658F'],
  EWALLET: [Smartphone, '#B65E5A'],
  SAVINGS: [PiggyBank, '#9A6B22'],
  OTHER: [Wallet, '#5A524B'],
};

function Line({ icon: Icon, color, label, value, to }: { icon: LucideIcon; color: string; label: string; value: number; to: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 py-3 hover:bg-latte/30">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: color + '22', color }}>
        <Icon size={20} />
      </span>
      <span className="flex-1 text-sm">{label}</span>
      <Money value={value} className="text-sm font-semibold" />
      <ChevronRight size={16} className="text-muted" />
    </Link>
  );
}

/** Tài chính hiện tại: (1) Tổng có − (2) Tổng nợ. */
export function NetWorthView() {
  const q = useQuery({ queryKey: ['net-worth'], queryFn: () => api.get<NetWorth>('/reports/net-worth') });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const d = q.data!;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card overflow-hidden border-0 bg-gradient-to-br from-primary to-deep p-5 text-center text-white">
        <div className="text-sm text-white/80">Tài chính hiện tại = (1) − (2)</div>
        <Money value={d.net_worth} className="mt-1 block text-3xl font-semibold" />
        <div className="mt-4 grid grid-cols-2 gap-3 text-left">
          <div className="rounded-2xl bg-white/15 p-3">
            <div className="text-xs text-white/75">(1) Tổng có</div>
            <Money value={d.total_assets} className="text-lg font-semibold" />
          </div>
          <div className="rounded-2xl bg-white/15 p-3">
            <div className="text-xs text-white/75">(2) Tổng nợ</div>
            <Money value={d.total_liabilities} className="text-lg font-semibold" />
          </div>
        </div>
      </div>
      <Card title="(1) Tổng có">
        <div className="divide-y divide-line">
          {d.assets.map((a) => {
            const [Icon, color] = TYPE_ICON[a.account_type] ?? TYPE_ICON.OTHER;
            return <Line key={a.account_type} icon={Icon} color={color} label={`${ACCOUNT_TYPE_LABEL[a.account_type] ?? a.account_type} (${a.count})`} value={a.total} to="/accounts" />;
          })}
          <Line icon={HandCoins} color="#3A7570" label="Cho vay (người khác nợ mình)" value={d.receivable} to="/debts?type=RECEIVABLE" />
        </div>
      </Card>
      <Card title="(2) Tổng nợ">
        <div className="divide-y divide-line">
          <Line icon={HandCoins} color="#B65E5A" label="Đi vay (mình nợ người khác)" value={d.payable} to="/debts?type=PAYABLE" />
          {d.negative_accounts > 0 && <Line icon={Wallet} color="#B65E5A" label="Tài khoản đang âm (thẻ tín dụng...)" value={d.negative_accounts} to="/accounts" />}
        </div>
      </Card>
      <p className="text-[11px] text-muted">Đơn vị: VND. Số dư tài khoản tính đến hôm nay. Cho vay/đi vay lấy số còn lại của các khoản đang mở.</p>
    </div>
  );
}

/** Thu chi theo đối tượng (ô "Nơi chi / người nhận" hoặc "Người/nguồn chuyển"). */
export function CounterpartyView() {
  const [period, setPeriod] = useState<PeriodValue>({ period: 'this_month' });
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['counterparty', period], queryFn: () => api.get<{ range: { from: string; to: string; label: string }; items: { name: string; income: number; expense: number; count: number }[] }>('/reports/counterparty' + qs(period)) });
  return (
    <Card title={q.data?.range.label ?? 'Đối tượng thu/chi'} action={<PeriodFilter value={period} onChange={setPeriod} />}>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && !q.data.items.length && <Empty title="Chưa có đối tượng nào" text="Khi ghi chép, điền ô “Nơi chi / người nhận” hoặc “Người/nguồn chuyển” (ví dụ: Mẹ, Shopee, Cty ABC) để xem tổng thu chi theo từng đối tượng." />}
      {!!q.data?.items.length && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2">Đối tượng</th>
                <th className="py-2 text-right">Thu</th>
                <th className="py-2 text-right">Chi</th>
                <th className="py-2 text-right">Số GD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {q.data.items.map((r) => (
                <tr key={r.name} className="cursor-pointer hover:bg-latte/30" onClick={() => nav('/transactions' + qs({ q: r.name, from: q.data!.range.from, to: q.data!.range.to }))}>
                  <td className="py-2.5 font-medium">{r.name}</td>
                  <td className="py-2.5 text-right"><Money value={r.income} type="income" /></td>
                  <td className="py-2.5 text-right"><Money value={r.expense} type="expense" /></td>
                  <td className="num py-2.5 text-right text-muted">{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
