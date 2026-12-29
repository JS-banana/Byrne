import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { expect, type Page } from '@playwright/test'

// Use the same synthetic input and delivery checks for the source and downloaded launchers.
export async function openLocalReport(page: Page, entry: string, cwd?: string) {
  const sample = await readFile(new URL('../docs/examples/leap-day.json', import.meta.url))
  const child = spawn(process.execPath, [entry, '--stdin', '--no-open'], {
    cwd,
    timeout: 15_000,
  })
  const exited = once(child, 'exit')
  const lines = createInterface({ input: child.stdout })
  try {
    child.stdin.end(sample)
    const { value: address } = await lines[Symbol.asyncIterator]().next()
    if (!address || !/^http:\/\/127\.0\.0\.1:\d+\/report\/[a-f0-9-]+$/.test(address))
      throw new Error('启动器未返回本机报告地址。')
    // Navigation errors can contain the one-use address. Keep it out of the test report.
    const response = await page.goto(address, { timeout: 10_000 }).catch(() => {
      throw new Error('无法打开本机合成报告。')
    })
    expect(response?.status()).toBe(200)
    expect(response?.headers()['cache-control']).toBe('no-store')
    expect((await exited)[0]).toBe(0)
    expect(new URL(page.url()).pathname === '/').toBe(true)
  } finally {
    lines.close()
    if (child.exitCode === null) child.kill()
  }
}
