import type { FlowChart } from './chart.ts'
import { calendarSpectrum, tintGradient } from './spectrum.ts'
import { weaveHeight } from './weave.ts'

const gutter = 0.055
const span = 1 - 2 * gutter

export function flowGradient(ctx: CanvasRenderingContext2D, width: number, chart?: FlowChart) {
  return tintGradient(ctx.createLinearGradient(0, 0, width, 0), calendarSpectrum(chart), true)
}

function sample(chart: FlowChart, values: number[], t: number) {
  const i = Math.max(0, Math.min(values.length - 1, t * chart.calendar.length - 0.5))
  const j = Math.floor(i)
  const left = values[j] ?? 0
  return left + ((values[j + 1] ?? left) - left) * (i - j)
}

export function ridgeHeight(chart: FlowChart, position: number) {
  return ridgeLevel(sample(chart, chart.smooth, position))
}

export function ridgeLevel(level: number) {
  return 0.826 - level * 0.627
}

function filament(t: number, u: number, s: number, angle: number) {
  return (
    u * 0.27 * (0.25 + 0.54 * s + 0.77 * Math.cos(angle + 0.8 * u)) +
    0.097 * u * Math.sin(27 * t + 4 * u) -
    0.02 * u
  )
}

// Both artwork layers use a translated origin at the start of the calendar.
function clipFuture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chart: FlowChart,
) {
  if (chart.available === chart.calendar.length) return
  const covered = (width * span * chart.available) / chart.calendar.length
  ctx.beginPath()
  ctx.rect(-gutter * width, 0, gutter * width + covered, height)
  ctx.clip()
}

// Sparse reports use the strands of their token mix instead of a date axis.
export function paintLights(ctx: CanvasRenderingContext2D, seconds: number) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 540; i++) {
    const lane = (i * 0.618034) % 1
    const x = (i * 0.414214 + seconds * (0.032 + 0.09 * ((i * 0.75488) % 1))) % 1
    const shimmer = (1 + Math.sin(i * 17 + seconds * 2.2)) / 2
    const size = 1.1 + shimmer ** 2 * 1.9
    const top = weaveHeight(x, lane) * height
    ctx.globalAlpha = 0.17 + shimmer * 0.61
    ctx.fillRect(x * width - size / 2, top - size / 2, size, size)
    if (i % 6) continue
    ctx.globalAlpha *= 0.68
    ctx.beginPath()
    ctx.moveTo(x * width, top)
    for (let j = 1; j <= 20; j++) {
      const tail = x - j * (0.0004 + shimmer * 0.0013)
      ctx.lineTo(tail * width, weaveHeight(tail, lane) * height)
    }
    ctx.stroke()
  }
  ctx.restore()
}

// Paint the original full-bleed visual in the caller's local coordinates.
// Only the central 89% carries dates. Side extensions continue the last sample.
export function paintRiver(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chart: FlowChart,
  preview = false,
) {
  if (!chart.available || !chart.calendar[chart.peak].tokens) return
  const w = width * span
  const h = height
  const d = w / 1470
  let seed = 47863
  const rand = () => {
    seed = Math.imul(seed, 16807) >>> 0
    return seed / 4294967296
  }
  ctx.save()
  ctx.translate(gutter * width, 0)
  clipFuture(ctx, width, height, chart)

  const columns = Math.min(preview ? 480 : 1110, Math.ceil(w / 2))
  const mid = Array.from({ length: columns + 1 }, (_, j) => {
    const t = (j / columns - gutter) / span
    const y = ridgeHeight(chart, t)
    const s = sample(chart, chart.wide, t)
    // Fade the folds in long gaps to avoid suggesting unrecorded activity.
    const depth = Math.min(1, s * 5)
    const angle = t * 15.8 + 1.25 * s + 0.37
    return { x: t * w, t, y, s, depth, angle }
  })
  const color = flowGradient(ctx, w, chart)
  ctx.globalCompositeOperation = 'lighter'
  // Paint the light field once, without a gradient on every individual
  // stroke. Four levels of headroom preserve the bright intersections.
  const exposure = 4
  const step = preview ? 5 : 1
  ctx.strokeStyle = '#fff'

  function stroke(band: number, u: number, opacity: number, thickness: number, noise = 0) {
    const phase = rand() * 2 * Math.PI
    ctx.lineWidth = thickness * d * (preview ? 1.5 : 1)
    ctx.globalAlpha = Math.min(1, (opacity * (preview ? 3 : 1)) / exposure)
    ctx.beginPath()
    for (const { x, t, y, angle, s, depth } of mid) {
      let offset: number
      if (band === 0) {
        offset = filament(t, u, s, angle)
      } else if (band === 1) {
        offset =
          0.85 -
          0.57 * s -
          y +
          (0.154 + 0.2 * u) * Math.sin(angle - 2.2 + 1.12 * u) +
          0.07 * Math.sin(t * 31 + u * 4)
      } else {
        offset =
          0.09 * Math.sin(t * 32 + u * 2) +
          0.24 * u * (0.25 + 0.7 * Math.sin(angle + 1.22 * u + 0.65)) +
          0.086 * u
      }
      const grain = noise * (0.7 * Math.sin(t * 50 + phase) + 0.3 * Math.sin(t * 94 + phase))
      ctx.lineTo(x, (y + (offset + grain) * (0.12 + 0.88 * depth)) * h)
    }
    ctx.stroke()
  }
  for (let i = 0; i <= 140; i += step) stroke(1, i / 140 - 0.42, 0.08, 1, 0.002)
  for (let i = 0; i < 260; i += step)
    stroke(2, rand() * 1.5 - 0.56, 0.07 + rand() * 0.08, 0.65, 0.008)
  for (let i = 0; i < 215; i += step)
    stroke(0, (i / 215) * 1.65 - 0.6, 0.1 + rand() * 0.18, 0.8, 0.004)
  for (let i = 0; i < 85; i += step)
    stroke(0, rand() * 1.85 - 0.68, 0.22 + rand() * 0.38, 0.7, 0.014)
  for (let i = 0; i < 25; i += step) stroke(0, rand() * 0.19 - 0.08, 0.26, 0.7, 0.004)

  ctx.fillStyle = '#fff'
  for (let i = 0; i < 27000; i += step) {
    const t = (rand() - gutter) / span
    const f = sample(chart, chart.smooth, t)
    const dy = (rand() + rand() + rand() - 1.5) * (0.14 + 0.17 * f)
    const radius = (0.14 + rand() ** 5 * 0.89) * d
    ctx.globalAlpha = (rand() ** 2 * 0.72 * Math.min(1, f * 10)) / exposure
    ctx.fillRect(t * w, (ridgeHeight(chart, t) + dy) * h, radius, radius)
  }
  stroke(0, 0, 0.94, 1.4)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(-gutter * width, 0, width, height)
  ctx.restore()
  // Rescreen the same surface with additive blending. This is equivalent
  // to the original exposure without thousands of individual gradient fills.
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.drawImage(ctx.canvas, 0, 0)
  ctx.drawImage(ctx.canvas, 0, 0)
  ctx.restore()
}

// Repaint just the inexpensive strip during scrubbing. Leave the selected day
// blank in gaps, rather than drawing a tiny positive amount for an absent record.
export function paintBars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chart: FlowChart,
  index = -1,
  monthOnly = false,
  ink?: string,
  selectedInk?: string,
) {
  const { calendar, available, peak } = chart
  const selected = calendar[index]
  const step = width / calendar.length
  const max = calendar[peak].tokens
  const tick = height * 0.014
  ctx.save()
  const fill = ink ?? flowGradient(ctx, width, chart)
  for (let i = 0; i < available; i++) {
    const day = calendar[i]
    ctx.fillStyle = selectedInk && i === index && !monthOnly ? selectedInk : fill
    if (!day.tokens) {
      if (calendar.length <= 31) {
        ctx.globalAlpha = 0.32
        ctx.fillRect((i + 0.3) * step, height - tick, step * 0.4, tick)
      }
      continue
    }
    const h = Math.max(tick * 1.8, Math.sqrt(day.tokens / max) * height)
    const dim = selected && day.month !== selected.month
    ctx.globalAlpha = dim ? (monthOnly ? 0.28 : 0.93) : 1
    const barWidth = Math.min(step * 0.78, height * 0.26)
    ctx.fillRect((i + 0.5) * step - barWidth / 2, height - h, barWidth, h)
  }
  ctx.restore()
}
