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
  const { title, body, noun, groups, amounts } = useMemo(
    () => toolView(report, category, metric),
    [report, category, metric],
  )
  const days = metric === 'days'
  const months = visibleMonths(report, through, from)
  const top = groups.slice(0, 6)
  const marks = useMemo(() => seriesMarks(report[category], metric, 6), [report, category, metric])
  const exact = (value: number) => number(value) + (days ? ' 天' : ' Tokens')
  const rows = detail !== null ? rankingFor(groups, metric, detail) : []
  const scope = through || partial || (from && from !== `${report.year}-01-01`) ? '统计期' : '全年'
  return (
    <>
      <h2 className="section-title ai-detail-title">{title}</h2>
      <p className="section-intro">{body}</p>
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
      <Trends
        groups={top}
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
      <p className="ai-detail-note">
        {groups.length > top.length ? `展示${scope}前 ${top.length} 项。` : ''}
        {report.seenMonths > 1 ? '圆点标出每月最高值。' : ''}
        {days && groups.length > 1 ? `同一天可使用多个${noun}。` : ''}
      </p>
      {detail !== null && (
        <Sheet
          title={`${detail ? `${detail}月` : scope}${noun}排名`}
          onClose={() => setDetail(null)}
        >
          <ol className="ai-ranking">
            {rows.map((item) => (
              <li key={item.name}>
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
              查看{detail}月每日用量 <span aria-hidden="true">→</span>
            </button>
          )}
        </Sheet>
      )}
    </>
  )
}
