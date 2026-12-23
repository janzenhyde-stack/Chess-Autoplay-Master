import { useState } from 'react'
import { useStore } from '../core/store'
import { humanMove, isRunning, match, startMatch } from '../core/match'
import { checkFen, endgameOf } from '../core/rules'
import { settings } from '../core/settings'
import { Board } from '../ui/Board'
import { Choice, EvalBar, EvalText, Icon, MoveList, OpponentPicker, Panel, Slider, StatTile, StrengthPicker, Thinking, Toggle } from '../ui/parts'
import { PlayButtons, Players, statusText } from '../ui/PlayControls'

export function Play() {
  const state = useStore(match)
  const config = useStore(settings)
  const [flip, setFlip] = useState(false)
  const [mode, setMode] = useState<'auto' | 'human'>(state.mode)
  const [color, setColor] = useState<'w' | 'b'>('w')
  const [fen, setFen] = useState('')
  const [fenError, setFenError] = useState('')
  const running = isRunning(state.phase)
  const score = state.evals.findLast((e) => e !== null) ?? null
  const flipped = (state.ourColor === 'b') !== flip
  const endgame = endgameOf(state.fen)
  const { session } = state

  const startFromFen = () => {
    const checked = checkFen(fen)
    if ('error' in checked) return setFenError(checked.error)
    if (checked.game.isGameOver()) return setFenError('The game is already over in that position.')
    setFenError('')
    void startMatch({ mode, startFen: checked.game.fen() })
  }

  return (
    <div className="game-page">
      <div className="board-col">
        <Players side={flip ? 'bottom' : 'top'} />
        <div className="board-row">
          <EvalBar score={score} flipped={flipped} />
          <Board
            fen={state.fen} flipped={flipped} lastMove={state.lastMove}
            arrows={state.chosen ? [{ move: state.chosen, kind: 'chosen' }] : []}
            movable={state.phase === 'human' ? state.ourColor : undefined} onMove={humanMove}
          />
        </div>
        <Players side={flip ? 'top' : 'bottom'} />
      </div>

      <div className="side-col">
        <Panel>
          <div className="status-row">
            <p className="status" role="status">{statusText(state)}</p>
            <button className="icon-button" aria-label="Flip the board" onClick={() => setFlip(!flip)}><Icon name="flip" /></button>
          </div>
          {running || mode === 'auto'
            ? <PlayButtons />
            : <div className="actions"><button className="primary big" onClick={() => void startMatch({ mode: 'human', color })}><Icon name="go" />Start game</button></div>}
          {session.games > 0 && (
            <p className="muted">This session: {session.wins} won, {session.draws} drawn, {session.losses} lost</p>
          )}
        </Panel>

        {!running && (
          <Panel title="Next game">
            <Choice label="Who plays" value={mode} options={[['auto', 'Plays for me'], ['human', 'I play']]} onChange={setMode} />
            {mode === 'human' ? (
              <>
                <div className="row"><span>My color</span><Choice label="My color" value={color} options={[['w', 'White'], ['b', 'Black']]} onChange={setColor} /></div>
                <p className="muted">Stockfish uses the opponent strength below.</p>
              </>
            ) : <StrengthPicker />}
            <h3>Opponent</h3>
            <OpponentPicker />
            <Slider label="Thinking time" value={config.moveTimeMs} min={50} max={5000} step={50} format={(v) => `${(v / 1000).toFixed(2)} s`} onChange={(moveTimeMs) => settings.set({ moveTimeMs })} />
            {mode === 'auto' && <Toggle label="Ask before each move" hint="Shows the move and waits for you" value={config.confirmMoves} onChange={(confirmMoves) => settings.set({ confirmMoves })} />}
            <h3>Start from a position</h3>
            <div className="field">
              <input value={fen} placeholder="Paste a FEN" aria-label="FEN" spellCheck={false} onChange={(e) => { setFen(e.target.value); setFenError('') }} />
              <button className="ghost" disabled={!fen.trim()} onClick={startFromFen}>Play it</button>
            </div>
            {fenError && <p className="error" role="alert">{fenError}</p>}
          </Panel>
        )}

        <Panel title="Engine thinking">
          <EvalText score={score} />
          <Thinking lines={state.lines} fen={state.linesFen} empty={state.phase === 'human' ? 'Waiting for your move.' : 'The engine shows its ideas here while it plays.'} />
        </Panel>

        <Panel title="Moves">
          <p className="muted">{state.opening || (state.startFen ? 'Started from your position' : 'Opening not named yet')}</p>
          {endgame && state.moves.length > 0 && <p className="endgame"><b>{endgame.name}.</b> {endgame.tip}</p>}
          {state.moves.length > 0 && <MoveList moves={state.moves} startFen={state.startFen} />}
        </Panel>

        <div className="tiles three">
          <StatTile label="Games" value={String(session.games)} note="this session" />
          <StatTile label="Move" value={String(Math.ceil(state.moves.length / 2))} />
          <StatTile label="Opponent" value={String(state.opponentElo)} />
        </div>
      </div>
    </div>
  )
}
