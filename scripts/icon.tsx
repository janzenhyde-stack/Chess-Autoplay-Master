// Draws the app icon. Run: npm run icon
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { renderToStaticMarkup } from 'react-dom/server'
import { Piece, PieceDefs } from '../src/ui/pieces'

const squares = Array.from({ length: 16 }, (_, i) => `<i style="background:${((i % 4) + (i >> 2)) % 2 ? '#1d1a15' : '#2b261d'}"></i>`).join('')
const art = renderToStaticMarkup(<><PieceDefs /><Piece code="wn" style="royal" /></>)
const html = `<style>body{margin:0;width:1024px;height:1024px;position:relative;overflow:hidden}
.b{position:absolute;inset:0;display:grid;grid-template:repeat(4,1fr)/repeat(4,1fr)}
.g{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgb(217 172 84/.5),transparent 62%),linear-gradient(transparent 60%,rgb(0 0 0/.5))}
.piece-art{position:absolute;left:142px;top:112px;width:740px;height:740px;filter:drop-shadow(0 26px 34px rgb(0 0 0/.6))}</style><div class="b">${squares}</div><div class="g"></div>${art}`
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
await page.setContent(html)
mkdirSync('build', { recursive: true })
await page.screenshot({ path: 'build/icon.png' })
await browser.close()
