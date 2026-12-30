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
const monthRange = (from: number, to: number) => `${from}月至${to}月`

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
      title: `${days.length} 天有用量记录`,
      body: '含跨日汇总，部分用量集中记在同一天。',
    }
  if (days.length === 1)
    return {
      title: `仅${shortDate(days[0].date)}有记录`,
      body: '',
    }
  if (peaks) {
    const rounded = Math.round((halfTokens / total) * 100)
    const ratio = rounded === 100 && halfTokens < total ? '占比超过 99%' : `占总用量的 ${rounded}%`
    return {
      title: `用量最高的 ${halfDays} 天，${ratio}`,
      body: `合计 ${number(halfTokens)} Tokens`,
    }
  }
  if (report.singleMonth)
    return {
      title: `${peak.month}月活跃 ${peak.days} 天`,
      body: '',
    }
  const topUsage = `${peak.month}月用量最高`
  const topDays = `${frequent.month}月最活跃`
  const usage = share(peak.tokens, total)
  if (peakTie && frequentTie)
    return {
      title: `${report.seenMonths} 个月有记录`,
      body: `月用量和活跃天数均有并列，最高分别为 ${compact(peak.tokens, 2)} Tokens 和 ${frequent.days} 天。`,
    }
  if (peakTie) return { title: topDays, body: `活跃 ${frequent.days} 天。多个月份用量并列最高。` }
  if (frequentTie) return { title: topUsage, body: `用量占比 ${usage}。多个月份并列最活跃。` }
  if (peak.month === frequent.month)
    return { title: `${topUsage}\n也最活跃`, body: `活跃 ${peak.days} 天，用量占比 ${usage}。` }
  return {
    title: `${topUsage}\n${topDays}`,
    body: `${peak.month}月用量占比 ${usage}，${frequent.month}月活跃 ${frequent.days} 天。`,
  }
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
      title: [`${m.month}月，${displayName(byToken.name, 22)}`, '用量最高'],
      body: `当月用量占比 ${share(byToken.tokens, m.tokens)}，比 ${displayName(byDay.name, 28)} 少用 ${byDay.days - byToken.days} 天。`,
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
      ? [name, `用了 ${winner.days} 天`]
      : [name, `用量占比 ${share(winner.tokens, report.total)}`]
  let body = `共 ${number(winner.tokens)} Tokens，用量占比 ${share(winner.tokens, report.total)}。`
  if (report.aggregates) {
    title = [`共记录 ${groups.length} 个${noun}`]
    body = '含跨日汇总，天数按记录日期计算。'
  } else if (contrast) {
    title = contrast.title
    body = contrast.body
  } else if (change && metric === 'days') {
    const { a, b } = change
    title = [`${monthRange(b.from, b.to)}，`, `最常用 ${displayName(b.name, 22)}`]
    body = `${monthRange(a.from, a.to)}，${displayName(a.name, 26)} 每月活跃天数最多。`
  } else if (leaders.length > 1) {
    title = [`${leaders.length} 个${noun}并列第一`]
    body = metric === 'days' ? `各活跃 ${peak} 天` : `各用 ${number(peak)} Tokens`
  } else if (metric === 'tokens') {
    body = `活跃 ${winner.days} 天，合计 ${number(winner.tokens)} Tokens。`
  }
  return { noun, groups, amounts, title: title.join(' '), phrases: title, body }
}

export function rankingFor(groups: Group[], metric: Metric, month: number) {
  const rows = groups
    .map((g) => ({ name: g.name, value: month ? g.months[month - 1][metric] : g[metric] }))
    .filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value)
  let rank = 0
  return rows.map((row, index) => {
    const same = rows[index - 1]?.value === row.value
    if (!same) rank = index + 1
    return { ...row, rank, tied: same || rows[index + 1]?.value === row.value }
  })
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
