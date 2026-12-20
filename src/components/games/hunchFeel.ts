/**
 * Hunch 끝나는 순간(카드 798): 규칙을 깬(또는 놓친) 순간 줄 위에 규칙 이름 도장을 찍고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */
import type { HunchEvent, LineEntry, Rule, Verdict } from '@/lib/games/hunch/engine'

/** 끝 → 결과 창(ms). 도장(0.35초)이 찍히고 줄을 한 번 읽을 틈 */
export const RESULT_DELAY_MS = 1000
/** 단계 클리어(5연속) → 클리어 상자(ms). 줄 수락 카드 반짝임과 규칙 도장이 먼저 찍힌 뒤 상자가 뜬다 */
export const STAGE_CLEAR_DELAY_MS = 650

/** 카드 798: 움직임 줄이기에서는 끝 결과 창 지연도 0으로 둔다(즉시 정적 전환). */
export function hunchResultDelay(reduced: boolean): number {
  return reduced ? 0 : RESULT_DELAY_MS
}

/** 카드 798: 단계 클리어 상자 지연 — 움직임 줄이기면 즉시(0ms), 아니면 도장·물결 뒤 STAGE_CLEAR_DELAY_MS. */
export function stageClearDelay(reduced: boolean): number {
  return reduced ? 0 : STAGE_CLEAR_DELAY_MS
}

export interface EndStamp {
  tone: 'win' | 'lose'
  /** 도장 윗줄 */
  kicker: string
  /** 도장 큰 글자 = 규칙 이름 */
  name: string
  /** 잠깐만 찍혔다 흐려지는 도장(단계 클리어 — 판이 이어지므로 줄을 다시 보여 준다) */
  brief?: boolean
}

/** 이긴·진 판이면 줄 위 도장, 아니면 null. 진 판은 규칙을 공개한다(결과 창도 같은 이름을 보인다). */
export function endStamp(phase: string, ruleName: string, exhausted: boolean): EndStamp | null {
  if (phase === 'won') return { tone: 'win', kicker: 'Rule cracked', name: ruleName }
  if (phase === 'lost') return { tone: 'lose', kicker: exhausted ? 'Deck ran dry · the rule was' : 'The rule was', name: ruleName }
  return null
}

/**
 * 판 위 도장(카드 798 2차): 끝난 판은 endStamp 그대로, 단계 클리어(1·2단계를 깬 순간)도 같은 도장을 잠깐 찍는다.
 * 움직임 줄이기면 단계 클리어 도장은 없다 — 흐려지는 애니메이션 없이 줄을 덮어 두게 되므로(아래 클리어 상자가 같은 이름을 보인다).
 */
export function boardStamp(phase: string, ruleName: string, exhausted: boolean, reduced: boolean): EndStamp | null {
  const end = endStamp(phase, ruleName, exhausted)
  if (end) return end
  if (phase === 'stageClear' && !reduced) return { tone: 'win', kicker: 'Rule cracked', name: ruleName, brief: true }
  return null
}

// ───────── 2차(카드 798): 판정·예측·규칙 깸 순간의 판 위 반응 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진 상태를 읽기만 하고, Math.random·Date를 쓰지 않아 같은 사건이면 같은 그림이 나온다.

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 판정된 카드가 줄에 뒤집히며 붙는 시간 */
  land: 340,
  /** 카드 위 도장(✓·✗·별)이 쿵 찍히고 머물다 흐려지는 시간 */
  seal: 1100,
  /** 잎·꽃잎·먼지 알갱이가 퍼지는 시간 */
  burst: 620,
  /** 연속 칸의 씨앗이 새싹으로 돋는 시간 */
  sprout: 420,
  /** 규칙 도장이 쿵 닿는 시각(줄이 눌리고 꽃잎이 터지고 줄 카드가 뛰기 시작) */
  thud: 260,
  /** 규칙 깸 때 줄 카드가 하나씩 뛰는 간격 */
  wave: 70,
  /** 단계 클리어 도장이 줄 위에 머무는 시간(그 뒤 흐려져 줄이 다시 보인다) */
  brief: 2400,
} as const

/** 물결이 기다리는 최대 카드 수 — 긴 줄도 1초 안에 끝난다 */
const WAVE_CAP = 10

/** 규칙 깸 물결: 줄의 i번째(0부터) 카드가 뛰기 시작하는 시각(ms). 도장이 닿은 뒤부터 차례로. */
export function waveDelay(i: number): number {
  return FEEL_MS.thud + Math.min(Math.max(0, Math.floor(i)), WAVE_CAP) * FEEL_MS.wave
}

/** 판 위 반응 종류: 시험 판정(accept·reject), 예측(correct·wrong), 규칙 깸(crack = 단계 클리어·승리), 놓침(miss = 패배) */
export type FeelKind = 'accept' | 'reject' | 'correct' | 'wrong' | 'crack' | 'miss'

/** 엔진 사건 → 판 위 반응(없으면 null). 화면 전용 — 엔진이 이미 정한 사건을 읽기만 한다. */
export function feelKind(ev: HunchEvent): FeelKind | null {
  switch (ev) {
    case 'accept':
    case 'reject':
    case 'correct':
    case 'wrong':
      return ev
    case 'stageClear':
    case 'win':
      return 'crack'
    case 'lose':
      return 'miss'
    default:
      return null
  }
}

/**
 * 방금 줄에 붙은 카드 위 도장 모양. 색만으로 가르지 않게 모양이 다르다:
 * - yes = 둥근 잎색 도장 + ✓(시험 카드가 규칙에 맞음) · no = 둥근 산호 도장 + ✗(안 맞음)
 * - star = 해바라기 별 도장 + ✓(예측을 맞힘 — 규칙을 깬 마지막 카드 포함) · oops = 톱니 산호 도장 + ✗(예측이 틀림)
 * 끝난 판(miss)은 마지막 판정이 예측이고 틀렸을 때만 oops, 시험으로 끝났으면 그 판정 그대로.
 */
export type SealKind = 'yes' | 'no' | 'star' | 'oops'
export function sealOf(kind: FeelKind, v: Verdict | null): SealKind | null {
  if (!v) return null
  if (kind === 'crack' || kind === 'correct') return 'star'
  if (kind === 'wrong') return 'oops'
  if (kind === 'miss') return v.via === 'predict' ? (v.correct ? 'star' : 'oops') : v.accepted ? 'yes' : 'no'
  return v.accepted ? 'yes' : 'no'
}

/** 연속으로 맞힌 예측의 음 높이 배율(장조 펜타토닉: 도 레 미 솔 라 도). streak = 맞힌 뒤 연속 수(1~5) */
const STREAK_STEPS = [0, 2, 4, 7, 9, 12]
export function streakPitch(streak: number): number {
  const k = STREAK_STEPS[Math.max(0, Math.min(STREAK_STEPS.length - 1, Math.floor(streak) - 1))]
  return 2 ** (k / 12)
}

/** 진동 패턴(지원 기기만, 음소거면 부르지 않는다). 0 = 진동 없음 */
export const BUZZ: Record<FeelKind, number | readonly number[]> = {
  accept: 8,
  reject: 6,
  correct: 12,
  wrong: [30, 40, 30],
  crack: [18, 40, 28],
  miss: 70,
}

/** 진동을 건다(지원 기기·탭이 보일 때만). 걸었으면 true */
export function buzz(pattern: number | readonly number[]): boolean {
  if (pattern === 0 || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false
  if (typeof document !== 'undefined' && document.hidden) return false
  try {
    return navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern])
  } catch {
    return false
  }
}

/** 알갱이 하나: 끝 위치(시작점 기준 px), 크기 배율, 돌림(도), 시작 지연(ms), 색 번호 */
export interface Bit {
  dx: number
  dy: number
  s: number
  rot: number
  delay: number
  tint: number
}

/** seq·i로 정해지는 0~1 값(Math.random 대신 — 같은 사건이면 같은 그림) */
function jitter(seq: number, i: number): number {
  const v = Math.sin(seq * 12.9898 + i * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/** 반응마다 알갱이 모양: 퍼지는 방향(도, 0 = 오른쪽·90 = 아래)·폭·거리(px)·개수 */
const SPREAD: Record<FeelKind, { n: number; base: number; spread: number; dist: number }> = {
  // 맞는 카드: 잎 다섯 장이 위·옆으로
  accept: { n: 5, base: -90, spread: 160, dist: 26 },
  // 안 맞는 카드: 먼지 넷이 아래·옆으로(작게)
  reject: { n: 4, base: 90, spread: 160, dist: 16 },
  // 예측 맞힘: 해바라기 반짝이 일곱이 둘레로
  correct: { n: 7, base: -90, spread: 300, dist: 30 },
  // 예측 틀림: 먼지 넷
  wrong: { n: 4, base: 90, spread: 180, dist: 16 },
  // 규칙 깸: 도장 둘레로 꽃잎 열넷
  crack: { n: 14, base: -90, spread: 360, dist: 104 },
  // 놓침: 도장 아래로 먼지 여섯
  miss: { n: 6, base: 90, spread: 200, dist: 48 },
}

/** 반응 kind의 알갱이(seq로 결정). 카드 반응은 카드 둘레(줄 칸 안에서 잘리지 않는 거리), 규칙 깸·놓침은 도장 둘레. */
export function scatter(seq: number, kind: FeelKind): Bit[] {
  const { n, base, spread, dist } = SPREAD[kind]
  const full = spread >= 360
  return Array.from({ length: n }, (_, i) => {
    const t = full ? i / n : n === 1 ? 0.5 : i / (n - 1)
    const a = ((base + (t - (full ? 0 : 0.5)) * spread + (jitter(seq, i) - 0.5) * (spread / Math.max(1, n))) * Math.PI) / 180
    const d = dist * (0.65 + 0.35 * jitter(seq, i + 17))
    return {
      dx: +(Math.cos(a) * d).toFixed(1),
      dy: +(Math.sin(a) * d).toFixed(1),
      s: +(0.75 + 0.5 * jitter(seq, i + 31)).toFixed(2),
      rot: Math.round((jitter(seq, i + 43) - 0.5) * 300),
      delay: Math.round(jitter(seq, i + 59) * 60),
      tint: i,
    }
  })
}

/**
 * 결과 상자 윗여백(px, 공용 GameOverlay peek): 줄(규칙 도장) 아래부터 상자를 두되, 판 안에 다 들어가는 만큼만 내린다.
 * 390처럼 판이 길면 줄·도장이 상자 위로 다 보이고, 1366처럼 판이 짧으면 상자가 판 아래끝을 넘지 않게 올라온다(아래 도전 줄을 덮지 않게).
 * 그래도 모자라면 8px(판 위쪽부터 — 예전과 같은 자리). 화면 아래로 넘치는 만큼은 GameOverlay가 다시 줄인다.
 */
export function resultPeek(lineBottom: number, boardH: number, panelH: number, gap = 8): number {
  return Math.max(8, Math.round(Math.min(lineBottom + gap, boardH - panelH - gap)))
}

/** 카드 한 장에 붙는 입자 — 규칙 깸·놓침은 판 가운데 도장이 큰 폭발을 맡으니, 카드에는 맞힘·틀림 크기만 남긴다(줄 밖으로 안 튄다). */
export function cardBits(kind: FeelKind): FeelKind {
  return kind === 'crack' ? 'correct' : kind === 'miss' ? 'wrong' : kind
}

/**
 * 카드 798: 줄(line)에서 현재 규칙에 맞는 수락 카드 uid 집합(화면 전용 — 엔진 상태 읽기만).
 * - line[1..]는 모두 규칙을 통과해 줄에 붙은 수락 카드다.
 * - line[0](START)는 무작위 시작 카드이므로, 속성 단독 규칙(tier 1)에서 실제로 규칙을 만족할 때만 포함한다.
 */
export function matchingLineUids(line: readonly LineEntry[], rule: Rule): ReadonlySet<number> {
  const out = new Set<number>()
  for (let i = 0; i < line.length; i++) {
    const entry = line[i]
    if (!entry.starter) out.add(entry.slot.uid)
    else if (rule.tier === 1 && rule.test(entry.slot.id, entry.slot.id)) out.add(entry.slot.uid)
  }
  return out
}

export interface RectLike {
  left: number
  top: number
  width: number
  height: number
}

export interface FlyDelta {
  dx: number
  dy: number
  scale: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * 카드 798: 예측 맞힘 시 예측 카드 자리(from)에서 줄에 붙은 자리(to)까지 날아오는 시작 변위(FLIP).
 * 측정값이 비었으면(테스트 환경·오프스크린) 아래에서 올라오는 기본 궤적을 돌려준다.
 */
export function flyVector(from: RectLike | null, to: RectLike | null): FlyDelta {
  if (!from || !to || from.width <= 0 || from.height <= 0 || to.width <= 0 || to.height <= 0) {
    return { dx: 0, dy: 120, scale: 1.35 }
  }
  const fromCx = from.left + from.width / 2
  const fromCy = from.top + from.height / 2
  const toCx = to.left + to.width / 2
  const toCy = to.top + to.height / 2
  return {
    dx: Math.round(clamp(fromCx - toCx, -320, 320)),
    dy: Math.round(clamp(fromCy - toCy, 36, 280)),
    scale: +clamp(from.width / to.width, 1.08, 1.85).toFixed(2),
  }
}
