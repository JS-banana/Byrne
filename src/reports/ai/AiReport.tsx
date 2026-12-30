import { ArrowDownRightIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import type { PromptStats } from '../../data/prompts.ts'
import type { UsageData } from '../../data/usage.ts'
import type { ReportMotion } from '../../motion.ts'
import { compact, number, type Report } from '../../report.ts'
import { focusSection } from '../../ui.tsx'
import { Composition } from './Composition.tsx'
import { Daily, type DaySelection, Tools } from './details/Details.tsx'
import { shortDate } from './flow/chart.ts'
import { Flow } from './flow/Flow.tsx'
import { Milestones } from './Milestones.tsx'
import { Rhythm } from './Rhythm.tsx'
import { Words } from './Words.tsx'

interface Props {
  motion: ReportMotion
  dark: boolean
  report: Report
  sample: boolean
  source: UsageData['source']
  from?: string
  through?: string
  partial: boolean
  uncertain?: boolean
  words?: PromptStats
  onHelp: () => void
}

const month = (date: string) => Number(date.slice(5, 7))
const toDay = (date: string): DaySelection => ({ month: month(date), date, peaks: false })

export function AiReport({
  motion,
  dark,
  report,
  sample,
  source,
  from,
  through,
  partial,
  uncertain,
  words,
  onHelp,
}: Props) {
  const [selection, setSelection] = useState(() => toDay(report.busiest.date))
  const [category, setCategory] = useState<'clients' | 'models'>('clients')
  const [amount, unit] = compact(report.total, 2).split(' ')
  function jumpToDaily(next: DaySelection) {
    setSelection(next)
    // Wait for the new selection and any open ranking dialog to finish updating.
    const readout = next.date && !next.peaks ? 'daily-readout' : undefined
    requestAnimationFrame(() => focusSection('daily', readout))
  }
  const lateStart = from && from !== `${report.year}-01-01`
  const openDay = (date: string) => jumpToDaily(toDay(date))
  const openMonth = (m: number) => jumpToDaily({ month: m, peaks: false })
  const openBreakdown = () => focusSection('composition')
  const label = sample
    ? '示例'
    : source + (uncertain ? ' · 覆盖待核对' : partial ? ' · 记录不全' : '')
  return (
    <>
      <section className="overview" id="overview" aria-labelledby="report-title">
        <div className="headline">
          <div className="total">
            <h1 id="report-title">
              <i className="spectrum-mark" aria-hidden />
              {report.year} 年 AI 用量 <span className="source">{label}</span>
            </h1>
            <button
              type="button"
              className={
                amount.length > 5 || unit === '万亿' ? 'open-total wide-value' : 'open-total'
              }
              onClick={openBreakdown}
              aria-label={`${number(report.total)} Tokens，查看用量构成`}
            >
              <strong>{amount}</strong>
              {unit && <span>{unit}</span>}
              <small>
                Tokens <ArrowDownRightIcon size={15} aria-hidden />
              </small>
            </button>
          </div>
          <div className="facts">
            <button type="button" onClick={() => openMonth(report.frequent.month)}>
              <span>
                {report.aggregates ? '记录天数' : '活跃天数'}{' '}
                <ArrowDownRightIcon size={13} aria-hidden />
              </span>
              <span className="quantity">
                <b>{report.days.length}</b> 天
              </span>
            </button>
            {!report.aggregates && report.days.length > 2 ? (
              <button type="button" onClick={() => openDay(report.streakStart)}>
                <span>
                  最长连用 <ArrowDownRightIcon size={13} aria-hidden />
                </span>
                <span className="quantity">
                  <b>{report.streak}</b> 天
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCategory('clients')
                  requestAnimationFrame(() => focusSection('tools'))
                }}
              >
                <span>
                  工具数量 <ArrowDownRightIcon size={13} aria-hidden />
                </span>
                <span className="quantity">
                  <b>{report.clients.length}</b> 个
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCategory('models')
                requestAnimationFrame(() => focusSection('tools'))
              }}
            >
              <span>
                模型数量 <ArrowDownRightIcon size={13} aria-hidden />
              </span>
              <span className="quantity">
                <b>{report.models.length}</b> 个
              </span>
            </button>
          </div>
          {(through || lateStart || (report.singleMonth && report.days.length > 2)) && (
            <p className="cutoff">
              {lateStart
                ? `${shortDate(from)} 至 ${shortDate(through ?? `${report.year}-12-31`)}`
                : through
                  ? `截至 ${shortDate(through)}`
                  : ''}
              {report.singleMonth &&
                report.days.length > 2 &&
                `${through || lateStart ? ' · ' : ''}仅${report.peak.month}月有记录，已展开到每天`}
            </p>
          )}
          {report.aggregates > 0 && (
            <p className="cutoff">含跨日汇总。天数和图表按来源记录的日期计算。</p>
          )}
        </div>
        <Flow
          motion={motion}
          dark={dark}
          report={report}
          from={from}
          through={through}
          partial={partial}
          onDay={openDay}
          onMonth={openMonth}
          onPeaks={() => jumpToDaily({ ...toDay(report.busiest.date), peaks: true })}
          onHelp={onHelp}
        />
      </section>
      <section id="daily" tabIndex={-1} aria-label="每日用量" className="report-block">
        <Daily
          report={report}
          from={from}
          through={through}
          selection={selection}
          onSelect={setSelection}
          onBreakdown={openBreakdown}
        />
      </section>
      <Rhythm report={report} from={from} through={through} onDay={openDay} />
      <section id="tools" tabIndex={-1} aria-label="工具与模型" className="report-block">
        <Tools
          report={report}
          from={from}
          partial={partial}
          through={through}
          category={category}
          onCategory={setCategory}
          onMonth={openMonth}
        />
      </section>
      <Composition report={report} />
      {words && (words.phrases.length > 0 || words.words.length > 0) && <Words stats={words} />}
      <Milestones report={report} from={from} through={through} onDay={openDay} />
    </>
  )
}
