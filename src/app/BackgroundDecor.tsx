/** Nền trang trí: sóng và lá xanh nhạt ở góc trên/dưới, nằm sau nội dung, không chặn bấm. */
export function BackgroundDecor({ theme }: { theme?: string | null }) {
  if (theme === 'tet' || theme === 'noel' || theme === 'r304') return null;
  const pink = theme === 'women83';
  const bean = theme === 'coffeehouse';
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden no-print" aria-hidden>
      <svg className="absolute -right-10 -top-6 h-64 w-[420px] max-w-none" viewBox="0 0 420 260">
        <defs>
          <linearGradient id="bgw1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="rgb(var(--c-primary))" stopOpacity=".16" />
            <stop offset="1" stopColor="rgb(var(--c-primary))" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <path d="M60 0 C140 60 260 20 420 90 V0 Z" fill="url(#bgw1)" />
        <path d="M150 0 C220 40 320 10 420 50 V0 Z" fill="rgb(var(--c-primary))" opacity=".06" />
        <g fill="rgb(var(--c-primary))" opacity={bean ? 0.3 : 0.14}>
          <path d="M360 110 C330 80 336 50 372 34 C392 66 388 92 360 110 Z" />
          <path d="M395 140 C380 112 392 90 420 84 V136 Z" />
        </g>
        <path d="M360 110 C364 84 368 60 372 34" stroke="rgb(var(--c-primary))" strokeOpacity=".2" strokeWidth="1.5" fill="none" />
      </svg>
      <svg className="absolute -bottom-4 -left-10 h-56 w-[460px] max-w-none" viewBox="0 0 460 220">
        <path d="M0 120 C120 70 240 170 460 110 V220 H0 Z" fill="rgb(var(--c-primary))" opacity=".07" />
        <path d="M0 160 C140 120 260 200 460 150 V220 H0 Z" fill="rgb(var(--c-primary))" opacity=".06" />
        {pink && (
          <g opacity=".75">
            {[
              [30, 120, 9],
              [64, 150, 7],
              [100, 128, 6],
            ].map(([x, y, r], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                {[0, 72, 144, 216, 288].map((a) => (
                  <ellipse key={a} cy={-r} rx={r * 0.62} ry={r} fill="#F7A8C4" transform={`rotate(${a})`} />
                ))}
                <circle r={r * 0.4} fill="#F6C445" />
              </g>
            ))}
          </g>
        )}
        {bean &&
          [
            [140, 170, 20],
            [156, 178, -30],
          ].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx="7" ry="4.6" fill="#5A3018" opacity=".35" transform={`rotate(${r} ${x} ${y})`} />)}
        <g fill="rgb(var(--c-primary))" opacity={bean ? 0.3 : 0.12}>
          <path d="M40 150 C20 118 32 92 66 84 C78 118 70 140 40 150 Z" />
          <path d="M70 170 C70 140 92 124 124 132 C116 160 98 172 70 170 Z" />
        </g>
      </svg>
    </div>
  );
}
