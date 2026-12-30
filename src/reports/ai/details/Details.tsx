import { ArrowDownRightIcon, CaretDownIcon } from '@phosphor-icons/react'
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
import { useButtonRow } from '../../../ui.tsx'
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

const styleFor = (month: number, fraction: number, delay: number) =>
  ({
    '--month-color': `var(--month-${month})`,
    '--amount': `${fraction * 100}%`,
    '--bar-delay': `${delay}ms`,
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
              <summary
                data-long={row.model.length > 30 || row.client.length > 24 || tokens(row) >= 1e10}
              >
                <span>
                  <bdi>{clientTitle(row.client)}</bdi>
                  <small>
                    <bdi>{row.model}</bdi>
                  </small>
                </span>
                {rows.length > 1 ? <b>{number(tokens(row))}</b> : <small>明细</small>}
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
          查看更多（剩余 {rows.length - limit} 项）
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
  const monthButton = useButtonRow(current.month)
  const dayButton = useButtonRow(selected?.date)
  const rankLabel = rank === 1 ? '单日峰值' : `第 ${rank} 名`
  const crowded = peaks && bars.length > 24
  return (
    <>
      <div className="daily-toolbar">
        <div className="folio" aria-hidden>
          每日用量
        </div>
        {report.days.length > 1 && !report.aggregates && (
          <div className="ai-detail-controls">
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
                onClick={() =>
                  onSelect({ month: current.month, date: selected?.date, peaks: true })
                }
              >
                用量前 {report.halfDays} 天
              </button>
            </fieldset>
          </div>
        )}
      </div>
      <div className={peaks ? 'daily-heading peaks' : 'daily-heading'}>
        <div>
          <h2
            className="section-title ai-detail-title"
            aria-label={story.title.replace('\n', '，')}
          >
            {story.title.split(peaks ? /(?<=，)/ : '\n').map((part) => {
              const stamp = part.match(/^(\d+)月/)
              const share = peaks && part.match(/\d+%$/)
              return (
                <span className="story-line" key={part}>
                  {stamp ? (
                    <>
                      <em style={{ color: `var(--month-${stamp[1]})` }}>{stamp[0]}</em>
                      {part.slice(stamp[0].length)}
                    </>
                  ) : share ? (
                    <>
                      {part.slice(0, share.index)}
                      <em>{share[0]}</em>
                    </>
                  ) : (
                    part
                  )}
                </span>
              )
            })}
          </h2>
          {story.body && <p className="section-intro">{story.body}</p>}
        </div>
        {!peaks && (
          <fieldset
            aria-label="每月用量"
            aria-description="左右键移动，回车或空格选择月份"
            className="ai-months"
            style={
              {
                '--month-index': current.month - 1,
                '--selected-color': `var(--month-${current.month})`,
              } as CSSProperties
            }
            data-long-labels={report.months.some((m) => compact(m.tokens).length > 7)}
          >
            {report.months.map((m) => {
              const future = m.month > limit || m.month < start
              const label = future
                ? '范围外'
                : m.tokens
                  ? `${number(m.tokens)} Tokens`
                  : '无用量记录'
              return (
                <button
                  type="button"
                  key={m.month}
                  {...monthButton(m.month)}
                  disabled={future}
                  aria-label={`${m.month}月，${label}`}
                  aria-controls="daily-bars daily-readout"
                  aria-pressed={m.month === current.month}
                  style={styleFor(m.month, m.tokens / report.peak.tokens, (m.month - 1) * 26)}
                  onClick={() => onSelect({ month: m.month, peaks: false })}
                >
                  <span>
                    {m.month}
                    <span className="month-unit">月</span>
                  </span>
                  <i aria-hidden="true">
                    {!!m.tokens && <b className="ai-month-bar" />}
                    <small>{m.tokens ? compact(m.tokens) : future ? '范围外' : '—'}</small>
                  </i>
                </button>
              )
            })}
          </fieldset>
        )}
      </div>
      {peaks && tiesAtCut && (
        <p className="ai-detail-note">用量相同按日期先后排列，累计达到总量一半即止。</p>
      )}
      <div className="ai-daily">
        <div>
          <div className="ai-minihead">
            <h3>{peaks ? '单日用量排名' : `${current.month}月`}</h3>
            {!peaks && current.days > 0 && (
              <small>
                {report.aggregates ? `${current.days} 天有记录` : `活跃 ${current.days} 天`} ·{' '}
                <span className="month-total">{compact(current.tokens, 2)} Tokens</span>
              </small>
            )}
          </div>
          {!peaks && (
            <div className="ai-weekdays" aria-hidden="true">
              {[...'一二三四五六日'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
          )}
          <fieldset
            id="daily-bars"
            aria-label={peaks ? '高用量日期' : '每日用量'}
            aria-description="左右键移到有记录的日期，回车或空格查看用量"
            className={`ai-days${peaks ? ' ai-ranks' : ''}${crowded ? ' ai-many' : ''}`}
            style={
              { '--count': Math.max(12, bars.length), '--start': firstColumn } as CSSProperties
            }
          >
            {bars.map((d, index) => {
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
                  {...dayButton(d.date)}
                  title={text}
                  aria-controls="daily-readout"
                  aria-label={text}
                  aria-pressed={d.date === selected?.date}
                  style={styleFor(
                    monthOf(d.date),
                    d.tokens / max,
                    120 + (200 * index) / bars.length,
                  )}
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
        <article
          className="ai-day-detail"
          id="daily-readout"
          tabIndex={-1}
          aria-labelledby="daily-summary"
          style={
            {
              '--month-color': `var(--month-${selected ? monthOf(selected.date) : current.month})`,
            } as CSSProperties
          }
        >
          {selected ? (
            <>
              <div id="daily-summary" aria-live="polite" aria-atomic="true">
                <div className="ai-minihead">
                  <h3>
                    <time dateTime={selected.date}>{shortDate(selected.date)}</time>
                  </h3>
                  {!report.aggregates && report.days.length > 1 && rank <= report.halfDays && (
                    <small>
                      {tied ? '并列' : ''}
                      {rankLabel}
                    </small>
                  )}
                </div>
                <div
                  className="ai-exact"
                  style={{ '--digits': number(selected.tokens).length } as CSSProperties}
                >
                  {number(selected.tokens)} <small>Tokens</small>
                </div>
              </div>
              <DayRows key={selected.date} date={selected.date} report={report} />
            </>
          ) : (
            <p id="daily-summary" role="status">
              {current.month}月没有用量记录。
            </p>
          )}
          <button type="button" onClick={onBreakdown} className="ghost breakdown-link">
            查看用量构成 <ArrowDownRightIcon aria-hidden />
          </button>
        </article>
      </div>
    </>
  )
}
