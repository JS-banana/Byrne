import { expect, type Page } from '@playwright/test'

// A missing WebKit layer left only the faintest band (~7 mean opacity on the
// fixed example, instead of ~45). Measure a small stride, not a pixel snapshot.
export async function expectFlowPainted(page: Page) {
  const art = page.locator('canvas.flow-river')
  await expect
    .poll(() =>
      art.evaluate((el: HTMLCanvasElement) => {
        const pix = el.getContext('2d')?.getImageData(0, 0, el.width, el.height).data
        if (!pix) return 0
        let sum = 0,
          n = 0
        for (let i = 3; i < pix.length; i += 236) {
          sum += pix[i]
          n++
        }
        return sum / n
      }),
    )
    .toBeGreaterThan(25)
}
