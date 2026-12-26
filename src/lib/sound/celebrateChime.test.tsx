import { afterEach, describe, expect, it, vi } from 'vitest'
import { playCelebrateChime, playMicroChime } from './celebrateChime'

describe('playCelebrateChime', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('returns false immediately when muted', () => {
    expect(playCelebrateChime(true)).toBe(false)
  })

  it('returns false when AudioContext is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(playCelebrateChime(false)).toBe(false)
  })

  it('catches AudioContext constructor quota/policy exceptions safely', () => {
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => {
        throw new Error('quota exceeded')
      }),
    )
    expect(() => playCelebrateChime(false)).not.toThrow()
    expect(playCelebrateChime(false)).toBe(false)
  })

  it('plays 5 harmonic notes and schedules close when running', () => {
    const start = vi.fn()
    const stop = vi.fn()
    const close = vi.fn().mockResolvedValue(undefined)
    const connect = vi.fn().mockReturnThis()
    const mockCtx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close,
      createGain: vi.fn(() => ({
        gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      })),
      createOscillator: vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect,
        start,
        stop,
      })),
    }
    vi.stubGlobal('AudioContext', vi.fn(() => mockCtx))
    expect(playCelebrateChime(false)).toBe(true)
    expect(start).toHaveBeenCalledTimes(5)
    expect(stop).toHaveBeenCalledTimes(5)
  })

  it('awaits async resume() on suspended Safari/WebKit context before playing notes', async () => {
    const start = vi.fn()
    const stop = vi.fn()
    const close = vi.fn().mockResolvedValue(undefined)
    const connect = vi.fn().mockReturnThis()
    const mockCtx = {
      state: 'suspended' as AudioContextState,
      currentTime: 0,
      destination: {},
      resume: vi.fn(async () => {
        mockCtx.state = 'running'
      }),
      close,
      createGain: vi.fn(() => ({
        gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      })),
      createOscillator: vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect,
        start,
        stop,
      })),
    }
    vi.stubGlobal('AudioContext', vi.fn(() => mockCtx))
    expect(playCelebrateChime(false)).toBe(true)
    expect(mockCtx.resume).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(5))
    expect(stop).toHaveBeenCalledTimes(5)
  })
})

describe('playMicroChime (ZzFX-inspired procedural cues)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  function stubRunningAudio({ withGlide = true }: { withGlide?: boolean } = {}) {
    const start = vi.fn()
    const stop = vi.fn()
    const glide = vi.fn()
    const connect = vi.fn().mockReturnThis()
    const mockCtx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      close: vi.fn().mockResolvedValue(undefined),
      createGain: vi.fn(() => ({
        gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      })),
      createOscillator: vi.fn(() => ({
        type: 'sine',
        frequency: withGlide ? { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: glide } : { setValueAtTime: vi.fn() },
        connect,
        start,
        stop,
      })),
    }
    vi.stubGlobal('AudioContext', vi.fn(() => mockCtx))
    return { start, stop, glide, mockCtx }
  }

  it('plays copy (2 notes), milestone (3 notes), and complete (6 notes) cues with pitch glides', () => {
    const a = stubRunningAudio()
    expect(playMicroChime('copy', false)).toBe(true)
    expect(a.start).toHaveBeenCalledTimes(2)
    expect(a.glide).toHaveBeenCalledTimes(1)

    const b = stubRunningAudio()
    expect(playMicroChime('milestone', false)).toBe(true)
    expect(b.start).toHaveBeenCalledTimes(3)
    expect(b.glide).toHaveBeenCalledTimes(1)

    const c = stubRunningAudio()
    expect(playMicroChime('complete', false)).toBe(true)
    expect(c.start).toHaveBeenCalledTimes(6)
    expect(c.glide).toHaveBeenCalledTimes(1)
  })

  it('respects muted flag and prefers-reduced-motion when requested', () => {
    const { start } = stubRunningAudio()
    expect(playMicroChime('copy', true)).toBe(false)
    expect(start).not.toHaveBeenCalled()

    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    expect(playMicroChime('complete', false, { respectReducedMotion: true })).toBe(false)
    expect(start).not.toHaveBeenCalled()
    // Explicit non-auto copy confirmation still works when respectReducedMotion is not enabled
    expect(playMicroChime('copy', false)).toBe(true)
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('handles minimal AudioContext mocks lacking frequency.exponentialRampToValueAtTime cleanly', () => {
    const { start } = stubRunningAudio({ withGlide: false })
    expect(() => playMicroChime('copy', false)).not.toThrow()
    expect(start).toHaveBeenCalledTimes(2)
  })
})
