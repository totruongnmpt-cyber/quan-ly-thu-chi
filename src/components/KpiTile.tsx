import { vnd } from '@/lib/format';

/** Biểu đồ cột nhỏ trang trí ở góc ô. */
function Bars({ color, up }: { color: string; up?: boolean }) {
  return (
    <svg viewBox="0 0 64 44" className="pointer-events-none absolute right-3 top-3 h-8 w-12" aria-hidden>
      {[10, 18, 26, 36].map((h, i) => (
        <rect key={i} x={4 + i * 15} y={42 - h} width="10" height={h} rx="2.5" fill={color} opacity={0.2 + i * 0.12} />
      ))}
      {up && <path d="M4 26 L22 18 L36 22 L58 4 M50 4 H58 V12" stroke={color} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />}
    </svg>
  );
}

/**
 * Ô chỉ số.
 * soft: nền màu nhạt bóng, số tô màu (Tổng quan). solid: nền màu đậm bóng, chữ trắng (báo cáo tài khoản).
 */
export function KpiTile({ label, value, icon, from, sign, onClick, variant = 'soft', up }: { label: string; value: number; icon: React.ReactNode; from: string; to?: string; sign?: boolean; onClick?: () => void; variant?: 'soft' | 'solid'; up?: boolean }) {
  const solid = variant === 'solid';
  const bg = solid
    ? `linear-gradient(135deg, color-mix(in srgb, ${from} 82%, white) 0%, ${from} 45%, color-mix(in srgb, ${from} 78%, black) 100%)`
    : `linear-gradient(135deg, color-mix(in srgb, ${from} 5%, white) 0%, color-mix(in srgb, ${from} 15%, white) 100%)`;
  return (
    <button
      onClick={onClick}
      className="glossy relative overflow-hidden rounded-card p-3.5 text-left transition active:scale-[0.98]"
      style={{ background: bg, border: `1px solid color-mix(in srgb, ${from} ${solid ? 60 : 22}%, white)`, ['--glow' as string]: `color-mix(in srgb, ${from} ${solid ? 55 : 30}%, transparent)` }}
    >
      {solid && <span className="pointer-events-none absolute -right-10 -top-16 h-36 w-48 rotate-[-18deg] rounded-[50%] bg-white/15" />}
      <span className={`relative flex items-center gap-2 text-[13px] font-medium ${solid ? 'text-white/95' : 'text-ink/80'}`}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full shadow-sm" style={solid ? { background: 'rgb(255 255 255 / 0.22)', color: '#fff' } : { background: from, color: '#fff' }}>
          {icon}
        </span>
        {label}
      </span>
      <span className={`money num relative mt-2 block text-[19px] font-bold leading-tight ${solid ? 'text-white' : ''}`} style={solid ? undefined : { color: `color-mix(in srgb, ${from} 85%, black)` }}>
        {sign && value > 0 ? '+' : ''}
        {vnd(value)}
      </span>
      <Bars color={solid ? '#fff' : from} up={up} />
    </button>
  );
}
