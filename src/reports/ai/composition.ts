import { number } from '../../report.ts'

export function fraction(amount: number, total: number) {
  const percent = (amount * 100) / total
  return amount > 0 && percent < 0.05
    ? '<0.1%'
    : amount < total && percent >= 99.95
      ? '>99.9%'
      : `${number(+percent.toFixed(1))}%`
}

// Only the vertical face measures quantity. Reserve the same space between
// sheets regardless of the share, and draw back to front for occlusion.
export function layers(amounts: number[], total: number) {
  const filled = amounts.filter(Boolean).length
  const gap = 14
  const scale = (330 - gap * (filled - 1)) / total
  let top = 35
  return amounts
    .flatMap((amount, index) => {
      if (!amount) return []
      const height = amount * scale
      const layer = { index, top, height }
      top += height + gap
      return [layer]
    })
    .reverse()
}
