import { describe, expect, it } from 'vitest'
import { BULB, DUG, PLUM, SOIL, SOIL_BGS, SOIL_CHIP, soilVariant } from './strataArt'

// 카드 825 2차: 흙 칸·단면 위 판 요소 대비 ≥3:1(WCAG 1.4.11), 칩 글자 ≥4.5:1 — 그림 색 상수로 잰다(e2e/strata.spec은 페이지에서 다시 잰다).
// 진단 때 단면 표시(호박색 35% 덮개)는 빈 칸과 2.46:1이었다.

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** a를 p만큼 b 위에 섞은 색 */
const mix = (a: string, b: string, p: number) =>
  '#' +
  rgb(a)
    .map((v, i) => Math.round(v * p + rgb(b)[i] * (1 - p)).toString(16).padStart(2, '0'))
    .join('')

const CREAM = '#fff3dc'
const PAPER = '#fffaf0'
const INK_SOFT = '#7a5636'
const CORAL_TEXT = '#b3431f'
/** 단면 흙 위 지층 줄(rgba(190,146,86,.32)) */
const STRIPE = mix('#be9256', DUG, 0.32)
const DUG_GROUNDS = [DUG, STRIPE]
const minOver = (c: string, grounds: string[]) => Math.min(...grounds.map((g) => ratio(c, g)))

describe('Strata 흙밭 대비', () => {
  it('알뿌리 단면(자두) — 단면 흙·지층 줄 위 ≥3:1 (진단 때 2.46)', () => {
    expect(minOver(PLUM, DUG_GROUNDS)).toBeGreaterThanOrEqual(4.5) // 4.80
    expect(ratio(PLUM, DUG)).toBeGreaterThanOrEqual(6) // 6.08
  })
  it('심은 알뿌리(크림) — 안 판 흙 위 ≥3:1, 맞음 고리(자두)와 ≥3:1', () => {
    expect(ratio(BULB, SOIL)).toBeGreaterThanOrEqual(3.5) // 3.51
    expect(ratio(PLUM, BULB)).toBeGreaterThanOrEqual(6.9) // 6.98
  })
  it('흙 칸 — 판 카드(크림·종이) 위 ≥3:1, 판 층과 안 판 층 사이 ≥3:1', () => {
    expect(minOver(SOIL, [CREAM, PAPER])).toBeGreaterThanOrEqual(3.5)
    expect(ratio(SOIL, DUG)).toBeGreaterThanOrEqual(3) // 3.05
  })
  it('판 층 칸 테두리(ink-soft)·어긋남 고리(coral-text) — 단면 흙·지층 줄 위 ≥3:1', () => {
    expect(minOver(INK_SOFT, DUG_GROUNDS)).toBeGreaterThanOrEqual(4) // 4.09
    expect(minOver(CORAL_TEXT, DUG_GROUNDS)).toBeGreaterThanOrEqual(3.5) // 3.51
  })
  it('질의 칩 번호(크림) — 짙은 흙 칩 위 글자 ≥4.5:1, 지금 보는 층 고리(coral-text) — 크림 위 ≥3:1', () => {
    expect(ratio(BULB, SOIL_CHIP)).toBeGreaterThanOrEqual(4.5) // 5.32
    expect(ratio(CORAL_TEXT, CREAM)).toBeGreaterThanOrEqual(5) // 5.11
  })
  it('흙 알갱이 무늬 세 벌 — 위아래·옆 칸끼리 같은 무늬가 아니다', () => {
    expect(new Set(SOIL_BGS).size).toBe(3)
    for (let r = 0; r < 6; r++)
      for (let c = 0; c < 5; c++) {
        const v = soilVariant(r, c)
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThan(3)
        expect(v).not.toBe(soilVariant(r, c + 1))
        expect(v).not.toBe(soilVariant(r + 1, c))
      }
  })
})
