import {
  compact,
  displayName,
  type Group,
  leadChange,
  type Metric,
  number,
  type Report,
  ranked,
} from '../../../report.ts'

export type DaySelection = { month: number; date?: string; peaks: boolean }
export type Category = 'clients' | 'models'
export const monthOf = (date: string) => Number(date.slice(5, 7))
export const shortDate = (date: string) => `${monthOf(date)}月${Number(date.slice(-2))}日`
const monthRange = (from: number, to: number) => `${from}月到${to}月`

export function visibleMonths(report: Report, through?: string, from?: string) {
  return report.months.filter(
    (m) => (!through || monthOf(through) >= m.month) && (!from || monthOf(from) <= m.month),
  )
}

export function dayView(report: Report, selection: DaySelection, through?: string) {
  const limit = through ? monthOf(through) : 12
  const month =
    selection.month >= 1 && selection.month <= limit
      ? selection.month
      : monthOf(report.days[report.days.length - 1].date)
  const current = report.months[month - 1]
  const ordered = [...report.days].sort(
    (a, b) => b.tokens - a.tokens || a.date.localeCompare(b.date),
  )
  const peaks = ordered.slice(0, report.halfDays)
  const tiesAtCut = ordered[peaks.length]?.tokens === peaks.at(-1)?.tokens
  const candidates = selection.peaks ? peaks : ordered.filter((day) => monthOf(day.date) === month)
  const selected = candidates.find((day) => day.date === selection.date) ?? candidates[0]
  const count = new Date(Date.UTC(report.year, month, 0)).getUTCDate()
  const prefix = `${report.year}-${String(month).padStart(2, '0')}-`
  const days = new Map(candidates.map((d) => [d.date, d.tokens]))
  const bars = selection.peaks
    ? peaks
    : Array.from({ length: count }, (_, i) => {
        const date = prefix + String(i + 1).padStart(2, '0')
        return { date, tokens: days.get(date) ?? 0 }
      })
  const rank = selected ? ordered.findIndex((d) => d.tokens === selected.tokens) + 1 : 0
  const tied = selected && ordered[rank]?.tokens === selected.tokens
  return {
    current,
    selected,
    bars,
    rank,
    tied,
    tiesAtCut,
    max: candidates[0]?.tokens ?? 0,
    firstColumn: selection.peaks ? 1 : ((new Date(bars[0].date).getUTCDay() + 6) % 7) + 1,
  }
}

export function dailyStory(report: Report, peaks: boolean) {
  const { peak, frequent, peakTie, frequentTie, days, total, halfDays, halfTokens } = report
  if (report.aggregates)
    return {
      title: '按记录日期查看用量',
      body: `共 ${days.length} 天有记录，合计 ${number(total)} Tokens。`,
    }
  if (days.length === 1)
    return {
      title: `只有${shortDate(days[0].date)}有用量记录`,
      body: `这一天共用了 ${number(total)} Tokens。`,
    }
  if (peaks) {
    const rounded = Math.round((halfTokens / total) * 100)
    const ratio = rounded === 100 && halfTokens < total ? '超过 99%' : `为 ${rounded}%`
    return {
      title: `用量最高的 ${halfDays} 天，合计占比${ratio}`,
      body: `按单日用量从高到低累加，前 ${halfDays} 天共 ${number(halfTokens)} Tokens。`,
    }
  }
  if (report.singleMonth)
    return {
      title: `${peak.month}月有 ${peak.days} 天使用了 AI`,
      body: `当月共 ${number(peak.tokens)} Tokens，其中${shortDate(report.busiest.date)}用了 ${number(report.busiest.tokens)}。`,
    }
  const topUsage = `${peak.month}月用量最高`
  const topDays = `${frequent.month}月用得最勤`
  const topUsageBody = `${peak.month}月用了 ${peak.days} 天，用量达到 ${compact(peak.tokens, 2)} Tokens。`
  const topDaysBody = `${frequent.month}月有 ${frequent.days} 天使用了 AI。`
  if (peakTie && frequentTie)
    return {
      title: `${report.seenMonths} 个月有使用记录`,
      body: `共活跃 ${days.length} 天，有多个月份并列最高，各用 ${number(peak.tokens)} Tokens。`,
    }
  if (peakTie) return { title: topDays, body: `${topDaysBody}有多个月份的用量并列最高。` }
  if (frequentTie) return { title: topUsage, body: `${topUsageBody}有多个月份的活跃天数并列最多。` }
  if (peak.month === frequent.month) return { title: `${topUsage}，也用得最勤`, body: topUsageBody }
  return { title: `${topUsage}，${topDays}`, body: topUsageBody + topDaysBody }
}

function share(value: number, total: number) {
  const percent = (100 * value) / total
  if (percent < 0.05) return '不到 0.1%'
  if (percent >= 99.95 && value < total) return '超过 99.9%'
  return `${+percent.toFixed(1)}%`
}

// Only compare two distinct, unambiguous leaders in a month with positive use.
function contrastingMonth(report: Report) {
  for (const m of report.months) {
    if (!m.tokens) continue
    const usage = report.clients.map((g) => ({ name: g.name, ...g.months[m.month - 1] }))
    const [byDay, nextDay] = usage.sort((a, b) => b.days - a.days)
    const [byToken, nextToken] = usage.sort((a, b) => b.tokens - a.tokens)
    if (byDay === byToken || nextDay?.days === byDay.days || nextToken?.tokens === byToken.tokens)
      continue
    return {
      title: `${m.month}月，${displayName(byToken.name, 22)} 用量最高`,
      body: `${displayName(byDay.name, 28)} 用了 ${byDay.days} 天，${displayName(byToken.name, 28)} 用了 ${byToken.days} 天。后者占当月用量的 ${share(byToken.tokens, m.tokens)}。`,
    }
  }
  return undefined
}

export function toolView(report: Report, category: Category, metric: Metric) {
  const noun = category === 'clients' ? '工具' : '模型'
  const groups = ranked(report[category], metric)
  const [winner] = groups
  const leaders = groups.filter((g) => g[metric] === winner[metric])
  const peak = winner[metric]
  const amounts = report.months.map((_, i) => Math.max(...groups.map((g) => g.months[i][metric])))
  const name = displayName(winner.name, 24)
  const change = leadChange(groups, metric)
  const contrast =
    category === 'clients' && metric === 'tokens' ? contrastingMonth(report) : undefined
  let title =
    metric === 'days'
      ? `${name} 用了 ${winner.days} 天`
      : `${name} 占总用量的 ${share(winner.tokens, report.total)}`
  let body = `共用过 ${groups.length} 个${noun}。${name} 的用量为 ${number(winner.tokens)} Tokens。`
  if (report.aggregates) {
    title = `共记录 ${groups.length} 个${noun}`
    body = '数据含汇总记录，仅比较已记录的用量和日期。'
  } else if (contrast) {
    title = contrast.title
    body = contrast.body
  } else if (change && metric === 'days') {
    const { a, b } = change
    title = `${monthRange(b.from, b.to)}，${displayName(b.name, 22)} 用得最勤`
    body = `${monthRange(a.from, a.to)}，${displayName(a.name, 26)} 每月的活跃天数最多。`
  } else if (leaders.length > 1) {
    title = `${leaders.length} 个${noun}并列${metric === 'days' ? '使用天数最多' : '用量最高'}`
    body = `各有 ${number(peak)}${metric === 'days' ? ' 个活跃日。' : ' Tokens。'}`
  } else if (metric === 'tokens') {
    body = `${name} 在 ${winner.days} 个活跃日里共用了 ${number(winner.tokens)} Tokens。`
  }
  return { noun, groups, amounts, title, body }
}

export function rankingFor(groups: Group[], metric: Metric, month: number) {
  return groups
    .map((g) => ({ name: g.name, value: month ? g.months[month - 1][metric] : g[metric] }))
    .filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value)
}

// Choose one scale for the whole table. Tiny nonzero cells must not round to zero.
export function columnScale(max: number, metric: Metric) {
  const factor =
    metric === 'days' ? 1 : max >= 1e13 ? 1e12 : max >= 1e9 ? 1e8 : max >= 1e4 ? 1e4 : 1
  const unit =
    metric === 'days'
      ? '天'
      : (factor === 1e12 ? '万亿 ' : factor === 1e8 ? '亿 ' : factor === 1e4 ? '万 ' : '') +
        'Tokens'
  function text(n: number) {
    if (!n) return '—'
    if (factor === 1) return number(n)
    if (n / factor < 0.05) return '<0.1'
    return (n / factor).toLocaleString('en-US', { maximumFractionDigits: 1 })
  }
  return { unit, text }
}
