"""Kho Firmware trên website 1LAB: lấy danh sách và tải file có kiểm tra SHA-256."""
import hashlib
import json
import os
import re
from pathlib import Path
from urllib.parse import urljoin

import flasher
import updater

MAX_LIST = 2 * 1024 * 1024
MAX_FIRMWARE = 100 * 1024 * 1024


class StoreError(Exception):
    pass


def _text(value, limit=200):
    return str(value or "")[:limit]


def _file_info(raw, base):
    """Kiểm tra mục `file` do máy chủ gửi; mục sai bị coi như chưa có file."""
    try:
        sha256 = str(raw["sha256"]).lower()
        size = int(raw["size"])
        address = str(raw.get("flash_address") or "0x0").lower()
        flasher.parse_address(address)
        url = updater.check_url(urljoin(base, str(raw["download_url"])))
        if not re.fullmatch(r"[0-9a-f]{64}", sha256) or not 0 < size <= MAX_FIRMWARE:
            return None
    except (KeyError, TypeError, ValueError, AttributeError, updater.UpdateError):
        return None
    return {"name": safe_name(raw.get("name")), "size": size, "sha256": sha256,
            "flash_address": address, "url": url}


def safe_name(name):
    """Tên file lưu trên máy: bỏ mọi thành phần đường dẫn và ký tự Windows cấm."""
    text = str(name or "").replace("/", chr(92)).split(chr(92))[-1]
    # Thay ký tự cấm trước khi tách đuôi, để "x:" không bị hiểu là tên ổ đĩa
    text = re.sub('[<>:"|?*]', "_", "".join(c if c >= " " else "_" for c in text))
    stem = os.path.splitext(text)[0].strip(" .")[:100] or "firmware"
    if re.fullmatch(r"(?i)(con|prn|aux|nul|com\d|lpt\d)(\..*)?", stem):
        stem = "_" + stem
    return stem + ".bin"


def fetch(api_url, timeout=15):
    try:
        with updater._open(api_url, timeout) as response:
            raw = response.read(MAX_LIST + 1)
            base = response.geturl()
        if len(raw) > MAX_LIST:
            raise ValueError("danh sách quá lớn")
        rows = json.loads(raw.decode("utf-8-sig"))["data"]
        items = []
        for row in rows:
            items.append({
                "slug": _text(row["slug"]), "name": _text(row["name"]),
                "device": _text(row.get("device")), "version": _text(row.get("version"), 40),
                "channel": _text(row.get("channel"), 20), "summary": _text(row.get("summary"), 500),
                "released_at": _text(row.get("released_at"), 10),
                "file": _file_info(row["file"], base) if row.get("file") else None,
            })
    except updater.UpdateError as exc:
        raise StoreError(str(exc).replace("máy chủ cập nhật", "Kho Firmware"))
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        raise StoreError(f"Kho Firmware trả về dữ liệu không đọc được ({exc})")
    return items


def download(item, folder, progress=None, cancelled=lambda: False, timeout=30):
    """Tải file của một mục vào thư mục thư viện; sai mã SHA-256 thì bỏ."""
    info = item["file"]
    folder = Path(folder) / "1lab.vn" / safe_name(f"{item['slug']}-{item['version']}")[:-4]
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / info["name"]
    if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() == info["sha256"]:
        return str(target)
    partial = target.with_suffix(".part")
    digest, done = hashlib.sha256(), 0
    try:
        with updater._open(info["url"], timeout) as response, open(partial, "wb") as output:
            while True:
                if cancelled():
                    raise StoreError("Đã dừng")
                chunk = response.read(64 * 1024)
                if not chunk:
                    break
                done += len(chunk)
                if done > info["size"]:
                    raise StoreError("File tải về lớn hơn thông báo của website, đã huỷ")
                digest.update(chunk)
                output.write(chunk)
                if progress:
                    progress(done * 100.0 / info["size"])
        if digest.hexdigest() != info["sha256"]:
            raise StoreError("File tải về không đúng mã SHA-256, đã huỷ")
        os.replace(partial, target)
    except updater.UpdateError as exc:
        raise StoreError(str(exc).replace("máy chủ cập nhật", "Kho Firmware"))
    except OSError as exc:
        raise StoreError(f"Lỗi khi tải firmware: {exc}")
    finally:
        partial.unlink(missing_ok=True)
    return str(target)
