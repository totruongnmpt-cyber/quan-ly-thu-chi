# Kiến trúc MY MONEY CAFÉ

## Tổng quan

```
Trình duyệt (React SPA, PWA)  ──HTTP /api──>  Node + Express  ──>  SQLite (data/my-money-cafe.db)
                                                   │
                                                   └──> data/attachments/YYYY/MM/*.jpg|png|pdf
                                                   └──> data/backups/*.zip
```

Một tiến trình Node phục vụ cả API và giao diện đã build (`dist/`). Mặc định chỉ nghe `127.0.0.1`.

## Quyết định chính (và lý do)

| Hạng mục | Chọn | Lý do |
|---|---|---|
| Lưu trữ | SQLite qua better-sqlite3 (WAL, khóa ngoại bật) | Không có tài khoản Supabase; 1 file dễ sao lưu; giao dịch ACID đồng bộ |
| Backend | Express 5 + Zod 4 | Đơn giản, validate mọi input ở server |
| Frontend | React 19, Vite, Tailwind 3, TanStack Query, Recharts | Nhẹ, build nhanh, responsive |
| Form | Controlled component + validate phía server (Zod) | Không dùng react-hook-form dù có trong devDependencies; form nhỏ, ít trường, tránh thêm lớp trừu tượng |
| Tiền | INTEGER đồng VND, tối đa 1e15 | Không có sai số số thực |
| Ngày | `YYYY-MM-DD` giờ Việt Nam; timestamp hệ thống ISO UTC | Báo cáo theo ngày VN không lệch múi giờ |
| Xóa giao dịch | Xóa mềm (`deleted_at`) | Có thể truy vết, audit log |

## Bảo mật

- Mật khẩu băm scrypt (`scrypt$N$salt$hash`), không lưu plaintext.
- Phiên: token ngẫu nhiên trong cookie httpOnly, sameSite=strict; DB chỉ lưu sha256(token).
- Tự khóa: server hết phiên sau `auto_lock_minutes` không hoạt động (mặc định 15 phút) + đồng hồ idle phía client.
- Chống dò mật khẩu: 5 lần sai → khóa 30 giây, nhân đôi mỗi lần, tối đa 15 phút.
- CSRF: mọi request thay đổi dữ liệu phải có header `x-mmc-client: 1` (form từ site khác không gửi được) + sameSite=strict.
- Helmet + CSP chặt; không có secret trong frontend.
- File tải lên: kiểm tra magic bytes (JPEG/PNG/WebP/GIF/HEIC/PDF), tên file ngẫu nhiên, quyền 0600, giới hạn dung lượng.
- CSV xuất ra chống CSV injection (ô bắt đầu bằng `= + - @` được thêm `'`).
- Log không ghi số tiền/nội dung giao dịch. Không lưu số thẻ, CVV, mật khẩu ngân hàng.
- Khôi phục backup: chống zip-slip, kiểm tra `integrity_check` và đủ bảng trước khi ghi đè; luôn tạo bản an toàn trước.

## Quy tắc nghiệp vụ cốt lõi

- Giao dịch hợp lệ: `deleted_at IS NULL AND status='CONFIRMED'`.
- Số dư tài khoản = số dư đầu kỳ + thu − chi ± chuyển + DEBT_IN − DEBT_OUT (`server/services/ledger.ts`).
- TRANSFER không tính vào thu/chi; tổng tài sản không đổi.
- DEBT_IN / DEBT_OUT (vay, cho vay, trả nợ) làm đổi số dư nhưng không tính là thu/chi, tránh đếm hai lần.
- Tiết kiệm: góp vào mục tiêu là phân bổ nội bộ; nếu mục tiêu gắn tài khoản riêng khác tài khoản nguồn thì tạo TRANSFER.
- Định kỳ: không tự ghi sổ, chỉ tạo thông báo; người dùng bấm xác nhận mới tạo giao dịch thật.
- Ngân sách: cảnh báo ở 80/90/100%; hạn mức 0 không chia cho 0 (pct = null).
- Mọi thay đổi dữ liệu → frontend làm mới toàn bộ query, nên số dư, báo cáo, ngân sách luôn khớp.

## Cấu trúc thư mục

```
server/
  app.ts            định tuyến API, xử lý lỗi
  index.ts          khởi động, housekeeping mỗi 6h (dọn ảnh mồ côi, sao lưu tự động)
  db.ts, store.ts   mở DB, migrate, kiểm tra file DB
  lib/              tiền, ngày, lỗi, audit
  services/         nghiệp vụ: accounts, categories, transactions, budgets, savings,
                    debts, recurring, notifications, reports, assistant,
                    importExport, backup, demo, attachments, auth
  scripts/          migrate, seed-demo, clear-demo, backup, restore
database/
  migrations/       SQL migration
  seeds/            danh mục mặc định
src/
  app/              layout, đăng nhập, theme, routes
  components/       UI dùng chung, biểu đồ
  features/         từng màn hình
  lib/              api, định dạng, nén ảnh
tests/              Vitest (nghiệp vụ, bảo mật), e2e Playwright
```

## Giới hạn đã biết

- Một người dùng trên một bản cài (đúng phạm vi app cá nhân).
- Không đồng bộ đám mây tự động; dùng sao lưu file.
- Truy cập từ điện thoại qua LAN dùng http; muốn https cần reverse proxy (Caddy/nginx) và đặt `COOKIE_SECURE=true`.
- Trợ lý là rule-based (từ khóa tiếng Việt), không phải mô hình AI; trả lời được các câu hỏi phổ biến về chi tiêu, ngân sách, tiết kiệm, nợ.
