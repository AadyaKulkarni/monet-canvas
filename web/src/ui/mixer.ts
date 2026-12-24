import { makeDialog } from './dialog';
import { mixPaints, type Part } from './mix';
import { GROUPS } from './swatches';

const SAVED = 'my-mixes';
const BASE: [string, string][] = [...GROUPS.flatMap((g) => g.colours as [string, string][]), ['White', '#fbfbfb'], ['Black', '#22262b']];

function readSaved(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED) ?? '[]');
    return Array.isArray(list) ? list.filter((c) => /^#[0-9a-f]{6}$/.test(c)) : [];
  } catch {
    return [];
  }
}

/** The mixing well: drop parts of paint in, see the colour, paint with it, keep it for later. */
export function makeMixer(host: HTMLElement, use: (colour: string) => void): () => void {
  const { el, body } = makeDialog(host, 'mixer', 'Mixing well');
  body.innerHTML = `
    <p>Tap a paint to add one part of it. Tap it again for more.</p>
    <div class="chips" id="base"></div>
    <div class="well-row">
      <div class="well" id="well" role="img" aria-label="The mixed colour"></div>
      <ul id="recipe"></ul>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="use-mix">Paint with this</button>
      <button type="button" id="keep-mix">Keep this mix</button>
      <button type="button" id="empty-mix">Empty the well</button>
      <label class="any">Any colour <input type="color" id="custom" value="#7a5c8e" /></label>
    </div>
    <h3>Your mixes</h3>
    <div class="chips" id="saved"></div>
  `;
  const $ = <T extends HTMLElement>(id: string) => body.querySelector<T>('#' + id)!;
  const recipe: (Part & { name: string })[] = [];
  let saved = readSaved();
  const mixed = () => (recipe.length ? mixPaints(recipe) : null);

  const chip = (colour: string, label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.style.background = colour;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  };

  function show(): void {
    const colour = mixed();
    $('well').style.background = colour ?? 'transparent';
    $('recipe').replaceChildren(
      ...recipe.map((p, i) => {
        const li = document.createElement('li');
        li.textContent = `${p.parts} × ${p.name} `;
        const less = document.createElement('button');
        less.type = 'button';
        less.textContent = '−';
        less.setAttribute('aria-label', `One part less ${p.name}`);
        less.addEventListener('click', () => {
          if (--p.parts === 0) recipe.splice(i, 1);
          show();
        });
        li.appendChild(less);
        return li;
      }),
    );
    for (const id of ['use-mix', 'keep-mix', 'empty-mix']) $<HTMLButtonElement>(id).disabled = !colour;
    $('saved').replaceChildren(
      ...saved.map((c) => chip(c, `Your mix ${c}`, () => pick(c))),
    );
    if (!saved.length) $('saved').textContent = 'Mixes you keep appear here.';
  }

  function pick(colour: string): void {
    use(colour);
    el.close();
  }

  $('base').replaceChildren(
    ...BASE.map(([name, colour]) =>
      chip(colour, `Add ${name}`, () => {
        const part = recipe.find((p) => p.name === name);
        if (part) part.parts++;
        else recipe.push({ name, colour, parts: 1 });
        show();
      }),
    ),
  );
  $('use-mix').addEventListener('click', () => pick(mixed()!));
  $('keep-mix').addEventListener('click', () => {
    const colour = mixed()!;
    saved = [colour, ...saved.filter((c) => c !== colour)].slice(0, 24);
    try {
      localStorage.setItem(SAVED, JSON.stringify(saved));
    } catch {
      // Private windows may refuse. The mix then lasts until the page closes.
    }
    show();
  });
  $('empty-mix').addEventListener('click', () => {
    recipe.length = 0;
    show();
  });
  $<HTMLInputElement>('custom').addEventListener('input', (e) => use((e.target as HTMLInputElement).value));
  show();
  return () => el.showModal();
}
