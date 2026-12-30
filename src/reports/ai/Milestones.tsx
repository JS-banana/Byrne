import { ArrowUpIcon } from '@phosphor-icons/react'
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { number, type Report } from '../../report.ts'
import { shortDate } from './flow/chart.ts'
import { milestones, runningTotal } from './milestones.ts'

type Point = ReturnType<typeof runningTotal>['points'][number]

function DateFlag({ current, points }: { current: Point; points: Point[] }) {
  const flag = useRef<HTMLTimeElement>(null)
  const [widthPercent, setWidthPercent] = useState(36)
  useEffect(() => {
    const label = flag.current
    const plot = label?.closest('.progress-path')
    if (!plot || !label) return
    const resize = new ResizeObserver(() => {
      if (plot.clientWidth) setWidthPercent(((label.offsetWidth + 10) / plot.clientWidth) * 100)
    })
    resize.observe(plot)
    resize.observe(label)
    return () => resize.disconnect()
  }, [])

  // The line only rises. Near the left edge, clear the steps ahead of the flag.
  const left = current.x >= widthPercent
  const last = left ? current : (points.findLast((p) => p.x <= current.x + widthPercent) ?? current)
  return (
    <div
      className="progress-cursor"
      aria-hidden
      style={
        {
          left: `${current.x}%`,
          top: `${current.y}%`,
          '--rise': `${current.y - last.y}cqh`,
        } as CSSProperties
      }
    >
      <time ref={flag} dateTime={current.date} data-left={left}>
        {shortDate(current.date)}
      </time>
    </div>
  )
}

type Props = { report: Report; from?: string; through?: string; onDay: (date: string) => void }
export function Milestones({ report, from, through, onDay }: Props) {
  const [highlight, setHighlight] = useState('')
  const [picked, setPicked] = useState<number>()
  const previous = useRef<number | undefined>(undefined)
  const events = useMemo(() => milestones(report), [report])
  const { half, points, path } = useMemo(
    () => runningTotal(report, from, through),
    [report, from, through],
  )
  const ticks = useMemo(() => points.map((p) => `M${p.x.toFixed(4)} 100v-2.5`).join(''), [points])
  if (events.length < 2 || report.days.length < 3) return null
  const current = points.find((p) => p.date === highlight) ?? points[(picked ?? half.count) - 1]
  function locate(input: HTMLInputElement, clientX: number) {
    const bounds = input.getBoundingClientRect()
    const x = ((clientX - bounds.left) / bounds.width) * 100
    return points.reduce((best, point) =>
      Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best,
    )
  }
  const start = from ?? `${report.year}-01-01`
  const end = through ?? `${report.year}-12-31`
  const amount = number(current.sum)
  return (
    <section aria-labelledby="moments-title" className="report-block" id="milestones">
      <div className="folio" aria-hidden>
        年度节点
      </div>
      <div className="moment-heading">
        <h2 id="moments-title" className="section-title">
          <span>
            第 <b>{half.count}</b> 个活跃日，
          </span>
          <span>{half.sum === report.total / 2 ? '用量正好一半' : '用量过半'}</span>
        </h2>
        <button
          type="button"
          className="progress-caption"
          aria-label={`${shortDate(current.date)}，累计 ${amount} Tokens，查看当日明细`}
          onClick={() => onDay(current.date)}
        >
          <span className="progress-amount">
            <time dateTime={current.date}>截至 {shortDate(current.date)}</time>
            {/* Reserve the widest reading so scrubbing never moves the plot. */}
            <span aria-hidden>
              累计 <strong>{number(report.total)}</strong> Tokens
            </span>
            <span>
              累计 <strong>{amount}</strong> Tokens
            </span>
          </span>
          <span>
            当日明细 <ArrowUpIcon aria-hidden />
          </span>
        </button>
      </div>
      <div className="progress-figure">
        <div
          className="progress-path"
          style={{ '--remaining': `${100 - current.x}%` } as CSSProperties}
        >
          <span className="progress-mid" aria-hidden data-right={half.x < 18 || current.x < 18}>
            50%
          </span>
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="year-stroke" x2="1">
                <stop stopColor="var(--azure)" />
                <stop offset=".42" stopColor="var(--action)" />
                <stop offset="1" stopColor="var(--violet)" />
              </linearGradient>
              <linearGradient id="year-fade" x2="0" y2="1">
                <stop stopColor="var(--violet)" stopOpacity=".17" />
                <stop offset=".65" stopColor="var(--action)" stopOpacity=".1" />
                <stop offset="1" stopColor="var(--action)" stopOpacity=".01" />
              </linearGradient>
              <path
                id="year-line"
                d={path}
                strokeWidth="2.25"
                strokeLinejoin="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path id="year-area" d={`${path}V100Z`} fill="url(#year-fade)" />
            </defs>
            <use href="#year-area" className="year-fill" opacity=".35" />
            <use href="#year-line" stroke="var(--muted)" opacity=".65" />
            <g className="year-trace">
              <use href="#year-area" className="year-fill year-elapsed" />
              <use href="#year-line" stroke="url(#year-stroke)" />
            </g>
            <path
              className="year-ticks"
              d={ticks}
              stroke="var(--action)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points
            .filter((p) => events.some((event) => p.date === event.date))
            .map((p) => (
              <i
                key={p.date}
                aria-hidden
                data-current={p.date === current.date}
                style={{ left: `${p.x}%`, top: `${p.y}%`, '--date': p.x / 100 } as CSSProperties}
              />
            ))}
          <DateFlag current={current} points={points} />
          <input
            type="range"
            className="progress-scrub"
            min={1}
            max={points.length}
            value={current.count}
            aria-label="按活跃日查看累计用量"
            aria-description="方向键选择活跃日，回车查看明细，Esc 回到累计过半日"
            aria-valuetext={`${shortDate(current.date)}，累计 ${amount} Tokens`}
            onChange={(e) => setPicked(e.currentTarget.valueAsNumber)}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return
              e.preventDefault()
              previous.current = picked
              setHighlight('')
              e.currentTarget.setPointerCapture(e.pointerId)
              e.currentTarget.focus({ preventScroll: true })
              setPicked(locate(e.currentTarget, e.clientX).count)
            }}
            onPointerMove={(e) => {
              if (!e.isPrimary) return
              const nearest = locate(e.currentTarget, e.clientX)
              if (e.currentTarget.hasPointerCapture(e.pointerId)) setPicked(nearest.count)
              else if (!picked && e.pointerType === 'mouse') setHighlight(nearest.date)
            }}
            onPointerCancel={(e) => {
              if (e.isPrimary) setPicked(previous.current)
            }}
            onPointerLeave={() => setHighlight('')}
            onKeyDown={(e) => {
              setHighlight('')
              if (e.key === 'Enter') onDay(current.date)
              if (e.key === 'Escape') setPicked(undefined)
            }}
          />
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
              onClick={() => {
                setPicked(points.find((point) => point.date === date)?.count)
                onDay(date)
              }}
              data-current={current.date === date}
              aria-label={`${shortDate(date)}，${title}，${body}，查看当日明细`}
            >
              <time dateTime={date}>{date.slice(5).replace('-', '.')}</time>
              <span className="moment-title">
                {title}
                <small>{body}</small>
              </span>
              <ArrowUpIcon aria-hidden size={17} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
