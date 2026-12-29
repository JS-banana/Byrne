import { createPromptStats } from './data/prompts.ts'
import type { UsageData, UsageRow } from './data/usage.ts'

// A fixed, fictional edition. All the charts go through the same aggregation as imported data.
const active = [10, 14, 12, 16, 19, 24, 15, 13, 17, 18, 12, 16]
const millions = [6, 15, 48, 11, 14, 26, 12, 6, 10, 21, 7, 9]

function edition(): UsageData {
  const rows: UsageRow[] = []
  let seed = 2026
  const next = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  active.forEach((count, index) => {
    const n = new Date(Date.UTC(2026, index + 1, 0)).getUTCDate()
    const pool = Array.from({ length: n }, (_, i) => i + 1)
    const dates = Array.from(
      { length: count },
      () => pool.splice(Math.floor(next() * pool.length), 1)[0],
    )
    const weights = dates.map(() => 0.03 + next() ** 3)
    const sum = weights.reduce((a, b) => a + b)
    let left = millions[index] * 1e6
    dates.forEach((d, i) => {
      const date = `2026-${String(index + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const usage = i === count - 1 ? left : Math.round((millions[index] * 1e6 * weights[i]) / sum)
      left -= usage
      const main = next() < (index < 6 ? 0.87 : 0.35) ? 'claude' : 'codex'
      const others =
        next() < 0.25 ? 'cursor' : next() < 0.34 ? (main === 'claude' ? 'codex' : 'claude') : null
      const second = others ? Math.floor(usage * (next() * 0.4 + 0.1)) : 0
      for (const client of others ? [main, others] : [main]) {
        const total = client === main ? usage - second : second
        const model =
          client === 'claude'
            ? index < 5
              ? 'Claude Sonnet 4.5'
              : 'Claude Opus 4.6'
            : client === 'cursor'
              ? 'Composer'
              : index < 7
                ? 'GPT-5.2'
                : 'GPT-5.3 Codex'
        const input = Math.round(total * 0.18)
        const output = Math.round(total * 0.09)
        const reasoning = Math.round(total * 0.06)
        const cacheWrite = Math.round(total * 0.05)
        rows.push({
          date,
          client,
          model,
          input,
          output,
          reasoning,
          cacheWrite,
          cacheRead: total - input - output - reasoning - cacheWrite,
          requests: Math.ceil(total / 7000),
          unpriced: 0,
          usd: (total / 1e6) * (client === 'claude' ? 2.5 : 1.8),
        })
      }
    })
  })
  return { source: 'Neko', rows }
}
export const exampleUsage = edition()

// The fictional history goes through the same filtering, segmentation and ranking
// as an imported file. Only the topics and the writing schedule are fixtures.
export function examplePrompts() {
  const stats = createPromptStats(2026)
  const dates = [...new Set(exampleUsage.rows.map((row) => row.date))].sort()
  const early = [
    '设计',
    '设计',
    '测试',
    '排版',
    '设计',
    '交互',
    '摄影',
    'SwiftUI',
    '字距',
    '配色',
    '留白',
    '画册',
  ]
  const late = [
    '测试',
    '测试',
    '设计',
    '性能',
    '测试',
    '日志',
    'API',
    '内存',
    '重构',
    '兼容',
    '测试',
    '发布',
  ]
  const subjects = [
    '设计',
    '测试',
    '陶瓷',
    '咖啡',
    '展览',
    'React',
    '旅行',
    '日历',
    '封面',
    '小程序',
    '阅读',
    '书店',
    '翻译',
    '字体',
    '地图',
    '动画',
    '海报',
    '印刷',
    '桌面',
    '前端',
    '唱片',
    '海边',
    '书签',
    '后端',
    '周报',
    '笔记',
    '窗口',
    '网页',
    '相机',
    '数据',
  ]
  dates.forEach((date, i) => {
    const month = Number(date.slice(5, 7)) - 1
    const topics = month < 6 ? early : late
    const repeat =
      i < 148 && i % 4 === 0
        ? '留白再多一点'
        : i % 7 === 1
          ? '先别改'
          : i % 10 === 1
            ? '你确定吗'
            : i % 6 === 0
              ? '再短一点'
              : '跑一遍'
    for (let j = 0; j < 3 + (i % 6); j++) {
      const topic = topics[(i * 3 + j * 7 + month) % topics.length]
      const other = subjects[(i * 7 + j * 5 + month) % subjects.length]
      const phrase = !j && (repeat !== '跑一遍' || i % 9 === 0) ? `${repeat}，` : ''
      const text = `${phrase + topic}、${other}`
      const timestamp = new Date(2026, month, Number(date.slice(-2)), 10 + j).getTime()
      stats.addLine(
        JSON.stringify(i % 2 ? { ts: timestamp / 1000, text } : { timestamp, display: text }),
      )
    }
  })
  return stats.finish()
}
