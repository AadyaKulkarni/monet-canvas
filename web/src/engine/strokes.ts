// Paints a colour guide as layered, visible brushstrokes.
//
// Broad strokes go down first, finer ones on top. Strokes follow the shapes in
// the guide, run horizontally where it is flat, and are broken into slightly
// different colours placed side by side. Everything is seeded by position, so
// the picture does not flicker while someone is drawing.

import { blur } from './prepare';

type Ctx = OffscreenCanvasRenderingContext2D;

const LAYERS = [
  { width: 40, length: 120, keep: 1.0, jitter: 7 },
  { width: 22, length: 74, keep: 0.95, jitter: 12 },
  { width: 12, length: 44, keep: 0.6, jitter: 17 },
  { width: 7, length: 26, keep: 0.28, jitter: 20 },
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
  const soft = blur(lum, n, n, 2, 1);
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
  const t = blur(tensor, n, n, 2);
  const dx = new Float32Array(n * n);
  const dy = new Float32Array(n * n);
  const edge = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const xx = t[i * 3], yy = t[i * 3 + 1], xy = t[i * 3 + 2];
      const strength = Math.min(1, Math.sqrt(xx + yy) / 14);
      let a = 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2; // along the edge
      if (Math.cos(a) < 0) a += Math.PI;
      const calm = 0.28 * Math.sin(x * 0.045 + Math.sin(y * 0.06) * 1.7) + 0.12 * Math.sin(y * 0.11);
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

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Strokes are laid out on a 768 px picture. A draft has the same layout, smaller and with less detail. */
export function paintStrokes(ctx: Ctx, guide: Float32Array, n: number, draft: boolean): void {
  const S = 768;
  const px = ctx.canvas.width;
  ctx.setTransform(px / S, 0, 0, px / S, 0, 0);
  const scale = S / n;
  const { dx, dy, edge } = flowField(guide, n);
  const at = (x: number, y: number) =>
    Math.min(n - 1, Math.max(0, Math.floor(y / scale))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / scale)));

  ctx.globalAlpha = 1;
  ctx.fillStyle = '#d9cfb8';
  ctx.fillRect(0, 0, S, S);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  LAYERS.slice(0, draft ? 3 : 4).forEach((layer, l) => {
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
      const rnd = random(cell * 7919 + l * 104729);
      const cx = ((cell % cols) + rnd() - 0.5) * gap;
      const cy = (Math.floor(cell / cols) + rnd() - 0.5) * gap;
      const g = at(cx, cy);
      // Fine strokes gather around edges and thin out in calm areas.
      if (rnd() > layer.keep + edge[g] * 0.6) continue;

      let r = guide[g * 3], gr = guide[g * 3 + 1], b = guide[g * 3 + 2];
      const green = Math.max(0, Math.min(1, (gr - Math.max(r, b)) / 30));
      const blue = Math.max(0, Math.min(1, (b - r) / 60));

      // Broken colour: vary lightness, then lean warm in light and violet-blue in shadow.
      const light = (rnd() - 0.5) * 2 * layer.jitter;
      const warm = (rnd() - 0.5) * 2 * layer.jitter;
      const lum = r * 0.3 + gr * 0.59 + b * 0.11;
      r += light + warm * 0.8;
      gr += light + warm * 0.15;
      b += light - warm * 0.9;
      if (l > 0 && rnd() < 0.16) {
        const accent = lum > 150 ? [250, 226, 190] : lum > 95 ? [176, 164, 206] : [70, 78, 128];
        const m = 0.22 + rnd() * 0.2;
        r += (accent[0] - r) * m;
        gr += (accent[1] - gr) * m;
        b += (accent[2] - b) * m;
      }

      // Foliage gets short dabs at loose angles, water and sky get longer strokes.
      const length = layer.length * (0.65 + rnd() * 0.6) * (1 - green * 0.55) * (1 + blue * 0.25);
      const turn = (rnd() - 0.5) * (0.35 + green * 1.5);
      const ct = Math.cos(turn), st = Math.sin(turn);
      const path = trace(cx, cy, length, ct, st);
      if (path.length < 4) continue;

      const bristles = draft ? 2 : l >= 2 ? 3 : 5;
      const w = layer.width * (0.75 + rnd() * 0.5);
      ctx.lineWidth = (w / bristles) * 1.7;
      ctx.globalAlpha = l === 0 ? 1 : 0.88;
      for (let k = 0; k < bristles; k++) {
        const off = (k / (bristles - 1) - 0.5) * w * 0.8;
        const v = (rnd() - 0.5) * 20;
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

  /** Follow the flow both ways from the centre, stopping where the colour changes. */
  function trace(cx: number, cy: number, length: number, ct: number, st: number): number[] {
    const step = Math.max(4, length / 8);
    const g0 = at(cx, cy) * 3;
    const half = (sign: number): number[] => {
      const pts: number[] = [];
      let x = cx, y = cy;
      for (let d = 0; d < length / 2; d += step) {
        const g = at(x, y);
        x += sign * (dx[g] * ct - dy[g] * st) * step;
        y += sign * (dx[g] * st + dy[g] * ct) * step;
        const h = at(x, y) * 3;
        const diff = Math.abs(guide[h] - guide[g0]) + Math.abs(guide[h + 1] - guide[g0 + 1]) + Math.abs(guide[h + 2] - guide[g0 + 2]);
        if (diff > 54) break;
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

/** Light the ridges between strokes from the top left, so the paint looks thick. */
function relief(ctx: Ctx, S: number): void {
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  const lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      const i = y * S + x;
      const slope = lum[i] * 2 - lum[i - S - 1] - lum[i - 1];
      const weave = ((x >> 1) + (y >> 1)) % 2 ? 1.2 : -1.2;
      const e = Math.max(-13, Math.min(13, slope * 0.3)) + weave;
      d[i * 4] += e;
      d[i * 4 + 1] += e;
      d[i * 4 + 2] += e;
    }
  }
  ctx.putImageData(img, 0, 0);
}
