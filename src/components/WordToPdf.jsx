import { useRef, useState } from 'react'
import { Info, FileText, Trash2, Plus, Download, Lock, AlertCircle } from 'lucide-react'
import { MAX_SIZE, formatBytes, baseName, downloadBlob } from '../lib/imageUtils'

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

// pdf-lib's standard fonts only support Latin-1 — swap typographic characters
// for ASCII equivalents and drop anything else rather than crashing.
const cleanText = (s) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/ /g, ' ')
    .replace(/[^\x20-\xFF]/g, '')
    .trim()

const headingSizes = [22, 18, 15, 13, 12, 11]

// Flatten mammoth's HTML into a list of styled text blocks
function htmlToBlocks(html) {
  const root = document.createElement('div')
  root.innerHTML = html
  const blocks = []
  const walk = (el, indent = 0) => {
    for (const node of el.children) {
      const tag = node.tagName.toLowerCase()
      if (tag === 'ul' || tag === 'ol') {
        walk(node, indent + 1)
      } else if (tag === 'li') {
        blocks.push({ text: `• ${node.textContent}`, size: 11, bold: false, indent })
      } else if (/^h[1-6]$/.test(tag)) {
        blocks.push({
          text: node.textContent,
          size: headingSizes[Number(tag[1]) - 1],
          bold: true,
          spaceBefore: 8,
        })
      } else if (tag === 'p' || tag === 'blockquote') {
        blocks.push({ text: node.textContent, size: 11, bold: false })
      } else if (tag === 'table') {
        node.querySelectorAll('tr').forEach((tr) =>
          blocks.push({
            text: [...tr.children].map((cell) => cell.textContent.trim()).join('   |   '),
            size: 10,
            bold: false,
          })
        )
      } else {
        walk(node, indent)
      }
    }
  }
  walk(root)
  return blocks.map((b) => ({ ...b, text: cleanText(b.text) })).filter((b) => b.text)
}

export default function WordToPdf() {
  const [entry, setEntry] = useState(null)
  const [mode, setMode] = useState('exact')
  const [dragActive, setDragActive] = useState(false)
  const [converting, setConverting] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const addFile = (fileList) => {
    const files = Array.from(fileList)
    const legacy = files.find((f) => f.name.toLowerCase().endsWith('.doc'))
    const file = files.find(
      (f) => f.type === DOCX_MIME || f.name.toLowerCase().endsWith('.docx')
    )
    if (!file) {
      setError(
        legacy
          ? 'Legacy .doc files are not supported — re-save it as .docx in Word first.'
          : 'Only .docx files are supported.'
      )
      return
    }
    if (file.size > MAX_SIZE) {
      setError('File is over 50MB.')
      return
    }
    setError('')
    setEntry({ file, name: file.name, size: file.size })
  }

  const getHtml = async () => {
    const mammothMod = await import('mammoth/mammoth.browser.js')
    const mammoth = mammothMod.default || mammothMod
    const { value: html } = await mammoth.convertToHtml({
      arrayBuffer: await entry.file.arrayBuffer(),
    })
    return html
  }

  const convertExact = async (html) => {
    const content = document.createElement('div')
    content.innerHTML = html
    Object.assign(content.style, {
      width: '170mm',
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontSize: '12pt',
      lineHeight: '1.6',
      color: '#111111',
      background: '#ffffff',
    })
    const host = document.createElement('div')
    Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0' })
    host.appendChild(content)
    document.body.appendChild(host)
    try {
      const html2pdf = (await import('html2pdf.js')).default
      const blob = await html2pdf()
        .set({
          margin: [20, 20, 20, 20],
          image: { type: 'jpeg', quality: 0.95 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: 'mm', format: 'a4' },
          pagebreak: { mode: ['css', 'legacy'] },
        })
        .from(content)
        .outputPdf('blob')
      downloadBlob(blob, `${baseName(entry.name)}.pdf`)
    } finally {
      host.remove()
    }
  }

  const convertText = async (html) => {
    const blocks = htmlToBlocks(html)
    if (blocks.length === 0) {
      setError('No readable text found in this document.')
      return
    }

    const { PDFDocument, StandardFonts } = await import('pdf-lib')
    const doc = await PDFDocument.create()
    const regular = await doc.embedFont(StandardFonts.Helvetica)
    const bold = await doc.embedFont(StandardFonts.HelveticaBold)

    const pageWidth = 595.28 // A4 in points
    const pageHeight = 841.89
    const margin = 56
    let page = doc.addPage([pageWidth, pageHeight])
    let y = pageHeight - margin

    for (const block of blocks) {
      const font = block.bold ? bold : regular
      const indentX = margin + (block.indent || 0) * 16
      const maxWidth = pageWidth - indentX - margin
      const lineHeight = block.size * 1.45

      // Word-wrap the block to the usable width
      const lines = []
      let current = ''
      for (const word of block.text.split(/\s+/)) {
        const attempt = current ? `${current} ${word}` : word
        if (font.widthOfTextAtSize(attempt, block.size) > maxWidth && current) {
          lines.push(current)
          current = word
        } else {
          current = attempt
        }
      }
      if (current) lines.push(current)

      y -= block.spaceBefore || 0
      for (const line of lines) {
        if (y - lineHeight < margin) {
          page = doc.addPage([pageWidth, pageHeight])
          y = pageHeight - margin
        }
        page.drawText(line, { x: indentX, y: y - block.size, size: block.size, font })
        y -= lineHeight
      }
      y -= 5
    }

    const bytes = await doc.save()
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${baseName(entry.name)}.pdf`)
  }

  const convert = async () => {
    if (!entry || converting) return
    setConverting(true)
    setError('')
    try {
      const html = await getHtml()
      if (!html.trim()) {
        setError('No readable content found in this document.')
        return
      }
      if (mode === 'exact') await convertExact(html)
      else await convertText(html)
    } catch (err) {
      console.error('Word to PDF failed:', err)
      setError('Conversion failed — the file may be corrupt or not a valid .docx.')
    } finally {
      setConverting(false)
    }
  }

  return (
    <section className="max-w-3xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Word to PDF Converter
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Turn your Word documents into polished, shareable PDFs.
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
          accept={`.docx,${DOCX_MIME}`}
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
              Drop your Word document here or click to browse
            </span>
            <span className="mt-0.5 text-xs opacity-70">One .docx up to 50MB</span>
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
                {formatBytes(entry.size)} &bull; Word document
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
              Keeps styling and images. Pages are pictures, so text can&apos;t be selected.
            </p>
          </button>
          <button
            onClick={() => setMode('text')}
            className={`rounded-lg px-4 py-3 text-left transition-colors ${
              mode === 'text'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <p className="text-xs font-bold">Selectable Text</p>
            <p
              className={`mt-0.5 text-[10px] leading-snug ${
                mode === 'text' ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              Crisp, searchable text with headings and lists. Images are skipped.
            </p>
          </button>
        </div>

        <button
          onClick={convert}
          disabled={!entry || converting}
          className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download size={15} />
          {converting ? 'Converting...' : 'Convert to PDF'}
        </button>
        <p className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
          <Lock size={10} />
          No upload &mdash; 100% local conversion
        </p>
      </div>
    </section>
  )
}
