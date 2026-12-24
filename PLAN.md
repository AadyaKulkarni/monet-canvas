# Plan

## Aim

Anyone can open a web page, paint rough shapes, and watch them become a painting that feels like Monet. It runs on their own device and nothing is uploaded. Later, the same brush works on top of any website (the "Monet cursor").

It is done when:

1. The painting has visible brushwork, broken colour and soft light, and still looks like what was drawn.
2. It keeps up while drawing on an ordinary laptop, and is usable on a phone.
3. It is public, and its claims are backed by measurements.
4. The browser extension works, and has been compared with the canvas.

## Where it stands

| Part | State |
| --- | --- |
| 0. Site, deploy, CI | Done |
| 1. Data | Done. Training set licence is unknown |
| 2. First model | Done, but weak: it adds texture, not brushstrokes |
| 3. Model and brushwork in the browser | Live. Needs timings from real devices |
| 4. Evaluation | KID measured, blind-test page built. Needs people's sketches and votes |
| 5. Better model | Training code ready. Waiting for the blind test, then a GPU run |
| 6. Monet cursor extension | Built and tested in Chromium. Needs trying in everyday Chrome |

## Added after launch (asked for on 25 December 2026)

- [x] Studio redesign, with the same layout in dark (default) and light.
- [x] Paint mixing, line, box, oval, fill, colour picker, redo, opening a picture.
- [x] Export in several shapes.
- [x] "My paintings", kept in the browser. Accounts were left out: they need a server holding other people's data.
- [x] A switch that turns the colour model off, and a note saying how the site paints.
- [x] Link preview picture and new README pictures.

## What is left, in order

### 3. Finish and launch
- [x] Merge the Phase 3 pull request, which deploys the site.
- [ ] Try it on your laptop with WebGPU and on a phone. Record the timings from the status line in NOTES.md.
- [x] If the full picture takes over 0.5 s on your laptop, speed up strokes.ts.
- [x] Add the live link to the README.

Done when: a friend can open the link on their phone and make a painting without help.

### 4. Evaluation
- [ ] Collect about 20 real sketches from different people.
- [ ] Blind test (page built, waiting for sketches and votes): show pairs (model only, brushwork only, both) and ask which looks more like Monet. The brushwork-only version shows whether the model earns its 6.8 MB.
- [x] KID on the 60 test images. Prefer it to FID, which is unreliable on so few images.
- [ ] Table of model and brushwork times by device.

Done when: NOTES.md has one table of results, good or bad.

### 5. Better model (only if the blind test says it is needed)
- [ ] Train on sketch-like inputs (code ready, see NOTES.md): flat regions, hard edges, round strokes and patches of white paper, as well as the current blobs. This targets the failure found in Phase 3.
- [ ] Add the Art Institute paintings, and other clearly licensed ones, to reduce reliance on the unknown-licence set.
- [ ] Compare with gan20b on the same 20 sketches. Ship it only if people prefer it.

### 6. Monet cursor extension
- [x] Chrome extension that lays a transparent canvas over the current page and reuses src/engine.
- [x] Start with brushwork only. Add the model if speed allows.
- [x] Write up cursor versus canvas: speed, ease of use, which one people prefer.

## Risks

- **Training data licence is unknown.** Fine to be open about in a student project. Settle it before any commercial use.
- **The brushwork is code, not learned.** Say so when presenting the project. "A U-Net for colour plus a procedural stroke engine" is accurate.
- **The ONNX runtime loads from jsDelivr**, so the first visit needs that CDN. Drawings are never sent to it.

## Not now

Accounts, galleries, other painters, and larger canvases. None of them is needed for the aim.
