import { useRef, useState } from 'react'
import {
  X,
  Plus,
  FileImage,
  Download,
  Lock,
  AlertCircle,
  UploadCloud,
  ArrowUpDown,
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

  const empty = files.length === 0

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader title={heading} subtitle={intro} />

      <PillTabs items={PDF_TABS} className="mt-5" />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: dropzone + image grid */}
        <div className="space-y-3.5">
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

          {/* Add files dropzone */}
          <button
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDropFiles}
            className={`w-full rounded-4xl border-[1.5px] border-dashed flex transition-colors ${
              empty
                ? 'flex-col items-center text-center px-6 py-14 sm:py-16'
                : 'flex-col sm:flex-row items-center text-center sm:text-left gap-4 px-5 sm:px-6 py-5'
            } ${
              dragActive
                ? 'border-ink bg-white dark:border-white dark:bg-white/10'
                : 'border-ink-400 bg-white/55 hover:bg-white/80 dark:border-ink-500 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
            }`}
          >
            <span
              className={`rounded-full bg-ink dark:bg-white flex items-center justify-center shrink-0 ${
                empty ? 'w-[60px] h-[60px]' : 'w-11 h-11'
              }`}
            >
              <UploadCloud size={empty ? 24 : 18} className="text-white dark:text-ink" />
            </span>
            <span className={empty ? 'mt-4' : 'flex-1 min-w-0'}>
              <span
                className={`block font-medium text-ink dark:text-white ${
                  empty ? 'text-[17px]' : 'text-[15px]'
                }`}
              >
                {empty ? 'Drop your images here or click to browse' : 'Add more images'}
              </span>
              <span className="mt-1 block text-[13px] text-ink-400">
                JPG, PNG, WEBP, HEIC up to 50MB each
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white dark:bg-transparent ring-[1.5px] ring-inset ring-ink dark:ring-white/60 text-[13px] font-medium text-ink dark:text-white shrink-0 ${
                empty ? 'mt-5' : ''
              }`}
            >
              <Plus size={15} />
              {empty ? 'Select images' : 'Add images'}
            </span>
          </button>

          {!empty && (
            <Card className="p-5 sm:p-6">
              <CardTitle
                actions={
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-700 dark:text-ink-300">
                    <ArrowUpDown size={14} />
                    Drag to set page order
                  </span>
                }
              >
                Images ({files.length})
              </CardTitle>

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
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
                    className={`min-w-0 cursor-grab transition-opacity ${
                      dragId === file.id ? 'opacity-60' : ''
                    }`}
                  >
                    <div
                      className={`relative aspect-[4/5] rounded-2xl bg-ink-25 dark:bg-ink-800 p-2.5 flex items-center justify-center ${
                        dragId === file.id
                          ? 'ring-[1.5px] ring-ink dark:ring-white'
                          : 'ring-1 ring-ink-100 dark:ring-white/5'
                      }`}
                    >
                      {file.previewUrl ? (
                        <img
                          src={file.previewUrl}
                          alt={file.name}
                          draggable={false}
                          className="max-w-full max-h-full object-contain rounded-lg"
                        />
                      ) : (
                        <FileImage size={22} className="text-ink-300 dark:text-ink-500" />
                      )}
                      <span className="absolute top-2 left-2 min-w-[22px] h-[22px] px-1 rounded-full bg-ink dark:bg-white flex items-center justify-center text-[10px] font-semibold text-white dark:text-ink">
                        {index + 1}
                      </span>
                      <button
                        aria-label={`Remove ${file.name}`}
                        onClick={() => removeFile(file.id)}
                        className="absolute top-2 right-2 w-[22px] h-[22px] rounded-full bg-white dark:bg-ink shadow-card text-ink dark:text-white hover:bg-ink-50 dark:hover:bg-ink-700 flex items-center justify-center transition-colors"
                      >
                        <X size={12} strokeWidth={2.5} />
                      </button>
                    </div>
                    <p className="mt-2 text-xs font-medium text-ink dark:text-white truncate">
                      {file.name}
                    </p>
                    <p className="text-[11px] text-ink-400">{formatBytes(file.size)}</p>
                  </div>
                ))}

                <button
                  onClick={() => inputRef.current?.click()}
                  className="aspect-[4/5] rounded-2xl border-[1.5px] border-dashed border-ink-300 dark:border-ink-600 flex flex-col items-center justify-center gap-2 text-xs font-medium text-ink dark:text-white hover:bg-ink-25 dark:hover:bg-white/[0.04] transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center">
                    <Plus size={16} />
                  </span>
                  Add more
                </button>
              </div>
            </Card>
          )}
        </div>

        {/* Right: options + privacy */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>PDF Options</CardTitle>

            <p className="mt-5 text-xs text-ink-300">Page size</p>
            <Segmented
              dark
              className="mt-2"
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: 'fit', label: 'Fit to image' },
                { value: 'a4', label: 'A4 page' },
              ]}
            />
            <p className="mt-2.5 text-[11px] text-ink-400">
              {pageSize === 'fit'
                ? 'Each page is sized to its image — no borders.'
                : 'Each image is centered on a standard A4 page.'}
            </p>

            {/* Page size illustration */}
            <div
              aria-hidden="true"
              className="mt-4 h-[88px] rounded-[18px] bg-white/[0.08] flex items-center justify-center gap-3"
            >
              {pageSize === 'fit' ? (
                <>
                  <span className="w-9 h-12 rounded-[4px] bg-ink-300" />
                  <span className="w-[60px] h-10 rounded-[4px] bg-ink-300" />
                </>
              ) : (
                <>
                  <span className="w-11 h-[60px] rounded-[5px] bg-white p-1.5 flex">
                    <span className="flex-1 rounded-[2px] bg-ink-300" />
                  </span>
                  <span className="w-[60px] h-11 rounded-[5px] bg-white p-1.5 flex">
                    <span className="flex-1 rounded-[2px] bg-ink-300" />
                  </span>
                </>
              )}
            </div>

            <StatList
              className="mt-3"
              items={[
                { label: 'Images', value: files.length },
                { label: 'Output Pages', value: files.length > 0 ? files.length : '—' },
                { label: 'Total Size', value: files.length > 0 ? formatBytes(totalSize) : '—' },
              ]}
            />

            <PillButton
              variant="light"
              onClick={build}
              disabled={files.length === 0 || building}
              className="mt-6 w-full py-3.5"
            >
              <Download size={16} />
              {building ? 'Building...' : 'Create PDF & Download'}
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              {files.length === 0 ? 'Add images to get started' : 'No upload — 100% local'}
            </p>
          </DarkCard>

          <InfoCard icon={ShieldCheck} title="Works with HEIC">
            iPhone photos convert too — everything is processed on this device.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
