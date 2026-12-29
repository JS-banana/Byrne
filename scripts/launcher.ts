import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { promisify } from 'node:util'
import type { PromptStats } from '../src/data/prompts.ts'
import { exampleUsage } from '../src/example.ts'
import { localTerms } from '../src/session/history.ts'
import { graphSummary, stdinSummary } from '../src/session/sources.ts'
import {
  maxSummaryBytes,
  parseSummary,
  SummaryError,
  type UsageSummary,
} from '../src/session/summary.ts'

type Options =
  | { mode: '--demo' | '--stdin' | '--help'; noOpen: boolean }
  | { mode: '--year'; year: number; words?: true; noOpen: boolean }

type Execute = (
  program: string,
  args: string[],
  options: { timeout: number; windowsHide: boolean; maxBuffer?: number },
) => { stdout: string } | Promise<{ stdout: string }>
type Open = (url: string) => void | Promise<void>
type ReadTemplate = () => string | Promise<string>

const run: Execute = promisify(execFile)
const help = `用法
  pnpm report --demo          预览虚构示例
  pnpm report --stdin         通过标准输入读取单年 ai-usage v1 摘要
  pnpm report --year YYYY     调用已安装的 Tokscale 在本机汇总
  仅 --year 可加 --words，另读标准目录下 Claude Code 和 Codex CLI 的输入历史，在本机统计重复词句
  加 --no-open 仅在本机终端显示一次有效的临时网址，请勿分享。`

export function parseArgs(argv: string[]): Options {
  const options = argv.filter((arg) => arg !== '--no-open' && arg !== '--words')
  const noOpen = argv.includes('--no-open')
  const words = argv.includes('--words')
  if (argv.length - options.length !== Number(noOpen) + Number(words)) throw new SummaryError(help)
  const [mode] = options
  if (
    !words &&
    options.length === 1 &&
    (mode === '--demo' || mode === '--stdin' || mode === '--help')
  ) {
    return { mode, noOpen }
  }
  if (options.length === 2 && options[0] === '--year' && /^[1-9]\d{3}$/.test(options[1])) {
    const year = Number(options[1])
    if (year > new Date().getFullYear()) throw new SummaryError('请选择当前或更早的年份。')
    return { mode: '--year', year, noOpen, ...(words ? { words: true } : {}) }
  }
  throw new SummaryError(help)
}

async function collect(options: Options, execute: Execute) {
  const { mode } = options
  if (mode === '--demo') {
    return parseSummary({
      schemaVersion: 1,
      kind: 'ai-usage',
      source: { name: 'neko', adapterVersion: 1 },
      period: { year: 2026, start: '2026-01-01', end: '2026-12-31', coverage: 'full' },
      daily: exampleUsage.rows,
    })
  }
  if (mode === '--stdin') {
    if (process.stdin.isTTY) throw new SummaryError('请从统计工具传入摘要，或用 --demo 查看示例。')
    const chunks = []
    let total = 0
    for await (const chunk of process.stdin) {
      total += chunk.length
      if (total > maxSummaryBytes) throw new SummaryError('本机摘要超过 32 MB。')
      chunks.push(chunk)
    }
    return stdinSummary(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  }
  if (options.mode !== '--year') throw new SummaryError(help)
  const { year } = options
  let result: { stdout: string }
  try {
    result = await execute(
      'tokscale',
      ['graph', '--offline', '--year', String(year), '--no-spinner'],
      {
        maxBuffer: maxSummaryBytes,
        timeout: 120_000,
        windowsHide: true,
      },
    )
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    if (code === 'ENOENT')
      throw new SummaryError(
        '没有找到 Tokscale。请安装支持 graph 的 Tokscale，确认命令可用后重试。',
      )
    if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
      throw new SummaryError('Tokscale 输出超过 32 MB。')
    throw new SummaryError('本机统计失败或已超时，请检查 Tokscale 版本和记录访问权限。')
  }
  return graphSummary(result.stdout, year)
}

const slot = /(<div hidden(?:="")? id="local-report">)<\/div>/

function checkTemplate(template: string) {
  if (!slot.test(template) || !template.includes("connect-src 'none'")) {
    throw new SummaryError('离线版需要更新，请先运行 pnpm build:offline。')
  }
}

export function fillPage(
  template: string,
  summary: UsageSummary,
  demo: boolean,
  words?: PromptStats,
) {
  checkTemplate(template)
  const bytes = Buffer.from(JSON.stringify({ summary, demo, words }))
  if (bytes.length > maxSummaryBytes) throw new SummaryError('本机摘要超过 32 MB。')
  return template.replace(slot, `$1${bytes.toString('base64')}</div>`)
}

async function openBrowser(url: string, platform: string, execute: Execute) {
  const [program, ...args] =
    platform === 'darwin'
      ? ['open', url]
      : platform === 'win32'
        ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
        : ['xdg-open', url]
  await execute(program, args, { timeout: 15_000, windowsHide: true })
}

// No report data in logs or URLs. The opaque path can be consumed exactly once.
export function servePage(page: string, open: Open, timeout = 60_000) {
  return new Promise<void>((resolve, reject) => {
    const path = `/report/${crypto.randomUUID()}`
    const host = '127.0.0.1'
    let authority: string
    let opened = false
    let delivered = false
    // A zero exit code from the desktop opener alone does not imply page delivery.
    function finish() {
      if (!opened || !delivered) return
      stop()
      resolve()
    }
    const server = createServer((req, res) => {
      const headers = {
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "frame-ancestors 'none'",
        'X-Content-Type-Options': 'nosniff',
        Connection: 'close',
      }
      if (!page || req.method !== 'GET' || req.headers.host !== authority || req.url !== path) {
        res.writeHead(404, headers)
        res.end()
        return
      }
      const body = page
      page = ''
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' })
      res.end(body, () => {
        delivered = true
        finish()
      })
    })
    function stop() {
      page = ''
      clearTimeout(timer)
      server.close()
      server.closeAllConnections()
    }
    const timer = setTimeout(() => {
      stop()
      reject(new SummaryError('临时链接已过期，请从原入口重新生成。'))
    }, timeout)
    server.on('error', () => {
      stop()
      reject(new SummaryError('无法启动本机网页，请检查本机网络权限。'))
    })
    server.listen(0, host, async () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        stop()
        reject(new SummaryError('未能取得本机网页地址。'))
        return
      }
      authority = `${host}:${address.port}`
      try {
        await open(`http://${authority}${path}`)
        opened = true
        finish()
      } catch {
        stop()
        reject(
          new SummaryError(
            '未能启动浏览器。请在有图形界面的电脑重试。仅在本人可见的本机终端中可加 --no-open 手动打开。',
          ),
        )
      }
    })
  })
}

export async function runReport(
  options: Options,
  template: string,
  execute: Execute,
  platform: string,
  output: Open,
  wordsHome = '',
) {
  // A stale renderer should fail before asking any collector to run.
  checkTemplate(template)
  const summary = await collect(options, execute)
  const words =
    options.mode === '--year' && options.words
      ? await localTerms(wordsHome, options.year)
      : undefined
  const page = fillPage(template, summary, options.mode === '--demo', words)
  await servePage(page, options.noOpen ? output : (url) => openBrowser(url, platform, execute))
}

async function main(readTemplate: ReadTemplate, command: string) {
  const options = parseArgs(process.argv.slice(2))
  if (options.mode === '--help') {
    console.log(help.replaceAll('pnpm report', command))
    return
  }
  const template = await readTemplate()
  await runReport(
    options,
    template,
    run,
    process.platform,
    (url) => console.log(url),
    options.mode === '--year' && options.words ? homedir() : undefined,
  )
}

export async function launch(readTemplate: ReadTemplate, command: string) {
  try {
    await main(readTemplate, command)
  } catch (error) {
    // Node and collector errors can contain private paths, logs or raw JSON.
    console.error(
      error instanceof SummaryError
        ? error.message.replaceAll('pnpm report', command)
        : '未能打开本机报告，请检查输入和离线构建。',
    )
    process.exitCode = 1
  }
}
