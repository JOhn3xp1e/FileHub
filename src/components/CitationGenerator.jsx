import { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Info,
  Plus,
  X,
  Copy,
  Check,
  Trash2,
  BookMarked,
  ClipboardCopy,
} from 'lucide-react'
import {
  formatCitation,
  segmentsToPlain,
  copyCitation,
  copyBibliography,
} from '../lib/citations'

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
    'mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500'

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        {styleLabel} Citation Generator
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Build accurate {styleLabel} citations for books, websites and journal articles —
        free, instant, and with no sign-up.
      </p>

      {/* Style switcher — dropdown on phones, pill tabs from sm up */}
      <select
        value={style}
        onChange={(e) => navigate(`/${e.target.value}-citation-generator`)}
        aria-label="Choose citation style"
        className="mt-5 sm:hidden w-full max-w-xs block rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
      >
        {CITATION_STYLES.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      <div className="mt-5 hidden sm:inline-flex gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
        {CITATION_STYLES.map(({ id, label }) => (
          <NavLink
            key={id}
            to={`/${id}-citation-generator`}
            className={({ isActive }) =>
              `px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-2.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 text-blue-700 dark:text-blue-300 text-sm rounded-xl px-4 py-3">
        <Info size={15} className="shrink-0" />
        Your bibliography is saved in your browser — nothing is sent to a server.
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: source form */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Source Details</h2>

          {/* Source type */}
          <div className="mt-4 grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
            {SOURCE_TYPES.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setSourceType(id)}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  sourceType === id
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Authors */}
          <div className="mt-5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Authors</p>
            <div className="mt-1.5 space-y-2">
              {authors.map((author, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    placeholder="First name"
                    value={author.first}
                    onChange={(e) => setAuthor(i, 'first', e.target.value)}
                    className={`${inputClass} mt-0`}
                  />
                  <input
                    placeholder="Last name"
                    value={author.last}
                    onChange={(e) => setAuthor(i, 'last', e.target.value)}
                    className={`${inputClass} mt-0`}
                  />
                  <button
                    aria-label="Remove author"
                    onClick={() =>
                      setAuthors((prev) =>
                        prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev
                      )
                    }
                    disabled={authors.length === 1}
                    className="w-9 shrink-0 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => setAuthors((prev) => [...prev, { first: '', last: '' }])}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500"
            >
              <Plus size={13} />
              Add author
            </button>
          </div>

          {/* Fields */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FIELDS[sourceType]
              .filter((f) => !f.styles || f.styles.includes(style))
              .map(({ key, label, span }) => (
                <div key={key} className={span === 2 ? 'sm:col-span-2' : ''}>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {label}
                  </label>
                  <input
                    value={fields[key]}
                    onChange={(e) => setField(key, e.target.value)}
                    className={inputClass}
                  />
                </div>
              ))}
          </div>
        </div>

        {/* Right: preview + bibliography */}
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="font-bold text-slate-900 dark:text-white">Citation Preview</h2>
            <div className="mt-3 min-h-[72px] text-sm leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-lg p-3.5 break-words">
              {segments.length > 0 ? (
                <Segments segments={segments} />
              ) : (
                <span className="text-slate-400 dark:text-slate-500">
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
                className="inline-flex items-center justify-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {copied === 'preview' ? <Check size={13} /> : <Copy size={13} />}
                {copied === 'preview' ? 'Copied!' : 'Copy'}
              </button>
              <button
                onClick={addToBibliography}
                disabled={segments.length === 0}
                className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={13} />
                Add to List
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 dark:text-white">
                Bibliography ({bibliography.length})
              </h2>
              {bibliography.length > 0 && (
                <button
                  onClick={async () => {
                    await copyBibliography(sortedBib)
                    flashCopied('all')
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500"
                >
                  {copied === 'all' ? <Check size={13} /> : <ClipboardCopy size={13} />}
                  {copied === 'all' ? 'Copied!' : 'Copy All'}
                </button>
              )}
            </div>

            {sortedBib.length === 0 ? (
              <div className="mt-3 flex flex-col items-center py-6 text-center">
                <BookMarked size={22} className="text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500 max-w-[200px]">
                  Citations you add appear here, alphabetized and ready to paste.
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {sortedBib.map((entry) => (
                  <li
                    key={entry.id}
                    className="group flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-lg p-3 break-words"
                  >
                    <span className="flex-1 min-w-0">
                      <Segments segments={entry.segments} />
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <button
                        aria-label="Copy citation"
                        onClick={async () => {
                          await copyCitation(entry.segments)
                          flashCopied(entry.id)
                        }}
                        className="w-6 h-6 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center transition-colors"
                      >
                        {copied === entry.id ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                      <button
                        aria-label="Delete citation"
                        onClick={() =>
                          setBibliography((prev) => prev.filter((e) => e.id !== entry.id))
                        }
                        className="w-6 h-6 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={12} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
