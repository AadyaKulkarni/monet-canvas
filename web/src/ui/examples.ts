import type { DrawingCanvas } from './drawing-canvas';
import { willowPond } from './pond';

export type Stroke = [color: string, size: number, ...points: number[]];

const rows = (color: string, size: number, ys: number[]): Stroke[] => ys.map((y) => [color, size, 0, y, 256, y + 4]);
const pads = [[40, 66], [172, 52], [104, 112], [214, 136], [52, 178], [150, 196], [226, 226]];

export const EXAMPLES: { name: string; strokes: Stroke[] }[] = [
  {
    name: 'Water lilies',
    strokes: [
      ...rows('#4f8fa3', 46, [90, 130, 170, 210, 250]),
      ...rows('#3d6b45', 40, [4, 30]),
      ['#8fb8de', 26, 90, 80, 250, 86],
      ['#a99ad1', 22, 10, 140, 130, 150],
      ['#8fb8de', 18, 120, 226, 200, 232],
      ...pads.map(([x, y]): Stroke => ['#6a9a5b', 18, x - 24, y, x + 24, y + 2]),
      ...pads.map(([x, y]): Stroke => ['#e3a0b8', 11, x - 3, y - 6, x + 5, y - 6]),
    ],
  },
  {
    name: 'Harbour sunrise',
    strokes: [
      ...rows('#a99ad1', 44, [14]),
      ...rows('#e3a0b8', 40, [50]),
      ...rows('#e09a5a', 34, [82]),
      ...rows('#e8d27a', 28, [108]),
      ...rows('#4f8fa3', 42, [140, 176, 212, 248]),
      ['#8fb8de', 16, 20, 170, 110, 172],
      ['#3d6b45', 22, 0, 122, 84, 120],
      ['#e09a5a', 22, 168, 92, 170, 92],
      ['#e09a5a', 9, 160, 142, 180, 142],
      ['#e09a5a', 9, 156, 162, 178, 162],
      ['#e8d27a', 8, 162, 184, 182, 184],
      ['#3d6b45', 10, 76, 200, 112, 200],
      ['#3d6b45', 5, 94, 198, 94, 172],
    ],
  },
  {
    name: 'Poppy field',
    strokes: [
      ...rows('#8fb8de', 48, [16, 56, 90]),
      ['#ffffff', 22, 40, 34, 90, 30],
      ['#ffffff', 18, 150, 58, 206, 54],
      ['#3d6b45', 30, 0, 118, 110, 112],
      ['#3d6b45', 34, 206, 92, 214, 116],
      ...rows('#6a9a5b', 42, [146, 184, 222, 250]),
      ['#e8d27a', 16, 0, 146, 256, 142],
      ...[[24, 178], [62, 196], [98, 172], [44, 226], [120, 214], [160, 236], [150, 184], [200, 206], [232, 178], [90, 244]]
        .map(([x, y]): Stroke => ['#c8452f', 11, x, y, x + 5, y]),
    ],
  },
];

export function loadStrokes(drawing: DrawingCanvas, strokes: Stroke[]): void {
  drawing.replace(strokes.map(([color, size, ...points]) => ({ color, size: size * 2, points: points.map((p) => p * 2) })));
}

export function loadExample(drawing: DrawingCanvas, index: number): void {
  loadStrokes(drawing, EXAMPLES[index].strokes);
}

/** What the site offers. The blind test keeps to EXAMPLES, so its pairs stay the same. */
export const GALLERY: { name: string; title: string; strokes: () => Stroke[] }[] = [
  { name: 'Willow pond', title: 'Willows and water lilies', strokes: willowPond },
  { name: 'Water lilies', title: 'Water lilies', strokes: () => EXAMPLES[0].strokes },
  { name: 'Harbour sunrise', title: 'Harbour at sunrise', strokes: () => EXAMPLES[1].strokes },
  { name: 'Poppy field', title: 'Poppy field', strokes: () => EXAMPLES[2].strokes },
];
