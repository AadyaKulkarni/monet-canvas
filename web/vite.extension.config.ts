import { defineConfig } from 'vite'

// Builds the Chrome extension: npm run build:extension, then load extension/dist.
export default defineConfig({
  publicDir: '../extension/public',
  build: {
    outDir: '../extension/dist',
    emptyOutDir: true,
    lib: { entry: '../extension/src/content.ts', formats: ['iife'], name: 'MonetCursor', fileName: () => 'content.js' },
  },
})
