// Citation formatting for APA 7, MLA 9, Chicago 17 (bibliography) and Harvard.
// Citations are built as segments [{ text, italic }] so the UI can render
// real italics and copy them as rich text that survives pasting into Word.

const seg = (text, italic = false) => ({ text, italic })

const initials = (first) =>
  first
    .trim()
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((p) => `${p[0].toUpperCase()}.`)
    .join(' ')

const fullName = (a) => `${a.first} ${a.last}`.trim()
const invertedFull = (a) => (a.first ? `${a.last}, ${a.first}` : a.last)
const invertedInitials = (a) => (a.first ? `${a.last}, ${initials(a.first)}` : a.last)

function apaAuthors(authors) {
  const names = authors.map(invertedInitials)
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]}, & ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`
}

function mlaAuthors(authors) {
  const first = invertedFull(authors[0])
  if (authors.length === 1) return first
  if (authors.length === 2) return `${first}, and ${fullName(authors[1])}`
  return `${first}, et al.`
}

function chicagoAuthors(authors) {
  const first = invertedFull(authors[0])
  if (authors.length === 1) return first
  if (authors.length > 3) return `${first}, et al.`
  const rest = authors.slice(1).map(fullName)
  return rest.length === 1
    ? `${first}, and ${rest[0]}`
    : `${first}, ${rest.slice(0, -1).join(', ')}, and ${rest[rest.length - 1]}`
}

function harvardAuthors(authors) {
  const names = authors.map(invertedInitials)
  if (names.length === 1) return names[0]
  if (names.length > 3) return `${names[0]} et al.`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// Drops empty segments; whitespace-only separators must survive.
const compact = (segments) => segments.filter((s) => s.text !== '')

// "et al." already ends with a period — avoid "et al.."
const withPeriod = (name) => (name.endsWith('.') ? `${name} ` : `${name}. `)

export function formatCitation(style, type, data) {
  const authors = (data.authors || []).filter((a) => a.last.trim() !== '')
  const { title, year, publisher, siteName, url, accessed, journal, volume, issue, pages, doi } =
    Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))

  if (!title && authors.length === 0) return []

  const out = []

  if (style === 'apa') {
    const y = year || 'n.d.'
    // journal article titles are plain; book and page titles are italic
    const titleSegs =
      type === 'journal' ? [seg(`${title}. `)] : [seg(title, true), seg('. ')]
    if (authors.length) out.push(seg(`${apaAuthors(authors)} `))
    else out.push(...titleSegs) // no author: the title takes the author position
    out.push(seg(`(${y}). `))
    if (authors.length) out.push(...titleSegs)
    if (type === 'book') {
      if (publisher) out.push(seg(`${publisher}.`))
    } else if (type === 'website') {
      if (siteName) out.push(seg(`${siteName}. `))
      if (url) out.push(seg(url))
    } else {
      if (journal) {
        out.push(seg(volume ? `${journal}, ${volume}` : journal, true))
        if (issue) out.push(seg(`(${issue})`))
        out.push(seg(pages ? `, ${pages}. ` : '. '))
      }
      if (doi) out.push(seg(doi))
    }
  }

  if (style === 'mla') {
    if (authors.length) out.push(seg(withPeriod(mlaAuthors(authors))))
    if (type === 'book') {
      out.push(seg(title, true), seg('. '))
      out.push(seg([publisher, year].filter(Boolean).join(', ') + '.'))
    } else if (type === 'website') {
      out.push(seg(`"${title}." `))
      if (siteName) out.push(seg(siteName, true), seg(', '))
      out.push(seg([year, url].filter(Boolean).join(', ') + '.'))
    } else {
      out.push(seg(`"${title}." `))
      if (journal) out.push(seg(journal, true), seg(', '))
      const parts = [
        volume && `vol. ${volume}`,
        issue && `no. ${issue}`,
        year,
        pages && `pp. ${pages}`,
      ].filter(Boolean)
      out.push(seg(parts.join(', ') + '.'))
    }
  }

  if (style === 'chicago') {
    if (authors.length) out.push(seg(withPeriod(chicagoAuthors(authors))))
    if (type === 'book') {
      out.push(seg(title, true), seg('. '))
      out.push(seg([publisher, year].filter(Boolean).join(', ') + '.'))
    } else if (type === 'website') {
      out.push(seg(`"${title}." `))
      if (siteName) out.push(seg(`${siteName}. `))
      if (accessed) out.push(seg(`Accessed ${accessed}. `))
      if (url) out.push(seg(`${url}.`))
    } else {
      out.push(seg(`"${title}." `))
      if (journal) out.push(seg(journal, true), seg(' '))
      if (volume) out.push(seg(volume))
      if (issue) out.push(seg(`, no. ${issue}`))
      if (year) out.push(seg(` (${year})`))
      out.push(seg(pages ? `: ${pages}.` : '.'))
    }
  }

  if (style === 'harvard') {
    const y = year || 'no date'
    if (authors.length) {
      out.push(seg(`${harvardAuthors(authors)} (${y}) `))
      if (type === 'journal') out.push(seg(`'${title}', `))
      else out.push(seg(title, true), seg('. '))
    } else {
      // no author: the title takes the author position
      if (type === 'journal') out.push(seg(`'${title}' (${y}), `))
      else out.push(seg(title, true), seg(` (${y}). `))
    }
    if (type === 'book') {
      if (publisher) out.push(seg(`${publisher}.`))
    } else if (type === 'website') {
      if (url) out.push(seg(`Available at: ${url} `))
      if (accessed) out.push(seg(`(Accessed: ${accessed}).`))
    } else {
      if (journal) out.push(seg(journal, true), seg(', '))
      if (volume) out.push(seg(issue ? `${volume}(${issue})` : volume))
      out.push(seg(pages ? `, pp. ${pages}.` : '.'))
    }
  }

  return compact(out)
}

export const segmentsToPlain = (segments) => segments.map((s) => s.text).join('')

export const segmentsToHtml = (segments) =>
  segments
    .map((s) => {
      const escaped = s.text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return s.italic ? `<i>${escaped}</i>` : escaped
    })
    .join('')

// Copies with both rich text (italics intact for Word/Docs) and plain text.
export async function copyCitation(segments) {
  const plain = segmentsToPlain(segments)
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([segmentsToHtml(segments)], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ])
  } catch {
    await navigator.clipboard.writeText(plain)
  }
}

export async function copyBibliography(entries) {
  const plain = entries.map((e) => segmentsToPlain(e.segments)).join('\n')
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob(
          [entries.map((e) => `<p>${segmentsToHtml(e.segments)}</p>`).join('')],
          { type: 'text/html' }
        ),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ])
  } catch {
    await navigator.clipboard.writeText(plain)
  }
}
