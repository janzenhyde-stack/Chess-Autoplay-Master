// Runs the same engine file in Node, for tests and calibration only.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import { UciEngine } from '../src/core/uci'

export async function nodeEngine(): Promise<UciEngine> {
  const path = createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-lite-single.js')
  const child = spawn(process.execPath, [path], { stdio: ['pipe', 'pipe', 'ignore'] })
  const lines = createInterface({ input: child.stdout })
  const engine = new UciEngine({
    send: (command) => void child.stdin.write(command + '\n'),
    onLine: (listener) => void lines.on('line', listener),
    onError: (listener) => void child.on('error', listener),
    close: () => void child.kill(),
  })
  await engine.init(16)
  return engine
}
