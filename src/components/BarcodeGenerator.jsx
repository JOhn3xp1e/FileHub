import { useEffect, useRef, useState } from 'react'
import { ScanLine, Download, ShieldCheck, AlertCircle } from 'lucide-react'
import { downloadBlob } from '../lib/imageUtils'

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
  const [lineColor, setLineColor] = useState('#0F172A')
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
    'mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500'
  const labelClass = 'block mt-5 text-xs font-semibold text-slate-700 dark:text-slate-300'

  return (
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Barcode Generator
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Create scannable barcodes for products, inventory and labels. Fast, local, and private.
      </p>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Barcode Format
            </label>
            <select
              value={format}
              onChange={(e) => {
                const next = formats.find((f) => f.id === e.target.value)
                setFormat(next.id)
                // Seed a valid sample so the preview never starts in an error state
                setValue(next.placeholder)
              }}
              className={inputClass}
            >
              {formats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>

            <label className={labelClass}>Value</label>
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={active.placeholder}
              className={inputClass}
            />
            <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">{active.hint}</p>

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900 px-3 py-2">
                <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-red-600 dark:text-red-400 leading-relaxed">{error}</p>
              </div>
            )}

            {/* Options */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Colors</p>
                <div className="mt-2 flex items-center gap-2">
                  <label className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={lineColor}
                      onChange={(e) => setLineColor(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium uppercase">
                      {lineColor}
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={background}
                      onChange={(e) => setBackground(e.target.value)}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium uppercase">
                      {background}
                    </span>
                  </label>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Bar Width</p>
                <select
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="mt-2 w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value={1}>Thin</option>
                  <option value={2}>Medium</option>
                  <option value={3}>Thick</option>
                  <option value={4}>Extra thick</option>
                </select>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Height (px)</p>
                <select
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="mt-2 w-full border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value={60}>60</option>
                  <option value={100}>100</option>
                  <option value={150}>150</option>
                  <option value={200}>200</option>
                </select>
              </div>
            </div>

            <label className="mt-5 flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showText}
                onChange={(e) => setShowText(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/40"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Show value below the barcode
              </span>
            </label>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <p className="text-[10px] font-bold tracking-[0.15em] text-slate-400 dark:text-slate-500 uppercase">
              Live Preview
            </p>
            <div className="mt-3 border border-slate-200 dark:border-slate-700 rounded-xl p-6 flex items-center justify-center min-h-[160px] bg-white">
              {/* JsBarcode draws straight into this SVG node */}
              <svg ref={previewRef} className={trimmed && !error ? 'max-w-full h-auto' : 'hidden'} />
              {(!trimmed || error) && (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-300">
                  <ScanLine size={56} />
                  <span className="text-[10px] text-slate-400">
                    {error ? 'Fix the value to preview' : 'Enter a value to generate'}
                  </span>
                </div>
              )}
            </div>
            <button
              onClick={downloadPng}
              disabled={!canDownload}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download size={15} />
              Download PNG
            </button>
            <button
              onClick={downloadSvg}
              disabled={!canDownload}
              className="mt-3 w-full border border-slate-200 dark:border-slate-700 rounded-lg py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Save as SVG
            </button>
          </div>

          {/* Private processing */}
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 rounded-xl p-4 flex gap-3">
            <span className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center shrink-0">
              <ShieldCheck size={15} className="text-indigo-600 dark:text-indigo-400" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Private Processing</p>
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
