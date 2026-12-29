import { iconSrc, wordmarkRatio, wordmarkSrc } from '../brand.ts'
import type { Report } from '../report.ts'
import {
  axisDates,
  type FlowChart,
  flowGradient,
  isSparse,
  paintBars,
  paintRiver,
  shortDate,
} from '../reports/ai/flow/chart.ts'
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

// Cache only for the lifetime of this chart in the open share sheet. Neither
// the signature nor the selected headline changes the expensive river surface.
export function dailyArtwork(chart: FlowChart, report: Report, paper: boolean) {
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

function paintHeadline(ctx: Context, text: PosterText, portrait: boolean, paper: boolean) {
  const left = ctx.canvas.width * 0.055
  const baseline = portrait ? 460 : 325
  const limit = portrait ? ctx.canvas.width - left : ctx.canvas.width - left - 590
  const size = portrait ? 241 : 166
  const primary = paper ? cobalt : ink
  const secondary = paper ? graphite : muted
  line(
    ctx,
    text.title,
    left,
    portrait ? 254 : 175,
    portrait ? 35 : 27,
    470,
    secondary,
    ctx.canvas.width * 0.43,
  )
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
  const primary = paper ? navy : ink
  const secondary = paper ? graphite : muted
  ctx.fillStyle = paper ? '#f6f5ef' : '#07080b'
  ctx.fillRect(0, 0, width, height)
  const size = portrait ? 98 : 80
  const cy = portrait ? 99 : 72
  const wordWidth = size * 0.62 * wordmarkRatio
  ctx.drawImage(assets.icon, edge, cy - size * 0.5, size, size)
  ctx.drawImage(
    paper ? assets.darkMark : assets.wordmark,
    edge + size * 1.09,
    cy - size * 0.275,
    wordWidth,
    size * 0.62,
  )
  line(
    ctx,
    text.byline,
    width - edge,
    portrait ? 116 : 83,
    portrait ? 39 : 31,
    500,
    primary,
    width - 2 * edge - wordWidth - size * 1.5,
    'right',
  )

  if (paper) {
    ctx.fillStyle = '#172c763f'
    ctx.fillRect(edge, portrait ? 181 : 130, width - 2 * edge, 2)
    ctx.fillRect(edge, portrait ? 1396 : 780, width - 2 * edge, 2)
  }
  paintHeadline(ctx, text, portrait, paper)
  if (artwork) artwork(ctx, portrait)
  else paintSummary(ctx, portrait, paper)

  const colWidth = portrait ? (width - 2 * edge) / 3 : 204
  const base = portrait ? 1489 : 275
  text.facts.forEach(({ label, value }, i) => {
    const x = (portrait ? edge : width - edge - 535) + i * colWidth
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
      base + (portrait ? 42 : 41),
      portrait ? 52 : 38,
      535,
      primary,
      colWidth - 12,
    )
  })
  // Keep longer coverage notes above the chart, away from the three fact columns.
  const noteY = portrait ? 254 : 175
  line(
    ctx,
    text.note,
    width - edge,
    noteY,
    portrait ? 27 : 22,
    470,
    secondary,
    width * 0.44,
    'right',
  )
  if (paper) paperGrain(ctx)
  return ctx.canvas
}
