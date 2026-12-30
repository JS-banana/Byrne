import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

const ids = [
  'overview',
  'daily',
  'rhythm',
  'tools',
  'composition',
  'words',
  'milestones',
  'closing',
]
const selector = ids.map((id) => `[data-report="ai"] #${id}`).join(', ')
const offlineURL = new URL('../dist/index.html', import.meta.url).href

async function downloadPoster(page: Page, width: number, height: number) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /下载 PNG/ }).click(),
  ])
  const bytes = await readFile(await download.path())
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([width, height])
  return bytes
}

for (const [target, url] of [
  ['静态站', '/'],
  ['离线单文件', offlineURL],
] as const) {
  test(`${target} · 一页读完示例，跳转明细保留原有章节`, async ({ page, baseURL }) => {
    const errors: string[] = []
    const external: string[] = []
    const origin = new URL(url, baseURL).origin
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('request', (request) => {
      const resource = new URL(request.url())
      if (resource.protocol === 'blob:' || resource.protocol === 'data:') return
      if (url === offlineURL ? resource.href !== url : resource.origin !== origin) {
        external.push(resource.href)
      }
    })
    await page.goto(url)
    const color = page.locator('meta[name=theme-color]')
    const scheme = page.locator('meta[name=color-scheme]')
    await expect(color).toHaveAttribute('content', '#f8f9fc')
    await expect(scheme).toHaveAttribute('content', 'light')
    await page.getByRole('button', { name: '切换到深色' }).click()
    await expect(color).toHaveAttribute('content', '#0a101c')
    await expect(scheme).toHaveAttribute('content', 'dark')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 16, 28)')
    await page.getByRole('button', { name: '切换到浅色' }).click()
    await expect(color).toHaveAttribute('content', '#f8f9fc')
    await expect(scheme).toHaveAttribute('content', 'light')
    await expect(page.locator('.mast .solid')).toHaveAccessibleName('生成我的年报')
    await expect(page.locator('#closing .solid')).toHaveAccessibleName('生成我的年报')
    await expect(page.locator('.mast [data-action="share"]')).toHaveAccessibleName('示例海报')
    const overview = page.locator('#overview')
    await expect(overview).toContainText(/1\.85\s*亿/)
    await expect(overview).toContainText(/186\s*天/)
    await expect(page.locator('nav, [role="navigation"], input[type="file"]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /目录|GitHub/i })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /目录|GitHub/i })).toHaveCount(0)
    await expect(page.locator(selector)).toHaveCount(ids.length)
    for (const id of ids) await expect(page.locator(`#${id}`)).toBeVisible()

    // Keep the actual nodes so that replacing chapters on click cannot pass as scrolling.
    const blocks = await page.evaluateHandle(
      (css) => Array.from(document.querySelectorAll<HTMLElement>(css)),
      selector,
    )
    expect(await blocks.evaluate((nodes) => nodes.map((node) => node.id))).toEqual(ids)
    const top = await blocks.evaluate((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().top),
    )
    for (let i = 1; i < top.length; i++) expect(top[i]).toBeGreaterThan(top[i - 1])
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(
      true,
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0)

    const tools = page.locator('#tools')
    await expect(tools).not.toBeInViewport()
    const models = overview.getByRole('button', { name: /模型数量/ })
    await expect(models).toContainText('5')
    await models.click()
    await expect(tools).toBeFocused()
    await expect(tools).toBeInViewport()
    const selectedModels = tools.getByRole('button', { name: '模型', pressed: true })
    await expect(selectedModels).toBeVisible()
    await tools.getByRole('button', { name: '用量', exact: true }).click()

    await overview.getByRole('button', { name: /^6月，24 天活跃/ }).click()
    const daily = page.locator('#daily')
    await expect(daily).toBeFocused()
    await expect(daily).toBeInViewport()
    await expect(
      daily.getByRole('button', { name: /^6月，26,000,000 Tokens/, pressed: true }),
    ).toBeVisible()
    await expect(selectedModels).toBeVisible()
    await expect(
      tools.getByRole('button', { name: '用量', exact: true, pressed: true }),
    ).toBeVisible()

    const timeline = overview.getByRole('slider')
    await timeline.press('Home')
    await expect(timeline).toHaveAttribute('aria-valuetext', /^1月1日/)
    await timeline.press('ArrowRight')
    await expect(timeline).toHaveAttribute('aria-valuetext', /^1月2日/)
    await timeline.press('Escape')
    await expect(timeline).toHaveAttribute('aria-valuetext', /^3月17日，11,486,727/)
    await timeline.press('Enter')
    const detail = daily.locator('#daily-readout')
    await expect(detail).toBeFocused()
    await expect(detail.locator('h3')).toHaveText('3月17日')
    await expect(detail).toContainText('11,486,727')
    await expect(detail.locator('.ai-exact')).toBeInViewport()
    await page.keyboard.press('Tab')
    await expect(detail.locator('summary').first()).toBeFocused()
    await expect(detail.locator('.ai-exact')).toBeInViewport()
    await expect(detail.locator('summary').first()).toBeInViewport()

    const words = page.locator('#words')
    await words.getByRole('button', { name: /^测试/ }).click()
    await expect(words).toContainText(/240 条输入/)
    await words.getByRole('button', { name: '隐藏这项' }).click()
    await expect(words.getByRole('button', { name: /^测试/ })).toHaveCount(0)
    await words.getByRole('button', { name: '恢复隐藏项' }).click()
    await expect(words.getByRole('button', { name: /^测试/ })).toBeVisible()

    expect(await blocks.evaluate((nodes) => nodes.every((node) => node.isConnected))).toBe(true)
    await blocks.dispose()

    await page.locator('[data-action="share"]').first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('img', { name: /包含每日用量图/ })).toBeVisible()
    await downloadPoster(page, 1200, 1600)
    await dialog.getByRole('button', { name: '横版' }).click()
    const dailyPoster = await downloadPoster(page, 1600, 840)
    await dialog.getByRole('checkbox', { name: '显示每日用量图' }).click()
    await expect(dialog.getByRole('img', { name: /仅显示汇总数据/ })).toBeVisible()
    await expect(dialog.getByRole('img', { name: /包含每日用量图/ })).toHaveCount(0)
    const summaryPoster = await downloadPoster(page, 1600, 840)
    expect(summaryPoster.equals(dailyPoster)).toBe(false)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    expect(external).toEqual([])
    expect(errors).toEqual([])
  })
}
