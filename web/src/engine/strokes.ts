// Paints a colour guide as layered, visible brushstrokes.
//
// Broad strokes go down first, finer ones on top. Strokes follow the shapes in
// the guide, run horizontally where it is flat, and are broken into slightly
// different colours placed side by side. Everything is seeded by position, so
// the picture does not flicker while someone is drawing.

import { blur } from './prepare';

type Ctx = OffscreenCanvasRenderingContext2D;

const LAYERS = [
  { width: 40, length: 120, keep: 1.0, jitter: 7, detail: false },
  { width: 22, length: 74, keep: 0.95, jitter: 12, detail: false },
  { width: 12, length: 44, keep: 0.6, jitter: 17, detail: false },
  { width: 7, length: 26, keep: 0.28, jitter: 20, detail: false },
  // Only on small shapes, so petals, stems and masts stay readable.
  { width: 6, length: 20, keep: 0, jitter: 15, detail: true },
  { width: 3.5, length: 13, keep: 0, jitter: 13, detail: true },
];

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stroke direction and strength of edges at every guide pixel. */
function flowField(guide: Float32Array, n: number) {
  const lum = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) lum[i] = guide[i * 3] * 0.3 + guide[i * 3 + 1] * 0.59 + guide[i * 3 + 2] * 0.11;
  const soft = blur(lum, n, n, 3, 1);
  const tensor = new Float32Array(n * n * 3);
  for (let y = 1; y < n - 1; y++) {
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x;
      const gx = soft[i + 1] - soft[i - 1];
      const gy = soft[i + n] - soft[i - n];
      tensor[i * 3] = gx * gx;
      tensor[i * 3 + 1] = gy * gy;
      tensor[i * 3 + 2] = gx * gy;
    }
  }
  const t = blur(tensor, n, n, 3);
  const dx = new Float32Array(n * n);
  const dy = new Float32Array(n * n);
  const edge = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const xx = t[i * 3], yy = t[i * 3 + 1], xy = t[i * 3 + 2];
      // Rounding in blur() can leave a tiny negative number, and its root would paint a black stroke.
      const strength = Math.min(1, Math.sqrt(Math.max(0, xx + yy)) / 9);
      let a = 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2; // along the edge
      if (Math.cos(a) < 0) a += Math.PI;
      const calm = 0.28 * Math.sin(x * 0.0225 + Math.sin(y * 0.03) * 1.7) + 0.12 * Math.sin(y * 0.055);
      const vx = Math.cos(a) * strength + Math.cos(calm) * (1 - strength);
      const vy = Math.sin(a) * strength + Math.sin(calm) * (1 - strength);
      const len = Math.hypot(vx, vy) || 1;
      dx[i] = vx / len;
      dy[i] = vy / len;
      edge[i] = strength;
    }
  }
  return { dx, dy, edge };
}

/**
 * Finds small shapes: petals, stems, masts. Returns about 1 inside them, and 0 in open
 * areas and along the edges of large shapes, which should stay loose.
 */
function smallShapes(guide: Float32Array, n: number): Float32Array {
  const around = blur(guide, n, n, 18);
  const away = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    for (let k = 0; k < 3; k++) away[i] += Math.abs(guide[i * 3 + k] - around[i * 3 + k]);
  }
  // On a large shape's edge a pixel is at most half the contrast away from its
  // surroundings. Inside a small shape it is most of the contrast away.
  const cell = 8;
  const m = n / cell;
  const lo = new Float32Array(m * m * 3).fill(999);
  const hi = new Float32Array(m * m * 3).fill(-999);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const c = ((y >> 3) * m + (x >> 3)) * 3;
      for (let k = 0; k < 3; k++) {
        const v = guide[(y * n + x) * 3 + k];
        if (v < lo[c + k]) lo[c + k] = v;
        if (v > hi[c + k]) hi[c + k] = v;
      }
    }
  }
  const contrast = new Float32Array(m * m);
  for (let y = 0; y < m; y++) {
    for (let x = 0; x < m; x++) {
      for (let k = 0; k < 3; k++) {
        let l = 999, h = -999;
        for (let j = Math.max(0, y - 3); j <= Math.min(m - 1, y + 3); j++) {
          for (let i = Math.max(0, x - 3); i <= Math.min(m - 1, x + 3); i++) {
            l = Math.min(l, lo[(j * m + i) * 3 + k]);
            h = Math.max(h, hi[(j * m + i) * 3 + k]);
          }
        }
        contrast[y * m + x] += h - l;
      }
    }
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const c = contrast[(y >> 3) * m + (x >> 3)];
      if (c > 30) out[i] = Math.max(0, Math.min(1, (away[i] / c - 0.4) / 0.12));
    }
  }
  return out;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** For painting one brush mark onto something else, as the browser extension does. */
export type Patch = {
  /** Width of the square patch in pixels. */
  size: number;
  /** Where to paint, one value per guide pixel. Everything else stays transparent. */
  mask: Uint8Array;
  /** Skip strokes wider than this, so thin marks stay thin. */
  maxWidth: number;
  /** A different number for each mark, so marks do not repeat the same pattern. */
  seed: number;
};

/**
 * Strokes are laid out on a 768 px picture, or on a patch. A draft has the same
 * layout, smaller and with less detail.
 */
export function paintStrokes(ctx: Ctx, guide: Float32Array, n: number, draft: boolean, patch?: Patch): void {
  const S = patch ? patch.size : 768;
  const px = ctx.canvas.width;
  ctx.setTransform(px / S, 0, 0, px / S, 0, 0);
  const scale = S / n;
  const { dx, dy, edge } = flowField(guide, n);
  const small = smallShapes(guide, n);
  const at = (x: number, y: number) =>
    Math.min(n - 1, Math.max(0, Math.floor(y / scale))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / scale)));

  ctx.globalAlpha = 1;
  underpaint(ctx, guide, n, S, patch?.mask);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  LAYERS.forEach((layer, l) => {
    if (draft && (l === 3 || l === 5)) return;
    if (patch && layer.width > patch.maxWidth) return;
    const gap = layer.width * 0.72;
    const cols = Math.ceil(S / gap) + 1;
    const count = cols * cols;

    // The same shuffled order every time.
    const order = new Uint32Array(count).map((_, i) => i);
    const shuffle = random(91 + l);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(shuffle() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }

    for (const cell of order) {
      const rnd = random(cell * 7919 + l * 104729 + (patch ? patch.seed * 15485863 : 0));
      const cx = ((cell % cols) + rnd() - 0.5) * gap;
      const cy = (Math.floor(cell / cols) + rnd() - 0.5) * gap;
      const g = at(cx, cy);
      if (patch && !patch.mask[g]) continue;
      // Fine strokes gather around edges and thin out in calm areas.
      if (layer.detail ? small[g] < rnd() : rnd() > layer.keep + edge[g] * 0.6) continue;

      let r = guide[g * 3], gr = guide[g * 3 + 1], b = guide[g * 3 + 2];
      const green = Math.max(0, Math.min(1, (gr - Math.max(r, b)) / 30));
      const blue = Math.max(0, Math.min(1, (b - r) / 60));

      // Broken colour: vary lightness, then lean warm in light and violet-blue in shadow.
      // Calm areas such as skies stay soft. Strokes stand out around shapes and in foliage.
      const bold = Math.min(1, 0.42 + edge[g] * 0.6 + green * 0.35 + (layer.detail ? 0.6 : 0));
      const light = (rnd() - 0.5) * 2 * layer.jitter * bold;
      const warm = (rnd() - 0.5) * 2 * layer.jitter * (0.4 + bold * 0.6);
      const lum = r * 0.3 + gr * 0.59 + b * 0.11;
      r += light + warm * 0.8;
      gr += light + warm * 0.15;
      b += light - warm * 0.9;
      if (layer.detail) {
        // Give small shapes some volume: lit from the top left, shaded at the bottom right.
        const lit = differs(g, at(cx - 11, cy - 11));
        const shade = differs(g, at(cx + 11, cy + 11));
        if (lit && !shade) (r += 17), (gr += 16), (b += 9);
        if (shade && !lit) (r -= 26), (gr -= 26), (b -= 13);
      }
      if (l > 0 && !layer.detail && rnd() < 0.16) {
        const accent = lum > 150 ? [250, 226, 190] : lum > 95 ? [176, 164, 206] : [70, 78, 128];
        const m = (0.22 + rnd() * 0.2) * bold;
        r += (accent[0] - r) * m;
        gr += (accent[1] - gr) * m;
        b += (accent[2] - b) * m;
      }

      // Foliage gets short dabs at loose angles, water and sky get longer strokes.
      const length = layer.length * (0.65 + rnd() * 0.6) * (1 - green * 0.55) * (1 + blue * 0.25);
      const turn = (rnd() - 0.5) * (layer.detail ? 0.3 : 0.35 + green * 1.5);
      const ct = Math.cos(turn), st = Math.sin(turn);
      const path = trace(cx, cy, length, ct, st, layer.detail ? 36 : 54);
      if (path.length < 4) continue;

      const bristles = draft || layer.detail ? 2 : l >= 2 ? 3 : 5;
      const w = layer.width * (0.75 + rnd() * 0.5);
      ctx.lineWidth = (w / bristles) * 1.7;
      ctx.globalAlpha = l === 0 || layer.detail ? 1 : 0.88;
      for (let k = 0; k < bristles; k++) {
        const off = (k / (bristles - 1) - 0.5) * w * 0.8;
        const v = (rnd() - 0.5) * 20 * bold;
        ctx.strokeStyle = `rgb(${clamp(r + v) | 0},${clamp(gr + v) | 0},${clamp(b + v) | 0})`;
        ctx.beginPath();
        for (let p = 0; p < path.length; p += 2) {
          const q = Math.min(p, path.length - 4);
          const tx = path[q + 2] - path[q], ty = path[q + 3] - path[q + 1];
          const tl = Math.hypot(tx, ty) || 1;
          const x = path[p] - (ty / tl) * off, y = path[p + 1] + (tx / tl) * off;
          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  });
  ctx.globalAlpha = 1;
  relief(ctx, px);

  function differs(i: number, j: number): boolean {
    let d = 0;
    for (let k = 0; k < 3; k++) d += Math.abs(guide[i * 3 + k] - guide[j * 3 + k]);
    return d > 45;
  }

  /** Follow the flow both ways from the centre, stopping where the colour changes. */
  function trace(cx: number, cy: number, length: number, ct: number, st: number, tolerance: number): number[] {
    const step = Math.max(2, length / 8);
    const g0 = at(cx, cy) * 3;
    const half = (sign: number): number[] => {
      const pts: number[] = [];
      let x = cx, y = cy;
      for (let d = 0; d < length / 2; d += step) {
        const g = at(x, y);
        x += sign * (dx[g] * ct - dy[g] * st) * step;
        y += sign * (dx[g] * st + dy[g] * ct) * step;
        if (patch && !patch.mask[at(x, y)]) break;
        const h = at(x, y) * 3;
        const diff = Math.abs(guide[h] - guide[g0]) + Math.abs(guide[h + 1] - guide[g0 + 1]) + Math.abs(guide[h + 2] - guide[g0 + 2]);
        if (diff > tolerance) break;
        pts.push(x, y);
      }
      return pts;
    };
    const back = half(-1);
    const path: number[] = [];
    for (let i = back.length - 2; i >= 0; i -= 2) path.push(back[i], back[i + 1]);
    path.push(cx, cy, ...half(1));
    if (path.length === 2) path.push(cx + step * 0.5, cy);
    return path;
  }
}

/** A plain layer of the picture's own colours, so no bare canvas shows between strokes. */
function underpaint(ctx: Ctx, guide: Float32Array, n: number, S: number, mask?: Uint8Array): void {
  const image = new ImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] = guide[i * 3 + k];
    image.data[i * 4 + 3] = !mask || mask[i] ? 255 : 0;
  }
  const small = new OffscreenCanvas(n, n);
  small.getContext('2d')!.putImageData(image, 0, 0);
  ctx.drawImage(small, 0, 0, S, S);
}

/** Light the ridges between strokes from the top left, so the paint looks thick. */
function relief(ctx: Ctx, S: number): void {
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  const lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      const i = y * S + x;
      if (d[i * 4 + 3] === 0) continue;
      const slope = lum[i] * 2 - lum[i - S - 1] - lum[i - 1];
      const weave = ((x >> 1) + (y >> 1)) % 2 ? 1.2 : -1.2;
      const e = Math.max(-13, Math.min(13, slope * 0.26)) + weave;
      d[i * 4] += e;
      d[i * 4 + 1] += e;
      d[i * 4 + 2] += e;
    }
  }
  ctx.putImageData(img, 0, 0);
}
