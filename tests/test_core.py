import hashlib
import json
import socket
import sys
import tempfile
import threading
import time
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))

import flasher  # noqa: E402
import make_release  # noqa: E402
import ota  # noqa: E402
import updater  # noqa: E402
import webstore  # noqa: E402
import winresize  # noqa: E402
from api import Api  # noqa: E402
from store import Store  # noqa: E402

FLASH_ID = """esptool v5.7.0
Connected to ESP32-S3 on COM3:
Chip type:          ESP32-S3 (QFN56) (revision v0.2)
Features:           Wi-Fi, BT 5 (LE), Dual Core + LP Core, 240MHz, Embedded PSRAM 8MB (AP_3v3)
Crystal frequency:  40MHz
USB mode:           USB-Serial/JTAG
MAC:                a1:b2:c3:d4:e5:f6
Manufacturer: c8
Device: 4018
Detected flash size: 16MB
"""


class FakeEspDevice(threading.Thread):
    """Giả lập thiết bị chạy ArduinoOTA trên localhost."""

    def __init__(self, password="", nonce=""):
        super().__init__(daemon=True)
        self.password, self.nonce = password, nonce
        self.udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.udp.bind(("127.0.0.1", 0))
        self.udp.settimeout(10)
        self.port = self.udp.getsockname()[1]
        self.received = b""
        self.md5_ok = False

    def run(self):
        message, peer = self.udp.recvfrom(256)
        command, port, size, md5 = message.decode().split()
        if self.password:
            self.udp.sendto(f"AUTH {self.nonce}".encode(), peer)
            reply, peer = self.udp.recvfrom(256)
            _, cnonce, response = reply.decode().split()
            if len(self.nonce) == 32:
                ph = hashlib.md5(self.password.encode()).hexdigest()
                expected = hashlib.md5(f"{ph}:{self.nonce}:{cnonce}".encode()).hexdigest()
            else:
                ph = hashlib.sha256(self.password.encode()).hexdigest()
                key = hashlib.pbkdf2_hmac("sha256", ph.encode(), f"{self.nonce}:{cnonce}".encode(), 10000).hex()
                expected = hashlib.sha256(f"{key}:{self.nonce}:{cnonce}".encode()).hexdigest()
            if response != expected:
                self.udp.sendto(b"Authentication Failed", peer)
                return
        self.udp.sendto(b"OK", peer)
        with socket.create_connection(("127.0.0.1", int(port)), timeout=10) as conn:
            while len(self.received) < int(size):
                chunk = conn.recv(1024)
                if not chunk:
                    return
                self.received += chunk
                conn.sendall(str(len(chunk)).encode())
            self.md5_ok = hashlib.md5(self.received).hexdigest() == md5
            conn.sendall(b"OK")


class CoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.dir = Path(self.temp.name)
        self.firmware = self.dir / "firmware thử.bin"
        self.firmware.write_bytes(bytes(range(256)) * 40)

    def tearDown(self):
        self.temp.cleanup()

    def test_parse_chip_info(self):
        info = flasher.parse_chip_info(FLASH_ID)
        self.assertEqual(info["chip"], "ESP32-S3")
        self.assertEqual(info["flash"], "16 MB")
        self.assertEqual(info["psram"], "8 MB")
        self.assertEqual(info["revision"], "v0.2")
        self.assertEqual(info["mac"], "A1:B2:C3:D4:E5:F6")

    def _serve(self):
        class Quiet(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(self.dir)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return f"http://127.0.0.1:{server.server_port}/latest.json"

    def test_update_check_and_download(self):
        installer = self.dir / "Setup.exe"
        installer.write_bytes(b"MZ" + bytes(200000))
        manifest = make_release.build_manifest(installer, "9.1.0", notes="Mới")
        (self.dir / "latest.json").write_text(json.dumps(manifest), encoding="utf-8")
        url = self._serve()
        self.assertIsNone(updater.check(url, current="9.1.0"))
        self.assertIsNone(updater.check(url, current="10.0"))
        info = updater.check(url, current="1.3.0")
        self.assertEqual((info["version"], info["notes"]), ("9.1.0", "Mới"))
        progress = []
        path = updater.download(info, folder=self.dir / "dl", progress=progress.append)
        self.assertEqual(Path(path).read_bytes(), installer.read_bytes())
        self.assertEqual(progress[-1], 100.0)
        with self.assertRaises(updater.UpdateError):
            updater.download({**info, "sha256": "0" * 64}, folder=self.dir / "bad")
        self.assertEqual(list((self.dir / "bad").iterdir()), [])

    def test_update_rejects_bad_input(self):
        url = self._serve()
        for body in ("không phải json", "[]", '{"version": "9.0"}',
                     '{"version": "9.0", "url": "a.exe", "sha256": "ngắn"}',
                     json.dumps({"version": "9.0", "url": "http://example.com/a.exe", "sha256": "a" * 64})):
            (self.dir / "latest.json").write_text(body, encoding="utf-8")
            with self.assertRaises(updater.UpdateError, msg=body):
                updater.check(url)
        with self.assertRaises(updater.UpdateError):
            updater.check("http://example.com/latest.json")
        self.assertGreater(updater.parse_version("1.10.0"), updater.parse_version("1.9.9"))

    def test_web_firmware_store(self):
        content = bytes(range(256)) * 600
        (self.dir / "fw.bin").write_bytes(content)
        good = {"name": "../../x:y.bin", "size": len(content), "sha256": hashlib.sha256(content).hexdigest(),
                "flash_address": "0x10000", "download_url": "fw.bin"}
        rows = [{"slug": "a", "name": "A", "version": "1", "file": good},
                {"slug": "b", "name": "B", "version": "1", "file": {**good, "download_url": "http://example.com/x"}},
                {"slug": "c", "name": "C", "version": "1", "file": None}]
        (self.dir / "latest.json").write_text(json.dumps({"data": rows}), encoding="utf-8")
        items = webstore.fetch(self._serve())
        self.assertEqual([bool(i["file"]) for i in items], [True, False, False])
        library = self.dir / "lib"
        path = Path(webstore.download(items[0], library))
        self.assertEqual(path.read_bytes(), content)
        self.assertEqual(path.name, "x_y.bin")
        self.assertIn(library.resolve(), path.resolve().parents)
        path.unlink()
        items[0]["file"]["sha256"] = "0" * 64
        with self.assertRaises(webstore.StoreError):
            webstore.download(items[0], library)
        self.assertEqual(list(path.parent.iterdir()), [])

    def test_mac_ports_and_update_file(self):
        from collections import namedtuple
        from unittest import mock

        Port = namedtuple("Port", "device description vid pid serial_number manufacturer")
        found = [Port("/dev/cu.Bluetooth-Incoming-Port", "n/a", None, None, None, None),
                 Port("/dev/cu.usbmodem1101", "n/a", 0x303A, 0x1001, "AB", "Espressif")]
        (self.dir / "app.dmg").write_bytes(b"dmg" * 100)
        manifest = make_release.build_manifest(self.dir / "app.dmg", "9.1.0")
        (self.dir / "latest.json").write_text(json.dumps(manifest), encoding="utf-8")
        info = updater.check(self._serve(), current="1.0")
        with mock.patch.object(sys, "platform", "darwin"), mock.patch.object(updater, "_ssl_context", lambda: None):
            with mock.patch.object(flasher.list_ports, "comports", lambda: found):
                ports = flasher.scan_ports()
            path = updater.download(info, folder=self.dir / "mac")
            with mock.patch.object(updater.subprocess, "Popen") as popen:
                updater.run_installer(path)
        self.assertEqual([(p["device"], p["description"]) for p in ports], [("/dev/cu.usbmodem1101", "Espressif")])
        self.assertEqual(Path(path).name, "1LAB-Flasher-9.1.0.dmg")
        self.assertEqual(popen.call_args[0][0], ["open", path])

    def test_window_resize_geometry(self):
        rect = (100, 100, 1300, 900)
        self.assertEqual(winresize.new_rect(rect, "se", 50, -40, 1000, 600), (100, 100, 1350, 860))
        self.assertEqual(winresize.new_rect(rect, "nw", -20, 30, 1000, 600), (80, 130, 1300, 900))
        # không nhỏ hơn kích thước tối thiểu, cạnh đối diện đứng yên
        self.assertEqual(winresize.new_rect(rect, "w", 900, 0, 1000, 600), (300, 100, 1300, 900))
        self.assertEqual(winresize.new_rect(rect, "s", 0, -900, 1000, 600), (100, 100, 1300, 700))

    def test_addresses_and_overlap(self):
        self.assertEqual(flasher.parse_address("0x10000"), 0x10000)
        for bad in ("abc", "0x10", "-4096", ""):
            with self.assertRaises(ValueError):
                flasher.parse_address(bad)
        path = str(self.firmware)
        with self.assertRaises(ValueError):
            flasher.check_segments([{"address": "0x0", "path": path}, {"address": "0x1000", "path": path}])
        ok = flasher.check_segments([{"address": "0x10000", "path": path}, {"address": "0x0", "path": path}])
        self.assertEqual([a for a, _, _ in ok], [0, 0x10000])

    def test_flasher_args(self):
        path = self.dir / "flasher_args.json"
        path.write_text(json.dumps({"flash_files": {"0x10000": "app.bin", "0x0": "bootloader/bootloader.bin"}}))
        self.assertEqual([r["address"] for r in flasher.read_flasher_args(path)], ["0x0", "0x10000"])

    def test_store(self):
        store = Store(self.dir / "data")
        store.save_settings({"baud": 460800, "library_dir": str(self.dir / "lib"), "unknown": 1})
        self.assertEqual(store.settings()["baud"], 460800)
        store.add_history({"file": "a.bin", "ok": True})
        self.assertEqual(store.history()[0]["file"], "a.bin")
        store.import_firmware(self.firmware)
        store.import_firmware(self.firmware)
        self.assertEqual(len(store.library()), 2)

    def _ota(self, password="", nonce="", used=None):
        device = FakeEspDevice(password, nonce)
        device.start()
        progress = []
        ota.upload("127.0.0.1", device.port, self.firmware, password if used is None else used,
                   log=lambda *_: None, progress=progress.append)
        device.join(5)
        device.udp.close()
        self.assertEqual(device.received, self.firmware.read_bytes())
        self.assertTrue(device.md5_ok)
        self.assertEqual(progress[-1], 100.0)

    def test_ota_plain(self):
        self._ota()

    def test_ota_password_md5_and_sha256(self):
        self._ota("secret", "a" * 32)
        self._ota("secret", "b" * 64)

    def test_ota_wrong_password(self):
        with self.assertRaises(ota.OtaError):
            self._ota("secret", "b" * 64, used="wrong")

    def test_runner_runs_real_esptool(self):
        lines = []
        code, output = flasher.EsptoolRunner().run(["version"], lines.append)
        self.assertEqual(code, 0, output)
        self.assertIn("5.", output)

    def _run_job(self, api, start):
        self.assertEqual(start(), {"ok": True})
        events = []
        deadline = time.time() + 60
        while time.time() < deadline:
            event = api._events.get(timeout=60)
            events.append(event)
            if event["type"] == "job" and event["state"] == "end":
                return event, events
        self.fail("job không kết thúc")

    def test_flash_on_missing_port_fails_cleanly(self):
        api = Api(Store(self.dir / "data"))
        end, _ = self._run_job(api, lambda: api.flash(
            {"port": "COM250", "segments": [{"address": "0x0", "path": str(self.firmware)}]}))
        self.assertFalse(end["ok"])
        self.assertIn("esptool", end["message"])
        self.assertEqual(api._store.history()[0]["result"], "Thất bại")
        self.assertFalse(api._busy.locked())

    def test_merge_offline(self):
        output = self.dir / "merged.bin"
        api = Api(Store(self.dir / "data"))
        api._dialog = lambda *a, **k: str(output)
        end, events = self._run_job(api, lambda: api.utility("merge", "", 0, {
            "chip": "esp32s3", "segments": [{"address": "0x1000", "path": str(self.firmware)}]}))
        self.assertTrue(end["ok"], events)
        self.assertEqual(output.stat().st_size, 0x1000 + self.firmware.stat().st_size)


if __name__ == "__main__":
    unittest.main()
