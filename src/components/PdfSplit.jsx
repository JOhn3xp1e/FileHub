import { useRef, useState } from 'react'
import JSZip from 'jszip'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  Info,
  FileText,
  Trash2,
  Lock,
  Scissors,
  Layers,
  Plus,
  AlertCircle,
} from 'lucide-react'
import { MAX_SIZE, formatBytes, baseName, downloadBlob } from '../lib/imageUtils'

async function loadPdf(buffer) {
  const { PDFDocument } = await import('pdf-lib')
  try {
    return await PDFDocument.load(buffer)
  } catch {
    // Retry leniently — permission-flagged PDFs often load fine this way.
    return await PDFDocument.load(buffer, { ignoreEncryption: true })
  }
}

export default function PdfSplit() {
  const [entry, setEntry] = useState(null)
  const [selected, setSelected] = useState(new Set())
  const [mode, setMode] = useState('range')
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('1')
  const [everyN, setEveryN] = useState('1')
  const [dragActive, setDragActive] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const [error, setError] = useState('')
  const [thumbs, setThumbs] = useState({})
  const inputRef = useRef(null)
  const renderToken = useRef(0)

  const pages = entry?.status === 'ready' ? entry.pages : 0

  // Render each page to a small JPEG thumbnail, progressively filling the grid.
  const renderThumbs = async (buffer, pageCount) => {
    const token = ++renderToken.current
    try {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      const pdf = await pdfjs.getDocument({ data: buffer }).promise
      for (let i = 1; i <= pageCount; i++) {
        if (renderToken.current !== token) break
        const page = await pdf.getPage(i)
        const baseViewport = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: 150 / baseViewport.width })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
        const url = canvas.toDataURL('image/jpeg', 0.75)
        if (renderToken.current !== token) break
        setThumbs((prev) => ({ ...prev, [i]: url }))
      }
      pdf.destroy()
    } catch (err) {
      // Previews are a bonus — selection still works with placeholder tiles.
      console.error('Page preview rendering failed:', err)
    }
  }

  const applyRange = (fromVal, toVal, pageCount) => {
    const lo = Math.max(1, Math.min(pageCount, fromVal))
    const hi = Math.max(lo, Math.min(pageCount, toVal))
    const next = new Set()
    for (let p = lo; p <= hi; p++) next.add(p)
    setSelected(next)
  }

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
    setThumbs({})
    setEntry({ file, name: file.name, size: file.size, pages: null, doc: null, status: 'loading' })
    try {
      const buffer = await file.arrayBuffer()
      const doc = await loadPdf(buffer)
      const pageCount = doc.getPageCount()
      setEntry((e) => ({ ...e, doc, pages: pageCount, status: 'ready' }))
      setFrom('1')
      setTo(String(pageCount))
      applyRange(1, pageCount, pageCount)
      // pdf.js transfers the buffer to its worker, so hand it a copy
      renderThumbs(buffer.slice(0), pageCount)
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
    renderToken.current++
    setEntry(null)
    setSelected(new Set())
    setThumbs({})
    setError('')
  }

  const togglePage = (page) => {
    if (mode !== 'range') return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(page)) next.delete(page)
      else next.add(page)
      return next
    })
  }

  const onFromChange = (value) => {
    setFrom(value)
    const f = parseInt(value, 10)
    const t = parseInt(to, 10)
    if (pages && !Number.isNaN(f) && !Number.isNaN(t)) applyRange(f, t, pages)
  }

  const onToChange = (value) => {
    setTo(value)
    const f = parseInt(from, 10)
    const t = parseInt(value, 10)
    if (pages && !Number.isNaN(f) && !Number.isNaN(t)) applyRange(f, t, pages)
  }

  const n = parseInt(everyN, 10)
  const validN = !Number.isNaN(n) && n >= 1
  const outputFiles = mode === 'range' ? 1 : validN && pages ? Math.ceil(pages / n) : 0
  const selectedCount = mode === 'range' ? selected.size : pages
  const estSize =
    entry?.status === 'ready' && selectedCount > 0
      ? `~${formatBytes((entry.size * selectedCount) / entry.pages)}`
      : '—'

  const canSplit =
    entry?.status === 'ready' &&
    !splitting &&
    (mode === 'range' ? selected.size > 0 : validN)

  const split = async () => {
    if (!canSplit) return
    setSplitting(true)
    setError('')
    try {
      const { PDFDocument } = await import('pdf-lib')
      const base = baseName(entry.name)

      if (mode === 'range') {
        const indices = [...selected].sort((a, b) => a - b).map((p) => p - 1)
        const out = await PDFDocument.create()
        const copied = await out.copyPages(entry.doc, indices)
        copied.forEach((page) => out.addPage(page))
        const bytes = await out.save()
        downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${base}-extracted.pdf`)
      } else {
        const zip = new JSZip()
        let part = 1
        for (let start = 0; start < entry.pages; start += n) {
          const indices = []
          for (let i = start; i < Math.min(start + n, entry.pages); i++) indices.push(i)
          const out = await PDFDocument.create()
          const copied = await out.copyPages(entry.doc, indices)
          copied.forEach((page) => out.addPage(page))
          zip.file(`${base}-part-${part}.pdf`, await out.save())
          part++
        }
        const blob = await zip.generateAsync({ type: 'blob' })
        downloadBlob(blob, `${base}-split.zip`)
      }
    } catch (err) {
      console.error('Split failed:', err)
      setError('Splitting failed — the file may be corrupt or encrypted.')
    } finally {
      setSplitting(false)
    }
  }

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Split PDF Document
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Extract pages or split your PDF into multiple smaller documents.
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

          {/* Page selection */}
          {entry?.status === 'ready' && (
            <div
              className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 ${
                mode !== 'range' ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Select Pages</h2>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {selected.size} of {entry.pages} selected
                </p>
              </div>
              <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 max-h-80 overflow-y-auto pr-1">
                {Array.from({ length: entry.pages }, (_, i) => i + 1).map((page) => {
                  const isSelected = selected.has(page)
                  const thumb = thumbs[page]
                  return (
                    <button
                      key={page}
                      onClick={() => togglePage(page)}
                      className={`relative aspect-[3/4] rounded-lg border-2 overflow-hidden flex flex-col items-center justify-center gap-1 transition-colors ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-300'
                      }`}
                    >
                      {thumb ? (
                        <>
                          <img
                            src={thumb}
                            alt={`Page ${page}`}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                          {isSelected && (
                            <span className="absolute inset-0 bg-blue-500/20" />
                          )}
                          <span
                            className={`absolute bottom-1 right-1 text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              isSelected ? 'bg-blue-600 text-white' : 'bg-black/50 text-white'
                            }`}
                          >
                            {page}
                          </span>
                        </>
                      ) : (
                        <>
                          <FileText
                            size={16}
                            className={
                              isSelected
                                ? 'text-blue-500'
                                : 'text-slate-300 dark:text-slate-600'
                            }
                          />
                          <span
                            className={`text-[10px] font-semibold ${
                              isSelected
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {page}
                          </span>
                        </>
                      )}
                    </button>
                  )
                })}
              </div>
              <p className="mt-3 text-center text-[10px] text-slate-400 dark:text-slate-500">
                Click pages to select or deselect them
              </p>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Split options */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="font-bold text-slate-900 dark:text-white">Split Options</h2>

            <div className="mt-4 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
              <button
                onClick={() => setMode('range')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  mode === 'range'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Extract Range
              </button>
              <button
                onClick={() => setMode('every')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  mode === 'every'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Every N Pages
              </button>
            </div>

            {mode === 'range' ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    From
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={pages || undefined}
                    value={from}
                    onChange={(e) => onFromChange(e.target.value)}
                    disabled={!pages}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    To
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={pages || undefined}
                    value={to}
                    onChange={(e) => onToChange(e.target.value)}
                    disabled={!pages}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-50"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pages per file
                </label>
                <input
                  type="number"
                  min="1"
                  max={pages || undefined}
                  value={everyN}
                  onChange={(e) => setEveryN(e.target.value)}
                  disabled={!pages}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-50"
                />
              </div>
            )}

            <dl className="mt-4 space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Selected Pages</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {entry?.status === 'ready' ? selectedCount : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Output Files</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {entry?.status === 'ready' && outputFiles > 0 ? outputFiles : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Est. Size</dt>
                <dd className="font-semibold text-blue-600 dark:text-blue-400">{estSize}</dd>
              </div>
            </dl>

            <button
              onClick={split}
              disabled={!canSplit}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Scissors size={15} />
              {splitting ? 'Splitting...' : 'Split & Download'}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              <Lock size={10} />
              {!entry
                ? 'Add a PDF to get started'
                : mode === 'range' && selected.size === 0
                  ? 'Select at least one page'
                  : 'No upload — 100% local split'}
            </p>
          </div>

          {/* Pro promo */}
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 to-blue-800 text-white p-5">
            <p className="text-[10px] font-bold tracking-[0.2em] text-blue-200">PRO FEATURE</p>
            <h3 className="mt-2 font-bold leading-snug">Batch Splitting</h3>
            <p className="mt-2 text-xs text-blue-100 leading-relaxed max-w-[85%]">
              Split hundreds of PDFs at once with custom rules and automatic naming.
            </p>
            <button className="mt-4 bg-white text-blue-700 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-blue-50 transition-colors">
              Learn More
            </button>
            <Layers
              size={110}
              className="absolute -bottom-6 -right-5 text-white/10 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
