import { describe, expect, it } from 'vitest'
import { renderDropSfx, tickFreq, type DropSfx } from './useDropAudio'

/** 가짜 AudioContext: 오실레이터 시작 주파수와 노이즈 버퍼 수만 모은다. */
function fakeCtx() {
  const freqs: number[] = []
  let noises = 0
  const param = () => ({ setValueAtTime: (v: number) => void freqs.push(v), exponentialRampToValueAtTime: () => {}, value: 0 })
  const node = () => ({ connect: (n: unknown) => n })
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    createOscillator: () => ({ ...node(), type: 'sine', frequency: param(), start: () => {}, stop: () => {} }),
    createGain: () => ({ ...node(), gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, value: 0 } }),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => {
      noises++
      return { ...node(), buffer: null, start: () => {} }
    },
    createBiquadFilter: () => ({ ...node(), type: 'bandpass', frequency: { value: 0 } }),
  }
  return { ctx: ctx as unknown as AudioContext, freqs, noises: () => noises }
}

const ALL: DropSfx[] = ['pull', 'tick', 'launch', 'hit', 'slide', 'break', 'fall', 'land', 'bloom', 'wilt', 'lost', 'miss']

describe('Sunflower Drop 효과음(카드 761 D2)', () => {
  it('모든 효과음이 실제로 소리를 만든다(빈 case 0)', () => {
    for (const s of ALL) {
      const f = fakeCtx()
      renderDropSfx(f.ctx, {} as AudioNode, s)
      expect(f.freqs.length + f.noises(), s).toBeGreaterThan(0)
    }
  })

  it('맞음 소리는 재질마다 다르다(꽃잎·흙·토분·구름 턱·해바라기 첫 음이 모두 다름)', () => {
    const first = (['petal', 'earth', 'clay', 'ledge', 'sun'] as const).map((mat) => {
      const f = fakeCtx()
      renderDropSfx(f.ctx, {} as AudioNode, 'hit', { mat })
      return f.freqs[0]
    })
    expect(new Set(first).size).toBe(5)
  })

  it('세기 틱: 당길수록 높아지고(3 → 330Hz, 15 → 660Hz) 범위 밖은 끝값', () => {
    for (let p = 4; p <= 15; p++) expect(tickFreq(p)).toBeGreaterThan(tickFreq(p - 1))
    expect(tickFreq(3)).toBeCloseTo(330, 5)
    expect(tickFreq(15)).toBeCloseTo(660, 5)
    expect(tickFreq(99)).toBe(tickFreq(15))
    const f = fakeCtx()
    renderDropSfx(f.ctx, {} as AudioNode, 'tick', { power: 9 })
    expect(f.freqs[0]).toBeCloseTo(tickFreq(9), 5)
  })

  it('개화 팡파르·시듦 탄식음은 여러 음이 겹친 화음·하강 시퀀스를 만든다', () => {
    const bloom = fakeCtx()
    renderDropSfx(bloom.ctx, {} as AudioNode, 'bloom')
    expect(bloom.freqs).toContain(330)
    expect(bloom.freqs).toContain(523.25)
    expect(bloom.freqs).toContain(1046.5)
    expect(bloom.freqs).toContain(1567.98)
    expect(bloom.freqs).toContain(2093)
    const wilt = fakeCtx()
    renderDropSfx(wilt.ctx, {} as AudioNode, 'wilt')
    expect(wilt.freqs.slice(0, 3)).toEqual([392, 330, 262])
    expect(wilt.freqs.length).toBeGreaterThanOrEqual(4)
  })
})
