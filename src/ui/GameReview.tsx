import { useEffect, useMemo, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import { useStore } from '../core/store'
import { forWhite, type Grade } from '../core/evaluation'
import { startMatch } from '../core/match'
import { endgameOf, endingOf, findOpening, sanLine } from '../core/rules'
import { settings } from '../core/settings'
import type { Score } from '../core/uci'
import { Board } from './Board'
import { EvalGraph } from './Charts'
import { go } from './nav'
import { EvalBar, EvalText, Icon, MoveList, Panel, Thinking, Toggle } from './parts'
import { useLiveAnalysis, useReview } from './useReview'

const GRADES: Record<Grade, string> = { best: 'Best', good: 'Good', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' }

/** Steps through a game or a position, with live analysis and a full review. */
export function GameReview({ source, startFlipped = false, stopSignal = 0, live, onLive, footer }: {
  source: Chess
  startFlipped?: boolean
  /** Changes when a STOP button elsewhere is pressed. */
  stopSignal?: number
  live: boolean
  onLive: (on: boolean) => void
  footer?: React.ReactNode
}) {
  const config = useStore(settings)
  const [flipped, setFlipped] = useState(startFlipped)
  const [at, setAt] = useState(-1)
  /** Moves tried out on the board, away from the real game. */
  const [tried, setTried] = useState<Move[]>([])
  const played = useMemo(() => source.history({ verbose: true }), [source])
  const start = played.length ? played[0].before : source.fen()
  const { review, progress, error, start: begin, stop } = useReview(source)

  useEffect(() => {
    setAt(-1)
    setTried([])
    setFlipped(startFlipped)
  }, [source, startFlipped])
  useEffect(() => {
    if (stopSignal) stop()
  }, [stopSignal])

  const current = tried.length ? tried[tried.length - 1] : at >= 0 ? played[at] : null
  const fen = current ? current.after : start
  const ending = useMemo(() => endingOf(new Chess(fen)), [fen])
  const analysis = useLiveAnalysis(fen, live && !progress, config.analysisDepth, config.analysisLines)
  const reviewed = review && tried.length === 0 && at >= 0 ? review.moves[at] : null
  const turn = fen.split(' ')[1] as 'w' | 'b'
  const mate: Score | null = ending.over ? (ending.winner ? { type: 'mate', value: ending.winner === 'w' ? 1 : -1 } : { type: 'cp', value: 0 }) : null
  const score = mate ?? (analysis.lines[0] ? forWhite(analysis.lines[0].score, turn) : (reviewed?.score ?? null))
  const suggestion = analysis.lines[0]?.pv[0]
  const opening = useMemo(() => findOpening([start, ...played.slice(0, at + 1).map((m) => m.after), ...tried.map((m) => m.after)]), [start, played, at, tried])
  const endgame = endgameOf(fen)

  const jump = (index: number) => {
    setTried([])
    setAt(Math.max(-1, Math.min(played.length - 1, index)))
  }
  const back = () => (tried.length ? setTried(tried.slice(0, -1)) : jump(at - 1))

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return
      if (event.key === 'ArrowLeft') back()
      if (event.key === 'ArrowRight' && !tried.length) jump(at + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const tryMove = (uci: string) => {
    if (!tried.length && played[at + 1]?.lan === uci) return jump(at + 1)
    const move = new Chess(fen).move(uci)
    setTried([...tried, move])
  }

  const practice = () => {
    void startMatch({ mode: 'auto', startFen: fen })
    go('play')
  }

  const count = (color: 'w' | 'b', kind: Grade) => review!.moves.filter((m) => m.color === color && m.grade === kind).length

  return (
    <div className="game-page">
      <div className="board-col">
        <div className="board-row">
          <EvalBar score={score} flipped={flipped} />
          <Board
            fen={fen} flipped={flipped} movable="both" onMove={tryMove}
            lastMove={current ? [current.from, current.to] : null}
            arrows={live && suggestion ? [{ move: suggestion, kind: 'hint' }] : []}
          />
        </div>
        <div className="stepper">
          <button className="icon-button" aria-label="First move" disabled={at < 0 && !tried.length} onClick={() => jump(-1)}><Icon name="first" /></button>
          <button className="icon-button" aria-label="Back one move" disabled={at < 0 && !tried.length} onClick={back}><Icon name="back" /></button>
          <button className="icon-button" aria-label="Next move" disabled={tried.length > 0 || at >= played.length - 1} onClick={() => jump(at + 1)}><Icon name="next" /></button>
          <button className="icon-button" aria-label="Last move" disabled={tried.length > 0 || at >= played.length - 1} onClick={() => jump(played.length - 1)}><Icon name="last" /></button>
          <button className="icon-button" aria-label="Flip the board" onClick={() => setFlipped(!flipped)}><Icon name="flip" /></button>
        </div>
        {review && <EvalGraph scores={review.moves.map((m) => m.score)} current={tried.length ? -1 : at} onPick={jump} />}
      </div>

      <div className="side-col">
        <Panel>
          <EvalText score={score} />
          {ending.over && <p className="status">{ending.reason}</p>}
          <Toggle label="Analyze this position" hint={`Depth ${config.analysisDepth}, best ${config.analysisLines} moves`} value={live} onChange={onLive} />
          {live && !ending.over && (
            <>
              {suggestion && <p className="suggest">Suggested move <b>{sanLine(fen, [suggestion])}</b></p>}
              <Thinking lines={analysis.lines} fen={fen} empty={progress ? 'Waiting for the review to finish.' : 'Thinking'} />
            </>
          )}
          {analysis.error && <p className="error" role="alert">{analysis.error}</p>}
        </Panel>

        {played.length > 0 && (
          <Panel title="Game review">
            {progress ? (
              <>
                <progress max={progress.total} value={progress.done} />
                <p className="muted">Checking move {Math.min(progress.done + 1, progress.total)} of {progress.total}</p>
                <button className="stop" onClick={stop}><Icon name="stop" />STOP</button>
              </>
            ) : review ? (
              <>
                <table className="review">
                  <thead><tr><th /><th>White</th><th>Black</th></tr></thead>
                  <tbody>
                    <tr><th scope="row">Accuracy</th>{(['w', 'b'] as const).map((c) => <td key={c}>{review.accuracy[c] === null ? '–' : `${review.accuracy[c]!.toFixed(0)}%`}</td>)}</tr>
                    {(['inaccuracy', 'mistake', 'blunder'] as Grade[]).map((g) => (
                      <tr key={g}><th scope="row"><i className={`grade ${g}`} />{{ inaccuracy: 'Inaccuracies', mistake: 'Mistakes', blunder: 'Blunders', best: '', good: '' }[g]}</th><td>{count('w', g)}</td><td>{count('b', g)}</td></tr>
                    ))}
                  </tbody>
                </table>
                {reviewed && (
                  <p className="suggest">
                    <i className={`grade ${reviewed.grade}`} /><b>{reviewed.san}</b> {GRADES[reviewed.grade].toLowerCase()}.
                    {reviewed.best && reviewed.grade !== 'best' && <> Better was <b>{sanLine(played[at].before, [reviewed.best])}</b></>}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="muted">Finds the mistakes and what was better.</p>
                <button className="primary" onClick={() => void begin()}>START ANALYSIS</button>
              </>
            )}
            {error && <p className="error" role="alert">{error}</p>}
          </Panel>
        )}

        <Panel title="Moves">
          {opening && <p className="muted">{opening.eco} {opening.name}</p>}
          {endgame && <p className="endgame"><b>{endgame.name}.</b> {endgame.tip}</p>}
          {played.length > 0
            ? <MoveList moves={played.map((m) => m.san)} startFen={start} current={tried.length ? -1 : at} onPick={jump} grades={review?.moves.map((m) => m.grade)} />
            : <p className="muted">Move the pieces to try things out.</p>}
          {tried.length > 0 && <p className="suggest">Trying: {sanLine(tried[0].before, tried.map((m) => m.lan), 20)}</p>}
        </Panel>

        <Panel title="Practice from here">
          <p className="muted">Your player takes over for the side to move, on this app's own board.</p>
          <button className="ghost" disabled={ending.over} onClick={practice}><Icon name="go" />PLAY FOR ME (PRACTICE MODE)</button>
          <details><summary>Position as text</summary><code className="fen">{fen}</code></details>
        </Panel>
        {footer}
      </div>
    </div>
  )
}
