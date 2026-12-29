import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { offlineNotices } from './scripts/notices.mjs'

export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'offline-policy',
      apply: 'build',
      enforce: 'post',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const html = bundle['index.html']
          if (html?.type !== 'asset' || typeof html.source !== 'string')
            throw new Error('未找到离线年鉴。')
          if (Object.keys(bundle).some((name) => name !== 'index.html'))
            throw new Error('离线版仍依赖外部资源。')
          // Hash the final script, after all local assets have been inlined.
          const scripts = [...html.source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
          if (scripts.length !== 1 || !scripts[0][1]) throw new Error('离线脚本打包异常。')
          const hash = createHash('sha256').update(scripts[0][1]).digest('base64')
          const policy = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`
          if (!html.source.includes('<head>')) throw new Error('无法设置离线安全策略。')
          html.source = html.source.replace(
            '<head>',
            `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}">`,
          )
          html.source = html.source.replace(
            '</body>',
            () =>
              `<template id="third-party">${offlineNotices.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</template></body>`,
          )
        },
      },
    },
  ],
})
