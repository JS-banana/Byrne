import type { FlowChart } from './chart.ts'
import { orbitColor, orbitLevel, orbitRadius } from './orbit.ts'
import { ridgeLevel } from './paint.ts'
import { calendarSpectrum } from './spectrum.ts'

const turn = Math.PI * 2
const mix = (a: number, b: number, ratio: number) => a + (b - a) * ratio

// Bend a strip of dates into a circle, opening the seam at midnight.
// Keep a common polar origin for every strand, the locator and the colour
// scale, so consecutive dates cannot cross over during the transition.
export function projection(progress: number) {
  const sweep = turn * (1 - progress)
  const flat = sweep < 0.0001
  // Once the circle is open, size the arc by its half-chord. At zero
  // curvature the dates take up the central 89% of the square.
  const halfChord = 304 + 141 * progress ** 4
  const radius = flat ? 0 : halfChord / Math.sin(Math.min(Math.PI / 2, sweep / 2))
  const left = Math.min(0, Math.sin(Math.min(sweep, Math.PI * 1.5)))
  const right = Math.sin(Math.min(sweep, Math.PI / 2))
  const x0 = 500 - (radius * (left + right)) / 2
  const mid = 260 + 600 * ridgeLevel(0.5)
  const y0 = mix(500, mid, progress ** 2) + (radius * (1 + Math.cos(Math.min(Math.PI, sweep)))) / 2
  const stretch = mix(1, 2.35, progress)
  function at(t: number, level: number, marker = false) {
    const height = 260 + 600 * ridgeLevel(level)
    if (flat) return { x: 55 + 890 * t, y: height, nx: 0, ny: -stretch }
    const a = t * sweep
    const dx = Math.sin(a)
    const dy = -Math.cos(a)
    const r = radius + mix((marker ? 415 : orbitRadius(level)) - 304, mid - height, progress)
    return { x: x0 + dx * r, y: y0 + dy * r, nx: dx * stretch, ny: dy * stretch }
  }
  return { x0, y0, sweep, at }
}

// Keep the center of the ribbon fixed to the data. Motion comes from the
// changing folds on either side of it. Precompute all day samples once.
export function makeRibbons(chart: FlowChart) {
  const stops = calendarSpectrum(chart)
  const count = 420
  let shape = projection(0)
  const samples = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count
    const level = orbitLevel(chart, t)
    return { t, level, ...shape.at(t, level), spread: 0, twist: 0, pulse: 0 }
  })
  let last = 0
  return (
    ctx: CanvasRenderingContext2D,
    seconds: number,
    p: number,
    dark: boolean,
    position: number,
    focus?: number,
  ) => {
    const width = ctx.canvas.width
    const morph = 4 * p * (1 - p)
    ctx.save()
    ctx.clearRect(0, 0, width, width)
    ctx.scale(width / 1000, width / 1000)
    const changing = p > 0 && p < 1
    if (p !== last) shape = projection(p)
    const dye = orbitColor(ctx, dark, stops, 0, shape)
    for (const s of samples) {
      const { t, level } = s
      if (p !== last) Object.assign(s, shape.at(t, level))
      const phase = t * turn
      const near = focus == null ? 0 : Math.exp(-650 * (t - focus) ** 2)
      const pulse = 0.5 + 0.5 * Math.cos(phase * 3 - seconds * 1.85)
      const power = Math.min(1, level * 3.6) * (0.64 + 0.36 * level)
      s.spread = power * (29 + 11 * p + 5 * near) * Math.sin(phase * 3 + seconds * 0.78 + level * 2)
      s.twist = power * (17 + 9 * p) * Math.cos(phase * 5 - seconds * 1.34)
      s.pulse = power * (12 + 9 * p) * pulse
    }
    last = p
    function trace(start: number, end: number, strand: number) {
      ctx.beginPath()
      const twistFactor = Math.cos(2.3 * strand + seconds * 0.72)
      const pulseFactor = Math.sin(4 * strand + seconds)
      let gap = true
      for (let i = start; i <= end; i++) {
        const { x, y, nx, ny, spread, twist, pulse, level } = samples[i]
        if (level < 0.01) {
          gap = true
          continue
        }
        const amount = strand * (spread + twist * twistFactor + pulse * pulseFactor)
        const px = x + nx * amount,
          py = y + ny * amount
        if (gap) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
        gap = false
      }
      ctx.stroke()
    }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = dye
    // Widely spaced contour lines frame the fine hatching on the static layer.
    for (let i = -11; i <= 11; i++) {
      const hair = i % 5 !== 0
      ctx.lineWidth = i === 0 ? 2.6 : hair ? 1.15 : 2
      ctx.globalAlpha = (i === 0 ? 0.94 : hair ? 0.31 : 0.64) * (dark ? 0.86 : 1)
      trace(0, count, i / 11)
    }
    // Small highlights move forward along the threads, stopping at empty spans.
    for (let i = 0; i < 52; i++) {
      const t = (i * 0.618034 + seconds * (0.044 + 0.072 * ((i * 0.75488) % 1))) % 1
      const j = Math.floor(t * count)
      const length = 6 + Math.floor(16 * (0.5 + 0.5 * Math.sin(i + seconds)))
      const strand = Math.sin(i * 5.62 + seconds * 0.25)
      ctx.strokeStyle = dark || i % 3 === 0 ? '#fff' : dye
      ctx.lineWidth = 1.9 + (i % 3)
      ctx.globalAlpha = 0.53 + 0.29 * Math.sin(i + seconds * 1.45)
      trace(Math.max(0, j - length), j, strand)
    }
    if (changing) {
      const level = orbitLevel(chart, position)
      const { x, y } = shape.at(position, level, true)
      ctx.beginPath()
      ctx.arc(x, y, 8 + 3 * morph, 0, turn)
      ctx.globalAlpha = 1
      ctx.fillStyle = dark ? '#ff9676' : '#bf492d'
      ctx.fill()
      ctx.strokeStyle = dark ? '#0a101c' : '#f8f9fc'
      ctx.lineWidth = 4
      ctx.stroke()
    }
    ctx.restore()
  }
}
