import type { PromptStats } from '../data/prompts.ts'
import { calendarDay, type UsageData, type UsageRow, validateUsage } from '../data/usage.ts'
import { tokens } from '../report.ts'
import { parseTerms } from './terms.ts'

export const maxSummaryBytes = 32 * 1024 * 1024

export type UsageSummary = {
  schemaVersion: 1
  kind: 'ai-usage'
  source: { name: 'neko' | 'tokscale'; adapterVersion: 1 }
  period: {
    year: number
    start: string
    end: string
    timeZone?: string
    coverage: 'full' | 'partial' | 'unknown'
  }
  daily: UsageRow[]
}

export type LocalReport = {
  usage: UsageData
  year: number
  from?: string
  through?: string
  timeZone?: string
  partial: boolean
  uncertain?: boolean
  demo: boolean
  words?: PromptStats
}

export class SummaryError extends Error {}

function invalid(message = '本机摘要格式有误，请更新统计工具后重新生成。'): never {
  throw new SummaryError(message)
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}

function readPeriod(value: unknown): UsageSummary['period'] {
  const { year, start, end, timeZone, coverage } = object(value)
  if (typeof year !== 'number' || !Number.isInteger(year) || year < 1000 || year > 9999) invalid()
  if (coverage !== 'full' && coverage !== 'partial' && coverage !== 'unknown') invalid()
  if (timeZone !== undefined) {
    if (typeof timeZone !== 'string' || !/^[a-z0-9_+/-]{1,64}$/i.test(timeZone)) invalid()
    try {
      new Intl.DateTimeFormat('en', { timeZone })
    } catch {
      invalid('摘要中的时区无效，请在统计工具中核对时区。')
    }
  }
  // Dates are labels in the producer's calendar. Never shift them to the browser's zone.
  const first = calendarDay(start)
  const last = calendarDay(end)
  if (!first.startsWith(`${year}-`) || !last.startsWith(`${year}-`) || first > last) {
    invalid('统计起止日期应在同一个自然年内。')
  }
  return { year, start: first, end: last, coverage, ...(timeZone ? { timeZone } : {}) }
}

function checkLabel(text: string) {
  // Keep vendor/model IDs, but do not forward paths, URLs or obvious credentials.
  if (
    /(?:^|\s)(?:\.{1,2}\/|~?\/|[a-z]:\/)|:\/\/|@|[?#=]|(?:^|[/\s])(?:sk-|ghp_|github_pat_)/iu.test(
      text,
    )
  )
    invalid('工具或模型名称包含不适合展示的标识，请在统计工具中检查。')
}

// Both launch and browser paths validate version, boundaries and totals. No object from
// the producer is spread into the page. Extra fields such as raw conversations stay out.
export function parseSummary(value: unknown): UsageSummary {
  const data = object(value)
  if (data.schemaVersion !== 1 || data.kind !== 'ai-usage') {
    invalid('暂不支持这份报告的类型或版本，请更新统计工具与网页后重试。')
  }
  const source = object(data.source)
  if ((source.name !== 'neko' && source.name !== 'tokscale') || source.adapterVersion !== 1) {
    invalid('暂不支持这个统计来源或适配器版本。')
  }
  if (!Array.isArray(data.daily)) invalid()
  if (!data.daily.length) invalid('所选年份没有用量记录。请核对年份或统计来源。')
  try {
    const period = readPeriod(data.period)
    const { rows } = validateUsage(source.name === 'neko' ? 'Neko' : 'Tokscale', data.daily)
    let total = 0
    for (const row of rows) {
      if (row.date < period.start || row.date > period.end) invalid('摘要中的日期超出统计范围。')
      checkLabel(row.client)
      checkLabel(row.model)
      total += tokens(row)
    }
    if (!total) invalid('所选年份没有有效用量。请核对年份或统计来源。')
    if (data.totalTokens !== undefined && data.totalTokens !== total)
      invalid('摘要总量与明细不一致。')
    return {
      schemaVersion: 1,
      kind: 'ai-usage',
      source: { name: source.name, adapterVersion: 1 },
      period,
      daily: rows,
    }
  } catch (error) {
    if (error instanceof SummaryError) throw error
    invalid('摘要中的日期、数值或明细有误，请重新生成。')
  }
}

export function decodeReport(encoded: string): LocalReport {
  if (encoded.length > 4 * Math.ceil(maxSummaryBytes / 3)) invalid('本机摘要过大。')
  let envelope: Record<string, unknown>
  try {
    const binary = atob(encoded)
    if (binary.length > maxSummaryBytes) invalid('本机摘要过大。')
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    envelope = object(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
  } catch {
    invalid('本机报告不完整，请从统计工具重新打开。')
  }
  if (typeof envelope.demo !== 'boolean') invalid()
  const { source, period, daily } = parseSummary(envelope.summary)
  let words: PromptStats | undefined
  if (envelope.words !== undefined) {
    if (source.name !== 'tokscale' || envelope.demo) invalid()
    try {
      words = parseTerms(envelope.words, period.year)
    } catch {
      invalid('常用语摘要有误，请去掉 --words 重新生成。')
    }
  }
  return {
    year: period.year,
    from: period.start,
    through: period.end,
    ...(period.timeZone ? { timeZone: period.timeZone } : {}),
    uncertain: period.coverage === 'unknown',
    // A complete March–December interval is not missing records.
    partial: period.coverage !== 'full',
    usage: { source: source.name === 'neko' ? 'Neko' : 'Tokscale', rows: daily },
    demo: envelope.demo,
    ...(words ? { words } : {}),
  }
}

// Call once at the offline entry point, before React mounts (including Strict Mode).
export function takeLocalReport(): LocalReport | undefined {
  const handoff = location.hostname === '127.0.0.1' && location.pathname.startsWith('/report/')
  if (handoff) history.replaceState(null, '', '/')
  const node = document.getElementById('local-report')
  const encoded = node?.textContent
  node?.remove()
  if (handoff && !encoded) invalid('本机报告不完整，请从统计工具重新打开。')
  if (!encoded) return undefined
  return decodeReport(encoded)
}
