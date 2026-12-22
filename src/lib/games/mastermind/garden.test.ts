import { describe, expect, it } from 'vitest'
import { CODE_LENGTH, NUM_COLORS, isValidGuess } from './engine'
import {
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  MASTERMIND_COLORS,
  NEXT_DIFFICULTY,
  OVERLAY_SHIELD_MS,
  PEG_PALETTE,
  PREV_DIFFICULTY,
  bestTriesFromStats,
  contrast,
  createMastermindGame,
  draftToCode,
  easierDifficultyCta,
  emptyDraft,
  evaluateWinRating,
  generateSecretCode,
  guessesRemainingForDifficulty,
  nextDifficultyCta,
  nextEmptySlot,
  statusHintCopy,
  submitMastermindGuess,
} from './garden'

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function srgbToLin(v: number): number {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

const CVD_MATRICES = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
} as const

function simCvdLab(hex: string, mat: readonly (readonly number[])[]): [number, number, number] {
  const lin = hexToRgb(hex).map(srgbToLin)
  const out = mat.map((row) =>
    Math.max(0, Math.min(1, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])),
  )
  const [r, g, b] = out
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
  const y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.0
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

function deltaE(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

describe('mastermind/garden — 6색 CVD 이중 단서 페그 & WCAG 2.1 수학 검산', () => {
  it('6개 페그가 고유 id(0~5)·번호(1~6)·기하 심볼·이름을 가지며 심볼/잉크 대비 >= 4.5:1, 테두리 대비 >= 3.0:1을 만족한다', () => {
    expect(PEG_PALETTE).toHaveLength(NUM_COLORS)
    expect(PEG_PALETTE.map((p) => p.id)).toEqual([0, 1, 2, 3, 4, 5])
    expect(PEG_PALETTE.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6])
    expect(new Set(PEG_PALETTE.map((p) => p.shape)).size).toBe(NUM_COLORS)
    expect(new Set(PEG_PALETTE.map((p) => p.name)).size).toBe(NUM_COLORS)

    for (const peg of PEG_PALETTE) {
      expect(contrast(peg.ink, peg.fill), `${peg.name} ink/fill`).toBeGreaterThanOrEqual(4.5)
      expect(
        contrast(peg.border, MASTERMIND_COLORS.paperBg),
        `${peg.name} border/paper`,
      ).toBeGreaterThanOrEqual(3.0)
      expect(
        contrast(peg.border, MASTERMIND_COLORS.boardFrameBg),
        `${peg.name} border/tray`,
      ).toBeGreaterThanOrEqual(3.0)
    }
  })

  it('Machado 2009 CVD 시뮬레이션(적록/청황 전 3종)에서 모든 페그 쌍의 ΔE >= 15를 확보한다', () => {
    for (const [mode, mat] of Object.entries(CVD_MATRICES)) {
      const labs = PEG_PALETTE.map((p) => simCvdLab(p.fill, mat))
      for (let i = 0; i < labs.length; i++) {
        for (let j = i + 1; j < labs.length; j++) {
          expect(
            deltaE(labs[i], labs[j]),
            `${mode} ${PEG_PALETTE[i].name}-${PEG_PALETTE[j].name}`,
          ).toBeGreaterThanOrEqual(15)
        }
      }
    }
  })

  it('모든 텍스트 쌍 >= 4.5:1, Exact 핀 >= 7.0:1, 핵심 비텍스트 UI 요소 >= 3.0:1을 만족한다', () => {
    const c = MASTERMIND_COLORS
    const textPairs: Array<[string, string, string]> = [
      ['inkDeep/paperBg', c.inkDeep, c.paperBg],
      ['inkDeep/paperTop', c.inkDeep, c.paperTop],
      ['inkDeep/boardFrameBg', c.inkDeep, c.boardFrameBg],
      ['inkDeep/rowActiveBg', c.inkDeep, c.rowActiveBg],
      ['inkDeep/cozyPanelBottom', c.inkDeep, c.cozyPanelBottom],
      ['inkSoft/paperBg', c.inkSoft, c.paperBg],
      ['inkSoft/paperTop', c.inkSoft, c.paperTop],
      ['inkSoft/pillBg', c.inkSoft, c.pillBg],
      ['inkSoft/rowCardBg', c.inkSoft, c.rowCardBg],
      ['inkSoft/rowActiveBg', c.inkSoft, c.rowActiveBg],
      ['inkSoft/rowEmptyBg', c.inkSoft, c.rowEmptyBg],
      ['inkSoft/segmentInactiveBg', c.inkSoft, c.segmentInactiveBg],
      ['inkSoft/boardFrameBg', c.inkSoft, c.boardFrameBg],
      ['inkSoft/cozyPanelBottom', c.inkSoft, c.cozyPanelBottom],
      ['overlayGoalInk/cozyPanelBottom', c.overlayGoalInk, c.cozyPanelBottom],
      ['leftLowInk/leftLowBg', c.leftLowInk, c.leftLowBg],
      ['dupOnInk/dupOnBg', c.dupOnInk, c.dupOnBg],
      ['dupOffInk/dupOffBg', c.dupOffInk, c.dupOffBg],
      ['segmentActiveInk/Bg', c.segmentActiveInk, c.segmentActiveBg],
      ['segmentInactiveInk/Bg', c.segmentInactiveInk, c.segmentInactiveBg],
      ['btnInk/btnBg', c.btnInk, c.btnBg],
      ['btnDisabledInk/Bg', c.btnDisabledInk, c.btnDisabledBg],
      ['confirmInk/Bg', c.confirmInk, c.confirmBg],
      ['confirmActionInk/Bg', c.confirmActionInk, c.confirmActionBg],
      ['primaryBtnInk/Bg', c.primaryBtnInk, c.primaryBtnBg],
      ['badgeGeniusInk/Bg', c.badgeGeniusInk, c.badgeGeniusBg],
      ['badgeSharpInk/Bg', c.badgeSharpInk, c.badgeSharpBg],
      ['badgeCrackedInk/Bg', c.badgeCrackedInk, c.badgeCrackedBg],
      ['badgeBestInk/Bg', c.badgeBestInk, c.badgeBestBg],
      ['badgeLoseInk/Bg', c.badgeLoseInk, c.badgeLoseBg],
    ]
    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(4.5)
    }

    // Exact pin >= 7.0:1
    expect(contrast(c.pinExactFill, c.rowCardBg)).toBeGreaterThanOrEqual(7.0)
    expect(contrast(c.pinExactFill, c.boardFrameBg)).toBeGreaterThanOrEqual(7.0)

    // Non-text UI >= 3.0:1
    const uiPairs: Array<[string, string, string]> = [
      ['pinMisplaced/rowCardBg', c.pinMisplacedStroke, c.rowCardBg],
      ['pinMisplaced/boardFrameBg', c.pinMisplacedStroke, c.boardFrameBg],
      ['pinEmptyBorder/rowCardBg', c.pinEmptyBorder, c.rowCardBg],
      ['pinEmptyBorder/pinEmptyBg', c.pinEmptyBorder, c.pinEmptyBg],
      ['draftSlotBorder/draftSlotBg', c.draftSlotBorder, c.draftSlotBg],
      ['draftSlotActiveBorder/ActiveBg', c.draftSlotActiveBorder, c.draftSlotActiveBg],
      ['rowBorder/rowCardBg', c.rowBorder, c.rowCardBg],
      ['rowActiveBorder/rowActiveBg', c.rowActiveBorder, c.rowActiveBg],
      ['boardOuterBorder/paperBg', c.boardOuterBorder, c.paperBg],
      ['btnDisabledBorder/paperBg', c.btnDisabledBorder, c.paperBg],
      ['leftLowBorder/paperBg', c.leftLowBorder, c.paperBg],
      ['focusRing/paperBg', c.focusRing, c.paperBg],
      ['focusRing/boardFrameBg', c.focusRing, c.boardFrameBg],
      ['focusRing/cozyPanelBottom', c.focusRing, c.cozyPanelBottom],
    ]
    for (const [label, a, b] of uiPairs) {
      expect(contrast(a, b), label).toBeGreaterThanOrEqual(3.0)
    }
  })
})

describe('mastermind/garden — 난이도 3단계·코드 생성·제출·드래프트·등급·카피 분기', () => {
  it('Starter는 중복 없는 4색(10회), Classic은 중복 허용(10회), Master는 중복 허용(8회)을 보장한다', () => {
    expect(DIFFICULTIES).toEqual(['starter', 'classic', 'master'])
    expect(OVERLAY_SHIELD_MS).toBe(400)
    expect(DIFFICULTY_CONFIGS.starter).toMatchObject({
      allowDuplicates: false,
      maxGuesses: 10,
      tabSpec: 'No dup · 10',
      ruleBadge: 'No duplicates',
    })
    expect(DIFFICULTY_CONFIGS.classic).toMatchObject({
      allowDuplicates: true,
      maxGuesses: 10,
      tabSpec: 'Dup ON · 10',
      ruleBadge: 'Duplicates ON',
    })
    expect(DIFFICULTY_CONFIGS.master).toMatchObject({
      allowDuplicates: true,
      maxGuesses: 8,
      tabSpec: 'Dup ON · 8',
      ruleBadge: 'Duplicates ON',
    })

    const rng = mulberry32(42)
    for (let i = 0; i < 60; i++) {
      const code = generateSecretCode('starter', rng)
      expect(isValidGuess(code)).toBe(true)
      expect(new Set(code).size).toBe(CODE_LENGTH)
    }

    // Degenerate RNG returning 0 still produces 4 distinct colors in Starter
    expect(new Set(generateSecretCode('starter', () => 0)).size).toBe(CODE_LENGTH)

    // Classic & Master allow duplicates deterministically
    expect(generateSecretCode('classic', () => 0.5)).toEqual([3, 3, 3, 3])
    expect(generateSecretCode('master', () => 0)).toEqual([0, 0, 0, 0])
  })

  it('Master 난이도는 8회 실패 시 패배 처리하고 8회차 정답은 승리 처리한다', () => {
    let state = createMastermindGame('master', () => 0) // secret = [0, 0, 0, 0]
    expect(guessesRemainingForDifficulty(state, 'master')).toBe(8)

    for (let i = 0; i < 7; i++) {
      state = submitMastermindGuess(state, [1, 1, 1, 1], 'master')
      expect(state.status).toBe('playing')
    }
    expect(guessesRemainingForDifficulty(state, 'master')).toBe(1)

    const wonOn8 = submitMastermindGuess(state, [0, 0, 0, 0], 'master')
    expect(wonOn8.status).toBe('won')
    expect(guessesRemainingForDifficulty(wonOn8, 'master')).toBe(0)

    const lostOn8 = submitMastermindGuess(state, [2, 2, 2, 2], 'master')
    expect(lostOn8.status).toBe('lost')
    expect(guessesRemainingForDifficulty(lostOn8, 'master')).toBe(0)
  })

  it('드래프트 슬롯·Best 계산·등급·다음 난이도 CTA·모바일/데스크톱 카피 분기가 정확하다', () => {
    expect(emptyDraft()).toEqual([null, null, null, null])
    expect(draftToCode([0, 1, null, 3])).toBeNull()
    expect(draftToCode([0, 1, 2, 3])).toEqual([0, 1, 2, 3])
    expect(nextEmptySlot([0, null, 2, null], 0)).toBe(1)
    expect(nextEmptySlot([0, 1, null, 3], 3)).toBe(2)
    expect(nextEmptySlot([0, 1, 2, 3], 2)).toBe(2)

    expect(bestTriesFromStats({ wins: 0, dist: { '10': 2 } })).toBeNull()
    expect(bestTriesFromStats({ wins: 2, dist: { '6': 1, '3': 1, '10': 1 } })).toBe(3)

    expect(evaluateWinRating(1).tier).toBe('genius')
    expect(evaluateWinRating(3).tier).toBe('genius')
    expect(evaluateWinRating(4).tier).toBe('sharp')
    expect(evaluateWinRating(6).tier).toBe('sharp')
    expect(evaluateWinRating(7).tier).toBe('cracked')
    expect(evaluateWinRating(10).tier).toBe('cracked')

    expect(NEXT_DIFFICULTY).toEqual({ starter: 'classic', classic: 'master', master: null })
    expect(nextDifficultyCta('starter')).toBe('Try Classic')
    expect(nextDifficultyCta('classic')).toBe('Try Master')
    expect(nextDifficultyCta('master')).toBeNull()

    expect(PREV_DIFFICULTY).toEqual({ starter: null, classic: 'starter', master: 'classic' })
    expect(easierDifficultyCta('starter')).toBeNull()
    expect(easierDifficultyCta('classic')).toBe('Try Starter')
    expect(easierDifficultyCta('master')).toBe('Try Classic')

    for (const mode of ['building', 'ready', 'lastTry', 'gameover', 'reviewing'] as const) {
      const copy = statusHintCopy(mode)
      expect(copy.mobile).not.toMatch(/\b(click|space)\b/i)
      expect(copy.desktop).not.toMatch(/\btap\b/i)
      expect(copy.mobile).not.toMatch(/\bpick\b/i)
      expect(copy.desktop).not.toMatch(/\bpick\b/i)
    }
    expect(statusHintCopy('lastTry')).toEqual({
      mobile: 'Last try — make it count!',
      desktop: 'Last try — make it count!',
    })
    expect(statusHintCopy('building').desktop).not.toContain('Backspace')
    expect(statusHintCopy('building').desktop).not.toContain('Esc')
  })
})
