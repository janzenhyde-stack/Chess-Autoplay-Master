import { useStore } from '../core/store'
import { canResume, confirmMove, isRunning, match, resign, startMatch, stopMatch, type MatchState } from '../core/match'
import { sanLine } from '../core/rules'
import { Icon } from './parts'

export function PlayButtons({ onStart }: { onStart?: () => void }) {
  const { phase, mode } = useStore(match)
  if (isRunning(phase)) {
    return (
      <div className="actions">
        <button className="stop" onClick={stopMatch}><Icon name="stop" />STOP</button>
        {phase === 'confirm' && <button className="primary" onClick={confirmMove}>Play this move</button>}
        {mode === 'human' && <button className="ghost" onClick={resign}>Resign</button>}
      </div>
    )
  }
  return (
    <div className="actions">
      <button className="primary big" onClick={() => { onStart?.(); void startMatch({ mode: 'auto' }) }}><Icon name="go" />PLAY FOR ME</button>
      {canResume() && <button className="ghost" onClick={() => void startMatch({ mode, resume: true })}>Resume game</button>}
    </div>
  )
}

export function statusText(state: MatchState): string {
  const { phase, mode, ourColor, fen, chosen, result, error } = state
  const turn = fen.split(' ')[1]
  const who = mode === 'human' ? 'Stockfish' : turn === ourColor ? 'Your player' : 'The opponent'
  if (result) return result
  switch (phase) {
    case 'idle': return 'Ready when you are'
    case 'thinking': return `${who} is thinking`
    case 'showing': return chosen ? `${who} picked ${sanLine(fen, [chosen])}` : 'Next game coming up'
    case 'confirm': return `Suggested move: ${chosen ? sanLine(fen, [chosen]) : ''}`
    case 'human': return 'Your move'
    case 'stopped': return 'Stopped'
    case 'error': return error
    case 'finished': return 'Game over'
  }
}

export function Players({ side }: { side: 'top' | 'bottom' }) {
  const state = useStore(match)
  const ours = side === 'bottom'
  const color = ours === (state.ourColor === 'w') ? 'w' : 'b'
  const name = ours ? (state.mode === 'human' ? 'You' : 'Your player') : 'Stockfish'
  const elo = ours ? (state.mode === 'human' ? '' : state.ourElo) : state.opponentElo
  const active = isRunning(state.phase) && !state.result && state.fen.split(' ')[1] === color
  return (
    <div className={`player ${active ? 'active' : ''}`}>
      <i className={color} />
      <b>{name}</b>
      <span>{elo}</span>
    </div>
  )
}
