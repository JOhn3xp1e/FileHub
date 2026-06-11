import { useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import JSZip from 'jszip'
import {
  UploadCloud,
  Lock,
  Download,
  Zap,
  X,
  Gem,
  ShieldCheck,
  AlertCircle,
  FileAudio,
  Loader2,
} from 'lucide-react'
import { formatBytes, baseName, fileExt, downloadBlob } from '../lib/imageUtils'
import { getFFmpeg, fetchFile } from '../lib/ffmpeg'
import Dropdown from './Dropdown'

// One sidebar entry covers all of these; each stays its own route for SEO.
// Keep in sync with the media entries in App.jsx.
export const MEDIA_CONVERTERS = [
  { id: 'mp4-to-mp3', label: 'MP4 → MP3' },
  { id: 'wav-to-mp3', label: 'WAV → MP3' },
  { id: 'mp4-to-gif', label: 'MP4 → GIF' },
  { id: 'mov-to-mp4', label: 'MOV → MP4' },
  { id: 'webm-to-mp4', label: 'WEBM → MP4' },
  { id: 'video-compress', label: 'Compress Video' },
]

const MAX_MEDIA_SIZE = 200 * 1024 * 1024

const statusLabels = {
  queued: 'Waiting in queue...',
  converting: 'Converting...',
}

export default function MediaConverterPage({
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
  ffmpegArgs,
  zipName,
  tileIcon: TileIcon = FileAudio,
  notice,
}) {
  const [files, setFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)
  const [engineState, setEngineState] = useState('cold') // cold | loading | ready
  const [engineProgress, setEngineProgress] = useState(0)
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // ffmpeg.wasm runs one job at a time, so conversions are chained sequentially
  const queueRef = useRef(Promise.resolve())

  const updateFile = (id, patch) =>
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))

  const convert = (entry) => {
    updateFile(entry.id, { status: 'queued', progress: 0 })
    queueRef.current = queueRef.current.then(async () => {
      try {
        setEngineState((s) => (s === 'ready' ? s : 'loading'))
        const ffmpeg = await getFFmpeg((p) => setEngineProgress(p))
        setEngineState('ready')
        updateFile(entry.id, { status: 'converting', progress: 0 })

        const inName = `in-${entry.id}.${fileExt(entry.name) || 'dat'}`
        const outName = `out-${entry.id}.${outputExt}`
        const onProgress = ({ progress }) =>
          updateFile(entry.id, {
            progress: Math.min(99, Math.max(1, Math.round(progress * 100))),
          })

        ffmpeg.on('progress', onProgress)
        try {
          await ffmpeg.writeFile(inName, await fetchFile(entry.file))
          await ffmpeg.exec(ffmpegArgs(inName, outName))
          const data = await ffmpeg.readFile(outName)
          const blob = new Blob([data.buffer], { type: outputMime })
          updateFile(entry.id, {
            status: 'done',
            progress: 100,
            outBlob: blob,
            outSize: blob.size,
          })
        } finally {
          ffmpeg.off('progress', onProgress)
          await ffmpeg.deleteFile(inName).catch(() => {})
          await ffmpeg.deleteFile(outName).catch(() => {})
        }
      } catch (err) {
        console.error('Conversion failed:', err)
        setEngineState((s) => (s === 'loading' ? 'cold' : s))
        updateFile(entry.id, { status: 'error', progress: 0 })
        // Surface the real cause — most users (especially on mobile)
        // can't open a devtools console to find it
        const detail = err?.message ? ` (${String(err.message).slice(0, 160)})` : ''
        setError(`Conversion failed${detail} — press Retry Failed to try again.`)
      }
    })
  }

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList)
    const accepted = incoming.filter((f) => {
      const name = f.name.toLowerCase()
      const typeOk =
        acceptExts.some((ext) => name.endsWith(ext)) || acceptMimes.includes(f.type)
      return typeOk && f.size <= MAX_MEDIA_SIZE
    })
    const rejected = incoming.length - accepted.length
    setError(
      rejected > 0
        ? `${rejected} file${rejected > 1 ? 's' : ''} skipped — wrong format or over 200MB.`
        : ''
    )

    const entries = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      status: 'queued',
      progress: 0,
      outBlob: null,
      outSize: null,
    }))

    setFiles((prev) => [...prev, ...entries])
    entries.forEach((entry) => convert(entry))
  }

  const removeFile = (id) => setFiles((prev) => prev.filter((f) => f.id !== id))

  const convertAll = () => {
    files.filter((f) => f.status === 'error').forEach(convert)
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
      title: 'Full FFmpeg Power',
      description:
        'The same engine used by professional studios, compiled to WebAssembly and running right in your browser.',
    },
    {
      icon: Gem,
      title: 'Studio Quality',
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

        {/* Tool switcher — dropdown on phones, pill tabs from sm up */}
        <Dropdown
          className="mt-5 sm:hidden w-full max-w-xs mx-auto"
          ariaLabel="Choose media tool"
          options={MEDIA_CONVERTERS.map(({ id, label }) => ({ value: id, label }))}
          value={pathname.slice(1)}
          onChange={(id) => navigate(`/${id}`)}
        />
        <div className="mt-5 hidden sm:inline-flex flex-wrap justify-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
          {MEDIA_CONVERTERS.map(({ id, label }) => (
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

        {notice && (
          <p className="mt-4 max-w-xl mx-auto text-xs text-slate-400 dark:text-slate-500">
            {notice}
          </p>
        )}

        {engineState === 'loading' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
            <Loader2 size={14} className="animate-spin" />
            Loading conversion engine ({Math.round(engineProgress * 100)}% of ~31 MB) — only
            needed the first time...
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
                <div className="relative h-28 bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-800 dark:to-slate-800/40 flex items-center justify-center">
                  <TileIcon size={36} className="text-blue-400 dark:text-blue-500" />
                  <span className="absolute bottom-2 left-2 text-[10px] font-bold uppercase tracking-wide bg-white/80 dark:bg-slate-950/70 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded">
                    {fileExt(file.name) || 'file'} → {outputExt}
                  </span>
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
                  {statusLabels[file.status] && (
                    <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                      {statusLabels[file.status]}
                      {file.status === 'converting' && ` ${file.progress}%`}
                    </p>
                  )}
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
