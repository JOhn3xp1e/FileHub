import { useEffect, useRef, useState } from 'react'
import { ScanLine, Download, ShieldCheck, AlertCircle } from 'lucide-react'
import { downloadBlob } from '../lib/imageUtils'
import {
  PageHeader,
  Card,
  DarkCard,
  CardTitle,
  Segmented,
  Toggle,
  PillButton,
  InfoCard,
} from './ui'

// Each format carries its own placeholder and a hint about what input it accepts,
// since most 1D symbologies are picky about length and character set.
const formats = [
  { id: 'CODE128', label: 'Code 128', placeholder: 'FileHub-2026', hint: 'Any text or numbers' },
  { id: 'CODE39', label: 'Code 39', placeholder: 'FILEHUB 123', hint: 'A–Z, 0–9, space and - . $ / + %' },
  { id: 'EAN13', label: 'EAN-13', placeholder: '5901234123457', hint: '12 digits (13th is auto check digit)' },
  { id: 'EAN8', label: 'EAN-8', placeholder: '9638507', hint: '7 digits (8th is auto check digit)' },
  { id: 'UPC', label: 'UPC-A', placeholder: '03600029145', hint: '11 digits (12th is auto check digit)' },
  { id: 'ITF14', label: 'ITF-14', placeholder: '1234567890123', hint: '13 digits (14th is auto check digit)' },
  { id: 'MSI', label: 'MSI', placeholder: '1234567', hint: 'Digits only' },
  { id: 'pharmacode', label: 'Pharmacode', placeholder: '1234', hint: 'A number from 3 to 131070' },
  { id: 'codabar', label: 'Codabar', placeholder: 'A40156B', hint: 'Digits and - $ : / . +, often wrapped in A–D' },
]

// JsBarcode renders into a DOM node. Build options once so the canvas (download)
// and SVG (preview / export) stay visually identical.
function barcodeOptions({ format, lineColor, background, showText, width, height }) {
  return {
    format,
    lineColor,
    background,
    displayValue: showText,
    width,
    height,
    margin: 12,
    font: 'monospace',
    fontSize: 18,
    textMargin: 4,
    // Suppress JsBarcode's default throw on invalid input — we handle it ourselves
    valid: () => {},
  }
}

export default function BarcodeGenerator() {
  const [format, setFormat] = useState('CODE128')
  const [value, setValue] = useState('FileHub-2026')
  const [lineColor, setLineColor] = useState('#1C1C1E')
  const [background, setBackground] = useState('#FFFFFF')
  const [showText, setShowText] = useState(true)
  const [width, setWidth] = useState(2)
  const [height, setHeight] = useState(100)
  const [error, setError] = useState(null)
  const previewRef = useRef(null)

  const active = formats.find((f) => f.id === format)
  const trimmed = value.trim()

  // Live preview — re-render the inline SVG whenever any setting changes.
  useEffect(() => {
    const svg = previewRef.current
    if (!svg) return
    if (!trimmed) {
      svg.replaceChildren()
      setError(null)
      return
    }
    let cancelled = false
    import('jsbarcode').then((mod) => {
      if (cancelled) return
      const JsBarcode = mod.default || mod
      let ok = true
      JsBarcode(svg, trimmed, {
        ...barcodeOptions({ format, lineColor, background, showText, width, height }),
        valid: (valid) => {
          ok = valid
        },
      })
      if (ok) {
        setError(null)
      } else {
        svg.replaceChildren()
        setError(`That value isn't valid for ${active.label}. ${active.hint}.`)
      }
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, format, lineColor, background, showText, width, height])

  const renderToCanvas = async () => {
    const mod = await import('jsbarcode')
    const JsBarcode = mod.default || mod
    const canvas = document.createElement('canvas')
    JsBarcode(canvas, trimmed, barcodeOptions({ format, lineColor, background, showText, width, height }))
    return canvas
  }

  const downloadPng = async () => {
    if (!trimmed || error) return
    const canvas = await renderToCanvas()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    downloadBlob(blob, 'barcode.png')
  }

  const downloadSvg = async () => {
    if (!trimmed || error) return
    const mod = await import('jsbarcode')
    const JsBarcode = mod.default || mod
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, trimmed, barcodeOptions({ format, lineColor, background, showText, width, height }))
    const markup = new XMLSerializer().serializeToString(svg)
    downloadBlob(new Blob([markup], { type: 'image/svg+xml' }), 'barcode.svg')
  }

  const canDownload = trimmed && !error


  const inputClass =
    'mt-2 w-full rounded-2xl border border-transparent bg-ink-50 dark:bg-ink-800 px-4 py-3 text-sm text-ink dark:text-white placeholder:text-ink-400 focus:outline-none focus:border-ink-300 focus:bg-white dark:focus:bg-ink-700 dark:focus:border-white/20 transition-colors'
  const labelClass = 'block mt-5 text-xs font-medium text-ink-500 dark:text-ink-300'
  const sectionLabel = 'text-[11px] font-medium tracking-[0.08em] uppercase text-ink-400'
  const darkOutlineBtn =
    'inline-flex items-center justify-center rounded-full px-4 py-3 text-xs font-medium text-white ring-1 ring-inset ring-white/40 hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

  const widthOptions = [
    { value: 1, label: 'Thin' },
    { value: 2, label: 'Medium' },
    { value: 3, label: 'Thick' },
    { value: 4, label: 'Extra thick' },
  ]
  const heightOptions = [60, 100, 150, 200].map((h) => ({ value: h, label: String(h) }))
  const widthLabel = widthOptions.find((o) => o.value === width)?.label

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Barcode Generator"
        subtitle="Create Code 128, EAN, UPC and more — ready for labels and inventory."
      />

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left column */}
        <Card className="p-5 sm:p-6 min-w-0">
          <CardTitle actions={<span className="text-[11px] text-ink-400">Updates live</span>}>
            Barcode Settings
          </CardTitle>

          <p className={`mt-5 ${sectionLabel}`}>Barcode Type</p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Barcode format">
            {formats.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={format === f.id}
                onClick={() => {
                  setFormat(f.id)
                  // Seed a valid sample so the preview never starts in an error state
                  setValue(f.placeholder)
                }}
                className={`px-4 py-2 rounded-full text-[13px] font-medium transition-colors ${
                  format === f.id
                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                    : 'bg-white text-ink-700 ring-1 ring-inset ring-ink-150 hover:bg-ink-25 dark:bg-ink-800 dark:text-ink-200 dark:ring-white/10 dark:hover:bg-ink-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <label className={labelClass}>Value</label>
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={active.placeholder}
            className={inputClass}
          />
          <p className="mt-1.5 text-[11px] text-ink-400">{active.hint}</p>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900 px-3.5 py-2.5">
              <AlertCircle size={14} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-red-600 dark:text-red-400 leading-relaxed">{error}</p>
            </div>
          )}

          {/* Options */}
          <div className="mt-6 pt-6 border-t border-ink-100 dark:border-white/10 grid grid-cols-1 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5">
            <div>
              <p className={sectionLabel}>Bar Width</p>
              <Segmented className="mt-3" value={width} onChange={setWidth} options={widthOptions} />
            </div>
            <div>
              <p className={sectionLabel}>Height (px)</p>
              <Segmented className="mt-3" value={height} onChange={setHeight} options={heightOptions} />
            </div>
          </div>

          <p className={`mt-6 ${sectionLabel}`}>Colors</p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <ColorField label="Bars" value={lineColor} onChange={setLineColor} />
            <ColorField label="Background" value={background} onChange={setBackground} />
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-ink-25 dark:bg-white/[0.04] px-4 py-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink dark:text-white">Show value</p>
              <p className="mt-0.5 text-[11px] text-ink-500 dark:text-ink-300">
                Print the value below the barcode
              </p>
            </div>
            <Toggle
              dark={false}
              checked={showText}
              onChange={setShowText}
              label="Show value below the barcode"
            />
          </div>

          <div className="mt-6 flex items-center gap-2 rounded-2xl bg-ink-25 dark:bg-white/[0.04] px-4 py-3 text-[11px] text-ink-500 dark:text-ink-300">
            <span className="w-1.5 h-1.5 rounded-full bg-ink dark:bg-white shrink-0" />
            EAN, UPC and ITF-14 add the check digit automatically — just type the first digits.
          </div>
        </Card>

        {/* Right column */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle
              dark
              actions={
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-white">
                  {active.label}
                </span>
              }
            >
              Preview
            </CardTitle>

            <div className="mt-6 rounded-3xl bg-white p-4 flex items-center justify-center min-h-[160px] overflow-hidden">
              {/* JsBarcode draws straight into this SVG node */}
              <svg ref={previewRef} className={trimmed && !error ? 'max-w-full h-auto' : 'hidden'} />
              {(!trimmed || error) && (
                <div className="flex flex-col items-center justify-center gap-2 text-ink-300">
                  <ScanLine size={56} />
                  <span className="text-[11px] text-ink-400">
                    {error ? 'Fix the value to preview' : 'Enter a value to generate'}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 text-center">
              <p className="text-sm font-medium text-white">
                {active.label}
                {trimmed && ` · ${trimmed.length} character${trimmed.length === 1 ? '' : 's'}`}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-300">
                {widthLabel} bars &middot; {height} px tall &middot; PNG or SVG
              </p>
            </div>

            <div className="mt-6 flex items-center gap-2">
              <PillButton
                variant="light"
                onClick={downloadPng}
                disabled={!canDownload}
                className="flex-1 py-3"
              >
                <Download size={15} />
                Download PNG
              </PillButton>
              <button onClick={downloadSvg} disabled={!canDownload} className={darkOutlineBtn}>
                SVG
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
