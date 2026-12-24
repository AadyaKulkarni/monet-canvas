// Turns a hand-drawn sketch into the kind of input the model was trained on:
// soft colour blobs that cover the whole picture. (See ml/scripts/blobify.py.)

const GRID = 32;
const CREAM = [236, 228, 208];

/** RGB floats (0..255) at the size of `src`, or null if nothing is painted yet. */
export function prepareSketch(src: ImageData): Float32Array | null {
  const { width: W, height: H, data } = src;
  const cell = W / GRID;

  // 1. Average the painted pixels in each grid cell. Pure white is bare paper.
  let level = { n: GRID, rgb: new Float32Array(GRID * GRID * 3), a: new Float32Array(GRID * GRID) };
  let painted = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (isPaper(data, i)) continue;
      const c = Math.floor(y / cell) * GRID + Math.floor(x / cell);
      for (let k = 0; k < 3; k++) level.rgb[c * 3 + k] += data[i + k];
      level.a[c]++;
      painted++;
    }
  }
  if (painted === 0) return null;
  for (let c = 0; c < GRID * GRID; c++) {
    if (level.a[c] > 0) for (let k = 0; k < 3; k++) level.rgb[c * 3 + k] /= level.a[c];
    level.a[c] /= cell * cell;
  }

  // 2. Fill bare paper from nearby colours: shrink repeatedly, then fill holes going back up.
  const pyramid = [level];
  while (level.n > 1) {
    const n = level.n / 2;
    const next = { n, rgb: new Float32Array(n * n * 3), a: new Float32Array(n * n) };
    for (let y = 0; y < level.n; y++) {
      for (let x = 0; x < level.n; x++) {
        const c = y * level.n + x;
        const d = (y >> 1) * n + (x >> 1);
        next.a[d] += level.a[c];
        for (let k = 0; k < 3; k++) next.rgb[d * 3 + k] += level.rgb[c * 3 + k] * level.a[c];
      }
    }
    for (let d = 0; d < n * n; d++) {
      if (next.a[d] > 0) for (let k = 0; k < 3; k++) next.rgb[d * 3 + k] /= next.a[d];
      next.a[d] = Math.min(1, next.a[d]);
    }
    pyramid.push(next);
    level = next;
  }
  for (let l = pyramid.length - 2; l >= 0; l--) {
    const fine = pyramid[l];
    const up = resize(pyramid[l + 1].rgb, pyramid[l + 1].n, fine.n);
    for (let c = 0; c < fine.n * fine.n; c++) {
      const a = fine.a[c];
      for (let k = 0; k < 3; k++) {
        // Filled-in areas lean towards a warm ground, like primed canvas.
        const fill = l === 0 ? up[c * 3 + k] * 0.5 + CREAM[k] * 0.5 : up[c * 3 + k];
        fine.rgb[c * 3 + k] = fine.rgb[c * 3 + k] * a + fill * (1 - a);
      }
    }
  }

  // 3. Back to full size, with some of the original edges so shapes stay readable.
  const out = resize(pyramid[0].rgb, GRID, W);
  for (let p = 0; p < W * H; p++) {
    const i = p * 4;
    if (isPaper(data, i)) continue;
    for (let k = 0; k < 3; k++) out[p * 3 + k] = out[p * 3 + k] * 0.4 + data[i + k] * 0.6;
  }
  return blur(out, W, H, 2);
}

/** Halve an image, for the model. Any bare paper in a pixel is left out of its average. */
export function half(src: ImageData): ImageData {
  const n = src.width / 2;
  const out = new ImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const sum = [0, 0, 0];
      let count = 0;
      for (let q = 0; q < 4; q++) {
        const i = ((y * 2 + (q >> 1)) * src.width + x * 2 + (q & 1)) * 4;
        if (isPaper(src.data, i)) continue;
        for (let k = 0; k < 3; k++) sum[k] += src.data[i + k];
        count++;
      }
      const o = (y * n + x) * 4;
      for (let k = 0; k < 3; k++) out.data[o + k] = count ? sum[k] / count : 255;
      out.data[o + 3] = 255;
    }
  }
  return out;
}

/**
 * The colours to paint, at full sketch size. Shapes and edges come straight from
 * the sketch. The model only shifts colour and light, smoothly, so it cannot blur them.
 */
export function makeGuide(sketch: ImageData, prepared: Float32Array, colours: Float32Array): Float32Array {
  const n = sketch.width;
  const m = n / 2;
  const shift = resize(blur(colours.map((v, i) => v - prepared[i]), m, m, 4), m, n);
  const ground = resize(prepared, m, n);
  const out = new Float32Array(n * n * 3);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const p = y * n + x;
      const paper = isPaper(sketch.data, p * 4);
      const from = paper ? 0 : solid(sketch, x, y);
      for (let k = 0; k < 3; k++) {
        out[p * 3 + k] = (paper ? ground[p * 3 + k] : sketch.data[from + k]) + shift[p * 3 + k] * 0.55;
      }
    }
  }
  return out;
}

/** Stroke edges fade into white paper, which would leave pale specks. Use the solid colour next to them. */
function solid(src: ImageData, x: number, y: number): number {
  const n = src.width;
  const d = src.data;
  const at = (dx: number, dy: number) =>
    (Math.min(n - 1, Math.max(0, y + dy)) * n + Math.min(n - 1, Math.max(0, x + dx))) * 4;
  let best = at(0, 0);
  let nearPaper = false;
  let darkest = d[best] + d[best + 1] + d[best + 2];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const i = at(dx, dy);
      if (isPaper(d, i)) nearPaper = true;
      const sum = d[i] + d[i + 1] + d[i + 2];
      if (sum < darkest) {
        darkest = sum;
        best = i;
      }
    }
  }
  return nearPaper ? best : at(0, 0);
}

const isPaper = (d: Uint8ClampedArray, i: number) => d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250;

/** Bilinear resize of a square RGB image. */
function resize(src: Float32Array, n: number, m: number): Float32Array {
  const out = new Float32Array(m * m * 3);
  for (let y = 0; y < m; y++) {
    const fy = Math.min(n - 1, Math.max(0, ((y + 0.5) * n) / m - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(n - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < m; x++) {
      const fx = Math.min(n - 1, Math.max(0, ((x + 0.5) * n) / m - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(n - 1, x0 + 1), tx = fx - x0;
      for (let k = 0; k < 3; k++) {
        const top = src[(y0 * n + x0) * 3 + k] * (1 - tx) + src[(y0 * n + x1) * 3 + k] * tx;
        const bottom = src[(y1 * n + x0) * 3 + k] * (1 - tx) + src[(y1 * n + x1) * 3 + k] * tx;
        out[(y * m + x) * 3 + k] = top * (1 - ty) + bottom * ty;
      }
    }
  }
  return out;
}

/** Box blur, run twice, on an image with `ch` interleaved channels. */
export function blur(src: Float32Array, w: number, h: number, r: number, ch = 3): Float32Array {
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    a = blurLine(a, w, h, r, ch, true);
    a = blurLine(a, w, h, r, ch, false);
  }
  return a;
}

function blurLine(src: Float32Array, w: number, h: number, r: number, ch: number, horizontal: boolean): Float32Array {
  const out = new Float32Array(src.length);
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const step = (horizontal ? 1 : w) * ch;
  const lineStep = (horizontal ? w : 1) * ch;
  const scale = 1 / (2 * r + 1);
  const last = (len - 1) * step;
  for (let l = 0; l < lines; l++) {
    for (let k = 0; k < ch; k++) {
      const base = l * lineStep + k;
      const first = src[base], end = src[base + last];
      let sum = first * (r + 1);
      for (let i = 1; i <= r; i++) sum += i < len ? src[base + i * step] : end;
      let o = base, ahead = base + (r + 1) * step, behind = base - r * step;
      for (let i = 0; i < len; i++) {
        out[o] = sum * scale;
        sum += (i + r + 1 < len ? src[ahead] : end) - (i >= r ? src[behind] : first);
        o += step;
        ahead += step;
        behind += step;
      }
    }
  }
  return out;
}
