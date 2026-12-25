"""Generates Play-Store style assets: icon 512, feature graphic 1024x500."""
import arabic_reshaper
from bidi.algorithm import get_display
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = "/home/user/hassala/docs/store"
import os
os.makedirs(OUT, exist_ok=True)

CAIRO = "/home/user/hassala/app/src/main/assets/www/fonts/Cairo.ttf"
OUTFIT = "/home/user/hassala/app/src/main/assets/www/fonts/Outfit.ttf"


def ar(txt):
    return get_display(arabic_reshaper.reshape(txt))


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient_bg(w, h, c1, c2, c3):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        c = lerp(c1, c2, t * 2) if t < .5 else lerp(c2, c3, (t - .5) * 2)
        d.line([(0, y), (w, y)], fill=c)
    return img


def blobs(img, spec, blur=90):
    w, h = img.size
    layer = Image.new("RGB", (w, h), (0, 0, 0))
    d = ImageDraw.Draw(layer)
    for (cx, cy, r, col, a) in spec:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    return Image.blend(img, Image.blend(img, layer, a), a)


# ---------------------------------------------------------------- icon 512
from build_icons import make_icon  # reuse the launcher icon art
icon = make_icon(512)
icon.save(f"{OUT}/icon-512.png")

# ------------------------------------------------------- feature 1024x500
W, H = 1024, 500
fg = gradient_bg(W, H, (7, 20, 18), (7, 11, 20), (18, 13, 34))
fg = blobs(fg, [
    (200, 120, 260, (10, 150, 110), .75),
    (860, 420, 260, (90, 70, 190), .55),
    (620, 60, 180, (200, 150, 60), .28),
], blur=110)

jar = make_icon(300, round_corners=False)
mask = Image.new("L", (300, 300), 0)
ImageDraw.Draw(mask).ellipse([6, 6, 293, 293], fill=255)
fg.paste(jar, (60, 100), mask)

d = ImageDraw.Draw(fg)
f_big = ImageFont.truetype(CAIRO, 92)
f_mid = ImageFont.truetype(CAIRO, 40)
f_lat = ImageFont.truetype(OUTFIT, 30)

d.text((430, 150), ar("حصّالة"), font=f_big, fill=(238, 243, 251))
d.text((432, 268), ar("ادّخر بذكاء · تحديات ادخار تنجح"), font=f_mid, fill=(160, 230, 210))
d.text((434, 340), "HASSALA ·  save smarter, offline", font=f_lat, fill=(150, 160, 180))

# thin accent line
d.rounded_rectangle([432, 232, 760, 236], radius=2, fill=(55, 230, 168))

fg.save(f"{OUT}/feature-1024x500.png")
print("store assets done")
