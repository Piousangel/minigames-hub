/**
 * Solitaire 손맛·승리 연출(카드 776). 화면에만 쓰인다 — 엔진(src/lib/games/solitaire)·합법 수 판정·딜 시드·점수·
 * 저장 키·공유 문구와 무관하다. 엔진 판(State)은 읽기만 하고, 돌려주는 것은 카드 이름·시각(ms)·소리 이름·키프레임뿐.
 *
 * - 카드 이동(D1): 놓은 카드(줄)는 출발 자리에서 도착 자리로 미끄러지고(SLIDE_MS), 기초에 닿으면 살짝 커졌다 내려앉는다.
 *   엎어진 카드는 제자리에서 뒤집히고(FLIP_MS), 스톡에서 넘긴 맨 위 카드는 뒤집히며 버림 더미로 간다. 못 놓으면 흔들린다.
 * - 자동 마무리·승리(D2): 엔진 판은 Auto-finish를 누른 순간 autoToFoundation 결과로 끝나고(기록·최고점도 그때),
 *   화면만 cascadeFrames를 한 장씩 보인다. 마지막 장이 닿으면 킹 네 장이 차례로 뛰고 WIN_HOLD_MS 뒤 결과 창.
 * - 움직임 줄이기: 이동·뒤집기·뛰기를 끄고 예전처럼 바로 놓는다. 결과 창도 예전처럼 바로. 소리는 그대로.
 */
import {
  type Card,
  type State,
  TABLEAU_COLS,
  tableauToFoundation,
  wasteToFoundation,
} from '@/lib/games/solitaire/engine'
import type { SoundName } from '@/lib/sound/useGameSound'

/** 카드 이름(덱 안에서 유일) — 화면 요소를 판 사이에서 이어 주는 열쇠. 예: 'H12' */
export const cardId = (c: Card): string => `${c.suit}${c.rank}`

// ── 시간(ms) ──
/** 놓은 카드가 출발 자리에서 도착 자리로 미끄러지는 시간(카드 776 범위 140~180) */
export const SLIDE_MS = 180
/** 제자리 뒤집기(앞 절반: 뒷면이 접힘, 뒤 절반: 앞면이 펴짐) */
export const FLIP_MS = 150
/** 스톡에서 넘긴 카드가 뒤집히며 버림 더미로 가는 시간 */
export const DRAW_MS = 180
/** 못 놓는 곳: 고른 카드가 흔들렸다 제자리 */
export const SHAKE_MS = 200
/** 자동 마무리에서 한 장이 기초까지 날아가는 시간 */
export const FLY_MS = 240
/** 마지막 장이 닿은 뒤 결과 창까지 — 그동안 킹 네 장이 차례로 뛴다 */
export const WIN_HOLD_MS = 800
export const WIN_HOP_MS = 360
export const WIN_HOP_STAGGER_MS = 90
/** 결과 창이 뜬 뒤 이만큼은 판 안 탭·클릭을 삼킨다 — 연출 중 두드리던 손가락이 'New deal'에 꽂히지 않게 */
export const RESULT_ARM_MS = 250
/** 뒤집히는 카드가 앞면을 보이는 때 — 뒤집기 소리를 여기에 맞춘다 */
export const FLIP_SOUND_MS = 70

/** 미끄러짐 곡선(화면 안 A→B 표준 곡선: 부드럽게 출발해 부드럽게 멈춤 — 강한 감속은 첫 2~3프레임에 다 가 버려 순간이동처럼 보였다) */
export const SLIDE_EASE = 'cubic-bezier(.4,0,.2,1)'

// ── 판 비교: 어느 카드가 어디로 ──
interface Loc {
  /** 'stock' | 'waste' | 'f0'~'f3' | 't0'~'t6' */
  pile: string
  faceUp: boolean
}

function locate(s: State): Map<string, Loc> {
  const out = new Map<string, Loc>()
  const put = (cards: readonly Card[], pile: string) => {
    for (const c of cards) out.set(cardId(c), { pile, faceUp: c.faceUp })
  }
  put(s.stock, 'stock')
  put(s.waste, 'waste')
  s.foundations.forEach((f, i) => put(f, `f${i}`))
  s.tableau.forEach((col, i) => put(col, `t${i}`))
  return out
}

export interface MotionPlan {
  /** 자리를 옮긴 앞면 카드(옮기기 전후 모두 앞면) — 출발 자리에서 미끄러진다. 줄은 아래 카드부터. */
  moved: string[]
  /** moved 중 기초에 닿은 카드 — 닿을 때 살짝 커졌다 내려앉는다 */
  landed: string[]
  /** 엎어져 있다가 같은 줄에서 앞면이 된 카드 */
  flipped: string[]
  /** 스톡에서 버림 더미로 넘긴 카드(넘긴 순서 — 마지막이 맨 위) */
  drawn: string[]
}

/** 두 판 사이의 화면 움직임. 엔진 수를 다시 판정하지 않는다 — 이미 정해진 두 판을 비교만 한다. */
export function planMotion(prev: State, next: State): MotionPlan {
  const before = locate(prev)
  const plan: MotionPlan = { moved: [], landed: [], flipped: [], drawn: [] }
  const visit = (cards: readonly Card[], pile: string) => {
    for (const c of cards) {
      const id = cardId(c)
      const was = before.get(id)
      if (!was || was.pile === pile) {
        if (was && !was.faceUp && c.faceUp) plan.flipped.push(id)
        continue
      }
      if (was.pile === 'stock' && pile === 'waste') plan.drawn.push(id)
      else if (was.faceUp && c.faceUp) {
        plan.moved.push(id)
        if (pile[0] === 'f') plan.landed.push(id)
      }
    }
  }
  visit(next.waste, 'waste')
  next.foundations.forEach((f, i) => visit(f, `f${i}`))
  next.tableau.forEach((col, i) => visit(col, `t${i}`))
  return plan
}

export const isStill = (p: MotionPlan): boolean =>
  p.moved.length + p.flipped.length + p.drawn.length === 0

// ── 소리 ──
export interface SoundCue {
  name: SoundName
  /** 수를 둔 때부터(ms) */
  at: number
}

const foundationCount = (s: State) => s.foundations.reduce((n, f) => n + f.length, 0)
const faceDownCount = (s: State) => s.tableau.reduce((n, col) => n + col.filter((c) => !c.faceUp).length, 0)

/**
 * 이기지 않은 수의 소리. 놓기는 수를 둔 순간 — 기초면 'match', 아니면 'move'. 그 수로 엎어진 카드가 뒤집히면
 * 앞면이 보이는 때(FLIP_SOUND_MS)에 'flip'을 하나 더 낸다(예전엔 둘 중 하나만 났다).
 */
export function moveSounds(prev: State, next: State): SoundCue[] {
  const cues: SoundCue[] = [{ name: foundationCount(next) > foundationCount(prev) ? 'match' : 'move', at: 0 }]
  if (faceDownCount(next) < faceDownCount(prev)) cues.push({ name: 'flip', at: FLIP_SOUND_MS })
  return cues
}

// ── 자동 마무리 ──
/**
 * Auto-finish를 한 장씩 나눈 판들(마지막 = 다 올라간 판). 엔진의 한 장 이동(wasteToFoundation·tableauToFoundation)만
 * 쓰고, 매번 올릴 수 있는 카드 중 숫자가 가장 낮은 것부터(무늬가 번갈아 올라가 보이게, 같은 숫자면 왼쪽 줄 먼저).
 * 화면 전용이다 — 엔진 판은 autoToFoundation 결과를 그대로 커밋한다(같은 장수·같은 수 세기).
 */
export function cascadeFrames(s: State): State[] {
  const frames: State[] = []
  let cur = s
  for (;;) {
    let best: State | null = null
    let bestRank = Infinity
    const w = cur.waste[cur.waste.length - 1]
    if (w) {
      const n = wasteToFoundation(cur)
      if (n !== cur) {
        best = n
        bestRank = w.rank
      }
    }
    for (let col = 0; col < TABLEAU_COLS; col++) {
      const t = cur.tableau[col][cur.tableau[col].length - 1]
      if (!t || t.rank >= bestRank) continue
      const n = tableauToFoundation(cur, col)
      if (n !== cur) {
        best = n
        bestRank = t.rank
      }
    }
    if (!best) break
    frames.push(best)
    cur = best
  }
  return frames
}

/** 자동 마무리 출발 간격의 하한 */
export const MIN_STEP_MS = 50
/**
 * 자동 마무리 동안 기초에 겹쳐 그리는 장수. 같은 무늬가 연달아 올라가면 같은 기초로 동시에 날아오는(진짜 카드는 숨긴)
 * 카드가 최대 ceil(FLY_MS / MIN_STEP_MS)장이라, 그 아래 한 장이 늘 보이게 하나 더 — 더미가 잠깐 비어 보이지 않게.
 */
export const PILE_DEPTH = Math.ceil(FLY_MS / MIN_STEP_MS) + 1

/** 한 장 출발 간격: 17장이면 76ms, 많으면 MIN_STEP_MS까지 좁히고 적으면 90ms까지 벌린다(전체 ≈ 1.3초). */
export function cascadeStepMs(n: number): number {
  return Math.round(Math.min(90, Math.max(MIN_STEP_MS, 1300 / Math.max(1, n))))
}

export interface CascadeTimeline {
  step: number
  /** i번째 장이 출발하는 때(누른 때부터) */
  departAt: number[]
  /** 마지막 장이 기초에 닿는 때 — 승리 소리·킹 뛰기 */
  landAt: number
  /** 결과 창 */
  resultAt: number
}

export function cascadeTimeline(n: number): CascadeTimeline {
  const step = cascadeStepMs(n)
  const departAt = Array.from({ length: n }, (_, i) => i * step)
  const landAt = (n > 0 ? departAt[n - 1] : 0) + FLY_MS
  return { step, departAt, landAt, resultAt: landAt + WIN_HOLD_MS }
}

/** 자동 마무리 i번째 장의 'match' 음높이 — 첫 장 1에서 마지막 장 1.5(완전5도)까지 오른다 */
export function cascadePitch(i: number, n: number): number {
  return n <= 1 ? 1 : +(1 + (0.5 * i) / (n - 1)).toFixed(3)
}

// ── 키프레임(Web Animations) ──
/**
 * 도착 자리 기준으로 (dx, dy)만큼 떨어진 출발 자리에서 미끄러져 온다(곡선은 구간마다 — 애니메이션 전체는 linear로 돌린다).
 * land면 날며 살짝 커져 닿고(78%) 내려앉는다.
 */
export function slideKeyframes(dx: number, dy: number, land: boolean): Keyframe[] {
  const from = { transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`, easing: SLIDE_EASE }
  if (!land) return [from, { transform: 'translate(0px, 0px)' }]
  return [
    from,
    { transform: 'translate(0px, 0px) scale(1.08)', offset: 0.78, easing: 'ease-out' },
    { transform: 'translate(0px, 0px) scale(1)' },
  ]
}

/** 제자리 뒤집기: 뒷면은 앞 절반에 접히고, 앞면은 앞 절반 동안 접힌 채 있다가 뒤 절반에 펴진다 */
export const FLIP_BACK_FRAMES: Keyframe[] = [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }]
export const FLIP_FACE_FRAMES: Keyframe[] = [
  { transform: 'scaleX(0)' },
  { transform: 'scaleX(0)', offset: 0.5 },
  { transform: 'scaleX(1)' },
]

/** 스톡 → 버림 더미: 앞 절반은 뒷면이 스톡에서 가운데까지 가며 접히고, 뒤 절반은 앞면이 가운데에서 펴지며 도착한다 */
export function drawKeyframes(dx: number, dy: number): { back: Keyframe[]; face: Keyframe[] } {
  const mid = `translate(${Math.round(dx / 2)}px, ${Math.round(dy / 2)}px)`
  return {
    back: [{ transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scaleX(1)` }, { transform: `${mid} scaleX(0)` }],
    face: [{ transform: `${mid} scaleX(0)` }, { transform: 'translate(0px, 0px) scaleX(1)' }],
  }
}

/** 그동안 진짜 카드는 숨는다(날아가는 복제본이 대신 보인다) */
export const HIDE_FRAMES: Keyframe[] = [{ opacity: 0 }, { opacity: 0 }]

export const SHAKE_FRAMES: Keyframe[] = [
  { transform: 'translateX(0px)' },
  { transform: 'translateX(-5px)', offset: 0.2 },
  { transform: 'translateX(5px)', offset: 0.45 },
  { transform: 'translateX(-3px)', offset: 0.7 },
  { transform: 'translateX(0px)' },
]

/** 끌어 놓기 되돌아가기(카드 776 D6): 못 놓는 자리(shake=true)면 놓은 자리에서 D1 흔들림 뒤 제자리로, 취소·판 밖이면 곧장 제자리로 */
export function returnKeyframes(dx: number, dy: number, shake: boolean): Keyframe[] {
  const x = Math.round(dx)
  const y = Math.round(dy)
  if (!shake) return [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0px, 0px)' }]
  return [
    { transform: `translate(${x}px, ${y}px)` },
    { transform: `translate(${x - 5}px, ${y}px)`, offset: 0.12 },
    { transform: `translate(${x + 5}px, ${y}px)`, offset: 0.25 },
    { transform: `translate(${x - 3}px, ${y}px)`, offset: 0.36 },
    { transform: `translate(${x}px, ${y}px)`, offset: 0.45, easing: SLIDE_EASE },
    { transform: 'translate(0px, 0px)' },
  ]
}

/** 마지막 장이 닿은 뒤 기초 맨 위(킹)가 차례로 뛰며 빛난다 */
export const WIN_HOP_FRAMES: Keyframe[] = [
  { transform: 'translateY(0px) scale(1)', filter: 'drop-shadow(0 0 0 rgba(255,214,110,0))' },
  { transform: 'translateY(-12px) scale(1.1)', filter: 'drop-shadow(0 0 8px rgba(255,214,110,.95))', offset: 0.4 },
  { transform: 'translateY(0px) scale(1)', filter: 'drop-shadow(0 0 0 rgba(255,214,110,0))' },
]
