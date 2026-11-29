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
    <header className="shrink-0 px-4 sm:px-6 lg:px-0 h-16 lg:h-[60px] flex items-center justify-between gap-3">
      {/* Phones/tablets: menu button + logo (the sidebar holds the logo on desktop) */}
      <div className="flex items-center gap-1.5 lg:hidden">
        <button
          aria-label="Open menu"
          onClick={onMenuClick}
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-ink dark:text-white hover:bg-white/60 dark:hover:bg-white/10 transition-[background-color,transform] duration-200 active:scale-90"
        >
          <Menu size={19} />
        </button>
        <Link to="/" className="flex items-center gap-2.5">
          <span className="w-8 h-8 bg-ink dark:bg-white rounded-[10px] flex items-center justify-center">
            <Files size={16} className="text-white dark:text-ink" />
          </span>
          <span className="text-ink dark:text-white font-bold text-lg tracking-[-0.03em]">
            FileHub
          </span>
        </Link>
      </div>

      {/* Desktop: privacy promise on the left */}
      <p className="hidden lg:flex items-center gap-2 text-xs font-medium text-ink-500 dark:text-ink-300">
        <span className="w-2 h-2 rounded-full bg-ink dark:bg-white" />
        Free &bull; No uploads &bull; No sign-up
      </p>

      <div className="flex items-center gap-2.5">
        <InstallButton />
        <button
          aria-label="Toggle theme"
          onClick={() => setDark((d) => !d)}
          className="w-[42px] h-[42px] rounded-full bg-white dark:bg-ink-800 hover:bg-ink-50 dark:hover:bg-ink-700 flex items-center justify-center text-ink dark:text-white transition-[background-color,transform] duration-200 active:scale-90"
        >
          {/* keyed so the icon re-mounts and spins in on every switch */}
          <span key={dark ? 'sun' : 'moon'} className="animate-spin-in">
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </span>
        </button>
      </div>
    </header>
  )
}
