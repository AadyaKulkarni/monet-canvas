"""KID between paintings made by the site and the 60 real test paintings (lower is better).

    pip install torch-fidelity playwright
    playwright install chromium
    python scripts/kid.py

Each test painting is turned into blobs (blobify.py, fixed seeds), the site paints them in a
real browser, and the results are compared with the real paintings. The blobs come from the
same paintings, so this measures how much each step adds. It does not test hand-drawn sketches.
"""
import argparse
import base64
import io
import json
import random
from pathlib import Path

import torch
import torch_fidelity
from PIL import Image
from playwright.sync_api import sync_playwright

from blobify import random_blobify

ML = Path(__file__).resolve().parents[1]
MODES = ("model", "brushwork", "both")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--url", default="https://monet-canvas.aadyakulkarni.workers.dev")
    p.add_argument("--data", type=Path, default=ML, help="folder that split paths are relative to")
    p.add_argument("--out", type=Path, default=ML / "runs" / "kid")
    p.add_argument("--ort", type=Path, help="serve onnxruntime-web from this folder instead of the CDN")
    a = p.parse_args()

    for name in ("real", "input", *MODES):
        (a.out / name).mkdir(parents=True, exist_ok=True)
    files = [f for f in (ML / "splits" / "test.txt").read_text(encoding="utf-8").splitlines() if f.strip()]

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        if a.ort:
            def local(route):
                f = a.ort / route.request.url.split("/")[-1].split("?")[0]
                kind = "application/wasm" if f.suffix == ".wasm" else "text/javascript"
                route.fulfill(path=f, content_type=kind, headers={"access-control-allow-origin": "*"})
            page.context.route("**/cdn.jsdelivr.net/**", local)
        page.goto(a.url.rstrip("/") + "/test.html?kid")
        for i, f in enumerate(files):
            real = Image.open(a.data / f).convert("RGB")
            blob = random_blobify(real, random.Random(1000 + i))
            real.save(a.out / "real" / f"{i:02d}.png")
            blob.save(a.out / "input" / f"{i:02d}.png")
            buf = io.BytesIO()
            blob.save(buf, "PNG")
            url = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
            for mode in MODES:
                png = page.evaluate("([u, m]) => window.paintVariant(u, m)", [url, mode])
                im = Image.open(io.BytesIO(base64.b64decode(png.split(",")[1]))).convert("RGB")
                im.resize((256, 256), Image.LANCZOS).save(a.out / mode / f"{i:02d}.png")
            print("painted %d of %d" % (i + 1, len(files)), flush=True)
        browser.close()

    results = {}
    for name in ("input", *MODES):
        m = torch_fidelity.calculate_metrics(
            input1=str(a.out / name), input2=str(a.out / "real"), kid=True,
            kid_subsets=100, kid_subset_size=30, cuda=torch.cuda.is_available(), verbose=False)
        results[name] = {"kid": m["kernel_inception_distance_mean"], "std": m["kernel_inception_distance_std"]}
        print("%-10s KID %.4f +/- %.4f" % (name, results[name]["kid"], results[name]["std"]))
    (a.out / "kid.json").write_text(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
