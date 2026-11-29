import { useRef, useState } from 'react'
import JSZip from 'jszip'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  FileText,
  X,
  Lock,
  Scissors,
  Plus,
  AlertCircle,
  UploadCloud,
  Check,
  ShieldCheck,
} from 'lucide-react'
import {
  PageHeader,
  PillTabs,
  PDF_TABS,
  Card,
  DarkCard,
  CardTitle,
  Segmented,
  StatList,
  PillButton,
  InfoCard,
} from './ui'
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
      pdf.loadingTask.destroy()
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
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Split PDF"
        subtitle="Extract a page range or split a PDF every N pages."
      />

      <PillTabs items={PDF_TABS} className="mt-5" />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: file + page selection */}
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
              className={`w-full rounded-4xl border-[1.5px] border-dashed flex flex-col items-center text-center px-6 py-14 sm:py-16 transition-colors ${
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

          {/* Page selection */}
          {entry?.status === 'ready' && (
            <Card
              className={`p-5 sm:p-6 transition-opacity ${
                mode !== 'range' ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <CardTitle
                actions={
                  <span className="text-xs text-ink-400">
                    {selected.size} of {entry.pages} selected
                  </span>
                }
              >
                Select Pages
              </CardTitle>
              <div className="mt-5 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 max-h-[420px] overflow-y-auto p-1 -m-1">
                {Array.from({ length: entry.pages }, (_, i) => i + 1).map((page) => {
                  const isSelected = selected.has(page)
                  const thumb = thumbs[page]
                  return (
                    <button
                      key={page}
                      onClick={() => togglePage(page)}
                      aria-pressed={isSelected}
                      className={`relative aspect-[3/4] rounded-xl overflow-hidden flex items-center justify-center bg-ink-25 dark:bg-ink-800 transition ${
                        isSelected
                          ? 'ring-2 ring-ink dark:ring-white'
                          : 'ring-1 ring-ink-100 hover:ring-ink-300 dark:ring-white/10 dark:hover:ring-white/30'
                      }`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={`Page ${page}`}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        <FileText size={16} className="text-ink-300 dark:text-ink-600" />
                      )}
                      {isSelected && (
                        <span className="absolute top-1 right-1 w-[18px] h-[18px] rounded-full bg-ink dark:bg-white flex items-center justify-center">
                          <Check size={11} strokeWidth={3} className="text-white dark:text-ink" />
                        </span>
                      )}
                      <span
                        className={`absolute bottom-1 right-1 min-w-[18px] text-center text-[9px] font-bold px-1 py-0.5 rounded-md ${
                          isSelected
                            ? 'bg-ink text-white dark:bg-white dark:text-ink'
                            : 'bg-ink-100 text-ink-500 dark:bg-ink-700 dark:text-ink-300'
                        }`}
                      >
                        {page}
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-500 dark:text-ink-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3.5 rounded-[3px] ring-2 ring-ink dark:ring-white" />
                  Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3.5 rounded-[3px] bg-ink-25 ring-1 ring-ink-100 dark:bg-ink-800 dark:ring-white/10" />
                  Not included
                </span>
                <span className="text-ink-400">Click pages to select or deselect them</span>
              </div>
            </Card>
          )}
        </div>

        {/* Right: split options + privacy */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Split Options</CardTitle>

            <Segmented
              dark
              className="mt-5"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'range', label: 'Extract Range' },
                { value: 'every', label: 'Every N Pages' },
              ]}
            />

            {mode === 'range' ? (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-ink-300">From</label>
                  <input
                    type="number"
                    min="1"
                    max={pages || undefined}
                    value={from}
                    onChange={(e) => onFromChange(e.target.value)}
                    disabled={!pages}
                    className="mt-2 w-full rounded-2xl bg-white/[0.08] ring-1 ring-inset ring-white/10 px-4 py-3 text-sm text-white focus:outline-none focus:ring-white/40 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-xs text-ink-300">To</label>
                  <input
                    type="number"
                    min="1"
                    max={pages || undefined}
                    value={to}
                    onChange={(e) => onToChange(e.target.value)}
                    disabled={!pages}
                    className="mt-2 w-full rounded-2xl bg-white/[0.08] ring-1 ring-inset ring-white/10 px-4 py-3 text-sm text-white focus:outline-none focus:ring-white/40 disabled:opacity-50"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <label className="text-xs text-ink-300">Pages per file</label>
                <input
                  type="number"
                  min="1"
                  max={pages || undefined}
                  value={everyN}
                  onChange={(e) => setEveryN(e.target.value)}
                  disabled={!pages}
                  className="mt-2 w-full rounded-2xl bg-white/[0.08] ring-1 ring-inset ring-white/10 px-4 py-3 text-sm text-white focus:outline-none focus:ring-white/40 disabled:opacity-50"
                />
              </div>
            )}

            <StatList
              className="mt-3"
              items={[
                {
                  label: 'Selected Pages',
                  value: entry?.status === 'ready' ? selectedCount : '—',
                },
                {
                  label: 'Output Files',
                  value: entry?.status === 'ready' && outputFiles > 0 ? outputFiles : '—',
                },
                { label: 'Est. Size', value: estSize },
              ]}
            />

            <PillButton
              variant="light"
              onClick={split}
              disabled={!canSplit}
              className="mt-6 w-full py-3.5"
            >
              <Scissors size={16} />
              {splitting ? 'Splitting...' : 'Split & Download'}
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              {!entry
                ? 'Add a PDF to get started'
                : mode === 'range' && selected.size === 0
                  ? 'Select at least one page'
                  : 'No upload — 100% local split'}
            </p>
          </DarkCard>

          <InfoCard icon={ShieldCheck} title="One PDF up to 50MB">
            Pages are rendered and split on this device — nothing is uploaded.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
