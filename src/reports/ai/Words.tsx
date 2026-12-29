import { CaretDownIcon } from '@phosphor-icons/react'
import { type CSSProperties, useState } from 'react'
import type { PromptStats, Term } from '../../data/prompts.ts'
import { halfStats, monthlyScale, visibleHistory } from '../../language.ts'
import { number } from '../../report.ts'
import { Sheet } from '../../ui.tsx'

const months = Array.from({ length: 12 }, (_, i) => i + 1)

function description(stats: PromptStats, term: Term) {
  const [a, b] = halfStats(stats, term)
  const count =
    term.inputs === term.days
      ? `有 ${term.days} 天的输入提到过。`
      : `${term.days} 天里，有 ${number(term.inputs)} 条输入提到过。`
  if (
    a.percent === null ||
    b.percent === null ||
    a.total < 20 ||
    b.total < 20 ||
    Math.abs(a.percent - b.percent) < 5
  )
    return count
  return `${count}上半年占 ${Math.round(a.percent)}%，下半年占 ${Math.round(b.percent)}%。`
}

function TermChart({ stats, term }: { stats: PromptStats; term: Term }) {
  const [pick, setPick] = useState<number>()
  const scale = monthlyScale(stats)
  const ratio = stats.months.map((total, i) => (total ? (term.months[i] / total) * 100 : null))
  const month = pick ?? ratio.indexOf(Math.max(...ratio.map((p) => p ?? -1)))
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
      <div className="term-chart-title">
        <h3>每月提及比例</h3>
        <p aria-live="polite">
          <strong>
            {month + 1}月 · {percent(month)}
          </strong>
          <span>{count(month)}</span>
        </p>
      </div>
      <div className="term-chart-body">
        <div className="term-scale" aria-hidden>
          <span>{scale}%</span>
          <span>{scale / 2}%</span>
          <span>0</span>
        </div>
        <fieldset className="term-bars" aria-label="每月提及比例">
          {months.map((m, i) => {
            const v = ratio[i]
            return (
              <button
                type="button"
                key={m}
                onClick={() => setPick(i)}
                aria-pressed={i === month}
                aria-label={
                  v === null ? `${i + 1}月，无输入` : `${i + 1}月，${percent(i)}，${count(i)}`
                }
                disabled={v === null}
                style={{ '--level': `${((v ?? 0) / scale) * 100}%` } as CSSProperties}
              >
                {v === null ? (
                  <b>—</b>
                ) : (
                  <>
                    <b>{percent(i)}</b>
                    {v > 0 && <i />}
                  </>
                )}
                <span>
                  {i + 1}
                  <span>月</span>
                </span>
              </button>
            )
          })}
        </fieldset>
      </div>
      <p className="fine">同一条输入只计一次。横线表示当月没有有效输入。</p>
    </div>
  )
}

function TermGroup({
  name,
  values,
  active,
  onSelect,
  full = false,
}: {
  name: string
  values: Term[]
  active: Term
  onSelect: (term: Term) => void
  full?: boolean
}) {
  if (!values.length) return null
  const list = full ? values : values.slice(0, 3)
  if (!full && values.includes(active) && !list.includes(active)) list[2] = active
  return (
    <div className="term-group">
      <h3>{name}</h3>
      {list.map((t) => (
        <button key={t.text} type="button" aria-pressed={active === t} onClick={() => onSelect(t)}>
          <span>{t.text}</span>
          <small>{number(t.inputs)} 条</small>
        </button>
      ))}
    </div>
  )
}

export function Words({ stats }: { stats: PromptStats }) {
  const [hidden, setHidden] = useState<string[]>([])
  const [selected, setSelected] = useState<Term>()
  const [more, setMore] = useState(false)
  const filtered = visibleHistory(stats, hidden)
  const terms = [...filtered.phrases, ...filtered.words]
  const term = selected && terms.includes(selected) ? selected : terms[0]
  function choose(t: Term) {
    setSelected(t)
    setMore(false)
  }
  const lists = (full = false) => (
    <div className="term-lists">
      <TermGroup
        name="常用短句"
        values={filtered.phrases}
        active={term}
        onSelect={choose}
        full={full}
      />
      <TermGroup
        name="关键词"
        values={filtered.words}
        active={term}
        onSelect={choose}
        full={full}
      />
    </div>
  )
  return (
    <section id="words" className="report-block words" aria-label="常用语">
      {term ? (
        <>
          <h2 className="section-title">
            <span>「</span>
            {term.text}
            <span>」</span>
          </h2>
          <p className="section-intro">{description(stats, term)}</p>
          <div className="terms">
            <div>
              {lists()}
              {(filtered.phrases.length > 3 || filtered.words.length > 3) && (
                <button type="button" className="ghost all-terms" onClick={() => setMore(true)}>
                  查看全部词句 <CaretDownIcon aria-hidden />
                </button>
              )}
            </div>
            <TermChart stats={stats} term={term} />
          </div>
        </>
      ) : (
        <h2 className="section-title">已隐藏全部用词</h2>
      )}
      <div className="privacy-row">
        <p className="fine">共分析 {number(stats.inputs)} 条输入。分享图不包含用词。</p>
        <div className="actions">
          {term && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setHidden([...hidden, term.text])
                setSelected(undefined)
              }}
            >
              隐藏这项
            </button>
          )}
          {hidden.length > 0 && (
            <button type="button" className="ghost" onClick={() => setHidden([])}>
              恢复隐藏项
            </button>
          )}
        </div>
      </div>
      {more && (
        <Sheet title="全部词句" onClose={() => setMore(false)}>
          <div className="term-sheet">{lists(true)}</div>
        </Sheet>
      )}
    </section>
  )
}
