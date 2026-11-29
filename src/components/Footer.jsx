export default function Footer() {
  return (
    <footer className="px-4 sm:px-6 lg:px-0 pt-10 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-ink-500 dark:text-ink-300">
        <p>
          &copy; {new Date().getFullYear()} FileHub. All files processed locally in your browser
          for maximum privacy.
        </p>
        <nav className="flex items-center gap-5">
          <a
            href="https://github.com/JOhn3xp1e/FileHub"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-ink dark:hover:text-white transition-colors"
          >
            GitHub
          </a>
          <a
            href="mailto:johnexpie14@gmail.com"
            className="hover:text-ink dark:hover:text-white transition-colors"
          >
            Contact
          </a>
        </nav>
      </div>
    </footer>
  )
}
