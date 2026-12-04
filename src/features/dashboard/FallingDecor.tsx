import { useMemo } from 'react';

/**
 * Hiệu ứng rơi nhẹ theo chủ đề: tuyết (Giáng sinh), hoa mai/đào (Tết).
 * Chỉ 14 phần tử, chạy bằng CSS, không chặn bấm; tắt khi máy bật "giảm chuyển động".
 */
export function FallingDecor({ theme }: { theme?: string | null }) {
  const items = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: (i * 73) % 100,
        delay: -((i * 37) % 17),
        dur: 11 + ((i * 29) % 9),
        size: 10 + ((i * 7) % 9),
        alt: i % 3 === 0,
      })),
    [],
  );
  if (theme !== 'noel' && theme !== 'tet' && theme !== 'women83') return null;
  return (
    <div className="falling-decor pointer-events-none fixed inset-0 z-[5] overflow-hidden" aria-hidden>
      {items.map((it, i) => (
        <span key={i} className="falling-item" style={{ left: `${it.left}%`, animationDelay: `${it.delay}s`, animationDuration: `${it.dur}s`, width: it.size, height: it.size }}>
          {theme === 'noel' ? (
            <svg viewBox="-7 -7 14 14" width="100%" height="100%">
              <path d="M0 -6V6M-5.2 -3 5.2 3M-5.2 3 5.2 -3" stroke="rgb(120 165 205)" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="-10 -10 20 20" width="100%" height="100%">
              {[0, 72, 144, 216, 288].map((a) => (
                <circle key={a} cx={4.6 * Math.sin((a * Math.PI) / 180)} cy={-4.6 * Math.cos((a * Math.PI) / 180)} r="3.8" fill={theme === 'women83' ? (it.alt ? '#F48FB1' : '#FBC4D6') : it.alt ? '#F8A5B8' : '#F6C445'} opacity=".7" />
              ))}
              <circle r="2" fill="#C41E3A" opacity=".7" />
            </svg>
          )}
        </span>
      ))}
    </div>
  );
}
