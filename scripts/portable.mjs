import html from '../dist/index.html?raw'
import { launch } from './launcher.ts'

await launch(() => html, 'node byrne.mjs')
