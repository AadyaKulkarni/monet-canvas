// The "Willow pond" example: many small strokes, to show what a patient sketch can become.
// Same 256 px coordinates as the other examples, and the same every time.
import type { Stroke } from './examples';

export function willowPond(): Stroke[] {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const strokes: Stroke[] = [];
  const line = (color: string, size: number, ...points: number[]) => strokes.push([color, size, ...points]);

  // Water, lighter at the far end.
  const stops = [[111, 143, 176], [111, 163, 170], [76, 130, 144], [55, 98, 114]];
  for (let y = 0; y <= 260; y += 6) {
    const t = Math.min(2.999, (y / 256) * 3), i = Math.floor(t);
    const mix = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * (t - i)));
    line('#' + mix.map((v) => v.toString(16).padStart(2, '0')).join(''), 11, -8, y, 264, y);
  }
  // Sky caught in the middle of the water.
  for (let i = 0; i < 150; i++) {
    const y = 45 + rnd() * 165, x = 128 + (rnd() - 0.5) * 165 * (0.4 + rnd()), l = 7 + rnd() * 25;
    line(pick(['#b7a8d4', '#d9b8c6', '#a9c6de', '#e8d3b8', '#8fb8de']), 1.5 + rnd() * 3.5, x - l / 2, y, x + l / 2, y + (rnd() - 0.5) * 2);
  }
  // Willow hanging from the top.
  for (let i = 0; i < 110; i++) {
    const x = rnd() < 0.55 ? rnd() * 85 : 180 + rnd() * 80, l = 20 + rnd() * 85 * (rnd() + 0.3);
    line(pick(['#3d6b45', '#5d8a58', '#8a9a6e', '#a4bf6a', '#2f5d52']), 1 + rnd() * 3,
      x, -5, x + (rnd() - 0.5) * 16, l / 2, x + (rnd() - 0.5) * 13, l);
  }
  // Lily pads in loose drifts, smaller further away.
  const drifts = [[45, 95, 0.5, 9], [200, 80, 0.45, 8], [85, 165, 0.8, 10], [195, 150, 0.7, 9], [55, 220, 1.05, 9], [185, 222, 1.15, 11]];
  for (const [dx, dy, s, count] of drifts) {
    for (let i = 0; i < count; i++) {
      const x = dx + (rnd() - 0.5) * 75 * s, y = dy + (rnd() - 0.5) * 23 * s, r = (7 + rnd() * 8) * s;
      line('#1f4450', 1.3 * s, x - r * 0.7, y + r * 0.34, x + r * 0.7, y + r * 0.34);
      line(pick(['#6a9a5b', '#86ac6c', '#4f8a62', '#a4bf6a', '#8a9a6e']), r * 0.55, x - r * 0.72, y, x + r * 0.72, y);
      line('#c3d28f', 0.8 * s, x - r * 0.6, y - r * 0.14, x + r * 0.5, y - r * 0.18);
      if (rnd() < 0.3) {
        const fx = x + (rnd() - 0.5) * r * 0.5, fy = y - 2.5 * s;
        for (let k = 0; k < 7; k++) {
          const a = Math.PI * (0.08 + 0.14 * k);
          line(pick(['#e3a0b8', '#f3dce0', '#c8648a', '#f6efdc']), 2.1 * s,
            fx, fy + 1.5 * s, fx - Math.cos(a) * 5.5 * s, fy - Math.sin(a) * 4.5 * s + s);
        }
        line('#e8d27a', 1.5 * s, fx - 0.5, fy, fx + 0.5, fy);
      }
    }
  }
  return strokes;
}
