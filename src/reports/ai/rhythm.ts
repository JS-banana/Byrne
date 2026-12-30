import { compact, type Day, type Report } from '../../report.ts'

const dayMs = 86400000
const names = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

type Weekday = {
  name: string
  cells: { date: string; column: number; day?: Day }[]
  count: number
  total: number
  peak?: Day
  peakCount: number
}

function story(rows: Weekday[]) {
  const count = Math.max(...rows.map((r) => r.count))
  const total = Math.max(...rows.map((r) => r.total))
  const frequent = rows.filter((r) => r.count === count)
  const heaviest = rows.filter((r) => r.total === total)
  const first = frequent[0]
  const most = heaviest[0]
  const selected = rows.indexOf(first)
  if (frequent.length === 1 && heaviest.length === 1) {
    return {
      selected,
      title: [`${first.name}最活跃`, first === most ? '用量也最高' : `${most.name}用量最高`],
      intro:
        first === most
          ? ''
          : `${most.name}比${first.name}少了 ${count - most.count} 个活跃日，用量多出 ${compact(total - first.total)} Tokens。`,
    }
  }
  const list = (group: Weekday[]) =>
    group.length === rows.length ? '一周七天' : group.map((r) => r.name).join('、')
  const days = `${list(frequent)}各活跃 ${count} 天，并列最多。`
  const volume = `${list(heaviest)}用量并列最高，各用 ${compact(total)} Tokens。`
  if (frequent.length === 1) return { selected, title: [`${first.name}最活跃`], intro: volume }
  if (heaviest.length === 1) return { selected, title: [`${most.name}用量最高`], intro: days }
  return {
    selected,
    title: ['每周的活跃分布'],
    intro: `${days}${volume}`,
  }
}

export function weeklyRhythm(report: Report, from?: string, through?: string) {
  const { year, days, aggregates } = report
  if (aggregates || days.length < 8) return
  const start = Date.parse(from ?? `${year}-01-01`)
  const end = Date.parse(through ?? `${year}-12-31`)
  if (
    end - start < 27 * dayMs ||
    Date.parse(days[days.length - 1].date) - Date.parse(days[0].date) < 27 * dayMs
  )
    return

  // Retain calendar weeks, including completely unrecorded ones. The source
  // dates are local day labels, so all date arithmetic uses UTC.
  const monday = start - ((new Date(start).getUTCDay() + 6) % 7) * dayMs
  const columns = Math.floor((end - monday) / (7 * dayMs)) + 1
  const byDate = new Map(days.map((day) => [day.date, day]))
  const activeWeeks = new Set<number>()
  const rows: Weekday[] = names.map((name) => ({
    name,
    cells: [],
    count: 0,
    total: 0,
    peakCount: 0,
  }))
  const months: { month: number; first: number; last: number }[] = []
  for (let time = start; time <= end; time += dayMs) {
    const date = new Date(time).toISOString().slice(0, 10)
    const month = Number(date.slice(5, 7))
    const index = (time - monday) / dayMs
    const column = Math.floor(index / 7)
    const row = rows[index % 7]
    const day = byDate.get(date)
    if (months.at(-1)?.month !== month) months.push({ month, first: column, last: column })
    months[months.length - 1].last = column
    row.cells.push({ date, column, day })
    if (!day) continue
    activeWeeks.add(column)
    row.count++
    row.total += day.tokens
    if (!row.peak || day.tokens > row.peak.tokens) {
      row.peak = day
      row.peakCount = 1
    } else if (day.tokens === row.peak.tokens) row.peakCount++
  }
  if (activeWeeks.size < 4) return
  return { rows, columns, months, ...story(rows) }
}
