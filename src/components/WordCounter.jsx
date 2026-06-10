import { useState } from 'react'
import { Type, Clock, Mic, ShieldCheck, Trash2 } from 'lucide-react'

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
    <section className="max-w-5xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        Word Counter
      </h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        Analyze your text instantly. Words, characters, sentences and reading time.
      </p>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Editor */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Type size={14} className="text-blue-500" />
              Your Text
            </h2>
            <button
              onClick={() => setText('')}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-500 transition-colors"
            >
              <Trash2 size={12} />
              Clear
            </button>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type or paste your text here..."
            className="mt-4 w-full h-80 resize-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
          />
        </div>

        {/* Stats */}
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
            <h2 className="font-bold text-slate-900 dark:text-white">Statistics</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              {stats.map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">
                    {value.toLocaleString()}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <Clock size={14} className="mx-auto text-blue-500" />
                <p className="mt-1.5 text-sm font-bold text-slate-800 dark:text-slate-200">
                  {words ? `${readingMinutes} min` : '—'}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">Reading Time</p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <Mic size={14} className="mx-auto text-blue-500" />
                <p className="mt-1.5 text-sm font-bold text-slate-800 dark:text-slate-200">
                  {words ? `${speakingMinutes} min` : '—'}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">Speaking Time</p>
              </div>
            </div>
          </div>

          {/* Private processing */}
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 rounded-xl p-4 flex gap-3">
            <span className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center shrink-0">
              <ShieldCheck size={15} className="text-indigo-600 dark:text-indigo-400" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Private Processing</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Your text never leaves your browser. All analysis is done locally.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
