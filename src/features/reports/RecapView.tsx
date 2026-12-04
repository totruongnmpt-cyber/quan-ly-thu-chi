import { useQuery } from '@tanstack/react-query';
import { Coffee, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { IconBubble } from '@/components/Icon';
import { Card, ErrorBox, Loading, Money, Progress } from '@/components/ui';
import { api } from '@/lib/api';
import { monthLabel, pct, vnd } from '@/lib/format';
import { TxRow } from '@/features/transactions/TxRow';
import type { CategoryBreakdown, Summary, Transaction } from '@/types';

interface RecapData extends Summary {
  month: string;
  previous: Summary;
  diff: { income: number; expense: number; net: number };
  top_categories: CategoryBreakdown['items'];
  top_income_sources: CategoryBreakdown['items'];
  big_transactions: Transaction[];
  goals: { id: number; name: string; icon: string; color: string; target_amount: number; current_amount: number; status: string; month_change: number }[];
  insights: string[];
  message: string;
}

function Delta({ value, inverse }: { value: number; inverse?: boolean }) {
  if (!value) return <span className="text-[11px] text-muted">bằng tháng trước</span>;
  const good = inverse ? value < 0 : value > 0;
  return (
    <span className={`text-[11px] ${good ? 'text-income' : 'text-expense'}`}>
      {value > 0 ? '▲' : '▼'} {vnd(Math.abs(value))} so với tháng trước
    </span>
  );
}

export function RecapView({ month }: { month: string }) {
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['recap', month], queryFn: () => api.get<RecapData>(`/reports/recap?month=${month}`) });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const r = q.data!;
  return (
    <div className="space-y-5">
      <div className="card relative overflow-hidden bg-gradient-to-br from-deep to-primary p-6 text-white">
        <Coffee className="absolute -bottom-6 -right-6 text-white/10" size={160} strokeWidth={1} />
        <div className="text-xs uppercase tracking-[0.2em] text-gold">Monthly Recap</div>
        <h2 className="mt-1 font-serif text-2xl font-semibold">{monthLabel(month)}</h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/90">{r.message}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <div className="text-xs text-coffee">Tổng thu</div>
          <Money value={r.income} type="income" className="text-lg font-semibold" />
          <div>
            <Delta value={r.diff.income} />
          </div>
        </Card>
        <Card>
          <div className="text-xs text-coffee">Tổng chi</div>
          <Money value={r.expense} type="expense" className="text-lg font-semibold" />
          <div>
            <Delta value={r.diff.expense} inverse />
          </div>
        </Card>
        <Card>
          <div className="text-xs text-coffee">Dòng tiền ròng</div>
          <Money value={r.net} colored sign className="text-lg font-semibold" />
          <div>
            <Delta value={r.diff.net} />
          </div>
        </Card>
        <Card>
          <div className="text-xs text-coffee">Tỷ lệ tiết kiệm</div>
          <div className="text-lg font-semibold">{pct(r.savings_rate)}</div>
          <div className="text-[11px] text-muted">Tháng trước: {pct(r.previous.savings_rate)}</div>
        </Card>
      </div>
      {r.insights.length > 0 && (
        <Card title="Điểm nhấn trong tháng">
          <ul className="space-y-2">
            {r.insights.map((s, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <Sparkles size={16} className="mt-0.5 shrink-0 text-gold" /> {s}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Danh mục chi lớn nhất">
          {!r.top_categories.length && <p className="text-sm text-muted">Chưa có khoản chi.</p>}
          <ul className="space-y-3">
            {r.top_categories.map((c) => (
              <li key={c.category_id}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <IconBubble name={c.icon} color={c.color} size={26} /> {c.name}
                  </span>
                  <span>
                    <Money value={c.amount} className="font-semibold" /> <span className="text-xs text-muted">({pct(c.pct)})</span>
                  </span>
                </div>
                <Progress value={c.pct} tone="bg-expense" height={6} />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Giao dịch có giá trị lớn">
          {!r.big_transactions.length && <p className="text-sm text-muted">Chưa có khoản chi.</p>}
          <div className="-mx-2">
            {r.big_transactions.map((t) => (
              <TxRow key={t.id} t={t} onClick={() => nav(`/transactions/${t.id}`)} />
            ))}
          </div>
        </Card>
      </div>
      <Card title="Mục tiêu tiết kiệm trong tháng">
        {!r.goals.length && <p className="text-sm text-muted">Chưa có mục tiêu tiết kiệm.</p>}
        <ul className="space-y-3">
          {r.goals.map((g) => (
            <li key={g.id}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2">
                  <IconBubble name={g.icon} color={g.color} size={26} /> {g.name}
                </span>
                <span className="text-xs text-muted">
                  {g.month_change > 0 ? `+${vnd(g.month_change)} trong tháng · ` : g.month_change < 0 ? `${vnd(g.month_change)} trong tháng · ` : 'Chưa góp trong tháng · '}
                  {pct(Math.round((g.current_amount * 1000) / g.target_amount) / 10)}
                </span>
              </div>
              <Progress value={(g.current_amount * 100) / g.target_amount} tone="bg-gold" height={6} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
