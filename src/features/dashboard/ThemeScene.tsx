/**
 * Ảnh bìa minh họa theo chủ đề (khi chưa chọn ảnh bìa riêng). Vẽ hoàn toàn bằng SVG, nhẹ, không tải ảnh ngoài,
 * không dùng logo hay tên thương hiệu nào.
 */
export const SCENE_THEMES = ['coffeehouse', 'tet', 'noel', 'women83', 'r304'] as const;

/** Ảnh bìa tạo bằng ChatGPT (không chữ, không logo), đóng gói trong app. */
const IMG: Record<string, string> = { coffeehouse: '/covers/coffee.webp', tet: '/covers/tet.webp' };
export const hasScene = (theme?: string | null) => !!theme && (SCENE_THEMES as readonly string[]).includes(theme);

const BG: Record<string, string> = {
  women83: 'linear-gradient(160deg,#FFF1F4 0%,#FDE1E9 55%,#FBD3DF 100%)',
  r304: 'linear-gradient(170deg,#FFF3E4 0%,#FFE3C9 60%,#FFD2B0 100%)',
  tet: 'linear-gradient(160deg,#D7182A 0%,#B3101F 55%,#7E0A16 100%)',
  noel: 'linear-gradient(180deg,#1B3A5C 0%,#163049 60%,#10263A 100%)',
};

export function ThemeScene({ theme }: { theme: string }) {
  if (IMG[theme])
    return (
      <div className="relative h-40 overflow-hidden md:h-52" style={{ background: BG[theme] ?? '#0B5A3B' }} aria-hidden>
        <img src={IMG[theme]} alt="" className="absolute inset-0 h-full w-full object-cover object-right" />
        {theme === 'tet' && (
          <div className="absolute left-3 top-3 rounded-xl bg-[#7E0A16]/60 px-2.5 py-1.5 backdrop-blur-sm md:left-6">
            <div className="text-lg font-bold text-[#FFD54A] drop-shadow md:text-2xl">Xuân Đinh Mùi 2027</div>
            <div className="text-[10px] tracking-[0.2em] text-[#FFE9A8] md:text-xs">AN KHANG · THỊNH VƯỢNG</div>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-primary/90 to-transparent" />
      </div>
    );
  return (
    <div className="relative h-40 overflow-hidden md:h-52" style={{ background: BG[theme] }} aria-hidden>
      <svg viewBox="0 0 400 170" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full">
        {theme === 'women83' && <Women />}
        {theme === 'r304' && <Reunify />}
        {theme === 'tet' && <Tet />}
        {theme === 'noel' && <Noel />}
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-primary/90 to-transparent" />
    </div>
  );
}

/* ---------------- Tết Đinh Mùi 2027 ---------------- */
function Flower({ x, y, r = 6, c = '#FFD23F', core = '#C41E3A' }: { x: number; y: number; r?: number; c?: string; core?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={r * 1.2 * Math.sin((a * Math.PI) / 180)} cy={-r * 1.2 * Math.cos((a * Math.PI) / 180)} r={r} fill={c} />
      ))}
      <circle r={r * 0.55} fill={core} />
    </g>
  );
}

function Lantern({ x, len, s = 1 }: { x: number; len: number; s?: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <line x1="0" y1="0" x2="0" y2={len} stroke="#F6C445" strokeWidth="1.2" />
      <g transform={`translate(0 ${len}) scale(${s})`}>
        <circle cy="22" r="26" fill="#FFB300" opacity=".18" />
        <rect x="-9" y="0" width="18" height="5" rx="1.5" fill="#F6C445" />
        <ellipse cy="22" rx="20" ry="17" fill="#FF3B3B" stroke="#F6C445" strokeWidth="1.5" />
        <path d="M-10 8 Q-16 22 -10 36 M0 5 V39 M10 8 Q16 22 10 36" stroke="#F6C445" strokeWidth="1" fill="none" opacity=".9" />
        <rect x="-9" y="38" width="18" height="5" rx="1.5" fill="#F6C445" />
        <path d="M-4 43 L-5 58 M0 43 V60 M4 43 L5 58" stroke="#F6C445" strokeWidth="1.4" />
      </g>
    </g>
  );
}

function Goat() {
  return (
    <g>
      {/* đống tiền vàng */}
      <ellipse cx="0" cy="58" rx="58" ry="10" fill="#E2A21B" />
      {[
        [-40, 52],
        [-22, 50],
        [-4, 52],
        [16, 50],
        [36, 52],
        [-30, 44],
        [26, 44],
      ].map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y} rx="9" ry="5" fill="#FFD54A" stroke="#C98A10" strokeWidth="1" />
          <rect x={x - 2.4} y={y - 2.4} width="4.8" height="4.8" fill="#C98A10" transform={`rotate(45 ${x} ${y})`} opacity=".6" />
        </g>
      ))}
      {/* thân */}
      <ellipse cx="6" cy="28" rx="34" ry="20" fill="#FFF8EE" />
      <path d="M-26 22 q-8 -4 -6 -12 q8 2 10 8" fill="#FFF8EE" />
      <rect x="-16" y="40" width="8" height="12" rx="3" fill="#FFF8EE" />
      <rect x="20" y="40" width="8" height="12" rx="3" fill="#FFF8EE" />
      <rect x="-16" y="49" width="8" height="4" rx="1.5" fill="#6B4A2A" />
      <rect x="20" y="49" width="8" height="4" rx="1.5" fill="#6B4A2A" />
      {/* khăn đỏ + đồng xu vàng */}
      <path d="M14 6 Q30 18 44 6 L46 14 Q30 26 12 14 Z" fill="#E53935" />
      <circle cx="30" cy="22" r="6.5" fill="#FFD54A" stroke="#C98A10" strokeWidth="1.2" />
      <rect x="27.6" y="19.6" width="4.8" height="4.8" fill="#C98A10" transform="rotate(45 30 22)" opacity=".7" />
      {/* đầu */}
      <ellipse cx="30" cy="-4" rx="17" ry="15" fill="#FFF8EE" />
      {/* sừng xoắn vàng */}
      <path d="M20 -16 C8 -30 -6 -22 0 -12 C4 -6 12 -10 10 -16" stroke="#E0A526" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M40 -16 C52 -30 66 -22 60 -12 C56 -6 48 -10 50 -16" stroke="#E0A526" strokeWidth="5" fill="none" strokeLinecap="round" />
      {/* tai */}
      <ellipse cx="11" cy="-4" rx="8" ry="4" fill="#FFE3D6" transform="rotate(20 11 -4)" />
      <ellipse cx="49" cy="-4" rx="8" ry="4" fill="#FFE3D6" transform="rotate(-20 49 -4)" />
      {/* mặt */}
      <circle cx="24" cy="-6" r="2.4" fill="#3A2A20" />
      <circle cx="36" cy="-6" r="2.4" fill="#3A2A20" />
      <circle cx="24.8" cy="-6.8" r=".8" fill="#fff" />
      <circle cx="36.8" cy="-6.8" r=".8" fill="#fff" />
      <ellipse cx="19" cy="0" rx="3.5" ry="2" fill="#FFB3B3" />
      <ellipse cx="41" cy="0" rx="3.5" ry="2" fill="#FFB3B3" />
      <path d="M27 2 Q30 5 33 2" stroke="#8A5A44" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {/* râu dê */}
      <path d="M26 9 Q30 22 34 9 Z" fill="#FFF8EE" />
    </g>
  );
}

function Tet() {
  return (
    <g>
      {/* nền hoa văn mây vàng mờ */}
      <g fill="none" stroke="#F6C445" strokeOpacity=".16" strokeWidth="2">
        <path d="M150 150 q10 -14 24 -6 q4 -12 18 -8 q14 -2 14 12" />
        <path d="M250 70 q8 -10 18 -4 q4 -10 14 -6 q10 0 10 10" />
        <circle cx="200" cy="96" r="70" strokeOpacity=".08" strokeWidth="18" />
      </g>
      {/* cành mai trái */}
      <path d="M-4 170 C20 130 40 110 78 96 M30 126 C36 108 34 92 26 80 M56 104 C68 96 78 82 80 70" stroke="#5A2A12" strokeWidth="3" fill="none" strokeLinecap="round" />
      {[
        [78, 96],
        [26, 80],
        [80, 70],
        [48, 110],
        [14, 140],
        [62, 88],
      ].map(([x, y], i) => (
        <Flower key={i} x={x} y={y} r={i % 2 ? 4.5 : 5.5} />
      ))}
      {/* cành đào phải */}
      <path d="M404 120 C380 112 360 96 340 92 M376 110 C372 128 362 140 350 146" stroke="#5A2A12" strokeWidth="3" fill="none" strokeLinecap="round" />
      {[
        [340, 92],
        [358, 98],
        [350, 146],
        [366, 130],
        [388, 114],
      ].map(([x, y], i) => (
        <Flower key={i} x={x} y={y} r={i % 2 ? 4 : 5} c="#FFB7C9" core="#D81B60" />
      ))}
      {/* đèn lồng */}
      <Lantern x={22} len={6} s={0.9} />
      <Lantern x={376} len={4} s={0.8} />
      <Lantern x={344} len={20} s={0.6} />
      {/* chữ */}
      <text x="200" y="26" textAnchor="middle" fontSize="15" fontWeight="700" fill="#FFD54A" fontFamily="'Be Vietnam Pro',sans-serif" letterSpacing=".5">
        Xuân Đinh Mùi 2027
      </text>
      <text x="200" y="42" textAnchor="middle" fontSize="9.5" fill="#FFE9A8" fontFamily="'Be Vietnam Pro',sans-serif" letterSpacing="2">
        AN KHANG · THỊNH VƯỢNG
      </text>
      {/* linh vật dê */}
      <g transform="translate(166 78) scale(1.15)">
        <Goat />
      </g>
      {/* bánh chưng */}
      <g transform="translate(268 112)">
        <rect x="0" y="0" width="34" height="30" rx="3" fill="#2E7D32" stroke="#1B5E20" strokeWidth="1.5" />
        <path d="M11 0 V30 M23 0 V30 M0 10 H34 M0 20 H34" stroke="#C5E1A5" strokeWidth="1.6" />
      </g>
      {/* lì xì */}
      <g transform="translate(306 104) rotate(12)">
        <rect x="0" y="0" width="24" height="34" rx="3" fill="#E53935" stroke="#FFD54A" strokeWidth="1.5" />
        <path d="M0 3 L12 13 L24 3" fill="#C62828" stroke="#FFD54A" strokeWidth="1.2" />
        <circle cx="12" cy="22" r="5" fill="#FFD54A" />
        <text x="12" y="24.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#C62828">LỘC</text>
      </g>
      {/* dây pháo */}
      <g transform="translate(92 0)">
        <line x1="0" y1="0" x2="0" y2="74" stroke="#F6C445" strokeWidth="1.2" />
        {[10, 22, 34, 46, 58].map((y, i) => (
          <g key={y} transform={`translate(${i % 2 ? 4 : -4} ${y}) rotate(${i % 2 ? 20 : -20})`}>
            <rect x="-3.5" y="-6" width="7" height="12" rx="1.5" fill="#FF3B3B" />
            <rect x="-3.5" y="-6" width="7" height="2.5" fill="#FFD54A" />
          </g>
        ))}
        <Flower x={0} y={78} r={3.5} c="#FFD54A" core="#FF3B3B" />
      </g>
    </g>
  );
}

/* ---------------- Giáng sinh ---------------- */
function Flake({ x, y, s = 1, o = 0.8 }: { x: number; y: number; s?: number; o?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#fff" strokeOpacity={o} strokeWidth="1.4" strokeLinecap="round">
      <path d="M0 -6V6M-5.2 -3 5.2 3M-5.2 3 5.2 -3" />
    </g>
  );
}

function Noel() {
  return (
    <g>
      {/* trăng, sao */}
      <circle cx="356" cy="26" r="12" fill="#FFF6D5" opacity=".9" />
      <circle cx="362" cy="22" r="11" fill="#1B3A5C" />
      {[
        [40, 18],
        [120, 12],
        [250, 20],
        [300, 40],
        [210, 8],
        [86, 40],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1 : 1.5} fill="#fff" opacity=".8" />
      ))}
      {[
        [24, 60, 1],
        [96, 26, 0.8],
        [180, 44, 0.7],
        [236, 64, 1],
        [318, 70, 0.8],
        [270, 14, 0.6],
        [150, 90, 0.6],
        [390, 80, 0.7],
      ].map(([x, y, s], i) => (
        <Flake key={i} x={x} y={y} s={s} o={0.7} />
      ))}
      {/* nền tuyết */}
      <path d="M0 138 Q60 124 120 136 T240 134 T400 132 V170 H0 Z" fill="#EAF2FA" />
      <path d="M0 150 Q80 140 170 150 T400 146 V170 H0 Z" fill="#FFFFFF" />
      {/* quả cầu tuyết có gấu bông */}
      <g transform="translate(48 96)">
        <rect x="-20" y="22" width="40" height="12" rx="4" fill="#C62828" />
        <circle cy="0" r="26" fill="#BFE0F5" opacity=".35" stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" />
        <circle cx="-6" cy="8" r="8" fill="#C98B5A" />
        <circle cx="-6" cy="-6" r="7" fill="#C98B5A" />
        <circle cx="-12" cy="-12" r="2.6" fill="#C98B5A" />
        <circle cx="0" cy="-12" r="2.6" fill="#C98B5A" />
        <circle cx="-8.5" cy="-7" r="1" fill="#2B1B12" />
        <circle cx="-3.5" cy="-7" r="1" fill="#2B1B12" />
        <path d="M-12 0 L0 0 L-2 3 L-10 3 Z" fill="#2E7D32" />
        <rect x="2" y="2" width="6" height="10" rx="1.5" fill="#D32F2F" />
        <rect x="2" y="2" width="6" height="2" fill="#fff" />
        <circle cx="12" cy="-14" r="1.2" fill="#fff" />
        <circle cx="-16" cy="4" r="1" fill="#fff" />
        <path d="M-14 -16 a18 18 0 0 1 10 -6" stroke="#fff" strokeOpacity=".7" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
      {/* cây thông */}
      <g transform="translate(150 24)">
        <rect x="-6" y="104" width="12" height="14" fill="#6B4226" />
        <path d="M0 0 L34 46 H18 L44 80 H24 L52 110 H-52 L-24 80 H-44 L-18 46 H-34 Z" fill="#2E7D4F" />
        <path d="M0 0 L34 46 H18 L44 80 H24 L52 110 H0 Z" fill="#256B43" />
        <path d="M-22 52 Q0 62 24 48 M-32 86 Q0 98 34 84" stroke="#FFD54A" strokeWidth="1.6" fill="none" strokeDasharray="2 3" />
        <path d="M0 -12 l3.5 7.2 7.9.9 -5.8 5.4 1.6 7.8 -7.2 -4 -7.1 4 1.5 -7.8 -5.8 -5.4 7.9 -.9z" fill="#FFD54A" />
        {[
          [-10, 40, '#E53935'],
          [12, 34, '#FFD54A'],
          [-20, 70, '#FFD54A'],
          [16, 66, '#E53935'],
          [-4, 60, '#90CAF9'],
          [-30, 100, '#E53935'],
          [6, 96, '#FFD54A'],
          [30, 100, '#90CAF9'],
        ].map(([x, y, c], i) => (
          <circle key={i} cx={x as number} cy={y as number} r="4" fill={c as string} />
        ))}
      </g>
      {/* hộp quà */}
      <g transform="translate(184 114)">
        <rect x="0" y="6" width="26" height="22" rx="2" fill="#E53935" />
        <rect x="11" y="6" width="4" height="22" fill="#FFD54A" />
        <rect x="-1" y="2" width="28" height="6" rx="1.5" fill="#C62828" />
        <path d="M13 2 q-10 -10 -12 -2 q4 4 12 2 q8 2 12 -2 q-2 -8 -12 2" fill="#FFD54A" />
      </g>
      <g transform="translate(214 124)">
        <rect x="0" y="4" width="20" height="16" rx="2" fill="#2E7D32" />
        <rect x="8" y="4" width="4" height="16" fill="#E53935" />
        <rect x="-1" y="1" width="22" height="5" rx="1.5" fill="#1B5E20" />
      </g>
      <g transform="translate(112 126)">
        <rect x="0" y="4" width="18" height="14" rx="2" fill="#FFFFFF" />
        <rect x="7" y="4" width="4" height="14" fill="#E53935" />
        <rect x="-1" y="1" width="20" height="5" rx="1.5" fill="#F1F1F1" />
      </g>
      {/* ông già Noel */}
      <g transform="translate(282 70)">
        <ellipse cx="0" cy="72" rx="26" ry="5" fill="#C9D8E6" />
        <path d="M-22 70 Q-24 30 0 26 Q24 30 22 70 Z" fill="#D32F2F" />
        <rect x="-22" y="48" width="44" height="7" fill="#2B1B12" />
        <rect x="-5" y="47" width="10" height="9" rx="1.5" fill="none" stroke="#FFD54A" strokeWidth="2" />
        <rect x="-22" y="64" width="44" height="6" rx="3" fill="#fff" />
        <circle cx="-24" cy="44" r="6" fill="#fff" />
        <circle cx="24" cy="44" r="6" fill="#fff" />
        <circle cx="0" cy="12" r="13" fill="#FFD7B8" />
        <path d="M-15 14 Q-16 40 0 42 Q16 40 15 14 Q8 22 0 20 Q-8 22 -15 14 Z" fill="#fff" />
        <path d="M-6 18 Q0 14 6 18" stroke="#E0E0E0" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="-5" cy="8" r="1.6" fill="#2B1B12" />
        <circle cx="5" cy="8" r="1.6" fill="#2B1B12" />
        <circle cx="0" cy="13" r="2.4" fill="#F28B82" />
        <path d="M-14 2 Q-4 -24 18 -10 L22 6 Q14 -2 0 -1 Q-8 0 -14 2 Z" fill="#D32F2F" />
        <rect x="-15" y="-1" width="30" height="6" rx="3" fill="#fff" />
        <circle cx="22" cy="6" r="4" fill="#fff" />
      </g>
      {/* tuần lộc */}
      <g transform="translate(350 94)">
        <ellipse cx="0" cy="48" rx="24" ry="4" fill="#C9D8E6" />
        <ellipse cx="0" cy="22" rx="20" ry="12" fill="#A86B3C" />
        <rect x="-14" y="28" width="5" height="18" rx="2" fill="#8A5530" />
        <rect x="9" y="28" width="5" height="18" rx="2" fill="#8A5530" />
        <ellipse cx="0" cy="26" rx="11" ry="6" fill="#E8C49A" />
        <path d="M-14 14 Q-20 0 -22 -10" stroke="#8A5530" strokeWidth="6" strokeLinecap="round" fill="none" />
        <ellipse cx="-24" cy="-14" rx="10" ry="8" fill="#A86B3C" />
        <path d="M-28 -20 L-34 -34 M-31 -27 L-38 -30 M-20 -20 L-16 -36 M-18 -29 L-11 -33" stroke="#6B4226" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="-26" cy="-16" r="1.4" fill="#2B1B12" />
        <circle cx="-33" cy="-11" r="3.6" fill="#E53935" />
        <path d="M-18 -6 Q-12 0 -6 -4" stroke="#C62828" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="-6" cy="-3" r="2.5" fill="#FFD54A" />
      </g>
    </g>
  );
}

/* ---------------- 8/3 Ngày Quốc tế Phụ nữ ---------------- */
const SCRIPT = "'Dancing Script', cursive";

function Rose({ x, y, r = 14, c = '#F48FB1', d = '#E05A86' }: { x: number; y: number; r?: number; c?: string; d?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={c} />
      <path d={`M${-r * 0.6} ${-r * 0.1} a${r * 0.6} ${r * 0.6} 0 1 1 ${r * 0.9} ${r * 0.55}`} stroke={d} strokeWidth="1.6" fill="none" />
      <path d={`M${-r * 0.25} ${-r * 0.15} a${r * 0.3} ${r * 0.3} 0 1 1 ${r * 0.42} ${r * 0.3}`} stroke={d} strokeWidth="1.4" fill="none" />
      <path d={`M${-r * 0.85} ${r * 0.35} q${r * 0.4} ${r * 0.6} ${r * 1.2} ${r * 0.45}`} stroke={d} strokeWidth="1.2" fill="none" opacity=".7" />
      <ellipse cx={-r * 0.35} cy={-r * 0.45} rx={r * 0.35} ry={r * 0.18} fill="#fff" opacity=".35" />
    </g>
  );
}

function Leaf({ x, y, rot, s = 1, c = '#5FA35A' }: { x: number; y: number; rot: number; s?: number; c?: string }) {
  return <path transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} d="M0 0 C6 -10 18 -12 26 -6 C18 2 8 4 0 0 Z" fill={c} />;
}

function Blossom({ x, y, r = 5, c = '#F8A5C2' }: { x: number; y: number; r?: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy={-r} rx={r * 0.62} ry={r} fill={c} transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.4} fill="#F6C445" />
    </g>
  );
}

function Women() {
  return (
    <g>
      {/* mây mờ + hoa góc trái */}
      <ellipse cx="60" cy="18" rx="60" ry="14" fill="#fff" opacity=".6" />
      <ellipse cx="260" cy="10" rx="70" ry="12" fill="#fff" opacity=".5" />
      <Blossom x={18} y={30} r={6} />
      <Blossom x={36} y={58} r={4.5} c="#FBC4D6" />
      <Blossom x={14} y={84} r={5} />
      {/* chữ */}
      <text x="158" y="34" textAnchor="middle" fontFamily={SCRIPT} fontSize="18" fontWeight="700" fill="#1F5E3B">
        Chào mừng
      </text>
      <text x="150" y="78" textAnchor="middle" fontFamily={SCRIPT} fontSize="46" fontWeight="700" fill="#D81B3C">
        8/3
      </text>
      <path d="M196 62 c-4 -8 -14 -6 -13 2 c1 5 7 9 13 13 c6 -4 12 -8 13 -13 c1 -8 -9 -10 -13 -2 z" fill="none" stroke="#E05A86" strokeWidth="1.8" />
      <text x="160" y="100" textAnchor="middle" fontFamily={SCRIPT} fontSize="16" fontWeight="700" fill="#1F5E3B">
        Ngày Quốc tế Phụ nữ
      </text>
      <text x="160" y="118" textAnchor="middle" fontFamily={SCRIPT} fontSize="11.5" fill="#2E6B45">
        Gửi những yêu thương, luôn là chính mình!
      </text>
      {/* bó hoa hồng */}
      <g>
        {[
          [262, 96, -30],
          [292, 104, -60],
          [330, 96, -120],
          [350, 70, -150],
          [250, 66, 10],
        ].map(([x, y, r], i) => (
          <Leaf key={i} x={x} y={y} rot={r} s={1.2} c={i % 2 ? '#4E9A4A' : '#6DB565'} />
        ))}
        {[
          [300, 40, 19],
          [334, 54, 17],
          [270, 54, 15],
          [312, 74, 16],
          [348, 32, 13],
        ].map(([x, y, r], i) => (
          <Rose key={i} x={x} y={y} r={r} c={i % 2 ? '#F7A8C4' : '#F48FB1'} />
        ))}
        {[
          [262, 30],
          [284, 22],
          [372, 52],
          [366, 82],
          [256, 80],
          [326, 18],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="2.2" fill="#fff" />
        ))}
      </g>
      {/* thiệp */}
      <g transform="translate(276 104) rotate(-8)">
        <rect x="0" y="0" width="74" height="42" rx="3" fill="#FFF8EC" stroke="#EAD9BE" />
        <text x="37" y="17" textAnchor="middle" fontFamily={SCRIPT} fontSize="10.5" fill="#7A3E4E">
          Phụ nữ
        </text>
        <text x="37" y="31" textAnchor="middle" fontFamily={SCRIPT} fontSize="10.5" fill="#7A3E4E">
          là để yêu thương
        </text>
        <path d="M37 38 c-2 -3 -6 -2 -5.5 1 c.4 2 3 3.4 5.5 5 c2.5 -1.6 5 -3 5.5 -5 c.5 -3 -3.5 -4 -5.5 -1 z" fill="#E05A86" />
      </g>
      {/* nơ */}
      <g transform="translate(362 120)">
        <path d="M0 0 C-16 -14 -22 4 -4 4 Z M0 0 C16 -14 22 4 4 4 Z" fill="#F48FB1" stroke="#E05A86" strokeWidth="1" />
        <path d="M-2 4 L-10 24 M2 4 L10 22" stroke="#F48FB1" strokeWidth="4" strokeLinecap="round" />
        <circle r="3.5" fill="#E05A86" />
      </g>
      {/* sóng xanh dưới */}
      <path d="M0 150 C90 128 200 160 400 132 V170 H0 Z" fill="#1F7A4D" opacity=".85" />
    </g>
  );
}

/* ---------------- 30/4 Giải phóng miền Nam, thống nhất đất nước ---------------- */
/** Số năm kỷ niệm cho dịp 30/4 gần nhất sắp tới (sau 30/4 thì tính năm sau). */
export function reunificationYears(today = new Date()) {
  const y = today.getFullYear();
  const after = today.getMonth() > 3 || (today.getMonth() === 3 && today.getDate() > 30);
  return (after ? y + 1 : y) - 1975;
}

function Star({ x, y, r, c = '#FFD400' }: { x: number; y: number; r: number; c?: string }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.4 : r;
    return `${x + rr * Math.cos(a)},${y + rr * Math.sin(a)}`;
  }).join(' ');
  return <polygon points={pts} fill={c} />;
}

function Dove({ x, y, s = 1, flip = false }: { x: number; y: number; s?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} fill="#fff">
      <path d="M0 0 C6 -10 14 -12 18 -16 C16 -8 12 -2 6 2 Z" />
      <path d="M-2 2 C6 0 12 2 16 6 C10 8 2 8 -6 6 Z" />
      <circle cx="16" cy="5" r="2" />
    </g>
  );
}

function Reunify() {
  const n = reunificationYears();
  return (
    <g>
      <ellipse cx="320" cy="20" rx="70" ry="12" fill="#fff" opacity=".55" />
      {/* cờ đỏ sao vàng */}
      <line x1="292" y1="14" x2="292" y2="112" stroke="#8A6A3A" strokeWidth="2.4" />
      <path d="M292 16 C318 8 340 24 366 14 C378 10 388 12 396 16 V66 C386 62 376 60 364 64 C340 74 318 58 292 66 Z" fill="#DA251D" />
      <path d="M292 16 C318 8 340 24 366 14 C378 10 388 12 396 16 V24 C386 20 376 18 364 22 C340 32 318 16 292 24 Z" fill="#fff" opacity=".12" />
      <Star x={342} y={40} r={14} />
      <Dove x={214} y={24} s={1} />
      <Dove x={244} y={12} s={0.8} />
      <Dove x={392} y={86} s={0.7} flip />
      {/* dinh thự cách điệu */}
      <g transform="translate(240 92)">
        <rect x="0" y="22" width="120" height="40" fill="#FFF6E6" stroke="#E8CFA6" />
        <rect x="-6" y="18" width="132" height="6" fill="#F2DDB8" />
        <rect x="30" y="8" width="60" height="12" fill="#FFF6E6" stroke="#E8CFA6" />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}>
            <rect x={6 + i * 12.6} y="28" width="7" height="10" fill="#C9A675" opacity=".7" />
            <rect x={6 + i * 12.6} y="44" width="7" height="10" fill="#C9A675" opacity=".7" />
          </g>
        ))}
        <line x1="60" y1="8" x2="60" y2="-6" stroke="#8A6A3A" strokeWidth="1.2" />
        <rect x="60" y="-6" width="12" height="8" fill="#DA251D" />
      </g>
      {/* cây xanh + hoa trái */}
      <circle cx="232" cy="142" r="12" fill="#5C9A4A" />
      <circle cx="372" cy="146" r="10" fill="#5C9A4A" />
      <Blossom x={16} y={132} r={6} c="#fff" />
      <Blossom x={34} y={148} r={5} c="#FBE3A0" />
      {/* dải lụa đỏ */}
      <path d="M0 160 C100 138 220 170 400 148 V170 H0 Z" fill="#DA251D" />
      <path d="M0 160 C100 138 220 170 400 148" stroke="#FFD400" strokeWidth="1.4" fill="none" opacity=".8" />
      {/* chữ */}
      <text x="118" y="34" textAnchor="middle" fontFamily={SCRIPT} fontSize="19" fontWeight="700" fill="#B3121F">
        Chào mừng
      </text>
      <text x="118" y="72" textAnchor="middle" fontFamily={SCRIPT} fontSize="36" fontWeight="700" fill="#C8102E">
        Ngày 30/4
      </text>
      <Star x={186} y={30} r={8} c="#F6B800" />
      <text x="124" y="94" textAnchor="middle" fontFamily={SCRIPT} fontSize="13.5" fontWeight="700" fill="#9C1B1B">
        {n} năm Giải phóng miền Nam
      </text>
      <text x="124" y="111" textAnchor="middle" fontFamily={SCRIPT} fontSize="13.5" fontWeight="700" fill="#9C1B1B">
        Thống nhất đất nước
      </text>
    </g>
  );
}
