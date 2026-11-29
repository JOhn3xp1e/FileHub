import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

// Custom dropdown with a smooth open/close animation — used instead of a
// native <select> so mobile doesn't get the OS picker dialog.
export default function Dropdown({ options, value, onChange, ariaLabel, className = '' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = options.find((o) => o.value === value)

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 rounded-full bg-white dark:bg-ink-800 shadow-card dark:ring-1 dark:ring-white/10 pl-5 pr-4 py-3 text-sm font-medium text-ink dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/30 dark:focus-visible:ring-white/40 transition-colors"
      >
        {current?.label}
        <ChevronDown
          size={15}
          className={`text-ink-500 dark:text-ink-300 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <div
        role="listbox"
        className={`absolute z-30 mt-2 w-full origin-top rounded-3xl bg-white dark:bg-ink-800 shadow-glass dark:shadow-black/50 ring-1 ring-ink-100 dark:ring-white/10 p-1.5 transition-all duration-200 ease-out ${
          open
            ? 'opacity-100 scale-100 translate-y-0'
            : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
        }`}
      >
        {options.map(({ value: v, label }) => (
          <button
            key={v}
            type="button"
            role="option"
            aria-selected={v === value}
            onClick={() => {
              setOpen(false)
              if (v !== value) onChange(v)
            }}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-full text-sm text-left transition-colors ${
              v === value
                ? 'bg-ink text-white dark:bg-white dark:text-ink font-semibold'
                : 'text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-ink-700'
            }`}
          >
            {label}
            {v === value && <Check size={14} />}
          </button>
        ))}
      </div>
    </div>
  )
}
