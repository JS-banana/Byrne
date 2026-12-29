import icon from './app/icon.png'
import wordmark from './brand/byrne.svg'

// Next emits static image metadata. Vite embeds the same files as data URLs.
function source(asset: string | { src: string }) {
  return typeof asset === 'string' ? asset : asset.src
}

export const brandName = 'Byrne'
export const iconSrc = source(icon)
export const wordmarkSrc = source(wordmark)
export const wordmarkRatio = 290 / 106
