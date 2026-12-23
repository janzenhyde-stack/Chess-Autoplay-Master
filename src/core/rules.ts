import { Chess, type Color, type Square } from 'chess.js'
import openings from '../data/openings.json'

const table = openings as Record<string, string>

export interface Opening {
  eco: string
  name: string
}

/** The last known opening position among these, newest last. */
export function findOpening(fens: string[]): Opening | null {
  for (let i = Math.min(fens.length, 40) - 1; i >= 0; i--) {
    const hit = table[fens[i].split(' ').slice(0, 3).join(' ')]
    if (hit) {
      const [eco, name] = hit.split('|')
      return { eco, name }
    }
  }
  return null
}

/** Checks a FEN and explains what is wrong with it. */
export function checkFen(fen: string): { game: Chess } | { error: string } {
  const text = fen.trim().replace(/\s+/g, ' ')
  // Many tools leave out the counters at the end.
  const parts = text.split(' ')
  const full = [parts[0], parts[1] ?? 'w', parts[2] ?? '-', parts[3] ?? '-', parts[4] ?? '0', parts[5] ?? '1'].join(' ')
  try {
    const game = new Chess(full)
    const waiting: Color = game.turn() === 'w' ? 'b' : 'w'
    const king = game.findPiece({ type: 'k', color: waiting })[0]
    if (king && game.isAttacked(king, game.turn())) {
      return { error: 'That position is impossible: the side that just moved is still in check.' }
    }
    return { game }
  } catch (error) {
    return { error: error instanceof Error ? error.message.replace('Invalid FEN: ', 'That FEN is not valid: ') : 'That FEN is not valid.' }
  }
}

/** Reads either a FEN or a PGN. */
export function readPosition(text: string): { game: Chess } | { error: string } {
  const trimmed = text.trim()
  if (!trimmed) return { error: 'Paste a FEN or a PGN first.' }
  if (/^[pnbrqkPNBRQK1-8/]+(\s|$)/.test(trimmed) && trimmed.split('/').length === 8) return checkFen(trimmed)
  try {
    const game = new Chess()
    game.loadPgn(trimmed)
    if (game.history().length === 0) return { error: 'No moves found in that PGN.' }
    return { game }
  } catch {
    return { error: "That doesn't look like a valid FEN or PGN." }
  }
}

export type Ending =
  | { over: false }
  | { over: true; winner: Color | null; reason: string }

export function endingOf(game: Chess): Ending {
  if (game.isCheckmate()) return { over: true, winner: game.turn() === 'w' ? 'b' : 'w', reason: 'Checkmate' }
  if (game.isStalemate()) return { over: true, winner: null, reason: 'Stalemate' }
  if (game.isInsufficientMaterial()) return { over: true, winner: null, reason: 'Not enough pieces to win' }
  if (game.isThreefoldRepetition()) return { over: true, winner: null, reason: 'Same position three times' }
  if (game.isDrawByFiftyMoves()) return { over: true, winner: null, reason: '50 moves without progress' }
  return { over: false }
}

/** Names the endgame, or returns null while there is still a middlegame on the board. */
export function endgameOf(fen: string): { name: string; tip: string } | null {
  const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '')
  const count = (letter: string) => [...pieces].filter((p) => p === letter).length
  const worth = (side: 'w' | 'b') => {
    const c = (l: string) => count(side === 'w' ? l.toUpperCase() : l)
    return c('q') * 9 + c('r') * 5 + c('b') * 3 + c('n') * 3
  }
  if (worth('w') > 13 || worth('b') > 13) return null
  const has = (letter: string) => count(letter) + count(letter.toUpperCase())
  const [q, r, b, n, p] = ['q', 'r', 'b', 'n', 'p'].map(has)
  if (q + r + b + n === 0) {
    return p
      ? { name: 'Pawn endgame', tip: 'Bring the king to the center and make a passed pawn.' }
      : { name: 'Bare kings', tip: 'Nobody can win this.' }
  }
  if (!p && (worth('w') === 0 || worth('b') === 0)) {
    return { name: 'Basic checkmate', tip: 'Push the lone king to the edge, and watch out for stalemate.' }
  }
  if (q && !r && !b && !n) return { name: 'Queen endgame', tip: 'Checks and passed pawns matter most.' }
  if (r && !q && !b && !n) return { name: 'Rook endgame', tip: 'Keep the rook active, and behind passed pawns.' }
  if (!q && !r && b && !n) return { name: 'Bishop endgame', tip: 'Put your pawns on squares your bishop does not need.' }
  if (!q && !r && n && !b) return { name: 'Knight endgame', tip: 'Knights are slow. A far-away passed pawn is strong.' }
  if (!q && !r) return { name: 'Bishop and knight endgame', tip: 'Bishops like open boards, knights like closed ones.' }
  if (q) return { name: 'Queen and piece endgame', tip: 'King safety still matters here.' }
  return { name: 'Rook and piece endgame', tip: 'Trade pieces when ahead, trade pawns when behind.' }
}

export function sanLine(fen: string, uci: string[], limit = 8): string {
  const game = new Chess(fen)
  const words: string[] = []
  for (const move of uci.slice(0, limit)) {
    const number = game.moveNumber()
    const white = game.turn() === 'w'
    try {
      const { san } = game.move(move)
      words.push(white ? `${number}. ${san}` : words.length ? san : `${number}... ${san}`)
    } catch {
      break
    }
  }
  return words.join(' ')
}

export function fromTo(uci: string): [Square, Square] {
  return [uci.slice(0, 2) as Square, uci.slice(2, 4) as Square]
}
