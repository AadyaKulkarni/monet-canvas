// The blind test (/test.html) and the sketch collector (/test.html?collect).
import '../style.css'
import './test.css'
import { MonetRenderer, type Mode } from '../engine/renderer'
import { mountApp } from '../ui/app'
import { ICONS } from '../ui/icons'
import { DrawingCanvas } from '../ui/drawing-canvas'
import { EXAMPLES, loadExample } from '../ui/examples'

const SIZE = 512
const root = document.querySelector<HTMLDivElement>('#app')!

type Sketch = { name: string; image: ImageData }
type Vote = { sketch: string; left: Mode; right: Mode; choice: Mode | 'same'; seconds: number }

const PAIRS: [Mode, Mode][] = [['both', 'brushwork'], ['both', 'model'], ['brushwork', 'model']]

function shuffle<T>(list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function download(name: string, blob: Blob): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

async function readSketch(url: string): Promise<ImageData> {
  const img = new Image()
  img.src = url
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.drawImage(img, 0, 0, SIZE, SIZE)
  return ctx.getImageData(0, 0, SIZE, SIZE)
}

/** Sketches listed in public/sketches/index.json, or the three built-in examples if it is empty. */
async function loadSketches(): Promise<Sketch[]> {
  const names: string[] = await fetch('/sketches/index.json').then((r) => r.json())
  if (names.length) {
    return Promise.all(names.map(async (name) => ({ name, image: await readSketch('/sketches/' + encodeURIComponent(name)) })))
  }
  return EXAMPLES.map((ex, i) => {
    const drawing = new DrawingCanvas(SIZE)
    loadExample(drawing, i)
    return { name: ex.name, image: drawing.getImageData() }
  })
}

async function blindTest(): Promise<void> {
  root.innerHTML = `
    <h1>Which looks more like a Monet?</h1>
    <p class="tag" id="progress" role="status">Loading…</p>
    <section class="pair" id="pair" hidden>
      <button type="button" id="left" aria-label="Choose the left picture"><canvas width="768" height="768"></canvas><span>Left (press 1)</span></button>
      <button type="button" id="right" aria-label="Choose the right picture"><canvas width="768" height="768"></canvas><span>Right (press 2)</span></button>
    </section>
    <p><button type="button" id="same" hidden>Can't tell (press 3)</button></p>
  `
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!
  const renderer = new MonetRenderer()
  const [ready, sketches] = await Promise.all([renderer.init(), loadSketches()])
  if (!ready.backend) {
    $('progress').textContent = 'The model could not load, so the test cannot run here. Check your connection and reload.'
    return
  }
  const cache = new Map<string, ImageBitmap>()
  const paint = async (s: Sketch, mode: Mode): Promise<ImageBitmap> => {
    const key = s.name + '|' + mode
    if (!cache.has(key)) cache.set(key, (await renderer.render(s.image, false, mode)).image!)
    return cache.get(key)!
  }

  const rounds = shuffle(sketches.flatMap((sketch) => PAIRS.map((pair) => ({ sketch, sides: shuffle([...pair]) }))))
  const votes: Vote[] = []
  for (const [i, { sketch, sides }] of rounds.entries()) {
    $('pair').classList.add('waiting')
    $('progress').textContent = `Preparing pair ${i + 1} of ${rounds.length}…`
    const pictures = [await paint(sketch, sides[0]), await paint(sketch, sides[1])]
    ;['left', 'right'].forEach((id, k) => $(id).querySelector('canvas')!.getContext('2d')!.drawImage(pictures[k], 0, 0))
    $('pair').hidden = false
    $('same').hidden = false
    $('pair').classList.remove('waiting')
    $('progress').textContent = `Pair ${i + 1} of ${rounds.length}. Go with your first impression.`
    const start = performance.now()
    const picked = await new Promise<number>((resolve) => {
      const done = (n: number) => {
        window.removeEventListener('keydown', onKey)
        resolve(n)
      }
      const onKey = (e: KeyboardEvent) => {
        if (!e.repeat && ['1', '2', '3'].includes(e.key)) done(Number(e.key) - 1)
      }
      window.addEventListener('keydown', onKey)
      $('left').onclick = () => done(0)
      $('right').onclick = () => done(1)
      $('same').onclick = () => done(2)
    })
    votes.push({
      sketch: sketch.name, left: sides[0], right: sides[1],
      choice: picked === 2 ? 'same' : sides[picked],
      seconds: Math.round((performance.now() - start) / 100) / 10,
    })
  }

  root.innerHTML = `
    <h1>Thank you!</h1>
    <p>Save your votes and send the file to whoever asked you to do this. Nothing was uploaded, and the file has no personal details.</p>
    <p><button type="button" id="save">Save my votes</button></p>
  `
  $('save').onclick = () =>
    download(`votes-${Date.now()}.json`, new Blob([JSON.stringify(votes, null, 2)], { type: 'application/json' }))
}

async function collect(): Promise<void> {
  await mountApp(root, new MonetRenderer())
  root.querySelector('.studio')!.classList.add('collecting')
  root.querySelector('h1')!.textContent = 'Draw a sketch for the test'
  root.querySelector('.tag')!.textContent =
    'Draw anything you like in about two minutes, then press Save sketch and send the file to whoever asked you.'
  root.querySelector('#examples')!.remove() // everyone should draw their own
  // ...by hand, with the model on: no photos, no gallery.
  for (const id of ['open', 'keep', 'paintings', 'model']) root.querySelector('#' + id)!.remove()
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'tool'
  button.innerHTML = `${ICONS.save}<span>Save sketch</span>`
  button.onclick = () =>
    root.querySelector<HTMLCanvasElement>('.draw-canvas')!.toBlob((b) => b && download(`sketch-${Date.now()}.png`, b))
  root.querySelector('#save')!.replaceWith(button)
}

/** Used by ml/scripts/kid.py to paint the test images in a real browser. */
let shared: MonetRenderer | null = null
;(window as any).paintVariant = async (url: string, mode: Mode): Promise<string> => {
  if (!shared) {
    shared = new MonetRenderer()
    const ready = await shared.init()
    if (!ready.backend) throw new Error(ready.error)
  }
  const { image } = await shared.render(await readSketch(url), false, mode)
  const c = document.createElement('canvas')
  c.width = c.height = 768
  c.getContext('2d')!.drawImage(image!, 0, 0)
  return c.toDataURL('image/png')
}

const query = new URLSearchParams(location.search)
if (query.has('collect')) collect().catch(console.error)
else if (query.has('kid')) root.textContent = 'Ready for kid.py'
else blindTest().catch(console.error)
