import { useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import JSZip from 'jszip'
import UPNG from 'upng-js'
import { UploadCloud, Lock, Download, Zap, X, Gem, ShieldCheck, AlertCircle } from 'lucide-react'
import {
  MAX_SIZE,
  formatBytes,
  baseName,
  downloadBlob,
  drawToCanvas,
  canvasToBlob,
  toDrawableBlob,
  isHeic,
} from '../lib/imageUtils'

// One sidebar entry covers all of these; each stays its own route for SEO.
// Keep in sync with the converter entries in App.jsx.
export const IMAGE_CONVERTERS = [
  { id: 'jpg-to-png', label: 'JPG → PNG' },
  { id: 'png-to-jpg', label: 'PNG → JPG' },
  { id: 'jfif-to-jpg', label: 'JFIF → JPG' },
  { id: 'png-to-webp', label: 'PNG → WEBP' },
  { id: 'webp-to-png', label: 'WEBP → PNG' },
  { id: 'webp-to-jpg', label: 'WEBP → JPG' },
  { id: 'heic-to-jpg', label: 'HEIC → JPG' },
]

async function convertImage(file, outputMime, pngColors) {
  const source = await toDrawableBlob(file)
  const background = outputMime === 'image/jpeg' ? '#ffffff' : undefined
  const { canvas, ctx } = await drawToCanvas(source, background)

  if (outputMime === 'image/png') {
    // UPNG compresses far better than canvas.toBlob; pngColors > 0 quantizes
    // to a palette (much smaller file), 0 keeps it fully lossless.
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const buffer = UPNG.encode([data.buffer], width, height, pngColors)
    return new Blob([buffer], { type: 'image/png' })
  }

  return canvasToBlob(canvas, outputMime, 0.92)
}

export default function ImageConverterPage({
  title,
  description,
  dropTitle,
  dropHint,
  outLabel,
  qualityFeature,
  acceptMimes,
  acceptExts,
  acceptAttr,
  outputMime,
  outputExt,
  zipName,
}) {
  const [files, setFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)
  const [pngMode, setPngMode] = useState('optimized')
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const isPng = outputMime === 'image/png'

  const updateFile = (id, patch) =>
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))

  const convert = async (entry, mode = pngMode) => {
    updateFile(entry.id, { status: 'converting', progress: 60 })
    try {
      const pngColors = isPng && mode === 'optimized' ? 256 : 0
      const blob = await convertImage(entry.file, outputMime, pngColors)
      const patch = {
        status: 'done',
        progress: 100,
        outBlob: blob,
        outSize: blob.size,
      }
      // Browsers can't render HEIC in <img>, so preview the converted output
      if (isHeic(entry.file)) patch.previewUrl = URL.createObjectURL(blob)
      setFiles((prev) =>
        prev.map((f) => {
          if (f.id !== entry.id) return f
          if (patch.previewUrl && f.previewUrl) URL.revokeObjectURL(f.previewUrl)
          return { ...f, ...patch }
        })
      )
    } catch {
      updateFile(entry.id, { status: 'error', progress: 0 })
    }
  }

  const changeMode = (mode) => {
    if (mode === pngMode) return
    setPngMode(mode)
    files.forEach((f) => convert(f, mode))
  }

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList)
    const accepted = incoming.filter((f) => {
      const name = f.name.toLowerCase()
      const typeOk =
        acceptExts.some((ext) => name.endsWith(ext)) || acceptMimes.includes(f.type)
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
    entries.forEach((entry) => convert(entry))
  }

  const removeFile = (id) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((f) => f.id !== id)
    })
  }

  const convertAll = () => {
    files.filter((f) => f.status === 'ready' || f.status === 'error').forEach(convert)
  }

  const downloadOne = (file) => {
    if (file.outBlob) downloadBlob(file.outBlob, `${baseName(file.name)}.${outputExt}`)
  }

  const downloadZip = async () => {
    const converted = files.filter((f) => f.outBlob)
    if (converted.length === 0 || zipping) return
    setZipping(true)
    try {
      const zip = new JSZip()
      converted.forEach((f) => zip.file(`${baseName(f.name)}.${outputExt}`, f.outBlob))
      const blob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(blob, zipName)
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
      icon: Zap,
      title: 'Fast Conversion',
      description:
        'Optimized browser engines ensure your files are converted in milliseconds directly in your RAM.',
    },
    {
      icon: Gem,
      title: 'Lossless Quality',
      description: qualityFeature,
    },
    {
      icon: ShieldCheck,
      title: 'Secure by Design',
      description:
        'No file ever touches our servers. Your privacy is guaranteed by local processing technology.',
    },
  ]

  return (
    <>
      <section className="pt-12 pb-8 px-6 text-center">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          {title}
        </h1>
        <p className="mt-3 max-w-xl mx-auto text-slate-500 dark:text-slate-400">
          {description}
        </p>

        {/* Conversion switcher — dropdown on phones, pill tabs from sm up */}
        <select
          value={pathname.slice(1)}
          onChange={(e) => navigate(`/${e.target.value}`)}
          aria-label="Choose conversion"
          className="mt-5 sm:hidden w-full max-w-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          {IMAGE_CONVERTERS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <div className="mt-5 hidden sm:inline-flex flex-wrap justify-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
          {IMAGE_CONVERTERS.map(({ id, label }) => (
            <NavLink
              key={id}
              to={`/${id}`}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </div>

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
              accept={acceptAttr}
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <div className="w-16 h-16 rounded-full bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 transition-colors">
              <UploadCloud size={28} className="text-blue-500" />
            </div>
            <p className="mt-5 font-semibold text-slate-800 dark:text-slate-200">{dropTitle}</p>
            <p className="mt-1.5 text-sm text-slate-400 dark:text-slate-500">{dropHint}</p>
          </div>
        </div>

        {isPng && (
          <div className="mt-5 flex flex-col items-center gap-2">
            <div className="inline-flex gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
              <button
                onClick={() => changeMode('optimized')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  pngMode === 'optimized'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Optimized &mdash; smaller file
              </button>
              <button
                onClick={() => changeMode('lossless')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  pngMode === 'lossless'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Lossless &mdash; max quality
              </button>
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-md">
              PNG is a lossless format, so photos converted from JPG grow several
              times larger. Optimized mode shrinks the file dramatically with a
              near-invisible quality trade-off.
            </p>
          </div>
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

      {/* Files to convert */}
      {files.length > 0 && (
        <section className="max-w-5xl mx-auto px-6 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Files to Convert ({files.length})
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
                onClick={convertAll}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                <Zap size={14} />
                Convert All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {files.map((file) => (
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
                      <p className="text-slate-400 dark:text-slate-500">{outLabel}</p>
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
                  {file.status === 'done' && (
                    <button
                      onClick={() => downloadOne(file)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900 rounded-lg py-1.5 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                    >
                      <Download size={12} />
                      Download {outputExt.toUpperCase()}
                    </button>
                  )}
                  {file.status === 'error' && (
                    <p className="mt-3 text-center text-[11px] text-red-500">
                      Conversion failed
                    </p>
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
