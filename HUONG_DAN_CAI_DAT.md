# Hướng dẫn cài Quản lý thu chi (dùng trên máy tính và điện thoại, chạy được offline)

App không cần cài Node hay bật máy tính. Anh chỉ cần làm các phần dưới đây **một lần**. Trên Android có thể cài file APK (phần E) thay cho phần B. Phần A và B mất khoảng 5 phút; phần C (đồng bộ Google Drive) khoảng 10 phút và có thể làm sau.

---

## Phần A. Đưa app lên mạng (làm trên máy tính)

1. Giải nén file `my-money-cafe-web.zip`. Anh sẽ có thư mục `my-money-cafe-web`.
2. Mở https://app.netlify.com/signup và bấm **Sign up with Google**. Gói miễn phí là đủ.
3. Mở https://app.netlify.com/drop, rồi **kéo thả cả thư mục** `my-money-cafe-web` vào ô giữa màn hình.
4. Đợi vài giây. Netlify sẽ hiện địa chỉ dạng `https://ten-ngau-nhien.netlify.app`.
5. Nên đổi sang tên dễ nhớ: vào **Project configuration → Change project name**, nhập ví dụ `vi-cua-thao`. Địa chỉ mới sẽ là `https://vi-cua-thao.netlify.app`. **Ghi lại địa chỉ này** để dùng ở phần C.
6. Nếu mở link mà bị hỏi mật khẩu, tức là project đang ở chế độ riêng tư. Vào cài đặt project, tìm mục **Visitor access / Password protection** và chuyển sang công khai (Public).

## Phần B. Cài app lên máy

| Thiết bị | Cách cài |
|---|---|
| iPhone | Mở link bằng **Safari**, bấm nút Chia sẻ, chọn **Thêm vào MH chính** |
| Android | Mở link bằng **Chrome**, bấm menu ⋮, chọn **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**) |
| Máy tính | Mở link bằng Chrome/Edge, bấm biểu tượng **Cài đặt** ở cuối thanh địa chỉ |

- Lần đầu mở app: đặt tên và mật khẩu. Dùng **cùng một mật khẩu** trên mọi máy.
- Sau lần mở đầu tiên có mạng, app chạy được cả khi **không có mạng**. Dữ liệu lưu ngay trên máy.

## Phần C. Bật đồng bộ Google Drive (để máy tính và điện thoại dùng chung dữ liệu)

### C1. Tạo mã Client ID (làm 1 lần trên máy tính)

1. Mở https://console.cloud.google.com và đăng nhập Gmail của anh.
2. Bấm ô chọn dự án ở góc trên bên trái, chọn **New project**, đặt tên `My Money Cafe`, rồi bấm **Create**. Đợi xong thì chọn dự án vừa tạo.
3. Gõ **Google Drive API** vào ô tìm kiếm trên cùng, mở kết quả, rồi bấm **Enable**.
4. Mở menu ☰, vào **APIs & Services → OAuth consent screen** (trang này có thể có tên **Google Auth Platform**), rồi bấm **Get started**:
   - App name: `My Money Cafe`
   - User support email: Gmail của anh
   - Audience: **External**
   - Contact information: Gmail của anh. Tick đồng ý, rồi bấm **Create**.
5. Vào mục **Audience**, tìm phần **Test users**, bấm **Add users** và nhập Gmail sẽ dùng để đồng bộ. Giữ trạng thái **Testing**, không cần bấm Publish.
6. Vào mục **Clients**, bấm **Create client**:
   - Application type: **Web application**
   - Name: `My Money Cafe`
   - Ở **Authorized JavaScript origins**, bấm **Add URI** và nhập đúng địa chỉ ở phần A, ví dụ `https://vi-cua-thao.netlify.app`. Không có dấu `/` ở cuối.
   - Bấm **Create**, rồi **chép Client ID** (có dạng `123...-abc.apps.googleusercontent.com`).

Client ID không phải mật khẩu, nên lưu lại ở đâu cũng được.

### C2. Kết nối trên máy tính

1. Trong app, vào **Cài đặt → Xuất & sao lưu → Đồng bộ Google Drive**.
2. Dán Client ID, rồi bấm **Kết nối Google Drive** và chọn Gmail.
3. Nếu hiện màn hình **"Google chưa xác minh ứng dụng này"**: bấm **Tiếp tục**. Đây là app do chính anh tạo, chỉ Gmail trong danh sách Test users mới đăng nhập được.
4. Bấm **Cho phép**. App sẽ đẩy dữ liệu lên thư mục ẩn của app trên Drive. Thư mục này không hiện trong Drive thường, và các app khác không đọc được.

### C3. Kết nối trên điện thoại

1. Trên máy tính, bấm **Chép link cài cho máy khác** (ngay trong thẻ Đồng bộ). Gửi link đó sang điện thoại qua Zalo hoặc email.
2. Trên điện thoại, mở link bằng Safari hoặc Chrome, đặt mật khẩu (giống máy tính) nếu được hỏi, rồi bấm **Kết nối Google Drive**.
3. Điện thoại sẽ nhận toàn bộ dữ liệu và ảnh chứng từ từ máy tính. Sau đó cài app lên màn hình chính như ở phần B.

### Khi dùng hằng ngày

- Biểu tượng đám mây ở góc trên cho biết trạng thái đồng bộ.
  - **Đám mây bình thường**: đã đồng bộ.
  - **Có chấm đỏ**: bấm vào để đăng nhập lại Google. Google chỉ cấp quyền trong khoảng **1 giờ**, nên mỗi lần mở app sau một thời gian, anh có thể phải bấm 1 lần.
- App tự đồng bộ khi mở, sau mỗi lần ghi, và khi máy có mạng trở lại.
- Nếu **cả 2 máy cùng sửa trong lúc offline**, app sẽ hỏi giữ bản nào. Bản không chọn vẫn được giữ lại làm bản sao lưu, không bị mất.
- Ảnh chứng từ chụp trên máy này sẽ được tải về máy kia khi anh mở xem.

## Phần D. Cập nhật app khi có bản mới

Vào Netlify, mở project, chọn **Deploys**, rồi kéo thả thư mục `my-money-cafe-web` mới vào ô **Drag and drop**. Địa chỉ giữ nguyên. Dữ liệu cũng không mất, vì dữ liệu nằm trên máy của anh và trên Drive, không nằm trên Netlify.

## Phần E. Cài file APK trên Android (không cần Netlify cho điện thoại)

Đây là cách thay thế cho phần B trên Android. App nằm sẵn trong file APK, chạy hoàn toàn offline.

1. Chép file `my-money-cafe.apk` sang điện thoại. Có thể gửi file qua Zalo cho chính mình, cắm cáp USB, hoặc tải lên Google Drive rồi tải về.
2. Mở file trên điện thoại. Android sẽ hỏi có **cho phép cài ứng dụng không rõ nguồn gốc** không. Bấm **Cài đặt**, bật cho phép với ứng dụng đang mở file (Zalo, Files hoặc Chrome), rồi quay lại bấm **Cài đặt**.
3. Google Play Protect có thể cảnh báo "ứng dụng không rõ nhà phát triển". Chọn **Thêm chi tiết → Vẫn cài đặt**. Cảnh báo này xuất hiện vì file được ký bằng chứng chỉ riêng và không qua Google Play, không phải vì app có vấn đề.
4. Mở app **Quản lý thu chi** và đặt mật khẩu.

**Bật đồng bộ Google Drive trong APK.** Cách đăng nhập khác bản web: app hiện một mã để anh nhập trên trang của Google.

1. Mở lại **đúng dự án** Google Cloud đã tạo ở phần C1. Phải cùng dự án thì APK và bản web mới thấy chung dữ liệu.
2. Vào **Clients → Create client**, chọn Application type là **TVs and Limited Input devices**, Name là `My Money Cafe Android`, rồi bấm **Create**. Chép cả **Client ID** và **Client secret**.
3. Trong app, vào **Cài đặt → Xuất & sao lưu → Đồng bộ Google Drive**, dán cả 2 mã, rồi bấm **Kết nối Google Drive**.
4. App hiện một mã khoảng 8 ký tự. Bấm **Mở www.google.com/device**, đăng nhập Gmail (đúng Gmail trong Test users), nhập mã, rồi bấm **Cho phép**. App tự nhận kết quả và bắt đầu đồng bộ.
5. Từ đó app tự đồng bộ, không phải bấm lại mỗi giờ như bản web.
   - Khi dự án Google để ở trạng thái **Testing**, Google sẽ hủy quyền sau **7 ngày**. Lúc đó app báo "Cần kết nối lại", và anh làm lại bước 3–4.
   - Nếu không muốn làm lại hằng tuần: vào **Audience** và bấm **Publish app**. Tôi chưa chắc Google có đòi xác minh thêm hay không. Nếu Google đòi, cứ để Testing.

**Cập nhật APK:** cài file mới đè lên bản cũ, dữ liệu vẫn giữ nguyên. **Không gỡ app trước khi cập nhật**, vì gỡ app sẽ xóa dữ liệu trên máy nếu chưa đồng bộ Drive. Mọi bản APK sau này phải được ký bằng cùng một chứng chỉ (file `android-signing` tôi lưu kèm). Nếu mất chứng chỉ này thì không cài đè được nữa.

## Phần F. Ảnh cá nhân và giao diện

- **Đổi ảnh đại diện và ảnh bìa:** vào **Khác → Ảnh & giao diện** (hoặc **Cài đặt → Cá nhân & giao diện → Ảnh cá nhân**), bấm **Ảnh đại diện** hoặc **Ảnh bìa trang Tổng quan** rồi chọn ảnh trong máy. Trên trang Tổng quan cũng có nút đổi ảnh bìa ở góc phải ảnh.
- App tự thu nhỏ ảnh trước khi lưu (ảnh đại diện 320 px, ảnh bìa tối đa 1400 px), nên ảnh gốc nặng mấy chục MB vẫn dùng được.
- Ảnh nằm trong dữ liệu của app trên máy, và theo dữ liệu sang máy khác nếu bật đồng bộ Google Drive. Ảnh **không** nằm trong bản đưa lên Netlify, người khác mở link app không thấy ảnh.
- **Màu sắc:** mặc định là tông "Thảo" (xanh lục bảo, vàng kim). Có thể đổi trong **Cài đặt → Màu sắc cá nhân hóa**.
- **Cách dùng nhanh trên điện thoại:** thanh dưới có 5 mục: Tổng quan, Tài khoản, nút **+** để ghi chép, Báo cáo, Khác. Trang Tổng quan có lưới phím tắt (Tài khoản, Tiết kiệm, Hạn mức chi, Lịch thu chi...). Khi ghi chép, các danh mục dùng gần đây hiện ở dòng **Mục hay dùng**. **Báo cáo → Lịch thu chi** cho xem thu chi từng ngày trong tháng.

- **Ghi nhanh (nút + ở giữa thanh dưới):** Khoản chi, Khoản thu, Chuyển tiền, Cho vay, Đi vay, **Điều chỉnh số dư**. Điều chỉnh số dư dùng khi số tiền thực tế trong ví khác với app: nhập số thực tế, app tự ghi phần chênh lệch thành một khoản thu hoặc chi vào danh mục "Điều chỉnh số dư".
- **Danh mục chi tiết:** bản mới có sẵn danh mục con như Ăn sáng, Ăn trưa, Xăng xe, Gửi xe, Tiền điện, Tiền nước, Học phí, Hiếu hỉ... Nếu app đang dùng dữ liệu cũ, vào **Cài đặt → Danh mục → Bổ sung danh mục gợi ý**. Nút này chỉ thêm danh mục còn thiếu, không sửa hay xóa danh mục đang có.
- **Báo cáo mới:** **Tài chính hiện tại** (Tổng có − Tổng nợ, gồm cả tiền cho vay và đi vay) và **Đối tượng thu/chi** (tổng thu chi theo người hoặc nơi chi, lấy từ ô "Nơi chi / người nhận" khi ghi chép).

## Phần H. Tính năng mới (bản 1.5 đến 1.8)

**1. Báo cáo thu chi riêng từng tài khoản**

- Vào **Tài khoản**, bấm vào thẻ của tài khoản cần xem (ví dụ Vietcombank) để mở tab **Báo cáo thu chi**. Bấm **‹ ›** để đổi tháng.
- Báo cáo có các mục sau:
  - Thu, Chi, Thu − Chi của tháng.
  - Dòng tiền: *Số dư đầu tháng + Thu − Chi ± Chuyển khoản ± Công nợ = Số dư cuối tháng*. Chuyển tiền giữa các tài khoản của mình không tính là thu hay chi.
  - Biểu đồ thu chi theo ngày và biểu đồ số dư theo ngày.
  - Chi theo danh mục và thu theo nguồn. Bấm vào một mục để xem từng giao dịch.
  - Các khoản chi lớn nhất. Nút **Xuất Excel tháng** để lấy dữ liệu ra file.
- Mỗi thẻ tài khoản hiện luôn **Thu tháng này / Chi tháng này**.
- **Báo cáo → Theo tài khoản** so sánh thu, chi và số dư cuối kỳ của tất cả tài khoản trong một kỳ.

**2. Giao diện và chủ đề**

Đổi chủ đề trong **Cài đặt → Màu sắc cá nhân hóa** (hoặc **Khác → Ảnh & giao diện**).

| Chủ đề | Đặc điểm |
|---|---|
| Thảo (mặc định) | Xanh lục bảo và vàng kim, heo đất, icon bóng nhiều màu |
| Quán cà phê xanh | Nền kem, ảnh bìa ly đá xay kem socola (tạo bằng ChatGPT, không logo), icon tông xanh |
| Tết | Ảnh bìa dê linh vật năm Đinh Mùi 2027, mai đào, đèn lồng, nền đỏ, hoa mai rơi |
| Giáng sinh | Cây thông, quà, ông già Noel, tuần lộc, quả cầu tuyết, tuyết rơi |
| 8/3 Ngày Phụ nữ | Hoa hồng, thiệp "Phụ nữ là để yêu thương", cánh hoa rơi |
| 30/4 Thống nhất | Cờ đỏ sao vàng, chim hòa bình. Số năm kỷ niệm app tự tính (30/4/2027 là 52 năm) |
| Hồng phấn, Xanh biển, Thảo cổ điển… | Các bảng màu khác |

Hiệu ứng tuyết rơi hoặc hoa rơi tự tắt nếu điện thoại bật chế độ *giảm chuyển động*.

**3. Tự tạo ảnh bìa bằng ChatGPT hoặc Gemini**

1. Mở file **CAU_LENH_TAO_ANH_BIA.md** (gửi kèm), chép câu lệnh của chủ đề muốn tạo, dán vào ChatGPT và tải ảnh về.
2. Trong app, vào **Cài đặt → Ảnh cá nhân → Ảnh bìa trang Tổng quan** rồi chọn ảnh đó. Ảnh bìa tự chọn sẽ được ưu tiên hơn ảnh có sẵn của chủ đề.
3. Muốn dùng lại ảnh có sẵn của chủ đề thì bấm **Gỡ ảnh bìa**.

Lưu ý: nên tạo ảnh **không có chữ**, vì AI hay viết sai dấu tiếng Việt. Cũng không nên dùng logo thương hiệu (Starbucks…), vì vi phạm nhãn hiệu.

## Phần I. Đăng nhập tài khoản dùng chung máy tính và điện thoại (bản 1.10)

Từ bản 1.10, máy tính và điện thoại dùng chung dữ liệu bằng **một tên đăng nhập và mật khẩu**. Không cần Google Drive hay mã Client ID như Phần C nữa. Dữ liệu được lưu trên dự án Firebase riêng của anh (gói miễn phí), và mỗi tài khoản chỉ đọc được dữ liệu của chính mình.

**Lần đầu, trên máy đang có dữ liệu (thường là máy tính):**

1. Mở Cài đặt → Xuất & sao lưu → mục **Tài khoản đồng bộ**.
2. Bấm **Tải bản sao lưu về máy trước (khuyên dùng)** và cất file .zip ở nơi an toàn.
3. Chọn **Tạo tài khoản**. Nhập tên đăng nhập (chữ không dấu, ví dụ `thao`) hoặc email thật, rồi nhập mật khẩu (tối thiểu 8 ký tự).
4. Bấm **Tạo tài khoản và đồng bộ**. App tự chụp một bản sao lưu trên máy, rồi đưa dữ liệu và ảnh chứng từ lên tài khoản.

**Trên điện thoại hoặc máy mới:**

1. Mở app. Ở màn hình đầu, bấm **Đã có tài khoản? Đăng nhập**.
2. Nhập đúng tên đăng nhập và mật khẩu đã tạo. Dữ liệu được tải về.
3. Nếu mật khẩu tài khoản trùng mật khẩu mở app thì app mở luôn. Nếu khác, nhập mật khẩu mở app của máy tính.

**Máy đã có dữ liệu riêng mà đăng nhập vào tài khoản cũng đã có dữ liệu:**

App **không tự ghi đè**. App hiện hộp thoại "Chọn dữ liệu để giữ" để anh chọn bản trên máy này hay bản trên tài khoản. Bản không chọn vẫn được cất trong Sao lưu trên máy, ghi chú "Trước khi nối tài khoản" hoặc "Bản trên tài khoản (đã thay)". Muốn lấy lại thì bấm **Khôi phục** ở bản đó.

**Cách app giữ an toàn dữ liệu:**

- Dữ liệu tải lên hay tải về đều được kiểm tra mã. Nếu không khớp, app không thay gì trên máy.
- Nếu máy khác vừa cập nhật thì lần ghi đó bị chặn. App tải bản mới về hoặc hỏi lại, không đè mất.
- Khi khôi phục một bản sao lưu lúc đang đăng nhập, app hỏi lại trước khi đưa bản đó lên tài khoản.
- Đăng nhập tài khoản thì đồng bộ Google Drive tự tắt, nhưng bản cũ trên Drive vẫn giữ nguyên.
- Đăng xuất không xóa dữ liệu trên máy hay trên tài khoản.

**Lưu ý:**

- Tài khoản dùng tên đăng nhập nên gắn **email khôi phục** (xem mục dưới) để tự lấy lại mật khẩu khi quên.
- Gói miễn phí Firebase có 1 GB lưu trữ, khoảng 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày. Dùng cá nhân thì dư.
- Nếu đưa bản web lên Netlify: vào Firebase → Authentication → Settings → Authorized domains, thêm tên miền Netlify của anh (dạng `xxx.netlify.app`). Bản APK không cần bước này.

### I2. Quên mật khẩu: email khôi phục

**Người quản trị làm 1 lần (trên máy tính):** cập nhật Firestore Rules để app lưu được email khôi phục.

1. Vào https://console.firebase.google.com, chọn dự án `quan-ly-thu-chi-b7f3e`.
2. Menu trái → **Firestore Database** → tab **Rules**.
3. Thêm khối `match /logins/{name} { ... }` trong file mẫu `docs/firestore.rules` vào ngay trên dòng `// Cho admin liệt kê danh sách người dùng`. Giữ nguyên UID admin đang có. Bấm **Publish**.
4. (Nên làm) Menu trái → **Authentication** → **Templates**: bấm biểu tượng bút ở **Password reset** và **Email address change**, đổi "Sender name" thành `Quản lý thu chi`. Bấm **Template language** đổi sang **Vietnamese**. Lưu.

**Mỗi người dùng gắn email của mình:**

1. Đăng nhập, vào Cài đặt → Xuất & sao lưu → **Tài khoản đồng bộ** → **Gắn email khôi phục**.
2. Nhập email thật, bấm **Gửi thư xác nhận**. Mở email (xem cả Thư rác), bấm link trong thư.
3. Quay lại app bấm **Tôi đã bấm link**. Các máy có thể phải đăng nhập lại một lần, vẫn bằng tên đăng nhập và mật khẩu cũ.

Tên đăng nhập, mật khẩu và dữ liệu không đổi. Chỉ là tài khoản có thêm email để nhận thư.

**Khi quên mật khẩu:** ở ô đăng nhập, nhập tên đăng nhập, bấm **Quên mật khẩu?**. Mở thư, bấm link, đặt mật khẩu mới, rồi quay lại đăng nhập bằng tên đăng nhập + mật khẩu mới. Dữ liệu giữ nguyên.

**Lưu ý:**

- Ai biết tên đăng nhập của anh thì có thể tra ra email khôi phục (không xem được mật khẩu hay dữ liệu). Không dùng tên đăng nhập trùng số điện thoại hay thông tin nhạy cảm.
- Tài khoản chưa gắn email mà quên mật khẩu thì vẫn không tự lấy lại được.
- Đổi mật khẩu trên một máy thì máy khác phải đăng nhập lại bằng mật khẩu mới.

## Phần G. iPhone

Không có file cài trực tiếp cho iPhone như file APK của Android. Cách nhanh nhất vẫn là bản web: mở link bằng **Safari**, bấm **Chia sẻ → Thêm vào MH chính**. Khi mở link trên iPhone, app tự hiện dòng nhắc 2 bước này. Sau khi thêm, app có biểu tượng riêng, mở toàn màn hình, chạy offline và đồng bộ Google Drive như máy tính.

| Cách | Cần gì | Nhược điểm |
|---|---|---|
| Bản web + Thêm vào MH chính (đang dùng) | Link Netlify, Safari | Phải mở link lần đầu khi có mạng |
| TestFlight / App Store | Máy Mac, Xcode, tài khoản Apple Developer 99 USD/năm, Apple duyệt | Tốn phí, mất vài ngày |
| Tự ký file IPA (AltStore, Sideloadly) | Máy tính, Apple ID, file IPA build trên máy Mac | Với Apple ID miễn phí phải ký lại **7 ngày/lần**, nếu quên thì app không mở được |

Đổi Netlify sang dịch vụ khác (GitHub Pages, Cloudflare Pages) cũng chỉ là một link web khác, không nhanh hơn. Để gửi nhanh cho iPhone: gửi link qua Zalo, hoặc in mã QR của link để quét bằng camera.

## Lưu ý và rủi ro

- **Dữ liệu nằm trong trình duyệt của từng máy.** Xóa dữ liệu trình duyệt hoặc gỡ app sẽ làm mất dữ liệu trên máy đó. Hãy bật đồng bộ Google Drive, hoặc định kỳ vào **Cài đặt → Xuất & sao lưu → Tải bản sao lưu đầy đủ**.
- Không dùng tab ẩn danh, vì dữ liệu sẽ mất khi đóng tab.
- Mật khẩu app chỉ khóa màn hình app. Dữ liệu trên máy không được mã hóa, nên hãy đặt khóa màn hình cho điện thoại.
- Gói miễn phí của Netlify cho 300 credit mỗi tháng. Mỗi lần cập nhật app tốn 15 credit, và mỗi GB lượt tải tốn 20 credit. App nặng khoảng 4 MB và chỉ tải lại khi có bản mới, nên một người dùng sẽ không chạm giới hạn. Nếu vượt, trang web tạm dừng đến tháng sau. App đã cài trên máy vẫn mở được và vẫn đồng bộ Drive bình thường.
- Chỉ mở app ở **một tab** cùng lúc trên mỗi máy, để tránh hai tab ghi đè dữ liệu của nhau.
- Đã kiểm tra trên trình duyệt Chrome, ở giao diện máy tính và giao diện điện thoại giả lập. File APK đã được kiểm tra cấu trúc và chữ ký. **Chưa thử trên iPhone hoặc Android thật, cũng chưa thử với tài khoản Google thật.** Nếu gặp lỗi, anh chụp màn hình gửi tôi.
