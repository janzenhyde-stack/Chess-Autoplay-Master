import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../core/store'
import { describe, formatScore, forWhite, winChance } from '../core/evaluation'
import { engineStatus, restartEngine } from '../core/engines'
import { sanLine } from '../core/rules'
import { settings, type OpponentMode } from '../core/settings'
import { clampElo, MAX_ELO, MIN_ELO, PRESETS, presetFor } from '../core/strength'
import type { Line, Score } from '../core/uci'

const ICONS: Record<string, string> = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  play: 'M8 20h8M9 17h6M10 17c1-3 1-5 0-7h4c-1 2-1 4 0 7M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  analysis: 'M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500 20 20M8 11l2 2 3-4',
  games: 'M5 4h11l3 3v13H5zM8 10h8M8 14h8M8 17h5',
  stats: 'M5 20V12M10 20V5M15 20v-6M20 20V9',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  go: 'M8 5l11 7-11 7z',
  stop: 'M7 7h10v10H7z',
  flip: 'M7 4v13M4 14l3 3 3-3M17 20V7M14 10l3-3 3 3',
  first: 'M7 6v12M18 6l-7 6 7 6z',
  back: 'M15 6l-7 6 7 6z',
  next: 'M9 6l7 6-7 6z',
  last: 'M17 6v12M6 6l7 6-7 6z',
  close: 'M6 6l12 12M18 6L6 18',
}

export function Icon({ name }: { name: string }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

export function Panel({ title, extra, children, className = '' }: { title?: string; extra?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || extra) && (
        <header className="panel-head">
          {title && <h2>{title}</h2>}
          {extra}
        </header>
      )}
      {children}
    </section>
  )
}

export function EnginePill() {
  const { state, name, error } = useStore(engineStatus)
  const text = { off: 'Engine off', loading: 'Starting engine', ready: name, error: 'Engine problem' }[state]
  return (
    <span className={`pill ${state}`} title={error || text}>
      <i />
      {text}
      {state === 'error' && <button className="link" onClick={() => restartEngine('play').catch(() => undefined)}>Restart</button>}
    </span>
  )
}

export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="row toggle">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

export function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format: (value: number) => string; onChange: (value: number) => void }) {
  return (
    <div className="row slider">
      <span>{label}</span>
      <output>{format(value)}</output>
      <input
        type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={format(value)}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

/** A number box that lets you finish typing before it corrects you. */
export function EloInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => {
    const elo = text.trim() ? clampElo(Number(text)) : value
    setText(String(elo))
    if (elo !== value) onChange(elo)
  }
  return (
    <input
      className="elo-input" inputMode="numeric" aria-label={label} value={text} maxLength={4}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onFocus={(e) => e.currentTarget.select()}
    />
  )
}

export function StrengthPicker() {
  const config = useStore(settings)
  const active = presetFor(config.elo)
  return (
    <div className="strength">
      <div className="strength-top">
        <EloInput value={config.elo} label="Playing strength" onChange={(elo) => settings.set({ elo })} />
        <span className="strength-name">{active.name}</span>
      </div>
      <input
        className="big-range" type="range" min={MIN_ELO} max={MAX_ELO} step={10} value={config.elo} aria-label="Playing strength"
        style={{ '--fill': `${((config.elo - MIN_ELO) / (MAX_ELO - MIN_ELO)) * 100}%` } as React.CSSProperties}
        onChange={(e) => settings.set({ elo: Number(e.target.value) })}
      />
      <div className="presets">
        {PRESETS.map((preset) => (
          <button key={preset.name} aria-pressed={preset === active} title={`${preset.from} to ${preset.to}`} onClick={() => settings.set({ elo: preset.elo })}>
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  )
}

export function OpponentPicker() {
  const { opponentMode, opponentElo } = useStore(settings)
  return (
    <div className="opponent">
      <Choice<OpponentMode>
        label="Opponent" value={opponentMode}
        options={[['same', 'Same strength'], ['fixed', 'Fixed'], ['ladder', 'Ladder']]}
        onChange={(mode) => settings.set({ opponentMode: mode })}
      />
      {opponentMode !== 'same' && (
        <div className="row">
          <span>
            {opponentMode === 'fixed' ? 'Opponent ELO' : 'Ladder starts at'}
            {opponentMode === 'ladder' && <small>Goes up 100 after a win and down 100 after a loss</small>}
          </span>
          <EloInput value={opponentElo} label="Opponent ELO" onChange={(elo) => settings.set({ opponentElo: elo })} />
        </div>
      )}
    </div>
  )
}

export function EvalBar({ score, flipped }: { score: Score | null; flipped?: boolean }) {
  const white = score ? winChance(score) : 0.5
  return (
    <div className={`evalbar ${flipped ? 'flipped' : ''}`} role="meter" aria-label="Evaluation" aria-valuenow={Math.round(white * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ '--white': white } as React.CSSProperties} />
    </div>
  )
}

export function Thinking({ lines, fen, empty }: { lines: Line[]; fen: string; empty: string }) {
  if (lines.length === 0) return <p className="muted">{empty}</p>
  const turn = fen.split(' ')[1] as 'w' | 'b'
  const top = lines[0]
  const speed = top.nps > 0 ? `${Math.round(top.nps / 1000).toLocaleString()}k positions a second` : ''
  return (
    <div className="thinking">
      <p className="muted">
        Depth {top.depth}
        {speed && ` · ${speed}`}
      </p>
      <ol>
        {lines.slice(0, 5).map((line) => (
          <li key={line.rank}>
            <b>{formatScore(forWhite(line.score, turn))}</b>
            <span>{sanLine(fen, line.pv)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function EvalText({ score }: { score: Score | null }) {
  return (
    <div className="evaltext">
      <b>{score ? formatScore(score) : '0.00'}</b>
      <span>{score ? describe(score) : 'No evaluation yet'}</span>
    </div>
  )
}

export function MoveList({ moves, startFen, current, onPick, grades }: { moves: string[]; startFen?: string | null; current?: number; onPick?: (index: number) => void; grades?: (string | undefined)[] }) {
  const parts = (startFen ?? '').split(' ')
  const offset = parts[1] === 'b' ? 1 : 0
  const first = Number(parts[5]) || 1
  const rows: { number: number; cells: (number | null)[] }[] = []
  moves.forEach((_, i) => {
    const at = i + offset
    const row = Math.floor(at / 2)
    rows[row] ??= { number: first + row, cells: [null, null] }
    rows[row].cells[at % 2] = i
  })
  const active = current ?? moves.length - 1
  return (
    <ol className="moves" ref={(list) => {
      const cell = list?.querySelector<HTMLElement>('[aria-current="true"]')
      // Scrolls the list only, never the page.
      if (list && cell) list.scrollTop = cell.offsetTop - list.clientHeight / 2
    }}>
      {rows.map((row) => (
        <li key={row.number}>
          <span>{row.number}.</span>
          {row.cells.map((i, side) =>
            i === null ? <em key={side}>…</em>
              : moves[i] === undefined ? <em key={side} />
              : <button key={side} disabled={!onPick} aria-current={i === active} className={grades?.[i] ?? ''} onClick={() => onPick?.(i)}>{moves[i]}</button>,
          )}
        </li>
      ))}
    </ol>
  )
}

export function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="tile">
      <span>{label}</span>
      <b>{value}</b>
      {note && <small>{note}</small>}
    </div>
  )
}
