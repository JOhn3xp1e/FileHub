import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Cross-origin isolation enables SharedArrayBuffer, which the
// multithreaded ffmpeg core needs. Mirrored in vercel.json for production.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Ship updates silently: a new deploy refreshes the cached app on the
      // next visit without the user having to do anything.
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'FileHub — File Converters & Tools',
        short_name: 'FileHub',
        description:
          'Free file tools — convert images, extract MP3 from video, merge and split PDFs. 100% private: everything runs in your browser, no uploads.',
        theme_color: '#1c1c1e',
        background_color: '#ededf0',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        id: '/',
        orientation: 'any',
        categories: ['utilities', 'productivity'],
        icons: [
          { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the app shell. The ~31MB ffmpeg core is deliberately left
        // out (cached on demand below) so installing the app stays fast.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2}'],
        globIgnores: ['**/*.wasm'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // ffmpeg's heavy wasm core — cache on first conversion, then reuse
            // offline. Immutable hashed filenames, so CacheFirst is safe.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.endsWith('.wasm'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'filehub-engine',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
              rangeRequests: true,
            },
          },
          {
            // Any other large same-origin asset skipped by precache (worker
            // glue, pdf.js worker) — keep it available offline too.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'filehub-assets',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // The ~80MB AI background-removal model from img.ly's CDN.
            urlPattern: ({ url }) => url.hostname.includes('imgly'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'filehub-bg-model',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
              rangeRequests: true,
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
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
