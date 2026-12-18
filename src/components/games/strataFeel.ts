/**
 * Strata 끝나는 순간(카드 825): 맞힌 모양·진 판의 정답을 판 위 추측 칸에 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */
import { sliceAt, type Axis } from '@/lib/games/strata/engine'

/** 끝 → 결과 창(ms). 칸 고리가 층 순서대로 켜지는 연출(END_CELL_STEP_MS × 칸 줄 + 고리 0.3초)이 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** 끝 표시에서 칸 고리가 줄마다 켜지는 간격(ms) — 위 줄부터 차례로 */
export const END_CELL_STEP_MS = 90

/** 판 위 끝 도장 글 */
export function endStamp(result: 'playing' | 'won' | 'lost'): string | null {
  if (result === 'won') return 'Shape found!'
  if (result === 'lost') return 'The hidden shape'
  return null
}

/**
 * 지금 보는 층(axis·index)에서 정답이 차 있는 칸 — [row][col]. 끝난 판에서만 쓴다(진 판: 정답을 추측 칸 위에 겹친다).
 * 엔진 sliceAt을 그대로 읽는다.
 */
export function answerLayer(voxels: boolean[], size: number, axis: Axis, index: number): boolean[][] {
  return sliceAt(voxels, size, axis, index)
}

// ───────── 2차(카드 825): 겉모습·손맛 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진 상태를 읽기만 하고 Math.random·Date를 쓰지 않아 같은 사건이면 같은 그림·소리가 나온다.
// 질의·칠하기·제출 규칙과 점수는 엔진 것을 그대로 쓴다(여기서 바꾸지 않는다).

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 질의: 칸마다 흙 뚜껑이 걷히는 길이 */
  lid: 240,
  /** 질의: 칸 사이 뚜껑 시차(왼쪽 위 → 오른쪽 아래 대각선) */
  lidStep: 24,
  /** 뚜껑이 걷힌 뒤 알뿌리 단면이 솟는 길이(뚜껑 시작 + lid/2부터) */
  pop: 220,
  /** 심기: 알뿌리가 흙에 내려앉음 */
  plant: 180,
  /** 심기 흙 알갱이 */
  specks: 260,
  /** 틀린 제출 흙 부스러기 */
  crumbs: 720,
  /** 틀린 제출 새싹 하나가 돋는 길이·새싹 사이 시차 */
  sprout: 260,
  sproutStep: 60,
  /** 맞힌 판 꽃 피움(줄마다 END_CELL_STEP_MS 시차) — 마지막 줄까지 RESULT_DELAY_MS 안 */
  bloom: 300,
  /** 맞힌 판 흙 갈라짐 */
  crack: 700,
} as const

/**
 * 한 번만 도는 연출(막 판 층 뚜껑·단면, 막 심은 칸, 끝 장면 뚜껑·꽃·시듦)을 켜 두는 길이(ms).
 * 이 시간이 지나거나 보는 층이 바뀌면 끈다 — 다른 층에 갔다 돌아왔을 때·옆 칸을 심을 때 다시 돌지 않게(리뷰 반영).
 * dig: 6줄 판 마지막 칸 뚜껑 시작 + 뚜껑 반 + 단면 솟음, plant: 내려앉음·흙 알갱이, end: 마지막 줄 시듦(360ms)까지.
 */
export const FX_HOLD_MS = {
  dig: 700,
  plant: 400,
  end: 900,
} as const

/** 질의 뒤 단면 소리(알뿌리 있음 'match' / 빈 단면 'mismatch')를 내는 시각 — 첫 단면이 솟는 무렵 */
export const DIG_CHIME_MS = 260

/** 질의 뚜껑이 걷히기 시작하는 시각(ms): 대각선(row + col) 순서 */
export function lidDelay(row: number, col: number): number {
  return (row + col) * FEEL_MS.lidStep
}

/** 단면 하나의 알뿌리 칸 수 */
export function sliceBulbs(grid: readonly (readonly boolean[])[]): number {
  let n = 0
  for (const row of grid) for (const v of row) if (v) n++
  return n
}

/**
 * 추측 칸 하나의 그림 종류. 지금 보는 층(axis·index)의 그 칸만 본다.
 * - planted: 내가 심음(엔진 guess), slice: 이 층이 질의로 드러났으면 그 칸의 정답(아니면 null), answer: 정답(끝난 판에서만 쓴다)
 * 놀이 중: soil(안 판 흙) · planted(안 판 흙에 심음) · dug(판 켜, 빈 자리) · section(판 켜, 알뿌리 단면) ·
 *          match(단면 위에 심음) · conflict(빈 단면 위에 심음)
 * 맞힌 판: 심은 칸 bloom(꽃), 나머지 dug(층 전체가 드러남)
 * 진 판: 정답이고 심음 found, 정답인데 안 심음 missed(단면 공개), 정답 아닌데 심음 wilt(시듦), 나머지 dug
 */
export type CellKind = 'soil' | 'planted' | 'dug' | 'section' | 'match' | 'conflict' | 'bloom' | 'missed' | 'found' | 'wilt'

export function cellKind(o: { planted: boolean; slice: boolean | null; answer: boolean; result: 'playing' | 'won' | 'lost' }): CellKind {
  if (o.result === 'won') return o.planted ? 'bloom' : 'dug'
  if (o.result === 'lost') {
    if (o.answer) return o.planted ? 'found' : 'missed'
    return o.planted ? 'wilt' : 'dug'
  }
  if (o.slice === null) return o.planted ? 'planted' : 'soil'
  if (o.slice) return o.planted ? 'match' : 'section'
  return o.planted ? 'conflict' : 'dug'
}

/** 읽어 주기용 칸 상태 말(aria-label 꼬리) */
export function cellWords(kind: CellKind): string {
  switch (kind) {
    case 'soil':
      return 'empty'
    case 'planted':
      return 'filled'
    case 'dug':
      return 'empty, no bulb in this slice'
    case 'section':
      return 'empty, bulb in this slice'
    case 'match':
      return 'filled, bulb in this slice'
    case 'conflict':
      return 'filled, but this slice has no bulb here'
    case 'bloom':
      return 'filled, bloomed'
    case 'missed':
      return 'empty, hidden bulb was here'
    case 'found':
      return 'filled, correct'
    case 'wilt':
      return 'filled, no bulb here'
  }
}

/** 겹침 정도(엔진 iou 0..1) → 새싹 칸 수(SPROUT_SLOTS 중). 화면에 보이는 'N% overlap'과 같은 정보만 쓴다. */
export const SPROUT_SLOTS = 10
export function sproutCount(iou: number): number {
  if (!Number.isFinite(iou)) return 0
  return Math.max(0, Math.min(SPROUT_SLOTS, Math.round(iou * SPROUT_SLOTS)))
}
export function overlapPct(iou: number): number {
  if (!Number.isFinite(iou)) return 0
  return Math.max(0, Math.min(100, Math.round(iou * 100)))
}

/** 같은 층에서 이어 심은 수 → 'tick' 음 배율(장조 펜타토닉: 도 레 미 솔 라 도' …). streak은 1부터. */
const PLANT_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
export function plantPitch(streak: number): number {
  const i = Math.max(0, Math.min(PLANT_STEPS.length - 1, Math.floor(streak) - 1))
  return 1.4 * 2 ** (PLANT_STEPS[i] / 12)
}

/** 이어 심기: 같은 층(layerKey)이면 +1, 층이 바뀌면 1부터 */
export function nextPlantStreak(prev: { key: string; n: number } | null, key: string): { key: string; n: number } {
  return prev && prev.key === key ? { key, n: prev.n + 1 } : { key, n: 1 }
}

export interface FeelSound {
  name: 'move' | 'flip' | 'tick' | 'turn' | 'match' | 'mismatch' | 'error' | 'bump' | 'win' | 'lose'
  pitch?: number
}

/** 질의 소리: 새 질의는 흙 긁는 '휙'(낮은 turn) + DIG_CHIME_MS 뒤 단면 소리, 이미 판 층은 넘기는 'flip' */
export function digSounds(event: 'query' | 'query-repeat', bulbs: number): { now: FeelSound; later: FeelSound | null } {
  if (event === 'query-repeat') return { now: { name: 'flip' }, later: null }
  return { now: { name: 'turn', pitch: 0.7 }, later: bulbs > 0 ? { name: 'match', pitch: 0.9 } : { name: 'mismatch' } }
}

/** 칠하기 소리: 뽑으면 낮은 'move', 빈 단면 위에 심으면 'mismatch', 그 밖에 심으면 이어 심기만큼 오르는 'tick' */
export function plantSound(planted: boolean, slice: boolean | null, streak: number): FeelSound {
  if (!planted) return { name: 'move' }
  if (slice === false) return { name: 'mismatch' }
  return { name: 'tick', pitch: plantPitch(streak) }
}

/** 그 밖의 엔진 사건 소리(질의·칠하기는 위 함수). 틀린 제출 = 흙 '쿵'(bump) */
export function eventSound(event: string): FeelSound | null {
  switch (event) {
    case 'illegal':
      return { name: 'error' }
    case 'submit-wrong':
      return { name: 'bump' }
    case 'win':
      return { name: 'win' }
    case 'lose':
      return { name: 'lose' }
    default:
      return null
  }
}

/** seq로 정하는 의사 난수(0..1) — Math.random 없이 같은 사건이면 같은 알갱이 */
function hash01(seq: number, i: number): number {
  let h = (Math.imul(seq | 0, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca77)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32
}

export interface Speck {
  /** 끝 위치(px, 시작점 기준) */
  dx: number
  dy: number
  /** 지름(px) */
  size: number
  color: string
  /** 시작 지연(ms) */
  delay: number
}

const SPECK_SOIL = '#a8784a'
const SPECK_DARK = '#7d5530'
const SPECK_LEAF = '#7cc26a'

/**
 * 알갱이 목록. plant = 심은 칸에서 옆·위로 흙 알갱이 4개, crumbs = 틀린 제출 때 흙판 위로 흙 부스러기 12개(사방, 위로 더 튐).
 */
export function specks(kind: 'plant' | 'crumbs', seq: number): Speck[] {
  const out: Speck[] = []
  if (kind === 'plant') {
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (i - 1.5) * 0.7 + (hash01(seq, i) - 0.5) * 0.3
      const r = 11 + hash01(seq, i + 10) * 6
      out.push({ dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.8, size: 3 + hash01(seq, i + 20) * 2, color: i % 2 ? SPECK_DARK : SPECK_SOIL, delay: 0 })
    }
  } else {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (hash01(seq, i) - 0.5) * 0.4
      const r = 46 + hash01(seq, i + 10) * 44
      out.push({
        dx: Math.cos(a) * r * 1.15,
        dy: Math.sin(a) * r * 0.8 - 14,
        size: 6 + hash01(seq, i + 20) * 5,
        color: i % 4 === 0 ? SPECK_LEAF : i % 2 ? SPECK_DARK : SPECK_SOIL,
        delay: Math.round(hash01(seq, i + 30) * 70),
      })
    }
  }
  return out
}

/**
 * 끝난 판에서 보여 줄 층: 지금 보는 층에 정답 알뿌리가 있으면 그대로(null), 없으면 알뿌리가 가장 많은 Z층(같으면 아래 번호).
 * 끝 장면이 빈 층이면 맞힌 꽃도 숨은 모양도 안 보였다. 화면 넘기기(setLayer)만 — 점수·결과는 그대로.
 */
export function endView(voxels: boolean[], size: number, active: { axis: Axis; index: number }): { axis: Axis; index: number } | null {
  if (sliceBulbs(sliceAt(voxels, size, active.axis, active.index)) > 0) return null
  let best = -1
  let bestN = 0
  for (let z = 0; z < size; z++) {
    const n = sliceBulbs(sliceAt(voxels, size, 'z', z))
    if (n > bestN) {
      best = z
      bestN = n
    }
  }
  return best < 0 ? null : { axis: 'z', index: best }
}
