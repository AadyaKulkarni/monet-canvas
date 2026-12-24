type Point = { x: number; y: number };

export type Tool = 'brush' | 'line' | 'rect' | 'ellipse' | 'fill' | 'pick';

export class DrawingCanvas {
  readonly canvas: HTMLCanvasElement;
  color = '#4f8fa3';
  size = 16;
  tool: Tool = 'brush';
  onChange: () => void = () => {};
  /** Called with the colour under the pointer when the tool is `pick`. */
  onPick: (colour: string) => void = () => {};

  private ctx: CanvasRenderingContext2D;
  private undoStack: ImageData[] = [];
  private redoStack: ImageData[] = [];
  private before: ImageData | null = null; // the sketch as it was when a shape was started
  private start: Point | null = null;
  private drawing = false;
  private last: Point | null = null;

  constructor(resolution = 256) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = resolution;
    this.canvas.height = resolution;
    this.canvas.className = 'draw-canvas';
    this.canvas.setAttribute('aria-label', 'Sketch area. Draw here with a mouse, pen or finger.');
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D canvas not supported');
    this.ctx = ctx;
    this.fillWhite();

    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointerup', () => this.onUp());
    this.canvas.addEventListener('pointercancel', () => this.onUp());
  }

  /** True while a stroke is being drawn. */
  get active(): boolean {
    return this.drawing;
  }

  getImageData(): ImageData {
    return this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
  }

  undo(): void {
    const prev = this.undoStack.pop();
    if (!prev || this.drawing) return;
    this.redoStack.push(this.getImageData());
    this.ctx.putImageData(prev, 0, 0);
    this.onChange();
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next || this.drawing) return;
    this.undoStack.push(this.getImageData());
    this.ctx.putImageData(next, 0, 0);
    this.onChange();
  }

  /** Put a picture on the paper, cropped to a square. Can be undone. */
  load(image: CanvasImageSource, width: number, height: number): void {
    this.pushUndo();
    this.fillWhite();
    const side = Math.min(width, height);
    this.ctx.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, this.canvas.width, this.canvas.height);
    // Pure white means bare paper to the painter, so a picture's whites become very nearly white.
    const data = this.getImageData();
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) d[i + 2] = 250;
    }
    this.ctx.putImageData(data, 0, 0);
    this.onChange();
  }

  clear(): void {
    this.pushUndo();
    this.fillWhite();
    this.onChange();
  }

  /** Replace the drawing with ready-made strokes. Can be undone. */
  replace(strokes: { color: string; size: number; points: number[] }[]): void {
    this.pushUndo();
    this.fillWhite();
    for (const s of strokes) {
      this.setStroke(s.color, s.size);
      this.ctx.beginPath();
      this.ctx.moveTo(s.points[0], s.points[1]);
      for (let i = 2; i < s.points.length; i += 2) this.ctx.lineTo(s.points[i], s.points[i + 1]);
      this.ctx.stroke();
    }
    this.onChange();
  }

  private setStroke(color: string, size: number): void {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = size;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  private fillWhite(): void {
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private pushUndo(): void {
    this.redoStack = [];
    this.undoStack.push(this.getImageData());
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  // Convert screen coordinates to canvas pixels (the canvas is scaled by CSS).
  private pos(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * this.canvas.width) / r.width,
      y: ((e.clientY - r.top) * this.canvas.height) / r.height,
    };
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0 || !e.isPrimary) return;
    const p = this.pos(e);
    if (this.tool === 'pick') {
      const [r, g, b] = this.ctx.getImageData(clamp(p.x, this.canvas.width), clamp(p.y, this.canvas.height), 1, 1).data;
      this.onPick('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
      return;
    }
    if (this.tool === 'fill') {
      this.pushUndo();
      this.flood(clamp(p.x, this.canvas.width), clamp(p.y, this.canvas.height));
      this.onChange();
      return;
    }
    this.canvas.setPointerCapture(e.pointerId);
    this.pushUndo();
    this.drawing = true;
    this.last = this.start = p;
    this.before = this.tool === 'brush' ? null : this.undoStack[this.undoStack.length - 1];
    this.ctx.fillStyle = this.color;
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, this.size / 2, 0, Math.PI * 2);
    this.ctx.fill();
    this.onChange();
  }

  private onMove(e: PointerEvent): void {
    if (!this.drawing || !this.last) return;
    const p = this.pos(e);
    this.setStroke(this.color, this.size);
    if (this.before && this.start) {
      // A shape is redrawn from the start point each time the pointer moves.
      this.ctx.putImageData(this.before, 0, 0);
      const a = this.start;
      this.ctx.beginPath();
      if (this.tool === 'line') {
        this.ctx.moveTo(a.x, a.y);
        this.ctx.lineTo(p.x, p.y);
      } else if (this.tool === 'rect') {
        this.ctx.rect(Math.min(a.x, p.x), Math.min(a.y, p.y), Math.abs(p.x - a.x), Math.abs(p.y - a.y));
      } else {
        this.ctx.ellipse((a.x + p.x) / 2, (a.y + p.y) / 2, Math.abs(p.x - a.x) / 2, Math.abs(p.y - a.y) / 2, 0, 0, Math.PI * 2);
      }
      this.ctx.stroke();
    } else {
      this.ctx.beginPath();
      this.ctx.moveTo(this.last.x, this.last.y);
      this.ctx.lineTo(p.x, p.y);
      this.ctx.stroke();
    }
    this.last = p;
    this.onChange();
  }

  private onUp(): void {
    if (!this.drawing) return;
    this.drawing = false;
    this.last = this.start = this.before = null;
    this.onChange();
  }

  // Fill the patch of like colour around (x, y), then one pixel more to cover soft edges.
  private flood(x: number, y: number): void {
    const { width: w, height: h } = this.canvas;
    const data = this.getImageData();
    const d = data.data;
    const at = (y * w + x) * 4;
    const from = [d[at], d[at + 1], d[at + 2]];
    const to = [1, 3, 5].map((i) => parseInt(this.color.slice(i, i + 2), 16));
    const like = (i: number) =>
      Math.abs(d[i * 4] - from[0]) + Math.abs(d[i * 4 + 1] - from[1]) + Math.abs(d[i * 4 + 2] - from[2]) <= 48;
    const inside = new Uint8Array(w * h);
    const stack = [y * w + x];
    inside[stack[0]] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const col = i % w;
      for (const n of [col > 0 ? i - 1 : -1, col < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (n >= 0 && n < w * h && !inside[n] && like(n)) {
          inside[n] = 1;
          stack.push(n);
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      const col = i % w;
      if (inside[i] || (col > 0 && inside[i - 1]) || (col < w - 1 && inside[i + 1]) || inside[i - w] || inside[i + w]) {
        d[i * 4] = to[0];
        d[i * 4 + 1] = to[1];
        d[i * 4 + 2] = to[2];
      }
    }
    this.ctx.putImageData(data, 0, 0);
  }
}

const clamp = (v: number, size: number) => Math.max(0, Math.min(size - 1, Math.floor(v)));
