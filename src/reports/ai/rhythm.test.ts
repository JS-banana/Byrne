import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleUsage } from '../../example.ts'
import { reportFor } from '../../report.ts'
import { weeklyRhythm } from './rhythm.ts'

const example = reportFor(exampleUsage, 2026)

function fixture(dates: string[], amounts: number[] = []) {
  return reportFor(
    {
      source: 'Neko',
      rows: dates.map((date, index) => ({
        ...example.rows[0],
        date: `2024-${date}`,
        input: amounts[index] ?? 1,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        reasoning: 0,
      })),
    },
    2024,
  )
}

test('用实际活跃日比较星期，累计用量另算，同日多条记录只占一个点', () => {
  const result = weeklyRhythm(example)
  assert.ok(result)
  assert.equal(result.columns, 53)
  assert.equal(result.rows[result.selected].name, '周三')
  assert.equal(result.rows[result.selected].count, 35)
  assert.equal(result.rows[1].total, 36471246)
  assert.deepEqual(result.rows[1].peak, example.busiest)
  assert.equal(
    result.rows.reduce((sum, row) => sum + row.count, 0),
    186,
  )
  assert.equal(
    result.rows.reduce((sum, row) => sum + row.total, 0),
    example.total,
  )
  assert.deepEqual(result.title, ['周三最活跃', '周二用量最高'])
  assert.match(result.intro, /12 个活跃日.*1,256 万 Tokens/)
})

test('按来源日历从周一排到周日，保留空周、闰日和不完整的首尾周', () => {
  const report = fixture(['02-18', '02-19', '02-22', '02-24', '02-25', '02-29', '03-15', '03-16'])
  const result = weeklyRhythm(report, '2024-02-18', '2024-03-16')
  assert.ok(result)
  assert.equal(result.columns, 5)
  assert.equal(result.rows[0].cells[0].column, 1)
  assert.equal(result.rows[6].cells.at(-1)?.column, 3)
  assert.equal(result.rows[3].cells[1].day?.date, '2024-02-29')
  assert.deepEqual(
    result.months.map((m) => m.month),
    [2, 3],
  )
  assert.equal(result.rows.flatMap((r) => r.cells).length, 28)
  assert.ok(result.rows.every((r) => !r.cells.find((c) => c.column === 3)?.day))
  assert.equal(result.rows[1].peak, undefined)
})

test('活跃天数与用量并列时不宣称唯一第一，跳转目标保留最早的并列峰值', () => {
  const dates = ['01-01', '01-02', '01-08', '01-09', '01-15', '01-16', '01-29', '01-30']
  const result = weeklyRhythm(fixture(dates))
  assert.ok(result)
  assert.match(result.intro, /周一、周二各活跃 4 天，并列最多/)
  assert.match(result.intro, /周一、周二用量并列最高/)
  assert.equal(result.rows[0].peakCount, 4)
  assert.equal(result.rows[0].peak?.date, '2024-01-01')
  const onePeak = weeklyRhythm(fixture(dates, [2]))
  assert.equal(onePeak?.title.join(''), '周一用量最高')
  assert.equal(onePeak?.rows[0].peakCount, 1)
  const same = weeklyRhythm(fixture([...dates, '02-05']))
  assert.deepEqual(same?.title, ['周一最活跃', '用量也最高'])
})

test('不展示跨日汇总、少于八天、首末记录跨度不足四周或不足四个活跃周的样本', () => {
  assert.equal(weeklyRhythm({ ...example, aggregates: 1 }), undefined)
  assert.equal(
    weeklyRhythm(fixture(['01-01', '01-08', '01-15', '01-22', '01-29', '02-05', '02-12'])),
    undefined,
  )
  assert.equal(
    weeklyRhythm(fixture(['01-01', '01-02', '01-08', '01-09', '01-15', '01-16', '01-22', '01-27'])),
    undefined,
  )
  assert.equal(
    weeklyRhythm(fixture(['01-01', '01-02', '01-03', '01-04', '01-05', '01-06', '01-07', '08-08'])),
    undefined,
  )
})
