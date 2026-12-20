/**
 * FizzBeat 끝나는 순간(카드 799): 마지막 판정(✗ 9 wanted L)과 끝 이름표를 숫자 무대에 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·박자·점수·저장 diff 0).
 */
import {
  MAX_PHASES,
  PHASE_BEATS,
  beatTick,
  multiplierFor,
  phaseOf,
  type FizzAction,
  type FizzState,
  type Side,
} from '@/lib/games/fizzbeat/engine'
import type { SoundName } from '@/lib/sound/useGameSound'

/** 끝 → 결과 창(ms). 틀림 테두리(0.3초)와 판정 글(0.5초)이 보인 뒤 */
export const RESULT_DELAY_MS = 700
/** 새 단계 진입 직후 판 가운데 'New rule' 카드를 띄우는 길이(100틱 = 1000ms). 카운트인 첫 박 판정 창보다 훨씬 전에 닫힌다. */
export const NEW_RULE_TICKS = 100

/** 카드 799: 움직임 줄이기에서는 새 연출을 끄고 결과 창 지연도 0으로 둔다. */
export function fizzResultDelay(reduced: boolean): number {
  return reduced ? 0 : RESULT_DELAY_MS
}

/**
 * 카드 799: 단계(Phase 2+)가 바뀌는 순간부터 NEW_RULE_TICKS(1초) 동안 판 가운데 'New rule' 카드를 보여 준다.
 * 일시정지 뒤 재개 카운트인(recountBeat)에서는 띄우지 않는다. 판정 시점·박자 창과 무관한 화면 전용 판정이다.
 */
export function isNewRuleCard(s: FizzState): boolean {
  if (s.status !== 'running') return false
  const beat = Math.min(s.cursor, MAX_PHASES * PHASE_BEATS - 1)
  const k = phaseOf(beat)
  if (k <= 0 || beat % PHASE_BEATS !== 0 || s.recountBeat === beat) return false
  const prevLast = k * PHASE_BEATS - 1
  const closeTick = beatTick(s.phases, s.phaseStart, prevLast) + s.phases[k - 1].window + 1
  return s.tick >= closeTick && s.tick - closeTick < NEW_RULE_TICKS
}

export interface EndBanner {
  tone: 'win' | 'lose'
  label: string
}

/** 끝난 판이면 숫자 무대 위 이름표, 아니면 null. 목숨이 남은 채 끝 = 마지막 단계까지 다 센 판. */
export function endBanner(status: string, lives: number): EndBanner | null {
  if (status !== 'over') return null
  return lives > 0 ? { tone: 'win', label: 'Counted to the end!' } : { tone: 'lose', label: 'Out of lives' }
}

// ───────── 2차(카드 799): 박자 손맛 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진 상태를 읽기만 하고 Math.random·Date를 쓰지 않아, 같은 사건이면 같은 반응이 나온다.
// 판정 시점·박자 창·점수는 엔진 그대로다 — 여기서는 '무엇을 보이고 들려줄지'만 정한다.

/** 연출 길이(ms) — 컴포넌트의 Web Animations 길이와 같다 */
export const FEEL_MS = {
  /** 맞는 쪽 패드가 눌렸다 돌아오는 시간(누름 4px) */
  press: 150,
  /** 패드 꽃에서 꽃잎이 터져 흩어지는 시간 */
  petals: 420,
  /** 박이 맞으면 북 둘레에 꽃잎이 피는 시간 */
  bloom: 460,
  /** 틀린 누름·놓친 박: 꽃이 살짝 고개 숙였다 돌아오는 시간 */
  wilt: 520,
  /** 연속이 끊길 때 배지가 떨어지는 시간 */
  streakDrop: 480,
} as const

/** 패드 누름 깊이(px) — 그림자 5px 중 4px만큼 내려앉는다 */
export const PRESS_DEPTH = 4

/** 맞는 쪽 누름 '똑'(공용 'tick' 300Hz 배율): 왼쪽 낮은 북, 오른쪽 높은 북 — 두 패드가 귀로도 구분된다 */
export const TAP_PITCH: Record<Side, number> = { L: 1.5, R: 2 }

/** 배수(연속 10마다 +1)가 오를수록 맞힘 종소리가 한 칸씩 오른다(장조 펜타토닉: 도 레 미 솔 라 도 레 미) */
const TIER_STEPS = [0, 2, 4, 7, 9, 12, 14, 16]
export function hitPitch(streak: number): number {
  const tier = Math.max(1, multiplierFor(Math.max(0, Math.floor(streak))))
  return 2 ** (TIER_STEPS[Math.min(TIER_STEPS.length, tier) - 1] / 12)
}

export type PadFeel = 'press' | 'wilt'
export type DrumFeel = 'hit' | 'rest' | 'wrong' | 'miss'
export type TapTint = 'L' | 'R' | 'LR'
export type BuzzKind = 'tap' | 'wrong' | 'over'

/** 진동 패턴(지원 기기만, 음소거면 부르지 않는다) */
export const BUZZ: Record<BuzzKind, number | readonly number[]> = {
  tap: 8,
  wrong: [24, 30, 18],
  over: 60,
}

export interface BeatFeel {
  /** 이번 사건의 소리 하나(우선순위: 끝 > 맞힘 > 틀림·놓침 > 새 규칙 > 누름 > 메트로놈). null = 조용 */
  sound: { name: SoundName; pitch?: number } | null
  /** 패드 반응 — 누른 쪽 눌림·꽃잎, 틀리게 누른 쪽·놓친 쪽 시듦 */
  pads: Partial<Record<Side, PadFeel>>
  /** 맞는 누름 순간 숫자 원(북면)을 누른 쪽 색으로 즉시 물들이기(둘 다 눌렸으면 LR) */
  tapTint: TapTint | null
  /** 북(숫자 무대) 반응 — 판정이 난 박 */
  drum: DrumFeel | null
  /** 박이 맞은 쪽(꽃잎 색). 쉼·틀림이면 빈 배열 */
  bloomSides: Side[]
  /** 끊긴 연속(배지가 떨어진다). 끊기지 않았으면 0 */
  streakLost: number
  /** 배수가 오른 순간(배지가 통 튄다) */
  tierUp: boolean
  buzz: BuzzKind | null
}

const NONE: BeatFeel = { sound: null, pads: {}, tapTint: null, drum: null, bloomSides: [], streakLost: 0, tierUp: false, buzz: null }

/**
 * 엔진 한 걸음(prev → next, action)의 화면 반응. next.events가 이번 걸음의 사건이다(엔진 그대로).
 * - 누름(tap): 맞는 쪽을 박 창 안에서 누른 순간 — 판정(박 창이 닫힐 때)을 기다리지 않고 바로 눌림·꽃잎·음.
 * - 틀린 누름(wrong): 누른 쪽 꽃이 시든다. 놓침(miss): 눌러야 했는데 안 누른 쪽이 시든다(무엇을 놓쳤는지 패드가 알려 준다).
 */
export function beatFeel(prev: FizzState, next: FizzState, action: FizzAction): BeatFeel {
  const ev = next.events
  if (!ev.over && !ev.judged && !ev.phaseChanged && !ev.tap && !ev.click) return NONE
  const pads: Partial<Record<Side, PadFeel>> = {}
  let tapTint: TapTint | null = null
  let drum: DrumFeel | null = null
  let bloomSides: Side[] = []
  if (ev.tap) {
    pads[ev.tap] = 'press'
    tapTint = next.pressed.L && next.pressed.R ? 'LR' : ev.tap
  }
  const lj = next.lastJudgment
  if (ev.judged && lj) {
    drum = ev.judged
    if (ev.judged === 'hit') bloomSides = (['L', 'R'] as const).filter((s) => lj.expected[s])
    if (ev.judged === 'wrong' && action.type === 'press') pads[action.side] = 'wilt'
    if (ev.judged === 'miss') {
      // 창이 닫힐 때(tick) 또는 창이 열린 채 멈췄다 이어질 때(resume) — 눌렀어야 했는데 안 누른 쪽
      for (const s of ['L', 'R'] as const) if (lj.expected[s] && !prev.pressed[s]) pads[s] = 'wilt'
    }
  }
  const streakLost = prev.streak > 0 && next.streak === 0 ? prev.streak : 0
  const tierUp = next.streak > prev.streak && multiplierFor(next.streak) > multiplierFor(prev.streak)

  let sound: BeatFeel['sound'] = null
  if (ev.over) sound = { name: next.lives > 0 ? 'win' : 'lose' }
  else if (ev.judged === 'hit') sound = tierUp ? { name: 'merge', pitch: hitPitch(next.streak) } : { name: 'match', pitch: hitPitch(next.streak) }
  else if (ev.judged === 'wrong' || ev.judged === 'miss') sound = { name: 'mismatch' }
  else if (ev.phaseChanged) sound = { name: 'merge' }
  else if (ev.tap) sound = { name: 'tick', pitch: TAP_PITCH[ev.tap] }
  else if (ev.click) sound = { name: 'move' }

  const buzz: BuzzKind | null = ev.over ? 'over' : ev.judged === 'wrong' || ev.judged === 'miss' ? 'wrong' : ev.tap ? 'tap' : null
  return { sound, pads, tapTint, drum, bloomSides, streakLost, tierUp, buzz }
}

/** 진동을 건다(지원 기기·탭이 보일 때만). 걸었으면 true */
export function buzz(pattern: number | readonly number[]): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false
  if (typeof document !== 'undefined' && document.hidden) return false
  try {
    return navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern])
  } catch {
    return false
  }
}

/**
 * 다가오는 고리: 박 한 칸(P틱) 전에 북 둘레 1.6배에서 출발해 박(T)에 정확히 북 테에 닿는다(1.0배). 박이 지나 창이 닫힐 때까지는 테에 머문다.
 * open = 판정 창(T−W ~ T+W) 안 — 북 테가 해바라기색으로 켜진다(지금 박이 여기라는 표시. 판정은 엔진 창 그대로).
 */
export function approach(tick: number, T: number, P: number, W: number): { scale: number; progress: number; open: boolean } {
  const progress = P > 0 ? Math.max(0, Math.min(1, 1 - (T - tick) / P)) : 1
  return { scale: 1.6 - 0.6 * progress, progress, open: Math.abs(tick - T) <= W }
}

/** 꽃잎 하나(그림 좌표 px, 중심 기준): 날아갈 방향·거리·돌기·크기 */
export interface Petal {
  dx: number
  dy: number
  rot: number
  scale: number
  delay: number
}

/** 작은 정수 해시(시드·순번 → [0,1)) — 같은 사건이면 같은 꽃잎 */
function hash01(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return ((h >>> 0) % 10000) / 10000
}

/**
 * n장의 꽃잎이 고르게 퍼지는 자리(seq마다 살짝 다르게, 같은 seq면 같다). spread = 날아가는 거리(px).
 * 위쪽 반원에 더 많이(패드 꽃은 위로 터진다) — upward면 −160°~−20° 부채꼴, 아니면 한 바퀴.
 */
export function petals(seq: number, n: number, spread: number, upward: boolean): Petal[] {
  const out: Petal[] = []
  for (let i = 0; i < n; i++) {
    const j = hash01(seq, i)
    const base = upward ? -160 + (140 * (i + 0.5)) / n : (360 * i) / n - 90
    const deg = base + (j - 0.5) * (upward ? 18 : 22)
    const a = (deg * Math.PI) / 180
    const r = spread * (0.78 + 0.32 * hash01(seq + 7, i))
    out.push({
      dx: Math.round(Math.cos(a) * r * 10) / 10,
      dy: Math.round(Math.sin(a) * r * 10) / 10,
      rot: Math.round(deg + 90 + (j - 0.5) * 60),
      scale: Math.round((0.85 + 0.3 * hash01(seq + 13, i)) * 100) / 100,
      delay: Math.round(18 * hash01(seq + 29, i)),
    })
  }
  return out
}
