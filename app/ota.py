"""Nạp OTA qua Wi-Fi theo giao thức ArduinoOTA (espota)."""
import hashlib
import socket
import time
from pathlib import Path

FLASH = 0
SPIFFS = 100


class OtaError(Exception):
    pass


def auth_response(nonce, password, filename, size, file_md5, host):
    """Tạo (cnonce, response) cho cả kiểu xác thực MD5 cũ và SHA256 mới."""
    seed = f"{filename}{size}{file_md5}{host}".encode()
    if len(nonce) == 32:  # arduino-esp32 < 3.3
        cnonce = hashlib.md5(seed).hexdigest()
        pass_hash = hashlib.md5(password.encode()).hexdigest()
        response = hashlib.md5(f"{pass_hash}:{nonce}:{cnonce}".encode()).hexdigest()
    elif len(nonce) == 64:  # arduino-esp32 >= 3.3
        cnonce = hashlib.sha256(seed).hexdigest()
        pass_hash = hashlib.sha256(password.encode()).hexdigest()
        derived = hashlib.pbkdf2_hmac(
            "sha256", pass_hash.encode(), f"{nonce}:{cnonce}".encode(), 10000).hex()
        response = hashlib.sha256(f"{derived}:{nonce}:{cnonce}".encode()).hexdigest()
    else:
        raise OtaError(f"Thiết bị gửi mã xác thực không nhận dạng được ({len(nonce)} ký tự)")
    return cnonce, response


def _udp_exchange(sock, message, address, attempts, cancelled):
    for _ in range(attempts):
        if cancelled():
            raise OtaError("Đã dừng")
        sock.sendto(message.encode(), address)
        try:
            return sock.recv(256).decode(errors="replace").strip()
        except (socket.timeout, ConnectionError):
            continue
    raise OtaError("Thiết bị không phản hồi. Kiểm tra địa chỉ IP, cổng OTA và mạng Wi-Fi")


def upload(host, port, path, password="", command=FLASH, log=print, progress=None,
           cancelled=lambda: False, timeout=10.0):
    data = Path(path).read_bytes()
    if not data:
        raise OtaError("File rỗng")
    name = Path(path).name
    file_md5 = hashlib.md5(data).hexdigest()
    try:
        host_ip = socket.gethostbyname(host)
    except OSError:
        raise OtaError(f"Không phân giải được địa chỉ: {host}")

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.bind(("0.0.0.0", 0))
        server.listen(1)
        server.settimeout(timeout)
        local_port = server.getsockname()[1]

        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as udp:
            udp.settimeout(min(2.0, timeout))
            log(f"Gửi lời mời OTA tới {host_ip}:{port} ...")
            invitation = f"{command} {local_port} {len(data)} {file_md5}\n"
            reply = _udp_exchange(udp, invitation, (host_ip, port), 5, cancelled)
            if reply.startswith("AUTH"):
                if not password:
                    raise OtaError("Thiết bị yêu cầu mật khẩu OTA")
                nonce = reply.split()[1]
                cnonce, response = auth_response(
                    nonce, password, name, len(data), file_md5, host_ip)
                log("Đang xác thực ...")
                udp.settimeout(timeout)
                reply = _udp_exchange(
                    udp, f"200 {cnonce} {response}\n", (host_ip, port), 1, cancelled)
                if not reply.startswith("OK"):
                    raise OtaError("Sai mật khẩu OTA")
            elif not reply.startswith("OK"):
                raise OtaError(f"Thiết bị từ chối: {reply}")

        log("Chờ thiết bị kết nối lại ...")
        try:
            conn, _ = server.accept()
        except socket.timeout:
            raise OtaError("Thiết bị không kết nối về máy tính. Kiểm tra Windows Firewall")

    with conn:
        conn.settimeout(timeout)
        log(f"Đang gửi {name} ({len(data)} byte) ...")
        sent = 0
        last = ""
        try:
            while sent < len(data):
                if cancelled():
                    raise OtaError("Đã dừng")
                chunk = data[sent:sent + 1024]
                conn.sendall(chunk)
                sent += len(chunk)
                last = conn.recv(32).decode(errors="replace")
                if "ERR" in last:
                    raise OtaError(f"Thiết bị báo lỗi: {last.strip()}")
                if progress:
                    progress(sent * 100.0 / len(data))
            deadline = time.time() + timeout * 3
            while "OK" not in last:
                if time.time() > deadline:
                    raise OtaError("Không nhận được xác nhận hoàn tất từ thiết bị")
                reply = conn.recv(64).decode(errors="replace")
                if not reply:
                    raise OtaError("Thiết bị ngắt kết nối trước khi xác nhận")
                last = (last + reply)[-64:]
                if "ERR" in last:
                    raise OtaError(f"Thiết bị báo lỗi: {last.strip()}")
        except (socket.timeout, ConnectionError) as exc:
            raise OtaError(f"Mất kết nối khi đang nạp ({exc})")
    log("Thiết bị đã nhận đủ dữ liệu và đang khởi động lại")
    return len(data)
