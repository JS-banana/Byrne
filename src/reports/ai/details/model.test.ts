import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { UsageRow } from '../../../data/usage.ts'
import { exampleUsage } from '../../../example.ts'
import { reportFor } from '../../../report.ts'
import { columnScale, dailyStory, dayView, rankingFor, toolView, visibleMonths } from './model.ts'

function row(date: string, input: number, client = 'codex', model = 'main'): UsageRow {
  return {
    date,
    input,
    client,
    model,
    output: 0,
    reasoning: 0,
    cacheRead: 0,
    cacheWrite: 0,
    requests: 1,
    unpriced: 0,
    usd: null,
  }
}
const fixture = (rows: UsageRow[]) => reportFor({ source: 'Neko', rows }, 2024)

test('月历按来源日期定位到闰日，合并同日多行，同时区分空月和截止后日期', () => {
  const report = fixture([row('2024-02-29', 5), row('2024-02-29', 13, 'pi'), row('2024-03-01', 11)])
  const leap = dayView(report, { month: 2, peaks: false })
  assert.equal(leap.bars.length, 29)
  assert.equal(leap.firstColumn, 4)
  assert.deepEqual(leap.selected, { date: '2024-02-29', tokens: 18 })
  assert.equal(dayView(report, { month: 1, peaks: false }).selected, undefined)
  assert.equal(dayView(report, { month: 4, peaks: false }, '2024-03-01').current.month, 3)
  assert.deepEqual(
    visibleMonths(report, '2024-03-01').map((m) => m.month),
    [1, 2, 3],
  )
})

test('按前若干天达到一半的精确集合选择日期，切到不同月份时不保留上月日期', () => {
  const report = reportFor(exampleUsage, 2026)
  const peaks = dayView(report, { peaks: true, month: 6, date: '2026-12-03' })
  assert.equal(peaks.bars.length, 23)
  assert.equal(
    peaks.bars.reduce((sum, d) => sum + d.tokens, 0),
    report.halfTokens,
  )
  assert.equal(peaks.selected?.date, '2026-12-03')
  assert.equal(peaks.rank, 23)
  const month = dayView(report, { peaks: false, month: 6, date: '2026-12-03' })
  assert.equal(month.selected?.date, '2026-06-22')
  assert.match(dailyStory(report, true).title, /23 天.*51%/)
  const story = dailyStory(report, false)
  assert.match(story.title, /3月.*6月/s)
  assert.match(story.body, /25\.9%.*24 天/)
})

test('按天并列时日期排序稳定，同量边界不额外纳入日期', () => {
  const report = fixture([row('2024-01-13', 10), row('2024-01-14', 10), row('2024-01-12', 10)])
  const view = dayView(report, { peaks: true, month: 1, date: '2024-01-13' })
  assert.deepEqual(
    view.bars.map((d) => d.date),
    ['2024-01-12', '2024-01-13'],
  )
  assert.equal(view.tiesAtCut, true)
  assert.equal(view.rank, 1)
  assert.equal(view.tied, true)
  assert.match(dailyStory(fixture([row('2024-06-01', 100)]), false).title, /6月1日/)
  assert.match(
    dailyStory(fixture([row('2024-06-01', 1), row('2024-07-01', 1)]), false).body,
    /并列/,
  )
})

test('工具、模型和统计方式切换后，标题与排行引用相应的证据', () => {
  const report = reportFor(exampleUsage, 2026)
  const tools = toolView(report, 'clients', 'days')
  assert.match(tools.title, /7月至10月.*Codex/)
  const amounts = toolView(report, 'clients', 'tokens')
  assert.match(amounts.title, /8月.*Claude Code/)
  assert.match(amounts.body, /49\.4%/)
  assert.equal(rankingFor(amounts.groups, 'tokens', 8)[0].value, 2961936)
  assert.equal(rankingFor(tools.groups, 'days', 8)[0].value, 11)
  assert.deepEqual(
    rankingFor(tools.groups, 'days', 11).map(({ rank, tied, value }) => [rank, tied, value]),
    [
      [1, true, 8],
      [1, true, 8],
      [3, false, 2],
    ],
  )
  assert.match(toolView(report, 'models', 'days').title, /78 天/)
  assert.match(toolView(report, 'models', 'tokens').title, /42\.2%/)
})

test('空月不产生冠军，长模型名在明细中保留，年度并列不会报成单个赢家', () => {
  const long = `model/${'abc'.repeat(40)}`
  const report = fixture([row('2024-01-14', 5, 'pi', 'tiny'), row('2024-02-27', 5, 'pi', long)])
  const data = toolView(report, 'models', 'tokens')
  assert.match(data.title, /并列/)
  assert.equal(data.amounts[2], 0)
  assert.deepEqual(rankingFor(data.groups, 'tokens', 3), [])
  assert.equal(rankingFor(data.groups, 'tokens', 2)[0].name, long)
  assert.equal(rankingFor(data.groups, 'tokens', 0).length, 2)
  const scale = columnScale(123456789, 'tokens')
  assert.equal(scale.text(0), '—')
  assert.equal(scale.text(1), '<0.1')
  assert.equal(scale.unit, '万 Tokens')
})
