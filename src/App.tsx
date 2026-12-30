import { ArrowUpIcon, ExportIcon, ImagesIcon, MoonIcon, SunIcon } from '@phosphor-icons/react'
import { useLayoutEffect, useMemo, useState } from 'react'
import { brandName, iconSrc, wordmarkSrc } from './brand.ts'
import type { PromptStats } from './data/prompts.ts'
import { exampleUsage } from './example.ts'
import { useReportMotion } from './motion.ts'
import { reportFor } from './report.ts'
import { AiReport } from './reports/ai/AiReport.tsx'
import { isSparse } from './reports/ai/flow/chart.ts'
import { Guide } from './session/Guide.tsx'
import type { LocalReport } from './session/summary.ts'
import { PosterPair, Share } from './share/Share.tsx'
import { focusSection } from './ui.tsx'

type AppProps = {
  local?: LocalReport
  digest?: string
  exampleWords?: PromptStats
  onExit?: () => void
}
type Dialog = 'start' | 'help' | 'share' | 'exit'

function ShareButton({
  sample,
  inHeader = false,
  onClick,
}: {
  sample: boolean
  inHeader?: boolean
  onClick: () => void
}) {
  const label = sample ? '示例海报' : '分享海报'
  const Icon = sample ? ImagesIcon : ExportIcon
  const style = sample ? (inHeader ? 'ghost' : 'secondary') : 'solid'
  return (
    <button
      data-action={inHeader ? 'share' : undefined}
      className={style}
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon aria-hidden size={18} />
      <span>{label}</span>
    </button>
  )
}

export default function App({ local, digest, exampleWords, onExit }: AppProps) {
  const motion = useReportMotion()
  const [dark, setDark] = useState(false)
  useLayoutEffect(() => {
    if (!dark) return
    // Restore the entry's light defaults when leaving a local report.
    const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
    if (!color || !scheme) return
    const initial = color.content
    color.content = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()
    scheme.content = 'dark'
    return () => {
      color.content = initial
      scheme.content = 'light'
    }
  }, [dark])
  const [dialog, setDialog] = useState<Dialog>()
  const sample = local?.demo ?? true
  const usage = local?.usage ?? exampleUsage
  const year = local?.year ?? 2026
  const report = useMemo(() => reportFor(usage, year), [usage, year])
  const through = local?.through === `${year}-12-31` ? undefined : local?.through
  const shareInput = {
    report,
    sample,
    from: local?.from,
    through,
    partial: local?.partial,
    uncertain: local?.uncertain,
  }
  const close = () => setDialog(undefined)
  const openShare = () => setDialog('share')
  const start = () => setDialog('start')
  const help = () => setDialog('help')
  return (
    <div
      className="edition"
      data-motion={motion.playing ? 'on' : 'off'}
      data-theme={dark ? 'dark' : 'light'}
    >
      <header className="mast" id="top" tabIndex={-1}>
        <div className="brand">
          {/* biome-ignore lint/performance/noImgElement: Same responsive asset in the static site and offline build. */}
          <img alt="" src={iconSrc} width={40} height={40} />
          {/* biome-ignore lint/performance/noImgElement: The Vite entry cannot use the Next image component. */}
          <img alt={brandName} src={wordmarkSrc} width={75} height={27} />
        </div>
        <div className="mast-actions">
          <button
            className="icon-btn theme-toggle"
            type="button"
            title={dark ? '切换到浅色' : '切换到深色'}
            aria-label={dark ? '切换到浅色' : '切换到深色'}
            onClick={() => setDark(!dark)}
          >
            {dark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
          </button>
          {sample ? (
            <>
              <ShareButton inHeader sample onClick={openShare} />
              <button type="button" className="solid" aria-haspopup="dialog" onClick={start}>
                生成我的年报
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="ghost"
                aria-haspopup="dialog"
                onClick={() => setDialog('exit')}
              >
                结束查看
              </button>
              <ShareButton inHeader sample={false} onClick={openShare} />
            </>
          )}
        </div>
      </header>
      <main data-report="ai">
        <AiReport
          motion={motion}
          dark={dark}
          report={report}
          sample={sample}
          partial={local?.partial ?? false}
          uncertain={local?.uncertain}
          from={local?.from}
          through={through}
          source={usage.source}
          words={sample ? exampleWords : local?.words}
          onHelp={help}
        />
        <section id="closing" className="report-block closing" aria-labelledby="closing-title">
          <div>
            <h2 className="section-title" id="closing-title">
              {sample ? '你的这一年呢？' : `把 ${year} 年存成海报`}
            </h2>
            <p className="section-intro">
              {sample ? '在本机统计 AI 用量，无需上传使用记录。' : '分享时可隐藏日期和每日用量。'}
            </p>
            <div className="actions">
              {sample && (
                <button type="button" className="solid" aria-haspopup="dialog" onClick={start}>
                  生成我的年报
                </button>
              )}
              <ShareButton sample={sample} onClick={openShare} />
            </div>
          </div>
          <PosterPair {...shareInput} onOpen={openShare} />
        </section>
      </main>
      <footer className="page-end">
        <div className="actions">
          <button type="button" className="ghost" aria-haspopup="dialog" onClick={help}>
            统计与隐私
          </button>
          {digest && (
            <a className="ghost" href="/yearbook.html" download={`${brandName}.html`}>
              下载离线版
            </a>
          )}
        </div>
        <button type="button" className="ghost" onClick={() => focusSection('top')}>
          回到顶部 <ArrowUpIcon size={15} aria-hidden />
        </button>
      </footer>
      <Share {...shareInput} open={dialog === 'share'} onClose={close} />
      {dialog && dialog !== 'share' && (
        <Guide
          sparse={isSparse(report)}
          digest={digest}
          kind={dialog}
          local={local}
          onClose={close}
          onExit={onExit}
        />
      )}
    </div>
  )
}
