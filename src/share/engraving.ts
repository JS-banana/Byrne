import type { FlowChart } from '../reports/ai/flow/chart.ts'
import { ridgeHeight } from '../reports/ai/flow/paint.ts'

// The upper edge of each band follows the same smoothed calendar as the
// spectrum edition. Its sides extend the first and last observation to bleed.
export function engraving(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chart: FlowChart,
) {
  const count = 810
  const columns = Array.from({ length: count + 1 }, (_, i) => {
    const x = i / count
    const pos = (x - 0.055) / 0.89
    const height = 1 - ridgeHeight(chart, pos)
    return { x, pos, height }
  })
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  const ink = ctx.createLinearGradient(0, 0, width, 0)
  ink.addColorStop(0, '#123889')
  ink.addColorStop(0.27, '#0751bc')
  ink.addColorStop(0.53, '#14208b')
  ink.addColorStop(0.8, '#2849ab')
  ink.addColorStop(1, '#121653')
  ctx.strokeStyle = ink
  // The fibre offsets are purely decorative. Monthly ticks and bars below
  // always use the true day boundaries, even across leap years.
  for (let band = 0; band < 3; band++) {
    const n = [51, 66, 77][band]
    for (let i = 0; i < n; i++) {
      const phase = i / n
      ctx.globalAlpha = band === 2 ? 0.84 : 0.48
      ctx.lineWidth = ((i % 12 === 0 ? 1.95 : 1.05) * width) / 1550
      ctx.beginPath()
      for (const c of columns) {
        const angle = c.pos * 12.4 + c.height * 2.2
        const base = 1 - c.height
        const twist =
          0.12 * Math.sin(angle + phase * 3.1) + 0.04 * Math.cos(angle * 1.65 + phase * 2.3)
        let y: number
        if (band === 0) y = base * 0.82 + 0.06 + twist * 0.47 + phase * 0.17
        else if (band === 1) y = base * 0.82 + 0.09 - twist * 0.8 + phase * 0.21
        else
          y =
            base +
            phase * (0.145 + 0.115 * Math.sin(angle + phase * 1.2)) +
            0.06 * Math.sin(c.x * 22 + phase * 3) * phase
        ctx.lineTo(c.x * width, (0.016 + 0.92 * y) * height)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

// A deterministic, very light stipple. It uses no user information.
export function paperGrain(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas
  let seed = 815
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  ctx.save()
  ctx.fillStyle = '#473315'
  ctx.globalAlpha = 0.033
  for (let i = 0; i < width * height * 0.123; i++) {
    ctx.fillRect(Math.floor(random() * width), Math.floor(random() * height), 1, 1)
  }
  ctx.restore()
}
