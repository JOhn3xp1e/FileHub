import { useEffect, useRef, useState } from 'react'
import JSZip from 'jszip'
import UPNG from 'upng-js'
import {
  UploadCloud,
  Lock,
  Download,
  Zap,
  X,
  AlertCircle,
  Gem,
  ShieldCheck,
} from 'lucide-react'
import {
  MAX_SIZE,
  formatBytes,
  baseName,
  fileExt,
  downloadBlob,
  drawToCanvas,
  canvasToBlob,
} from '../lib/imageUtils'
import { PageHeader, DarkCard, CardTitle, PillButton } from './ui'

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

  // Display-only totals for the summary row in the Quality card
  const doneFiles = files.filter((f) => f.outSize != null)
  const totalIn = doneFiles.reduce((sum, f) => sum + f.size, 0)
  const totalOut = doneFiles.reduce((sum, f) => sum + f.outSize, 0)
  const totalSavings = totalIn > 0 ? Math.round((1 - totalOut / totalIn) * 100) : 0

  const statusText = {
    ready: 'Ready',
    compressing: 'Compressing',
    error: 'Compression failed',
  }

  const features = [
    {
      icon: Zap,
      title: 'Instant Preview',
      description: 'See the new size moments after you move the quality slider.',
    },
    {
      icon: Gem,
      title: 'Keeps Format',
      description: 'JPG stays JPG, PNG stays PNG, WEBP stays WEBP — no surprise conversions.',
    },
    {
      icon: ShieldCheck,
      title: 'Secure by Design',
      description: 'Images are compressed locally in your browser and never uploaded.',
    },
  ]

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Image Compressor"
        subtitle="Reduce image file sizes by up to 90% without visible quality loss. Everything happens in your browser."
      />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        {/* Dropzone */}
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          className={`min-h-[220px] rounded-4xl border-[1.5px] border-dashed px-6 py-10 flex flex-col sm:flex-row items-center justify-center gap-5 text-center sm:text-left cursor-pointer transition-colors ${
            dragActive
              ? 'border-ink bg-white dark:border-white dark:bg-white/10'
              : 'border-ink-400 bg-white/55 hover:bg-white/80 dark:border-ink-500 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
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
          <span className="w-[60px] h-[60px] rounded-full bg-ink dark:bg-white flex items-center justify-center shrink-0">
            <UploadCloud size={24} className="text-white dark:text-ink" />
          </span>
          <div className="min-w-0">
            <p className="text-[17px] font-medium text-ink dark:text-white">
              Drop your images here or click to browse
            </p>
            <p className="mt-1 text-[13px] text-ink-400">
              Supports JPG, PNG, WEBP up to 50MB per file
            </p>
            <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-1.5">
              {['No uploads', 'Keeps format', 'Free'].map((chip) => (
                <span
                  key={chip}
                  className="px-2.5 py-1 rounded-full bg-white dark:bg-ink-800 text-[11px] font-medium text-ink-700 dark:text-ink-200"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Quality */}
        <DarkCard className="p-6 flex flex-col">
          <CardTitle dark>Quality</CardTitle>

          <div className="mt-4 flex items-center gap-4">
            <span className="text-[44px] leading-none font-semibold tracking-[-0.03em] text-white">
              {quality}%
            </span>
            <span className="text-[11px] leading-snug text-ink-300 max-w-[140px]">
              {qualityLabel(quality)}
            </span>
          </div>

          <input
            type="range"
            min="10"
            max="100"
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            aria-label="Quality"
            className="mt-5 w-full accent-white cursor-pointer"
          />
          <div className="mt-1.5 flex justify-between text-[10px] text-ink-400">
            <span>Smallest</span>
            <span>Balanced</span>
            <span>Best quality</span>
          </div>

          {doneFiles.length > 0 && (
            <div className="mt-5 flex items-center justify-between gap-3 rounded-[18px] bg-white/[0.08] px-4 py-3">
              <span className="text-[13px] text-white">
                {formatBytes(totalIn)} → {formatBytes(totalOut)}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white text-ink text-[11px] font-semibold">
                {totalSavings > 0 ? `−${totalSavings}%` : '0%'}
              </span>
            </div>
          )}

          <div className="mt-auto pt-6">
            <PillButton
              variant="light"
              onClick={compressAll}
              disabled={files.length === 0}
              className="w-full py-3.5"
            >
              <Zap size={16} />
              Compress All
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              100% Client-Side Processing
            </p>
          </div>
        </DarkCard>
      </div>

      {/* Files to compress */}
      {files.length > 0 && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium text-ink dark:text-white">
              Files to Compress ({files.length})
            </h2>
            <PillButton
              variant="dark"
              onClick={downloadZip}
              disabled={doneCount === 0 || zipping}
              className="px-4 py-2 text-[13px]"
            >
              <Download size={14} />
              {zipping ? 'Zipping...' : 'Download All as ZIP'}
            </PillButton>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {files.map((file) => {
              const savings =
                file.outSize != null
                  ? Math.round((1 - file.outSize / file.size) * 100)
                  : null
              return (
                <div
                  key={file.id}
                  className="bg-white dark:bg-ink rounded-3xl shadow-card dark:ring-1 dark:ring-white/5 p-2.5"
                >
                  <div className="relative">
                    <img
                      src={file.previewUrl}
                      alt={file.name}
                      className="w-full aspect-[4/3] object-cover rounded-[18px] bg-ink-50 dark:bg-ink-800"
                    />
                    <button
                      aria-label="Remove file"
                      onClick={() => removeFile(file.id)}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-ink/60 hover:bg-ink/80 text-white flex items-center justify-center transition-colors"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <div className="px-1.5 pt-3 pb-1">
                    <p className="text-sm font-medium text-ink dark:text-white truncate">
                      {file.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-400" title="Original → Compressed">
                      {formatBytes(file.size)} →{' '}
                      {file.outSize != null ? formatBytes(file.outSize) : '...'}
                    </p>
                    <div className="mt-2.5 h-1 bg-ink-50 dark:bg-ink-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          file.status === 'error' ? 'bg-red-500' : 'bg-ink dark:bg-white'
                        }`}
                        style={{ width: `${file.progress}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2 min-h-[30px]">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] ${
                          file.status === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-ink-700 dark:text-ink-200 font-medium'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            file.status === 'error'
                              ? 'bg-red-500'
                              : file.status === 'done'
                              ? 'bg-ink dark:bg-white'
                              : 'bg-ink-300 dark:bg-ink-500'
                          }`}
                        />
                        {file.status === 'done' && savings != null
                          ? savings > 0
                            ? `−${savings}%`
                            : '0%'
                          : statusText[file.status]}
                      </span>
                      {file.status === 'done' && (
                        <button
                          onClick={() => downloadOne(file)}
                          aria-label="Download"
                          className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white hover:bg-ink-800 dark:bg-white dark:text-ink dark:hover:bg-ink-100 px-3 py-1.5 text-[11px] font-semibold uppercase transition-colors"
                        >
                          <Download size={12} />
                          {fileExt(file.name)}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Feature cards */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 pb-2">
        {features.map(({ icon: Icon, title: t, description: d }) => (
          <div
            key={t}
            className="flex items-start gap-3.5 p-5 rounded-3xl bg-white/60 dark:bg-white/[0.04] ring-1 ring-white/70 dark:ring-white/5"
          >
            <span className="w-10 h-10 rounded-full bg-ink dark:bg-white flex items-center justify-center shrink-0 text-white dark:text-ink">
              <Icon size={17} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink dark:text-white">{t}</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-500 dark:text-ink-300">{d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
