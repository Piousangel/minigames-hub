/**
 * Color Sequence 정원 리마스터 — 크림 종이 정원 팔레트·WCAG 2.1 대비 검증·
 * 4패드 색각 이중 부호화·동적 오디오 길이 동기화·중앙 허브 상태/진행도·
 * 오답 원인 복기·전역 키보드 매핑 순수 헬퍼.
 * 엔진(`engine.ts`) 시퀀스 규칙 및 기존 기록 형식은 변경하지 않는다.
 */

import type { Pad } from './engine'

export type SimonPhase = 'idle' | 'showing' | 'input' | 'roundwait' | 'over'

export type PadMotif = 'leaf' | 'flower' | 'sun' | 'drop'

/** 클래식 4음정 주파수 (green / red / yellow / blue) — gameIntros 수치와 동일 유지 */
export const PAD_FREQS = [415.3, 310.0, 252.0, 209.0] as const

/** 오실레이터 종료 여유 테일(초) */
export const TONE_STOP_TAIL_SEC = 0.02

/** 플레이어 입력 시 패드 점등 시간(ms) 및 동기화된 톤 길이(초) */
export const PLAYER_TAP_LIGHT_MS = 200
export const PLAYER_TAP_TONE_SEC = 0.175

/** 라운드 완주 후 다음 시퀀스 시작 전 축하 여운(ms) */
export const ROUND_WAIT_MS = 700

/** 오답 후 기대 패드 강조 여운(ms). reduced-motion에서는 0ms. */
export const RESULT_BEAT_MS = 520

/** 정원 종이 판 팔레트 (모든 텍스트 ≥ 4.5:1, 비텍스트 경계/면 ≥ 3.0:1 검증 대상) */
export const SIMON_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 원형 정원 오르골 판(깊은 호두나무 홈 + 테두리) */
  boardWell: '#24160b',
  boardRim: '#5b3a1e',
  boardShadow: '#3a2410',
  boardActiveRim: '#227d44',
  boardExpectedRing: '#fffdf7',

  /** 불투명 중앙 허브 (사분원 직각 코너 투과 100% 차단) */
  hubBg: '#fff8ea',
  hubBorder: '#5b3a1e',
  hubBadgeWatchBg: '#efe1c6',
  hubBadgeWatchInk: '#3a2410',
  hubBadgeGoBg: '#1f6a3b',
  hubBadgeGoInk: '#fffdf7',
  hubBadgeNiceBg: '#b3431f',
  hubBadgeNiceInk: '#fffdf7',
  hubBadgeOverBg: '#8f1b15',
  hubBadgeOverInk: '#fffdf7',

  /** 정원 잉크 계열 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** 헤더 스탯·버튼·확인 바·보조 버튼 */
  headerPillBg: '#fffdf7',
  headerPillBorder: '#6b4423',
  newGameDisabledBg: '#f7ecd8',
  newGameDisabledBorder: '#8c7253',
  confirmBg: '#fff3dc',
  secondaryBtnBg: '#fffdf7',
  startBtnBg: '#b3431f',
  startBtnInk: '#fffdf7',
  startBtnShadow: '#6d250d',

  /** GameOverlay cozy 패널 양 끝 + 보정 색 (비활성 Submit·목표 힌트 대비 ≥ 4.5:1) */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',
  submitDisabledBg: '#eedbb9',
  overlayBackdrop: 'rgba(36, 22, 11, 0.92)',

  /** 오답 원인 복기 칩 + 중립 진행 도트(게임 4색과 완전 분리된 에스프레소/브론즈) */
  mistakeBg: '#fdebe6',
  mistakeBorder: '#9e1f1c',
  mistakeInk: '#7d1613',
  progressDotDone: '#3a2410',
  progressDotPending: '#8c7253',
} as const

export interface PadVisualSpec {
  id: Pad
  label: 'green' | 'red' | 'yellow' | 'blue'
  name: 'Green' | 'Red' | 'Yellow' | 'Blue'
  motif: PadMotif
  shapeSymbol: '▲' | '●' | '■' | '◆'
  keyHint: '1' | '2' | '3' | '4'
  arrowKey: 'ArrowUp' | 'ArrowRight' | 'ArrowLeft' | 'ArrowDown'
  /** 비점등 기본 채움 (boardWell 대비 ≥ 3.0:1) */
  base: string
  /** 점등 채움 (base 대비 ≥ 3.0:1, boardWell 대비 ≥ 10:1) */
  lit: string
  /** 비점등 시 패드 위 기호/키 힌트 잉크 (base 대비 ≥ 4.5:1) */
  baseInk: string
  /** 점등 시 패드 위 기호/키 힌트 잉크 (lit 대비 ≥ 4.5:1) */
  litInk: string
  /** 점등 외곽 빛 번짐 / 중앙 허브 반사 링 */
  glow: string
  /** 사분원 외곽 둥글기 + 안쪽 모서리 둥글기 */
  cornerClass: string
  /** 사분원 중심 기준 아이콘 절대 배치 좌표 (외곽 원호·중앙 허브 사이 45° 정중앙) */
  contentAlignClass: string
}

export const SIMON_PADS: readonly PadVisualSpec[] = [
  {
    id: 0,
    label: 'green',
    name: 'Green',
    motif: 'leaf',
    shapeSymbol: '▲',
    keyHint: '1',
    arrowKey: 'ArrowUp',
    base: '#227d44',
    lit: '#8cf5ad',
    baseInk: '#fffdf7',
    litInk: '#133d22',
    glow: '#5ce68a',
    cornerClass: 'rounded-tl-full rounded-tr-xl rounded-bl-xl rounded-br-3xl',
    contentAlignClass: 'left-[53%] top-[53%]',
  },
  {
    id: 1,
    label: 'red',
    name: 'Red',
    motif: 'flower',
    shapeSymbol: '●',
    keyHint: '2',
    arrowKey: 'ArrowRight',
    base: '#c4352f',
    lit: '#ffb5ab',
    baseInk: '#fffdf7',
    litInk: '#4d0d0d',
    glow: '#ff7d6e',
    cornerClass: 'rounded-tr-full rounded-tl-xl rounded-br-xl rounded-bl-3xl',
    contentAlignClass: 'left-[47%] top-[53%]',
  },
  {
    id: 2,
    label: 'yellow',
    name: 'Yellow',
    motif: 'sun',
    shapeSymbol: '■',
    keyHint: '3',
    arrowKey: 'ArrowLeft',
    base: '#b28800',
    lit: '#fffec8',
    baseInk: '#24160b',
    litInk: '#3a2410',
    glow: '#ffe066',
    cornerClass: 'rounded-bl-full rounded-tl-xl rounded-br-xl rounded-tr-3xl',
    contentAlignClass: 'left-[53%] top-[47%]',
  },
  {
    id: 3,
    label: 'blue',
    name: 'Blue',
    motif: 'drop',
    shapeSymbol: '◆',
    keyHint: '4',
    arrowKey: 'ArrowDown',
    base: '#2c64c9',
    lit: '#9ecbff',
    baseInk: '#fffdf7',
    litInk: '#0f2552',
    glow: '#6eb2ff',
    cornerClass: 'rounded-br-full rounded-tr-xl rounded-bl-xl rounded-tl-3xl',
    contentAlignClass: 'left-[47%] top-[47%]',
  },
] as const

/** 라운드별 패드 점등 시간(ms) — gameIntros 타이밍 규칙 유지 */
export function lightMs(round: number): number {
  return Math.max(240, 560 - round * 30)
}

/** 라운드별 패드 소등 간격(ms) — gameIntros 타이밍 규칙 유지 */
export function gapMs(round: number): number {
  return Math.max(120, 260 - round * 15)
}

/**
 * 라운드별 Web Audio 톤 지속 시간(초).
 * stop tail(20ms)을 합쳐도 항상 lightMs(round) 이하가 되도록 동기화해
 * Round 9~12+ 고속 구간에서도 오디오가 소등 후 끌리거나 무음 간격이 0ms가 되지 않는다.
 */
export function toneDurationSec(round: number): number {
  const maxSec = lightMs(round) / 1000 - TONE_STOP_TAIL_SEC
  return Math.min(0.32, Math.max(0.14, Number((maxSec * 0.88).toFixed(3))))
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

/** 전역 키보드 → 패드 매핑 (1~4, ArrowUp/Right/Left/Down, Q/W/A/S) */
export function keyToPad(key: string): Pad | null {
  switch (key) {
    case '1':
    case 'ArrowUp':
    case 'q':
    case 'Q':
      return 0
    case '2':
    case 'ArrowRight':
    case 'w':
    case 'W':
      return 1
    case '3':
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 2
    case '4':
    case 'ArrowDown':
    case 's':
    case 'S':
      return 3
    default:
      return null
  }
}

export interface MistakeInfo {
  /** 1-indexed step where the mismatch occurred */
  step: number
  /** total steps in the round */
  total: number
  pressed: Pad
  expected: Pad
}

export interface MistakeSummaryParts {
  step: string
  pressed: string
  expected: string
}

/** 게임오버 오답 원인 구절 분리 — 데스크톱 1줄 유지 및 좁은 화면 고아 1단어 줄바꿈 방지 */
export function mistakeSummaryParts(m: MistakeInfo): MistakeSummaryParts {
  const pressed = SIMON_PADS[m.pressed]
  const expected = SIMON_PADS[m.expected]
  return {
    step: `Step ${m.step}/${m.total}:`,
    pressed: `pressed ${pressed.shapeSymbol} ${pressed.name},`,
    expected: `expected ${expected.shapeSymbol} ${expected.name}`,
  }
}

/** 게임오버 오답 원인 1줄 요약 */
export function formatMistakeSummary(m: MistakeInfo): string {
  const p = mistakeSummaryParts(m)
  return `${p.step} ${p.pressed} ${p.expected}`
}

export interface HubDisplay {
  badge: string
  main: string
  sub: string
  badgeBg: string
  badgeInk: string
}

/** 중앙 불투명 허브의 실시간 상태·진행도(k/N)·라운드 표시 */
export function hubStatus({
  phase,
  round,
  step,
  total,
  showingStep,
  mistake,
}: {
  phase: SimonPhase
  round: number
  step: number
  total: number
  showingStep: number
  mistake: MistakeInfo | null
}): HubDisplay {
  switch (phase) {
    case 'idle':
      return {
        badge: 'READY',
        main: 'Start',
        sub: '4 colors',
        badgeBg: SIMON_COLORS.hubBadgeWatchBg,
        badgeInk: SIMON_COLORS.hubBadgeWatchInk,
      }
    case 'showing':
      return {
        badge: 'WATCH',
        main: `${showingStep}/${total}`,
        sub: `Round ${round}`,
        badgeBg: SIMON_COLORS.hubBadgeWatchBg,
        badgeInk: SIMON_COLORS.hubBadgeWatchInk,
      }
    case 'input':
      return {
        badge: 'GO!',
        main: `${step}/${total}`,
        sub: `Round ${round}`,
        badgeBg: SIMON_COLORS.hubBadgeGoBg,
        badgeInk: SIMON_COLORS.hubBadgeGoInk,
      }
    case 'roundwait':
      return {
        badge: 'NICE!',
        main: `${total}/${total}`,
        sub: `Round ${round}`,
        badgeBg: SIMON_COLORS.hubBadgeNiceBg,
        badgeInk: SIMON_COLORS.hubBadgeNiceInk,
      }
    case 'over':
      return {
        badge: 'OVER',
        main: mistake ? `${mistake.step}/${mistake.total}` : `R${round}`,
        sub: mistake ? `Exp ${SIMON_PADS[mistake.expected].shapeSymbol}` : `Round ${round}`,
        badgeBg: SIMON_COLORS.hubBadgeOverBg,
        badgeInk: SIMON_COLORS.hubBadgeOverInk,
      }
  }
}

export interface StatusHintParts {
  /** 모바일·데스크톱 공통 터치 중심 1줄 안내 (키보드 문구 제외, 360px 고아 줄바꿈 0) */
  base: string
  /** 데스크톱(sm: 이상)에서만 덧붙이는 키보드 단축키 힌트 */
  desktopSuffix?: string
}

export interface StatusHintInput {
  phase: SimonPhase
  round: number
  step: number
  total: number
  mistake: MistakeInfo | null
  peekBoard: boolean
  resultReady: boolean
}

/** 전 페이즈 실시간 동기화 하단 힌트 — 모바일은 터치 중심 1줄, 데스크톱(sm:)만 키보드 힌트 노출 */
export function statusHintParts({
  phase,
  round,
  step,
  total,
  mistake,
  peekBoard,
  resultReady,
}: StatusHintInput): StatusHintParts {
  switch (phase) {
    case 'idle':
      return {
        base: 'Tap Start to watch',
        desktopSuffix: ' · Space',
      }
    case 'showing':
      return {
        base: `Watch closely (${round} ${round === 1 ? 'color' : 'colors'})…`,
      }
    case 'input':
      return {
        base: `Tap the pads (${step}/${total})`,
        desktopSuffix: ' · 1–4',
      }
    case 'roundwait':
      return {
        base: 'Nice! Next color coming…',
      }
    case 'over':
      if (!resultReady && mistake) {
        return {
          base: `Missed ${mistake.step}/${mistake.total} — expected ${SIMON_PADS[mistake.expected].name}`,
        }
      }
      if (peekBoard) {
        return {
          base: 'Tap Show result to return',
        }
      }
      return {
        base: `Run ended at round ${round}`,
        desktopSuffix: ' · Space',
      }
  }
}

/** 전 페이즈 실시간 동기화 하단 힌트 (GameOver/roundwait에 stale "Press Start" 0건, color 표기 통일) */
export function statusHint(input: StatusHintInput): string {
  const { base, desktopSuffix } = statusHintParts(input)
  return desktopSuffix ? `${base}${desktopSuffix}` : base
}

/** 패드 접근성 이름 (색 + 도형/모티프 + 키 힌트) */
export function padAriaLabel(spec: PadVisualSpec): string {
  return `${spec.label} pad (${spec.motif}, key ${spec.keyHint})`
}
