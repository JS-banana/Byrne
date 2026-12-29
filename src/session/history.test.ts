import assert from 'node:assert/strict'
import { constants, mkdir, mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { parseArgs, runReport } from '../../scripts/launcher.mjs'
import { examplePrompts } from '../example.ts'
import { localTerms } from './history.ts'
import { decodeReport, SummaryError } from './summary.ts'
import { parseTerms } from './terms.ts'

const enabled = Boolean(constants.O_NOFOLLOW)
const template = `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'"><div hidden id="local-report"></div>`
async function fakeHome(t: TestContext) {
  const home = await mkdtemp(join(tmpdir(), 'yearbook-stats-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  return home
}
const year = 2024
const plain = parseArgs(['--year', String(year), '--no-open'])
const words = parseArgs(['--year', String(year), '--words', '--no-open'])
const phrase = '请先检查排版，React'
const raw = (n: number) =>
  JSON.stringify({
    text: phrase,
    ts: new Date(year, 0, n, 12).getTime() / 1000,
    session_id: 'NEVER_SHARE',
  })
const tokenRow = { input: 1, output: 2, reasoning: 0, cacheRead: 0, cacheWrite: 0 }
const fakeExec = () => ({
  stdout: JSON.stringify({
    contributions: [
      {
        date: '2024-02-29',
        totals: { tokens: 3 },
        clients: [{ client: 'codex', modelId: 'model', tokens: tokenRow }],
      },
    ],
  }),
})

async function localBody(home: string, options: typeof plain) {
  let body = ''
  await runReport(
    options,
    template,
    fakeExec,
    'linux',
    async (address: string) => {
      body = await (await fetch(address)).text()
    },
    home,
  )
  const content = body.match(/id="local-report">([^<]+)</)?.[1]
  assert.ok(content)
  return content
}

test('opt-in only applies to --year, never stdin or demo', async (t) => {
  for (const args of [
    ['--words'],
    ['--stdin', '--words'],
    ['--demo', '--words'],
    ['--year', '2024', '--words', '--words'],
  ])
    assert.throws(() => parseArgs(args), SummaryError)
  const home = await fakeHome(t)
  // A directory in place of a history file would fail if the adapter ran.
  await mkdir(join(home, '.codex', 'history.jsonl'), { recursive: true })
  assert.equal(decodeReport(await localBody(home, plain)).words, undefined)
  await assert.rejects(localBody(home, words), /--words/)
})

test('only repeated, filtered terms are passed to the browser', { skip: !enabled }, async (t) => {
  const home = await fakeHome(t)
  const dir = join(home, '.codex')
  await mkdir(dir)
  await writeFile(
    join(dir, 'history.jsonl'),
    [
      raw(1),
      raw(7),
      JSON.stringify({
        ts: new Date(year, 1, 5).getTime() / 1000,
        text: 'NEVER_SHARE https://invalid.invalid',
      }),
    ].join('\n'),
  )
  const single = await localTerms(home, year)
  assert.deepEqual(single.sources, ['Codex CLI'])
  assert.equal(single.inputs, 2)
  await mkdir(join(home, '.claude'))
  await writeFile(
    join(home, '.claude', 'history.jsonl'),
    JSON.stringify({
      display: phrase,
      timestamp: new Date(year, 5, 3).getTime(),
      project: 'NEVER_SHARE',
    }),
  )
  const content = await localBody(home, words)
  const report = decodeReport(content)
  assert.equal(report.words?.inputs, 3)
  assert.equal(report.words?.days, 3)
  assert.deepEqual(report.words.sources, ['Claude Code', 'Codex CLI'])
  assert.equal(report.words.words.find((w) => w.text === 'React')?.inputs, 3)
  assert.doesNotMatch(
    Buffer.from(content, 'base64').toString(),
    /NEVER_SHARE|先检查排版，React|session_id|project/,
  )
})

test('unavailable input and malformed or empty files give recoverable errors', {
  skip: !enabled,
}, async (t) => {
  const home = await fakeHome(t)
  await assert.rejects(localTerms(home, year), /未找到.*--words/)
  await mkdir(join(home, '.claude'))
  for (const content of [
    '',
    '{NEVER_SHARE',
    raw(1),
    Buffer.from([255, 255]),
    'x'.repeat(8 * 1024 * 1024 + 1),
  ]) {
    await writeFile(join(home, '.claude', 'history.jsonl'), content)
    await assert.rejects(
      localTerms(home, year),
      (e: Error) =>
        e instanceof SummaryError &&
        e.message.includes('--words') &&
        !e.message.includes('NEVER_SHARE'),
    )
  }
  await mkdir(join(home, '.codex'))
  await writeFile(join(home, '.codex', 'history.jsonl'), '')
  await truncate(join(home, '.codex', 'history.jsonl'), 128 * 1024 * 1024)
  await writeFile(join(home, '.claude', 'history.jsonl'), raw(1))
  await assert.rejects(localTerms(home, year), /128 MiB/)
})

test('symbolic links are refused for both the file and the history directory', {
  skip: !enabled,
}, async (t) => {
  const home = await fakeHome(t)
  await mkdir(join(home, 'other'))
  await writeFile(join(home, 'other', 'history.jsonl'), [raw(1), raw(2)].join('\n'))
  await symlink(join(home, 'other'), join(home, '.codex'))
  await assert.rejects(localTerms(home, year), /目录.*--words/)
  await mkdir(join(home, '.claude'))
  await symlink(join(home, 'other', 'history.jsonl'), join(home, '.claude', 'history.jsonl'))
  await assert.rejects(localTerms(home, year), /普通文件.*--words/)
})

test('decoded words are strictly projected and malformed aggregates are rejected', () => {
  const stats = examplePrompts()
  assert.deepEqual(
    parseTerms(
      {
        ...stats,
        message: 'NEVER_SHARE',
        words: stats.words.map((w) => ({ ...w, path: 'NEVER_SHARE' })),
      },
      stats.year,
    ),
    stats,
  )
  const word = stats.words[0]
  for (const invalid of [
    { sources: ['unsafe'] },
    { year: 0 },
    { inputs: 0 },
    { days: 900 },
    { start: '2000-01-01' },
    { months: [-1] },
    { phrases: [], words: [] },
    { words: Array(51).fill(word) },
    { words: [word, word] },
    { words: [{ ...word, inputs: 1 }] },
    { words: [{ ...word, months: Array(12).fill(-1) }] },
    { words: [{ ...word, text: 'https://invalid.invalid' }] },
    { phrases: [{ ...word, text: '<script>' }] },
  ]) {
    assert.throws(() => parseTerms({ ...stats, ...invalid }, stats.year))
  }
})
