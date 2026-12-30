import { expect, type Locator, type Page } from '@playwright/test'

// Intersection with the viewport alone does not detect an overlaid heading or footer.
export async function expectUncovered(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 0.99 })
  await expect
    .poll(() =>
      control.evaluate((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect()
        return [top + 2, bottom - 2].every((y) =>
          el.contains(document.elementFromPoint((left + right) / 2, y)),
        )
      }),
    )
    .toBe(true)
}

export async function checkShortSheet(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const opener = page.locator('[data-action=share]')
  await opener.press('Enter')
  const dialog = page.getByRole('dialog')
  const zoom = dialog.getByRole('button', { name: '放大预览' })
  const download = dialog.getByRole('button', { name: /下载 PNG/ })
  await expect(download).toBeEnabled()
  await expectUncovered(download)
  await expectUncovered(zoom)
  await expectUncovered(dialog.locator('.poster-note'))
  const image = dialog.locator('.poster-frame img')
  const previewHeight = await image.evaluate((el) => el.getBoundingClientRect().height)
  await zoom.press('Enter')
  await expect(dialog.getByLabel('署名', { exact: true })).toBeHidden()
  await expectUncovered(dialog.getByRole('button', { name: '返回设置' }))
  await expectUncovered(dialog.getByRole('button', { name: '关闭分享' }))
  await expect(dialog.getByRole('button', { name: '返回设置' })).toBeFocused()
  expect(await image.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(
    previewHeight,
  )
  await page.keyboard.press('Escape')
  await expect(zoom).toBeFocused()
  await expectUncovered(zoom)
  await dialog.getByLabel('署名', { exact: true }).fill('年末')
  await dialog.getByRole('button', { name: '横版' }).click()
  await expect(dialog.getByRole('img')).toHaveAttribute('alt', /署名 年末/)
  await expectUncovered(download)
  for (let cycle = 0; cycle < 2; cycle++) {
    await zoom.press('Enter')
    await expect(dialog.getByRole('button', { name: '返回设置' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(zoom).toBeFocused()
    await expectUncovered(zoom)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
}
