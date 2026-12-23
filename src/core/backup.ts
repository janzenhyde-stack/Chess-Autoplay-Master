import { Capacitor } from '@capacitor/core'
import { cleanSettings, settings } from './settings'
import { cleanGames, history } from './stats'

// One file with settings and games. This is how things move between the phone and the computer.
const FORMAT = 'chess-autoplay-master'

export function makeBackup(): string {
  return JSON.stringify({ format: FORMAT, version: 1, settings: settings.get(), games: history.get().games })
}

/** Adds the games that aren't here yet and replaces the settings. Returns how many were new. */
export function readBackup(text: string): number {
  let data: { format?: string; settings?: unknown; games?: unknown }
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't a backup from this app.")
  }
  if (data?.format !== FORMAT) throw new Error("That file isn't a backup from this app.")
  settings.set(cleanSettings(data.settings))
  const have = history.get().games
  const known = new Set(have.map((g) => g.id))
  const fresh = cleanGames(data.games).filter((g) => !known.has(g.id))
  history.set({ games: [...have, ...fresh].sort((a, b) => a.playedAt - b.playedAt) })
  return fresh.length
}

export async function shareBackup(): Promise<void> {
  const file = new File([makeBackup()], 'chess-autoplay-backup.json', { type: 'application/json' })
  if (Capacitor.isNativePlatform() && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] })
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
