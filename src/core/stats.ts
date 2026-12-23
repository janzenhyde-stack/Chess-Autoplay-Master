import { load, save } from './storage'
import { Store } from './store'

export type Outcome = 'win' | 'loss' | 'draw'

export interface GameRecord {
  id: string
  /** Milliseconds since 1970. */
  playedAt: number
  /** "auto" is Play For Me, "human" is you against the engine. */
  mode: 'auto' | 'human'
  outcome: Outcome
  reason: string
  color: 'w' | 'b'
  /** The rating picked for our side. Null when a person played it. */
  elo: number | null
  opponentElo: number
  /** Full moves, so 1. e4 e5 counts as one. */
  moves: number
  /** Average evaluation in pawns from our side. Null when the engine never looked. */
  averageEval: number | null
  opening: string
  pgn: string
}

const KEY = 'games'
const LIMIT = 3000

export const history = new Store<{ games: GameRecord[] }>({ games: [] })

export async function loadStats(): Promise<void> {
  const games = await load<GameRecord[]>(KEY)
  history.set({ games: cleanGames(games) })
  history.subscribe(() => void save(KEY, history.get().games))
}

export function cleanGames(raw: unknown): GameRecord[] {
  if (!Array.isArray(raw)) return []
  return (raw as GameRecord[]).filter(
    (g) => g && ['win', 'loss', 'draw'].includes(g.outcome) && Number.isFinite(g.playedAt) && Number.isFinite(g.moves) && typeof g.pgn === 'string',
  )
}

export function addGame(game: GameRecord): void {
  history.set(({ games }) => ({ games: [...games, game].slice(-LIMIT) }))
}

export interface Summary {
  games: number
  wins: number
  losses: number
  draws: number
  score: number | null
  averageMoves: number | null
  averageEval: number | null
  streak: number
}

export function summarize(games: GameRecord[]): Summary {
  const count = (outcome: Outcome) => games.filter((g) => g.outcome === outcome).length
  const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
  const wins = count('win')
  const draws = count('draw')
  let streak = 0
  for (let i = games.length - 1; i >= 0 && games[i].outcome === 'win'; i--) streak++
  return {
    games: games.length,
    wins,
    draws,
    losses: count('loss'),
    score: games.length ? (wins + draws / 2) / games.length : null,
    averageMoves: mean(games.map((g) => g.moves)),
    averageEval: mean(games.flatMap((g) => (g.averageEval === null ? [] : [g.averageEval]))),
    streak,
  }
}
