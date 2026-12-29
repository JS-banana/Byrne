import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { examplePrompts } from '../example.ts'
import Example from './Example.tsx'

export default async function Page() {
  // The checksum in the prompt and the downloadable file refer to the same build.
  const digest =
    process.env.NODE_ENV === 'production'
      ? createHash('sha256')
          .update(await readFile('.yearbook/byrne.mjs'))
          .digest('hex')
      : undefined
  // Segment once at build time. A visitor's ICU dictionary may be different.
  return <Example words={examplePrompts()} digest={digest} />
}
