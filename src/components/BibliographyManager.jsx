import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Info,
  ChevronUp,
  ChevronDown,
  Trash2,
  Copy,
  Check,
  ClipboardCopy,
  FileDown,
  FileText,
  ArrowDownAZ,
  BookMarked,
  GraduationCap,
  ArrowRight,
} from 'lucide-react'
import { segmentsToPlain, copyCitation, copyBibliography } from '../lib/citations'
import { CITATION_STYLES } from './CitationGenerator'
import { downloadBlob } from '../lib/imageUtils'
import { PageHeader, Card, DarkCard, CardTitle, PillButton } from './ui'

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
    'inline-flex items-center gap-1.5 bg-ink-50 dark:bg-ink-800 text-ink dark:text-white text-xs font-medium px-3.5 py-2 rounded-full enabled:hover:bg-ink-100 dark:enabled:hover:bg-ink-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

  const iconBtn =
    'w-7 h-7 rounded-full text-ink-500 dark:text-ink-300 enabled:hover:text-ink enabled:hover:bg-white dark:enabled:hover:text-white dark:enabled:hover:bg-white/10 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed'

  const linkClass =
    'font-medium text-ink dark:text-white underline underline-offset-2 decoration-ink-300 hover:decoration-ink dark:decoration-ink-500 dark:hover:decoration-white'

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Bibliography Manager"
        subtitle={
          <>
            Reorder the citations you saved in the{' '}
            <Link to="/apa-citation-generator" className={linkClass}>
              Citation Generator
            </Link>{' '}
            and export a finished reference page as PDF or Word — with italics intact.
          </>
        }
      />

      <div className="mt-5 flex flex-col md:flex-row md:items-center gap-3">
        {/* Style switcher */}
        <div className="self-start inline-flex flex-wrap gap-1 p-1 bg-white dark:bg-ink-800 rounded-3xl sm:rounded-full shadow-card">
          {CITATION_STYLES.map(({ id, label }) => {
            const count = readBib(id).length
            return (
              <button
                key={id}
                onClick={() => setStyle(id)}
                className={`inline-flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-full text-xs transition-colors ${
                  style === id
                    ? 'bg-ink text-white font-semibold dark:bg-white dark:text-ink'
                    : 'text-ink-700 font-medium hover:bg-ink-50 dark:text-ink-200 dark:hover:bg-ink-700'
                }`}
              >
                {label}
                <span
                  className={`min-w-[20px] px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-center ${
                    style === id
                      ? 'bg-white/20 text-white dark:bg-ink/10 dark:text-ink'
                      : 'bg-ink-50 text-ink-500 dark:bg-white/10 dark:text-ink-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex-1 flex items-center gap-2.5 bg-white dark:bg-ink-800 rounded-3xl md:rounded-full shadow-card px-4 py-2.5 text-xs text-ink-500 dark:text-ink-300">
          <Info size={14} className="shrink-0 text-ink dark:text-white" />
          Everything is read from and saved in your browser — nothing is sent to a server.
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Entries */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-lg font-medium tracking-[-0.01em] text-ink dark:text-white">
                {style === 'mla' ? 'Works Cited' : 'References'}
              </h2>
              <span className="text-xs text-ink-400 dark:text-ink-300">
                {entries.length} {entries.length === 1 ? 'entry' : 'entries'} · {styleLabel}
              </span>
            </div>

            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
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
                className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-ink-400 dark:text-ink-300 enabled:hover:text-red-600 dark:enabled:hover:text-red-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 size={13} />
                Clear all
              </button>
            </div>
          </div>

          {entries.length === 0 ? (
            <div className="mt-5 flex flex-col items-center py-14 text-center rounded-[20px] border-[1.5px] border-dashed border-ink-150 dark:border-white/15">
              <span className="w-12 h-12 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center text-ink-400 dark:text-ink-300">
                <BookMarked size={20} />
              </span>
              <p className="mt-3 text-sm text-ink-500 dark:text-ink-300 max-w-xs">
                No {styleLabel} citations saved yet. Build some in the{' '}
                <Link to={`/${style}-citation-generator`} className={linkClass}>
                  {styleLabel} Citation Generator
                </Link>{' '}
                and they&apos;ll appear here.
              </p>
            </div>
          ) : (
            <>
              <ol className="mt-5 space-y-2.5">
                {entries.map((entry, i) => (
                  <li
                    key={entry.id}
                    className="group flex items-start gap-3 bg-ink-50 dark:bg-ink-800 rounded-[18px] px-3.5 py-3.5"
                  >
                    <span className="mt-px w-6 h-6 shrink-0 rounded-full bg-white dark:bg-ink flex items-center justify-center text-[11px] font-semibold text-ink dark:text-white">
                      {i + 1}
                    </span>
                    <span className="flex-1 min-w-0 text-[13px] leading-relaxed text-ink-700 dark:text-ink-200 break-words">
                      <Segments segments={entry.segments} />
                    </span>
                    <span className="grid grid-cols-2 sm:flex shrink-0 gap-0.5">
                      <button
                        aria-label="Move up"
                        onClick={() => move(i, -1)}
                        disabled={i === 0}
                        className={iconBtn}
                      >
                        <ChevronUp size={15} />
                      </button>
                      <button
                        aria-label="Move down"
                        onClick={() => move(i, 1)}
                        disabled={i === entries.length - 1}
                        className={iconBtn}
                      >
                        <ChevronDown size={15} />
                      </button>
                      <button
                        aria-label="Copy citation"
                        onClick={async () => {
                          await copyCitation(entry.segments)
                          flashCopied(entry.id)
                        }}
                        className={iconBtn}
                      >
                        {copied === entry.id ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                      <button
                        aria-label="Delete citation"
                        onClick={() => remove(entry.id)}
                        className="w-7 h-7 rounded-full text-ink-500 dark:text-ink-300 hover:text-red-600 hover:bg-white dark:hover:text-red-400 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 flex items-center gap-2 rounded-full bg-ink-25 dark:bg-white/5 px-4 py-2.5 text-[11px] text-ink-500 dark:text-ink-300">
                <Info size={13} className="shrink-0 text-ink dark:text-white" />
                Use the arrows to reorder. Changes are saved automatically and shared with the
                Citation Generator.
              </p>
            </>
          )}
        </Card>

        {/* Export */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Export</CardTitle>

            {/* Decorative reference-page thumbnail */}
            <div className="mt-6 flex justify-center" aria-hidden="true">
              <div className="w-[136px] h-[176px] rounded-lg bg-white shadow-card-dark px-4 py-4">
                <p className="text-center text-[8px] font-semibold text-ink">
                  {style === 'mla' ? 'Works Cited' : 'References'}
                </p>
                <div className="mt-3 space-y-1.5">
                  {[0, 1, 2, 3].map((n) => (
                    <div key={n} className="space-y-1">
                      <div className="h-[3px] rounded-full bg-ink-300" />
                      <div className="ml-2 h-[3px] w-3/4 rounded-full bg-ink-150" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p className="mt-5 text-center text-sm font-medium">
              {style === 'mla' ? 'Works Cited' : 'References'} page · {styleLabel}
            </p>
            <p className="mt-1 text-center text-[11px] text-ink-400">
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'} · italics kept ·
              hanging indent
            </p>

            <PillButton
              variant="light"
              onClick={exportPdf}
              disabled={!entries.length}
              className="mt-6 w-full py-3.5"
            >
              <FileDown size={16} />
              Export PDF
            </PillButton>
            <button
              onClick={exportDocx}
              disabled={!entries.length}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-full ring-[1.5px] ring-inset ring-white/50 text-white text-sm font-medium py-3.5 enabled:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FileText size={16} />
              Export Word
            </button>
          </DarkCard>

          <Card
            as={Link}
            to={`/${style}-citation-generator`}
            className="flex items-center gap-3.5 p-5 rounded-3xl hover:bg-ink-25 dark:hover:bg-ink-800 transition-colors"
          >
            <span className="w-11 h-11 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center shrink-0 text-ink dark:text-white">
              <GraduationCap size={18} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-ink dark:text-white">
                Add more citations
              </span>
              <span className="mt-0.5 block text-xs text-ink-500 dark:text-ink-300">
                Open the {styleLabel} Citation Generator
              </span>
            </span>
            <ArrowRight size={16} className="shrink-0 text-ink dark:text-white" />
          </Card>
        </div>
      </div>
    </section>
  )
}
