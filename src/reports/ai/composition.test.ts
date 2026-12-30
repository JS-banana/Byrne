import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { fraction, layers } from './composition.ts'

test('色层厚度按原值比例分配，各层间距相等', () => {
  const order = layers([18, 9, 62, 5, 6], 100).reverse()
  assert.deepEqual(
    order.map((layer) => layer.index),
    [0, 1, 2, 3, 4],
  )
  assert.equal(order[0].height, order[1].height * 2)
  for (const [i, layer] of order.entries()) {
    const next = order[i + 1]
    if (next) assert.ok(Math.abs(next.top - layer.top - layer.height - 14) < 1e-8)
  }
  const last = order[4]
  assert.ok(Math.abs(last.top + last.height - 365) < 1e-8)
})

test('零值没有色层，小份额不虚增，并列项等厚', () => {
  assert.deepEqual(layers([0, 0, 4, 0, 0], 4), [{ index: 2, top: 35, height: 330 }])
  const [a, b, c] = layers([1, 0, 1e9, 0, 1e9], 2e9 + 1)
  assert.equal(a.height, b.height)
  assert.ok(c.height > 0 && c.height < 0.0001)
  assert.equal(c.index, 0)
})

test('占比标签区别零、极小、接近全部和全部', () => {
  assert.deepEqual(
    [0, 1, 6, 6200, 9999, 10000].map((n) => fraction(n, 10000)),
    ['0%', '<0.1%', '0.1%', '62%', '>99.9%', '100%'],
  )
})
