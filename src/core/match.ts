import { Chess, type Color } from 'chess.js'
import { getEngine, engineStatus, restartEngine } from './engines'
import { forWhite } from './evaluation'
import { endingOf, findOpening } from './rules'
import { play as playSound } from './sound'
import { settings } from './settings'
import { addGame, type GameRecord, type Outcome } from './stats'
import { Store } from './store'
import { clampElo, think, toCentipawns } from './strength'
import type { Line, Score } from './uci'

export type Phase = 'idle' | 'thinking' | 'showing' | 'confirm' | 'human' | 'finished' | 'stopped' | 'error'

export interface MatchState {
  phase: Phase
  mode: 'auto' | 'human'
  startFen: string | null
  fen: string
  /** SAN moves so far. */
  moves: string[]
  /** From White's side, one per move. Null where the engine didn't look. */
  evals: (Score | null)[]
  lastMove: [string, string] | null
  /** The move that was picked but is not on the board yet. */
  chosen: string | null
  lines: Line[]
  linesFen: string
  ourColor: Color
  ourElo: number
  opponentElo: number
  opening: string
  result: string
  error: string
  session: { games: number; wins: number; losses: number; draws: number }
}

const START = new Chess().fen()
const EMPTY_SESSION = { games: 0, wins: 0, losses: 0, draws: 0 }

export const match = new Store<MatchState>({
  phase: 'idle',
  mode: 'auto',
  startFen: null,
  fen: START,
  moves: [],
  evals: [],
  lastMove: null,
  chosen: null,
  lines: [],
  linesFen: START,
  ourColor: 'w',
  ourElo: 1500,
  opponentElo: 1500,
  opening: '',
  result: '',
  error: '',
  session: EMPTY_SESSION,
})

class Stopped extends Error {}

let game = new Chess()
let fens: string[] = [START]
/** Every start and stop gets a new number. Work that belongs to an old number gives up. */
let run = 0
let wake: ((value: string) => void) | null = null
let abort: (() => void) | null = null

const ACTIVE: Phase[] = ['thinking', 'showing', 'confirm', 'human']
export const isRunning = (phase: Phase) => ACTIVE.includes(phase)

function guard(id: number): void {
  if (id !== run) throw new Stopped()
}

/** Waits for a time, or for wake() when no time is given. Ends at once on stop. */
function pause(id: number, ms?: number): Promise<string> {
  guard(id)
  return new Promise((resolve, reject) => {
    const timer = ms === undefined ? undefined : setTimeout(() => finish(() => resolve('')), ms)
    const finish = (end: () => void) => {
      clearTimeout(timer)
      wake = abort = null
      end()
    }
    wake = (value) => finish(() => resolve(value))
    abort = () => finish(() => reject(new Stopped()))
  })
}

function opponentFor(ourElo: number): number {
  const { opponentMode, opponentElo } = settings.get()
  if (opponentMode === 'same') return ourElo
  if (opponentMode === 'fixed') return opponentElo
  // Ladder: 100 points up after every win, 100 down after every loss, within this session.
  const { wins, losses } = match.get().session
  return clampElo(opponentElo + (wins - losses) * 100)
}

function setUp(startFen: string | null, ourColor: Color): void {
  game = startFen ? new Chess(startFen) : new Chess()
  fens = [game.fen()]
  const ourElo = settings.get().elo
  match.set({
    fen: game.fen(),
    startFen,
    moves: [],
    evals: [],
    lastMove: null,
    chosen: null,
    lines: [],
    linesFen: game.fen(),
    ourColor,
    ourElo,
    opponentElo: opponentFor(ourElo),
    opening: '',
    result: '',
    error: '',
  })
}

function apply(move: string, score: Score | null): void {
  const { from, to, san, captured } = game.move(move)
  fens.push(game.fen())
  match.set((old) => ({
    fen: game.fen(),
    moves: [...old.moves, san],
    evals: [...old.evals, score],
    lastMove: [from, to],
    chosen: null,
    opening: old.startFen ? '' : (findOpening(fens)?.name ?? old.opening),
  }))
  playSound(game.isCheckmate() ? 'end' : game.inCheck() ? 'check' : captured ? 'capture' : 'move')
}

async function engineMove(id: number): Promise<void> {
  const state = match.get()
  const ours = game.turn() === state.ourColor
  const config = settings.get()
  const fen = game.fen()
  const turn = game.turn()
  match.set({ phase: 'thinking', lines: [], linesFen: fen })
  const engine = await getEngine('play')
  guard(id)
  let drawn = 0
  const thought = await think(engine, {
    fen,
    legalMoves: game.moves({ verbose: true }).map((m) => m.lan),
    elo: ours && state.mode === 'auto' ? state.ourElo : state.opponentElo,
    moveTimeMs: config.moveTimeMs,
    maxDepth: config.maxDepth || undefined,
    onUpdate: (lines) => {
      // The engine reports far more often than a screen can show.
      const now = performance.now()
      if (id !== run || now - drawn < 80) return
      drawn = now
      match.set({ lines })
    },
  })
  guard(id)
  if (!thought) throw new Stopped()
  const seen = thought.lines.find((line) => line.pv[0] === thought.move) ?? thought.lines[0]
  const score = seen ? forWhite(seen.score, turn) : null

  match.set({ lines: thought.lines, chosen: thought.move, phase: 'showing' })
  if (config.confirmMoves && ours && state.mode === 'auto') {
    match.set({ phase: 'confirm' })
    await pause(id)
  } else {
    await pause(id, config.showMoveMs)
  }
  apply(thought.move, score)
}

function finishGame(winner: Color | null, reason: string): void {
  const state = match.get()
  const outcome: Outcome = winner === null ? 'draw' : winner === state.ourColor ? 'win' : 'loss'
  const sign = state.ourColor === 'w' ? 1 : -1
  const seen = state.evals.flatMap((e) => (e ? [Math.max(-1000, Math.min(1000, toCentipawns(e))) * sign] : []))
  const names = { ours: state.mode === 'human' ? 'You' : `Autoplay (${state.ourElo})`, theirs: `Stockfish (${state.opponentElo})` }
  game.setHeader('White', state.ourColor === 'w' ? names.ours : names.theirs)
  game.setHeader('Black', state.ourColor === 'w' ? names.theirs : names.ours)
  game.setHeader('Date', new Date().toISOString().slice(0, 10).replaceAll('-', '.'))
  game.setHeader('Result', winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2')
  const record: GameRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    playedAt: Date.now(),
    mode: state.mode,
    outcome,
    reason,
    color: state.ourColor,
    elo: state.mode === 'human' ? null : state.ourElo,
    opponentElo: state.opponentElo,
    moves: Math.ceil(state.moves.length / 2),
    averageEval: seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length / 100 : null,
    opening: state.opening,
    pgn: game.pgn(),
  }
  addGame(record)
  const word = { win: 'Won', loss: 'Lost', draw: 'Draw' }[outcome]
  match.set(({ session }) => ({
    result: `${word}: ${reason}`,
    session: {
      games: session.games + 1,
      wins: session.wins + (outcome === 'win' ? 1 : 0),
      losses: session.losses + (outcome === 'loss' ? 1 : 0),
      draws: session.draws + (outcome === 'draw' ? 1 : 0),
    },
  }))
}

async function loop(id: number): Promise<void> {
  try {
    for (;;) {
      const ending = endingOf(game)
      if (ending.over) {
        finishGame(ending.winner, ending.reason)
        const { mode, startFen, ourColor } = match.get()
        if (mode === 'human') {
          run++
          match.set({ phase: 'finished' })
          return
        }
        match.set({ phase: 'showing' })
        await pause(id, 1800)
        // From a set position our side keeps the same color. In normal games it alternates.
        setUp(startFen, startFen ? ourColor : ourColor === 'w' ? 'b' : 'w')
        continue
      }
      const { mode, ourColor } = match.get()
      if (mode === 'human' && game.turn() === ourColor) {
        match.set({ phase: 'human', lines: [] })
        const move = await pause(id)
        apply(move, null)
      } else {
        await engineMove(id)
      }
    }
  } catch (error) {
    if (error instanceof Stopped || id !== run) return
    run++
    const message = error instanceof Error ? error.message : 'Something went wrong.'
    engineStatus.set({ state: 'error', error: message })
    match.set({ phase: 'error', error: message, chosen: null })
  }
}

export interface StartOptions {
  mode: 'auto' | 'human'
  startFen?: string | null
  color?: Color
  resume?: boolean
}

export async function startMatch({ mode, startFen = null, color, resume }: StartOptions): Promise<void> {
  stopMatch()
  const id = ++run
  if (engineStatus.get().state === 'error') restartEngine('play').catch(() => undefined)
  if (!(resume && canResume())) {
    match.set({ mode, session: EMPTY_SESSION })
    // From a set position we play the side to move unless told otherwise.
    setUp(startFen, color ?? (startFen ? new Chess(startFen).turn() : 'w'))
  }
  match.set({ phase: 'thinking', error: '' })
  await loop(id)
}

/** Works at once, whatever is going on. */
export function stopMatch(): void {
  const wasRunning = isRunning(match.get().phase)
  run++
  abort?.()
  if (wasRunning) {
    getEngine('play').then((engine) => engine.stop()).catch(() => undefined)
    match.set({ phase: 'stopped', chosen: null })
  }
}

export function canResume(): boolean {
  const { phase, moves } = match.get()
  return (phase === 'stopped' || phase === 'error') && moves.length > 0 && !endingOf(game).over
}

/** Plays the shown move when "ask before each move" is on. */
export function confirmMove(): void {
  if (match.get().phase === 'confirm') wake?.('')
}

export function humanMove(uci: string): boolean {
  if (match.get().phase !== 'human') return false
  if (!game.moves({ verbose: true }).some((m) => m.lan === uci)) return false
  wake?.(uci)
  return true
}

export function resign(): void {
  const { phase, mode, ourColor } = match.get()
  if (mode !== 'human' || !isRunning(phase)) return
  stopMatch()
  finishGame(ourColor === 'w' ? 'b' : 'w', 'Resigned')
  match.set({ phase: 'finished' })
}
