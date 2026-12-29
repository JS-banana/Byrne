import { ArrowUpIcon, CaretRightIcon } from '@phosphor-icons/react'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useState } from 'react'
import { compact, type Group, type Metric, type Month, number } from '../../../report.ts'
import { columnScale } from './model.ts'
import { trendTracks } from './trends.ts'

interface Props {
  groups: Group[]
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
const colors = ['var(--c4)', 'var(--c6)', 'var(--c10)', 'var(--c1)', 'var(--c12)', 'var(--c11)']

export function Trends({
  groups,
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
  function select(m: number) {
    setHover(0)
    setPick(pick === m ? 0 : m)
  }
  function interaction(m: number) {
    return {
      onClick: () => select(m),
      onPointerEnter: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.pointerType === 'mouse') setHover(m)
      },
      onPointerLeave: () => setHover(0),
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === 'Escape') {
          setPick(0)
          setHover(0)
        }
      },
      'aria-pressed': pick === m,
    }
  }
  const month = hover || pick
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
        style={{ '--months': months.length } as CSSProperties}
      >
        {!single && (
          <>
            <div className="tracks-captions">
              <span>{noun}</span>
              <span>
                {title}
                {days ? (combined ? '记录天数' : '活跃天数') : '用量'}
              </span>
            </div>
            <fieldset className="track-months" aria-label={`${noun}月度趋势`}>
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
              style={{ '--series': colors[marks[i]] } as CSSProperties}
            >
              <div className="track-name">
                <bdi>{group.name}</bdi>
                <small>
                  {!value
                    ? '暂无记录'
                    : days
                      ? `占${month ? '当月' : '总'}用量 ${percent}%`
                      : `${month ? '当月' : scope}${combined ? '记录' : '活跃'} ${period.days} 天`}
                </small>
              </div>
              {single ? (
                <div className="single-bar">
                  <i className="track-fill" style={{ width: `${(group[metric] / high) * 100}%` }} />
                </div>
              ) : (
                <div className="track-strips">
                  {/* Each cell repeats its column header action. The header is
                      the keyboard path, so a six-row chart still takes 12 tabs. */}
                  {points.map((p) => (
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
                          <i data-lead={p.lead} style={{ height: `${100 * p.height}%` }} />
                        )}
                      </span>
                      <span className="cell-label">
                        {days ? scale.text(p.value) : p.value ? compact(p.value, 1) : '—'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div className="track-number">
                {!single && <small>{title}</small>}
                <strong>{value ? number(value) : '—'}</strong>
                {value > 0 && <span>{days ? ' 天' : ' Tokens'}</span>}
              </div>
            </div>
          )
        })}
      </div>
      <div className="track-footer">
        {pick > 0 ? (
          <button type="button" className="ghost" onClick={() => setPick(0)}>
            查看{scope}
          </button>
        ) : !single ? (
          <p className="fine">点选月份，查看各项的准确数值。</p>
        ) : (
          <span />
        )}
        <div className="actions">
          {active?.days ? (
            <button type="button" className="ghost" onClick={() => onMonth(pick)}>
              查看{pick}月明细 <ArrowUpIcon aria-hidden />
            </button>
          ) : null}
          <button type="button" className="ghost" onClick={() => onRank(active?.days ? pick : 0)}>
            {active?.days ? `${pick}月排名` : '完整排名'} <CaretRightIcon aria-hidden />
          </button>
        </div>
      </div>
    </>
  )
}
