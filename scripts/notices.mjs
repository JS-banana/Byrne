import { readFileSync } from 'node:fs'

/** @param {string} path */
function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

const thirdParty = ['../src/third-party.txt', '../src/fonts/Geist-OFL.txt'].map(read).join('\n')

// The launcher embeds this same offline HTML, so both downloads carry the license.
export const offlineNotices = `Byrne\n${read('../LICENSE')}\n${thirdParty}`
export const siteNotices = `${thirdParty}\nNext.js\n${read('../node_modules/next/license.md')}`
