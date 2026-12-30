import { expect, test } from '@playwright/test'
import { expectFlowPainted } from './flow.ts'
import { checkShortSheet } from './sheets.ts'

test('390 × 844 首屏的日期、时间轴和明细入口完整可见', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expectFlowPainted(page)
  await expect(page.locator('.orbit-core')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.flow-timeline')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.flow-read')).toBeInViewport({ ratio: 0.99 })
})

test('触屏可定位、锁定和展开，矮屏海报选项均可操作', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expectFlowPainted(page)
  await expect(page.locator('.orbit-core')).toBeInViewport({ ratio: 1 })
  const cursor = page.locator('.flow-scrub')
  await cursor.tap({ position: { x: 252, y: 100 } })
  await expect(page.getByRole('button', { name: '回到峰值' })).toBeVisible()
  const date = (await cursor.getAttribute('aria-valuetext'))?.split('，')[0]
  if (!date) throw new Error('未读到选中日期')
  await page.getByRole('button', { name: '逐月回放' }).tap()
  await expect(cursor).toHaveAttribute('aria-valuetext', /^1月，6,000,000 Tokens/)
  await page.getByRole('button', { name: '结束回放' }).tap()
  await expect(cursor).toHaveAttribute('aria-valuetext', new RegExp(`^${date}`))
  await page.getByRole('button', { name: '切换到流线图' }).tap()
  await expect(page.locator('.flow-tip')).toContainText(date)
  await expect(page.locator('.flow-wave')).toHaveCSS('opacity', '1')
  await page.locator('.theme-toggle').tap()
  await page.getByRole('button', { name: '切换到年轮图' }).tap()
  await expect(cursor).toHaveAttribute('aria-valuetext', new RegExp(`^${date}`))
  await page.locator('.flow-read').tap()
  await expect(page.locator('#daily-readout h3')).toHaveText(date)
  await expect(page.locator('#daily-readout')).toBeFocused()
  await expect(page.locator('#daily-readout .ai-exact')).toBeInViewport()
  await page.locator('.track-months button').nth(10).tap()
  await expect(page.locator('.track-cell[data-focus=true] i[data-lead=true]')).toHaveCount(2)
  const stack = page.locator('.mix-figure')
  await stack.scrollIntoViewIfNeeded()
  // The observer can start the entrance after scrolling has finished. The
  // same point hits the cache layer until the output layer settles.
  await expect(page.locator('#composition')).toHaveAttribute('data-entered', 'seen')
  const box = await stack.boundingBox()
  if (!box) throw new Error('未显示用量构成图')
  // The teal output layer sits just under the first blue sheet.
  await stack.tap({ position: { x: box.width * 0.34, y: box.height * 0.37 } })
  await expect(page.locator('.mix-readout')).toHaveText('9%输出')
  await expect(page.getByRole('button', { name: /^输出，/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: /^缓存读取/ }).tap()
  await expect(page.locator('.mix-readout')).toHaveText('62%缓存读取')
  const cumulative = page.locator('.progress-scrub')
  await cumulative.tap({ position: { x: 1, y: 20 } })
  await expect(cumulative).toHaveAttribute('aria-valuetext', /^1月1日/)
  await page.locator('[data-action=share]').tap()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.poster-preview img')).toBeVisible()
  await dialog.getByRole('button', { name: '纸本' }).tap()
  await dialog.getByRole('button', { name: '放大预览' }).tap()
  await expect(dialog.locator('.poster-settings')).toBeHidden()
  await dialog.getByRole('button', { name: '缩小预览' }).tap()
  const checkbox = dialog.getByRole('checkbox')
  await checkbox.tap()
  await expect(checkbox).not.toBeChecked()
  await expect(dialog.locator('.poster-preview img')).toHaveAttribute('alt', /仅显示汇总数据/)
  expect(errors).toEqual([])
})

test('竖屏和横屏均可直接下载、放大、返回和更改画幅', async ({ page }) => {
  await checkShortSheet(page, 320, 568)
  await checkShortSheet(page, 844, 390)
})
