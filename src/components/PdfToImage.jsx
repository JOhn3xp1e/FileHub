import { useRef, useState } from 'react'
import JSZip from 'jszip'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  FileText,
  X,
  Plus,
  Download,
  Lock,
  AlertCircle,
  UploadCloud,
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
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title={`PDF to ${label} Converter`}
        subtitle={`Turn every page of a PDF into a high-quality ${label} image.`}
      />

      <PillTabs items={PDF_TABS} className="mt-5" />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: file + page previews */}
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

          {/* Page previews */}
          {entry?.status === 'ready' && (
            <Card className="p-5 sm:p-6">
              <CardTitle
                actions={
                  <span className="text-xs text-ink-400">
                    {entry.pages} image{entry.pages === 1 ? '' : 's'} out
                  </span>
                }
              >
                Pages ({entry.pages})
              </CardTitle>
              <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3.5 max-h-[520px] overflow-y-auto pr-1">
                {Array.from({ length: entry.pages }, (_, i) => i + 1).map((page) => {
                  const thumb = thumbs[page]
                  return (
                    <div key={page} className="min-w-0">
                      <div className="relative aspect-[3/4] rounded-xl bg-ink-25 dark:bg-ink-800 ring-1 ring-ink-100 dark:ring-white/5 overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={`Page ${page}`}
                            className="absolute inset-0 w-full h-full object-contain"
                          />
                        ) : (
                          <FileText size={16} className="text-ink-300 dark:text-ink-600" />
                        )}
                      </div>
                      <p className="mt-2 text-xs text-ink-700 dark:text-ink-300">Page {page}</p>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>

        {/* Right: output options + privacy */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Output Options</CardTitle>

            <p className="mt-5 text-xs text-ink-300">Quality</p>
            <Segmented
              dark
              className="mt-2"
              value={quality}
              onChange={setQuality}
              options={[
                { value: 'standard', label: 'Standard' },
                { value: 'high', label: 'High — print' },
              ]}
            />
            <p className="mt-2.5 text-[11px] text-ink-400">
              {quality === 'standard'
                ? 'Crisp on screen, smaller files.'
                : 'Higher resolution, best for printing.'}
            </p>

            <StatList
              className="mt-3"
              items={[
                { label: 'Pages', value: entry?.status === 'ready' ? pages : '—' },
                {
                  label: 'Output',
                  value:
                    entry?.status === 'ready'
                      ? pages === 1
                        ? `${label} file`
                        : `ZIP of ${label}s`
                      : '—',
                },
              ]}
            />

            {converting && (
              <div className="mt-4">
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-2 text-center text-[11px] text-ink-300">
                  Rendering pages... {progress}%
                </p>
              </div>
            )}

            <PillButton
              variant="light"
              onClick={convert}
              disabled={entry?.status !== 'ready' || converting}
              className="mt-6 w-full py-3.5"
            >
              <Download size={16} />
              {converting ? 'Converting...' : `Convert to ${label}`}
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              {entry?.status !== 'ready' ? 'Add a PDF to get started' : 'No upload — 100% local'}
            </p>
          </DarkCard>

          <InfoCard icon={ShieldCheck} title="One PDF up to 50MB">
            Pages are rendered right here in your browser.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
