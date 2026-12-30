import { compact, type Report } from '../../report.ts'
import { shortDate } from './details/model.ts'

export type Moment = { date: string; title: string; body: string }

// Narrate the first time the cumulative total crosses halfway. This differs from
// choosing the highest-volume days regardless of their order.
export function milestones(report: Report): Moment[] {
  const { days, total, streak, streakEnd, streakStart, busiest } = report
  if (days.length < 2 || report.aggregates > 0) return []
  const moments = new Map<string, Moment>()
  function add(day: Moment) {
    if (!moments.has(day.date)) moments.set(day.date, day)
  }
  const peaks = days.filter((d) => d.tokens === busiest.tokens)
  if (peaks.length === 1)
    add({ date: busiest.date, title: '单日峰值', body: `${compact(busiest.tokens, 2)} Tokens` })
  if (streak > 1)
    add({
      date: streakEnd,
      title: `连续使用 ${streak} 天`,
      body: `从${shortDate(streakStart)}开始`,
    })
  let volume = 0
  for (const d of days) {
    volume += d.tokens
    if (volume >= total / 2) {
      add({
        date: d.date,
        title: volume === total / 2 ? '累计恰好一半' : '累计过半',
        body: `当日 ${compact(d.tokens, 2)} Tokens`,
      })
      break
    }
  }
  const first = days[0],
    last = days[days.length - 1]
  add({ date: first.date, title: '首次记录', body: `${compact(first.tokens, 2)} Tokens` })
  add({ date: last.date, title: '最近记录', body: `${compact(last.tokens, 2)} Tokens` })
  return Array.from(moments.values()).sort((a, b) => a.date.localeCompare(b.date))
}

// An observation raises the total at the end of its calendar day. A plateau
// means there is no additional recorded volume between two observations.
export function runningTotal(report: Report, from?: string, through?: string) {
  const start = Date.parse(from ?? `${report.year}-01-01`)
  const end = Date.parse(through ?? `${report.year}-12-31`)
  const day = 86400000
  const extent = end - start + day
  let sum = 0
  let path = 'M0 100'
  const points = report.days.map((record, index) => {
    sum += record.tokens
    const x = ((Date.parse(record.date) - start + day) / extent) * 100
    const y = 100 - (sum / report.total) * 100
    path += `H${x.toFixed(4)}V${y.toFixed(4)}`
    return { date: record.date, count: index + 1, x, y, sum }
  })
  const half = points.find((p) => p.sum >= report.total / 2) ?? points[points.length - 1]
  return { path: `${path}H100`, points, half }
}
