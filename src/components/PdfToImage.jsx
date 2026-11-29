import { useRef, useState } from 'react'
import JSZip from 'jszip'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  Info,
  FileText,
  Trash2,
  Plus,
  Download,
  Lock,
  AlertCircle,
} from 'lucide-react'
import { MAX_SIZE, formatBytes, baseName, downloadBlob } from '../lib/imageUtils'

// Render scale relative to the PDF's native size — higher means sharper,
// larger JPEGs. 1.5x is crisp on screen; 2.5x suits printing.
const SCALES = { standard: 1.5, high: 2.5 }

export default function PdfToImage({ format = 'jpg' } = {}) {
  const isPng = format === 'png'
  const ext = isPng ? 'png' : 'jpg'
  const mime = isPng ? 'image/png' : 'image/jpeg'
  const label = ext.toUpperCase()

  const [entry, setEntry] = useState(null) // { file, name, size, pages, status, errorMsg }
  const [thumbs, setThumbs] = useState({})
  const [quality, setQuality] = useState('standard')
  const [dragActive, setDragActive] = useState(false)
  const [converting, setConverting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const renderToken = useRef(0)

  // Progressively render small JPEG previews of each page into the grid.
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
      // Previews are a bonus — conversion still works without them.
      console.error('Page preview rendering failed:', err)
    }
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
    renderToken.current++
    setEntry({ file, name: file.name, size: file.size, pages: null, status: 'loading' })
    try {
      const buffer = await file.arrayBuffer()
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      // pdf.js detaches the buffer it's handed, so each read gets its own copy
      const pdf = await pdfjs.getDocument({ data: buffer.slice(0) }).promise
      const pageCount = pdf.numPages
      pdf.loadingTask.destroy()
      setEntry((e) => ({ ...e, pages: pageCount, status: 'ready' }))
      renderThumbs(buffer.slice(0), pageCount)
    } catch (err) {
      console.error(`Failed to load ${file.name}:`, err)
      setEntry((e) => ({
        ...e,
        status: 'error',
        errorMsg: /encrypt|password/i.test(err?.message || '')
          ? 'Password-protected PDF'
          : "Can't read this PDF",
      }))
    }
  }

  const removeFile = () => {
    renderToken.current++
    setEntry(null)
    setThumbs({})
    setError('')
    setProgress(0)
  }

  const convert = async () => {
    if (!entry || entry.status !== 'ready' || converting) return
    setConverting(true)
    setError('')
    setProgress(0)
    try {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      const buffer = await entry.file.arrayBuffer()
      const pdf = await pdfjs.getDocument({ data: buffer }).promise
      const scale = SCALES[quality]
      const base = baseName(entry.name)
      const pad = String(pdf.numPages).length

      const images = []
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const viewport = page.getViewport({ scale })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        const ctx = canvas.getContext('2d')
        // JPEG has no alpha — paint white so transparent areas aren't black
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        await page.render({ canvasContext: ctx, viewport }).promise
        // quality is ignored for PNG (lossless); applied for JPEG
        const blob = await new Promise((res) => canvas.toBlob(res, mime, 0.92))
        images.push({ name: `${base}-page-${String(i).padStart(pad, '0')}.${ext}`, blob })
        setProgress(Math.round((i / pdf.numPages) * 100))
      }
      pdf.loadingTask.destroy()

      if (images.length === 1) {
        downloadBlob(images[0].blob, images[0].name)
      } else {
        const zip = new JSZip()
        images.forEach((im) => zip.file(im.name, im.blob))
        const zipBlob = await zip.generateAsync({ type: 'blob' })
        downloadBlob(zipBlob, `${base}-images.zip`)
      }
    } catch (err) {
      console.error('PDF to JPG failed:', err)
      const detail = err?.message ? ` (${String(err.message).slice(0, 140)})` : ''
      setError(`Conversion failed${detail}.`)
    } finally {
      setConverting(false)
    }
  }

  const pages = entry?.status === 'ready' ? entry.pages : 0

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        PDF to {label} Converter
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Turn every page of a PDF into a high-quality {label} image.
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

          {/* Page previews */}
          {entry?.status === 'ready' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Pages</h2>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {entry.pages} image{entry.pages === 1 ? '' : 's'} out
                </p>
              </div>
              <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 max-h-80 overflow-y-auto pr-1">
                {Array.from({ length: entry.pages }, (_, i) => i + 1).map((page) => {
                  const thumb = thumbs[page]
                  return (
                    <div
                      key={page}
                      className="relative aspect-[3/4] rounded-lg border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden flex items-center justify-center"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={`Page ${page}`}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        <FileText size={16} className="text-slate-300 dark:text-slate-600" />
                      )}
                      <span className="absolute bottom-1 right-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/50 text-white">
                        {page}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="font-bold text-slate-900 dark:text-white">Output Options</h2>

            <p className="mt-4 text-xs font-semibold text-slate-700 dark:text-slate-300">Quality</p>
            <div className="mt-2 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
              <button
                onClick={() => setQuality('standard')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  quality === 'standard'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Standard
              </button>
              <button
                onClick={() => setQuality('high')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  quality === 'high'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                High &mdash; print
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
              {quality === 'standard'
                ? 'Crisp on screen, smaller files.'
                : 'Higher resolution, best for printing.'}
            </p>

            <dl className="mt-4 space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Pages</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {entry?.status === 'ready' ? pages : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Output</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {entry?.status === 'ready'
                    ? pages === 1
                      ? `${label} file`
                      : `ZIP of ${label}s`
                    : '—'}
                </dd>
              </div>
            </dl>

            {converting && (
              <div className="mt-4">
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-1.5 text-center text-[11px] text-slate-400 dark:text-slate-500">
                  Rendering pages... {progress}%
                </p>
              </div>
            )}

            <button
              onClick={convert}
              disabled={entry?.status !== 'ready' || converting}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={15} />
              {converting ? 'Converting...' : `Convert to ${label}`}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              <Lock size={10} />
              {entry?.status !== 'ready' ? 'Add a PDF to get started' : 'No upload — 100% local'}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
