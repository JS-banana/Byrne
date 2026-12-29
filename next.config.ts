import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'export',
  devIndicators: false,
  turbopack: {
    root: process.cwd(),
    rules: { '*.txt': { type: 'text' } },
  },
}
export default config
