import { useEffect } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import {
  Files,
  LayoutDashboard,
  Layers,
  Minimize2,
  QrCode,
  PlusCircle,
  Headphones,
  X,
} from 'lucide-react'
import { TOOL_GROUPS, findGroup, itemOwnsRoute } from './toolCatalog'

const rowBase =
  'w-full flex items-center gap-3 px-3.5 py-2 rounded-[14px] text-sm font-medium transition-[color,background-color,transform] duration-200 active:scale-[0.98]'
const rowActive = 'bg-ink text-white dark:bg-white dark:text-ink'
const rowIdle =
  'text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white'

const QUICK_TOOLS = [
  { to: '/pdf-merge', label: 'PDF Merge', icon: Layers },
  { to: '/image-compressor', label: 'Compress', icon: Minimize2 },
  { to: '/qr-generator', label: 'QR Generator', icon: QrCode },
]

function SectionLabel({ children }) {
  return (
    <p className="px-6 mt-5 mb-1 text-[11px] font-semibold tracking-[0.06em] text-ink-400 uppercase">
      {children}
    </p>
  )
}

function SidebarContent({ onNavigate }) {
  const { pathname } = useLocation()
  const routeId = pathname.replace(/^\/+/, '')
  const activeGroup = findGroup(routeId)

  return (
    <>
      {/* Brand */}
      <Link to="/" onClick={onNavigate} className="px-6 pt-7 pb-2 flex items-center gap-2.5">
        <span className="w-[34px] h-[34px] bg-ink dark:bg-white rounded-[10px] flex items-center justify-center">
          <Files size={18} className="text-white dark:text-ink" />
        </span>
        <span className="text-ink dark:text-white font-bold text-[21px] tracking-[-0.03em]">
          FileHub
        </span>
      </Link>

      {/* Main navigation: Dashboard + one row per tool family */}
      <nav className="px-4 mt-5 space-y-1">
        <NavLink
          to="/"
          end
          onClick={onNavigate}
          className={({ isActive }) => `${rowBase} ${isActive ? rowActive : rowIdle}`}
        >
          <LayoutDashboard size={18} />
          Dashboard
        </NavLink>

        {TOOL_GROUPS.map((group) => {
          const open = activeGroup?.id === group.id
          const GroupIcon = group.icon
          return (
            <div key={group.id}>
              <Link
                to={`/${group.items[0].id}`}
                onClick={onNavigate}
                aria-expanded={open}
                className={`${rowBase} ${open ? rowActive : rowIdle}`}
              >
                <GroupIcon size={18} />
                {group.label}
              </Link>

              {/* The open family lists its tools underneath; the 0fr→1fr grid
                  row animates the height open and closed */}
              <div
                aria-hidden={!open}
                className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out-expo ${
                  open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                <div className="mt-1 mb-1.5 ml-[26px] pl-3 border-l border-ink-100 dark:border-white/10 space-y-0.5">
                  {group.items.map((item) => {
                    const active = itemOwnsRoute(item, routeId)
                    return (
                      <Link
                        key={item.id}
                        to={`/${item.id}`}
                        onClick={onNavigate}
                        tabIndex={open ? undefined : -1}
                        aria-current={active ? 'page' : undefined}
                        className={`group/sub flex items-center gap-2.5 px-2.5 py-1.5 rounded-[10px] text-[13px] transition-[color,background-color,transform] duration-200 active:scale-[0.97] ${
                          active
                            ? 'text-ink dark:text-white font-semibold bg-ink-50 dark:bg-white/10'
                            : 'text-ink-500 dark:text-ink-300 font-medium hover:text-ink dark:hover:text-white hover:translate-x-0.5'
                        }`}
                      >
                        <span
                          className={`h-1.5 rounded-full transition-all duration-300 ease-spring ${
                            active
                              ? 'w-3 bg-ink dark:bg-white'
                              : 'w-1.5 bg-ink-200 dark:bg-ink-600 group-hover/sub:bg-ink-400'
                          }`}
                        />
                        {item.label}
                      </Link>
                    )
                  })}
                </div>
                </div>
              </div>
            </div>
          )
        })}
      </nav>

      <SectionLabel>Quick tools</SectionLabel>
      <nav className="px-4 space-y-1">
        {QUICK_TOOLS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} onClick={onNavigate} className={`${rowBase} ${rowIdle}`}>
            <Icon size={18} />
            {label}
          </Link>
        ))}
        <Link to="/#all-tools" onClick={onNavigate} className={`${rowBase} ${rowIdle}`}>
          <PlusCircle size={18} />
          Browse all tools
        </Link>
      </nav>

      <SectionLabel>Privacy</SectionLabel>
      <div className="px-4 space-y-0.5">
        {[
          ['100% on-device', 'bg-ink dark:bg-white'],
          ['No uploads, no sign-up', 'bg-ink-300 dark:bg-ink-500'],
        ].map(([label, dot]) => (
          <p
            key={label}
            className="flex items-center gap-3 px-4 py-1.5 text-[13px] font-medium text-ink-700 dark:text-ink-200"
          >
            <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
            {label}
          </p>
        ))}
      </div>

      <div className="flex-1 min-h-6" />

      {/* Bottom */}
      <div className="px-4 pb-5 pt-2">
        <a
          href="mailto:johnexpie14@gmail.com"
          className={`${rowBase} ${rowIdle}`}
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
