import { describe, expect, it } from 'vitest'
import {
  BADGE_BG,
  BADGE_IN_BG,
  INK,
  LEAF_DARK,
  PENCIL,
  SOIL,
  SOIL_PULSE,
  TILE_EDGE_OUT,
  TILE_IN,
  TILE_OUT,
  TRAY_EDGE,
} from './slidingArt'

// 카드 827 2차: 정원 나무 조각 판 대비 ≥3:1(판 요소), 숫자 글자 ≥4.5:1(진단 때 4.02).

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.7152 * 0 + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

describe('Sliding Puzzle 정원 나무 조각 대비(카드 827 2차)', () => {
  it('타일 숫자 글자(INK) — 일반 배지·제자리 배지 위 ≥4.5:1 (진단 때 4.02)', () => {
    expect(ratio(INK, BADGE_BG)).toBeGreaterThanOrEqual(12)
    expect(ratio(INK, BADGE_IN_BG)).toBeGreaterThanOrEqual(10)
  })

  it('나무 조각(TILE_IN·TILE_OUT) — 빈칸 흙 자리(SOIL) 위 ≥3:1', () => {
    expect(ratio(TILE_IN, SOIL)).toBeGreaterThanOrEqual(6)
    expect(ratio(TILE_OUT, SOIL)).toBeGreaterThanOrEqual(5)
  })

  it('연필 선 스케치(PENCIL) — 이동 중 나무 조각(TILE_OUT) 위 ≥3:1', () => {
    expect(ratio(PENCIL, TILE_OUT)).toBeGreaterThanOrEqual(5)
  })

  it('조각 테두리·제자리 배지 테두리·빈칸 반짝임 ≥3:1', () => {
    expect(ratio(TILE_EDGE_OUT, TILE_OUT)).toBeGreaterThanOrEqual(5)
    expect(ratio(LEAF_DARK, BADGE_IN_BG)).toBeGreaterThanOrEqual(4.5)
    expect(ratio(SOIL_PULSE, SOIL)).toBeGreaterThanOrEqual(5)
    expect(ratio(TILE_IN, TRAY_EDGE)).toBeGreaterThanOrEqual(7)
  })
})
