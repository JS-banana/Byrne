// The order matches report.tokenKeys and the composition table. With only
// one or two days, use color proportions instead of inventing a time series.
export const inks = ['#8099ff', '#68efef', '#b89aff', '#ff9876', '#f78ba6']
export const printInks = ['#233faf', '#00838a', '#6944be', '#c7531c', '#b33366']
export function threadCounts(amounts: number[], count: number) {
  let accumulated = 0
  const total = amounts.reduce((sum, value) => sum + value, 0)
  let previous = 0
  return amounts.map((v) => {
    accumulated += v
    const next = total ? Math.round((accumulated / total) * count) : 0
    const result = next - previous
    previous = next
    return result
  })
}

export function weaveHeight(x: number, t: number) {
  const tau = 2 * Math.PI
  const fold = (t - 0.5) * Math.cos(tau * (x * 1.16 + 0.16)) * 0.53
  const ribbon =
    0.13 * Math.sin(tau * (x * 1.72 - 0.59 * t + 0.1)) +
    0.085 * Math.cos(tau * (x * 0.82 + t * 0.78 - 0.42))
  const crest = 0.07 * Math.sin(tau * (x * 2.36 + t * 0.42 + 0.2))
  return 0.48 + fold + ribbon + crest
}

export function paintWeave(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amounts: number[],
  paper = false,
) {
  const colors = paper ? printInks : inks
  const threads = 240
  const counts = threadCounts(amounts, threads)
  ctx.save()
  ctx.globalCompositeOperation = paper ? 'multiply' : 'lighter'
  let index = 0
  for (const [part, count] of counts.entries()) {
    ctx.strokeStyle = colors[part]
    for (let k = 0; k < count; k++) {
      const t = index++ / (threads - 1)
      ctx.lineWidth = (width / 2100) * (k % 9 === 0 ? 1.55 : 0.82)
      ctx.globalAlpha = (paper ? 0.55 : 0.34) * (k % 9 === 0 ? 1 : 0.72)
      ctx.beginPath()
      for (let j = 0; j <= 680; j++) {
        const x = j / 680
        ctx.lineTo(x * width, weaveHeight(x, t) * height)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}
