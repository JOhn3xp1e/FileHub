export { fetchFile } from '@ffmpeg/util'

// The core wasm files are ~31MB each — over the 25 MiB per-file limit of
// Cloudflare static assets — so they're served from jsDelivr instead of being
// bundled. jsDelivr sends CORS + `Cross-Origin-Resource-Policy: cross-origin`,
// so they still load under our COEP isolation. Pinned to an exact version:
// keep CORE_VERSION in sync with @ffmpeg/core and @ffmpeg/core-mt in
// package.json. Only the engine comes from the CDN; user files never leave
// the device.
const CORE_VERSION = '0.12.10'
const CDN = 'https://cdn.jsdelivr.net/npm'
const ST_BASE = `${CDN}/@ffmpeg/core@${CORE_VERSION}/dist/esm`
const MT_BASE = `${CDN}/@ffmpeg/core-mt@${CORE_VERSION}/dist/esm`
const coreURL = `${ST_BASE}/ffmpeg-core.js`
const wasmURL = `${ST_BASE}/ffmpeg-core.wasm`
const coreMtURL = `${MT_BASE}/ffmpeg-core.js`
const wasmMtURL = `${MT_BASE}/ffmpeg-core.wasm`
const workerMtURL = `${MT_BASE}/ffmpeg-core.worker.js`

// The ffmpeg core is a ~31MB wasm binary, so everything here is lazy:
// nothing downloads until the first media conversion is requested.
// A single shared instance is reused across tools — it can only run
// one job at a time, so callers must queue their exec() calls.
//
// Loading strategy (the officially recommended ffmpeg.wasm pattern):
// 1. Download core js/wasm/worker into blob URLs first, reporting real
//    download progress. This avoids the cross-origin and worker-loading
//    quirks that make direct-URL loading fail on some hosts/devices.
// 2. Boot the engine from the blobs with a short timeout — at that point
//    everything is local, so a slow boot means a hung boot.
// 3. Try the multithreaded core first (needs cross-origin isolation),
//    fall back to single-threaded, and remember an mt failure for a week.
let ffmpegPromise = null
let reportProgress = null

// Booting = instantiating the 32MB wasm from local blobs (no network).
// On mobile ARM CPUs this legitimately takes tens of seconds, so the
// single-threaded fallback gets a generous budget; the multithreaded
// core is fragile, so it fails over faster.
const MT_BOOT_TIMEOUT_MS = 25000
const ST_BOOT_TIMEOUT_MS = 120000
// Downloading the ~31MB core is the same work for either engine, so it gets one
// generous budget. Without this the fetch could hang forever — the classic
// "loads in incognito, stuck in queue in a normal profile" failure, where a
// stalled or corrupt HTTP cache entry for the immutable wasm never resolves.
const DOWNLOAD_TIMEOUT_MS = 90000
const MT_FAILED_KEY = 'filehub-ffmpeg-mt-failed-at'
const MT_RETRY_AFTER_MS = 7 * 24 * 60 * 60 * 1000

// The multithreaded core spawns a worker pool sized to the device's cores,
// which is memory-heavy and unreliable on phones — and mobile CPUs gain
// little from it. Phones go straight to the proven single-threaded core.
const isMobile = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(
  navigator.userAgent || ''
)

function mtRecentlyFailed() {
  try {
    const at = Number(localStorage.getItem(MT_FAILED_KEY))
    return at > 0 && Date.now() - at < MT_RETRY_AFTER_MS
  } catch {
    return false
  }
}

function rememberMtFailure() {
  try {
    localStorage.setItem(MT_FAILED_KEY, String(Date.now()))
  } catch {
    /* private mode etc. — fallback still works, just not remembered */
  }
}

function withTimeout(promise, ms, label, onTimeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      onTimeout?.()
      reject(new Error(`${label} timed out`))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      }
    )
  })
}

async function toBlobURL(url, mimeType, onProgress, opts = {}) {
  const res = await fetch(url, { signal: opts.signal, cache: opts.cache })
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`)
  const total = Number(res.headers.get('Content-Length')) || 0
  if (!res.body || !total || !onProgress) {
    const buffer = await res.arrayBuffer()
    onProgress?.(1)
    return URL.createObjectURL(new Blob([buffer], { type: mimeType }))
  }
  const reader = res.body.getReader()
  const chunks = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    // Content-Length may be the compressed size; never report past 100%
    onProgress(Math.min(1, received / total))
  }
  onProgress(1)
  return URL.createObjectURL(new Blob(chunks, { type: mimeType }))
}

// Download the core js/wasm/worker into blob URLs, bounded by a timeout that
// aborts the in-flight fetches so a stalled download can't hang the engine
// forever. If the first try fails (typically a corrupt/stalled HTTP cache
// entry — the cause of "works in incognito, hangs in normal Chrome"), retry
// once forcing a fresh network download that bypasses and overwrites the cache.
async function downloadCore(urls) {
  const fetchAll = (cache) => {
    const ctrl = new AbortController()
    const opts = { signal: ctrl.signal, cache }
    // The wasm dominates the download, so it alone drives the progress bar
    const all = Promise.all([
      toBlobURL(urls.core, 'text/javascript', undefined, opts),
      toBlobURL(urls.wasm, 'application/wasm', (p) => reportProgress?.(p), opts),
      urls.worker
        ? toBlobURL(urls.worker, 'text/javascript', undefined, opts)
        : Promise.resolve(undefined),
    ])
    return withTimeout(all, DOWNLOAD_TIMEOUT_MS, 'Engine download', () => ctrl.abort())
  }

  try {
    return await fetchAll('default')
  } catch (err) {
    console.warn('Engine download failed, retrying without cache:', err)
    reportProgress?.(0)
    return await fetchAll('reload')
  }
}

async function loadEngine(FFmpeg, mt) {
  const urls = mt
    ? { core: coreMtURL, wasm: wasmMtURL, worker: workerMtURL }
    : { core: coreURL, wasm: wasmURL }

  const [core, wasm, worker] = await downloadCore(urls)

  const ffmpeg = new FFmpeg()
  try {
    await withTimeout(
      ffmpeg.load({ coreURL: core, wasmURL: wasm, workerURL: worker }),
      mt ? MT_BOOT_TIMEOUT_MS : ST_BOOT_TIMEOUT_MS,
      'Engine start'
    )
    return ffmpeg
  } catch (err) {
    // Clean up the worker so a hung boot doesn't linger in the background
    try {
      ffmpeg.terminate()
    } catch {
      /* never booted far enough to need terminating */
    }
    throw err
  }
}

export function getFFmpeg(onProgress) {
  if (onProgress) reportProgress = onProgress
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')

      if (window.crossOriginIsolated && !isMobile && !mtRecentlyFailed()) {
        try {
          const ffmpeg = await loadEngine(FFmpeg, true)
          console.info('FFmpeg engine loaded: multithreaded')
          return ffmpeg
        } catch (err) {
          console.warn('Multithreaded ffmpeg failed, falling back to single-threaded:', err)
          rememberMtFailure()
        }
      }

      const ffmpeg = await loadEngine(FFmpeg, false)
      console.info('FFmpeg engine loaded: single-threaded')
      return ffmpeg
    })()
    // Allow a retry on the next call if loading fails (e.g. flaky network)
    ffmpegPromise.catch(() => {
      ffmpegPromise = null
    })
  }
  return ffmpegPromise
}
