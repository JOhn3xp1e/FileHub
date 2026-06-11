import { useRef, useState } from 'react'
import JSZip from 'jszip'
import {
  UploadCloud,
  Lock,
  Download,
  Wand2,
  X,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { MAX_SIZE, formatBytes, baseName, downloadBlob } from '../lib/imageUtils'
import { removeImageBackground } from '../lib/removeBg'

const ACCEPT_EXTS = ['.jpg', '.jpeg', '.png', '.webp']
const ACCEPT_ATTR = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

// Checkerboard so the transparent output reads as transparent, not white
const CHECKER = {
  backgroundImage:
    'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
}

const statusLabels = {
  queued: 'Waiting...',
  processing: 'Removing background...',
}

export default function RemoveBackground() {
  const [files, setFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)
  const [engineState, setEngineState] = useState('cold') // cold | loading | ready
  const [modelProgress, setModelProgress] = useState(0)
  const inputRef = useRef(null)
  // Heavy GPU/CPU work — process one image at a time
  const queueRef = useRef(Promise.resolve())
  // Aggregate per-asset download bytes into one overall model-download bar
  const downloadedRef = useRef({})

  const updateFile = (id, patch) =>
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))

  const process = (entry) => {
    updateFile(entry.id, { status: 'queued', progress: 0 })
    queueRef.current = queueRef.current.then(async () => {
      try {
        setEngineState((s) => (s === 'ready' ? s : 'loading'))
        updateFile(entry.id, { status: 'processing', progress: 0 })
        const blob = await removeImageBackground(entry.file, {
          onDownload: (key, current, total) => {
            downloadedRef.current[key] = { current, total }
            const vals = Object.values(downloadedRef.current)
            const cur = vals.reduce((a, b) => a + b.current, 0)
            const tot = vals.reduce((a, b) => a + b.total, 0)
            if (tot) setModelProgress(Math.min(1, cur / tot))
          },
          onCompute: (_key, current, total) => {
            // The model is loaded once compute starts — drop the download bar
            setEngineState('ready')
            updateFile(entry.id, { progress: Math.round((current / total) * 100) })
          },
        })
        setEngineState('ready')
        const outUrl = URL.createObjectURL(blob)
        setFiles((prev) =>
          prev.map((f) => {
            if (f.id !== entry.id) return f
            if (f.outUrl) URL.revokeObjectURL(f.outUrl)
            return {
              ...f,
              status: 'done',
              progress: 100,
              outBlob: blob,
              outSize: blob.size,
              outUrl,
            }
          })
        )
      } catch (err) {
        console.error('Background removal failed:', err)
        setEngineState((s) => (s === 'loading' ? 'cold' : s))
        updateFile(entry.id, { status: 'error', progress: 0 })
        const detail = err?.message ? ` (${String(err.message).slice(0, 160)})` : ''
        setError(`Background removal failed${detail} — press Retry to try again.`)
      }
    })
  }

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList)
    const accepted = incoming.filter((f) => {
      const name = f.name.toLowerCase()
      const typeOk = ACCEPT_EXTS.some((ext) => name.endsWith(ext)) || f.type.startsWith('image/')
      return typeOk && f.size <= MAX_SIZE
    })
    const rejected = incoming.length - accepted.length
    setError(
      rejected > 0
        ? `${rejected} file${rejected > 1 ? 's' : ''} skipped — use JPG, PNG or WEBP up to 50MB.`
        : ''
    )

    const entries = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
      status: 'queued',
      progress: 0,
      outBlob: null,
      outSize: null,
      outUrl: null,
    }))

    setFiles((prev) => [...prev, ...entries])
    entries.forEach((entry) => process(entry))
  }

  const removeFile = (id) =>
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      if (target?.outUrl) URL.revokeObjectURL(target.outUrl)
      return prev.filter((f) => f.id !== id)
    })

  const retryFailed = () => {
    files.filter((f) => f.status === 'error').forEach(process)
  }

  const downloadOne = (file) => {
    if (file.outBlob) downloadBlob(file.outBlob, `${baseName(file.name)}-no-bg.png`)
  }

  const downloadZip = async () => {
    const done = files.filter((f) => f.outBlob)
    if (done.length === 0 || zipping) return
    setZipping(true)
    try {
      const zip = new JSZip()
      done.forEach((f) => zip.file(`${baseName(f.name)}-no-bg.png`, f.outBlob))
      const blob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(blob, 'background-removed.zip')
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

  const features = [
    {
      icon: Sparkles,
      title: 'AI-Powered',
      description:
        'A neural segmentation model cleanly separates the subject from the background — hair, edges and all.',
    },
    {
      icon: Wand2,
      title: 'Transparent PNG',
      description:
        'Get a ready-to-use cutout on a transparent background, perfect for logos, products and profile pictures.',
    },
    {
      icon: ShieldCheck,
      title: '100% Private',
      description:
        'Your photo is processed on your own device and never uploaded. Only the AI model is downloaded, once.',
    },
  ]

  return (
    <>
      <section className="pt-12 pb-8 px-6 text-center">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Background Remover
        </h1>
        <p className="mt-3 max-w-xl mx-auto text-slate-500 dark:text-slate-400">
          Remove the background from any image automatically and get a transparent PNG —
          powered by AI running entirely in your browser. No uploads, no watermarks.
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
              accept={ACCEPT_ATTR}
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
              Drop your image here or click to browse
            </p>
            <p className="mt-1.5 text-sm text-slate-400 dark:text-slate-500">
              Supports JPG, PNG and WEBP up to 50MB per file
            </p>
          </div>
        </div>

        <p className="mt-4 max-w-xl mx-auto text-xs text-slate-400 dark:text-slate-500">
          The first image also downloads the AI model (~80&nbsp;MB, once) — it&apos;s cached
          afterwards, and WebGPU is used for speed when your browser supports it.
        </p>

        {engineState === 'loading' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
            <Loader2 size={14} className="animate-spin" />
            Loading AI model ({Math.round(modelProgress * 100)}%) — only needed the first time...
          </p>
        )}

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

      {/* Files */}
      {files.length > 0 && (
        <section className="max-w-5xl mx-auto px-6 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Images ({files.length})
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
                onClick={retryFailed}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                <Wand2 size={14} />
                Retry Failed
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {files.map((file) => (
              <div
                key={file.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
              >
                <div
                  className="relative h-32 flex items-center justify-center"
                  style={file.status === 'done' ? CHECKER : undefined}
                >
                  <img
                    src={file.status === 'done' ? file.outUrl : file.previewUrl}
                    alt={file.name}
                    className={`w-full h-full ${
                      file.status === 'done' ? 'object-contain' : 'object-cover'
                    }`}
                  />
                  {file.status === 'processing' && (
                    <div className="absolute inset-0 bg-white/60 dark:bg-slate-950/60 flex items-center justify-center">
                      <Loader2 size={22} className="text-blue-500 animate-spin" />
                    </div>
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
                      <p className="text-slate-400 dark:text-slate-500">PNG Size</p>
                      <p className="font-medium text-slate-600 dark:text-slate-300">
                        {file.outSize != null ? formatBytes(file.outSize) : '...'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        file.status === 'error' ? 'bg-red-500' : 'bg-blue-500'
                      }`}
                      style={{ width: `${file.progress}%` }}
                    />
                  </div>
                  {statusLabels[file.status] && (
                    <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                      {statusLabels[file.status]}
                    </p>
                  )}
                  {file.status === 'done' && (
                    <button
                      onClick={() => downloadOne(file)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900 rounded-lg py-1.5 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                    >
                      <Download size={12} />
                      Download PNG
                    </button>
                  )}
                  {file.status === 'error' && (
                    <p className="mt-3 text-center text-[11px] text-red-500">Failed</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Feature cards */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {features.map(({ icon: Icon, title: t, description: d }) => (
            <div
              key={t}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6"
            >
              <Icon size={22} className="text-blue-500" />
              <h3 className="mt-3 font-bold text-slate-900 dark:text-white">{t}</h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
