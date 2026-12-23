import * as ort from 'onnxruntime-web/webgpu';

export type Backend = 'webgpu' | 'wasm';
const SIZE = 256;

async function hasWebGPU(): Promise<boolean> {
  try {
    const gpu = (navigator as any).gpu;
    return !!gpu && (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

/** The trained U-Net (ml/scripts/model.py): colour blobs in, painting colours out. */
export class MonetModel {
  readonly backend: Backend;
  private session: ort.InferenceSession;

  private constructor(session: ort.InferenceSession, backend: Backend) {
    this.session = session;
    this.backend = backend;
  }

  static async load(url: string): Promise<MonetModel> {
    const v = ort.env.versions.web;
    if (!v) throw new Error('Could not read onnxruntime-web version');
    // The .wasm runtime is over Cloudflare's 25 MiB file limit, so it comes from a
    // CDN, pinned to the installed version.
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${v}/dist/`;
    ort.env.wasm.numThreads = 1;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Model download failed (${res.status})`);
    const bytes = new Uint8Array(await res.arrayBuffer());

    const backends: Backend[] = (await hasWebGPU()) ? ['webgpu', 'wasm'] : ['wasm'];
    let error: unknown;
    for (const backend of backends) {
      try {
        const session = await ort.InferenceSession.create(bytes, { executionProviders: [backend] });
        const model = new MonetModel(session, backend);
        await model.run(new Float32Array(SIZE * SIZE * 3)); // warm-up
        return model;
      } catch (e) {
        error = e;
      }
    }
    throw error;
  }

  /** RGB floats in 0..255, 256x256, in and out. */
  async run(rgb: Float32Array): Promise<Float32Array> {
    const N = SIZE * SIZE;
    const x = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) x[k * N + i] = rgb[i * 3 + k] / 127.5 - 1;
    const result = await this.session.run({ x: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) });
    const y = result.y.data as Float32Array;
    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = (y[k * N + i] + 1) * 127.5;
    return out;
  }
}
