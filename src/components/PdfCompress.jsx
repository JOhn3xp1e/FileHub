import { useRef, useState } from 'react'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  X,
  Lock,
  Plus,
  AlertCircle,
  FileDown,
  Download,
  CheckCircle2,
  UploadCloud,
  Check,
  Gem,
  Layers,
  Minimize2,
  Info,
  ShieldCheck,
} from 'lucide-react'
import {
  PageHeader,
  PillTabs,
  PDF_TABS,
  Card,
  DarkCard,
  CardTitle,
  StatList,
  PillButton,
  InfoCard,
} from './ui'

// Icon per compression level (presentation only).
const LEVEL_ICONS = { lossless: Gem, balanced: Layers, strong: Minimize2 }
// Savings ring geometry
const RING_R = 64
const RING_C = 2 * Math.PI * RING_R
import { MAX_SIZE, formatBytes, baseName, downloadBlob, canvasToBlob } from '../lib/imageUtils'

const LEVELS = [
  {
    id: 'lossless',
    label: 'Lossless',
    hint: 'Rebuilds the file structure. Text stays sharp and selectable. Modest savings.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    hint: 'Re-encodes pages as quality JPEGs. Big savings on scanned documents.',
    scale: 1.5,
    quality: 0.72,
  },
  {
    id: 'strong',
    label: 'Strong',
    hint: 'Maximum compression. Best for sharing drafts where size matters most.',
    scale: 1.0,
    quality: 0.5,
  },
]

async function loadPdfLib(buffer) {
  const { PDFDocument } = await import('pdf-lib')
  try {
    return await PDFDocument.load(buffer)
  } catch {
    // Retry leniently — permission-flagged PDFs often load fine this way.
    return await PDFDocument.load(buffer, { ignoreEncryption: true })
  }
}

export default function PdfCompress() {
  const [entry, setEntry] = useState(null)
  const [level, setLevel] = useState('balanced')
  const [dragActive, setDragActive] = useState(false)
  const [compressing, setCompressing] = useState(false)
  const [progress, setProgress] = useState(null) // { page, total }
  const [result, setResult] = useState(null) // { blob, size, level }
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const addFile = async (fileList) => {
    const file = Array.from(fileList).find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    )
    if (!file) {
      setError('Only PDF files are supported.')
      return
    }
    if (file.size > MAX_SIZE) {
      setError('File is over 50MB.')
      return
    }
    setError('')
    setResult(null)
    setEntry({ file, name: file.name, size: file.size, pages: null, buffer: null, status: 'loading' })
    try {
      const buffer = await file.arrayBuffer()
      const doc = await loadPdfLib(buffer)
      setEntry((e) => ({ ...e, buffer, pages: doc.getPageCount(), status: 'ready' }))
    } catch (err) {
      console.error(`Failed to load ${file.name}:`, err)
      setEntry((e) => ({
        ...e,
        status: 'error',
        errorMsg: /encrypt/i.test(err?.message || '')
          ? 'Password-protected PDF'
          : "Can't read this PDF",
      }))
    }
  }

  const removeFile = () => {
    setEntry(null)
    setResult(null)
    setProgress(null)
    setError('')
  }

  const pickLevel = (id) => {
    setLevel(id)
    setResult(null)
  }

  const compress = async () => {
    if (entry?.status !== 'ready' || compressing) return
    setCompressing(true)
    setResult(null)
    setError('')
    try {
      let bytes
      if (level === 'lossless') {
        const doc = await loadPdfLib(entry.buffer)
        bytes = await doc.save({ useObjectStreams: true })
      } else {
        const { scale, quality } = LEVELS.find((l) => l.id === level)
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
        // pdf.js transfers the buffer to its worker, so hand it a copy
        const pdf = await pdfjs.getDocument({ data: entry.buffer.slice(0) }).promise
        const { PDFDocument } = await import('pdf-lib')
        const out = await PDFDocument.create()
        try {
          for (let i = 1; i <= pdf.numPages; i++) {
            setProgress({ page: i, total: pdf.numPages })
            const page = await pdf.getPage(i)
            const base = page.getViewport({ scale: 1 })
            const viewport = page.getViewport({ scale })
            const canvas = document.createElement('canvas')
            canvas.width = Math.ceil(viewport.width)
            canvas.height = Math.ceil(viewport.height)
            const ctx = canvas.getContext('2d')
            // JPEG has no transparency — flatten onto white
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            await page.render({ canvasContext: ctx, viewport }).promise
            const blob = await canvasToBlob(canvas, 'image/jpeg', quality)
            const img = await out.embedJpg(await blob.arrayBuffer())
            // Keep the original page dimensions (in points) so the PDF
            // prints and displays at the same physical size.
            const outPage = out.addPage([base.width, base.height])
            outPage.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height })
          }
        } finally {
          pdf.loadingTask.destroy()
        }
        bytes = await out.save()
      }
      const blob = new Blob([bytes], { type: 'application/pdf' })
      setResult({ blob, size: blob.size, level })
    } catch (err) {
      console.error('Compression failed:', err)
      setError('Compression failed — the file may be corrupt or encrypted.')
    } finally {
      setCompressing(false)
      setProgress(null)
    }
  }

  const download = () => {
    if (result) downloadBlob(result.blob, `${baseName(entry.name)}-compressed.pdf`)
  }

  const savings = result && entry ? Math.round((1 - result.size / entry.size) * 100) : 0
  const grewLarger = result && result.size >= entry?.size

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Compress PDF"
        subtitle="Make PDFs smaller for email and uploads — choose how much to squeeze."
      />

      <PillTabs items={PDF_TABS} className="mt-5" />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: file + compression level */}
        <div className="space-y-3.5">
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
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
              className={`w-full rounded-4xl border-[1.5px] border-dashed flex flex-col items-center text-center px-6 py-12 sm:py-14 transition-colors ${
                dragActive
                  ? 'border-ink bg-white dark:border-white dark:bg-white/10'
                  : 'border-ink-400 bg-white/55 hover:bg-white/80 dark:border-ink-500 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className="w-[60px] h-[60px] rounded-full bg-ink dark:bg-white flex items-center justify-center">
                <UploadCloud size={24} className="text-white dark:text-ink" />
              </span>
              <span className="mt-4 text-[17px] font-medium text-ink dark:text-white">
                Drop your PDF here or click to browse
              </span>
              <span className="mt-1 text-[13px] text-ink-400">One PDF up to 50MB</span>
              <span className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white dark:bg-transparent ring-[1.5px] ring-inset ring-ink dark:ring-white/60 text-[13px] font-medium text-ink dark:text-white">
                <Plus size={15} />
                Select file
              </span>
            </button>
          )}

          {entry && (
            <Card className="rounded-3xl pl-3.5 pr-4 py-3 flex items-center gap-3.5">
              <span className="w-10 h-12 rounded-[10px] bg-ink dark:bg-white flex items-center justify-center shrink-0 text-[10px] font-bold text-white dark:text-ink">
                PDF
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink dark:text-white truncate">
                  {entry.name}
                </p>
                <p className="text-xs text-ink-400 mt-0.5">
                  {entry.status === 'loading' && 'Reading...'}
                  {entry.status === 'ready' &&
                    `${entry.pages} page${entry.pages === 1 ? '' : 's'}`}
                  {entry.status === 'error' && (
                    <span className="text-red-600 dark:text-red-400">{entry.errorMsg}</span>
                  )}
                  {' '}&middot; {formatBytes(entry.size)}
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

          {/* Compression level */}
          <Card className="p-5 sm:p-6">
            <CardTitle actions={<span className="text-xs text-ink-400">Pick one</span>}>
              Compression level
            </CardTitle>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {LEVELS.map(({ id, label, hint }) => {
                const active = level === id
                const Icon = LEVEL_ICONS[id]
                return (
                  <button
                    key={id}
                    onClick={() => pickLevel(id)}
                    aria-pressed={active}
                    className={`text-left rounded-3xl p-4 transition-colors ${
                      active
                        ? 'bg-ink text-white dark:bg-white dark:text-ink'
                        : 'bg-ink-25 text-ink ring-1 ring-inset ring-ink-100 hover:bg-ink-50 dark:bg-ink-800 dark:text-white dark:ring-white/5 dark:hover:bg-ink-700'
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center ${
                          active
                            ? 'bg-white/15 dark:bg-ink-100'
                            : 'bg-white dark:bg-ink'
                        }`}
                      >
                        <Icon size={16} />
                      </span>
                      {active ? (
                        <span className="w-5 h-5 rounded-full bg-white dark:bg-ink flex items-center justify-center">
                          <Check size={12} strokeWidth={3} className="text-ink dark:text-white" />
                        </span>
                      ) : (
                        <span className="w-5 h-5 rounded-full ring-[1.5px] ring-inset ring-ink-300 dark:ring-ink-500" />
                      )}
                    </span>
                    <span className="mt-4 block text-sm font-semibold">{label}</span>
                    <span
                      className={`mt-1.5 block text-[11px] leading-relaxed ${
                        active ? 'text-ink-300 dark:text-ink-500' : 'text-ink-500 dark:text-ink-300'
                      }`}
                    >
                      {hint}
                    </span>
                  </button>
                )
              })}
            </div>
            {level !== 'lossless' && (
              <p className="mt-4 flex items-start gap-2 rounded-2xl bg-ink-25 dark:bg-ink-800 px-4 py-3 text-[11px] text-ink-500 dark:text-ink-300">
                <Info size={13} className="mt-px shrink-0 text-ink dark:text-white" />
                Balanced and Strong re-encode pages as images, so text will no longer be
                selectable or searchable in the compressed file.
              </p>
            )}
          </Card>

          {/* Size comparison (only once a result exists) */}
          {result && entry && (
            <Card className="p-5 sm:p-6">
              <CardTitle>Size comparison</CardTitle>
              <div className="mt-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-500 dark:text-ink-300">Original</span>
                    <span className="font-semibold text-ink dark:text-white">
                      {formatBytes(entry.size)}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-ink-300 dark:bg-ink-500"
                      style={{ width: `${Math.min(100, (entry.size / Math.max(entry.size, result.size)) * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-500 dark:text-ink-300">Compressed</span>
                    <span className="font-semibold text-ink dark:text-white">
                      {formatBytes(result.size)}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 rounded-full bg-ink-100 dark:bg-ink-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-ink dark:bg-white"
                      style={{ width: `${Math.min(100, (result.size / Math.max(entry.size, result.size)) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Right: result + privacy */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Result</CardTitle>

            {/* Savings ring */}
            <div className="mt-5 flex justify-center">
              <div className="relative w-[156px] h-[156px]">
                <svg viewBox="0 0 156 156" className="w-full h-full -rotate-90">
                  <circle cx="78" cy="78" r={RING_R} fill="none" strokeWidth="10" className="stroke-white/10" />
                  <circle
                    cx="78"
                    cy="78"
                    r={RING_R}
                    fill="none"
                    strokeWidth="10"
                    strokeLinecap="round"
                    className="stroke-white transition-all duration-500"
                    strokeDasharray={RING_C}
                    strokeDashoffset={
                      RING_C * (1 - (result ? Math.max(0, Math.min(100, savings)) : 0) / 100)
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[32px] font-semibold tracking-[-0.03em] leading-none">
                    {result ? `${Math.max(0, savings)}%` : '—'}
                  </span>
                  <span className="mt-1.5 text-[11px] text-ink-300">Savings</span>
                </div>
              </div>
            </div>

            <StatList
              className="mt-4"
              items={[
                { label: 'Original', value: entry ? formatBytes(entry.size) : '—' },
                { label: 'Compressed', value: result ? formatBytes(result.size) : '—' },
                { label: 'Savings', value: result ? (savings > 0 ? `${savings}%` : 'None') : '—' },
              ]}
            />

            {compressing && progress && (
              <div className="mt-4">
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white rounded-full transition-all duration-300"
                    style={{ width: `${Math.round((progress.page / progress.total) * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-center text-[11px] text-ink-300">
                  Compressing page {progress.page} of {progress.total}...
                </p>
              </div>
            )}

            {grewLarger && (
              <p className="mt-4 flex items-start gap-1.5 rounded-2xl bg-white/[0.08] px-3.5 py-3 text-[11px] text-ink-200">
                <AlertCircle size={12} className="mt-0.5 shrink-0" />
                This PDF is already well optimized — the result isn't smaller.
                {result.level === 'lossless' && ' Try the Balanced or Strong level.'}
              </p>
            )}

            {result && !grewLarger && (
              <p className="mt-4 flex items-center gap-1.5 text-[11px] text-ink-200">
                <CheckCircle2 size={12} className="shrink-0" />
                Saved {formatBytes(entry.size - result.size)} — ready to download.
              </p>
            )}

            {result ? (
              <PillButton variant="light" onClick={download} className="mt-6 w-full py-3.5">
                <Download size={16} />
                Download Compressed PDF
              </PillButton>
            ) : (
              <PillButton
                variant="light"
                onClick={compress}
                disabled={entry?.status !== 'ready' || compressing}
                className="mt-6 w-full py-3.5"
              >
                <FileDown size={16} />
                {compressing ? 'Compressing...' : 'Compress PDF'}
              </PillButton>
            )}
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              {!entry ? 'Add a PDF to get started' : 'No upload — 100% local compression'}
            </p>
          </DarkCard>

          <InfoCard icon={ShieldCheck} title="One PDF up to 50MB">
            Compression runs on this device — your document is never uploaded.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
