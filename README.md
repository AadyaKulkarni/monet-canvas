# Monet Canvas

**Try it:** https://monet-canvas.aadyakulkarni.workers.dev

A real-time, in-browser painting tool that turns rough color sketches into Monet-style paintings. The model runs entirely on your device, so there's no server and nothing is uploaded.

![Flowers being sketched on the left, and turning into a painting on the right](docs/demo.gif)

**Status:** working end to end in the browser. Next: evaluation and a better model. See [PLAN.md](PLAN.md).

## How it works

1. You paint rough shapes and colours on the canvas.
2. Bare paper is filled from nearby colours and the sketch is softened, so it resembles the model's training inputs.
3. A small neural network (1.78M-parameter U-Net, trained on Monet paintings) suggests painting colours and light. It runs in your browser with WebGPU, or WebAssembly where WebGPU is missing.
4. A brushstroke engine paints the result in layered strokes that follow your shapes, with extra fine strokes on small ones such as petals and stems. This step is hand-written code, not the neural network.

## Run it

```
cd web
npm install
npm run dev
```

To export a newly trained model to the site, run this from `ml/` with the venv active:

```
pip install onnx onnxruntime onnxscript
python scripts/export_onnx.py --ckpt runs/gan20b/last.pt
```

## Project structure

- `ml/`: Python code for data collection, training, evaluation, and ONNX export
- `web/`: the website (Vite + TypeScript)
  - `src/engine/`: model loading, inference, and rendering (no UI code)
  - `src/ui/`: canvas, toolbar, and pages

## Tech

PyTorch · ONNX · onnxruntime-web (WebGPU) · TypeScript · Vite

## Roadmap

- [x] Live site with a drawing canvas
- [x] Monet dataset and train/val/test splits
- [x] Baseline model trained
- [x] In-browser inference with the trained model
- [x] Visible brushwork
- [ ] Evaluation (FID/KID, blind test, latency across devices)
- [ ] Model retrained on sketch-like inputs
- [ ] Browser extension

## Data

The model is trained on the Berkeley Monet dataset from Kaggle (1,193 images). Kaggle lists its licence as unknown, so the images are not included in this repository. A further 33 public-domain Monet paintings from the Art Institute of Chicago are kept aside for demos and testing.
