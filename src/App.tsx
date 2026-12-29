import { ArrowUpIcon, ExportIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { brandName, iconSrc, wordmarkSrc } from './brand.ts'
import type { PromptStats } from './data/prompts.ts'
import { exampleUsage } from './example.ts'
import { reportFor } from './report.ts'
import { AiReport } from './reports/ai/AiReport.tsx'
import { isSparse } from './reports/ai/flow/chart.ts'
import { Guide } from './session/Guide.tsx'
import type { LocalReport } from './session/summary.ts'
import { Share } from './share/Share.tsx'
import { focusSection } from './ui.tsx'

type AppProps = {
  local?: LocalReport
  digest?: string
  exampleWords?: PromptStats
  onExit?: () => void
}
type Dialog = 'start' | 'help' | 'share' | 'exit'

function ShareButton({ onClick }: { onClick: () => void }) {
  return (
    <button data-action="share" className="solid" type="button" onClick={onClick}>
      <ExportIcon aria-hidden size={18} />
      分享
    </button>
  )
}

export default function App({ local, digest, exampleWords, onExit }: AppProps) {
  const [dialog, setDialog] = useState<Dialog>()
  const sample = local?.demo ?? true
  const usage = local?.usage ?? exampleUsage
  const year = local?.year ?? 2026
  const report = useMemo(() => reportFor(usage, year), [usage, year])
  const through = local?.through === `${year}-12-31` ? undefined : local?.through
  const close = () => setDialog(undefined)
  const openShare = () => setDialog('share')
  const start = () => setDialog('start')
  const help = () => setDialog('help')
  return (
    <>
      <header className="mast" id="top" tabIndex={-1}>
        <div className="brand">
          {/* biome-ignore lint/performance/noImgElement: Same responsive asset in the static site and offline build. */}
          <img alt="" src={iconSrc} width={48} height={48} />
          {/* biome-ignore lint/performance/noImgElement: The Vite entry cannot use the Next image component. */}
          <img alt={brandName} src={wordmarkSrc} width={85} height={31} />
        </div>
        <div className="mast-actions">
          {sample ? (
            <button type="button" className="ghost" onClick={start}>
              生成我的年报
            </button>
          ) : (
            <button type="button" className="ghost" onClick={() => setDialog('exit')}>
              结束查看
            </button>
          )}
          <ShareButton onClick={openShare} />
        </div>
      </header>
      <main data-report="ai">
        <AiReport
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
              {sample ? '看看你自己的这一年' : `留一张 ${year} 年的用量图`}
            </h2>
            <p className="section-intro">
              {sample
                ? '让本机 Agent 汇总用量并打开年报。'
                : '可以隐藏每天的用量，只保留汇总数字。'}
            </p>
          </div>
          <div className="actions">
            {sample && (
              <button type="button" className="solid" onClick={start}>
                生成我的年报
              </button>
            )}
            <button type="button" className={sample ? 'secondary' : 'solid'} onClick={openShare}>
              {sample ? '下载示例海报' : '制作分享图'}
            </button>
          </div>
        </section>
      </main>
      <footer className="page-end">
        <div className="actions">
          <button type="button" className="ghost" onClick={help}>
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
      {dialog === 'share' ? (
        <Share
          report={report}
          from={local?.from}
          uncertain={local?.uncertain}
          through={through}
          partial={local?.partial}
          sample={sample}
          onClose={close}
        />
      ) : (
        dialog && (
          <Guide
            sparse={isSparse(report)}
            digest={digest}
            kind={dialog}
            local={local}
            onClose={close}
            onExit={onExit}
          />
        )
      )}
    </>
  )
}
