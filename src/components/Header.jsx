import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Files, Moon, Sun, LayoutGrid, Menu } from 'lucide-react'

export default function Header({ onMenuClick }) {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  return (
    <header className="bg-white dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800">
      <div className="px-6 h-14 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-1.5">
          <button
            aria-label="Open menu"
            onClick={onMenuClick}
            className="lg:hidden w-9 h-9 -ml-2 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Menu size={18} />
          </button>
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Files size={16} className="text-white" />
            </div>
            <span className="text-slate-900 dark:text-white font-bold text-lg tracking-tight">
              FileHub
            </span>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="hidden md:flex items-center gap-6">
          <a href="#" className="text-sm text-slate-900 dark:text-white font-semibold">All Tools</a>
          <a href="#" className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Compress</a>
          <a href="#" className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Security</a>
          <a href="#" className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Help</a>
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-3">
          <button
            aria-label="Toggle theme"
            onClick={() => setDark((d) => !d)}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            aria-label="Apps"
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400 transition-colors"
          >
            <LayoutGrid size={15} />
          </button>
          <button
            aria-label="Account"
            className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white text-xs font-bold"
          >
            J
          </button>
        </div>
      </div>
    </header>
  )
}
