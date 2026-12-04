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

/** Danh ngôn về tiền bạc, tiết kiệm. Đổi câu mỗi lần mở app hoặc đăng nhập. */
export const QUOTES: { text: string; by: string }[] = [
  { text: 'Đừng tiết kiệm những gì còn lại sau khi chi tiêu, hãy chi tiêu những gì còn lại sau khi tiết kiệm.', by: 'Warren Buffett' },
  { text: 'Nếu bạn mua những thứ không cần, sớm muộn bạn sẽ phải bán những thứ mình cần.', by: 'Warren Buffett' },
  { text: 'Giá là thứ bạn trả, giá trị là thứ bạn nhận được.', by: 'Warren Buffett' },
  { text: 'Hãy cẩn thận với những khoản chi nhỏ; một lỗ rò nhỏ có thể làm chìm cả con tàu lớn.', by: 'Benjamin Franklin' },
  { text: 'Đầu tư vào tri thức luôn mang lại lợi nhuận cao nhất.', by: 'Benjamin Franklin' },
  { text: 'Ngân sách là bảo đồng tiền phải đi đâu, thay vì tự hỏi nó đã đi đâu.', by: 'Dave Ramsey' },
  { text: 'Quan trọng không phải bạn kiếm được bao nhiêu, mà là bạn giữ lại được bao nhiêu.', by: 'Robert Kiyosaki' },
  { text: 'Đừng làm việc vì tiền, hãy để tiền làm việc cho bạn.', by: 'Robert Kiyosaki' },
  { text: 'Giàu có không phải là có nhiều tiền, mà là có nhiều lựa chọn.', by: 'Chris Rock' },
  { text: 'Thời điểm tốt nhất để trồng một cái cây là 20 năm trước. Thời điểm tốt thứ hai là ngay bây giờ.', by: 'Ngạn ngữ' },
  { text: 'Kiến tha lâu cũng đầy tổ.', by: 'Tục ngữ Việt Nam' },
  { text: 'Ăn phải dành, có phải kiệm.', by: 'Tục ngữ Việt Nam' },
  { text: 'Làm khi lành, để dành khi đau.', by: 'Tục ngữ Việt Nam' },
  { text: 'Tích tiểu thành đại.', by: 'Thành ngữ' },
  { text: 'Từng khoản nhỏ cũng tạo nên mục tiêu lớn.', by: 'Quản lý thu chi' },
  { text: 'Chi tiêu có kế hoạch, tận hưởng cuộc sống trọn vẹn.', by: 'Quản lý thu chi' },
  { text: 'Tiết kiệm là dành sự quan tâm cho phiên bản tương lai của mình.', by: 'Quản lý thu chi' },
  { text: 'Một tách cà phê, một dòng ghi chép, một ngày bình yên.', by: 'Quản lý thu chi' },
];

const QUOTE_KEY = 'mmc_quote_i';
/** Câu đang hiện (giữ nguyên trong một lần mở app). */
export function currentQuote() {
  let i: number;
  try {
    i = Number(localStorage.getItem(QUOTE_KEY) ?? 0) || 0;
  } catch {
    i = new Date().getDate();
  }
  return QUOTES[((i % QUOTES.length) + QUOTES.length) % QUOTES.length];
}
/** Chuyển sang câu tiếp theo (gọi khi mở app và khi đăng nhập). */
export function nextQuote() {
  try {
    const i = Number(localStorage.getItem(QUOTE_KEY) ?? -1) || 0;
    // Nhảy một bước "ngẫu nhiên" để không lặp theo thứ tự cố định
    localStorage.setItem(QUOTE_KEY, String(i + 1 + Math.floor(Math.random() * (QUOTES.length - 1))));
  } catch {
    /* trình duyệt chặn bộ nhớ: dùng câu theo ngày */
  }
}

export const DEFAULT_THEME = 'thao';
