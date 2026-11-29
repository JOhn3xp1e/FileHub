import { useRef, useState } from 'react'
import {
  Info,
  X,
  Clock,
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
import { PageHeader, Card, DarkCard, CardTitle, StatList, PillButton, InfoCard } from './ui'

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
    'mt-1.5 w-full min-w-0 rounded-2xl border-0 bg-ink-50 dark:bg-ink-800 px-3.5 py-2.5 text-sm text-ink dark:text-white placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-ink/20 dark:focus:ring-white/30'

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Audio Cutter"
        subtitle="Trim songs, voice notes and recordings — perfect for ringtones. Lossless cutting, right in your browser."
      />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} className="shrink-0" />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left column */}
        <div className="space-y-3.5">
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
              className={`w-full rounded-4xl border-[1.5px] border-dashed flex flex-col items-center text-center px-6 py-14 sm:py-16 transition-colors ${
                dragActive
                  ? 'border-ink bg-white dark:border-white dark:bg-white/10'
                  : 'border-ink-400 bg-white/55 hover:bg-white/80 dark:border-ink-500 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className="w-[60px] h-[60px] rounded-full bg-ink dark:bg-white flex items-center justify-center">
                <Plus size={24} className="text-white dark:text-ink" />
              </span>
              <span className="mt-4 text-[17px] font-medium text-ink dark:text-white">
                Drop your audio here or click to browse
              </span>
              <span className="mt-1 text-[13px] text-ink-400">
                MP3, WAV, M4A, AAC, OGG, FLAC up to 200MB
              </span>
            </button>
          )}

          {entry && (
            <Card className="rounded-3xl pl-3.5 pr-4 py-3.5 flex items-center gap-3.5">
              <span className="w-11 h-11 rounded-full bg-ink dark:bg-white flex items-center justify-center shrink-0">
                <Music2 size={18} className="text-white dark:text-ink" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink dark:text-white truncate">
                  {entry.name}
                </p>
                <p className="text-xs text-ink-400 mt-0.5">
                  {formatBytes(entry.size)}
                  {entry.duration != null && <> &middot; {formatTime(entry.duration)}</>}
                </p>
              </div>
              <button
                aria-label="Remove file"
                onClick={removeFile}
                className="w-8 h-8 -mr-1 rounded-full text-ink-500 hover:text-ink hover:bg-ink-50 dark:hover:text-white dark:hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
              >
                <X size={16} />
              </button>
            </Card>
          )}

          {entry && (
            <Card className="p-5 sm:p-6">
              <CardTitle
                actions={
                  selectionValid && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white dark:bg-white dark:text-ink px-3 py-1.5 text-[11px] font-medium whitespace-nowrap">
                      <Scissors size={12} />
                      {formatTime(startSec)} – {formatTime(endSec)}
                    </span>
                  )
                }
              >
                Trim Selection
              </CardTitle>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-300">
                Play the audio and press &ldquo;Use current&rdquo; to grab the playhead position.
              </p>

              <div className="mt-4 rounded-3xl bg-ink-25 dark:bg-ink-800 p-3 sm:p-4">
                <audio
                  ref={audioRef}
                  src={entry.url}
                  controls
                  onLoadedMetadata={onMetadata}
                  className="w-full dark:[color-scheme:dark]"
                />
              </div>

              <div className="mt-5 pt-5 border-t border-ink-100 dark:border-white/10 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-4">
                {[
                  { key: 'start', label: 'Start', value: start, set: setStart },
                  { key: 'end', label: 'End', value: end, set: setEnd },
                ].map(({ key, label, value, set }) => (
                  <div key={key} className="min-w-0">
                    <label className="text-xs text-ink-500 dark:text-ink-300">{label}</label>
                    <div className="flex gap-2">
                      <input
                        value={value}
                        onChange={(e) => set(e.target.value)}
                        placeholder="0:00.0"
                        className={inputClass}
                      />
                      <button
                        onClick={() => usePlayhead(key)}
                        className="mt-1.5 shrink-0 px-3.5 rounded-full ring-[1.5px] ring-inset ring-ink text-ink hover:bg-ink-25 dark:ring-white/60 dark:text-white dark:hover:bg-white/10 text-xs font-medium whitespace-nowrap transition-colors"
                      >
                        Use current
                      </button>
                    </div>
                  </div>
                ))}
                <div className="min-w-0">
                  <p className="text-xs text-ink-500 dark:text-ink-300">Cut length</p>
                  <p className="mt-1.5 rounded-2xl bg-ink-50 dark:bg-ink-800 px-3.5 py-2.5 text-sm font-medium text-ink dark:text-white sm:min-w-[96px]">
                    {selectionValid ? `${selectionLength.toFixed(1)}s` : '—'}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-ink-500 dark:text-ink-300">
                {selectionValid ? (
                  <>
                    Selection:{' '}
                    <span className="font-semibold text-ink dark:text-white">{formatTime(startSec)}</span>{' '}
                    &ndash;{' '}
                    <span className="font-semibold text-ink dark:text-white">{formatTime(endSec)}</span> (
                    {selectionLength.toFixed(1)}s)
                  </>
                ) : (
                  <span className="font-medium text-ink dark:text-white">
                    Enter a valid range — start before end, within the track length.
                  </span>
                )}
              </p>
            </Card>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Output</CardTitle>

            <div className="mt-5 space-y-2.5">
              {[
                { id: 'original', label: 'Keep format — instant', hint: 'Lossless cut, no re-encoding' },
                { id: 'mp3', label: 'Convert to MP3', hint: 'Re-encode at 192 kbps' },
              ].map(({ id, label, hint }) => (
                <button
                  key={id}
                  onClick={() => setFormat(id)}
                  aria-pressed={format === id}
                  className={`w-full flex items-center gap-3 rounded-[18px] px-4 py-3.5 text-left transition-colors ${
                    format === id
                      ? 'bg-white/[0.14] ring-1 ring-inset ring-white/40'
                      : 'bg-white/[0.06] hover:bg-white/10'
                  }`}
                >
                  <span
                    className={`w-[18px] h-[18px] rounded-full border-[1.5px] flex items-center justify-center shrink-0 ${
                      format === id ? 'border-white' : 'border-ink-400'
                    }`}
                  >
                    {format === id && <span className="w-2 h-2 rounded-full bg-white" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block mt-0.5 text-[11px] text-ink-300">{hint}</span>
                  </span>
                </button>
              ))}
            </div>

            <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-400">
              Result
            </p>
            <StatList
              className="mt-1"
              items={[
                { label: 'Original', value: entry ? formatBytes(entry.size) : '—' },
                { label: 'Cut length', value: selectionValid ? `${selectionLength.toFixed(1)}s` : '—' },
                { label: 'Output', value: result ? formatBytes(result.size) : '—' },
              ]}
            />

            {engineLoading && (
              <p className="mt-4 flex items-start gap-2 rounded-[18px] bg-white/[0.08] px-4 py-3 text-xs text-ink-200">
                <Loader2 size={13} className="animate-spin shrink-0 mt-px" />
                Loading engine ({Math.round(engineProgress * 100)}% of ~31 MB) — first time only...
              </p>
            )}

            {result && (
              <audio src={result.url} controls className="mt-4 w-full [color-scheme:dark]" />
            )}

            <PillButton
              variant="light"
              onClick={cut}
              disabled={!selectionValid || cutting}
              className="mt-6 w-full py-3.5"
            >
              <Scissors size={16} />
              {cutting ? 'Cutting...' : result ? 'Cut Again' : 'Cut Audio'}
            </PillButton>

            {result && (
              <button
                onClick={download}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-full ring-[1.5px] ring-inset ring-white/60 text-white hover:bg-white/10 text-sm font-medium py-3.5 transition-colors"
              >
                <Download size={16} />
                Download {result.ext.toUpperCase()}
              </button>
            )}

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              {!entry ? 'Add an audio file to get started' : 'No upload — 100% local cutting'}
            </p>
          </DarkCard>

          <InfoCard icon={Info} title="Private by design">
            Files never leave your device. All processing happens locally in your browser.
          </InfoCard>
          <InfoCard icon={Clock} title="Precise to 0.1 s">
            Type exact times or press &ldquo;Use current&rdquo; to grab the playhead.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
