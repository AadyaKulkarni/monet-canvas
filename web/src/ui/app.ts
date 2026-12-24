import type { Renderer } from '../engine/renderer';
import type { Mode } from '../engine/renderer';
import { DrawingCanvas, type Tool } from './drawing-canvas';
import { makeDialog } from './dialog';
import { makeExporter } from './export';
import { keepPainting, makeGallery } from './gallery';
import { makeMixer } from './mixer';
import { GALLERY, loadStrokes } from './examples';
import { GROUPS } from './swatches';
import { ICONS } from './icons';
import willowThumb from './assets/thumbs/willow.jpg';
import liliesThumb from './assets/thumbs/lilies.jpg';
import harbourThumb from './assets/thumbs/harbour.jpg';
import poppyThumb from './assets/thumbs/poppy.jpg';
import './studio.css';

const DRAW_TOOLS: [Tool, string, string][] = [
  ['brush', 'Brush', 'Brush'],
  ['line', 'Line', 'Straight line'],
  ['rect', 'Box', 'Rectangle'],
  ['ellipse', 'Oval', 'Oval'],
  ['fill', 'Fill', 'Fill an area with colour'],
  ['pick', 'Pick', 'Pick up a colour from your sketch'],
];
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
  let mode: Mode = 'both';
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
      <div class="tools" role="toolbar" aria-label="Painting actions">
        ${tool('undo', ICONS.undo, 'Undo', 'title="Undo (Ctrl+Z)"')}
        ${tool('redo', ICONS.redo, 'Redo', 'title="Redo (Ctrl+Y)"')}
        ${tool('clear', ICONS.clear, 'Clear', 'title="Clear the sketch. Undo brings it back."')}
        ${tool('open', ICONS.open, 'Open', 'title="Paint from a photo or picture. It stays on your device."')}
        ${tool('keep', ICONS.keep, 'Keep', 'title="Keep this painting in My paintings"')}
        ${tool('paintings', ICONS.paintings, 'Gallery', 'title="My paintings"')}
        ${tool('save', ICONS.save, 'Save', 'title="Save the painting as a picture"')}
        ${tool('theme', '', '')}
        <input id="file" type="file" accept="image/*" hidden />
      </div>
      <div class="box" role="toolbar" aria-label="Drawing tools">
        ${DRAW_TOOLS.map(([id, label, title]) => tool(id, ICONS[id], label, `title="${title}" aria-pressed="false" data-tool`)).join('')}
        ${tool('eraser', ICONS.eraser, 'Eraser', 'aria-pressed="false"')}
        <label class="size">Size <input id="size" type="range" min="2" max="60" value="24" aria-label="Brush size" /></label>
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
          <figcaption><span id="caption">In Monet's light</span>
            <button type="button" id="model" aria-pressed="true" title="Turn the colour model off to see the hand-written brushwork alone">AI colour: on</button>
          </figcaption>
        </figure>
      </main>
      <aside class="wall-label"><strong id="title">Untitled</strong><span>After your sketch, in the manner of Monet. Painted on your device, 2026.</span></aside>
      <section class="tray" id="swatches" aria-label="Palette">
        ${palette}
        <div class="group mix"><button type="button" id="mix" class="mix-button" aria-label="Mix your own colour" aria-haspopup="dialog">${ICONS.mix}</button><span>Mix</span></div>
      </section>
      <footer class="meta">
        <details id="details"><summary id="summary">Details</summary><p id="status" role="status">Loading the painting model…</p></details>
        <button type="button" id="how" class="link">How it paints</button>
        <span>© 2026 Made by <a href="https://github.com/AadyaKulkarni" target="_blank" rel="noopener">Aadya Kulkarni</a></span>
      </footer>
      <p class="toast" id="toast" role="status"></p>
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
  // The cursor shows the brush at its real size and colour.
  const cursor = $('cursor');
  let pointer: { x: number; y: number } | null = null;
  const showCursor = () => {
    // Shapes, fill and pick use a cross instead of the round brush.
    cursor.hidden = !pointer || drawing.tool !== 'brush';
    if (cursor.hidden || !pointer) return;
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

  const dabs = [...root.querySelectorAll<HTMLButtonElement>('.dab')];
  const eraser = $<HTMLButtonElement>('eraser');
  const toolButtons = DRAW_TOOLS.map(([id]) => $<HTMLButtonElement>(id));
  let paintColour = '';
  const marks = () => {
    const erasing = drawing.color === WHITE;
    drawing.canvas.classList.toggle('freehand', drawing.tool === 'brush');
    if (drawing.tool !== 'brush') cursor.hidden = true;
    toolButtons.forEach((b) => {
      const on = b.id === drawing.tool && !(erasing && b.id === 'brush');
      b.setAttribute('aria-pressed', String(on));
    });
    eraser.setAttribute('aria-pressed', String(erasing));
  };
  const pickTool = (t: Tool) => {
    drawing.tool = t;
    marks();
  };
  const use = (colour: string) => {
    drawing.color = colour;
    const erasing = colour === WHITE;
    if (!erasing) paintColour = colour;
    if (drawing.tool === 'pick') drawing.tool = 'brush';
    dabs.forEach((d) => d.setAttribute('aria-pressed', String(!erasing && d.dataset.color === colour)));
    const mixed = !erasing && !dabs.some((d) => d.dataset.color === colour);
    $('mix').closest('.mix')!.classList.toggle('chosen', mixed);
    $('mix').style.background = mixed ? colour : '';
    marks();
    showCursor();
  };
  // Choosing a paint puts the eraser down, so a brush or shape is in hand again.
  dabs.forEach((d) => d.addEventListener('click', () => use(d.dataset.color!)));
  toolButtons.forEach((button) =>
    button.addEventListener('click', () => {
      if (drawing.color === WHITE && button.id === 'brush') use(paintColour);
      pickTool(button.id as Tool);
    }),
  );
  eraser.addEventListener('click', () => {
    if (drawing.color === WHITE) return use(paintColour);
    if (drawing.tool === 'pick') drawing.tool = 'brush';
    use(WHITE);
  });
  drawing.onPick = (colour) => {
    pickTool('brush');
    use(colour);
  };
  use('#4f8fa3');
  const studio = root.querySelector<HTMLElement>('.studio')!;
  const openMixer = makeMixer(studio, use);
  $('mix').addEventListener('click', openMixer);

  // Controls
  $<HTMLInputElement>('size').addEventListener('input', (e) => {
    drawing.size = Number((e.target as HTMLInputElement).value) * 2; // the sketch is 512 px, sizes are for 256
  });
  $('undo').addEventListener('click', () => drawing.undo());
  $('clear').addEventListener('click', () => drawing.clear());
  $('redo').addEventListener('click', () => drawing.redo());
  const openExport = makeExporter(studio, outCanvas);
  $('save').addEventListener('click', openExport);

  const file = $<HTMLInputElement>('file');
  $('open').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    try {
      const picture = await createImageBitmap(chosen);
      name(chosen.name.replace(/\.[^.]+$/, ''));
      drawing.load(picture, picture.width, picture.height);
      picture.close();
    } catch {
      say('That file is not a picture this browser can open.');
    }
  });

  const openGallery = makeGallery(studio, async (kept) => {
    const picture = await createImageBitmap(kept.sketch);
    name(kept.title === 'Untitled' ? null : kept.title);
    drawing.load(picture, picture.width, picture.height);
    picture.close();
  });
  $('paintings').addEventListener('click', () => void openGallery());
  $('keep').addEventListener('click', async () => {
    const blob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no()), 'image/png'));
    try {
      while (busy || dirty) await new Promise((r) => setTimeout(r, 50)); // wait for the painting to catch up
      await keepPainting({ title: $('title').textContent!, created: Date.now(), sketch: await blob(drawing.canvas), painting: await blob(outCanvas) });
      say('Kept in My paintings.');
    } catch {
      say('This browser would not keep it. Use Save instead.');
    }
  });

  // A short message that reads itself out and then goes.
  let fading = 0;
  function say(message: string): void {
    $('toast').textContent = message;
    clearTimeout(fading);
    fading = window.setTimeout(() => ($('toast').textContent = ''), 3500);
  }

  $('model').addEventListener('click', () => {
    mode = mode === 'both' ? 'brushwork' : 'both';
    $('model').setAttribute('aria-pressed', String(mode === 'both'));
    $('model').textContent = `AI colour: ${mode === 'both' ? 'on' : 'off'}`;
    void refresh();
  });

  const how = makeDialog(studio, 'how-dialog', 'How it paints');
  how.body.innerHTML = `
    <p>You choose the picture: where things go and what colour they are.</p>
    <p>The brushstrokes are ordinary hand-written code. It lays thousands of short strokes that follow your shapes.</p>
    <p>A small neural network, trained on Monet's paintings, only adjusts colour and light. Turn "AI colour" off to see the difference.</p>
    <p>Everything runs on your device. Your sketches and photos are not uploaded.</p>`;
  $('how').addEventListener('click', () => how.el.showModal());

  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) drawing.undo();
    else if (key === 'y' || (key === 'z' && e.shiftKey)) drawing.redo();
    else return;
    e.preventDefault();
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
  };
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
        const out = await renderer.render(drawing.getImageData(), draft, mode);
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
