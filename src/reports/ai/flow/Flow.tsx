import {
  ArrowCounterClockwiseIcon,
  ArrowDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  InfoIcon,
  PlayIcon,
  StopIcon,
  WaveSineIcon,
} from '@phosphor-icons/react'
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ReportMotion } from '../../../motion.ts'
import { compact, number, type Report } from '../../../report.ts'
import { useButtonRow } from '../../../ui.tsx'
import {
  axisDates,
  createChart,
  dailyLeaders,
  dateIndex,
  type FlowChart,
  isSparse,
  monthArcs,
  peakObservation,
  shortDate,
  touchIndex,
} from './chart.ts'
import { Artwork, Bars, FlowMotion } from './FlowArt.tsx'
import { ridgeHeight } from './paint.ts'
import { SparseFlow } from './SparseFlow.tsx'

type Props = {
  motion: ReportMotion
  dark: boolean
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

export function Flow(props: Props) {
  const { report, through, from } = props
  const chart = useMemo(() => createChart(report, through, { from }), [report, through, from])
  if (isSparse(report))
    return (
      <SparseFlow dark={props.dark} report={report} onDay={props.onDay} onHelp={props.onHelp}>
        <FlowMotion motion={props.motion} dark={props.dark} />
      </SparseFlow>
    )
  if (!chart.calendar[chart.peak]?.tokens)
    return <p className="flow-empty">统计范围内没有用量记录。</p>
  return (
    <Timeline key={`${report.year}-${chart.available}-${chart.peak}`} {...props} chart={chart} />
  )
}

function Timeline({
  motion,
  dark,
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
  const [orbit, setOrbit] = useState(months.length > 1)
  const [cursor, setCursor] = useState<Cursor | null>(null)
  const drag = useRef<{
    pointer: number
    previous: Cursor | null
    startX: number
    startY: number
    dragging: boolean
  } | null>(null)
  const [replay, setReplay] = useState<number | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const frame = replay === null ? undefined : months[replay]
  const index = frame ? frame.start + Math.floor(frame.available / 2) : (cursor?.index ?? peak)
  const pinned = cursor?.mode === 'pin'
  const entry = calendar[pinned ? cursor.index : peak].month
  const chartMonthButton = useButtonRow(entry)
  const axisButton = useButtonRow(months.length > 1 ? entry : 0)
  const byMonth = !!frame || cursor?.mode === 'month'
  const day = calendar[index]
  const month = months.find((m) => m.month === day.month) ?? months[0]
  const position = (byMonth ? month.start + month.available / 2 : index + 0.5) / calendar.length
  // Replay is a temporary view. A pinned day is never overwritten by the timer.
  useEffect(() => {
    const element = stage.current?.querySelector('.flow-lights')
    if (replay === null || !element) return
    function stop() {
      setReplay(null)
    }
    if (!motion.playing) {
      stop()
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    observer.observe(element)
    document.addEventListener('visibilitychange', stop)
    const timer = window.setTimeout(() => {
      setReplay(replay + 1 < months.length ? replay + 1 : null)
    }, 1750)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', stop)
    }
  }, [replay, months, motion.playing])
  const style = {
    '--month-start': `${(100 * month.start) / calendar.length}%`,
    '--month-width': `${(100 * month.length) / calendar.length}%`,
    '--arc-start': `${month.start / calendar.length}turn`,
    '--arc-width': `${month.length / calendar.length}turn`,
    '--current-ink': `var(--month-${day.month})`,
    '--flow-pos': `${position * 100}%`,
    '--flow-offset': `${position * 100}cqw`,
    '--flow-ridge': ridgeHeight(chart, position),
    '--angle': `${position}turn`,
    '--size': Math.max(10, number(byMonth ? month.tokens : day.tokens).length),
  } as CSSProperties

  const date = shortDate(day.date)
  const rounded = Math.round((report.halfTokens / report.total) * 100)
  const share = rounded === 100 && report.halfTokens < report.total ? '>99%' : `${rounded}%`
  const label = byMonth ? `${month.month}月` : date
  const value = byMonth ? month.tokens : day.tokens
  const amount = value ? `${number(value)} Tokens` : '无记录'
  const longValue = number(value).length > 12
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
      if (!month.days) return '本月无记录'
      const percent = (month.tokens / report.total) * 100
      const text =
        percent < 0.05
          ? '不到 0.1'
          : percent >= 99.95 && month.tokens < report.total
            ? '超过 99.9'
            : Number(percent.toFixed(1))
      return (
        <>
          用量占比 <b>{text}%</b>
        </>
      )
    }
    if (!leader) return '当天无记录'
    if (index === peak && note)
      return (
        <>
          单日用量超过 <b>{note.month}月</b>总量
        </>
      )
    if (leader.tied) return '多条明细并列最高'
    return (
      <>
        <b>{leader.client}</b>
        <span className="flow-sep">·</span>
        {leader.model}
      </>
    )
  }
  function openDetails() {
    setReplay(null)
    if (day.tokens && !byMonth) onDay(day.date)
    else onMonth(day.month)
  }
  function locate(event: PointerEvent<HTMLElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    const polar = event.currentTarget.dataset.orbit
    if (polar && Math.hypot(x - 0.5, y - 0.5) < 0.18) return index
    const i = dateIndex(polar ? (1 + Math.atan2(x - 0.5, 0.5 - y) / (2 * Math.PI)) % 1 : x, chart)
    return event.pointerType === 'touch' ? touchIndex(i, chart) : i
  }
  function pin(i: number) {
    setReplay(null)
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
    else if (event.key === 'Escape') {
      if (frame) setReplay(null)
      else setCursor(null)
    } else if (Object.hasOwn(steps, event.key)) pin(steps[event.key])
    else return
    event.preventDefault()
  }
  function hoverDay(event: PointerEvent<HTMLElement>) {
    const gesture = drag.current
    if (gesture?.pointer === event.pointerId) {
      if (!gesture.dragging) {
        const dx = Math.abs(event.clientX - gesture.startX)
        if (dx < 6 || dx <= Math.abs(event.clientY - gesture.startY)) return
        gesture.dragging = true
      }
      pin(locate(event))
    } else if (!frame && !pinned && event.pointerType === 'mouse') {
      const i = locate(event)
      if (cursor?.mode !== 'hover' || cursor.index !== i) setCursor({ index: i, mode: 'hover' })
    }
  }
  function resetHover() {
    if (!pinned && !drag.current) setCursor(null)
  }
  function monthEvents(m: FlowChart['months'][number]) {
    function preview() {
      if (!frame && !pinned && m.available)
        setCursor({ index: m.start + Math.floor(m.available / 2), mode: 'month' })
    }
    return {
      onPointerEnter: (event: PointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === 'mouse') preview()
      },
      onPointerLeave: resetHover,
      onFocus: preview,
      onBlur: resetHover,
      onClick: () => {
        setReplay(null)
        onMonth(m.month)
      },
    }
  }
  const pointer = {
    onPointerLeave: resetHover,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0) return
      event.preventDefault()
      if (event.pointerType !== 'touch') event.currentTarget.focus({ preventScroll: true })
      event.currentTarget.setPointerCapture(event.pointerId)
      const direct = event.pointerType !== 'touch'
      drag.current = {
        pointer: event.pointerId,
        previous: pinned ? cursor : null,
        startX: event.clientX,
        startY: event.clientY,
        dragging: direct,
      }
      // Defer touch until tap or horizontal intent. A vertical pan scrolls the page.
      if (direct) pin(locate(event))
    },
    onPointerMove: hoverDay,
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const gesture = drag.current
      if (gesture?.pointer !== event.pointerId) return
      if (
        gesture.dragging ||
        Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 10
      ) {
        pin(locate(event))
      }
      drag.current = null
    },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => {
      if (drag.current?.pointer !== event.pointerId) return
      setCursor(drag.current.previous)
      drag.current = null
    },
  }
  const arcs = useMemo(() => monthArcs(chart), [chart])
  return (
    <div className="flow-chart">
      <div
        ref={stage}
        className="flow-visual"
        data-month={byMonth}
        data-framed={
          months.length > 1 && (months.length !== 12 || months.some((m) => m.length < 28))
        }
        data-replay={!!frame}
        data-layout={orbit ? 'orbit' : 'wave'}
        style={style}
      >
        {months.length > 1 && (
          <fieldset className="segments flow-modes" aria-label="概览视图">
            <button
              type="button"
              aria-pressed={orbit}
              aria-label="切换到年轮图"
              title="年轮 · 比较各月用量"
              onClick={() => setOrbit(true)}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <circle cx="12" cy="12" r="5" />
                <circle
                  cx="12"
                  cy="12"
                  r="9.5"
                  strokeDasharray="22 5 9 4 14 6"
                  transform="rotate(-90 12 12)"
                />
              </svg>
              年轮
            </button>
            <button
              type="button"
              aria-pressed={!orbit}
              aria-label="切换到流线图"
              title="流线 · 看用量起伏"
              onClick={() => setOrbit(false)}
            >
              <WaveSineIcon size={18} aria-hidden />
              流线
            </button>
          </fieldset>
        )}
        <FlowMotion
          motion={motion}
          position={position}
          chart={chart}
          focus={cursor ? position : undefined}
          orbit={orbit}
          dark={dark}
        />
        <div className={orbit ? 'orbit' : 'flow-wave'}>
          <Artwork chart={chart} orbit={orbit} dark={dark} />
          <input
            type="range"
            className="flow-scrub"
            aria-label="每日用量"
            data-orbit={orbit ? 'true' : undefined}
            aria-description={`方向键选择日期，回车看明细，Esc ${report.aggregates ? '重置日期' : '恢复峰值'}`}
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
            {...pointer}
          />
          {orbit ? (
            <>
              <svg
                className="orbit-arcs"
                viewBox="-500 -500 1000 1000"
                aria-hidden="true"
                fill="none"
                strokeWidth={10}
              >
                {arcs.map(({ month, start, span, length }) => (
                  <g
                    key={month}
                    data-selected={byMonth && month === day.month}
                    transform={`rotate(${start * 360 - 90})`}
                    style={
                      {
                        '--month-ink': `var(--month-${month})`,
                        '--order': month,
                        '--length': length,
                      } as CSSProperties
                    }
                  >
                    <circle
                      r={440}
                      pathLength={1}
                      strokeDasharray={`${span} 1`}
                      stroke="var(--line)"
                    />
                    {length > 0 && (
                      <circle
                        className="month-ink"
                        r={440}
                        pathLength={1}
                        strokeDasharray={`${length} 1`}
                        stroke="var(--month-ink)"
                      />
                    )}
                  </g>
                ))}
              </svg>
              <div className="needle" aria-hidden />
              <button
                type="button"
                className="orbit-core"
                onClick={openDetails}
                aria-label={`${label}，${amount}，查看明细`}
              >
                <span>{hint || (pinned ? '已锁定' : '每日用量')}</span>
                <strong>{byMonth ? label : day.date.slice(5).replace('-', ' / ')}</strong>
                <b className={longValue ? 'orbit-exact' : undefined}>
                  {value ? number(value) : '无记录'}
                </b>
                {longValue && <b className="orbit-compact">约 {compact(value, 1)}</b>}
                <small>{value ? 'Tokens' : '当月明细'}</small>
              </button>
              {months.length > 1 &&
                months.map((m, i) => {
                  const angle = arcs[i].label * 2 * Math.PI
                  return (
                    <button
                      type="button"
                      className="orbit-month"
                      key={m.month}
                      {...chartMonthButton(m.month)}
                      aria-label={`查看${m.month}月明细`}
                      data-current={m.month === day.month}
                      style={{
                        left: `${50 + 47.5 * Math.sin(angle)}%`,
                        top: `${50 - 47.5 * Math.cos(angle)}%`,
                      }}
                      {...monthEvents(m)}
                    >
                      {String(m.month).padStart(2, '0')}
                    </button>
                  )
                })}
            </>
          ) : (
            <>
              {months.length > 1 && (
                <div className="wave-axis">
                  {months.map((m) => (
                    <button
                      type="button"
                      key={m.month}
                      {...chartMonthButton(m.month)}
                      data-current={day.month === m.month}
                      aria-label={`查看${m.month}月明细`}
                      {...monthEvents(m)}
                      style={
                        {
                          flexBasis: `${(100 * m.length) / calendar.length}%`,
                          '--start': `${(100 * m.start) / calendar.length}%`,
                        } as CSSProperties
                      }
                    >
                      {m.month}
                      <span>月</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flow-guide" />
              <div className="flow-tip" aria-hidden="true">
                <div>
                  {label}
                  {hint && <span>{hint}</span>}
                </div>
                <strong>{amount}</strong>
              </div>
            </>
          )}
        </div>
        {months.length > 1 && (
          <div className="flow-key" aria-hidden="true">
            {orbit ? (
              <>
                <i />
                外圈 · 月用量
              </>
            ) : (
              <>
                <WaveSineIcon size={18} />
                平滑趋势
              </>
            )}
          </div>
        )}
        {months.length > 1 && motion.playing && (
          <button
            type="button"
            className="month-replay"
            onClick={() => setReplay(frame ? null : 0)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setReplay(null)
            }}
          >
            {frame ? (
              <StopIcon size={14} weight="fill" aria-hidden />
            ) : (
              <PlayIcon size={14} weight="fill" aria-hidden />
            )}
            {frame ? '结束回放' : '逐月回放'}
          </button>
        )}
      </div>
      <div className="observation" data-month={byMonth} style={style}>
        {orbit && (
          <div className="orbit-reading" aria-hidden>
            {hint} {amount}
          </div>
        )}
        <div className="readout">
          <span className="flow-day">{label}</span>
          <div
            className="flow-note"
            data-fact={byMonth || !leader || (index === peak && !!note) || leader.tied}
          >
            {caption()}
          </div>
          <button
            type="button"
            title="前一天"
            aria-label="前一天"
            disabled={index === 0}
            onClick={() => pin(index - 1)}
          >
            <CaretLeftIcon />
          </button>
          <button
            type="button"
            title="后一天"
            aria-label="后一天"
            disabled={index === available - 1}
            onClick={() => pin(index + 1)}
          >
            <CaretRightIcon />
          </button>
        </div>
        <div className="flow-timeline" {...pointer}>
          {months.map((m) => (
            <i
              aria-hidden
              key={m.month}
              style={{ left: `${(100 * m.start) / calendar.length}%` }}
            />
          ))}
          <Bars chart={chart} index={index} month={byMonth} dark={dark} />
        </div>
        {months.length === 1 ? (
          <div className="flow-dates">
            {axisDates(chart).map((t, i) => (
              <button
                key={t.date}
                {...axisButton(i)}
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
                {...axisButton(m.month)}
                aria-label={`${m.month}月，${!m.available ? '超出统计范围' : m.days ? `${m.days} 天${report.aggregates ? '有记录' : '活跃'}，${number(m.tokens)} Tokens，查看明细` : '没有用量记录'}`}
                disabled={!m.available}
                data-current={m.month === day.month}
                style={{
                  flexBasis: `${(100 * m.length) / calendar.length}%`,
                }}
                {...monthEvents(m)}
              >
                {m.month}
                <span>月</span>
              </button>
            ))}
          </div>
        )}
        <div className="flow-status">
          <div className="flow-actions">
            {!frame && pinned && (
              <button type="button" onClick={() => setCursor(null)}>
                <ArrowCounterClockwiseIcon aria-hidden />
                {report.aggregates ? '重置日期' : '回到峰值'}
              </button>
            )}
            {(frame || !pinned) && report.days.length > 1 && !report.aggregates && (
              <button type="button" onClick={onPeaks}>
                用量最高的 {report.halfDays} 天占 {share}
                <ArrowDownIcon aria-hidden />
              </button>
            )}
            <button
              className="flow-help"
              aria-haspopup="dialog"
              type="button"
              aria-label="统计说明"
              title="统计说明"
              onClick={onHelp}
            >
              <InfoIcon aria-hidden />
            </button>
          </div>
          <button
            className="flow-read"
            type="button"
            aria-label={`查看${byMonth || !day.tokens ? `${day.month}月` : date}明细`}
            onClick={openDetails}
          >
            {byMonth || !day.tokens ? '当月明细' : '当日明细'}
            <ArrowDownIcon aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}
