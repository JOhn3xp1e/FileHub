// Single source of truth for how tools are grouped and labelled. Used by the
// sidebar (navigation) and the Dashboard (tool grid, activity labels).
import {
  Image,
  Clapperboard,
  Music2,
  Minimize2,
  Layers,
  Scissors,
  FileDown,
  FileImage,
  FileText,
  Type,
  QrCode,
  ScanLine,
  GraduationCap,
  BookMarked,
  Wrench,
  Eraser,
} from 'lucide-react'
import { IMAGE_CONVERTERS } from './ImageConverterPage'
import { MEDIA_CONVERTERS } from './MediaConverterPage'

export const TOOL_GROUPS = [
  {
    id: 'image',
    label: 'Image Tools',
    icon: Image,
    items: [
      {
        id: 'jpg-to-png',
        label: 'Image Converter',
        icon: Image,
        description: 'JPG, PNG, WEBP, HEIC and JFIF',
        // one entry covers every conversion direction
        match: IMAGE_CONVERTERS.map((c) => c.id),
      },
      {
        id: 'image-compressor',
        label: 'Image Compressor',
        icon: Minimize2,
        description: 'Shrink photos, keep them sharp',
      },
    ],
  },
  {
    id: 'media',
    label: 'Media Tools',
    icon: Clapperboard,
    items: [
      {
        id: 'mp4-to-mp3',
        label: 'Media Converter',
        icon: Clapperboard,
        description: 'MP4, MOV, WEBM, GIF and MP3',
        match: MEDIA_CONVERTERS.map((c) => c.id),
      },
      { id: 'audio-cutter', label: 'Audio Cutter', icon: Music2, description: 'Trim audio to the second' },
    ],
  },
  {
    id: 'pdf',
    label: 'PDF Tools',
    icon: FileText,
    items: [
      { id: 'pdf-merge', label: 'PDF Merge', icon: Layers, description: 'Combine PDFs into one' },
      { id: 'pdf-split', label: 'PDF Split', icon: Scissors, description: 'Extract or split pages' },
      { id: 'pdf-compress', label: 'PDF Compress', icon: FileDown, description: 'Make PDFs smaller' },
      {
        id: 'jpg-to-pdf',
        label: 'Image to PDF',
        icon: FileImage,
        description: 'Photos and scans to PDF',
        match: ['jpg-to-pdf', 'png-to-pdf'],
      },
      {
        id: 'pdf-to-jpg',
        label: 'PDF to Image',
        icon: Image,
        description: 'Every page as JPG or PNG',
        match: ['pdf-to-jpg', 'pdf-to-png'],
      },
    ],
  },
  {
    id: 'student',
    label: 'Student Tools',
    icon: GraduationCap,
    items: [
      {
        id: 'apa-citation-generator',
        label: 'Citation Generator',
        icon: GraduationCap,
        description: 'APA, MLA, Chicago, Harvard',
        // covers all four style routes
        match: ['citation-generator'],
      },
      {
        id: 'bibliography-manager',
        label: 'Bibliography Manager',
        icon: BookMarked,
        description: 'Export a reference page',
      },
    ],
  },
  {
    id: 'utilities',
    label: 'Utilities',
    icon: Wrench,
    items: [
      { id: 'word-counter', label: 'Word Counter', icon: Type, description: 'Words, characters, reading time' },
      { id: 'qr-generator', label: 'QR Generator', icon: QrCode, description: 'Links, text, email, Wi-Fi' },
      { id: 'barcode-generator', label: 'Barcode Generator', icon: ScanLine, description: 'Code 128, EAN, UPC and more' },
    ],
  },
]

// Routed but intentionally kept out of the navigation.
const HIDDEN_TOOLS = [
  { id: 'remove-background', label: 'Background Remover', icon: Eraser, groupId: 'image' },
]

export const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, groupId: g.id })))

/** Does a sidebar item own this route id? */
export function itemOwnsRoute(item, routeId) {
  if (!routeId) return false
  if (item.id === routeId) return true
  return !!item.match?.some((m) => routeId.includes(m))
}

/** The catalog entry (sidebar item) for a route id, e.g. 'png-to-jpg' → Image Converter. */
export function findTool(routeId) {
  return (
    ALL_TOOLS.find((it) => itemOwnsRoute(it, routeId)) ||
    HIDDEN_TOOLS.find((it) => it.id === routeId) ||
    null
  )
}

/** The group a route belongs to. */
export function findGroup(routeId) {
  const tool = findTool(routeId)
  return tool ? TOOL_GROUPS.find((g) => g.id === tool.groupId) || null : null
}
