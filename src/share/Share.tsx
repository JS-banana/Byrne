import { ArrowsOutSimpleIcon } from '@phosphor-icons/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { brandName } from '../brand.ts'
import { createChart, isSparse } from '../reports/ai/flow/chart.ts'
import { Sheet } from '../ui.tsx'
import {
  clipSignature,
  type Edition,
  type Focus,
  type Format,
  type PosterOptions,
  posterText,
  type ShareInput,
  sizes,
  supportsOrbit,
} from './model.ts'
import { dailyArtwork, loadAssets, renderPoster } from './paint.ts'

type Drawing = {
  text: ReturnType<typeof posterText>
  format: Format
  edition: Edition
  filename: string
  daily: boolean
  draw?: ReturnType<typeof dailyArtwork>
}

type Preview = { file: File; url: string }
type Output = { job: Drawing; attempt: number } & (Preview | { failed: true })

const previewEditions = ['paper', 'spectrum'] as const
const orbitPreviews = ['orbit', 'spectrum'] as const
const styles: [Edition, string][] = [
  ['spectrum', '光谱'],
  ['paper', '纸本'],
]
const orbitStyles: [Edition, string][] = [['orbit', '年轮'], ...styles]

export function PosterPair({
  report,
  sample,
  through,
  from,
  partial,
  uncertain,
  onOpen,
}: ShareInput & { onOpen: () => void }) {
  const pair = useRef<HTMLButtonElement>(null)
  const editions = supportsOrbit(report) ? orbitPreviews : previewEditions
  useEffect(() => {
    const button = pair.current
    if (!button) return
    let disposed = false
    async function draw(target: HTMLButtonElement) {
      const assets = await loadAssets()
      if (disposed) return
      const daily = !report.aggregates
      const chart = daily ? createChart(report, through, { from }) : undefined
      const text = posterText(
        { report, sample, through, from, partial, uncertain },
        { format: 'portrait', focus: 'total', signature: '', daily },
      )
      const thumbnails = target.querySelectorAll('canvas')
      // Spread the two print runs over separate frames. Keep only the small
      // previews, never an export Blob or a cached full-size river.
      for (const [index, edition] of editions.entries()) {
        await new Promise<number>((resolve) => requestAnimationFrame(resolve))
        if (disposed) return
        const canvas = thumbnails[index]
        const context = canvas.getContext('2d')
        if (!context) throw new Error('无法绘制海报缩略图。')
        const art = chart && dailyArtwork(chart, report, edition)
        const poster = renderPoster(text, 'portrait', assets, art, edition)
        context.drawImage(poster, 0, 0, canvas.width, canvas.height)
        poster.width = 0
      }
      target.dataset.ready = 'true'
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        // The separate share action is still available if drawing fails.
        draw(button).catch(() => {
          if (!disposed) button.hidden = true
        })
      },
      { rootMargin: '480px 0px' },
    )
    observer.observe(button)
    return () => {
      disposed = true
      observer.disconnect()
      button.hidden = false
      delete button.dataset.ready
    }
  }, [report, sample, through, from, partial, uncertain, editions])
  return (
    <button
      ref={pair}
      className="poster-pair"
      type="button"
      onClick={onOpen}
      aria-label="预览两款年报海报"
    >
      {editions.map((edition) => (
        <canvas key={edition} data-edition={edition} width={480} height={640} />
      ))}
    </button>
  )
}

function encode(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('图片生成失败'))
    }, 'image/png')
  })
}

function usePreview(job: Drawing) {
  const assets = useRef<ReturnType<typeof loadAssets> | undefined>(undefined)
  const [output, setOutput] = useState<Output>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let disposed = false
    const timer = window.setTimeout(async () => {
      try {
        assets.current ??= loadAssets()
        const ready = await assets.current
        if (disposed) return
        const canvas = renderPoster(job.text, job.format, ready, job.draw, job.edition)
        const blob = await encode(canvas)
        if (disposed) return
        const file = new File([blob], job.filename, { type: 'image/png' })
        setOutput({ job, attempt, file, url: URL.createObjectURL(file) })
      } catch {
        if (disposed) return
        assets.current = undefined
        setOutput({ job, attempt, failed: true })
      }
    }, 85)
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [job, attempt])

  useEffect(
    () => () => {
      if (output && 'url' in output) URL.revokeObjectURL(output.url)
    },
    [output],
  )

  const current = output?.job === job && output.attempt === attempt ? output : undefined
  // Keep the frame steady while typing. Never retain an image across a
  // privacy switch, and only the exact current drawing can be exported.
  const last =
    output && 'file' in output && output.job.daily === job.daily && output.job.format === job.format
      ? output
      : undefined
  const ready = current && 'file' in current ? current : undefined
  const failed = !!current && 'failed' in current
  return {
    ready,
    preview: failed ? undefined : last,
    failed,
    retry: () => setAttempt((i) => i + 1),
  }
}

function Actions({ ready, dimensions }: { ready?: Preview; dimensions: string }) {
  const [notice, setNotice] = useState<{ file: File; message: string }>()
  const [busy, setBusy] = useState<'copy' | 'share'>()
  const native =
    typeof navigator.share === 'function' &&
    (!ready || navigator.canShare?.({ files: [ready.file] }))
  const clipboard = !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined'
  async function act(action: 'copy' | 'share' | 'download') {
    if (!ready || busy) return
    const { url, file } = ready
    const show = (message: string) => setNotice({ message, file })
    if (action === 'download') {
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      show('如未开始下载，可长按或右键保存预览图。')
      return
    }
    setBusy(action)
    setNotice(undefined)
    try {
      if (action === 'copy') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
        show('已复制图片')
      } else await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        show(action === 'copy' ? '无法复制，请下载图片。' : '系统分享不可用，请先下载图片。')
      }
    } finally {
      setBusy(undefined)
    }
  }
  return (
    <div className="poster-download" aria-busy={!!busy}>
      <button
        type="button"
        className="solid"
        disabled={!ready || !!busy}
        onClick={() => act('download')}
      >
        下载 PNG <small>{dimensions}</small>
      </button>
      <div className="poster-actions">
        {native && (
          <button type="button" onClick={() => act('share')} disabled={!ready || !!busy}>
            系统分享
          </button>
        )}
        {clipboard && (
          <button type="button" onClick={() => act('copy')} disabled={!ready || !!busy}>
            复制图片
          </button>
        )}
      </div>
      <p className="poster-status" role="status">
        {busy
          ? busy === 'copy'
            ? '正在复制图片…'
            : '正在打开系统分享…'
          : ready && notice?.file === ready.file
            ? notice.message
            : ''}
      </p>
    </div>
  )
}

function Choose<T extends string>({
  name,
  value,
  choices,
  onChange,
}: {
  name: string
  value: T
  choices: [T, string][]
  onChange: (value: T) => void
}) {
  return (
    <div className="poster-control">
      <span>{name}</span>
      <fieldset className="segments" aria-label={name}>
        {choices.map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={value === key}
            onClick={() => onChange(key)}
          >
            {label}
          </button>
        ))}
      </fieldset>
    </div>
  )
}

type Settings = PosterOptions & { edition: Edition }

export function Share({
  open,
  onClose,
  ...input
}: ShareInput & { open: boolean; onClose: () => void }) {
  // Keep choices in this report only. Unmount the renderer on close so the
  // full-size canvas and the downloadable Blob can be released immediately.
  const [settings, setSettings] = useState<Settings>()
  if (!open) return null
  return (
    <ShareSheet
      {...input}
      initial={settings}
      dismiss={(next) => {
        setSettings(next)
        onClose()
      }}
    />
  )
}

function ShareSheet({
  report,
  sample,
  through,
  from,
  partial,
  uncertain,
  initial,
  dismiss,
}: ShareInput & { initial?: Settings; dismiss: (settings: Settings) => void }) {
  const [expanded, setExpanded] = useState(false)
  const zoom = useRef<HTMLButtonElement>(null)
  function backToSettings() {
    setExpanded(false)
    requestAnimationFrame(() => zoom.current?.focus())
  }
  const [format, setFormat] = useState<Format>(initial?.format ?? 'portrait')
  const [focus, setFocus] = useState<Focus>(initial?.focus ?? 'total')
  const choices = supportsOrbit(report) ? orbitStyles : styles
  const [edition, setEdition] = useState<Edition>(initial?.edition ?? choices[0][0])
  const [signature, setSignature] = useState(initial?.signature ?? '')
  const [draft, setDraft] = useState<string>()
  const composing = useRef(false)
  const [daily, setDaily] = useState(initial?.daily ?? !report.aggregates)
  const field = useId()
  const draw = useMemo(
    () =>
      daily ? dailyArtwork(createChart(report, through, { from }), report, edition) : undefined,
    [daily, report, through, from, edition],
  )
  const job = useMemo(
    () => ({
      text: posterText(
        { report, sample, through, from, partial, uncertain },
        { format, focus, signature, daily },
      ),
      filename: `${brandName}-${report.year}-${format}-${edition}${sample ? '-sample' : ''}.png`,
      format,
      edition,
      daily,
      draw,
    }),
    [
      format,
      focus,
      signature,
      report,
      sample,
      partial,
      through,
      from,
      uncertain,
      daily,
      draw,
      edition,
    ],
  )
  const { ready, preview, failed, retry } = usePreview(job)
  const { width, height } = sizes[format]
  const dimensions = `${width.toLocaleString('en-US')} × ${height.toLocaleString('en-US')}`
  const upToDate = ready && draft === undefined
  const detail = isSparse(report) ? '日期和用量构成' : '日期和每日走势'
  return (
    <Sheet
      title={expanded ? '海报预览' : sample ? '示例海报' : '分享海报'}
      wide
      back={expanded ? backToSettings : undefined}
      backLabel="返回设置，缩小预览"
      closeLabel="关闭分享"
      onClose={() => dismiss({ format, focus, edition, signature, daily })}
    >
      <div className="poster-grid" data-expanded={expanded} tabIndex={expanded ? 0 : undefined}>
        <div className="poster-scroll">
          <div className="poster-preview" aria-busy={!upToDate && !failed}>
            <div className="poster-frame" data-format={format}>
              {preview ? (
                // biome-ignore lint/performance/noImgElement: Local Blob used for long-press saving, including in file:// reports.
                <img
                  src={preview.url}
                  width={width}
                  height={height}
                  alt={upToDate ? job.text.description : '正在更新预览'}
                />
              ) : failed ? (
                <div role="alert">
                  预览生成失败
                  <button className="secondary" type="button" onClick={retry}>
                    重新生成
                  </button>
                </div>
              ) : (
                <span role="status">正在生成预览…</span>
              )}
            </div>
            <button
              ref={zoom}
              className="poster-zoom"
              type="button"
              disabled={!upToDate}
              aria-label="放大预览"
              aria-expanded={expanded}
              onClick={() => setExpanded(true)}
            >
              <ArrowsOutSimpleIcon aria-hidden size={19} />
            </button>
          </div>
          <div className="poster-settings" hidden={expanded}>
            <div className="poster-fields">
              <Choose<Edition>
                name="风格"
                choices={choices}
                value={edition}
                onChange={setEdition}
              />
              <Choose<Format>
                name="画幅"
                choices={[
                  ['portrait', '竖版'],
                  ['landscape', '横版'],
                ]}
                value={format}
                onChange={setFormat}
              />
              {!report.aggregates && report.days.length > 1 && (
                <Choose<Focus>
                  name="主指标"
                  choices={[
                    ['total', '总用量'],
                    ['concentration', '高峰占比'],
                  ]}
                  value={focus}
                  onChange={setFocus}
                />
              )}
              <div className="poster-control">
                <label htmlFor={field}>署名</label>
                <input
                  type="text"
                  id={field}
                  placeholder="选填，最多 12 个字"
                  autoComplete="off"
                  spellCheck={false}
                  value={draft ?? signature}
                  onCompositionStart={() => {
                    composing.current = true
                    setDraft(signature)
                  }}
                  onCompositionEnd={(event) => {
                    composing.current = false
                    setDraft(undefined)
                    setSignature(clipSignature(event.currentTarget.value))
                  }}
                  onChange={(event) => {
                    if (composing.current) setDraft(event.target.value)
                    else setSignature(clipSignature(event.target.value))
                  }}
                />
              </div>
              {!report.aggregates && (
                <label className="poster-toggle">
                  <input
                    type="checkbox"
                    checked={daily}
                    onChange={(e) => setDaily(e.target.checked)}
                  />
                  {isSparse(report) ? '显示使用日期和用量构成' : '显示每日用量图'}
                </label>
              )}
            </div>
            <p className="poster-note">
              {report.aggregates
                ? '含跨日汇总，仅展示汇总数字。'
                : daily
                  ? `取消勾选即可隐藏${detail}。`
                  : `已隐藏${detail}。`}
              <br />
              海报不含费用、常用语、工具名和模型名。
            </p>
          </div>
        </div>
        <Actions ready={upToDate ? ready : undefined} dimensions={dimensions} />
      </div>
    </Sheet>
  )
}
