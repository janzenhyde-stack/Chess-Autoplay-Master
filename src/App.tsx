import { Component, useEffect, useState, type ReactNode } from 'react'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { getEngine } from './core/engines'
import { isRunning, match, startMatch, stopMatch } from './core/match'
import { loadSettings, settings, type Page } from './core/settings'
import { loadStats } from './core/stats'
import { useStore } from './core/store'
import { Analysis } from './pages/Analysis'
import { Games } from './pages/Games'
import { Home } from './pages/Home'
import { Play } from './pages/Play'
import { SettingsPage } from './pages/SettingsPage'
import { Stats } from './pages/Stats'
import { go, nav } from './ui/nav'
import { Icon } from './ui/parts'
import { Piece, PieceDefs } from './ui/pieces'

const PAGES: { id: Page; label: string; view: () => ReactNode }[] = [
  { id: 'home', label: 'Dashboard', view: () => <Home /> },
  { id: 'play', label: 'Play', view: () => <Play /> },
  { id: 'analysis', label: 'Analysis', view: () => <Analysis /> },
  { id: 'games', label: 'Chess.com', view: () => <Games /> },
  { id: 'stats', label: 'Statistics', view: () => <Stats /> },
  { id: 'settings', label: 'Settings', view: () => <SettingsPage /> },
]

function Splash({ step, leaving }: { step: string; leaving: boolean }) {
  return (
    <div className={`splash ${leaving ? 'leaving' : ''}`}>
      <div className="splash-row">
        {['bp', 'bn', 'bk', 'bn', 'bp'].map((code, i) => (
          <div key={i} style={{ animationDelay: `${Math.abs(i - 2) * 0.12}s` }}><Piece code={code} style="royal" /></div>
        ))}
      </div>
      <h1>Chess Autoplay Master</h1>
      <div className="splash-bar"><i /></div>
      <p role="status">{step}</p>
    </div>
  )
}

/** Keeps the screen on while it plays, where the device allows it. */
function useWakeLock(on: boolean): void {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return
    let lock: WakeLockSentinel | null = null
    let live = true
    const ask = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((got) => {
        if (live) lock = got
        else void got.release()
      }).catch(() => undefined)
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', ask)
      lock?.release().catch(() => undefined)
    }
  }, [on])
}

class Catch extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="crash" role="alert">
        <h1>This page hit a problem</h1>
        <p className="muted">{this.state.error.message}</p>
        <button className="primary" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    )
  }
}

export function App() {
  const [step, setStep] = useState('Setting up the board')
  const [ready, setReady] = useState<'no' | 'leaving' | 'yes'>('no')
  const { page } = useStore(nav)
  const { appTheme, animations } = useStore(settings)
  const { phase } = useStore(match)
  const running = isRunning(phase)
  useWakeLock(running)

  useEffect(() => {
    let live = true
    const begin = async () => {
      const since = performance.now()
      await Promise.all([loadSettings(), loadStats()])
      const { startPage, autoStart, elo } = settings.get()
      nav.set({ page: startPage })
      match.set({ ourElo: elo, opponentElo: elo })
      setStep('Waking up Stockfish')
      // If it fails, the app still opens and the dashboard says what went wrong.
      await getEngine('play').catch(() => undefined)
      setStep('Ready')
      await new Promise((done) => setTimeout(done, Math.max(0, 1100 - (performance.now() - since))))
      if (!live) return
      setReady('leaving')
      setTimeout(() => live && setReady('yes'), 450)
      if (autoStart) void startMatch({ mode: 'auto' })
    }
    void begin()
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = appTheme
    document.documentElement.dataset.motion = animations ? 'on' : 'off'
    // Dark means light text, for the clock and battery at the top of an iPhone.
    if (Capacitor.isNativePlatform()) {
      SystemBars.setStyle({ style: appTheme === 'ivory' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => undefined)
    }
  }, [appTheme, animations])

  return (
    <>
      <PieceDefs />
      {ready !== 'yes' && <Splash step={step} leaving={ready === 'leaving'} />}
      {ready !== 'no' && (
        <div className="shell">
          <nav aria-label="Main">
            <div className="logo"><Piece code="wn" style="royal" /></div>
            {PAGES.map(({ id, label }) => (
              <button key={id} aria-current={id === page ? 'page' : undefined} onClick={() => go(id)}>
                <Icon name={id} /><span>{label}</span>
              </button>
            ))}
          </nav>
          <main>
            <Catch key={page}><div className="page">{PAGES.find((p) => p.id === page)!.view()}</div></Catch>
          </main>
          {running && page !== 'play' && page !== 'home' && (
            <button className="stop floating" onClick={stopMatch}><Icon name="stop" />STOP</button>
          )}
        </div>
      )}
    </>
  )
}
