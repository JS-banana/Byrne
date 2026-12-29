import { readFile } from 'node:fs/promises'
import { SummaryError } from '../src/session/summary.ts'
import { launch } from './launcher.mjs'

await launch(async () => {
  try {
    return await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
  } catch {
    throw new SummaryError('未找到离线版，请先运行 pnpm build:offline。')
  }
}, 'pnpm report')
