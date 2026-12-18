"""Điểm khởi chạy 1LAB Flasher."""
import os
import sys
from pathlib import Path

BASE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


def run_esptool(args):
    """Chế độ phụ: chính file exe này đóng vai trò esptool."""
    for name, fd in (("stdout", 1), ("stderr", 2)):
        if getattr(sys, name) is None:
            try:
                setattr(sys, name, open(fd, "w", encoding="utf-8", buffering=1, closefd=False))
            except OSError:
                setattr(sys, name, open(os.devnull, "w"))
        else:
            getattr(sys, name).reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    import esptool

    sys.argv = ["esptool", *args]
    esptool._main()


def show_traffic_lights(window):
    """pywebview ẩn ba nút đỏ/vàng/xanh của cửa sổ không viền; hiện lại nút thật của macOS."""
    import AppKit
    from PyObjCTools import AppHelper

    def show():
        for kind in (AppKit.NSWindowCloseButton, AppKit.NSWindowMiniaturizeButton,
                     AppKit.NSWindowZoomButton):
            window.native.standardWindowButton_(kind).setHidden_(False)

    AppHelper.callAfter(show)


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--esptool":
        run_esptool(sys.argv[2:])
        return

    import ctypes

    import webview

    import system
    from api import Api

    mac = system.ui_platform() == "mac"
    width, height = (1443, 924) if mac else (1672, 941)
    if os.name == "nt":
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("1LAB.Flasher")
    api = Api()
    screen = webview.screens[0]
    scale = min(1.0, screen.width * 0.94 / width, screen.height * 0.9 / height)
    window = webview.create_window(
        "1LAB Flasher", str(BASE / "ui" / "index.html"), js_api=api,
        width=int(width * scale), height=int(height * scale), min_size=(1000, 600),
        frameless=True, easy_drag=False, background_color="#111418", text_select=False)
    api._attach(window)

    def before_show():
        if system.is_mac():
            show_traffic_lights(window)
            return
        # Cửa sổ không viền: giới hạn vùng phóng to để không che thanh Taskbar.
        try:
            from System.Windows.Forms import Screen

            form = window.native
            form.MaximizedBounds = Screen.FromControl(form).WorkingArea
        except Exception:
            pass

    window.events.before_show += before_show
    window.events.maximized += lambda: api._set_maximized(True)
    window.events.restored += lambda: api._set_maximized(False)
    window.events.closed += api._shutdown
    icon = "icon-mac.png" if system.is_mac() else "icon.ico"
    webview.start(icon=str(BASE / "ui" / "assets" / icon))


if __name__ == "__main__":
    main()
