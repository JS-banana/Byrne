// Node-only input adapter. Keep this module out of the static and offline page bundles.
import { constants, type FileHandle, lstat, open } from 'node:fs/promises'
import { join } from 'node:path'
import { createPromptStats } from '../data/prompts.ts'
import { SummaryError } from './summary.ts'
import { parseTerms } from './terms.ts'

const maxBytes = 128 * 1024 * 1024
const maxLine = 8 * 1024 * 1024

function invalid(reason: string): never {
  throw new SummaryError(`${reason} 或去掉 --words，仅查看用量。`)
}

async function historyFile(home: string, folder: string): Promise<FileHandle | undefined> {
  const dir = join(home, folder)
  const path = join(dir, 'history.jsonl')
  try {
    const parent = await lstat(dir)
    if (!parent.isDirectory()) invalid('输入历史目录必须是真实目录。')
    const file = await lstat(path)
    if (!file.isFile() || !constants.O_NOFOLLOW) invalid('此环境只支持能禁止跟随链接的普通文件。')
    const handle = await open(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    )
    try {
      const opened = await handle.stat()
      const current = await lstat(dir)
      if (
        !opened.isFile() ||
        file.dev !== opened.dev ||
        file.ino !== opened.ino ||
        !current.isDirectory() ||
        current.dev !== parent.dev ||
        current.ino !== parent.ino
      ) {
        invalid('输入历史状态已变化，请稍后重试。')
      }
      return handle
    } catch (error) {
      await handle.close()
      throw error
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

// At most one partial line plus a newline is retained. Recheck the total as
// bytes arrive so a growing history cannot exceed the advertised limit.
async function readLines(handle: FileHandle, remaining: number, accept: (line: string) => void) {
  if ((await handle.stat()).size > remaining) invalid('输入历史合计超过 128 MiB。')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const bytes = new Uint8Array(maxLine + 1)
  let filled = 0
  while (true) {
    const { bytesRead } = await handle.read(
      bytes,
      filled,
      Math.min(65536, bytes.length - filled),
      null,
    )
    if (!bytesRead) break
    remaining -= bytesRead
    if (remaining < 0) invalid('输入历史合计超过 128 MiB。')
    let start = 0
    const end = filled + bytesRead
    const used = bytes.subarray(0, end)
    for (let i = used.indexOf(10, filled); i !== -1; i = used.indexOf(10, start)) {
      accept(decoder.decode(used.subarray(start, i)))
      start = i + 1
    }
    filled = end - start
    if (filled > maxLine) invalid('输入历史有单行超过 8 MiB。')
    if (start) bytes.copyWithin(0, start, end)
  }
  if (filled) accept(decoder.decode(bytes.subarray(0, filled)))
  return remaining
}

// The launcher supplies the OS home only for the explicit --year YYYY --words opt-in.
export async function localTerms(home: string, year: number) {
  try {
    if (!home || !(await lstat(home)).isDirectory()) invalid('无法使用用户主目录。')
    const stats = createPromptStats(year)
    let budget = maxBytes
    let files = 0
    for (const dir of ['.claude', '.codex']) {
      const handle = await historyFile(home, dir)
      if (!handle) continue
      try {
        budget = await readLines(handle, budget, (line) => stats.addLine(line, files))
        files++
      } finally {
        await handle.close()
      }
    }
    if (!files) invalid('未找到 Claude Code 或 Codex CLI 的输入历史，请确认运行设备。')
    const result = stats.finish()
    if (!result.words.length && !result.phrases.length) invalid('这一年没有重复词句，请核对年份。')
    return parseTerms(result, year)
  } catch (error) {
    if (error instanceof SummaryError) throw error
    invalid('无法分析输入历史，请检查读取权限与记录格式。')
  }
}
