# 1LAB Flasher (Windows, macOS)

Phần mềm mã nguồn mở theo giấy phép [GPL-2.0-or-later](LICENSE).

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org)

Vai trò nhóm: xem [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md). Quyền riêng tư: [PRIVACY.md](PRIVACY.md).


Phần mềm nạp firmware cho các board ESP (ESP8266, ESP32, S2, S3, C3, C6, H2…).

## Cài đặt

Chạy `release\1LAB-Flasher-Setup-1.5.0.exe`.

- Cần Microsoft Edge WebView2 Runtime (đa số máy Windows 10/11 đã có).
- Board dùng chip USB-UART CP210x hoặc CH340 cần cài driver của hãng.
- File cài chưa được ký số nên Windows SmartScreen có thể cảnh báo.

### macOS

Kéo **1LAB Flasher** từ file `.dmg` vào Applications. Bản này chưa được Apple công chứng, nên lần đầu mở
cần vào **System Settings > Privacy & Security** và chọn **Open Anyway**.

Build trên máy Mac (hoặc để GitHub Actions build, xem `.github/workflows/release.yml`):

```bash
bash build_mac.sh
```

Xem thử giao diện macOS trên Windows:

```powershell
$env:FLASHER_UI = "mac"; .\.venv\Scripts\python.exe app\main.py
```

## Tính năng

| Khu vực | Chức năng |
|---|---|
| Nạp Firmware | Nạp 1 file `.bin`, chọn cổng, baud, địa chỉ, Erase, Verify, dừng giữa chừng |
| Nạp nhiều file | Nhiều file theo địa chỉ, mở `flasher_args.json` của ESP-IDF, gộp thành 1 file |
| OTA (Wi-Fi) | Nạp cho thiết bị chạy ArduinoOTA, có hỗ trợ mật khẩu |
| Tiện ích | Thông tin chip, MAC, trạng thái bảo mật, sao lưu flash, phân tích file |
| Thao tác nhanh | Reset, vào chế độ Boot, kiểm tra kết nối, Serial Monitor |
| Devices / Firmware / History / Settings | Danh sách cổng COM, thư viện firmware, lịch sử nạp, cài đặt |

Nút **Truy cập ngay** (Kho Firmware) mở địa chỉ web bạn nhập trong Settings.
Các biểu tượng Android, iOS chỉ để minh hoạ; phần mềm chạy trên Windows và macOS.

## Cập nhật phần mềm qua website

Phần mềm đọc file `latest.json` trên website. Nếu số phiên bản trong đó cao hơn bản đang dùng,
người dùng được hỏi; khi đồng ý, bộ cài được tải về, kiểm tra SHA-256, cài đè và mở lại phần mềm.

Địa chỉ nằm trong `app\version.py` (`UPDATE_URL`, `STORE_URL`, `FIRMWARE_API`).

Mỗi lần ra bản mới:

1. Tăng `VERSION` trong `app\version.py`.
2. Build:

```powershell
$env:RELEASE_NOTES = "Mô tả thay đổi"; .\build.ps1
```

3. Đăng lên https://1lab.vn/flasher/ (cần khóa SSH vào máy chủ):

```powershell
.\tools\publish.ps1
```

Link tải cố định cho bản mới nhất: https://1lab.vn/flasher/1LAB-Flasher-Setup.exe

Người có quyền ghi lên thư mục này có thể phát hành phần mềm cho mọi người dùng, hãy bảo vệ tài khoản website.

## Kho Firmware trên 1lab.vn

Trang **Firmware** trong phần mềm lấy danh sách từ `https://1lab.vn/api/flasher/firmwares`.
Để một mục tải được trong phần mềm: vào trang quản trị > Firmware, tải lên file `.bin`,
điền **Địa chỉ nạp** và bật **Hiển thị**. File tải về được kiểm tra SHA-256.

## Phát triển

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app\main.py
```

Kiểm thử, đóng gói exe và tạo bộ cài (cần Inno Setup 6):

```powershell
.\build.ps1
```

Cấu trúc:

- `app\` – mã nguồn (`api.py`, `flasher.py`, `ota.py`, `store.py`, giao diện trong `ui\`)
- `tools\make_assets.py` – tạo logo, icon từ `design\1lab-logo.svg`; cắt robot, ảnh board từ `design\mockup.webp`.
  Muốn đổi logo thì thay file SVG rồi chạy lại `build.ps1`.
- `tests\` – kiểm thử tự động (OTA dùng thiết bị giả lập)

Đổi số phiên bản trong `app\version.py`.
Dữ liệu người dùng nằm ở `%APPDATA%\1LAB Flasher`.

## Giấy phép thành phần

Phần mềm đóng gói kèm [esptool](https://github.com/espressif/esptool) (GPL-2.0-or-later).
Nếu phân phối ra ngoài, hãy tuân thủ giấy phép này (kèm thông báo và mã nguồn).
