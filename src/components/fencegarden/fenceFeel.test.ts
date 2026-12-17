import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyMove, initialState, regions, solveHop, type Cell } from '@/lib/games/fencegarden/engine'
import { GARDEN_SET, gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { B, C, F } from './GardenBoard'
import { FEEL, bloomWave, dustPuffs, finaleCues, hopMotion, petalRain, runCues, scheduleSheet, sheetDelayMs, waveDelay, waveEndMs } from './fenceFeel'

// 카드 768 — 화면 연출의 시간표·모양(순수 함수). '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 결과 시트가 연출을 다 보기 전(0.8초 전)에 뜨거나 너무 늦게(1.2초 넘게) 뜸 ② 움직임 줄이기인데 결과를 기다리게 함
// ③ 지연 중 판이 바뀌었는데 예약된 시트·소리가 남음 ④ 성공 물결이 엔진 영역과 다른 칸을 칠함 ⑤ 뛰기가 출발 칸이 아닌 곳에서 시작
// ⑥ 꽃이 물결보다 먼저/엉뚱한 순서로 피거나, 최소 턴이 아닌데 최소 턴 소리 ⑦ 꽃잎·먼지가 판 밖이나 매번 다른 자리

afterEach(() => {
  vi.useRealTimers()
})

describe('결과 시트 지연', () => {
  it('성공·실패 모두 0.8~1.2초(연출을 본 뒤), 움직임 줄이기는 0(바로 결과)', () => {
    for (const kind of ['win', 'lose'] as const) {
      expect(sheetDelayMs(kind, false)).toBeGreaterThanOrEqual(800)
      expect(sheetDelayMs(kind, false)).toBeLessThanOrEqual(1200)
      expect(sheetDelayMs(kind, true)).toBe(0)
    }
  })

  it('성공 시트는 가장 먼 칸까지 물결·차임이 끝난 뒤(5×5 판의 가장 긴 물결 8걸음 기준)', () => {
    const far = new Map<Cell, number>([[0, 0], [24, 8]])
    expect(waveEndMs(far)).toBeLessThan(FEEL.winSheetMs)
    const cues = finaleCues('win', { wave: far, flowers: [24], fewest: true, reduced: false })
    for (const c of cues) expect(c.at, c.sfx).toBeLessThan(FEEL.winSheetMs)
  })

  it('예약: 그 시각 1ms 전에는 안 뜨고 그때 뜬다 · 취소하면 끝내 안 뜬다 · 0ms는 바로', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    scheduleSheet(show, 1100)
    vi.advanceTimersByTime(1099)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledTimes(1)

    const late = vi.fn()
    const cancel = scheduleSheet(late, 1000)
    vi.advanceTimersByTime(500)
    cancel()
    vi.advanceTimersByTime(5000)
    expect(late).not.toHaveBeenCalled()

    const now = vi.fn()
    scheduleSheet(now, 0)
    expect(now).toHaveBeenCalledTimes(1)
  })
})

describe('뛰기 모양', () => {
  it('도착 칸 기준 출발 칸까지의 판 좌표 거리, 비행 160~220ms(멀수록 길게), 제자리도 작게 뛴다', () => {
    const stay = hopMotion(12, 12)
    expect(stay).toMatchObject({ dx: 0, dy: 0, flightMs: FEEL.hopMinMs })
    expect(stay.lift).toBeGreaterThan(0)
    const one = hopMotion(12, 13) // 오른쪽 1칸
    expect(one.dx).toBe(-C)
    expect(one.dy).toBe(0)
    const two = hopMotion(12, 22) // 아래 2칸
    expect(two).toMatchObject({ dx: 0, dy: -2 * C, flightMs: FEEL.hopMaxMs })
    expect(two.lift).toBeGreaterThan(one.lift)
    expect(one.flightMs).toBeGreaterThan(stay.flightMs)
    expect(two.flightMs).toBeGreaterThan(one.flightMs)
    for (const m of [stay, one, two]) {
      expect(m.flightMs).toBeGreaterThanOrEqual(160)
      expect(m.flightMs).toBeLessThanOrEqual(220)
    }
  })
})

describe('성공 물결', () => {
  it('12판 전부: 솔버 최소 해로 푼 판에서 물결 칸 = 엔진 regions()의 말랑이 영역, 말랑이 칸이 0걸음, 이웃은 1걸음씩', () => {
    for (let i = 0; i < GARDEN_SET.length; i++) {
      const p = gardenPuzzleAt(i)
      const end = solveHop(p, 4).line!.reduce((st, m) => applyMove(st, m), initialState(p))
      const wave = bloomWave(p.n, end.fences, end.pos)
      const reg = regions(p.n, end.fences)
      const mine = Array.from({ length: p.n * p.n }, (_, c) => c).filter((c) => reg[c] === reg[end.pos])
      expect([...wave.keys()].sort((a, b) => a - b), `garden ${i + 1}`).toEqual(mine)
      expect(wave.get(end.pos)).toBe(0)
      for (const [c, step] of wave) {
        if (step === 0) continue
        const r = Math.floor(c / p.n)
        const col = c % p.n
        const near = [c - p.n, c + p.n, col > 0 ? c - 1 : -1, col < p.n - 1 ? c + 1 : -1].filter((d) => d >= 0 && d < p.n * p.n && r >= 0)
        expect(near.some((d) => wave.get(d) === step - 1), `cell ${c}`).toBe(true)
      }
    }
  })

  it('칸마다 30ms씩 늦게(물결), 시작은 울타리가 반쯤 선 뒤', () => {
    expect(waveDelay(0)).toBe(FEEL.waveStartMs)
    expect(waveDelay(3) - waveDelay(2)).toBe(30)
    expect(FEEL.waveStartMs).toBeGreaterThanOrEqual(FEEL.growMs / 2)
  })
})

describe('판 끝 소리 시간표', () => {
  const wave = new Map<Cell, number>([[12, 0], [13, 1], [14, 2], [7, 2], [2, 3]])

  it('성공: 꽃마다 물결이 닿는 순서로 피고(음이 한 단계씩 오름), 그 뒤 차임 · 최소 턴이면 차임 뒤 반짝임', () => {
    const cues = finaleCues('win', { wave, flowers: [2, 13, 20], fewest: true, reduced: false })
    const blooms = cues.filter((c) => c.sfx === 'bloom')
    expect(blooms.map((c) => c.step)).toEqual([0, 1]) // 물결 밖 꽃(20)은 없음
    expect(blooms[0].at).toBe(waveDelay(1) + 40) // 13번 칸 = 1걸음
    expect(blooms[1].at).toBe(waveDelay(3) + 40) // 2번 칸 = 3걸음
    const win = cues.find((c) => c.sfx === 'win')!
    expect(win.at).toBe(waveEndMs(wave))
    expect(win.at).toBeGreaterThan(blooms[1].at)
    expect(win.buzz).toBeTruthy()
    expect(cues.find((c) => c.sfx === 'fewest')!.at).toBeGreaterThan(win.at)
  })

  it('최소 턴이 아니면 반짝임 없음 · 실패는 실패음 하나(울타리가 선 뒤)', () => {
    expect(finaleCues('win', { wave, flowers: [], fewest: false, reduced: false }).some((c) => c.sfx === 'fewest')).toBe(false)
    expect(finaleCues('lose', { reduced: false })).toEqual([{ at: FEEL.loseStartMs, sfx: 'lose', buzz: 30 }])
  })

  it('움직임 줄이기: 소리는 그대로(정보) — 전부 0ms로 모인다', () => {
    const calm = finaleCues('win', { wave, flowers: [2, 13], fewest: true, reduced: true })
    expect(calm.map((c) => c.sfx)).toEqual(['win', 'fewest'])
    expect(calm.every((c) => c.at === 0)).toBe(true)
    expect(finaleCues('lose', { reduced: true })).toEqual([{ at: 0, sfx: 'lose', buzz: 30 }])
  })

  it('runCues: 0ms는 바로, 나머지는 그 시각에 · 취소하면 남은 것은 안 울린다', () => {
    vi.useFakeTimers()
    const fired: string[] = []
    const stop = runCues(
      [
        { at: 0, sfx: 'win' },
        { at: 100, sfx: 'bloom' },
        { at: 300, sfx: 'fewest' },
      ],
      (c) => fired.push(c.sfx),
    )
    expect(fired).toEqual(['win'])
    vi.advanceTimersByTime(100)
    expect(fired).toEqual(['win', 'bloom'])
    stop()
    vi.advanceTimersByTime(1000)
    expect(fired).toEqual(['win', 'bloom'])
  })
})

describe('꽃잎·흙먼지', () => {
  it('꽃잎: 같은 seed면 같은 자리(캡처·테스트가 매번 같다), 가로는 판 안, 떨어지는 길이는 판 높이의 55~95%', () => {
    const a = petalRain(14, 7, B)
    expect(a).toEqual(petalRain(14, 7, B))
    expect(a).not.toEqual(petalRain(14, 8, B))
    expect(a).toHaveLength(14)
    for (const p of a) {
      expect(p.x).toBeGreaterThanOrEqual(20)
      expect(p.x).toBeLessThanOrEqual(B - 20)
      expect(p.fall).toBeGreaterThanOrEqual(B * 0.55)
      expect(p.fall).toBeLessThanOrEqual(B * 0.95)
      expect(p.delay + p.dur).toBeLessThan(2200)
    }
  })

  it('흙먼지: 변 양끝·가운데에서 변에 수직으로 양쪽 6개', () => {
    const h = dustPuffs({ x1: F, y1: F + C, x2: F + C, y2: F + C }) // 가로 변
    expect(h).toHaveLength(6)
    expect(h.filter((d) => d.dy < 0)).toHaveLength(3)
    expect(h.filter((d) => d.dy > 0)).toHaveLength(3)
    const v = dustPuffs({ x1: F + C, y1: F, x2: F + C, y2: F + C }) // 세로 변
    expect(v.filter((d) => d.dx < 0)).toHaveLength(3)
    expect(v.filter((d) => d.dx > 0)).toHaveLength(3)
  })
})
