import { useEffect, useRef, useState } from 'react'
import { Download, Share, Plus, X, MoreVertical } from 'lucide-react'

// A visible "Install App" button for the PWA. It's always shown (until the app
// is actually installed) so users can always find it. When the browser supports
// a one-click install we capture `beforeinstallprompt` and fire the native
// dialog; otherwise we open a short popover with the manual steps for that
// browser (iOS Safari, Android, desktop, or unsupported).
export default function InstallButton() {
  const [deferred, setDeferred] = useState(null)
  const [installed, setInstalled] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const popRef = useRef(null)

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const isIos = /iPad|iPhone|iPod/.test(ua)
  const isAndroid = /Android/.test(ua)
  const isEdge = /Edg\//.test(ua)
  const isChrome = /Chrome\//.test(ua) && !isEdge && !/OPR\//.test(ua)
  const isIosSafari = isIos && !/CriOS|FxiOS|EdgiOS/.test(ua)

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true)

  useEffect(() => {
    if (isStandalone) setInstalled(true)

    const onPrompt = (e) => {
      e.preventDefault() // stop Chrome's mini-infobar; we drive it ourselves
      setDeferred(e)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
      setShowHelp(false)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [isStandalone])

  // Close the help popover on outside click
  useEffect(() => {
    if (!showHelp) return
    const onClick = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) setShowHelp(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [showHelp])

  // Already running as an installed app → nothing to offer.
  if (installed) return null

  const handleClick = async () => {
    // One-click path when the browser gave us a prompt.
    if (deferred) {
      deferred.prompt()
      const { outcome } = await deferred.userChoice
      if (outcome === 'accepted') setInstalled(true)
      setDeferred(null)
      return
    }
    // Otherwise show the manual steps for this browser.
    setShowHelp((v) => !v)
  }

  const btnClass =
    'inline-flex items-center gap-2 h-[42px] px-4 sm:px-5 rounded-full bg-ink hover:bg-ink-800 text-white dark:bg-white dark:text-ink dark:hover:bg-ink-100 text-sm font-medium transition-[background-color,transform,box-shadow] duration-200 hover:shadow-lg hover:shadow-black/15 active:scale-95'

  return (
    <div className="relative" ref={popRef}>
      <button onClick={handleClick} className={btnClass} aria-label="Install FileHub app">
        <Download size={14} />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showHelp && (
        <div className="absolute right-0 mt-2 w-72 z-50 origin-top-right animate-scale-in rounded-2xl bg-white dark:bg-ink-800 ring-1 ring-black/5 dark:ring-white/10 shadow-xl p-4 text-left">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-ink dark:text-white">
              Install FileHub
            </span>
            <button
              onClick={() => setShowHelp(false)}
              aria-label="Close"
              className="text-ink-400 hover:text-ink dark:hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
          <HelpSteps {...{ isIosSafari, isIos, isAndroid, isChrome, isEdge }} />
        </div>
      )}
    </div>
  )
}

function HelpSteps({ isIosSafari, isIos, isAndroid, isChrome, isEdge }) {
  const liClass = 'flex items-start gap-2'
  const num = (n) => <span className="font-semibold text-ink-400">{n}.</span>

  if (isIosSafari) {
    return (
      <ol className="space-y-2 text-xs text-ink-600 dark:text-ink-200">
        <li className={liClass}>
          {num(1)}
          <span className="flex items-center gap-1">
            Tap the Share button <Share size={14} className="inline text-ink dark:text-white" />
          </span>
        </li>
        <li className={liClass}>
          {num(2)}
          <span className="flex items-center gap-1">
            Choose <b>Add to Home Screen</b> <Plus size={14} className="inline text-ink dark:text-white" />
          </span>
        </li>
        <li className={liClass}>
          {num(3)}<span>Tap <b>Add</b> — done!</span>
        </li>
      </ol>
    )
  }

  if (isIos) {
    return (
      <p className="text-xs text-ink-600 dark:text-ink-200">
        On iPhone &amp; iPad, app install only works in <b>Safari</b>. Open this page
        in Safari, then tap Share <Share size={13} className="inline text-ink dark:text-white" /> →
        <b> Add to Home Screen</b>.
      </p>
    )
  }

  if (isAndroid) {
    return (
      <ol className="space-y-2 text-xs text-ink-600 dark:text-ink-200">
        <li className={liClass}>
          {num(1)}
          <span className="flex items-center gap-1">
            Open the browser menu <MoreVertical size={14} className="inline text-ink dark:text-white" />
          </span>
        </li>
        <li className={liClass}>
          {num(2)}<span>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</span>
        </li>
      </ol>
    )
  }

  if (isChrome || isEdge) {
    return (
      <div className="text-xs text-ink-600 dark:text-ink-200 space-y-2">
        <p>
          Click the install icon <span className="font-mono">⊕</span> in the address
          bar, or open the <MoreVertical size={13} className="inline" /> menu →
          <b> {isEdge ? 'Apps → Install this site' : 'Cast, save & share → Install'}</b>.
        </p>
        <p className="text-ink-400">
          Don't see it yet? Refresh the page once and try again.
        </p>
      </div>
    )
  }

  return (
    <p className="text-xs text-ink-600 dark:text-ink-200">
      This browser can't install web apps. Open FileHub in <b>Chrome</b> or
      <b> Edge</b> (desktop/Android) or <b>Safari</b> (iPhone/iPad) to install it.
    </p>
  )
}
