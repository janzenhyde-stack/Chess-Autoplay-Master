import { settings } from './settings'

// Every sound is made here, so there are no audio files to load.
let context: AudioContext | null = null

function knock(at: number, pitch: number, length: number, loudness: number): void {
  const ctx = context!
  const tone = ctx.createOscillator()
  const gain = ctx.createGain()
  tone.type = 'triangle'
  tone.frequency.setValueAtTime(pitch, at)
  tone.frequency.exponentialRampToValueAtTime(pitch * 0.55, at + length)
  gain.gain.setValueAtTime(loudness * settings.get().volume, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  tone.connect(gain).connect(ctx.destination)
  tone.start(at)
  tone.stop(at + length)
}

export function play(kind: 'move' | 'capture' | 'check' | 'end'): void {
  if (!settings.get().sound || typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
    const now = context.currentTime
    if (kind === 'move') knock(now, 320, 0.07, 0.5)
    if (kind === 'capture') {
      knock(now, 420, 0.06, 0.6)
      knock(now + 0.05, 210, 0.1, 0.6)
    }
    if (kind === 'check') {
      knock(now, 520, 0.08, 0.5)
      knock(now + 0.09, 700, 0.12, 0.4)
    }
    if (kind === 'end') [392, 494, 587].forEach((pitch, i) => knock(now + i * 0.13, pitch, 0.35, 0.35))
  } catch {
    // No sound is better than no app.
  }
}
