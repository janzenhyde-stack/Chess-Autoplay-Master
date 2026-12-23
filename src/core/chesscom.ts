// Finished games from chess.com's public data (https://www.chess.com/news/view/published-data-api).
// It is read-only and needs no login. This app never looks at games that are still being played.

export interface OnlineGame {
  url: string
  pgn: string
  endedAt: number
  timeClass: string
  white: { username: string; rating: number; result: string }
  black: { username: string; rating: number; result: string }
}

const BASE = 'https://api.chess.com/pub/player'

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error("Couldn't reach chess.com. Check your internet connection.")
  }
  if (response.status === 404) throw new Error("Chess.com doesn't have a player with that name.")
  if (response.status === 429) throw new Error('Chess.com asked us to slow down. Try again in a minute.')
  if (!response.ok) throw new Error(`Chess.com answered with an error (${response.status}).`)
  return (await response.json()) as T
}

export function cleanUsername(text: string): string | null {
  const name = text.trim().toLowerCase()
  return /^[a-z0-9_-]{2,50}$/.test(name) ? name : null
}

/** The months that have games, newest first. */
export async function listMonths(username: string, signal: AbortSignal): Promise<string[]> {
  const { archives } = await getJson<{ archives: string[] }>(`${BASE}/${username}/games/archives`, signal)
  return archives.map((url) => url.split('/').slice(-2).join('/')).reverse()
}

export async function listGames(username: string, month: string, signal: AbortSignal): Promise<OnlineGame[]> {
  type Raw = { url: string; pgn?: string; end_time: number; time_class: string; rules: string; white: OnlineGame['white']; black: OnlineGame['black'] }
  const { games } = await getJson<{ games: Raw[] }>(`${BASE}/${username}/games/${month}`, signal)
  return games
    .filter((g) => g.rules === 'chess' && g.pgn)
    .map((g) => ({
      url: g.url,
      pgn: g.pgn!,
      endedAt: g.end_time * 1000,
      timeClass: g.time_class,
      white: g.white,
      black: g.black,
    }))
    .reverse()
}
