import { CaretDownIcon, CheckIcon, CopyIcon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { Sheet } from '../ui.tsx'
import { agentPrompt, getLauncher } from './prompt.ts'
import type { LocalReport } from './summary.ts'

interface Props {
  kind: 'start' | 'help' | 'exit'
  sparse: boolean
  digest?: string
  local?: LocalReport
  onClose: () => void
  onExit?: () => void
}

function Start({ digest }: { digest?: string }) {
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [words, setWords] = useState(false)
  const [state, setState] = useState<'idle' | 'copying' | 'done' | 'manual'>('idle')
  const text = useRef<HTMLParagraphElement>(null)
  const preview = useRef<HTMLDetailsElement>(null)
  const launcher = getLauncher(location.origin, digest)
  const prompt = agentPrompt(year, words, launcher)
  async function copy() {
    setState('copying')
    try {
      await navigator.clipboard.writeText(prompt)
      setState('done')
    } catch {
      setState('manual')
      if (!text.current || !preview.current) return
      preview.current.open = true
      const range = document.createRange()
      range.selectNodeContents(text.current)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      text.current.scrollIntoView({ block: 'nearest' })
    }
  }
  return (
    <>
      <p>
        在保存使用记录的电脑上，把提示词发给 Codex 或 Claude Code
        等本机助手。统计完成后，浏览器会自动打开年报。
      </p>
      <div className="start-options">
        <label className="year-choice">
          报告年份
          <select
            value={year}
            disabled={state === 'copying'}
            onChange={(e) => {
              setYear(Number(e.target.value))
              setState('idle')
            }}
          >
            {Array.from({ length: Math.max(1, currentYear - 2021) }, (_, i) => currentYear - i).map(
              (y) => (
                <option key={y}>{y}</option>
              ),
            )}
          </select>
        </label>
        <label className="consent">
          <input
            type="checkbox"
            checked={words}
            disabled={state === 'copying'}
            onChange={(e) => {
              setWords(e.target.checked)
              setState('idle')
            }}
          />
          额外分析本机输入用词
        </label>
        {words && (
          <p className="fine">
            将读取 Claude Code 和 Codex CLI
            的输入历史。结果可能包含姓名或项目名，仅在本人设备上查看。
          </p>
        )}
      </div>
      <p className="fine">
        {launcher
          ? '助手会下载并校验本站的年报程序，用 Tokscale 在本机统计。缺少工具时会先征求你的同意。'
          : '开发与离线模式需要本项目源码、已安装的项目依赖及 Tokscale。可从正式站复制免源码提示词。'}
      </p>
      <button
        className="solid copy-prompt"
        type="button"
        onClick={copy}
        disabled={state === 'copying'}
        aria-busy={state === 'copying'}
      >
        {state === 'done' ? (
          <CheckIcon aria-hidden size={18} />
        ) : (
          <CopyIcon aria-hidden size={18} />
        )}
        {state === 'done' ? '已复制提示词' : state === 'copying' ? '正在复制…' : '复制提示词'}
      </button>
      <p className="fine copy-status" role="status">
        {state === 'done'
          ? '已复制。粘贴给本机助手即可。临时页面刷新后需重新生成。'
          : state === 'manual'
            ? '自动复制不可用，已选中下方文字，请手动复制。'
            : '复制不会启动统计，也不会上传使用记录。'}
      </p>
      <details ref={preview}>
        <summary>
          查看完整提示词 <CaretDownIcon aria-hidden size={16} />
        </summary>
        {launcher && (
          <p className="fine">
            需要 Node.js 22.18+ 和 Tokscale。仅在能打开浏览器的本机环境中运行。
          </p>
        )}
        <p className="prompt" ref={text} id="agent-prompt">
          {prompt}
        </p>
        {launcher && (
          <a download="byrne.mjs" href={launcher.url} className="guide-download">
            下载独立启动器
          </a>
        )}
      </details>
      <details>
        <summary>
          我在用 Neko <CaretDownIcon aria-hidden size={16} />
        </summary>
        <p>
          应用内的年报按钮还在计划中。现在可以用上方的提示词生成，统计范围可能与 Neko 略有不同。
        </p>
      </details>
    </>
  )
}
function Method({ local, sparse }: Pick<Props, 'local' | 'sparse'>) {
  const combined = local?.usage.rows.some((row) => row.aggregates)
  return (
    <>
      {local && !local.demo ? (
        <p>
          {local.usage.source}　{local.from} 至 {local.through}
          {local.timeZone ? ` · ${local.timeZone}` : ''}。
          {local.partial ? '记录覆盖可能不完整，只统计已取得的用量。' : ''}
        </p>
      ) : (
        <p>当前为虚构示例，没有读取这台设备的使用记录。</p>
      )}
      {sparse ? (
        <>
          <h3>彩线和用量构成</h3>
          <p>
            只有一两天记录，或记录分散在多个月且不超过 7 天时，彩线按各类 Token
            的占比分配。曲线起伏不代表日期或用量变化。
          </p>
          <p>点下方日期查看当天各工具、模型的用量和已知费用。</p>
        </>
      ) : (
        <>
          <h3>年轮与流线</h3>
          <p>
            年轮从正上方开始，顺时针读日期。外圈彩弧越长，当月用量越大。流线从左往右读，曲线显示平滑趋势。只有一个月有记录时，直接按天展示。
          </p>
          <p>
            点按或横拖选日期，上下滑动可继续阅读。用方向键选日，回车看明细，Esc
            重置日期。回放结束后恢复原日期。图表右上角可暂停整页动效。
          </p>
          <p>
            点概览图的月份可跳到每日用量。工具与模型区点月份可锁定对比，再点一次或按 Esc 取消。用
            Tab 进入月份组后，左右键移动，回车或空格确认。
          </p>
        </>
      )}
      <h3>天数和用量</h3>
      <p>
        按数据来源的日历日期计算。单日 Token
        总量大于零计一天，同一天可使用多个工具和模型。缺少记录的日期可能存在未统计的用量。
      </p>
      {!sparse && <p>概览中日柱的高度按用量的平方根缩放，明细按原值绘制。</p>}
      <h3>用量构成</h3>
      <p>
        每层的厚度和横条的长度都表示该类 Token
        占总用量的比例。点击色层或名称查看说明。费用按已知价格估算，实际支出以账单为准。
      </p>
      <h3>分享前</h3>
      <p>
        报告在本机呈现，图片不含费用和用词。
        {combined ? '含汇总记录时，图片只展示汇总数字。' : '关闭每日数据可隐藏具体日期与使用节奏。'}
        请勿转发临时地址。
      </p>
    </>
  )
}
export function Guide({ kind, onClose, onExit, local, digest, sparse }: Props) {
  return (
    <Sheet
      title={{ start: '生成我的年报', help: '统计与隐私', exit: '结束查看？' }[kind]}
      onClose={onClose}
    >
      <div className="guide">
        {kind === 'start' ? (
          <Start digest={digest} />
        ) : kind === 'help' ? (
          <Method local={local} sparse={sparse} />
        ) : (
          <>
            <p>当前报告会从页面移除。再次查看需要重新生成。</p>
            <div className="actions">
              <button type="button" className="secondary" onClick={onClose}>
                继续查看
              </button>
              <button type="button" className="solid" onClick={onExit}>
                结束查看
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
