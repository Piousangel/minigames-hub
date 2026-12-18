import { describe, expect, it } from 'vitest'
import { DAILY_CONFIG, DIFFICULTIES, createGame, reduce, sliceAt, type StrataAction } from '@/lib/games/strata/engine'
import {
  DIG_CHIME_MS,
  END_CELL_STEP_MS,
  FEEL_MS,
  RESULT_DELAY_MS,
  SPROUT_SLOTS,
  cellKind,
  cellWords,
  digSounds,
  endView,
  eventSound,
  lidDelay,
  nextPlantStreak,
  overlapPct,
  plantPitch,
  plantSound,
  sliceBulbs,
  specks,
  sproutCount,
} from './strataFeel'

// 카드 825 2차(겉모습·손맛): 화면 전용 순수 함수 — 칸 그림 종류, 질의 뚜껑 순서, 새싹 수, 심기 음, 소리 표, 알갱이, 끝 장면 층.
// 엔진은 읽기만 한다(점수·결과는 엔진 그대로 — 아래 마지막 묶음이 확인).

describe('칸 그림 종류(cellKind)', () => {
  const k = (planted: boolean, slice: boolean | null, answer: boolean, result: 'playing' | 'won' | 'lost') => cellKind({ planted, slice, answer, result })
  it('놀이 중: 안 판 층은 흙/심음, 판 층은 단면·맞음·어긋남·빈 흙', () => {
    expect(k(false, null, true, 'playing')).toBe('soil') // 정답이 있어도 안 판 층이면 보이지 않는다
    expect(k(true, null, false, 'playing')).toBe('planted')
    expect(k(false, true, true, 'playing')).toBe('section')
    expect(k(true, true, true, 'playing')).toBe('match')
    expect(k(true, false, false, 'playing')).toBe('conflict')
    expect(k(false, false, false, 'playing')).toBe('dug')
  })
  it('맞힌 판: 심은 칸은 꽃, 나머지는 드러난 흙', () => {
    expect(k(true, null, true, 'won')).toBe('bloom')
    expect(k(false, null, false, 'won')).toBe('dug')
  })
  it('진 판: 정답·심음 조합 넷', () => {
    expect(k(true, null, true, 'lost')).toBe('found')
    expect(k(false, null, true, 'lost')).toBe('missed')
    expect(k(true, false, false, 'lost')).toBe('wilt')
    expect(k(false, null, false, 'lost')).toBe('dug')
  })
  it('읽어 주기 말은 예전 꼬리(filled/empty)로 시작한다', () => {
    for (const kind of ['soil', 'dug', 'section', 'missed'] as const) expect(cellWords(kind)).toMatch(/^empty/)
    for (const kind of ['planted', 'match', 'conflict', 'bloom', 'found', 'wilt'] as const) expect(cellWords(kind)).toMatch(/^filled/)
  })
})

describe('연출 시각', () => {
  it('질의 뚜껑: 왼쪽 위부터 대각선 순서, 6줄 판 마지막 칸 뚜껑이 0.6초 안에 끝난다', () => {
    expect(lidDelay(0, 0)).toBe(0)
    expect(lidDelay(0, 1)).toBe(lidDelay(1, 0))
    expect(lidDelay(4, 4)).toBeGreaterThan(lidDelay(4, 3))
    expect(lidDelay(5, 5) + FEEL_MS.lid).toBeLessThanOrEqual(600)
    // 단면 소리는 첫 단면이 솟는 무렵(뚜껑 반 + 솟음 반 안)
    expect(DIG_CHIME_MS).toBeGreaterThanOrEqual(FEEL_MS.lid / 2)
    expect(DIG_CHIME_MS).toBeLessThanOrEqual(FEEL_MS.lid / 2 + FEEL_MS.pop)
  })
  it('끝 장면: 6줄 판 마지막 줄 꽃·뚜껑·단면이 결과 창(RESULT_DELAY_MS) 전에 끝난다', () => {
    expect(5 * END_CELL_STEP_MS + FEEL_MS.bloom).toBeLessThanOrEqual(RESULT_DELAY_MS)
    expect(5 * END_CELL_STEP_MS + FEEL_MS.lid / 2 + FEEL_MS.pop).toBeLessThanOrEqual(RESULT_DELAY_MS)
  })
})

describe('새싹 막대·겹침 글', () => {
  it('겹침(iou) 0..1 → 새싹 0..10, 퍼센트 0..100', () => {
    expect(sproutCount(0)).toBe(0)
    expect(sproutCount(0.04)).toBe(0)
    expect(sproutCount(0.25)).toBe(3)
    expect(sproutCount(1)).toBe(SPROUT_SLOTS)
    expect(sproutCount(Number.NaN)).toBe(0)
    expect(overlapPct(0.456)).toBe(46)
    expect(overlapPct(1)).toBe(100)
  })
  it('엔진 제출 결과의 iou에서 바로 나온다(칸별 정답은 쓰지 않는다)', () => {
    let s = createGame(DAILY_CONFIG, 20261218)
    const first = s.voxels.indexOf(true)
    const size = s.size
    s = reduce(s, { type: 'toggleVoxel', x: first % size, y: Math.floor(first / size) % size, z: Math.floor(first / (size * size)) })
    s = reduce(s, { type: 'submit' })
    expect(s.lastEvent).toBe('submit-wrong')
    expect(sproutCount(s.lastSubmit!.iou)).toBe(Math.round(s.lastSubmit!.iou * 10))
  })
})

describe('소리', () => {
  it('같은 층에서 이어 심으면 음이 오르고, 층이 바뀌면 처음부터', () => {
    let st = nextPlantStreak(null, 'z:0')
    const pitches = [plantPitch(st.n)]
    for (let i = 0; i < 4; i++) {
      st = nextPlantStreak(st, 'z:0')
      pitches.push(plantPitch(st.n))
    }
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]).toBeGreaterThan(pitches[i - 1])
    expect(nextPlantStreak(st, 'x:2').n).toBe(1)
    expect(plantPitch(99)).toBe(plantPitch(11)) // 끝음에서 멈춘다
  })
  it('칠하기: 뽑기 move, 빈 단면 위 mismatch, 그 밖 tick(이어 심기 음)', () => {
    expect(plantSound(false, true, 3)).toEqual({ name: 'move' })
    expect(plantSound(true, false, 3)).toEqual({ name: 'mismatch' })
    expect(plantSound(true, true, 3)).toEqual({ name: 'tick', pitch: plantPitch(3) })
    expect(plantSound(true, null, 1)).toEqual({ name: 'tick', pitch: plantPitch(1) })
  })
  it('질의: 새 층은 긁는 소리 + 단면 소리(알뿌리 있음/없음), 이미 판 층은 넘기는 소리만', () => {
    expect(digSounds('query', 3)).toEqual({ now: { name: 'turn', pitch: 0.7 }, later: { name: 'match', pitch: 0.9 } })
    expect(digSounds('query', 0).later).toEqual({ name: 'mismatch' })
    expect(digSounds('query-repeat', 3)).toEqual({ now: { name: 'flip' }, later: null })
  })
  it('그 밖 사건: 틀린 제출 = 흙 쿵(bump), 승·패·잘못된 입력', () => {
    expect(eventSound('submit-wrong')).toEqual({ name: 'bump' })
    expect(eventSound('win')).toEqual({ name: 'win' })
    expect(eventSound('lose')).toEqual({ name: 'lose' })
    expect(eventSound('illegal')).toEqual({ name: 'error' })
    expect(eventSound('layer')).toBeNull()
    expect(eventSound('none')).toBeNull()
  })
})

describe('알갱이', () => {
  it('같은 사건 번호면 같은 알갱이(Math.random 없음), 번호가 다르면 다르다', () => {
    expect(specks('crumbs', 7)).toEqual(specks('crumbs', 7))
    expect(specks('crumbs', 7)).not.toEqual(specks('crumbs', 8))
    expect(specks('plant', 3)).toHaveLength(4)
    expect(specks('crumbs', 3)).toHaveLength(16)
  })
})

describe('끝 장면 층(endView)', () => {
  it('보는 층에 정답이 있으면 그대로, 없으면 알뿌리가 가장 많은 Z층', () => {
    for (const seed of [20261218, 7, 99]) {
      const g = createGame(DIFFICULTIES.normal, seed)
      const counts = Array.from({ length: g.size }, (_, z) => sliceBulbs(sliceAt(g.voxels, g.size, 'z', z)))
      const bestZ = counts.indexOf(Math.max(...counts))
      for (let z = 0; z < g.size; z++) {
        const v = endView(g.voxels, g.size, { axis: 'z', index: z })
        if (counts[z] > 0) expect(v).toBeNull()
        else expect(v).toEqual({ axis: 'z', index: bestZ })
      }
    }
  })
  it('화면 넘기기(setLayer)는 점수·결과·남은 수를 바꾸지 않는다', () => {
    const g = createGame(DAILY_CONFIG, 20261218)
    const lost = reduce(reduce(g, { type: 'query', axis: 'x', index: 1 }), { type: 'giveUp' })
    const moved = reduce(lost, { type: 'setLayer', axis: 'z', index: 2 } satisfies StrataAction)
    expect(moved.score).toBe(lost.score)
    expect(moved.result).toBe(lost.result)
    expect(moved.queriesLeft).toBe(lost.queriesLeft)
    expect(moved.submitsLeft).toBe(lost.submitsLeft)
    expect(moved.guess).toEqual(lost.guess)
  })
})
