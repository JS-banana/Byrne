import type { FlowChart } from './chart.ts'
import { calendarSpectrum, tintGradient } from './spectrum.ts'

type Context = CanvasRenderingContext2D
const turn = 2 * Math.PI

// The calendar starts at twelve o'clock and advances clockwise. Keep both
// canvases and the CSS pointer in the same 1000-unit square.
function prepare(ctx: Context) {
  ctx.save()
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.translate(width / 2, height / 2)
  ctx.scale(width / 1000, height / 1000)
}

function point(t: number, radius: number) {
  return { x: Math.sin(turn * t) * radius, y: -Math.cos(turn * t) * radius }
}

export function orbitColor(
  ctx: Context,
  dark: boolean,
  stops: ReturnType<typeof calendarSpectrum>,
  offset = 0,
  { x0, y0, sweep } = { x0: 0, y0: 0, sweep: turn },
) {
  const flat = sweep < 0.002
  const gradient = flat
    ? ctx.createLinearGradient(55, 0, 945, 0)
    : ctx.createConicGradient(turn * (offset - 0.25), x0, y0)
  return tintGradient(gradient, stops, dark, flat ? 1 : sweep / turn)
}

// Interpolate between day centers, without connecting the last sample of
// the period to the first or extending the curve beyond the coverage end.
export function orbitLevel(chart: FlowChart, t: number) {
  const index = Math.max(0, Math.min(chart.available - 1, t * chart.calendar.length - 0.5))
  const i = Math.floor(index)
  const lo = chart.smooth[i]
  return lo + ((chart.smooth[i + 1] ?? lo) - lo) * (index - i)
}

// The central thread is the smoothed series. Folds taper away in quiet
// intervals so the decorative strands never span a long gap.
function filament(t: number, level: number, strand: number) {
  const phase = turn * t
  const spread =
    33 * Math.sin(phase * 4 + strand * 1.49) +
    20 * Math.sin(phase * 7 + strand * 0.79) +
    16 * Math.sin(phase * 3 + strand * 2.86)
  const radius = orbitRadius(level)
  const delta = Math.min(1, level * 3.4) * strand * spread
  const room = delta > 0 ? 417 - radius : radius - 224
  return radius + room * Math.tanh((1.29 * delta) / room)
}

export function orbitRadius(level: number) {
  return 246 + level * 137
}

function dial(ctx: Context, chart: FlowChart, dark: boolean, bars: CanvasGradient) {
  const n = chart.calendar.length
  const top = chart.calendar[chart.peak].tokens
  const ink = dark ? '#acc9ed' : '#394d78'
  function circle(radius: number, opacity: number, weight = 1, dash = 0) {
    ctx.beginPath()
    ctx.lineWidth = weight
    ctx.strokeStyle = ink
    ctx.globalAlpha = opacity
    ctx.setLineDash(dash ? [1, dash] : [])
    ctx.arc(0, 0, radius, 0, turn)
    ctx.stroke()
  }
  for (const r of [264, 302, 340, 378, 416]) circle(r, 0.28, 1, 5)
  circle(201, 0.56, 6, 6)
  circle(211, 0.37)
  circle(218, 0.35)
  circle(425, 0.4)
  ctx.globalAlpha = 1
  for (const m of chart.months) {
    ctx.save()
    ctx.rotate((turn * m.start) / n)
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.25
    ctx.fillRect(-0.6, -425, 1.2, 214)
    ctx.globalAlpha = 1
    ctx.fillRect(-1.2, -431, 2.4, 16)
    ctx.restore()
  }
  for (const [i, d] of chart.calendar.entries()) {
    const t = (i + 0.5) / n
    ctx.save()
    ctx.rotate(turn * t)
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.78
    ctx.fillRect(-0.8, -425, 1.6, i % 5 === 0 ? 10 : 5)
    ctx.restore()
    if (!d.tokens || i >= chart.available) continue
    const h = Math.max(3, 178 * Math.sqrt(d.tokens / top))
    const a = point(t, 222)
    const b = point(t, 222 + h)
    ctx.lineWidth = Math.min(9, 920 / n)
    ctx.strokeStyle = bars
    ctx.globalAlpha = dark ? 0.82 : 1
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
}

export function paintOrbit(ctx: Context, chart: FlowChart, dark = false) {
  prepare(ctx)
  if (!chart.available || !chart.calendar[chart.peak]?.tokens) {
    ctx.restore()
    return
  }
  const extent = chart.available / chart.calendar.length
  const steps = Math.ceil(1080 * extent)
  const samples = Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i * extent) / steps
    return { ...point(t, 1), t, level: orbitLevel(chart, t) }
  })
  const stops = calendarSpectrum(chart)
  const tint = orbitColor(ctx, dark, stops)
  // Only a complete, cyclic palette can safely rotate across the December seam.
  const full =
    chart.calendar[0].date.endsWith('-01-01') && chart.calendar.at(-1)?.date.endsWith('-12-31')
  const cool = full ? orbitColor(ctx, dark, stops, 0.036) : tint
  const warm = full ? orbitColor(ctx, dark, stops, -0.032) : tint
  // A diffuse wash around the data curve, colored once using the same
  // angular scale as the daily columns. It never enters the readout.
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, 422, -Math.PI / 2, turn * extent - Math.PI / 2)
  ctx.arc(0, 0, 219, turn * extent - Math.PI / 2, -Math.PI / 2, true)
  ctx.clip()
  const count = Math.ceil(64 * extent)
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) * extent) / count
    const level = orbitLevel(chart, t)
    if (level < 0.015) continue
    const { x, y } = point(t, filament(t, level, 0))
    const wash = ctx.createRadialGradient(x, y, 0, x, y, 125)
    wash.addColorStop(0, '#fff')
    wash.addColorStop(0.5, '#ffffff54')
    wash.addColorStop(1, '#ffffff00')
    ctx.globalAlpha = Math.min(1, level * 3) * (dark ? 0.077 : 0.049)
    ctx.fillStyle = wash
    ctx.fillRect(x - 125, y - 125, 250, 250)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = tint
  ctx.fillRect(-500, -500, 1000, 1000)
  ctx.restore()
  dial(ctx, chart, dark, tint)
  ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
  ctx.lineJoin = 'round'
  function trace(strand: number) {
    ctx.beginPath()
    let gap = true
    for (const { t, level, x, y } of samples) {
      if (level < 0.005) {
        gap = true
        continue
      }
      const r = filament(t, level, strand)
      if (gap) ctx.moveTo(x * r, y * r)
      else ctx.lineTo(x * r, y * r)
      gap = false
    }
  }
  for (let line = -42; line <= 42; line++) {
    const strand = line / 42
    const accent = line % 5 === 0
    ctx.lineWidth = line === 0 ? 2.5 : accent ? 1.6 : 0.94
    ctx.globalAlpha = line === 0 ? 1 : accent ? 0.71 : 0.3
    ctx.strokeStyle = line < -14 ? cool : line > 14 ? warm : tint
    trace(strand)
    ctx.stroke()
  }

  // Replaying the same ink flecks keeps the print still across repaints.
  let seed = 87432
  const rand = () => {
    seed = Math.imul(seed, 16807) >>> 0
    return seed / 4294967296
  }
  ctx.fillStyle = tint
  ctx.globalAlpha = 0.42
  for (let i = 0; i < 15500 * extent; i++) {
    const t = rand() * extent
    const level = orbitLevel(chart, t)
    if (level < 0.015) continue
    const radius = filament(t, level, rand() * 2 - 1)
    const scatter = (rand() + rand() + rand() - 1.5) * Math.min(70, 180 * level)
    const r = radius + scatter
    if (r > 420 || r < 219) continue
    const p = point(t, r)
    const size = rand() ** 4 * 2.05 + 0.45
    ctx.fillRect(p.x, p.y, size, size)
  }
  ctx.restore()
}
