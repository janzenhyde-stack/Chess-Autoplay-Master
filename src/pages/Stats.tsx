import { useState } from 'react'
import { Chess } from 'chess.js'
import { useStore } from '../core/store'
import { history, summarize, type GameRecord } from '../core/stats'
import { settings } from '../core/settings'
import { ResultBar, ScoreHistory, StrengthBars } from '../ui/Charts'
import { go } from '../ui/nav'
import { Choice, Panel, StatTile } from '../ui/parts'
import { analysisSource } from './Analysis'

export function Stats() {
  const { games: all } = useStore(history)
  const { elo } = useStore(settings)
  const [mode, setMode] = useState<'all' | GameRecord['mode']>('all')
  const [sure, setSure] = useState(false)
  const games = mode === 'all' ? all : all.filter((g) => g.mode === mode)
  const s = summarize(games)

  const open = (game: GameRecord) => {
    const source = new Chess()
    source.loadPgn(game.pgn)
    analysisSource.set({ game: source })
    go('analysis')
  }

  return (
    <>
      <div className="title-row">
        <h1 className="page-title">Statistics</h1>
        <Choice label="Which games" value={mode} options={[['all', 'All games'], ['auto', 'Play For Me'], ['human', 'I played']]} onChange={setMode} />
      </div>
      <div className="tiles">
        <StatTile label="Games played" value={s.games.toLocaleString()} />
        <StatTile label="Wins" value={s.wins.toLocaleString()} />
        <StatTile label="Losses" value={s.losses.toLocaleString()} />
        <StatTile label="Draws" value={s.draws.toLocaleString()} />
        <StatTile label="Average length" value={s.averageMoves === null ? '–' : s.averageMoves.toFixed(0)} note="moves per game" />
        <StatTile label="Average evaluation" value={s.averageEval === null ? '–' : `${s.averageEval > 0 ? '+' : ''}${s.averageEval.toFixed(2)}`} note="pawns, from your side" />
        <StatTile label="Selected strength" value={String(elo)} note="ELO" />
      </div>
      {games.length === 0 ? (
        <Panel>
          <p>No games here yet.</p>
          <p className="muted">Every finished game in this app is counted. Games you stop early are not.</p>
          <button className="primary" onClick={() => go('play')}>Play a game</button>
        </Panel>
      ) : (
        <div className="stat-grid">
          <Panel title="Results"><ResultBar wins={s.wins} draws={s.draws} losses={s.losses} /></Panel>
          <Panel title="Score over time"><ScoreHistory games={games} /></Panel>
          <Panel title="Score by strength"><StrengthBars games={games} /></Panel>
          <Panel title="Recent games" className="recent">
            <div className="scroll-x">
              <table>
                <thead><tr><th>Result</th><th>Opponent</th><th>Moves</th><th>How it ended</th><th>Opening</th><th /></tr></thead>
                <tbody>
                  {games.slice(-25).reverse().map((g) => (
                    <tr key={g.id}>
                      <td><i className={`key ${g.outcome}`} />{{ win: 'Won', loss: 'Lost', draw: 'Drew' }[g.outcome]}</td>
                      <td>{g.opponentElo}</td><td>{g.moves}</td><td>{g.reason}</td><td>{g.opening || '–'}</td>
                      <td><button className="link" onClick={() => open(g)}>Review</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
      {all.length > 0 && (
        <div className="actions end">
          {sure ? (
            <>
              <span>Delete all {all.length} games?</span>
              <button className="stop" onClick={() => { history.set({ games: [] }); setSure(false) }}>Delete</button>
              <button className="ghost" onClick={() => setSure(false)}>Keep them</button>
            </>
          ) : <button className="link" onClick={() => setSure(true)}>Clear statistics</button>}
        </div>
      )}
    </>
  )
}
