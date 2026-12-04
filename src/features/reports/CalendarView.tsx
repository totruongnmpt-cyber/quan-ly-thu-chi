import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, ErrorBox, Loading, Money, clsx } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { addMonthsYM, compact, monthLabel, todayVN } from '@/lib/format';
import type { SeriesPoint, Summary } from '@/types';

const WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Lịch tháng: mỗi ô là một ngày, ghi tổng thu (xanh) và tổng chi (hồng). Bấm vào ngày để xem giao dịch. */
export function CalendarView() {
  const [month, setMonth] = useState(todayVN().slice(0, 7));
  const nav = useNavigate();
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = `${month}-01`;
  const to = `${month}-${String(days).padStart(2, '0')}`;
  const q = useQuery({
    queryKey: ['calendar', month],
    queryFn: () => api.get<{ summary: Summary; series: SeriesPoint[] }>('/reports' + qs({ period: 'custom', from, to })),
  });
  const byDay = new Map((q.data?.series ?? []).map((p) => [p.period, p]));
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // thứ Hai là cột đầu
  const today = todayVN();
  const s = q.data?.summary;
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <button className="btn-ghost h-9 w-9 rounded-full p-0" onClick={() => setMonth(addMonthsYM(month, -1))} aria-label="Tháng trước">
          <ChevronLeft size={18} />
        </button>
        <span className="font-serif text-lg font-semibold">{monthLabel(month)}</span>
        <button className="btn-ghost h-9 w-9 rounded-full p-0" onClick={() => setMonth(addMonthsYM(month, 1))} aria-label="Tháng sau">
          <ChevronRight size={18} />
        </button>
      </div>
      {q.error && <ErrorBox error={q.error} />}
      <div className="mb-3 grid grid-cols-3 divide-x divide-line rounded-2xl bg-latte/40 py-2 text-center">
        <div>
          <div className="text-[11px] text-muted">Tổng thu</div>
          <Money value={s?.income ?? 0} type="income" className="text-sm font-semibold" />
        </div>
        <div>
          <div className="text-[11px] text-muted">Tổng chi</div>
          <Money value={s?.expense ?? 0} type="expense" className="text-sm font-semibold" />
        </div>
        <div>
          <div className="text-[11px] text-muted">Chênh lệch</div>
          <Money value={(s?.income ?? 0) - (s?.expense ?? 0)} colored sign className="text-sm font-semibold" />
        </div>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : (
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEK.map((w) => (
            <div key={w} className="py-1 text-[11px] font-medium text-muted">
              {w}
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <div key={'e' + i} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, '0')}`;
            const p = byDay.get(d);
            return (
              <button
                key={d}
                onClick={() => nav('/transactions' + qs({ from: d, to: d }))}
                className={clsx('flex min-h-[58px] flex-col items-stretch rounded-xl border p-1 text-left transition hover:border-primary/50', d === today ? 'border-primary bg-primary/5' : 'border-line/70 bg-surface')}
              >
                <span className={clsx('text-[11px]', d === today ? 'font-bold text-primary' : 'text-muted')}>{i + 1}</span>
                {!!p?.income && <span className="money num truncate text-[10px] font-medium text-income">+{compact(p.income)}</span>}
                {!!p?.expense && <span className="money num truncate text-[10px] font-medium text-expense">-{compact(p.expense)}</span>}
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted">Đơn vị: VND, k = nghìn đồng, tr = triệu đồng. Chuyển tiền nội bộ không tính vào thu chi. Bấm một ngày để xem chi tiết.</p>
    </Card>
  );
}
