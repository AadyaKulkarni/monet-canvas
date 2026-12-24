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

/** The cells 0..count-1 in a shuffled order, the same every time. The site only ever needs a few of these. */
const orders = new Map<number, Uint32Array>();
function shuffled(count: number, seed: number): Uint32Array {
  const key = count * 8 + seed;
  let order = orders.get(key);
  if (order) return order;
  order = new Uint32Array(count).map((_, i) => i);
  const rnd = random(91 + seed);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  if (orders.size > 40) orders.clear();
  orders.set(key, order);
  return order;
}

/** Gently waving, mostly horizontal strokes for areas without edges. Depends only on the size. */
let calmCache = { n: 0, field: new Float32Array(0) };
function calmField(n: number): Float32Array {
  if (calmCache.n === n) return calmCache.field;
  const field = new Float32Array(n * n * 2);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const a = 0.28 * Math.sin(x * 0.0225 + Math.sin(y * 0.03) * 1.7) + 0.12 * Math.sin(y * 0.055);
      field[(y * n + x) * 2] = Math.cos(a);
      field[(y * n + x) * 2 + 1] = Math.sin(a);
    }
  }
  calmCache = { n, field };
  return field;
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
  const calm = calmField(n);
  const dx = new Float32Array(n * n);
  const dy = new Float32Array(n * n);
  const edge = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const xx = t[i * 3], yy = t[i * 3 + 1], xy = t[i * 3 + 2];
      // Rounding in blur() can leave a tiny negative number, and its root would paint a black stroke.
      const strength = Math.min(1, Math.sqrt(Math.max(0, xx + yy)) / 9);
      // Direction along the edge, always pointing right. Same as halving the angle
      // atan2(2xy, xx - yy) and turning it by 90 degrees, without the slow trigonometry.
      const span = Math.sqrt((xx - yy) * (xx - yy) + 4 * xy * xy);
      const c = span > 0 ? (xx - yy) / span : 1;
      const ex = Math.sqrt(Math.max(0, (1 - c) / 2));
      const ey = Math.sqrt(Math.max(0, (1 + c) / 2)) * (xy > 0 ? -1 : 1);
      const vx = ex * strength + calm[i * 2] * (1 - strength);
      const vy = ey * strength + calm[i * 2 + 1] * (1 - strength);
      const len = Math.sqrt(vx * vx + vy * vy) || 1;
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

/** Colours of the bristles in the dab being painted, RGB for each. */
const tint = new Float32Array(15);

/** Paint laid down so far: RGB already weighted by how much of it shows, and how much still shows through. */
type Paint = { rgb: Float32Array; open: Float32Array };
const paints = new Map<number, Paint>();
function freshPaint(count: number): Paint {
  let paint = paints.get(count);
  if (!paint) {
    if (paints.size > 3) paints.clear();
    paint = { rgb: new Float32Array(count * 3), open: new Float32Array(count) };
    paints.set(count, paint);
  }
  paint.rgb.fill(0);
  paint.open.fill(1);
  return paint;
}

/** Put the paint on top of the underpainting. */
function settle(paint: Paint, d: Uint8ClampedArray): void {
  const { rgb, open } = paint;
  for (let i = 0, j = 0, q = 0; i < open.length; i++, j += 3, q += 4) {
    const under = open[i] * (d[q + 3] / 255);
    const total = 1 - open[i] + under;
    if (total <= 0) continue;
    d[q] = (rgb[j] + d[q] * under) / total;
    d[q + 1] = (rgb[j + 1] + d[q + 1] * under) / total;
    d[q + 2] = (rgb[j + 2] + d[q + 2] * under) / total;
    d[q + 3] = total * 255;
  }
}

/**
 * Paint one brush dab along `path`, underneath what is already there. Drawing the bristles
 * one by one with canvas lines looks the same, but is several times slower.
 */
function dab(
  paint: Paint, S: number, first: number, rows: number,
  path: ArrayLike<number>, scale: number, width: number, bristles: number, alpha: number,
): void {
  const w = width * scale;
  const { rgb, open } = paint;
  const reach = (w / bristles) * 0.85; // half the thickness of one bristle
  const side = 0.4 * w + reach;
  const spread = (bristles - 1) / (0.8 * w);
  const last = path.length - 4;
  for (let p = last; p >= 0; p -= 2) {
    const x0 = path[p] * scale, y0 = path[p + 1] * scale;
    const x1 = path[p + 2] * scale, y1 = path[p + 3] * scale;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len === 0) continue;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    // Overlap neighbouring pieces a little, so bends leave no gaps.
    const from = p === 0 ? -reach : -1;
    const to = p === last ? len + reach : len + 1;

    const padY = Math.abs(ux) * side + Math.abs(uy) * reach + 1;
    const top = Math.max(first, Math.floor(Math.min(y0, y1) - padY));
    const bottom = Math.min(first + rows - 1, Math.ceil(Math.max(y0, y1) + padY));
    for (let y = top; y <= bottom; y++) {
      const ry = y + 0.5 - y0;
      // Work out which part of this row is inside the dab, and visit only that.
      let lo = -1e9, hi = 1e9;
      if (Math.abs(uy) > 1e-6) {
        const a = (ry * ux - side - 0.5) / uy, b = (ry * ux + side + 0.5) / uy;
        lo = Math.min(a, b);
        hi = Math.max(a, b);
      } else if (Math.abs(ry) > side + 0.5) continue;
      if (Math.abs(ux) > 1e-6) {
        const a = (from - 0.5 - ry * uy) / ux, b = (to + 0.5 - ry * uy) / ux;
        lo = Math.max(lo, Math.min(a, b));
        hi = Math.min(hi, Math.max(a, b));
      } else if (ry * uy < from - 0.5 || ry * uy > to + 0.5) continue;
      const left = Math.max(0, Math.ceil(lo + x0 - 0.5));
      const right = Math.min(S - 1, Math.floor(hi + x0 - 0.5));
      const along0 = (0.5 - x0) * ux + ry * uy;
      const off0 = ry * ux - (0.5 - x0) * uy;
      for (let i = (y - first) * S + left, x = left; x <= right; x++, i++) {
        const shows = open[i];
        if (shows < 0.02) continue; // already covered
        const along = along0 + x * ux;
        const off = off0 - x * uy;
        // Soft edges: how much of the pixel is inside the dab.
        let cover = side + 0.5 - (off < 0 ? -off : off);
        const start = along - from + 0.5, end = to - along + 0.5;
        if (start < cover) cover = start;
        if (end < cover) cover = end;
        if (cover <= 0) continue;
        let k = ((off + side) * spread) | 0;
        if (k >= bristles) k = bristles - 1;
        // Each bristle has a round tip.
        const past = p === 0 && along < 0 ? along : p === last && along > len ? along - len : 0;
        if (past !== 0) {
          const middle = off + 0.4 * w - k / spread;
          cover = Math.min(cover, reach + 0.5 - Math.sqrt(past * past + middle * middle));
          if (cover <= 0) continue;
        }
        k *= 3;
        const a = cover >= 1 ? alpha : cover * alpha;
        const m = shows * a;
        rgb[i * 3] += tint[k] * m;
        rgb[i * 3 + 1] += tint[k + 1] * m;
        rgb[i * 3 + 2] += tint[k + 2] * m;
        open[i] = shows - m;
      }
    }
  }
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
  const { image, strokes, scale } = planStrokes(ctx, guide, n, draft, patch);
  paintRows(strokes, image.data, image.width, 0, scale);
  ctx.putImageData(image, 0, 0);
}

export type Plan = {
  /** The underpainting, at the size of the canvas. */
  image: ImageData;
  /** Every stroke from the top layer down: points, width, bristles, alpha, bristle colours, path. */
  strokes: Float64Array;
  /** Canvas pixels per layout unit. */
  scale: number;
};

/**
 * Decide where every stroke goes, without painting any. Painting is the slow part, and
 * `paintRows` can do it for separate bands of the picture at the same time.
 */
export function planStrokes(ctx: Ctx, guide: Float32Array, n: number, draft: boolean, patch?: Patch): Plan {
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
  const image = ctx.getImageData(0, 0, px, px);
  let list = new Float64Array(1 << 18);
  let used = 0;

  // Painted from the top layer down, so paint that would end up hidden can be skipped.
  // Each stroke is seeded by its own position, so the order does not change the strokes.
  for (let l = LAYERS.length - 1; l >= 0; l--) {
    const layer = LAYERS[l];
    if (draft && (l === 3 || l === 5)) continue;
    if (patch && layer.width > patch.maxWidth) continue;
    const gap = layer.width * 0.72;
    const cols = Math.ceil(S / gap) + 1;
    const count = cols * cols;

    const order = shuffled(count, l);
    for (let o = count - 1; o >= 0; o--) {
      const cell = order[o];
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
      for (let k = 0; k < bristles; k++) {
        const v = (rnd() - 0.5) * 20 * bold;
        tint[k * 3] = clamp(r + v);
        tint[k * 3 + 1] = clamp(gr + v);
        tint[k * 3 + 2] = clamp(b + v);
      }
      const size = 4 + bristles * 3 + path.length;
      if (used + size > list.length) {
        const more = new Float64Array(list.length * 2);
        more.set(list);
        list = more;
      }
      list[used++] = path.length;
      list[used++] = w;
      list[used++] = bristles;
      list[used++] = l === 0 || layer.detail ? 1 : 0.88;
      for (let k = 0; k < bristles * 3; k++) list[used++] = tint[k];
      list.set(path, used);
      used += path.length;
    }
  }
  return { image, strokes: list.subarray(0, used), scale: px / S };

  function differs(i: number, j: number): boolean {
    let d = 0;
    for (let k = 0; k < 3; k++) d += Math.abs(guide[i * 3 + k] - guide[j * 3 + k]);
    return d > 45;
  }

  /** Follow the flow both ways from the centre, stopping where the colour changes. */
  function trace(cx: number, cy: number, length: number, ct: number, st: number, tolerance: number): number[] {
    const step = Math.max(2, length / 5);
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

/**
 * Paint the planned strokes onto `pixels`: full-width rows of the picture, starting at row
 * `first`. The top row of a band only lights correctly when the row above comes with it.
 */
export function paintRows(strokes: Float64Array, pixels: Uint8ClampedArray, width: number, first: number, scale: number): void {
  const rows = pixels.length / 4 / width;
  const paint = freshPaint(width * rows);
  for (let at = 0; at < strokes.length; ) {
    const points = strokes[at], w = strokes[at + 1], bristles = strokes[at + 2], alpha = strokes[at + 3];
    at += 4;
    for (let k = 0; k < bristles * 3; k++) tint[k] = strokes[at++];
    dab(paint, width, first, rows, strokes.subarray(at, at + points), scale, w, bristles, alpha);
    at += points;
  }
  settle(paint, pixels);
  relief(pixels, width, first);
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
function relief(d: Uint8ClampedArray, S: number, first: number): void {
  const rows = d.length / 4 / S;
  const lum = new Float32Array(S * rows);
  for (let i = 0, j = 0; i < S * rows; i++, j += 4) lum[i] = d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11;
  // The picture is square: its first and last rows and columns are left alone.
  for (let y = 1; y < Math.min(rows, S - 1 - first); y++) {
    for (let x = 1; x < S - 1; x++) {
      const i = y * S + x;
      const j = i * 4;
      if (d[j + 3] === 0) continue;
      const slope = lum[i] * 2 - lum[i - S - 1] - lum[i - 1];
      const weave = ((x >> 1) + ((y + first) >> 1)) % 2 ? 1.2 : -1.2;
      const e = Math.max(-13, Math.min(13, slope * 0.26)) + weave;
      d[j] += e;
      d[j + 1] += e;
      d[j + 2] += e;
    }
  }
}
