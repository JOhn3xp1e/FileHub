import { useEffect, useRef, useState } from 'react'
import { Download, Share, Plus, X } from 'lucide-react'

// A visible "Install App" button for the PWA. The browser only lets us trigger
// the native install prompt from a real user gesture, and only after it fires
// `beforeinstallprompt` — so we capture that event and reveal the button.
// iOS Safari has no such API, so there we show the manual Add-to-Home-Screen
// steps instead. The button hides itself once the app is installed.
export default function InstallButton() {
  const [deferred, setDeferred] = useState(null)
  const [installed, setInstalled] = useState(false)
  const [showIosHelp, setShowIosHelp] = useState(false)
  const popRef = useRef(null)

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true)

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const isIos = /iPad|iPhone|iPod/.test(ua)
  const isIosSafari = isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)

  useEffect(() => {
    if (isStandalone) setInstalled(true)

    const onPrompt = (e) => {
      e.preventDefault() // stop Chrome's mini-infobar; we drive it ourselves
      setDeferred(e)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
      setShowIosHelp(false)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [isStandalone])

  // Close the iOS help popover on outside click
  useEffect(() => {
    if (!showIosHelp) return
    const onClick = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) setShowIosHelp(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [showIosHelp])

  const install = async () => {
    if (!deferred) return
    deferred.prompt()
    const { outcome } = await deferred.userChoice
    if (outcome === 'accepted') setInstalled(true)
    setDeferred(null)
  }

  // Already installed, or no way to install in this browser → show nothing.
  if (installed) return null
  if (!deferred && !isIosSafari) return null

  const btnClass =
    'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors'

  if (deferred) {
    return (
      <button onClick={install} className={btnClass} aria-label="Install FileHub app">
        <Download size={14} />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
    )
  }

  // iOS Safari: guide the manual install steps.
  return (
    <div className="relative" ref={popRef}>
      <button
        onClick={() => setShowIosHelp((v) => !v)}
        className={btnClass}
        aria-label="How to install FileHub app"
      >
        <Download size={14} />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showIosHelp && (
        <div className="absolute right-0 mt-2 w-64 z-50 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-4 text-left">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Install on iPhone
            </span>
            <button
              onClick={() => setShowIosHelp(false)}
              aria-label="Close"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={16} />
            </button>
          </div>
          <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex items-center gap-2">
              <span className="font-semibold">1.</span>
              <span className="flex items-center gap-1">
                Tap the Share button <Share size={14} className="inline text-blue-600" />
              </span>
            </li>
            <li className="flex items-center gap-2">
              <span className="font-semibold">2.</span>
              <span className="flex items-center gap-1">
                Choose <b>Add to Home Screen</b>
                <Plus size={14} className="inline text-blue-600" />
              </span>
            </li>
            <li className="flex items-center gap-2">
              <span className="font-semibold">3.</span>
              <span>Tap <b>Add</b> — done!</span>
            </li>
          </ol>
        </div>
      )}
    </div>
  )
}
