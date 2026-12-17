import { describe, expect, it, vi } from 'vitest'
import { applyMove, cellSides, initialState, isOver, result, territory, type TurfState } from '@/lib/games/gardenturf/engine'
import { chooseMove, mulberry32 } from '@/lib/games/gardenturf/ai'
import { FEEL, finaleCues, finalePlan, hopMotion, moveCues, moveTimes, newSeals, outcomeOf, petalRain, runCues, scheduleSheet, sealView, sealedCells, sealedOwners, spread } from './turfFeel'
import { C } from './TurfBoard'

// 카드 770 — 연출 시간표·모양은 순수 함수. '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 새 땅 물결이 엔진의 땅(territory)과 다른 칸을 칠함 ② 물결이 울타리를 넘음 ③ 연출 계산이 엔진 상태를 바꿈(울타리 배열·말 자리)
// ④ 연출이 Math.random을 써서 컴퓨터 수 난수열을 건드림 ⑤ 결과 머리가 600ms보다 빨리 뜨거나, 움직임 줄이기인데 기다림 ⑥ 예약 취소가 안 됨.

/** 고정 시드 쉬움 대 쉬움으로 끝까지 둔 판의 상태 열. */
function game(seed: number): TurfState[] {
  const rng = mulberry32(seed)
  const out = [initialState()]
  while (!isOver(out.at(-1)!) && out.length < 200) out.push(applyMove(out.at(-1)!, chooseMove(out.at(-1)!, 'easy', { rng })!))
  return out
}
const owned = (s: TurfState) => sealedOwners(s)

describe('turfFeel — 새 땅·판 끝 물결은 엔진 땅과 같은 칸 (카드 770)', () => {
  it('수마다 newSeals = (이번 수로 새로 한 편 땅이 된 칸)과 정확히 같고, 걸음 0은 그 편 말 칸, 꽃은 그 안의 꽃만', () => {
    let checked = 0
    for (const seed of [1, 2, 3, 5, 8]) {
      const g = game(seed)
      for (let i = 1; i < g.length; i++) {
        const before = g[i - 1]
        const after = g[i]
        const fences0 = before.fences.slice()
        const seals = newSeals(before, after)
        expect(before.fences).toEqual(fences0) // 엔진 상태를 바꾸지 않는다
        for (const p of [0, 1] as const) {
          const want = owned(after)
            .map((o, c) => (o === p && owned(before)[c] !== p ? c : -1))
            .filter((c) => c >= 0)
          const seal = seals.find((x) => x.owner === p)
          expect([...(seal?.step.keys() ?? [])].sort((a, b) => a - b), `seed ${seed} ply ${i} side ${p}`).toEqual(want)
          if (!seal) continue
          checked++
          for (const [c, k] of seal.step) if (k === 0) expect(after.pieces.includes(c)).toBe(true)
          const t = territory(after)
          expect(seal.flowers.length).toBe(want.filter((c) => [0, 6, 10, 22, 24, 26, 38, 42, 48].includes(c)).length)
          for (const f of seal.flowers) expect(t.owner[t.region[f]]).toBe(p)
        }
      }
    }
    expect(checked).toBeGreaterThan(3)
  })

  it('물결은 울타리를 넘지 않는다: 이웃한 걸음 수 차이는 1 이하, 걸음 k>0 칸은 울타리 없는 이웃 중 k-1이 있다', () => {
    const g = game(5)
    const s = g.at(-1)!
    const wave = spread(s, [s.pieces[0]], (c) => owned(s)[c] === 0)
    for (const [c, k] of wave) {
      if (k === 0) continue
      const sides = cellSides(s.n, c)
      const nbs = [c - s.n, c + 1, c + s.n, c - 1]
      const prev = sides.some((e, i) => e !== null && s.fences[e] === -1 && wave.get(nbs[i]) === k - 1)
      expect(prev, `cell ${c}`).toBe(true)
    }
  })

  it('판 끝 계획: 물결 = 두 편 땅 전부, 피는 편 꽃 차임 순서 = 물결 순서, 결과 머리 ≥ 600ms(움직임 줄이기면 0)', () => {
    for (const seed of [1, 2, 3]) {
      const g = game(seed)
      const s = g.at(-1)!
      const r = result(s)
      const o = outcomeOf(true, r.winner)
      const f = finalePlan(s, o, FEEL.sealLeadMs, false, sealedCells(g.at(-2)!))
      const land = owned(s)
        .map((p, c) => (p === null ? -1 : c))
        .filter((c) => c >= 0)
      expect([...f.wave.keys()].sort((a, b) => a - b)).toEqual(land)
      expect(f.sheetAt).toBeGreaterThanOrEqual(600)
      expect(f.sheetAt).toBeLessThanOrEqual(FEEL.sheetMaxMs)
      const steps = f.flowers.map((c) => f.wave.get(c)!)
      expect(steps).toEqual([...steps].sort((a, b) => a - b))
      expect(finalePlan(s, o, 500, true).sheetAt).toBe(0)
      expect(finaleCues(finalePlan(s, o, 500, true)).every((c) => c.at <= 0)).toBe(true)
    }
  })

  it('승패 모양: 컴퓨터전은 사람 기준(이김 = 말랑이 땅이 핌, 짐 = 말랑이 땅이 시듦), 2인은 이긴 편이 핌, 비김은 둘 다 아님', () => {
    expect(outcomeOf(true, 0)).toEqual({ kind: 'win', bloom: 0, wilt: null })
    expect(outcomeOf(true, 1)).toEqual({ kind: 'lose', bloom: null, wilt: 0 })
    expect(outcomeOf(false, 1)).toEqual({ kind: 'win', bloom: 1, wilt: null })
    expect(outcomeOf(true, null)).toEqual({ kind: 'draw', bloom: null, wilt: null })
    const s = game(1).at(-1)!
    const lose = finaleCues(finalePlan(s, outcomeOf(true, 1), 0, false))
    expect(lose.map((c) => c.sfx)).toEqual(['lose'])
    const win = finaleCues(finalePlan(s, outcomeOf(true, 0), 0, false))
    expect(win.at(-1)!.sfx).toBe('win')
  })
})

describe('turfFeel — 수 시간표·소리 (카드 770)', () => {
  it('컴퓨터 수: 예고 150ms → 뛰기 → 내려앉는 순간 울타리, 사람 수: 울타리 탭이 곧 울타리. 움직임 줄이기면 모두 0', () => {
    const s = initialState()
    const to = s.pieces[2] + 2 * s.n
    const cpu = moveTimes(s.n, s.pieces[2], to, 'cpu', false)
    expect(cpu.hopAt).toBe(FEEL.cueMs)
    expect(cpu.landAt).toBe(FEEL.cueMs + FEEL.squashMs + FEEL.hopMaxMs)
    expect(cpu.fenceAt).toBe(cpu.landAt)
    expect(moveTimes(s.n, 8, 8, 'human', false)).toMatchObject({ hopAt: 0, fenceAt: 0 })
    expect(Object.values(moveTimes(s.n, s.pieces[2], to, 'cpu', true)).every((v) => v === 0)).toBe(true)
    // 뛰기 거리: 칸 단위(판 좌표 = × C), 2칸이면 가장 높이·오래
    const h = hopMotion(s.n, s.pieces[0], s.pieces[0] + 2)
    expect([h.dx * C, h.dy * C]).toEqual([-2 * C, 0])
    expect(h.flightMs).toBe(FEEL.hopMaxMs)
    expect(hopMotion(s.n, 8, 8).flightMs).toBe(FEEL.hopMinMs)
  })

  it('소리: 사람 울타리 = flag + 진동, 컴퓨터 = flip → 낮은 merge → move → 낮은 flag, 컴퓨터 땅 차임은 한 단계 낮고 진동 없음', () => {
    const g = game(2)
    const i = g.findIndex((s, k) => k > 0 && newSeals(g[k - 1], s).some((x) => x.flowers.length > 0))
    expect(i).toBeGreaterThan(0)
    const seals = newSeals(g[i - 1], g[i])
    const human = moveCues(moveTimes(7, 0, 0, 'human', false), 'human', seals, true)
    expect(human[0]).toMatchObject({ at: 0, sfx: 'flag', buzz: 15 })
    const cpuT = moveTimes(7, 9, 23, 'cpu', false)
    const cpu = moveCues(cpuT, 'cpu', [], true)
    expect(cpu.map((c) => [c.sfx, c.pitch ?? 1, c.at])).toEqual([
      ['flip', 1, 0],
      ['merge', 0.6, cpuT.hopAt],
      ['move', 1, cpuT.landAt],
      ['flag', 0.72, cpuT.fenceAt],
    ])
    const rival = moveCues(cpuT, 'cpu', seals.map((x) => ({ ...x, owner: 1 as const })), true).filter((c) => c.sfx === 'match')
    const mine = moveCues(cpuT, 'cpu', seals.map((x) => ({ ...x, owner: 0 as const })), true).filter((c) => c.sfx === 'match')
    expect(rival.length).toBe(mine.length)
    rival.forEach((c, k) => expect(c.pitch!).toBeLessThan(mine[k].pitch!))
    expect(rival.every((c) => c.buzz === undefined)).toBe(true)
    // '+N' = 그 땅의 꽃 수, 그 편 말 위
    const v = sealView(seals, 100)
    for (const gain of v.gains) expect(g[i].pieces.includes(gain.cell)).toBe(true)
    expect(v.gains.reduce((a, x) => a + x.n, 0)).toBe(seals.reduce((a, x) => a + x.flowers.length, 0))
  })

  it('예약: runCues·scheduleSheet는 취소하면 아무것도 부르지 않고, 0ms는 바로 부른다', () => {
    vi.useFakeTimers()
    const fired: string[] = []
    const stop = runCues(
      [
        { at: 0, sfx: 'flip' },
        { at: 100, sfx: 'win' },
      ],
      (c) => fired.push(c.sfx),
    )
    expect(fired).toEqual(['flip'])
    stop()
    vi.advanceTimersByTime(500)
    expect(fired).toEqual(['flip'])
    let shown = 0
    scheduleSheet(() => shown++, 0)
    expect(shown).toBe(1)
    const cancel = scheduleSheet(() => shown++, 900)
    vi.advanceTimersByTime(899)
    cancel()
    vi.advanceTimersByTime(10)
    expect(shown).toBe(1)
    vi.useRealTimers()
  })

  it('꽃잎은 결정적이고 Math.random을 부르지 않는다(컴퓨터 수 난수열을 건드리지 않는다)', () => {
    const spy = vi.spyOn(Math, 'random')
    const a = petalRain(16, 7, 388)
    const g = game(3)
    newSeals(g[5], g[6])
    finalePlan(g.at(-1)!, outcomeOf(true, result(g.at(-1)!).winner), 0, false)
    expect(spy).not.toHaveBeenCalled()
    expect(petalRain(16, 7, 388)).toEqual(a)
    spy.mockRestore()
  })
})
