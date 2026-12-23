import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { cleanUsername, listGames, listMonths, type OnlineGame } from '../core/chesscom'
import { settings } from '../core/settings'
import { Store, useStore } from '../core/store'
import { GameReview } from '../ui/GameReview'
import { Panel } from '../ui/parts'

interface Connection {
  state: 'off' | 'connecting' | 'on'
  username: string
  months: string[]
  month: string
  games: OnlineGame[]
  loading: boolean
  picked: OnlineGame | null
  error: string
}
const OFF: Connection = { state: 'off', username: '', months: [], month: '', games: [], loading: false, picked: null, error: '' }
const connection = new Store<Connection>(OFF)
let request = new AbortController()

async function openMonth(month: string): Promise<void> {
  request.abort()
  const mine = (request = new AbortController())
  connection.set({ month, loading: true, error: '', games: [] })
  try {
    const games = await listGames(connection.get().username, month, mine.signal)
    if (!mine.signal.aborted) connection.set({ games, loading: false })
  } catch (error) {
    if (!mine.signal.aborted) connection.set({ loading: false, error: (error as Error).message })
  }
}

async function connect(username: string): Promise<void> {
  request.abort()
  const mine = (request = new AbortController())
  connection.set({ ...OFF, state: 'connecting', username })
  try {
    const months = await listMonths(username, mine.signal)
    if (mine.signal.aborted) return
    connection.set({ state: 'on', months })
    settings.set({ username })
    if (months.length) await openMonth(months[0])
  } catch (error) {
    if (!mine.signal.aborted) connection.set({ ...OFF, error: (error as Error).message })
  }
}

function disconnect(): void {
  request.abort()
  connection.set(OFF)
}

const monthName = (month: string) => {
  const [year, number] = month.split('/').map(Number)
  return new Date(year, number - 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function Games() {
  const link = useStore(connection)
  const [name, setName] = useState(settings.get().username)
  const [live, setLive] = useState(false)
  const reviewRef = useRef<HTMLDivElement>(null)
  const game = useMemo(() => {
    if (!link.picked) return null
    try {
      const parsed = new Chess()
      parsed.loadPgn(link.picked.pgn)
      return parsed
    } catch {
      return null
    }
  }, [link.picked])
  const mineIsBlack = link.picked?.black.username.toLowerCase() === link.username

  useEffect(() => {
    if (link.picked) reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [link.picked])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const username = cleanUsername(name)
    if (!username) return connection.set({ error: 'Usernames have letters, numbers, - and _ only.' })
    void connect(username)
  }

  return (
    <>
      <h1 className="page-title">Chess.com games</h1>
      <div className="games-top">
        <Panel title="Connection" extra={<span className={`pill ${link.state === 'on' ? 'ready' : link.state === 'connecting' ? 'loading' : 'off'}`}><i />{link.state === 'on' ? `Connected to ${link.username}` : link.state === 'connecting' ? 'Connecting' : 'Not connected'}</span>}>
          {link.state === 'on' ? (
            <div className="actions">
              <select aria-label="Month" value={link.month} onChange={(e) => void openMonth(e.target.value)}>
                {link.months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
              <button className="ghost" onClick={disconnect}>DISCONNECT</button>
            </div>
          ) : (
            <form className="field" onSubmit={submit}>
              <input value={name} placeholder="Chess.com username" aria-label="Chess.com username" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />
              <button className="primary" disabled={link.state === 'connecting' || !name.trim()}>CONNECT TO CHESS.COM</button>
            </form>
          )}
          {link.error && <p className="error" role="alert">{link.error}</p>}
          <p className="muted">Loads finished games from chess.com's public records. No password needed. It can't see or play games that are still going on.</p>
        </Panel>

        {link.state === 'on' && (
          <Panel title="Finished games" className="game-list">
            {link.loading && <p className="muted">Loading games</p>}
            {!link.loading && link.games.length === 0 && !link.error && <p className="muted">{link.months.length ? 'No standard games this month.' : 'This player has no finished games yet.'}</p>}
            <ul>
              {link.games.map((g) => {
                const black = g.black.username.toLowerCase() === link.username
                const [me, them] = black ? [g.black, g.white] : [g.white, g.black]
                const outcome = me.result === 'win' ? 'win' : them.result === 'win' ? 'loss' : 'draw'
                return (
                  <li key={g.url}>
                    <button aria-pressed={g === link.picked} onClick={() => connection.set({ picked: g })}>
                      <i className={outcome} />
                      <b>{{ win: 'Won', loss: 'Lost', draw: 'Drew' }[outcome]}</b>
                      <span>vs {them.username} ({them.rating})</span>
                      <small>{g.timeClass} · {new Date(g.endedAt).toLocaleDateString()}</small>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )}
      </div>
      {link.picked && !game && <p className="error" role="alert">That game couldn't be read.</p>}
      {game && <div ref={reviewRef}><GameReview source={game} startFlipped={mineIsBlack} live={live} onLive={setLive} /></div>}
    </>
  )
}
