# Quản lý thu chi (trước đây: Ví của Thảo xinh gái, MY MONEY CAFÉ)

Ứng dụng quản lý tài chính cá nhân dạng **web app cài lên màn hình chính (PWA)**, chạy trên máy tính và điện thoại, dùng được offline. Toàn bộ dữ liệu (SQLite) lưu ngay trong trình duyệt của từng máy; có thể đồng bộ giữa các máy qua **Google Drive của chính người dùng**. Không có máy chủ riêng, không gửi dữ liệu cho bên thứ ba.

**Người dùng cuối: xem [HUONG_DAN_CAI_DAT.md](HUONG_DAN_CAI_DAT.md)** (đưa lên Netlify miễn phí, cài lên điện thoại, bật đồng bộ Drive).

Tính năng: thu / chi / chuyển tiền, nhiều tài khoản, danh mục 2 cấp, ảnh chứng từ (chụp bằng camera điện thoại), ngân sách tháng có cảnh báo 80/90/100%, mục tiêu tiết kiệm, công nợ, giao dịch định kỳ (chỉ ghi khi bạn xác nhận), thông báo, báo cáo + so sánh tháng, Monthly Recap, trợ lý hỏi đáp chạy nội bộ, nhập/xuất CSV-Excel, sao lưu/khôi phục, dữ liệu DEMO xóa được, đăng nhập + tự khóa, đồng bộ Google Drive.

## Dành cho người phát triển

```bash
npm install
npm run dev:web      # chạy giao diện tại http://localhost:5173 (dữ liệu trong trình duyệt)
npm run build        # typecheck + đóng gói vào dist/ (thư mục này là thứ đưa lên Netlify)
npm test             # 24 test nghiệp vụ (Vitest, chạy service trên Node + better-sqlite3)
npm run test:e2e     # Playwright: luồng chính desktop + mobile, đồng bộ Drive giả lập, offline
```

Kiến trúc: các service nghiệp vụ trong `server/services` dùng chung cho 2 môi trường. Trên trình duyệt chúng chạy qua `src/local` (sql.js + IndexedDB, bảng định tuyến `src/local/router.ts`). Trên Node chúng chạy qua Express (`server/app.ts`), hiện chỉ dùng cho test API và cho ai muốn tự chạy máy chủ (các mục dưới đây).

---

# Phụ lục: chạy bằng máy chủ Node (cách cũ, không bắt buộc)

## 1. Yêu cầu

- Node.js 22 LTS (tối thiểu 20). Kiểm tra: `node -v`
- Windows / macOS / Linux đều chạy được.

## 2. Cài đặt và chạy (dùng hằng ngày)

```bash
npm install          # cài thư viện, chỉ làm 1 lần
cp .env.example .env # (tùy chọn) Windows: copy .env.example .env
npm run build        # đóng gói giao diện
npm start            # chạy ứng dụng
```

Mở trình duyệt: http://localhost:3000

Lần đầu mở, ứng dụng yêu cầu đặt tên hiển thị và mật khẩu (tối thiểu 6 ký tự). CSDL được tạo và migrate tự động khi khởi động; muốn chạy migrate thủ công: `npm run db:migrate`.

Muốn xem thử với dữ liệu mẫu: vào **Cài đặt → Chung → Dữ liệu DEMO** (hoặc `npm run db:seed-demo`). Xóa DEMO: nút trong Cài đặt hoặc `npm run db:clear-demo`. Dữ liệu thật của bạn không bị ảnh hưởng.

## 3. Dùng trên điện thoại

1. Trong `.env` đặt `HOST=0.0.0.0`, chạy lại `npm start`.
2. Tìm IP máy tính (Windows: `ipconfig`, macOS/Linux: `ip a` hoặc `ifconfig`), ví dụ `192.168.1.20`.
3. Điện thoại cùng Wi-Fi mở `http://192.168.1.20:3000`.
4. Thêm vào màn hình chính: Safari → Chia sẻ → "Thêm vào MH chính"; Chrome Android → menu ⋮ → "Thêm vào màn hình chính".

Lưu ý:
- Chỉ mở `0.0.0.0` trong mạng nhà tin cậy. Không mở cổng ra Internet (port forwarding).
- Qua http thường, một số trình duyệt không cho mở camera trực tiếp; nút "Chọn ảnh" vẫn chụp/chọn ảnh từ thư viện được.
- Máy tính phải đang bật thì điện thoại mới truy cập được.

## 4. Sao lưu và khôi phục

- Tự động: mỗi ngày 1 bản khi ứng dụng chạy, giữ 14 bản gần nhất trong `data/backups/`.
- Thủ công trong app: **Cài đặt → Dữ liệu → Tạo bản sao lưu / Tải về**.
- Dòng lệnh: `npm run backup` và `npm run restore -- <đường-dẫn-file.zip>`.
- Khôi phục sẽ ghi đè dữ liệu hiện tại: app bắt gõ `KHOI PHUC` để xác nhận và tự tạo một bản `before-restore` trước khi ghi đè.
- Khuyến nghị: định kỳ chép thư mục `data/backups/` sang Google Drive / USB.

## 5. Lệnh cho người phát triển

| Lệnh | Việc làm |
|---|---|
| `npm run dev` | Chạy API (cổng 3000) + Vite (cổng 5173) có hot reload |
| `npm run typecheck` | Kiểm tra kiểu TypeScript cả frontend và server |
| `npm run lint` | ESLint |
| `npm test` | 24 test nghiệp vụ + bảo mật (Vitest + Supertest) |
| `npm run test:e2e` | Kiểm thử giao diện Playwright (desktop + mobile) |
| `npm run build` | Typecheck + build giao diện vào `dist/` |

Chạy e2e cần Chromium của Playwright (`npx playwright install chromium`) hoặc chỉ đường dẫn có sẵn: `PW_CHROMIUM_PATH=/duong/dan/chromium npm run test:e2e`.

## 6. Cập nhật phiên bản

1. Sao lưu trước (`npm run backup`).
2. Chép mã mới đè lên, **giữ nguyên thư mục `data/` và file `.env`**.
3. `npm install && npm run build && npm start`. Migration mới (nếu có) tự chạy.

## 7. Tài liệu khác

- [docs/USER_GUIDE.md](docs/USER_GUIDE.md): hướng dẫn sử dụng
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): kiến trúc, quyết định kỹ thuật
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md): cấu trúc CSDL
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md)

Thiết kế và tên gọi là của riêng dự án, không dùng logo hay nhận diện thương hiệu của bên thứ ba.

## Cập nhật bản web (Netlify tự build)

Mã nguồn ở GitHub, Netlify tự build mỗi khi có thay đổi:
- Pull request → Netlify tạo link xem thử `deploy-preview-<số>--thaota.netlify.app`, không ảnh hưởng site chính.
- Merge vào `main` → site chính thaota.netlify.app cập nhật.
- Khi thử trên link xem thử, dùng tài khoản thử, không đăng nhập tài khoản thật.
