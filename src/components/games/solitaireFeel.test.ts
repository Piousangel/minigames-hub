import { describe, expect, it } from 'vitest'
import {
  type Card,
  type State,
  type Suit,
  autoToFoundation,
  canAutoFinish,
  createGame,
  drawFromStock,
  makeDeck,
  score,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
} from '@/lib/games/solitaire/engine'
import {
  FLY_MS,
  FLIP_SOUND_MS,
  SLIDE_EASE,
  WIN_HOLD_MS,
  cardId,
  cascadeFrames,
  cascadePitch,
  cascadeStepMs,
  cascadeTimeline,
  isStill,
  moveSounds,
  planMotion,
  returnKeyframes,
  slideKeyframes,
} from './solitaireFeel'

// 카드 776 Solitaire 연출 — 순수 계획(어느 카드가 어디로·언제·무슨 소리). 엔진 판은 읽기만 한다.

const up = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: true })
const down = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: false })
const run = (suit: Suit, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => up(suit, from + i))

/** 진단 판과 같은 17장 남은 판: 기초 ♠♥♦ A–9, ♣ A–8. 남은 17장은 네 줄에 내림·색 번갈아(모두 앞면). */
function nearWon(): State {
  return {
    foundations: [run('S', 1, 9), run('H', 1, 9), run('D', 1, 9), run('C', 1, 8)],
    tableau: [
      [up('S', 13), up('H', 12), up('C', 11), up('D', 10), up('C', 9)],
      [up('H', 13), up('C', 12), up('D', 11), up('S', 10)],
      [up('D', 13), up('S', 12), up('H', 11), up('C', 10)],
      [up('C', 13), up('D', 12), up('S', 11), up('H', 10)],
      [],
      [],
      [],
    ],
    stock: [],
    waste: [],
    status: 'playing',
    moves: 83,
  }
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o)
    for (const v of Object.values(o)) deepFreeze(v)
  }
  return o
}

describe('cardId', () => {
  it('덱 52장이 모두 다른 이름', () => {
    expect(new Set(makeDeck().map(cardId)).size).toBe(52)
    expect(cardId(up('H', 12))).toBe('H12')
  })
})

describe('planMotion — 두 판 비교만(엔진 판정 없음, 입력 불변)', () => {
  it('줄 옮기기: 줄 카드는 아래부터 moved, 드러난 엎은 카드는 flipped', () => {
    const s: State = {
      ...nearWon(),
      foundations: [[], [], [], []],
      tableau: [[down('S', 2), up('H', 8), up('S', 7)], [up('C', 9)], [], [], [], [], []],
    }
    deepFreeze(s)
    const next = tableauToTableau(s, 0, 1, 1)
    expect(next).not.toBe(s)
    const p = planMotion(s, next)
    expect(p.moved).toEqual(['H8', 'S7'])
    expect(p.flipped).toEqual(['S2'])
    expect(p.landed).toEqual([])
    expect(p.drawn).toEqual([])
  })

  it('기초로 올리기는 moved + landed', () => {
    const s = deepFreeze(nearWon())
    const p = planMotion(s, tableauToFoundation(s, 0))
    expect(p.moved).toEqual(['C9'])
    expect(p.landed).toEqual(['C9'])
  })

  it('스톡 넘기기: 넘긴 3장이 넘긴 순서로 drawn(마지막이 맨 위), 버림 → 기초는 landed', () => {
    const s = deepFreeze(createGame(7))
    const d = drawFromStock(s)
    const p = planMotion(s, d)
    expect(p.drawn).toEqual(d.waste.map(cardId))
    expect(p.moved).toEqual([])
    const w: State = { ...nearWon(), tableau: nearWon().tableau.map((c, i) => (i === 0 ? c.slice(0, -1) : c)), waste: [up('C', 9)] }
    const q = planMotion(w, wasteToFoundation(w))
    expect(q.landed).toEqual(['C9'])
  })

  it('버림 더미 되돌리기(스톡 재활용)와 같은 판은 움직임 없음', () => {
    let s = createGame(3)
    for (let i = 0; i < 8; i++) s = drawFromStock(s)
    expect(s.stock).toHaveLength(0)
    expect(isStill(planMotion(s, drawFromStock(s)))).toBe(true)
    expect(isStill(planMotion(s, s))).toBe(true)
  })
})

describe('moveSounds — 놓기 + 뒤집기', () => {
  it('기초면 match, 아니면 move. 그 수로 카드가 뒤집히면 FLIP_SOUND_MS에 flip을 하나 더', () => {
    const s: State = {
      ...nearWon(),
      foundations: [[], [], [], []],
      tableau: [[down('S', 2), up('H', 8), up('S', 7)], [up('C', 9)], [], [], [], [], []],
    }
    expect(moveSounds(s, tableauToTableau(s, 0, 1, 1))).toEqual([
      { name: 'move', at: 0 },
      { name: 'flip', at: FLIP_SOUND_MS },
    ])
    const f = nearWon()
    expect(moveSounds(f, tableauToFoundation(f, 0))).toEqual([{ name: 'match', at: 0 }])
  })
})

describe('cascadeFrames — 자동 마무리를 한 장씩(화면 전용)', () => {
  it('17장 판: 한 장씩 17판, 마지막 판은 엔진 autoToFoundation 결과와 같다(점수·수·상태 포함)', () => {
    const s = deepFreeze(nearWon())
    expect(canAutoFinish(s)).toBe(true)
    const frames = cascadeFrames(s)
    expect(frames).toHaveLength(17)
    const engine = autoToFoundation(s)
    expect(frames[16]).toEqual(engine)
    expect(score(frames[16])).toBe(score(engine))
    expect(engine.status).toBe('won')
    // 한 판에 정확히 한 장씩 기초로
    let prev: State = s
    for (const f of frames) {
      const p = planMotion(prev, f)
      expect(p.landed).toHaveLength(1)
      expect(p.moved).toEqual(p.landed)
      prev = f
    }
  })

  it('숫자가 낮은 카드부터, 같은 숫자면 왼쪽 줄부터(무늬가 번갈아 올라간다)', () => {
    const order = cascadeFrames(nearWon()).map((f, i, all) => planMotion(i === 0 ? nearWon() : all[i - 1], f).landed[0])
    expect(order.slice(0, 5)).toEqual(['C9', 'D10', 'S10', 'C10', 'H10'])
    expect(order.slice(-4)).toEqual(['S13', 'H13', 'D13', 'C13'])
  })

  it('올릴 카드가 없으면 빈 목록', () => {
    const s = createGame(11)
    expect(cascadeFrames({ ...s, tableau: s.tableau.map(() => []), waste: [] })).toEqual([])
  })
})

describe('시간표 — 결과 창 지연', () => {
  it(`17장: 결과 창은 누른 뒤 ≥ 1200ms(마지막 장 착지 + ${WIN_HOLD_MS}ms), 출발은 고른 간격`, () => {
    const tl = cascadeTimeline(17)
    expect(tl.step).toBe(76)
    expect(tl.departAt[0]).toBe(0)
    expect(tl.departAt[16]).toBe(16 * 76)
    expect(tl.landAt).toBe(16 * 76 + FLY_MS)
    expect(tl.resultAt).toBe(tl.landAt + WIN_HOLD_MS)
    expect(tl.resultAt).toBeGreaterThanOrEqual(1200)
  })

  it('간격은 50~90ms 안 — 많은 장은 촘촘히, 적은 장은 느긋하게', () => {
    expect(cascadeStepMs(1)).toBe(90)
    expect(cascadeStepMs(45)).toBe(50)
    expect(cascadeTimeline(45).resultAt).toBeLessThan(3500)
  })

  it('match 음높이는 1에서 1.5까지 오른다', () => {
    const p = Array.from({ length: 17 }, (_, i) => cascadePitch(i, 17))
    expect(p[0]).toBe(1)
    expect(p[16]).toBe(1.5)
    for (let i = 1; i < 17; i++) expect(p[i]).toBeGreaterThan(p[i - 1])
    expect(cascadePitch(0, 1)).toBe(1)
  })
})

describe('slideKeyframes', () => {
  it('출발 자리(dx, dy)에서 도착 자리(0)로, 기초에 닿으면 살짝 커졌다 내려앉는다', () => {
    expect(slideKeyframes(-30.4, 120.6, false)).toEqual([
      { transform: 'translate(-30px, 121px)', easing: SLIDE_EASE },
      { transform: 'translate(0px, 0px)' },
    ])
    const land = slideKeyframes(10, 10, true)
    expect(land).toHaveLength(3)
    expect(land[1].transform).toContain('scale(1.08)')
    expect(land[2].transform).toContain('scale(1)')
  })

  it('returnKeyframes: 취소·판 밖(shake=false)은 곧장 제자리, 못 놓는 자리(shake=true)는 D1 흔들림 뒤 제자리', () => {
    expect(returnKeyframes(40.2, -19.8, false)).toEqual([
      { transform: 'translate(40px, -20px)' },
      { transform: 'translate(0px, 0px)' },
    ])
    const shake = returnKeyframes(40, -20, true)
    expect(shake).toHaveLength(6)
    expect(shake[0]).toEqual({ transform: 'translate(40px, -20px)' })
    expect(shake[1]).toMatchObject({ transform: 'translate(35px, -20px)' })
    expect(shake[2]).toMatchObject({ transform: 'translate(45px, -20px)' })
    expect(shake[3]).toMatchObject({ transform: 'translate(37px, -20px)' })
    expect(shake[4]).toMatchObject({ transform: 'translate(40px, -20px)', easing: SLIDE_EASE })
    expect(shake[5]).toEqual({ transform: 'translate(0px, 0px)' })
  })
})

describe('연출 파일은 엔진·저장과 분리', () => {
  it('solitaireFeel·solitaireMotion에 저장·기록·엔진 판 바꾸기가 없다(엔진 함수는 cascadeFrames의 한 장 이동만 읽기 전용으로)', async () => {
    const { readFileSync } = await import('node:fs')
    for (const f of ['solitaireFeel.ts', 'solitaireMotion.ts']) {
      const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')
      expect(src).not.toMatch(/localStorage|sessionStorage|storageKey|recordResult|persist|createGame|autoToFoundation\(|score\(/)
    }
  })
})
