import assert from 'node:assert/strict'
import test from 'node:test'
import { agentPrompt, getLauncher } from './prompt.ts'

const digest = 'b2'.repeat(32)

test('the portable prompt uses the current distribution root, without any query or fragment', () => {
  const launcher = getLauncher('https://demo.test/page?year=2023#section', digest)
  assert.equal(launcher?.url, 'https://demo.test/byrne.mjs?v=b2b2b2b2b2b2b2b2')
  const text = agentPrompt(2025, false, launcher)
  assert.ok(text.includes(digest))
  assert.match(text, /node byrne\.mjs --year 2025/)
  assert.doesNotMatch(text, /pnpm|--words|#section|2023/)
  assert.match(agentPrompt(2024, true, launcher), /--year 2024 --words/)
})
test('only secure origins and local previews can offer the hosted script', () => {
  for (const origin of ['http://127.0.0.1:4178', 'http://localhost:3000', 'https://demo.test']) {
    assert.ok(getLauncher(origin, digest))
  }
  for (const origin of [
    'null',
    'file:///tmp/test.html',
    'http://example.org',
    'http://localhost.example.org',
  ]) {
    assert.equal(getLauncher(origin, digest), undefined)
  }
  assert.equal(getLauncher('https://demo.test', digest.slice(1)), undefined)
  assert.equal(getLauncher('https://demo.test'), undefined)
  const source = agentPrompt(2023, false)
  assert.match(source, /Byrne 项目目录/)
  assert.match(source, /pnpm report --year 2023/)
})
