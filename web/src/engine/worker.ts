// Runs the model and the brushwork off the main thread, so drawing stays smooth.
import { MonetModel } from './model';
import { prepareSketch } from './prepare';
import { paintStrokes } from './strokes';

const post = (message: unknown, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(message, transfer);

const context = (size: number) => new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!;
const full = context(768);
const quick = context(384);
let model: MonetModel | null = null;

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      model = await MonetModel.load(msg.modelUrl);
      post({ type: 'ready', backend: model.backend });
    } catch (err) {
      // Still usable: the strokes are painted straight from the sketch colours.
      post({ type: 'ready', backend: null, error: String(err) });
    }
    return;
  }
  try {
    const sketch = prepareSketch(msg.image as ImageData);
    if (!sketch) {
      post({ type: 'rendered', image: null });
      return;
    }
    const t0 = performance.now();
    const colours = model ? await model.run(sketch) : sketch;
    const t1 = performance.now();
    // Keep the picked colours recognisable: the model shifts them, sometimes a lot.
    const guide = sketch.map((v, i) => v * 0.45 + colours[i] * 0.55);
    const ctx = msg.draft ? quick : full;
    paintStrokes(ctx, guide, msg.image.width, msg.draft);
    const t2 = performance.now();
    const image = ctx.canvas.transferToImageBitmap();
    post({ type: 'rendered', image, modelMs: t1 - t0, strokeMs: t2 - t1 }, [image]);
  } catch (err) {
    post({ type: 'failed', error: String(err) });
  }
};
