import { useState } from 'react';
import { clsx } from './ui';

export interface PeriodValue {
  period: string;
  from?: string;
  to?: string;
}

const OPTIONS = [
  { value: 'this_month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'quarter', label: 'Quý này' },
  { value: 'year', label: 'Năm nay' },
  { value: 'custom', label: 'Tùy chọn' },
];

export function PeriodFilter({ value, onChange }: { value: PeriodValue; onChange: (v: PeriodValue) => void }) {
  const [from, setFrom] = useState(value.from ?? '');
  const [to, setTo] = useState(value.to ?? '');
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {OPTIONS.map((o) => (
        <button key={o.value} className={clsx('chip', value.period === o.value && 'chip-active')} onClick={() => onChange(o.value === 'custom' ? { period: 'custom', from: from || undefined, to: to || undefined } : { period: o.value })}>
          {o.label}
        </button>
      ))}
      {value.period === 'custom' && (
        <div className="flex items-center gap-1.5">
          <input type="date" className="input h-8 w-[150px] text-xs" value={from} onChange={(e) => { setFrom(e.target.value); if (to) onChange({ period: 'custom', from: e.target.value, to }); }} />
          <span className="text-muted">–</span>
          <input type="date" className="input h-8 w-[150px] text-xs" value={to} onChange={(e) => { setTo(e.target.value); if (from) onChange({ period: 'custom', from, to: e.target.value }); }} />
        </div>
      )}
    </div>
  );
}
