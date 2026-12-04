"""Tạo logo, icon từ design/1lab-logo.svg; cắt robot và ảnh board từ bản thiết kế.

Thay các file trong app/ui/assets bằng ảnh gốc độ phân giải cao khi có.
"""
import os
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "design" / "mockup.webp"
OUT = ROOT / "app" / "ui" / "assets"
LOGO = ROOT / "design" / "1lab-logo.svg"
MAC_SRC = ROOT / "design" / "mockup-mac.webp"


def dark_theme_logo():
    """Đổi phần chữ đen của logo sang trắng cho nền tối; giữ nguyên màu cam."""
    return re.sub(r"#1[48]1[48]1[37]", "#ffffff", LOGO.read_text(encoding="utf-8"), flags=re.IGNORECASE)


def render_icon(size=1024):
    """Dựng icon (ký hiệu số 1 của logo trên nền tối) bằng Edge chạy ẩn."""
    svg = dark_theme_logo()
    style = re.search(r"<style>.*?</style>", svg, re.DOTALL).group(0)
    mark = "".join(re.findall(r'<path class="cls-[12]"[^>]*/>', svg))
    # Ký hiệu "1" nằm trong khung x 3..70, y 4..101 của logo gốc.
    icon = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 128 128">'
            f'{style}<rect x="2" y="2" width="124" height="124" rx="28" fill="#15181e"/>'
            f'<g transform="translate(64 64) scale(0.98) translate(-36.5 -52.4)">{mark}</g></svg>')
    edge = next(p for p in (
        Path(os.environ.get(v, "")) / "Microsoft/Edge/Application/msedge.exe"
        for v in ("ProgramFiles(x86)", "ProgramFiles")) if p.is_file())
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp:
        page, shot = Path(temp) / "icon.html", Path(temp) / "icon.png"
        page.write_text(f"<!DOCTYPE html><meta charset='utf-8'><body style='margin:0;overflow:hidden'>{icon}", encoding="utf-8")
        subprocess.run([
            str(edge), "--headless", "--disable-gpu", f"--user-data-dir={temp}/profile",
            "--default-background-color=00000000", f"--window-size={size},{size}",
            "--force-device-scale-factor=1", f"--screenshot={shot}", page.as_uri(),
        ], check=True, capture_output=True, timeout=60)
        return Image.open(shot).convert("RGBA").copy()


def feather(img, left=0, top=0, right=0, bottom=0):
    """Làm mờ dần các cạnh để ảnh cắt hoà vào nền."""
    img = img.convert("RGBA")
    w, h = img.size
    mask = Image.new("L", (w, h), 255)
    d = ImageDraw.Draw(mask)
    for size, line in (
        (left, lambda i: [(i, 0), (i, h)]),
        (right, lambda i: [(w - 1 - i, 0), (w - 1 - i, h)]),
        (top, lambda i: [(0, i), (w, i)]),
        (bottom, lambda i: [(0, h - 1 - i), (w, h - 1 - i)]),
    ):
        edge = Image.new("L", (w, h), 255)
        e = ImageDraw.Draw(edge)
        for i in range(size):
            e.line(line(i), fill=int(255 * i / size))
        mask = Image.composite(edge, mask, edge.point(lambda v: 255 if v < 255 else 0))
    del d
    img.putalpha(mask)
    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGB")

    def crop(box):
        part = src.crop(box)
        part = part.resize((part.width * 2, part.height * 2), Image.LANCZOS)
        return part.filter(ImageFilter.UnsharpMask(radius=1.5, percent=60))

    (OUT / "logo.svg").write_text(dark_theme_logo(), encoding="utf-8")
    feather(crop((0, 514, 227, 684)), 2, 26, 2, 22).save(OUT / "mascot.png")
    feather(crop((296, 150, 484, 273)), 16, 8, 16, 8).save(OUT / "board.png")

    icon = render_icon().resize((256, 256), Image.LANCZOS)
    icon.save(OUT / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    icon.save(OUT / "icon.png")
    make_mac_assets()


def make_mac_assets():
    # Icon macOS chừa lề trong suốt quanh khung bo góc, theo lưới icon của Apple
    canvas = Image.new("RGBA", (1024, 1024))
    canvas.alpha_composite(render_icon().resize((850, 850), Image.LANCZOS), (87, 87))
    canvas.save(OUT / "icon-mac.png")
    canvas.save(OUT / "icon.icns")
    if MAC_SRC.is_file():
        board = Image.open(MAC_SRC).convert("RGB").crop((310, 180, 556, 358))
        board = board.resize((board.width * 2, board.height * 2), Image.LANCZOS)
        feather(board.filter(ImageFilter.UnsharpMask(radius=1.5, percent=60)), 40, 20, 24, 14).save(OUT / "board-mac.png")


if __name__ == "__main__":
    main()
