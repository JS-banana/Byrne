import { ArrowUpIcon, CaretRightIcon } from '@phosphor-icons/react'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'
import { type Group, type Metric, type Month, number } from '../../../report.ts'
import { useButtonRow } from '../../../ui.tsx'
import { columnScale } from './model.ts'
import { trendTracks } from './trends.ts'

interface Props {
  groups: Group[]
  description: string
  marks: number[]
  months: Month[]
  maxima: number[]
  total: number
  combined: boolean
  metric: Metric
  scope: string
  noun: string
  onRank: (month: number) => void
  onMonth: (month: number) => void
}
const seriesColors = [
  'var(--teal)',
  'var(--violet)',
  'var(--vermilion)',
  'var(--blue)',
  'var(--rose)',
  'var(--ochre)',
]

// Join adjacent monthly readings only. Gaps keep their own empty column.
function Profile({ points }: { points: { height: number }[] }) {
  const line = points
    .map(({ height }, index) => {
      if (!height) return ''
      return `${points[index - 1]?.height ? 'L' : 'M'}${index + 0.5},${1 - height}`
    })
    .join('')
  return (
    <svg
      className="trend-profile"
      aria-hidden
      viewBox={`0 0 ${points.length} 1`}
      preserveAspectRatio="none"
    >
      <path d={line} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function SeriesMark({ index }: { index: number }) {
  return (
    <svg
      className="series-mark"
      viewBox="-24 -24 48 48"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
    >
      {Array.from({ length: 12 }, (_, i) => i * 15).map((angle) => (
        <ellipse key={angle} rx={4 + index * 2.5} ry="21" transform={`rotate(${angle})`} />
      ))}
    </svg>
  )
}

export function Trends({
  groups,
  description,
  months,
  metric,
  scope,
  noun,
  onRank,
  onMonth,
  marks,
  total,
  combined,
  maxima,
}: Props) {
  const [pick, setPick] = useState(0)
  const [hover, setHover] = useState(0)
  const monthButtons = useRef<HTMLFieldSetElement>(null)
  const monthButton = useButtonRow(pick || months[0]?.month)
  function clear() {
    setPick(0)
    setHover(0)
  }
  function select(m: number) {
    setHover(0)
    setPick(pick === m ? 0 : m)
  }
  function interaction(m: number) {
    return {
      onClick: () => select(m),
      // Restoring focus after "查看全年" can scroll a cell under a stationary
      // pointer. Only actual pointer movement should start a fresh preview.
      onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
        if (!pick && e.pointerType === 'mouse') setHover(m)
      },
      onPointerLeave: () => setHover(0),
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === 'Escape') clear()
      },
      'aria-pressed': pick === m,
    }
  }
  const month = pick || hover
  const { rows, high } = trendTracks(groups, months, metric, maxima)
  const single = months.filter((m) => m.days).length === 1
  const days = metric === 'days'
  const scale = columnScale(high, metric)
  const label = (n: number) => (n ? `${number(n)} ${days ? '天' : 'Tokens'}` : '无记录')
  const active = months.find((m) => m.month === pick)
  const denominator = month ? (months.find((m) => m.month === month)?.tokens ?? 0) : total
  const title = month ? `${month}月` : scope
  return (
    <>
      <div
        className={single ? 'tracks one-track' : 'tracks'}
        data-wide={!days && groups.some((group) => group.tokens >= 1e11)}
        style={{ '--months': months.length } as CSSProperties}
      >
        {!single && (
          <>
            <div className="tracks-captions">
              <span>{days ? noun : `月用量（${scale.unit}）`}</span>
              <span>
                {title}
                {days ? (combined ? '记录天数' : '活跃天数') : '用量（Tokens）'}
              </span>
            </div>
            <fieldset
              ref={monthButtons}
              className="track-months"
              aria-label={`选择${noun}对比月份`}
              aria-description="左右键移动，回车或空格选择月份，Esc 查看全部月份"
            >
              {months.map(({ month: m, days: activeDays }) => {
                const names = rows
                  .map(({ group }) => `${group.name} ${label(group.months[m - 1][metric])}`)
                  .join('，')
                return (
                  <button
                    type="button"
                    key={m}
                    aria-label={`${m}月，${activeDays ? names : '无记录'}`}
                    data-active={month === m}
                    {...monthButton(m)}
                    {...interaction(m)}
                  >
                    <span>
                      {m}
                      <span>月</span>
                    </span>
                  </button>
                )
              })}
            </fieldset>
          </>
        )}
        {rows.map(({ points, group }, i) => {
          const period = month ? group.months[month - 1] : group
          const value = period[metric]
          const share = denominator ? (period.tokens / denominator) * 100 : 0
          const percent =
            share < 0.05
              ? '<0.1'
              : share >= 99.95 && period.tokens < denominator
                ? '>99.9'
                : String(+share.toFixed(1))
          return (
            <div
              key={group.name}
              className="track"
              style={{ '--series': seriesColors[marks[i]] } as CSSProperties}
            >
              <div className="track-name">
                <SeriesMark index={marks[i]} />
                <bdi>{group.name}</bdi>
                <small>
                  {!value
                    ? '暂无记录'
                    : days
                      ? `用量占比 ${percent}%`
                      : `${combined ? '记录' : '活跃'} ${period.days} 天`}
                </small>
              </div>
              {single ? (
                <div className="single-bar">
                  <i className="track-fill" style={{ width: `${(group[metric] / high) * 100}%` }} />
                </div>
              ) : (
                <div className="track-strips">
                  <Profile points={points} />
                  {/* Cells repeat their column action. Keyboard users enter at the month header. */}
                  {points.map((p, column) => (
                    <button
                      type="button"
                      tabIndex={-1}
                      key={p.month}
                      className="track-cell"
                      data-focus={month === p.month}
                      {...interaction(p.month)}
                      aria-label={`${group.name}，${p.month}月，${label(p.value)}${p.lead ? '，当月最高' : ''}`}
                    >
                      <span className="track-column">
                        {p.value > 0 && (
                          <i
                            data-lead={p.lead}
                            style={
                              {
                                height: `${100 * p.height}%`,
                                '--stop': (column + 0.5) / points.length,
                              } as CSSProperties
                            }
                          />
                        )}
                      </span>
                      <span className="cell-label">{scale.text(p.value)}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className={days ? 'track-number' : 'track-number volume'}>
                {month > 0 && <small>{title}</small>}
                <strong>{value ? number(value) : '—'}</strong>
                {value > 0 && <span>{days ? ' 天' : ' Tokens'}</span>}
              </div>
            </div>
          )
        })}
      </div>
      <div className="track-footer">
        {pick > 0 ? (
          <div className="track-choice">
            <span>已选 {pick} 月</span>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                monthButtons.current
                  ?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
                  ?.focus()
                clear()
              }}
            >
              查看{scope}
            </button>
          </div>
        ) : (
          <div className="track-key fine">
            {!single && <span className="track-leading">当月最高</span>}
            {days && groups.length > 1 && <span>天数按{noun}分别统计</span>}
            {description && <span>{description}</span>}
          </div>
        )}
        <div className="actions">
          {active?.days ? (
            <button type="button" className="ghost" onClick={() => onMonth(pick)}>
              查看{pick}月明细 <ArrowUpIcon aria-hidden />
            </button>
          ) : null}
          {active && !active.days ? (
            <span className="fine" role="status">
              {pick}月无用量记录
            </span>
          ) : (
            <button
              type="button"
              className="ghost"
              aria-haspopup="dialog"
              onClick={() => onRank(pick)}
            >
              {pick ? `${pick}月排名` : '完整排名'} <CaretRightIcon aria-hidden />
            </button>
          )}
        </div>
      </div>
    </>
  )
}
