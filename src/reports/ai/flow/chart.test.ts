import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { UsageRow } from '../../../data/usage.ts'
import { exampleUsage } from '../../../example.ts'
import { reportFor } from '../../../report.ts'
import {
  axisDates,
  createChart,
  dailyLeaders,
  dateIndex,
  isSparse,
  peakObservation,
  touchIndex,
} from './chart.ts'
import { ridgeHeight } from './paint.ts'
import { threadCounts } from './weave.ts'

function row(date: string, input: number, model = 'One'): UsageRow {
  return {
    date,
    client: 'codex',
    model,
    input,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    reasoning: 0,
    usd: null,
    unpriced: null,
    requests: null,
  }
}

function fixture(...rows: UsageRow[]) {
  return reportFor({ source: 'Neko', rows }, 2024)
}

test('主图、月份、选中日与统计结果使用同一份示例', () => {
  const report = reportFor(exampleUsage, 2026)
  const chart = createChart(report)
  assert.equal(chart.calendar.length, 365)
  assert.equal(chart.calendar[chart.peak].date, report.busiest.date)
  assert.equal(
    chart.calendar.reduce((sum, d) => sum + d.tokens, 0),
    report.total,
  )
  for (const m of chart.months) {
    assert.equal(m.tokens, report.months[m.month - 1].tokens)
    assert.equal(m.days, report.months[m.month - 1].days)
    assert.equal(m.length, m.available)
    assert.equal(chart.calendar[m.start].date.slice(-2), '01')
  }
  assert.deepEqual(peakObservation(report, chart), { date: '3月17日', month: 4 })
})

test('UTC 日历保留闰日与空月，游标和绘图在年初年末对齐', () => {
  const chart = createChart(fixture(row('2024-02-29', 9), row('2024-12-31', 5)))
  assert.equal(chart.calendar.length, 366)
  assert.equal(chart.months[0].tokens, 0)
  assert.equal(chart.months[0].available, 31)
  assert.equal(chart.months[1].length, 29)
  assert.equal(chart.months[2].start, 60)
  assert.equal(chart.peak, 59)
  assert.equal(dateIndex(-1, chart), 0)
  assert.equal(dateIndex(1, chart), 365)
  for (let i = 0; i < chart.calendar.length; i++) {
    const center: number = (i + 0.5) / chart.calendar.length
    assert.equal(dateIndex(center, chart), i)
    assert.ok(Math.abs(ridgeHeight(chart, center) - (0.826 - chart.smooth[i] * 0.627)) < 1e-10)
  }
})

test('年中生成保留完整横轴，平滑和选择范围仅到截止日', () => {
  const report = fixture(row('2024-02-29', 80), row('2024-03-02', 30))
  const chart = createChart(report, '2024-03-09')
  assert.equal(chart.available, 69)
  assert.equal(chart.smooth.length, chart.available)
  assert.equal(chart.wide.length, chart.available)
  assert.equal(chart.months[2].available, 9)
  assert.equal(chart.months[3].available, 0)
  assert.equal(chart.calendar[dateIndex(1, chart)].date, '2024-03-09')
  assert.equal(peakObservation(report, chart), undefined)
})

test('单日极端值、峰值并列、汇总明细都不编造跨月对比', () => {
  const huge = fixture(row('2024-01-01', Number.MAX_SAFE_INTEGER))
  const chart = createChart(huge, '2024-01-01')
  assert.equal(peakObservation(huge, chart), undefined)
  assert.deepEqual(chart.smooth, [1])
  assert.ok(Number.isFinite(ridgeHeight(chart, -1)))
  assert.ok(Number.isFinite(ridgeHeight(chart, 1)))
  const tied = fixture(row('2024-05-01', 20), row('2024-05-02', 20), row('2024-06-01', 1))
  assert.equal(peakObservation(tied, createChart(tied)), undefined)
  const partial = fixture({ ...row('2024-01-02', 120), aggregates: 1 }, row('2024-02-29', 15))
  assert.equal(peakObservation(partial, createChart(partial)), undefined)
})

test('按日合计多个模型，明确记录并列及后续更大值', () => {
  const date = '2024-04-01'
  const tie = fixture(row(date, 7), row(date, 7, 'Two'))
  assert.equal(createChart(tie).calendar[91].tokens, 14)
  assert.equal(dailyLeaders(tie).get(date)?.tied, true)
  const report = fixture(...tie.rows, row(date, 8, 'Three'))
  assert.deepEqual(dailyLeaders(report).get(date), {
    client: 'Codex',
    model: 'Three',
    amount: 8,
    tied: false,
  })
})

test('短观察期按来源日期裁切，包含闰日和最后一个有效日', () => {
  const report = fixture(row('2024-02-29', 9), row('2024-03-01', 8), row('2024-03-13', 7))
  const chart = createChart(report, '2024-03-15', { from: '2024-02-25' })
  assert.equal(chart.calendar[0].date, '2024-02-25')
  assert.equal(chart.calendar.at(-1)?.date, '2024-03-15')
  assert.equal(chart.calendar[chart.peak].date, '2024-02-29')
  assert.deepEqual(
    chart.months.map((m) => m.length),
    [5, 15],
  )
  assert.equal(peakObservation(report, chart), undefined)
  assert.ok([...chart.smooth, ...chart.wide].every(Number.isFinite))
})

test('单月展开以天为单位，不增加未经观测的日柱', () => {
  const report = fixture(row('2024-02-05', 6), row('2024-02-13', 4), row('2024-02-27', 7))
  const chart = createChart(report, undefined, {})
  assert.equal(chart.calendar.length, 29)
  assert.deepEqual(
    axisDates(chart).map((t) => t.label),
    [1, 8, 15, 22, 29],
  )
  assert.equal(touchIndex(3, chart), 3)
  assert.equal(isSparse(report), false)
  assert.ok([...chart.smooth, ...chart.wide].every(Number.isFinite))
})

test('触屏吸附到邻近日柱，空月和跨月位置不跳至较远记录', () => {
  const report = fixture(row('2024-01-31', 6), row('2024-03-04', 4), row('2024-09-27', 7))
  const chart = createChart(report)
  assert.equal(isSparse(report), true)
  assert.equal(touchIndex(28, chart), 30)
  assert.equal(touchIndex(31, chart), 31)
  assert.equal(touchIndex(12, chart), 12)
  assert.deepEqual(threadCounts([0, 2, 3, 4, 1], 240), [0, 48, 72, 96, 24])
  assert.equal(
    threadCounts([1, 2, 4, 10, 1], 240).reduce((a, b) => a + b),
    240,
  )
})
