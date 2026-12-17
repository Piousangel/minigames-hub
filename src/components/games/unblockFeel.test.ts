import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { EXIT_ROW, GRID, LEVELS, LEVEL_PAR, type Block, type State, bloomRating, fromLevel, pieceKind, slide, solvePath } from '@/lib/games/unblock/engine'
import { dailyLevel, dailyPar } from '@/lib/games/unblock/daily'
import type { SoundName } from '@/lib/sound/useGameSound'
import {
  BLOOM_MS,
  BUZZ,
  ESCAPE_TRANSFORM,
  LAND_OVERSHOOT_PX,
  PERFECT_MS,
  PRESS_PX,
  RECOIL_PX,
  RESULT_ARM_MS,
  RESULT_DELAY_MS,
  BURST_LIFE_MS,
  BURST_MS,
  animateLand,
  bumpSound,
  buzz,
  contactAt,
  dustOffsets,
  escapeTransition,
  gatePetals,
  landFrames,
  pathBlooms,
  pieceLabel,
  pressContact,
  scheduleResult,
} from './unblockFeel'

// 카드 769 Unblock 손맛·보상 — 연출이 엔진·판정·저장과 분리돼 있는지, 결과 창 지연·취소, 길 꽃 자리.

/** 깊게 얼린 사본 — 연출 함수가 엔진 상태를 한 글자라도 바꾸면 TypeError */
function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v)
    Object.freeze(o)
  }
  return o
}

/** 엔진 최단 풀이로 끝까지 — 푼 순간의 판 */
function solved(blocks: Block[]): State {
  let st: State = { blocks: blocks.map((b) => ({ ...b })), status: 'playing', moves: 0, levelIndex: 0 }
  const lv = { id: 0, name: 'x', blocks: st.blocks }
  for (const step of solvePath(lv)!) st = slide(st, step.id, step.delta)
  expect(st.status).toBe('won')
  return st
}

describe('결과 창 지연·취소', () => {
  afterEach(() => vi.useRealTimers())

  it(`RESULT_DELAY_MS − 1에는 안 뜨고 그때 뜬다, 버튼은 +${RESULT_ARM_MS}ms`, () => {
    vi.useFakeTimers()
    const show = vi.fn()
    const arm = vi.fn()
    scheduleResult(show, arm)
    vi.advanceTimersByTime(RESULT_DELAY_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledTimes(1)
    expect(arm).not.toHaveBeenCalled()
    vi.advanceTimersByTime(RESULT_ARM_MS)
    expect(arm).toHaveBeenCalledTimes(1)
  })

  it('취소하면 둘 다 부르지 않는다(지연 중 Reset·다음 판)', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    const arm = vi.fn()
    const cancel = scheduleResult(show, arm)
    vi.advanceTimersByTime(RESULT_DELAY_MS - 10)
    cancel()
    vi.advanceTimersByTime(5000)
    expect(show).not.toHaveBeenCalled()
    expect(arm).not.toHaveBeenCalled()
  })

  it('카드 수락 기준: 마지막 수 → 결과 창 ≥ 900ms(0.9~1.1초), 판 위 연출은 그 전에 다 끝난다', () => {
    expect(RESULT_DELAY_MS).toBeGreaterThanOrEqual(900)
    expect(RESULT_DELAY_MS).toBeLessThanOrEqual(1100)
    // 꽃잎(조각 위 z 11)은 결과 창 전에 사라진다 — 상자 위에 남지 않게
    const lastPetal = Math.max(...gatePetals(true).map((p) => p.delay)) + BURST_MS + BURST_LIFE_MS
    expect(lastPetal).toBeLessThanOrEqual(RESULT_DELAY_MS)
    expect(Math.max(...BLOOM_MS, PERFECT_MS)).toBeLessThan(RESULT_DELAY_MS)
  })
})

describe('길 꽃 자리(표시만)', () => {
  it('42판 모두: 푼 순간 출구 줄 문 쪽 3칸이 비어 있고, 평가만큼 왼쪽부터 핀 꽃·나머지 봉오리, 피는 순서 = 보미가 간 순서', () => {
    for (let i = 0; i < LEVELS.length; i++) {
      const st = deepFreeze(solved(fromLevel(i).blocks))
      for (const rating of [1, 2, 3]) {
        const bl = pathBlooms(st.blocks, rating)
        expect(bl.map((b) => [b.row, b.col]), `level ${i + 1}`).toEqual([
          [EXIT_ROW, GRID - 3],
          [EXIT_ROW, GRID - 2],
          [EXIT_ROW, GRID - 1],
        ])
        expect(bl.filter((b) => b.open)).toHaveLength(rating)
        expect(bl.map((b) => b.open)).toEqual([0, 1, 2].map((k) => k < rating))
        expect(bl.map((b) => b.at)).toEqual([...BLOOM_MS])
      }
      // 실제 평가: 최단 풀이 = par → 꽃 3
      expect(bloomRating(st.moves, LEVEL_PAR[i])).toBe(3)
    }
  })

  it('오늘의 정원 판(몇 날짜)도 같은 3칸', () => {
    for (const d of ['2026-12-01', '2026-12-07', '2026-12-18', '2027-03-01']) {
      const st = deepFreeze(solved(dailyLevel(d).blocks))
      expect(pathBlooms(st.blocks, bloomRating(st.moves, dailyPar(d))).map((b) => b.col)).toEqual([GRID - 3, GRID - 2, GRID - 1])
    }
  })

  it('방어: 출구 줄 칸에 다른 조각이 있으면 그 칸을 건너뛴다', () => {
    const blocks: Block[] = [
      { id: 'X', row: EXIT_ROW, col: 4, len: 2, dir: 'h', target: true },
      { id: 'A', row: EXIT_ROW - 1, col: 3, len: 2, dir: 'v' },
    ]
    expect(pathBlooms(blocks, 3).map((b) => b.col)).toEqual([2, 4, 5])
  })
})

describe('연출과 엔진의 분리', () => {
  it('얼린 엔진 상태로 연출 함수를 다 불러도 예외 0·상태 바이트 그대로', () => {
    for (let i = 0; i < LEVELS.length; i++) {
      const st = fromLevel(i)
      const before = JSON.stringify(st)
      deepFreeze(st)
      for (const b of st.blocks) {
        pieceLabel(b)
        for (const sign of [1, -1] as const) contactAt(st.blocks, b.id, sign)
        pressContact(st.blocks, b.id, 999, -60, 60)
        pressContact(st.blocks, b.id, -999, -60, 60)
      }
      pathBlooms(st.blocks, 2)
      expect(JSON.stringify(st)).toBe(before)
    }
  })

  it('연출 파일은 저장·엔진 변경 함수를 쓰지 않는다(저장 키·수 세기·판정 diff 0의 걸쇠)', () => {
    for (const f of ['unblockFeel.ts', 'UnblockCelebration.tsx']) {
      const src = readFileSync(path.join(__dirname, f), 'utf8')
      expect(src, f).not.toMatch(/localStorage|sessionStorage|storageKey|recordResult|\bslide\(|slideTo\(|maxSlide\(|setState\(/)
    }
  })
})

describe('막힘 판단·닿은 재질(놓은 뒤 연출만)', () => {
  // 레벨 1 'First Steps': X(보미) row 2 col 0–1 가로, A col 3 row 2–3 세로.
  const l1 = () => deepFreeze(fromLevel(0).blocks)

  it('합법 범위 안에서 놓으면 null, PRESS_PX를 넘겨 눌렀을 때만 닿은 쪽', () => {
    const b = l1()
    expect(pressContact(b, 'X', 30, 0, 60)).toBeNull()
    expect(pressContact(b, 'X', 60 + PRESS_PX, 0, 60)).toBeNull()
    expect(pressContact(b, 'X', -PRESS_PX, 0, 60)).toBeNull()
    expect(pressContact(b, 'X', -PRESS_PX - 1, 0, 60)?.sign).toBe(-1)
  })

  it('X 왼쪽은 벽, 오른쪽 한 칸 뒤엔 A(덤불·통나무·판자 중 그 조각의 재질)', () => {
    const b = l1()
    const left = contactAt(b, 'X', -1)!
    expect(left).toMatchObject({ sign: -1, obstacle: 'wall', x: 0, y: (EXIT_ROW + 0.5) / GRID })
    const moved: Block[] = b.map((x) => (x.id === 'X' ? { ...x, col: 1 } : x))
    const right = pressContact(moved, 'X', 200, -60, 60)!
    expect(right).toMatchObject({ sign: 1, obstacle: pieceKind('A'), x: 3 / GRID })
  })

  it('세로 조각: 위·아래 끝 좌표, 판 밖은 벽', () => {
    const b = l1()
    const a = b.find((x) => x.id === 'A')!
    const down = contactAt(b, 'A', 1)!
    expect(down.x).toBeCloseTo((a.col + 0.5) / GRID)
    expect(down.y).toBeCloseTo((a.row + a.len) / GRID)
    const top: Block[] = b.map((x) => (x.id === 'A' ? { ...x, row: 0 } : x))
    expect(contactAt(top, 'A', -1)).toMatchObject({ obstacle: 'wall', y: 0 })
  })

  it('재질 소리는 공용 소리 이름만(새 소리 0), 덤불은 부드럽게·판자는 짧게·통나무·벽은 낮게', () => {
    const names: SoundName[] = ['move', 'merge', 'win', 'lose', 'eat', 'flag', 'error', 'flip', 'match', 'mismatch']
    for (const o of ['hedge', 'oak', 'birch', 'crate', 'wall', 'bee'] as const) expect(names).toContain(bumpSound(o))
    expect(bumpSound('hedge')).toBe('mismatch')
    expect(bumpSound('crate')).toBe('flip')
    expect(bumpSound('oak')).toBe('move')
    expect(bumpSound('wall')).toBe('move')
  })
})

describe('착지·튕김 키프레임', () => {
  it('놓은 자리에서 시작해 이동 방향으로 1.5px 넘쳤다 0으로', () => {
    expect(landFrames(-12.34, 1, 0)).toEqual([-12.3, LAND_OVERSHOOT_PX, 0])
    expect(landFrames(8, -1, 0)).toEqual([8, -LAND_OVERSHOOT_PX, 0])
    expect(LAND_OVERSHOOT_PX).toBeGreaterThanOrEqual(1)
    expect(LAND_OVERSHOOT_PX).toBeLessThanOrEqual(2)
  })

  it('눌러 놓았으면 닿은 쪽 반대로 2px 튕긴다', () => {
    expect(landFrames(10, 1, 1)).toEqual([10, -RECOIL_PX, 0])
    expect(landFrames(-10, 1, -1)).toEqual([-10, RECOIL_PX, 0])
  })

  it('animateLand: el.animate 없으면 아무것도 안 함, 있으면 축에 맞는 translate', () => {
    expect(() => animateLand({} as HTMLElement, 'h', [1, 0], 100)).not.toThrow()
    const animate = vi.fn()
    animateLand({ animate } as unknown as HTMLElement, 'v', [6, -2, 0], 140)
    const [frames, opts] = animate.mock.calls[0]
    expect(frames.map((f: Keyframe) => f.transform)).toEqual(['translateY(6px)', 'translateY(-2px)', 'translateY(0px)'])
    expect(opts.duration).toBe(140)
  })

  it('먼지는 눌린 쪽 반대로·축에 수직으로 퍼진다', () => {
    const d = dustOffsets('h', 1, 60)
    expect(d.every((p) => p.x < 0)).toBe(true)
    expect(Math.min(...d.map((p) => p.y))).toBeLessThan(0)
    expect(Math.max(...d.map((p) => p.y))).toBeGreaterThan(0)
    expect(dustOffsets('v', -1, 60).every((p) => p.y > 0)).toBe(true)
  })
})

describe('보미 탈출·꽃잎', () => {
  it('탭으로 푼 수는 칸까지 미끄러진 뒤, 끌어서 푼 수는 그 자리에서 바로 — 둘 다 transform 트윈(사라짐 0)', () => {
    expect(escapeTransition(true)).toMatch(/^left \.14s/)
    expect(escapeTransition(false)).not.toMatch(/left/)
    for (const t of [escapeTransition(true), escapeTransition(false)]) expect(t).toMatch(/transform \d+ms/)
    // 시작 transform(translateX(var(--ub-off)))과 앞 함수가 같아야 함수 목록 보간(행렬 보간 아님)
    expect(ESCAPE_TRANSFORM.startsWith('translateX(')).toBe(true)
  })

  it('꽃잎은 판 쪽(왼쪽)으로만 — 판을 싼 줄의 가로 자름에 걸리지 않게, 결정적, 노랑(보미 몫) 0', () => {
    const a = gatePetals(false)
    expect(a).toEqual(gatePetals(false))
    expect(gatePetals(true).length).toBeGreaterThan(a.length)
    for (const p of [...a, ...gatePetals(true)]) {
      expect(p.dx).toBeLessThan(0)
      expect(p.color.toLowerCase()).not.toMatch(/ffc933|f2b52e/)
    }
  })

  it('조각 읽기 이름', () => {
    const b = fromLevel(0).blocks
    expect(pieceLabel(b.find((x) => x.target)!)).toBe(`Bomi the bee, row ${EXIT_ROW + 1}, column 1`)
    expect(pieceLabel(b.find((x) => x.id === 'A')!)).toMatch(/^(Log|Birch log|Hedge|Flower box), vertical, row 3, column 4$/)
  })
})

describe('진동(D4)', () => {
  const nav = globalThis.navigator
  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true })
  })

  it('지원하지 않으면 false, 지원하면 패턴 그대로, 예외는 삼킨다', () => {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })
    expect(buzz(10)).toBe(false)
    const vibrate = vi.fn(() => true)
    Object.defineProperty(globalThis, 'navigator', { value: { vibrate }, configurable: true })
    expect(buzz(BUZZ.solve)).toBe(true)
    expect(vibrate).toHaveBeenCalledWith([14, 60, 24])
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        vibrate: () => {
          throw new Error('blocked')
        },
      },
      configurable: true,
    })
    expect(buzz(BUZZ.bump)).toBe(false)
  })

  it('카드 범위: 칸에 붙을 때 8~12ms, 막힘 20ms', () => {
    expect(BUZZ.land).toBeGreaterThanOrEqual(8)
    expect(BUZZ.land).toBeLessThanOrEqual(12)
    expect(BUZZ.bump).toBe(20)
  })
})
