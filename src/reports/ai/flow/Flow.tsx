import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { number, type Report } from '../../../report.ts'
import {
  axisDates,
  createChart,
  dailyLeaders,
  dateIndex,
  type FlowChart,
  isSparse,
  peakObservation,
  shortDate,
  touchIndex,
} from './chart.ts'
import { paintBars, paintRiver, ridgeHeight } from './paint.ts'

import { SparseFlow } from './SparseFlow.tsx'

type Props = {
  from?: string
  report: Report
  through?: string
  partial?: boolean
  onDay: (isoDate: string) => void
  onMonth: (month: number) => void
  onPeaks: () => void
  onHelp: () => void
}
type Cursor = { index: number; mode: 'pin' | 'hover' | 'month' }

function River({ chart }: { chart: FlowChart }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const light = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!surface || !ctx) return
    ctx.clearRect(0, 0, surface.width, surface.height)
    paintRiver(ctx, surface.width, surface.height, chart)
    const glow = light.current
    const ambient = glow?.getContext('2d')
    if (glow && ambient) {
      ambient.clearRect(0, 0, glow.width, glow.height)
      ambient.drawImage(surface, 0, 0, glow.width, glow.height)
    }
  }, [chart])
  return (
    <>
      <canvas ref={light} width="760" height="260" className="flow-glow" />
      <canvas ref={canvas} width="3000" height="1024" className="flow-river" />
    </>
  )
}

function Bars({ chart, index, month }: { chart: FlowChart; index: number; month: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!surface || !ctx) return
    ctx.clearRect(0, 0, surface.width, surface.height)
    paintBars(ctx, surface.width, surface.height, chart, index, month)
  }, [chart, index, month])
  return (
    <div aria-hidden="true">
      <canvas ref={canvas} className="flow-bars" width="2920" height="216" />
    </div>
  )
}

export function Flow(props: Props) {
  const { report, through, from } = props
  const chart = useMemo(() => createChart(report, through, { from }), [report, through, from])
  if (isSparse(report))
    return <SparseFlow report={report} onDay={props.onDay} onHelp={props.onHelp} />
  if (!chart.calendar[chart.peak]?.tokens)
    return <p className="flow-empty">统计范围内没有用量记录。</p>
  return (
    <Timeline key={`${report.year}-${chart.available}-${chart.peak}`} {...props} chart={chart} />
  )
}

function Timeline({
  report,
  chart,
  partial,
  onDay,
  onMonth,
  onPeaks,
  onHelp,
}: Props & { chart: FlowChart }) {
  const { calendar, peak, months, available } = chart
  const leaders = useMemo(() => dailyLeaders(report), [report])
  const note = useMemo(
    () => (partial ? undefined : peakObservation(report, chart)),
    [report, chart, partial],
  )
  const [cursor, setCursor] = useState<Cursor | null>(null)
  const drag = useRef<{ pointer: number; previous: Cursor | null } | null>(null)
  const index = cursor?.index ?? peak
  const pinned = cursor?.mode === 'pin'
  const byMonth = cursor?.mode === 'month'
  const day = calendar[index]
  const month = months.find((m) => m.month === day.month) ?? months[0]
  const position = (byMonth ? month.start + month.available / 2 : index + 0.5) / calendar.length
  const style = {
    '--flow-pos': `${position * 100}%`,
    '--flow-offset': `${position * 100}cqw`,
    '--flow-ridge': `${ridgeHeight(chart, position) * 100}%`,
  } as CSSProperties

  const date = shortDate(day.date)
  const rounded = Math.round((report.halfTokens / report.total) * 100)
  const share = rounded === 100 && report.halfTokens < report.total ? '>99%' : `${rounded}%`
  const label = byMonth ? `${month.month}月` : date
  const value = byMonth ? month.tokens : day.tokens
  const amount = value ? `${number(value)} Tokens` : '无记录'
  const atPeak = day.tokens === calendar[peak].tokens
  const atPeakTie = useMemo(
    () => calendar.some((d, i) => i !== peak && d.tokens === calendar[peak].tokens),
    [calendar, peak],
  )
  const hint = byMonth
    ? `${month.days}天有记录`
    : atPeak && !report.aggregates
      ? atPeakTie
        ? '并列峰值'
        : '单日峰值'
      : ''
  const leader = leaders.get(day.date)
  function caption() {
    if (byMonth) {
      if (!month.days) return `${label}没有用量记录`
      const percent = (month.tokens / report.total) * 100
      const text =
        percent < 0.05
          ? '不到 0.1'
          : percent >= 99.95 && month.tokens < report.total
            ? '超过 99.9'
            : Number(percent.toFixed(1))
      return (
        <>
          <b>{label}</b> 占总用量的 {text}%
        </>
      )
    }
    if (!leader) return `${date}没有用量记录`
    if (index === peak && note)
      return (
        <>
          <b>{note.date}</b>的用量超过了整个<b>{note.month}月</b>。
        </>
      )
    if (leader.tied) return `${date}有多条明细并列最高。`
    return (
      <>
        <b>{leader.client}</b>
        <span className="flow-sep">·</span>
        {leader.model}
      </>
    )
  }
  function openDetails() {
    if (day.tokens && !byMonth) onDay(day.date)
    else onMonth(day.month)
  }
  function locate(event: PointerEvent<HTMLInputElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const i = dateIndex((event.clientX - bounds.left) / bounds.width, chart)
    return event.pointerType === 'touch' ? touchIndex(i, chart) : i
  }
  function pin(i: number) {
    setCursor({ mode: 'pin', index: Math.max(0, Math.min(available - 1, i)) })
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    const steps: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index - 1,
      ArrowUp: index + 1,
      Home: 0,
      End: available - 1,
      PageUp: index - 7,
      PageDown: index + 7,
    }
    if (event.key === 'Enter') openDetails()
    else if (event.key === 'Escape') setCursor(null)
    else if (Object.hasOwn(steps, event.key)) pin(steps[event.key])
    else return
    event.preventDefault()
  }
  function hoverDay(event: PointerEvent<HTMLInputElement>) {
    if (drag.current?.pointer === event.pointerId) pin(locate(event))
    else if (!pinned && event.pointerType === 'mouse') {
      const i = locate(event)
      if (cursor?.mode !== 'hover' || cursor.index !== i) setCursor({ index: i, mode: 'hover' })
    }
  }
  function resetHover() {
    if (!pinned && !drag.current) setCursor(null)
  }
  return (
    <div className="flow-chart">
      <div className="flow-timeline" style={style}>
        <div className="flow-wave" aria-hidden="true">
          <River chart={chart} />
          <div className="flow-guide" />
          <div className="flow-tip">
            <div>
              {label}
              {hint && <span>{hint}</span>}
            </div>
            <strong>
              {value ? (
                <>
                  {number(value)} <small>Tokens</small>
                </>
              ) : (
                '无记录'
              )}
            </strong>
          </div>
        </div>
        <Bars chart={chart} index={index} month={byMonth} />
        <input
          type="range"
          className="flow-scrub"
          aria-label="每日用量"
          aria-description="方向键选择日期，回车看明细，Esc 恢复峰值"
          min={1}
          max={available}
          step={1}
          value={index + 1}
          aria-valuetext={`${label}，${amount}${hint ? `，${hint}` : ''}`}
          onKeyDown={keyDown}
          onChange={(e) => {
            if (!drag.current) pin(e.currentTarget.valueAsNumber - 1)
          }}
          onDoubleClick={openDetails}
          onPointerLeave={resetHover}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return
            event.preventDefault()
            if (event.pointerType !== 'touch') event.currentTarget.focus({ preventScroll: true })
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { pointer: event.pointerId, previous: pinned ? cursor : null }
            pin(locate(event))
          }}
          onPointerMove={hoverDay}
          onPointerUp={(event) => {
            if (drag.current?.pointer === event.pointerId) drag.current = null
          }}
          onPointerCancel={(event) => {
            if (drag.current?.pointer !== event.pointerId) return
            setCursor(drag.current.previous)
            drag.current = null
          }}
        />
      </div>
      {months.length === 1 ? (
        <div className="flow-dates">
          {axisDates(chart).map((t) => (
            <button
              key={t.date}
              aria-label={`选择${shortDate(t.date)}`}
              type="button"
              style={{ left: `${100 * t.position}%` }}
              onClick={() => pin(t.index)}
            >
              {t.label}日
            </button>
          ))}
        </div>
      ) : (
        <div className="flow-months">
          {months.map((m) => (
            <button
              type="button"
              key={m.month}
              aria-label={`${m.month}月，${!m.available ? '超出统计范围' : m.days ? `${m.days} 天${report.aggregates ? '有记录' : '活跃'}，${number(m.tokens)} Tokens，查看明细` : '没有用量记录'}`}
              disabled={!m.available}
              data-current={m.month === day.month}
              style={{
                width: `${(100 * m.length) / calendar.length}%`,
                left: `${(100 * (m.start + m.length / 2)) / calendar.length}%`,
                zIndex: m.length < 15 ? 1 : 0,
              }}
              onPointerEnter={(e) => {
                if (!pinned && m.available && e.pointerType === 'mouse')
                  setCursor({ index: m.start + Math.floor(m.available / 2), mode: 'month' })
              }}
              onPointerLeave={resetHover}
              onClick={() => onMonth(m.month)}
            >
              {m.month}
              <span>月</span>
            </button>
          ))}
        </div>
      )}
      <div className="flow-status">
        <div className="flow-caption">
          <div className="flow-note">{caption()}</div>
          <button
            className="flow-read"
            type="button"
            aria-label={`查看${byMonth || !day.tokens ? `${day.month}月` : date}明细`}
            onClick={openDetails}
          >
            {byMonth || !day.tokens ? '当月明细' : '当日明细'}
            <Chevron />
          </button>
        </div>
        <div className="flow-actions">
          {pinned && (
            <button type="button" onClick={() => setCursor(null)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m8 4-5 5 5 5M4 9h10a6 6 0 1 1 0 12h-4" />
              </svg>
              {report.aggregates ? '重置日期' : '回到峰值'}
            </button>
          )}
          {report.days.length > 1 && !report.aggregates && (
            <button type="button" onClick={onPeaks}>
              最高的 {report.halfDays} 天占 {share}
              <Chevron />
            </button>
          )}
          <button
            className="flow-help"
            type="button"
            aria-label="统计说明"
            title="统计说明"
            onClick={onHelp}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 11v5m0-9v.5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m9 5 7 7-7 7" />
    </svg>
  )
}
