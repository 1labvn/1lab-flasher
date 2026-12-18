"""Cầu nối giữa giao diện (JavaScript) và phần xử lý Python."""
import json
import queue
import threading
import time
import webbrowser
from pathlib import Path
from urllib.parse import urlparse

import serial
import webview

import flasher
import ota
import system
import updater
import webstore
from store import Store
from winresize import Resizer
from version import FIRMWARE_API, STORE_URL, UPDATE_URL, VERSION

BIN_TYPES = ("Firmware (*.bin)", "All files (*.*)")


class Api:
    # Thuộc tính bắt đầu bằng "_" không bị pywebview công khai sang JavaScript.
    def __init__(self, store=None):
        self._window = None
        self._store = store or Store()
        self._runner = flasher.EsptoolRunner()
        self._busy = threading.Lock()
        self._events = queue.Queue()
        self._monitor = None
        self._monitor_stop = threading.Event()
        self._maximized = False
        self._resizer = Resizer()
        self._update = None
        self._web_items = {}
        self._closing = False

    # ---------- sự kiện gửi lên giao diện ----------
    def _attach(self, window):
        self._window = window
        threading.Thread(target=self._pump, daemon=True).start()

    def _emit(self, kind, **data):
        self._events.put({"type": kind, **data})

    def _pump(self):
        """Gom sự kiện rồi gửi theo lô để giao diện không bị nghẽn."""
        while not self._closing:
            batch = [self._events.get()]
            time.sleep(0.05)
            while len(batch) < 400:
                try:
                    batch.append(self._events.get_nowait())
                except queue.Empty:
                    break
            try:
                self._window.evaluate_js(f"window.App && App.receive({json.dumps(batch)})")
            except Exception:  # cửa sổ đang đóng
                if self._closing:
                    return

    def _log(self, text, level=""):
        self._emit("log", text=text, level=level, time=time.strftime("%H:%M:%S"))

    # ---------- khởi tạo, cài đặt ----------
    def init(self):
        return {"version": VERSION, "settings": self._store.settings(),
                "ports": flasher.scan_ports(), "platform": system.ui_platform(),
                "os": system.os_label()}

    def save_settings(self, changes):
        return self._store.save_settings(changes)

    def ports(self):
        return flasher.scan_ports()

    # ---------- cửa sổ ----------
    def minimize(self):
        self._window.minimize()

    def toggle_maximize(self):
        target = not self._maximized  # đọc trước: sự kiện cửa sổ có thể đổi cờ ngay
        if not target:
            self._window.restore()
        else:
            self._window.maximize()
        self._set_maximized(target)

    def start_resize(self, edge):
        # macOS tự đổi kích thước cửa sổ; phần kéo cạnh này chỉ dành cho Windows.
        if not self._maximized and system.ui_platform() == "win":
            self._resizer.start(self._window.native.Handle.ToInt64(), edge)

    def _set_maximized(self, value):
        self._maximized = value
        self._emit("window", maximized=value)

    def close(self):
        self._shutdown()
        self._window.destroy()

    def _shutdown(self):
        self._closing = True
        self._runner.stop()
        self.monitor_close()

    # ---------- hộp thoại file ----------
    def _dialog(self, kind, **options):
        result = self._window.create_file_dialog(kind, **options)
        if not result:
            return None
        return result if isinstance(result, str) else result[0]

    def _file_info(self, path):
        p = Path(path)
        return {"path": str(p), "name": p.name, "size": p.stat().st_size} if p.is_file() else None

    def file_info(self, path):
        return self._file_info(path) if path else None

    def pick_file(self, kind="bin"):
        types = ("ESP-IDF flasher_args (*.json)",) if kind == "json" else BIN_TYPES
        path = self._dialog(webview.FileDialog.OPEN, file_types=types)
        return self._file_info(path) if path else None

    def pick_folder(self):
        return self._dialog(webview.FileDialog.FOLDER)

    def load_flasher_args(self):
        picked = self.pick_file("json")
        if not picked:
            return None
        try:
            return {"rows": flasher.read_flasher_args(picked["path"])}
        except (OSError, ValueError, AttributeError) as exc:
            return {"error": f"Không đọc được flasher_args.json: {exc}"}

    def save_text(self, text, default_name):
        path = self._dialog(webview.FileDialog.SAVE, save_filename=default_name)
        if not path:
            return None
        try:
            Path(path).write_text(text, encoding="utf-8")
        except OSError as exc:
            return {"error": str(exc)}
        return {"path": path}

    # ---------- thư viện, lịch sử, liên kết ----------
    def library(self):
        return self._store.library()

    def library_import(self):
        picked = self.pick_file()
        if not picked:
            return None
        try:
            self._store.import_firmware(picked["path"])
        except OSError as exc:
            return {"error": str(exc)}
        return {"ok": True}

    def library_open(self):
        folder = self._store.settings()["library_dir"]
        try:
            Path(folder).mkdir(parents=True, exist_ok=True)
            system.open_folder(folder)
        except OSError as exc:
            return {"error": str(exc)}
        return {"ok": True}

    def history(self):
        return self._store.history()

    def clear_history(self):
        self._store.clear_history()

    def open_store(self):
        url = self._store.settings()["store_url"].strip() or STORE_URL
        if urlparse(url).scheme not in ("http", "https"):
            return {"error": "no_url"}
        webbrowser.open(url)
        return {"ok": True}

    def web_firmwares(self):
        try:
            items = webstore.fetch(FIRMWARE_API)
        except webstore.StoreError as exc:
            return {"error": str(exc)}
        self._web_items = {item["slug"]: item for item in items}
        return {"items": items}

    def web_download(self, slug):
        """Chỉ tải mục có trong danh sách vừa lấy; giao diện không truyền được URL."""
        item = self._web_items.get(slug)
        if not item or not item["file"]:
            return {"error": "Firmware này chưa có file để tải"}

        def work():
            self._log(f"Đang tải {item['name']} {item['version']} từ 1lab.vn ...")
            path = webstore.download(item, self._store.settings()["library_dir"],
                                     progress=self._progress(label="Đang tải firmware"),
                                     cancelled=lambda: self._runner.cancelled)
            self._log(f"Đã tải và kiểm tra: {path}", "success")
            return {"file": self._file_info(path), "address": item["file"]["flash_address"],
                    "device": item["device"]}

        return self._start("web_download", work)

    def open_home(self):
        webbrowser.open("https://1lab.vn")

    # ---------- công việc trên thiết bị ----------
    def _start(self, name, work):
        """Chạy `work` ở luồng nền; chỉ một công việc tại một thời điểm."""
        if not self._busy.acquire(blocking=False):
            return {"error": "Đang có tác vụ khác chạy"}
        self.monitor_close()
        self._runner.reset()
        self._emit("job", state="start", name=name)

        def wrapper():
            started = time.time()
            ok, message, extra = False, "", {}
            try:
                extra = work() or {}
                ok = True
            except Exception as exc:
                message = str(exc) or exc.__class__.__name__
            if self._runner.cancelled:
                ok, message = False, "Đã dừng theo yêu cầu"
            if not ok:
                self._log(message, "error")
            self._busy.release()
            self._emit("job", state="end", name=name, ok=ok, message=message,
                       seconds=round(time.time() - started, 1), **extra)

        threading.Thread(target=wrapper, daemon=True).start()
        return {"ok": True}

    def stop(self):
        self._runner.stop()

    def _esptool(self, port, args, baud=115200, chip="auto", before="default-reset",
                 after="hard-reset", on_percent=None, echo=True):
        if not port:
            raise ValueError("Chưa chọn cổng kết nối")
        attempts = int(self._store.settings()["connect_attempts"])
        command = ["--chip", chip, "--port", port, "--baud", str(int(baud)),
                   "--before", before, "--after", after,
                   "--connect-attempts", str(attempts), *args]
        errors = []

        def on_line(line):
            lowered = line.lower()
            bad = "fatal error" in lowered or "error occurred" in lowered or lowered.startswith("error")
            if bad:
                errors.append(line)
            if echo or bad:
                good = "verified" in lowered or "successful" in lowered
                self._log(line, "error" if bad else "ok" if good else "")

        code, output = self._runner.run(command, on_line, on_percent)
        if self._runner.cancelled:
            raise RuntimeError("Đã dừng theo yêu cầu")
        if code != 0:
            detail = errors[-1] if errors else (output.splitlines() or ["không rõ lỗi"])[-1]
            raise RuntimeError(f"esptool lỗi: {detail}")
        return output

    def _progress(self, base=0.0, span=100.0, label=""):
        return lambda value: self._emit("progress", value=base + value * span / 100.0, label=label)

    def detect(self, port, quiet=False):
        def work():
            self._log(f"Đang nhận diện thiết bị trên {port} ...")
            output = self._esptool(port, ["flash-id"], echo=not quiet)
            info = flasher.parse_chip_info(output)
            if "chip" not in info:
                raise RuntimeError("Không đọc được thông tin chip")
            self._log(f"Đã kết nối {info['chip']}, flash {info.get('flash', '?')}", "ok")
            self._emit("device", port=port, info=info)
            return {"info": info}

        return self._start("detect", work)

    def flash(self, options):
        try:
            segments = flasher.check_segments(options.get("segments"))
        except ValueError as exc:
            return {"error": str(exc)}
        port = options.get("port")
        baud = int(options.get("baud") or 921600)
        erase = bool(options.get("erase"))
        verify = bool(options.get("verify"))
        total = sum(size for _, _, size in segments)
        names = ", ".join(Path(p).name for _, p, _ in segments)

        def work():
            started = time.time()
            ok = False
            try:
                self._log(f"1LAB Flasher v{VERSION} - Bắt đầu nạp ...")
                self._log(f"Cổng: {port}, Baud: {baud}")
                pairs = []
                for address, path, size in segments:
                    self._log(f"  0x{address:06X}  {Path(path).name} ({size} byte)")
                    pairs += [f"0x{address:x}", path]
                write = ["write-flash"] + (["--erase-all"] if erase else []) + pairs
                span = 80.0 if verify else 100.0
                output = self._esptool(
                    port, write, baud=baud, after="no-reset" if verify else "hard-reset",
                    on_percent=self._progress(0, span, "Đang ghi firmware"))
                info = flasher.parse_chip_info(output)
                if info:
                    self._emit("device", port=port, info=info, partial=True)
                if verify:
                    self._emit("progress", value=span, label="Đang kiểm tra")
                    self._esptool(port, ["verify-flash", *pairs], baud=baud,
                                  on_percent=self._progress(span, 100 - span, "Đang kiểm tra"))
                ok = True
                seconds = time.time() - started
                self._emit("progress", value=100, label="")
                self._log("Nạp firmware thành công!", "success")
                return {"speed": round(total / 1024 / seconds) if seconds else 0}
            finally:
                self._record("USB", port, names, total, started, ok)

        return self._start("flash", work)

    def _record(self, method, target, names, size, started, ok):
        result = "Thành công" if ok else "Đã dừng" if self._runner.cancelled else "Thất bại"
        try:
            self._store.add_history({
                "method": method, "target": target, "file": names, "size": size,
                "seconds": round(time.time() - started, 1), "result": result, "ok": ok})
        except OSError as exc:
            self._log(f"Không lưu được lịch sử: {exc}", "error")

    def erase(self, port, baud):
        def work():
            self._log(f"Xoá toàn bộ flash trên {port} ...")
            self._emit("progress", value=-1, label="Đang xoá flash")
            self._esptool(port, ["erase-flash"], baud=baud)
            self._emit("progress", value=100, label="")

        return self._start("erase", work)

    def reset_device(self, port):
        def work():
            self._esptool(port, ["read-mac"], echo=False)
            self._log("Đã reset thiết bị", "success")

        return self._start("reset", work)

    def boot_mode(self, port):
        def work():
            self._esptool(port, ["read-mac"], after="no-reset", echo=False)
            self._log("Thiết bị đang ở chế độ nạp (Boot)", "success")

        return self._start("boot", work)

    def utility(self, action, port, baud, extra=None):
        extra = extra or {}
        simple = {"chip_info": "flash-id", "mac": "read-mac", "security": "get-security-info"}
        if action in simple:
            return self._start(action, lambda: self._esptool(port, [simple[action]]) and None)

        if action == "backup":
            if not port:
                return {"error": "Chưa chọn cổng kết nối"}
            path = self._dialog(webview.FileDialog.SAVE,
                                save_filename=f"backup_{time.strftime('%Y%m%d_%H%M%S')}.bin")
            if not path:
                return {"cancelled": True}

            def backup():
                self._log(f"Sao lưu toàn bộ flash vào {path} ...")
                self._esptool(port, ["read-flash", "0", "ALL", path], baud=baud,
                              on_percent=self._progress(label="Đang đọc flash"))
                self._emit("progress", value=100, label="")
                self._log("Sao lưu hoàn tất", "success")

            return self._start(action, backup)

        if action in ("image_info", "merge"):
            try:
                segments = flasher.check_segments(extra.get("segments"))
            except ValueError as exc:
                return {"error": str(exc)}
            if action == "image_info":
                args = ["image-info", segments[0][1]]
            else:
                chip = extra.get("chip") or ""
                if not chip:
                    return {"error": "Hãy chọn loại chip để gộp file"}
                path = self._dialog(webview.FileDialog.SAVE, save_filename="merged_firmware.bin")
                if not path:
                    return {"cancelled": True}
                args = ["--chip", chip, "merge-bin", "--output", path]
                for address, file, _ in segments:
                    args += [f"0x{address:x}", file]

            def offline():
                code, _ = self._runner.run(args, self._log)
                if code != 0:
                    raise RuntimeError("esptool không xử lý được file, xem nhật ký ở trên")
                self._log("Hoàn tất", "success")

            return self._start(action, offline)

        return {"error": "Chức năng không tồn tại"}

    def ota_upload(self, options):
        host = str(options.get("host") or "").strip()
        path = options.get("path") or ""
        if not host:
            return {"error": "Chưa nhập địa chỉ IP của thiết bị"}
        if not Path(path).is_file():
            return {"error": "Chưa chọn file firmware"}
        try:
            port = int(options.get("port") or 3232)
            if not 0 < port < 65536:
                raise ValueError
        except ValueError:
            return {"error": "Cổng OTA không hợp lệ"}
        command = ota.SPIFFS if options.get("filesystem") else ota.FLASH
        self._store.save_settings({"ota_host": host, "ota_port": port})

        def work():
            started = time.time()
            size = Path(path).stat().st_size
            ok = False
            try:
                ota.upload(host, port, path, str(options.get("password") or ""), command,
                           log=self._log, progress=self._progress(label="Đang nạp OTA"),
                           cancelled=lambda: self._runner.cancelled)
                ok = True
                self._log("Nạp OTA thành công!", "success")
                seconds = time.time() - started
                return {"speed": round(size / 1024 / seconds) if seconds else 0}
            finally:
                self._record("OTA", f"{host}:{port}", Path(path).name, size, started, ok)

        return self._start("ota", work)

    # ---------- cập nhật phần mềm ----------
    def check_update(self):
        url = self._store.settings()["update_url"].strip() or UPDATE_URL
        if not url:
            return {"error": "no_url"}
        try:
            self._update = updater.check(url)
        except updater.UpdateError as exc:
            return {"error": str(exc)}
        if not self._update:
            return {"latest": True, "version": VERSION}
        return {"version": self._update["version"], "notes": self._update["notes"]}

    def install_update(self):
        """Chỉ cài bản đã được check_update xác nhận; giao diện không truyền được URL."""
        info = self._update
        if not info:
            return {"error": "Chưa có bản cập nhật nào"}

        def work():
            self._log(f"Đang tải bản cập nhật v{info['version']} ...")
            path = updater.download(info, progress=self._progress(label="Đang tải bản cập nhật"),
                                    cancelled=lambda: self._runner.cancelled)
            self._log("Đã tải và kiểm tra xong, đang mở bộ cài ...", "success")
            updater.run_installer(path)
            threading.Timer(1.0, self.close).start()

        return self._start("update", work)

    # ---------- Serial Monitor ----------
    def monitor_open(self, port, baud):
        if self._busy.locked():
            return {"error": "Đang có tác vụ khác chạy"}
        self.monitor_close()
        if not port:
            return {"error": "Chưa chọn cổng kết nối"}
        try:
            link = serial.Serial()
            link.port, link.baudrate, link.timeout = port, int(baud), 0.1
            link.write_timeout = 1
            link.dtr = False
            link.rts = False
            link.open()
        except (serial.SerialException, ValueError, OSError) as exc:
            return {"error": f"Không mở được {port}: {exc}"}
        self._monitor = link
        stop = self._monitor_stop = threading.Event()

        def read():
            decoder = __import__("codecs").getincrementaldecoder("utf-8")("replace")
            try:
                while not stop.is_set():
                    data = link.read(link.in_waiting or 1)
                    if data:
                        self._emit("serial", text=decoder.decode(data))
            except (serial.SerialException, OSError, TypeError) as exc:
                if not stop.is_set():
                    self._emit("serial_closed", message=f"Mất kết nối: {exc}")
            finally:
                link.close()

        self._monitor_thread = threading.Thread(target=read, daemon=True)
        self._monitor_thread.start()
        return {"ok": True}

    def monitor_send(self, text):
        if not self._monitor or not self._monitor.is_open:
            return {"error": "Serial Monitor chưa mở"}
        try:
            self._monitor.write(text.encode("utf-8"))
        except (serial.SerialException, OSError) as exc:
            return {"error": str(exc)}
        return {"ok": True}

    def monitor_close(self):
        if self._monitor:
            self._monitor_stop.set()
            self._monitor_thread.join(timeout=2)
            self._monitor = None
            self._emit("serial_closed", message="Đã đóng cổng")
