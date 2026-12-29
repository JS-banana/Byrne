import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { iconSrc } from './brand.ts'
import { examplePrompts } from './example.ts'
import { SummaryError, takeLocalReport } from './session/summary.ts'
import './style.css'

const node = document.getElementById('root')
if (!node) throw new Error('没有找到报告容器。')
const root = createRoot(node)
const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
if (favicon) favicon.href = iconSrc
const demoWords = () => (typeof Intl.Segmenter === 'function' ? examplePrompts() : undefined)

function finish(message: string) {
  root.render(
    <main className="notice">
      <h1>{message}</h1>
      <p>请从生成报告的工具重新打开。</p>
      <button
        type="button"
        className="secondary"
        onClick={() => root.render(<App exampleWords={demoWords()} />)}
      >
        查看公开示例
      </button>
    </main>,
  )
}
try {
  const local = takeLocalReport()
  root.render(
    <App
      local={local}
      exampleWords={local && !local.demo ? undefined : demoWords()}
      onExit={() => finish('已关闭本机报告')}
    />,
  )
} catch (error) {
  finish(error instanceof SummaryError ? error.message : '无法读取本机年报。')
}
