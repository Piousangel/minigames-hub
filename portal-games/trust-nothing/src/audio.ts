import type { SoundEvent } from './types'

export class SoundEngine {
  private ctx: AudioContext | null = null
  public muted = false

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

  public unlock(): void {
    this.ensureContext()
  }

  public play(event: SoundEvent): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    switch (event) {
      case 'jump':
        this.tone(ctx, 'sine', 280, 560, now, 0.09, 0.14)
        break
      case 'trap':
        this.tone(ctx, 'sawtooth', 520, 210, now, 0.11, 0.1)
        this.tone(ctx, 'square', 680, 420, now + 0.05, 0.07, 0.07)
        break
      case 'death':
        this.tone(ctx, 'triangle', 260, 62, now, 0.17, 0.2)
        this.tone(ctx, 'sawtooth', 140, 48, now + 0.03, 0.14, 0.12)
        break
      case 'clear':
        this.tone(ctx, 'triangle', 523, 523, now, 0.08, 0.14)
        this.tone(ctx, 'triangle', 659, 659, now + 0.08, 0.08, 0.14)
        this.tone(ctx, 'triangle', 784, 820, now + 0.16, 0.14, 0.16)
        break
      case 'victory': {
        const notes = [523, 659, 784, 1046, 1318]
        notes.forEach((n, idx) => {
          this.tone(ctx, 'triangle', n, n * 1.01, now + idx * 0.09, 0.16, 0.15)
        })
        break
      }
      case 'coin':
        this.tone(ctx, 'sine', 988, 1319, now, 0.07, 0.13)
        this.tone(ctx, 'sawtooth', 320, 190, now + 0.07, 0.12, 0.09)
        break
      case 'spring':
        this.tone(ctx, 'sine', 210, 740, now, 0.16, 0.16)
        break
      case 'switch':
        this.tone(ctx, 'square', 440, 660, now, 0.08, 0.1)
        break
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
      osc.frequency.setValueAtTime(startFreq, startTime)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration)

      gain.gain.setValueAtTime(0.0001, startTime)
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(startTime)
      osc.stop(startTime + duration + 0.01)
    } catch {
      // Autoplay-blocked or restricted WebAudio environment — safely ignore
    }
  }
}
