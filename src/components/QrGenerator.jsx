import { useEffect, useState } from 'react'
import {
  Link2,
  Type,
  Mail,
  Wifi,
  Plus,
  X,
  QrCode,
  Download,
  ShieldCheck,
} from 'lucide-react'
import { downloadBlob } from '../lib/imageUtils'

const RECENT_KEY = 'filehub-qr-recent'

const tabs = [
  { id: 'url', label: 'URL', icon: Link2 },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'wifi', label: 'Wi-Fi', icon: Wifi },
]

const emptyFields = {
  url: '',
  text: '',
  emailTo: '',
  emailSubject: '',
  ssid: '',
  wifiPass: '',
  wifiSec: 'WPA',
}

const escapeWifi = (s) => s.replace(/([\\;,:"])/g, '\\$1')

function buildValue(tab, f) {
  switch (tab) {
    case 'url':
      return f.url.trim()
    case 'text':
      return f.text.trim()
    case 'email': {
      const to = f.emailTo.trim()
      if (!to) return ''
      const subject = f.emailSubject.trim()
      return `mailto:${to}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`
    }
    case 'wifi':
      if (!f.ssid.trim()) return ''
      return `WIFI:T:${f.wifiSec};S:${escapeWifi(f.ssid)};P:${escapeWifi(f.wifiPass)};;`
    default:
      return ''
  }
}

function buildLabel(tab, f) {
  switch (tab) {
    case 'url':
      try {
        return new URL(f.url).hostname
      } catch {
        return f.url.slice(0, 30)
      }
    case 'text':
      return f.text.slice(0, 30)
    case 'email':
      return f.emailTo
    case 'wifi':
      return `${f.ssid} (Wi-Fi)`
    default:
      return 'QR Code'
  }
}

function timeAgo(ts) {
  const mins = Math.floor((Date.now() - ts) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`
  const days = Math.floor(hrs / 24)
  if (days === 1) return 'Yesterday'
  return `${days} days ago`
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

export default function QrGenerator() {
  const [tab, setTab] = useState('url')
  const [fields, setFields] = useState(emptyFields)
  const [darkColor, setDarkColor] = useState('#2563EB')
  const [lightColor, setLightColor] = useState('#FFFFFF')
  const [size, setSize] = useState(512)
  const [logoUrl, setLogoUrl] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    } catch {
      return []
    }
  })

  const value = buildValue(tab, fields)
  const setField = (key, val) => setFields((prev) => ({ ...prev, [key]: val }))

  const renderQr = async (pixels) => {
    const mod = await import('qrcode')
    const QRCode = mod.default || mod
    const canvas = document.createElement('canvas')
    await QRCode.toCanvas(canvas, value, {
      width: pixels,
      margin: 2,
      // Logos cover part of the code, so crank up error correction
      errorCorrectionLevel: logoUrl ? 'H' : 'M',
      color: { dark: darkColor, light: lightColor },
    })
    if (logoUrl) {
      const ctx = canvas.getContext('2d')
      const logo = await loadImage(logoUrl)
      const box = pixels * 0.22
      const pos = (pixels - box) / 2
      const pad = box * 0.12
      ctx.fillStyle = lightColor
      ctx.beginPath()
      ctx.roundRect(pos - pad, pos - pad, box + pad * 2, box + pad * 2, box * 0.18)
      ctx.fill()
      ctx.drawImage(logo, pos, pos, box, box)
    }
    return canvas
  }

  // Live preview — re-render shortly after any setting changes
  useEffect(() => {
    if (!value) {
      setPreview(null)
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const canvas = await renderQr(240)
        if (!cancelled) setPreview(canvas.toDataURL())
      } catch (err) {
        console.error('QR preview failed:', err)
        if (!cancelled) setPreview(null)
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, darkColor, lightColor, logoUrl])

  const addRecent = () => {
    setRecent((prev) => {
      const entry = {
        id: crypto.randomUUID(),
        tab,
        fields,
        label: buildLabel(tab, fields) || 'QR Code',
        time: Date.now(),
        thumb: preview,
      }
      const next = [entry, ...prev.filter((r) => r.label !== entry.label)].slice(0, 8)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
      return next
    })
  }

  const clearRecent = () => {
    setRecent([])
    localStorage.removeItem(RECENT_KEY)
  }

  const restoreRecent = (item) => {
    setTab(item.tab)
    setFields((prev) => ({ ...prev, ...item.fields }))
  }

  const withBusy = async (fn) => {
    if (!value || busy) return
    setBusy(true)
    try {
      await fn()
      addRecent()
    } catch (err) {
      console.error('QR export failed:', err)
    } finally {
      setBusy(false)
    }
  }

  const downloadPng = () =>
    withBusy(async () => {
      const canvas = await renderQr(size)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      downloadBlob(blob, 'qrcode.png')
    })

  const downloadSvg = () =>
    withBusy(async () => {
      const mod = await import('qrcode')
      const QRCode = mod.default || mod
      const svg = await QRCode.toString(value, {
        type: 'svg',
        margin: 2,
        color: { dark: darkColor, light: lightColor },
      })
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'qrcode.svg')
    })

  const downloadPdf = () =>
    withBusy(async () => {
      const canvas = await renderQr(size)
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      const { PDFDocument } = await import('pdf-lib')
      const doc = await PDFDocument.create()
      const png = await doc.embedPng(await pngBlob.arrayBuffer())
      const page = doc.addPage([size, size])
      page.drawImage(png, { x: 0, y: 0, width: size, height: size })
      const bytes = await doc.save()
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'qrcode.pdf')
    })

  const onLogoPick = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setLogoUrl(reader.result)
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const qualityLabel = size <= 256 ? 'HD' : size <= 512 ? 'Ultra HD' : '4K'

  const inputClass =
    'mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500'
  const labelClass = 'block mt-5 text-xs font-semibold text-slate-700 dark:text-slate-300'

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        QR Code Generator
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Create professional, custom QR codes instantly. Fast, local, and private.
      </p>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Generator card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            {/* Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                    tab === id
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>

            {/* Inputs per tab */}
            {tab === 'url' && (
              <>
                <label className={labelClass}>Destination URL</label>
                <input
                  type="text"
                  value={fields.url}
                  onChange={(e) => setField('url', e.target.value)}
                  placeholder="https://yourwebsite.com/landing"
                  className={inputClass}
                />
              </>
            )}
            {tab === 'text' && (
              <>
                <label className={labelClass}>Your Text</label>
                <textarea
                  rows={3}
                  value={fields.text}
                  onChange={(e) => setField('text', e.target.value)}
                  placeholder="Any text you want to encode..."
                  className={`${inputClass} resize-none`}
                />
              </>
            )}
            {tab === 'email' && (
              <>
                <label className={labelClass}>Email Address</label>
                <input
                  type="email"
                  value={fields.emailTo}
                  onChange={(e) => setField('emailTo', e.target.value)}
                  placeholder="hello@example.com"
                  className={inputClass}
                />
                <label className={labelClass}>Subject (optional)</label>
                <input
                  type="text"
                  value={fields.emailSubject}
                  onChange={(e) => setField('emailSubject', e.target.value)}
                  placeholder="Inquiry"
                  className={inputClass}
                />
              </>
            )}
            {tab === 'wifi' && (
              <>
                <label className={labelClass}>Network Name (SSID)</label>
                <input
                  type="text"
                  value={fields.ssid}
                  onChange={(e) => setField('ssid', e.target.value)}
                  placeholder="MyHomeWiFi"
                  className={inputClass}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Password</label>
                    <input
                      type="text"
                      value={fields.wifiPass}
                      onChange={(e) => setField('wifiPass', e.target.value)}
                      placeholder="Password"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Security</label>
                    <select
                      value={fields.wifiSec}
                      onChange={(e) => setField('wifiSec', e.target.value)}
                      className={inputClass}
                    >
                      <option value="WPA">WPA / WPA2</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">None (open)</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {/* Options row */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Colors</p>
                <div className="mt-2 flex items-center gap-2">
                  <label className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={darkColor}
                      onChange={(e) => setDarkColor(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium uppercase">
                      {darkColor}
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={lightColor}
                      onChange={(e) => setLightColor(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium uppercase">
                      {lightColor}
                    </span>
                  </label>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Size (px)</p>
                <select
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  className="mt-2 w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value={256}>256 x 256</option>
                  <option value={512}>512 x 512</option>
                  <option value={1024}>1024 x 1024</option>
                </select>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Logo</p>
                {logoUrl ? (
                  <div className="mt-2 flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5">
                    <img src={logoUrl} alt="Logo" className="w-5 h-5 rounded object-cover" />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium flex-1">
                      Logo added
                    </span>
                    <button
                      onClick={() => setLogoUrl(null)}
                      aria-label="Remove logo"
                      className="text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <label className="mt-2 w-full flex items-center justify-center gap-1.5 border border-dashed border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer">
                    <Plus size={13} />
                    Add Logo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={onLogoPick}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Recent generated */}
          {recent.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recent Generated
                </h2>
                <button
                  onClick={clearRecent}
                  className="text-xs text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {recent.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => restoreRecent(item)}
                    className="border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 hover:border-blue-400 cursor-pointer transition-colors text-left"
                  >
                    <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded-md flex items-center justify-center overflow-hidden">
                      {item.thumb ? (
                        <img
                          src={item.thumb}
                          alt={item.label}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <QrCode size={28} className="text-slate-400 dark:text-slate-500" />
                      )}
                    </div>
                    <p className="mt-2 text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {item.label}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500">
                      {timeAgo(item.time)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Live preview */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <p className="text-[10px] font-bold tracking-[0.15em] text-slate-400 dark:text-slate-500 uppercase">
              Live Preview
            </p>
            <div className="mt-3 border border-slate-200 dark:border-slate-700 rounded-xl p-6 flex items-center justify-center">
              {preview ? (
                <img src={preview} alt="QR code preview" className="w-40 h-40 rounded-lg" />
              ) : (
                <div className="w-40 h-40 rounded-lg bg-slate-50 dark:bg-slate-800 flex flex-col items-center justify-center gap-2 text-slate-300 dark:text-slate-600">
                  <QrCode size={56} />
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                    Start typing to generate
                  </span>
                </div>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Quality</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {qualityLabel}
              </span>
            </div>
            <button
              onClick={downloadPng}
              disabled={!value || busy}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={15} />
              {busy ? 'Working...' : 'Download PNG'}
            </button>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                onClick={downloadSvg}
                disabled={!value || busy}
                className="border border-slate-200 dark:border-slate-700 rounded-lg py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save as SVG
              </button>
              <button
                onClick={downloadPdf}
                disabled={!value || busy}
                className="border border-slate-200 dark:border-slate-700 rounded-lg py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save as PDF
              </button>
            </div>
          </div>

          {/* Private processing */}
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 rounded-xl p-4 flex gap-3">
            <span className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center shrink-0">
              <ShieldCheck size={15} className="text-indigo-600 dark:text-indigo-400" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Private Processing
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Your data never leaves your browser. All generation is done locally.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
