import html from '../dist/index.html?raw'
import { launch } from './launcher.mjs'

await launch(() => html, 'node byrne.mjs')
