import { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Plus,
  X,
  Copy,
  Check,
  Trash2,
  BookMarked,
  BookOpen,
  ClipboardCopy,
  UserPlus,
  Book,
  Globe,
  FileText,
} from 'lucide-react'
import {
  formatCitation,
  segmentsToPlain,
  copyCitation,
  copyBibliography,
} from '../lib/citations'
import Dropdown from './Dropdown'
import { PageHeader, Card, DarkCard, CardTitle, PillButton } from './ui'

export const CITATION_STYLES = [
  { id: 'apa', label: 'APA 7' },
  { id: 'mla', label: 'MLA 9' },
  { id: 'chicago', label: 'Chicago' },
  { id: 'harvard', label: 'Harvard' },
]

const SOURCE_TYPES = [
  { id: 'book', label: 'Book' },
  { id: 'website', label: 'Website' },
  { id: 'journal', label: 'Journal' },
]

const SOURCE_ICONS = { book: Book, website: Globe, journal: FileText }

// styles: only show the field for these citation styles (undefined = all)
const FIELDS = {
  book: [
    { key: 'title', label: 'Book Title', span: 2 },
    { key: 'year', label: 'Year' },
    { key: 'publisher', label: 'Publisher' },
  ],
  website: [
    { key: 'title', label: 'Page Title', span: 2 },
    { key: 'siteName', label: 'Website Name' },
    { key: 'year', label: 'Year' },
    { key: 'url', label: 'URL', span: 2 },
    {
      key: 'accessed',
      label: 'Date Accessed (e.g. 11 June 2026)',
      span: 2,
      styles: ['chicago', 'harvard'],
    },
  ],
  journal: [
    { key: 'title', label: 'Article Title', span: 2 },
    { key: 'journal', label: 'Journal Name', span: 2 },
    { key: 'year', label: 'Year' },
    { key: 'volume', label: 'Volume' },
    { key: 'issue', label: 'Issue' },
    { key: 'pages', label: 'Pages (e.g. 12-34)' },
    { key: 'doi', label: 'DOI or URL', span: 2, styles: ['apa'] },
  ],
}

const EMPTY_FIELDS = {
  title: '',
  year: '',
  publisher: '',
  siteName: '',
  url: '',
  accessed: '',
  journal: '',
  volume: '',
  issue: '',
  pages: '',
  doi: '',
}

function Segments({ segments }) {
  return segments.map((s, i) => (s.italic ? <em key={i}>{s.text}</em> : <span key={i}>{s.text}</span>))
}

export default function CitationGenerator({ style, styleLabel }) {
  const navigate = useNavigate()
  const [sourceType, setSourceType] = useState('book')
  const [authors, setAuthors] = useState([{ first: '', last: '' }])
  const [fields, setFields] = useState(EMPTY_FIELDS)
  const [copied, setCopied] = useState('') // 'preview' | 'all' | entry id
  const [bibliography, setBibliography] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`filehub-bibliography-${style}`)) || []
    } catch {
      return []
    }
  })

  useEffect(() => {
    localStorage.setItem(`filehub-bibliography-${style}`, JSON.stringify(bibliography))
  }, [bibliography, style])

  const segments = formatCitation(style, sourceType, { ...fields, authors })

  const flashCopied = (what) => {
    setCopied(what)
    setTimeout(() => setCopied(''), 1500)
  }

  const setField = (key, value) => setFields((f) => ({ ...f, [key]: value }))

  const setAuthor = (i, key, value) =>
    setAuthors((prev) => prev.map((a, idx) => (idx === i ? { ...a, [key]: value } : a)))

  const addToBibliography = () => {
    if (segments.length === 0) return
    setBibliography((prev) => [...prev, { id: crypto.randomUUID(), segments }])
    setAuthors([{ first: '', last: '' }])
    setFields(EMPTY_FIELDS)
  }

  const sortedBib = [...bibliography].sort((a, b) =>
    segmentsToPlain(a.segments).localeCompare(segmentsToPlain(b.segments))
  )

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-transparent bg-ink-50 dark:bg-ink-800 px-4 py-2.5 text-sm text-ink dark:text-white placeholder:text-ink-400 focus:outline-none focus:bg-white dark:focus:bg-ink focus:border-ink dark:focus:border-white/60 transition-colors'

  const labelClass = 'text-xs text-ink-500 dark:text-ink-300'

  const sourceLabel = SOURCE_TYPES.find((t) => t.id === sourceType)?.label

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title={`${styleLabel} Citation Generator`}
        subtitle={`Build accurate ${styleLabel} citations for books, websites and journal articles — free, instant, and with no sign-up.`}
      />

      <div className="mt-5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        {/* Style switcher — dropdown on phones, pill tabs from sm up */}
        <Dropdown
          className="sm:hidden w-full max-w-xs"
          ariaLabel="Choose citation style"
          options={CITATION_STYLES.map(({ id, label }) => ({ value: id, label }))}
          value={style}
          onChange={(id) => navigate(`/${id}-citation-generator`)}
        />
        <nav className="hidden sm:flex flex-wrap gap-2.5">
          {CITATION_STYLES.map(({ id, label }) => (
            <NavLink
              key={id}
              to={`/${id}-citation-generator`}
              className={({ isActive }) =>
                `px-[18px] py-2.5 rounded-full text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                    : 'bg-white text-ink-700 hover:bg-ink-50 dark:bg-ink-800 dark:text-ink-200 dark:hover:bg-ink-700'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Source type */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white dark:bg-ink-800 shadow-card">
          {SOURCE_TYPES.map(({ id, label }) => {
            const Icon = SOURCE_ICONS[id]
            return (
              <button
                key={id}
                onClick={() => setSourceType(id)}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs transition-colors ${
                  sourceType === id
                    ? 'bg-ink-50 text-ink font-semibold dark:bg-white dark:text-ink'
                    : 'text-ink-500 font-medium hover:text-ink dark:text-ink-300 dark:hover:text-white'
                }`}
              >
                <Icon size={13} />
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: source form */}
        <Card className="p-5 sm:p-6">
          <CardTitle
            actions={
              <span className="text-xs text-ink-400 dark:text-ink-300">
                {sourceLabel} · {styleLabel}
              </span>
            }
          >
            Source Details
          </CardTitle>

          {/* Authors */}
          <div className="mt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-400 dark:text-ink-300">
              Authors
            </p>
            <div className="mt-2 space-y-3">
              {authors.map((author, i) => (
                <div key={i} className="flex items-end gap-2.5">
                  <label className="flex-1 min-w-0">
                    <span className={labelClass}>First name</span>
                    <input
                      placeholder="First name"
                      value={author.first}
                      onChange={(e) => setAuthor(i, 'first', e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label className="flex-1 min-w-0">
                    <span className={labelClass}>Last name</span>
                    <input
                      placeholder="Last name"
                      value={author.last}
                      onChange={(e) => setAuthor(i, 'last', e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <button
                    aria-label="Remove author"
                    onClick={() =>
                      setAuthors((prev) =>
                        prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev
                      )
                    }
                    disabled={authors.length === 1}
                    className="w-[42px] h-[42px] shrink-0 rounded-full ring-1 ring-inset ring-ink-100 dark:ring-white/10 text-ink-500 dark:text-ink-300 enabled:hover:text-red-600 enabled:hover:bg-red-50 dark:enabled:hover:text-red-400 dark:enabled:hover:bg-red-950/40 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => setAuthors((prev) => [...prev, { first: '', last: '' }])}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-dashed border-ink-200 dark:border-white/20 text-xs font-medium text-ink dark:text-white hover:bg-ink-25 dark:hover:bg-white/5 transition-colors"
            >
              <UserPlus size={13} />
              Add author
            </button>
          </div>

          <div className="mt-5 border-t border-ink-100 dark:border-white/10" />

          {/* Fields */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FIELDS[sourceType]
              .filter((f) => !f.styles || f.styles.includes(style))
              .map(({ key, label, span }) => (
                <div key={key} className={span === 2 ? 'sm:col-span-2' : ''}>
                  <label className={labelClass}>{label}</label>
                  <input
                    value={fields[key]}
                    onChange={(e) => setField(key, e.target.value)}
                    className={inputClass}
                  />
                </div>
              ))}
          </div>
        </Card>

        {/* Right: preview + bibliography */}
        <div className="space-y-5">
          <DarkCard className="p-6">
            <CardTitle
              dark
              actions={
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold text-white">
                  {styleLabel}
                </span>
              }
            >
              Citation Preview
            </CardTitle>
            <div className="mt-4 min-h-[72px] text-sm leading-relaxed text-ink-100 bg-white/[0.08] rounded-[18px] px-4 py-3.5 break-words">
              {segments.length > 0 ? (
                <Segments segments={segments} />
              ) : (
                <span className="text-ink-400">
                  Start typing — your formatted citation appears here.
                </span>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                onClick={async () => {
                  await copyCitation(segments)
                  flashCopied('preview')
                }}
                disabled={segments.length === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-full ring-[1.5px] ring-inset ring-white/50 text-white text-[13px] font-medium py-2.5 enabled:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {copied === 'preview' ? <Check size={14} /> : <Copy size={14} />}
                {copied === 'preview' ? 'Copied!' : 'Copy'}
              </button>
              <PillButton
                variant="light"
                onClick={addToBibliography}
                disabled={segments.length === 0}
                className="py-2.5 text-[13px]"
              >
                <Plus size={14} />
                Add to List
              </PillButton>
            </div>
          </DarkCard>

          <Card className="p-5 sm:p-6">
            <CardTitle
              actions={
                bibliography.length > 0 && (
                  <button
                    onClick={async () => {
                      await copyBibliography(sortedBib)
                      flashCopied('all')
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-ink text-white dark:bg-white dark:text-ink text-xs font-medium hover:bg-ink-800 dark:hover:bg-ink-100 transition-colors"
                  >
                    {copied === 'all' ? <Check size={13} /> : <ClipboardCopy size={13} />}
                    {copied === 'all' ? 'Copied!' : 'Copy All'}
                  </button>
                )
              }
            >
              Bibliography ({bibliography.length})
            </CardTitle>

            {sortedBib.length === 0 ? (
              <div className="mt-3 flex flex-col items-center py-6 text-center">
                <span className="w-11 h-11 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center text-ink-400 dark:text-ink-300">
                  <BookMarked size={18} />
                </span>
                <p className="mt-3 text-xs text-ink-500 dark:text-ink-300 max-w-[220px]">
                  Citations you add appear here, alphabetized and ready to paste.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {sortedBib.map((entry) => (
                  <li
                    key={entry.id}
                    className="group flex items-start gap-2 text-xs leading-relaxed text-ink-700 dark:text-ink-200 bg-ink-50 dark:bg-ink-800 rounded-2xl px-3.5 py-3 break-words"
                  >
                    <span className="flex-1 min-w-0">
                      <Segments segments={entry.segments} />
                    </span>
                    <span className="flex shrink-0 gap-0.5">
                      <button
                        aria-label="Copy citation"
                        onClick={async () => {
                          await copyCitation(entry.segments)
                          flashCopied(entry.id)
                        }}
                        className="w-7 h-7 rounded-full text-ink-500 dark:text-ink-300 hover:text-ink hover:bg-white dark:hover:text-white dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                      >
                        {copied === entry.id ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                      <button
                        aria-label="Delete citation"
                        onClick={() =>
                          setBibliography((prev) => prev.filter((e) => e.id !== entry.id))
                        }
                        className="w-7 h-7 rounded-full text-ink-500 dark:text-ink-300 hover:text-red-600 hover:bg-white dark:hover:text-red-400 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 flex items-center gap-3 rounded-[18px] border border-dashed border-ink-200 dark:border-white/15 px-4 py-3">
              <BookOpen size={16} className="shrink-0 text-ink dark:text-white" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink dark:text-white">Sorted A–Z automatically</p>
                <p className="mt-0.5 text-[11px] text-ink-500 dark:text-ink-300">
                  Your bibliography is saved in your browser — nothing is sent to a server.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  )
}
