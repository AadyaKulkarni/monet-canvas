export type Ready = { backend: 'webgpu' | 'wasm' | null; error?: string };
export type Rendered = { image: ImageBitmap | null; modelMs: number; strokeMs: number; totalMs?: number };

/** What to show. The site uses `both`; the others exist for the evaluation. */
export type Mode = 'both' | 'model' | 'brushwork';

export interface Renderer {
  init(): Promise<Ready>;
  /** A draft is faster and rougher. `image` is null when the sketch is blank. */
  render(src: ImageData, draft: boolean, mode?: Mode): Promise<Rendered>;
}

/** Talks to the worker. Only one call may be running at a time. */
export class MonetRenderer implements Renderer {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

  init(): Promise<Ready> {
    return this.call({ type: 'init', modelUrl: new URL('/monet.onnx', location.href).href });
  }

  render(image: ImageData, draft: boolean, mode: Mode = 'both'): Promise<Rendered> {
    return this.call({ type: 'render', image, draft, mode });
  }

  private call<T>(message: unknown): Promise<T> {
    return new Promise((resolve, reject) => {
      this.worker.onmessage = (e) => (e.data.type === 'failed' ? reject(new Error(e.data.error)) : resolve(e.data));
      this.worker.onerror = (e) => reject(new Error(e.message || 'The painting worker failed to start'));
      this.worker.postMessage(message);
    });
  }
}
