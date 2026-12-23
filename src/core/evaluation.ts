import type { Color } from 'chess.js'
import type { Score } from './uci'
import { toCentipawns } from './strength'

/** Turns "good for whoever moves" into "good for White". */
export function forWhite(score: Score, turn: Color): Score {
  return turn === 'w' ? score : { type: score.type, value: score.value === 0 ? 0 : -score.value }
}

export function formatScore(score: Score): string {
  if (score.type === 'mate') return `${score.value < 0 ? '-' : ''}M${Math.abs(score.value)}`
  const pawns = score.value / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`
}

/** Chance of winning, from 0 to 1. The curve lichess fitted on real games. */
export function winChance(score: Score): number {
  if (score.type === 'mate') return score.value > 0 ? 1 : 0
  return 1 / (1 + Math.exp(-0.00368208 * score.value))
}

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

/** Both scores from the mover's side. */
export function grade(before: Score, after: Score, playedBest: boolean): Grade {
  if (playedBest) return 'best'
  const drop = winChance(before) - winChance(after)
  if (drop >= 0.2) return 'blunder'
  if (drop >= 0.1) return 'mistake'
  if (drop >= 0.05) return 'inaccuracy'
  return 'good'
}

export function describe(score: Score): string {
  if (score.type === 'mate') return `${score.value > 0 ? 'White' : 'Black'} has a forced checkmate`
  const cp = toCentipawns(score)
  const side = cp > 0 ? 'White' : 'Black'
  const size = Math.abs(cp)
  if (size < 40) return 'About equal'
  if (size < 120) return `${side} is a little better`
  if (size < 300) return `${side} is clearly better`
  return `${side} is winning`
}
