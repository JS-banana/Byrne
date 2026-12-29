import { ArrowsInSimpleIcon, ArrowsOutSimpleIcon } from '@phosphor-icons/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { brandName } from '../brand.ts'
import { createChart, isSparse } from '../reports/ai/flow/chart.ts'
import { Sheet } from '../ui.tsx'
import {
  clipSignature,
  type Edition,
  type Focus,
  type Format,
  posterText,
  type ShareInput,
  sizes,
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
  const [busy, setBusy] = useState(false)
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
    setBusy(true)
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
      setBusy(false)
    }
  }
  return (
    <div className="poster-download">
      <button
        type="button"
        className="solid"
        disabled={!ready || busy}
        onClick={() => act('download')}
      >
        下载 PNG <small>{dimensions}</small>
      </button>
      <div className="poster-actions">
        {native && (
          <button type="button" onClick={() => act('share')} disabled={!ready || busy}>
            系统分享
          </button>
        )}
        {clipboard && (
          <button type="button" onClick={() => act('copy')} disabled={!ready || busy}>
            复制图片
          </button>
        )}
      </div>
      <p className="poster-status" role="status">
        {ready && notice?.file === ready.file ? notice.message : ''}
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

export function Share({
  report,
  sample,
  through,
  from,
  partial,
  uncertain,
  onClose,
}: ShareInput & { onClose: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [format, setFormat] = useState<Format>('portrait')
  const [focus, setFocus] = useState<Focus>('total')
  const [edition, setEdition] = useState<Edition>('spectrum')
  const [signature, setSignature] = useState('')
  const [draft, setDraft] = useState<string>()
  const composing = useRef(false)
  const [daily, setDaily] = useState(!report.aggregates)
  const field = useId()
  const draw = useMemo(
    () =>
      daily
        ? dailyArtwork(createChart(report, through, { from }), report, edition === 'paper')
        : undefined,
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
  return (
    <Sheet
      title={expanded ? '海报预览' : '分享年报'}
      wide
      onClose={expanded ? () => setExpanded(false) : onClose}
    >
      <div className="poster-grid" data-expanded={expanded}>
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
            className="poster-zoom"
            type="button"
            disabled={!upToDate}
            aria-label={expanded ? '缩小预览' : '放大预览'}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (
              <ArrowsInSimpleIcon aria-hidden size={19} />
            ) : (
              <ArrowsOutSimpleIcon aria-hidden size={19} />
            )}
          </button>
        </div>
        <div className="poster-settings" hidden={expanded}>
          <Choose<Edition>
            name="风格"
            choices={[
              ['spectrum', '光谱'],
              ['paper', '纸本'],
            ]}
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
              name="主数字"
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
              <input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} />
              {isSparse(report) ? '显示使用日期和用量构成' : '显示每日用量图'}
            </label>
          )}
          <p className="poster-note">
            {report.aggregates
              ? '来源包含汇总记录，分享图只显示汇总数字。'
              : daily
                ? '取消勾选可隐藏具体日期与使用节奏。'
                : '已使用固定图案，仅保留汇总数字。'}
            图片不含费用和用词。
          </p>
          <Actions ready={upToDate ? ready : undefined} dimensions={dimensions} />
        </div>
      </div>
    </Sheet>
  )
}
