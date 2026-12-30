import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { fillPage } from '../scripts/launcher.ts'
import { parseSummary } from '../src/session/summary.ts'

// Exercise the production offline renderer with source-calendar dates only.
async function openPeriod(page: Page, start: string, end: string, dates: string[], large = false) {
  const summary = parseSummary({
    schemaVersion: 1,
    kind: 'ai-usage',
    source: { name: 'neko', adapterVersion: 1 },
    period: { year: 2024, start: `2024-${start}`, end: `2024-${end}`, coverage: 'full' },
    daily: dates.map((date, i) => ({
      date: `2024-${date}`,
      client: 'Synthetic',
      model: large ? `synthetic-model-${'abcdefgh'.repeat(14)}` : 'Test',
      input: large && i === 2 ? 8_100_000_000_000_000 : 2000 + i * 10,
      output: 500,
      cacheRead: 100,
      cacheWrite: 0,
      reasoning: 0,
    })),
  })
  const template = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
  const dir = await mkdtemp(join(tmpdir(), 'byrne-period-'))
  try {
    const path = join(dir, 'example.html')
    await writeFile(path, fillPage(template, summary, false))
    await page.goto(pathToFileURL(path).href)
    await expect(page.locator('#report-title')).toContainText('Neko')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('只有六月时，25 日的静态流线和动态线条都保持蓝紫色', async ({ page }) => {
  await openPeriod(
    page,
    '06-01',
    '06-30',
    Array.from({ length: 30 }, (_, i) => `06-${String(i + 1).padStart(2, '0')}`),
  )
  await expect(page.locator('.flow-modes')).toHaveCount(0)
  await expect(page.locator('.flow-dates button[tabindex="0"]')).toHaveCount(1)
  // Sample the actual raster at the same date, not identical RGB values. The
  // static texture and moving line have different exposure and white glints.
  for (const layer of ['.flow-river', '.flow-lights']) {
    await expect
      .poll(() =>
        page.locator(layer).evaluate((canvas: HTMLCanvasElement) => {
          const t = 24.5 / 30
          const x = Math.floor(canvas.width * (0.055 + 0.89 * t))
          const bytes = canvas.getContext('2d')?.getImageData(x - 2, 0, 5, canvas.height).data
          if (!bytes) return 0
          let mass = 0,
            blue = 0
          for (let i = 0; i < bytes.length; i += 4) {
            const alpha = bytes[i + 3]
            mass += alpha
            blue += alpha * (bytes[i + 2] - bytes[i])
          }
          return blue / Math.max(1, mass)
        }),
      )
      .toBeGreaterThan(40)
  }
  await page.locator('.flow-scrub').press('Home')
  await expect(page.locator('.flow-scrub')).toHaveAttribute('aria-valuetext', /^6月1日/)
  await page.locator('.flow-scrub').press('End')
  await expect(page.locator('.flow-scrub')).toHaveAttribute('aria-valuetext', /^6月30日/)
})

test('首尾月各一天，热区不相交，空月、零项、长名称和较大计数仍可核对', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openPeriod(
    page,
    '01-31',
    '12-01',
    ['01-31', '02-29', '03-17', '04-04', '06-16', '08-01', '10-23', '12-01'],
    true,
  )
  const slider = page.locator('.flow-scrub')
  await expect(slider).toHaveAttribute('aria-valuetext', /^3月17日，8,100,000,000,000,600/)
  await expect(page.locator('.orbit-compact')).toContainText('万亿')
  for (const row of ['.orbit-month', '.flow-months button', '.wave-axis button']) {
    if (row.startsWith('.wave-axis'))
      await page.getByRole('button', { name: '切换到流线图' }).click()
    const group = page.locator(row)
    await expect(group).toHaveCount(12)
    await group
      .first()
      .evaluate((el) =>
        el.closest('.flow-visual,.observation')?.scrollIntoView({ block: 'center' }),
      )
    const hits = await group.evaluateAll((els) => {
      const boxes = els.map((el) => el.getBoundingClientRect())
      return boxes.every((rect, i) => {
        const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return (
          els[i].contains(top) &&
          rect.width >= 24 &&
          rect.height >= 24 &&
          boxes.every(
            (other, j) =>
              i === j ||
              Math.min(rect.right, other.right) - Math.max(rect.left, other.left) < 1 ||
              Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top) < 1,
          )
        )
      })
    })
    expect(hits, row).toBe(true)
  }
  await slider.press('Enter')
  const detail = page.locator('#daily-readout')
  await expect(detail).toBeFocused()
  await expect(detail).toContainText('8,100,000,000,000,600')
  await detail.locator('summary').click()
  await expect(detail.locator('.day-parts')).toContainText('缺少定价')
  await page.locator('.track-months button').nth(4).click()
  await expect(page.locator('.track-footer')).toContainText('5月无用量记录')
  await expect(page.locator('.track-footer')).not.toContainText('完整排名')
  const zero = page.locator('.mix-row').nth(3)
  await zero.click()
  await expect(zero).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.mix-readout')).toHaveText('0%缓存写入')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
