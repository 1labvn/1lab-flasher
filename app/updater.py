"""Kiểm tra và tải phiên bản mới từ website.

Website chỉ cần đặt một file JSON (tạo bằng tools/make_release.py):
{"version": "1.4.0", "url": "https://.../Setup.exe", "sha256": "...", "notes": "..."}
"""
import hashlib
import json
import os
import re
import ssl
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlparse

from version import VERSION

MAX_MANIFEST = 64 * 1024
MAX_INSTALLER = 500 * 1024 * 1024


class UpdateError(Exception):
    pass


def parse_version(text):
    match = re.fullmatch(r"v?(\d+(?:\.\d+){0,3})", str(text).strip())
    if not match:
        raise UpdateError(f"Số phiên bản không hợp lệ: {text!r}")
    parts = [int(p) for p in match.group(1).split(".")]
    return tuple(parts + [0] * (4 - len(parts)))


def check_url(url):
    """Chỉ chấp nhận HTTPS (HTTP chỉ dành cho máy cục bộ khi thử nghiệm)."""
    parts = urlparse(url)
    local = parts.hostname in ("localhost", "127.0.0.1", "::1")
    if parts.scheme == "https" and parts.hostname or parts.scheme == "http" and local:
        return url
    raise UpdateError("Địa chỉ cập nhật phải bắt đầu bằng https://")


def _ssl_context():
    """Python đóng gói trên macOS không đọc được kho chứng chỉ của máy, dùng certifi."""
    if sys.platform != "darwin":
        return None
    import certifi

    return ssl.create_default_context(cafile=certifi.where())


def _open(url, timeout):
    request = urllib.request.Request(check_url(url), headers={
        "User-Agent": f"1LAB-Flasher/{VERSION}", "Cache-Control": "no-cache"})
    try:
        response = urllib.request.urlopen(request, timeout=timeout, context=_ssl_context())
    except (OSError, ValueError) as exc:
        raise UpdateError(f"Không kết nối được máy chủ cập nhật: {exc}")
    try:
        check_url(response.geturl())  # chặn chuyển hướng sang HTTP
    except UpdateError:
        response.close()
        raise
    return response


def check(manifest_url, current=VERSION, timeout=10):
    """Trả về thông tin bản mới, hoặc None nếu đang là bản mới nhất."""
    with _open(manifest_url, timeout) as response:
        try:
            raw = response.read(MAX_MANIFEST + 1)
        except OSError as exc:
            raise UpdateError(f"Lỗi khi đọc thông tin cập nhật: {exc}")
        base = response.geturl()
    try:
        if len(raw) > MAX_MANIFEST:
            raise ValueError("file quá lớn")
        data = json.loads(raw.decode("utf-8-sig"))
        version, url = str(data["version"]).strip(), str(data["url"]).strip()
        sha256 = str(data["sha256"]).strip().lower()
        notes = str(data.get("notes") or "")[:2000]
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise UpdateError(f"File thông tin cập nhật không đúng định dạng ({exc})")
    if parse_version(version) <= parse_version(current):
        return None
    if not re.fullmatch(r"[0-9a-f]{64}", sha256):
        raise UpdateError("Thiếu hoặc sai mã SHA-256 của bộ cài")
    return {"version": version.lstrip("v"), "url": check_url(urljoin(base, url)),
            "sha256": sha256, "notes": notes}


def download(info, folder=None, progress=None, cancelled=lambda: False, timeout=30):
    """Tải bộ cài và chỉ giữ lại nếu đúng mã SHA-256."""
    folder = Path(folder or Path(tempfile.gettempdir()) / "1LAB-Flasher-update")
    folder.mkdir(parents=True, exist_ok=True)
    # Tên file tự đặt từ số phiên bản đã kiểm tra, không lấy từ máy chủ.
    version = ".".join(str(p) for p in parse_version(info["version"])[:3])
    name = f"1LAB-Flasher-{version}.dmg" if sys.platform == "darwin" else f"1LAB-Flasher-Setup-{version}.exe"
    target = folder / name
    partial = target.with_suffix(".part")
    digest = hashlib.sha256()
    try:
        with _open(info["url"], timeout) as response, open(partial, "wb") as output:
            total = int(response.headers.get("Content-Length") or 0)
            done = 0
            while True:
                if cancelled():
                    raise UpdateError("Đã dừng")
                chunk = response.read(64 * 1024)
                if not chunk:
                    break
                done += len(chunk)
                if done > MAX_INSTALLER:
                    raise UpdateError("Bộ cài lớn bất thường, đã huỷ")
                digest.update(chunk)
                output.write(chunk)
                if progress and total:
                    progress(min(100.0, done * 100.0 / total))
        if digest.hexdigest() != info["sha256"]:
            raise UpdateError("File tải về không đúng mã SHA-256, đã huỷ cập nhật")
        os.replace(partial, target)
    except OSError as exc:
        raise UpdateError(f"Lỗi khi tải bản cập nhật: {exc}")
    finally:
        partial.unlink(missing_ok=True)
    return str(target)


def run_installer(path):
    """Windows: bộ cài chạy ngầm rồi tự mở lại. macOS: mở file .dmg để người dùng kéo vào Applications."""
    if sys.platform == "darwin":
        subprocess.Popen(["open", path])
        return
    env = dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
    subprocess.Popen([path, "/SILENT", "/CLOSEAPPLICATIONS", "/UPDATE=1"], env=env,
                     close_fds=True)
