import coreURL from '@ffmpeg/core?url'
import wasmURL from '@ffmpeg/core/wasm?url'

export { fetchFile } from '@ffmpeg/util'

// The ffmpeg core is a ~31MB wasm binary, so everything here is lazy:
// nothing downloads until the first media conversion is requested.
// A single shared instance is reused across tools — it can only run
// one job at a time, so callers must queue their exec() calls.
let ffmpegPromise = null

export function getFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')
      const ffmpeg = new FFmpeg()
      await ffmpeg.load({ coreURL, wasmURL })
      return ffmpeg
    })()
    // Allow a retry on the next call if loading fails (e.g. flaky network)
    ffmpegPromise.catch(() => {
      ffmpegPromise = null
    })
  }
  return ffmpegPromise
}
