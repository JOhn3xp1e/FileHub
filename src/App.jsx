import { useEffect, useRef, useState } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import Footer from './components/Footer'
import ImageConverterPage from './components/ImageConverterPage'
import MediaConverterPage from './components/MediaConverterPage'
import ImageCompressor from './components/ImageCompressor'
import PdfTools from './components/PdfTools'
import PdfSplit from './components/PdfSplit'
import PdfCompress from './components/PdfCompress'
import WordCounter from './components/WordCounter'
import QrGenerator from './components/QrGenerator'
import CitationGenerator from './components/CitationGenerator'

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
    id: 'qr-generator',
    title: 'QR Code Generator',
    description:
      'Create QR codes for links, text and more — instantly and privately in your browser. Free PNG download.',
    element: <QrGenerator />,
  },
]

function metaOf(config) {
  return { title: config.title, description: config.description }
}

function ToolPage({ tool }) {
  useEffect(() => {
    document.title = `${tool.title} | FileHub`
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', tool.description)
  }, [tool])
  return tool.element
}

function App() {
  const { pathname } = useLocation()
  const mainRef = useRef(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
    setSidebarOpen(false)
  }, [pathname])

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-[#0B1120]">
      <Header onMenuClick={() => setSidebarOpen(true)} />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Navigate to="/pdf-merge" replace />} />
            {tools.map((tool) => (
              <Route key={tool.id} path={`/${tool.id}`} element={<ToolPage tool={tool} />} />
            ))}
            <Route path="*" element={<Navigate to="/pdf-merge" replace />} />
          </Routes>
        </main>
      </div>
      <Footer />
    </div>
  )
}

export default App
