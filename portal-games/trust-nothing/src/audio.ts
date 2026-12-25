import type { SoundEvent } from './types'

// Upbeat playful desert marimba / chiptune scale (D Hijaz / Phrygian Dominant feel)
// Frequencies in Hz for a cheeky 16-step A/B comedy desert loop
const MELODY_A = [
  587.33, 0, 622.25, 739.99, 880.0, 0, 739.99, 622.25,
  587.33, 622.25, 739.99, 0, 659.25, 587.33, 440.0, 0,
]
const MELODY_B = [
  587.33, 0, 739.99, 880.0, 932.33, 880.0, 739.99, 0,
  622.25, 739.99, 880.0, 739.99, 622.25, 587.33, 523.25, 0,
]
const BASS_LINE = [
  146.83, 0, 220.0, 0, 146.83, 0, 220.0, 164.81,
  146.83, 0, 220.0, 0, 130.81, 0, 164.81, 0,
]

export class SoundEngine {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private bgmTimer: number | null = null
  private nextStepTime = 0
  private stepIdx = 0
  private bgmPaused = false
  public muted = false
  public reducedMotion = false

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!Ctor) return null
      try {
        this.ctx = new Ctor()
      } catch {
        return null
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer
    }
    try {
      const len = Math.floor(ctx.sampleRate * 0.35)
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      let seed = 1337
      for (let i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647
        data[i] = (seed / 1073741823.5) - 1
      }
      this.noiseBuffer = buf
      return buf
    } catch {
      return null
    }
  }

  private jitter(amount = 0.055): number {
    return 1 + (Math.random() * 2 - 1) * amount
  }

  public unlock(): void {
    const ctx = this.ensureContext()
    if (ctx && !this.muted && !this.bgmPaused) {
      this.startBgm()
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (muted) {
      this.stopBgm()
    } else {
      this.unlock()
    }
  }

  public setPaused(paused: boolean): void {
    this.bgmPaused = paused
    if (paused) {
      this.stopBgm()
    } else if (!this.muted && this.ctx) {
      this.startBgm()
    }
  }

  public startBgm(): void {
    if (this.muted || this.bgmPaused || typeof window === 'undefined') return
    if (this.bgmTimer !== null) return
    const ctx = this.ensureContext()
    if (!ctx) return

    this.nextStepTime = ctx.currentTime + 0.04
    const stepDur = 60 / 136 / 2 // 136 BPM eighth-notes (~0.22s)

    const tick = () => {
      if (this.muted || this.bgmPaused || !this.ctx) {
        this.stopBgm()
        return
      }
      if (this.ctx.state !== 'running') return
      const horizon = this.ctx.currentTime + 0.16
      if (this.nextStepTime < this.ctx.currentTime - 0.25) {
        this.nextStepTime = this.ctx.currentTime + 0.02
      }
      while (this.nextStepTime < horizon) {
        this.scheduleBgmStep(this.ctx, this.stepIdx, this.nextStepTime, stepDur)
        this.nextStepTime += stepDur
        this.stepIdx = (this.stepIdx + 1) % 32
      }
    }

    this.bgmTimer = window.setInterval(tick, 75)
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer)
      this.bgmTimer = null
    }
  }

  private scheduleBgmStep(
    ctx: AudioContext,
    idx: number,
    time: number,
    stepDur: number,
  ): void {
    const volScale = this.reducedMotion ? 0.55 : 1
    const localIdx = idx % 16
    const melodyArr = idx < 16 ? MELODY_A : MELODY_B
    const note = melodyArr[localIdx]
    const bass = BASS_LINE[localIdx]

    // Playful wooden marimba lead
    if (note > 0) {
      this.tone(ctx, 'triangle', note, note * 0.996, time, stepDur * 0.68, 0.036 * volScale)
      this.tone(ctx, 'sine', note * 2, note * 1.99, time, stepDur * 0.22, 0.011 * volScale)
    }

    // Bouncy desert bass pluck
    if (bass > 0) {
      this.tone(ctx, 'triangle', bass, bass * 0.98, time, stepDur * 0.82, 0.042 * volScale)
    }

    // Light brushed desert percussion shaker on offbeats & snare accent
    if (localIdx % 4 === 2) {
      this.noiseBurst(ctx, time, 0.045, 3200, 0.016 * volScale)
    } else if (localIdx % 2 === 1) {
      this.noiseBurst(ctx, time, 0.022, 5400, 0.008 * volScale)
    }
  }

  public play(event: SoundEvent): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const j = this.jitter(0.05)

    switch (event) {
      case 'jump':
        this.tone(ctx, 'triangle', 270 * j, 610 * j, now, 0.095, 0.14)
        this.noiseBurst(ctx, now, 0.03, 2800, 0.03)
        break
      case 'land':
        this.tone(ctx, 'sine', 150 * j, 68 * j, now, 0.055, 0.09)
        this.noiseBurst(ctx, now, 0.04, 720, 0.045)
        break
      case 'trap':
        // Comical spring-whistle + clatter noise
        this.tone(ctx, 'sawtooth', 560 * j, 195 * j, now, 0.12, 0.1)
        this.tone(ctx, 'square', 740 * j, 410 * j, now + 0.045, 0.08, 0.065)
        this.noiseBurst(ctx, now, 0.06, 1600, 0.055)
        break
      case 'fake-victory': {
        // Classic comedy sad trombone "wah-wah-waaah"
        const notes = [
          { f1: 311 * j, f2: 294 * j, t: 0, d: 0.12 },
          { f1: 294 * j, f2: 277 * j, t: 0.13, d: 0.12 },
          { f1: 277 * j, f2: 235 * j, t: 0.26, d: 0.24 },
        ]
        for (const n of notes) {
          this.tone(ctx, 'sawtooth', n.f1, n.f2, now + n.t, n.d, 0.085)
        }
        break
      }
      case 'slam':
        // Heavy crunch slam (falling banner / 10T anvil / wall smash)
        this.tone(ctx, 'triangle', 140 * j, 38, now, 0.18, 0.22)
        this.noiseBurst(ctx, now, 0.16, 620, 0.16)
        this.noiseBurst(ctx, now + 0.02, 0.09, 1900, 0.08)
        break
      case 'death':
        // Cartoon splat + shattering crunch + pitch tumble
        this.tone(ctx, 'triangle', 290 * j, 58, now, 0.18, 0.19)
        this.tone(ctx, 'sawtooth', 165 * j, 46, now + 0.025, 0.15, 0.11)
        this.noiseBurst(ctx, now, 0.14, 1300, 0.13)
        break
      case 'clear': {
        const arp = [587.33, 739.99, 880.0, 1174.66]
        arp.forEach((f, idx) => {
          this.tone(ctx, 'triangle', f, f * 1.01, now + idx * 0.065, 0.12, 0.14)
        })
        break
      }
      case 'victory': {
        const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98]
        notes.forEach((n, idx) => {
          this.tone(ctx, 'triangle', n, n * 1.015, now + idx * 0.085, 0.18, 0.15)
          this.tone(ctx, 'sine', n * 0.5, n * 0.5, now + idx * 0.085, 0.18, 0.08)
        })
        break
      }
      case 'coin':
        // Bright coin sparkle immediately betrayed by sour pitch drop!
        this.tone(ctx, 'sine', 988 * j, 1319 * j, now, 0.065, 0.13)
        this.tone(ctx, 'sawtooth', 330 * j, 175 * j, now + 0.075, 0.14, 0.095)
        break
      case 'spring':
        // Boing-oing elastic bounce!
        this.tone(ctx, 'sine', 190 * j, 780 * j, now, 0.14, 0.16)
        this.tone(ctx, 'triangle', 520 * j, 340 * j, now + 0.08, 0.09, 0.09)
        this.tone(ctx, 'sine', 340 * j, 690 * j, now + 0.14, 0.08, 0.08)
        break
      case 'switch':
        this.tone(ctx, 'square', 440 * j, 680 * j, now, 0.075, 0.09)
        this.noiseBurst(ctx, now, 0.03, 2400, 0.04)
        break
      case 'shrink':
        this.tone(ctx, 'sine', 920 * j, 340 * j, now, 0.14, 0.14)
        this.tone(ctx, 'triangle', 640 * j, 260 * j, now + 0.06, 0.12, 0.1)
        break
      case 'smash':
        this.tone(ctx, 'triangle', 170 * j, 45, now, 0.19, 0.22)
        this.noiseBurst(ctx, now, 0.18, 1100, 0.18)
        this.tone(ctx, 'triangle', 587.33, 880, now + 0.08, 0.14, 0.13)
        break
    }
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterFreq: number,
    gainPeak: number,
  ): void {
    const buf = this.ensureNoiseBuffer(ctx)
    if (!buf) return
    try {
      const src = ctx.createBufferSource()
      src.buffer = buf

      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(filterFreq, startTime)
      filter.Q.setValueAtTime(1.2, startTime)

      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, startTime)
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

      src.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      src.start(startTime)
      src.stop(startTime + duration + 0.015)
    } catch {
      // ignore restricted WebAudio state
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    gainPeak: number,
  ): void {
    try {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration)

      gain.gain.setValueAtTime(0.0001, startTime)
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(startTime)
      osc.stop(startTime + duration + 0.015)
    } catch {
      // Autoplay-blocked or restricted WebAudio environment — safely ignore
    }
  }
}
