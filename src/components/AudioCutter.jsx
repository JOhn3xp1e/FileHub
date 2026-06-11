import { useRef, useState } from 'react'
import {
  Info,
  Trash2,
  Lock,
  Plus,
  AlertCircle,
  Scissors,
  Download,
  Loader2,
  Music2,
} from 'lucide-react'
import { formatBytes, baseName, fileExt, downloadBlob } from '../lib/imageUtils'
import { getFFmpeg, fetchFile } from '../lib/ffmpeg'

const MAX_MEDIA_SIZE = 200 * 1024 * 1024
const ACCEPT_EXTS = ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac']

// Accepts "90", "1:30" or "1:30.5"
function parseTime(str) {
  const parts = str.trim().split(':')
  if (parts.length === 0 || parts.some((p) => p === '' || Number.isNaN(Number(p)))) return NaN
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0)
}

function formatTime(sec) {
  const safe = Math.max(0, sec)
  const m = Math.floor(safe / 60)
  const s = (safe - m * 60).toFixed(1).padStart(4, '0')
  return `${m}:${s}`
}

export default function AudioCutter() {
  const [entry, setEntry] = useState(null) // { file, name, size, url, duration }
  const [start, setStart] = useState('0:00.0')
  const [end, setEnd] = useState('0:00.0')
  const [format, setFormat] = useState('original') // 'original' | 'mp3'
  const [cutting, setCutting] = useState(false)
  const [engineLoading, setEngineLoading] = useState(false)
  const [engineProgress, setEngineProgress] = useState(0)
  const [result, setResult] = useState(null) // { blob, size, url, ext }
  const [error, setError] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef(null)
  const audioRef = useRef(null)

  const clearResult = () => {
    setResult((r) => {
      if (r) URL.revokeObjectURL(r.url)
      return null
    })
  }

  const addFile = (fileList) => {
    const file = Array.from(fileList).find((f) => {
      const name = f.name.toLowerCase()
      return ACCEPT_EXTS.some((ext) => name.endsWith(ext)) || f.type.startsWith('audio/')
    })
    if (!file) {
      setError('Only audio files are supported (MP3, WAV, M4A, AAC, OGG, FLAC).')
      return
    }
    if (file.size > MAX_MEDIA_SIZE) {
      setError('File is over 200MB.')
      return
    }
    setError('')
    clearResult()
    if (entry) URL.revokeObjectURL(entry.url)
    setEntry({
      file,
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
      duration: null,
    })
    setStart('0:00.0')
    setEnd('0:00.0')
  }

  const removeFile = () => {
    if (entry) URL.revokeObjectURL(entry.url)
    clearResult()
    setEntry(null)
    setError('')
  }

  const onMetadata = () => {
    const duration = audioRef.current?.duration
    if (duration && Number.isFinite(duration)) {
      setEntry((e) => (e ? { ...e, duration } : e))
      setEnd(formatTime(duration))
    }
  }

  const usePlayhead = (which) => {
    const t = audioRef.current?.currentTime ?? 0
    if (which === 'start') setStart(formatTime(t))
    else setEnd(formatTime(t))
  }

  const startSec = parseTime(start)
  const endSec = parseTime(end)
  const selectionValid =
    entry?.duration != null &&
    !Number.isNaN(startSec) &&
    !Number.isNaN(endSec) &&
    startSec >= 0 &&
    startSec < endSec &&
    endSec <= entry.duration + 0.1
  const selectionLength = selectionValid ? endSec - startSec : 0

  const cut = async () => {
    if (!selectionValid || cutting) return
    setCutting(true)
    setError('')
    clearResult()
    const ext = fileExt(entry.name) || 'mp3'
    const outExt = format === 'mp3' ? 'mp3' : ext
    const inName = `cut-in.${ext}`
    const outName = `cut-out.${outExt}`
    try {
      setEngineLoading(true)
      const ffmpeg = await getFFmpeg((p) => setEngineProgress(p))
      setEngineLoading(false)
      try {
        await ffmpeg.writeFile(inName, await fetchFile(entry.file))
        const trim = ['-ss', String(startSec), '-to', String(endSec), '-i', inName]
        const args =
          format === 'mp3'
            ? [...trim, '-b:a', '192k', outName]
            : [...trim, '-c', 'copy', outName] // stream copy: instant and lossless
        await ffmpeg.exec(args)
        const data = await ffmpeg.readFile(outName)
        const mime = format === 'mp3' ? 'audio/mpeg' : entry.file.type || 'audio/mpeg'
        const blob = new Blob([data.buffer], { type: mime })
        setResult({ blob, size: blob.size, url: URL.createObjectURL(blob), ext: outExt })
      } finally {
        await ffmpeg.deleteFile(inName).catch(() => {})
        await ffmpeg.deleteFile(outName).catch(() => {})
      }
    } catch (err) {
      console.error('Cut failed:', err)
      setEngineLoading(false)
      const detail = err?.message ? ` (${String(err.message).slice(0, 160)})` : ''
      setError(`Cutting failed${detail} — try the Convert to MP3 option, which re-encodes the audio.`)
    } finally {
      setCutting(false)
    }
  }

  const download = () => {
    if (result) downloadBlob(result.blob, `${baseName(entry.name)}-cut.${result.ext}`)
  }

  const inputClass =
    'mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500'

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Audio Cutter
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Trim songs, voice notes and recordings — perfect for ringtones. Lossless cutting,
        right in your browser.
      </p>

      {/* Privacy banner */}
      <div className="mt-5 flex items-center gap-2.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 text-blue-700 dark:text-blue-300 text-sm rounded-xl px-4 py-3">
        <Info size={15} className="shrink-0" />
        Files never leave your device. All processing happens locally in your browser.
      </div>

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm text-red-500">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-5">
          <input
            ref={inputRef}
            type="file"
            accept={`${ACCEPT_EXTS.join(',')},audio/*`}
            className="hidden"
            onChange={(e) => {
              addFile(e.target.files)
              e.target.value = ''
            }}
          />

          {!entry && (
            <button
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragActive(true)
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragActive(false)
                addFile(e.dataTransfer.files)
              }}
              className={`w-full border-2 border-dashed rounded-xl py-14 flex flex-col items-center transition-colors ${
                dragActive
                  ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                  : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/30 dark:hover:bg-blue-950/20'
              }`}
            >
              <span className="w-9 h-9 rounded-full border border-current flex items-center justify-center">
                <Plus size={16} />
              </span>
              <span className="mt-2.5 text-sm font-semibold">
                Drop your audio here or click to browse
              </span>
              <span className="mt-0.5 text-xs opacity-70">
                MP3, WAV, M4A, AAC, OGG, FLAC up to 200MB
              </span>
            </button>
          )}

          {entry && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-4 py-3.5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md flex items-center justify-center shrink-0">
                  <Music2 size={18} className="text-slate-400 dark:text-slate-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {entry.name}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                    {formatBytes(entry.size)}
                    {entry.duration != null && <> &bull; {formatTime(entry.duration)}</>}
                  </p>
                </div>
                <button
                  aria-label="Remove file"
                  onClick={removeFile}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <audio
                ref={audioRef}
                src={entry.url}
                controls
                onLoadedMetadata={onMetadata}
                className="mt-3 w-full"
              />
            </div>
          )}

          {entry && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Trim Selection</h2>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Play the audio and press &ldquo;Use current&rdquo; to grab the playhead position.
              </p>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: 'start', label: 'Start', value: start, set: setStart },
                  { key: 'end', label: 'End', value: end, set: setEnd },
                ].map(({ key, label, value, set }) => (
                  <div key={key}>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {label}
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={value}
                        onChange={(e) => set(e.target.value)}
                        placeholder="0:00.0"
                        className={inputClass}
                      />
                      <button
                        onClick={() => usePlayhead(key)}
                        className="mt-1.5 shrink-0 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                      >
                        Use current
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {selectionValid ? (
                  <>
                    Selection: <span className="font-semibold">{formatTime(startSec)}</span> &ndash;{' '}
                    <span className="font-semibold">{formatTime(endSec)}</span> (
                    {selectionLength.toFixed(1)}s)
                  </>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400">
                    Enter a valid range — start before end, within the track length.
                  </span>
                )}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
                {[
                  { id: 'original', label: 'Keep format — instant' },
                  { id: 'mp3', label: 'Convert to MP3' },
                ].map(({ id, label }) => (
                  <button
                    key={id}
                    onClick={() => setFormat(id)}
                    className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                      format === id
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <h2 className="font-bold text-slate-900 dark:text-white">Result</h2>

          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Original</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-200">
                {entry ? formatBytes(entry.size) : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Cut length</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-200">
                {selectionValid ? `${selectionLength.toFixed(1)}s` : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Output</dt>
              <dd className="font-semibold text-blue-600 dark:text-blue-400">
                {result ? formatBytes(result.size) : '—'}
              </dd>
            </div>
          </dl>

          {engineLoading && (
            <p className="mt-4 inline-flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
              <Loader2 size={13} className="animate-spin" />
              Loading engine ({Math.round(engineProgress * 100)}% of ~31 MB) — first time only...
            </p>
          )}

          {result && (
            <audio src={result.url} controls className="mt-4 w-full" />
          )}

          <button
            onClick={cut}
            disabled={!selectionValid || cutting}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Scissors size={15} />
            {cutting ? 'Cutting...' : result ? 'Cut Again' : 'Cut Audio'}
          </button>

          {result && (
            <button
              onClick={download}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors"
            >
              <Download size={15} />
              Download {result.ext.toUpperCase()}
            </button>
          )}

          <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
            <Lock size={10} />
            {!entry ? 'Add an audio file to get started' : 'No upload — 100% local cutting'}
          </p>
        </div>
      </div>
    </section>
  )
}
