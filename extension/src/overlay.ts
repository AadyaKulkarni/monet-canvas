import { paintStrokes } from '../../web/src/engine/strokes';
import { PALETTE } from '../../web/src/ui/palette';
import { signed } from '../../web/src/ui/signature';

type Point = { x: number; y: number };
const PAPER = [236, 228, 208];

const CSS = `
  :host { all: initial; }
  .hidden { display: none; }
  canvas { position: fixed; inset: 0; touch-action: none; }
  .live { cursor: crosshair; }
  .bar {
    position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
    display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px;
    width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 8px 12px;
    background: #fffdf7; color: #2b2a26; border: 1px solid #cfc7b2; border-radius: 12px;
    box-shadow: 0 4px 18px rgba(0, 0, 0, 0.25); font: 14px system-ui, sans-serif;
  }
  .swatch { width: 26px; height: 26px; padding: 0; border-radius: 50%; border: 2px solid rgba(0, 0, 0, 0.25); cursor: pointer; }
  .swatch.active { outline: 3px solid #2f6fdf; outline-offset: 1px; }
  .text { font: inherit; color: inherit; padding: 5px 10px; background: #f1ecdd; border: 1px solid #cfc7b2; border-radius: 7px; cursor: pointer; }
  input { width: 90px; }
  .credit { flex-basis: 100%; text-align: center; font-size: 11px; opacity: 0.65; }
  button:focus-visible, input:focus-visible { outline: 3px solid #2f6fdf; outline-offset: 1px; }
`;

/** A see-through sheet over the page. It is fixed to the window and does not scroll with the page. */
export class Overlay {
  private host = document.createElement('div');
  private painting = document.createElement('canvas'); // finished brushwork
  private live = document.createElement('canvas'); // the mark being drawn
  private sketch = document.createElement('canvas'); // flat colours, never shown
  private bar = document.createElement('div');
  private color = PALETTE[1].color;
  private size = 36;
  private points: Point[] = [];
  private on = true;
  private marks = 1;

  constructor() {
    // A closed shadow root keeps the page's styles out, and ours in.
    const root = this.host.attachShadow({ mode: 'closed' });
    this.host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: auto;';
    const style = document.createElement('style');
    style.textContent = CSS;
    this.live.className = 'live';
    this.buildBar();
    root.append(style, this.painting, this.live, this.bar);
    document.documentElement.append(this.host);
    this.resize();

    this.live.addEventListener('pointerdown', (e) => this.down(e));
    this.live.addEventListener('pointermove', (e) => this.move(e));
    this.live.addEventListener('pointerup', () => this.up());
    this.live.addEventListener('pointercancel', () => this.up());
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (this.on && e.key === 'Escape') this.toggle();
    });
  }

  /** Off hides the overlay and gives the page back. The painting is kept until the tab reloads. */
  toggle(): void {
    this.on = !this.on;
    this.host.style.display = this.on ? 'block' : 'none';
  }

  private buildBar(): void {
    this.bar.className = 'bar';
    this.bar.setAttribute('role', 'toolbar');
    this.bar.setAttribute('aria-label', 'Monet cursor');
    const swatches = PALETTE.map((p) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (p.color === this.color ? ' active' : '');
      b.style.background = p.color;
      b.title = p.name;
      b.setAttribute('aria-label', p.name);
      b.onclick = () => {
        this.color = p.color;
        swatches.forEach((s) => s.classList.toggle('active', s === b));
      };
      return b;
    });
    const size = document.createElement('input');
    size.type = 'range';
    size.min = '6';
    size.max = '110';
    size.value = String(this.size);
    size.setAttribute('aria-label', 'Brush size');
    size.oninput = () => (this.size = Number(size.value));
    const button = (text: string, action: () => void) => {
      const b = document.createElement('button');
      b.className = 'text';
      b.textContent = text;
      b.onclick = action;
      return b;
    };
    this.bar.append(
      ...swatches, size,
      button('Clear', () => this.clear()),
      button('Save', () => this.save()),
      button('Turn off', () => this.toggle()),
    );
    const credit = document.createElement('span');
    credit.className = 'credit';
    credit.textContent = '© 2026 Made by Aadya Kulkarni';
    this.bar.append(credit);
  }

  /** Match the window, keeping what is already painted. */
  private resize(): void {
    for (const c of [this.painting, this.live, this.sketch]) {
      const old = document.createElement('canvas');
      old.width = c.width;
      old.height = c.height;
      old.getContext('2d')!.drawImage(c, 0, 0);
      c.width = Math.max(old.width, window.innerWidth);
      c.height = Math.max(old.height, window.innerHeight);
      c.getContext('2d')!.drawImage(old, 0, 0);
    }
  }

  private clear(): void {
    for (const c of [this.painting, this.live, this.sketch]) c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
  }

  private save(): void {
    signed(this.painting).toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'monet-cursor.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    this.live.setPointerCapture(e.pointerId);
    this.points = [{ x: e.clientX, y: e.clientY }];
    this.drawMark(this.live.getContext('2d')!, 0, 0);
  }

  private move(e: PointerEvent): void {
    if (!this.points.length) return;
    this.points.push({ x: e.clientX, y: e.clientY });
    const ctx = this.live.getContext('2d')!;
    ctx.clearRect(0, 0, this.live.width, this.live.height);
    this.drawMark(ctx, 0, 0);
  }

  private up(): void {
    if (!this.points.length) return;
    this.drawMark(this.sketch.getContext('2d')!, 0, 0);
    this.paintMark();
    this.live.getContext('2d')!.clearRect(0, 0, this.live.width, this.live.height);
    this.points = [];
  }

  private drawMark(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, dx: number, dy: number): void {
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    this.points.forEach((p, i) => (i ? ctx.lineTo(p.x - dx, p.y - dy) : ctx.moveTo(p.x - dx, p.y - dy)));
    if (this.points.length === 1) ctx.lineTo(this.points[0].x - dx + 0.01, this.points[0].y - dy);
    ctx.stroke();
  }

  /** Turn the mark just drawn into brushwork, on top of what is already painted. */
  private paintMark(): void {
    const xs = this.points.map((p) => p.x), ys = this.points.map((p) => p.y);
    const pad = this.size / 2 + 24;
    const left = Math.floor(Math.min(...xs) - pad), top = Math.floor(Math.min(...ys) - pad);
    const extent = Math.max(Math.max(...xs) - left, Math.max(...ys) - top) + pad;
    const n = Math.min(512, Math.ceil(extent / 1.5 / 8) * 8); // guide pixels, a multiple of 8
    const size = Math.ceil(extent);

    // Sample the flat colours and this mark's shape at guide size.
    const sample = (draw: (ctx: OffscreenCanvasRenderingContext2D) => void) => {
      const ctx = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!;
      ctx.scale(n / size, n / size);
      draw(ctx);
      return ctx.getImageData(0, 0, n, n).data;
    };
    const colours = sample((ctx) => ctx.drawImage(this.sketch, -left, -top));
    const shape = sample((ctx) => this.drawMark(ctx, left, top));
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(this.color.slice(i, i + 2), 16));

    const guide = new Float32Array(n * n * 3);
    const mask = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) {
      mask[i] = shape[i * 4 + 3] > 127 ? 1 : 0;
      const a = colours[i * 4 + 3] / 255;
      const own = [r, g, b];
      for (let k = 0; k < 3; k++) {
        guide[i * 3 + k] = mask[i] ? own[k] : colours[i * 4 + k] * a + PAPER[k] * (1 - a);
      }
    }
    const patch = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!;
    paintStrokes(patch, guide, n, false, { size, mask, maxWidth: this.size * 0.7, seed: this.marks++ });
    this.painting.getContext('2d')!.drawImage(patch.canvas, left, top);
  }
}
