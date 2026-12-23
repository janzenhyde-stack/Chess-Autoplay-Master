import { useState } from 'react'
import { formatScore, winChance } from '../core/evaluation'
import type { GameRecord } from '../core/stats'
import type { Score } from '../core/uci'

/** Wins, draws and losses as one bar. Gray in the middle is on purpose: a draw is neither. */
export function ResultBar({ wins, draws, losses }: { wins: number; draws: number; losses: number }) {
  const total = wins + draws + losses
  const parts = [
    { key: 'win', label: 'Wins', count: wins },
    { key: 'draw', label: 'Draws', count: draws },
    { key: 'loss', label: 'Losses', count: losses },
  ]
  return (
    <div className="resultbar">
      <div className="segments" role="img" aria-label={`${wins} wins, ${draws} draws, ${losses} losses`}>
        {parts.filter((p) => p.count > 0).map((p) => (
          <i key={p.key} className={p.key} style={{ flexGrow: p.count }} title={`${p.label}: ${p.count} (${Math.round((p.count / total) * 100)}%)`} />
        ))}
      </div>
      <ul className="legend">
        {parts.map((p) => (
          <li key={p.key}><i className={p.key} />{p.label} <b>{p.count}</b></li>
        ))}
      </ul>
    </div>
  )
}

/** Share of points over the last games, as a running line. */
export function ScoreHistory({ games }: { games: GameRecord[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const WINDOW = 10
  const points = games.map((_, i) => {
    const slice = games.slice(Math.max(0, i - WINDOW + 1), i + 1)
    return slice.reduce((sum, g) => sum + (g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0), 0) / slice.length
  })
  const shown = points.slice(-120)
  const skipped = points.length - shown.length
  const [w, h, left, top, bottom] = [640, 200, 40, 12, 26]
  const x = (i: number) => left + (shown.length < 2 ? 0.5 : i / (shown.length - 1)) * (w - left - 12)
  const y = (v: number) => top + (1 - v) * (h - top - bottom)
  const pick = (clientX: number, box: DOMRect) => {
    const at = ((clientX - box.left) / box.width) * w
    setHover(Math.max(0, Math.min(shown.length - 1, Math.round(((at - left) / (w - left - 12)) * (shown.length - 1)))))
  }
  const active = hover !== null && hover < shown.length ? hover : null
  const record = active === null ? null : games[skipped + active]
  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Score over the last ${WINDOW} games. Now ${Math.round(shown[shown.length - 1] * 100)}%.`}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setHover(null)}
      >
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line className="grid" x1={left} x2={w - 12} y1={y(v)} y2={y(v)} />
            <text className="axis" x={left - 8} y={y(v) + 4} textAnchor="end">{v * 100}%</text>
          </g>
        ))}
        <text className="axis" x={left} y={h - 6}>Game {skipped + 1}</text>
        {games.length > 1 && <text className="axis" x={w - 12} y={h - 6} textAnchor="end">Game {games.length}</text>}
        <polyline className="line" points={shown.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        {shown.length === 1 && <circle className="dot" cx={x(0)} cy={y(shown[0])} r="5" />}
        {active !== null && (
          <g>
            <line className="cross" x1={x(active)} x2={x(active)} y1={top} y2={h - bottom} />
            <circle className="dot" cx={x(active)} cy={y(shown[active])} r="5" />
          </g>
        )}
      </svg>
      <figcaption>
        {record
          ? `Game ${skipped + active! + 1}: ${{ win: 'won', loss: 'lost', draw: 'drew' }[record.outcome]} against ${record.opponentElo}. Running score ${Math.round(shown[active!] * 100)}%.`
          : `Share of points over the last ${WINDOW} games. Point at the line for details.`}
      </figcaption>
    </figure>
  )
}

export function EvalGraph({ scores, current, onPick }: { scores: (Score | null)[]; current: number; onPick: (index: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  if (scores.length < 2) return null
  const [w, h] = [640, 110]
  const values = scores.map((s) => (s ? winChance(s) : 0.5))
  const x = (i: number) => (i / (values.length - 1)) * w
  const y = (v: number) => (1 - v) * h
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  const at = (clientX: number, box: DOMRect) => Math.max(0, Math.min(values.length - 1, Math.round(((clientX - box.left) / box.width) * (values.length - 1))))
  const shown = hover ?? current
  return (
    <figure className="chart evalgraph">
      <svg
        viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Who was better during the game. White is up."
        onPointerMove={(e) => setHover(at(e.clientX, e.currentTarget.getBoundingClientRect()))} onPointerLeave={() => setHover(null)}
        onClick={(e) => onPick(at(e.clientX, e.currentTarget.getBoundingClientRect()))}
      >
        <polygon className="area" points={`0,${h} ${line} ${w},${h}`} />
        <line className="grid" x1="0" x2={w} y1={h / 2} y2={h / 2} />
        <polyline className="line" points={line} />
        {shown >= 0 && <line className="cross" x1={x(shown)} x2={x(shown)} y1="0" y2={h} />}
      </svg>
      <figcaption>{shown >= 0 && scores[shown] ? `After move ${Math.floor(shown / 2) + 1}${shown % 2 ? '…' : '.'} ${formatScore(scores[shown]!)}` : 'White is better when the light area is taller. Tap to jump to a move.'}</figcaption>
    </figure>
  )
}

/** How each strength has done. Bars show share of points. */
export function StrengthBars({ games }: { games: GameRecord[] }) {
  const groups = new Map<number, { points: number; count: number }>()
  for (const g of games) {
    if (g.elo === null) continue
    const band = Math.floor(g.elo / 400) * 400
    const group = groups.get(band) ?? { points: 0, count: 0 }
    group.points += g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0
    group.count++
    groups.set(band, group)
  }
  if (groups.size === 0) return <p className="muted">Shows up after your first Play For Me game.</p>
  return (
    <table className="bars">
      <thead><tr><th>ELO</th><th>Score</th><th>Games</th></tr></thead>
      <tbody>
        {[...groups].sort((a, b) => a[0] - b[0]).map(([band, { points, count }]) => {
          const share = Math.round((points / count) * 100)
          return (
            <tr key={band} title={`${points} points from ${count} games`}>
              <th scope="row">{Math.max(100, band)}–{Math.min(3200, band + 399)}</th>
              <td><i style={{ width: `${share}%` }} /><span>{share}%</span></td>
              <td>{count}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
