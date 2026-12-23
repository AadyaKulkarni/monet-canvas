import { defineConfig, defaultClientConditions } from 'vite'

export default defineConfig({
  resolve: {
    conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions],
  },
  build: { rollupOptions: { input: ['index.html', 'test.html'] } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
})
