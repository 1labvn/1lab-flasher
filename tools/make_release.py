"""Tạo release/latest.json để đăng lên website cùng với bộ cài.

Ví dụ:
  python tools/make_release.py --notes "Sửa lỗi kéo cửa sổ"
"""
import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from version import VERSION  # noqa: E402


def build_manifest(installer, version, base_url="", notes=""):
    installer = Path(installer)
    url = base_url.rstrip("/") + "/" + installer.name if base_url else installer.name
    return {
        "version": version,
        "url": url,  # tên file trơn nghĩa là nằm cùng thư mục với latest.json
        "sha256": hashlib.sha256(installer.read_bytes()).hexdigest(),
        "notes": notes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="", help="thư mục chứa bộ cài, nếu khác chỗ latest.json")
    parser.add_argument("--notes", default=os.environ.get("RELEASE_NOTES", ""),
                        help="nội dung thay đổi hiện cho người dùng (hoặc biến RELEASE_NOTES)")
    args = parser.parse_args()
    installer = ROOT / "release" / f"1LAB-Flasher-Setup-{VERSION}.exe"
    if not installer.is_file():
        sys.exit(f"Chưa có {installer}. Hãy chạy build.ps1 trước.")
    target = installer.parent / "latest.json"
    manifest = build_manifest(installer, VERSION, args.base_url, args.notes)
    target.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(target)


if __name__ == "__main__":
    main()
