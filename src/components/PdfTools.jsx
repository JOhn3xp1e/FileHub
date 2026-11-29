import { useRef, useState } from 'react'
import {
  GripVertical,
  Plus,
  X,
  Download,
  Lock,
  AlertCircle,
  UploadCloud,
  ArrowUpDown,
  ShieldCheck,
} from 'lucide-react'
import { MAX_SIZE, formatBytes, downloadBlob } from '../lib/imageUtils'
import {
  PageHeader,
  PillTabs,
  PDF_TABS,
  DarkCard,
  CardTitle,
  Toggle,
  StatList,
  PillButton,
  InfoCard,
} from './ui'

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

  const empty = files.length === 0

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Merge PDF"
        subtitle="Combine multiple PDFs into one file — processed right in your browser."
      />

      <PillTabs items={PDF_TABS} className="mt-5" />

      {error && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} />
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: dropzone + file list */}
        <div className="space-y-3.5">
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

          <button
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDropFiles}
            className={`w-full rounded-4xl border-[1.5px] border-dashed flex flex-col items-center text-center px-6 transition-[background-color,border-color,transform] duration-300 ease-out-expo active:scale-[0.99] ${
              empty ? 'py-14 sm:py-16' : 'py-8'
            } ${
              dragActive
                ? 'border-ink bg-white dark:border-white dark:bg-white/10 scale-[1.015]'
                : 'border-ink-400 bg-white/55 hover:bg-white/80 dark:border-ink-500 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
            }`}
          >
            <span
              className={`rounded-full bg-ink dark:bg-white flex items-center justify-center ${
                empty ? 'w-[60px] h-[60px]' : 'w-11 h-11'
              }`}
            >
              <UploadCloud size={empty ? 24 : 18} className="text-white dark:text-ink" />
            </span>
            <span className="mt-4 text-[17px] font-medium text-ink dark:text-white">
              {empty ? 'Drop your PDFs here or click to browse' : 'Add more files'}
            </span>
            <span className="mt-1 text-[13px] text-ink-400">
              or drag and drop here &middot; up to 50MB each
            </span>
            {empty && (
              <span className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white dark:bg-transparent ring-[1.5px] ring-inset ring-ink dark:ring-white/60 text-[13px] font-medium text-ink dark:text-white">
                <Plus size={15} />
                Select files
              </span>
            )}
          </button>

          {!empty && (
            <div className="flex items-center justify-between pt-2">
              <h2 className="text-lg font-medium text-ink dark:text-white">
                Files ({files.length})
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-700 dark:text-ink-300">
                <ArrowUpDown size={14} />
                Drag to reorder
              </span>
            </div>
          )}

          <div className="space-y-2.5">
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
                className={`bg-white dark:bg-ink rounded-[20px] shadow-card pl-3.5 pr-4 py-3 flex items-center gap-3.5 animate-fade-up [animation-fill-mode:backwards] transition ${
                  dragId === file.id
                    ? 'opacity-60 ring-[1.5px] ring-ink dark:ring-white'
                    : 'dark:ring-1 dark:ring-white/5'
                }`}
              >
                <GripVertical size={18} className="text-ink-300 dark:text-ink-600 cursor-grab shrink-0" />
                <span className="w-10 h-12 rounded-[10px] bg-ink dark:bg-white flex items-center justify-center shrink-0 text-[10px] font-bold text-white dark:text-ink">
                  PDF
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink dark:text-white truncate">{file.name}</p>
                  <p className="text-xs text-ink-400 mt-0.5">
                    {file.status === 'loading' && 'Reading...'}
                    {file.status === 'ready' && `${file.pages} page${file.pages === 1 ? '' : 's'}`}
                    {file.status === 'error' && (
                      <span className="text-red-600 dark:text-red-400">
                        {file.errorMsg || "Can't read this PDF"}
                      </span>
                    )}
                    {' '}&middot; {formatBytes(file.size)}
                  </p>
                </div>
                <span className="w-[30px] h-[30px] rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center text-xs font-semibold text-ink dark:text-white shrink-0">
                  {index + 1}
                </span>
                <button
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeFile(file.id)}
                  className="w-8 h-8 -mr-1 rounded-full text-ink-500 hover:text-ink hover:bg-ink-50 dark:hover:text-white dark:hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: options + privacy */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Merge Options</CardTitle>

            <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-white/[0.08] px-4 py-3.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Insert Blank Pages</p>
                <p className="mt-0.5 text-[11px] text-ink-300">Add a separator between documents</p>
              </div>
              <Toggle
                checked={insertBlanks}
                onChange={setInsertBlanks}
                label="Toggle insert blank pages"
              />
            </div>

            <StatList
              className="mt-3"
              items={[
                { label: 'Total Files', value: files.length },
                { label: 'Total Size', value: files.length > 0 ? formatBytes(totalSize) : '—' },
                { label: 'Output Pages', value: readyFiles.length > 0 ? totalPages : '—' },
              ]}
            />

            <PillButton
              variant="light"
              onClick={merge}
              disabled={readyFiles.length < 2 || merging}
              className="mt-6 w-full py-3.5"
            >
              <Download size={16} />
              {merging ? 'Merging...' : 'Merge & Download'}
            </PillButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
              <Lock size={11} />
              {readyFiles.length < 2 ? 'Add at least 2 PDFs to merge' : 'No upload — 100% local merge'}
            </p>
          </DarkCard>

          <InfoCard icon={ShieldCheck} title="Private by design">
            Your PDFs never leave this device — merging runs locally.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
