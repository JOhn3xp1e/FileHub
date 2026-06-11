// AI background removal that runs entirely in the browser. The library is tiny;
// the weight is an ~80MB ISNet model pulled once from img.ly's CDN (served with
// Cross-Origin-Resource-Policy: cross-origin, so it loads under our COEP
// isolation) and cached by the browser afterwards. Crucially, the user's photo
// is processed locally on-device — only the model weights are ever downloaded.

// fp16 is the sweet spot: near-fp32 edge quality at roughly half the download.
const MODEL = 'isnet_fp16'

// WebGPU is dramatically faster than the WASM/CPU path; fall back when it's
// missing or fails to initialise. The choice is remembered for the session.
let preferGpu = typeof navigator !== 'undefined' && 'gpu' in navigator

let modulePromise = null
function loadModule() {
  if (!modulePromise) {
    modulePromise = import('@imgly/background-removal')
    // Allow a retry if the dynamic import fails (e.g. flaky network)
    modulePromise.catch(() => {
      modulePromise = null
    })
  }
  return modulePromise
}

// onDownload(key, current, total) fires per model asset while it streams in;
// onCompute(key, current, total) fires for the inference stages on each image.
export async function removeImageBackground(file, { onDownload, onCompute } = {}) {
  const { removeBackground } = await loadModule()

  const config = (device) => ({
    device,
    model: MODEL,
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      if (key.startsWith('fetch')) onDownload?.(key, current, total)
      else onCompute?.(key, current, total)
    },
  })

  try {
    return await removeBackground(file, config(preferGpu ? 'gpu' : 'cpu'))
  } catch (err) {
    if (preferGpu) {
      // A GPU adapter can be absent or crash mid-run — retry once on CPU.
      console.warn('WebGPU background removal failed, falling back to CPU:', err)
      preferGpu = false
      return await removeBackground(file, config('cpu'))
    }
    throw err
  }
}
