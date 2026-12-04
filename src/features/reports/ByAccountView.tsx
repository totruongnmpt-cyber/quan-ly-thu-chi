import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconBubble } from '@/components/Icon';
import { PeriodFilter, type PeriodValue } from '@/components/PeriodFilter';
import { Card, Empty, ErrorBox, Loading, Money } from '@/components/ui';
import type { AccountFlow } from '@/features/accounts/AccountReport';
import { api, qs } from '@/lib/api';
import { ACCOUNT_TYPE_LABEL, dmy } from '@/lib/format';

/** Thu chi theo từng tài khoản trong kỳ; bấm một dòng để xem báo cáo riêng của tài khoản. */
export function ByAccountView() {
  const [period, setPeriod] = useState<PeriodValue>({ period: 'this_month' });
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['report-accounts', period], queryFn: () => api.get<{ range: { from: string; to: string; label: string }; items: AccountFlow[] }>('/reports/accounts' + qs(period)) });
  const items = (q.data?.items ?? []).filter((a) => a.is_active || a.tx_count > 0);
  const sum = (k: keyof AccountFlow) => items.reduce((s, a) => s + (a[k] as number), 0);
  const maxFlow = Math.max(1, ...items.map((a) => Math.max(a.income, a.expense)));
  return (
    <div className="space-y-4">
      <Card className="no-print">
        <PeriodFilter value={period} onChange={setPeriod} />
      </Card>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && (
        <>
          <h2 className="section-title">
            {q.data.range.label} <span className="text-sm font-normal text-muted">({dmy(q.data.range.from)} – {dmy(q.data.range.to)})</span>
          </h2>
          {!items.length && <Empty title="Chưa có tài khoản" />}
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((a) => (
              <button key={a.account_id} className="card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-pop" onClick={() => nav(`/accounts/${a.account_id}`)}>
                <div className="flex items-center gap-3">
                  <IconBubble name={a.icon} color={a.color} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{a.name}</div>
                    <div className="text-[11px] text-muted">{ACCOUNT_TYPE_LABEL[a.account_type] ?? a.account_type} · {a.tx_count} giao dịch</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-muted">Cuối kỳ</div>
                    <Money value={a.closing} className="text-sm font-semibold" />
                  </div>
                  <ChevronRight size={16} className="text-muted" />
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  {(
                    [
                      ['Thu', a.income, 'income'],
                      ['Chi', a.expense, 'expense'],
                    ] as const
                  ).map(([label, v, tone]) => (
                    <div key={label} className="flex items-center gap-2">
                      <span className="w-6 text-muted">{label}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-latte/60">
                        <span className="block h-full rounded-full" style={{ width: `${(v / maxFlow) * 100}%`, background: `rgb(var(--c-${tone}))` }} />
                      </span>
                      <Money value={v} type={tone} className="w-28 text-right font-semibold" />
                    </div>
                  ))}
                </div>
                {(a.transfer_in || a.transfer_out) > 0 && (
                  <div className="mt-2 text-[11px] text-muted">
                    Chuyển vào <Money value={a.transfer_in} /> · Chuyển ra <Money value={a.transfer_out} />
                  </div>
                )}
              </button>
            ))}
          </div>
          <Card>
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                <div className="text-xs text-muted">Tổng thu</div>
                <Money value={sum('income')} type="income" className="font-semibold" />
              </div>
              <div>
                <div className="text-xs text-muted">Tổng chi</div>
                <Money value={sum('expense')} type="expense" className="font-semibold" />
              </div>
              <div>
                <div className="text-xs text-muted">Thu − Chi</div>
                <Money value={sum('income') - sum('expense')} colored sign className="font-semibold" />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted">Đơn vị: đồng. Tổng thu/chi các tài khoản khớp với tab Tổng hợp. Chuyển khoản nội bộ không tính là thu hay chi.</p>
          </Card>
        </>
      )}
    </div>
  );
}
