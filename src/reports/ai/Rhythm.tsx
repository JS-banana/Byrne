import { ArrowUpIcon } from '@phosphor-icons/react'
import { type CSSProperties, useMemo, useState } from 'react'
import { compact, number, type Report } from '../../report.ts'
import { shortDate } from './details/model.ts'
import { weeklyRhythm } from './rhythm.ts'

type Props = { report: Report; from?: string; through?: string; onDay: (date: string) => void }

export function Rhythm({ report, from, through, onDay }: Props) {
  const calendar = useMemo(() => weeklyRhythm(report, from, through), [report, from, through])
  const [selection, select] = useState<number>()
  if (!calendar) return null
  const { rows, columns, months, title, intro, selected } = calendar
  const current = rows[selection ?? selected]
  const { peak, peakCount } = current
  return (
    <section id="rhythm" className="report-block" aria-label="一周节奏">
      <div className="rhythm-heading">
        <div className="folio" aria-hidden>
          一周节奏
        </div>
        <h2 className="section-title" aria-label={title.join('，')}>
          {title.map((phrase) => (
            <span key={phrase}>{phrase}</span>
          ))}
        </h2>
        {intro && <p className="section-intro">{intro}</p>}
      </div>
      <div className="rhythm-chart" style={{ '--weeks': columns } as CSSProperties}>
        <div className="rhythm-axis" aria-hidden>
          <span className="rhythm-weeks" data-dense={months.length > 9}>
            {months.map(({ month, first, last }) => (
              <span
                key={month}
                data-short={last === first && columns > 30}
                style={{ gridColumn: `${first + 1} / ${last + 2}` }}
              >
                {month}
                <span>月</span>
              </span>
            ))}
          </span>
          <span>活跃天数</span>
          <span className="rhythm-volume">Tokens</span>
        </div>
        {rows.map((row, index) => (
          <button
            key={row.name}
            type="button"
            className="rhythm-row"
            aria-pressed={current === row}
            aria-label={
              row.count
                ? `${row.name}，活跃 ${row.count} 天，共 ${number(row.total)} Tokens`
                : `${row.name}，暂无记录`
            }
            onClick={() => select(index)}
          >
            <span>{row.name}</span>
            <span className="rhythm-weeks" aria-hidden>
              {row.cells.map(({ date, column, day }) => (
                <i
                  key={date}
                  data-empty={!day}
                  data-peak={day?.tokens === report.busiest.tokens}
                  data-locator={peak?.date === date || undefined}
                  style={
                    {
                      gridColumn: column + 1,
                      '--beat': day ? `${(column * 620) / columns + index * 24}ms` : undefined,
                      '--amount': day ? (day.tokens / report.busiest.tokens) ** 0.35 : undefined,
                    } as CSSProperties
                  }
                />
              ))}
            </span>
            <span>{row.count ? `${row.count} 天` : '—'}</span>
            <span className="rhythm-volume">{row.count ? compact(row.total) : '—'}</span>
          </button>
        ))}
        <div className="rhythm-key">
          <span>
            <i />
            无记录
          </span>
          <span>
            <i />
            <i />
            <i />
            单日用量
          </span>
          <span>
            <i />
            全期峰值
          </span>
        </div>
      </div>
      <div className="rhythm-detail" aria-live="polite" aria-atomic="true">
        <p>
          <strong>{current.name}</strong>
          {peak ? `${number(current.total)} Tokens` : '无记录'}
        </p>
        {peak && (
          <button
            type="button"
            onClick={() => onDay(peak.date)}
            aria-label={`查看${shortDate(peak.date)}明细，${current.name}${peakCount > 1 ? '并列' : ''}最高，${number(peak.tokens)} Tokens`}
          >
            {current.name}最高{peakCount > 1 && `（${peakCount} 天并列）`}
            <span>{shortDate(peak.date)}</span>
            {compact(peak.tokens)}
            <ArrowUpIcon aria-hidden size={16} />
          </button>
        )}
      </div>
    </section>
  )
}
