// Paints one horizontal band of the picture. Several of these run side by side.
import { paintRows } from './strokes';

self.onmessage = (e: MessageEvent) => {
  const { strokes, pixels, width, first, scale } = e.data;
  paintRows(strokes, pixels, width, first, scale);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(pixels, [pixels.buffer]);
};
