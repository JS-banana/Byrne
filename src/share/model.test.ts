import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { UsageRow } from '../data/usage.ts'
import { exampleUsage } from '../example.ts'
import { reportFor } from '../report.ts'
import {
  clipSignature,
  daySlots,
  type PosterOptions,
  posterText,
  sizes,
  supportsOrbit,
} from './model.ts'

const options: PosterOptions = { format: 'portrait', daily: true, signature: '', focus: 'total' }
const row = (date: string, input: number): UsageRow => ({
  date,
  input,
  model: 'never-export-model',
  client: 'never-export-client',
  cacheRead: 0,
  cacheWrite: 0,
  output: 0,
  reasoning: 0,
  requests: 1,
  unpriced: 0,
  usd: 5678.91,
})

test('年轮只用于逐日记录足够的报告，跨日汇总与稀疏记录沿用原有风格', () => {
  const full = reportFor(exampleUsage, 2026)
  assert.equal(supportsOrbit(full), true)
  assert.equal(supportsOrbit({ ...full, aggregates: 1 }), false)
  assert.equal(supportsOrbit({ ...full, days: full.days.slice(0, 2) }), false)
})

test('两种画幅使用报告数据，示例图标明来源，高峰占比取自报告', () => {
  const report = reportFor(exampleUsage, 2026)
  const input = { report, sample: true }
  assert.deepEqual(sizes.portrait, { width: 1200, height: 1600 })
  assert.deepEqual(sizes.landscape, { width: 1600, height: 840 })
  const full = posterText(input, options)
  assert.equal(full.note, '示例')
  assert.equal(full.digits, '1.85')
  assert.equal(full.unit, '亿')
  assert.deepEqual(
    full.facts.map((f) => f.value),
    ['186 天', '6 天', '5 个'],
  )
  const peak = posterText(input, { ...options, focus: 'concentration', format: 'landscape' })
  assert.equal(peak.digits + peak.unit, '51%')
  assert.equal(peak.title, '用量最高的 23 天')
  assert.equal(peak.facts[0].value, '1.85 亿')
})

test('隐去逐日信息后，相同汇总的不同日期分布得到相同文案，不带原始标识与金额', () => {
  const make = (month: string) => ({
    report: reportFor(
      { source: 'Neko', rows: [row(`2024-${month}-08`, 59000), row(`2024-${month}-23`, 41000)] },
      2024,
    ),
    through: `2024-${month}-26`,
    sample: false,
    partial: true,
  })
  const hidden = { ...options, daily: false, focus: 'concentration' as const }
  const safe = posterText(make('02'), hidden)
  assert.deepEqual(safe, posterText(make('10'), hidden))
  assert.doesNotMatch(JSON.stringify(safe), /never-export|5678|02-|10-|26日|截至/)
  assert.match(safe.note, /记录不全/)
  assert.equal(safe.digits, '59')
  assert.equal(safe.title, '用量最高的 1 天')
  assert.match(posterText(make('02'), options).note, /截至 2月26日/)
})

test('只有一天时回退为总量，年末不标截止日，缺价不影响用量完整性', () => {
  const report = reportFor(
    { source: 'Neko', rows: [{ ...row('2024-02-29', 42), usd: null, unpriced: 1 }] },
    2024,
  )
  const text = posterText(
    { report, sample: false, through: '2024-12-31' },
    { ...options, focus: 'concentration', signature: '  小海  ' },
  )
  assert.equal(text.digits, '42')
  assert.equal(text.unit, '')
  assert.equal(text.byline, '小海')
  assert.equal(text.title, '2024 年 · 全年用量')
  assert.equal(text.note, '')
})

test('极端集中时，未计入的活动日不会被舍入成 100%', () => {
  const report = reportFor(
    { source: 'Neko', rows: [row('2024-06-30', 2_300_000), row('2024-12-31', 1)] },
    2024,
  )
  const text = posterText({ report, sample: false }, { ...options, focus: 'concentration' })
  assert.equal(text.digits + text.unit, '>99%')
})

test('署名按可见字符限制，输入法组词后保留中文和完整 emoji', () => {
  assert.equal(clipSignature('一二三四五六七八九十甲乙丙丁'), '一二三四五六七八九十甲乙')
  const family = '👩‍💻'
  assert.equal(clipSignature(family.repeat(15)), family.repeat(12))
  assert.equal(clipSignature('hi\n\u202E你好'), 'hi你好')
})
test('关闭日图后移除日历范围和连续天数；覆盖未知与确定缺失分开', () => {
  const report = reportFor(exampleUsage, 2026)
  const input = {
    report,
    sample: false,
    partial: true,
    uncertain: true,
    from: '2026-03-08',
    through: '2026-06-21',
  }
  const full = posterText(input, options)
  assert.match(full.note, /覆盖待核对.*3月8日至6月21日/)
  const hidden = posterText(input, { ...options, daily: false })
  assert.doesNotMatch(JSON.stringify(hidden), /3月8日|6月21日|最长连用|记录不全/)
})

test('稀疏海报用量按日排版，最多四列并保留起止日期', () => {
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-02-0${i + 1}`,
    tokens: 5823456 + i,
  }))
  const slots = daySlots(days)
  assert.deepEqual(
    slots.map((s) => s.row),
    [0, 0, 0, 0, 1, 1, 1],
  )
  assert.deepEqual(
    slots.map((s) => s.column),
    [0, 1, 2, 3, 0, 1, 2],
  )
  assert.ok(slots.every((s) => s.amount === '582.3 万' && s.columns === 4))
  assert.equal(slots[0].label, '2月1日')
  assert.equal(slots[6].label, '2月7日')
})

test('跨日汇总记录只出汇总图，不暗示高峰、连用或精确活跃日期', () => {
  const report = reportFor(
    {
      source: 'Neko',
      rows: [
        { ...row('2024-02-29', 100), aggregates: 3 },
        row('2024-03-01', 6),
        row('2024-03-02', 6),
      ],
    },
    2024,
  )
  const text = posterText(
    { report, sample: false, through: '2024-03-02' },
    { ...options, focus: 'concentration' },
  )
  assert.match(text.note, /含汇总记录/)
  assert.match(text.description, /仅显示汇总数据/)
  assert.doesNotMatch(JSON.stringify(text), /连用|活跃|最高|3月2日/)
})

test('明确的年中起点不等于数据缺失，隐藏日期后仍标记年内累计', () => {
  const report = reportFor(
    { source: 'Neko', rows: [row('2026-04-04', 456), row('2026-12-29', 400)] },
    2026,
  )
  const input = { report, sample: false, from: '2026-03-08', partial: false }
  const full = posterText(input, options)
  assert.equal(full.title, '累计用量')
  assert.equal(full.note, '3月8日至12月31日')
  const hidden = posterText(input, { ...options, daily: false })
  assert.equal(hidden.note, '年内累计')
  assert.doesNotMatch(hidden.description, /全年用量|记录不全|待核对|3月8日/)
})
