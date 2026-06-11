import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Files,
  Image,
  FileImage,
  ImagePlus,
  ArrowRightLeft,
  FileOutput,
  Smartphone,
  Film,
  Music,
  Repeat,
  Minimize2,
  Layers,
  Scissors,
  FileDown,
  Type,
  QrCode,
  GraduationCap,
  Headphones,
  X,
} from 'lucide-react'

const groups = [
  {
    label: 'Image Tools',
    items: [
      { id: 'jpg-to-png', label: 'JPG to PNG', icon: Image },
      { id: 'png-to-jpg', label: 'PNG to JPG', icon: FileOutput },
      { id: 'jfif-to-jpg', label: 'JFIF to JPG', icon: Repeat },
      { id: 'png-to-webp', label: 'PNG to WEBP', icon: FileImage },
      { id: 'webp-to-png', label: 'WEBP to PNG', icon: ImagePlus },
      { id: 'webp-to-jpg', label: 'WEBP to JPG', icon: ArrowRightLeft },
      { id: 'heic-to-jpg', label: 'HEIC to JPG', icon: Smartphone },
      { id: 'image-compressor', label: 'Image Compressor', icon: Minimize2 },
    ],
  },
  {
    label: 'Media Tools',
    items: [
      { id: 'mp4-to-mp3', label: 'MP4 to MP3', icon: Film },
      { id: 'wav-to-mp3', label: 'WAV to MP3', icon: Music },
    ],
  },
  {
    label: 'PDF Tools',
    items: [
      { id: 'pdf-merge', label: 'PDF Merge', icon: Layers },
      { id: 'pdf-split', label: 'PDF Split', icon: Scissors },
      { id: 'pdf-compress', label: 'PDF Compress', icon: FileDown },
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
        match: 'citation-generator',
      },
    ],
  },
  {
    label: 'Utilities',
    items: [
      { id: 'word-counter', label: 'Word Counter', icon: Type },
      { id: 'qr-generator', label: 'QR Generator', icon: QrCode },
    ],
  },
]

function SidebarContent({ onNavigate }) {
  const { pathname } = useLocation()
  return (
    <>
      {/* Brand */}
      <div className="px-4 pt-5 pb-2 flex items-center gap-3">
        <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
          <Files size={20} className="text-white" />
        </div>
        <div>
          <p className="text-slate-900 dark:text-white font-bold text-sm leading-tight">
            FileHub
          </p>
          <p className="text-slate-400 dark:text-slate-500 text-[10px] tracking-wide uppercase">
            Local Processing
          </p>
        </div>
      </div>

      {/* Navigation */}
      {groups.map(({ label, items }) => (
        <div key={label}>
          <p className="px-6 mt-5 mb-1.5 text-[10px] font-bold tracking-[0.15em] text-slate-400 dark:text-slate-500 uppercase">
            {label}
          </p>
          <nav className="px-3 space-y-1">
            {items.map(({ id, label: itemLabel, icon: Icon, match }) => (
              <NavLink
                key={id}
                to={`/${id}`}
                onClick={onNavigate}
                className={({ isActive }) => {
                  const active = match ? pathname.includes(match) : isActive
                  return `w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                    active
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`
                }}
              >
                <Icon size={16} />
                {itemLabel}
              </NavLink>
            ))}
          </nav>
        </div>
      ))}

      <div className="flex-1 min-h-6" />

      {/* Bottom */}
      <div className="px-4 pb-5">
        <a
          href="mailto:johnexpie14@gmail.com"
          className="flex items-center gap-2.5 px-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <Headphones size={15} />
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
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 overflow-y-auto">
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
          className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 overflow-y-auto shadow-2xl transition-transform duration-300 ease-out ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <button
            aria-label="Close menu"
            onClick={onClose}
            className="absolute top-4 right-3 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={16} />
          </button>
          <SidebarContent onNavigate={onClose} />
        </aside>
      </div>
    </>
  )
}
