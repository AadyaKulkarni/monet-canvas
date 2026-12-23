"""Export a trained U-Net checkpoint to ONNX for the website.

    python scripts/export_onnx.py --ckpt runs/gan20b/last.pt

Needs: pip install onnx onnxruntime onnxscript
"""
import argparse
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch

from model import UNet

ML = Path(__file__).resolve().parents[1]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--ckpt", type=Path, default=ML / "runs" / "gan20b" / "last.pt")
    p.add_argument("--out", type=Path, default=ML.parent / "web" / "public" / "monet.onnx")
    a = p.parse_args()

    net = UNet()
    net.load_state_dict(torch.load(a.ckpt, map_location="cpu", weights_only=True))
    net.eval()  # batch norm must use its running statistics

    x = torch.rand(1, 3, 256, 256) * 2 - 1
    a.out.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(net, (x,), str(a.out), input_names=["x"], output_names=["y"],
                      opset_version=18, dynamo=True, external_data=False)
    onnx.checker.check_model(onnx.load(a.out))

    # The exported file must give the same picture as PyTorch.
    sess = ort.InferenceSession(str(a.out), providers=["CPUExecutionProvider"])
    with torch.no_grad():
        want = net(x).numpy()
    diff = float(np.abs(sess.run(["y"], {"x": x.numpy()})[0] - want).max())
    print("saved %s (%.1f MB), max difference from PyTorch %.2e"
          % (a.out, a.out.stat().st_size / 2**20, diff))
    if diff > 1e-3:
        raise SystemExit("ONNX output does not match PyTorch")


if __name__ == "__main__":
    main()
