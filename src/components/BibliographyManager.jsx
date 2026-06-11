import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Info,
  ArrowUp,
  ArrowDown,
  Trash2,
  Copy,
  Check,
  ClipboardCopy,
  FileDown,
  FileText,
  ArrowDownAZ,
  BookMarked,
} from 'lucide-react'
import { segmentsToPlain, copyCitation, copyBibliography } from '../lib/citations'
import { CITATION_STYLES } from './CitationGenerator'
import { downloadBlob } from '../lib/imageUtils'

const keyFor = (style) => `filehub-bibliography-${style}`

const readBib = (style) => {
  try {
    return JSON.parse(localStorage.getItem(keyFor(style))) || []
  } catch {
    return []
  }
}

// pdf-lib's standard fonts only cover Latin-1 — swap typographic characters for
// ASCII and drop anything else so export never crashes on non-Latin text.
const cleanPdfText = (s) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\xFF]/g, '')

function Segments({ segments }) {
  return segments.map((s, i) =>
    s.italic ? <em key={i}>{s.text}</em> : <span key={i}>{s.text}</span>
  )
}

export default function BibliographyManager() {
  const [style, setStyle] = useState('apa')
  const [entries, setEntries] = useState(() => readBib('apa'))
  const [copied, setCopied] = useState('') // 'all' | entry id

  // Reload whenever the chosen style changes (also picks up edits made in the
  // Citation Generator while this tab was open).
  useEffect(() => {
    setEntries(readBib(style))
  }, [style])

  // Persist back to the same key the Citation Generator reads, so the two views
  // stay in sync.
  const commit = (next) => {
    setEntries(next)
    localStorage.setItem(keyFor(style), JSON.stringify(next))
  }

  const styleLabel = CITATION_STYLES.find((s) => s.id === style)?.label || style

  const move = (index, delta) => {
    const target = index + delta
    if (target < 0 || target >= entries.length) return
    const next = [...entries]
    ;[next[index], next[target]] = [next[target], next[index]]
    commit(next)
  }

  const remove = (id) => commit(entries.filter((e) => e.id !== id))

  const clearAll = () => commit([])

  const sortAlpha = () =>
    commit(
      [...entries].sort((a, b) =>
        segmentsToPlain(a.segments).localeCompare(segmentsToPlain(b.segments))
      )
    )

  const flashCopied = (what) => {
    setCopied(what)
    setTimeout(() => setCopied(''), 1500)
  }

  const exportPdf = async () => {
    if (!entries.length) return
    const { PDFDocument, StandardFonts } = await import('pdf-lib')
    const doc = await PDFDocument.create()
    const regular = await doc.embedFont(StandardFonts.TimesRoman)
    const italic = await doc.embedFont(StandardFonts.TimesRomanItalic)
    const bold = await doc.embedFont(StandardFonts.TimesRomanBold)

    const pageWidth = 595.28 // A4 in points
    const pageHeight = 841.89
    const margin = 64
    const maxWidth = pageWidth - margin * 2
    const fontSize = 12
    const lineHeight = fontSize * 1.5
    const hangingIndent = 22 // reference lists use a hanging indent

    let page = doc.addPage([pageWidth, pageHeight])
    let y = pageHeight - margin

    const title = style === 'mla' ? 'Works Cited' : 'References'
    page.drawText(title, { x: margin, y: y - 16, size: 15, font: bold })
    y -= 44

    // Flatten an entry's segments into [text, font] word tokens so we can wrap
    // while keeping italics on the right words.
    for (const entry of entries) {
      const tokens = []
      for (const s of entry.segments) {
        const font = s.italic ? italic : regular
        const words = cleanPdfText(s.text).split(/(\s+)/) // keep the spaces
        for (const w of words) if (w !== '') tokens.push({ text: w, font })
      }

      // Greedy wrap; first line at margin, continuation lines indented.
      const lines = [[]]
      let lineWidth = 0
      let indent = 0
      for (const tok of tokens) {
        const w = tok.font.widthOfTextAtSize(tok.text, fontSize)
        const limit = maxWidth - indent
        if (lineWidth + w > limit && lines[lines.length - 1].length) {
          lines.push([])
          lineWidth = 0
          indent = hangingIndent
        }
        lines[lines.length - 1].push(tok)
        lineWidth += w
      }

      for (let li = 0; li < lines.length; li++) {
        if (y - lineHeight < margin) {
          page = doc.addPage([pageWidth, pageHeight])
          y = pageHeight - margin
        }
        let x = margin + (li === 0 ? 0 : hangingIndent)
        for (const tok of lines[li]) {
          page.drawText(tok.text, { x, y: y - fontSize, size: fontSize, font: tok.font })
          x += tok.font.widthOfTextAtSize(tok.text, fontSize)
        }
        y -= lineHeight
      }
      y -= 4
    }

    const bytes = await doc.save()
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${style}-references.pdf`)
  }

  const exportDocx = async () => {
    if (!entries.length) return
    const { Document, Packer, Paragraph, TextRun, AlignmentType } = await import('docx')

    const title = style === 'mla' ? 'Works Cited' : 'References'
    const heading = new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [new TextRun({ text: title, bold: true, size: 28 })],
    })

    const refs = entries.map(
      (entry) =>
        new Paragraph({
          // hanging indent: whole paragraph indented, first line pulled back
          indent: { left: 720, hanging: 720 },
          spacing: { line: 480, after: 0 },
          children: entry.segments.map(
            (s) => new TextRun({ text: s.text, italics: s.italic, size: 24 })
          ),
        })
    )

    const docx = new Document({ sections: [{ children: [heading, ...refs] }] })
    const blob = await Packer.toBlob(docx)
    downloadBlob(blob, `${style}-references.docx`)
  }

  const btn =
    'inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

  return (
    <section className="max-w-3xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Bibliography Manager
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Reorder the citations you saved in the{' '}
        <Link to="/apa-citation-generator" className="text-blue-600 dark:text-blue-400 hover:underline">
          Citation Generator
        </Link>{' '}
        and export a finished reference page as PDF or Word — with italics intact.
      </p>

      <div className="mt-5 flex items-center gap-2.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 text-blue-700 dark:text-blue-300 text-sm rounded-xl px-4 py-3">
        <Info size={15} className="shrink-0" />
        Everything is read from and saved in your browser — nothing is sent to a server.
      </div>

      {/* Style switcher */}
      <div className="mt-5 inline-flex flex-wrap gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
        {CITATION_STYLES.map(({ id, label }) => {
          const count = readBib(id).length
          return (
            <button
              key={id}
              onClick={() => setStyle(id)}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                style === id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label} ({count})
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <button onClick={exportPdf} disabled={!entries.length} className={btn}>
          <FileDown size={13} />
          Export PDF
        </button>
        <button onClick={exportDocx} disabled={!entries.length} className={btn}>
          <FileText size={13} />
          Export Word
        </button>
        <button
          onClick={async () => {
            await copyBibliography(entries)
            flashCopied('all')
          }}
          disabled={!entries.length}
          className={btn}
        >
          {copied === 'all' ? <Check size={13} /> : <ClipboardCopy size={13} />}
          {copied === 'all' ? 'Copied!' : 'Copy All'}
        </button>
        <button onClick={sortAlpha} disabled={entries.length < 2} className={btn}>
          <ArrowDownAZ size={13} />
          Sort A–Z
        </button>
        <button
          onClick={clearAll}
          disabled={!entries.length}
          className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Trash2 size={13} />
          Clear all
        </button>
      </div>

      {/* Entries */}
      {entries.length === 0 ? (
        <div className="mt-8 flex flex-col items-center py-14 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <BookMarked size={28} className="text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400 max-w-xs">
            No {styleLabel} citations saved yet. Build some in the{' '}
            <Link
              to={`/${style}-citation-generator`}
              className="text-blue-600 dark:text-blue-400 hover:underline"
            >
              {styleLabel} Citation Generator
            </Link>{' '}
            and they&apos;ll appear here.
          </p>
        </div>
      ) : (
        <ol className="mt-6 space-y-2.5">
          {entries.map((entry, i) => (
            <li
              key={entry.id}
              className="group flex items-start gap-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4"
            >
              <span className="mt-0.5 w-6 shrink-0 text-center text-xs font-bold text-slate-300 dark:text-slate-600">
                {i + 1}
              </span>
              <span className="flex-1 min-w-0 text-sm leading-relaxed text-slate-700 dark:text-slate-300 break-words">
                <Segments segments={entry.segments} />
              </span>
              <span className="flex shrink-0 flex-col items-center gap-1">
                <span className="flex gap-1">
                  <button
                    aria-label="Move up"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    className="w-7 h-7 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    aria-label="Move down"
                    onClick={() => move(i, 1)}
                    disabled={i === entries.length - 1}
                    className="w-7 h-7 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ArrowDown size={13} />
                  </button>
                </span>
                <span className="flex gap-1">
                  <button
                    aria-label="Copy citation"
                    onClick={async () => {
                      await copyCitation(entry.segments)
                      flashCopied(entry.id)
                    }}
                    className="w-7 h-7 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center transition-colors"
                  >
                    {copied === entry.id ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                  <button
                    aria-label="Delete citation"
                    onClick={() => remove(entry.id)}
                    className="w-7 h-7 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
