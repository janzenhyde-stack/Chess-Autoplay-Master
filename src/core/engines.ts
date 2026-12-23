import { Store } from './store'
import { UciEngine, type Transport } from './uci'

export type EngineState = 'off' | 'loading' | 'ready' | 'error'

export const engineStatus = new Store<{ state: EngineState; name: string; error: string }>({
  state: 'off',
  name: 'Stockfish',
  error: '',
})

function workerTransport(): Transport {
  const worker = new Worker(new URL('engine/stockfish-19-lite-single.js', document.baseURI))
  return {
    send: (command) => worker.postMessage(command),
    onLine: (listener) => {
      worker.addEventListener('message', (event) => {
        if (typeof event.data === 'string') event.data.split('\n').forEach(listener)
      })
    },
    onError: (listener) => {
      worker.addEventListener('error', (event) => listener(new Error(event.message || 'The engine crashed.')))
    },
    close: () => worker.terminate(),
  }
}

async function start(): Promise<UciEngine> {
  const engine = new UciEngine(workerTransport())
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The engine took too long to start.')), 30000)
  })
  try {
    await Promise.race([engine.init(), timeout])
    return engine
  } catch (error) {
    engine.dispose()
    throw error
  } finally {
    clearTimeout(timer)
  }
}

// One engine plays and one analyzes, so looking at a game never disturbs the one being played.
const running = new Map<'play' | 'analysis', Promise<UciEngine>>()

export function getEngine(role: 'play' | 'analysis'): Promise<UciEngine> {
  let engine = running.get(role)
  if (!engine) {
    if (role === 'play') engineStatus.set({ state: 'loading', error: '' })
    engine = start()
    running.set(role, engine)
    engine.then(
      (ready) => role === 'play' && engineStatus.set({ state: 'ready', name: ready.name }),
      (error: Error) => {
        running.delete(role)
        if (role === 'play') engineStatus.set({ state: 'error', error: error.message })
      },
    )
  }
  return engine
}

/** After a crash: drops the broken engine and starts a new one. */
export async function restartEngine(role: 'play' | 'analysis'): Promise<UciEngine> {
  const old = running.get(role)
  running.delete(role)
  old?.then((engine) => engine.dispose()).catch(() => undefined)
  return getEngine(role)
}
