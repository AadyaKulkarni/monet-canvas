# Monet Canvas

**Try it:** https://monet-canvas.aadyakulkarni.workers.dev

A real-time, in-browser painting tool that turns rough color sketches into Monet-style paintings. The model runs entirely on your device, so there's no server and nothing is uploaded.

![A water garden being sketched on the left, and turning into a painting on the right](docs/demo.gif)

![The studio: tools on the left, two framed canvases, and paints along a wooden tray](docs/studio.png)

## What you can do

- Draw with a brush, lines, boxes and ovals, fill areas, and pick colours from your sketch.
- Use 24 paints, or combine them in the mixing well and keep your own mixes.
- Open a photo or picture and have it painted.
- Keep paintings in "My paintings", stored in your browser, and edit them later. There are no accounts.
- Save as a square, 4:5, 9:16, 16:9 or 3:2 picture, on a mat or filling the frame.
- Switch the colour model off to see the brushwork alone.

**Status:** the canvas and the browser extension both work. The human blind test is still to come. See [PLAN.md](PLAN.md).

## Monet Cursor

A Chrome extension that lets you paint over any web page. [How to load it](extension/README.md) · [How it compares with the canvas](docs/cursor-vs-canvas.md)

![Water lilies painted over an article](docs/monet-cursor.png)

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
  - `src/test/`: blind test and sketch collector
- `extension/`: the Monet Cursor for Chrome

## Tech

PyTorch · ONNX · onnxruntime-web (WebGPU) · TypeScript · Vite

## Results so far

KID on 60 test paintings, lower is better: untouched blurred input 0.149, model only 0.179, brushwork only 0.187, both 0.194. By this measure the project does not yet beat its own input, and the network adds little once the brushwork is on. The blind test with people is the next check. Details and caveats are in [NOTES.md](NOTES.md).

## Roadmap

- [x] Live site with a drawing canvas
- [x] Monet dataset and train/val/test splits
- [x] Baseline model trained
- [x] In-browser inference with the trained model
- [x] Visible brushwork
- [ ] Evaluation (FID/KID, blind test, latency across devices)
- [ ] Model retrained on sketch-like inputs
- [x] Browser extension (not yet in the Chrome Web Store)

## Data

The model is trained on the Berkeley Monet dataset from Kaggle (1,193 images). Kaggle lists its licence as unknown, so the images are not included in this repository. A further 33 public-domain Monet paintings from the Art Institute of Chicago are kept aside for demos and testing.
