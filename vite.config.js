import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // Pre-bundling breaks @ffmpeg/ffmpeg's internal web worker in dev mode
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})
