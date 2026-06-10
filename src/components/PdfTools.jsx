import { useRef, useState } from 'react'
import {
  Info,
  GripVertical,
  FileText,
  Trash2,
  Plus,
  FilePlus2,
  Download,
  Lock,
  Search,
  AlertCircle,
} from 'lucide-react'
import { MAX_SIZE, formatBytes, downloadBlob } from '../lib/imageUtils'

export default function PdfTools() {
  const [files, setFiles] = useState([])
  const [insertBlanks, setInsertBlanks] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [dragId, setDragId] = useState(null)
  const [merging, setMerging] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const updateFile = (id, patch) =>
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))

  const addFiles = async (fileList) => {
    const incoming = Array.from(fileList)
    const accepted = incoming.filter(
      (f) =>
        (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) &&
        f.size <= MAX_SIZE
    )
    const rejected = incoming.length - accepted.length
    setError(
      rejected > 0
        ? `${rejected} file${rejected > 1 ? 's' : ''} skipped — only PDFs up to 50MB.`
        : ''
    )

    const entries = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      pages: null,
      doc: null,
      status: 'loading',
    }))
    setFiles((prev) => [...prev, ...entries])

    const { PDFDocument } = await import('pdf-lib')
    for (const entry of entries) {
      try {
        const buffer = await entry.file.arrayBuffer()
        let doc
        try {
          doc = await PDFDocument.load(buffer)
        } catch {
          // Many PDFs carry an encryption flag (permission restrictions) without
          // actually requiring a password — retry leniently before giving up.
          doc = await PDFDocument.load(buffer, { ignoreEncryption: true })
        }
        updateFile(entry.id, { doc, pages: doc.getPageCount(), status: 'ready' })
      } catch (err) {
        console.error(`Failed to load ${entry.name}:`, err)
        updateFile(entry.id, {
          status: 'error',
          errorMsg: /encrypt/i.test(err?.message || '')
            ? 'Password-protected PDF'
            : "Can't read this PDF",
        })
      }
    }
  }

  const removeFile = (id) => setFiles((prev) => prev.filter((f) => f.id !== id))

  // Drag-and-drop reordering of the file list
  const reorder = (overId) => {
    if (dragId == null || dragId === overId) return
    setFiles((prev) => {
      const fromIndex = prev.findIndex((f) => f.id === dragId)
      const toIndex = prev.findIndex((f) => f.id === overId)
      if (fromIndex < 0 || toIndex < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return next
    })
  }

  const readyFiles = files.filter((f) => f.status === 'ready')
  const totalSize = files.reduce((sum, f) => sum + f.size, 0)
  const totalPages =
    readyFiles.reduce((sum, f) => sum + f.pages, 0) +
    (insertBlanks && readyFiles.length > 1 ? readyFiles.length - 1 : 0)

  const merge = async () => {
    if (readyFiles.length < 2 || merging) return
    setMerging(true)
    setError('')
    try {
      const { PDFDocument } = await import('pdf-lib')
      const out = await PDFDocument.create()
      for (let i = 0; i < readyFiles.length; i++) {
        const src = readyFiles[i].doc
        const pages = await out.copyPages(src, src.getPageIndices())
        let lastSize = null
        pages.forEach((page) => {
          out.addPage(page)
          lastSize = page.getSize()
        })
        if (insertBlanks && i < readyFiles.length - 1 && lastSize) {
          out.addPage([lastSize.width, lastSize.height])
        }
      }
      const bytes = await out.save()
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'merged.pdf')
    } catch {
      setError('Merging failed — one of the files may be corrupt or encrypted.')
    } finally {
      setMerging(false)
    }
  }

  const onDropFiles = (e) => {
    e.preventDefault()
    setDragActive(false)
    addFiles(e.dataTransfer.files)
  }

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Merge PDF Documents
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Combine multiple PDF files into a single document in seconds.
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
        {/* File list */}
        <div className="lg:col-span-2 space-y-3">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />

          {files.map((file) => (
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
              <div className="w-12 h-14 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md flex items-center justify-center shrink-0">
                <FileText size={18} className="text-slate-400 dark:text-slate-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {file.name}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {formatBytes(file.size)} &bull;{' '}
                  {file.status === 'loading' && 'Reading...'}
                  {file.status === 'ready' &&
                    `${file.pages} Page${file.pages === 1 ? '' : 's'}`}
                  {file.status === 'error' && (
                    <span className="text-red-500">
                      {file.errorMsg || "Can't read this PDF"}
                    </span>
                  )}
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
              {files.length === 0 ? 'Drop your PDFs here or click to browse' : 'Add more files'}
            </span>
            <span className="mt-0.5 text-xs opacity-70">or drag and drop here</span>
          </button>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Merge options */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="font-bold text-slate-900 dark:text-white">Merge Options</h2>

            <div className="mt-4 flex items-center justify-between gap-3 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center shrink-0">
                  <FilePlus2 size={15} className="text-blue-600 dark:text-blue-400" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Insert Blank Pages
                  </p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                    Add a separator between documents
                  </p>
                </div>
              </div>
              <button
                aria-label="Toggle insert blank pages"
                onClick={() => setInsertBlanks((v) => !v)}
                className={`w-9 h-5 rounded-full relative shrink-0 transition-colors ${
                  insertBlanks ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${
                    insertBlanks ? 'left-[18px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Total Files</dt>
                <dd className="font-semibold text-slate-800 dark:text-slate-200">
                  {files.length}
                </dd>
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
                  {readyFiles.length > 0 ? totalPages : '—'}
                </dd>
              </div>
            </dl>

            <button
              onClick={merge}
              disabled={readyFiles.length < 2 || merging}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={15} />
              {merging ? 'Merging...' : 'Merge & Download'}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              <Lock size={10} />
              {readyFiles.length < 2
                ? 'Add at least 2 PDFs to merge'
                : 'No upload — 100% local merge'}
            </p>
          </div>

          {/* OCR promo */}
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-600 to-blue-800 text-white p-5">
            <p className="text-[10px] font-bold tracking-[0.2em] text-blue-200">PRO FEATURE</p>
            <h3 className="mt-2 font-bold leading-snug">
              Optical Character Recognition (OCR)
            </h3>
            <p className="mt-2 text-xs text-blue-100 leading-relaxed max-w-[85%]">
              Scan and make your documents searchable with our premium OCR engine.
            </p>
            <button className="mt-4 bg-white text-blue-700 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-blue-50 transition-colors">
              Learn More
            </button>
            <Search
              size={110}
              className="absolute -bottom-6 -right-5 text-white/10 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
