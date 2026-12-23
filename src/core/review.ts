import { Chess, type Color } from 'chess.js'
import { forWhite, grade, winChance, type Grade } from './evaluation'
import type { Score, UciEngine } from './uci'

export interface ReviewedMove {
  san: string
  uci: string
  color: Color
  /** From White's side, after the move. */
  score: Score
  /** What the engine would have played, in UCI. */
  best: string | null
  grade: Grade
}

export interface Review {
  moves: ReviewedMove[]
  accuracy: { w: number | null; b: number | null }
}

function finalScore(game: Chess): Score {
  // The side to move has been mated, or it's a draw.
  return game.isCheckmate() ? { type: 'mate', value: 0 } : { type: 'cp', value: 0 }
}

/** Goes through a finished game move by move. Returns null if it was stopped. */
export async function reviewGame(
  engine: UciEngine,
  source: Chess,
  depth: number,
  onProgress: (done: number, total: number) => void,
): Promise<Review | null> {
  const played = source.history({ verbose: true })
  const positions = [...played.map((m) => m.before), ...(played.length ? [played[played.length - 1].after] : [])]
  const found: { score: Score; best: string | null }[] = []
  for (let i = 0; i < positions.length; i++) {
    const game = new Chess(positions[i])
    if (game.moves().length === 0 || game.isInsufficientMaterial()) {
      found.push({ score: finalScore(game), best: null })
    } else {
      const result = await engine.search({ fen: positions[i], limits: { depth } })
      if (result.stopped) return null
      found.push({ score: result.lines[0]?.score ?? { type: 'cp', value: 0 }, best: result.bestMove })
    }
    onProgress(i + 1, positions.length)
  }

  const moves = played.map((move, i): ReviewedMove => {
    const after = found[i + 1].score
    // "Mate in 0" for the opponent means we just gave checkmate.
    const mated = after.type === 'mate' && after.value === 0
    const mine: Score = mated ? { type: 'mate', value: 1 } : { type: after.type, value: -after.value }
    return {
      san: move.san,
      uci: move.lan,
      color: move.color,
      score: forWhite(mine, move.color),
      best: found[i].best,
      grade: mated ? 'best' : grade(found[i].score, mine, move.lan === found[i].best),
    }
  })

  // Accuracy per move from the drop in winning chances, the way lichess describes it.
  const accuracy = (color: Color) => {
    const values = moves.flatMap((move, i) => {
      if (move.color !== color) return []
      const before = winChance(found[i].score)
      const now = color === 'w' ? winChance(move.score) : 1 - winChance(move.score)
      const drop = Math.max(0, before - now) * 100
      return [Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669))]
    })
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  }
  return { moves, accuracy: { w: accuracy('w'), b: accuracy('b') } }
}
