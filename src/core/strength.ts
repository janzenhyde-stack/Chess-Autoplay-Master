import type { Line, Score, UciEngine } from './uci'

export const MIN_ELO = 100
export const MAX_ELO = 3200
/** The range Stockfish's own strength limiter covers. */
export const STOCKFISH_MIN = 1320
export const STOCKFISH_MAX = 3190

export interface Preset {
  name: string
  from: number
  to: number
  elo: number
}

export const PRESETS: Preset[] = [
  { name: 'Beginner', from: 100, to: 500, elo: 300 },
  { name: 'Casual', from: 500, to: 1000, elo: 800 },
  { name: 'Intermediate', from: 1000, to: 1500, elo: 1250 },
  { name: 'Advanced', from: 1500, to: 2000, elo: 1750 },
  { name: 'Expert', from: 2000, to: 2500, elo: 2250 },
  { name: 'Master', from: 2500, to: 2800, elo: 2650 },
  { name: 'Maximum', from: 2800, to: 3200, elo: 3200 },
]

export function clampElo(value: number): number {
  if (!Number.isFinite(value)) return 1200
  return Math.round(Math.min(MAX_ELO, Math.max(MIN_ELO, value)))
}

export function presetFor(elo: number): Preset {
  return PRESETS.find((p) => elo < p.to) ?? PRESETS[PRESETS.length - 1]
}

/** How a player below Stockfish's own range is made to go wrong. */
export interface Weakness {
  depth: number
  /** How many candidate moves it considers. */
  width: number
  /** Chance of just playing any legal move. */
  slip: number
  /** Centipawns it doesn't notice. Higher picks worse candidates more often. */
  blur: number
}

// Rating, depth, slip, blur. Tuned with scripts/calibrate.ts so that
// neighbours score about what the Elo formula says, and 1319 plays level with Stockfish's 1320.
const WEAKNESS: [number, number, number, number][] = [
  [100, 1, 0.7, 480],
  [400, 1, 0.44, 330],
  [700, 1, 0.22, 225],
  [1000, 2, 0.12, 170],
  [1320, 3, 0.05, 110],
]

export function weaknessFor(elo: number): Weakness | null {
  if (elo >= STOCKFISH_MIN) return null
  let i = 0
  while (i < WEAKNESS.length - 2 && elo > WEAKNESS[i + 1][0]) i++
  const [a, b] = [WEAKNESS[i], WEAKNESS[i + 1]]
  const t = Math.max(0, (elo - a[0]) / (b[0] - a[0]))
  const mix = (n: 1 | 2 | 3) => a[n] + (b[n] - a[n]) * t
  return { depth: Math.max(1, Math.round(mix(1))), width: 10, slip: mix(2), blur: mix(3) }
}

/** One number for a score, so mates and centipawns can be compared. */
export function toCentipawns(score: Score): number {
  if (score.type === 'cp') return Math.max(-2000, Math.min(2000, score.value))
  // "Mate in 0" is a side that has already been mated.
  return score.value > 0 ? 3000 - score.value : -3000 - score.value
}

/** Picks a candidate: close ones often, bad ones rarely. */
export function pickCandidate(lines: Line[], blur: number, random: () => number): Line {
  const best = toCentipawns(lines[0].score)
  const weights = lines.map((line) => Math.exp(-Math.min(1200, best - toCentipawns(line.score)) / blur))
  let roll = random() * weights.reduce((sum, w) => sum + w, 0)
  for (let i = 0; i < lines.length; i++) {
    roll -= weights[i]
    if (roll <= 0) return lines[i]
  }
  return lines[0]
}

export interface ThinkRequest {
  fen: string
  legalMoves: string[]
  elo: number
  moveTimeMs: number
  /** An extra ceiling from the settings. */
  maxDepth?: number
  onUpdate?: (lines: Line[]) => void
  random?: () => number
}

export interface Thought {
  move: string
  lines: Line[]
}

/** The move a player of this rating picks, or null when it was stopped. Always a legal move. */
export async function think(engine: UciEngine, request: ThinkRequest): Promise<Thought | null> {
  const { fen, legalMoves, elo, moveTimeMs, maxDepth, onUpdate, random = Math.random } = request
  if (legalMoves.length === 0) return null
  const weakness = weaknessFor(elo)

  if (weakness) {
    const result = await engine.search({
      fen,
      limits: { depth: weakness.depth },
      multiPv: Math.min(weakness.width, legalMoves.length),
      onUpdate,
    })
    if (result.stopped) return null
    const usable = result.lines.filter((line) => legalMoves.includes(line.pv[0]))
    if (usable.length === 0 || random() < weakness.slip) {
      return { move: legalMoves[Math.floor(random() * legalMoves.length)], lines: result.lines }
    }
    return { move: pickCandidate(usable, weakness.blur, random).pv[0], lines: result.lines }
  }

  const result = await engine.search({
    fen,
    limits: { moveTimeMs, depth: maxDepth },
    limitElo: elo >= STOCKFISH_MAX ? undefined : elo,
    onUpdate,
  })
  if (result.stopped) return null
  const move = result.bestMove && legalMoves.includes(result.bestMove) ? result.bestMove : legalMoves[0]
  return { move, lines: result.lines }
}

/** The usual Elo formula: how much of the points A should score against B. */
export function expectedScore(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400))
}
