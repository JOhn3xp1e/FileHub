import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import JSZip from 'jszip'
import UPNG from 'upng-js'
import {
  UploadCloud,
  Lock,
  Download,
  Zap,
  X,
  Gem,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
} from 'lucide-react'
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
import Dropdown from './Dropdown'
import { PageHeader, PillTabs, DarkCard, CardTitle, Segmented, PillButton } from './ui'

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

  // Display-only: "JPG" / "PNG" for the big format line in the Output card
  const [fromFmt, toFmt] = (
    IMAGE_CONVERTERS.find((c) => c.id === pathname.slice(1))?.label || ''
  ).split(' → ')

  const statusText = {
    ready: 'Ready',
    converting: 'Converting',
    done: 'Done',
    error: 'Conversion failed',
  }

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader title={title} subtitle={description} />

      {/* Conversion switcher — dropdown on phones, pill tabs from sm up */}
      <Dropdown
        className="mt-5 sm:hidden w-full"
        ariaLabel="Choose conversion"
        options={IMAGE_CONVERTERS.map(({ id, label }) => ({ value: id, label }))}
        value={pathname.slice(1)}
        onChange={(id) => navigate(`/${id}`)}
      />
      <PillTabs
        className="mt-5 hidden sm:flex"
        items={IMAGE_CONVERTERS.map(({ id, label }) => ({ to: `/${id}`, label }))}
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
            accept={acceptAttr}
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
            <p className="text-[17px] font-medium text-ink dark:text-white">{dropTitle}</p>
            <p className="mt-1 text-[13px] text-ink-400">{dropHint}</p>
            <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-1.5">
              {['No uploads', 'No watermark', 'Free'].map((chip) => (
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

        {/* Output options */}
        <DarkCard className="p-6 flex flex-col">
          <CardTitle dark>Output</CardTitle>

          <p className="mt-4 flex items-center gap-3 text-[34px] leading-none font-semibold tracking-[-0.03em]">
            <span className="text-ink-400">{fromFmt}</span>
            <ArrowRight size={20} className="text-ink-300" />
            <span className="text-white">{toFmt || outputExt.toUpperCase()}</span>
          </p>

          {isPng && (
            <div className="mt-5">
              <Segmented
                dark
                value={pngMode}
                onChange={changeMode}
                options={[
                  { value: 'optimized', label: 'Optimized — smaller' },
                  { value: 'lossless', label: 'Lossless — max quality' },
                ]}
              />
              <p className="mt-2.5 text-[11px] leading-relaxed text-ink-300">
                PNG is a lossless format, so photos converted from JPG grow several
                times larger. Optimized mode shrinks the file dramatically with a
                near-invisible quality trade-off.
              </p>
            </div>
          )}

          <div className="mt-auto pt-6">
            <PillButton
              variant="light"
              onClick={convertAll}
              disabled={files.length === 0}
              className="w-full py-3.5"
            >
              <Zap size={16} />
              Convert All
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              100% Client-Side Processing
            </p>
          </div>
        </DarkCard>
      </div>

      {/* Files to convert */}
      {files.length > 0 && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium text-ink dark:text-white">
              Files to Convert ({files.length})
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
                  <p
                    className="mt-0.5 text-[11px] text-ink-400"
                    title={`Original → ${outLabel}`}
                  >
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
                      {statusText[file.status]}
                    </span>
                    {file.status === 'done' && (
                      <button
                        onClick={() => downloadOne(file)}
                        aria-label={`Download ${outputExt.toUpperCase()}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white hover:bg-ink-800 dark:bg-white dark:text-ink dark:hover:bg-ink-100 px-3 py-1.5 text-[11px] font-semibold transition-colors"
                      >
                        <Download size={12} />
                        {outputExt.toUpperCase()}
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
