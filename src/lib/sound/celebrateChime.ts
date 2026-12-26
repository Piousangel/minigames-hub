import { closeAudioContext, createAudioContext, hasBeenActivated } from './audioContext'

/**
 * Zero-dependency WebAudio harmonic completion chime (major-9th bell arpeggio).
 *
 * - Plays only when `muted === false` and browser user-activation allows audio.
 * - Guards `createAudioContext()` inside `try/catch` against browser quota/policy errors.
 * - Awaits async `ctx.resume()` when Safari/iOS WebKit opens in `'suspended'` state,
 *   always scheduling `closeAudioContext(ctx)` so the context pool never leaks.
 * - Never touches storage directly (caller passes `muted` from `useGameSound()`).
 */

const HARMONIC_NOTES = [
  { freq: 523.25, start: 0.0, dur: 0.24, gain: 0.085, type: 'triangle' as OscillatorType }, // C5
  { freq: 659.25, start: 0.065, dur: 0.24, gain: 0.075, type: 'triangle' as OscillatorType }, // E5
  { freq: 783.99, start: 0.13, dur: 0.26, gain: 0.07, type: 'sine' as OscillatorType }, // G5
  { freq: 987.77, start: 0.195, dur: 0.28, gain: 0.055, type: 'sine' as OscillatorType }, // B5
  { freq: 1174.66, start: 0.26, dur: 0.34, gain: 0.045, type: 'sine' as OscillatorType }, // D6
]

function scheduleClose(ctx: AudioContext, delayMs: number): void {
  if (typeof window !== 'undefined') {
    window.setTimeout(() => closeAudioContext(ctx), delayMs)
  } else {
    closeAudioContext(ctx)
  }
}

function renderHarmonicNotes(ctx: AudioContext): void {
  const master = ctx.createGain()
  master.gain.value = 0.8
  master.connect(ctx.destination)

  const now = ctx.currentTime
  for (const n of HARMONIC_NOTES) {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = n.type
    osc.frequency.setValueAtTime(n.freq, now + n.start)
    env.gain.setValueAtTime(0.0001, now + n.start)
    env.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur)
    osc.connect(env).connect(master)
    osc.start(now + n.start)
    osc.stop(now + n.start + n.dur + 0.02)
  }
  scheduleClose(ctx, 760)
}

export function playCelebrateChime(muted: boolean): boolean {
  if (muted) return false
  let ctx: AudioContext | null = null
  try {
    ctx = createAudioContext()
    if (!ctx) return false

    if (ctx.state === 'running') {
      renderHarmonicNotes(ctx)
      return true
    }

    if (ctx.state === 'suspended' && hasBeenActivated() && typeof ctx.resume === 'function') {
      const target = ctx
      // Guarantee context closure even if resume() hangs or rejects on WebKit.
      scheduleClose(target, 1600)
      void Promise.resolve(target.resume()).then(
        () => {
          try {
            if (target.state === 'running') renderHarmonicNotes(target)
            else closeAudioContext(target)
          } catch {
            closeAudioContext(target)
          }
        },
        () => closeAudioContext(target),
      )
      return true
    }

    closeAudioContext(ctx)
    return false
  } catch {
    closeAudioContext(ctx)
    return false
  }
}
