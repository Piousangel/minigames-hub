/**
 * Lights Out 정원 종이 판 리마스터 — 크림 종이 보드 팔레트·WCAG 2.1 대비 수학 검산·
 * 5×5 GF(2) 가우스 소거법 최소 해법(nullspace 최소 해밍 가중치) 솔버·
 * 난이도 3단계(Easy/Medium/Hard) 퍼즐 생성·Par 등급·힌트·카피 분기 순수 모듈.
 * 기존 엔진(`engine.ts`)은 일절 수정하지 않는다.
 */

import { crossCells, emptyGrid, isSolved, SIZE, toggle, type Grid, type Rng } from './engine'

/** 포인터 입력 직후 및 오버레이 오픈 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 승리 직후 동기 마운트되는 GameOverlay의 trailing compat click 관통 차폐 시간(ms) */
export const OVERLAY_SHIELD_MS = 400

/** UX #8 진행 중 확인 보조 타이밍 상수(ms) */
export const CONFIRM_TIMEOUT_MS = 3500

/** 남은 불빛이 이 값 이하(1..3)이면 LIT 칩을 완료 임박 세이지 색으로 강조한다 */
export const LOW_LIT_THRESHOLD = 3

export type LightsOutDifficulty = 'easy' | 'medium' | 'hard'

export interface DifficultyConfig {
  id: LightsOutDifficulty
  label: string
  minPar: number
  maxPar: number
  /** 생성 시 시도할 서로 다른 토글 수 범위 */
  sampleMin: number
  sampleMax: number
}

export const DIFFICULTY_CONFIGS: Record<LightsOutDifficulty, DifficultyConfig> = {
  easy: { id: 'easy', label: 'Easy', minPar: 3, maxPar: 4, sampleMin: 3, sampleMax: 4 },
  medium: { id: 'medium', label: 'Medium', minPar: 5, maxPar: 7, sampleMin: 5, sampleMax: 7 },
  hard: { id: 'hard', label: 'Hard', minPar: 8, maxPar: 12, sampleMin: 8, sampleMax: 13 },
}

export const DIFFICULTIES: readonly LightsOutDifficulty[] = ['easy', 'medium', 'hard']

/** 다음 난이도 승격 매핑 */
export const NEXT_DIFFICULTY: Record<LightsOutDifficulty, LightsOutDifficulty | null> = {
  easy: 'medium',
  medium: 'hard',
  hard: null,
}

/** Solved 모달 난이도 승격 버튼 문구 */
export function nextDifficultyCta(difficulty: LightsOutDifficulty): string | null {
  if (difficulty === 'easy') return 'Try Medium'
  if (difficulty === 'medium') return 'Try Hard'
  return null
}

/** 난이도별 BEST 기록 맵(Easy/Medium/Hard 독립 — 미플레이 시 null) */
export type BestByDifficulty = Record<LightsOutDifficulty, number | null>

/** 초기 난이도별 BEST 맵 생성: 기존 단일 best 기록은 Easy 초기값으로만 연결해 Medium/Hard 누수를 차단한다. */
export function createInitialBestByDifficulty(legacyBest: number | null): BestByDifficulty {
  const valid =
    typeof legacyBest === 'number' && Number.isFinite(legacyBest) && legacyBest > 0
      ? legacyBest
      : null
  return {
    easy: valid,
    medium: null,
    hard: null,
  }
}

/** 현재 난이도의 BEST 이동 수 조회 (기록 없음/비정상 값은 null). */
export function getBestForDifficulty(
  map: BestByDifficulty,
  difficulty: LightsOutDifficulty,
): number | null {
  const v = map[difficulty]
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
}

/** 현재 난이도 클리어 시 해당 난이도 BEST 갱신 + New best! 판정(순수 함수). */
export function recordDifficultyBest(
  map: BestByDifficulty,
  difficulty: LightsOutDifficulty,
  moves: number,
): { next: BestByDifficulty; isNewBest: boolean } {
  if (!Number.isFinite(moves) || moves <= 0) {
    return { next: map, isNewBest: false }
  }
  const prev = getBestForDifficulty(map, difficulty)
  if (prev === null || moves < prev) {
    return {
      next: { ...map, [difficulty]: moves },
      isNewBest: true,
    }
  }
  return { next: map, isNewBest: false }
}

/** 정원 종이 판 팔레트 (전 텍스트 ≥ 4.5:1, 전 핵심 비텍스트 ≥ 3.0:1 수학 검산 대상) */
export const LIGHTSOUT_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 보드 액자 (따뜻한 정원 나무/크래프트 트레이) */
  boardFrameBg: '#ead9b7',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',

  /** 점등(ON) 정원 랜턴 타일 — 따뜻한 꿀빛 금색 + 내부 광채 + 굵은 에스프레소 테두리/입체 그림자 */
  tileOnBg: '#f7c948',
  tileOnGlow: '#fff4c2',
  tileOnBorder: '#4a2e16',
  tileOnShadow: '#4a2e16',
  tileOnIcon: '#3a2410',
  tileOnIconCore: '#fffdf5',

  /** 소등(OFF) 오목 타일 — 차분한 웜 스톤/크래프트 + 꺼진 정원 등불 외곽선 */
  tileOffBg: '#d8c8aa',
  tileOffBorder: '#5b3a1e',
  tileOffIcon: '#4a2e16',

  /** 힌트 대상 셀 (포레스트 이중 점선 링 + 배지) */
  hintRing: '#14592d',
  hintBadgeBg: '#14592d',
  hintBadgeInk: '#fffdf7',

  /** 십자(+) 영향 프리뷰 링 (호버/키보드 포커스) */
  previewRing: '#9e3816',

  /** 정원 잉크 & 상단 HUD 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',
  pillBg: '#fffdf7',
  pillBorder: '#6b4423',

  /** LIT <= 3 완료 임박 강조 칩 */
  litLowBg: '#d8f3dc',
  litLowBorder: '#1b5e34',
  litLowInk: '#134726',

  /** 연속 클리어 STREAK 배지 */
  streakBg: '#fff3dc',
  streakBorder: '#8c4212',
  streakInk: '#6e2f08',

  /** 난이도 3단계 세그먼트 컨트롤 */
  segmentTrackBg: '#ecdcb9',
  segmentBorder: '#6b4423',
  segmentActiveBg: '#b3431f',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** 도구 버튼 & 절제된 실선 비활성 상태 (힌트 점선 링과 시각 문법 완전 분리) */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#efe6d4',
  btnDisabledBorder: '#735c46',
  btnDisabledInk: '#523e2c',

  /** 보드 중앙 정원 종이 확인 다이얼로그 & 반투명 에스프레소 스크림 */
  confirmBg: '#fff8eb',
  confirmBorder: '#4a2e16',
  confirmInk: '#3a2410',
  confirmActionBg: '#b3431f',
  confirmActionInk: '#fffdf7',
  confirmScrim: 'rgba(58, 36, 16, 0.56)',

  /** 주요 CTA & Solved 배지 */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  badgePerfectBg: '#1b5e34',
  badgePerfectInk: '#fffdf7',
  badgeGreatBg: '#7c3b0c',
  badgeGreatInk: '#fffdf7',
  badgeClearedBg: '#efe2c7',
  badgeClearedInk: '#3a2410',
  badgeClearedBorder: '#5b3a1e',
  badgeBestBg: '#8c2d19',
  badgeBestInk: '#fffdf7',

  /** 우측 데스크톱 패널 & GameOverlay cozy 패널 양 끝 + 포커스 링 */
  panelBg: '#fffdf7',
  panelBorder: '#6b4423',
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',
  overlayBackdrop: 'rgba(36, 22, 11, 0.88)',
  focusRing: '#b3431f',
} as const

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

/** 현재 보드에서 켜져 있는(ON) 불빛 개수 */
export function countLit(grid: Grid): number {
  let n = 0
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c]) n++
    }
  }
  return n
}

/** 25비트 정수의 해밍 가중치(1인 비트 수) */
function popcount(mask: number): number {
  let x = mask >>> 0
  let c = 0
  while (x !== 0) {
    x &= x - 1
    c++
  }
  return c
}

/**
 * 5×5 Lights Out GF(2) 가우스-조르당 소거법 최소 해법 솔버.
 *
 * 5×5 토글 행렬 A는 rank 23, nullity 2이므로 풀이 가능한 모든 보드는 정확히 4개의 해
 * {x0, x0⊕v1, x0⊕v2, x0⊕v1⊕v2}를 가진다. 4개 해를 전수 비교해 해밍 가중치가
 * 최소(동률이면 비트마스크 오름차순으로 결정론적 선택)인 최소 해법 좌표 목록을 반환한다.
 * 풀이 불가능한 보드는 null을 반환한다.
 */
export function solveMinimumLightsOut(grid: Grid): Array<[number, number]> | null {
  const n = SIZE * SIZE
  const augBit = 1 << n // 2^25 = 33,554,432 (32비트 부호 정수 범위 내 안전)
  const rows = new Array<number>(n)

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      let mask = 0
      for (const [rr, cc] of crossCells(r, c)) {
        mask |= 1 << (rr * SIZE + cc)
      }
      if (grid[r][c]) mask |= augBit
      rows[r * SIZE + c] = mask
    }
  }

  let pivotRow = 0
  const pivotCols: number[] = []
  const isPivotCol = new Array<boolean>(n).fill(false)

  for (let col = 0; col < n && pivotRow < n; col++) {
    const bit = 1 << col
    let sel = -1
    for (let i = pivotRow; i < n; i++) {
      if ((rows[i] & bit) !== 0) {
        sel = i
        break
      }
    }
    if (sel === -1) continue
    if (sel !== pivotRow) {
      const tmp = rows[pivotRow]
      rows[pivotRow] = rows[sel]
      rows[sel] = tmp
    }
    for (let i = 0; i < n; i++) {
      if (i !== pivotRow && (rows[i] & bit) !== 0) {
        rows[i] ^= rows[pivotRow]
      }
    }
    pivotCols.push(col)
    isPivotCol[col] = true
    pivotRow++
  }

  // 비피벗 행에 0...0 | 1 이 있으면 해가 없음(unsolvable).
  for (let i = pivotRow; i < n; i++) {
    if ((rows[i] & augBit) !== 0) return null
  }

  // 특수해 x0 (모든 자유 변수 = 0)
  let particular = 0
  for (let p = 0; p < pivotCols.length; p++) {
    if ((rows[p] & augBit) !== 0) {
      particular |= 1 << pivotCols[p]
    }
  }

  // 영공간(nullspace) 기저 벡터 추출
  const freeCols: number[] = []
  for (let col = 0; col < n; col++) {
    if (!isPivotCol[col]) freeCols.push(col)
  }

  const nullBasis: number[] = freeCols.map((freeCol) => {
    let vec = 1 << freeCol
    const freeBit = 1 << freeCol
    for (let p = 0; p < pivotCols.length; p++) {
      if ((rows[p] & freeBit) !== 0) {
        vec |= 1 << pivotCols[p]
      }
    }
    return vec
  })

  // 모든 영공간 조합(5×5에서는 2^2 = 4개) 중 해밍 가중치 최소 해 선택
  const combos = 1 << nullBasis.length
  let bestMask = particular
  let bestWeight = popcount(particular)

  for (let combo = 1; combo < combos; combo++) {
    let candidate = particular
    for (let b = 0; b < nullBasis.length; b++) {
      if ((combo & (1 << b)) !== 0) candidate ^= nullBasis[b]
    }
    const w = popcount(candidate)
    if (w < bestWeight || (w === bestWeight && candidate < bestMask)) {
      bestWeight = w
      bestMask = candidate
    }
  }

  const out: Array<[number, number]> = []
  for (let i = 0; i < n; i++) {
    if ((bestMask & (1 << i)) !== 0) {
      out.push([Math.floor(i / SIZE), i % SIZE])
    }
  }
  return out
}

/** 현재 보드의 최적(최소) 남은 이동 수. 풀이 불가 시 null. */
export function getOptimalMoveCount(grid: Grid): number | null {
  const sol = solveMinimumLightsOut(grid)
  return sol ? sol.length : null
}

/**
 * 현재 보드 상태에서 최소 해법에 포함된 정확한 1칸을 반환한다.
 * 어느 상태에서 호출해도 해당 칸을 누르면 최적 남은 이동 수가 정확히 1 감소한다.
 */
export function getHintCell(grid: Grid): { row: number; col: number } | null {
  const sol = solveMinimumLightsOut(grid)
  if (!sol || sol.length === 0) return null
  const [row, col] = sol[0]
  return { row, col }
}

/** 난이도별 결정론적 폴백 시드 좌표(퇴화 RNG 방어용 — 모두 각 난이도 Par 범위 충족 검증 대상) */
const FALLBACK_PRESSES: Record<LightsOutDifficulty, ReadonlyArray<[number, number]>> = {
  easy: [
    [0, 1],
    [2, 2],
    [4, 3],
  ],
  medium: [
    [0, 0],
    [0, 4],
    [2, 2],
    [3, 1],
    [4, 3],
    [1, 3],
  ],
  hard: [
    [0, 0],
    [0, 2],
    [1, 1],
    [1, 4],
    [2, 0],
    [2, 3],
    [3, 2],
    [3, 4],
    [4, 1],
    [4, 4],
  ],
}

export interface GeneratedPuzzle {
  grid: Grid
  par: number
  difficulty: LightsOutDifficulty
}

/**
 * 난이도(Easy 3~4수, Medium 5~7수, Hard 8~12수)에 맞는 100% 풀이 가능 5×5 퍼즐을 생성한다.
 * 매 후보마다 GF(2) 최소 해법 길이(par)를 직접 검산해 정확한 범위 안의 보드만 채택한다.
 */
export function generateLightsOutPuzzle(difficulty: LightsOutDifficulty, rng: Rng): GeneratedPuzzle {
  const cfg = DIFFICULTY_CONFIGS[difficulty]
  const n = SIZE * SIZE

  for (let attempt = 0; attempt < 160; attempt++) {
    const span = cfg.sampleMax - cfg.sampleMin + 1
    const pressesCount = cfg.sampleMin + Math.floor(rng() * span)

    // Fisher-Yates 부분 셔플로 서로 다른 pressesCount개 셀을 추출
    const indices = Array.from({ length: n }, (_, i) => i)
    for (let i = 0; i < pressesCount; i++) {
      const j = i + Math.floor(rng() * (n - i))
      const tmp = indices[i]
      indices[i] = indices[j]
      indices[j] = tmp
    }

    let grid = emptyGrid()
    for (let i = 0; i < pressesCount; i++) {
      const idx = indices[i]
      grid = toggle(grid, Math.floor(idx / SIZE), idx % SIZE)
    }

    if (isSolved(grid)) continue
    const sol = solveMinimumLightsOut(grid)
    if (sol && sol.length >= cfg.minPar && sol.length <= cfg.maxPar) {
      return { grid, par: sol.length, difficulty }
    }
  }

  // 퇴화 RNG 폴백: 항상 정확히 풀이 가능하고 난이도 Par 범위 안에 드는 보드 보장
  let grid = emptyGrid()
  for (const [r, c] of FALLBACK_PRESSES[difficulty]) {
    grid = toggle(grid, r, c)
  }
  const par = solveMinimumLightsOut(grid)?.length ?? cfg.minPar
  return { grid, par, difficulty }
}

export interface ParRating {
  tier: 'perfect' | 'great' | 'cleared'
  label: string
}

/** Solved 모달용 Moves vs Par 비교 등급 */
export function evaluateParRating(moves: number, par: number): ParRating {
  const diff = moves - par
  if (diff <= 0) {
    return { tier: 'perfect', label: '★ Perfect · At Par!' }
  }
  if (diff <= 2) {
    return { tier: 'great', label: `Great · +${diff}` }
  }
  return { tier: 'cleared', label: 'Cleared' }
}

export type LightsOutHintMode = 'playing' | 'hint' | 'solved'

export interface LightsOutHintCopy {
  /** 모바일(< sm) 전용 1줄 안내 — Click/Space 단어 0건 */
  mobile: string
  /** 데스크톱(>= sm) 전용 1줄 안내 — Tap 단어 0건 */
  desktop: string
}

/** 전 상태 동기화 하단 힌트 — 모바일 360px 1줄 보장(Click/Space 0건), 데스크톱 Tap 0건 */
export function statusHintCopy(mode: LightsOutHintMode): LightsOutHintCopy {
  switch (mode) {
    case 'hint':
      return {
        mobile: 'Tap the ringed lantern for the next step.',
        desktop: 'Hint highlighted — click the ringed lantern or press arrows + Space.',
      }
    case 'solved':
      return {
        mobile: 'All lanterns off — play again or level up.',
        desktop: 'All lanterns off — pick Play again or step up a level in the card above.',
      }
    case 'playing':
    default:
      return {
        mobile: 'Tap a lantern to flip it and its neighbors.',
        desktop: 'Click a lantern or use arrows + Space · U undo · R reset · H hint.',
      }
  }
}
