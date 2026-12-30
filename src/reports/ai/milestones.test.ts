import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { UsageRow } from '../../data/usage.ts'
import { reportFor } from '../../report.ts'
import { milestones, runningTotal } from './milestones.ts'

function row(date: string, input: number, extra: Partial<UsageRow> = {}): UsageRow {
  return {
    date: `2024-${date}`,
    client: 'codex',
    model: 'test',
    input,
    output: 0,
    reasoning: 0,
    cacheRead: 0,
    cacheWrite: 0,
    requests: 1,
    unpriced: 0,
    usd: 0,
    ...extra,
  }
}

const fixture = (...rows: UsageRow[]) => reportFor({ source: 'Neko', rows }, 2024)

test('按日期累计恰好达到一半时即记下，区别于单日峰值和高用量日集合', () => {
  const report = fixture(
    row('01-11', 24),
    row('01-07', 11),
    row('01-01', 3),
    row('01-03', 31),
    row('01-05', 5),
    row('01-09', 26),
  )
  assert.equal(report.halfDays, 2)
  assert.equal(report.halfTokens, 57)
  assert.deepEqual(milestones(report), [
    { date: '2024-01-01', title: '首次记录', body: '3 Tokens' },
    { date: '2024-01-03', title: '单日峰值', body: '31 Tokens' },
    { date: '2024-01-07', title: '累计恰好一半', body: '当日 11 Tokens' },
    { date: '2024-01-11', title: '最近记录', body: '24 Tokens' },
  ])
})

test('峰值并列不指定唯一峰值，过半日只显示当日用量，图上保留累计值', () => {
  const report = fixture(
    row('01-01', 3),
    row('01-01', 5, { model: 'other' }),
    row('01-03', 8),
    row('01-05', 5),
  )
  const events = milestones(report)
  assert.ok(!events.some((event) => event.title === '单日峰值'))
  assert.deepEqual(events[1], {
    date: '2024-01-03',
    title: '累计过半',
    body: '当日 8 Tokens',
  })
  assert.equal(runningTotal(report).half.sum, 16)
})

test('连续使用跨闰日时定位到结束日，并保留开始日期', () => {
  const events = milestones(
    fixture(row('02-28', 8), row('02-29', 5), row('03-01', 2), row('03-04', 5)),
  )
  assert.deepEqual(
    events.find((event) => event.date === '2024-03-01'),
    {
      date: '2024-03-01',
      title: '连续使用 3 天',
      body: '从2月28日开始',
    },
  )
})

test('峰值、连续使用结束、累计过半和末日重合时，每个日期只展示一次', () => {
  const events = milestones(fixture(row('02-28', 1), row('02-29', 1), row('03-01', 9)))
  assert.deepEqual(
    events.map(({ date, title }) => [date, title]),
    [
      ['2024-02-28', '首次记录'],
      ['2024-03-01', '单日峰值'],
    ],
  )
})

test('只有一个有效日或含汇总记录时省略里程碑', () => {
  assert.deepEqual(milestones(fixture(row('01-01', 2), row('01-02', 0))), [])
  assert.deepEqual(milestones(fixture(row('01-01', 2), row('01-02', 3, { aggregates: 1 }))), [])
})

test('累计轨迹使用真实的日历间隔，按日阶梯增长，截止日在图底边范围内', () => {
  const report = fixture(row('02-27', 10), row('02-29', 6), row('03-04', 14))
  const { points, half, path } = runningTotal(report, '2024-02-27', '2024-03-05')
  assert.deepEqual(
    points.map((p) => p.x),
    [12.5, 37.5, 87.5],
  )
  assert.deepEqual(
    points.map((p) => p.sum),
    [10, 16, 30],
  )
  assert.equal(half.date, '2024-02-29')
  assert.equal(half.count, 2)
  assert.equal(points[2].y, 0)
  assert.match(path, /^M0 100H12\.5000V.*H100$/)
})
