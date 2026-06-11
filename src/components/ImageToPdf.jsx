import { useRef, useState } from 'react'
import {
  Info,
  GripVertical,
  Trash2,
  Plus,
  FileImage,
  Download,
  Lock,
  AlertCircle,
} from 'lucide-react'
import {
  MAX_SIZE,
  formatBytes,
  downloadBlob,
  drawToCanvas,
  canvasToBlob,
  toDrawableBlob,
  isHeic,
} from '../lib/imageUtils'

// Accept the common web image formats; anything the browser can draw to a
// canvas works, since we re-encode every page to JPEG before embedding.
const ACCEPT_EXTS = ['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.heic', '.heif']
const ACCEPT_ATTR = '.jpg,.jpeg,.jfif,.png,.webp,.heic,.heif,image/*'
// A4 in PDF points (72 per inch), with a half-inch margin
const A4 = { w: 595.28, h: 841.89 }
const MARGIN = 36

export default function ImageToPdf({
  heading = 'JPG to PDF Converter',
  intro = 'Combine JPG, PNG and WEBP images into a single PDF. Drag to reorder pages.',
} = {}) {
  const [files, setFiles] = useState([])
  const [pageSize, setPageSize] = useState('fit') // fit | a4
  const [dragActive, setDragActive] = useState(false)
  const [dragId, setDragId] = useState(null)
  const [building, setBuilding] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList)
    const accepted = incoming.filter((f) => {
      const name = f.name.toLowerCase()
      const ok = ACCEPT_EXTS.some((ext) => name.endsWith(ext)) || f.type.startsWith('image/')
      return ok && f.size <= MAX_SIZE
    })
    const rejected = incoming.length - accepted.length
    setError(
      rejected > 0
        ? `${rejected} file${rejected > 1 ? 's' : ''} skipped — not an image or over 50MB.`
        : ''
    )

    const entries = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      // Browsers can't render HEIC in <img>, so those tiles get a placeholder
      previewUrl: isHeic(file) ? null : URL.createObjectURL(file),
    }))
    setFiles((prev) => [...prev, ...entries])
  }

  const removeFile = (id) =>
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((f) => f.id !== id)
    })

  // Drag-and-drop reordering decides the page order in the output PDF
  const reorder = (overId) => {
    if (dragId == null || dragId === overId) return
    setFiles((prev) => {
      const from = prev.findIndex((f) => f.id === dragId)
      const to = prev.findIndex((f) => f.id === overId)
      if (from < 0 || to < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  const build = async () => {
    if (files.length === 0 || building) return
    setBuilding(true)
    setError('')
    try {
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.create()
      for (const entry of files) {
        // Draw every format (incl. HEIC/WEBP/PNG) onto a white canvas, then
        // embed as JPEG so pdf-lib handles any input uniformly.
        const source = await toDrawableBlob(entry.file)
        const { canvas } = await drawToCanvas(source, '#ffffff')
        const jpg = await canvasToBlob(canvas, 'image/jpeg', 0.92)
        const img = await pdf.embedJpg(await jpg.arrayBuffer())

        if (pageSize === 'fit') {
          // Page matches the image exactly — no borders, no whitespace
          const page = pdf.addPage([img.width, img.height])
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
        } else {
          // Fit the image, centered, inside an A4 page matching its orientation
          const landscape = img.width > img.height
          const pw = landscape ? A4.h : A4.w
          const ph = landscape ? A4.w : A4.h
          const page = pdf.addPage([pw, ph])
          const scale = Math.min((pw - MARGIN * 2) / img.width, (ph - MARGIN * 2) / img.height, 1)
          const w = img.width * scale
          const h = img.height * scale
          page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
        }
      }
      const bytes = await pdf.save()
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'images.pdf')
    } catch (err) {
      console.error('Image to PDF failed:', err)
      const detail = err?.message ? ` (${String(err.message).slice(0, 140)})` : ''
      setError(`Couldn't build the PDF${detail}.`)
    } finally {
      setBuilding(false)
    }
  }

  const onDropFiles = (e) => {
    e.preventDefault()
    setDragActive(false)
    addFiles(e.dataTransfer.files)
  }

  const totalSize = files.reduce((sum, f) => sum + f.size, 0)

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        {heading}
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">{intro}</p>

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
        {/* Image list */}
        <div className="lg:col-span-2 space-y-3">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT_ATTR}
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />

          {files.map((file, index) => (
            <div
              key={file.id}
              draggable
              onDragStart={() => setDragId(file.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => {
                e.preventDefault()
                reorder(file.id)
              }}
              className={`bg-white dark:bg-slate-900 rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-3 transition-opacity ${
                dragId === file.id
                  ? 'opacity-50 border-blue-400'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <GripVertical
                size={16}
                className="text-slate-300 dark:text-slate-600 cursor-grab shrink-0"
              />
              <span className="text-xs font-bold text-slate-400 dark:text-slate-500 w-5 text-center shrink-0">
                {index + 1}
              </span>
              <div className="w-12 h-14 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden flex items-center justify-center shrink-0">
                {file.previewUrl ? (
                  <img src={file.previewUrl} alt={file.name} className="w-full h-full object-cover" />
                ) : (
                  <FileImage size={18} className="text-slate-400 dark:text-slate-500" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {file.name}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {formatBytes(file.size)}
                </p>
              </div>
              <button
                aria-label={`Remove ${file.name}`}
                onClick={() => removeFile(file.id)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors shrink-0"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}

          {/* Add files dropzone */}
          <button
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDropFiles}
            className={`w-full border-2 border-dashed rounded-xl flex flex-col items-center transition-colors ${
              files.length === 0 ? 'py-14' : 'py-8'
            } ${
              dragActive
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/30 dark:hover:bg-blue-950/20'
            }`}
          >
            <span className="w-9 h-9 rounded-full border border-current flex items-center justify-center">
              <Plus size={16} />
            </span>
            <span className="mt-2.5 text-sm font-semibold">
              {files.length === 0 ? 'Drop your images here or click to browse' : 'Add more images'}
            </span>
            <span className="mt-0.5 text-xs opacity-70">JPG, PNG, WEBP, HEIC up to 50MB each</span>
          </button>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="font-bold text-slate-900 dark:text-white">PDF Options</h2>

            <p className="mt-4 text-xs font-semibold text-slate-700 dark:text-slate-300">Page size</p>
            <div className="mt-2 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
              <button
                onClick={() => setPageSize('fit')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  pageSize === 'fit'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Fit to image
              </button>
              <button
                onClick={() => setPageSize('a4')}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  pageSize === 'a4'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                A4 page
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
              {pageSize === 'fit'
                ? 'Each page is sized to its image — no borders.'
                : 'Each image is centered on a standard A4 page.'}
            </p>

            <dl className="mt-4 space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Images</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">{files.length}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Total Size</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {files.length > 0 ? formatBytes(totalSize) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Output Pages</dt>
                <dd className="font-semibold text-blue-600 dark:text-blue-400">
                  {files.length > 0 ? files.length : '—'}
                </dd>
              </div>
            </dl>

            <button
              onClick={build}
              disabled={files.length === 0 || building}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={15} />
              {building ? 'Building...' : 'Create PDF & Download'}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              <Lock size={10} />
              {files.length === 0 ? 'Add images to get started' : 'No upload — 100% local'}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
