# Kế hoạch triển khai

## Giả định mặc định (do tài liệu yêu cầu để ngỏ hoặc thiếu thông tin)

| Vấn đề | Chọn | Ghi chú |
|---|---|---|
| Backend / lưu trữ | Node + Express + SQLite cục bộ | Không có thông tin Supabase; local-first, có thể chuyển sang Postgres sau vì SQL chuẩn |
| Số người dùng | 1 người / 1 bản cài | Đúng phạm vi app cá nhân |
| Đăng nhập | Mật khẩu cục bộ, không email | Không có dịch vụ gửi mail |
| Tiền tệ | Chỉ VND, số nguyên | Theo yêu cầu |
| Form | Controlled component + Zod phía server | Không dùng react-hook-form |
| Trợ lý | Rule-based nội bộ | Không gửi dữ liệu tài chính ra dịch vụ AI |
| Truy cập điện thoại | PWA qua mạng LAN | Không public ra Internet |

## Các giai đoạn

1. Nền tảng: cấu trúc dự án, schema + migration, tiền/ngày, xác thực, phiên, tự khóa.
2. Sổ giao dịch: tài khoản, danh mục 2 cấp, thu/chi/chuyển, ảnh chứng từ, xóa mềm, audit.
3. Kế hoạch tài chính: ngân sách + cảnh báo, tiết kiệm, công nợ, định kỳ, thông báo.
4. Phân tích: dashboard, báo cáo, so sánh, Monthly Recap, trợ lý.
5. Dữ liệu: nhập CSV/Excel (kiểm tra, trùng, hoàn tác), xuất, sao lưu/khôi phục, DEMO.
6. Giao diện: responsive desktop/mobile, theme, chế độ tối, ẩn số tiền, PWA.
7. Kiểm thử: 10 kịch bản nghiệp vụ bắt buộc + bảo mật (Vitest), e2e (Playwright desktop + mobile).
8. Tài liệu.

## Hướng phát triển tiếp (chưa làm)

- Reverse proxy HTTPS mẫu (Caddy) để mở camera trực tiếp trên điện thoại.
- Đồng bộ backup tự động lên Google Drive (cần người dùng đồng ý và cấp quyền).
- Đa tiền tệ.
