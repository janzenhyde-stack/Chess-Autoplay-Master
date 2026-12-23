import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import { useStore } from '../core/store'
import { BOARD_THEMES, settings } from '../core/settings'
import { Piece } from './pieces'

interface Props {
  fen: string
  flipped?: boolean
  lastMove?: [string, string] | null
  /** UCI moves drawn as arrows. */
  arrows?: { move: string; kind: 'chosen' | 'hint' }[]
  /** Whose pieces can be moved. Leave out for a board that is only for looking. */
  movable?: Color | 'both'
  onMove?: (uci: string) => void
  label?: string
}

const FILES = 'abcdefgh'
const DARK = Array.from({ length: 64 }, (_, i) => [i % 8, i >> 3]).filter(([x, y]) => (x + y) % 2).map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')

function spot(square: string, flipped: boolean): { x: number; y: number } {
  const file = FILES.indexOf(square[0])
  const rank = Number(square[1]) - 1
  return flipped ? { x: 7 - file, y: rank } : { x: file, y: 7 - rank }
}

function readFen(fen: string): Map<string, string> {
  const result = new Map<string, string>()
  fen.split(' ')[0].split('/').forEach((row, y) => {
    let x = 0
    for (const char of row) {
      if (/\d/.test(char)) x += Number(char)
      else {
        const lower = char.toLowerCase()
        result.set(FILES[x] + (8 - y), (char === lower ? 'b' : 'w') + lower)
        x++
      }
    }
  })
  return result
}

interface Tracked {
  id: number
  code: string
  square: string
}

/** Gives every piece a lasting id, so a move slides one piece instead of redrawing the board. */
function track(old: Tracked[], next: Map<string, string>, newId: () => number): Tracked[] {
  const left = new Map(next)
  const kept: Tracked[] = []
  const loose: Tracked[] = []
  for (const piece of old) {
    if (left.get(piece.square) === piece.code) {
      kept.push(piece)
      left.delete(piece.square)
    } else loose.push(piece)
  }
  for (const [square, code] of left) {
    const at = loose.findIndex((p) => p.code === code)
    if (at >= 0) kept.push({ ...loose.splice(at, 1)[0], square })
    else kept.push({ id: newId(), code, square })
  }
  // A steady order keeps the browser from restarting the slide.
  return kept.sort((a, b) => a.id - b.id)
}

export function Board({ fen, flipped = false, lastMove, arrows = [], movable, onMove, label = 'Chessboard' }: Props) {
  const { boardTheme, pieceStyle, coordinates, animations } = useStore(settings)
  const theme = BOARD_THEMES[boardTheme]
  const root = useRef<HTMLDivElement>(null)
  const memory = useRef<{ fen: string; pieces: Tracked[]; next: number }>({ fen: '', pieces: [], next: 1 })
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ square: string; x: number; y: number; moved: boolean } | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)

  const pieces = useMemo(() => {
    const m = memory.current
    if (m.fen !== fen) {
      m.pieces = track(m.pieces, readFen(fen), () => m.next++)
      m.fen = fen
    }
    return m.pieces
  }, [fen])

  const game = useMemo(() => new Chess(fen), [fen])
  const turn = game.turn()
  const checked = game.inCheck() ? game.findPiece({ type: 'k', color: turn })[0] : null
  const canMove = movable !== undefined && (movable === 'both' || movable === turn)
  const targets = useMemo(
    () => (selected && canMove ? game.moves({ square: selected as Square, verbose: true }) : []),
    [selected, canMove, game],
  )

  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setPromotion(null)
  }, [fen])

  const squareAt = (event: PointerEvent): string | null => {
    const box = root.current!.getBoundingClientRect()
    const x = Math.floor(((event.clientX - box.left) / box.width) * 8)
    const y = Math.floor(((event.clientY - box.top) / box.height) * 8)
    if (x < 0 || x > 7 || y < 0 || y > 7) return null
    return flipped ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y)
  }

  const attempt = (from: string, to: string): boolean => {
    const options = game.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to)
    if (options.length === 0) return false
    if (options.length > 1) setPromotion({ from, to })
    else onMove?.(options[0].lan)
    setSelected(null)
    return true
  }

  const mine = (square: string) => pieces.some((p) => p.square === square && p.code[0] === turn)

  const down = (event: PointerEvent) => {
    if (!canMove || promotion) return
    const square = squareAt(event)
    if (!square) return
    if (selected && selected !== square && attempt(selected, square)) return
    if (!mine(square)) return setSelected(null)
    event.currentTarget.setPointerCapture(event.pointerId)
    setSelected(square)
    setDrag({ square, x: event.clientX, y: event.clientY, moved: false })
  }

  const move = (event: PointerEvent) => {
    if (!drag) return
    const far = drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5
    if (far) setDrag({ square: drag.square, x: event.clientX, y: event.clientY, moved: true })
  }

  const up = (event: PointerEvent) => {
    if (!drag) return
    const square = squareAt(event)
    if (drag.moved && square && square !== drag.square) attempt(drag.square, square)
    setDrag(null)
  }

  const box = drag?.moved ? root.current?.getBoundingClientRect() : undefined
  const side = flipped ? 'b' : 'w'

  return (
    <div
      ref={root}
      className={`board ${animations ? 'animated' : ''} ${canMove ? 'live' : ''}`}
      style={{ '--sq-light': theme.light, '--sq-dark': theme.dark } as React.CSSProperties}
      role="img"
      aria-label={`${label}. ${turn === 'w' ? 'White' : 'Black'} to move.`}
      data-fen={fen}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
    >
      <svg className="squares" viewBox="0 0 8 8" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
        <path d={DARK} />
      </svg>
      {lastMove?.map((square) => <Mark key={'l' + square} square={square} flipped={flipped} kind="last" />)}
      {selected && <Mark square={selected} flipped={flipped} kind="picked" />}
      {checked && <Mark square={checked} flipped={flipped} kind="check" />}
      {coordinates &&
        Array.from({ length: 8 }, (_, i) => (
          <span key={i}>
            <i className={`coord rank ${i % 2 ? 'on-dark' : 'on-light'}`} style={{ top: `${i * 12.5}%` }}>
              {side === 'w' ? 8 - i : i + 1}
            </i>
            <i className={`coord file ${i % 2 ? 'on-light' : 'on-dark'}`} style={{ left: `${i * 12.5}%` }}>
              {side === 'w' ? FILES[i] : FILES[7 - i]}
            </i>
          </span>
        ))}
      {pieces.map((piece) => {
        const { x, y } = spot(piece.square, flipped)
        const held = box && drag?.square === piece.square
        const at = held
          ? `translate(${((drag.x - box.left) / box.width) * 800 - 50}%, ${((drag.y - box.top) / box.height) * 800 - 50}%)`
          : `translate(${x * 100}%, ${y * 100}%)`
        return (
          <div key={piece.id} className={`piece ${held ? 'held' : ''}`} style={{ transform: at }} data-square={piece.square} data-piece={piece.code}>
            <Piece code={piece.code} style={pieceStyle} />
          </div>
        )
      })}
      {[...new Set(targets.map((t) => t.to))].map((square) => (
        <Mark key={'t' + square} square={square} flipped={flipped} kind={readFen(fen).has(square) ? 'take' : 'target'} />
      ))}
      {arrows.length > 0 && (
        <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
          {arrows.map(({ move: uci, kind }) => {
            const a = spot(uci.slice(0, 2), flipped)
            const b = spot(uci.slice(2, 4), flipped)
            const [dx, dy] = [b.x - a.x, b.y - a.y]
            const length = Math.hypot(dx, dy)
            const [ux, uy] = [dx / length, dy / length]
            const [ex, ey] = [b.x + 0.5 - ux * 0.12, b.y + 0.5 - uy * 0.12]
            const [nx, ny] = [ex - ux * 0.36, ey - uy * 0.36]
            return (
              <g key={kind + uci} className={`arrow ${kind}`}>
                <line x1={a.x + 0.5 + ux * 0.28} y1={a.y + 0.5 + uy * 0.28} x2={nx} y2={ny} />
                <polygon points={`${ex},${ey} ${nx - uy * 0.21},${ny + ux * 0.21} ${nx + uy * 0.21},${ny - ux * 0.21}`} />
              </g>
            )
          })}
        </svg>
      )}
      {promotion && (
        <div className="promotion" onPointerDown={(e) => e.stopPropagation()}>
          {['q', 'r', 'b', 'n'].map((type) => (
            <button key={type} aria-label={`Promote to ${{ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[type]}`} onClick={() => onMove?.(promotion.from + promotion.to + type)}>
              <Piece code={turn + type} style={pieceStyle} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Mark({ square, flipped, kind }: { square: string; flipped: boolean; kind: string }) {
  const { x, y } = spot(square, flipped)
  return <div className={`mark ${kind}`} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }} />
}
