import type { UsageData, UsageRow } from './data/usage.ts'

const clients = new Map(
  Object.entries({
    claude: 'Claude Code',
    claudecode: 'Claude Code',
    'claude-code': 'Claude Code',
    codex: 'Codex',
    cursor: 'Cursor',
    agy: 'Antigravity CLI',
    'antigravity-cli': 'Antigravity CLI',
    pi: 'Pi',
    dsh: 'DeepSeek Harness',
    opencode: 'OpenCode',
    zcode: 'ZCode',
    kimi: 'Kimi Code',
    hermes: 'Hermes Agent',
    workbuddy: 'WorkBuddy',
    gemini: 'Gemini CLI',
    'gemini-cli': 'Gemini CLI',
    amp: 'Amp',
    cline: 'Cline',
    copilot: 'GitHub Copilot',
    goose: 'Goose',
  }),
)

export const clientTitle = (name: string) => clients.get(name.toLowerCase()) ?? name

export const tokenKeys = ['input', 'output', 'cacheRead', 'cacheWrite', 'reasoning'] as const
export const tokenLabels = ['输入', '输出', '缓存读取', '缓存写入', '推理']
export function tokens(row: UsageRow) {
  return row.input + row.output + row.cacheRead + row.cacheWrite + row.reasoning
}

// Keep long vendor IDs legible in a headline. Detailed views retain the full label.
export function displayName(name: string, limit = 32) {
  const chars = Array.from(name)
  const length = /\P{ASCII}/u.test(name) ? Math.floor(limit * 0.62) : limit
  if (chars.length <= length) return name
  const suffix = Math.ceil(length / 3)
  return `${chars.slice(0, length - suffix - 1).join('')}…${chars.slice(-suffix).join('')}`
}

export const number = (value: number) => value.toLocaleString('en-US')
export function compact(n: number, digits = 1) {
  const power = n >= 1e12 ? 12 : n >= 1e8 ? 8 : n >= 1e4 ? 4 : 0
  if (!power) return number(n)
  const value = +(n / 10 ** power).toFixed(digits)
  if (value === 10000 && power < 12) return compact(10 ** (power + 4), digits)
  return number(value) + (power === 12 ? ' 万亿' : power === 8 ? ' 亿' : ' 万')
}
export const monthText = (month: number) =>
  `${['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'][month - 1]}月`
export const dateText = (date: string) =>
  `${Number(date.slice(5, 7))} 月 ${Number(date.slice(-2))} 日`
export const dollars = (n: number) =>
  n > 0 && n < 0.01 ? '< $0.01' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export type Month = { month: number; days: number; tokens: number }
export type Day = { date: string; tokens: number }
export type Metric = 'tokens' | 'days'
export type Group = {
  name: string
  tokens: number
  days: number
  months: Month[]
}

function monthsOfYear(): Month[] {
  return Array.from({ length: 12 }, (_, i) => ({ month: i + 1, days: 0, tokens: 0 }))
}

function ranking(rows: UsageRow[], key: 'client' | 'model') {
  const groups = new Map<string, Map<string, number>>()
  for (const row of rows) {
    const name = key === 'client' ? clientTitle(row.client) : row.model
    const byDay = groups.get(name) ?? new Map<string, number>()
    byDay.set(row.date, (byDay.get(row.date) ?? 0) + tokens(row))
    groups.set(name, byDay)
  }
  return Array.from(groups, ([name, byDay]): Group => {
    const months = monthsOfYear()
    let sum = 0
    for (const [date, count] of byDay) {
      const month = months[Number(date.slice(5, 7)) - 1]
      month.days++
      month.tokens += count
      sum += count
    }
    return { name, tokens: sum, days: byDay.size, months }
  })
}

export function ranked(groups: Group[], key: Metric) {
  const tie = key === 'tokens' ? 'days' : 'tokens'
  return [...groups].sort(
    (a, b) => b[key] - a[key] || b[tie] - a[tie] || a.name.localeCompare(b.name),
  )
}

// Only narrate changes supported by consecutive, unambiguous months on both sides.
export function leadChange(groups: Group[], key: Metric) {
  const runs: { name: string; from: number; to: number }[] = []
  for (let i = 0; i < 12; i++) {
    let max = 0
    let name = ''
    for (const group of groups) {
      const value = group.months[i][key]
      if (value > max) {
        max = value
        name = group.name
      } else if (value === max) name = ''
    }
    if (!name) continue
    const previous = runs.at(-1)
    if (previous?.name === name && previous.to === i) previous.to++
    else runs.push({ name, from: i + 1, to: i + 1 })
  }
  for (let i = 1; i < runs.length; i++) {
    const a = runs[i - 1]
    const b = runs[i]
    if (a.to > a.from && b.to > b.from && a.to + 1 === b.from) return { a, b }
  }
  return undefined
}

export function activeYears(usage: UsageData) {
  return [
    ...new Set(
      usage.rows.filter((row) => tokens(row) > 0).map((row) => Number(row.date.slice(0, 4))),
    ),
  ].sort((a, b) => b - a)
}

// Both exports contain calendar days. Keep those labels even on a device in another time zone.
export function reportFor(usage: UsageData, year: number) {
  const rows = usage.rows.filter((r) => r.date.startsWith(`${year}-`) && tokens(r) > 0)
  if (!rows.length) throw new Error('这一年还没有大于零的 Token 记录。')
  const byDay = new Map<string, number>()
  const breakdown = tokenKeys.map(() => 0)
  let partial = false
  let cost: number | null = null
  let aggregates = 0

  for (const row of rows) {
    byDay.set(row.date, (byDay.get(row.date) ?? 0) + tokens(row))
    tokenKeys.forEach((key, i) => {
      breakdown[i] += row[key]
    })
    if (row.usd === null || row.unpriced) partial = true
    if (row.usd !== null) cost = (cost ?? 0) + row.usd
    aggregates += row.aggregates ?? 0
  }

  const total = breakdown.reduce((a, b) => a + b, 0)
  const days = Array.from(byDay, ([date, tokens]) => ({ date, tokens })).sort((a, b) =>
    a.date.localeCompare(b.date),
  )
  const months = monthsOfYear()
  let streak = 0
  let start = 0
  let bestStart = 0
  for (let i = 0; i < days.length; i++) {
    const day = days[i]
    const month = months[Number(day.date.slice(5, 7)) - 1]
    month.days++
    month.tokens += day.tokens
    if (i && Date.parse(day.date) - Date.parse(days[i - 1].date) !== 86400000) start = i
    if (i - start + 1 > streak) {
      bestStart = start
      streak = i - start + 1
    }
  }
  const descending = [...days].sort((a, b) => b.tokens - a.tokens)
  let halfDays = 0
  let halfTokens = 0
  while (halfTokens < total / 2) halfTokens += descending[halfDays++].tokens

  const peak = months.reduce((a, b) => (b.tokens > a.tokens ? b : a))
  const frequent = months.reduce((a, b) => (b.days > a.days ? b : a))
  const peakTie = months.filter((m) => m.tokens === peak.tokens).length > 1
  const frequentTie = months.filter((m) => m.days === frequent.days).length > 1
  const seenMonths = months.filter((m) => m.days > 0).length
  const singleMonth = seenMonths === 1
  const daysInYear = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365
  const range =
    dateText(days[0].date) + (days.length > 1 ? ` — ${dateText(days[days.length - 1].date)}` : '')
  let title = [`${monthText(peak.month)}用量最高，`, `${monthText(frequent.month)}用得最勤。`]
  if (days.length === daysInYear) {
    title = ['从元旦到年末，', '每天都有记录。']
  } else if (singleMonth) {
    title =
      days.length === 1
        ? [`${dateText(days[0].date)}，`, '留下了一页记录。']
        : [`${monthText(peak.month)}，`, `有 ${days.length} 天用过 AI。`]
  } else if (!peakTie && !frequentTie && peak.month === frequent.month) {
    title = [`${monthText(peak.month)}最常用 AI，`, '用量也最高。']
  } else if (frequentTie || peakTie) {
    title = [`有记录的 ${seenMonths} 个月，`, `共 ${days.length} 天。`]
  }
  return {
    year,
    rows,
    months,
    days,
    total,
    range,
    seenMonths,
    singleMonth,
    title,
    peak,
    frequent,
    peakTie,
    frequentTie,
    breakdown,
    partial,
    cost,
    aggregates,
    busiest: descending[0],
    halfDays,
    halfTokens,
    streak,
    streakStart: days[bestStart].date,
    streakEnd: days[bestStart + streak - 1].date,
    clients: ranking(rows, 'client'),
    models: ranking(rows, 'model'),
  }
}

export type Report = ReturnType<typeof reportFor>
