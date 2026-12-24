// Shares the painting of the strokes between several processor cores.
import { paintStrokes, planStrokes } from './strokes';

type Ctx = OffscreenCanvasRenderingContext2D;

let helpers: Worker[] | null = null;

/** Up to four helpers, or none where the browser has one core or cannot start them. */
function start(): Worker[] {
  if (helpers) return helpers;
  const count = Math.min(4, navigator.hardwareConcurrency || 1);
  try {
    helpers = count < 2 || typeof Worker === 'undefined' ? [] :
      Array.from({ length: count }, () => new Worker(new URL('./band.ts', import.meta.url), { type: 'module' }));
  } catch {
    helpers = [];
  }
  return helpers;
}

/** The same painting as `paintStrokes`, finished sooner. */
export async function paintInParallel(ctx: Ctx, guide: Float32Array, n: number, draft: boolean): Promise<void> {
  const bands = start();
  if (!bands.length) return paintStrokes(ctx, guide, n, draft);
  const { image, strokes, scale } = planStrokes(ctx, guide, n, draft);
  const width = image.width;
  try {
    const painted = await Promise.all(bands.map((helper, i) => {
      const from = Math.round((i * width) / bands.length);
      const to = Math.round(((i + 1) * width) / bands.length);
      const first = Math.max(0, from - 1); // one extra row above, for the lighting
      const pixels = image.data.slice(first * width * 4, to * width * 4);
      return new Promise<{ pixels: Uint8ClampedArray<ArrayBuffer>; first: number; from: number }>((resolve, reject) => {
        helper.onmessage = (e) => resolve({ pixels: e.data, first, from });
        helper.onerror = () => reject(new Error('A painting helper failed'));
        helper.postMessage({ strokes, pixels, width, first, scale }, [pixels.buffer]);
      });
    }));
    for (const { pixels, first, from } of painted) {
      const rows = pixels.length / 4 / width;
      ctx.putImageData(new ImageData(pixels, width, rows), 0, first, 0, from - first, width, rows - (from - first));
    }
  } catch {
    helpers!.forEach((h) => h.terminate());
    helpers = []; // paint on one core from now on
    paintStrokes(ctx, guide, n, draft);
  }
}
