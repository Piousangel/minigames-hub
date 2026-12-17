import { describe, expect, it } from 'vitest'
import { acornFreq, inkFreq, perfectFreq, playSfx, starFillFreq, type SlimeSfx } from './useSlimeAudio'

describe('acornFreq', () => {
  it('도토리를 연속으로 먹을수록 음이 올라간다(도-미-솔), 범위를 벗어나도 안전', () => {
    expect(acornFreq(1)).toBeLessThan(acornFreq(2))
    expect(acornFreq(2)).toBeLessThan(acornFreq(3))
    expect(acornFreq(0)).toBe(acornFreq(1))
    expect(acornFreq(9)).toBe(acornFreq(3))
  })
})

/** 가짜 AudioContext: 만든 발진기의 첫 주파수, 소음 버퍼 수, 소음 필터의 가운데 주파수를 센다. */
function fakeCtx() {
  const freqs: number[] = []
  const bands: number[] = []
  let noises = 0
  const param = () => ({ value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} })
  const node = () => ({ connect: (n: unknown) => n })
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    createOscillator: () => ({
      ...node(),
      type: 'sine',
      frequency: { ...param(), setValueAtTime: (v: number) => freqs.push(v) },
      start: () => {},
      stop: () => {},
    }),
    createGain: () => ({ ...node(), gain: param() }),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => {
      noises++
      return { ...node(), buffer: null, start: () => {} }
    },
    createBiquadFilter: () => {
      let v = 0
      const frequency = {
        get value() {
          return v
        },
        set value(x: number) {
          v = x
          bands.push(x)
        },
      }
      return { ...node(), type: 'bandpass', Q: { value: 1 }, frequency }
    },
  }
  return { ctx: ctx as unknown as AudioContext, freqs, bands, noises: () => noises }
}

describe('카드 760 효과음', () => {
  it('그리기 틱은 쓴 잉크만큼 오르고, 별이 카운터에 들어가는 음·3/3 터짐도 칸마다 오른다', () => {
    expect(inkFreq(0)).toBeLessThan(inkFreq(0.5))
    expect(inkFreq(0.5)).toBeLessThan(inkFreq(1))
    expect(inkFreq(-1)).toBe(inkFreq(0))
    expect(inkFreq(5)).toBe(inkFreq(1))
    expect(starFillFreq(1)).toBeLessThan(starFillFreq(2))
    expect(starFillFreq(2)).toBeLessThan(starFillFreq(3))
    expect(starFillFreq(1)).toBeGreaterThan(acornFreq(3)) // 먹을 때보다 높게
    expect(perfectFreq(1)).toBeLessThan(perfectFreq(2))
    expect(perfectFreq(2)).toBeLessThan(perfectFreq(3))
  })
  it('새 효과음은 모두 소리를 낸다: 틱 = 잉크 음 높이, 별 칸 = 칸 음 높이, 벽 = 낮은 쿵 + 먼지 소리', () => {
    const all: SlimeSfx[] = ['draw', 'release', 'acorn', 'nest', 'spiked', 'fell', 'stalled', 'invalid', 'ink', 'starFill', 'perfect', 'bump']
    for (const s of all) {
      const f = fakeCtx()
      playSfx(f.ctx, {} as AudioNode, s, 1)
      expect(f.freqs.length + f.noises(), s).toBeGreaterThan(0)
    }
    // 그리기 틱 = 좁은 대역 소음(그리는 중 발진기를 새로 만들지 않는다 — 첫 발진기가 파형 표를 짓느라 한 프레임이 길어졌다). 음 높이 = 대역 가운데
    const ink = fakeCtx()
    playSfx(ink.ctx, {} as AudioNode, 'ink', 0.75)
    expect(ink.freqs).toHaveLength(0)
    expect(ink.noises()).toBe(1)
    expect(ink.bands[0]).toBeCloseTo(inkFreq(0.75) * 3)
    const low = fakeCtx()
    playSfx(low.ctx, {} as AudioNode, 'ink', 0.1)
    expect(low.bands[0]).toBeLessThan(ink.bands[0])
    const fill = fakeCtx()
    playSfx(fill.ctx, {} as AudioNode, 'starFill', 3)
    expect(fill.freqs[0]).toBeCloseTo(starFillFreq(3))
    const bump = fakeCtx()
    playSfx(bump.ctx, {} as AudioNode, 'bump')
    expect(Math.max(...bump.freqs)).toBeLessThan(200)
    expect(bump.noises()).toBe(1)
  })
})
