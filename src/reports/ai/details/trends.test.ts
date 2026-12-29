import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleUsage } from '../../../example.ts'
import { ranked, reportFor } from '../../../report.ts'
import { toolView, visibleMonths } from './model.ts'
import { seriesMarks, trendTracks } from './trends.ts'

test('每个工具使用同一刻度，核对截取月份与两项指标', () => {
  const report = reportFor(exampleUsage, 2026)
  const selected = visibleMonths(report, '2026-08-20', '2026-03-03')
  assert.deepEqual(
    selected.map((m) => m.month),
    [3, 4, 5, 6, 7, 8],
  )
  for (const metric of ['days', 'tokens'] as const) {
    const { groups, amounts } = toolView(report, 'clients', metric)
    const { rows, high } = trendTracks(groups, selected, metric, amounts)
    assert.equal(
      high,
      Math.max(
        ...report.clients.flatMap((group) => group.months.slice(2, 8).map((m) => m[metric])),
      ),
    )
    for (const { points, group } of rows) {
      for (const p of points) {
        assert.equal(p.value, group.months[p.month - 1][metric])
        assert.ok(Math.abs(p.height * high - p.value) < 1e-6)
      }
    }
  }
})
test('并列月份同时标记首位，缺月和低于隐藏项的项目不标记', () => {
  const report = reportFor(exampleUsage, 2026)
  const { groups, amounts } = toolView(report, 'clients', 'days')
  const { rows } = trendTracks(groups, report.months, 'days', amounts)
  assert.deepEqual(
    rows.map((r) => r.points[10].lead),
    [true, true, false],
  )
  assert.equal(
    trendTracks(groups.slice(1), report.months, 'days', amounts).rows[0].points[5].lead,
    false,
  )
  const one = reportFor({ source: 'Neko', rows: [exampleUsage.rows[0]] }, 2026)
  const {
    rows: [track],
  } = trendTracks(
    one.models,
    one.months,
    'days',
    one.months.map((m) => m.days),
  )
  assert.equal(track.points.filter((p) => p.lead).length, 1)
  assert.equal(track.points.filter((p) => p.height === 0).length, 11)
})
test('排行换序或有新成员进入时，共有项目的标记保留且没有碰撞', () => {
  const report = reportFor(exampleUsage, 2026)
  for (const limit of [2, 3, 5, 6]) {
    const days = ranked(report.models, 'days').slice(0, limit)
    const tokens = ranked(report.models, 'tokens').slice(0, limit)
    const marks = seriesMarks(report.models, 'tokens', limit)
    assert.equal(new Set(marks).size, tokens.length)
    for (const [i, g] of tokens.entries()) {
      if (days.includes(g)) assert.equal(marks[i], days.indexOf(g))
      assert.ok(marks[i] >= 0 && marks[i] < limit)
    }
  }
})
