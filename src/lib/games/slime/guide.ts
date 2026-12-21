import { simulate } from './engine'
import { runLine, waypointsToRaw } from './solver'
import { STAGE_HINTS } from './stages'
import { BOARD_H, BOARD_W, CONST, DEFAULT_PHYSICS, type Outcome, type Pt, type Rect, type Stage } from './types'

/**
 * 판 위 안내(#319): 손가락 시연·힌트 2단·말풍선·STAGE 카드 자리를 한곳에서 정한다(화면 전용 — 엔진·점수·서버 검증과 무관).
 *
 * - 시연: 1단계에만, 정답이 아닌 '제스처 예시'(말랑이 바로 뒤·아래에서 시작해 짧게 미끄러지는 선). 예전엔 모든 단계에서 추천 길을 그대로 그렸다
 * - 힌트 1차(1번 실패): 실패 지점 ✕ + 추천 시작점 고리. 전체 길은 그리지 않는다 → 별 상한 없음
 * - 힌트 2차(2번 연속 실패): 전체 추천 길 점선 → 별 상한(HINT_STAR_CAP)은 지금처럼 이때만. 서버 verify도 '연속 2실패'로 같은 규칙
 */
export type HintLevel = 0 | 1 | 2
export const hintLevel = (failStreak: number): HintLevel => (failStreak >= 2 ? 2 : failStreak === 1 ? 1 : 0)
/** 이 시도가 '힌트를 본 시도'인가(별 상한 대상). 전체 길이 보인 2차만 — 1차(실패 지점·시작점)는 아니다. */
export const hintCapsStars = (failStreak: number): boolean => hintLevel(failStreak) === 2

/**
 * 화면에 보여 주는 추천 길이 엔진 골든용 `STAGE_HINTS`와 다른 단계(D-1202-01).
 * 6단계 원래 길은 잉크 90 중 89를 써서(남는 잉크 1%) 손으로 따라 그리면 잉크가 모자라 끊겼다. 이 길은 잉크 68(25% 남음)로
 * 별 3개 도착, σ10 흔들기 생존 0.78(원래 길 0.52). 골든 표·서버 verify(`STAGE_HINTS` 존재만 봄)는 그대로다.
 */
export const SHOWN_HINT_OVERRIDES: Record<string, Pt[]> = {
  'j-hollow': [{ x: 38, y: 242 }, { x: 104, y: 260 }],
}

const lineCache = new Map<string, Pt[] | null>()
/** 2차 힌트로 그릴 전체 추천 길(파이프라인을 거친 선). 추천 길이 없는 단계는 null. */
export function shownHintLine(stage: Stage): Pt[] | null {
  if (lineCache.has(stage.id)) return lineCache.get(stage.id) ?? null
  const wp = SHOWN_HINT_OVERRIDES[stage.id] ?? STAGE_HINTS[stage.id]
  const line = wp ? (runLine(stage, waypointsToRaw(wp))?.line ?? null) : null
  lineCache.set(stage.id, line)
  return line
}

/** 1차 힌트의 추천 시작점(추천 길의 첫 점). */
export const hintStart = (stage: Stage): Pt | null => shownHintLine(stage)?.[0] ?? null

/** 시연은 1단계(풀의 첫 판)에서, 아직 한 번도 긋지 않았을 때만. */
export const showsDemo = (stageIndex: number, triedHere: boolean): boolean => stageIndex === 0 && !triedHere

/** 1단계 시연 제스처: 말랑이 바로 뒤·아래에서 눌러 오른쪽 아래로 짧게 긋는 손짓. 길을 알려 주지 않도록 추천 길과 떨어져 있다(테스트). */
export function demoGesture(stage: Stage): Pt[] {
  const s = stage.spawn
  const wp = [
    { x: s.x - 14, y: s.y + 56 },
    { x: s.x + 40, y: s.y + 80 },
    { x: s.x + 115, y: s.y + 98 },
  ]
  return waypointsToRaw(wp)
}

/** 실패한 선을 다시 돌려 말랑이가 멈춘 곳(보드 안으로 당김). 새로고침 뒤에도 1차 힌트의 ✕를 다시 찍을 수 있다. */
export function failPointOf(stage: Stage, line: Pt[]): Pt | null {
  if (line.length < 2) return null
  const tr: Pt[] = []
  const res = simulate(stage, [line], DEFAULT_PHYSICS, tr)
  if (res.outcome === 'nest' || !tr.length) return null
  return clampToBoard(tr[tr.length - 1])
}
export const clampToBoard = (p: Pt): Pt => ({ x: Math.max(18, Math.min(BOARD_W - 18, p.x)), y: Math.max(26, Math.min(BOARD_H - 34, p.y)) })

// ── 자리 잡기(보드 좌표 390×560) ─────────────────────────────────────────
export const BUBBLE_H = 32
export const BUBBLE_MAX_W = 300
/** 말랑이 그림은 중심에서 위로 26px(44×44 그림, -26 오프셋). 말풍선은 그 위로 8px 띄운다(3단계 g-wall은 말랑이가 y 80이라 예전 y 52 말풍선이 머리를 덮었다). */
export function bubbleY(stage: Stage): number {
  return Math.max(BUBBLE_H / 2 + 4, Math.min(52, stage.spawn.y - 26 - 8 - BUBBLE_H / 2))
}
export const bubbleRect = (stage: Stage): Rect => {
  const y = bubbleY(stage)
  return { x0: BOARD_W / 2 - BUBBLE_MAX_W / 2, y0: y - BUBBLE_H / 2, x1: BOARD_W / 2 + BUBBLE_MAX_W / 2, y1: y + BUBBLE_H / 2 }
}

/**
 * STAGE 카드(입장 0.9초) 크기 상한(보드 좌표). 실측(12-02): 카드 묶음 162×80px(이름 한 줄 고정). 390×844 보드 358px → 176×87,
 * 1366×768 보드 약 314px → 201×99. 보드 폭 300px까지 덮도록 212×106으로 잡는다(e2e가 390×844·1366×768 실측 DOM으로 다시 확인).
 */
export const CARD_BOX = { w: 212, h: 106 }
const pad = (p: Pt, r: number): Rect => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r })
const hit = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
/** 카드가 피해야 할 것: 말풍선·별(반경 20)·말랑이(26)·꽃(30). */
export const keepClear = (stage: Stage): Rect[] => [bubbleRect(stage), ...stage.acorns.map((a) => pad(a, 20)), pad(stage.spawn, 26), pad(stage.nest, 30)]
export const cardRect = ({ top, cx }: { top: number; cx: number }): Rect => ({ x0: cx - CARD_BOX.w / 2, y0: top, x1: cx + CARD_BOX.w / 2, y1: top + CARD_BOX.h })
const CARD_CX = [BOARD_W / 2, BOARD_W / 2 + 70, BOARD_W / 2 - 70, BOARD_W - CARD_BOX.w / 2 - 4, CARD_BOX.w / 2 + 4]

/**
 * STAGE 카드 자리(윗변 y·가운데 x, 보드 좌표). 말풍선 바로 아래부터 8px씩 내려가며, 가운데·오른쪽·왼쪽 순으로
 * 처음으로 아무것도 덮지 않는 자리. 없으면 덮는 개수가 가장 적은 자리.
 */
export function titleCardSpot(stage: Stage): { top: number; cx: number } {
  const clear = keepClear(stage)
  const start = bubbleRect(stage).y1 + 6
  let best = { top: start, cx: BOARD_W / 2, n: Infinity }
  for (let top = start; top + CARD_BOX.h <= BOARD_H - 40; top += 8)
    for (const cx of CARD_CX) {
      const n = clear.filter((r) => hit(cardRect({ top, cx }), r)).length
      if (n === 0) return { top, cx }
      if (n < best.n) best = { top, cx, n }
    }
  return { top: best.top, cx: best.cx }
}
export const rectsOverlap = hit

export interface GuideInput {
  stageIndex: number
  stage: Stage
  /** 이 단계에서 한 번이라도 그어 봤는가(이번 방문 기록 또는 저장된 실패). */
  tried: boolean
  failStreak: number
  /** 마지막 실패에서 말랑이가 멈춘 곳(모르면 null). */
  failAt: Pt | null
}
export interface GuideView {
  /** 손가락 시연 선(1단계 첫 화면만). */
  demo: Pt[] | null
  /** 전체 추천 길 점선(2차 힌트만). */
  path: Pt[] | null
  /** 추천 시작점 고리(1차 힌트). */
  start: Pt | null
  /** 실패 지점 ✕(1차 힌트). */
  failMark: Pt | null
  bubble: 'intro' | 'hint1' | 'hint2' | null
}

/** 그리기 화면(아직 선이 없을 때)에 무엇을 보여 줄지. SlimeProto 렌더 루프가 이것만 보고 그린다. */
export function guideView({ stageIndex, stage, tried, failStreak, failAt }: GuideInput): GuideView {
  const lv = hintLevel(failStreak)
  if (lv === 2) {
    const path = shownHintLine(stage)
    if (path) return { demo: null, path, start: null, failMark: null, bubble: 'hint2' }
  }
  if (lv >= 1) return { demo: null, path: null, start: hintStart(stage), failMark: failAt, bubble: 'hint1' }
  return { demo: showsDemo(stageIndex, tried) ? demoGesture(stage) : null, path: null, start: null, failMark: null, bubble: tried ? null : 'intro' }
}

// ── 실패 이유 한 줄 · 별 표기(#380, D-1202-14) ─────────────────────────────
/**
 * 실패 이유(화면 문구 전용 — 엔진 결과 `Outcome`은 그대로, 점수·저장·서버와 무관).
 * - poison: 독꽃 / time: 시간 초과
 * - ink: 잉크를 다 써서(0%) 선이 끝난 자리에서 떨어지거나 멈춤(6단계 젤리 잉크에서 자주)
 * - missed: 말랑이가 선에 한 번도 닿지 않고 떨어짐(말랑이는 곧장 아래로 떨어진다)
 * - bounce: 청록 튕김판에서 튕겨 판 밖으로 나감(카드 547: 5단계 등 튕김판 스테이지)
 * - fell: 선을 타다가 판 밖으로 미끄러져 나감
 * - wall: 가파른 지형(기둥·벽) 옆에서 멈춤
 * - flat: 평평하거나 오르막인 곳에서 멈춤
 */
export type FailReason = 'poison' | 'time' | 'ink' | 'missed' | 'bounce' | 'fell' | 'wall' | 'flat'

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
const lineDist = (p: Pt, line: Pt[]): number => {
  let best = Infinity
  for (let i = 1; i < line.length; i++) best = Math.min(best, segDist(p, line[i - 1], line[i]))
  return best
}
function segSegDist(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const cross = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0
  return Math.min(segDist(a, c, d), segDist(b, c, d), segDist(c, a, b), segDist(d, a, b))
}
/** 튕김판(stage.bouncy)에 닿아 튕겨 나갔는지 궤적으로 판정(카드 547 — 6스텝 표본 간격 감안). */
function hitBouncyPad(stage: Stage, trace: Pt[]): boolean {
  const segs = (stage.bouncy ?? []).map((i) => stage.terrain[i]).filter(Boolean)
  if (!segs.length || trace.length < 2) return false
  for (let i = 1; i < trace.length; i++) {
    const segD = Math.min(...segs.map((s) => segSegDist(trace[i - 1], trace[i], s.a, s.b)))
    if (segD > CONST.D0 + 12) continue
    if (i < trace.length - 1) {
      const v1x = trace[i].x - trace[i - 1].x
      const v1y = trace[i].y - trace[i - 1].y
      const v2x = trace[i + 1].x - trace[i].x
      const v2y = trace[i + 1].y - trace[i].y
      if (v2y < v1y - 4 || Math.hypot(v2x - v1x, v2y - v1y) > 10) return true
    } else if (segD <= CONST.D0 + 8) {
      return true
    }
  }
  return false
}
/** 잉크를 다 쓴 선인가(잉크 막대 0% — SlimeProto의 반올림과 같다). */
export const inkSpent = (stage: Stage, line: Pt[]): boolean => {
  let used = 0
  for (let i = 1; i < line.length; i++) used += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)
  return Math.round(100 * (1 - used / stage.ink)) <= 0
}
const TOUCH = CONST.D0 + 4 // 중심이 선에서 이만큼 안이면 선을 탄 것

/** 실패한 시도의 이유. trace = 재생 궤적(엔진 시뮬 그대로), line = 시뮬에 쓴 선. */
export function failReason(stage: Stage, outcome: Outcome, trace: Pt[], line: Pt[]): FailReason | null {
  if (outcome === 'nest') return null
  if (outcome === 'spiked') return 'poison'
  const touched = line.length > 1 ? trace.filter((p) => lineDist(p, line) <= TOUCH) : []
  const lastTouch = touched[touched.length - 1] ?? null
  const end = trace[trace.length - 1] ?? stage.spawn
  // 청록 튕김판에서 튕겨 판 밖으로 나간 실패(카드 547): 잉크 0%보다 우선해 '미끄러짐/잉크' 오표시를 막는다
  if (outcome === 'fell' && hitBouncyPad(stage, trace)) return 'bounce'
  // 잉크 0%: 말랑이가 선을 떠난 곳(마지막으로 선에 닿은 곳)이 선 끝 근처 = 잉크가 모자라 선이 거기서 끊겼다
  if (line.length > 1 && inkSpent(stage, line) && lastTouch) {
    const ends = [line[0], line[line.length - 1]]
    if (Math.min(...ends.map((q) => Math.hypot(q.x - lastTouch.x, q.y - lastTouch.y))) <= 40) return 'ink'
  }
  if (outcome === 'fell') return lastTouch ? 'fell' : 'missed'
  // 멈춤·시간 초과: 옆에 가파른 지형(기울기 > 45°)이 붙어 있으면 기둥·벽에 걸린 것(벽에 기대 떨면 시간 초과로 끝나기도 한다)
  const steep = stage.terrain.some((s) => Math.abs(s.b.y - s.a.y) > Math.abs(s.b.x - s.a.x) && segDist(end, s.a, s.b) <= WALL_NEAR)
  if (steep) return 'wall'
  return outcome === 'timeout' ? 'time' : 'flat'
}
const WALL_NEAR = CONST.D0 + 8

/** 판 위에 보여 줄 별 개수: 힌트(전체 추천 길)를 본 시도는 점수와 같게 상한(HINT_STAR_CAP)까지만. */
export const shownStars = (acorns: number, capped: boolean, cap: number): number => (capped ? Math.min(acorns, cap) : acorns)
