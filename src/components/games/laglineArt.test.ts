import { describe, expect, it } from 'vitest'
import { HOPPER, LOG, SOIL, SOIL_ALT, SOIL_LAG4, STONE, rowSoil } from './laglineArt'

// 카드 797 2차: 흙밭 위 판 요소 대비 ≥3:1(WCAG 1.4.11), 판 글자 ≥4.5:1 — 그림 색 상수로 잰다(e2e는 페이지에서 다시 잰다).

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
/** a를 p만큼 b 위에 섞은 색(color-mix in srgb와 같은 셈) */
const mix = (a: string, b: string, p: number) =>
  '#' +
  rgb(a)
    .map((v, i) => Math.round(v * p + rgb(b)[i] * (1 - p)).toString(16).padStart(2, '0'))
    .join('')

const SUNFLOWER = '#ffd966'
const INK = '#5b3a1e'
const INK_SOFT = '#7a5636'
const LEAF_TEXT = '#2f6b4f'
const CORAL_TEXT = '#b3431f'
const GROUNDS = [SOIL, SOIL_ALT, SOIL_LAG4, mix(SUNFLOWER, SOIL_ALT, 0.55), mix(SUNFLOWER, SOIL_LAG4, 0.55)]
const minOver = (c: string) => Math.min(...GROUNDS.map((g) => ratio(c, g)))

describe('Lagline 흙밭 대비', () => {
  it('돌담·통나무·메뚜기 면 ≥3:1 (흙·번갈이·4박 줄·떨어질 줄 어디서나)', () => {
    expect(minOver(STONE)).toBeGreaterThanOrEqual(3.8)
    expect(minOver(LOG)).toBeGreaterThanOrEqual(3.7)
    expect(minOver(HOPPER)).toBeGreaterThanOrEqual(3.45) // 3.50
  })
  it('윤곽(ink)·예고 고리(ink-soft)·떨어질 줄 테두리(leaf-text)·부딪힌 고리(coral-text)', () => {
    expect(minOver(INK)).toBeGreaterThanOrEqual(7)
    expect(minOver(INK_SOFT)).toBeGreaterThanOrEqual(4.5) // 고리 안 ⤒ 글리프도 이 색
    expect(minOver(LEAF_TEXT)).toBeGreaterThanOrEqual(4.3)
    expect(minOver(CORAL_TEXT)).toBeGreaterThanOrEqual(3.9)
  })
  it('줄 흙: 박마다 번갈이, 4박 지연 줄', () => {
    expect(rowSoil({ alt: false, lag4: false })).toBe(SOIL)
    expect(rowSoil({ alt: true, lag4: false })).toBe(SOIL_ALT)
    expect(rowSoil({ alt: true, lag4: true })).toBe(SOIL_LAG4)
    expect(rowSoil({ alt: false, lag4: true })).toBe(SOIL_LAG4)
  })
})
