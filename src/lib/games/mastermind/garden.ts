/**
 * Code Breaker(mastermind) 정원 종이 판 리마스터 — 크림 종이 보드 팔레트·
 * 색각 이상(CVD) 100% 대응 이중 부호화 6색 페그(고대비 색상 + 고유 기하 심볼 + 번호 1~6)·
 * 1:1 범례↔보드 피드백 핀 토큰·난이도 3단계(Starter/Classic/Master)·
 * 결정론적 비밀 코드 생성·추리 등급·WCAG 2.1 수학 검산·모바일/데스크톱 카피 분기 순수 모듈.
 * 기존 엔진(`engine.ts`)은 일절 수정하지 않는다.
 */

import {
  CODE_LENGTH,
  NUM_COLORS,
  randomCode,
  submitGuess,
  type Code,
  type GameState,
  type Peg,
  type Rng,
} from './engine'

/** 포인터 입력 직후 및 종료 오버레이 오픈 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 게임 종료 오버레이 오픈 직후 pointer-events-none 차폐 창(ms) — 44ms 관통 이탈 원천 차단 */
export const OVERLAY_SHIELD_MS = 400

/** UX #8 진행 중 New/난이도 전환 2탭 확인 자동 해제 시간(ms) */
export const CONFIRM_TIMEOUT_MS = 3500

/** 남은 추리 횟수가 이 값 이하(1)이면 LEFT 칩을 고대비 경고 색으로 강조한다 */
export const LOW_LEFT_THRESHOLD = 1

export type MastermindDifficulty = 'starter' | 'classic' | 'master'

export interface DifficultyConfig {
  id: MastermindDifficulty
  label: string
  allowDuplicates: boolean
  maxGuesses: number
  tabSpec: string
  ruleBadge: string
  ruleDetail: string
}

export const DIFFICULTY_CONFIGS: Record<MastermindDifficulty, DifficultyConfig> = {
  starter: {
    id: 'starter',
    label: 'Starter',
    allowDuplicates: false,
    maxGuesses: 10,
    tabSpec: 'No dup · 10',
    ruleBadge: 'No duplicates',
    ruleDetail: '4 distinct colors · 10 tries',
  },
  classic: {
    id: 'classic',
    label: 'Classic',
    allowDuplicates: true,
    maxGuesses: 10,
    tabSpec: 'Dup ON · 10',
    ruleBadge: 'Duplicates ON',
    ruleDetail: 'Colors may repeat · 10 tries',
  },
  master: {
    id: 'master',
    label: 'Master',
    allowDuplicates: true,
    maxGuesses: 8,
    tabSpec: 'Dup ON · 8',
    ruleBadge: 'Duplicates ON',
    ruleDetail: 'Colors may repeat · 8 tries',
  },
}

export const DIFFICULTIES: readonly MastermindDifficulty[] = ['starter', 'classic', 'master']

/** 다음 난이도 승격 매핑 */
export const NEXT_DIFFICULTY: Record<MastermindDifficulty, MastermindDifficulty | null> = {
  starter: 'classic',
  classic: 'master',
  master: null,
}

/** 패배 시 하위 난이도 완충 매핑 */
export const PREV_DIFFICULTY: Record<MastermindDifficulty, MastermindDifficulty | null> = {
  starter: null,
  classic: 'starter',
  master: 'classic',
}

/** 승리 모달 난이도 승격 버튼 문구 */
export function nextDifficultyCta(difficulty: MastermindDifficulty): string | null {
  if (difficulty === 'starter') return 'Try Classic'
  if (difficulty === 'classic') return 'Try Master'
  return null
}

/** 패배 모달 하위 난이도 완충 버튼 문구 */
export function easierDifficultyCta(difficulty: MastermindDifficulty): string | null {
  if (difficulty === 'classic') return 'Try Starter'
  if (difficulty === 'master') return 'Try Classic'
  return null
}

export type PegShape = 'circle' | 'triangle' | 'square' | 'diamond' | 'star' | 'cross'

export interface GardenPegSpec {
  id: Peg
  number: number
  name: string
  shape: PegShape
  shapeLabel: string
  fill: string
  ink: string
  border: string
  shadow: string
}

/**
 * 색각 이상(Protanopia/Deuteranopia/Tritanopia) 100% 대응 6색 정원 페그.
 * - Machado 2009 CVD 시뮬레이션 최소 쌍 ΔE >= 15.6 확보
 * - 전 페그 심볼/번호 잉크 대비 >= 5.49:1 (WCAG AA 4.5:1 상회)
 * - 전 페그 테두리 대 종이/트레이 대비 >= 6.94:1 (WCAG 비텍스트 3.0:1 상회)
 * - 고유 기하 SVG 심볼 + 번호 1~6 이중 부호화
 */
export const PEG_PALETTE: readonly GardenPegSpec[] = [
  {
    id: 0,
    number: 1,
    name: 'Berry',
    shape: 'circle',
    shapeLabel: 'circle',
    fill: '#a61b3a',
    ink: '#fffdf7',
    border: '#4d0a1a',
    shadow: '#4d0a1a',
  },
  {
    id: 1,
    number: 2,
    name: 'Marigold',
    shape: 'triangle',
    shapeLabel: 'triangle',
    fill: '#f5c531',
    ink: '#2b190c',
    border: '#5c3b00',
    shadow: '#5c3b00',
  },
  {
    id: 2,
    number: 3,
    name: 'Sage',
    shape: 'square',
    shapeLabel: 'square',
    fill: '#1b6e4c',
    ink: '#fffdf7',
    border: '#0b3825',
    shadow: '#0b3825',
  },
  {
    id: 3,
    number: 4,
    name: 'Sky',
    shape: 'diamond',
    shapeLabel: 'diamond',
    fill: '#6bb8e8',
    ink: '#10283d',
    border: '#17486b',
    shadow: '#17486b',
  },
  {
    id: 4,
    number: 5,
    name: 'Plum',
    shape: 'star',
    shapeLabel: 'star',
    fill: '#5e246e',
    ink: '#fffdf7',
    border: '#2e0d38',
    shadow: '#2e0d38',
  },
  {
    id: 5,
    number: 6,
    name: 'Coral',
    shape: 'cross',
    shapeLabel: 'cross',
    fill: '#e5733c',
    ink: '#2b190c',
    border: '#6b2608',
    shadow: '#6b2608',
  },
] as const

/** 정원 종이 판 팔레트 (전 텍스트 >= 4.5:1, 전 핵심 비텍스트 >= 3.0:1, Exact 핀 >= 7.0:1) */
export const MASTERMIND_COLORS = {
  /** 크림 종이 바탕 */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 보드 액자 (따뜻한 정원 나무/크래프트 트레이) */
  boardFrameBg: '#ead9b7',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',

  /** 추리 행 & 빈 행 카드 */
  rowCardBg: '#fffdf7',
  rowEmptyBg: '#f6ebd5',
  rowBorder: '#7a5b38',
  rowActiveBg: '#fff5e0',
  rowActiveBorder: '#b3431f',

  /** 하단 도킹 드래프트 입력 행 & 슬롯 */
  draftRowBg: '#fff8ea',
  draftSlotBg: '#f2e4c7',
  draftSlotBorder: '#6b4423',
  draftSlotActiveBg: '#fff2d6',
  draftSlotActiveBorder: '#b3431f',

  /** 범례↔보드 1:1 피드백 핀 (Exact >= 7:1, Misplaced >= 3:1, Empty 오목 소켓) */
  pinExactFill: '#2b190c',
  pinExactCheck: '#fffdf7',
  pinMisplacedStroke: '#b3431f',
  pinMisplacedFill: '#fffdf7',
  pinEmptyBg: '#e5d4b2',
  pinEmptyBorder: '#7a5b38',

  /** 정원 잉크 & 상단 HUD 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',
  pillBg: '#fffdf7',
  pillBorder: '#6b4423',

  /** 마지막 1턴 (Left 1) 고대비 경고 강조 */
  leftLowBg: '#fde8e4',
  leftLowBorder: '#9e1f16',
  leftLowInk: '#7a140d',

  /** 중복 허용/불가 규칙 배지 */
  dupOnBg: '#f9e3cf',
  dupOnBorder: '#8c3412',
  dupOnInk: '#6e2307',
  dupOffBg: '#dcefe1',
  dupOffBorder: '#1a5c35',
  dupOffInk: '#124225',

  /** 난이도 3단계 세그먼트 컨트롤 */
  segmentTrackBg: '#ecdcb9',
  segmentBorder: '#6b4423',
  segmentActiveBg: '#b3431f',
  segmentActiveInk: '#fffdf7',
  segmentInactiveBg: '#fffdf7',
  segmentInactiveInk: '#3a2410',

  /** 도구 버튼 & 점선 비활성 상태 (텍스트 >= 4.5:1) */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnDisabledBg: '#efe2c7',
  btnDisabledBorder: '#6b4423',
  btnDisabledInk: '#4d2f16',

  /** UX #8 인라인 확인 배너 */
  confirmBg: '#fff3dc',
  confirmBorder: '#931b14',
  confirmInk: '#72120d',
  confirmActionBg: '#931b14',
  confirmActionInk: '#fffdf7',

  /** 주요 CTA (Guess / Play again) & 결과 등급 배지 */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  badgeGeniusBg: '#1b5e34',
  badgeGeniusInk: '#fffdf7',
  badgeSharpBg: '#7c3b0c',
  badgeSharpInk: '#fffdf7',
  badgeCrackedBg: '#efe2c7',
  badgeCrackedInk: '#3a2410',
  badgeCrackedBorder: '#5b3a1e',
  badgeBestBg: '#8c2d19',
  badgeBestInk: '#fffdf7',
  badgeLoseBg: '#8c2017',
  badgeLoseInk: '#fffdf7',

  /** 우측 데스크톱 패널 & GameOverlay cozy 패널 + 포커스 링 */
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

/**
 * 난이도 규칙에 맞는 결정론적 4색 비밀 코드 생성 (engine.ts 무변경).
 * - Classic / Master (allowDuplicates=true): engine.ts의 randomCode(rng) 사용
 * - Starter (allowDuplicates=false): Fisher-Yates 부분 셔플로 서로 다른 4색 보장
 */
export function generateSecretCode(difficulty: MastermindDifficulty, rng: Rng): Code {
  const cfg = DIFFICULTY_CONFIGS[difficulty]
  if (cfg.allowDuplicates) {
    return randomCode(rng)
  }
  const pool = Array.from({ length: NUM_COLORS }, (_, i) => i)
  for (let i = 0; i < CODE_LENGTH; i++) {
    const j = i + Math.floor(rng() * (NUM_COLORS - i))
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }
  return pool.slice(0, CODE_LENGTH)
}

/** 난이도별 새 게임 상태 생성 */
export function createMastermindGame(difficulty: MastermindDifficulty, rng: Rng): GameState {
  return {
    secret: generateSecretCode(difficulty, rng),
    guesses: [],
    status: 'playing',
  }
}

/** 난이도별 최대 추리 횟수(Starter/Classic=10, Master=8)를 적용한 제출 래퍼 */
export function submitMastermindGuess(
  state: GameState,
  guess: Code,
  difficulty: MastermindDifficulty,
): GameState {
  const next = submitGuess(state, guess)
  if (next === state) return state
  const maxGuesses = DIFFICULTY_CONFIGS[difficulty].maxGuesses
  if (next.status === 'playing' && next.guesses.length >= maxGuesses) {
    return { ...next, status: 'lost' }
  }
  return next
}

/** 난이도별 남은 추리 횟수 */
export function guessesRemainingForDifficulty(
  state: GameState,
  difficulty: MastermindDifficulty,
): number {
  return Math.max(0, DIFFICULTY_CONFIGS[difficulty].maxGuesses - state.guesses.length)
}

export type DraftSlots = [Peg | null, Peg | null, Peg | null, Peg | null]

export function emptyDraft(): DraftSlots {
  return [null, null, null, null]
}

/** 현재 활성 슬롯 다음으로 채워야 할 빈 슬롯 인덱스 계산 (모두 차면 현재 유지) */
export function nextEmptySlot(draft: readonly (Peg | null)[], fromIndex: number): number {
  for (let offset = 1; offset <= CODE_LENGTH; offset++) {
    const idx = (fromIndex + offset) % CODE_LENGTH
    if (draft[idx] === null) return idx
  }
  return Math.min(CODE_LENGTH - 1, Math.max(0, fromIndex))
}

/** 완료된 4슬롯이면 Code 반환, 미완성이면 null */
export function draftToCode(draft: readonly (Peg | null)[]): Code | null {
  if (draft.length !== CODE_LENGTH) return null
  const out: Peg[] = []
  for (let i = 0; i < CODE_LENGTH; i++) {
    const p = draft[i]
    if (p === null) return null
    out.push(p)
  }
  return out
}

/** 누적 스탯 분포에서 최소 승리 추리 수 추출(미승리 시 null → HUD '—') */
export function bestTriesFromStats(stats: {
  wins: number
  dist?: Record<string, number>
}): number | null {
  if (stats.wins <= 0 || !stats.dist) return null
  let min: number | null = null
  for (const [k, count] of Object.entries(stats.dist)) {
    if (!Number.isFinite(count) || count <= 0) continue
    const tries = Number(k)
    if (Number.isInteger(tries) && tries >= 1 && tries <= 10) {
      if (min === null || tries < min) min = tries
    }
  }
  return min
}

export interface WinRating {
  tier: 'genius' | 'sharp' | 'cracked'
  label: string
}

/** 승리 모달용 추리 횟수 등급 */
export function evaluateWinRating(tries: number): WinRating {
  if (tries <= 3) {
    return { tier: 'genius', label: '★ Genius · 1–3 tries' }
  }
  if (tries <= 6) {
    return { tier: 'sharp', label: 'Sharp · 4–6 tries' }
  }
  return { tier: 'cracked', label: 'Cracked · 7–10 tries' }
}

export type MastermindHintMode = 'building' | 'ready' | 'lastTry' | 'gameover' | 'reviewing'

export interface MastermindHintCopy {
  /** 모바일(< sm) 전용 1줄 안내 — Click/Space 단어 0건 */
  mobile: string
  /** 데스크톱(>= sm) 전용 1줄 안내 — Tap 단어 0건 */
  desktop: string
}

/** 전 상태 동기화 하단 힌트 — 모바일 Click/Space 0건, 데스크톱 Tap 0건, 데스크톱 단축키 중복 제거 */
export function statusHintCopy(mode: MastermindHintMode): MastermindHintCopy {
  switch (mode) {
    case 'lastTry':
      return {
        mobile: 'Last try — make it count!',
        desktop: 'Last try — make it count!',
      }
    case 'ready':
      return {
        mobile: '4 pegs ready — tap Guess to check your clues.',
        desktop: '4 pegs ready — click Guess or press Enter to check clues.',
      }
    case 'reviewing':
      return {
        mobile: 'Reviewing board — choose Back to result to continue.',
        desktop: 'Reviewing board — choose Back to result to continue.',
      }
    case 'gameover':
      return {
        mobile: 'Round complete — choose Play again or View board above.',
        desktop: 'Round complete — choose Play again or View board above.',
      }
    case 'building':
    default:
      return {
        mobile: 'Tap 4 pegs to build your code, then tap Guess.',
        desktop: 'Click 4 pegs to build your code, then click Guess.',
      }
  }
}
