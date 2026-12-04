# Hướng dẫn sử dụng MY MONEY CAFÉ

## Bắt đầu

1. Chạy ứng dụng (xem README), mở http://localhost:3000.
2. Lần đầu: nhập tên hiển thị, mật khẩu, chọn màu giao diện. App tạo sẵn tài khoản "Tiền mặt" và bộ danh mục thu/chi mặc định.
3. Vào **Tài khoản** thêm ngân hàng, ví điện tử... với số dư đầu kỳ và ngày bắt đầu theo dõi.
4. Muốn xem thử trước: **Cài đặt → Chung → mục Dữ liệu DEMO → tạo dữ liệu mẫu**. Dữ liệu DEMO có nhãn riêng và xóa được bất kỳ lúc nào, không đụng dữ liệu thật.

## Ghi chép hằng ngày

- Điện thoại: bấm nút **+** giữa thanh dưới. Máy tính: menu trái → Giao dịch → **Thêm khoản thu / Thêm khoản chi**.
- Chọn **Khoản chi / Khoản thu / Chuyển tiền**, nhập số tiền, chọn danh mục và tài khoản.
- **Ảnh chứng từ**: bấm "Chụp ảnh" (mở camera) hoặc "Chọn ảnh". Ảnh được nén còn ~1600px trước khi tải lên. Hỗ trợ JPG, PNG, WebP, HEIC, PDF.
- **Lưu & thêm tiếp** để nhập nhiều khoản liên tục. Trên máy tính: Ctrl + Enter để lưu nhanh.
- Chuyển tiền giữa các tài khoản của bạn không tính là thu hay chi.

Trong **Giao dịch**: lọc theo kỳ, loại, tài khoản, danh mục, tìm theo nội dung; bấm vào một dòng để xem chi tiết, sửa, nhân bản hoặc xóa. Chọn nhiều dòng để xóa hàng loạt (có hỏi xác nhận).

## Ngân sách

- **Ngân sách → Thêm**: chọn danh mục chi và hạn mức tháng. Ngân sách của danh mục cha tính cả danh mục con.
- Thanh màu: xanh (an toàn), vàng (≥ 80%), cam (≥ 90%), đỏ (≥ 100%). App tạo thông báo ở các mốc này.
- **Sao chép tháng trước** để dùng lại hạn mức. Mỗi lần đổi hạn mức được ghi lịch sử.

## Tiết kiệm

- Tạo mục tiêu với số tiền, ngày mong muốn. Có thể gắn một tài khoản tiết kiệm riêng.
- **Góp / Rút**: nếu mục tiêu gắn tài khoản khác tài khoản nguồn, app tạo giao dịch chuyển tiền; nếu không, chỉ ghi nhận phân bổ. Không tính là chi tiêu.
- Đạt 100% tự chuyển trạng thái Hoàn thành.

## Công nợ

- **Phải thu**: người khác nợ bạn. **Phải trả**: bạn nợ người khác.
- Tick ô "Ghi nhận tiền đã đưa cho vay / đã nhận khi vay" nếu tiền thực sự ra/vào tài khoản. Bỏ chọn với khoản nợ cũ phát sinh trước khi theo dõi.
- Mỗi lần thu/trả: số dư tài khoản thay đổi nhưng không tính vào thu nhập/chi tiêu (tránh đếm hai lần). Không cho trả vượt số còn lại.
- Khoản đến hạn trong 3 ngày được nhắc trong Thông báo.

## Giao dịch định kỳ

Lương, tiền nhà, điện nước, gói cước... App **không tự ghi**. Đến hạn sẽ hiện ở Tổng quan và Thông báo; bạn bấm **Xác nhận** (có thể sửa số tiền) hoặc **Bỏ qua kỳ này**.

## Báo cáo

- **Tổng quan**: thu, chi, dòng tiền ròng, tỷ lệ tiết kiệm, cơ cấu chi theo danh mục, xu hướng, tài sản theo thời gian, giao dịch lớn nhất.
- **So sánh**: tháng này với tháng trước theo từng danh mục.
- **Ngân sách / Tiết kiệm / Công nợ**: báo cáo riêng.
- **Recap**: tóm tắt một tháng dạng thẻ, in hoặc lưu PDF được (Ctrl + P).
- Nút xuất Excel/CSV ở tab Tổng quan và tab Ngân sách của Báo cáo.

## Trợ lý

Hỏi bằng tiếng Việt, ví dụ: "Tháng này tôi đã chi bao nhiêu?", "Danh mục nào tốn nhất?", "Ngân sách nào sắp vượt?". Trợ lý chạy nội bộ, chỉ đọc dữ liệu, không gửi ra ngoài và không tự sửa giao dịch.

## Nhập / xuất dữ liệu

- **Cài đặt → Nhập dữ liệu**: tải mẫu Excel/CSV, chọn file, kiểm tra ánh xạ cột, xem dòng lỗi và dòng trùng, rồi nhập các dòng hợp lệ (có thể bỏ qua dòng trùng). Có thể **Hoàn tác lần nhập này** nếu nhập nhầm.
- Số tiền chấp nhận dạng `1.500.000`, `1,500,000`, `1500000`; ngày `dd/MM/yyyy` hoặc `yyyy-MM-dd`.
- **Cài đặt → Dữ liệu**: xuất giao dịch, danh mục, tài khoản, ngân sách, công nợ ra Excel/CSV hoặc toàn bộ ra JSON.

## Sao lưu và an toàn

- Sao lưu tự động mỗi ngày khi app đang chạy (giữ 14 bản). Tạo thủ công và tải về trong **Cài đặt → Dữ liệu**. Nên chép bản sao lưu ra nơi khác định kỳ.
- Khôi phục yêu cầu gõ `KHOI PHUC`; app tạo bản sao an toàn trước khi ghi đè.
- Biểu tượng con mắt ở thanh trên: làm mờ số tiền khi dùng nơi công cộng.
- Biểu tượng ổ khóa: khóa ngay. App tự khóa sau 15 phút không dùng (đổi trong **Cài đặt → Bảo mật**).
- Quên mật khẩu: không có cách lấy lại qua email (app không gửi dữ liệu ra ngoài). Hãy ghi nhớ mật khẩu; nếu mất, chỉ còn cách khôi phục từ bản sao lưu cùng mật khẩu cũ.

## Giao diện

**Cài đặt → Chung**: 6 chủ đề màu (Forest, Rose, Mocha, Matcha, Caramel, Lavender) và chế độ tối.
