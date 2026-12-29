import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { openLocalReport } from './local-report.ts'

test('提示词对应可独立运行的启动器，用词分析须主动选择', async ({ page }) => {
  await page.goto('/')
  await page.locator('.mast').getByRole('button', { name: '生成我的年报' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('查看完整提示词').click()
  const text = dialog.locator('#agent-prompt')
  await expect(text).toContainText('node byrne.mjs --year')
  await expect(text).not.toContainText(/--words|pnpm|项目目录/)
  await dialog.getByRole('checkbox').check()
  await expect(text).toContainText('--words')
  await dialog.getByRole('checkbox').uncheck()
  const link = dialog.getByRole('link', { name: '下载独立启动器' })
  const source = await link.getAttribute('href')
  expect(source).toBeTruthy()
  await expect(text).toContainText(source ?? '')
  const saved = page.waitForEvent('download')
  await link.click()
  const bytes = await readFile(await (await saved).path())
  const hash = createHash('sha256').update(bytes).digest('hex')
  await expect(text).toContainText(hash)
  const dir = await mkdtemp(join(tmpdir(), 'byrne-launch-'))
  try {
    await writeFile(join(dir, 'byrne.mjs'), bytes)
    await openLocalReport(page, 'byrne.mjs', dir)
    await expect(page.locator('#report-title')).toContainText('2024 年 AI 用量')
    await expect(page.locator('#composition')).toContainText('12,500')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
