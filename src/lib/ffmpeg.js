import coreURL from '@ffmpeg/core?url'
import wasmURL from '@ffmpeg/core/wasm?url'
import coreMtURL from '@ffmpeg/core-mt?url'
import wasmMtURL from '@ffmpeg/core-mt/wasm?url'
import workerMtURL from '@ffmpeg/core-mt/worker?url'

export { fetchFile } from '@ffmpeg/util'

// The ffmpeg core is a ~31MB wasm binary, so everything here is lazy:
// nothing downloads until the first media conversion is requested.
// A single shared instance is reused across tools — it can only run
// one job at a time, so callers must queue their exec() calls.
//
// The multithreaded core (several times faster) is tried first when the
// page is cross-origin isolated, but it is known to hang on load in some
// environments — so the attempt has a hard timeout, falls back to the
// single-threaded core, and the failure is remembered for a week so
// users aren't made to wait out the timeout on every visit.
let ffmpegPromise = null

const MT_FAILED_KEY = 'filehub-ffmpeg-mt-failed-at'
const MT_RETRY_AFTER_MS = 7 * 24 * 60 * 60 * 1000
// Locally the core loads in milliseconds, so a long timeout just hides a
// hang; in production the 31MB download needs generous time on slow links.
const MT_LOAD_TIMEOUT_MS = import.meta.env.DEV ? 8000 : 45000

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

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms)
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

async function loadCore(FFmpeg, options, timeoutMs, label) {
  const ffmpeg = new FFmpeg()
  try {
    if (timeoutMs) {
      await withTimeout(ffmpeg.load(options), timeoutMs, label)
    } else {
      await ffmpeg.load(options)
    }
    return ffmpeg
  } catch (err) {
    // Clean up the worker so a hung load doesn't linger in the background
    try {
      ffmpeg.terminate()
    } catch {
      /* never loaded far enough to need terminating */
    }
    throw err
  }
}

export function getFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')

      if (window.crossOriginIsolated && !mtRecentlyFailed()) {
        try {
          const ffmpeg = await loadCore(
            FFmpeg,
            { coreURL: coreMtURL, wasmURL: wasmMtURL, workerURL: workerMtURL },
            MT_LOAD_TIMEOUT_MS,
            'Multithreaded engine load'
          )
          console.info('FFmpeg engine loaded: multithreaded')
          return ffmpeg
        } catch (err) {
          console.warn('Multithreaded ffmpeg failed, falling back to single-threaded:', err)
          rememberMtFailure()
        }
      }

      // No timeout here: on slow connections the 31MB download can
      // legitimately take minutes, and this core is the last resort.
      const ffmpeg = await loadCore(FFmpeg, { coreURL, wasmURL }, 0, 'Engine load')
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
