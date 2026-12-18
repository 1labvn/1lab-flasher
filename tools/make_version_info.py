"""Tạo thông tin phiên bản (Product name, Product version) gắn vào file .exe."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from version import VERSION  # noqa: E402


def main():
    numbers = tuple(int(p) for p in (VERSION.split(".") + ["0"] * 4)[:4])
    strings = {
        "CompanyName": "1LAB", "ProductName": "1LAB Flasher", "FileDescription": "1LAB Flasher",
        "InternalName": "1LAB Flasher", "OriginalFilename": "1LAB Flasher.exe",
        "FileVersion": VERSION, "ProductVersion": VERSION,
        "LegalCopyright": "1LAB - GPL-2.0-or-later",
    }
    table = ",".join(f"StringStruct({k!r}, {v!r})" for k, v in strings.items())
    text = (f"VSVersionInfo(ffi=FixedFileInfo(filevers={numbers}, prodvers={numbers}),"
            f"kids=[StringFileInfo([StringTable('040904B0', [{table}])]),"
            "VarFileInfo([VarStruct('Translation', [1033, 1200])])])")
    target = ROOT / "build" / "version_info.txt"
    target.parent.mkdir(exist_ok=True)
    target.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
