import { parseUsage, type UsageData } from '../data/usage.ts'
import { maxSummaryBytes, parseSummary, SummaryError, type UsageSummary } from './summary.ts'

// Tokscale's graph can contain provider IDs, service names and other fields.
// Only the validated projection may reach the renderer.
export function graphSummary(raw: string, year: number, now = new Date()): UsageSummary {
  let usage: UsageData
  try {
    if (!raw.trimStart().startsWith('{')) throw new Error()
    usage = parseUsage(raw)
  } catch {
    throw new SummaryError('未获得可用的 Tokscale 日用量，请核对年份和客户端记录，或检查工具版本。')
  }
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  // Keep graph calendar labels even if the producer uses a different zone.
  let end = year === now.getFullYear() ? today : `${year}-12-31`
  for (const row of usage.rows) if (row.date > end) end = row.date
  return parseSummary({
    schemaVersion: 1,
    kind: 'ai-usage',
    source: { name: 'tokscale', adapterVersion: 1 },
    period: { year, start: `${year}-01-01`, end, coverage: 'unknown' },
    daily: usage.rows,
  })
}

export function stdinSummary(raw: string): UsageSummary {
  if (new TextEncoder().encode(raw).byteLength > maxSummaryBytes)
    throw new SummaryError('本机摘要过大。')
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new SummaryError('标准输入中没有完整的 JSON 摘要，请让统计工具重新生成。')
  }
  return parseSummary(data)
}
