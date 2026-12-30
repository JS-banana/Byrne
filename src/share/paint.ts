import { iconSrc, wordmarkRatio, wordmarkSrc } from '../brand.ts'
import { number, type Report } from '../report.ts'
import {
  axisDates,
  type FlowChart,
  flowGradient,
  isSparse,
  monthArcs,
  paintBars,
  paintRiver,
  shortDate,
} from '../reports/ai/flow/chart.ts'
import { orbitColor, paintOrbit } from '../reports/ai/flow/orbit.ts'
import { calendarSpectrum } from '../reports/ai/flow/spectrum.ts'
import { paintWeave } from '../reports/ai/flow/weave.ts'
import { engraving, paperGrain } from './engraving.ts'
import { daySlots, type Edition, type Format, type PosterText, sizes } from './model.ts'

type Context = CanvasRenderingContext2D
const ink = '#f4f6fb'
const muted = '#adb6c3'
const cobalt = '#152e9e'
const navy = '#131a35'
const graphite = '#404967'
const font = 'Geist, "PingFang SC", "Noto Sans SC", system-ui, sans-serif'

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法绘制分享图。')
  return ctx
}

function line(
  ctx: Context,
  text: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  color = ink,
  width = Infinity,
  align: CanvasTextAlign = 'left',
  tracking = 0,
) {
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.letterSpacing = `${tracking}px`
  ctx.font = `${weight} ${size}px ${font}`
  const full = ctx.measureText(text).width
  if (full > width) ctx.font = `${weight} ${(size * width) / full}px ${font}`
  ctx.fillText(text, x, y)
  ctx.letterSpacing = '0px'
}

// The summary illustration has no dependency on dates, daily values, or the chart.
function paintSummary(ctx: Context, portrait: boolean, paper: boolean) {
  const w = ctx.canvas.width
  const origin = portrait ? 925 : 565
  const amplitude = portrait ? 153 : 62
  ctx.save()
  ctx.strokeStyle = paper ? cobalt : flowGradient(ctx, w)
  ctx.lineWidth = 1.7
  for (let i = 0; i < 120; i++) {
    const t = i / 120
    ctx.beginPath()
    ctx.globalAlpha = 0.16 + 0.36 * t
    for (let j = 0; j <= 600; j++) {
      const u = j / 600
      const wave = Math.sin(u * 7 + t * 3.5) + 0.35 * Math.cos(u * 15 + t * 1.7)
      ctx.lineTo(w * u, origin + amplitude * wave)
    }
    ctx.stroke()
  }
  ctx.restore()
}

// The same square and twelve o'clock origin as the interactive dial.
function orbitPrint(chart: FlowChart) {
  let dial: HTMLCanvasElement | undefined
  return (ctx: Context) => {
    if (!dial) {
      const art = surface(1800, 1800)
      paintOrbit(art, chart, false)
      dial = art.canvas
    }
    ctx.drawImage(dial, -500, -500, 1000, 1000)
    const { calendar, peak } = chart
    const day = calendar[peak]
    const tied = calendar.some((d, i) => i !== peak && d.tokens === day.tokens)
    const accent = '#bf492d'
    const gradient = orbitColor(ctx, false, calendarSpectrum(chart))
    ctx.lineWidth = 10
    const arcs = monthArcs(chart)
    for (const { start, span, length } of arcs) {
      const angle = (start - 0.25) * Math.PI * 2
      ctx.beginPath()
      ctx.arc(0, 0, 440, angle, angle + span * 2 * Math.PI)
      ctx.strokeStyle = '#dbe1eb'
      ctx.stroke()
      if (!length) continue
      ctx.beginPath()
      ctx.arc(0, 0, 440, angle, angle + length * 2 * Math.PI)
      ctx.strokeStyle = gradient
      ctx.stroke()
    }
    const step = (2 * Math.PI) / calendar.length
    ctx.save()
    ctx.rotate((peak + 0.5) * step)
    ctx.fillStyle = accent
    ctx.fillRect(-1.6, -415, 3.2, 199)
    ctx.beginPath()
    ctx.arc(0, -415, 9, 0, 2 * Math.PI)
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.restore()
    for (const m of arcs) {
      const a = m.label * Math.PI * 2
      const current = m.month === day.month
      line(
        ctx,
        String(m.month).padStart(2, '0'),
        478 * Math.sin(a),
        9 - 478 * Math.cos(a),
        25,
        current ? 650 : 440,
        current ? accent : graphite,
        56,
        'center',
      )
    }
    line(ctx, tied ? '并列峰值' : '单日峰值', 0, -82, 26, 490, accent, 200, 'center')
    line(ctx, day.date.slice(5).replace('-', ' / '), 0, -1, 70, 490, navy, 315, 'center', -2)
    line(ctx, number(day.tokens), 0, 68, 43, 535, graphite, 320, 'center', -1)
    line(ctx, 'Tokens', 0, 110, 25, 440, graphite, 200, 'center')
  }
}

// No calendar, ticks or date labels on the private version.
function fixedOrbit(ctx: Context) {
  ctx.translate(-450, 0)
  ctx.strokeStyle = flowGradient(ctx, 900)
  ctx.lineWidth = 1.8
  ctx.globalAlpha = 0.62
  for (let i = 0; i < 90; i++) {
    const phase = i / 90
    ctx.beginPath()
    for (let j = 0; j <= 720; j++) {
      const a = (Math.PI * j) / 360
      const r = 310 + 68 * Math.sin(4 * a + 4 * phase) + 50 * Math.cos(5 * a - 3 * phase)
      ctx.lineTo(450 + r * Math.cos(a), r * Math.sin(a))
    }
    ctx.closePath()
    ctx.stroke()
  }
}

// Cache the expensive artwork only while the sheet is open.
export function dailyArtwork(chart: FlowChart, report: Report, edition: Edition) {
  if (edition === 'orbit') return orbitPrint(chart)
  const paper = edition === 'paper'
  let river: HTMLCanvasElement | undefined
  const sparse = isSparse(report)
  const twoRows = sparse && report.days.length > 4
  return (ctx: Context, portrait: boolean) => {
    if (!river) {
      const art = surface(3000, 1024)
      if (sparse) paintWeave(art, art.canvas.width, art.canvas.height, report.breakdown, paper)
      else if (paper) engraving(art, art.canvas.width, art.canvas.height, chart)
      else paintRiver(art, art.canvas.width, art.canvas.height, chart)
      river = art.canvas
    }
    const w = ctx.canvas.width
    const y = portrait ? 530 : 346
    const h = twoRows ? (portrait ? 505 : 208) : portrait ? 568 : 277
    if (!paper) {
      ctx.save()
      ctx.filter = 'blur(44px) saturate(1.6)'
      ctx.globalAlpha = 0.52
      ctx.drawImage(river, 0, y, w, h)
      ctx.restore()
    }
    ctx.drawImage(river, 0, y, w, h)
    const left = w * 0.055
    const extent = w - 2 * left
    if (sparse) {
      const start = twoRows ? (portrait ? 1090 : 580) : portrait ? 1144 : 657
      const rhythm = portrait ? 126 : 87
      line(
        ctx,
        '每日用量（Tokens） · 彩线按用量构成绘制',
        left,
        start,
        portrait ? 27 : 21,
        460,
        paper ? graphite : muted,
        extent,
      )
      for (const slot of daySlots(report.days)) {
        const space = extent / slot.columns
        const x = left + space * slot.column
        const baseline = start + (portrait ? 64 : 40) + slot.row * rhythm
        line(
          ctx,
          slot.label,
          x,
          baseline,
          portrait ? 31 : 24,
          460,
          paper ? graphite : muted,
          space - 18,
        )
        line(
          ctx,
          slot.amount,
          x,
          baseline + (portrait ? 51 : 37),
          portrait ? 43 : 33,
          535,
          paper ? navy : ink,
          space - 18,
        )
      }
      return
    }
    ctx.save()
    ctx.translate(left, portrait ? 1149 : 644)
    paintBars(ctx, extent, portrait ? 130 : 71, chart, -1, false, paper ? cobalt : undefined)
    ctx.restore()
    if (chart.months.length === 1) {
      for (const t of axisDates(chart)) {
        line(
          ctx,
          shortDate(t.date),
          left + t.position * extent,
          portrait ? 1334 : 758,
          portrait ? 27 : 22,
          470,
          paper ? graphite : muted,
          extent / 5,
          'center',
        )
      }
      return
    }
    for (const m of chart.months) {
      if (!m.available) continue
      const center = left + ((m.start + m.length / 2) / chart.calendar.length) * extent
      line(
        ctx,
        String(m.month),
        center,
        portrait ? 1334 : 758,
        portrait ? 30 : 22,
        470,
        paper ? graphite : muted,
        Infinity,
        'center',
      )
    }
  }
}

async function image(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

export async function loadAssets() {
  const [icon, wordmark] = await Promise.all([
    image(iconSrc),
    image(wordmarkSrc),
    ...[440, 490, 535, 560].map((weight) => document.fonts.load(`${weight} 36px Geist`)),
  ])
  const mark = surface(580, 212)
  mark.drawImage(wordmark, 0, 0, 580, 212)
  mark.globalCompositeOperation = 'source-in'
  mark.fillStyle = navy
  mark.fillRect(0, 0, 580, 212)
  return { icon, wordmark, darkMark: mark.canvas }
}

function paintHeadline(
  ctx: Context,
  text: PosterText,
  portrait: boolean,
  edition: Edition,
  right: number,
) {
  const left = ctx.canvas.width * 0.055
  const orbit = edition === 'orbit'
  const baseline = orbit ? (portrait ? 439 : 480) : portrait ? 460 : 325
  const limit = portrait || orbit ? right : right - 590
  const size = orbit ? (portrait ? 211 : 179) : portrait ? 241 : 166
  const primary = orbit ? navy : edition === 'paper' ? cobalt : ink
  const secondary = orbit ? '#3155ce' : edition === 'paper' ? graphite : muted
  ctx.save()
  ctx.font = `490 ${size}px ${font}`
  ctx.letterSpacing = `${-size * 0.044}px`
  const digitsWidth = ctx.measureText(text.digits).width
  const unitSize = size * 0.364
  ctx.letterSpacing = '0px'
  ctx.font = `560 ${unitSize}px ${font}`
  const unitWidth = ctx.measureText(text.unit).width
  const suffixSize = size * 0.24
  ctx.font = `440 ${suffixSize}px ${font}`
  const suffixWidth = ctx.measureText(text.suffix).width
  const unitX = digitsWidth + size * 0.06
  const suffixX = unitX + unitWidth + (text.unit ? 23 : 0)
  const scale = Math.min(1, (limit - left) / (suffixX + suffixWidth))
  ctx.translate(left, baseline)
  ctx.scale(scale, scale)
  line(ctx, text.digits, -size * 0.05, 0, size, 490, primary, Infinity, 'left', -size * 0.044)
  line(ctx, text.unit, unitX, 0, unitSize, 560, primary)
  line(ctx, text.suffix, suffixX, 0, suffixSize, 440, secondary)
  ctx.restore()
}

export function renderPoster(
  text: PosterText,
  format: Format,
  assets: Awaited<ReturnType<typeof loadAssets>>,
  artwork?: ReturnType<typeof dailyArtwork>,
  edition: Edition = 'spectrum',
) {
  const { width, height } = sizes[format]
  const ctx = surface(width, height)
  const portrait = format === 'portrait'
  const edge = width * 0.055
  const paper = edition === 'paper'
  const orbit = edition === 'orbit'
  const split = orbit && !portrait
  const right = split ? 747 : width - edge
  const primary = paper || orbit ? navy : ink
  const secondary = paper || orbit ? graphite : muted
  ctx.fillStyle = orbit ? '#f8f9fc' : paper ? '#f6f5ef' : '#07080b'
  ctx.fillRect(0, 0, width, height)
  const size = portrait ? 98 : 80
  const cy = portrait ? 99 : split ? 111 : 72
  const wordWidth = size * 0.62 * wordmarkRatio
  ctx.drawImage(assets.icon, edge, cy - size * 0.5, size, size)
  ctx.drawImage(
    paper || orbit ? assets.darkMark : assets.wordmark,
    edge + size * 1.09,
    cy - size * 0.275,
    wordWidth,
    size * 0.62,
  )
  line(
    ctx,
    text.byline,
    right,
    cy + (portrait ? 17 : 11),
    portrait ? 39 : 31,
    500,
    primary,
    right - edge - wordWidth - size * 1.5,
    'right',
  )

  if (paper || orbit) {
    ctx.fillStyle = orbit ? '#ced6e4' : '#172c763f'
    ctx.fillRect(edge, split || portrait ? 181 : 130, right - edge, 2)
    ctx.fillRect(edge, split ? 582 : portrait ? 1396 : 780, right - edge, 2)
  }
  const titleY = split ? 302 : portrait ? 254 : 175
  line(ctx, text.title, edge, titleY, portrait ? 35 : 27, 470, secondary, (right - edge) * 0.55)
  line(
    ctx,
    text.note,
    right,
    titleY,
    portrait ? 27 : 22,
    470,
    secondary,
    (right - edge) * 0.44,
    'right',
  )
  paintHeadline(ctx, text, portrait, edition, right)
  if (orbit) {
    ctx.save()
    ctx.translate(portrait ? 600 : 1175, portrait ? 919 : 420)
    const scale = portrait ? 0.91 : 0.76
    ctx.scale(scale, scale)
    if (artwork) artwork(ctx, portrait)
    else fixedOrbit(ctx)
    ctx.restore()
  } else if (artwork) artwork(ctx, portrait)
  else paintSummary(ctx, portrait, paper)

  const colWidth = split ? 239 : portrait ? (width - 2 * edge) / 3 : 204
  const base = split ? 690 : portrait ? 1489 : 275
  text.facts.forEach(({ label, value }, i) => {
    const x = (portrait || split ? edge : width - edge - 535) + i * colWidth
    line(
      ctx,
      label,
      x,
      base - (portrait ? 25 : 12),
      portrait ? 32 : 24,
      460,
      secondary,
      colWidth - 12,
    )
    line(
      ctx,
      value,
      x,
      base + (split ? 52 : portrait ? 42 : 41),
      portrait ? 52 : split ? 45 : 38,
      535,
      primary,
      colWidth - 12,
    )
  })
  if (paper) paperGrain(ctx)
  return ctx.canvas
}
