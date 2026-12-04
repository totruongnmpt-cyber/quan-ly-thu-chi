/**
 * Danh mục mặc định. icon = tên icon Lucide (kebab-case). Danh mục con tham khảo cách chia của các app sổ thu chi phổ biến
 * (Ăn sáng/trưa/tối, Xăng xe, Điện, Nước, Học phí...) để ghi chép nhanh và báo cáo chi tiết hơn.
 */
export interface SeedCategory {
  name: string;
  icon: string;
  color: string;
  children?: { name: string; icon: string; color?: string }[];
}

export const DEFAULT_INCOME: SeedCategory[] = [
  { name: 'Lương', icon: 'briefcase', color: '#2E8B57' },
  { name: 'Thưởng', icon: 'gift', color: '#C9A96E' },
  { name: 'Thu nhập kinh doanh', icon: 'store', color: '#245B45' },
  { name: 'Thu nhập phụ', icon: 'sparkles', color: '#6B8E5A' },
  { name: 'Lãi tiền gửi/đầu tư', icon: 'trending-up', color: '#3C7A63' },
  { name: 'Tiền được tặng', icon: 'heart', color: '#DDA6A5' },
  { name: 'Thu hồi khoản cho vay', icon: 'hand-coins', color: '#795548' },
  { name: 'Hoàn tiền / bán đồ cũ', icon: 'coins', color: '#D99A35' },
  { name: 'Thu nhập khác', icon: 'circle-plus', color: '#747474' },
];

export const DEFAULT_EXPENSE: SeedCategory[] = [
  {
    name: 'Ăn uống', icon: 'utensils', color: '#C96F75',
    children: [
      { name: 'Ăn sáng', icon: 'croissant' }, { name: 'Ăn trưa', icon: 'soup' }, { name: 'Ăn tối', icon: 'salad' },
      { name: 'Nhà hàng', icon: 'utensils-crossed' }, { name: 'Sinh nhật', icon: 'cake' }, { name: 'Liên hoan', icon: 'party-popper' },
      { name: 'Đi chợ, siêu thị', icon: 'shopping-cart' },
    ],
  },
  {
    name: 'Cà phê & đồ uống', icon: 'coffee', color: '#795548',
    children: [{ name: 'Starbucks (bánh & nước)', icon: 'coffee', color: '#1F7A55' }, { name: 'Trà sữa, nước ngọt', icon: 'cup-soda' }, { name: 'Bánh ngọt', icon: 'cake' }],
  },
  {
    name: 'Mua sắm', icon: 'shopping-bag', color: '#DDA6A5',
    children: [{ name: 'Đồ gia dụng', icon: 'sofa' }, { name: 'Đồ điện tử', icon: 'smartphone' }, { name: 'Mua online', icon: 'tag' }],
  },
  {
    name: 'Mỹ phẩm & làm đẹp', icon: 'sparkles', color: '#D98BA0',
    children: [{ name: 'Mỹ phẩm', icon: 'brush' }, { name: 'Làm tóc, làm nail', icon: 'scissors' }, { name: 'Spa, chăm sóc da', icon: 'flower' }],
  },
  {
    name: 'Thời trang', icon: 'shirt', color: '#B07AA1',
    children: [{ name: 'Quần áo', icon: 'shirt' }, { name: 'Giày dép', icon: 'footprints' }, { name: 'Túi, phụ kiện', icon: 'glasses' }],
  },
  {
    name: 'Chăm sóc sức khỏe', icon: 'heart-pulse', color: '#E07A5F',
    children: [{ name: 'Khám chữa bệnh', icon: 'stethoscope' }, { name: 'Thuốc men', icon: 'pill' }, { name: 'Thể thao, gym', icon: 'dumbbell' }, { name: 'Bảo hiểm sức khỏe', icon: 'shield-check' }],
  },
  {
    name: 'Giáo dục', icon: 'graduation-cap', color: '#4A7C9B',
    children: [{ name: 'Học phí', icon: 'school' }, { name: 'Sách vở', icon: 'book-open' }, { name: 'Khóa học bản thân', icon: 'laptop' }],
  },
  {
    name: 'Gia đình', icon: 'users', color: '#245B45',
    children: [{ name: 'Biếu bố mẹ', icon: 'heart-handshake' }, { name: 'Con cái', icon: 'baby' }, { name: 'Sữa, bỉm', icon: 'milk' }, { name: 'Đồ chơi', icon: 'toy-brick' }, { name: 'Thú cưng', icon: 'paw-print' }],
  },
  {
    name: 'Điện & nước', icon: 'zap', color: '#D99A35',
    children: [{ name: 'Tiền điện', icon: 'zap' }, { name: 'Tiền nước', icon: 'droplet' }, { name: 'Gas', icon: 'flame' }, { name: 'Internet', icon: 'wifi' }, { name: 'Điện thoại', icon: 'phone' }, { name: 'Truyền hình', icon: 'tv' }],
  },
  {
    name: 'Nhà cửa', icon: 'home', color: '#8D6E63',
    children: [{ name: 'Thuê nhà', icon: 'key-round' }, { name: 'Sửa chữa nhà', icon: 'hammer' }, { name: 'Giúp việc, dọn dẹp', icon: 'brush' }],
  },
  {
    name: 'Đi lại', icon: 'car', color: '#5C7C8A',
    children: [
      { name: 'Xăng xe', icon: 'fuel' }, { name: 'Gửi xe', icon: 'square-parking' }, { name: 'Rửa xe', icon: 'droplet' },
      { name: 'Sửa chữa, bảo dưỡng xe', icon: 'wrench' }, { name: 'Taxi, xe ôm', icon: 'car-taxi-front' }, { name: 'Bảo hiểm xe', icon: 'shield-check' },
    ],
  },
  { name: 'Du lịch', icon: 'plane', color: '#3E8E9E', children: [{ name: 'Vé máy bay, tàu xe', icon: 'ticket' }, { name: 'Khách sạn', icon: 'bed' }] },
  {
    name: 'Giải trí', icon: 'clapperboard', color: '#9C6ADE',
    children: [{ name: 'Phim ảnh, ca nhạc', icon: 'music' }, { name: 'Vui chơi', icon: 'gamepad' }, { name: 'Ứng dụng, đăng ký', icon: 'smartphone' }],
  },
  {
    name: 'Hiếu hỉ', icon: 'flower', color: '#D98BA0',
    children: [{ name: 'Cưới xin', icon: 'gem' }, { name: 'Ma chay', icon: 'flower' }, { name: 'Thăm hỏi', icon: 'heart-handshake' }, { name: 'Sinh nhật', icon: 'cake' }],
  },
  { name: 'Quà tặng', icon: 'gift', color: '#C9A96E' },
  { name: 'Giao lưu, quan hệ', icon: 'handshake', color: '#E8A87C' },
  { name: 'Từ thiện', icon: 'hand-heart', color: '#E8A87C' },
  { name: 'Hóa đơn & dịch vụ', icon: 'receipt', color: '#6D6875' },
  { name: 'Phí ngân hàng', icon: 'landmark', color: '#747474', children: [{ name: 'Phí chuyển khoản', icon: 'arrow-left-right' }, { name: 'Phí thường niên thẻ', icon: 'credit-card' }] },
  { name: 'Trả lãi vay', icon: 'percent', color: '#A1887F' },
  { name: 'Chi phí khác', icon: 'circle-ellipsis', color: '#A1887F' },
];
