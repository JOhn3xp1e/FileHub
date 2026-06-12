import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Files, Moon, Sun, Menu } from 'lucide-react'
import InstallButton from './InstallButton'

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

        {/* Right side */}
        <div className="flex items-center gap-3">
          <span className="hidden md:inline text-xs font-medium text-slate-400 dark:text-slate-500">
            Free &bull; No uploads &bull; No sign-up
          </span>
          <InstallButton />
          <button
            aria-label="Toggle theme"
            onClick={() => setDark((d) => !d)}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </div>
    </header>
  )
}
