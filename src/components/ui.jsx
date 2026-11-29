// Shared building blocks for the monochrome redesign (see the "FileHub —
// Components" board in Figma). Pages compose these instead of repeating long
// Tailwind class strings, so the look stays consistent across every tool.
import { NavLink, useLocation } from 'react-router-dom'

const cx = (...parts) => parts.filter(Boolean).join(' ')

/** Page title + subtitle at the top of a tool page. */
export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] sm:text-[34px] leading-tight font-semibold tracking-[-0.03em] text-ink dark:text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-ink-500 dark:text-ink-300">{subtitle}</p>
        )}
      </div>
      {children}
    </div>
  )
}

/** White surface card. */
export function Card({ as: Tag = 'div', className, children, ...rest }) {
  return (
    <Tag
      className={cx(
        'bg-white dark:bg-ink rounded-4xl shadow-card dark:ring-1 dark:ring-white/5',
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  )
}

/** Dark accent card — the highlight panel on each page. */
export function DarkCard({ className, children, ...rest }) {
  return (
    <div
      className={cx(
        'bg-ink text-white dark:bg-ink-800 dark:ring-1 dark:ring-white/10 rounded-4xl shadow-card-dark',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

/** Card heading row: title on the left, optional actions on the right. */
export function CardTitle({ children, actions, dark = false, className }) {
  return (
    <div className={cx('flex items-center justify-between gap-3', className)}>
      <h2
        className={cx(
          'text-lg font-medium tracking-[-0.01em]',
          dark ? 'text-white' : 'text-ink dark:text-white'
        )}
      >
        {children}
      </h2>
      {actions}
    </div>
  )
}

/**
 * Row of pill links (e.g. Merge / Split / Compress). `items` is a list of
 * { to, label, match? } where `match` lists extra route ids that should also
 * mark the pill as active.
 */
export function PillTabs({ items, className }) {
  const { pathname } = useLocation()
  return (
    <nav className={cx('flex flex-wrap gap-2.5', className)}>
      {items.map(({ to, label, match }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => {
            const active = isActive || (match && match.some((m) => pathname.includes(m)))
            return cx(
              'px-[18px] py-2.5 rounded-full text-[13px] font-medium transition-[color,background-color,transform,box-shadow] duration-200 active:scale-95 hover:shadow-md hover:shadow-black/5',
              active
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'bg-white text-ink-700 hover:bg-ink-50 dark:bg-ink-800 dark:text-ink-200 dark:hover:bg-ink-700'
            )
          }}
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Segmented control. `dark` styles it for use inside a DarkCard. */
export function Segmented({ options, value, onChange, dark = false, className }) {
  const index = options.findIndex((o) => o.value === value)
  // One segment's width: the track minus padding (8px) and gaps (4px each), split evenly
  const seg = `((100% - 8px - ${options.length - 1} * 4px) / ${options.length})`
  return (
    <div
      className={cx(
        'relative flex gap-1 p-1 rounded-full',
        dark ? 'bg-white/10' : 'bg-ink-50 dark:bg-ink-800',
        className
      )}
    >
      {/* Sliding thumb behind the active option */}
      {index >= 0 && (
        <span
          aria-hidden="true"
          className={cx(
            'absolute top-1 bottom-1 rounded-full shadow-sm transition-[left] duration-500 ease-spring',
            dark ? 'bg-white' : 'bg-ink dark:bg-white'
          )}
          style={{ width: `calc${seg}`, left: `calc(4px + ${index} * (${seg} + 4px))` }}
        />
      )}
      {options.map(({ value: v, label }) => {
        const active = v === value
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            aria-pressed={active}
            className={cx(
              'relative flex-1 py-2 rounded-full text-xs transition-[color,transform] duration-200 active:scale-[0.96]',
              active
                ? dark
                  ? 'text-ink font-semibold'
                  : 'text-white font-semibold dark:text-ink'
                : dark
                ? 'text-ink-300 font-medium hover:text-white'
                : 'text-ink-500 font-medium hover:text-ink dark:text-ink-300 dark:hover:text-white'
            )}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** On/off switch. Styled for dark cards by default (white track when on). */
export function Toggle({ checked, onChange, label, dark = true }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'w-[42px] h-6 rounded-full relative shrink-0 transition-[background-color,transform] duration-300 active:scale-95',
        checked
          ? dark
            ? 'bg-white'
            : 'bg-ink dark:bg-white'
          : dark
          ? 'bg-white/20'
          : 'bg-ink-150 dark:bg-ink-700'
      )}
    >
      <span
        className={cx(
          'absolute top-[3px] w-[18px] h-[18px] rounded-full shadow-sm transition-all duration-500 ease-spring',
          checked ? 'left-[21px]' : 'left-[3px]',
          checked ? (dark ? 'bg-ink' : 'bg-white dark:bg-ink') : 'bg-white'
        )}
      />
    </button>
  )
}

/** Label / value rows separated by hairlines (used in dark summary cards). */
export function StatList({ items, dark = true, className }) {
  return (
    <dl className={className}>
      {items.map(({ label, value }, i) => (
        <div
          key={label}
          className={cx(
            'flex items-center justify-between py-3.5',
            i < items.length - 1 &&
              (dark ? 'border-b border-white/10' : 'border-b border-ink-100 dark:border-white/10')
          )}
        >
          <dt className={cx('text-[13px]', dark ? 'text-ink-300' : 'text-ink-500 dark:text-ink-300')}>
            {label}
          </dt>
          <dd
            className={cx(
              'text-xl font-semibold tracking-[-0.03em]',
              dark ? 'text-white' : 'text-ink dark:text-white'
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Full-width pill button. `variant`: 'light' (white on dark), 'dark', 'outline'. */
export function PillButton({ variant = 'dark', className, children, ...rest }) {
  const styles = {
    light: 'bg-white text-ink hover:bg-ink-50 font-semibold',
    dark: 'bg-ink text-white hover:bg-ink-800 dark:bg-white dark:text-ink dark:hover:bg-ink-100 font-medium',
    outline:
      'bg-white text-ink ring-[1.5px] ring-inset ring-ink hover:bg-ink-25 dark:bg-transparent dark:text-white dark:ring-white/60 font-medium',
  }
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full text-sm transition-[color,background-color,box-shadow,transform,opacity] duration-200 enabled:hover:shadow-lg enabled:hover:shadow-black/10 enabled:active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed',
        styles[variant],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Round icon-only button. */
export function IconButton({ label, className, children, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cx(
        'w-[46px] h-[46px] rounded-full bg-white dark:bg-ink-800 text-ink dark:text-white flex items-center justify-center hover:bg-ink-50 dark:hover:bg-ink-700 transition-[background-color,transform] duration-200 active:scale-90',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Small info card with a round icon, e.g. "Private by design". */
export function InfoCard({ icon: Icon, title, children, className }) {
  return (
    <Card className={cx('flex items-center gap-3.5 p-5 rounded-3xl', className)}>
      <span className="w-11 h-11 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center shrink-0 text-ink dark:text-white">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink dark:text-white">{title}</p>
        <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-300">{children}</p>
      </div>
    </Card>
  )
}

/** Shared tab sets for tool families. */
export const PDF_TABS = [
  { to: '/pdf-merge', label: 'Merge' },
  { to: '/pdf-split', label: 'Split' },
  { to: '/pdf-compress', label: 'Compress' },
  { to: '/jpg-to-pdf', label: 'Image to PDF', match: ['png-to-pdf'] },
  { to: '/pdf-to-jpg', label: 'PDF to Image', match: ['pdf-to-png'] },
]
