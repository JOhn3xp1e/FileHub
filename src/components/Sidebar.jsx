import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Files,
  Image,
  Clapperboard,
  Music2,
  Minimize2,
  Layers,
  Scissors,
  FileDown,
  FileImage,
  Type,
  QrCode,
  ScanLine,
  GraduationCap,
  BookMarked,
  Headphones,
  X,
} from 'lucide-react'
import { IMAGE_CONVERTERS } from './ImageConverterPage'
import { MEDIA_CONVERTERS } from './MediaConverterPage'

const groups = [
  {
    label: 'Image Tools',
    items: [
      {
        id: 'jpg-to-png',
        label: 'Image Converter',
        icon: Image,
        // one sidebar entry covers every conversion direction
        match: IMAGE_CONVERTERS.map((c) => c.id),
      },
      { id: 'image-compressor', label: 'Image Compressor', icon: Minimize2 },
    ],
  },
  {
    label: 'Media Tools',
    items: [
      {
        id: 'mp4-to-mp3',
        label: 'Media Converter',
        icon: Clapperboard,
        // one sidebar entry covers every media conversion route
        match: MEDIA_CONVERTERS.map((c) => c.id),
      },
      { id: 'audio-cutter', label: 'Audio Cutter', icon: Music2 },
    ],
  },
  {
    label: 'PDF Tools',
    items: [
      { id: 'pdf-merge', label: 'PDF Merge', icon: Layers },
      { id: 'pdf-split', label: 'PDF Split', icon: Scissors },
      { id: 'pdf-compress', label: 'PDF Compress', icon: FileDown },
      // one entry each covers both the JPG and PNG variants
      { id: 'jpg-to-pdf', label: 'Image to PDF', icon: FileImage, match: ['jpg-to-pdf', 'png-to-pdf'] },
      { id: 'pdf-to-jpg', label: 'PDF to Image', icon: Image, match: ['pdf-to-jpg', 'pdf-to-png'] },
    ],
  },
  {
    label: 'Student Tools',
    items: [
      {
        id: 'apa-citation-generator',
        label: 'Citation Generator',
        icon: GraduationCap,
        // one sidebar entry covers all four style routes
        match: ['citation-generator'],
      },
      { id: 'bibliography-manager', label: 'Bibliography Manager', icon: BookMarked },
    ],
  },
  {
    label: 'Utilities',
    items: [
      { id: 'word-counter', label: 'Word Counter', icon: Type },
      { id: 'qr-generator', label: 'QR Generator', icon: QrCode },
      { id: 'barcode-generator', label: 'Barcode Generator', icon: ScanLine },
    ],
  },
]

function SidebarContent({ onNavigate }) {
  const { pathname } = useLocation()
  return (
    <>
      {/* Brand */}
      <div className="px-6 pt-6 pb-1 flex items-center gap-2.5">
        <div className="w-[34px] h-[34px] bg-ink dark:bg-white rounded-[10px] flex items-center justify-center">
          <Files size={18} className="text-white dark:text-ink" />
        </div>
        <p className="text-ink dark:text-white font-bold text-[21px] tracking-[-0.03em]">
          FileHub
        </p>
      </div>

      {/* Navigation */}
      {groups.map(({ label, items }) => (
        <div key={label}>
          <p className="px-6 mt-5 mb-1.5 text-[11px] font-semibold tracking-[0.06em] text-ink-400 uppercase">
            {label}
          </p>
          <nav className="px-4 space-y-1">
            {items.map(({ id, label: itemLabel, icon: Icon, match }) => (
              <NavLink
                key={id}
                to={`/${id}`}
                onClick={onNavigate}
                className={({ isActive }) => {
                  const active = match ? match.some((m) => pathname.includes(m)) : isActive
                  return `w-full flex items-center gap-3 px-3.5 py-2 rounded-[14px] text-sm font-medium transition-colors ${
                    active
                      ? 'bg-ink text-white dark:bg-white dark:text-ink'
                      : 'text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white'
                  }`
                }}
              >
                <Icon size={18} />
                {itemLabel}
              </NavLink>
            ))}
          </nav>
        </div>
      ))}

      <div className="flex-1 min-h-6" />

      {/* Bottom */}
      <div className="px-4 pb-5 pt-2">
        <a
          href="mailto:johnexpie14@gmail.com"
          className="flex items-center gap-3 px-3.5 py-2 rounded-[14px] text-sm font-medium text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
        >
          <Headphones size={18} />
          Support
        </a>
      </div>
    </>
  )
}

export default function Sidebar({ open, onClose }) {
  // Close the mobile drawer with the Escape key
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white dark:bg-ink rounded-[30px] shadow-card dark:ring-1 dark:ring-white/5 overflow-y-auto">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`}
        aria-hidden={!open}
      >
        <div
          onClick={onClose}
          className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${
            open ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <aside
          className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-ink rounded-r-[30px] overflow-y-auto shadow-2xl transition-transform duration-300 ease-out ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <button
            aria-label="Close menu"
            onClick={onClose}
            className="absolute top-6 right-4 w-9 h-9 rounded-full flex items-center justify-center text-ink-400 hover:text-ink dark:hover:text-white hover:bg-ink-50 dark:hover:bg-white/10 transition-colors"
          >
            <X size={16} />
          </button>
          <SidebarContent onNavigate={onClose} />
        </aside>
      </div>
    </>
  )
}
