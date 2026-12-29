import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'vite'

// A Node entry, separate from the browser build. The Offline HTML is a literal
// string. Keep the runtime readable and use only built-in modules at run time.
const bundle = await build({
  configFile: false,
  build: { ssr: 'scripts/portable.mjs', write: false },
})
if (!('output' in bundle) || bundle.output.length !== 1 || bundle.output[0].type !== 'chunk')
  throw new Error('本机启动器必须是独立的单文件。')
const [entry] = bundle.output
if (entry.imports.some((name) => !name.startsWith('node:')) || entry.dynamicImports.length)
  throw new Error('启动器包含未打包的依赖。')
await mkdir('.yearbook', { recursive: true })
await writeFile('.yearbook/byrne.mjs', entry.code)
