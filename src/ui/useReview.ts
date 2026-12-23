import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { getEngine, restartEngine } from '../core/engines'
import { reviewGame, type Review } from '../core/review'
import { settings } from '../core/settings'
import type { Line, UciEngine } from '../core/uci'

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.')

async function healthyEngine(broken: boolean): Promise<UciEngine> {
  return broken ? restartEngine('analysis') : getEngine('analysis')
}

/** Reviews a whole game, with progress and a stop button. */
export function useReview(source: Chess | null) {
  const [review, setReview] = useState<Review | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const token = useRef(0)

  const stop = () => {
    token.current++
    setProgress(null)
    getEngine('analysis').then((engine) => engine.stop()).catch(() => undefined)
  }

  useEffect(() => {
    setReview(null)
    setError('')
    return () => {
      if (token.current) stop()
    }
  }, [source])

  const start = async () => {
    if (!source) return
    const id = ++token.current
    const hadError = error !== ''
    setError('')
    setReview(null)
    setProgress({ done: 0, total: source.history().length + 1 })
    try {
      const engine = await healthyEngine(hadError)
      // Gives live analysis a moment to let go of the engine, or its stop would end this review.
      await new Promise((done) => setTimeout(done, 60))
      if (id !== token.current) return
      engine.stop()
      const result = await reviewGame(engine, source, Math.min(settings.get().analysisDepth, 14), (done, total) => {
        if (id === token.current) setProgress({ done, total })
      })
      if (id === token.current) setReview(result)
    } catch (e) {
      if (id === token.current) setError(message(e))
    } finally {
      if (id === token.current) setProgress(null)
    }
  }

  return { review, progress, error, start, stop }
}

/** Keeps analyzing whatever position is shown, while it is switched on. */
export function useLiveAnalysis(fen: string, on: boolean, depth: number, lineCount: number) {
  const [lines, setLines] = useState<{ fen: string; lines: Line[]; done: boolean }>({ fen, lines: [], done: false })
  const [error, setError] = useState('')
  const failed = useRef(false)

  useEffect(() => {
    if (!on || new Chess(fen).isGameOver()) return
    let live = true
    let engine: UciEngine | null = null
    let drawn = 0
    healthyEngine(failed.current)
      .then(async (ready) => {
        if (!live) return
        failed.current = false
        engine = ready
        setError('')
        const result = await ready.search({
          fen,
          limits: { depth },
          multiPv: lineCount,
          onUpdate: (found) => {
            const now = performance.now()
            if (!live || now - drawn < 80) return
            drawn = now
            setLines({ fen, lines: found, done: false })
          },
        })
        if (live && !result.stopped) setLines({ fen, lines: result.lines, done: true })
      })
      .catch((e) => {
        failed.current = true
        if (live) setError(message(e))
      })
    return () => {
      live = false
      engine?.stop()
    }
  }, [fen, on, depth, lineCount])

  return { lines: lines.fen === fen ? lines.lines : [], done: lines.fen === fen && lines.done, error }
}
