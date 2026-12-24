// "My paintings": kept in this browser only. Nothing is uploaded and there is no account.
import { makeDialog } from './dialog';

export type Kept = { id?: number; title: string; created: number; sketch: Blob; painting: Blob };

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('monet-canvas', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('paintings', { keyPath: 'id', autoIncrement: true });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('paintings', mode);
      const request = run(tx.objectStore('paintings'));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export const keepPainting = (painting: Kept) => store('readwrite', (s) => s.add(painting));
const allPaintings = () => store<Kept[]>('readonly', (s) => s.getAll());
const removePainting = (id: number) => store('readwrite', (s) => s.delete(id));

export function makeGallery(host: HTMLElement, reopen: (painting: Kept) => void): () => Promise<void> {
  const { el, body } = makeDialog(host, 'gallery', 'My paintings');
  let urls: string[] = [];
  const url = (blob: Blob) => {
    const u = URL.createObjectURL(blob);
    urls.push(u);
    return u;
  };
  const forget = () => {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
  };
  el.addEventListener('close', forget);

  async function show(): Promise<void> {
    forget();
    let list: Kept[];
    try {
      list = await allPaintings();
    } catch {
      body.innerHTML = '<p>This browser will not let the page keep paintings, for example in a private window. Use Save instead.</p>';
      return;
    }
    body.innerHTML = `<p>${list.length
      ? 'Kept in this browser only. Clearing your browsing data removes them, so save the ones you care about.'
      : 'Nothing here yet. Press Keep to hang a painting.'}</p><div class="kept"></div>`;
    for (const p of list.reverse()) {
      const card = document.createElement('article');
      const date = new Date(p.created).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      card.innerHTML = `
        <img alt="" width="200" height="200" />
        <h3></h3><p>${date}</p>
        <div class="actions">
          <button type="button" data-do="open">Edit</button>
          <a download="monet-canvas.png">Download</a>
          <button type="button" data-do="delete">Delete</button>
        </div>`;
      card.querySelector('img')!.src = card.querySelector('a')!.href = url(p.painting);
      card.querySelector('h3')!.textContent = p.title;
      card.querySelector('[data-do=open]')!.addEventListener('click', () => {
        el.close();
        reopen(p);
      });
      const del = card.querySelector<HTMLButtonElement>('[data-do=delete]')!;
      del.addEventListener('click', async () => {
        // Asks once more, on the button itself.
        if (del.dataset.sure) {
          await removePainting(p.id!);
          await show();
        } else {
          del.dataset.sure = 'yes';
          del.textContent = 'Delete for good?';
        }
      });
      body.querySelector('.kept')!.appendChild(card);
    }
  }

  return async () => {
    await show();
    el.showModal();
  };
}
