'use client'

import App from '../App.tsx'
import type { PromptStats } from '../data/prompts.ts'

export default function Example({ words, digest }: { words: PromptStats; digest?: string }) {
  return <App exampleWords={words} digest={digest} />
}
