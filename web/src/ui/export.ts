import { makeDialog } from './dialog';
import { ICONS } from './icons';

const SHAPES = [
  { id: 'square', label: 'Square', w: 768, h: 768 },
  { id: '4x5', label: '4:5 portrait', w: 1080, h: 1350 },
  { id: '9x16', label: '9:16 phone', w: 1080, h: 1920 },
  { id: '16x9', label: '16:9 wide', w: 1920, h: 1080 },
  { id: '3x2', label: '3:2 print', w: 1800, h: 1200 },
];

/** Draw the square painting into another shape: whole on a mat, or filling the frame. */
export function compose(out: HTMLCanvasElement, painting: HTMLCanvasElement, w: number, h: number, mat: boolean): void {
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  if (w === h) {
    ctx.drawImage(painting, 0, 0, w, h); // the painting itself
  } else if (mat) {
    const side = Math.round(Math.min(w, h) * 0.86);
    const x = Math.round((w - side) / 2);
    const y = Math.round((h - side) / 2);
    ctx.fillStyle = '#f4f0e6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#cbbf9f';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 12, y - 12, side + 24, side + 24);
    ctx.drawImage(painting, x, y, side, side);
  } else {
    const scale = Math.max(w / painting.width, h / painting.height);
    const dw = painting.width * scale;
    const dh = painting.height * scale;
    ctx.drawImage(painting, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
}

export function makeExporter(host: HTMLElement, painting: HTMLCanvasElement): () => void {
  const { el, body } = makeDialog(host, 'export', 'Save the painting');
  body.innerHTML = `
    <fieldset><legend>Shape</legend>${SHAPES.map((s, i) =>
      `<label><input type="radio" name="shape" value="${s.id}" ${i ? '' : 'checked'} /> ${s.label}</label>`).join('')}
    </fieldset>
    <fieldset id="fit"><legend>Fit</legend>
      <label><input type="radio" name="fit" value="mat" checked /> Whole painting on a mat</label>
      <label><input type="radio" name="fit" value="fill" /> Fill the shape (crops and enlarges)</label>
    </fieldset>
    <canvas id="preview" role="img" aria-label="What the saved picture will look like"></canvas>
    <p id="pixels"></p>
    <div class="actions"><button type="button" class="primary" id="download">${ICONS.download}<span>Download</span></button></div>
  `;
  const preview = body.querySelector<HTMLCanvasElement>('#preview')!;
  const chosen = (name: string) => body.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
  const shape = () => SHAPES.find((s) => s.id === chosen('shape'))!;
  const show = () => {
    const s = shape();
    compose(preview, painting, s.w, s.h, chosen('fit') === 'mat');
    body.querySelector<HTMLFieldSetElement>('#fit')!.disabled = s.id === 'square';
    body.querySelector('#pixels')!.textContent = `${s.w} × ${s.h} pixels, PNG`;
  };
  body.addEventListener('change', show);
  body.querySelector('#download')!.addEventListener('click', () => {
    const s = shape();
    preview.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = s.id === 'square' ? 'monet-canvas.png' : `monet-canvas-${s.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      el.close();
    });
  });
  return () => {
    show();
    el.showModal();
  };
}
