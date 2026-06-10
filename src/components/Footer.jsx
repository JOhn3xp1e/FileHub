export default function Footer() {
  return (
    <footer className="bg-white dark:bg-[#0B1120] border-t border-slate-200 dark:border-slate-800">
      <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">FileHub</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
            © 2024 FileHub. All files processed locally in your browser for
            maximum privacy.
          </p>
        </div>
        <nav className="flex items-center gap-5">
          <a href="#" className="text-xs text-slate-500 dark:text-slate-400 underline hover:text-slate-900 dark:hover:text-white transition-colors">Privacy Policy</a>
          <a href="#" className="text-xs text-slate-500 dark:text-slate-400 underline hover:text-slate-900 dark:hover:text-white transition-colors">Terms of Service</a>
          <a href="#" className="text-xs text-slate-500 dark:text-slate-400 underline hover:text-slate-900 dark:hover:text-white transition-colors">Github</a>
          <a href="#" className="text-xs text-slate-500 dark:text-slate-400 underline hover:text-slate-900 dark:hover:text-white transition-colors">Contact</a>
        </nav>
      </div>
    </footer>
  )
}
