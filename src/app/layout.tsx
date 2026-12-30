import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { brandName } from '../brand.ts'
import '../style.css'

export const metadata: Metadata = {
  title: `${brandName} · AI 年度报告`,
  description: '在一条时间线上回看全年的 AI 用量、每天的变化和常用模型，保存自己的年度海报。',
}
export const viewport: Viewport = {
  themeColor: '#f8f9fc',
  viewportFit: 'cover',
  colorScheme: 'light',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        {children}
        <noscript>请启用 JavaScript 阅读交互年报。</noscript>
      </body>
    </html>
  )
}
