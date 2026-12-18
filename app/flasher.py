"""Lớp làm việc với esptool và cổng serial (không phụ thuộc giao diện)."""
import json
import os
import re
import subprocess
import sys
import threading
from pathlib import Path

from serial.tools import list_ports

# VID thường gặp trên board ESP: Espressif, Silicon Labs CP210x, WCH CH34x, FTDI
ESP_VIDS = {0x303A, 0x10C4, 0x1A86, 0x0403}

PERCENT_RE = re.compile(r"(\d{1,3}(?:\.\d+)?)\s*%")
ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


def scan_ports():
    ports = []
    for p in list_ports.comports():
        # macOS luôn có cổng ảo (Bluetooth, debug-console) không mang mã USB
        if sys.platform == "darwin" and p.vid is None:
            continue
        description = p.description if p.description not in (None, "", "n/a") else p.manufacturer
        ports.append({
            "device": p.device,
            "description": re.sub(r"\s*\(COM\d+\)\s*$", "", description or "Serial Port"),
            "vid": p.vid,
            "pid": p.pid,
            "vidpid": f"{p.vid:04X} : {p.pid:04X}" if p.vid is not None else "",
            "serial": p.serial_number or "",
            "manufacturer": p.manufacturer or "",
            "esp": p.vid in ESP_VIDS,
        })

    def order(item):
        number = re.sub(r"\D", "", item["device"])
        return (not item["esp"], int(number or 0))

    return sorted(ports, key=order)


def parse_chip_info(text):
    """Rút thông tin chip từ output của `esptool flash-id`."""
    info = {}

    def find(pattern):
        m = re.search(pattern, text, re.MULTILINE)
        return m.group(1).strip() if m else ""

    description = find(r"^Chip type:\s*(.+)$")
    chip = find(r"^Connected to (ESP[\w-]+) on ") or find(r"^Detecting chip type\.*\s*(ESP[\w-]+)")
    if not chip and description:
        chip = description.split()[0]
    if chip:
        info["chip"] = chip
    if description:
        info["description"] = description
        revision = re.search(r"revision (v[\d.]+)", description)
        if revision:
            info["revision"] = revision.group(1)
    features = find(r"^Features:\s*(.+)$")
    if features:
        info["features"] = features
        psram = re.search(r"PSRAM\s*(\d+\s*[MK]B)", features, re.IGNORECASE)
        if psram:
            info["psram"] = re.sub(r"(\d+)\s*", r"\1 ", psram.group(1))
    flash = find(r"^Detected flash size:\s*(\d+\s*[MK]B)")
    if flash:
        info["flash"] = re.sub(r"(\d+)\s*", r"\1 ", flash)
    mac = find(r"^(?:BASE )?MAC:\s*([0-9a-fA-F:]{17,23})")
    if mac:
        info["mac"] = mac.upper()
    return info


def parse_address(value):
    """Đổi chuỗi địa chỉ flash thành số; báo lỗi nếu không hợp lệ."""
    text = str(value).strip().lower()
    try:
        number = int(text, 16) if text.startswith("0x") else int(text, 10)
    except ValueError:
        raise ValueError(f"Địa chỉ nạp không hợp lệ: {value!r} (ví dụ đúng: 0x10000)")
    if number < 0 or number >= 0x10000000:
        raise ValueError(f"Địa chỉ nạp ngoài phạm vi: {value}")
    if number % 0x1000:
        raise ValueError(f"Địa chỉ nạp {value} phải là bội số của 0x1000 (4 KB)")
    return number


def check_segments(segments):
    """Kiểm tra danh sách (địa chỉ, file): file tồn tại và không chồng lấn."""
    if not segments:
        raise ValueError("Chưa chọn file firmware nào")
    result = []
    for seg in segments:
        path = Path(seg.get("path") or "")
        if not seg.get("path") or not path.is_file():
            raise ValueError(f"Không tìm thấy file: {seg.get('path') or '(trống)'}")
        size = path.stat().st_size
        if not size:
            raise ValueError(f"File rỗng: {path.name}")
        result.append((parse_address(seg.get("address", "0x0")), str(path), size))
    result.sort()
    for (a1, p1, s1), (a2, p2, _) in zip(result, result[1:]):
        if a1 + s1 > a2:
            raise ValueError(
                f"{Path(p1).name} (0x{a1:X}, {s1} byte) chồng lên {Path(p2).name} (0x{a2:X})")
    return result


def read_flasher_args(path):
    """Đọc build/flasher_args.json của ESP-IDF thành danh sách file + địa chỉ."""
    path = Path(path)
    data = json.loads(path.read_text(encoding="utf-8"))
    files = data.get("flash_files")
    if not isinstance(files, dict) or not files:
        raise ValueError("File JSON không có mục 'flash_files'")
    rows = [{"address": addr, "path": str((path.parent / name).resolve())} for addr, name in files.items()]
    return sorted(rows, key=lambda r: int(r["address"], 16))


def esptool_command(args):
    if getattr(sys, "frozen", False):
        return [sys.executable, "--esptool", *args]
    main = Path(__file__).resolve().parent / "main.py"
    return [sys.executable, "-u", str(main), "--esptool", *args]


class EsptoolRunner:
    """Chạy esptool trong tiến trình con để đọc log trực tiếp và dừng được."""

    def __init__(self):
        self._process = None
        self._lock = threading.Lock()
        self.cancelled = False

    def reset(self):
        self.cancelled = False

    def run(self, args, on_line, on_percent=None):
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1",
                   NO_COLOR="1", COLUMNS="200")
        flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        with self._lock:
            if self.cancelled:
                return -1, ""
            self._process = subprocess.Popen(
                esptool_command(args), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                stdin=subprocess.DEVNULL, env=env, creationflags=flags,
                text=True, encoding="utf-8", errors="replace", bufsize=1)
        process = self._process
        output = []
        for raw in process.stdout:  # chế độ text tách dòng cả ở '\r'
            line = ANSI_RE.sub("", raw).rstrip()
            if not line:
                continue
            output.append(line)
            match = PERCENT_RE.search(line)
            if match and ("[" in line or line.lstrip().startswith(("Writing", "Reading"))):
                if on_percent:
                    on_percent(min(100.0, float(match.group(1))))
                continue
            on_line(line)
        code = process.wait()
        process.stdout.close()
        with self._lock:
            self._process = None
        return code, "\n".join(output)

    def stop(self):
        with self._lock:
            self.cancelled = True
            if self._process and self._process.poll() is None:
                self._process.kill()
