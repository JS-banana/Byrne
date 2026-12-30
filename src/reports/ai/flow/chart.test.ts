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
  monthArcs,
  peakObservation,
  touchIndex,
} from './chart.ts'
import { orbitRadius } from './orbit.ts'
import { ridgeHeight } from './paint.ts'
import { projection } from './ribbons.ts'
import { calendarSpectrum } from './spectrum.ts'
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

test('各月弧长按总量使用同一把尺，即使闰月或只覆盖一天也不会穿过邻月', () => {
  const chart = createChart(
    fixture(row('2024-01-31', 90), row('2024-02-29', 45), row('2024-04-01', 45)),
    '2024-04-01',
    { from: '2024-01-31' },
  )
  const arcs = monthArcs(chart)
  assert.equal(arcs[0].length, arcs[1].length * 2)
  assert.equal(arcs[1].length, arcs[3].length)
  assert.equal(arcs[2].length, 0)
  for (const [i, arc] of arcs.entries()) {
    assert.ok(arc.length <= arc.span + 1e-12)
    assert.ok(arc.start + arc.span < (arcs[i + 1]?.start ?? 1))
  }
})

test('从年轮展开为流线时，趋势与日期定位点在两端都与静态画布对齐', () => {
  const chart = createChart(reportFor(exampleUsage, 2026))
  for (const [i, level] of chart.smooth.entries()) {
    const t = (i + 0.5) / chart.calendar.length
    const dial = projection(0).at(t, level)
    const wave = projection(1).at(t, level)
    assert.ok(Math.abs(Math.hypot(dial.x - 500, dial.y - 500) - orbitRadius(level)) < 1e-9)
    assert.ok(Math.abs(wave.x - (55 + t * 890)) < 1e-9)
    assert.ok(Math.abs(wave.y - (260 + 600 * ridgeHeight(chart, t))) < 1e-9)
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const marker = projection(p).at(t, level, true)
      assert.ok(marker.x > 0 && marker.x < 1000 && marker.y > 0 && marker.y < 1000)
    }
  }
})

test('只显示 6 月与跨季时，同一公历日的光谱保持一致，闰年首末日按实际长度投影', () => {
  const rows = [row('2024-06-01', 3), row('2024-06-25', 6), row('2024-06-30', 2)]
  const periods = [
    createChart(fixture(...rows)),
    createChart(fixture(...rows), undefined, {}),
    createChart(fixture(...rows, row('2024-07-01', 7)), '2024-08-15', { from: '2024-05-17' }),
    createChart(fixture(...rows, row('2024-12-31', 1)), '2024-12-31', { from: '2024-01-02' }),
  ]
  function sample(chart: ReturnType<typeof createChart>, night: boolean) {
    const pos =
      (chart.calendar.findIndex((d) => d.date === '2024-06-25') + 0.5) / chart.calendar.length
    const stops = calendarSpectrum(chart)
    assert.equal(stops[0][0], 0)
    assert.equal(stops.at(-1)?.[0], 1)
    const right = stops.findIndex(([t]) => t >= pos)
    const a = stops[right - 1]
    const b = stops[right]
    const k = night ? 2 : 1
    const t = (pos - a[0]) / (b[0] - a[0])
    return [1, 3, 5].map(
      (i) =>
        Number.parseInt(a[k].slice(i, i + 2), 16) * (1 - t) +
        Number.parseInt(b[k].slice(i, i + 2), 16) * t,
    )
  }
  for (const dark of [true, false]) {
    const ref = sample(periods[0], dark)
    for (const chart of periods.slice(1)) {
      const cropped = sample(chart, dark)
      assert.ok(cropped.every((channel, i) => Math.abs(channel - ref[i]) <= 1))
    }
  }
  assert.equal(calendarSpectrum(periods[0]), calendarSpectrum())
  assert.ok(calendarSpectrum(periods[1]).length < calendarSpectrum().length)
})

test('截断到首尾月各一天时标签之间保留热区，不改变日期与弧长比例', () => {
  const chart = createChart(fixture(row('2024-01-31', 5), row('2024-12-01', 5)), '2024-12-01', {
    from: '2024-01-31',
  })
  const arcs = monthArcs(chart)
  assert.equal(arcs.length, 12)
  for (const [i, arc] of arcs.entries()) {
    const next = arcs[i + 1]?.label ?? 1 + arcs[0].label
    assert.ok(next - arc.label > 0.034)
  }
  assert.equal(arcs[0].length, arcs[11].length)
  assert.equal(chart.calendar[0].date, '2024-01-31')
  assert.equal(chart.calendar.at(-1)?.date, '2024-12-01')
})
