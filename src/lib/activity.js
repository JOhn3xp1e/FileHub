// Local-only activity log that powers the Dashboard. Nothing here ever leaves
// the browser: we keep a short history of files the user downloaded and which
// tools they opened, in localStorage. Every read/write is wrapped so private
// windows or blocked storage simply show an empty dashboard.

const DOWNLOADS_KEY = 'filehub-activity'
const VISITS_KEY = 'filehub-visits'
const MAX_DOWNLOADS = 300

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked — the dashboard is a nicety, never fail the download */
  }
}

/** Called from downloadBlob for every file the app hands to the user. */
export function recordDownload(name, size) {
  const tool =
    typeof window !== 'undefined' ? window.location.pathname.replace(/^\/+/, '') : ''
  const list = read(DOWNLOADS_KEY, [])
  list.push({ name, size, tool, ts: Date.now() })
  write(DOWNLOADS_KEY, list.slice(-MAX_DOWNLOADS))
}

/** Called when a tool page opens; keeps the last-opened time per route id. */
export function recordVisit(toolId) {
  const visits = read(VISITS_KEY, {})
  visits[toolId] = Date.now()
  write(VISITS_KEY, visits)
}

export const readDownloads = () => read(DOWNLOADS_KEY, [])
export const readVisits = () => read(VISITS_KEY, {})

/** Rough file family from the extension, for the Overview tiles. */
export function kindOf(name = '') {
  const ext = name.split('.').pop().toLowerCase()
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'heic', 'jfif'].includes(ext)) return 'image'
  if (ext === 'pdf') return 'pdf'
  if (['mp3', 'mp4', 'wav', 'mov', 'webm', 'm4a', 'ogg', 'aac'].includes(ext)) return 'media'
  return 'other'
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", or a date. */
export function timeAgo(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`
  return new Date(ts).toLocaleDateString()
}
