import assert from 'node:assert/strict'
import test from 'node:test'
import { examplePrompts } from './example.ts'
import { halfStats, languageChange, monthlyScale, visibleHistory } from './language.ts'

const example = examplePrompts()

test('same sample analyzer yields different leaders and frequencies in each half', () => {
  assert.deepEqual(languageChange(example), ['设计', '测试'])
  const term = example.words.find((w) => w.text === '测试')
  assert.ok(term)
  assert.deepEqual(
    halfStats(example, term).map((h) => [h.count, h.total]),
    [
      [58, 520],
      [182, 503],
    ],
  )
  assert.equal(example.phrases[0].text, '留白再多一点')
  assert.equal(example.phrases[0].days, 37)
})

test('do not declare a change when months are missing, tied or under-sampled', () => {
  const first = example.words[0]
  assert.equal(
    languageChange({ ...example, words: [first, { ...first, text: '并列' }] }),
    undefined,
  )
  assert.equal(languageChange({ ...example, months: [100, ...Array(11).fill(0)] }), undefined)
  assert.equal(languageChange({ ...example, months: Array(12).fill(1) }), undefined)
})

test('all visible terms share a scale and each monthly ratio fits it', () => {
  const scale = monthlyScale(example)
  for (const term of example.words) {
    term.months.forEach((n, i) => {
      assert.ok((n / example.months[i]) * 100 <= scale)
    })
  }
  assert.equal(scale, 40)
  assert.ok(monthlyScale({ ...example, words: [] }) > 0)
})

test('hiding a term removes containing phrases and aliases without mutating the original', () => {
  const filtered = visibleHistory(example, ['留白', 'swiftui'])
  assert.ok(example.words.some((t) => t.text === 'SwiftUI'))
  assert.ok(!filtered.words.some((t) => ['SwiftUI', '留白'].includes(t.text)))
  assert.ok(!filtered.phrases.some((t) => t.text.includes('留白')))
  assert.equal(filtered.inputs, example.inputs)
  assert.equal(visibleHistory(example, []), example)
})

test('短句占比也参与纵轴上限，切换后不截断高频短句', () => {
  const stats = { ...example, phrases: [{ ...example.phrases[0], months: example.months }] }
  assert.equal(monthlyScale(stats), 100)
})
