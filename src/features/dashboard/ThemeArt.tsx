/** Hình trang trí góc thẻ chào theo chủ đề (cà phê, Tết, Giáng sinh). Vẽ bằng SVG, không dùng logo hay nhãn hiệu. */
export function ThemeArt({ theme }: { theme?: string | null }) {
  const cls = 'pointer-events-none absolute -right-3 -top-3 h-32 w-32 opacity-60 md:h-40 md:w-40 md:opacity-80';
  if (theme === '__none__')
    return (
      <svg viewBox="0 0 160 160" className={cls} aria-hidden>
        <g opacity=".22" fill="#fff">
          <path d="M52 58h60l-6 62a10 10 0 0 1-10 9H68a10 10 0 0 1-10-9z" />
          <rect x="46" y="46" width="72" height="12" rx="6" />
          <rect x="54" y="36" width="56" height="12" rx="6" />
        </g>
        <circle cx="82" cy="92" r="14" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="3" />
        <g fill="#fff" opacity=".18">
          <ellipse cx="128" cy="128" rx="8" ry="12" transform="rotate(30 128 128)" />
          <ellipse cx="30" cy="120" rx="7" ry="10" transform="rotate(-25 30 120)" />
        </g>
      </svg>
    );
  if (theme === 'tet')
    return (
      <svg viewBox="0 0 160 160" className={cls} aria-hidden>
        <path d="M150 10 C120 40 100 50 70 60 M110 38 C100 60 96 80 98 104" stroke="#5a2a12" strokeOpacity=".55" strokeWidth="3" fill="none" />
        {[
          [72, 58, '#FFD23F'],
          [100, 44, '#FFD23F'],
          [98, 100, '#FFC2D1'],
          [128, 28, '#FFD23F'],
        ].map(([x, y, c], i) => (
          <g key={i} transform={`translate(${x} ${y})`} fill={c as string}>
            {[0, 72, 144, 216, 288].map((a) => (
              <circle key={a} cx={9 * Math.sin((a * Math.PI) / 180)} cy={-9 * Math.cos((a * Math.PI) / 180)} r="7" />
            ))}
            <circle r="4" fill="#C41E3A" />
          </g>
        ))}
      </svg>
    );
  if (theme === 'noel')
    return (
      <svg viewBox="0 0 160 160" className={cls} aria-hidden>
        <g fill="#fff" opacity=".25">
          <path d="M100 22 L130 72 H114 L138 112 H118 L142 146 H58 L82 112 H62 L86 72 H70 Z" />
        </g>
        <path d="M100 10 l3.5 7.2 7.9.9-5.8 5.4 1.6 7.8-7.2-4-7.1 4 1.5-7.8-5.8-5.4 7.9-.9z" fill="#FFD23F" />
        {[
          [96, 70, '#FF6B6B'],
          [112, 100, '#FFD23F'],
          [88, 124, '#FF6B6B'],
          [124, 132, '#fff'],
        ].map(([x, y, c], i) => (
          <circle key={i} cx={x as number} cy={y as number} r="5" fill={c as string} opacity=".9" />
        ))}
        <g stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round">
          <path d="M30 30v16M23 34l14 8M23 42l14-8" />
          <path d="M40 120v12M35 123l10 6M35 129l10-6" />
        </g>
      </svg>
    );
  return null;
}
