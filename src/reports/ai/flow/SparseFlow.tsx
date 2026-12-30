import { ArrowDownIcon, InfoIcon } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useRef } from 'react'
import { number, type Report, tokenLabels } from '../../../report.ts'
import { shortDate } from './chart.ts'
import { inks, paintWeave, printInks } from './weave.ts'

export function SparseFlow({
  report,
  children,
  dark,
  onDay,
  onHelp,
}: {
  report: Report
  children: ReactNode
  dark: boolean
  onDay: (date: string) => void
  onHelp: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    paintWeave(ctx, canvas.width, canvas.height, report.breakdown, !dark)
  }, [report, dark])
  return (
    <div className="short-flow">
      <p className="short-note">共 {report.days.length} 天有记录，彩线按各类用量的占比绘制。</p>
      <div className="short-art">
        <div aria-hidden="true">
          <canvas ref={ref} width="2600" height="780" />
        </div>
        {children}
      </div>
      <div className="short-mix">
        <div className="short-bar" aria-hidden="true">
          {report.breakdown.map(
            (value, i) =>
              value > 0 && (
                <div
                  key={tokenLabels[i]}
                  style={{ background: (dark ? inks : printInks)[i], flex: value }}
                />
              ),
          )}
        </div>
        <dl aria-label="按用量构成绘制">
          {report.breakdown.map(
            (value, i) =>
              value > 0 && (
                <div key={tokenLabels[i]}>
                  <dt>
                    <i aria-hidden="true" style={{ background: (dark ? inks : printInks)[i] }} />
                    {tokenLabels[i]}
                  </dt>
                  <dd>{number(value)}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
      <div className="short-footer">
        <div>
          <span>有记录的日期</span>
          {report.days.map(({ date }) => (
            <button
              type="button"
              className="ghost"
              aria-label={`查看${shortDate(date)}明细`}
              key={date}
              onClick={() => onDay(date)}
            >
              {shortDate(date)} <ArrowDownIcon aria-hidden />
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ghost"
          aria-haspopup="dialog"
          onClick={onHelp}
          aria-label="统计说明"
        >
          <InfoIcon aria-hidden />
        </button>
      </div>
    </div>
  )
}
