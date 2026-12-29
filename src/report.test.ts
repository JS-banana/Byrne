import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { UsageRow } from './data/usage.ts'
import { examplePrompts, exampleUsage } from './example.ts'
import { activeYears, compact, displayName, leadChange, ranked, reportFor } from './report.ts'

function row(date: string, input = 1, change: Partial<UsageRow> = {}): UsageRow {
  return {
    date,
    input,
    client: 'codex',
    model: 'one',
    output: 0,
    reasoning: 0,
    cacheRead: 0,
    cacheWrite: 0,
    requests: 1,
    unpriced: 0,
    usd: 0,
    ...change,
  }
}

test('示例图形、文字以及月度明细共用可核对的合计', () => {
  const year = reportFor(exampleUsage, 2026)
  assert.equal(year.total, 185000000)
  assert.equal(year.days.length, 186)
  assert.deepEqual(leadChange(year.clients, 'days'), {
    a: { name: 'Claude Code', from: 1, to: 6 },
    b: { name: 'Codex', from: 7, to: 10 },
  })
  assert.deepEqual(year.peak, { month: 3, tokens: 48000000, days: 12 })
  assert.deepEqual(year.frequent, { month: 6, tokens: 26000000, days: 24 })
  const prompts = examplePrompts()
  assert.equal(
    prompts.months.reduce((a, b) => a + b),
    prompts.inputs,
  )
  for (const term of [...prompts.phrases, ...prompts.words]) {
    assert.ok(term.days <= term.inputs && term.days <= prompts.days)
    term.months.forEach((v, m) => {
      assert.ok(v <= prompts.months[m])
    })
  }
})

test('同日多模型只算一天，闰日连续，不把空记录算进天数或跨自然年', () => {
  const usage = {
    source: 'Neko' as const,
    rows: [
      row('2024-03-01'),
      row('2024-02-29', 10),
      row('2024-02-28'),
      row('2024-02-28', 4, { model: 'two' }),
      row('2024-02-29', 1, { client: 'claude' }),
      row('2024-03-02', 0),
      row('2023-12-31'),
      row('2025-01-01', 0),
    ],
  }
  const year = reportFor(usage, 2024)
  assert.deepEqual(activeYears(usage), [2024, 2023])
  assert.equal(year.streak, 3)
  assert.equal(year.streakStart, '2024-02-28')
  assert.equal(year.days.length, 3)
  assert.equal(year.halfDays, 1)
  assert.equal(year.halfTokens, 11)
  assert.deepEqual(
    ranked(year.clients, 'days').map((c) => [c.name, c.days]),
    [
      ['Codex', 3],
      ['Claude Code', 1],
    ],
  )
  assert.equal(year.cost, 0)
  assert.equal(year.partial, false)
  assert.throws(() => reportFor(usage, 2025))
})

test('并列月份不硬选唯一赢家，费用只计已知额，单月文案降级', () => {
  const rows = [
    row('2026-01-01', 10, { usd: 1 }),
    row('2026-02-03', 10, { usd: null, unpriced: 1 }),
  ]
  const year = reportFor({ source: 'Neko', rows }, 2026)
  assert.ok(year.peakTie && year.frequentTie && year.partial)
  assert.equal(year.cost, 1)
  assert.equal(year.halfDays, 1)
  assert.equal(reportFor({ source: 'Neko', rows: rows.slice(0, 1) }, 2026).singleMonth, true)
  assert.equal(compact(100_000_000), '1 亿')
})

test('月度领先工具不跨越空月、并列月份和只有一个月的变化', () => {
  const sample = [
    row('2026-01-01'),
    row('2026-02-01'),
    row('2026-04-01', 1, { client: 'claude' }),
    row('2026-05-01', 1, { client: 'claude' }),
  ]
  const changes = (rows: UsageRow[]) =>
    leadChange(reportFor({ source: 'Neko', rows }, 2026).clients, 'tokens')
  assert.equal(changes(sample), undefined)
  assert.equal(
    changes([...sample, row('2026-03-01'), row('2026-03-01', 1, { client: 'claude' })]),
    undefined,
  )
  assert.equal(changes([row('2026-03-01'), ...sample.slice(2)]), undefined)
})

test('超长标识只在展示时省略，完整明细不变', () => {
  const id = `internal-team/${'very-long-'.repeat(6)}20261226`
  const year = reportFor({ source: 'Neko', rows: [row('2026-11-17', 8, { model: id })] }, 2026)
  assert.equal(year.models[0].name, id)
  assert.equal(displayName(id, 24).length, 24)
  assert.match(displayName(id, 24), /^internal-team.*…20261226$/)
  assert.equal(displayName('Claude Code'), 'Claude Code')
  assert.equal(compact(99_999_999), '1 亿')
})

test('闰年的全年、并列高峰和不完整价格按真实条件展示', () => {
  const rows = Array.from({ length: 366 }, (_, i) =>
    row(new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10)),
  )
  const year = reportFor({ source: 'Neko', rows }, 2024)
  assert.equal(year.streak, 366)
  assert.equal(year.halfDays, 183)
  assert.equal(year.title[1], '每天都有记录。')
  assert.ok(year.peakTie && year.frequentTie)
  const partial = reportFor(
    { source: 'Neko', rows: [row('2024-02-29', 16, { requests: 2, unpriced: 1, usd: 2 })] },
    2024,
  )
  assert.equal(partial.partial, true)
  assert.equal(partial.cost, 2)
})
