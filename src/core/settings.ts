import { clampElo } from './strength'
import { load, save } from './storage'
import { Store } from './store'

export type Page = 'home' | 'play' | 'analysis' | 'games' | 'stats' | 'settings'
export type OpponentMode = 'same' | 'fixed' | 'ladder'

export interface SavedConfig {
  id: string
  name: string
  elo: number
  opponentMode: OpponentMode
  opponentElo: number
  moveTimeMs: number
}

export const BOARD_THEMES = {
  obsidian: { name: 'Obsidian', light: '#b9a47c', dark: '#5a4a35' },
  walnut: { name: 'Walnut', light: '#e6cfa8', dark: '#9a6a42' },
  slate: { name: 'Slate', light: '#c3cad3', dark: '#5f6f82' },
  forest: { name: 'Forest', light: '#e4e6cf', dark: '#5f8257' },
  marble: { name: 'Marble', light: '#efece6', dark: '#a39b8f' },
} as const

export const PIECE_STYLES = { royal: 'Royal', flat: 'Flat', etched: 'Etched' } as const
export const APP_THEMES = { obsidian: 'Obsidian', midnight: 'Midnight', ivory: 'Ivory' } as const

export interface Settings {
  elo: number
  opponentMode: OpponentMode
  opponentElo: number
  moveTimeMs: number
  /** 0 means no limit. */
  maxDepth: number
  /** How long the chosen move is shown before it is played. */
  showMoveMs: number
  confirmMoves: boolean
  analysisDepth: number
  analysisLines: number
  boardTheme: keyof typeof BOARD_THEMES
  pieceStyle: keyof typeof PIECE_STYLES
  appTheme: keyof typeof APP_THEMES
  coordinates: boolean
  sound: boolean
  volume: number
  animations: boolean
  startPage: Page
  autoStart: boolean
  launchAtLogin: boolean
  configs: SavedConfig[]
  username: string
}

export const DEFAULTS: Settings = {
  elo: 1500,
  opponentMode: 'same',
  opponentElo: 1500,
  moveTimeMs: 600,
  maxDepth: 0,
  showMoveMs: 500,
  confirmMoves: false,
  analysisDepth: 16,
  analysisLines: 3,
  boardTheme: 'obsidian',
  pieceStyle: 'royal',
  appTheme: 'obsidian',
  coordinates: true,
  sound: true,
  volume: 0.6,
  animations: true,
  startPage: 'home',
  autoStart: false,
  launchAtLogin: false,
  configs: [],
  username: '',
}

const KEY = 'settings'
export const settings = new Store<Settings>(DEFAULTS)

/** Keeps what is valid and falls back to the default for the rest. */
export function cleanSettings(raw: unknown): Settings {
  const result = { ...DEFAULTS }
  if (!raw || typeof raw !== 'object') return result
  const source = raw as Record<string, unknown>
  for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    if (key !== 'configs' && typeof source[key] === typeof DEFAULTS[key]) Object.assign(result, { [key]: source[key] })
  }
  const within = (value: number, low: number, high: number, fallback: number) =>
    Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : fallback
  result.elo = clampElo(result.elo)
  result.opponentElo = clampElo(result.opponentElo)
  result.moveTimeMs = within(result.moveTimeMs, 50, 10000, DEFAULTS.moveTimeMs)
  result.maxDepth = within(result.maxDepth, 0, 30, DEFAULTS.maxDepth)
  result.showMoveMs = within(result.showMoveMs, 0, 5000, DEFAULTS.showMoveMs)
  result.analysisDepth = within(result.analysisDepth, 6, 24, DEFAULTS.analysisDepth)
  result.analysisLines = within(result.analysisLines, 1, 5, DEFAULTS.analysisLines)
  result.volume = Math.min(1, Math.max(0, result.volume))
  if (!(result.boardTheme in BOARD_THEMES)) result.boardTheme = DEFAULTS.boardTheme
  if (!(result.pieceStyle in PIECE_STYLES)) result.pieceStyle = DEFAULTS.pieceStyle
  if (!(result.appTheme in APP_THEMES)) result.appTheme = DEFAULTS.appTheme
  if (!['same', 'fixed', 'ladder'].includes(result.opponentMode)) result.opponentMode = DEFAULTS.opponentMode
  if (!['home', 'play', 'analysis', 'games', 'stats', 'settings'].includes(result.startPage)) result.startPage = 'home'
  if (Array.isArray(source.configs)) {
    result.configs = (source.configs as SavedConfig[])
      .filter((c) => c && typeof c.name === 'string' && Number.isFinite(c.elo))
      .map((c) => ({
        id: String(c.id ?? c.name),
        name: c.name.slice(0, 40),
        elo: clampElo(c.elo),
        opponentMode: ['same', 'fixed', 'ladder'].includes(c.opponentMode) ? c.opponentMode : 'same',
        opponentElo: clampElo(c.opponentElo),
        moveTimeMs: within(c.moveTimeMs, 50, 10000, DEFAULTS.moveTimeMs),
      }))
  }
  return result
}

export async function loadSettings(): Promise<void> {
  settings.set(cleanSettings(await load(KEY)))
  settings.subscribe(() => void save(KEY, settings.get()))
}
