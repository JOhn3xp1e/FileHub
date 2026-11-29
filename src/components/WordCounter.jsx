import { useState } from 'react'
import { Clock, Mic, ShieldCheck, Trash2 } from 'lucide-react'
import { PageHeader, Card, DarkCard, CardTitle, InfoCard } from './ui'

export default function WordCounter() {
  const [text, setText] = useState('')

  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const characters = text.length
  const charactersNoSpaces = text.replace(/\s/g, '').length
  const sentences = (text.match(/[.!?]+(?=\s|$)/g) || []).length
  const paragraphs = text.split(/\n+/).filter((p) => p.trim()).length
  const readingMinutes = Math.ceil(words / 200)
  const speakingMinutes = Math.ceil(words / 130)

  const stats = [
    { label: 'Words', value: words },
    { label: 'Characters', value: characters },
    { label: 'Characters (no spaces)', value: charactersNoSpaces },
    { label: 'Sentences', value: sentences },
    { label: 'Paragraphs', value: paragraphs },
  ]

  return (
    <section className="px-4 sm:px-6 lg:px-0 pt-2 lg:pt-3">
      <PageHeader
        title="Word Counter"
        subtitle="Count words, characters, sentences and reading time as you type."
      />

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Editor */}
        <Card className="p-5 sm:p-6 flex flex-col">
          <CardTitle
            actions={
              <button
                onClick={() => setText('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink text-white hover:bg-ink-800 dark:bg-white dark:text-ink dark:hover:bg-ink-100 text-xs font-medium transition-colors"
              >
                <Trash2 size={13} />
                Clear
              </button>
            }
          >
            <span className="inline-flex items-center gap-2.5">
              Your text
              <span className="px-2.5 py-1 rounded-full bg-ink-50 dark:bg-ink-800 text-[11px] font-medium text-ink-700 dark:text-ink-200">
                {words.toLocaleString()} {words === 1 ? 'word' : 'words'}
              </span>
            </span>
          </CardTitle>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type or paste your text here..."
            className="mt-5 w-full h-80 lg:h-[440px] resize-none rounded-3xl border border-ink-100 dark:border-white/10 bg-ink-25 dark:bg-ink-800 p-5 text-sm text-ink dark:text-white placeholder:text-ink-400 leading-relaxed focus:outline-none focus:border-ink-300 dark:focus:border-white/25 transition-colors"
          />
          <p className="mt-3 flex items-center gap-2 text-[11px] text-ink-400">
            <span className="w-1.5 h-1.5 rounded-full bg-ink dark:bg-white" />
            Counting live &middot; nothing leaves your browser
          </p>
        </Card>

        {/* Stats */}
        <div className="space-y-5 lg:sticky lg:top-0">
          <DarkCard className="p-6">
            <CardTitle dark>Statistics</CardTitle>
            <div className="mt-4 flex items-start gap-3">
              <span className="text-[64px] leading-none font-semibold tracking-[-0.05em]">
                {words.toLocaleString()}
              </span>
              <span className="mt-2 text-xs text-ink-300">Words</span>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-2.5">
              {stats.slice(1).map(({ label, value }) => (
                <div
                  key={label}
                  className="flex flex-col-reverse rounded-[18px] bg-white text-ink dark:bg-white/[0.08] dark:text-white px-3.5 py-3"
                >
                  <dt className="mt-1 text-[11px] text-ink-500 dark:text-ink-300">{label}</dt>
                  <dd className="text-xl font-semibold tracking-[-0.03em]">
                    {value.toLocaleString()}
                  </dd>
                </div>
              ))}
            </dl>
          </DarkCard>

          <Card className="p-4 rounded-3xl grid grid-cols-2 divide-x divide-ink-100 dark:divide-white/10">
            <div className="flex items-center gap-3 pr-3">
              <span className="w-9 h-9 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center shrink-0 text-ink dark:text-white">
                <Clock size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-base font-semibold tracking-[-0.02em] text-ink dark:text-white">
                  {words ? `${readingMinutes} min` : '—'}
                </p>
                <p className="text-[10px] text-ink-500 dark:text-ink-300">Reading Time</p>
              </div>
            </div>
            <div className="flex items-center gap-3 pl-3">
              <span className="w-9 h-9 rounded-full bg-ink-50 dark:bg-ink-800 flex items-center justify-center shrink-0 text-ink dark:text-white">
                <Mic size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-base font-semibold tracking-[-0.02em] text-ink dark:text-white">
                  {words ? `${speakingMinutes} min` : '—'}
                </p>
                <p className="text-[10px] text-ink-500 dark:text-ink-300">Speaking Time</p>
              </div>
            </div>
          </Card>

          <InfoCard icon={ShieldCheck} title="Private Processing">
            Your text never leaves your browser. All analysis is done locally.
          </InfoCard>
        </div>
      </div>
    </section>
  )
}
