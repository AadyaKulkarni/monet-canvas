// Runs the model and the brushwork off the main thread, so drawing stays smooth.
import { MonetModel } from './model';
import { half, makeGuide, prepareSketch } from './prepare';
import { paintInParallel } from './parallel';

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
    const started = performance.now();
    const sketch = prepareSketch(half(msg.image as ImageData));
    if (!sketch) {
      post({ type: 'rendered', image: null });
      return;
    }
    const t0 = performance.now();
    const colours = model && msg.mode !== 'brushwork' ? await model.run(sketch) : sketch;
    const t1 = performance.now();
    const ctx = msg.draft ? quick : full;
    if (msg.mode === 'model') showPlain(ctx, colours, msg.image.width / 2);
    else await paintInParallel(ctx, makeGuide(msg.image, sketch, colours), msg.image.width, msg.draft);
    const t2 = performance.now();
    const image = ctx.canvas.transferToImageBitmap();
    post({ type: 'rendered', image, modelMs: t1 - t0, strokeMs: t2 - t1, totalMs: performance.now() - started }, [image]);
  } catch (err) {
    post({ type: 'failed', error: String(err) });
  }
};

/** The model's own output with no brushwork, enlarged to the size of the painting. */
function showPlain(ctx: OffscreenCanvasRenderingContext2D, rgb: Float32Array, n: number): void {
  const image = new ImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] = rgb[i * 3 + k];
    image.data[i * 4 + 3] = 255;
  }
  const small = new OffscreenCanvas(n, n);
  small.getContext('2d')!.putImageData(image, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(small, 0, 0, ctx.canvas.width, ctx.canvas.height);
}
