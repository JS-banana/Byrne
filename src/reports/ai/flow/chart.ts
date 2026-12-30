import { clientTitle, type Day, type Month, type Report, tokens } from '../../../report.ts'

export { flowGradient, paintBars, paintRiver } from './paint.ts'

type FlowDay = Day & { month: number }
type FlowMonth = Month & { start: number; length: number; available: number }

export type FlowChart = {
  calendar: FlowDay[]
  months: FlowMonth[]
  available: number
  peak: number
  smooth: number[]
  wide: number[]
}

// Missing records have no weight of their own. Dates after the coverage end
// are outside the smoothing window altogether, rather than future zeroes.
function smoothed(calendar: FlowDay[], available: number, sigma: number) {
  const radius = Math.ceil(4 * sigma)
  const weights = Array.from({ length: radius + 1 }, (_, d) => Math.exp(-0.5 * (d / sigma) ** 2))
  const averages = Array.from({ length: available }, (_, i) => {
    let sum = 0
    let totalWeight = 0
    for (let j = Math.max(0, i - radius); j < Math.min(available, i + radius + 1); j++) {
      const weight = weights[Math.abs(j - i)]
      sum += calendar[j].tokens * weight
      totalWeight += weight
    }
    return sum / totalWeight
  })
  const max = Math.max(...averages, Number.EPSILON)
  return averages.map((v) => (v / max) ** 0.62)
}

// The renderer can frame a partial period or zoom to the only month with
// observations. The unframed calendar remains available for year-level checks.
export function createChart(
  report: Report,
  through?: string,
  frame?: { from?: string },
): FlowChart {
  const byDate = new Map(report.days.map((d) => [d.date, d.tokens]))
  const calendar: FlowDay[] = []
  const months: FlowMonth[] = []
  let available = 0
  let peak = 0
  for (let month = 1; month <= 12; month++) {
    if (frame && report.singleMonth && month !== report.peak.month) continue
    // Preserve the source's local date labels across time zones and DST changes.
    const length = new Date(Date.UTC(report.year, month, 0)).getUTCDate()
    const bucket = { month, start: calendar.length, length: 0, available: 0, days: 0, tokens: 0 }
    const prefix = `${report.year}-${String(month).padStart(2, '0')}-`
    for (let i = 1; i <= length; i++) {
      const date = prefix + String(i).padStart(2, '0')
      if (frame && ((frame.from && date < frame.from) || (through && date > through))) continue
      bucket.length++
      const covered = !through || date <= through
      const amount = covered ? (byDate.get(date) ?? 0) : 0
      if (covered) {
        bucket.available++
        available++
      }
      if (amount) {
        if (amount > (calendar[peak]?.tokens ?? 0)) peak = calendar.length
        bucket.days++
        bucket.tokens += amount
      }
      calendar.push({ date, tokens: amount, month })
    }
    if (bucket.length) months.push(bucket)
  }
  const sigma = smoothingDays(available)
  return {
    calendar,
    months,
    available,
    peak,
    smooth: smoothed(calendar, available, sigma),
    wide: smoothed(calendar, available, (sigma * 15) / 8),
  }
}

export const smoothingDays = (days: number) => Math.min(8, Math.max(1, days / 24))

export function touchIndex(index: number, chart: FlowChart) {
  // Stay in the requested month. Never jump to a faraway record in a gap.
  if (chart.calendar.length <= 45 || chart.calendar[index]?.tokens) return index
  const radius = Math.min(4, Math.ceil(chart.available / 110))
  for (let i = 1; i <= radius; i++) {
    for (const candidate of [index - i, index + i]) {
      const day = chart.calendar[candidate]
      if (day?.tokens && day.month === chart.calendar[index]?.month) return candidate
    }
  }
  return index
}

// One pass per report, rather than scanning up to 100,000 rows per pointer event.
export function dailyLeaders(report: Report) {
  type Entry = { client: string; model: string; amount: number; tied: boolean }
  const leaders = new Map<string, Entry>()
  for (const row of report.rows) {
    const amount = tokens(row)
    const current = leaders.get(row.date)
    if (!current || amount > current.amount) {
      leaders.set(row.date, {
        client: clientTitle(row.client),
        model: row.model,
        amount,
        tied: false,
      })
    } else if (amount === current.amount) current.tied = true
  }
  return leaders
}

export function dateIndex(position: number, chart: FlowChart) {
  return Math.max(0, Math.min(chart.available - 1, Math.floor(position * chart.calendar.length)))
}

export function shortDate(iso: string) {
  return `${Number(iso.slice(5, 7))}月${Number(iso.slice(-2))}日`
}

// An adjacent, fully elapsed month gives the peak a concrete point of comparison.
// Aggregate-only records can concentrate several days of usage onto a single date.
export function peakObservation(report: Report, chart: FlowChart) {
  const d = chart.calendar[chart.peak]
  const next = chart.months.find((m) => m.month === d.month + 1)
  if (
    report.aggregates ||
    !next?.days ||
    next.available !== new Date(Date.UTC(report.year, next.month, 0)).getUTCDate()
  )
    return
  if (
    d.tokens <= next.tokens ||
    chart.calendar.some((other) => other !== d && other.tokens === d.tokens)
  )
    return
  return { date: shortDate(d.date), month: next.month }
}

// A few observations spread across months do not support a continuous curve.
// In a single month we can still show an expanded daily axis from three days.
export function isSparse(report: Report) {
  return report.days.length <= 2 || (!report.singleMonth && report.days.length <= 7)
}

export function axisDates(chart: FlowChart) {
  const n = chart.calendar.length
  const ticks = Math.min(5, n)
  return Array.from({ length: ticks }, (_, i) => {
    const index = Math.round((i * (n - 1)) / Math.max(1, ticks - 1))
    const date = chart.calendar[index].date
    return { index, date, position: (index + 0.5) / n, label: Number(date.slice(-2)) }
  })
}

// All months use one arc length per token, even in leap years and when
// the first or last month is partial. Leave room between adjacent tracks.
export function monthArcs({ months, calendar }: FlowChart) {
  const scale = Math.max(...months.map((m) => m.tokens / m.length))
  // Leave a target on either side of twelve o'clock even if an edge month
  // covers a single day. Arc lengths and the needle remain calendar-accurate.
  const gap = 0.036
  return months.map((m, index) => ({
    month: m.month,
    label: Math.min(
      1 - gap * (months.length - index - 0.5),
      Math.max(gap * (index + 0.5), (m.start + m.length / 2) / calendar.length),
    ),
    start: (m.start + 0.055 * m.length) / calendar.length,
    span: (0.89 * m.length) / calendar.length,
    length: scale > 0 ? (0.89 * m.tokens) / scale / calendar.length : 0,
  }))
}
