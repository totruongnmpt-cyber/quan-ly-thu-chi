# Trạng thái triển khai

Cập nhật: 02/12/2026

## DONE

- [x] Schema SQLite + migration tự động, khóa ngoại, CHECK, chỉ mục
- [x] Đăng nhập mật khẩu (scrypt), phiên httpOnly, tự khóa sau N phút, khóa thủ công, chống dò mật khẩu, CSRF header
- [x] Tài khoản (5 loại, số dư đầu kỳ, chặn xóa khi đang dùng)
- [x] Danh mục 2 cấp, danh mục mặc định, lưu trữ thay vì xóa khi đã dùng
- [x] Giao dịch thu / chi / chuyển, sửa, nhân bản, xóa mềm, xóa hàng loạt có xác nhận, lọc, tìm, phân trang
- [x] Ảnh chứng từ: chụp camera / chọn ảnh, nén phía client, kiểm tra magic bytes, dọn file mồ côi
- [x] Ngân sách tháng, cảnh báo 80/90/100%, ngân sách 0, sao chép tháng trước, lịch sử hạn mức
- [x] Mục tiêu tiết kiệm, góp / rút, tự hoàn thành, tạo chuyển tiền khi gắn tài khoản
- [x] Công nợ phải thu / phải trả, thu / trả từng phần, không tính trùng thu chi, nhắc đến hạn
- [x] Giao dịch định kỳ (chỉ ghi khi xác nhận), giữ ngày 31
- [x] Thông báo (không trùng lặp)
- [x] Dashboard, báo cáo, so sánh tháng, báo cáo ngân sách / tiết kiệm / công nợ, Monthly Recap, in
- [x] Trợ lý hỏi đáp nội bộ (rule-based tiếng Việt)
- [x] Nhập CSV/Excel: mẫu, ánh xạ cột, dòng lỗi, phát hiện trùng, 2 chế độ, hoàn tác
- [x] Xuất Excel/CSV (chống CSV injection), xuất JSON toàn bộ
- [x] Sao lưu thủ công / tự động hằng ngày, khôi phục có xác nhận + bản an toàn
- [x] Dữ liệu DEMO gắn nhãn, nạp / xóa
- [x] Giao diện responsive (desktop sidebar, mobile bottom nav + nút +), 6 theme, chế độ tối, ẩn số tiền, PWA
- [x] 24 test Vitest (10 kịch bản bắt buộc + bảo mật, backup, import/export, ngày giờ VN): đạt
- [x] E2E Playwright desktop 1366×900 + mobile Pixel 7: đạt, có kiểm tra không tràn ngang
- [x] ESLint, typecheck, build production: đạt
- [x] Tài liệu: README, ARCHITECTURE, DATABASE_SCHEMA, USER_GUIDE, PLAN, STATUS, .env.example

- [x] Bản web offline (PWA): SQLite chạy trong trình duyệt (sql.js), lưu IndexedDB, service worker cho chạy offline, khóa 1 tab
- [x] Đồng bộ Google Drive (appDataFolder): đẩy/kéo file dữ liệu, ảnh tải lên từng file và tải về khi xem, hỏi khi xung đột và giữ bản còn lại làm sao lưu
- [x] E2E: đồng bộ máy tính <-> điện thoại với Drive giả lập (có ảnh, có xung đột), mở app khi mất mạng
- [x] Hướng dẫn cài đặt cho người dùng (HUONG_DAN_CAI_DAT.md)

## IN PROGRESS

- (không có)

## BLOCKED

- (không có). Supabase đã thay bằng đồng bộ Google Drive theo lựa chọn của người dùng.

## NOT STARTED

- Đa tiền tệ
- Thử nghiệm trên iPhone / Android thật và với Google thật (mới kiểm tra bằng Chromium + Google Drive giả lập)
- Mã hóa dữ liệu trên máy bằng mật khẩu (hiện mật khẩu chỉ khóa giao diện)
- Đồng bộ mức từng giao dịch (hiện đồng bộ cả file, xung đột thì người dùng chọn bản)

## Ghi chú

- `react-hook-form` và `@hookform/resolvers` có trong devDependencies nhưng không dùng; có thể gỡ.

## Cập nhật 02/12/2026 (v1.1.0): Ví của Thảo xinh gái
- Đổi tên app ở mọi nơi (PWA, APK label "Ví của Thảo", versionCode 2, cùng package và chứng chỉ ký nên cài đè được).
- Ảnh đại diện + ảnh bìa: nén trên máy (canvas), lưu trong app_settings (avatar_photo, cover_photo) dạng data URL đã kiểm tra, đi theo file DB khi đồng bộ Drive. Không nằm trong bản build.
- Giao diện: tông mặc định "Thảo" (xanh lá ấm, nâu be, hồng đất), bo góc mềm, icon app mới.
- Bố cục dễ dùng trên điện thoại: thanh dưới Tổng quan / Tài khoản / + / Báo cáo / Khác; lưới phím tắt màu ở Tổng quan; trang Khác; "Mục hay dùng" khi ghi chép (nhớ trên máy); Báo cáo → Lịch thu chi theo ngày.
- Kiểm tra: typecheck, lint, 25 unit test, 7 e2e (thêm test ảnh cá nhân) đều đạt.

## Cập nhật 02/12/2026 (v1.2.0)
- Danh mục mặc định có danh mục con (Ăn sáng/trưa/tối, Xăng xe, Gửi xe, Tiền điện/nước, Học phí, Hiếu hỉ...). POST /categories/suggested bổ sung phần còn thiếu cho dữ liệu cũ, không trùng.
- Điều chỉnh số dư: POST /accounts/:id/adjust ghi chênh lệch thành thu/chi vào danh mục "Điều chỉnh số dư".
- Báo cáo: /reports/net-worth (Tổng có − Tổng nợ) và /reports/counterparty (thu chi theo đối tượng).
- Nút + ghi nhanh thêm Cho vay, Đi vay, Điều chỉnh số dư; tìm danh mục; nhắc cài app trên iPhone (Safari).
- Kiểm tra: typecheck, lint, 29 unit test, 7 e2e đạt.

## Cập nhật 02/12/2026 (v1.3.0): giao diện kiểu ứng dụng
- Điện thoại: thanh tiêu đề hiện tên màn hình, nút quay lại ở màn hình con, nút phụ gom vào menu ⋮ (bảng trượt từ dưới). Bỏ menu hamburger, dùng thanh dưới + trang Khác.
- Tab dạng gạch chân, dính dưới thanh tiêu đề; thanh dưới kiểu Material (ô sáng quanh mục đang chọn), nút Ghi chép ở giữa.
- Phông chữ một kiểu (Be Vietnam Pro), bỏ Playfair. Chặn bôi đen chữ trên nút/thanh, chặn phóng to khi bấm ô nhập trên iPhone, hiệu ứng chuyển màn hình nhẹ.
- Kiểm tra: 29 unit test, 8 e2e đạt.

## Cập nhật 02/12/2026 (v1.4.0)
- Tổng quan bố trí theo nhóm: Chỉ số (ô màu + đồng hồ tỷ lệ tiết kiệm) → Phân tích chi tiêu (cơ cấu, top danh mục, cộng dồn thu/chi, chi theo thứ) → Xu hướng (1 thẻ, 3 chế độ) → Kế hoạch & sổ sách.
- 3 chủ đề mới: Quán cà phê xanh, Tết, Giáng sinh (màu + họa tiết nền SVG + hình trang trí thẻ chào + lời chào riêng). Không dùng logo/nhãn hiệu.
- Danh mục con "Starbucks (bánh & nước)", "Bánh ngọt" dưới Cà phê & đồ uống.

## v1.5.0 (2026-12-02)
- Báo cáo riêng từng tài khoản: Tài khoản → bấm thẻ → tab "Báo cáo thu chi" (chọn tháng; Thu/Chi/Thu−Chi; dòng tiền đầu tháng → cuối tháng gồm chuyển khoản, công nợ; biểu đồ thu chi và số dư theo ngày; cơ cấu danh mục; khoản chi lớn nhất; xuất Excel tháng). API: GET /reports/account/:id.
- Báo cáo → tab "Theo tài khoản": thu/chi/cuối kỳ từng tài khoản trong kỳ. API: GET /reports/accounts. Thẻ tài khoản hiện thu/chi tháng này.
- Bảng màu mặc định mới: xanh ngọc #269176, vàng champagne, hồng phấn trên nền trắng ấm. Thêm chủ đề "Hồng phấn & vàng champagne", "Xanh biển trong trẻo"; bảng màu cũ giữ ở "Thảo cổ điển".
- Test: 30 unit, e2e smoke có bước báo cáo tài khoản.

## v1.6.0 (2026-12-02)
- Màu mặc định tối giản: nền #F6F7F9, thẻ trắng, một màu nhấn xanh ngọc #10967A; ô chỉ số nền trắng số tô màu; icon lối tắt cùng một tông.
- Ảnh bìa minh họa SVG cho 3 chủ đề (src/features/dashboard/ThemeScene.tsx): quán cà phê (ly giấy ghi tên Thảo, ly đá xay kem caramel, đèn dây, bánh), Tết Đinh Mùi 2027 (dê linh vật, mai đào, đèn lồng, pháo, bánh chưng, lì xì, nền đỏ), Giáng sinh (cây thông, quà, ông già Noel, tuần lộc, quả cầu tuyết gấu bông). Không logo/tên thương hiệu.
- Hiệu ứng rơi tuyết / hoa mai (FallingDecor), tắt khi máy bật giảm chuyển động. Thanh tiêu đề đổi màu theo chủ đề Tết/cà phê.

## v1.7.0 (2026-12-02)
- Giao diện làm lại theo ảnh mẫu người dùng gửi: lục bảo #0E7A50 + vàng kim, nền có sóng/lá xanh nhạt (src/app/BackgroundDecor.tsx), thẻ chào viền vàng có heo đất + tiền vàng (PiggyArt.tsx), vương miện trên ảnh đại diện, icon lối tắt bóng nổi nhiều màu (.glossy), ô chỉ số dùng chung src/components/KpiTile.tsx (soft/solid), Card có dải tiêu đề (prop band), thanh điều hướng có gạch chân và nút + tròn bóng.

## v1.8.0 (2026-12-02)
- Chủ đề mới: 8/3 (women83) và 30/4 (r304, số năm kỷ niệm tự tính = năm 30/4 sắp tới − 1975). Ảnh bìa SVG trong ThemeScene.tsx.
- Quán cà phê làm lại theo ảnh mẫu: nền kem, thanh tiêu đề xanh, thẻ chào có ly đá xay kem socola trên đế gỗ (CoffeeArt, ly trơn ghi tên "Thảo", không logo), icon cùng tông xanh, chi màu nâu cà phê, câu trích dẫn chữ viết tay (font Dancing Script).
- Câu lệnh tạo ảnh bìa bằng ChatGPT/Gemini: /mnt/project-files/my-money-cafe/ai-prompts/CAU_LENH_TAO_ANH_BIA.md (ảnh không chữ, không logo).

## v1.8.1 (2026-12-02)
- Ảnh bìa tạo bằng ChatGPT (qua Chrome của người dùng, không chữ, không logo) cho chủ đề quán cà phê và Tết: public/covers/*.webp, được service worker lưu sẵn để chạy offline (vite.config.ts quét thư mục con của public).
- Hướng dẫn cài đặt thêm Phần H (báo cáo tài khoản, chủ đề, tạo ảnh bìa bằng AI).

## v1.9.0 (2026-12-03)
- Đổi tên app thành "Quản lý thu chi" (web, PWA manifest, nhãn APK, file Excel, hướng dẫn). Package id và khóa ký giữ nguyên nên APK cài đè được.
