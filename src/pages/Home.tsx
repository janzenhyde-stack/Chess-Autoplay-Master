import { useStore } from '../core/store'
import { match } from '../core/match'
import { settings } from '../core/settings'
import { history, summarize } from '../core/stats'
import { Board } from '../ui/Board'
import { ResultBar } from '../ui/Charts'
import { go } from '../ui/nav'
import { EnginePill, Icon, Panel, StatTile, StrengthPicker } from '../ui/parts'
import { PlayButtons, Players, statusText } from '../ui/PlayControls'

export function Home() {
  const state = useStore(match)
  const { games } = useStore(history)
  const { elo } = useStore(settings)
  const total = summarize(games)
  return (
    <div className="home">
      <div className="home-board">
        <Players side="top" />
        <Board
          fen={state.fen} flipped={state.ourColor === 'b'} lastMove={state.lastMove} label="Board preview"
          arrows={state.chosen ? [{ move: state.chosen, kind: 'chosen' }] : []}
        />
        <Players side="bottom" />
        <button className="link wide" onClick={() => go('play')}>Open the full game view</button>
      </div>
      <div className="home-side">
        <div className="brand-line">
          <h1>Chess Autoplay Master</h1>
          <EnginePill />
        </div>
        <Panel title="Playing strength">
          <StrengthPicker />
        </Panel>
        <div className="launch">
          <PlayButtons />
          <p className="status" role="status">{statusText(state)}</p>
          <p className="muted">Plays game after game on this board at about {elo} ELO until you press stop.</p>
        </div>
        <Panel title="Your games" extra={<button className="link" onClick={() => go('stats')}>All statistics</button>}>
          <div className="tiles three">
            <StatTile label="Played" value={String(total.games)} />
            <StatTile label="Score" value={total.score === null ? '–' : `${Math.round(total.score * 100)}%`} />
            <StatTile label="Win streak" value={String(total.streak)} />
          </div>
          {total.games > 0
            ? <ResultBar wins={total.wins} draws={total.draws} losses={total.losses} />
            : <p className="muted">Your results show up here after the first game.</p>}
        </Panel>
        <button className="ghost settings-link" onClick={() => go('settings')}><Icon name="settings" />Settings</button>
      </div>
    </div>
  )
}
