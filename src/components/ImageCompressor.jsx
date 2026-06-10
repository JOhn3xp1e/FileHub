import { useEffect, useRef, useState } from 'react'
import JSZip from 'jszip'
import UPNG from 'upng-js'
import { UploadCloud, Lock, Download, Zap, X, AlertCircle } from 'lucide-react'
import {
  MAX_SIZE,
  formatBytes,
  baseName,
  fileExt,
  downloadBlob,
  drawToCanvas,
  canvasToBlob,
} from '../lib/imageUtils'

const ACCEPT_EXTS = ['.jpg', '.jpeg', '.jfif', '.png', '.webp']
const ACCEPT_MIMES = ['image/jpeg', 'image/png', 'image/webp']

async function compressImage(file, quality) {
  const { canvas, ctx } = await drawToCanvas(file)
  const isPng = file.type === 'image/png' || fileExt(file.name) === 'png'

  let blob
  if (isPng) {
    // PNG has no quality knob in toBlob — quantize the palette instead.
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const colors = Math.max(16, Math.min(256, Math.round((quality / 100) * 256)))
    blob = new Blob([UPNG.encode([data.buffer], width, height, colors)], {
      type: 'image/png',
    })
  } else {
    const mime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
    blob = await canvasToBlob(canvas, mime, quality / 100)
  }

  // Never make the file bigger — fall back to the original if we can't beat it.
  return blob.size < file.size ? blob : file
}

function qualityLabel(quality) {
  if (quality < 50) return 'Strong compression — smallest files'
  if (quality <= 85) return 'Balanced — great quality, small files'
  return 'High quality — gentle compression'
}

export default function ImageCompressor() {
  const [files, setFiles] = useState([])
  const [quality, setQuality] = useState(80)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)
  const inputRef = useRef(null)
  const filesRef = useRef(files)
  filesRef.current = files

  const updateFile = (id, patch) =>
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))

  const compress = async (entry, q) => {
    updateFile(entry.id, { status: 'compressing', progress: 60 })
    try {
      const blob = await compressImage(entry.file, q)
      updateFile(entry.id, {
        status: 'done',
        progress: 100,
        outBlob: blob,
        outSize: blob.size,
      })
    } catch {
      updateFile(entry.id, { status: 'error', progress: 0 })
    }
  }

  // Re-compress everything when the quality slider settles on a new value.
  useEffect(() => {
    if (filesRef.current.length === 0) return
    const timer = setTimeout(() => {
      filesRef.current.forEach((f) => compress(f, quality))
    }, 400)
    return () => clearTimeout(timer)
  }, [quality])

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList)
    const accepted = incoming.filter((f) => {
      const name = f.name.toLowerCase()
      const typeOk =
        ACCEPT_EXTS.some((ext) => name.endsWith(ext)) || ACCEPT_MIMES.includes(f.type)
      return typeOk && f.size <= MAX_SIZE
    })
    const rejected = incoming.length - accepted.length
    setError(
      rejected > 0
        ? `${rejected} file${rejected > 1 ? 's' : ''} skipped — wrong format or over 50MB.`
        : ''
    )

    const entries = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
      status: 'ready',
      progress: 0,
      outBlob: null,
      outSize: null,
    }))

    setFiles((prev) => [...prev, ...entries])
    entries.forEach((entry) => compress(entry, quality))
  }

  const removeFile = (id) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((f) => f.id !== id)
    })
  }

  const compressAll = () => {
    files.forEach((f) => compress(f, quality))
  }

  const outName = (file) => `${baseName(file.name)}-compressed.${fileExt(file.name)}`

  const downloadOne = (file) => {
    if (file.outBlob) downloadBlob(file.outBlob, outName(file))
  }

  const downloadZip = async () => {
    const done = files.filter((f) => f.outBlob)
    if (done.length === 0 || zipping) return
    setZipping(true)
    try {
      const zip = new JSZip()
      done.forEach((f) => zip.file(outName(f), f.outBlob))
      const blob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(blob, 'compressed-images.zip')
    } finally {
      setZipping(false)
    }
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragActive(false)
    addFiles(e.dataTransfer.files)
  }

  const doneCount = files.filter((f) => f.status === 'done').length

  return (
    <>
      <section className="pt-12 pb-8 px-6 text-center">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Image Compressor
        </h1>
        <p className="mt-3 max-w-xl mx-auto text-slate-500 dark:text-slate-400">
          Reduce image file sizes by up to 90% without visible quality loss.
          Everything happens in your browser.
        </p>

        {/* Dropzone */}
        <div className="mt-8 max-w-3xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-3 shadow-sm border border-slate-200 dark:border-slate-800">
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
            className={`border-2 border-dashed rounded-xl py-12 px-6 flex flex-col items-center cursor-pointer transition-colors group ${
              dragActive
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40'
                : 'border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:bg-blue-50/30 dark:hover:bg-blue-950/20'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.jfif,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <div className="w-16 h-16 rounded-full bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 transition-colors">
              <UploadCloud size={28} className="text-blue-500" />
            </div>
            <p className="mt-5 font-semibold text-slate-800 dark:text-slate-200">
              Drop your images here or click to browse
            </p>
            <p className="mt-1.5 text-sm text-slate-400 dark:text-slate-500">
              Supports JPG, PNG, WEBP up to 50MB per file
            </p>
          </div>
        </div>

        {/* Quality slider */}
        <div className="mt-6 max-w-3xl mx-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-5 py-4 flex items-center gap-4">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
            Quality
          </span>
          <input
            type="range"
            min="10"
            max="100"
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="flex-1 accent-blue-600 cursor-pointer"
          />
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 shrink-0 w-9 text-right">
            {quality}%
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0 hidden sm:block w-52 text-left">
            {qualityLabel(quality)}
          </span>
        </div>

        {error && (
          <p className="mt-4 inline-flex items-center gap-1.5 text-sm text-red-500">
            <AlertCircle size={14} />
            {error}
          </p>
        )}

        {/* Privacy badge */}
        <div className="mt-6 block">
          <span className="inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 px-4 py-2 rounded-full text-sm font-medium">
            <Lock size={13} />
            100% Client-Side Processing
          </span>
        </div>
      </section>

      {/* Files to compress */}
      {files.length > 0 && (
        <section className="max-w-5xl mx-auto px-6 pb-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Files to Compress ({files.length})
            </h2>
            <div className="flex items-center gap-3">
              <button
                onClick={downloadZip}
                disabled={doneCount === 0 || zipping}
                className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download size={14} />
                {zipping ? 'Zipping...' : 'Download All as ZIP'}
              </button>
              <button
                onClick={compressAll}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                <Zap size={14} />
                Compress All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {files.map((file) => {
              const savings =
                file.outSize != null
                  ? Math.round((1 - file.outSize / file.size) * 100)
                  : null
              return (
                <div
                  key={file.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
                >
                  <div className="relative">
                    <img
                      src={file.previewUrl}
                      alt={file.name}
                      className="w-full h-28 object-cover"
                    />
                    {savings != null && (
                      <span
                        className={`absolute top-2 left-2 text-white text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          savings > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      >
                        {savings > 0 ? `-${savings}%` : '0%'}
                      </span>
                    )}
                    <button
                      aria-label="Remove file"
                      onClick={() => removeFile(file.id)}
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-colors"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {file.name}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <div>
                        <p className="text-slate-400 dark:text-slate-500">Original</p>
                        <p className="font-medium text-slate-600 dark:text-slate-300">
                          {formatBytes(file.size)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-400 dark:text-slate-500">Compressed</p>
                        <p className="font-medium text-emerald-600 dark:text-emerald-400">
                          {file.outSize != null ? formatBytes(file.outSize) : '...'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          file.status === 'error' ? 'bg-red-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${file.progress}%` }}
                      />
                    </div>
                    {file.status === 'done' && (
                      <button
                        onClick={() => downloadOne(file)}
                        className="mt-3 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 rounded-lg py-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                      >
                        <Download size={12} />
                        Download
                      </button>
                    )}
                    {file.status === 'error' && (
                      <p className="mt-3 text-center text-[11px] text-red-500">
                        Compression failed
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </>
  )
}
