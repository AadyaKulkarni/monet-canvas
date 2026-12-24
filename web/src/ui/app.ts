import type { Renderer } from '../engine/renderer';
import { DrawingCanvas } from './drawing-canvas';
import { GALLERY, loadStrokes } from './examples';
import { GROUPS } from './swatches';
import { ICONS } from './icons';
import willowThumb from './assets/thumbs/willow.jpg';
import liliesThumb from './assets/thumbs/lilies.jpg';
import harbourThumb from './assets/thumbs/harbour.jpg';
import poppyThumb from './assets/thumbs/poppy.jpg';
import './studio.css';

const WHITE = '#ffffff'; // the eraser: the engine reads pure white as bare paper
const THUMBS = [willowThumb, liliesThumb, harbourThumb, poppyThumb]; // same order as GALLERY

// Dark mode: the Japanese bridge at Giverny. Light mode: a sunrise on water.
const LOGOS = `
  <svg class="logo logo-dark" viewBox="0 0 56 38" aria-hidden="true" fill="none" stroke="#d9bd85" stroke-width="1.6" stroke-linecap="round">
    <path d="M2 27Q28 5 54 27M2 19Q28 -3 54 19M10 13.3V21.3M19 9.3V17.3M28 8V16M37 9.3V17.3M46 13.3V21.3"/><path d="M11 31h12M31 31h9M18 35h16" opacity="0.6"/>
  </svg>
  <svg class="logo logo-light" viewBox="0 0 34 38" aria-hidden="true">
    <circle cx="19" cy="11" r="8" fill="#d9632f"/>
    <path d="M2 23h13M20 23h11M7 28h20M13 33h12" fill="none" stroke="#2c5566" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 26h7M18 31h3" fill="none" stroke="#d9632f" stroke-width="2" stroke-linecap="round"/>
  </svg>`;

const tool = (id: string, icon: string, text: string, extra = '') =>
  `<button type="button" id="${id}" class="tool" ${extra}>${icon}<span>${text}</span></button>`;

export async function mountApp(root: HTMLElement, renderer: Renderer): Promise<void> {
  let dab = 0;
  const palette = GROUPS.map((g) => `
    <div class="group" role="group" aria-label="${g.name}">
      <div class="dabs">${g.colours.map(([name, color]) =>
        `<button type="button" class="dab" style="--i:${dab++}" data-color="${color}" data-name="${name}" aria-label="${name}" aria-pressed="false"><i></i></button>`).join('')}
      </div>
      <span>${g.name}</span>
    </div>`).join('');

  root.innerHTML = `
    <div class="studio">
      <header class="brand">${LOGOS}<h1>Monet Canvas</h1></header>
      <p class="tag">Paint rough shapes and colours. They become a Monet-style painting as you draw, entirely on your device.</p>
      <div class="tools" role="toolbar" aria-label="Tools">
        ${tool('brush', ICONS.brush, 'Brush', 'aria-pressed="true"')}
        <label class="size">Size <input id="size" type="range" min="2" max="60" value="24" aria-label="Brush size" /></label>
        ${tool('eraser', ICONS.eraser, 'Eraser', 'aria-pressed="false"')}
        ${tool('undo', ICONS.undo, 'Undo', 'title="Undo (Ctrl+Z)"')}
        ${tool('clear', ICONS.clear, 'Clear', 'title="Clear the sketch. Undo brings it back."')}
        ${tool('save', ICONS.save, 'Save', 'title="Save the painting"')}
        ${tool('theme', '', '')}
      </div>
      <section class="examples" id="examples" aria-label="Examples"><h2>Examples</h2><div></div></section>
      <main class="panes">
        <figure>
          <div class="frame"><div class="stage" id="draw-host"><div class="linen"></div><div class="brush-cursor" id="cursor" hidden></div></div></div>
          <figcaption>Your sketch</figcaption>
        </figure>
        <figure>
          <div class="frame"><div class="stage">
            <canvas id="out" width="768" height="768" role="img" aria-label="The painting made from your sketch"></canvas>
            <canvas id="ghost" width="768" height="768" aria-hidden="true"></canvas>
            <p class="loading" id="loading">Mixing the paints…<span>Loading the painting model, about 7 MB</span></p>
          </div></div>
          <figcaption id="caption">In Monet's light</figcaption>
        </figure>
      </main>
      <aside class="wall-label"><strong id="title">Untitled</strong><span>After your sketch, in the manner of Monet. Painted on your device, 2026.</span></aside>
      <section class="tray" id="swatches" aria-label="Palette">
        ${palette}
        <label class="group mix"><span class="mix-button">${ICONS.mix}<input id="custom" type="color" value="#7a5c8e" aria-label="Mix your own colour" /></span><span>Mix</span></label>
      </section>
      <footer class="meta">
        <details id="details"><summary id="summary">Details</summary><p id="status" role="status">Loading the painting model…</p></details>
        <span>© 2026 Made by <a href="https://github.com/AadyaKulkarni" target="_blank" rel="noopener">Aadya Kulkarni</a></span>
      </footer>
    </div>
  `;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const drawing = new DrawingCanvas(512);
  drawing.size = 48;
  $('draw-host').prepend(drawing.canvas);

  const outCanvas = $<HTMLCanvasElement>('out');
  const outCtx = outCanvas.getContext('2d')!;
  const ghost = $<HTMLCanvasElement>('ghost');
  const status = $('status');
  const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

  function showBlank(): void {
    outCtx.fillStyle = '#ece4d0';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  }
  showBlank();

  // A finished painting fades in over the one before it.
  function keepGhost(): void {
    if (stillness.matches) return;
    ghost.getContext('2d')!.drawImage(outCanvas, 0, 0);
  }
  function fadeGhost(): void {
    if (stillness.matches) return;
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
  }

  // Colours and the two drawing tools
  const dabs = [...root.querySelectorAll<HTMLButtonElement>('.dab')];
  const brush = $<HTMLButtonElement>('brush');
  const eraser = $<HTMLButtonElement>('eraser');
  const custom = $<HTMLInputElement>('custom');
  let paintColour = '';
  const use = (colour: string) => {
    drawing.color = colour;
    const erasing = colour === WHITE;
    if (!erasing) paintColour = colour;
    brush.setAttribute('aria-pressed', String(!erasing));
    eraser.setAttribute('aria-pressed', String(erasing));
    dabs.forEach((d) => d.setAttribute('aria-pressed', String(!erasing && d.dataset.color === colour)));
    custom.closest('.mix')!.classList.toggle('chosen', !erasing && !dabs.some((d) => d.dataset.color === colour));
  };
  dabs.forEach((d) => d.addEventListener('click', () => use(d.dataset.color!)));
  custom.addEventListener('input', () => use(custom.value));
  brush.addEventListener('click', () => use(paintColour));
  eraser.addEventListener('click', () => use(WHITE));
  use('#4f8fa3');

  // The cursor shows the brush at its real size and colour.
  const cursor = $('cursor');
  let pointer: { x: number; y: number } | null = null;
  const showCursor = () => {
    cursor.hidden = !pointer;
    if (!pointer) return;
    const across = (drawing.size * drawing.canvas.clientWidth) / drawing.canvas.width;
    Object.assign(cursor.style, { left: `${pointer.x}px`, top: `${pointer.y}px`, width: `${across}px`, height: `${across}px` });
    cursor.style.setProperty('--paint', drawing.color);
  };
  const track = (e: PointerEvent) => {
    pointer = e.pointerType === 'touch' ? null : { x: e.offsetX, y: e.offsetY };
    showCursor();
  };
  drawing.canvas.addEventListener('pointermove', track);
  drawing.canvas.addEventListener('pointerdown', track);
  drawing.canvas.addEventListener('pointerleave', () => {
    pointer = null;
    showCursor();
  });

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
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      drawing.undo();
    }
  });

  // Light and dark. The page's <head> has already chosen one.
  const theme = $<HTMLButtonElement>('theme');
  const showTheme = () => {
    const dark = document.documentElement.dataset.theme !== 'light';
    theme.innerHTML = `${dark ? ICONS.sun : ICONS.moon}<span>${dark ? 'Light' : 'Dark'}</span>`;
    theme.title = `Switch to ${dark ? 'light' : 'dark'} mode`;
    theme.setAttribute('aria-label', theme.title);
  };
  theme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Private windows may refuse. The choice then lasts until the page closes.
    }
    showTheme();
  });
  showTheme();

  // Examples, and the label that names what is on the wall
  const name = (title: string | null) => {
    $('title').textContent = title ?? 'Untitled';
    $('caption').dataset.title = title ?? '';
    $('caption').textContent = title && document.documentElement.dataset.theme === 'light'
      ? `${title}, after your sketch` : "In Monet's light";
  };
  theme.addEventListener('click', () => name($('caption').dataset.title || null));
  GALLERY.forEach((ex, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = ex.name;
    b.setAttribute('aria-label', `${ex.name} example`);
    b.innerHTML = `<img src="${THUMBS[i]}" alt="" width="176" height="176" />`;
    b.addEventListener('click', () => {
      name(ex.title);
      loadStrokes(drawing, ex.strokes());
    });
    $('examples').querySelector('div')!.appendChild(b);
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
        const draft = drawing.active;
        const out = await renderer.render(drawing.getImageData(), draft);
        if (out.image) {
          if (!draft) keepGhost();
          outCtx.drawImage(out.image, 0, 0, outCanvas.width, outCanvas.height);
          out.image.close();
          if (!draft) fadeGhost();
          status.textContent = `${engine} · model ${out.modelMs.toFixed(0)} ms · brushwork ${out.strokeMs.toFixed(0)} ms · total ${(out.totalMs ?? 0).toFixed(0)} ms`;
        } else {
          showBlank();
        }
      }
    } catch (e) {
      $<HTMLDetailsElement>('details').open = true;
      status.textContent = 'Painting failed: ' + (e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  }
  drawing.onChange = () => {
    if (drawing.active) name(null); // the picture is your own now
    showCursor();
    void refresh();
  };

  const ready = await renderer.init();
  if (ready.error) console.error(ready.error);
  engine = ready.backend
    ? `Running on your device (${ready.backend === 'webgpu' ? 'WebGPU' : 'WebAssembly'})`
    : 'The model could not load, so this is brushwork only';
  status.textContent = engine;
  if (!ready.backend) $('summary').textContent = 'Details (painting without the model)';
  $('loading').remove();
  busy = false;
  void refresh();
}
