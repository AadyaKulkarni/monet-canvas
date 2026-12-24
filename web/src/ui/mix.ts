// Mixing paint. Light is multiplied rather than added, so blue and yellow lean green
// the way paint does, and white makes a paler tint.
const toLight = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLight = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export type Part = { colour: string; parts: number };

export function mixPaints(recipe: Part[]): string {
  const total = recipe.reduce((n, p) => n + p.parts, 0);
  const rgb = [1, 3, 5].map((i) => {
    let sum = 0;
    for (const { colour, parts } of recipe) {
      const light = toLight(parseInt(colour.slice(i, i + 2), 16) / 255);
      sum += (parts / total) * Math.log(Math.max(light, 0.004));
    }
    return Math.round(fromLight(Math.exp(sum)) * 255);
  });
  // Pure white is bare paper to the painter, so a mix never quite reaches it.
  if (rgb.every((v) => v > 250)) rgb[2] = 250;
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}
