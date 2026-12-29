import { readFileSync } from 'node:fs'

// The offline document must carry the notices even when copied on its own.
export const notices = ['third-party.txt', 'fonts/Geist-OFL.txt']
  .map((path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8'))
  .join('\n')
