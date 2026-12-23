// A small, promise-based wrapper around any engine that speaks UCI.
// It knows nothing about browsers: the caller supplies the transport.

export interface Transport {
  send(command: string): void
  onLine(listener: (line: string) => void): void
  onError(listener: (error: Error) => void): void
  close(): void
}

/** Always from the point of view of the side to move. */
export interface Score {
  type: 'cp' | 'mate'
  value: number
}

export interface Line {
  rank: number
  depth: number
  score: Score
  pv: string[]
  nodes: number
  nps: number
  timeMs: number
}

export interface SearchLimits {
  depth?: number
  moveTimeMs?: number
  nodes?: number
}

export interface SearchRequest {
  fen: string
  limits: SearchLimits
  multiPv?: number
  /** Stockfish's own strength limiter (1320 to 3190). Omit for full strength. */
  limitElo?: number
  onUpdate?: (lines: Line[]) => void
}

export interface SearchResult {
  bestMove: string | null
  lines: Line[]
  stopped: boolean
}

export function parseInfo(line: string): Line | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null
  // Bounds are half-finished results.
  if (line.includes('lowerbound') || line.includes('upperbound')) return null
  const words = line.split(/\s+/)
  const number = (key: string) => {
    const at = words.indexOf(key)
    return at < 0 ? 0 : Number(words[at + 1])
  }
  const at = words.indexOf('score')
  if (at < 0) return null
  const type = words[at + 1]
  if (type !== 'cp' && type !== 'mate') return null
  return {
    rank: number('multipv') || 1,
    depth: number('depth'),
    score: { type, value: Number(words[at + 2]) },
    pv: words.slice(words.indexOf('pv') + 1),
    nodes: number('nodes'),
    nps: number('nps'),
    timeMs: number('time'),
  }
}

interface Active {
  request: SearchRequest
  lines: Map<number, Line>
  stopped: boolean
  resolve: (result: SearchResult) => void
  reject: (error: Error) => void
}

export class UciEngine {
  name = 'Stockfish'
  private waiting: { token: string; resolve: () => void; reject: (e: Error) => void } | null = null
  private active: Active | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private options = new Map<string, string>()
  private failure: Error | null = null
  /** Goes up on every stop, so searches that are still queued give up too. */
  private generation = 0

  constructor(private transport: Transport) {
    transport.onLine((line) => this.receive(line.trim()))
    transport.onError((error) => this.fail(error))
  }

  async init(hashMb = 32): Promise<void> {
    await this.ask('uci', 'uciok')
    this.setOption('Hash', String(hashMb))
    await this.ask('isready', 'readyok')
  }

  async newGame(): Promise<void> {
    await this.enqueue(async () => {
      this.transport.send('ucinewgame')
      await this.ask('isready', 'readyok')
    })
  }

  search(request: SearchRequest): Promise<SearchResult> {
    const generation = this.generation
    return this.enqueue(() => {
      if (generation !== this.generation) {
        return Promise.resolve({ bestMove: null, lines: [], stopped: true })
      }
      return this.run(request)
    })
  }

  /** Ends the current search and cancels the queued ones. */
  stop(): void {
    this.generation++
    if (this.active && !this.active.stopped) {
      this.active.stopped = true
      this.transport.send('stop')
    }
  }

  dispose(): void {
    this.fail(new Error('The engine was closed.'))
    this.transport.close()
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(() => {
      if (this.failure) throw this.failure
      return job()
    })
    this.queue = next.catch(() => undefined)
    return next
  }

  private run(request: SearchRequest): Promise<SearchResult> {
    return new Promise((resolve, reject) => {
      this.setOption('MultiPV', String(Math.max(1, request.multiPv ?? 1)))
      this.setOption('UCI_LimitStrength', request.limitElo ? 'true' : 'false')
      if (request.limitElo) this.setOption('UCI_Elo', String(request.limitElo))
      this.active = { request, lines: new Map(), stopped: false, resolve, reject }
      const { depth, moveTimeMs, nodes } = request.limits
      let go = 'go'
      if (depth) go += ` depth ${depth}`
      if (nodes) go += ` nodes ${nodes}`
      if (moveTimeMs) go += ` movetime ${moveTimeMs}`
      if (go === 'go') go += ' depth 12'
      this.transport.send(`position fen ${request.fen}`)
      this.transport.send(go)
    })
  }

  private setOption(name: string, value: string): void {
    if (this.options.get(name) === value) return
    this.options.set(name, value)
    this.transport.send(`setoption name ${name} value ${value}`)
  }

  private ask(command: string, token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.failure) return reject(this.failure)
      this.waiting = { token, resolve, reject }
      this.transport.send(command)
    })
  }

  private receive(line: string): void {
    if (line.startsWith('id name ')) this.name = line.slice(8)
    if (this.waiting && line === this.waiting.token) {
      const { resolve } = this.waiting
      this.waiting = null
      resolve()
      return
    }
    const active = this.active
    if (!active) return
    const info = parseInfo(line)
    if (info) {
      active.lines.set(info.rank, info)
      active.request.onUpdate?.(sorted(active.lines))
      return
    }
    if (line.startsWith('bestmove')) {
      this.active = null
      const move = line.split(/\s+/)[1]
      active.resolve({
        bestMove: !move || move === '(none)' ? null : move,
        lines: sorted(active.lines),
        stopped: active.stopped,
      })
    }
  }

  private fail(error: Error): void {
    this.failure ??= error
    this.waiting?.reject(error)
    this.waiting = null
    this.active?.reject(error)
    this.active = null
  }
}

function sorted(lines: Map<number, Line>): Line[] {
  return [...lines.values()].sort((a, b) => a.rank - b.rank)
}
