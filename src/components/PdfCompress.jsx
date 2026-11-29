import { useRef, useState } from 'react'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  Info,
  FileText,
  Trash2,
  Lock,
  Plus,
  AlertCircle,
  FileDown,
  Download,
  CheckCircle2,
} from 'lucide-react'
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
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Compress PDF
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Reduce your PDF file size for email, uploads and storage — without leaving your browser.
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
                Drop your PDF here or click to browse
              </span>
              <span className="mt-0.5 text-xs opacity-70">One PDF up to 50MB</span>
            </button>
          )}

          {entry && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-4 py-3.5 flex items-center gap-3">
              <div className="w-12 h-14 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md flex items-center justify-center shrink-0">
                <FileText size={18} className="text-slate-400 dark:text-slate-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {entry.name}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {formatBytes(entry.size)} &bull;{' '}
                  {entry.status === 'loading' && 'Reading...'}
                  {entry.status === 'ready' &&
                    `${entry.pages} Page${entry.pages === 1 ? '' : 's'}`}
                  {entry.status === 'error' && (
                    <span className="text-red-500">{entry.errorMsg}</span>
                  )}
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
          )}

          {/* Compression level */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Compression Level
            </h2>
            <div className="mt-4 space-y-2.5">
              {LEVELS.map(({ id, label, hint }) => (
                <button
                  key={id}
                  onClick={() => pickLevel(id)}
                  className={`w-full text-left rounded-xl border-2 px-4 py-3 transition-colors ${
                    level === id
                      ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span
                    className={`text-sm font-semibold ${
                      level === id
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {label}
                  </span>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
                </button>
              ))}
            </div>
            {level !== 'lossless' && (
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                <AlertCircle size={12} className="mt-0.5 shrink-0" />
                Balanced and Strong re-encode pages as images, so text will no longer be
                selectable or searchable in the compressed file.
              </p>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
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
                <dt className="text-slate-500 dark:text-slate-400">Compressed</dt>
                <dd className="font-semibold text-blue-600 dark:text-blue-400">
                  {result ? formatBytes(result.size) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Savings</dt>
                <dd
                  className={`font-semibold ${
                    result && savings > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {result ? `${savings}%` : '—'}
                </dd>
              </div>
            </dl>

            {compressing && progress && (
              <div className="mt-4">
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.round((progress.page / progress.total) * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
                  Compressing page {progress.page} of {progress.total}...
                </p>
              </div>
            )}

            {grewLarger && (
              <p className="mt-4 flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                <AlertCircle size={12} className="mt-0.5 shrink-0" />
                This PDF is already well optimized — the result isn't smaller.
                {result.level === 'lossless' && ' Try the Balanced or Strong level.'}
              </p>
            )}

            {result && !grewLarger && (
              <p className="mt-4 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={12} className="shrink-0" />
                Saved {formatBytes(entry.size - result.size)} — ready to download.
              </p>
            )}

            {result ? (
              <button
                onClick={download}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors"
              >
                <Download size={15} />
                Download Compressed PDF
              </button>
            ) : (
              <button
                onClick={compress}
                disabled={entry?.status !== 'ready' || compressing}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FileDown size={15} />
                {compressing ? 'Compressing...' : 'Compress PDF'}
              </button>
            )}
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              <Lock size={10} />
              {!entry ? 'Add a PDF to get started' : 'No upload — 100% local compression'}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
