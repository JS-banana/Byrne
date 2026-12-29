import { ArrowUpIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { compact, number, type Report } from '../../report.ts'
import { shortDate } from './flow/chart.ts'
import { milestones, runningTotal } from './milestones.ts'

type Props = { report: Report; from?: string; through?: string; onDay: (date: string) => void }
export function Milestones({ report, from, through, onDay }: Props) {
  const [highlight, setHighlight] = useState('')
  const events = useMemo(() => milestones(report), [report])
  const { half, points, path } = useMemo(
    () => runningTotal(report, from, through),
    [report, from, through],
  )
  if (events.length < 2 || report.days.length < 3) return null
  const current = points.find((p) => p.date === highlight) ?? half
  const start = from ?? `${report.year}-01-01`
  const end = through ?? `${report.year}-12-31`
  const includeDate = (date: string) =>
    date === half.date || events.some((event) => date === event.date)
  return (
    <section aria-labelledby="moments-title" className="report-block" id="milestones">
      <h2 id="moments-title" className="section-title">
        {shortDate(half.date)}，累计用量达到一半
      </h2>
      <p className="section-intro">
        按日期累加，到第 {half.count} 个活跃日，共用了 {number(half.sum)} Tokens。
      </p>
      <div className="year-end">
        <div className="progress-figure">
          <div className="progress-caption">
            <time dateTime={current.date}>{shortDate(current.date)}</time>
            <strong>累计 {compact(current.sum, 2)} Tokens</strong>
          </div>
          <div className="progress-path" aria-hidden="true">
            <span className="progress-mid">50%</span>
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
              <defs>
                <linearGradient id="year-stroke">
                  <stop stopColor="var(--c1)" />
                  <stop offset=".3" stopColor="var(--mint)" />
                  <stop offset=".6" stopColor="var(--c6)" />
                  <stop offset=".86" stopColor="var(--c10)" />
                  <stop offset="1" stopColor="var(--c12)" />
                </linearGradient>
                <linearGradient id="year-wash" x1="0" x2="0" y1="0" y2="100%">
                  <stop stopColor="var(--c6)" stopOpacity=".19" />
                  <stop offset="1" stopColor="var(--c1)" stopOpacity=".02" />
                </linearGradient>
              </defs>
              <path d={`${path}V100Z`} fill="url(#year-wash)" />
              <path
                d={path}
                stroke="url(#year-stroke)"
                strokeWidth="2"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {points
              .filter((p) => includeDate(p.date))
              .map((p) => (
                <i
                  key={p.date}
                  data-current={p.date === current.date}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                />
              ))}
          </div>
          <div className="year-range">
            <span>{shortDate(start)}</span>
            <span>{shortDate(end)}</span>
          </div>
        </div>
        <ol className="moments" onPointerLeave={() => setHighlight('')}>
          {events.map(({ date, title, body }) => (
            <li key={date}>
              <button
                type="button"
                onFocus={() => setHighlight(date)}
                onBlur={() => setHighlight('')}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHighlight(date)
                }}
                onClick={() => onDay(date)}
                data-current={current.date === date}
                aria-label={`${shortDate(date)}，${title}，${body}，查看当日明细`}
              >
                <time dateTime={date}>{date.slice(5).replace('-', '.')}</time>
                <span className="moment-title">
                  {title}
                  <small>{body}</small>
                </span>
                <ArrowUpIcon aria-hidden size={18} />
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
