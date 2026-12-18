import { describe, expect, it } from 'vitest'
import { render } from './useGameSound'

/** 가짜 AudioContext: 오실레이터 시작 주파수만 모은다. */
function fakeCtx() {
  const freqs: number[] = []
  const param = () => ({ setValueAtTime: (v: number) => { freqs.push(v) }, exponentialRampToValueAtTime: () => {} })
  const node = () => ({ connect: (n: unknown) => n })
  const ctx = {
    currentTime: 0,
    createOscillator: () => ({ ...node(), type: 'sine', frequency: param(), start: () => {}, stop: () => {} }),
    createGain: () => {
      const g = { ...node(), gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }
      return g
    },
  }
  return { ctx: ctx as unknown as AudioContext, freqs }
}

describe("render('merge') — pitch 배율 (#316 리뷰 ②)", () => {
  it('pitch 기본 1이면 예전 주파수 그대로(330·660)', () => {
    const { ctx, freqs } = fakeCtx()
    render(ctx, {} as AudioNode, 'merge')
    expect(freqs).toEqual([330, 660])
  })
  it('pitch를 주면 merge 주파수가 실제로 오른다(2048 이어 합치기 음계)', () => {
    const { ctx, freqs } = fakeCtx()
    render(ctx, {} as AudioNode, 'merge', 1.5)
    expect(freqs).toEqual([495, 990])
  })
})

describe("render('tick') — 칸 하나 '똑'(Flow 카드 779, 새 이름이라 다른 소리 그대로)", () => {
  it('pitch 기본 1이면 300Hz, pitch를 주면 그만큼 오른다', () => {
    const a = fakeCtx()
    render(a.ctx, {} as AudioNode, 'tick')
    expect(a.freqs).toEqual([300])
    const b = fakeCtx()
    render(b.ctx, {} as AudioNode, 'tick', 1.5)
    expect(b.freqs).toEqual([450])
  })
  it("'move'는 예전 그대로(180Hz, pitch를 받지 않는다)", () => {
    const { ctx, freqs } = fakeCtx()
    render(ctx, {} as AudioNode, 'move', 2)
    expect(freqs).toEqual([180])
  })
})

describe("render('turn')·render('bump') — Snake 방향 바꾸기·부딪힘(카드 780, 새 이름이라 다른 소리 그대로)", () => {
  it("'turn'은 360Hz에서 시작하고 pitch만큼 오른다", () => {
    const a = fakeCtx()
    render(a.ctx, {} as AudioNode, 'turn')
    expect(a.freqs).toEqual([360])
    const b = fakeCtx()
    render(b.ctx, {} as AudioNode, 'turn', 1.12)
    expect(b.freqs[0]).toBeCloseTo(403.2, 6)
  })
  it("'bump'은 낮은 쿵(150Hz)과 딱(92Hz) 두 음, pitch를 받지 않는다", () => {
    const a = fakeCtx()
    render(a.ctx, {} as AudioNode, 'bump', 2)
    expect(a.freqs).toEqual([150, 92])
  })
})
