import { CaretDownIcon } from '@phosphor-icons/react'
import { type CSSProperties, useMemo, useState } from 'react'
import {
  clientTitle,
  compact,
  dollars,
  number,
  type Report,
  tokenKeys,
  tokenLabels,
  tokens,
} from '../../../report.ts'
import { type DaySelection, dailyStory, dayView, monthOf, shortDate } from './model.ts'

export type { DaySelection } from './model.ts'
export { Tools } from './Tools.tsx'

type DailyProps = {
  report: Report
  selection: DaySelection
  onSelect: (s: DaySelection) => void
  onBreakdown: () => void
  through?: string
  from?: string
}

const styleFor = (month: number, fraction: number) =>
  ({
    '--month-color': `var(--c${month})`,
    '--amount': `${fraction * 100}%`,
  }) as CSSProperties

function DayRows({ report, date }: { report: Report; date: string }) {
  const [limit, setLimit] = useState(5)
  const rows = useMemo(
    () => report.rows.filter((row) => row.date === date).sort((a, b) => tokens(b) - tokens(a)),
    [report, date],
  )
  return (
    <>
      <ul className="ai-day-list">
        {rows.slice(0, limit).map((row) => (
          <li key={`${row.client}\0${row.model}`}>
            <details>
              <summary>
                <span>
                  <bdi>{clientTitle(row.client)}</bdi>
                  <small>
                    <bdi>{row.model}</bdi>
                  </small>
                </span>
                <b>{number(tokens(row))}</b>
                <CaretDownIcon aria-hidden size={15} />
              </summary>
              <dl className="day-parts">
                {tokenKeys.map((key, i) => (
                  <div key={key}>
                    <dt>{tokenLabels[i]}</dt>
                    <dd>{number(row[key])}</dd>
                  </div>
                ))}
                {row.requests !== null && (
                  <div>
                    <dt>请求次数</dt>
                    <dd>{number(row.requests)}</dd>
                  </div>
                )}
                <div>
                  <dt>估算费用</dt>
                  <dd>
                    {row.usd === null
                      ? '缺少定价'
                      : dollars(row.usd) + (row.unpriced ? '（部分）' : '')}
                  </dd>
                </div>
              </dl>
            </details>
          </li>
        ))}
      </ul>
      {rows.length > limit && (
        <button type="button" className="ghost" onClick={() => setLimit((n) => n + 20)}>
          还有 {rows.length - limit} 项，查看更多
        </button>
      )}
    </>
  )
}

export function Daily({ report, selection, onSelect, onBreakdown, from, through }: DailyProps) {
  const { current, selected, bars, rank, tied, tiesAtCut, max, firstColumn } = dayView(
    report,
    selection,
    through,
  )
  const { peaks } = selection
  const story = dailyStory(report, peaks)
  const limit = through ? monthOf(through) : 12
  const start = from ? monthOf(from) : 1
  const rankLabel = rank === 1 ? '单日峰值' : `第 ${rank} 名`
  const crowded = peaks && bars.length > 18
  return (
    <>
      <h2 className="section-title ai-detail-title">{story.title}</h2>
      <p className="section-intro">{story.body}</p>
      {report.aggregates > 0 && (
        <p className="ai-detail-note">含汇总记录，跨日用量可能集中在同一天。</p>
      )}
      <div className="ai-detail-controls">
        {report.days.length > 1 && !report.aggregates && (
          <fieldset aria-label="日期范围" className="segments">
            <button
              type="button"
              aria-pressed={!peaks}
              onClick={() =>
                onSelect({
                  month: selected ? monthOf(selected.date) : current.month,
                  date: selected?.date,
                  peaks: false,
                })
              }
            >
              按月查看
            </button>
            <button
              type="button"
              aria-pressed={peaks}
              onClick={() => onSelect({ month: current.month, date: selected?.date, peaks: true })}
            >
              用量前 {report.halfDays} 天
            </button>
          </fieldset>
        )}
        <button type="button" onClick={onBreakdown} className="ghost">
          用量构成 <span aria-hidden="true">›</span>
        </button>
      </div>
      {!peaks && (
        <fieldset aria-label="每月用量" className="ai-months">
          {report.months.map((m) => {
            const future = m.month > limit || m.month < start
            const label = future ? '范围外' : m.tokens ? `${number(m.tokens)} Tokens` : '无用量记录'
            return (
              <button
                type="button"
                key={m.month}
                disabled={future}
                aria-label={`${m.month}月，${label}`}
                aria-pressed={m.month === current.month}
                style={styleFor(m.month, m.tokens / report.peak.tokens)}
                onClick={() => onSelect({ month: m.month, peaks: false })}
              >
                <span>
                  {m.month}
                  <span className="month-unit">月</span>
                </span>
                <i aria-hidden="true">{!!m.tokens && <b className="ai-month-bar" />}</i>
                <small>{m.tokens ? compact(m.tokens) : future ? '范围外' : '—'}</small>
              </button>
            )
          })}
        </fieldset>
      )}
      {peaks && tiesAtCut && (
        <p className="ai-detail-note">用量相同时按日期先后排列，累计达到总量一半就截止。</p>
      )}
      <div className="ai-daily">
        <div>
          <div className="ai-minihead">
            <h3>{peaks ? '按用量排名' : `${current.month}月`}</h3>
            <small>
              {peaks
                ? '从高到低'
                : current.days
                  ? `${current.days} 天${report.aggregates ? '有记录' : '活跃'} · ${compact(current.tokens, 2)} Tokens`
                  : '无用量记录'}
            </small>
          </div>
          {!peaks && (
            <div className="ai-weekdays" aria-hidden="true">
              {[...'一二三四五六日'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
          )}
          <fieldset
            aria-label={peaks ? '高用量日期' : '每日用量'}
            className={`ai-days${peaks ? ' ai-ranks' : ''}${crowded ? ' ai-many' : ''}`}
            style={
              { '--count': Math.max(12, bars.length), '--start': firstColumn } as CSSProperties
            }
          >
            {bars.map((d) => {
              const label = peaks
                ? `${monthOf(d.date)}/${Number(d.date.slice(-2))}`
                : Number(d.date.slice(-2))
              const future = (through && d.date > through) || (from && d.date < from)
              const text =
                shortDate(d.date) +
                '，' +
                (future ? '超出统计范围' : d.tokens ? `${number(d.tokens)} Tokens` : '无用量记录')
              return d.tokens > 0 ? (
                <button
                  type="button"
                  key={d.date}
                  title={text}
                  aria-label={text}
                  aria-pressed={d.date === selected?.date}
                  style={styleFor(monthOf(d.date), d.tokens / max)}
                  onClick={() => onSelect({ month: monthOf(d.date), date: d.date, peaks })}
                >
                  <i aria-hidden="true" />
                  <span className="ai-day-label">{label}</span>
                </button>
              ) : (
                <div className={`ai-empty-day${future ? ' future' : ''}`} key={d.date} title={text}>
                  <span className="ai-day-label">{future ? '·' : label}</span>
                </div>
              )
            })}
          </fieldset>
        </div>
        <div className="ai-day-detail" id="daily-readout">
          {selected ? (
            <>
              <div aria-live="polite" aria-atomic="true">
                <div className="ai-minihead">
                  <h3>{shortDate(selected.date)}</h3>
                  {!report.aggregates && rank <= report.halfDays && (
                    <small>
                      {tied ? '并列' : ''}
                      {rankLabel}
                    </small>
                  )}
                </div>
                <div className="ai-exact">
                  {number(selected.tokens)} <small>Tokens</small>
                </div>
              </div>
              <DayRows key={selected.date} date={selected.date} report={report} />
            </>
          ) : (
            <p role="status">这个月没有用量记录。请选择其他月份。</p>
          )}
        </div>
      </div>
    </>
  )
}
