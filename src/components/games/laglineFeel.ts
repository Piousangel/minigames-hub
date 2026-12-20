/**
 * Lagline 끝나는 순간(카드 797): 부딪힌 칸과 거기로 데려간 명령을 판 위에 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */
import { delayForBeat, type Cmd, type LagState, type TickInfo } from '@/lib/games/lagline/engine'

/** 끝 → 결과 창(ms). 붉은 번쩍임(0.5초)·흔들림(0.38초)이 끝난 뒤 */
export const RESULT_DELAY_MS = 700

/** 카드 797: 움직임 줄이기에서는 끝 결과 창 지연도 0으로 둔다(즉시 정적 전환). */
export function laglineResultDelay(reduced: boolean): number {
  return reduced ? 0 : RESULT_DELAY_MS
}

export interface ExecutedStep {
  beat: number
  from: number
  to: number
  cmd: Cmd
}

export interface CrashTrailStep {
  /** 맨 아래(부딪힌 줄) 위 몇 줄인지: 0 = 바로 위(1박 전), 1 = 2박 전, 2 = 3박 전 */
  rowOffset: number
  /** 이 명령이 실행되기 직전 칸(0..4) */
  lane: number
  /** 이 명령이 데려간 칸(0..4) — 다음 고리 또는 부딪힌 칸으로 이어진다 */
  nextLane: number
  /** 실행된 큐 명령 */
  cmd: Cmd
  /** 몇 박 전 단계인지(1 = 부딪힌 명령, lag = 가장 먼저 실행된 칸) */
  stepsBefore: number
}

/**
 * 카드 797: 부딪힌 순간, 나를 그 칸으로 데려간 큐 lag칸(평소 3칸, 4박 구간 4칸)을 판 위 고리 경로로 복원한다(화면 전용).
 * recent = 최근 실행된 틱 목록(오래된 것 → 방금 부딪힌 틱 순). 반환 순서는 오래된 단계(위) → 부딪힌 직전 단계(아래).
 */
export function crashTrail(
  status: LagState['status'],
  deathTick: ExecutedStep | null,
  recent: readonly ExecutedStep[],
  lag: number,
): CrashTrailStep[] {
  if (status !== 'dead' || !deathTick || lag <= 0) return []
  const count = Math.max(1, Math.min(4, Math.floor(lag)))
  const hasEnd = recent.length > 0 && recent[recent.length - 1].beat === deathTick.beat
  const tail = (hasEnd ? recent : [...recent, deathTick]).slice(-count)
  const padCount = Math.max(0, count - tail.length)
  const firstLane = tail[0].from
  const padded: ExecutedStep[] = [
    ...Array.from({ length: padCount }, (_, i) => ({
      beat: tail[0].beat - (padCount - i),
      from: firstLane,
      to: firstLane,
      cmd: 'stay' as Cmd,
    })),
    ...tail,
  ]
  return padded.map((step, i) => ({
    rowOffset: count - 1 - i,
    lane: step.from,
    nextLane: step.to,
    cmd: step.cmd,
    stepsBefore: count - i,
  }))
}

const CMD_WORD = { left: 'left', right: 'right', jump: 'jump', stay: 'stay' } as const

export interface DeathMark {
  /** 부딪힌 칸(0..4) — 플레이어가 선 줄(맨 아래) */
  lane: number
  /** 칸 위 이름표: 무엇에 부딪혔는지 */
  label: string
  /** 그 칸으로 데려간 명령(몇 박 전에 넣은 것) */
  cause: string
}

/** 부딪힌 것의 화면 이름(카드 797 2차 그림: 벽 = 돌담, 허들 = 통나무). 결과 글·이름표·읽어 주기가 같은 말을 쓴다. */
export function obstacleName(deathCause: 'wall' | 'hurdle' | null): string {
  return deathCause === 'hurdle' ? 'Log hurdle' : 'Stone wall'
}

/** 죽은 판이면 부딪힌 칸 표시, 아니면 null. lag = 그 순간 큐 길이(명령이 실행되기까지 박 수). */
export function deathMark(
  status: string,
  deathCause: 'wall' | 'hurdle' | null,
  tick: { to: number; cmd: keyof typeof CMD_WORD } | null,
  lag: number,
): DeathMark | null {
  if (status !== 'dead' || !tick) return null
  const label = deathCause === 'hurdle' ? 'Tripped on a log!' : 'Bonk! Stone wall'
  return { lane: tick.to, label, cause: `${CMD_WORD[tick.cmd]} · queued ${lag} beats ago` }
}

// ───────── 2차(카드 797): 톤·그림·손맛 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진 상태를 읽기만 하고 Math.random·Date를 쓰지 않아 같은 사건이면 같은 그림이 나온다.
// 박자 길이·입력 판정·큐 규칙은 엔진 것을 그대로 쓴다(여기서 바꾸지 않는다).

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 박마다 몸이 살짝 눌렸다 돌아오는 걸음 */
  step: 220,
  /** 칸 바꿀 때 기울기 */
  lean: 240,
  /** 가장자리에 막혀 튕김 */
  bonk: 260,
  /** 허들 넘은 자리 나무 조각·잎 */
  chips: 520,
  /** 착지 흙먼지 */
  dust: 320,
  /** 부딪힌 자리 돌 부스러기 */
  crash: 520,
  /** 박에 맞춘 입력의 반짝임 */
  sparkle: 360,
  /** 신기록 'win'은 'lose'(0.4초) 뒤에 */
  bestChime: 450,
} as const

/** 점프 한 번 길이(ms): 박 길이의 90%(착지가 다음 박 전에 끝나게), 300~520 사이. */
export function jumpMs(beatLen: number): number {
  return Math.round(Math.min(520, Math.max(300, beatLen * 0.9)))
}

/** 카드 797: 착지 스쿼시·흙먼지 시점(점프 길이의 74% — 0/150/400ms 구간에서 착지 먼지가 또렷하게 보인다). */
export const LAND_AT_RATIO = 0.74

export function jumpLandAt(beatLen: number): number {
  return Math.round(jumpMs(beatLen) * LAND_AT_RATIO)
}

/** 예비 동작(웅크림)이 시작되는 시점 — 점프 앞 박의 몇 %부터(CSS 키프레임과 같다) */
export const CROUCH_FROM = 0.72

/** 박에 맞춘 입력: 박 경계 ±ON_BEAT_MS 안. 판정·큐에는 쓰지 않는다(소리·반짝임만). */
export const ON_BEAT_MS = 90

/** acc = 이번 박에서 지난 시간(ms), beatLen = 이번 박 길이. 박 바로 뒤(늦게)·바로 앞(일찍) 모두 '맞음'. */
export function isOnBeat(acc: number, beatLen: number): boolean {
  if (!(beatLen > 0) || !Number.isFinite(acc)) return false
  const a = Math.min(Math.max(acc, 0), beatLen)
  return a <= ON_BEAT_MS || beatLen - a <= ON_BEAT_MS
}

/** 박에 맞춘 입력 소리('tick') 배율 — 평소 큐 소리('flip')보다 밝은 '팅' */
export const ON_BEAT_PITCH = 2

/** 박 기준음: 4박마다 강세('flag', 예전 그대로), 그 사이 박은 작은 '똑'('tick') */
export function metronome(beat: number): { name: 'flag' | 'tick'; pitch?: number } {
  return beat % 4 === 0 ? { name: 'flag' } : { name: 'tick', pitch: 1 }
}

/**
 * 지금 누르면 그 명령이 실행되는 줄 = ahead[k]의 k. 이번 박이 잠김(SYNC — 큐가 줄어드는 박)이면 null.
 * 엔진 stepQueue와 같은 규칙으로 큐 자리를 따라간다(GameLagline.feel 테스트가 엔진 실행과 대조한다).
 */
export function landingRow(beat: number, queueLen: number): number | null {
  const first = beat + 1
  let len = queueLen
  const d0 = delayForBeat(first)
  if (len > d0) return null // 줄어드는 박: 이번 입력은 큐에 들어가지 않는다(잠김)
  // 이번 박 끝(tick first)에 큐에 들어간 자리
  let pos: number
  if (len < d0) {
    pos = len
    len += 1
  } else {
    pos = len - 1
  }
  for (let m = first + 1; m < first + 16; m++) {
    const d = delayForBeat(m)
    if (len < d) {
      len += 1 // 늘어나는 박: 아무것도 나가지 않는다
      continue
    }
    if (pos === 0) return m - first
    pos -= 1
    if (len > d) len -= 1
  }
  return null
}

export type HopperPose = 'idle' | 'step' | 'move-left' | 'move-right' | 'bonk-left' | 'bonk-right' | 'crouch' | 'jump' | 'dead-wall' | 'dead-hurdle'

/**
 * 주인공(정원 메뚜기) 자세. 이번 박에 일어난 일(lastTick)과 다음 박 명령(nextCmd = 엔진 predictPath[0].cmd)만 본다.
 * - 이번 박이 점프면 'jump'(웅크림 → 뜀 → 공중 → 착지)
 * - 다음 박이 점프면 'crouch'(박 끝 무렵 웅크림 — 예비 동작)
 * - 막혀 튕김·칸 바꿈·그냥 걸음
 */
export function hopperPose(
  status: LagState['status'],
  paused: boolean,
  deathCause: LagState['deathCause'],
  tick: Pick<TickInfo, 'cmd' | 'from' | 'to' | 'bumped' | 'jumped'> | null,
  nextCmd: Cmd | null,
): HopperPose {
  if (status === 'dead') return deathCause === 'hurdle' ? 'dead-hurdle' : 'dead-wall'
  if (status !== 'running' || paused) return 'idle'
  if (tick?.jumped) return 'jump'
  if (nextCmd === 'jump') return 'crouch'
  if (!tick) return 'idle'
  if (tick.bumped) return tick.cmd === 'left' ? 'bonk-left' : 'bonk-right'
  if (tick.to !== tick.from) return tick.to < tick.from ? 'move-left' : 'move-right'
  return 'step'
}

/** 허들을 넘은 박인지(점프 명령 + 그 줄 그 칸이 허들, 살아 있음) */
export function clearedHurdle(status: LagState['status'], tick: Pick<TickInfo, 'jumped' | 'cell'> | null): boolean {
  return status === 'running' && !!tick && tick.jumped && tick.cell === 'hurdle'
}

/** 연달아 넘은 허들 수: 앞 허들에서 HURDLE_CHAIN_BEATS 박 안이면 이어지고, 아니면 1부터. */
export const HURDLE_CHAIN_BEATS = 6
export function nextHurdleStreak(prevStreak: number, prevBeat: number | null, beat: number): number {
  return prevBeat !== null && beat - prevBeat <= HURDLE_CHAIN_BEATS ? prevStreak + 1 : 1
}

/** 허들 넘기 소리('eat') 음 높이: 연달아 넘을수록 장조 펜타토닉으로 오른다(도 레 미 솔 라 도'). streak은 1부터. */
const HURDLE_STEPS = [2, 4, 7, 9, 12, 14]
export function hurdlePitch(streak: number): number {
  const i = Math.max(0, Math.min(HURDLE_STEPS.length - 1, Math.floor(streak) - 1))
  return 2 ** (HURDLE_STEPS[i] / 12)
}

export type FxKind = 'chips' | 'dust' | 'crash'
export interface Particle {
  /** 끝 위치(px, 시작점 기준) */
  dx: number
  dy: number
  /** 지름(px) */
  size: number
  /** 칠할 색(정원 토큰·그림 색) */
  color: string
  /** 시작 지연(ms) */
  delay: number
  /** 둥근 알갱이(true) / 네모 조각(false) */
  round: boolean
}

/** seq로 정하는 의사 난수(0..1) — Math.random 없이 같은 사건이면 같은 알갱이 */
function hash01(seq: number, i: number): number {
  let h = (Math.imul(seq | 0, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca77)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32
}

const WOOD = '#9c5b2c'
const LEAF = '#7cc26a'
const SOIL_DUST = '#c9a46b'
const STONE_BIT = '#71685b'
const CORAL = '#e8643f'

/**
 * 알갱이 목록. chips = 허들 넘은 자리 나무 조각·잎(위로 튐), dust = 착지 흙먼지(옆으로 낮게, 착지 시각까지 지연),
 * crash = 부딪힌 자리 돌 부스러기·불꽃(사방). landAt = 착지까지 ms(dust만).
 */
export function particles(kind: FxKind, seq: number, landAt = 0): Particle[] {
  const out: Particle[] = []
  if (kind === 'chips') {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.34 + (hash01(seq, i) - 0.5) * 0.3
      const r = 20 + hash01(seq, i + 20) * 14
      out.push({ dx: Math.cos(a) * r * 1.35, dy: Math.sin(a) * r, size: 4 + hash01(seq, i + 40) * 3, color: i % 2 ? LEAF : WOOD, delay: 0, round: i % 2 === 1 })
    }
  } else if (kind === 'dust') {
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1
      out.push({ dx: side * (9 + hash01(seq, i) * 8), dy: -2 - hash01(seq, i + 10) * 4, size: 5 + hash01(seq, i + 30) * 3, color: SOIL_DUST, delay: landAt, round: true })
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + (hash01(seq, i) - 0.5) * 0.5
      const r = 18 + hash01(seq, i + 20) * 12
      out.push({ dx: Math.cos(a) * r * 1.25, dy: Math.sin(a) * r * 0.8 - 5, size: 4 + hash01(seq, i + 40) * 3, color: i % 3 === 0 ? CORAL : STONE_BIT, delay: 0, round: i % 3 === 0 })
    }
  }
  return out
}

/** 돌담 모양 두 가지(줄 번호·칸으로 정함 — 같은 판이면 같은 그림) */
export function stoneVariant(absBeat: number, lane: number): 0 | 1 {
  return hash01(absBeat, lane) < 0.5 ? 0 : 1
}

/** 흙 위 작은 자갈 두 개의 자리(%, 줄 안) — 줄이 내려오는 게 보이게. 판정과 무관 */
export function pebbles(absBeat: number): Array<{ x: number; y: number }> {
  return [0, 1].map((i) => ({ x: Math.round(4 + hash01(absBeat, i * 2 + 7) * 92), y: Math.round(20 + hash01(absBeat, i * 2 + 8) * 60) }))
}
