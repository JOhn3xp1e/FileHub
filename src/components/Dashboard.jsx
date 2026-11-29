import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Image as ImageIcon,
  FileText,
  Clapperboard,
  File as FileIcon,
  Check,
  ArrowRight,
  PlusCircle,
  TrendingUp,
  Compass,
  Clock,
} from 'lucide-react'
import { PageHeader, Card, DarkCard, CardTitle } from './ui'
import { TOOL_GROUPS, ALL_TOOLS, findTool, itemOwnsRoute } from './toolCatalog'
import { readDownloads, readVisits, kindOf, timeAgo } from '../lib/activity'
import { formatBytes } from '../lib/imageUtils'

const DAY = 24 * 60 * 60 * 1000
const startOfDay = (ts) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

const KIND_META = {
  image: { label: 'Images', icon: ImageIcon },
  pdf: { label: 'PDFs', icon: FileText },
  media: { label: 'Media', icon: Clapperboard },
  other: { label: 'Other', icon: FileIcon },
}

const QUICK_START = [
  { label: 'Merge two or more PDFs', tool: 'pdf-merge', by: 'download' },
  { label: 'Compress a photo', tool: 'image-compressor', by: 'download' },
  { label: 'Convert a video to MP3', tool: 'mp4-to-mp3', by: 'download' },
  { label: 'Try the Citation Generator', tool: 'apa-citation-generator', by: 'visit' },
]

const SUGGESTED = ['pdf-merge', 'jpg-to-png', 'qr-generator']

/* ---------- Motion helpers ---------- */
const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Counts from 0 up to `target` with an ease-out curve (instant under reduced motion). */
function useCountUp(target, duration = 1100) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0))
  useEffect(() => {
    if (reducedMotion()) {
      setValue(target)
      return
    }
    let raf
    const start = performance.now()
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration)
      setValue(p === 1 ? target : target * (1 - Math.pow(2, -10 * p)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return value
}

function AnimatedNumber({ value, decimals = 0 }) {
  const v = useCountUp(value)
  return <>{v.toFixed(decimals)}</>
}

/** "24.2 MB" → <AnimatedNumber 24.2 /> and "MB" */
function splitBytes(bytes) {
  const [num, unit] = formatBytes(bytes).split(' ')
  return { num: parseFloat(num), decimals: (num.split('.')[1] || '').length, unit }
}

/* ---------- Weekly activity: one series, so bars in ink, no legend ---------- */
function WeeklyBars({ days }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...days.map((d) => d.count))
  const total = days.reduce((s, d) => s + d.count, 0)

  return (
    <div className="mt-4">
      <div className="relative h-[150px] flex items-end gap-2" onMouseLeave={() => setHover(null)}>
        {/* recessive gridline at the top value */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-ink-100 dark:border-white/10" />
        <span className="absolute -top-2.5 right-0 bg-white dark:bg-ink pl-1.5 text-[10px] text-ink-400">
          {max}
        </span>
        {days.map((d, i) => {
          const h = d.count ? Math.max(6, (d.count / max) * 140) : 3
          return (
            <div
              key={d.key}
              className="relative flex-1 h-full flex items-end justify-center cursor-default"
              onMouseEnter={() => setHover(i)}
            >
              <div
                className={`w-full max-w-[28px] rounded-t-[4px] origin-bottom animate-grow-y transition-colors ${
                  d.count
                    ? hover === i
                      ? 'bg-ink-600 dark:bg-ink-200'
                      : 'bg-ink dark:bg-white'
                    : 'bg-ink-100 dark:bg-white/10'
                }`}
                style={{ height: h, animationDelay: `${250 + i * 60}ms` }}
              />
              {hover === i && (
                <div className="absolute bottom-full mb-2 z-10 whitespace-nowrap animate-scale-in rounded-lg bg-ink dark:bg-white px-2.5 py-1.5 text-[11px] font-medium text-white dark:text-ink shadow-lg">
                  {d.long} &middot; {d.count} file{d.count === 1 ? '' : 's'}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex gap-2">
        {days.map((d) => (
          <div key={d.key} className="flex-1 flex justify-center">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                d.today
                  ? 'bg-ink text-white dark:bg-white dark:text-ink font-semibold'
                  : 'text-ink-700 dark:text-ink-300 font-medium'
              }`}
            >
              {d.short}
            </span>
          </div>
        ))}
      </div>
      {/* Table view for screen readers */}
      <table className="sr-only">
        <caption>Files created per day, last 7 days ({total} total)</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.long}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Single-value progress ring ---------- */
function Ring({ value, total }) {
  const r = 52
  const c = 2 * Math.PI * r
  // Start empty and let the stroke draw itself in after the first paint
  const [drawn, setDrawn] = useState(reducedMotion)
  useEffect(() => {
    const t = setTimeout(() => setDrawn(true), 300)
    return () => clearTimeout(t)
  }, [])
  const pct = drawn && total ? value / total : 0
  return (
    <div className="relative w-[124px] h-[124px] shrink-0">
      <svg viewBox="0 0 124 124" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="62" cy="62" r={r} fill="none" strokeWidth="5" className="stroke-ink-100 dark:stroke-white/10" />
        <circle
          cx="62"
          cy="62"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          className="stroke-ink dark:stroke-white transition-[stroke-dasharray] duration-[1400ms] ease-out-expo"
        />
        <circle
          cx="62"
          cy="62"
          r="41"
          fill="none"
          strokeWidth="7"
          strokeDasharray="1.5 4"
          className="stroke-ink-200 dark:stroke-white/15"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-semibold tracking-[-0.03em] text-ink dark:text-white">
          <AnimatedNumber value={value} />/{total}
        </span>
        <span className="text-[10px] text-ink-400">tools</span>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { hash } = useLocation()
  const [downloads] = useState(readDownloads)
  const [visits] = useState(readVisits)
  const now = Date.now()

  // "Browse all tools" links to /#all-tools — scroll there after the app's
  // scroll-to-top on navigation has run.
  useEffect(() => {
    if (hash !== '#all-tools') return
    const t = setTimeout(
      () => document.getElementById('all-tools')?.scrollIntoView({ behavior: 'smooth' }),
      50
    )
    return () => clearTimeout(t)
  }, [hash])

  const stats = useMemo(() => {
    const byKind = { image: 0, pdf: 0, media: 0, other: 0 }
    let bytes = 0
    for (const d of downloads) {
      byKind[kindOf(d.name)]++
      bytes += d.size || 0
    }

    const today = startOfDay(now)
    const days = Array.from({ length: 7 }, (_, i) => {
      const start = today - (6 - i) * DAY
      const date = new Date(start)
      return {
        key: start,
        start,
        today: i === 6,
        short: date.toLocaleDateString(undefined, { weekday: 'narrow' }),
        long: date.toLocaleDateString(undefined, { weekday: 'long' }),
        count: 0,
      }
    })
    let prevWeek = 0
    for (const d of downloads) {
      const day = startOfDay(d.ts)
      const slot = days.find((x) => x.start === day)
      if (slot) slot.count++
      else if (day < days[0].start && day >= days[0].start - 7 * DAY) prevWeek++
    }
    const thisWeek = days.reduce((s, d) => s + d.count, 0)
    const trend =
      prevWeek > 0
        ? `${thisWeek >= prevWeek ? '+' : ''}${Math.round(((thisWeek - prevWeek) / prevWeek) * 100)}%`
        : null

    // Tools explored = opened or downloaded from, mapped to catalog entries
    const explored = new Set()
    for (const id of Object.keys(visits)) {
      const t = findTool(id)
      if (t && ALL_TOOLS.some((a) => a.id === t.id)) explored.add(t.id)
    }
    for (const d of downloads) {
      const t = findTool(d.tool)
      if (t && ALL_TOOLS.some((a) => a.id === t.id)) explored.add(t.id)
    }

    const recentTools = Object.entries(visits)
      .sort((a, b) => b[1] - a[1])
      .map(([id, ts]) => ({ tool: findTool(id), ts }))
      .filter((x, i, arr) => x.tool && arr.findIndex((y) => y.tool?.id === x.tool.id) === i)
      .slice(0, 2)

    return { byKind, bytes, days, thisWeek, trend, explored, recentTools }
  }, [downloads, visits, now])

  const quickStart = QUICK_START.map((task) => {
    const item = findTool(task.tool)
    const done =
      task.by === 'download'
        ? downloads.some((d) => itemOwnsRoute(item, d.tool))
        : Object.keys(visits).some((id) => itemOwnsRoute(item, id))
    return { ...task, done }
  })
  const doneCount = quickStart.filter((t) => t.done).length
  const recentFiles = downloads.slice(-3).reverse()
  const hasActivity = downloads.length > 0 || Object.keys(visits).length > 0

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title={hasActivity ? 'Hi, welcome back!' : 'Welcome to FileHub'}
        subtitle="Convert, compress and organize files — all inside your browser."
      >
        <a
          href="#all-tools"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('all-tools')?.scrollIntoView({ behavior: 'smooth' })
          }}
          className="self-start sm:self-auto inline-flex items-center gap-2 h-[42px] px-5 rounded-full bg-ink text-white dark:bg-white dark:text-ink text-sm font-medium hover:bg-ink-800 dark:hover:bg-ink-100 transition-colors"
        >
          <PlusCircle size={16} />
          Browse all tools
        </a>
      </PageHeader>

      {/* Row 1 — overview, weekly activity, tools explored */}
      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-[368px_minmax(0,1fr)_300px]">
        <DarkCard className="p-6 flex flex-col md:col-span-2 xl:col-span-1">
          <CardTitle dark>Overview</CardTitle>
          <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3">
            <div className="flex items-center gap-2.5">
              <span className="text-[44px] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                <AnimatedNumber value={downloads.length} />
              </span>
              <span className="text-xs leading-4 text-ink-300">
                Files created
                <br />
                in this browser
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-[44px] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                <AnimatedNumber value={splitBytes(stats.bytes).num} decimals={splitBytes(stats.bytes).decimals} />
              </span>
              <span className="text-xs leading-4 text-ink-300">
                {splitBytes(stats.bytes).unit} of files
                <br />
                downloaded
              </span>
            </div>
          </div>
          <div className="mt-4 mb-5 flex gap-1.5">
            <span className="h-1 w-16 rounded-full bg-white" />
            <span className="h-1 w-9 rounded-full bg-ink-600" />
          </div>
          <div className="mt-auto grid grid-cols-3 gap-3">
            {['image', 'pdf', 'media'].map((k, i) => {
              const { label, icon: Icon } = KIND_META[k]
              return (
                <div
                  key={k}
                  className={`rounded-2xl px-2.5 pt-3.5 pb-3 flex flex-col items-center text-ink ${
                    i === 0 ? 'bg-ink-200' : 'bg-white'
                  }`}
                >
                  <Icon size={20} />
                  <span className="mt-2 text-[28px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                    <AnimatedNumber value={stats.byKind[k]} />
                  </span>
                  <span className="mt-1 text-[11px] font-medium text-ink-500">{label}</span>
                </div>
              )
            })}
          </div>
        </DarkCard>

        <Card className="p-6">
          <CardTitle
            actions={
              stats.trend && (
                <span className="inline-flex items-center gap-1 rounded-md bg-ink dark:bg-white px-2 py-0.5 text-[11px] font-semibold text-white dark:text-ink">
                  {stats.trend}
                </span>
              )
            }
          >
            Weekly activity
          </CardTitle>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-300">
            {stats.thisWeek
              ? `${stats.thisWeek} file${stats.thisWeek === 1 ? '' : 's'} in the last 7 days`
              : 'No files yet this week'}
          </p>
          <WeeklyBars days={stats.days} />
        </Card>

        <Card className="p-6 flex flex-col">
          <CardTitle actions={<Compass size={18} className="text-ink dark:text-white" />}>
            Tools explored
          </CardTitle>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-300">
            <b className="text-ink dark:text-white">{stats.explored.size}</b> of {ALL_TOOLS.length}{' '}
            tools tried
          </p>
          <div className="mt-4 flex items-center justify-between gap-4">
            <ul className="space-y-2.5">
              {TOOL_GROUPS.map((g) => {
                const n = g.items.filter((it) => stats.explored.has(it.id)).length
                return (
                  <li key={g.id} className="flex items-center gap-2 text-[13px] font-medium text-ink-700 dark:text-ink-200">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        n ? 'bg-ink dark:bg-white' : 'bg-ink-150 dark:bg-ink-600'
                      }`}
                    />
                    {g.label.replace(' Tools', '')}
                    <span className="text-ink-400">
                      {n}/{g.items.length}
                    </span>
                  </li>
                )
              })}
            </ul>
            <Ring value={stats.explored.size} total={ALL_TOOLS.length} />
          </div>
        </Card>
      </div>

      {/* Row 2 — quick start + jump back in */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
        <Card className="p-6">
          <CardTitle
            actions={
              <span className="text-xs font-semibold text-ink-500 dark:text-ink-300">
                {doneCount}/{quickStart.length}
              </span>
            }
          >
            Quick start
          </CardTitle>
          <ul className="mt-5 space-y-3.5">
            {quickStart.map((t) => (
              <li key={t.label}>
                <Link to={`/${t.tool}`} className="group flex items-center gap-3">
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                      t.done
                        ? 'bg-ink dark:bg-white'
                        : 'ring-[1.5px] ring-inset ring-ink-200 dark:ring-ink-600'
                    }`}
                  >
                    {t.done && <Check size={12} className="text-white dark:text-ink" strokeWidth={3} />}
                  </span>
                  <span
                    className={`text-sm group-hover:underline ${
                      t.done ? 'font-medium text-ink dark:text-white' : 'text-ink-400'
                    }`}
                  >
                    {t.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <div>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-ink dark:text-white">
              {stats.recentTools.length ? 'Jump back in' : 'Popular tools'}
            </h2>
          </div>
          <div className="mt-3.5 grid gap-[18px] sm:grid-cols-3">
            {(stats.recentTools.length
              ? stats.recentTools
              : SUGGESTED.slice(0, 2).map((id) => ({ tool: findTool(id), ts: null }))
            ).map(({ tool, ts }) => {
              const Icon = tool.icon
              return (
                <Link
                  key={tool.id}
                  to={`/${tool.id}`}
                  className="group bg-white dark:bg-ink rounded-[26px] shadow-card dark:ring-1 dark:ring-white/5 p-5 min-h-[188px] flex flex-col hover:-translate-y-0.5 transition-transform"
                >
                  <div className="flex items-center justify-between">
                    <Icon size={24} className="text-ink dark:text-white" />
                    <ArrowRight size={18} className="text-ink-300 group-hover:text-ink dark:group-hover:text-white transition-colors" />
                  </div>
                  <div className="mt-auto">
                    <p className="text-base font-medium text-ink dark:text-white">{tool.label}</p>
                    <p className="mt-1 text-xs text-ink-400">
                      {ts ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} /> Opened {timeAgo(ts, now)}
                        </span>
                      ) : (
                        tool.description
                      )}
                    </p>
                  </div>
                </Link>
              )
            })}
            <a
              href="#all-tools"
              onClick={(e) => {
                e.preventDefault()
                document.getElementById('all-tools')?.scrollIntoView({ behavior: 'smooth' })
              }}
              className="rounded-[26px] border-[1.5px] border-dashed border-ink-400 dark:border-ink-500 bg-white/35 dark:bg-white/[0.03] min-h-[188px] flex flex-col items-center justify-center gap-2.5 hover:bg-white/60 dark:hover:bg-white/[0.06] transition-colors"
            >
              <span className="w-11 h-11 rounded-full bg-white dark:bg-ink-800 flex items-center justify-center">
                <PlusCircle size={20} className="text-ink dark:text-white" />
              </span>
              <span className="text-[15px] font-medium text-ink dark:text-white">Browse all tools</span>
            </a>
          </div>
        </div>
      </div>

      {/* Row 3 — recent files */}
      <div className="mt-6">
        <h2 className="text-lg font-medium text-ink dark:text-white">Recent files</h2>
        {recentFiles.length ? (
          <div className="mt-3.5 grid gap-5 md:grid-cols-3">
            {recentFiles.map((f) => {
              const tool = findTool(f.tool)
              const { icon: KindIcon } = KIND_META[kindOf(f.name)]
              return (
                <DarkCard key={`${f.ts}-${f.name}`} className="p-5 rounded-3xl">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[17px] font-medium truncate" title={f.name}>
                      {f.name}
                    </p>
                    <span className="w-8 h-8 rounded-full ring-2 ring-ink-600 flex items-center justify-center shrink-0">
                      <KindIcon size={14} />
                    </span>
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-[13px] text-ink-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-ink-300" />
                    {tool ? tool.label : 'FileHub'}
                  </p>
                  <p className="mt-2 text-xs text-ink-400">
                    {formatBytes(f.size || 0)} &middot; {timeAgo(f.ts, now)}
                  </p>
                </DarkCard>
              )
            })}
          </div>
        ) : (
          <Card className="mt-3.5 p-6 flex items-center gap-4">
            <span className="w-11 h-11 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center shrink-0">
              <TrendingUp size={18} className="text-ink dark:text-white" />
            </span>
            <p className="text-sm text-ink-500 dark:text-ink-300">
              Files you download from any tool will show up here. The history stays in this
              browser only.
            </p>
          </Card>
        )}
      </div>

      {/* Row 4 — every tool */}
      <div id="all-tools" className="mt-8 scroll-mt-4">
        <h2 className="text-lg font-medium text-ink dark:text-white">All tools</h2>
        <div className="mt-4 space-y-6">
          {TOOL_GROUPS.map((g) => (
            <div key={g.id}>
              <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-ink-400">
                {g.label}
              </p>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.items.map((it) => {
                  const Icon = it.icon
                  return (
                    <Link
                      key={it.id}
                      to={`/${it.id}`}
                      className="group bg-white dark:bg-ink rounded-[20px] shadow-card dark:ring-1 dark:ring-white/5 px-4 py-3.5 flex items-center gap-3.5 hover:-translate-y-0.5 transition-transform"
                    >
                      <span className="w-10 h-10 rounded-full bg-ink dark:bg-white flex items-center justify-center shrink-0">
                        <Icon size={17} className="text-white dark:text-ink" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-ink dark:text-white">{it.label}</span>
                        <span className="block text-xs text-ink-400 truncate">{it.description}</span>
                      </span>
                      <ArrowRight size={16} className="text-ink-300 group-hover:text-ink dark:group-hover:text-white transition-colors" />
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
