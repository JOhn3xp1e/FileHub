import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import Footer from './components/Footer'
import { Clapperboard, Video } from 'lucide-react'
import ImageConverterPage from './components/ImageConverterPage'
import MediaConverterPage from './components/MediaConverterPage'
import AudioCutter from './components/AudioCutter'
import ImageCompressor from './components/ImageCompressor'
import PdfTools from './components/PdfTools'
import PdfSplit from './components/PdfSplit'
import PdfCompress from './components/PdfCompress'
import WordCounter from './components/WordCounter'
import QrGenerator from './components/QrGenerator'
import BarcodeGenerator from './components/BarcodeGenerator'
import CitationGenerator from './components/CitationGenerator'
import ImageToPdf from './components/ImageToPdf'
import PdfToImage from './components/PdfToImage'
import RemoveBackground from './components/RemoveBackground'
import BibliographyManager from './components/BibliographyManager'
import Dashboard from './components/Dashboard'
import { recordVisit } from './lib/activity'

const jpgToPng = {
  title: 'JPG to PNG Converter',
  description:
    'Convert your images instantly in the browser. High-quality lossless conversion with zero server uploads.',
  dropTitle: 'Drop your JPG here or click to browse',
  dropHint: 'Supports JPG, JPEG, JFIF up to 50MB per file',
  outLabel: 'PNG Size',
  qualityFeature:
    'We preserve every pixel during conversion from JPG to the lossless PNG container.',
  acceptMimes: ['image/jpeg'],
  acceptExts: ['.jpg', '.jpeg', '.jfif'],
  acceptAttr: '.jpg,.jpeg,.jfif,image/jpeg',
  outputMime: 'image/png',
  outputExt: 'png',
  zipName: 'converted-png.zip',
}

const jfifToJpg = {
  title: 'JFIF to JPG Converter',
  description:
    'Turn awkward .jfif files into universally supported JPGs instantly. Same quality, zero uploads.',
  dropTitle: 'Drop your JFIF here or click to browse',
  dropHint: 'Supports JFIF up to 50MB per file',
  outLabel: 'JPG Size',
  qualityFeature:
    'Your image is re-encoded into a standard JPG container with virtually identical quality.',
  acceptMimes: [],
  acceptExts: ['.jfif'],
  acceptAttr: '.jfif',
  outputMime: 'image/jpeg',
  outputExt: 'jpg',
  zipName: 'converted-jpg.zip',
}

const pngToWebp = {
  title: 'PNG to WEBP Converter',
  description:
    'Shrink your PNGs into modern WEBP files instantly. Smaller sizes, same crisp quality, zero uploads.',
  dropTitle: 'Drop your PNG here or click to browse',
  dropHint: 'Supports PNG up to 50MB per file',
  outLabel: 'WEBP Size',
  qualityFeature:
    'Modern WEBP encoding shrinks your PNGs dramatically while keeping crisp visual quality.',
  acceptMimes: ['image/png'],
  acceptExts: ['.png'],
  acceptAttr: '.png,image/png',
  outputMime: 'image/webp',
  outputExt: 'webp',
  zipName: 'converted-webp.zip',
}

const webpToPng = {
  title: 'WEBP to PNG Converter',
  description:
    'Convert modern WEBP images into universally supported PNGs instantly. Lossless quality, zero uploads.',
  dropTitle: 'Drop your WEBP here or click to browse',
  dropHint: 'Supports WEBP up to 50MB per file',
  outLabel: 'PNG Size',
  qualityFeature:
    'Every pixel is preserved when decoding your WEBP into the lossless PNG container.',
  acceptMimes: ['image/webp'],
  acceptExts: ['.webp'],
  acceptAttr: '.webp,image/webp',
  outputMime: 'image/png',
  outputExt: 'png',
  zipName: 'converted-png.zip',
}

const webpToJpg = {
  title: 'WEBP to JPG Converter',
  description:
    'Turn WEBP images into JPGs that open anywhere — old software, email, office docs. Zero uploads.',
  dropTitle: 'Drop your WEBP here or click to browse',
  dropHint: 'Supports WEBP up to 50MB per file',
  outLabel: 'JPG Size',
  qualityFeature:
    'Your WEBP is re-encoded as a high-quality JPG with virtually identical visual quality.',
  acceptMimes: ['image/webp'],
  acceptExts: ['.webp'],
  acceptAttr: '.webp,image/webp',
  outputMime: 'image/jpeg',
  outputExt: 'jpg',
  zipName: 'converted-jpg.zip',
}

const pngToJpg = {
  title: 'PNG to JPG Converter',
  description:
    'Shrink heavy PNGs into lightweight JPGs instantly. Transparent areas are flattened onto white. Zero uploads.',
  dropTitle: 'Drop your PNG here or click to browse',
  dropHint: 'Supports PNG up to 50MB per file',
  outLabel: 'JPG Size',
  qualityFeature:
    'High-quality JPG encoding keeps your image crisp while cutting the file size dramatically.',
  acceptMimes: ['image/png'],
  acceptExts: ['.png'],
  acceptAttr: '.png,image/png',
  outputMime: 'image/jpeg',
  outputExt: 'jpg',
  zipName: 'converted-jpg.zip',
}

const heicToJpg = {
  title: 'HEIC to JPG Converter',
  description:
    'Convert iPhone HEIC photos into JPGs that open everywhere. Processed entirely in your browser — photos never leave your device.',
  dropTitle: 'Drop your HEIC here or click to browse',
  dropHint: 'Supports HEIC, HEIF up to 50MB per file',
  outLabel: 'JPG Size',
  qualityFeature:
    'Your HEIC photo is decoded at full resolution and re-encoded as a high-quality JPG.',
  acceptMimes: ['image/heic', 'image/heif'],
  acceptExts: ['.heic', '.heif'],
  acceptAttr: '.heic,.heif,image/heic,image/heif',
  outputMime: 'image/jpeg',
  outputExt: 'jpg',
  zipName: 'converted-jpg.zip',
}

const mp4ToMp3 = {
  title: 'MP4 to MP3 Converter',
  description:
    'Extract high-quality MP3 audio from your videos — powered by FFmpeg running entirely in your browser. No uploads, no limits.',
  dropTitle: 'Drop your video here or click to browse',
  dropHint: 'Supports MP4, MOV, M4V, WEBM up to 200MB per file',
  outLabel: 'MP3 Size',
  qualityFeature:
    'Audio is extracted and encoded at 192 kbps MP3 — transparent quality for music and speech alike.',
  acceptMimes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'],
  acceptExts: ['.mp4', '.mov', '.m4v', '.webm'],
  acceptAttr: '.mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/webm',
  outputMime: 'audio/mpeg',
  outputExt: 'mp3',
  // -vn drops the video stream, leaving just the audio
  ffmpegArgs: (inName, outName) => ['-i', inName, '-vn', '-b:a', '192k', outName],
  zipName: 'converted-mp3.zip',
}

const wavToMp3 = {
  title: 'WAV to MP3 Converter',
  description:
    'Compress bulky WAV recordings into lightweight MP3s — powered by FFmpeg running entirely in your browser.',
  dropTitle: 'Drop your WAV here or click to browse',
  dropHint: 'Supports WAV up to 200MB per file',
  outLabel: 'MP3 Size',
  qualityFeature:
    'Encoded at 192 kbps MP3 — a fraction of the size of WAV with no audible quality loss.',
  acceptMimes: ['audio/wav', 'audio/x-wav', 'audio/wave'],
  acceptExts: ['.wav'],
  acceptAttr: '.wav,audio/wav,audio/x-wav',
  outputMime: 'audio/mpeg',
  outputExt: 'mp3',
  ffmpegArgs: (inName, outName) => ['-i', inName, '-b:a', '192k', outName],
  zipName: 'converted-mp3.zip',
}

// Every tool gets its own route, page title and meta description — each one
// is a standalone landing page for search engines.
const mp4ToGif = {
  title: 'MP4 to GIF Converter',
  description:
    'Turn video clips into smooth, shareable GIFs — powered by FFmpeg running entirely in your browser. No uploads, no watermarks.',
  dropTitle: 'Drop your video here or click to browse',
  dropHint: 'Supports MP4, MOV, M4V, WEBM up to 200MB per file',
  outLabel: 'GIF Size',
  qualityFeature:
    'A two-pass palette pipeline produces sharp 256-color GIFs at 12 fps — far cleaner than naive converters.',
  acceptMimes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'],
  acceptExts: ['.mp4', '.mov', '.m4v', '.webm'],
  acceptAttr: '.mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/webm',
  outputMime: 'image/gif',
  outputExt: 'gif',
  // two-pass palette: generate an optimal 256-color palette, then map with it
  ffmpegArgs: (inName, outName) => [
    '-i',
    inName,
    '-filter_complex',
    'fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
    outName,
  ],
  zipName: 'converted-gif.zip',
  tileIcon: Clapperboard,
  notice: 'Tip: GIFs grow large quickly — clips under ~15 seconds work best.',
}

const videoCompress = {
  title: 'Video Compressor',
  description:
    'Shrink videos for Discord, email and messaging — powered by FFmpeg running entirely in your browser. No uploads, no quality dial guesswork.',
  dropTitle: 'Drop your video here or click to browse',
  dropHint: 'Supports MP4, MOV, M4V, WEBM up to 200MB per file',
  outLabel: 'New Size',
  qualityFeature:
    'H.264 encoding at CRF 28 with capped 1280px width — the sweet spot of small files and watchable quality.',
  acceptMimes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'],
  acceptExts: ['.mp4', '.mov', '.m4v', '.webm'],
  acceptAttr: '.mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/webm',
  outputMime: 'video/mp4',
  outputExt: 'mp4',
  // CRF 28 + downscale to max 1280px wide; -2 keeps height divisible by 2 for H.264
  ffmpegArgs: (inName, outName) => [
    '-i',
    inName,
    '-c:v',
    'libx264',
    '-crf',
    '28',
    '-preset',
    'ultrafast',
    '-vf',
    'scale=min(1280\\,iw):-2',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outName,
  ],
  zipName: 'compressed-video.zip',
  tileIcon: Video,
  notice: 'Video encoding is heavy work — expect roughly real-time speed on a typical laptop.',
}

const movToMp4 = {
  title: 'MOV to MP4 Converter',
  description:
    'Convert iPhone and QuickTime MOV videos into universally playable MP4s — powered by FFmpeg running entirely in your browser. No uploads, no watermarks.',
  dropTitle: 'Drop your MOV here or click to browse',
  dropHint: 'Supports MOV, QuickTime up to 200MB per file',
  outLabel: 'MP4 Size',
  qualityFeature:
    'Re-encoded with H.264 video and AAC audio — the pairing that plays on virtually every device, editor and app.',
  acceptMimes: ['video/quicktime'],
  acceptExts: ['.mov', '.qt'],
  acceptAttr: '.mov,.qt,video/quicktime',
  outputMime: 'video/mp4',
  outputExt: 'mp4',
  ffmpegArgs: (inName, outName) => [
    '-i', inName,
    '-c:v', 'libx264', '-crf', '23', '-preset', 'veryfast',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    outName,
  ],
  zipName: 'converted-mp4.zip',
  tileIcon: Video,
  notice: 'Re-encoding to H.264 runs at roughly real-time speed on a typical laptop.',
}

const webmToMp4 = {
  title: 'WEBM to MP4 Converter',
  description:
    'Turn WEBM videos into MP4s that open in any player, editor or social app — powered by FFmpeg running entirely in your browser. No uploads.',
  dropTitle: 'Drop your WEBM here or click to browse',
  dropHint: 'Supports WEBM up to 200MB per file',
  outLabel: 'MP4 Size',
  qualityFeature:
    'WEBM video and audio are transcoded to H.264 + AAC, the format supported by virtually every device and editor.',
  acceptMimes: ['video/webm'],
  acceptExts: ['.webm'],
  acceptAttr: '.webm,video/webm',
  outputMime: 'video/mp4',
  outputExt: 'mp4',
  ffmpegArgs: (inName, outName) => [
    '-i', inName,
    '-c:v', 'libx264', '-crf', '23', '-preset', 'veryfast',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    outName,
  ],
  zipName: 'converted-mp4.zip',
  tileIcon: Video,
  notice: 'Re-encoding runs at roughly real-time speed on a typical laptop.',
}

const tools = [
  { id: 'jpg-to-png', ...metaOf(jpgToPng), element: <ImageConverterPage {...jpgToPng} /> },
  { id: 'jfif-to-jpg', ...metaOf(jfifToJpg), element: <ImageConverterPage {...jfifToJpg} /> },
  { id: 'png-to-webp', ...metaOf(pngToWebp), element: <ImageConverterPage {...pngToWebp} /> },
  { id: 'webp-to-png', ...metaOf(webpToPng), element: <ImageConverterPage {...webpToPng} /> },
  { id: 'webp-to-jpg', ...metaOf(webpToJpg), element: <ImageConverterPage {...webpToJpg} /> },
  { id: 'png-to-jpg', ...metaOf(pngToJpg), element: <ImageConverterPage {...pngToJpg} /> },
  { id: 'heic-to-jpg', ...metaOf(heicToJpg), element: <ImageConverterPage {...heicToJpg} /> },
  { id: 'mp4-to-mp3', ...metaOf(mp4ToMp3), element: <MediaConverterPage {...mp4ToMp3} /> },
  { id: 'wav-to-mp3', ...metaOf(wavToMp3), element: <MediaConverterPage {...wavToMp3} /> },
  { id: 'mp4-to-gif', ...metaOf(mp4ToGif), element: <MediaConverterPage {...mp4ToGif} /> },
  {
    id: 'video-compress',
    title: 'Video Compressor — Compress MP4 Online',
    description: videoCompress.description,
    element: <MediaConverterPage {...videoCompress} />,
  },
  {
    id: 'mov-to-mp4',
    title: 'MOV to MP4 Converter — Convert MOV Online',
    description: movToMp4.description,
    element: <MediaConverterPage {...movToMp4} />,
  },
  {
    id: 'webm-to-mp4',
    title: 'WEBM to MP4 Converter — Convert WEBM Online',
    description: webmToMp4.description,
    element: <MediaConverterPage {...webmToMp4} />,
  },
  {
    id: 'audio-cutter',
    title: 'Audio Cutter — Trim MP3 & Audio Online',
    description:
      'Cut songs, voice notes and recordings to make ringtones and clips. Lossless trimming in your browser — free, no uploads.',
    element: <AudioCutter />,
  },
  {
    id: 'remove-background',
    title: 'Background Remover — Remove Image Background Online Free',
    description:
      'Remove the background from any photo automatically and download a transparent PNG. AI runs in your browser — free, no sign-up, and your image never leaves your device.',
    element: <RemoveBackground />,
  },
  {
    id: 'image-compressor',
    title: 'Image Compressor — Reduce Image File Size Online',
    description:
      'Compress JPG, PNG and WEBP images right in your browser. Free, fast and private — your photos never leave your device.',
    element: <ImageCompressor />,
  },
  {
    id: 'pdf-merge',
    title: 'Merge PDF Files Online',
    description:
      'Combine multiple PDFs into one document right in your browser. Free, fast and private — your files never leave your device.',
    element: <PdfTools />,
  },
  {
    id: 'pdf-split',
    title: 'Split PDF Online',
    description:
      'Extract pages or split a PDF into separate files right in your browser. Free, fast and private — no uploads.',
    element: <PdfSplit />,
  },
  {
    id: 'pdf-compress',
    title: 'Compress PDF Online — Reduce PDF File Size',
    description:
      'Shrink PDF files for email and uploads right in your browser. Choose lossless or strong compression. Free and private — no uploads.',
    element: <PdfCompress />,
  },
  {
    id: 'jpg-to-pdf',
    title: 'JPG to PDF Converter — Images to PDF Online',
    description:
      'Combine JPG, PNG and WEBP images into a single PDF right in your browser. Reorder pages, fit or A4 — free, fast and private with no uploads.',
    element: <ImageToPdf />,
  },
  {
    id: 'png-to-pdf',
    title: 'PNG to PDF Converter — Images to PDF Online',
    description:
      'Combine PNG, JPG and WEBP images into a single PDF right in your browser. Reorder pages, fit or A4 — free, fast and private with no uploads.',
    element: (
      <ImageToPdf
        heading="PNG to PDF Converter"
        intro="Combine PNG, JPG and WEBP images into a single PDF. Drag to reorder pages."
      />
    ),
  },
  {
    id: 'pdf-to-jpg',
    title: 'PDF to JPG Converter — Convert PDF Pages to Images',
    description:
      'Turn every page of a PDF into a high-quality JPG image right in your browser. Free, fast and private — your files never leave your device.',
    element: <PdfToImage />,
  },
  {
    id: 'pdf-to-png',
    title: 'PDF to PNG Converter — Convert PDF Pages to Images',
    description:
      'Turn every page of a PDF into a crisp, lossless PNG image right in your browser. Free, fast and private — your files never leave your device.',
    element: <PdfToImage format="png" />,
  },
  {
    id: 'word-counter',
    title: 'Word Counter — Count Words & Characters Online',
    description:
      'Count words, characters, sentences and reading time instantly. Free online word counter that runs entirely in your browser.',
    element: <WordCounter />,
  },
  {
    id: 'apa-citation-generator',
    title: 'APA Citation Generator (7th Edition)',
    description:
      'Generate accurate APA 7 citations for books, websites and journal articles. Free, instant, no sign-up — build and copy your full reference list.',
    element: <CitationGenerator key="apa" style="apa" styleLabel="APA" />,
  },
  {
    id: 'mla-citation-generator',
    title: 'MLA Citation Generator (9th Edition)',
    description:
      'Generate accurate MLA 9 citations for books, websites and journal articles. Free, instant, no sign-up — build and copy your works cited list.',
    element: <CitationGenerator key="mla" style="mla" styleLabel="MLA" />,
  },
  {
    id: 'chicago-citation-generator',
    title: 'Chicago Style Citation Generator',
    description:
      'Generate Chicago style bibliography citations for books, websites and journal articles. Free, instant and private — no sign-up needed.',
    element: <CitationGenerator key="chicago" style="chicago" styleLabel="Chicago" />,
  },
  {
    id: 'harvard-citation-generator',
    title: 'Harvard Referencing Generator',
    description:
      'Generate Harvard style references for books, websites and journal articles. Free, instant, no sign-up — build and copy your reference list.',
    element: <CitationGenerator key="harvard" style="harvard" styleLabel="Harvard" />,
  },
  {
    id: 'bibliography-manager',
    title: 'Bibliography Manager — Organize & Export Your References',
    description:
      'Reorder your saved APA, MLA, Chicago and Harvard citations and export a finished reference page as PDF or Word — free, private, and entirely in your browser.',
    element: <BibliographyManager />,
  },
  {
    id: 'qr-generator',
    title: 'QR Code Generator',
    description:
      'Create QR codes for links, text and more — instantly and privately in your browser. Free PNG download.',
    element: <QrGenerator />,
  },
  {
    id: 'barcode-generator',
    title: 'Barcode Generator — Create Code 128, EAN & UPC Barcodes',
    description:
      'Generate scannable barcodes — Code 128, Code 39, EAN-13, UPC-A, ITF-14 and more — for products, inventory and labels. Free PNG and SVG download, entirely in your browser.',
    element: <BarcodeGenerator />,
  },
]

function metaOf(config) {
  return { title: config.title, description: config.description }
}

// Per-route title, description and canonical URL (SITE_URL lives in
// vite.config.js), so every tool is its own landing page for search engines.
function setPageMeta(title, description, path) {
  document.title = title
  document.querySelector('meta[name="description"]')?.setAttribute('content', description)
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${__SITE_URL__}${path}`)
}

function ToolPage({ tool }) {
  useEffect(() => {
    setPageMeta(`${tool.title} | FileHub`, tool.description, `/${tool.id}`)
    recordVisit(tool.id)
  }, [tool])
  return tool.element
}

function DashboardPage() {
  useEffect(() => {
    setPageMeta(
      'FileHub — Free File Converter, PDF & Student Tools',
      'Convert, compress and organize images, PDFs, video and audio right in your browser. Free, no uploads, no sign-up.',
      '/'
    )
  }, [])
  return <Dashboard />
}

function App() {
  const { pathname } = useLocation()
  const mainRef = useRef(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Page entrance animation: .route-enter is on for ~1s after each navigation
  // (see index.css). Set before paint so the new page never flashes in first.
  const [entering, setEntering] = useState(true)
  useLayoutEffect(() => {
    setEntering(true)
    const t = setTimeout(() => setEntering(false), 1100)
    return () => clearTimeout(t)
  }, [pathname])

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
    setSidebarOpen(false)
  }, [pathname])

  return (
    // Outer gradient (from body) → frosted glass container on desktop → white
    // sidebar card + main column. On phones the glass frame is dropped and the
    // sidebar becomes a drawer.
    <div className="h-[100dvh] flex lg:p-6">
      <div className="flex-1 flex min-h-0 min-w-0 lg:gap-8 lg:p-6 lg:rounded-5xl lg:bg-white/40 lg:dark:bg-white/[0.04] lg:backdrop-blur-2xl lg:border lg:border-white/80 lg:dark:border-white/10 lg:shadow-glass">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <Header onMenuClick={() => setSidebarOpen(true)} />
          {/* Negative margin + padding gives card shadows room inside the scroller */}
          <main ref={mainRef} className="flex-1 overflow-y-auto lg:-mx-5 lg:px-5">
            <div className={entering ? 'route-enter' : undefined}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              {tools.map((tool) => (
                // key forces a remount when switching between routes that share
                // a component type, so one tool's files never leak into another
                <Route
                  key={tool.id}
                  path={`/${tool.id}`}
                  element={<ToolPage key={tool.id} tool={tool} />}
                />
              ))}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </div>
            <Footer />
          </main>
        </div>
      </div>
    </div>
  )
}

export default App
