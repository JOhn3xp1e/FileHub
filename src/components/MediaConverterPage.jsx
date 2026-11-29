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
  Cpu,
} from 'lucide-react'
import { formatBytes, baseName, fileExt, downloadBlob } from '../lib/imageUtils'
import { getFFmpeg, fetchFile } from '../lib/ffmpeg'
import Dropdown from './Dropdown'
import { PageHeader, Card, DarkCard, StatList, PillButton } from './ui'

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
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader title={title} subtitle={description} />

      {/* Tool switcher — dropdown on phones, pill tabs from sm up */}
      <Dropdown
        className="mt-5 sm:hidden w-full"
        ariaLabel="Choose media tool"
        options={MEDIA_CONVERTERS.map(({ id, label }) => ({ value: id, label }))}
        value={pathname.slice(1)}
        onChange={(id) => navigate(`/${id}`)}
      />
      <nav className="mt-5 hidden sm:flex flex-wrap gap-2.5">
        {MEDIA_CONVERTERS.map(({ id, label }) => (
          <NavLink
            key={id}
            to={`/${id}`}
            className={({ isActive }) =>
              `px-[18px] py-2.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-ink text-white dark:bg-white dark:text-ink'
                  : 'bg-white text-ink-700 hover:bg-ink-50 dark:bg-ink-800 dark:text-ink-200 dark:hover:bg-ink-700'
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} className="shrink-0" />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: dropzone */}
        <div>
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
            className={`w-full rounded-4xl border-[1.5px] border-dashed px-6 py-12 sm:py-14 flex flex-col sm:flex-row items-center justify-center gap-5 text-center sm:text-left cursor-pointer transition-colors ${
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
            </div>
          </div>

          {notice && (
            <p className="mt-3 px-1 text-xs text-ink-500 dark:text-ink-300">{notice}</p>
          )}
        </div>

        {/* Right: engine + summary */}
        <DarkCard className="p-6 lg:sticky lg:top-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0">
              <Cpu size={17} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">FFmpeg engine</p>
              <p className="mt-0.5 text-[11px] text-ink-300">WebAssembly &middot; runs in your browser</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  engineState === 'ready' ? 'bg-white' : 'bg-ink-400'
                }`}
              />
              {engineState === 'ready' ? 'Ready' : engineState === 'loading' ? 'Loading' : 'Idle'}
            </span>
          </div>

          {engineState === 'loading' && (
            <div className="mt-4 rounded-[18px] bg-white/[0.08] px-4 py-3.5">
              <p className="flex items-start gap-2 text-xs text-ink-200">
                <Loader2 size={14} className="animate-spin shrink-0 mt-px" />
                <span>
                  Loading conversion engine ({Math.round(engineProgress * 100)}% of ~31 MB) — only
                  needed the first time...
                </span>
              </p>
              <div className="mt-3 h-1 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all duration-300"
                  style={{ width: `${Math.round(engineProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          <StatList
            className="mt-3"
            items={[
              { label: 'Files', value: files.length },
              { label: 'Converted', value: files.length > 0 ? `${doneCount}/${files.length}` : '—' },
              { label: 'Output format', value: outputExt.toUpperCase() },
            ]}
          />

          <PillButton
            variant="light"
            onClick={downloadZip}
            disabled={doneCount === 0 || zipping}
            className="mt-6 w-full py-3.5"
          >
            <Download size={16} />
            {zipping ? 'Zipping...' : 'Download All as ZIP'}
          </PillButton>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
            <Lock size={11} />
            100% Client-Side Processing
          </p>
        </DarkCard>
      </div>

      {/* Files to convert */}
      {files.length > 0 && (
        <div className="mt-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium text-ink dark:text-white">
              Files to Convert ({files.length})
            </h2>
            <PillButton variant="outline" onClick={convertAll} className="px-4 py-2 text-[13px]">
              <Zap size={14} />
              Retry Failed
            </PillButton>
          </div>

          <div className="mt-3.5 space-y-2.5">
            {files.map((file) => (
              <div
                key={file.id}
                className="bg-white dark:bg-ink rounded-[20px] shadow-card dark:ring-1 dark:ring-white/5 p-3 pr-4 flex flex-wrap sm:flex-nowrap items-center gap-x-3.5 gap-y-3"
              >
                <span className="w-14 h-12 rounded-[12px] bg-ink dark:bg-white flex items-center justify-center shrink-0">
                  <TileIcon size={18} className="text-white dark:text-ink" />
                </span>
                <div className="flex-1 sm:flex-none sm:w-[34%] min-w-0">
                  <p className="text-sm font-medium text-ink dark:text-white truncate">
                    {file.name}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-400 truncate">
                    Original {formatBytes(file.size)} &middot;{' '}
                    <span className="uppercase">
                      {fileExt(file.name) || 'file'} → {outputExt}
                    </span>
                  </p>
                </div>

                <div className="order-last sm:order-none w-full sm:w-auto sm:flex-1 min-w-0">
                  <div className="h-1.5 bg-ink-100 dark:bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        file.status === 'error' ? 'bg-red-500' : 'bg-ink dark:bg-white'
                      }`}
                      style={{ width: `${file.progress}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
                    <span className="text-ink-500 dark:text-ink-300">
                      {statusLabels[file.status] && (
                        <>
                          {statusLabels[file.status]}
                          {file.status === 'converting' && ` ${file.progress}%`}
                        </>
                      )}
                      {file.status === 'done' && 'Done'}
                      {file.status === 'error' && (
                        <span className="text-red-600 dark:text-red-400">Conversion failed</span>
                      )}
                    </span>
                    <span className="text-ink-500 dark:text-ink-300 whitespace-nowrap">
                      {outLabel}{' '}
                      <span className="font-medium text-ink dark:text-white">
                        {file.outSize != null ? formatBytes(file.outSize) : '...'}
                      </span>
                    </span>
                  </div>
                </div>

                {file.status === 'done' && (
                  <button
                    onClick={() => downloadOne(file)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white hover:bg-ink-800 dark:bg-white dark:text-ink dark:hover:bg-ink-100 px-3.5 py-2 text-xs font-medium transition-colors shrink-0"
                  >
                    <Download size={13} />
                    Download {outputExt.toUpperCase()}
                  </button>
                )}
                <button
                  aria-label="Remove file"
                  onClick={() => removeFile(file.id)}
                  className="w-8 h-8 -mr-1 rounded-full text-ink-500 hover:text-ink hover:bg-ink-50 dark:hover:text-white dark:hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feature cards */}
      <div className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-5">
        {features.map(({ icon: Icon, title: t, description: d }) => (
          <Card key={t} className="flex items-start gap-3.5 p-5 rounded-3xl">
            <span className="w-10 h-10 rounded-full bg-ink dark:bg-white flex items-center justify-center shrink-0">
              <Icon size={17} className="text-white dark:text-ink" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink dark:text-white">{t}</h3>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-300 leading-relaxed">{d}</p>
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}
