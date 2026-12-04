"""Đổi kích thước cửa sổ không viền bằng cách kéo cạnh hoặc góc (Windows)."""
import ctypes
import threading
import time
from ctypes import wintypes

EDGES = ("n", "s", "e", "w", "ne", "nw", "se", "sw")
MIN_WIDTH, MIN_HEIGHT = 1000, 600  # theo pixel logic, nhân với tỉ lệ DPI


def new_rect(rect, edge, dx, dy, min_width, min_height):
    """Tính khung (trái, trên, phải, dưới) mới khi kéo `edge` một đoạn (dx, dy)."""
    left, top, right, bottom = rect
    if "e" in edge:
        right = max(right + dx, left + min_width)
    if "w" in edge:
        left = min(left + dx, right - min_width)
    if "s" in edge:
        bottom = max(bottom + dy, top + min_height)
    if "n" in edge:
        top = min(top + dy, bottom - min_height)
    return left, top, right, bottom


class Win32:
    """Các lời gọi Windows cần dùng; tách riêng để kiểm thử không cần chuột thật."""

    def __init__(self):
        self.user32 = ctypes.WinDLL("user32")

    def cursor(self):
        point = wintypes.POINT()
        self.user32.GetCursorPos(ctypes.byref(point))
        return point.x, point.y

    def button_down(self):
        # Nút chuột chính là nút phải nếu người dùng đã đổi cho tay trái.
        key = 0x02 if self.user32.GetSystemMetrics(23) else 0x01
        return bool(self.user32.GetAsyncKeyState(key) & 0x8000)

    def rect(self, handle):
        r = wintypes.RECT()
        self.user32.GetWindowRect(wintypes.HWND(handle), ctypes.byref(r))
        return r.left, r.top, r.right, r.bottom

    def scale(self, handle):
        try:
            return (self.user32.GetDpiForWindow(wintypes.HWND(handle)) or 96) / 96
        except AttributeError:  # Windows cũ
            return 1.0

    def move(self, handle, rect):
        left, top, right, bottom = rect
        flags = 0x0004 | 0x0010  # SWP_NOZORDER | SWP_NOACTIVATE
        self.user32.SetWindowPos(wintypes.HWND(handle), None, left, top,
                                 right - left, bottom - top, flags)


class Resizer:
    def __init__(self, system=None):
        self._system = system
        self._active = threading.Lock()

    def start(self, handle, edge):
        """Theo dõi chuột cho tới khi thả nút; chạy ở luồng nền."""
        if edge not in EDGES or not self._active.acquire(blocking=False):
            return None
        system = self._system = self._system or Win32()
        origin = system.cursor()
        rect = system.rect(handle)
        scale = system.scale(handle)
        minimum = int(MIN_WIDTH * scale), int(MIN_HEIGHT * scale)

        def follow():
            last = rect
            try:
                while system.button_down():
                    x, y = system.cursor()
                    target = new_rect(rect, edge, x - origin[0], y - origin[1], *minimum)
                    if target != last:
                        system.move(handle, target)
                        last = target
                    time.sleep(0.012)
            finally:
                self._active.release()

        thread = threading.Thread(target=follow, daemon=True)
        thread.start()
        return thread
