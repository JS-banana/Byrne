import assert from 'node:assert/strict'
import test from 'node:test'
import { fillPage, parseArgs, runReport, servePage } from '../../scripts/launcher.mjs'
import { decodeReport, parseSummary, SummaryError } from './summary.ts'

const fixture = {
  schemaVersion: 1,
  kind: 'ai-usage',
  source: { name: 'neko', adapterVersion: 1 },
  period: { year: 2024, start: '2024-02-29', end: '2024-02-29', coverage: 'partial' },
  daily: [
    {
      date: '2024-02-29',
      client: 'codex',
      model: '模型',
      input: 10,
      output: 5,
      cacheRead: 2,
      cacheWrite: 0,
      reasoning: 1,
      conversation: 'NEVER SEND THIS',
    },
  ],
}
const policy = '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'">'
const html = `${policy}<div hidden id="local-report"></div><script>/*app*/</script>`
const page = fillPage(html, parseSummary(fixture), false)

test('launcher has no implicit collection mode and cannot combine sources', () => {
  for (const argv of [
    [],
    ['--year'],
    ['--stdin', '--demo'],
    ['--year', '2020', '--stdin'],
    ['--year', '-123'],
    ['--no-open'],
    ['--year', '9999'],
    ['--year', '2024;'],
    ['--demo', '--demo'],
  ]) {
    assert.throws(() => parseArgs(argv), SummaryError)
  }
  assert.deepEqual(parseArgs(['--no-open', '--demo']), { mode: '--demo', noOpen: true })
  assert.deepEqual(parseArgs(['--year', '2024']), { mode: '--year', year: 2024, noOpen: false })
})

test('only the data slot changes; existing script and CSP are preserved', () => {
  const encoded = page.match(/id="local-report">([a-zA-Z0-9+/=]+)<\/div>/)?.[1]
  assert.ok(encoded)
  assert.equal(page.replace(encoded, ''), html)
  assert.doesNotMatch(Buffer.from(encoded, 'base64').toString(), /NEVER SEND THIS/)
  assert.equal(decodeReport(encoded).usage.rows[0].model, '模型')
  assert.throws(() => fillPage(html.replace(policy, ''), parseSummary(fixture), false))
  assert.throws(() =>
    fillPage(html.replace('local-report', 'missing'), parseSummary(fixture), false),
  )
})

test('one successful loopback GET consumes the link without permitting framing, caching or CORS', async () => {
  let url = ''
  let ready!: (url: string) => void
  const listening = new Promise<string>((resolve) => {
    ready = resolve
  })
  const closed = servePage(page, ready, 3000)
  url = await listening
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/report\/[a-f0-9-]+$/)
  assert.equal((await fetch(new URL('/', url))).status, 404)
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 404)
  const response = await fetch(url)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(response.headers.get('access-control-allow-origin'), null)
  assert.equal(response.headers.get('content-security-policy'), "frame-ancestors 'none'")
  assert.equal(await response.text(), page)
  await closed
  await assert.rejects(fetch(url))
})

test('abandoned and failed opens release the local server', async () => {
  for (const fail of [false, true]) {
    let url = ''
    await assert.rejects(
      servePage(
        page,
        (address: string) => {
          url = address
          if (fail) throw new Error('NEVER SEND THIS')
        },
        100,
      ),
      fail ? /浏览器/ : /过期/,
    )
    assert.ok(url)
    await assert.rejects(fetch(url))
  }
})

test('--demo --no-open delivers the example via loopback without running any programs', async () => {
  let body = ''
  await runReport(
    parseArgs(['--demo', '--no-open']),
    html,
    assert.fail,
    'linux',
    async (address: string) => {
      body = await (await fetch(address)).text()
      assert.equal((await fetch(address)).status, 404)
    },
  )
  const encoded = body.match(/id="local-report">([^<]+)</)?.[1]
  assert.ok(encoded)
  const report = decodeReport(encoded)
  assert.ok(report.demo)
  assert.equal(report.year, 2026)
  assert.equal(report.partial, false)
})

test('all browser openers must succeed, including when a request arrives before the error', async () => {
  for (const [platform, opener] of [
    ['darwin', 'open'],
    ['win32', 'rundll32.exe'],
    ['linux', 'xdg-open'],
  ]) {
    let program = ''
    let status = 0
    const launch = async (bin: string, args: string[]) => {
      program = bin
      status = (await fetch(args[args.length - 1])).status
      throw new Error('private os error')
    }
    await assert.rejects(
      runReport(parseArgs(['--demo']), html, launch, platform, assert.fail),
      /未能启动浏览器/,
    )
    assert.equal(program, opener)
    assert.equal(status, 200)
  }
})

test('--year forwards only an offline graph from a stub collector, hiding stderr', async () => {
  const options = parseArgs(['--year', '2024', '--no-open'])
  const graph = {
    contributions: [
      {
        date: '2024-02-29',
        totals: { tokens: 18 },
        clients: [{ client: 'codex', modelId: '模型', tokens: fixture.daily[0] }],
      },
    ],
    mcpServers: ['NEVER SEND THIS'],
  }
  let called = false
  let body = ''
  await runReport(
    options,
    html,
    async (bin: string, args: string[]) => {
      assert.equal(bin, 'tokscale')
      assert.deepEqual(args, ['graph', '--offline', '--year', '2024', '--no-spinner'])
      called = true
      return { stdout: JSON.stringify(graph), stderr: 'private os warning' }
    },
    'linux',
    async (address: string) => {
      body = await (await fetch(address)).text()
    },
  )
  assert.ok(called)
  const encoded = body.match(/id="local-report">([^<]+)</)?.[1]
  assert.ok(encoded)
  assert.doesNotMatch(
    Buffer.from(encoded, 'base64').toString(),
    /NEVER SEND THIS|private os warning/,
  )
  const report = decodeReport(encoded)
  assert.equal(report.demo, false)
  assert.equal(report.usage.source, 'Tokscale')
  assert.equal(report.year, 2024)
  assert.equal(report.partial, true)
  const missing = () => {
    throw Object.assign(new Error('sensitive'), { code: 'ENOENT' })
  }
  await assert.rejects(runReport(options, html, missing, 'linux', assert.fail), /没有找到 Tokscale/)
})
