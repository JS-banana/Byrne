import type { CSSProperties } from 'react'
import { dollars, number, type Report, tokenKeys, tokenLabels } from '../../report.ts'

const palette = [1, 3, 6, 10, 12]
function fraction(amount: number, total: number) {
  const percent = (amount * 100) / total
  return amount > 0 && percent < 0.05
    ? '<0.1%'
    : amount < total && percent >= 99.95
      ? '>99.9%'
      : `${number(+percent.toFixed(1))}%`
}
export function Composition({ report }: { report: Report }) {
  const { total, breakdown, cost, partial } = report
  const highest = Math.max(...breakdown)
  const tied = breakdown.filter((n) => n === highest).length
  const leader = tokenLabels[breakdown.indexOf(highest)]
  return (
    <section
      id="composition"
      className="report-block mix"
      tabIndex={-1}
      aria-labelledby="mix-title"
    >
      <div>
        <h2 className="section-title" id="mix-title">
          {tied === 1 ? (
            <>
              {leader}占 <strong>{fraction(highest, total)}</strong>
            </>
          ) : (
            <>{tied} 类用量并列最多</>
          )}
        </h2>
        <p className="mix-total">
          共 {number(total)} <small>Tokens</small>
        </p>
        <div className="mix-strip" aria-hidden="true">
          {tokenKeys.map(
            (key, i) =>
              breakdown[i] > 0 && (
                <i
                  key={key}
                  style={{
                    flex: `${breakdown[i]} 0 0`,
                    background: `var(--c${palette[i]})`,
                  }}
                />
              ),
          )}
        </div>
        <p className="mix-price">
          {cost === null ? (
            '缺少定价，无法估算费用。'
          ) : (
            <>
              估算费用 <b>{dollars(cost)}</b>
              {partial ? '，仅含已知价格的部分。' : '，实际支出以账单为准。'}
            </>
          )}
        </p>
      </div>
      <dl>
        {tokenKeys.map((key, i) => (
          <div
            className="mix-row"
            key={key}
            style={{ '--tint': `var(--c${palette[i]})` } as CSSProperties}
          >
            <dt>{tokenLabels[i]}</dt>
            <dd>
              {number(breakdown[i])}
              <span>{fraction(breakdown[i], total)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
