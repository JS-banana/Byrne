import { createHash } from 'node:crypto'
import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { siteNotices } from './notices.mjs'

// A static export has no request-time nonces. Pin Next's inline hydration scripts
// after the build, leaving the separately sealed standalone download untouched.
const pages = (await readdir('out', { recursive: true })).filter((name) => name.endsWith('.html'))
if (!pages.includes('index.html')) throw new Error('没有找到构建好的首页。')
for (const page of pages) {
  const path = join('out', page)
  const html = await readFile(path, 'utf8')
  if (!html.includes('<head>')) throw new Error('无法设置页面安全策略。')
  const hashes = Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))
    .filter((match) => match[1])
    .map((match) => `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`)
  const policy = `default-src 'none'; script-src 'self' ${hashes.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'`
  await writeFile(
    path,
    html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`),
  )
}
await copyFile('dist/index.html', 'out/yearbook.html')
await copyFile('LICENSE', 'out/LICENSE.txt')
await writeFile('out/third-party.txt', siteNotices)

await copyFile('.yearbook/byrne.mjs', 'out/byrne.mjs')
