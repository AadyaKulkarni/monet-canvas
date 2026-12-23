import type { Renderer } from '../engine/renderer';
import { DrawingCanvas } from './drawing-canvas';
import { EXAMPLES, loadExample } from './examples';

const PALETTE = [
  { name: 'Sky blue', color: '#8fb8de' },
  { name: 'Water', color: '#4f8fa3' },
  { name: 'Lily green', color: '#6a9a5b' },
  { name: 'Deep green', color: '#3d6b45' },
  { name: 'Pink', color: '#e3a0b8' },
  { name: 'Lilac', color: '#a99ad1' },
  { name: 'Yellow', color: '#e8d27a' },
  { name: 'Orange', color: '#e09a5a' },
  { name: 'Poppy red', color: '#c8452f' },
  { name: 'Eraser (white)', color: '#ffffff' },
];

export async function mountApp(root: HTMLElement, renderer: Renderer): Promise<void> {
  root.innerHTML = `
    <header>
      <h1>Monet Canvas</h1>
      <p class="tag">Paint rough shapes and colours. They become a Monet-style painting as you draw, entirely on your device.</p>
    </header>
    <section class="toolbar">
      <div class="swatches" id="swatches"></div>
      <label class="tool">Custom <input id="custom" type="color" value="#7a5c8e" /></label>
      <label class="tool">Brush <input id="size" type="range" min="2" max="60" value="24" /></label>
      <button id="undo" type="button">Undo</button>
      <button id="clear" type="button">Clear</button>
      <button id="save" type="button">Save painting</button>
    </section>
    <section class="toolbar" id="examples"><span>Try an example:</span></section>
    <section class="panes">
      <figure><div id="draw-host"></div><figcaption>Your sketch</figcaption></figure>
      <figure><canvas id="out" width="768" height="768" role="img" aria-label="The painting made from your sketch"></canvas><figcaption>Your painting</figcaption></figure>
    </section>
    <p id="status" role="status">Loading the painting model (about 7 MB)…</p>
  `;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const drawing = new DrawingCanvas(512);
  drawing.size = 48;
  $('draw-host').appendChild(drawing.canvas);

  const outCanvas = $<HTMLCanvasElement>('out');
  const outCtx = outCanvas.getContext('2d')!;
  const status = $('status');

  function showBlank(): void {
    outCtx.fillStyle = '#ece4d0';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  }
  showBlank();

  // Colours
  const swatchHost = $('swatches');
  const pick = (color: string, el: HTMLElement | null) => {
    drawing.color = color;
    swatchHost.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', s === el);
      s.setAttribute('aria-pressed', String(s === el));
    });
  };
  PALETTE.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = p.color;
    b.title = p.name;
    b.setAttribute('aria-label', p.name);
    b.addEventListener('click', () => pick(p.color, b));
    swatchHost.appendChild(b);
    if (i === 1) pick(p.color, b);
  });
  $<HTMLInputElement>('custom').addEventListener('input', (e) => pick((e.target as HTMLInputElement).value, null));

  // Controls
  $<HTMLInputElement>('size').addEventListener('input', (e) => {
    drawing.size = Number((e.target as HTMLInputElement).value) * 2; // the sketch is 512 px, sizes are for 256
  });
  $('undo').addEventListener('click', () => drawing.undo());
  $('clear').addEventListener('click', () => drawing.clear());
  $('save').addEventListener('click', () => {
    outCanvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'monet-canvas.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  });
  EXAMPLES.forEach((ex, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = ex.name;
    b.addEventListener('click', () => loadExample(drawing, i));
    $('examples').appendChild(b);
  });
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      drawing.undo();
    }
  });

  // Render loop: quick drafts mid-stroke, full quality when the brush lifts. One render at a time. Changes made meanwhile trigger one more.
  let busy = true; // until the model is ready
  let dirty = false;
  let engine = '';

  async function refresh(): Promise<void> {
    dirty = true;
    if (busy) return;
    busy = true;
    try {
      while (dirty) {
        dirty = false;
        const out = await renderer.render(drawing.getImageData(), drawing.active);
        if (out.image) {
          outCtx.drawImage(out.image, 0, 0, outCanvas.width, outCanvas.height);
          out.image.close();
          status.textContent = `${engine} · model ${out.modelMs.toFixed(0)} ms · brushwork ${out.strokeMs.toFixed(0)} ms`;
        } else {
          showBlank();
        }
      }
    } catch (e) {
      status.textContent = 'Painting failed: ' + (e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  }
  drawing.onChange = () => void refresh();

  const ready = await renderer.init();
  if (ready.error) console.error(ready.error);
  engine = ready.backend
    ? `Running on your device (${ready.backend === 'webgpu' ? 'WebGPU' : 'WebAssembly'})`
    : 'The model could not load, so this is brushwork only';
  status.textContent = engine;
  busy = false;
  void refresh();
}
