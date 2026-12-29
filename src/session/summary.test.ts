import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleUsage } from '../example.ts'
import { reportFor } from '../report.ts'
import { graphSummary, stdinSummary } from './sources.ts'
import { decodeReport, parseSummary, SummaryError } from './summary.ts'

const tokens = { input: 11, output: 8, cacheRead: 3, cacheWrite: 2, reasoning: 1 }
const row = { date: '2024-02-29', client: 'claude', model: '测试模型', ...tokens, requests: 2 }
const source = { name: 'neko', adapterVersion: 1 }
const period = {
  year: 2024,
  start: '2024-01-01',
  end: '2024-03-04',
  timeZone: 'Asia/Shanghai',
  coverage: 'partial',
}
const sample = { schemaVersion: 1, kind: 'ai-usage', source, period, daily: [row] }
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64')

test('v1 reconstructs allowed leaves only and keeps local calendar labels', () => {
  const extra = { message: '</div>SECRET', mcpServers: ['SECRET'], path: '/Users/SECRET' }
  const summary = stdinSummary(
    JSON.stringify({
      ...sample,
      ...extra,
      demo: true,
      source: { ...source, ...extra },
      period: { ...period, ...extra },
      daily: [{ ...row, model: '测试模型', ...extra }],
    }),
  )
  assert.doesNotMatch(JSON.stringify(summary), /SECRET|demo/)
  const report = decodeReport(encode({ summary, demo: false }))
  assert.equal(report.demo, false)
  assert.equal(report.year, 2024)
  assert.equal(report.usage.source, 'Neko')
  assert.equal(report.from, '2024-01-01')
  assert.equal(report.timeZone, 'Asia/Shanghai')
  assert.equal(report.through, '2024-03-04')
  assert.equal(report.partial, true)
  const totals = reportFor(report.usage, report.year)
  assert.deepEqual(totals.days, [{ date: '2024-02-29', tokens: 25 }])
  assert.equal(totals.models[0].name, '测试模型')
  assert.equal(totals.cost, null)
  assert.equal(totals.partial, true)
})

test('known zero, missing and incomplete prices are independent of calendar coverage', () => {
  const summary = parseSummary({
    ...sample,
    period: { ...period, coverage: 'full' },
    daily: [
      { ...row, model: 'free', usd: 0, unpriced: 0 },
      { ...row, model: 'paid', usd: 0.5, unpriced: 1, aggregates: 1 },
      { ...row, model: 'unknown', unpriced: 2 },
    ],
  })
  const result = decodeReport(encode({ summary, demo: false }))
  assert.equal(result.partial, false)
  assert.deepEqual(
    result.usage.rows.map((r) => r.usd),
    [0, 0.5, null],
  )
  const totals = reportFor(result.usage, result.year)
  assert.equal(totals.cost, 0.5)
  assert.equal(totals.partial, true)
  assert.equal(totals.aggregates, 1)
})

test('calendar, schema, provenance, labels and finite totals are validated before use', () => {
  const safeRow = { ...row, model: 'model' }
  const ok = { ...sample, daily: [safeRow] }
  assert.doesNotThrow(() => parseSummary(ok))
  for (const invalid of [
    null,
    [],
    {},
    { ...ok, totalTokens: 26 },
    { ...ok, schemaVersion: '1' },
    { ...ok, kind: 'github' },
    { ...ok, source: { ...source, name: 'SECRET' } },
    { ...ok, source: { ...source, adapterVersion: 2 } },
    ...[
      { year: '2024' },
      { start: '2023-12-31' },
      { end: '2024-02-30' },
      { start: '2024-03-05' },
      { end: '2024-02-28' },
      { timeZone: 'BAD/SECRET' },
      { coverage: 'SECRET' },
    ].map((p) => ({ ...ok, period: { ...period, ...p } })),
    ...[
      [],
      [null],
      [safeRow, safeRow],
      ...[
        { input: NaN },
        { output: -1 },
        { reasoning: null },
        { cacheRead: 1.5 },
        { cacheWrite: Number.MAX_SAFE_INTEGER },
        { usd: -1 },
        { requests: -1 },
        { unpriced: 3 },
        { usd: 1, unpriced: 2 },
        { model: 'SECRET@host' },
        { client: '~/SECRET' },
        { model: '../SECRET' },
        { model: 'http://SECRET' },
        { client: '客户\nSECRET' },
        { model: 'sk-SECRET' },
        { model: '</div>SECRET' },
        { date: '2024-03-05' },
        { date: '2023-02-29' },
        { input: 'SECRET' },
      ].map((change) => [{ ...safeRow, ...change }]),
      [{ ...safeRow, ...Object.fromEntries(Object.keys(tokens).map((key) => [key, 0])) }],
    ].map((daily) => ({ ...ok, daily })),
  ]) {
    assert.throws(
      () => parseSummary(invalid),
      (err: Error) => err instanceof SummaryError && !err.message.includes('SECRET'),
    )
  }
  for (const bad of [
    '?SECRET',
    encode({ summary: ok }),
    encode({ summary: ok, demo: 'false' }),
    '/w==',
  ]) {
    assert.throws(() => decodeReport(bad), SummaryError)
  }
  assert.throws(() => stdinSummary('{"SECRET"'), SummaryError)
})

test('Tokscale keeps model namespaces and discards optional metadata and message counts', () => {
  const entry = {
    date: row.date,
    totals: { tokens: 25, costIsComplete: false },
    clients: [
      {
        client: row.client,
        modelId: 'openai/gpt-5',
        tokens,
        messages: 3,
        cost: 0.32,
        costProvenance: { kind: 'estimated' },
        providerId: 'SECRET',
      },
    ],
  }
  const raw = JSON.stringify({ mcpServers: ['SECRET'], contributions: [entry] })
  const result = graphSummary(raw, 2024, new Date(2024, 6, 5))
  assert.equal(result.period.end, '2024-07-05')
  assert.equal(result.period.coverage, 'unknown')
  assert.equal(result.source.name, 'tokscale')
  assert.equal(result.daily[0].model, 'openai/gpt-5')
  assert.equal(result.daily[0].usd, null)
  assert.equal(result.daily[0].requests, null)
  assert.doesNotMatch(JSON.stringify(result), /SECRET/)
  assert.throws(() => graphSummary(raw, 2023), SummaryError)
  assert.throws(() => graphSummary('SECRET', 2024), SummaryError)
})

test('equivalent fictional sources produce equal report totals and daily rankings', () => {
  const year = 2026
  const neko = parseSummary({
    ...sample,
    period: { year, start: '2026-01-01', end: '2026-12-31', coverage: 'full' },
    daily: exampleUsage.rows,
  })
  const r = reportFor(exampleUsage, year)
  const graph = graphSummary(
    JSON.stringify({
      contributions: r.days.map((day) => ({
        date: day.date,
        totals: { tokens: day.tokens },
        clients: r.rows
          .filter((item) => item.date === day.date)
          .map((item) => ({ client: item.client, modelId: item.model, tokens: item })),
      })),
    }),
    year,
  )
  const actual = reportFor({ source: 'Tokscale', rows: graph.daily }, year)
  assert.equal(actual.total, 185_000_000)
  assert.equal(actual.days.length, 186)
  assert.equal(actual.halfDays, 23)
  assert.deepEqual(actual.days, reportFor({ source: 'Neko', rows: neko.daily }, year).days)
  assert.deepEqual(actual.clients, r.clients)
  assert.deepEqual(actual.models, r.models)
})

test('年中起算的完整区间、已知缺失、覆盖未知是三个独立状态', () => {
  for (const coverage of ['full', 'partial', 'unknown']) {
    const decoded = decodeReport(
      encode({
        demo: false,
        summary: { ...sample, period: { ...period, start: '2024-02-10', coverage } },
      }),
    )
    assert.equal(decoded.from, '2024-02-10')
    assert.equal(decoded.partial, coverage !== 'full')
    assert.equal(decoded.uncertain, coverage === 'unknown')
  }
})
