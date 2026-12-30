import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { openLocalReport } from './local-report.ts'

test('单次本机摘要能查看闰日、下载 PNG 并结束阅读', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.url().startsWith('http')) requests.push(req.resourceType())
  })
  await openLocalReport(page, 'scripts/open-report.mjs')
  await expect(page.locator('#overview')).toContainText('2024 年 AI 用量')
  await expect(page.locator('#overview')).toContainText('Neko · 记录不全')
  await expect(page.locator('#overview')).toContainText('截至 2月29日')
  await expect(page.locator('#daily .ai-months button').nth(2)).toBeDisabled()
  await expect(page.locator('#words, #milestones, #local-report')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('示例')
  await page.locator('.open-total').click()
  const breakdown = page.locator('#composition')
  await expect(breakdown).toBeFocused()
  await expect(breakdown).toContainText('12,500')
  await expect(breakdown).toContainText('缺少定价')

  await expect(page.locator('.mast .solid')).toHaveAccessibleName('分享海报')
  await page.locator('#closing').getByRole('button', { name: '分享海报' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.poster-preview img')).toHaveAttribute('alt', /2024 年.*2月29日/)
  await dialog.getByRole('checkbox').uncheck()
  await expect(dialog.locator('.poster-preview img')).toHaveAttribute('alt', /仅显示汇总数据/)
  await expect(dialog.locator('.poster-preview img')).not.toHaveAttribute('alt', /2月29日|示例/)
  const downloading = page.waitForEvent('download')
  await dialog.getByRole('button', { name: /下载 PNG/ }).click()
  const download = await downloading
  const image = await readFile(await download.path())
  expect(image.toString('hex', 0, 8)).toBe('89504e470d0a1a0a')
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 1600])
  await page.keyboard.press('Escape')
  await page.locator('.theme-toggle').click()
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#0a101c')
  await page.getByRole('button', { name: '结束查看' }).click()
  await dialog.getByRole('button', { name: '结束查看' }).click()
  await expect(page.getByRole('heading')).toHaveText('已关闭本机报告')
  await expect(page.locator('#overview')).toHaveCount(0)
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#f8f9fc')
  expect(requests).toEqual(['document'])
})
