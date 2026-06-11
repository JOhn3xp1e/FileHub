import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Cross-origin isolation enables SharedArrayBuffer, which the
// multithreaded ffmpeg core needs. Mirrored in vercel.json for production.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [react()],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  build: {
    // The mt core's worker is small enough for Vite to inline as a data:
    // URL, but workers can't be spawned from data: URLs under COEP.
    assetsInlineLimit: (filePath) =>
      filePath.includes('ffmpeg-core.worker') ? false : undefined,
  },
  optimizeDeps: {
    // Pre-bundling breaks @ffmpeg/ffmpeg's internal web worker in dev mode
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})
