import { useRef, useState } from 'react'
import { useStore } from '../core/store'
import { readBackup, shareBackup } from '../core/backup'
import { APP_THEMES, BOARD_THEMES, DEFAULTS, PIECE_STYLES, settings, type Page, type Settings } from '../core/settings'
import { play } from '../core/sound'
import { Piece } from '../ui/pieces'
import { Choice, OpponentPicker, Panel, Slider, StrengthPicker, Toggle } from '../ui/parts'
import type { PieceStyle } from '../ui/types'

export function SettingsPage() {
  const s = useStore(settings)
  const set = (change: Partial<Settings>) => settings.set(change)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const file = useRef<HTMLInputElement>(null)

  const saveConfig = () => {
    const { elo, opponentMode, opponentElo, moveTimeMs } = s
    const config = { id: `${Date.now()}`, name: name.trim(), elo, opponentMode, opponentElo, moveTimeMs }
    set({ configs: [...s.configs.filter((c) => c.name !== config.name), config] })
    setName('')
  }

  const restore = async (chosen: File | undefined) => {
    if (!chosen) return
    try {
      const added = readBackup(await chosen.text())
      setMessage(`Done. Settings loaded and ${added} new ${added === 1 ? 'game' : 'games'} added.`)
    } catch (error) {
      setMessage((error as Error).message)
    }
    if (file.current) file.current.value = ''
  }

  return (
    <>
      <h1 className="page-title">Settings</h1>
      <div className="settings-grid">
        <Panel title="Strength">
          <StrengthPicker />
          <h3>Opponent</h3>
          <OpponentPicker />
          <p className="muted">ELO is a close guess, not a promise. Real ratings depend on who you play.</p>
        </Panel>

        <Panel title="Saved setups">
          <p className="muted">Keeps the strength, opponent and thinking time under a name.</p>
          <form className="field" onSubmit={(e) => { e.preventDefault(); if (name.trim()) saveConfig() }}>
            <input value={name} maxLength={40} placeholder="Name this setup" aria-label="Setup name" onChange={(e) => setName(e.target.value)} />
            <button className="ghost" disabled={!name.trim()}>Save</button>
          </form>
          <ul className="configs">
            {s.configs.map((c) => (
              <li key={c.id}>
                <span><b>{c.name}</b><small>{c.elo} vs {{ same: 'same strength', fixed: c.opponentElo, ladder: `ladder from ${c.opponentElo}` }[c.opponentMode]}, {c.moveTimeMs / 1000} s</small></span>
                <button className="ghost" onClick={() => set({ elo: c.elo, opponentMode: c.opponentMode, opponentElo: c.opponentElo, moveTimeMs: c.moveTimeMs })}>Use</button>
                <button className="link" aria-label={`Delete ${c.name}`} onClick={() => set({ configs: s.configs.filter((x) => x.id !== c.id) })}>Delete</button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Engine">
          <Slider label="Thinking time per move" value={s.moveTimeMs} min={50} max={5000} step={50} format={(v) => `${(v / 1000).toFixed(2)} s`} onChange={(moveTimeMs) => set({ moveTimeMs })} />
          <Slider label="Longest look ahead" value={s.maxDepth} min={0} max={30} step={1} format={(v) => (v ? `${v} half-moves` : 'No limit')} onChange={(maxDepth) => set({ maxDepth })} />
          <Slider label="Show each move before playing it" value={s.showMoveMs} min={0} max={3000} step={100} format={(v) => (v ? `${(v / 1000).toFixed(1)} s` : 'Off')} onChange={(showMoveMs) => set({ showMoveMs })} />
          <Slider label="Analysis depth" value={s.analysisDepth} min={6} max={24} step={1} format={String} onChange={(analysisDepth) => set({ analysisDepth })} />
          <Slider label="Moves shown in analysis" value={s.analysisLines} min={1} max={5} step={1} format={String} onChange={(analysisLines) => set({ analysisLines })} />
          <Toggle label="Ask before each move" value={s.confirmMoves} onChange={(confirmMoves) => set({ confirmMoves })} />
          <p className="muted">Below 1320 ELO the look ahead is set by the strength, so thinking time changes little.</p>
        </Panel>

        <Panel title="Board and pieces">
          <div className="swatches" role="group" aria-label="Board theme">
            {Object.entries(BOARD_THEMES).map(([key, theme]) => (
              <button key={key} aria-pressed={key === s.boardTheme} onClick={() => set({ boardTheme: key as Settings['boardTheme'] })}>
                <i style={{ background: `conic-gradient(${theme.dark} 25%, ${theme.light} 0 50%, ${theme.dark} 0 75%, ${theme.light} 0)` }} />
                {theme.name}
              </button>
            ))}
          </div>
          <div className="swatches" role="group" aria-label="Piece style">
            {Object.entries(PIECE_STYLES).map(([key, label]) => (
              <button key={key} aria-pressed={key === s.pieceStyle} onClick={() => set({ pieceStyle: key as PieceStyle })}>
                <span className="piece-sample"><Piece code="wn" style={key as PieceStyle} /><Piece code="bq" style={key as PieceStyle} /></span>
                {label}
              </button>
            ))}
          </div>
          <Toggle label="Show coordinates" value={s.coordinates} onChange={(coordinates) => set({ coordinates })} />
        </Panel>

        <Panel title="Look and sound">
          <div className="row"><span>App theme</span><Choice label="App theme" value={s.appTheme} options={Object.entries(APP_THEMES) as [Settings['appTheme'], string][]} onChange={(appTheme) => set({ appTheme })} /></div>
          <Toggle label="Animations" value={s.animations} onChange={(animations) => set({ animations })} />
          <Toggle label="Sound effects" value={s.sound} onChange={(sound) => { set({ sound }); if (sound) play('move') }} />
          {s.sound && <Slider label="Volume" value={s.volume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(volume) => { set({ volume }); play('move') }} />}
        </Panel>

        <Panel title="When the app opens">
          <div className="row">
            <span>Start on</span>
            <select aria-label="Start page" value={s.startPage} onChange={(e) => set({ startPage: e.target.value as Page })}>
              <option value="home">Dashboard</option><option value="play">Play</option><option value="analysis">Analysis</option><option value="games">Chess.com games</option><option value="stats">Statistics</option>
            </select>
          </div>
          <Toggle label="Start Play For Me by itself" value={s.autoStart} onChange={(autoStart) => set({ autoStart })} />
          {window.desktop && <Toggle label="Open when Windows starts" value={s.launchAtLogin} onChange={(launchAtLogin) => { set({ launchAtLogin }); window.desktop!.setLaunchAtLogin(launchAtLogin) }} />}
        </Panel>

        <Panel title="iPhone and Windows">
          <p className="muted">Save a backup on one device, send it to the other, and open it there. Your settings move over and the games are combined.</p>
          <div className="actions">
            <button className="ghost" onClick={() => shareBackup().catch(() => undefined)}>Save backup</button>
            <button className="ghost" onClick={() => file.current?.click()}>Open backup</button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => void restore(e.target.files?.[0])} />
          </div>
          {message && <p role="status">{message}</p>}
        </Panel>

        <Panel title="About">
          <p>Chess Autoplay Master {__VERSION__}</p>
          <p className="muted">Plays with Stockfish 19 Lite. Free software under the GNU GPL, version 3. Opening names come from the lichess openings list. Not connected to chess.com.</p>
          <button className="link" onClick={() => set({ ...DEFAULTS, configs: s.configs, username: s.username })}>Put every setting back to normal</button>
        </Panel>
      </div>
    </>
  )
}
