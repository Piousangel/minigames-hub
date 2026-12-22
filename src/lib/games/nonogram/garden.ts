/**
 * Nonogram 정원 종이 판 리마스터 — 크림 종이 팔레트·WCAG 2.1 대비 수학 검증·
 * 3단계 난이도(Easy 5×5 / Medium 7×7 / Hard 10×10) 큐레이션 정원 픽셀아트 24종·
 * 개별 숫자 단서 매칭(취소선)·Auto-X·Hint·Undo·진행도·상태별 안내 문구 단일 진실 공급원.
 */

import {
  clueEquals,
  colFilledClue,
  deriveClues,
  EMPTY,
  emptyGrid,
  FILLED,
  lineToClue,
  MARKED,
  rowFilledClue,
  SIZES,
  type Cell,
  type Clue,
  type Difficulty,
  type NonogramState,
  type Rng,
  type Solution,
} from './engine'

/** Solved GameOverlay 오픈 직후 관통 클릭 방지 쉴드(ms) */
export const OVERLAY_SHIELD_MS = 400

/** 포인터 입력 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 체크/힌트 피드백 토스트 표시 시간(ms) */
export const TOAST_DURATION_MS = 2600

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard']

export interface DifficultyConfig {
  id: Difficulty
  label: string
  shortLabel: string
  size: number
  sizeLabel: string
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: { id: 'easy', label: 'Easy', shortLabel: 'Easy', size: SIZES.easy, sizeLabel: '5×5' },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortLabel: 'Medium',
    size: SIZES.medium,
    sizeLabel: '7×7',
  },
  hard: { id: 'hard', label: 'Hard', shortLabel: 'Hard', size: SIZES.hard, sizeLabel: '10×10' },
}

export const NEXT_DIFFICULTY: Record<Difficulty, Difficulty | null> = {
  easy: 'medium',
  medium: 'hard',
  hard: null,
}

export function nextDifficultyCta(difficulty: Difficulty): string | null {
  if (difficulty === 'easy') return 'Try Medium'
  if (difficulty === 'medium') return 'Try Hard'
  return null
}

/**
 * 정원 종이 판 팔레트 (전 텍스트 ≥ 4.5:1, 핵심 비텍스트 UI/채움/X/오답/5×5선/포커스링 ≥ 3.0:1).
 * GameNonogram.tsx는 이 토큰만 import하여 사용하며 하드코딩 hex/rgba를 0건으로 유지한다.
 */
export const NONOGRAM_COLORS = {
  /** 크림 종이 & 보드 액자 */
  paperBg: '#fffaf0',
  boardFrameBg: '#f3e5c8',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',
  panelBg: '#fff8eb',
  panelBorder: '#6b4423',

  /** 보드 셀·선·크로스헤어 */
  cellEmptyBg: '#fffdf7',
  cellHoverLineBg: '#f2e2be',
  cellHoverActiveBg: '#e8d09e',
  cellBorder: '#8c6f4e',
  majorDivider: '#3a2410',
  revealGridLine: '#e8dcc4',

  /** 채움/X/오답/힌트 상태 */
  cellFilledBg: '#2c583b',
  cellFilledInnerEdge: '#1e3e29',
  cellMarkedInk: '#6b4423',
  cellWrongBg: '#b92b21',
  cellWrongInk: '#fffdf7',
  cellHintRing: '#b3431f',
  cellHintGlowBg: '#fde8be',

  /** 힌트 거터(행/열 숫자) */
  clueGutterBg: '#f6ebd5',
  clueGutterHotBg: '#ebd5a7',
  clueGutterDoneBg: '#e0eedb',
  clueActiveInk: '#2f1c0c',
  clueDoneInk: '#544332',
  clueCheckInk: '#1b5e34',

  /** 드래그 연속 카운트 배지 */
  dragBadgeBg: '#3a2410',
  dragBadgeInk: '#fffdf7',

  /** 정원 잉크 & HUD 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#613e1f',
  pillBg: '#fffdf7',
  pillBorder: '#6b4423',

  /** 난이도 세그먼트 컨트롤 */
  segmentTrackBg: '#ecdcb9',
  segmentBorder: '#6b4423',
  segmentActiveBg: '#b3431f',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** Fill / Mark / Auto-X / 도구 버튼 */
  modeFillActiveBg: '#2c583b',
  modeFillActiveInk: '#fffdf7',
  modeMarkActiveBg: '#7c3b0c',
  modeMarkActiveInk: '#fffdf7',
  autoXOnBg: '#1f6a3b',
  autoXOnInk: '#fffdf7',
  autoXOnBadgeBg: '#d8f3dc',
  autoXOnBadgeInk: '#144726',
  autoXOffBadgeBg: '#e8d6b3',
  autoXOffBadgeInk: '#3a2410',
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#efe6d4',
  btnDisabledBadgeBg: '#e4d8c1',
  btnDisabledBorder: '#735c46',
  btnDisabledInk: '#523e2c',

  /** 진행도 바 & Solved 배지 */
  progressTrackBg: '#e8d8b8',
  progressFillBg: '#2c583b',
  badgeBestBg: '#7c3b0c',
  badgeBestInk: '#fffdf7',
  badgeCleanBg: '#1f6a3b',
  badgeCleanInk: '#fffdf7',

  /** 피드백 토스트(Check / Hint) */
  toastOkBg: '#e3f3e6',
  toastOkBorder: '#1f6a3b',
  toastOkInk: '#144726',
  toastWarnBg: '#fde8e4',
  toastWarnBorder: '#a3221a',
  toastWarnInk: '#7a150f',
  toastInfoBg: '#fff3dc',
  toastInfoBorder: '#7c3b0c',
  toastInfoInk: '#4a2508',

  /** 주요 CTA·일시정지·확인 모달·오버레이·포커스 */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  confirmScrim: 'rgba(36, 22, 11, 0.72)',
  confirmBg: '#fff8ea',
  confirmBorder: '#4a2e16',
  confirmInk: '#3a2410',
  pauseCurtainBg: '#fff8ea',
  pauseCurtainBorder: '#5b3a1e',
  overlayBackdrop: 'rgba(36, 22, 11, 0.84)',
  overlayGoalInk: '#7c3b0c',
  focusRing: '#b3431f',
} as const

/** 클리어 컬러 리빌용 따뜻한 정원 픽셀아트 팔레트 */
export const REVEAL_PALETTE = {
  R: '#c83e30', // tulip crimson / berry / ladybug
  C: '#d96234', // terracotta petal / roof
  O: '#d47922', // marigold / lantern glow
  Y: '#d9a120', // sunflower gold / sun / honey
  G: '#2e6b40', // botanical pine / stem
  L: '#4f8a42', // fresh leaf sprout
  B: '#744625', // warm oak bark / acorn cap / pot
  T: '#ad743e', // honey oak / acorn nut / cottage wall
  S: '#346f85', // watering can / garden pond / umbrella
  K: '#3a2518', // espresso detail / bee stripe
  P: '#943e66', // plum blossom / butterfly wing
} as const

export type RevealColorKey = keyof typeof REVEAL_PALETTE

export interface GardenPuzzleSpec {
  id: string
  difficulty: Difficulty
  title: string
  /** '.' = blank, letter = RevealColorKey */
  art: readonly string[]
}

/**
 * 24 curated garden pixel-art puzzles (8 Easy 5×5, 8 Medium 7×7, 8 Hard 10×10).
 * Every puzzle has zero empty rows/columns and is verified uniquely line-solvable.
 */
export const CURATED_PUZZLES: readonly GardenPuzzleSpec[] = [
  // ── Easy 5×5 (8 puzzles) ────────────────────────────────────────────────
  {
    id: 'easy-tulip',
    difficulty: 'easy',
    title: 'Tulip',
    art: [
      'R.R.R',
      'RRRRR',
      '.RRR.',
      '..G..',
      '.GGG.',
    ],
  },
  {
    id: 'easy-mushroom',
    difficulty: 'easy',
    title: 'Mushroom',
    art: [
      '.RRR.',
      'RRRRR',
      'RRRRR',
      '..T..',
      '.TTT.',
    ],
  },
  {
    id: 'easy-acorn',
    difficulty: 'easy',
    title: 'Acorn',
    art: [
      '..B..',
      'BBBBB',
      '.TTT.',
      '.TTT.',
      '..T..',
    ],
  },
  {
    id: 'easy-heart',
    difficulty: 'easy',
    title: 'Garden Heart',
    art: [
      '.R.R.',
      'RRRRR',
      'RRRRR',
      '.RRR.',
      '..R..',
    ],
  },
  {
    id: 'easy-teacup',
    difficulty: 'easy',
    title: 'Teacup',
    art: [
      'SSSS.',
      'SSSSS',
      'SSSS.',
      '.SS..',
      'TTTTT',
    ],
  },
  {
    id: 'easy-sprout',
    difficulty: 'easy',
    title: 'Sprout',
    art: [
      'LL.GG',
      '.LGG.',
      '..G..',
      '..G..',
      'BBBBB',
    ],
  },
  {
    id: 'easy-pine',
    difficulty: 'easy',
    title: 'Pine Tree',
    art: [
      '..G..',
      '.GGG.',
      'GGGGG',
      '..B..',
      '.BBB.',
    ],
  },
  {
    id: 'easy-sun',
    difficulty: 'easy',
    title: 'Garden Sun',
    art: [
      'Y.Y.Y',
      '.YYY.',
      'YYYYY',
      '.YYY.',
      'Y.Y.Y',
    ],
  },

  // ── Medium 7×7 (8 puzzles) ──────────────────────────────────────────────
  {
    id: 'medium-watering-can',
    difficulty: 'medium',
    title: 'Watering Can',
    art: [
      '..SSSS.',
      '.S....S',
      'S.SSSSS',
      'SSSSSSS',
      '.SSSSSS',
      '..SSSSS',
      '..SSSSS',
    ],
  },
  {
    id: 'medium-lantern',
    difficulty: 'medium',
    title: 'Garden Lantern',
    art: [
      '...B...',
      '.BBBBB.',
      '.BYYYB.',
      '.BYOYB.',
      '.BYYYB.',
      '.BBBBB.',
      'BBBBBBB',
    ],
  },
  {
    id: 'medium-birdhouse',
    difficulty: 'medium',
    title: 'Birdhouse',
    art: [
      '...C...',
      '..CCC..',
      '.CCCCC.',
      'CCCCCCC',
      '.TTKTT.',
      '.TTTTT.',
      '..BBB..',
    ],
  },
  {
    id: 'medium-cactus',
    difficulty: 'medium',
    title: 'Potted Cactus',
    art: [
      '...G...',
      'G..G..G',
      'GGGGGGG',
      '...G...',
      '.CCCCC.',
      '.CCCCC.',
      '..CCC..',
    ],
  },
  {
    id: 'medium-umbrella',
    difficulty: 'medium',
    title: 'Garden Umbrella',
    art: [
      '..SSS..',
      '.SSSSS.',
      'SSSSSSS',
      '...B...',
      '...B...',
      '.B.B...',
      '.BBB...',
    ],
  },
  {
    id: 'medium-ladybug',
    difficulty: 'medium',
    title: 'Ladybug',
    art: [
      '.K...K.',
      '..KKK..',
      '.RRKRR.',
      'RRRKRRR',
      'RRRKRRR',
      '.RRKRR.',
      '..RRR..',
    ],
  },
  {
    id: 'medium-butterfly',
    difficulty: 'medium',
    title: 'Butterfly',
    art: [
      'PP...PP',
      'PPP.PPP',
      'PPPKPPP',
      '.PPKPP.',
      'PPPKPPP',
      'PP.K.PP',
      '.P...P.',
    ],
  },
  {
    id: 'medium-tulip-pot',
    difficulty: 'medium',
    title: 'Potted Tulip',
    art: [
      '.R.R.R.',
      '.RRRRR.',
      '..RRR..',
      '.L.G.L.',
      '..GGG..',
      'CCCCCCC',
      '.CCCCC.',
    ],
  },

  // ── Hard 10×10 (8 puzzles) ──────────────────────────────────────────────
  {
    id: 'hard-sunflower',
    difficulty: 'hard',
    title: 'Sunflower',
    art: [
      '..YY..YY..',
      '.YYYYYYYY.',
      'YYYBBBBYYY',
      'YYBBBBBBYY',
      'YYYBBBBYYY',
      '.YYYYYYYY.',
      '..YYGGYY..',
      '....GG....',
      '.LLGGGGLL.',
      '..GGGGGG..',
    ],
  },
  {
    id: 'hard-cottage',
    difficulty: 'hard',
    title: 'Garden Cottage',
    art: [
      '....CC....',
      '...CCCC...',
      '..CCCCCC..',
      '.CCCCCCCC.',
      'CCCCCCCCCC',
      '.TTTTTTTT.',
      '.TSSTTSST.',
      '.TTTTBBTT.',
      '.TTTTBBTT.',
      'GGGGGGGGGG',
    ],
  },
  {
    id: 'hard-pine',
    difficulty: 'hard',
    title: 'Evergreen Pine',
    art: [
      '....GG....',
      '...GGGG...',
      '..GGGGGG..',
      '...GGGG...',
      '..GGGGGG..',
      '.GGGGGGGG.',
      'GGGGGGGGGG',
      '....BB....',
      '....BB....',
      '..BBBBBB..',
    ],
  },
  {
    id: 'hard-snail',
    difficulty: 'hard',
    title: 'Garden Snail',
    art: [
      '.T..T.....',
      '..TT.BBBB.',
      '....BTTTTB',
      '...BTBBBBT',
      '...BTBTTBT',
      '...BTBBTBT',
      'TT.BTTTTTB',
      'TTTTTTTTTT',
      '.TTTTTTTT.',
      '..GGGGGG..',
    ],
  },
  {
    id: 'hard-frog',
    difficulty: 'hard',
    title: 'Garden Frog',
    art: [
      '.GG....GG.',
      'GGGG..GGGG',
      'GKKGGGGKKG',
      '.GGGGGGGG.',
      'GGGGGGGGGG',
      'GGLLLLLLGG',
      '.GLLLLLLG.',
      '..GGGGGG..',
      '.GG....GG.',
      'GGG....GGG',
    ],
  },
  {
    id: 'hard-rose',
    difficulty: 'hard',
    title: 'Blooming Rose',
    art: [
      '..RR..RR..',
      '.RRRRRRRR.',
      'RRRRRRRRRR',
      'RRRRRRRRRR',
      '.RRRRRRRR.',
      '..RRRRRR..',
      '....GG....',
      '.LL.GG.LL.',
      '..LLGGLL..',
      '....GG....',
    ],
  },
  {
    id: 'hard-gate',
    difficulty: 'hard',
    title: 'Garden Gate',
    art: [
      '..BBBBBB..',
      '.B......B.',
      'BBBBBBBBBB',
      'B.B.BB.B.B',
      'B.B.BB.B.B',
      'BBBBBBBBBB',
      'B.B.BB.B.B',
      'B.B.BB.B.B',
      'BBBBBBBBBB',
      'GG.B..B.GG',
    ],
  },
  {
    id: 'hard-lantern',
    difficulty: 'hard',
    title: 'Dusk Lantern',
    art: [
      '....BB....',
      '..BBBBBB..',
      'BBBBBBBBBB',
      '.BYYYYYYB.',
      '.BYOOOOYB.',
      '.BYOOOOYB.',
      '.BYYYYYYB.',
      '..BBBBBB..',
      '...BBBB...',
      'BBBBBBBBBB',
    ],
  },
]

export function puzzlesForDifficulty(difficulty: Difficulty): readonly GardenPuzzleSpec[] {
  return CURATED_PUZZLES.filter((p) => p.difficulty === difficulty)
}

export function puzzleToSolution(puzzle: GardenPuzzleSpec): Solution {
  return puzzle.art.map((row) => [...row].map((ch) => ch !== '.'))
}

export function puzzleRevealColor(puzzle: GardenPuzzleSpec, r: number, c: number): string | null {
  const ch = puzzle.art[r]?.[c]
  if (!ch || ch === '.') return null
  return REVEAL_PALETTE[ch as RevealColorKey] ?? NONOGRAM_COLORS.cellFilledBg
}

export interface CuratedNonogramGame {
  puzzle: GardenPuzzleSpec
  state: NonogramState
}

/**
 * Pick a curated garden puzzle for `difficulty` deterministically via `rng`,
 * avoiding `excludeId` when possible so pressing New always deals a fresh picture.
 */
export function createCuratedGame(
  difficulty: Difficulty,
  rng: Rng,
  excludeId?: string | null,
): CuratedNonogramGame {
  const pool = puzzlesForDifficulty(difficulty)
  const candidates = excludeId && pool.length > 1 ? pool.filter((p) => p.id !== excludeId) : pool
  const idx = Math.floor(rng() * candidates.length) % candidates.length
  const puzzle = candidates[idx]
  const solution = puzzleToSolution(puzzle)
  const { rows, cols } = deriveClues(solution)
  const size = solution.length
  return {
    puzzle,
    state: {
      size,
      difficulty,
      solution,
      rowClues: rows,
      colClues: cols,
      grid: emptyGrid(size),
    },
  }
}

/** WCAG 2.1 상대 휘도 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** WCAG 2.1 대비비 */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/**
 * Match individual clue numbers for a single row or column.
 * - If the entire line's filled runs equal `clue`, every clue number is marked done.
 * - Rejects overfilled / excess-run / contradictory lines so wrong fills never trigger false strikethroughs.
 * - Otherwise scans anchored runs from left and right with strict 1:1 non-overlapping run & cell tracking
 *   so the same filled run can never satisfy both a prefix clue and a suffix clue.
 */
export function matchLineClues(clue: Clue, line: readonly Cell[]): boolean[] {
  const n = line.length
  const filledRuns = lineToClue(line.map((c) => c === FILLED))
  if (clueEquals(filledRuns, clue)) {
    return clue.map(() => true)
  }
  if (clue.length === 1 && clue[0] === 0) {
    return [false]
  }

  // Extract every contiguous FILLED run with a unique id and inclusive [start, end] cell span.
  const runs: Array<{ id: number; start: number; end: number; len: number }> = []
  const runAtCell = new Int32Array(n).fill(-1)
  let filledCount = 0
  for (let i = 0; i < n; ) {
    if (line[i] !== FILLED) {
      i++
      continue
    }
    const start = i
    while (i < n && line[i] === FILLED) i++
    const end = i - 1
    const len = end - start + 1
    const id = runs.length
    runs.push({ id, start, end, len })
    for (let k = start; k <= end; k++) runAtCell[k] = id
    filledCount += len
  }

  const clueSum = clue.reduce((acc, v) => acc + v, 0)
  const maxClue = Math.max(...clue)
  // Guard against overfilled lines, too many runs, or any run longer than the largest clue.
  if (filledCount > clueSum || runs.length > clue.length || runs.some((r) => r.len > maxClue)) {
    return clue.map(() => false)
  }

  const done = clue.map(() => false)
  const consumedRunIds = new Set<number>()
  let leftMaxCell = -1

  // Left-to-right anchored scan
  let pos = 0
  let leftCi = 0
  while (pos < n && leftCi < clue.length) {
    while (pos < n && line[pos] === MARKED) pos++
    if (pos >= n || line[pos] === EMPTY) break
    const runId = runAtCell[pos]
    const run = runs[runId]
    if (!run || run.start !== pos || run.len !== clue[leftCi]) break
    done[leftCi] = true
    consumedRunIds.add(run.id)
    leftMaxCell = run.end
    leftCi++
    const after = run.end + 1
    if (after >= n) break
    if (line[after] === MARKED) {
      pos = after + 1
    } else {
      // Followed by EMPTY — this anchored prefix run is satisfied, stop scanning past unknown gap.
      break
    }
  }

  // Right-to-left anchored scan (strictly disjoint from left-consumed runs and cell spans)
  let rpos = n - 1
  let rightCi = clue.length - 1
  while (rpos > leftMaxCell && rightCi >= leftCi) {
    while (rpos > leftMaxCell && line[rpos] === MARKED) rpos--
    if (rpos <= leftMaxCell || line[rpos] === EMPTY) break
    const runId = runAtCell[rpos]
    const run = runs[runId]
    if (
      !run ||
      run.end !== rpos ||
      run.start <= leftMaxCell ||
      consumedRunIds.has(run.id) ||
      run.len !== clue[rightCi]
    ) {
      break
    }
    done[rightCi] = true
    consumedRunIds.add(run.id)
    rightCi--
    const before = run.start - 1
    if (before <= leftMaxCell) break
    if (line[before] === MARKED) {
      rpos = before - 1
    } else {
      break
    }
  }

  // Validate remaining unconsumed runs against remaining unmatched clues (prevents false positives on contradictory middle runs).
  const remainingClues = clue.filter((_, idx) => !done[idx])
  const remainingRuns = runs.filter((r) => !consumedRunIds.has(r.id))
  if (remainingRuns.length > remainingClues.length) {
    return clue.map(() => false)
  }
  const remainingMaxClue = remainingClues.length > 0 ? Math.max(...remainingClues) : 0
  if (remainingRuns.some((r) => r.len > remainingMaxClue)) {
    return clue.map(() => false)
  }

  return done
}

/**
 * Auto-X: for every row or column whose filled runs already satisfy its clue,
 * mark any remaining EMPTY cells in that line as MARKED (X).
 * Returns the original state reference when no cells change.
 */
export function applyAutoX(state: NonogramState): NonogramState {
  const { size, grid, rowClues, colClues } = state
  let nextGrid: Cell[][] | null = null

  const mark = (r: number, c: number) => {
    if (grid[r][c] !== EMPTY) return
    if (!nextGrid) nextGrid = grid.map((row) => [...row])
    if (nextGrid[r][c] === EMPTY) nextGrid[r][c] = MARKED
  }

  for (let r = 0; r < size; r++) {
    if (clueEquals(rowFilledClue(state, r), rowClues[r])) {
      for (let c = 0; c < size; c++) mark(r, c)
    }
  }
  for (let c = 0; c < size; c++) {
    if (clueEquals(colFilledClue(state, c), colClues[c])) {
      for (let r = 0; r < size; r++) mark(r, c)
    }
  }

  return nextGrid ? { ...state, grid: nextGrid } : state
}

export interface HintRecommendation {
  r: number
  c: number
  value: Cell
  kind: 'fix-wrong' | 'fill'
}

/**
 * Find one helpful cell for Hint:
 * 1. First fixes any wrong fill (`FILLED` where solution is false -> `MARKED`).
 * 2. Otherwise reveals `focus` if it is an unfilled solution cell.
 * 3. Otherwise picks an unfilled solution cell from the most nearly completed line.
 */
export function findHintCell(
  state: NonogramState,
  focus?: { r: number; c: number } | null,
): HintRecommendation | null {
  const { size, grid, solution } = state
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === FILLED && !solution[r][c]) {
        return { r, c, value: MARKED, kind: 'fix-wrong' }
      }
    }
  }
  if (focus && solution[focus.r]?.[focus.c] && grid[focus.r][focus.c] !== FILLED) {
    return { r: focus.r, c: focus.c, value: FILLED, kind: 'fill' }
  }

  let best: { r: number; c: number; remaining: number } | null = null
  for (let r = 0; r < size; r++) {
    let rowRem = 0
    for (let c = 0; c < size; c++) {
      if (solution[r][c] && grid[r][c] !== FILLED) rowRem++
    }
    if (rowRem === 0) continue
    for (let c = 0; c < size; c++) {
      if (solution[r][c] && grid[r][c] !== FILLED) {
        if (!best || rowRem < best.remaining) {
          best = { r, c, remaining: rowRem }
        }
      }
    }
  }
  return best ? { r: best.r, c: best.c, value: FILLED, kind: 'fill' } : null
}

/**
 * Pure clue-based progress stats (never leaks whether an individual fill is right or wrong).
 * `targetTotal` equals the sum of all row clue numbers, which is publicly visible.
 */
export function countProgress(state: NonogramState): {
  filledCount: number
  targetTotal: number
  linesDone: number
  totalLines: number
  percent: number
} {
  const { size, grid, rowClues, colClues } = state
  let filledCount = 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === FILLED) filledCount++
    }
  }
  let targetTotal = 0
  for (const clue of rowClues) {
    for (const n of clue) targetTotal += n
  }
  let linesDone = 0
  for (let r = 0; r < size; r++) {
    if (clueEquals(rowFilledClue(state, r), rowClues[r])) linesDone++
  }
  for (let c = 0; c < size; c++) {
    if (clueEquals(colFilledClue(state, c), colClues[c])) linesDone++
  }
  const totalLines = size * 2
  const percent =
    targetTotal > 0 ? Math.min(100, Math.round((Math.min(filledCount, targetTotal) / targetTotal) * 100)) : 0
  return { filledCount, targetTotal, linesDone, totalLines, percent }
}

/** Compute contiguous drag run length when dragging along a straight row or column. */
export function dragSpanLength(
  start: { r: number; c: number } | null,
  current: { r: number; c: number } | null,
  paintedCount: number,
): number {
  if (!start || !current) return paintedCount
  if (start.r === current.r) return Math.abs(current.c - start.c) + 1
  if (start.c === current.c) return Math.abs(current.r - start.r) + 1
  return paintedCount
}

export type NonogramHintMode = 'fill' | 'mark' | 'paused' | 'solved' | 'picture'

export interface NonogramHintCopy {
  /** 모바일(< sm) 전용 1줄 안내 — Click/Right-click/Space 단어 0건 */
  mobile: string
  /** 데스크톱(>= sm) 전용 1줄 안내 — Tap 단어 0건 */
  desktop: string
}

/** 초심자도 3초 만에 이해하는 1줄 핵심 규칙 문구 */
export const BEGINNER_RULE_COPY =
  'Numbers show consecutive filled runs — leave a gap between groups.'

export function statusHintCopy(mode: NonogramHintMode): NonogramHintCopy {
  switch (mode) {
    case 'mark':
      return {
        mobile: 'Mark mode — tap or drag to X out blank cells between runs.',
        desktop: 'Mark mode — click or drag to X out blanks · F fill · Z undo · H hint · C check.',
      }
    case 'paused':
      return {
        mobile: 'Paused — tap Resume to continue.',
        desktop: 'Paused — click Resume or press P to continue.',
      }
    case 'picture':
      return {
        mobile: 'Picture revealed — tap Show result for stats or Play again.',
        desktop: 'Picture revealed — click Show result to return to your summary.',
      }
    case 'solved':
      return {
        mobile: 'Picture revealed — view the art or try the next size.',
        desktop: 'Picture revealed — click View picture to admire the art or pick your next puzzle.',
      }
    case 'fill':
    default:
      return {
        mobile: 'Numbers show consecutive runs — leave a gap · Tap to fill.',
        desktop: 'Left-click fill · Right-click mark × · Arrows + Space · F/X mode · Z undo · H hint · C check.',
      }
  }
}
