import { useRef, useState } from 'react'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Info, FileText, Trash2, Plus, Download, Lock, AlertCircle } from 'lucide-react'
import { MAX_SIZE, formatBytes, baseName, downloadBlob } from '../lib/imageUtils'

// Group text items into reading-order lines, keeping position and font size
// so the Word output can mirror the PDF's styling.
function linesFor(items) {
  const lines = new Map()
  for (const item of items) {
    const y = Math.round(item.transform[5])
    if (!lines.has(y)) lines.set(y, [])
    lines.get(y).push(item)
  }
  return [...lines.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, lineItems]) => {
      const sorted = lineItems.sort((a, b) => a.transform[4] - b.transform[4])
      const text = sorted
        .map((i) => i.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      const x = sorted[0].transform[4]
      const last = sorted[sorted.length - 1]
      return {
        text,
        x,
        width: last.transform[4] + (last.width || 0) - x,
        size: Math.max(...sorted.map((i) => i.height || Math.abs(i.transform[3]) || 11)),
      }
    })
    .filter((line) => line.text)
}

// Multi-column pages must be read column by column, not straight across —
// otherwise the two columns get interleaved into nonsense lines.
function pageToLines(textContent, pageWidth) {
  const items = textContent.items.filter((i) => i.str && i.str.trim())
  const mid = pageWidth / 2
  const left = []
  const right = []
  const spanning = []
  for (const item of items) {
    const x = item.transform[4]
    const end = x + (item.width || 0)
    if (x < mid && end > mid + pageWidth * 0.05) spanning.push(item)
    else if (x >= mid) right.push(item)
    else left.push(item)
  }
  const isTwoColumn =
    left.length >= 8 && right.length >= 8 && spanning.length < items.length * 0.1
  if (isTwoColumn) {
    return [...linesFor([...spanning, ...left]), ...linesFor(right)]
  }
  return linesFor(items)
}

export default function PdfToWord() {
  const [entry, setEntry] = useState(null)
  const [mode, setMode] = useState('text')
  const [dragActive, setDragActive] = useState(false)
  const [converting, setConverting] = useState(false)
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
    setEntry({ file, name: file.name, size: file.size, pages: null, pdfDoc: null, status: 'loading' })
    try {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      const pdfDoc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
      setEntry((e) => ({ ...e, pdfDoc, pages: pdfDoc.numPages, status: 'ready' }))
    } catch (err) {
      console.error(`Failed to load ${file.name}:`, err)
      setEntry((e) => ({
        ...e,
        status: 'error',
        errorMsg: /password/i.test(err?.message || '')
          ? 'Password-protected PDF'
          : "Can't read this PDF",
      }))
    }
  }

  const convertText = async () => {
    const allPages = []
    let hasText = false
    for (let p = 1; p <= entry.pages; p++) {
      const page = await entry.pdfDoc.getPage(p)
      const viewport = page.getViewport({ scale: 1 })
      const lines = pageToLines(await page.getTextContent(), viewport.width)
      if (lines.length > 0) hasText = true
      allPages.push({ lines, pageWidth: viewport.width })
    }
    if (!hasText) {
      setError(
        'No extractable text found — this PDF is likely a scanned image. Try Exact Look mode instead.'
      )
      return
    }

    // The document's body text size = median of all line sizes; anything
    // noticeably larger is treated as a heading (bold, kept at its size).
    const sizes = allPages
      .flatMap(({ lines }) => lines.map((l) => l.size))
      .sort((a, b) => a - b)
    const bodySize = sizes[Math.floor(sizes.length / 2)] || 11
    const minX = Math.min(
      ...allPages.flatMap(({ lines }) => lines.map((l) => l.x))
    )

    const { Document, Packer, Paragraph, TextRun, AlignmentType } = await import('docx')
    const children = []
    allPages.forEach(({ lines, pageWidth }, pageIndex) => {
      lines.forEach((line, lineIndex) => {
        const sizePt = Math.min(48, Math.max(8, Math.round(line.size)))
        const bold = line.size >= bodySize * 1.15
        const lineCenter = line.x + line.width / 2
        const centered =
          Math.abs(lineCenter - pageWidth / 2) < pageWidth * 0.05 &&
          line.width < pageWidth * 0.75 &&
          line.x > minX + 20
        const indentPt = line.x - minX
        children.push(
          new Paragraph({
            children: [new TextRun({ text: line.text, bold, size: sizePt * 2 })],
            alignment: centered ? AlignmentType.CENTER : undefined,
            indent:
              !centered && indentPt > 6
                ? { left: Math.round(indentPt * 20) }
                : undefined,
            pageBreakBefore: pageIndex > 0 && lineIndex === 0,
            spacing: { after: Math.round(sizePt * 4) },
          })
        )
      })
    })
    const doc = new Document({ sections: [{ children }] })
    const blob = await Packer.toBlob(doc)
    downloadBlob(blob, `${baseName(entry.name)}.docx`)
  }

  const convertExact = async () => {
    const { Document, Packer, Paragraph, ImageRun } = await import('docx')
    // 6.5in of usable width on a letter page at Word's 96dpi
    const contentWidth = 624
    const children = []
    for (let p = 1; p <= entry.pages; p++) {
      const page = await entry.pdfDoc.getPage(p)
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      children.push(
        new Paragraph({
          children: [
            new ImageRun({
              type: 'png',
              data: await blob.arrayBuffer(),
              transformation: {
                width: contentWidth,
                height: Math.round((contentWidth * viewport.height) / viewport.width),
              },
            }),
          ],
          pageBreakBefore: p > 1,
        })
      )
    }
    const doc = new Document({ sections: [{ children }] })
    const blob = await Packer.toBlob(doc)
    downloadBlob(blob, `${baseName(entry.name)}.docx`)
  }

  const convert = async () => {
    if (entry?.status !== 'ready' || converting) return
    setConverting(true)
    setError('')
    try {
      if (mode === 'text') await convertText()
      else await convertExact()
    } catch (err) {
      console.error('PDF to Word failed:', err)
      setError('Conversion failed — the file may be corrupt or encrypted.')
    } finally {
      setConverting(false)
    }
  }

  return (
    <section className="max-w-3xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        PDF to Word Converter
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Extract the text of any PDF into an editable Word document.
      </p>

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

      <div className="mt-6 space-y-5">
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

        {!entry ? (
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
        ) : (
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
              onClick={() => setEntry(null)}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors shrink-0"
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}

        {/* Output mode */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-1.5 grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setMode('text')}
            className={`rounded-lg px-4 py-3 text-left transition-colors ${
              mode === 'text'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <p className="text-xs font-bold">Editable Text</p>
            <p
              className={`mt-0.5 text-[10px] leading-snug ${
                mode === 'text' ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              Editable text that keeps font sizes, headings, centering and indents.
              Images and colors are not kept.
            </p>
          </button>
          <button
            onClick={() => setMode('exact')}
            className={`rounded-lg px-4 py-3 text-left transition-colors ${
              mode === 'exact'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <p className="text-xs font-bold">Exact Look</p>
            <p
              className={`mt-0.5 text-[10px] leading-snug ${
                mode === 'exact' ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              Every page becomes a picture in Word. Looks identical, not editable.
            </p>
          </button>
        </div>

        <button
          onClick={convert}
          disabled={entry?.status !== 'ready' || converting}
          className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download size={15} />
          {converting ? 'Converting...' : 'Convert to Word'}
        </button>
        <p className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
          <Lock size={10} />
          No upload &mdash; 100% local conversion
        </p>
      </div>
    </section>
  )
}
