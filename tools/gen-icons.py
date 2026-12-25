import math, os
from PIL import Image, ImageDraw, ImageFilter

OUT = "/home/user/hassala/app/src/main/res"

INK1 = (7, 11, 20)
INK2 = (10, 30, 30)
INK3 = (22, 14, 38)
GOLD = (245, 200, 107)
GOLD_D = (198, 143, 46)
MINT = (55, 230, 168)
MINT_D = (20, 160, 120)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def bg(size, glow=True):
    img = Image.new("RGB", (size, size), INK1)
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / max(1, size - 1)
        c = lerp(INK2, INK3, t) if t > 0.5 else lerp(INK1, INK2, t * 2)
        d.line([(0, y), (size, y)], fill=c)
    if glow:
        g = Image.new("RGB", (size, size), (0, 0, 0))
        gd = ImageDraw.Draw(g)
        r = int(size * 0.46)
        gd.ellipse([size * 0.5 - r, size * 0.42 - r, size * 0.5 + r, size * 0.42 + r], fill=(10, 90, 70))
        r2 = int(size * 0.40)
        gd.ellipse([size * 0.78 - r2, size * 0.12 - r2, size * 0.78 + r2, size * 0.12 + r2], fill=(70, 45, 110))
        g = g.filter(ImageFilter.GaussianBlur(size * 0.16))
        img = Image.blend(img, g, 0.55)
    return img


def jar_layer(size, scale=1.0, cy_shift=0.0):
    """Draw the jar + coin on a transparent canvas of `size`."""
    S = size
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    def P(x, y):
        # coordinates relative to center, scaled
        return ((0.5 + (x - 0.5) * scale) * S, (0.5 + (y - 0.5 + cy_shift) * scale) * S)

    def box(x1, y1, x2, y2):
        a = P(x1, y1)
        b = P(x2, y2)
        return [a[0], a[1], b[0], b[1]]

    # ---- lid ----
    d.rounded_rectangle(box(0.345, 0.245, 0.655, 0.325), radius=int(0.045 * S * scale),
                        fill=GOLD_D)
    d.rounded_rectangle(box(0.345, 0.245, 0.655, 0.305), radius=int(0.045 * S * scale),
                        fill=GOLD)
    d.rounded_rectangle(box(0.375, 0.258, 0.625, 0.278), radius=int(0.012 * S * scale),
                        fill=(255, 235, 180))

    # ---- jar body (glass) ----
    d.rounded_rectangle(box(0.30, 0.33, 0.70, 0.845), radius=int(0.13 * S * scale),
                        fill=(22, 40, 44, 255), outline=(120, 220, 195, 210),
                        width=max(1, int(0.012 * S * scale)))

    # ---- liquid (mint gradient) inside jar ----
    lx1, ly1, lx2, ly2 = box(0.315, 0.50, 0.685, 0.83)
    liq = Image.new("RGBA", (int(lx2 - lx1) + 2, int(ly2 - ly1) + 2), (0, 0, 0, 0))
    ld = ImageDraw.Draw(liq)
    h = liq.height
    for y in range(h):
        t = y / max(1, h - 1)
        ld.line([(0, y), (liq.width, y)], fill=lerp(MINT, MINT_D, t) + (255,))
    # wave top
    mask = Image.new("L", liq.size, 0)
    md = ImageDraw.Draw(mask)
    pts = [(0, liq.height)]
    for x in range(0, liq.width + 1, 2):
        yy = 10 + math.sin(x / liq.width * math.tau * 1.15) * 7
        pts.append((x, yy))
    pts.append((liq.width, liq.height))
    md.polygon(pts, fill=255)
    jar_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(jar_mask).rounded_rectangle(box(0.315, 0.34, 0.685, 0.83),
                                               radius=int(0.12 * S * scale), fill=255)
    liq_full = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    liq_full.paste(liq, (int(lx1), int(ly1)), mask)
    layer = Image.alpha_composite(layer, Image.composite(liq_full, Image.new("RGBA", (S, S), (0, 0, 0, 0)), jar_mask))

    d = ImageDraw.Draw(layer)

    # ---- coins inside ----
    for i, (cxx, cyy, rr) in enumerate([(0.435, 0.755, 0.058), (0.565, 0.755, 0.058), (0.5, 0.675, 0.062)]):
        d.ellipse(box(cxx - rr, cyy - rr * 0.62, cxx + rr, cyy + rr * 0.62), fill=GOLD_D)
        d.ellipse(box(cxx - rr, cyy - rr * 0.78, cxx + rr, cyy + rr * 0.46), fill=GOLD)
        d.ellipse(box(cxx - rr * 0.45, cyy - rr * 0.62, cxx + rr * 0.15, cyy - rr * 0.05),
                  fill=(255, 240, 195))

    # ---- glass highlight ----
    hl = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.rounded_rectangle(box(0.325, 0.37, 0.375, 0.62), radius=int(0.022 * S * scale),
                         fill=(255, 255, 255, 90))
    hl = hl.filter(ImageFilter.GaussianBlur(S * 0.008))
    layer = Image.alpha_composite(layer, hl)

    # ---- falling coin above jar ----
    cxx, cyy, rr = 0.5, 0.155, 0.062
    ImageDraw.Draw(layer).ellipse(box(cxx - rr, cyy - rr * 0.72, cxx + rr, cyy + rr * 0.72), fill=GOLD)
    ImageDraw.Draw(layer).ellipse(box(cxx - rr * 0.5, cyy - rr * 0.5, cxx + rr * 0.1, cyy + rr * 0.05),
                                 fill=(255, 246, 215))
    return layer


def make_icon(size, round_corners=False, bleed=1.0):
    img = bg(size)
    jar = jar_layer(size, scale=0.98 * bleed)
    img = Image.alpha_composite(img.convert("RGBA"), jar).convert("RGB")
    if round_corners:
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(img, (0, 0), mask)
        return out
    return img.convert("RGBA")


# --- legacy mipmaps (full-bleed square with rounded mask look) ---
dens = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for name, px in dens.items():
    folder = os.path.join(OUT, f"mipmap-{name}")
    os.makedirs(folder, exist_ok=True)
    sq = make_icon(px)
    sq.save(os.path.join(folder, "ic_launcher.png"))
    make_icon(px, round_corners=True).save(os.path.join(folder, "ic_launcher_round.png"))

# --- adaptive foreground (432px, art within safe zone ~66/108) ---
fg = Image.new("RGBA", (432, 432), (0, 0, 0, 0))
jar = jar_layer(432, scale=0.62)
fg = Image.alpha_composite(fg, jar)
fg.save(os.path.join(OUT, "drawable", "ic_launcher_foreground.png"))

# maskable round fg variant
print("icons done")
