import { useEffect, useState } from 'react'
import {
  Link2,
  Type,
  Mail,
  Wifi,
  UploadCloud,
  X,
  QrCode,
  Download,
  ShieldCheck,
} from 'lucide-react'
import { downloadBlob } from '../lib/imageUtils'
import { PageHeader, Card, DarkCard, CardTitle, Segmented, PillButton, InfoCard } from './ui'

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
  const [darkColor, setDarkColor] = useState('#1C1C1E')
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
    'mt-2 w-full rounded-2xl border border-transparent bg-ink-50 dark:bg-ink-800 px-4 py-3 text-sm text-ink dark:text-white placeholder:text-ink-400 focus:outline-none focus:border-ink-300 focus:bg-white dark:focus:bg-ink-700 dark:focus:border-white/20 transition-colors'
  const labelClass = 'block mt-5 first:mt-0 text-xs font-medium text-ink-500 dark:text-ink-300'
  const sectionLabel = 'text-[11px] font-medium tracking-[0.08em] uppercase text-ink-400'
  const darkOutlineBtn =
    'inline-flex items-center justify-center rounded-full px-4 py-3 text-xs font-medium text-white ring-1 ring-inset ring-white/40 hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="QR Generator"
        subtitle="Create QR codes for links, text, email and Wi-Fi — fast, local and private."
      />

      {/* Type tabs */}
      <div className="mt-5 flex flex-wrap gap-2.5">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`inline-flex items-center gap-2 px-[18px] py-2.5 rounded-full text-[13px] font-medium transition-colors ${
              tab === id
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'bg-white text-ink-700 hover:bg-ink-50 dark:bg-ink-800 dark:text-ink-200 dark:hover:bg-ink-700'
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left column */}
        <div className="space-y-5 min-w-0">
          {/* Generator card */}
          <Card className="p-5 sm:p-6">
            <CardTitle actions={<span className="text-[11px] text-ink-400">Updates live</span>}>
              Content &amp; Style
            </CardTitle>

            {/* Inputs per tab */}
            <div className="mt-5">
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
                      <label className={`${labelClass} !mt-5`}>Password</label>
                      <input
                        type="text"
                        value={fields.wifiPass}
                        onChange={(e) => setField('wifiPass', e.target.value)}
                        placeholder="Password"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={`${labelClass} !mt-5`}>Security</label>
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
            </div>

            {/* Colours + logo */}
            <div className="mt-6 pt-6 border-t border-ink-100 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <p className={sectionLabel}>Colors</p>
                <div className="mt-3 space-y-2.5">
                  <ColorField label="Foreground" value={darkColor} onChange={setDarkColor} />
                  <ColorField label="Background" value={lightColor} onChange={setLightColor} />
                </div>
              </div>
              <div className="flex flex-col">
                <p className={sectionLabel}>Logo</p>
                {logoUrl ? (
                  <div className="mt-3 flex-1 min-h-[118px] flex flex-col items-center justify-center gap-2 rounded-3xl border-[1.5px] border-dashed border-ink-300 dark:border-ink-600 px-4 py-4">
                    <img
                      src={logoUrl}
                      alt="Logo"
                      className="w-11 h-11 rounded-xl object-cover bg-ink-50 dark:bg-ink-800"
                    />
                    <span className="text-xs font-medium text-ink dark:text-white">Logo added</span>
                    <button
                      onClick={() => setLogoUrl(null)}
                      aria-label="Remove logo"
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium text-ink-500 hover:text-ink hover:bg-ink-50 dark:text-ink-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
                    >
                      <X size={12} />
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="mt-3 flex-1 min-h-[118px] flex flex-col items-center justify-center text-center rounded-3xl border-[1.5px] border-dashed border-ink-300 hover:border-ink hover:bg-ink-25 dark:border-ink-600 dark:hover:border-white/60 dark:hover:bg-white/[0.04] px-4 py-4 transition-colors cursor-pointer">
                    <span className="w-9 h-9 rounded-full bg-ink dark:bg-white flex items-center justify-center">
                      <UploadCloud size={16} className="text-white dark:text-ink" />
                    </span>
                    <span className="mt-2.5 text-xs font-medium text-ink dark:text-white">
                      Add a logo
                    </span>
                    <span className="mt-0.5 text-[11px] text-ink-400">Any image &middot; optional</span>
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

            {/* Size */}
            <div className="mt-6 pt-6 border-t border-ink-100 dark:border-white/10">
              <p className={sectionLabel}>Size (px)</p>
              <Segmented
                className="mt-3"
                value={size}
                onChange={setSize}
                options={[
                  { value: 256, label: '256 × 256' },
                  { value: 512, label: '512 × 512' },
                  { value: 1024, label: '1024 × 1024' },
                ]}
              />
              <p className="mt-3 text-[11px] text-ink-400">
                Downloads at {size} × {size} px ({qualityLabel}).
                {logoUrl && ' Error correction is raised automatically so the code stays scannable with a logo.'}
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-2xl bg-ink-25 dark:bg-white/[0.04] px-4 py-3 text-[11px] text-ink-500 dark:text-ink-300">
              <span className="w-1.5 h-1.5 rounded-full bg-ink dark:bg-white shrink-0" />
              Preview updates as you type — no button needed.
            </div>
          </Card>

          {/* Recent generated */}
          {recent.length > 0 && (
            <Card className="p-5 sm:p-6">
              <CardTitle
                actions={
                  <button
                    onClick={clearRecent}
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium text-ink ring-1 ring-inset ring-ink-150 hover:bg-ink-25 dark:text-white dark:ring-white/20 dark:hover:bg-white/10 transition-colors"
                  >
                    Clear all
                  </button>
                }
              >
                Recent Generated
              </CardTitle>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {recent.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => restoreRecent(item)}
                    className="rounded-[20px] bg-ink-25 dark:bg-ink-800 p-2.5 ring-1 ring-inset ring-transparent hover:ring-ink-300 dark:hover:ring-white/20 cursor-pointer transition text-left"
                  >
                    <div className="h-16 bg-white rounded-xl flex items-center justify-center overflow-hidden">
                      {item.thumb ? (
                        <img
                          src={item.thumb}
                          alt={item.label}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <QrCode size={28} className="text-ink-300" />
                      )}
                    </div>
                    <p className="mt-2 text-[11px] font-medium text-ink dark:text-white truncate">
                      {item.label}
                    </p>
                    <p className="text-[10px] text-ink-400">{timeAgo(item.time)}</p>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5 lg:sticky lg:top-0">
          {/* Live preview */}
          <DarkCard className="p-6">
            <CardTitle
              dark
              actions={
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-white">
                  {size} × {size}
                </span>
              }
            >
              Preview
            </CardTitle>

            <div className="mt-6 flex justify-center">
              <div className="w-full max-w-[236px] aspect-square rounded-[28px] bg-white p-4 flex items-center justify-center">
                {preview ? (
                  <img src={preview} alt="QR code preview" className="w-full h-full rounded-lg" />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 text-ink-300">
                    <QrCode size={56} />
                    <span className="text-[11px] text-ink-400">Start typing to generate</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 text-center min-w-0">
              {value && (
                <p className="text-sm font-medium text-white truncate">
                  {buildLabel(tab, fields) || 'QR Code'}
                </p>
              )}
              <p className="mt-0.5 text-[11px] text-ink-300">
                PNG &middot; {size} × {size} &middot; {qualityLabel} quality
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2">
              <PillButton
                variant="light"
                onClick={downloadPng}
                disabled={!value || busy}
                className="flex-1 py-3"
              >
                <Download size={15} />
                {busy ? 'Working...' : 'Download PNG'}
              </PillButton>
              <button onClick={downloadSvg} disabled={!value || busy} className={darkOutlineBtn}>
                SVG
              </button>
              <button onClick={downloadPdf} disabled={!value || busy} className={darkOutlineBtn}>
                PDF
              </button>
            </div>
          </DarkCard>

          <InfoCard icon={ShieldCheck} title="Private Processing">
            Your data never leaves your browser. All generation is done locally.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}

/** Swatch + label + hex row wrapping a native colour picker. */
function ColorField({ label, value, onChange }) {
  return (
    <label className="flex items-center gap-3 rounded-2xl bg-ink-50 dark:bg-ink-800 px-3 py-2.5 cursor-pointer">
      <span
        className="relative w-7 h-7 rounded-lg ring-1 ring-inset ring-ink-150 dark:ring-white/15 shrink-0 overflow-hidden"
        style={{ backgroundColor: value }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] text-ink-400">{label}</span>
        <span className="block text-xs font-medium text-ink dark:text-white uppercase">{value}</span>
      </span>
    </label>
  )
}
