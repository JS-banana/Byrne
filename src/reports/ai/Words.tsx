import {
  ArrowsClockwiseIcon,
  CaretRightIcon,
  EyeSlashIcon,
  LockSimpleIcon,
} from '@phosphor-icons/react'
import { type CSSProperties, useRef, useState } from 'react'
import type { PromptStats, Term } from '../../data/prompts.ts'
import { languageChange, monthlyScale, visibleHistory } from '../../language.ts'
import { number } from '../../report.ts'
import { Sheet, useButtonRow } from '../../ui.tsx'

const months = Array.from({ length: 12 }, (_, i) => i + 1)

function TermChart({ stats, term }: { stats: PromptStats; term: Term }) {
  const [pick, setPick] = useState<number>()
  const scale = monthlyScale(stats)
  const ratio = stats.months.map((total, i) => (total ? (term.months[i] / total) * 100 : null))
  const month = pick ?? ratio.indexOf(Math.max(...ratio.map((p) => p ?? -1)))
  const monthButton = useButtonRow(month)
  const percent = (i: number) => {
    const v = ratio[i]
    if (v === null) return '—'
    if (v > 0 && v < 0.05) return '<0.1%'
    if (v < 100 && v >= 99.95) return '>99.9%'
    return `${v.toFixed(1)}%`
  }
  const count = (i: number) => `${number(term.months[i])} / ${number(stats.months[i])} 条输入`
  return (
    <div className="term-chart">
      <div className="term-chart-title" aria-live="polite" aria-atomic="true">
        <h3>{month + 1}月提及</h3>
        <span>{count(month)}</span>
        <strong>{percent(month)}</strong>
      </div>
      <div className="term-chart-body">
        <div className="term-scale" aria-hidden>
          <span>{scale}%</span>
          <span>0</span>
        </div>
        <fieldset
          className="term-bars"
          aria-label="每月提及比例"
          aria-description="左右键移动，回车或空格查看当月比例"
          style={{ '--month': month } as CSSProperties}
        >
          {months.map((m, i) => {
            const v = ratio[i]
            return (
              <button
                type="button"
                key={m}
                {...monthButton(i)}
                onClick={() => setPick(i)}
                aria-pressed={i === month}
                aria-label={
                  v === null ? `${i + 1}月，无输入` : `${i + 1}月，${percent(i)}，${count(i)}`
                }
                disabled={v === null}
                style={{ '--level': `${((v ?? 0) / scale) * 100}%`, '--order': i } as CSSProperties}
              >
                {v === null ? <b>—</b> : <i data-zero={v === 0} />}
                <span>{i + 1}</span>
              </button>
            )
          })}
        </fieldset>
      </div>
      {ratio.includes(null) && <p className="fine">横线表示当月没有输入记录</p>}
    </div>
  )
}

function TermGroup({
  name,
  values,
  active,
  onSelect,
}: {
  name: string
  values: Term[]
  active: Term
  onSelect: (term: Term) => void
}) {
  if (!values.length) return null
  return (
    <div className="term-group">
      <h3>{name}</h3>
      {values.map((t) => (
        <button key={t.text} type="button" aria-pressed={active === t} onClick={() => onSelect(t)}>
          <span>{t.text}</span>
          <small>{number(t.inputs)} 条</small>
        </button>
      ))}
    </div>
  )
}

// Balance the two most frequent words on opposite sides of the centre.
// Each line can grow or wrap independently, including long identifiers.
const rows = [
  [8, 4, 10],
  [3, 0, 7],
  [6, 1, 2],
  [11, 5, 9],
]

// Reuse the leading keywords' colors in the quote, readout and plot.
const wordColors = ['var(--blue)', 'var(--violet)', 'var(--teal)', 'var(--rose)']

function textWidth(text: string) {
  return Array.from(text).reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 1 : 0.62), 0)
}

function WordCloud({
  words,
  active,
  original,
  onSelect,
}: {
  original: Term[]
  words: Term[]
  active: Term
  onSelect: (word: Term) => void
}) {
  const visible = words.slice(0, 12)
  if (words.includes(active) && !visible.includes(active)) visible[visible.length - 1] = active
  const peak = Math.max(...visible.map((t) => t.inputs), 1)
  return (
    <fieldset className="keyword-cloud" aria-label="常用关键词，字号随提及次数变化">
      {rows.map((row) => {
        const entries = row.filter((i) => visible[i])
        if (!entries.length) return null
        return (
          <div className="cloud-line" key={row[0]}>
            {entries.map((i) => {
              const word = visible[i]
              const ratio = word.inputs / peak
              return (
                <button
                  key={word.text}
                  type="button"
                  aria-pressed={active === word}
                  title={`${word.text} · ${number(word.inputs)} 条输入`}
                  aria-label={`${word.text}，${number(word.inputs)} 条输入`}
                  style={
                    {
                      '--word-ink': wordColors[original.indexOf(word)],
                      '--scale': Math.min(2.6 + ratio * 8.6, 29 / textWidth(word.text)),
                      '--weight': Math.round(430 + ratio * 215),
                    } as CSSProperties
                  }
                  onClick={() => onSelect(word)}
                >
                  {word.text}
                </button>
              )
            })}
          </div>
        )
      })}
    </fieldset>
  )
}

export function Words({ stats }: { stats: PromptStats }) {
  const [hidden, setHidden] = useState<string[]>([])
  const [selected, setSelected] = useState<Term>()
  const [more, setMore] = useState(false)
  const hideAction = useRef<HTMLButtonElement>(null)
  const restoreAction = useRef<HTMLButtonElement>(null)
  const filtered = visibleHistory(stats, hidden)
  const leaders = languageChange(filtered)
  const terms = [...filtered.phrases, ...filtered.words]
  const term = selected && terms.includes(selected) ? selected : terms[0]
  function choose(t: Term) {
    setSelected(t)
    setMore(false)
  }
  const { phrases, words } = filtered
  const isPhrase = phrases.includes(term)
  const options = phrases.length ? phrases : words
  const next = options[(options.indexOf(term) + 1) % options.length]
  return (
    <section id="words" className="report-block words" aria-label="常用语">
      <div className="words-head">
        <div className="folio" aria-hidden>
          常用语
        </div>
        {terms.length > 1 && (
          <button
            type="button"
            className="ghost all-terms"
            aria-haspopup="dialog"
            onClick={() => setMore(true)}
          >
            查看全部词句 <CaretRightIcon aria-hidden />
          </button>
        )}
      </div>
      {term ? (
        <div
          className={words.length ? 'word-spread' : 'word-spread solo'}
          style={
            {
              '--term-ink': wordColors[stats.words.indexOf(term)] ?? 'var(--blue)',
            } as CSSProperties
          }
        >
          <div className="word-reader">
            <div
              className="phrase-title"
              style={{ '--letters': textWidth(term.text) } as CSSProperties}
            >
              <h2 className="section-title" aria-live="polite">
                <span aria-hidden>“</span>
                <bdi key={term.text}>{term.text}</bdi>
                <span aria-hidden>”</span>
              </h2>
            </div>
            <div className="phrase-meta">
              <p>
                {term.days === term.inputs ? (
                  <>
                    有 <strong>{term.days}</strong> 天，你都{isPhrase ? '这么说过' : '提过这个词'}。
                  </>
                ) : (
                  <>
                    出现在 <strong>{term.days}</strong> 天的 <strong>{number(term.inputs)}</strong>{' '}
                    条输入里。
                  </>
                )}
              </p>
              {next && next !== term && (
                <button type="button" className="ghost" onClick={() => choose(next)}>
                  <ArrowsClockwiseIcon key={term.text} aria-hidden />
                  {isPhrase ? '换一句' : phrases.length ? '看短句' : '换个词'}
                </button>
              )}
            </div>
            <TermChart stats={stats} term={term} />
          </div>
          {words.length > 0 && (
            <div className="word-art">
              <WordCloud original={stats.words} words={words} active={term} onSelect={choose} />
              {leaders && (
                <p className="word-shift">
                  <span>
                    上半年最常提到<b>「{leaders[0]}」</b>，
                  </span>
                  <span>
                    下半年是<b>「{leaders[1]}」</b>。
                  </span>
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <h2 className="section-title" aria-live="polite">
          所有词句已隐藏
        </h2>
      )}
      <div className="privacy-row">
        <p className="fine">
          <LockSimpleIcon aria-hidden size={15} />共 {number(stats.inputs)} 条输入 · 海报不含词句
        </p>
        <div className="actions">
          {term && (
            <button
              ref={hideAction}
              type="button"
              className="ghost"
              onClick={() => {
                setHidden([...hidden, term.text])
                setSelected(undefined)
                requestAnimationFrame(() => {
                  if (!hideAction.current) restoreAction.current?.focus()
                })
              }}
            >
              <EyeSlashIcon aria-hidden /> 隐藏这项
            </button>
          )}
          {hidden.length > 0 && (
            <button
              ref={restoreAction}
              type="button"
              className="ghost"
              onClick={() => {
                setHidden([])
                requestAnimationFrame(() => hideAction.current?.focus())
              }}
            >
              恢复隐藏项
            </button>
          )}
        </div>
      </div>
      {more && (
        <Sheet title="全部词句" onClose={() => setMore(false)}>
          <TermGroup name="常用短句" values={phrases} active={term} onSelect={choose} />
          <TermGroup name="关键词" values={words} active={term} onSelect={choose} />
        </Sheet>
      )}
    </section>
  )
}
