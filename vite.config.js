import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// The public address search engines should index. Used for canonical links,
// sitemap.xml and robots.txt — change it here when moving to a custom domain.
const SITE_URL = 'https://filehubb.johnexpie14.workers.dev'

// Emits sitemap.xml and robots.txt at build time, with one URL per tool route
// read straight from the `tools` array in src/App.jsx, so new tools are listed
// automatically. Also puts the homepage canonical link into index.html.
function seoFiles() {
  return {
    name: 'filehub-seo-files',
    transformIndexHtml: (html) =>
      html.replace('</title>', `</title>\n    <link rel="canonical" href="${SITE_URL}/" />`),
    generateBundle() {
      const src = readFileSync(new URL('./src/App.jsx', import.meta.url), 'utf8')
      const start = src.indexOf('const tools = [')
      const block = src.slice(start, src.indexOf('\n]\n', start))
      const ids = [...block.matchAll(/^\s*(?:\{\s*)?id: '([a-z0-9-]+)'/gm)].map((m) => m[1])
      if (start < 0 || ids.length < 10) {
        this.error(`seoFiles: found only ${ids.length} tool routes in src/App.jsx`)
      }
      const urls = ['/', ...ids.map((id) => `/${id}`)]
      const sitemap =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc></url>`).join('\n') +
        '\n</urlset>\n'
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      })
    },
  }
}

// Cross-origin isolation enables SharedArrayBuffer, which the
// multithreaded ffmpeg core needs. Mirrored for production in vercel.json
// (Vercel) and public/_headers (Cloudflare).
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  define: { __SITE_URL__: JSON.stringify(SITE_URL) },
  plugins: [
    react(),
    seoFiles(),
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
        // Real files, not app routes — never answer them with the app shell
        navigateFallbackDenylist: [/^\/(sitemap\.xml|robots\.txt|google[0-9a-f]+\.html)$/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Heavy wasm engines — cache on first use, then reuse offline. The
            // ffmpeg core comes from jsDelivr (see src/lib/ffmpeg.js); both it
            // and our hashed same-origin wasm are immutable, so CacheFirst is safe.
            urlPattern: ({ url, sameOrigin }) =>
              (sameOrigin && url.pathname.endsWith('.wasm')) ||
              (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@ffmpeg/')),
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
  optimizeDeps: {
    // Pre-bundling breaks @ffmpeg/ffmpeg's internal web worker in dev mode
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
})
