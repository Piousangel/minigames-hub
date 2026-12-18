import { describe, expect, it } from 'vitest'
import { SIZE } from '@/lib/games/gomoku/engine'
import {
  DUST_FROM,
  EDGE_UNITS,
  FEEL_MS,
  LINE_DELAY_MS,
  LINE_MS,
  PETAL_DELAY_MS,
  RESULT_DELAY_MS,
  SPARKLE_LAG_MS,
  boardUnits,
  dustBits,
  gridInsetPct,
  nearestPoint,
  petalBits,
  pointPct,
  pointPitchPx,
  stoneDelay,
} from './gomokuFeel'
import { FURROW, SOIL_HI, SOIL_LO, STONE, WIN_LINE } from './gomokuArt'

// 카드 828 2차(판·돌 겉모습·손맛·390 터치) — 화면 전용 순수 함수와 색. 엔진은 읽기만 한다.

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (h: string) => {
  const [r, g, b] = hex(h).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const SOILS = [SOIL_HI, SOIL_LO]

describe('Gomoku 2차 판 좌표', () => {
  it('바깥 줄은 판 끝에서 같은 거리, 줄 간격은 일정', () => {
    const n = boardUnits(SIZE)
    expect(n).toBeCloseTo(SIZE - 1 + 2 * EDGE_UNITS)
    expect(pointPct(0, SIZE)).toBeCloseTo(100 - pointPct(SIZE - 1, SIZE))
    const gaps = Array.from({ length: SIZE - 1 }, (_, k) => pointPct(k + 1, SIZE) - pointPct(k, SIZE))
    for (const g of gaps) expect(g).toBeCloseTo(100 / n)
    // 버튼 격자: 칸 가운데 = 교차점(첫 칸 가운데가 첫 줄)
    expect(gridInsetPct(SIZE) + 100 / n / 2).toBeCloseTo(pointPct(0, SIZE))
  })

  it('390 교차점 22.3px → 24.1px(판 358 → 374), 1366 판 416px은 25.9px → 26.8px', () => {
    const old = (board: number) => (board * (1 - 2 * 0.0333)) / SIZE // 예전: 3.33% 여백 + 15칸
    expect(old(358)).toBeCloseTo(22.3, 1)
    expect(pointPitchPx(374, SIZE)).toBeCloseTo(24.1, 1)
    expect(pointPitchPx(374, SIZE) / old(358)).toBeGreaterThan(1.08)
    expect(old(416)).toBeCloseTo(25.9, 1)
    expect(pointPitchPx(416, SIZE)).toBeCloseTo(26.8, 1)
    expect(pointPitchPx(416, SIZE)).toBeGreaterThan(old(416))
  })
})

describe('Gomoku 2차 너그러운 판정(오착 시험)', () => {
  const W = 374
  const pitch = pointPitchPx(W, SIZE)
  const px = (k: number) => (pointPct(k, SIZE) / 100) * W

  it('모든 교차점 × 한 칸 안 49개 지점(±0.45칸) — 가장 가까운 교차점에만 놓인다(오착 0 / 11025)', () => {
    const offs = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45]
    let miss = 0
    let n = 0
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        for (const dx of offs)
          for (const dy of offs) {
            n++
            if (nearestPoint(px(c) + dx * pitch, px(r) + dy * pitch, W, W, SIZE) !== r * SIZE + c) miss++
          }
    expect(n).toBe(SIZE * SIZE * 49)
    expect(miss).toBe(0)
  })

  it('두 교차점 사이 경계를 넘으면 옆 교차점(반 칸 ±0.02)', () => {
    const y = px(7)
    expect(nearestPoint(px(7) + 0.48 * pitch, y, W, W, SIZE)).toBe(7 * SIZE + 7)
    expect(nearestPoint(px(7) + 0.52 * pitch, y, W, W, SIZE)).toBe(7 * SIZE + 8)
  })

  it('나무 틀·여백을 눌러도 가장 가까운 바깥 줄 교차점(예전엔 3.33% 여백이 죽은 자리)', () => {
    expect(nearestPoint(1, 1, W, W, SIZE)).toBe(0)
    expect(nearestPoint(W - 1, 1, W, W, SIZE)).toBe(SIZE - 1)
    expect(nearestPoint(1, W - 1, W, W, SIZE)).toBe((SIZE - 1) * SIZE)
    expect(nearestPoint(W, W, W, W, SIZE)).toBe(SIZE * SIZE - 1)
    expect(nearestPoint(2, px(5), W, W, SIZE)).toBe(5 * SIZE)
    expect(nearestPoint(px(9), W - 2, W, W, SIZE)).toBe((SIZE - 1) * SIZE + 9)
    // 예전 판에서 누름이 먹는 넓이(15×15 버튼 = 판의 93.33%²) — 이제 판 전체
    expect(Math.round(0.9333 ** 2 * 100)).toBe(87)
  })

  it('판 밖·크기 0이면 놓지 않는다', () => {
    expect(nearestPoint(-1, 10, W, W, SIZE)).toBeNull()
    expect(nearestPoint(10, W + 1, W, W, SIZE)).toBeNull()
    expect(nearestPoint(10, 10, 0, 0, SIZE)).toBeNull()
    expect(nearestPoint(Number.NaN, 10, W, W, SIZE)).toBeNull()
  })
})

describe('Gomoku 2차 대비(판 요소 ≥3:1, 흙 바닥 가운데·가장자리 둘 다)', () => {
  it('검은 돌·흰 돌 면과 테두리, 고랑', () => {
    for (const soil of SOILS) {
      expect(ratio(STONE.black.body, soil), `black body/${soil}`).toBeGreaterThanOrEqual(3)
      expect(ratio(STONE.black.rim, soil), `black rim/${soil}`).toBeGreaterThanOrEqual(3)
      expect(ratio(STONE.white.body, soil), `white body/${soil}`).toBeGreaterThanOrEqual(3)
      expect(ratio(STONE.white.rim, soil), `white rim/${soil}`).toBeGreaterThanOrEqual(3)
      expect(ratio(FURROW, soil), `furrow/${soil}`).toBeGreaterThanOrEqual(3)
      // 이긴 줄 아래 잉크 띠(줄 둘레)
      expect(ratio(WIN_LINE.under, soil)).toBeGreaterThanOrEqual(3)
    }
    // 예전(네온 밤 판 #1a1830 위 검은 돌 #3a4a6a~#0a0e1c) 1.11~1.94 — 이제 모두 3 이상
    expect(ratio('#3a4a6a', '#1a1830')).toBeLessThan(2)
  })

  it('이긴 줄 색은 아래 잉크 띠와 ≥3:1, 마지막 수 표시는 돌 면과 ≥3:1', () => {
    expect(ratio(WIN_LINE.mine, WIN_LINE.under)).toBeGreaterThanOrEqual(3)
    expect(ratio(WIN_LINE.cpu, WIN_LINE.under)).toBeGreaterThanOrEqual(3)
    expect(ratio('#fff3dc', STONE.black.body)).toBeGreaterThanOrEqual(3)
    expect(ratio('#5b3a1e', STONE.white.body)).toBeGreaterThanOrEqual(3)
  })

  it("판 위 글자('생각 중' 이름표 ink on cream)는 ≥4.5:1", () => {
    expect(ratio('#5b3a1e', '#fff3dc')).toBeGreaterThanOrEqual(4.5)
  })
})

describe('Gomoku 2차 손맛 시간·그림(난수 없음)', () => {
  it('다섯 돌 반짝이·선 긋기는 결과 창 전에 끝난다', () => {
    expect(stoneDelay(4) + SPARKLE_LAG_MS + FEEL_MS.sparkle).toBeLessThanOrEqual(RESULT_DELAY_MS)
    expect(LINE_DELAY_MS + LINE_MS).toBeLessThanOrEqual(RESULT_DELAY_MS)
    expect(PETAL_DELAY_MS).toBeLessThan(RESULT_DELAY_MS)
  })

  it('놓는 연출은 컴퓨터 응수(360ms) 안에 끝난다 — 내 돌 연출이 컴퓨터 돌과 겹치지 않게', () => {
    expect(FEEL_MS.drop).toBeLessThan(360)
    expect(FEEL_MS.drop * 0.5 + FEEL_MS.dust).toBeLessThan(360 + FEEL_MS.drop)
    expect(FEEL_MS.shake).toBeLessThanOrEqual(300)
  })

  it('흙 알갱이: 같은 수면 같은 그림, 돌 가장자리에서 나와 돌 밖(지름 0.5~1.05)까지', () => {
    expect(dustBits(17)).toEqual(dustBits(17))
    expect(dustBits(17)).not.toEqual(dustBits(18))
    for (let m = 1; m < 60; m++) {
      const bits = dustBits(m)
      expect(bits).toHaveLength(6)
      for (const b of bits) {
        expect(Math.hypot(b.sx, b.sy)).toBeCloseTo(DUST_FROM, 2)
        const d = Math.hypot(b.dx, b.dy)
        expect(d).toBeGreaterThan(0.5)
        expect(d).toBeLessThan(1.05)
        expect(b.r).toBeGreaterThan(0.05)
        expect(b.r).toBeLessThan(0.13)
      }
    }
  })

  it('꽃잎: 고정 각도·거리(같은 그림)', () => {
    const p = petalBits()
    expect(p).toEqual(petalBits())
    expect(p).toHaveLength(12)
    for (const b of p) expect(b.dist).toBeGreaterThan(1.5)
  })
})
