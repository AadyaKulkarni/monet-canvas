/** A copy of the painting with the maker's name in the bottom-right corner, for saving. */
export function signed(painting: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = painting.width;
  copy.height = painting.height;
  const ctx = copy.getContext('2d')!;
  ctx.drawImage(painting, 0, 0);
  const size = Math.max(12, Math.min(18, Math.round(painting.width / 48)));
  ctx.font = `italic ${size}px Georgia, serif`;
  ctx.textAlign = 'right';
  // A dark edge under light letters stays readable on any colour, and on a see-through background.
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(30, 28, 24, 0.55)';
  ctx.fillStyle = 'rgba(255, 253, 247, 0.92)';
  const text = 'Made by Aadya Kulkarni';
  ctx.strokeText(text, painting.width - size, painting.height - size);
  ctx.fillText(text, painting.width - size, painting.height - size);
  return copy;
}
