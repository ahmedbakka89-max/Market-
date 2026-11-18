"""يولّد أيقونات التطبيق (48..192) من صورة واحدة: python3 make-icons.py <icon.png>"""
import sys
from PIL import Image

src = sys.argv[1]
im = Image.open(src).convert("RGBA")
w, h = im.size
if min(w, h) < 192:
    print(f"تنبيه: الصورة صغيرة ({w}x{h}). الأفضل 512x512 أو أكبر.")
s = min(w, h)
left, top = (w - s) // 2, (h - s) // 2
im = im.crop((left, top, left + s, top + s))
for size in (48, 72, 96, 144, 192):
    im.resize((size, size), Image.LANCZOS).save(f"icon-{size}.png")
print(f"icons ok from {src} ({w}x{h})")
