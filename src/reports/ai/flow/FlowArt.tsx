import { PauseIcon, PlayIcon } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ReportMotion } from '../../../motion.ts'
import type { FlowChart } from './chart.ts'
import { paintOrbit } from './orbit.ts'
import { paintBars, paintLights, paintRiver } from './paint.ts'
import { makeRibbons } from './ribbons.ts'

export function FlowMotion({
  motion,
  chart,
  focus,
  position = 0,
  dark,
  orbit = false,
}: {
  motion: ReportMotion
  chart?: FlowChart
  focus?: number
  position?: number
  dark: boolean
  orbit?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const target = useRef({ focus, position })
  const elapsed = useRef(0)
  const progress = useRef(orbit ? 0 : 1)
  const paint = useMemo(() => chart && makeRibbons(chart), [chart])
  const { playing, toggle } = motion

  useLayoutEffect(() => {
    target.current = { focus, position }
  }, [focus, position])

  useLayoutEffect(() => {
    const layer = canvas.current
    const stage = layer?.parentElement
    const ctx = layer?.getContext('2d')
    if (!layer || !stage || !ctx) return
    const end = orbit ? 0 : 1
    if (!playing) {
      progress.current = end
      ctx.clearRect(0, 0, layer.width, layer.height)
      return
    }
    let frame = 0
    let previous = 0
    let visible = false
    let light: number | undefined
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = now - previous
      const switching = progress.current !== end
      if (!switching && dt < 1000 / 30 - 1) return
      previous = now
      const seconds = Math.min(dt, 64) / 1000
      elapsed.current += seconds
      const { focus: aim, position: day } = target.current
      light = aim === undefined || light === undefined ? aim : light + (aim - light) * 0.34
      if (!paint) {
        paintLights(ctx, elapsed.current)
        return
      }
      if (switching) {
        const delta = seconds / 0.76
        progress.current = orbit
          ? Math.max(0, progress.current - delta)
          : Math.min(1, progress.current + delta)
        const remaining = Math.abs(end - progress.current)
        if (remaining === 0) stage.style.removeProperty('--settle')
        else stage.style.setProperty('--settle', String(Math.max(0, 1 - remaining * 3)))
      }
      const u = progress.current
      paint(ctx, elapsed.current, u * u * (3 - 2 * u), dark, day, light)
    }
    if (progress.current !== end) stage.style.setProperty('--settle', '0')
    const update = () => {
      cancelAnimationFrame(frame)
      if (visible && !document.hidden) {
        previous = performance.now()
        frame = requestAnimationFrame(draw)
      } else if (progress.current !== end) {
        // Leaving mid-morph must not leave the readable, static plot invisible.
        progress.current = end
        stage.style.removeProperty('--settle')
        ctx.clearRect(0, 0, layer.width, layer.height)
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    const size = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width) return
      const width = Math.round(Math.min(1560, Math.max(720, entry.contentRect.width * 2)))
      if (layer.width !== width) {
        layer.width = width
        if (chart) layer.height = width
      }
    })
    size.observe(layer)
    observer.observe(layer)
    document.addEventListener('visibilitychange', update)
    return () => {
      cancelAnimationFrame(frame)
      stage.style.removeProperty('--settle')
      document.removeEventListener('visibilitychange', update)
      observer.disconnect()
      size.disconnect()
    }
  }, [chart, playing, dark, orbit, paint])
  const label = playing ? '暂停年报动效' : '播放年报动效'
  const Icon = playing ? PauseIcon : PlayIcon
  return (
    <>
      <canvas
        aria-hidden
        ref={canvas}
        width="1000"
        height={chart ? 1000 : 470}
        className="flow-lights"
      />
      {playing !== undefined && (
        <button
          type="button"
          className="icon-btn flow-motion"
          aria-label={label}
          title={label}
          onClick={toggle}
        >
          <Icon weight="fill" aria-hidden size={15} />
        </button>
      )}
    </>
  )
}

export function Artwork({
  chart,
  orbit,
  dark,
}: {
  chart: FlowChart
  orbit: boolean
  dark: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!surface || !ctx) return
    ctx.clearRect(0, 0, surface.width, surface.height)
    if (orbit) paintOrbit(ctx, chart, dark)
    else paintRiver(ctx, surface.width, surface.height, chart, true)
  }, [chart, dark, orbit])
  return (
    <canvas
      aria-hidden
      ref={canvas}
      className="flow-river"
      width={orbit ? 1500 : 1620}
      height={orbit ? 1500 : 940}
    />
  )
}

export function Bars({
  chart,
  index,
  month,
  dark,
}: {
  chart: FlowChart
  index: number
  month: boolean
  dark: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!surface || !ctx) return
    ctx.clearRect(0, 0, surface.width, surface.height)
    paintBars(
      ctx,
      surface.width,
      surface.height,
      chart,
      index,
      month,
      dark ? '#91b4ff' : '#4168d5',
      dark ? '#ff9676' : '#bf492d',
    )
  }, [chart, index, month, dark])
  return (
    <div aria-hidden="true">
      <canvas ref={canvas} className="flow-bars" width="2920" height="216" />
    </div>
  )
}
