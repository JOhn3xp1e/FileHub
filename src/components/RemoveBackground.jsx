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
import { PageHeader, DarkCard, CardTitle, StatList, PillButton } from './ui'

const ACCEPT_EXTS = ['.jpg', '.jpeg', '.png', '.webp']
const ACCEPT_ATTR = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

// Checkerboard so the transparent output reads as transparent, not white
const CHECKER = {
  backgroundImage:
    'linear-gradient(45deg, #D1D1D6 25%, transparent 25%), linear-gradient(-45deg, #D1D1D6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #D1D1D6 75%), linear-gradient(-45deg, transparent 75%, #D1D1D6 75%)',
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

  const engineLabel = { cold: 'Not loaded', loading: 'Loading', ready: 'Ready' }

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Background Remover"
        subtitle="Remove the background from any image automatically and get a transparent PNG — powered by AI running entirely in your browser. No uploads, no watermarks."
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
            accept={ACCEPT_ATTR}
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
              Drop your image here or click to browse
            </p>
            <p className="mt-1 text-[13px] text-ink-400">
              Supports JPG, PNG and WEBP up to 50MB per file
            </p>
            <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-1.5">
              {['No uploads', 'No watermark', 'Transparent PNG'].map((chip) => (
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

        {/* AI engine */}
        <DarkCard className="p-6 flex flex-col">
          <CardTitle dark>AI Background Removal</CardTitle>

          <StatList
            className="mt-2"
            items={[
              { label: 'Images', value: files.length },
              { label: 'Done', value: doneCount },
              { label: 'AI model', value: engineLabel[engineState] },
            ]}
          />

          {engineState === 'loading' ? (
            <div className="mt-3 rounded-[18px] bg-white/[0.08] px-4 py-3.5">
              <p className="flex items-center gap-2 text-[13px] text-white">
                <Loader2 size={14} className="animate-spin" />
                Loading AI model ({Math.round(modelProgress * 100)}%) — only needed the first time...
              </p>
              <div className="mt-2.5 h-1 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all duration-500"
                  style={{ width: `${Math.round(modelProgress * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[11px] leading-relaxed text-ink-300">
              The first image also downloads the AI model (~80&nbsp;MB, once) — it&apos;s cached
              afterwards, and WebGPU is used for speed when your browser supports it.
            </p>
          )}

          <div className="mt-auto pt-6">
            <PillButton
              variant="light"
              onClick={retryFailed}
              disabled={files.length === 0}
              className="w-full py-3.5"
            >
              <Wand2 size={16} />
              Retry Failed
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              100% Client-Side Processing
            </p>
          </div>
        </DarkCard>
      </div>

      {/* Files */}
      {files.length > 0 && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium text-ink dark:text-white">
              Images ({files.length})
            </h2>
            <PillButton
              variant="outline"
              onClick={downloadZip}
              disabled={doneCount === 0 || zipping}
              className="px-4 py-2 text-[13px]"
            >
              <Download size={14} />
              {zipping ? 'Zipping...' : 'Download All as ZIP'}
            </PillButton>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {files.map((file) => (
              <div
                key={file.id}
                className="bg-white dark:bg-ink rounded-3xl shadow-card dark:ring-1 dark:ring-white/5 p-2.5"
              >
                <div
                  className="relative aspect-[4/3] rounded-[18px] overflow-hidden bg-ink-50 dark:bg-ink-800 flex items-center justify-center"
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
                    <div className="absolute inset-0 bg-white/60 dark:bg-ink/60 flex items-center justify-center">
                      <Loader2 size={22} className="text-ink dark:text-white animate-spin" />
                    </div>
                  )}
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
                  <p className="mt-0.5 text-[11px] text-ink-400" title="Original → PNG Size">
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
                          : 'text-ink-700 dark:text-ink-200'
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
                      {statusLabels[file.status] ||
                        (file.status === 'done' ? 'Done' : file.status === 'error' ? 'Failed' : '')}
                    </span>
                    {file.status === 'done' && (
                      <button
                        onClick={() => downloadOne(file)}
                        aria-label="Download PNG"
                        className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white hover:bg-ink-800 dark:bg-white dark:text-ink dark:hover:bg-ink-100 px-3 py-1.5 text-[11px] font-semibold transition-colors"
                      >
                        <Download size={12} />
                        PNG
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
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
