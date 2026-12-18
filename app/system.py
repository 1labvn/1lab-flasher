"""Những chỗ khác nhau giữa Windows và macOS."""
import os
import platform
import subprocess
import sys


def is_mac():
    return sys.platform == "darwin"


def ui_platform():
    """Kiểu giao diện. Đặt FLASHER_UI=mac để xem thử giao diện macOS trên máy khác."""
    return "mac" if is_mac() or os.environ.get("FLASHER_UI") == "mac" else "win"


def os_label():
    if is_mac():
        chip = "Apple Silicon" if platform.machine() == "arm64" else "Intel"
        return f"macOS {platform.mac_ver()[0]} ({chip})"
    return f"{platform.system()} {platform.release()}"


def open_folder(path):
    if is_mac():
        subprocess.Popen(["open", str(path)])
    else:
        os.startfile(path)
