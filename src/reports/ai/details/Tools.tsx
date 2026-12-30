import { ArrowUpIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { type Metric, number, type Report } from '../../../report.ts'
import { Sheet } from '../../../ui.tsx'
import { type Category, rankingFor, toolView, visibleMonths } from './model.ts'
import { Trends } from './Trends.tsx'
import { seriesMarks } from './trends.ts'

type ToolsProps = {
  from?: string
  partial?: boolean
  report: Report
  onMonth: (month: number) => void
  through?: string
  category: Category
  onCategory: (v: Category) => void
}

export function Tools({
  report,
  onMonth,
  through,
  from,
  partial,
  category,
  onCategory,
}: ToolsProps) {
  const [metric, setMetric] = useState<Metric>(report.aggregates ? 'tokens' : 'days')
  const [detail, setDetail] = useState<number | null>(null)
  const { title, phrases, body, noun, groups, amounts } = useMemo(
    () => toolView(report, category, metric),
    [report, category, metric],
  )
  const days = metric === 'days'
  const metricName = days ? (report.aggregates ? '记录天数' : '活跃天数') : '用量'
  const months = visibleMonths(report, through, from)
  const top = groups.slice(0, 6)
  const marks = useMemo(() => seriesMarks(report[category], metric, 6), [report, category, metric])
  const exact = (value: number) => number(value) + (days ? ' 天' : ' Tokens')
  const rows = detail !== null ? rankingFor(groups, metric, detail) : []
  const scope = through || partial || (from && from !== `${report.year}-01-01`) ? '统计期' : '全年'
  return (
    <>
      <div className="folio" aria-hidden>
        工具与模型
      </div>
      <div className="tools-heading">
        <div>
          <h2 className="section-title ai-detail-title" aria-label={title}>
            <span>{phrases[0]}</span>
            {phrases[1] && <span>{phrases[1]}</span>}
          </h2>
          <p className="section-intro">{body}</p>
        </div>
        <div className="ai-detail-controls">
          <fieldset aria-label="比较对象" className="segments">
            <button
              type="button"
              aria-pressed={category === 'clients'}
              onClick={() => onCategory('clients')}
            >
              工具
            </button>
            <button
              type="button"
              aria-pressed={category === 'models'}
              onClick={() => onCategory('models')}
            >
              模型
            </button>
          </fieldset>
          <fieldset aria-label="比较指标" className="segments">
            <button type="button" aria-pressed={days} onClick={() => setMetric('days')}>
              {report.aggregates ? '记录天数' : '活跃天数'}
            </button>
            <button type="button" aria-pressed={!days} onClick={() => setMetric('tokens')}>
              用量
            </button>
          </fieldset>
        </div>
      </div>
      <Trends
        groups={top}
        description={groups.length > top.length ? `仅列${scope}前 ${top.length} 项` : ''}
        marks={marks}
        maxima={amounts}
        total={report.total}
        combined={report.aggregates > 0}
        onMonth={onMonth}
        metric={metric}
        scope={scope}
        noun={noun}
        months={months}
        onRank={setDetail}
      />

      {detail !== null && (
        <Sheet
          title={`${detail ? `${detail}月` : scope}${noun}排名`}
          onClose={() => setDetail(null)}
        >
          <div className="rank-heading">
            <span>按{metricName}排序</span>
            <span>
              共 {rows.length} 个{noun}
            </span>
          </div>
          <ol
            className="ai-ranking"
            aria-label={`按${metricName}排序`}
            data-wide={rows.some(({ value, name }) => value >= 1e9 || name.length > 26)}
          >
            {rows.map((item) => (
              <li key={item.name} value={item.rank}>
                <span className="rank-index">
                  {item.rank}
                  {item.tied && <small>并列</small>}
                </span>
                <bdi>{item.name}</bdi>
                <b>{exact(item.value)}</b>
              </li>
            ))}
          </ol>
          {detail > 0 && (
            <button
              type="button"
              className="reading"
              onClick={() => {
                setDetail(null)
                onMonth(detail)
              }}
            >
              查看{detail}月每日用量 <ArrowUpIcon aria-hidden />
            </button>
          )}
        </Sheet>
      )}
    </>
  )
}
