# Bản Android (APK)

Vỏ Android tối giản: một `WebView` hiển thị bản web đã build (`dist/`) đóng gói trong `assets/www`, phục vụ ở địa chỉ ảo `https://appassets.androidplatform.net/` (secure context, IndexedDB riêng của app). Không dùng Gradle/Android SDK: `build_apk.py` tự sinh manifest nhị phân + resources.arsc tối giản, biên dịch bằng `javac` + `dx`, ký v2 bằng `apksig`.

- `MainActivity.java`: phục vụ file, chọn ảnh/chụp ảnh (CameraProvider), lưu file xuất qua hộp thoại "Lưu vào" của Android, cầu nối `window.MMCAndroid` (saveFile, openUrl, httpPostAsync chỉ tới oauth2.googleapis.com cho đăng nhập Google bằng mã).
- Đồng bộ Drive trên APK dùng OAuth device flow (client loại "TVs and Limited Input devices", cùng dự án Google Cloud với bản web).

Build:
```bash
npm run build
# công cụ: android.jar (API 34), dalvik-dx-16.0.1.jar (Maven Central), apksig-2.3.0.jar (Maven Central)
MMC_STOREPASS=... python3 android/build_apk.py --tools <thư-mục-công-cụ> --keystore <file.p12>
```
Luôn ký bằng **cùng một keystore**, nếu không người dùng phải gỡ app (mất dữ liệu trên máy) mới cài được bản mới.
