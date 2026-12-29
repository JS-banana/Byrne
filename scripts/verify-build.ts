import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { notices } from './notices.mjs'

const offline = await readFile('dist/index.html', 'utf8')
const launcher = await readFile('out/byrne.mjs')

test('downloaded files match the build and the checksum displayed on the site', async () => {
  const site = await readFile('out/index.html', 'utf8')
  const digest = createHash('sha256').update(launcher).digest('hex')
  assert.ok(site.includes(digest), '首页启动器摘要不匹配')
  assert.ok(launcher.equals(await readFile('.yearbook/byrne.mjs')), '启动器副本不一致')
  assert.ok(offline === (await readFile('out/yearbook.html', 'utf8')), '离线副本不一致')
})

test('the offline download is self-contained and has one empty handoff slot', async () => {
  assert.deepEqual(await readdir('dist'), ['index.html'])
  assert.equal(offline.match(/<div hidden(?:="")? id="local-report"><\/div>/g)?.length, 1)
  const scripts = [...offline.matchAll(/<script\b([^>]*)>[\s\S]*?<\/script>/gi)]
  assert.equal(scripts.length, 1)
  assert.doesNotMatch(scripts[0][1], /\bsrc\s*=/i)
  const escaped = notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  assert.ok(offline.includes(`<template id="third-party">${escaped}</template>`))
  assert.ok(notices === (await readFile('out/third-party.txt', 'utf8')))
})

test('every exported HTML page pins its final inline scripts and disallows connections', async () => {
  const files = await readdir('out', { recursive: true })
  assert.ok(!files.some((file) => file.endsWith('.map')), '发现公开源码映射')
  for (const file of files.filter((name) => name.endsWith('.html'))) {
    const html = await readFile(join('out', file), 'utf8')
    const policy = html.match(
      /<head>\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)"/,
    )?.[1]
    assert.ok(policy, file)
    const directives = policy.split(';').map((part) => part.trim())
    assert.ok(directives.includes("connect-src 'none'"), file)
    const scripts = directives
      .find((part) => part.startsWith('script-src '))
      ?.split(/\s+/)
      .slice(1)
    const expected = file === 'yearbook.html' ? [] : ["'self'"]
    for (const [, code] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (code) expected.push(`'sha256-${createHash('sha256').update(code).digest('base64')}'`)
    }
    assert.deepEqual(scripts, expected, file)
  }
})

test('both launchers reject malformed stdin without echoing it or starting a session', () => {
  for (const file of ['scripts/open-report.mjs', 'out/byrne.mjs']) {
    const result = spawnSync(process.execPath, [file, '--stdin', '--no-open'], {
      input: '{"private":"NEVER_SHARE"',
      encoding: 'utf8',
      timeout: 5000,
    })
    assert.equal(result.status, 1, file)
    assert.ok(!result.stdout, file)
    assert.ok(result.stderr.includes('JSON') && !result.stderr.includes('NEVER_SHARE'), file)
  }
})
