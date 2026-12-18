"""Lưu cài đặt, lịch sử nạp và thư viện firmware."""
import json
import os
import shutil
import sys
import threading
import time
from pathlib import Path

DEFAULTS = {
    "baud": 921600,
    "address": "0x0000",
    "erase": True,
    "verify": False,
    "auto_detect": True,
    "connect_attempts": 7,
    "monitor_baud": 115200,
    "store_url": "",
    "update_url": "",
    "auto_update": True,
    "library_dir": "",
    "last_file": "",
    "ota_host": "",
    "ota_port": 3232,
}
HISTORY_LIMIT = 500


def auto_update_default():
    """Người dùng bỏ chọn tự cập nhật lúc cài: bộ cài đặt file đánh dấu cạnh file exe."""
    if getattr(sys, "frozen", False):
        return not (Path(sys.executable).parent / "no-auto-update").exists()
    return True


def default_data_dir():
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "1LAB Flasher"
    return Path(os.environ.get("APPDATA") or Path.home()) / "1LAB Flasher"


class Store:
    def __init__(self, data_dir=None):
        self.dir = Path(data_dir) if data_dir else default_data_dir()
        self.dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()

    def _read(self, name, fallback):
        try:
            value = json.loads((self.dir / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return fallback
        return value if isinstance(value, type(fallback)) else fallback

    def _write(self, name, value):
        temp = self.dir / (name + ".tmp")
        temp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(temp, self.dir / name)

    def settings(self):
        with self._lock:
            saved = self._read("settings.json", {})
        merged = {**DEFAULTS, "auto_update": auto_update_default(), **{k: v for k, v in saved.items() if k in DEFAULTS}}
        if not merged["library_dir"]:
            merged["library_dir"] = str(Path.home() / "Documents" / "1LAB Flasher" / "firmware")
        return merged

    def save_settings(self, changes):
        with self._lock:
            saved = self._read("settings.json", {})
            saved.update({k: v for k, v in changes.items() if k in DEFAULTS})
            self._write("settings.json", saved)
        return self.settings()

    def history(self):
        with self._lock:
            return self._read("history.json", [])

    def add_history(self, entry):
        with self._lock:
            items = [{"time": time.strftime("%Y-%m-%d %H:%M:%S"), **entry}] + self.history()
            self._write("history.json", items[:HISTORY_LIMIT])

    def clear_history(self):
        with self._lock:
            self._write("history.json", [])

    def library(self):
        folder = Path(self.settings()["library_dir"])
        try:
            folder.mkdir(parents=True, exist_ok=True)
            files = [p for p in folder.rglob("*.bin") if p.is_file()]
        except OSError:
            return []
        files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
        return [{
            "name": str(p.relative_to(folder)),
            "path": str(p),
            "size": p.stat().st_size,
            "modified": time.strftime("%Y-%m-%d %H:%M", time.localtime(p.stat().st_mtime)),
        } for p in files]

    def import_firmware(self, source):
        folder = Path(self.settings()["library_dir"])
        folder.mkdir(parents=True, exist_ok=True)
        source = Path(source)
        target = folder / source.name
        number = 1
        while target.exists() and target.resolve() != source.resolve():
            target = folder / f"{source.stem} ({number}){source.suffix}"
            number += 1
        if target.resolve() != source.resolve():
            shutil.copy2(source, target)
        return str(target)
