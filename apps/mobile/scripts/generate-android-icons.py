"""
Generate SpaceCadet Android launcher icons from the brand LogoMark, with a
TRANSPARENT background (no white bg — per product ask).

Brand mark (apps/web/components/icons.tsx LogoMark, viewBox 36x36):
  - deep-forest rounded tile (#075C3B -> #05402A gradient)
  - lime square orbit, rotated -22deg (#C5F36B)
  - lime cadet dot (#C5F36B)
  - lime centre square (#C5F36B)

Android treats launcher icons differently from a plain logo image:
  - Legacy icons (pre-API 26 + some launchers): a full-bleed image. The
    forest tile fills the canvas; the corners outside the tile's rounded
    rect stay fully transparent.
  - Adaptive icons (API 26+): foreground layer (108x108dp, mark inside the
    central 66dp safe zone) over a background-colour layer. The launcher
    masks/crops into circles, squircle, etc. We ship:
      * ic_launcher_foreground (transparent bg, the mark centred w/ padding)
      * ic_launcher_background (solid forest — provided by a colour resource)
      * mipmap-anydpi-v26/ic_launcher.xml + ic_launcher_round.xml adaptive defs
  - Splash: the launch window background references @drawable/ic_launcher_background
    (a splashscreen_background colour layer). We draw the transparent mark
    centred on the splash background colour so launch shows the logo, not a
    blank screen.

Output (written into apps/mobile/android/app/src/main/res):
  mipmap-mdpi/ic_launcher.png (+ _round), hdpi, xhdpi, xxhdpi, xxxhdpi
  mipmap-*/ic_launcher_foreground.png
  drawable-*/splash_logo.png (centred on splash bg, per density)
  mipmap-anydpi-v26/ic_launcher.xml, ic_launcher_round.xml
  drawable/ic_launcher_background.xml is left untouched (splash colour layer).

Also writes master transparent assets to apps/mobile/assets/:
  icon.png (1024, transparent, tile full-bleed), adaptive-icon.png (1024
  transparent foreground), splash.png (1242x2436 transparent centred mark),
  logo.png (transparent standalone mark for reuse).

Run: python scripts/generate-android-icons.py   (from apps/mobile)
Deps: Pillow only.
"""
import math
import os
import sys

try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit("Pillow required: pip install pillow")

FOREST = (7, 92, 59, 255)        # #075C3B
FOREST_DEEP = (5, 64, 42, 255)   # #05402A
LIME = (197, 243, 107, 255)      # #C5F36B
SPLASH_BG = (248, 250, 247, 255) # #F8FAF7 (styles.xml splashscreen_background)

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.dirname(HERE)
RES = os.path.join(MOBILE, "android", "app", "src", "main", "res")
ASSETS = os.path.join(MOBILE, "assets")

# Brand geometry in a 36x36 viewBox (mirrors LogoMark exactly).
VB = 36.0


def _rot(x, y, cx, cy, deg):
    a = math.radians(deg)
    dx, dy = x - cx, y - cy
    return (cx + dx * math.cos(a) - dy * math.sin(a),
            cy + dx * math.sin(a) + dy * math.cos(a))


def draw_mark(size, tile=True, ss=4):
    """Render the LogoMark at `size` px with transparent background.

    Supersampled (ssx) for smooth edges. If tile=True the forest rounded
    tile fills the whole canvas (legacy icon); if False the mark floats on
    transparency (adaptive foreground / splash / standalone logo).
    """
    s = size * ss
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    k = s / VB

    def R(v):
        return v * k

    # --- forest tile with diagonal gradient (#075C3B -> #05402A) ---
    tile_img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile_img)
    td.rounded_rectangle([0, 0, s - 1, s - 1], radius=R(6), fill=FOREST)
    # diagonal gradient overlay (top-left light -> bottom-right deep)
    grad = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    steps = 64
    for i in range(steps):
        t = i / (steps - 1)
        c = tuple(int(FOREST[j] + (FOREST_DEEP[j] - FOREST[j]) * t) for j in range(3)) + (255,)
        x0 = -s + (2 * s) * t
        gd.polygon([(x0, 0), (x0 + s / steps + 2, 0), (x0 + s / steps + 2 - s, s), (x0 - s, s)], fill=c)
    # clip gradient to the rounded rect
    mask = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, s - 1, s - 1], radius=R(6), fill=255)
    tile_img = Image.composite(grad, tile_img, mask)
    img.alpha_composite(tile_img)

    # --- lime centre square (12.5,12.5,11x11, rx2) ---
    d.rounded_rectangle(
        [R(12.5), R(12.5), R(12.5 + 11), R(12.5 + 11)], radius=R(2), fill=LIME
    )

    # --- rotated lime orbit ring: rect x7 y15.5 w22 h5 rx1, stroke 1.6, -22deg ---
    # Draw as a rotated rounded-rect outline: sample the rect border path.
    x0, y0, x1, y1 = R(7), R(15.5), R(7 + 22), R(15.5 + 5)
    cx, cy = R(18), R(18)
    half = R(1.6) / 2.0
    # perimeter points of the rounded rect (approx with corners)
    pts = []
    corners = [(x1 - R(1), y0 + R(1), 0), (x1 - R(1), y1 - R(1), 90),
               (x0 + R(1), y1 - R(1), 180), (x0 + R(1), y0 + R(1), 270)]
    # Build outline polygon by walking edges + corner arcs.
    poly = []
    # top edge left->right
    poly.append((x0 + R(1), y0))
    poly.append((x1 - R(1), y0))
    # top-right corner arc
    for a in range(0, 91, 15):
        t = math.radians(a - 90)
        poly.append((x1 - R(1) + R(1) * math.cos(t), y0 + R(1) + R(1) * math.sin(t)))
    # right edge
    poly.append((x1, y1 - R(1)))
    # bottom-right corner
    for a in range(0, 91, 15):
        t = math.radians(a)
        poly.append((x1 - R(1) + R(1) * math.cos(t), y1 - R(1) + R(1) * math.sin(t)))
    # bottom edge
    poly.append((x0 + R(1), y1))
    # bottom-left corner
    for a in range(0, 91, 15):
        t = math.radians(a + 90)
        poly.append((x0 + R(1) + R(1) * math.cos(t), y1 - R(1) + R(1) * math.sin(t)))
    # left edge
    poly.append((x0, y0 + R(1)))
    # top-left corner
    for a in range(0, 91, 15):
        t = math.radians(a + 180)
        poly.append((x0 + R(1) + R(1) * math.cos(t), y0 + R(1) + R(1) * math.sin(t)))
    rotated = [_rot(px, py, cx, cy, -22) for (px, py) in poly]
    d.line(rotated + [rotated[0]], fill=LIME, width=max(1, int(R(1.6))), joint="curve")

    # --- cadet dot (cx 28.6, cy 12.8, r 1.8) ---
    d.ellipse([R(28.6 - 1.8), R(12.8 - 1.8), R(28.6 + 1.8), R(12.8 + 1.8)], fill=LIME)

    if not tile:
        # punch out everything outside the tile rounded rect
        keep = Image.new("L", (s, s), 0)
        kd = ImageDraw.Draw(keep)
        kd.rounded_rectangle([0, 0, s - 1, s - 1], radius=R(6), fill=255)
        transparent = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        img = Image.composite(img, transparent, keep)

    return img.resize((size, size), Image.LANCZOS)


def save_png(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG")
    print("  wrote", os.path.relpath(path, MOBILE))


def main():
    densities = {
        "mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192,
    }
    # Adaptive foreground canvas is 108dp; safe zone is central 66dp, so the
    # mark occupies 66/108 of the canvas. Legacy foreground files use the
    # same geometry.
    print("legacy icons (full-bleed tile, transparent corners):")
    for name, px in densities.items():
        img = draw_mark(px, tile=True)
        save_png(img, os.path.join(RES, f"mipmap-{name}", "ic_launcher.png"))
        save_png(img, os.path.join(RES, f"mipmap-{name}", "ic_launcher_round.png"))

    print("adaptive foregrounds (108dp canvas, transparent bg, tile centred in safe zone):")
    for name, px in densities.items():
        canvas = int(round(px * 108 / 48))
        mark_px = int(round(canvas * 66 / 108))
        fg = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
        mark = draw_mark(mark_px, tile=True)
        off = (canvas - mark_px) // 2
        fg.alpha_composite(mark, (off, off))
        save_png(fg, os.path.join(RES, f"mipmap-{name}", "ic_launcher_foreground.png"))

    print("splash logos (mark centred on splash bg, per density):")
    for name, px in densities.items():
        base = Image.new("RGBA", (px, px), SPLASH_BG)
        mark = draw_mark(int(round(px * 0.62)), tile=True)
        off = (px - mark.width) // 2
        base.alpha_composite(mark, (off, off))
        save_png(base, os.path.join(RES, f"drawable-{name}", "splash_logo.png"))

    print("adaptive icon definitions (anydpi-v26):")
    anydpi = os.path.join(RES, "mipmap-anydpi-v26")
    os.makedirs(anydpi, exist_ok=True)
    adaptive = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"""
    for fname in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(anydpi, fname), "w", encoding="utf-8") as fh:
            fh.write(adaptive)
        print("  wrote", os.path.relpath(os.path.join(anydpi, fname), MOBILE))

    print("master assets (transparent):")
    save_png(draw_mark(1024, tile=True), os.path.join(ASSETS, "icon.png"))
    # adaptive-icon master: mark in central 66% of a transparent 1024 canvas
    fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    mark = draw_mark(int(1024 * 66 / 108), tile=True)
    off = (1024 - mark.width) // 2
    fg.alpha_composite(mark, (off, off))
    save_png(fg, os.path.join(ASSETS, "adaptive-icon.png"))
    save_png(draw_mark(1024, tile=False), os.path.join(ASSETS, "logo.png"))
    # splash master: portrait canvas, splash bg, mark centred at 40% width
    splash = Image.new("RGBA", (1242, 2436), SPLASH_BG)
    mark = draw_mark(int(1242 * 0.40), tile=True)
    splash.alpha_composite(mark, ((1242 - mark.width) // 2, (2436 - mark.height) // 2))
    save_png(splash, os.path.join(ASSETS, "splash.png"))

    print("done.")


if __name__ == "__main__":
    main()
