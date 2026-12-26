import { closeAudioContext, createAudioContext, hasBeenActivated } from './audioContext'

/**
 * Zero-dependency procedural WebAudio chimes & ZzFX-inspired micro-gamefeel cues.
 *
 * - Plays only when `muted === false` and browser user-activation allows audio.
 * - Optional `respectReducedMotion` guard honors `prefers-reduced-motion: reduce`.
 * - Guards `createAudioContext()` inside `try/catch` against browser quota/policy errors.
 * - Awaits async `ctx.resume()` when Safari/iOS WebKit opens in `'suspended'` state,
 *   always scheduling `closeAudioContext(ctx)` so the context pool never leaks.
 * - Never touches browser storage directly (caller passes `muted` from `useGameSound()`).
 */

interface ChimeNote {
  freq: number
  glideTo?: number
  start: number
  dur: number
  gain: number
  type: OscillatorType
  attack?: number
}

export type MicroChimeCue = 'copy' | 'milestone' | 'complete'

export interface MicroChimeOptions {
  respectReducedMotion?: boolean
}

const HARMONIC_NOTES: readonly ChimeNote[] = [
  { freq: 523.25, start: 0.0, dur: 0.24, gain: 0.085, type: 'triangle' }, // C5
  { freq: 659.25, start: 0.065, dur: 0.24, gain: 0.075, type: 'triangle' }, // E5
  { freq: 783.99, start: 0.13, dur: 0.26, gain: 0.07, type: 'sine' }, // G5
  { freq: 987.77, start: 0.195, dur: 0.28, gain: 0.055, type: 'sine' }, // B5
  { freq: 1174.66, start: 0.26, dur: 0.34, gain: 0.045, type: 'sine' }, // D6
]

const MICRO_CUE_SPEC: Record<MicroChimeCue, { notes: readonly ChimeNote[]; master: number; closeMs: number }> = {
  // ZzFX-inspired crisp tactile plink + harmonic sparkle for copy confirmation
  copy: {
    master: 0.75,
    closeMs: 280,
    notes: [
      { freq: 660, glideTo: 990, start: 0.0, dur: 0.055, gain: 0.07, type: 'triangle', attack: 0.006 },
      { freq: 1318.51, start: 0.042, dur: 0.09, gain: 0.048, type: 'sine', attack: 0.006 },
    ],
  },
  // Warm 3-note ascending garden triad for Daily Set progress milestones (1/4 .. 3/4)
  milestone: {
    master: 0.78,
    closeMs: 520,
    notes: [
      { freq: 523.25, start: 0.0, dur: 0.14, gain: 0.075, type: 'triangle', attack: 0.008 },
      { freq: 659.25, start: 0.06, dur: 0.15, gain: 0.07, type: 'triangle', attack: 0.008 },
      { freq: 783.99, glideTo: 804, start: 0.12, dur: 0.22, gain: 0.065, type: 'sine', attack: 0.008 },
    ],
  },
  // Joyful 6-note ZzFX-style major-9th trophy flourish for "All Dailies Complete!" (4/4)
  complete: {
    master: 0.82,
    closeMs: 920,
    notes: [
      { freq: 523.25, start: 0.0, dur: 0.22, gain: 0.08, type: 'triangle', attack: 0.01 },
      { freq: 659.25, start: 0.055, dur: 0.22, gain: 0.075, type: 'triangle', attack: 0.01 },
      { freq: 783.99, start: 0.11, dur: 0.24, gain: 0.07, type: 'sine', attack: 0.01 },
      { freq: 987.77, start: 0.165, dur: 0.26, gain: 0.06, type: 'sine', attack: 0.01 },
      { freq: 1046.5, glideTo: 1174.66, start: 0.22, dur: 0.34, gain: 0.055, type: 'triangle', attack: 0.01 },
      { freq: 1567.98, start: 0.28, dur: 0.36, gain: 0.038, type: 'sine', attack: 0.012 },
    ],
  },
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

function scheduleClose(ctx: AudioContext, delayMs: number): void {
  if (typeof window !== 'undefined') {
    window.setTimeout(() => closeAudioContext(ctx), delayMs)
  } else {
    closeAudioContext(ctx)
  }
}

function renderNotes(ctx: AudioContext, notes: readonly ChimeNote[], masterGain: number, closeMs: number): void {
  const master = ctx.createGain()
  master.gain.value = masterGain
  master.connect(ctx.destination)

  const now = ctx.currentTime
  for (const n of notes) {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    const attack = n.attack ?? 0.012
    const t0 = now + n.start
    osc.type = n.type
    osc.frequency.setValueAtTime(n.freq, t0)
    if (n.glideTo !== undefined && typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, n.glideTo), t0 + n.dur)
    }
    env.gain.setValueAtTime(0.0001, t0)
    if (typeof env.gain.exponentialRampToValueAtTime === 'function') {
      env.gain.exponentialRampToValueAtTime(n.gain, t0 + attack)
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur)
    }
    osc.connect(env).connect(master)
    osc.start(t0)
    osc.stop(t0 + n.dur + 0.02)
  }
  scheduleClose(ctx, closeMs)
}

function playSequence(notes: readonly ChimeNote[], masterGain: number, closeMs: number): boolean {
  let ctx: AudioContext | null = null
  try {
    ctx = createAudioContext()
    if (!ctx) return false

    if (ctx.state === 'running') {
      renderNotes(ctx, notes, masterGain, closeMs)
      return true
    }

    if (ctx.state === 'suspended' && hasBeenActivated() && typeof ctx.resume === 'function') {
      const target = ctx
      // Guarantee context closure even if resume() hangs or rejects on WebKit.
      scheduleClose(target, Math.max(1600, closeMs + 800))
      void Promise.resolve(target.resume()).then(
        () => {
          try {
            if (target.state === 'running') renderNotes(target, notes, masterGain, closeMs)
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

export function playCelebrateChime(muted: boolean): boolean {
  if (muted) return false
  return playSequence(HARMONIC_NOTES, 0.8, 760)
}

export function playMicroChime(cue: MicroChimeCue, muted: boolean, opts?: MicroChimeOptions): boolean {
  if (muted) return false
  if (opts?.respectReducedMotion && prefersReducedMotion()) return false
  const spec = MICRO_CUE_SPEC[cue]
  return playSequence(spec.notes, spec.master, spec.closeMs)
}
