# Chính sách quyền riêng tư – 1LAB Flasher

1LAB Flasher không thu thập tài khoản, không gửi số liệu sử dụng, không gửi nội dung firmware
hay thông tin thiết bị của bạn lên máy chủ.

## Khi nào phần mềm kết nối mạng

| Việc | Khi nào | Gửi gì |
|---|---|---|
| Kiểm tra bản cập nhật (`https://1lab.vn/flasher/latest.json`, macOS: `latest-mac-*.json`) | Khi mở phần mềm, nếu đã bật; hoặc khi bạn bấm kiểm tra | Yêu cầu tải file, kèm số phiên bản phần mềm |
| Kho Firmware (`https://1lab.vn/api/flasher/firmwares`) | Khi bạn mở trang Firmware | Yêu cầu tải danh sách; tải file khi bạn bấm tải |
| Nạp OTA | Khi bạn bấm nạp | File firmware và mật khẩu OTA đã băm, chỉ tới thiết bị bạn nhập |

Như mọi yêu cầu web, máy chủ và Cloudflare (đứng trước 1lab.vn) nhìn thấy địa chỉ IP và thời điểm
truy cập. Xem [chính sách của Cloudflare](https://www.cloudflare.com/privacypolicy/).
Giao diện chạy trên Microsoft Edge WebView2, theo
[chính sách của Microsoft](https://privacy.microsoft.com/privacystatement).

## Tắt kiểm tra cập nhật

Bỏ chọn khi cài đặt, hoặc vào **Settings** và tắt "Tự kiểm tra bản cập nhật khi mở phần mềm".

## Dữ liệu trên máy

Cài đặt và lịch sử nạp nằm ở `%APPDATA%\1LAB Flasher` (macOS: `~/Library/Application Support/1LAB Flasher`).
Gỡ phần mềm trong Windows Settings > Apps; trên macOS, kéo 1LAB Flasher vào Thùng rác. Giao diện macOS chạy trên WebKit của hệ điều hành.
