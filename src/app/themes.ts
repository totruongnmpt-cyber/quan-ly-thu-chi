export const APP_NAME = 'Quản lý thu chi';
export const APP_SHORT = 'Quản lý thu chi';
export const APP_TAGLINE = 'Chi tiêu thông minh, tiết kiệm vui vẻ';

export const THEMES = [
  { id: 'thao', name: 'Thảo (xanh ngọc & champagne)', color: '#269176' },
  { id: 'blush', name: 'Hồng phấn & vàng champagne', color: '#D46880' },
  { id: 'ocean', name: 'Xanh biển trong trẻo', color: '#2280C4' },
  { id: 'thao-classic', name: 'Thảo cổ điển (xanh lá & nâu be)', color: '#5C7A4A' },
  { id: 'coffeehouse', name: 'Quán cà phê xanh', color: '#006844' },
  { id: 'women83', name: '8/3 Ngày Phụ nữ', color: '#E05A86' },
  { id: 'r304', name: '30/4 Thống nhất', color: '#C8102E' },
  { id: 'tet', name: 'Tết', color: '#C41E3A' },
  { id: 'noel', name: 'Giáng sinh', color: '#1F6F4A' },
  { id: 'forest', name: 'Forest Green', color: '#245B45' },
  { id: 'rose', name: 'Rose Latte', color: '#B0626C' },
  { id: 'mocha', name: 'Mocha', color: '#795548' },
  { id: 'matcha', name: 'Matcha', color: '#628048' },
  { id: 'caramel', name: 'Caramel', color: '#A87034' },
  { id: 'lavender', name: 'Lavender', color: '#706096' },
];

export const GREETINGS = {
  morning: 'Chào buổi sáng! Hôm nay mình chi tiêu thật xinh nhé.',
  noon: 'Nghỉ trưa chút, xem ví mình đang thế nào nha.',
  evening: 'Hết một ngày rồi, cùng nhìn lại dòng tiền nhé.',
};

/** Lời chào riêng theo chủ đề mùa lễ. */
export const THEME_GREETING: Record<string, string> = {
  tet: 'Chúc mừng năm mới! Năm nay ví luôn đầy, chi tiêu có kế hoạch nhé.',
  noel: 'Giáng sinh an lành! Mua quà vừa đủ, ví vẫn vui.',
  coffeehouse: 'Một ly cà phê, một dòng ghi chép, một ngày nhẹ nhàng.',
  women83: 'Chúc mừng 8/3! Luôn xinh đẹp, tự tin và chi tiêu thật thông minh nhé.',
  r304: 'Mừng ngày thống nhất! Nghỉ lễ vui, chi tiêu vừa đủ.',
};

export function greeting(hour: number, theme?: string | null) {
  if (theme && THEME_GREETING[theme]) return THEME_GREETING[theme];
  if (hour >= 5 && hour < 11) return GREETINGS.morning;
  if (hour >= 11 && hour < 17) return GREETINGS.noon;
  return GREETINGS.evening;
}

export const QUOTES = [
  'Từng khoản nhỏ cũng tạo nên mục tiêu lớn.',
  'Chi tiêu có kế hoạch, tận hưởng cuộc sống trọn vẹn.',
  'Tiết kiệm là dành sự quan tâm cho phiên bản tương lai của mình.',
  'Một tách cà phê, một dòng ghi chép, một ngày bình yên.',
];

export const DEFAULT_THEME = 'thao';
