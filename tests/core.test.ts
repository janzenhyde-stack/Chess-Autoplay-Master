import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { nodeEngine } from '../scripts/nodeEngine'
import { cleanUsername } from '../src/core/chesscom'
import { forWhite, formatScore, grade, winChance } from '../src/core/evaluation'
import { reviewGame } from '../src/core/review'
import { checkFen, endgameOf, endingOf, findOpening, readPosition, sanLine } from '../src/core/rules'
import { cleanSettings, DEFAULTS } from '../src/core/settings'
import { cleanGames, summarize, type GameRecord } from '../src/core/stats'
import { clampElo, presetFor, think, weaknessFor } from '../src/core/strength'
import { parseInfo, type UciEngine } from '../src/core/uci'

const legal = (game: Chess) => game.moves({ verbose: true }).map((m) => m.lan)

describe('strength', () => {
  it('keeps ELO between 100 and 3200', () => {
    expect([clampElo(5), clampElo(99999), clampElo(1234.4), clampElo(NaN)]).toEqual([100, 3200, 1234, 1200])
  })
  it('names every strength', () => {
    expect([100, 499, 500, 1500, 2799, 3200].map((e) => presetFor(e).name)).toEqual(['Beginner', 'Beginner', 'Casual', 'Advanced', 'Master', 'Maximum'])
  })
  it('gets steadily less clumsy up to 1320, where Stockfish takes over', () => {
    let last = weaknessFor(100)!
    for (let elo = 110; elo < 1320; elo += 10) {
      const now = weaknessFor(elo)!
      expect(now.slip).toBeLessThan(last.slip)
      expect(now.blur).toBeLessThan(last.blur)
      expect(now.depth).toBeGreaterThanOrEqual(last.depth)
      last = now
    }
    expect(weaknessFor(1320)).toBeNull()
  })
})

describe('rules', () => {
  it('spots every kind of ending', () => {
    const reason = (fen: string) => {
      const e = endingOf(new Chess(fen))
      return e.over ? [e.reason, e.winner] : null
    }
    expect(reason('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual(['Checkmate', 'b'])
    expect(reason('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual(['Stalemate', null])
    expect(reason('8/8/4k3/8/8/3KB3/8/8 w - - 0 1')).toEqual(['Not enough pieces to win', null])
    expect(reason('8/8/4k3/8/8/3KR3/8/8 w - - 100 90')).toEqual(['50 moves without progress', null])
    expect(reason(new Chess().fen())).toBeNull()
    const repeat = new Chess()
    for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) repeat.move(m)
    expect(endingOf(repeat)).toMatchObject({ over: true, winner: null, reason: 'Same position three times' })
  })
  it('names openings, also by transposition', () => {
    const fens = (moves: string[]) => {
      const game = new Chess()
      return [game.fen(), ...moves.map((m) => (game.move(m), game.fen()))]
    }
    expect(findOpening(fens(['e4', 'c5']))).toEqual({ eco: 'B20', name: 'Sicilian Defense' })
    expect(findOpening(fens(['d4', 'e6', 'e4', 'd5']))?.name).toMatch(/^French Defense/)
    expect(findOpening([new Chess().fen()])).toBeNull()
  })
  it('names endgames and leaves middlegames alone', () => {
    expect(endgameOf(new Chess().fen())).toBeNull()
    expect(endgameOf('8/5k2/8/3P4/8/8/5K2/8 w - - 0 1')?.name).toBe('Pawn endgame')
    expect(endgameOf('8/5k2/3r4/3P4/8/8/5K2/3R4 w - - 0 1')?.name).toBe('Rook endgame')
    expect(endgameOf('8/5k2/8/8/8/8/5K2/3Q4 w - - 0 1')?.name).toBe('Basic checkmate')
  })
  it('explains bad positions instead of crashing', () => {
    expect(checkFen('hello')).toHaveProperty('error')
    expect(checkFen('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1')).toHaveProperty('error') // black is in check on white's turn
    expect(checkFen('8/5k2/8/3P4/8/8/5K2/8 w')).toHaveProperty('game')
    expect(readPosition('')).toHaveProperty('error')
    expect(readPosition('not a game at all')).toHaveProperty('error')
    const pgn = readPosition('1. e4 e5 2. Nf3 Nc6')
    expect('game' in pgn && pgn.game.history()).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
  })
  it('writes lines the way people read them', () => {
    expect(sanLine('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', ['e7e5', 'g1f3'])).toBe('1... e5 2. Nf3')
  })
})

describe('evaluation', () => {
  it('turns scores around for Black', () => {
    expect(forWhite({ type: 'cp', value: 50 }, 'b')).toEqual({ type: 'cp', value: -50 })
    expect(formatScore({ type: 'mate', value: -3 })).toBe('-M3')
    expect(winChance({ type: 'cp', value: 0 })).toBe(0.5)
  })
  it('grades by lost winning chances', () => {
    const cp = (value: number) => ({ type: 'cp' as const, value })
    expect(grade(cp(0), cp(-10), false)).toBe('good')
    expect(grade(cp(0), cp(-500), false)).toBe('blunder')
    expect(grade(cp(1500), cp(1000), false)).toBe('good') // still completely winning
  })
  it('ignores half-finished engine output', () => {
    expect(parseInfo('info depth 9 score cp 12 lowerbound nodes 5 pv e2e4')).toBeNull()
    expect(parseInfo('info depth 9 multipv 2 score mate -4 nodes 5 nps 9 time 1 pv e2e4 e7e5')).toMatchObject({ rank: 2, score: { type: 'mate', value: -4 }, pv: ['e2e4', 'e7e5'] })
  })
})

describe('saved data', () => {
  it('survives damaged settings', () => {
    expect(cleanSettings(null)).toEqual(DEFAULTS)
    const s = cleanSettings({ elo: 9999, boardTheme: 'nope', moveTimeMs: -4, sound: 'yes', configs: [{ name: 'Fast', elo: 50 }, null] })
    expect(s).toMatchObject({ elo: 3200, boardTheme: 'obsidian', moveTimeMs: 50, sound: true })
    expect(s.configs).toHaveLength(1)
    expect(s.configs[0].elo).toBe(100)
  })
  it('counts games', () => {
    const g = (outcome: GameRecord['outcome'], moves: number, averageEval: number | null) => ({ outcome, moves, averageEval, playedAt: 1, pgn: '' }) as GameRecord
    expect(summarize([g('loss', 20, -1), g('draw', 40, null), g('win', 30, 2)])).toEqual({ games: 3, wins: 1, losses: 1, draws: 1, score: 0.5, averageMoves: 30, averageEval: 0.5, streak: 1 })
    expect(summarize([]).score).toBeNull()
    expect(cleanGames('broken')).toEqual([])
  })
  it('checks usernames before asking chess.com', () => {
    expect(cleanUsername(' Hikaru ')).toBe('hikaru')
    expect(cleanUsername('../x')).toBeNull()
  })
})

describe('with the real Stockfish', () => {
  let engine: UciEngine
  beforeAll(async () => void (engine = await nodeEngine()))
  afterAll(() => engine.dispose())

  it('finds a mate in one', async () => {
    const game = new Chess('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')
    const thought = await think(engine, { fen: game.fen(), legalMoves: legal(game), elo: 3200, moveTimeMs: 200 })
    expect(thought?.move).toBe('a1a8')
  })
  it('only ever plays legal moves, at every strength, through whole games', async () => {
    for (const elo of [100, 700, 1319, 1320, 2200, 3200]) {
      const game = new Chess()
      while (!endingOf(game).over && game.history().length < 160) {
        const moves = legal(game)
        const thought = await think(engine, { fen: game.fen(), legalMoves: moves, elo, moveTimeMs: 15 })
        expect(moves).toContain(thought!.move)
        game.move(thought!.move)
      }
    }
  }, 120000)
  it('stops at once, drops queued work, and still works afterwards', async () => {
    const fen = new Chess().fen()
    const first = engine.search({ fen, limits: { depth: 60 } })
    const queued = engine.search({ fen, limits: { depth: 60 } })
    await new Promise((r) => setTimeout(r, 150))
    const since = Date.now()
    engine.stop()
    expect([(await first).stopped, (await queued).stopped]).toEqual([true, true])
    expect(Date.now() - since).toBeLessThan(500)
    expect((await engine.search({ fen, limits: { depth: 6 } })).bestMove).toMatch(/^[a-h][1-8][a-h][1-8]$/)
  })
  it("reviews a game and finds the blunder", async () => {
    const game = new Chess()
    game.loadPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#')
    const review = await reviewGame(engine, game, 10, () => undefined)
    expect(review!.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
    expect(review!.moves[5].grade).toBe('blunder')
    expect(review!.moves[6]).toMatchObject({ grade: 'best', score: { type: 'mate' } })
    expect(review!.accuracy.w!).toBeGreaterThan(review!.accuracy.b!)
  }, 60000)
})

it('ships the license of the engine', () => {
  expect(readFileSync('node_modules/stockfish/Copying.txt', 'utf8')).toContain('GNU GENERAL PUBLIC LICENSE')
})
