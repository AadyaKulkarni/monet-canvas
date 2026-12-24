import { ICONS } from './icons';

/** A pop-up window. The caller fills `body`. Escape, the cross and a click outside all close it. */
export function makeDialog(host: HTMLElement, id: string, title: string): { el: HTMLDialogElement; body: HTMLDivElement } {
  const el = document.createElement('dialog');
  el.id = id;
  el.setAttribute('aria-label', title);
  el.innerHTML = `<header><h2>${title}</h2><button type="button" class="close" aria-label="Close">${ICONS.close}</button></header><div class="dialog-body"></div>`;
  el.querySelector('.close')!.addEventListener('click', () => el.close());
  el.addEventListener('pointerdown', (e) => {
    if (e.target === el) el.close(); // the dimmed area around the window
  });
  host.appendChild(el);
  return { el, body: el.querySelector<HTMLDivElement>('.dialog-body')! };
}
