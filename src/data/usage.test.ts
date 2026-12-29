import assert from 'node:assert/strict'
import test from 'node:test'
import { parseUsage } from './usage.ts'

const header =
  'date,client,model,requests,input,output,cache_read,cache_write,reasoning,total_tokens,estimated_usd,unpriced_requests'
const record = '2024-02-29,codex,"alpha, ""mini""",3,10,20,30,40,50,150,0.000000003,1'

test('Neko supports both the original columns and appended fields, without counting reasoning twice', () => {
  const original = parseUsage(`\ufeff${header}\r\n${record}\r\n`)
  assert.deepEqual(original, {
    source: 'Neko',
    rows: [
      {
        date: '2024-02-29',
        client: 'codex',
        model: 'alpha, "mini"',
        requests: 3,
        input: 10,
        output: 20,
        cacheRead: 30,
        cacheWrite: 40,
        reasoning: 50,
        usd: 0.000000003,
        unpriced: 1,
      },
    ],
  })
  assert.deepEqual(parseUsage(`${header},zero_usage_errors,rate_card\n${record},0,`), original)
  const withAggregates = `${header},zero_usage_errors,aggregate_records,rate_card\n${record},0,`
  assert.equal(parseUsage(`${withAggregates}2,2026`).rows[0].aggregates, 2)
  assert.throws(() => parseUsage(`${withAggregates}-2,2026`))
})

test('Neko distinguishes free requests and unavailable estimates', () => {
  const data = parseUsage(
    [
      header,
      '2026-01-01,claude,a,1,1,0,0,0,0,1,0.00000000,0',
      '2026-01-01,claude,b,2,1,0,0,0,0,1,,2',
    ].join('\n'),
  )
  assert.deepEqual(
    data.rows.map((r) => [r.usd, r.unpriced]),
    [
      [0, 0],
      [null, 2],
    ],
  )
})

test('Neko rejects invalid values, duplicates and damaged CSV without echoing data', () => {
  for (const bad of [
    '',
    'SECRET',
    header,
    `${header}\n${record}\n${record}`,
    ...['2023-02-29', '-1', '1.2', '', '1e9', '9007199254740992'].map(
      (n) => `${header}\n${record.replace(',10,', `,${n},`)}`,
    ),
    ...[
      record.replace('2024', '2023'),
      record.replace('150', '149'),
      `${record},`,
      record.replace('""mini"""', 'SECRET'),
      record.replace('003,1', '003,4'),
      record.replace('0.000000003', ''),
      record.replace('0.000000003', '-1'),
    ].map((r) => `${header}\n${r}`),
  ]) {
    assert.throws(
      () => parseUsage(bad),
      (error: Error) =>
        /[\u4e00-\u9fa5]/.test(error.message) && !/SECRET|mini|2023/.test(error.message),
    )
  }
})

const tokens = { input: 11, output: 8, cacheRead: 3, cacheWrite: 2, reasoning: 1 }
const client = {
  client: 'claude',
  modelId: 'alpha',
  tokens,
  messages: 2,
  cost: 0.51,
  costProvenance: { kind: 'estimated' },
}
const daily = {
  date: '2026-06-12',
  totals: { tokens: 25, cost: 0.51, messages: 2 },
  tokenBreakdown: tokens,
  clients: [client],
}

test('Tokscale graph takes only daily client/model rows and keeps messages separate from requests', () => {
  const result = parseUsage(
    JSON.stringify({
      summary: { totalTokens: 25 },
      contributions: [daily, { date: '2026-06-13', totals: { tokens: 0 }, clients: [] }],
      years: [{ year: '2026', totalTokens: 25 }],
    }),
  )
  assert.deepEqual(result, {
    source: 'Tokscale',
    rows: [
      {
        date: daily.date,
        client: 'claude',
        model: 'alpha',
        ...tokens,
        usd: 0.51,
        requests: null,
        unpriced: null,
      },
    ],
  })
})

test('Tokscale only includes reliable prices on complete dates', () => {
  const contributions = [
    { ...daily, totals: { ...daily.totals, costIsComplete: false } },
    ...['providerReported', 'mixed', 'unknown', ''].map((kind, index) => ({
      ...daily,
      date: `2026-06-${index + 13}`,
      clients: [{ ...client, costProvenance: kind ? { kind } : undefined }],
    })),
  ]
  const data = parseUsage(JSON.stringify({ contributions }))
  assert.deepEqual(
    data.rows.map((r) => r.usd),
    [null, 0.51, null, null, null],
  )
})

test('Tokscale validates five buckets, daily and global totals, numbers, shape and date uniqueness', () => {
  for (const bad of [
    { summary: { totalTokens: 26 }, contributions: [daily] },
    { contributions: [daily, daily] },
    { contributions: [] },
    [daily],
    {},
    { contributions: [null] },
    ...[
      { tokens: { ...tokens, input: -1, output: 20 } },
      { tokens: { ...tokens, cacheRead: null } },
      { cost: -1 },
      { modelId: '/Users/SECRET/model' },
      { messages: -2 },
    ].map((row) => ({ contributions: [{ ...daily, clients: [{ ...client, ...row }] }] })),
    { contributions: [{ ...daily, tokenBreakdown: { ...tokens, input: 12, output: 7 } }] },
    { contributions: [{ ...daily, totals: { tokens: 26 } }] },
  ]) {
    assert.throws(() => parseUsage(JSON.stringify(bad)))
  }
  assert.throws(() => parseUsage('{"SECRET":'), {
    message: 'JSON 不完整或格式有误，请重新导出 Tokscale graph。',
  })
  assert.throws(() => parseUsage('x'.repeat(32 * 1024 * 1024 + 1)), /过大/)
})

test('bound yearly label count before building per-model charts', () => {
  const rows = Array.from({ length: 1024 }, (_, i) => record.replace('alpha', `model-${i}`))
  assert.throws(() => parseUsage([header, ...rows].join('\n')), /缩小导出范围/)
})
