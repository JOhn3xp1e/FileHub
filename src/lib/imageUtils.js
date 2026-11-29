import { recordDownload } from './activity'

export const MAX_SIZE = 50 * 1024 * 1024

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function baseName(name) {
  return name.replace(/\.[^.]+$/, '')
}

export function fileExt(name) {
  const match = name.match(/\.([^.]+)$/)
  return match ? match[1].toLowerCase() : ''
}

export function downloadBlob(blob, name) {
  // Feed the local-only Dashboard history (never sent anywhere)
  recordDownload(name, blob.size)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// heic2any is ~1MB, so load it lazily and only when a HEIC file shows up
let heic2anyPromise = null
function loadHeic2any() {
  if (!heic2anyPromise) heic2anyPromise = import('heic2any').then((m) => m.default)
  return heic2anyPromise
}

export function isHeic(file) {
  const ext = fileExt(file.name)
  return ext === 'heic' || ext === 'heif' || file.type === 'image/heic' || file.type === 'image/heif'
}

// Browsers can't decode HEIC natively, so convert it to a PNG blob first.
// Everything else can be drawn to a canvas as-is.
export async function toDrawableBlob(file) {
  if (!isHeic(file)) return file
  const heic2any = await loadHeic2any()
  const result = await heic2any({ blob: file, toType: 'image/png' })
  return Array.isArray(result) ? result[0] : result
}

export async function drawToCanvas(file, background) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (background) {
    // JPG has no alpha channel — flatten transparency onto a solid color
    ctx.fillStyle = background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return { canvas, ctx }
}

export function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))),
      mime,
      quality
    )
  )
}
