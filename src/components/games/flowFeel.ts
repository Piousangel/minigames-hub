/**
 * Flow 손맛·보상 연출(카드 779). 화면에만 쓰인다 — 엔진(src/lib/games/flow)·레벨·풀이 판정·점수·저장 키·공유 문구와 무관하다.
 * 엔진 상태는 읽기만 하고(paths·owner를 바꾸지 않는다), 돌려주는 것은 시각·지연·음높이·칸 목록·문구뿐.
 *
 * - 푸는 순간(D1): 마지막에 이은 줄부터 한 줄씩 빛이 끝점 → 끝점으로 흐르고(끝점이 튄다) → 마지막 칸에서 판 전체로
 *   물결이 번진다(반짝 소리) → RESULT_DELAY_MS에 결과 창. 움직임 줄이기면 연출 없이 RESULT_DELAY_REDUCED_MS에.
 * - 다 이었는데 덜 채움(D2): 빈 칸을 은은하게 표시하고, 판 위에 짧은 안내·힌트 줄 문구를 바꾼다.
 * - 선 긋기(D3): 칸에 들어갈 때 짧은 'tick' — 색마다 다른 음, 줄이 길어질수록 조금 오른다. 한 줄을 이으면 이은 줄 수만큼 오르는 차임.
 */
import { type Cell, type FlowState, connectedCount, endpointColorAt, ownerAt } from '@/lib/games/flow/engine'
import type { SoundName } from '@/lib/sound/useGameSound'

// ── 결과 창 지연 ──
/** 마지막 칸에서 결과 창까지(ms). 그동안 다 채운 판(이 장르의 보상 장면)과 빛·물결을 본다(카드 779 수락 기준 ≥ 1000). */
export const RESULT_DELAY_MS = 1200
/** 움직임 줄이기: 연출이 없으니 다 채운 판을 잠깐만 보여 주고 연다(수락 기준 ≤ 300) */
export const RESULT_DELAY_REDUCED_MS = 250
export const resultDelay = (reduced: boolean) => (reduced ? RESULT_DELAY_REDUCED_MS : RESULT_DELAY_MS)
/** 결과 상자를 판 위 이 높이(판 폭 대비)부터 — 다 채운 판의 윗부분이 보이게(공용 GameOverlay peek, 카드 769) */
export const RESULT_PEEK = '46%'

/**
 * 판을 푼 뒤 결과 창 예약. delayMs 전에는 onShow를 부르지 않는다. 돌려준 함수로 취소한다 —
 * 지연 중 Undo·Clear·Restart·Prev/Next·레벨 바뀜이면 늦게 뜨는 창이 새 판을 덮지 않게.
 */
export function scheduleResult(onShow: () => void, delayMs: number): () => void {
  const id = setTimeout(onShow, delayMs)
  return () => clearTimeout(id)
}

// ── 푸는 순간 타임라인(마지막 칸 = 0ms) ──
/** 한 줄에서 빛이 끝점 → 끝점으로 흐르는 시간 */
export const GLOW_MS = 440
/** 첫 줄과 마지막 줄 출발 간격의 상한(7색 판도 물결 전에 다 출발) */
export const GLOW_SPAN_MS = 360
/** 줄 사이 간격 상한 */
export const GLOW_STEP_MS = 120
/** 끝점이 튀는 시간(빛이 떠날 때 한쪽, 닿을 때 다른 쪽) */
export const POP_MS = 300
/** 푸는 순간: 앞 끝점 → 뒤 끝점이 튀는 간격(빛이 줄 끝에 닿을 즈음) */
export const WIN_POP_GAP_MS = GLOW_MS - 80
/** 한 줄을 이은 순간: 두 끝점이 거의 같이(뒤 끝점 = 손가락 쪽이 조금 늦게) */
export const LINK_POP_GAP_MS = 70
/** 빛이 닿은 끝점에서 퍼지는 고리 */
export const RING_MS = 460
/** 푸는 순간 끝점에 작은 꽃이 피는 시간 */
export const BLOOM_MS = 380
/** 한 줄이 이어질 때 파이프가 한 번 굵어졌다 돌아오는 시간(D3) */
export const LINK_THICKEN_MS = 340
/** 막힌 칸으로 끌 때 머리 튕김·막은 파이프 깜빡임 시각(D3) */
export const BLOCK_BOUNCE_MS = 240
export const BLOCK_BLINK_MS = 320
export const BLOCK_CLEAR_MS = 380
/** 짧은 한 번 진동(ms, 음소거 시 끔 — D3) */
export const LINK_VIBRATE_MS = 12
export const BLOCK_VIBRATE_MS = 10
export const WIN_VIBRATE_MS = 18
/** 마지막 칸에서 판 전체로 번지는 물결 */
export const RIPPLE_AT_MS = 520
export const RIPPLE_STEP_MS = 26
export const RIPPLE_CELL_MS = 340
/** 'win' 아르페지오(100ms 간격 4음)가 줄 빛과 함께 오르도록 */
export const WIN_SOUND_AT_MS = 120
/** 물결이 출발할 때 높은 '반짝' 하나 */
export const RIPPLE_SOUND: { name: SoundName; pitch: number } = { name: 'merge', pitch: 2 }

/** 빛이 흐르는 순서: 방금 이은 줄(lead)이 먼저, 나머지는 레벨에 적힌 색 순서. */
export function glowOrder(colors: readonly string[], lead: string | null): string[] {
  if (!lead || !colors.includes(lead)) return [...colors]
  return [lead, ...colors.filter((c) => c !== lead)]
}

/** 줄마다 빛이 출발하는 시각(ms) — n줄이 GLOW_SPAN_MS 안에 고르게. */
export function glowStarts(n: number): number[] {
  const step = n > 1 ? Math.min(GLOW_STEP_MS, GLOW_SPAN_MS / (n - 1)) : 0
  return Array.from({ length: n }, (_, i) => Math.round(i * step))
}

/** 판 칸(r*size+c)마다 물결이 닿는 시각(ms): 마지막 칸(origin)에서 맨해튼 거리만큼 늦게. */
export function rippleDelays(size: number, origin: Cell): number[] {
  const out: number[] = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      out.push(RIPPLE_AT_MS + (Math.abs(r - origin[0]) + Math.abs(c - origin[1])) * RIPPLE_STEP_MS)
    }
  }
  return out
}

/** 판 위 연출이 모두 끝나는 시각(ms). 결과 창(RESULT_DELAY_MS)보다 먼저 끝나야 상자가 움직이는 판을 덮지 않는다. */
export function celebrationEndMs(size: number, origin: Cell, pipes: number): number {
  const starts = glowStarts(pipes)
  const lastStart = starts[starts.length - 1] ?? 0
  const lastGlow = lastStart + GLOW_MS
  const lastPop = lastStart + WIN_POP_GAP_MS + POP_MS
  const lastBloom = lastStart + WIN_POP_GAP_MS + BLOOM_MS
  const lastRing = lastStart + WIN_POP_GAP_MS + RING_MS
  const lastRipple = Math.max(...rippleDelays(size, origin)) + RIPPLE_CELL_MS
  return Math.max(lastGlow, lastPop, lastBloom, lastRing, lastRipple)
}

// ── 막힘 판별·머리 튕김 벡터 (D3, 순수 읽기 전용) ──
/** 막힌 칸(target)을 차지한 다른 색(끝점 우선, 없으면 지나가는 파이프). 자기 색이거나 비었으면 null. */
export function blockerColorAt(s: FlowState, target: Cell, activeColor: string): string | null {
  const ep = endpointColorAt(s, target)
  if (ep && ep !== activeColor) return ep
  const own = ownerAt(s, target)
  if (own && own !== activeColor) return own
  return null
}

/** 머리 칸(from)에서 막힌 이웃 칸(to) 방향으로 튕기는 SVG 변위(dx, dy). 인접하지 않으면 [0, 0]. */
export function blockBounceOffset(from: Cell, to: Cell, reach = 22): [number, number] {
  const dr = to[0] - from[0]
  const dc = to[1] - from[1]
  if (Math.abs(dr) + Math.abs(dc) !== 1) return [0, 0]
  return [dc * reach, dr * reach]
}

/** 짧은 단일 진동(D3). 음소거이거나 미지원 브라우저면 조용히 넘긴다. */
export function vibratePulse(ms: number, muted: boolean): void {
  if (muted || ms <= 0) return
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms)
    }
  } catch {
    /* ignore */
  }
}

// ── 다 이었는데 덜 채움 ──
export const FILL_NUDGE_HINT = 'All pairs linked — fill the empty squares too.'
export const FILL_NUDGE_TOAST = 'Fill every square to finish'
/** 판 위 안내가 떠 있는 시간(ms). 그 뒤에도 빈 칸 표시와 힌트 줄은 남는다. */
export const FILL_NUDGE_TOAST_MS = 2600

/** 모든 쌍을 이었지만 빈 칸이 남았다(풀이 판정은 엔진 몫 — 여기선 화면 안내 조건만). */
export function needsFillNudge(s: FlowState): boolean {
  if (s.status === 'won' || s.pairs.length === 0) return false
  if (connectedCount(s) !== s.pairs.length) return false
  return s.owner.some((o) => o === null)
}

/** 어떤 줄도 지나가지 않는 칸(끝점 제외). */
export function emptyCells(s: FlowState): Cell[] {
  const out: Cell[] = []
  for (let r = 0; r < s.size; r++) {
    for (let c = 0; c < s.size; c++) {
      const cell: Cell = [r, c]
      if (ownerAt(s, cell) === null && endpointColorAt(s, cell) === null) out.push(cell)
    }
  }
  return out
}

// ── 선 긋기 소리 ──
/** 색(레벨에 적힌 순서)마다 다른 음 — 장조 1·2·3·5·6도와 한 옥타브 위. 8색까지 서로 다르다. */
export const TICK_SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2] as const
/** 줄이 한 칸 길어질 때마다 오르는 비율(12칸에서 멈춘다) */
export const TICK_RISE = 0.015
const TICK_RISE_CAP = 12

/** 칸에 들어갈 때 'tick' 음높이: 색 음 × 줄 길이(칸 수)만큼 조금. */
export function tickPitch(colorIndex: number, pathLen: number): number {
  const base = TICK_SCALE[((colorIndex % TICK_SCALE.length) + TICK_SCALE.length) % TICK_SCALE.length]
  const steps = Math.min(Math.max(pathLen - 1, 0), TICK_RISE_CAP)
  return round3(base * (1 + steps * TICK_RISE))
}

/** 이은 줄 수(1부터)에 따라 오르는 'match' 음높이 — 장조 음계. */
const LINK_SCALE = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8, 2] as const
export function linkPitch(connected: number): number {
  const i = Math.min(Math.max(connected - 1, 0), LINK_SCALE.length - 1)
  return round3(LINK_SCALE[i])
}

const round3 = (n: number) => Math.round(n * 1000) / 1000
