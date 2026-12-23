// Uses the real app like a person would, with the real engine.
//   npm run e2e                 in Chrome, from dist/
//   npm run e2e -- electron     in the desktop shell
//   npm run e2e -- <file.exe>   in an installed Windows app
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { _electron, chromium, type Locator, type Page } from 'playwright'
import { preview } from 'vite'

const target = process.argv[2] ?? 'chrome'
const shots = 'docs/screenshots'
mkdirSync(shots, { recursive: true })
const problems: string[] = []
let close: () => Promise<void>
let page: Page
let phone: Page | null = null

const watch = (p: Page) => {
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && problems.push(m.text()))
}

if (target === 'chrome') {
  const server = await preview({ preview: { port: 4199, strictPort: true } })
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  page = await browser.newPage({ viewport: { width: 1360, height: 860 } })
  watch(page)
  await page.goto('http://localhost:4199')
  phone = await (await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage()
  watch(phone)
  close = async () => {
    await browser.close()
    await server.close()
  }
} else {
  const env = { ...process.env, CAM_USER_DATA: mkdtempSync(join(tmpdir(), 'cam-')) } as Record<string, string>
  const app = await _electron.launch(target === 'electron' ? { args: ['.', '--no-sandbox'], env } : { executablePath: target, env })
  page = await app.firstWindow()
  watch(page)
  close = () => app.close()
}

const step = async (name: string, job: () => Promise<void>) => {
  await job()
  console.log('ok  ', name)
}
const open = (name: string, p = page) => p.getByRole('navigation').getByText(name, { exact: true }).click()
const fen = (p = page) => p.locator('.board').getAttribute('data-fen').then(String)
const shot = (name: string, p = page) => p.screenshot({ path: `${shots}/${name}.png` })
const button = (name: string | RegExp, p = page) => p.getByRole('button', { name, exact: typeof name === 'string' })
/** Waits for a box to show a value, because React may need a frame. */
const shows = async (box: Locator, value: string) => {
  for (let i = 0; i < 40 && (await box.inputValue()) !== value; i++) await page.waitForTimeout(25)
  assert.equal(await box.inputValue(), value)
}
/** Drags or taps a piece from one square to another. */
const move = async (from: string, to: string) => {
  // On a small screen the board can be scrolled out of sight.
  await page.locator('.board').evaluate((board) => board.scrollIntoView({ block: 'center' }))
  const box = (await page.locator('.board').boundingBox())!
  const at = (s: string) => ({ x: box.x + ((s.charCodeAt(0) - 97 + 0.5) * box.width) / 8, y: box.y + ((8.5 - Number(s[1])) * box.height) / 8 })
  const [a, b] = [at(from), at(to)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 5 })
  await page.mouse.up()
}

await step('opens, with the engine running', async () => {
  await button('PLAY FOR ME').waitFor({ timeout: 40000 })
  await page.locator('.splash').waitFor({ state: 'detached' })
  assert.match(await page.locator('.pill.ready').innerText(), /Stockfish/)
})

await step('ELO: typing, too high, slider and presets', async () => {
  const box = page.getByRole('textbox', { name: 'Playing strength' })
  await box.fill('9000')
  await box.press('Enter')
  await shows(box, '3200')
  await button('Casual').click()
  await shows(box, '800')
  await page.getByRole('slider', { name: 'Playing strength' }).press('ArrowRight')
  await shows(box, '810')
})

await step('settings: fast play, saved setup, themes', async () => {
  await open('Settings')
  await page.getByRole('slider', { name: 'Thinking time per move' }).fill('50')
  await page.getByRole('slider', { name: 'Show each move' }).fill('0')
  await page.getByLabel('Setup name').fill('Speedy')
  await button('Save').click()
  await button('Maximum').click()
  await button('Use').click()
  await open('Dashboard')
  await shows(page.getByRole('textbox', { name: 'Playing strength' }), '810')
})

await step('PLAY FOR ME finishes games and starts new ones by itself', async () => {
  await open('Play')
  await button('PLAY FOR ME').click()
  await page.getByText(/This session/).waitFor({ timeout: 90000 })
  await page.waitForFunction(() => {
    const counts = /This session: (\d+) won, (\d+) drawn, (\d+) lost/.exec(document.body.innerText)
    return counts && Number(counts[1]) + Number(counts[2]) + Number(counts[3]) >= 2
  }, undefined, { timeout: 180000 })
})

await step('STOP freezes the board, and Resume carries on', async () => {
  // In the middle of a game, not in the short break after one.
  await page.waitForFunction(() => {
    const moves = document.querySelectorAll('.moves button').length
    return moves > 5 && moves < 40 && !/(Won|Lost|Draw):/.test(document.body.innerText)
  }, undefined, { timeout: 60000 })
  await button('STOP').click()
  const before = await fen()
  await page.waitForTimeout(1200)
  assert.equal(await fen(), before)
  await button('Resume game').click()
  await page.waitForFunction((f) => document.querySelector('.board')!.getAttribute('data-fen') !== f, before, { timeout: 10000 })
  await button('STOP').click()
})

await step('statistics match the finished games', async () => {
  await open('Statistics')
  const tile = (name: string) => page.locator('.tile', { hasText: name }).locator('b').innerText().then(Number)
  const [games, wins, losses, draws] = await Promise.all(['Games played', 'Wins', 'Losses', 'Draws'].map(tile))
  assert.ok(games >= 2)
  assert.equal(wins + losses + draws, games)
  assert.equal(await page.locator('.recent tbody tr').count(), games)
})

await step('I play: my moves count, wrong ones do not', async () => {
  await open('Play')
  await button('I play').click()
  await button('Start game').click()
  await page.getByText('Your move', { exact: true }).waitFor()
  await move('e2', 'e5')
  assert.equal(await fen(), new Chess().fen())
  await move('e2', 'e4')
  await page.waitForFunction(() => document.querySelectorAll('.moves button').length >= 2, undefined, { timeout: 10000 })
  await button('Resign').click()
  await page.getByText('Lost: Resigned').waitFor()
})

await step('a pasted position works, a broken one is explained', async () => {
  await button('Plays for me').click()
  const box = page.getByRole('textbox', { name: 'FEN' })
  await box.fill('nonsense')
  await button('Play it').click()
  await page.getByRole('alert').waitFor()
  await box.fill('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')
  await button('Play it').click()
  await page.waitForFunction(() => document.querySelectorAll('.moves button').length > 0, undefined, { timeout: 10000 })
  await button('STOP').click()
})

await step('ask before each move waits for me', async () => {
  const toggle = page.getByRole('switch', { name: /Ask before each move/ })
  await toggle.check()
  await button('PLAY FOR ME').click()
  await page.getByText(/Suggested move: 1\. /).waitFor({ timeout: 10000 })
  await page.waitForTimeout(700)
  assert.equal(await fen(), new Chess().fen())
  await button('Play this move').click()
  await page.waitForFunction(() => document.querySelectorAll('.moves button').length >= 1)
  await button('STOP').click()
  await toggle.uncheck()
})

await step('analysis: live lines, trying moves, full review', async () => {
  await open('Analysis')
  await page.getByLabel('PGN or FEN').fill('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#')
  await button('Load').click()
  await page.getByRole('switch', { name: /Analyze this position/ }).check()
  await page.locator('.thinking li').first().waitFor({ timeout: 10000 })
  await button('START ANALYSIS').click()
  await page.getByRole('rowheader', { name: 'Blunders' }).waitFor({ timeout: 60000 })
  await page.locator('.moves .blunder').click()
  await page.getByText(/Better was/).waitFor()
  await move('d2', 'd3')
  await page.getByText(/Trying: 4\. d3/).waitFor()
})

/** A made-up answer, so this also runs without internet. */
const fakeChessCom = async (p: Page) =>
  p.route('https://api.chess.com/**', (route) => {
    const headers = { 'access-control-allow-origin': '*' }
    const url = route.request().url()
    if (url.includes('nobody')) return route.fulfill({ status: 404, headers, json: {} })
    if (url.endsWith('/archives')) return route.fulfill({ headers, json: { archives: ['https://api.chess.com/pub/player/tester/games/2026/12'] } })
    const pgn = readFileSync('tests/opera-game.pgn', 'utf8')
    const player = (username: string, rating: number, result: string) => ({ username, rating, result })
    return route.fulfill({ headers, json: { games: [
      { url: 'https://example.test/1', pgn, end_time: 1796000000, time_class: 'rapid', rules: 'chess', white: player('Tester', 1200, 'win'), black: player('Rival', 1180, 'checkmated') },
      { url: 'https://example.test/2', pgn, end_time: 1796100000, time_class: 'blitz', rules: 'chess960', white: player('Tester', 1200, 'win'), black: player('Rival', 1180, 'resigned') },
    ] } })
  })

await step('chess.com: connect, review a finished game, practice, disconnect', async () => {
  await fakeChessCom(page)
  await open('Chess.com')
  const name = page.getByLabel('Chess.com username')
  await name.fill('nobody')
  await button('CONNECT TO CHESS.COM').click()
  await page.getByText("doesn't have a player").waitFor()
  await name.fill('Tester')
  await button('CONNECT TO CHESS.COM').click()
  await page.getByText('Connected to tester').waitFor()
  assert.equal(await page.locator('.game-list li').count(), 1)
  await page.locator('.game-list li button').click()
  await button('START ANALYSIS').click()
  await page.getByRole('rowheader', { name: 'Accuracy' }).waitFor({ timeout: 120000 })
  await page.locator('.moves button').nth(17).click()
  await page.mouse.move(5, 5)
  await page.waitForTimeout(500)
  if (target === 'chrome') await shot('review')
  await button('PLAY FOR ME (PRACTICE MODE)').click()
  await page.waitForFunction(() => document.querySelectorAll('.moves button').length > 0, undefined, { timeout: 15000 })
  await button('STOP').click()
  await open('Chess.com')
  await button('DISCONNECT').click()
  await page.getByText('Not connected').waitFor()
})

await step('everything is still there after a restart', async () => {
  await page.reload()
  await button('PLAY FOR ME').waitFor({ timeout: 40000 })
  await page.locator('.splash').waitFor({ state: 'detached' })
  await shows(page.getByRole('textbox', { name: 'Playing strength' }), '810')
  await open('Settings')
  await page.getByText('Speedy').waitFor()
  await open('Statistics')
  assert.ok((await page.locator('.recent tbody tr').count()) >= 3)
})

if (phone) {
  const p = phone
  await step('phone: every page fits, and playing works', async () => {
    await p.goto('http://localhost:4199')
    await button('PLAY FOR ME', p).waitFor()
    await p.locator('.splash').waitFor({ state: 'detached' })
    await button('PLAY FOR ME', p).tap()
    await p.waitForTimeout(7000)
    await shot('phone-dashboard', p)
    for (const name of ['Play', 'Analysis', 'Chess.com', 'Statistics', 'Settings']) {
      await open(name, p)
      await p.waitForTimeout(350)
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} is too wide`)
      if (name === 'Play') await shot('phone-play', p)
      await p.screenshot({ path: `/tmp/phone-${name}.png`, fullPage: true })
    }
    await button('STOP', p).tap()
  })
  for (const [name, file] of [['Dashboard', 'dashboard'], ['Play', 'play'], ['Statistics', 'statistics'], ['Settings', 'settings']]) {
    await open(name)
    await page.waitForTimeout(400)
    await shot(file)
  }
}

if (target !== 'chrome') await shot(target === 'electron' ? 'electron' : 'windows')
assert.deepEqual(problems, [])
console.log('Everything works.')
await close()
process.exit(0)
