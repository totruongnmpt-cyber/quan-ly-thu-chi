import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, shortMonth, vnd } from '@/lib/format';
import type { SeriesPoint } from '@/types';

/** Đọc màu token hiện tại (để biểu đồ đổi theo theme). */
export function token(name: string, alpha = 1) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim().split(/\s+/).join(',');
  return alpha === 1 ? `rgb(${v})` : `rgba(${v},${alpha})`;
}

const axis = { fontSize: 11, fill: 'rgb(var(--c-muted))' };
const tooltipStyle = { fontSize: 12 };
const fmtTip = (v: unknown) => vnd(Number(v));

export function IncomeExpenseBars({ data, granularity, height = 240, onPick }: { data: SeriesPoint[]; granularity: 'day' | 'month'; height?: number; onPick?: (p: SeriesPoint) => void }) {
  const label = (p: string) => (granularity === 'day' ? p.slice(8) : shortMonth(p));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={2} onClick={(s) => { const p = (s as { activePayload?: { payload: SeriesPoint }[] })?.activePayload?.[0]?.payload; if (p && onPick) onPick(p); }}>
        <CartesianGrid vertical={false} stroke={token('line')} />
        <XAxis dataKey="period" tickFormatter={label} tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tickFormatter={compact} tick={axis} axisLine={false} tickLine={false} width={48} />
        <Tooltip formatter={fmtTip} labelFormatter={(l) => (granularity === 'day' ? String(l).split('-').reverse().join('/') : shortMonth(String(l)))} contentStyle={tooltipStyle} cursor={{ fill: token('latte', 0.4) }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="income" name="Thu" fill={token('income')} radius={[4, 4, 0, 0]} maxBarSize={22} cursor={onPick ? 'pointer' : undefined} />
        <Bar dataKey="expense" name="Chi" fill={token('expense')} radius={[4, 4, 0, 0]} maxBarSize={22} cursor={onPick ? 'pointer' : undefined} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 220, onPick, center }: { data: { name: string; amount: number; color: string; category_id?: number }[]; height?: number; onPick?: (d: { category_id?: number }) => void; center?: React.ReactNode }) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="amount" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={1.5} stroke="none" onClick={(d) => onPick?.(d as { category_id?: number })} cursor={onPick ? 'pointer' : undefined}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
          <Tooltip formatter={fmtTip} contentStyle={tooltipStyle} />
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
}

export function AssetArea({ data, height = 220, granularity = 'month', name = 'Tổng tài sản' }: { data: { period: string; total: number }[]; height?: number; granularity?: 'day' | 'month'; name?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="assetFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={token('primary')} stopOpacity={0.28} />
            <stop offset="100%" stopColor={token('primary')} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={token('line')} />
        <XAxis dataKey="period" tickFormatter={(p) => (granularity === 'day' ? String(p).slice(8) : shortMonth(p))} tick={axis} axisLine={false} tickLine={false} minTickGap={8} />
        <YAxis tickFormatter={compact} tick={axis} axisLine={false} tickLine={false} width={48} />
        <Tooltip formatter={fmtTip} labelFormatter={(l) => (granularity === 'day' ? String(l).split('-').reverse().join('/') : shortMonth(String(l)))} contentStyle={tooltipStyle} />
        <Area type="monotone" dataKey="total" name={name} stroke={token('primary')} strokeWidth={2} fill="url(#assetFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CompareBars({ data, height = 260 }: { data: { name: string; current: number; previous: number; last_year?: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={token('line')} />
        <XAxis type="number" tickFormatter={compact} tick={axis} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={axis} width={110} axisLine={false} tickLine={false} />
        <Tooltip formatter={fmtTip} contentStyle={tooltipStyle} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="current" name="Tháng này" fill={token('primary')} radius={[0, 4, 4, 0]} maxBarSize={12} />
        <Bar dataKey="previous" name="Tháng trước" fill={token('gold')} radius={[0, 4, 4, 0]} maxBarSize={12} />
        {data.some((d) => d.last_year) && <Bar dataKey="last_year" name="Cùng kỳ năm trước" fill={token('rose')} radius={[0, 4, 4, 0]} maxBarSize={12} />}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Thanh ngang: top danh mục chi, mỗi thanh một màu theo danh mục. */
export function CategoryBars({ data, height, onPick }: { data: { name: string; amount: number; color: string; category_id?: number }[]; height?: number; onPick?: (d: { category_id?: number }) => void }) {
  const h = height ?? Math.max(120, data.length * 36 + 16);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 52, left: 0, bottom: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" width={104} tick={{ ...axis, fill: 'rgb(var(--c-ink))' }} axisLine={false} tickLine={false} tickFormatter={(v: string) => (v.length > 15 ? v.slice(0, 14) + '…' : v)} />
        <Tooltip formatter={fmtTip} contentStyle={tooltipStyle} cursor={{ fill: token('latte', 0.4) }} />
        <Bar dataKey="amount" name="Đã chi" radius={[0, 8, 8, 0]} maxBarSize={20} label={{ position: 'right', formatter: (v: unknown) => compact(Number(v)), fontSize: 11, fill: 'rgb(var(--c-muted))' }} onClick={(d) => onPick?.(d as { category_id?: number })} cursor={onPick ? 'pointer' : undefined}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

const WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
/** Chi tiêu theo thứ trong tuần (cộng dồn các ngày trong kỳ). Ngày cao nhất tô đậm. */
export function WeekdayBars({ daily, height = 180 }: { daily: SeriesPoint[]; height?: number }) {
  const sums = WEEK.map((name) => ({ name, expense: 0 }));
  for (const p of daily) {
    const [y, m, d] = p.period.split('-').map(Number);
    const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
    sums[wd].expense += p.expense;
  }
  const max = Math.max(...sums.map((x) => x.expense));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={sums} margin={{ top: 16, right: 4, left: -8, bottom: 0 }}>
        <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
        <YAxis hide />
        <Tooltip formatter={fmtTip} contentStyle={tooltipStyle} cursor={{ fill: token('latte', 0.4) }} />
        <Bar dataKey="expense" name="Đã chi" radius={[8, 8, 8, 8]} maxBarSize={28} label={{ position: 'top', formatter: (v: unknown) => (Number(v) ? compact(Number(v)) : ''), fontSize: 10, fill: 'rgb(var(--c-muted))' }}>
          {sums.map((x, i) => (
            <Cell key={i} fill={x.expense === max && max > 0 ? token('expense') : token('rose', 0.55)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Thu và chi cộng dồn theo ngày trong kỳ: nhìn ngay ngày nào chi vượt thu. */
export function CumulativeLines({ daily, height = 200 }: { daily: SeriesPoint[]; height?: number }) {
  let inc = 0;
  let exp = 0;
  const data = daily.map((p) => ({ period: p.period, income: (inc += p.income), expense: (exp += p.expense) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={token('line')} />
        <XAxis dataKey="period" tickFormatter={(p) => String(p).slice(8)} tick={axis} axisLine={false} tickLine={false} minTickGap={12} />
        <YAxis tickFormatter={compact} tick={axis} axisLine={false} tickLine={false} width={48} />
        <Tooltip formatter={fmtTip} labelFormatter={(l) => String(l).split('-').reverse().join('/')} contentStyle={tooltipStyle} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="income" name="Thu lũy kế" stroke={token('income')} strokeWidth={2.5} dot={false} />
        <Line type="monotone" dataKey="expense" name="Chi lũy kế" stroke={token('expense')} strokeWidth={2.5} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Đồng hồ phần trăm (0–100%). */
export function Gauge({ value, color, size = 120, label }: { value: number | null; color: string; size?: number; label?: React.ReactNode }) {
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart innerRadius="74%" outerRadius="100%" data={[{ v }]} startAngle={90} endAngle={-270}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="v" cornerRadius={20} fill={color} background={{ fill: token('latte', 0.7) }} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{label}</div>
    </div>
  );
}
