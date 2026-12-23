// Plays quick matches between neighbouring ratings and compares the result with the Elo formula.
// Run: npm run calibrate -- 40 100-400 400-700 ...
import { Chess } from 'chess.js'
import { expectedScore, think } from '../src/core/strength'
import { nodeEngine } from './nodeEngine'

const games = Number(process.argv[2] ?? 40)
const pairs = process.argv.slice(3).map((p) => p.split('-').map(Number))
const engine = await nodeEngine()

async function play(white: number, black: number): Promise<number> {
  const game = new Chess()
  while (!game.isGameOver() && game.history().length < 240) {
    const thought = await think(engine, {
      fen: game.fen(),
      legalMoves: game.moves({ verbose: true }).map((m) => m.lan),
      elo: game.turn() === 'w' ? white : black,
      moveTimeMs: 60,
    })
    game.move(thought!.move)
  }
  if (game.isCheckmate()) return game.turn() === 'w' ? 0 : 1
  return 0.5
}

for (const [low, high] of pairs) {
  let points = 0
  for (let i = 0; i < games; i++) points += i % 2 ? await play(high, low) : 1 - (await play(low, high))
  const share = points / games
  const gap = share <= 0 || share >= 1 ? '> 500' : Math.round(-400 * Math.log10(1 / share - 1))
  console.log(`${high} vs ${low}: scored ${Math.round(share * 100)}%, expected ${Math.round(expectedScore(high, low) * 100)}%, measured gap ${gap}, wanted ${high - low}`)
}
engine.dispose()
process.exit(0)
