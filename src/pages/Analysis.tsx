import { useState } from 'react'
import { Chess } from 'chess.js'
import { readPosition } from '../core/rules'
import { Store, useStore } from '../core/store'
import { GameReview } from '../ui/GameReview'
import { Panel } from '../ui/parts'

/** Kept outside the page, so it is still there when you come back. */
export const analysisSource = new Store<{ game: Chess; live: boolean }>({ game: new Chess(), live: false })

export function Analysis() {
  const { game, live } = useStore(analysisSource)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const loadText = () => {
    const result = readPosition(text)
    if ('error' in result) return setError(result.error)
    setError('')
    setText('')
    analysisSource.set({ game: result.game })
  }
  return (
    <>
      <h1 className="page-title">Analysis</h1>
      <GameReview
        source={game} live={live} onLive={(on) => analysisSource.set({ live: on })}
        footer={
          <Panel title="Load a game or position">
            <textarea rows={4} value={text} placeholder="Paste a PGN or a FEN" aria-label="PGN or FEN" spellCheck={false} onChange={(e) => { setText(e.target.value); setError('') }} />
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions">
              <button className="ghost" disabled={!text.trim()} onClick={loadText}>Load</button>
              <button className="link" onClick={() => analysisSource.set({ game: new Chess() })}>Clear the board</button>
            </div>
          </Panel>
        }
      />
    </>
  )
}
