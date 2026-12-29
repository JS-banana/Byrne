import { expect, test } from '@playwright/test'
import { expectFlowPainted } from './flow.ts'

test('触屏可定位、锁定和展开，矮屏海报选项均可操作', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expectFlowPainted(page)
  const cursor = page.locator('.flow-scrub')
  await cursor.tap({ position: { x: 252, y: 100 } })
  await expect(page.getByRole('button', { name: '回到峰值' })).toBeVisible()
  const date = (await cursor.getAttribute('aria-valuetext'))?.split('，')[0]
  if (!date) throw new Error('未读到选中日期')
  await page.locator('.flow-read').tap()
  await expect(page.locator('#daily-readout h3')).toHaveText(date)
  await expect(page.locator('#daily-readout .ai-exact')).toBeInViewport()
  await page.locator('.track-months button').nth(10).tap()
  await expect(page.locator('.track-cell[data-focus=true] i[data-lead=true]')).toHaveCount(2)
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
