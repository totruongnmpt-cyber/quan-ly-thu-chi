/** Heo đất + chồng tiền vàng + mầm lá, góc dưới phải thẻ chào (chủ đề thường). Vẽ SVG, không dùng ảnh ngoài. */
export function PiggyArt() {
  return (
    <svg viewBox="0 0 200 170" className="pointer-events-none absolute -bottom-1 -right-2 h-[128px] w-[150px] md:h-[170px] md:w-[200px]" aria-hidden>
      <defs>
        <radialGradient id="pigBody" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#FFF9F2" />
          <stop offset=".7" stopColor="#F6E6D8" />
          <stop offset="1" stopColor="#E9CDB8" />
        </radialGradient>
        <linearGradient id="coin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset="1" stopColor="#D9A030" />
        </linearGradient>
        <linearGradient id="hill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E7C66A" stopOpacity="0" />
          <stop offset=".5" stopColor="#E7C66A" stopOpacity=".55" />
          <stop offset="1" stopColor="#F3DC8E" stopOpacity=".8" />
        </linearGradient>
      </defs>
      {/* sóng vàng */}
      <path d="M0 160 C50 132 110 150 200 118 V170 H0 Z" fill="url(#hill)" />
      <path d="M10 150 C70 128 120 146 200 110" stroke="#F6D77A" strokeOpacity=".7" strokeWidth="1.2" fill="none" />
      {/* tim + lấp lánh */}
      <path d="M150 22 c-6 -8 -18 -4 -16 6 c1 6 9 11 16 16 c7 -5 15 -10 16 -16 c2 -10 -10 -14 -16 -6 z" fill="none" stroke="#FFE7A3" strokeWidth="2.4" />
      <path d="M176 40 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z M120 30 l1.4 3.6 3.6 1.4 -3.6 1.4 -1.4 3.6 -1.4 -3.6 -3.6 -1.4 3.6 -1.4z" fill="#FFE7A3" />
      {/* mầm lá */}
      <path d="M128 66 C128 56 130 50 134 44" stroke="#4E9A3E" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M134 46 C146 34 162 36 168 42 C156 52 144 52 134 46 Z" fill="#6DBE4B" />
      <path d="M132 50 C120 40 104 42 100 48 C110 58 124 58 132 50 Z" fill="#58A93C" />
      {/* heo */}
      <ellipse cx="128" cy="140" rx="48" ry="7" fill="#063B27" opacity=".35" />
      <ellipse cx="128" cy="106" rx="50" ry="38" fill="url(#pigBody)" />
      <path d="M92 76 L86 58 L104 70 Z" fill="#F3CDBE" />
      <path d="M150 72 L162 56 L164 78 Z" fill="#F3CDBE" />
      <rect x="98" y="126" width="14" height="16" rx="5" fill="#EBD3C1" />
      <rect x="142" y="126" width="14" height="16" rx="5" fill="#EBD3C1" />
      <ellipse cx="84" cy="108" rx="13" ry="11" fill="#F7D3C8" />
      <circle cx="80" cy="107" r="2.2" fill="#C98E80" />
      <circle cx="88" cy="107" r="2.2" fill="#C98E80" />
      <circle cx="100" cy="92" r="3" fill="#3A2A20" />
      <circle cx="101" cy="91" r="1" fill="#fff" />
      <ellipse cx="102" cy="104" rx="6" ry="3.4" fill="#F6B8B8" opacity=".8" />
      <rect x="118" y="70" width="22" height="4" rx="2" fill="#D9B8A3" />
      <path d="M176 100 q10 -4 6 6 q-4 6 4 6" stroke="#EBD3C1" strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="112" cy="86" rx="16" ry="8" fill="#fff" opacity=".55" transform="rotate(-20 112 86)" />
      {/* chồng tiền vàng */}
      {[
        [36, 6],
        [62, 4],
      ].map(([x, n]) =>
        Array.from({ length: n }, (_, i) => (
          <g key={`${x}-${i}`}>
            <ellipse cx={x} cy={148 - i * 7} rx="15" ry="5" fill="#C18A22" />
            <ellipse cx={x} cy={146 - i * 7} rx="15" ry="5" fill="url(#coin)" stroke="#C18A22" strokeWidth=".8" />
          </g>
        )),
      )}
      <ellipse cx="14" cy="154" rx="12" ry="4" fill="url(#coin)" stroke="#C18A22" strokeWidth=".8" />
    </svg>
  );
}

/** Huy hiệu vương miện vàng ở góc ảnh đại diện. */
export function CrownBadge() {
  return (
    <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-b from-[#FFE08A] to-[#D9A030] shadow ring-2 ring-white/70" aria-hidden>
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="#fff">
        <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z" />
      </svg>
    </span>
  );
}

/** Chủ đề quán cà phê: ly đá xay kem tươi sốt socola trên đế gỗ, lá xanh, hạt cà phê. Ly trơn, chỉ ghi tên, không logo. */
export function CoffeeArt() {
  return (
    <svg viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-2 -right-4 h-[178px] w-[178px] md:h-[220px] md:w-[220px]" aria-hidden>
      <defs>
        <linearGradient id="cupBody" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E9E4DA" />
          <stop offset=".35" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCD5C8" />
        </linearGradient>
        <radialGradient id="wood" cx="50%" cy="40%" r="60%">
          <stop offset="0" stopColor="#B9824F" />
          <stop offset="1" stopColor="#7A4E2C" />
        </radialGradient>
      </defs>
      {/* lá phía sau */}
      <g fill="#2F8A55" opacity=".9">
        <path d="M150 70 C170 50 196 52 200 60 C186 76 168 80 150 70 Z" />
        <path d="M160 110 C186 100 200 112 200 118 C182 126 168 122 160 110 Z" fill="#3C9C62" />
        <path d="M40 120 C24 104 8 108 4 114 C16 128 30 128 40 120 Z" fill="#3C9C62" />
      </g>
      {/* đế gỗ */}
      <ellipse cx="100" cy="182" rx="80" ry="14" fill="#5A361C" />
      <ellipse cx="100" cy="176" rx="80" ry="14" fill="url(#wood)" />
      <ellipse cx="100" cy="176" rx="56" ry="9" fill="none" stroke="#9A6A3E" strokeOpacity=".6" />
      {/* hạt cà phê */}
      {[
        [40, 178, 20],
        [52, 186, -20],
        [160, 182, 30],
        [148, 188, -10],
      ].map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
          <ellipse rx="6" ry="4" fill="#3B2416" />
          <path d="M-5 0 Q0 -2 5 0" stroke="#7A5236" strokeWidth="1" fill="none" />
        </g>
      ))}
      {/* ly */}
      <path d="M62 72 L138 72 L128 172 L72 172 Z" fill="url(#cupBody)" />
      <rect x="56" y="64" width="88" height="12" rx="5" fill="#F4F0E8" />
      <path d="M72 120 h56" stroke="#E2DACB" />
      {/* nhãn tên */}
      <text x="100" y="128" textAnchor="middle" fontSize="13" fontFamily="'Dancing Script',cursive" fontWeight="700" fill="#1E5A3C">
        Thảo
      </text>
      <path d="M100 138 c-2 -3 -6 -2 -5.5 1 c.4 2 3 3.4 5.5 5 c2.5 -1.6 5 -3 5.5 -5 c.5 -3 -3.5 -4 -5.5 -1 z" fill="#1E7A4D" />
      {/* kem tươi + socola */}
      <ellipse cx="100" cy="62" rx="42" ry="12" fill="#FFF8EE" />
      <ellipse cx="100" cy="50" rx="34" ry="12" fill="#FFF8EE" />
      <ellipse cx="100" cy="38" rx="24" ry="10" fill="#FFF8EE" />
      <path d="M100 18 C92 24 94 30 100 30 C108 30 108 22 100 18 Z" fill="#FFF8EE" />
      <path d="M66 60 q10 8 20 0 q10 -8 20 0 q10 8 20 0 q6 -4 10 0 M74 48 q8 6 16 0 q8 -6 16 0 q8 6 16 0 M84 36 q8 6 16 -2 q8 -6 14 2" stroke="#5A3018" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M70 66 v10 M90 64 v8 M118 64 v12" stroke="#5A3018" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="88" cy="44" rx="8" ry="3" fill="#fff" opacity=".8" />
    </svg>
  );
}
