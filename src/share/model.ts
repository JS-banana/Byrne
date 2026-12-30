import { compact, type Report } from '../report.ts'
import { isSparse, shortDate } from '../reports/ai/flow/chart.ts'

export type ShareInput = {
  report: Report
  sample: boolean
  partial?: boolean
  from?: string
  through?: string
  uncertain?: boolean
}

export const sizes = {
  portrait: { width: 1200, height: 1600 },
  landscape: { width: 1600, height: 840 },
}

export type Edition = 'orbit' | 'spectrum' | 'paper'

export function supportsOrbit(report: Report) {
  return !report.aggregates && !isSparse(report)
}

export type Format = keyof typeof sizes
export type Focus = 'total' | 'concentration'

export type PosterOptions = {
  format: Format
  focus: Focus
  signature: string
  daily: boolean
}

// The private view supplies only aggregate text. Daily artwork is a separate, optional input.
export function posterText(
  { report, sample, through, from, partial, uncertain }: ShareInput,
  { focus, signature, daily: requested }: PosterOptions,
) {
  const { year, total, halfDays, halfTokens, days, models, streak } = report
  const daily = requested && !report.aggregates
  const shortYear = through !== undefined && through < `${year}-12-31`
  const amount = compact(total, 2)
  const [digits, unit = ''] = amount.split(' ')
  const concentration = !report.aggregates && focus === 'concentration' && days.length > 1
  const rounded = Math.round((halfTokens / total) * 100)
  const share = rounded === 100 && halfTokens < total ? '>99' : String(rounded)
  const late = from && from !== `${year}-01-01`
  const heading = partial || shortYear || late ? '累计用量' : '全年用量'
  const warning = partial ? (uncertain ? '覆盖待核对' : '记录不全') : ''
  const stamp =
    daily && late
      ? `${shortDate(from)}至${through ? shortDate(through) : '12月31日'}`
      : shortYear && daily
        ? `截至 ${shortDate(through)}`
        : shortYear || late
          ? '年内累计'
          : ''
  const byline = signature.trim()
  const includeStreak = daily && days.length > 2
  const facts = [
    { label: report.aggregates ? '记录天数' : '活跃天数', value: `${days.length} 天` },
    includeStreak
      ? { label: '最长连用', value: `${streak} 天` }
      : { label: '工具数量', value: `${report.clients.length} 个` },
    { label: '模型数量', value: `${models.length} 个` },
  ]
  if (concentration) {
    facts.pop()
    facts.unshift({ label: `${heading} · Tokens`, value: amount })
  }
  const headline = concentration
    ? { title: `用量最高的 ${halfDays} 天`, digits: share, unit: '%', suffix: `${heading}占比` }
    : { title: heading, digits, unit, suffix: 'Tokens' }

  return {
    title: (byline ? `${year} 年 · ` : '') + headline.title,
    byline: byline || `${year} 年 AI 年报`,
    digits: headline.digits,
    unit: headline.unit,
    suffix: headline.suffix,
    facts,
    note: [sample && '示例', warning, report.aggregates > 0 && '含汇总记录', stamp]
      .filter(Boolean)
      .join(' · '),
    description: [
      `${year} 年 AI 年报`,
      sample && '示例',
      warning,
      report.aggregates > 0 && '含汇总记录',
      stamp,
      byline && `署名 ${byline}`,
      `${heading} ${amount} Tokens`,
      concentration && `${headline.title}占总量约 ${share}%`,
      `${report.aggregates ? '记录' : '活跃'} ${days.length} 天`,
      includeStreak ? `最长连用 ${streak} 天` : `${report.clients.length} 个工具`,
      !concentration && `${models.length} 个模型`,
      daily ? (isSparse(report) ? '显示使用日期和用量构成' : '包含每日用量图') : '仅显示汇总数据',
    ]
      .filter(Boolean)
      .join('，'),
  }
}

export function clipSignature(text: string) {
  const value = text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').normalize('NFC')
  if (typeof Intl.Segmenter !== 'function') return Array.from(value).slice(0, 12).join('')
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)
  let count = 0
  for (const part of segments) {
    if (count++ === 12 || part.index + part.segment.length > 128) return value.slice(0, part.index)
  }
  return value
}

export type PosterText = ReturnType<typeof posterText>

// A short series can have at most seven dates. A second row avoids
// squeezing seven full-size date labels and amounts into a portrait.
export function daySlots(days: Report['days']) {
  const columns = Math.ceil(days.length / (days.length > 4 ? 2 : 1))
  return days.map((d, i) => ({
    label: shortDate(d.date),
    amount: days.length > 2 ? compact(d.tokens, 1) : compact(d.tokens, 2),
    row: Math.floor(i / columns),
    column: i % columns,
    columns,
  }))
}
