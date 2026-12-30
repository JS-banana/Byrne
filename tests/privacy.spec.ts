import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { fillPage } from '../scripts/launcher.ts'
import { parseSummary } from '../src/session/summary.ts'

function fixture(dates: string[], combined = false) {
  return parseSummary({
    schemaVersion: 1,
    kind: 'ai-usage',
    source: { name: 'neko', adapterVersion: 1 },
    period: { year: 2024, start: '2024-01-01', end: '2024-12-31', coverage: 'full' },
    daily: dates.map((date, i) => ({
      date: `2024-${date}`,
      client: 'Example tool',
      model: 'Example model',
      input: 470129 * (i + 1),
      output: 110000,
      cacheRead: 0,
      cacheWrite: 0,
      reasoning: 1200,
      aggregates: combined && i === 0 ? 2 : 0,
    })),
  })
}

async function png(page: Page) {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /下载 PNG/ }).click()
  return readFile(await (await download).path())
}

test('相同汇总与不同日期的报告，关闭每日数据后导出的 PNG 完全相同', async ({ page }) => {
  const dir = await mkdtemp(join(tmpdir(), 'byrne-public-'))
  const offline = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
  const open = async (name: string, dates: string[], combined = false) => {
    const path = join(dir, `${name}.html`)
    await writeFile(path, fillPage(offline, fixture(dates, combined), false))
    await page.goto(pathToFileURL(path).href)
    await expect(page.locator('#report-title')).toContainText('Neko')
  }
  try {
    const first = ['01-01', '01-02', '01-03', '05-05', '08-06', '10-04', '11-18']
    const second = ['01-23', '02-13', '03-15', '06-21', '07-19', '09-28', '12-16']
    await open('seven', first)
    await expect(page.locator('.short-note')).toContainText('7 天')
    await page.getByRole('button', { name: '统计说明' }).click()
    await expect(page.getByRole('dialog')).toContainText('不超过 7 天')
    await page.keyboard.press('Escape')
    await page.locator('[data-action=share]').first().click()
    const dailyA = await png(page)
    await page.getByRole('checkbox').uncheck()
    const privateA = await png(page)
    await open('separated', second)
    await page.locator('[data-action=share]').first().click()
    const dailyB = await png(page)
    expect(dailyA.equals(dailyB)).toBe(false)
    await page.getByRole('checkbox').uncheck()
    expect((await png(page)).equals(privateA)).toBe(true)

    // Crossing eight active days enables the orbit print, including its
    // month-length arcs. Neither those nor their colours may leak dates.
    const print = async (name: string, dates: string[]) => {
      await open(name, dates)
      await page.locator('[data-action=share]').first().click()
      await expect(
        page.getByRole('dialog').getByRole('button', { name: '年轮', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true')
      const visible = await png(page)
      await page.getByRole('checkbox').uncheck()
      return { visible, hidden: await png(page) }
    }
    const orbitA = await print('orbit-a', [...first, '11-19'])
    const orbitB = await print('orbit-b', [...second, '12-27'])
    expect(orbitA.visible.equals(orbitB.visible)).toBe(false)
    expect(orbitA.hidden.equals(orbitB.hidden)).toBe(true)

    await open('combined', first, true)
    await expect(page.locator('#overview')).toContainText('含跨日汇总')
    await expect(page.locator('#overview')).not.toContainText(/最长连用|峰值/)
    await expect(page.locator('#milestones')).toHaveCount(0)
    await page.locator('[data-action=share]').first().click()
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(page.locator('.poster-frame img')).toHaveAttribute(
      'alt',
      /含汇总记录.*仅显示汇总数据/,
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
