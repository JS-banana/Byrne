export type Launcher = { url: string; sha256: string }

export function getLauncher(origin: string, sha256?: string): Launcher | undefined {
  if (!sha256 || !/^[a-f0-9]{64}$/.test(sha256)) return
  let host: URL
  try {
    host = new URL(origin)
  } catch {
    return
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(host.hostname)
  if (host.protocol !== 'https:' && !(host.protocol === 'http:' && loopback)) return
  return { url: `${host.origin}/byrne.mjs?v=${sha256.slice(0, 16)}`, sha256 }
}

export function agentPrompt(year: number, words: boolean, launcher?: Launcher) {
  const params = `--year ${year}${words ? ' --words' : ''}`
  const task = `请在这台电脑上生成 ${year} 年 AI 用量报告。`
  const consent = words
    ? '我同意启动器额外在本机统计 Claude Code 和 Codex CLI 的输入用词。'
    : '只统计用量。'
  const steps = launcher
    ? '先确认已安装 Node.js 22.18+ 和 Tokscale。请将 ' +
      launcher.url +
      ' 下载到独立临时目录，保存为 byrne.mjs。核对文件 SHA-256 必须与 ' +
      launcher.sha256 +
      ' 一致，再在该目录运行 node byrne.mjs ' +
      params +
      '。'
    : '在本机 return-yearbook 项目目录确认已装依赖和 Tokscale，运行 pnpm build:offline，成功后运行 pnpm report ' +
      params +
      '。'
  return (
    task +
    consent +
    steps +
    '缺工具时先告知缺项和官方安装方式，等我同意后再安装。校验失败则停止。让启动器直接打开本机浏览器，打开失败时提供本机终端重试命令。不要上传或发布，不要将明细或临时地址贴进聊天。'
  )
}
