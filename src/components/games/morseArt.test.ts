import { describe, expect, it } from 'vitest'
import {
  BRASS_DASH,
  BRASS_TOP,
  CORAL_TEXT,
  CREAM,
  DESK_EDGE,
  DESK_PAPER,
  DESK_WOOD,
  GAUGE_DASH,
  GAUGE_DOT,
  GAUGE_TRACK,
  INK,
  INK_SOFT,
  LEAF_BG,
  LEAF_EDGE,
  LEAF_TEXT,
  NOTE_COLORS,
  RIBBON_BG,
  SEED_FILL,
  SPROUT_STEM,
  WAX_SEAL,
  patternText,
  symbolGlyph,
} from './morseArt'

// 카드 824 2차: 정원 우편 송신대 대비 검증 — 글자 ≥4.5:1, 판 요소 ≥3:1.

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

describe('Morse Relay 정원 우편 송신대 대비(카드 824 2차)', () => {
  it('크림 쪽지 5상태 글자 대비 ≥4.5:1, 테두리 대비 ≥3:1', () => {
    for (const [name, c] of Object.entries(NOTE_COLORS)) {
      expect(ratio(c.text, c.bg), `${name} text vs bg`).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c.border, c.bg), `${name} border vs bg`).toBeGreaterThanOrEqual(3)
    }
  })

  it('HUD·안내·명판·끝 도장 글자 대비 ≥4.5:1', () => {
    expect(ratio(INK, CREAM), 'key label INK on CREAM').toBeGreaterThanOrEqual(12)
    expect(ratio(INK_SOFT, DESK_PAPER), 'level text on desk paper').toBeGreaterThanOrEqual(7)
    expect(ratio(INK_SOFT, RIBBON_BG), 'ribbon legend on ribbon').toBeGreaterThanOrEqual(7)
    expect(ratio(CORAL_TEXT, CREAM), 'lives hearts on cream').toBeGreaterThanOrEqual(5)
    expect(ratio(LEAF_TEXT, LEAF_BG), 'combo & dash label on leaf bg').toBeGreaterThanOrEqual(7)
    expect(ratio(LEAF_EDGE, LEAF_BG), 'combo border on leaf bg').toBeGreaterThanOrEqual(4.5)
    expect(ratio(NOTE_COLORS.mistake.text, CREAM), 'dead stamp text on cream').toBeGreaterThanOrEqual(7)
  })

  it('종이 리본 도장(씨앗·새싹 줄기)·게이지·놋쇠 키 요소 대비 ≥3:1', () => {
    expect(ratio(SEED_FILL, RIBBON_BG), 'seed stamp on ribbon').toBeGreaterThanOrEqual(7)
    expect(ratio(SPROUT_STEM, RIBBON_BG), 'sprout stem on ribbon').toBeGreaterThanOrEqual(5)
    expect(ratio(GAUGE_DOT, GAUGE_TRACK), 'dot gauge on track').toBeGreaterThanOrEqual(4)
    expect(ratio(GAUGE_DASH, GAUGE_TRACK), 'dash gauge on track').toBeGreaterThanOrEqual(4.5)
    expect(ratio(DESK_PAPER, DESK_EDGE), 'desk paper vs wood edge').toBeGreaterThanOrEqual(9)
    expect(ratio(BRASS_TOP, DESK_EDGE), 'brass bell vs wood edge').toBeGreaterThanOrEqual(4)
    expect(ratio(BRASS_DASH, CREAM), 'dash bell color vs cream').toBeGreaterThanOrEqual(5)
    expect(ratio(WAX_SEAL, CREAM), 'wax seal vs cream').toBeGreaterThanOrEqual(4.5)
    expect(ratio(CREAM, DESK_WOOD), 'cream label vs wood key base').toBeGreaterThanOrEqual(4.5)
  })

  it('부호 글자 변환: 점=•, 대시=—', () => {
    expect(symbolGlyph('.')).toBe('•')
    expect(symbolGlyph('-')).toBe('—')
    expect(patternText(['.', '-', '.'])).toBe('• — •')
    expect(patternText([])).toBe('\u00a0')
  })
})
