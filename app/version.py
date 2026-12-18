import platform
import sys

VERSION = "1.5.0"

# Kênh cập nhật phần mềm và Kho Firmware trên website
# Mỗi hệ điều hành, mỗi loại chip Mac có file riêng để không tải nhầm bộ cài
_MANIFEST = f"latest-mac-{platform.machine()}.json" if sys.platform == "darwin" else "latest.json"
UPDATE_URL = f"https://1lab.vn/flasher/{_MANIFEST}"
STORE_URL = "https://1lab.vn/firmware"
FIRMWARE_API = "https://1lab.vn/api/flasher/firmwares"
