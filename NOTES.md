# Notes

## Phase 0 smoke test (tiny 2-layer conv model, 256x256, average of 10 runs)
- webgpu: 30.9 ms
- wasm: 5.4 ms
- Machine: <your laptop and GPU>, Chrome <version>
- Phone result: <what the live site showed on your phone>


## Phase 1: data (done)
- Training data: Kaggle Berkeley Monet dataset, 1,193 JPGs, all 256x256 RGB, no exact duplicates. The Kaggle license is listed as unknown, so the data stays gitignored (ml/data) and is not redistributed.
- Splits (seed 42, by file): train 1073 / val 60 / test 60. File lists are in ml/splits/*.txt.
- Extra clean-license paintings: 33 Monet paintings from the Art Institute of Chicago (ml/data/raw/aic), kept for demo images and a held-out test set. The Met API gave no downloadable Monets.
- Blob function: ml/scripts/blobify.py. random_blobify() draws grid in {20, 24, 32, 40}, 6-12 colors, blur 2.5-4.5, saturation 1.3-1.7.
- Museum APIs: the Met v1 search was retired on 2026-10-01 (use v1.1). The Art Institute API needs an AIC-User-Agent header, read from the AIC_CONTACT environment variable.


## Phase 2: baseline model (done for now)
- Model: ml/scripts/model.py, a small U-Net with 1.78M parameters and a tanh output. It uses only plain convolutions, nearest-neighbor upsampling, batch norm and LeakyReLU so it exports cleanly to ONNX/WebGPU.
- Speed on a GTX 1650 (4 GB): about 12 s/epoch for the L1-only run (batch 16, 0.8 GB), about 78 s/epoch with the GAN losses (batch 8, 1.9 GB).
- L1-only baseline (train.py, 100 epochs): val L1 about 0.146-0.150. Clean but smooth: it tidies the blobs and adds no texture. Use best.pt, not last.pt.
- GAN (train_gan.py: adversarial + VGG perceptual + L1 x50). With an instance-norm discriminator, D won outright (D loss about 0.002, adv 1.0) and the output was grainy. With a spectral-norm discriminator and lr_d 1e-4 (run gan20b, 20 epochs): stable (D about 0.04, adv about 0.9), adds a fine canvas-like texture and some invented detail such as clouds, but no real brushstrokes. Val L1 about 0.152-0.157.
- Decision: ship the 1.78M U-Net with the gan20b weights first, and return to quality later.


## Phase 3: real model in the browser
- Export: ml/scripts/export_onnx.py, opset 18, one 6.8 MB file (web/public/monet.onnx). Largest difference from PyTorch on a random input: 2.7e-06.
- Test on hand-style sketches (flat strokes, hard edges, white paper): the model alone is not enough. gan20b mostly blurs the sketch, adds dark halos around strokes and shifts colours, e.g. a yellow sun turns brown. It learned to tidy blobs, not to paint.
- Fix: prepare.ts makes the sketch look like a training blob, and strokes.ts paints the result as layered brushstrokes. The brushwork is hand-written code, not learned.
- Rendering runs in a worker. Quick 384 px drafts are shown mid-stroke, and the full 768 px picture when the brush lifts.
- Speed in headless Chromium, 2 CPU cores, no GPU, WebAssembly: model 100-175 ms, brushwork about 185 ms (draft) and 700-930 ms (full). Not measured on a real laptop, a phone or WebGPU yet.
- The Phase 0 tiny model and smoke test were removed. The status line under the canvas now shows timings for the real model.
- Feedback after first use: a drawn flower came out as a blur. Causes: the sketch was softened before painting, and the finest strokes were wider than a petal detail. Fix: the sketch canvas is now 512 px, shapes and edges come straight from the sketch, the model only shifts colour and light smoothly, and small shapes get two extra layers of fine strokes with simple light and shade.
- That fix makes full paintings slower: brushwork 890-1570 ms and drafts about 500 ms on the same test machine (timings vary a lot between runs there).
- Limit: the site paints what was drawn. It does not turn a scribble into a detailed flower. That would need a much larger generative model.

## Phase 4: evaluation (in progress)
Learned part: the U-Net (colour and light). Coded part: the brushwork.

| Measure | Sketch blobs, untouched | Model only | Brushwork only | Both (the site) |
| --- | --- | --- | --- | --- |
| KID, 60 test images, lower is better | 0.149 ± 0.009 | 0.179 ± 0.012 | 0.187 ± 0.010 | 0.194 ± 0.010 |
| KID before strokes were softened | same | same | 0.227 ± 0.012 | 0.231 ± 0.013 |
| Blind-test votes | not used | waiting | waiting | waiting |
| Laptop time per full painting (WebGPU, before the speedup below) | | 54 ms | 1263 ms | 54 + 1263 ms |
| Laptop time per full painting (WebGPU, after both speedups; total 429 ms with sketch preparation) | | 67 ms | 348 ms | 67 + 348 ms |
| Phone time per full painting | | waiting | waiting | waiting |

- KID (ml/scripts/kid.py) compares paintings made from blobbed test paintings with the originals, at 256 px. 100 subsets of 30.
- This is a bad result. By KID, neither the model nor the brushwork brings the picture closer to real Monets than the blurred input. The input is made from the same paintings, which favours it, and 60 images is very few. But the order should not be explained away.
- The model makes little visible difference once brushwork is on. The blind test decides whether it earns its 6.8 MB.
- The first run showed strokes of equal strength everywhere, like mosaic. Skies and other calm areas now get softer strokes. That change was made after looking at these 60 images, so the lower second score is slightly optimistic.
- Fixed on the way: strokes could miss a spot and leave bare beige patches. There is now an underpainting.
- Also fixed: a rounding error in the flow field could paint a stray black stroke. The KID row above was measured after this fix.
- Blind test: /test.html. Sketch collector: /test.html?collect. Count votes with ml/scripts/votes.py.

### Collecting 20 sketches
1. Send people the link /test.html?collect. They draw for about two minutes, press Save sketch, and send you the file.
2. Aim for 20 sketches from at least 5 people, with no example to copy.
3. Put the PNG files in web/public/sketches and list their names in index.json there, for example ["a.png", "b.png"].
4. Send people /test.html. With 20 sketches it is 60 pairs. Until then it uses the three built-in examples, 9 pairs.
5. Put the votes files in one folder and run: python scripts/votes.py that-folder

## Phase 5: better model (prepared, not trained)
- Only train this if the Phase 4 blind test shows that "both" does not beat "brushwork only".
- ml/scripts/sketchify.py makes inputs like real sketches: flat colours, hard edges, round strokes, white paper. Preview: python scripts/sketchify.py
- Checked on a CPU with the 60 test images: loading is repeatable and the loss falls over a few steps from gan20b. No full training run has been done.
- Command, from ml/ with the venv active. Same network and batch size as gan20b, which used 1.9 GB:

  python scripts/train_gan.py --name sketch20 --sketch 0.7 --init runs/gan20b/last.pt --epochs 20

- gan20b took about 78 s per epoch, so 20 epochs was about 26 minutes. Sketch inputs are slower to make, so expect longer.
- Then: python scripts/export_onnx.py --ckpt runs/sketch20/last.pt
- This model is trained on raw sketches, so worker.ts should pass it the sketch itself, not the softened version from prepare.ts.

## Phase 6: Monet cursor
- Chrome extension, Manifest V3, in extension/. Reuses paintStrokes() on a transparent patch around each mark. Brushwork only. Permissions: activeTab and scripting.
- Adding this did not change the website's paintings: two examples were compared pixel by pixel before and after.
- Tested in Chromium on a page with a strict content security policy and styles meant to break the overlay: paint, save, turn off, use the page, turn on again, clear.
- Stress test: 180 random marks. It first found stray black strokes, caused by a rounding error in the flow field that also affected the website. After the fix, 0 opaque black pixels.
- Not tested: a real click on the toolbar icon with only the two real permissions. The test sent that click from code and used an extra localhost permission. Also not tested: high-density screens, touch.

## Faster brushwork
- First laptop timing (Windows, WebGPU): model 54 ms, brushwork 1263 ms. Over the 0.5 s goal.
- Cause: about 69,000 thin lines drawn one by one through the browser's canvas.
- Fix: each dab is now painted straight into the pixels in one pass, from the top layer down, skipping pixels that are already covered.
- Same test, 2-core machine without a GPU: about 770-870 ms before, about 260-300 ms after. Paintings look the same by eye.
- Laptop after that fix (WebGPU): model 63 ms, brushwork 667 ms, so 0.73 s together. Still over the 0.5 s goal.
- Second fix (code, not the model): strokes are planned once, then up to four helper threads paint one horizontal band each. If a helper fails, one thread paints as before.
- Same three examples on the 2-core machine: pixels identical to the previous version; brushwork about 340-420 ms before, about 250-375 ms after (the model cannot load there). Only 2 helpers there.
- The "brushwork" time never included preparing the sketch. The status line now also shows a "total" that does.
- Laptop after the second fix (WebGPU): model 67 ms, brushwork 348 ms, total 429 ms. Under the 0.5 s goal. One reading from the status line, asked for on the Poppy field example.
- To do: time the phone.

## Features added after launch
- Code, not learned: paint mixing (light is multiplied, so blue and yellow lean green), fill, shapes, export shapes, the browser gallery.
- "AI colour: off" renders with the brushwork only, the same as the blind test's brushwork-only picture.
- A photo opened on the paper goes through the same path as a sketch. It was tried on one made-up picture of flat shapes, not yet on real photos.
- The 9:16, 16:9 and other "fill" exports enlarge the 768 px painting, so they are softer than the mat versions.
- Checked in Chromium with WebAssembly. Not checked: WebGPU, Safari, Firefox, a real phone.
