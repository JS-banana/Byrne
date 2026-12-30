import type { FlowChart } from './chart.ts'

type Stop = readonly [position: number, day: string, night: string]
const spectrum: readonly Stop[] = [
  [0, '#3440ce', '#808bff'],
  [0.1, '#184ade', '#558dff'],
  [0.185, '#007dc5', '#4addff'],
  [0.245, '#008989', '#43f2cc'],
  [0.335, '#0563dd', '#4f9bff'],
  [0.43, '#2b39dc', '#577aff'],
  [0.52, '#8043e8', '#bd92ff'],
  [0.62, '#4530d3', '#806aff'],
  [0.7, '#8244df', '#a080ff'],
  [0.755, '#d32c85', '#f970af'],
  [0.815, '#e54f2a', '#ff8056'],
  [0.86, '#cf6011', '#ffb657'],
  [0.915, '#ce367c', '#ff628b'],
  [1, '#3440ce', '#808bff'],
]

function mix(a: string, b: string, t: number) {
  let color = '#'
  for (const index of [1, 3, 5]) {
    const start = Number.parseInt(a.slice(index, index + 2), 16)
    const end = Number.parseInt(b.slice(index, index + 2), 16)
    color += Math.round(start + (end - start) * t)
      .toString(16)
      .padStart(2, '0')
  }
  return color
}

function edge(at: number, position: number): Stop {
  const i = spectrum.findIndex(([p]) => p >= at)
  if (i <= 0) return [position, spectrum[0][1], spectrum[0][2]]
  const a = spectrum[i - 1]
  const b = spectrum[i]
  const t = (at - a[0]) / (b[0] - a[0])
  return [position, mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

// Crop a calendar-year palette at both ends before projecting onto a line,
// a partial sweep or a full circle. Prints with no day data use a fixed palette.
export function calendarSpectrum(chart?: FlowChart): readonly Stop[] {
  if (!chart?.calendar.length) return spectrum
  const first = chart.calendar[0].date
  const year = Number(first.slice(0, 4))
  const start = Date.UTC(year, 0, 1)
  const duration = Date.UTC(year + 1, 0, 1) - start
  const elapsed = Date.parse(first) - start
  const from = elapsed / duration
  const to = (elapsed + chart.calendar.length * 86400000) / duration
  if (from === 0 && to === 1) return spectrum
  const stops = [edge(from, 0)]
  for (const [t, day, night] of spectrum) {
    if (t > from && t < to) stops.push([(t - from) / (to - from), day, night])
  }
  stops.push(edge(to, 1))
  return stops
}

export function tintGradient(
  gradient: CanvasGradient,
  stops: readonly Stop[],
  dark: boolean,
  span = 1,
) {
  for (const [t, day, night] of stops) gradient.addColorStop(t * span, dark ? night : day)
  return gradient
}
