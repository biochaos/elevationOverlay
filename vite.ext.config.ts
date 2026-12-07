import { defineConfig } from 'vite';

// Builds the RideWithGPS extension content script into extension/content.js.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'extension',
    emptyOutDir: false,
    lib: { entry: 'extension/src/content.ts', formats: ['iife'], name: 'ElevBand', fileName: () => 'content.js' },
  },
});
