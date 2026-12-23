"""Turn a painting into something like a hand-drawn sketch from the website.

Flat regions, hard edges, round strokes and patches of white paper. blobify.py makes soft
blobs instead, and a model trained only on those blurs real sketches.
"""
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ML = Path(__file__).resolve().parents[1]


def sketchify(img, rng=random):
    img = img.convert("RGB")
    W, H = img.size
    k = 2  # draw at double size, then shrink, for smooth edges
    colors = rng.randint(5, 12)

    # A few flat colours, a little stronger than in the painting, as people pick them.
    flat = img.filter(ImageFilter.GaussianBlur(rng.uniform(3, 6)))
    flat = flat.quantize(colors=colors, method=Image.Quantize.MEDIANCUT).convert("RGB")
    flat = ImageEnhance.Color(flat).enhance(rng.uniform(1.1, 1.6))
    pix = flat.load()

    out = Image.new("RGB", (W * k, H * k), "white")
    draw = ImageDraw.Draw(out)

    def stroke(size, length):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        color = pix[min(W - 1, int(x)), min(H - 1, int(y))]
        path = [(x, y)]
        for way in (-1, 1):  # drag sideways until the colour changes, as a person would
            px, py, slope = x, y, rng.uniform(-0.25, 0.25)
            while abs(px - x) < length:
                px, py = px + way * 4, py + way * 4 * slope
                if not (0 <= px < W and 0 <= py < H) or pix[int(px), int(py)] != color:
                    break
                path.insert(0, (px, py)) if way < 0 else path.append((px, py))
        pts = [(a * k, b * k) for a, b in path]
        r = size * k / 2
        if len(pts) > 1:
            draw.line(pts, fill=color, width=int(size * k), joint="curve")
        for a, b in (pts[0], pts[-1]):
            draw.ellipse([a - r, b - r, a + r, b + r], fill=color)

    # Big strokes first, then smaller ones. Fewer strokes leave more white paper.
    cover = rng.uniform(0.5, 1.6)
    for size, length, count in ((44, 120, 40), (24, 70, 90), (11, 30, 130)):
        for _ in range(int(count * cover)):
            stroke(size * rng.uniform(0.7, 1.3), length)
    return out.resize((W, H), Image.LANCZOS)


if __name__ == "__main__":
    import sys

    files = sys.argv[1:] or [ML / f for f in (ML / "splits" / "val.txt").read_text().split()[:8]]
    T = 192
    sheet = Image.new("RGB", (len(files) * T, 4 * T), "white")
    rng = random.Random(7)
    for c, f in enumerate(files):
        im = Image.open(f).convert("RGB")
        for r, pic in enumerate([im] + [sketchify(im, rng) for _ in range(3)]):
            sheet.paste(pic.resize((T, T)), (c * T, r * T))
    out = ML / "data" / "sketch_preview.jpg"
    out.parent.mkdir(exist_ok=True)
    sheet.save(out, quality=90)
    print("saved:", out)
