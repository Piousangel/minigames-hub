import { afterEach, describe, expect, it, vi } from 'vitest'
import { ARENA_H, ARENA_W, BANK_PTS, DIRS, FP, SHIP_R, STAR_PTS, dirFromVector } from '@/lib/games/recoil/engine'
import {
  BUZZ,
  FEEL_MS,
  RESULT_DELAY_MS,
  bounceAxis,
  buzz,
  clientToArena,
  contactPoint,
  contactSquish,
  dirDeg,
  floatDown,
  floatText,
  lookVector,
  newGameButtonLabel,
  recoilResultDelay,
  spray,
  starPitch,
} from './recoilFeel'
import { JELLY_R, brickJoints } from './recoilArt'

// 카드 796 2차 — Recoil 손맛·그림의 순수 함수. 화면 전용이라 엔진 값(반경·벽·점수)은 읽기만 한다.

describe('입력 좌표 — 화면 배율이 바뀌어도 같은 상대 위치면 같은 판 좌표·같은 조준', () => {
  // 390(판 SVG 342px)·1366(576px)·확대 200%(1152px)·이상한 비율(가로로 눌린 판)
  const rects = [
    { left: 24, top: 300, width: 342, height: 342 * (ARENA_H / ARENA_W) },
    { left: 395, top: 290, width: 576, height: 576 * (ARENA_H / ARENA_W) },
    { left: -80, top: -40, width: 1152, height: 1152 * (ARENA_H / ARENA_W) },
    { left: 10, top: 10, width: 500, height: 200 },
  ]
  const at = (r: (typeof rects)[number], ax: number, ay: number) => ({ x: r.left + (ax / ARENA_W) * r.width, y: r.top + (ay / ARENA_H) * r.height })

  it.each([
    [160, 112],
    [0, 0],
    [ARENA_W, ARENA_H],
    [37.5, 201.25],
    [300, 12],
  ])('판 좌표 (%f, %f)를 네 배율에서 같은 값으로 되돌린다', (ax, ay) => {
    for (const r of rects) {
      const c = at(r, ax, ay)
      const p = clientToArena(c.x, c.y, r, ARENA_W, ARENA_H)!
      expect(p.x).toBeCloseTo(ax, 6)
      expect(p.y).toBeCloseTo(ay, 6)
    }
  })

  it('배에서 같은 상대 방향을 누르면 배율과 무관하게 같은 16방위(엔진 dirFromVector)', () => {
    const ship = { x: 133 * FP, y: 71 * FP }
    for (let d = 0; d < 16; d++) {
      const ax = ship.x / FP + (DIRS[d][0] / 256) * 40
      const ay = ship.y / FP + (DIRS[d][1] / 256) * 40
      const dirs = rects.map((r) => {
        const c = at(r, ax, ay)
        const p = clientToArena(c.x, c.y, r, ARENA_W, ARENA_H)!
        return dirFromVector(Math.round(p.x * FP) - ship.x, Math.round(p.y * FP) - ship.y)
      })
      expect(new Set(dirs)).toEqual(new Set([d]))
    }
  })

  it('크기가 0인 판(접힘·숨김)은 좌표를 만들지 않는다', () => {
    expect(clientToArena(10, 10, { left: 0, top: 0, width: 0, height: 100 }, ARENA_W, ARENA_H)).toBeNull()
    expect(clientToArena(10, 10, { left: 0, top: 0, width: 100, height: 0 }, ARENA_W, ARENA_H)).toBeNull()
  })
})

describe('젤리 눈·튕김 축·부딪힌 자리', () => {
  it('움직이면 속도 쪽, 멈춰 있으면 조준 반대쪽(쏘면 갈 쪽)을 본다 — 단위 벡터', () => {
    const [x, y] = lookVector(300, -400, DIRS[0])
    expect([x, y]).toEqual([0.6, -0.8])
    const [rx, ry] = lookVector(0, 0, DIRS[4]) // 아래 조준 → 위를 본다
    expect(rx).toBeCloseTo(0, 6)
    expect(ry).toBeCloseTo(-1, 6)
  })

  it('가로 속도 부호가 뒤집히면 0(좌우 벽), 세로면 90, 애매하면 가까운 가장자리', () => {
    const W = ARENA_W * FP
    const H = ARENA_H * FP
    expect(bounceAxis({ vx: 500, vy: 100 }, { x: 300 * FP, y: 100 * FP, vx: -500, vy: 100 }, W, H)).toBe(0)
    expect(bounceAxis({ vx: 100, vy: -500 }, { x: 100 * FP, y: 6 * FP, vx: 100, vy: 500 }, W, H)).toBe(90)
    expect(bounceAxis({ vx: 300, vy: 300 }, { x: 6 * FP, y: 100 * FP, vx: 300, vy: 300 }, W, H)).toBe(0)
    expect(bounceAxis({ vx: 300, vy: 300 }, { x: 150 * FP, y: 218 * FP, vx: 300, vy: 300 }, W, H)).toBe(90)
  })

  it('부딪힌 자리는 튕기기 전 가던 쪽 몸 가장자리', () => {
    expect(contactPoint(0, 100, 50, { vx: 700, vy: 0 }, 8)).toEqual({ x: 108, y: 50 })
    expect(contactPoint(0, 100, 50, { vx: -700, vy: 0 }, 8)).toEqual({ x: 92, y: 50 })
    expect(contactPoint(90, 100, 50, { vx: 0, vy: -10 }, 8)).toEqual({ x: 100, y: 42 })
  })
})

describe('알갱이·소리·진동·떠오르는 글', () => {
  it('같은 사건(seq)이면 같은 알갱이 — Math.random 없음, 개수·거리 범위', () => {
    const spy = vi.spyOn(Math, 'random')
    const a = spray(7, 7, 0, 80, 26, 2.2)
    expect(spray(7, 7, 0, 80, 26, 2.2)).toEqual(a)
    expect(spray(8, 7, 0, 80, 26, 2.2)).not.toEqual(a)
    expect(spy).not.toHaveBeenCalled()
    expect(a).toHaveLength(7)
    for (const p of a) {
      const d = Math.hypot(p.dx, p.dy)
      expect(d).toBeGreaterThanOrEqual(26 * 0.65 - 0.02)
      expect(d).toBeLessThanOrEqual(26 + 0.02)
      expect(p.dx).toBeGreaterThan(0) // 분사구 쪽(+x) 부채꼴 ±40°+흔들림
      expect(p.delay).toBeGreaterThanOrEqual(0)
      expect(p.delay).toBeLessThanOrEqual(40)
    }
    spy.mockRestore()
  })

  it('연달아 먹은 별은 펜타토닉으로 오른다(첫 별 = 예전 음)', () => {
    expect(starPitch(0)).toBe(1)
    const ps = [0, 1, 2, 3, 4].map(starPitch)
    for (let i = 1; i < ps.length; i++) expect(ps[i]).toBeGreaterThan(ps[i - 1])
    expect(starPitch(99)).toBe(starPitch(6))
    expect(starPitch(-3)).toBe(1)
  })

  it("먹은 자리 글: 보통 '+100', 은행 샷 'BANK +150'(엔진 점수 상수 그대로)", () => {
    expect(floatText(STAR_PTS, BANK_PTS, false)).toBe('+100')
    expect(floatText(STAR_PTS, BANK_PTS, true)).toBe('BANK +150')
  })

  it('연출 길이는 끝 → 결과 창 지연보다 짧다(끝 장면 안에서 끝난다)', () => {
    for (const ms of Object.values(FEEL_MS)) expect(ms).toBeLessThanOrEqual(900)
    expect(dirDeg(4)).toBe(90)
  })

  describe('진동', () => {
    const real = Object.getOwnPropertyDescriptor(navigator, 'vibrate')
    afterEach(() => {
      if (real) Object.defineProperty(navigator, 'vibrate', real)
      else delete (navigator as { vibrate?: unknown }).vibrate
    })
    it('지원 기기면 패턴을 건다, 0·미지원이면 아무것도 안 한다', () => {
      const v = vi.fn(() => true)
      Object.defineProperty(navigator, 'vibrate', { value: v, configurable: true })
      expect(buzz(BUZZ.fire)).toBe(true)
      expect(v).toHaveBeenLastCalledWith(10)
      expect(buzz(BUZZ.bank)).toBe(true)
      expect(v).toHaveBeenLastCalledWith([10, 30, 14])
      v.mockClear()
      expect(buzz(BUZZ.dry)).toBe(false)
      expect(v).not.toHaveBeenCalled()
      delete (navigator as { vibrate?: unknown }).vibrate
      expect(buzz(BUZZ.star)).toBe(false)
    })
  })
})

describe('벽돌 줄눈', () => {
  it('긴 쪽을 따라 12단위마다, 벽 사각형 안에만', () => {
    const h = { x: 10, y: 20, w: 50, h: 8 }
    const j = brickJoints(h)
    expect(j.map((l) => l.x1)).toEqual([22, 34, 46])
    for (const l of j) {
      expect(l.y1).toBeGreaterThan(h.y)
      expect(l.y2).toBeLessThan(h.y + h.h)
    }
    const v = brickJoints({ x: 5, y: 5, w: 8, h: 30 })
    expect(v.map((l) => l.y1)).toEqual([17, 29])
    expect(brickJoints({ x: 0, y: 0, w: 8, h: 8 })).toEqual([])
  })
})

describe('닿아 눌린 몸 — 그림 반지름(JELLY_R) > 판정 반지름(SHIP_R)이라 벽에 박혀 보이지 않게', () => {
  const near = (sq: ReturnType<typeof contactSquish>) => (sq ? sq.k * JELLY_R : JELLY_R)

  it('열린 곳이면 그대로(null)', () => {
    expect(contactSquish(160, 112, [], ARENA_W, ARENA_H, JELLY_R)).toBeNull()
  })

  it.each([
    ['왼쪽 틀', SHIP_R, 112, 180],
    ['오른쪽 틀', ARENA_W - SHIP_R, 112, 0],
    ['위 틀', 160, SHIP_R, -90],
    ['아래 틀', 160, ARENA_H - SHIP_R, 90],
  ])('%s에 판정 반지름만큼 붙으면 그쪽으로 눌려 몸 가장자리 = 틀', (_, x, y, deg) => {
    const sq = contactSquish(x as number, y as number, [], ARENA_W, ARENA_H, JELLY_R)
    expect(sq?.deg).toBe(deg)
    expect(near(sq)).toBeCloseTo(SHIP_R, 6)
    expect(sq!.spread).toBeGreaterThan(1)
  })

  it('벽(엔진 좌표 fp)도 같다 — 벽 오른쪽 면에 붙으면 왼쪽(180도)으로', () => {
    const wall = { x: 100 * FP, y: 80 * FP, w: 8 * FP, h: 60 * FP }
    const sq = contactSquish(108 + SHIP_R, 110, [wall], ARENA_W, ARENA_H, JELLY_R, FP)
    expect(sq?.deg).toBe(180)
    expect(near(sq)).toBeCloseTo(SHIP_R, 6)
    // 벽 오른쪽 위 모서리가 왼쪽 아래 대각선에 있으면 그 방향(135도, y는 아래가 +)으로
    const corner = contactSquish(108 + 4, 80 - 4, [wall], ARENA_W, ARENA_H, JELLY_R, FP)
    expect(corner?.deg).toBeCloseTo(135, 6)
  })

  it('가장 가까운 면을 고르고, 너무 깊으면 minK에서 멈춘다', () => {
    const wall = { x: 0, y: 100 * FP, w: 60 * FP, h: 8 * FP }
    // 위 틀까지 3, 벽까지 7 → 위 틀
    expect(contactSquish(30, 3, [wall], ARENA_W, ARENA_H, JELLY_R, FP)?.deg).toBe(-90)
    expect(contactSquish(30, 1, [], ARENA_W, ARENA_H, JELLY_R)?.k).toBe(0.55)
  })
})

describe('카드 796 마감: 결과 지연(움직임 줄이기 0ms)·위끝 팝업 방향·첫 방문 헤더 문구', () => {
  it('보통 움직임에서는 RESULT_DELAY_MS(≥600ms), 움직임 줄이기에서는 0ms', () => {
    expect(recoilResultDelay(false)).toBe(RESULT_DELAY_MS)
    expect(recoilResultDelay(false)).toBeGreaterThanOrEqual(600)
    expect(recoilResultDelay(true)).toBe(0)
  })

  it('판 위끝 가까이(y < 34)에서 먹은 별 팝업은 아래로, 나머지는 위로 띄운다', () => {
    expect(floatDown(12)).toBe(true)
    expect(floatDown(33.9)).toBe(true)
    expect(floatDown(34)).toBe(false)
    expect(floatDown(112)).toBe(false)
  })

  it("R5: 아직 끝낸 Daily 판이 없으면 'Restart', 끝낸 뒤에는 'Replay Daily'(도전·끝남·Practice는 그대로)", () => {
    expect(newGameButtonLabel({ challenge: false, over: false, mode: 'daily', dailyDone: false })).toBe('Restart')
    expect(newGameButtonLabel({ challenge: false, over: false, mode: 'daily', dailyDone: true })).toBe('Replay Daily')
    expect(newGameButtonLabel({ challenge: false, over: true, mode: 'daily', dailyDone: false })).toBe('Play again')
    expect(newGameButtonLabel({ challenge: false, over: true, mode: 'daily', dailyDone: true })).toBe('Play again')
    expect(newGameButtonLabel({ challenge: false, over: false, mode: 'practice', dailyDone: false })).toBe('New Board')
    expect(newGameButtonLabel({ challenge: true, over: false, mode: 'practice', dailyDone: false })).toBe('Restart')
    expect(newGameButtonLabel({ challenge: true, over: true, mode: 'practice', dailyDone: false })).toBe('Rematch')
  })
})
