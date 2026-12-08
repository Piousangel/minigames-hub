/**
 * 말랑 4·5단계 교체 판 측정 도구(#381, D-1203-15 측정 정의). 엔진·판·골든은 건드리지 않는 순수 함수 모음 — vitest 관문과 표 스크립트가 같이 쓴다.
 *
 * 측정 정의(새 판 수치를 보기 전에 고정, 완화 아님)
 * 1. 사람형 봇: 설계자가 저작한 **힌트 웨이포인트 정확히 4점**을 점마다 독립 정규 잡음 σ(px, x·y 각각)로 흔들고 → `waypointsToRaw` →
 *    `playerLine`(게임이 실제로 쓰는 입구: 파이프라인 + 첫 선 착지 턱) → `simulate`. 도착(nest)만 성공.
 *    - 그리는 순간 거부되는 입력(40px 미만·점선 원 침범)은 게임처럼 시도를 쓰지 않고 다시 그린다: 같은 시행에서 새 잡음으로 최대 4번, 그래도 무효면 실패.
 *    - σ0(흔들지 않은 힌트 그대로)은 **반드시 성공**. σ12·200판·시드 고정(`HUMAN_SEED`). 기준: 교체 판 4단계 ≥50%·5단계 ≥30%,
 *      그리고 2~5단계 중 2판 이상 ≥30%(기존 기준 유지).
 *    - `survival()`(선 전체를 상관 잡음으로 흔들기)은 다른 측정이라 쓰지 않는다.
 * 2. 무작위 선: `landingLip.test`와 같은 표본(웨이포인트 3~5개를 보드 전체에서 균일, N=6000, 시드 20261118+3) + `playerLine`.
 *    1→5단계는 '새 판 Wilson 95% 상한 ≤ 바로 앞 단계 점추정', 6단계(교체 아님)는 tier2 상한 3%.
 * 3. 지형 제거 대조(엔진 접촉 플래그 대신): 4단계 = 돌계단을 지운 판에서 솔버 해 0 + 잉크 ≤ 출발→꽃 직선 거리의 60%.
 *    5단계 = 튕김판을 **일반 지형으로 바꾼 판**과 **지운 판** 모두 솔버 해 0.
 * 4. 실루엣: 정답 경로(힌트 선 + 그 선을 탄 말랑이 궤적) 래스터 IoU ≤ 0.3(3·4·5 서로, 5·6).
 */
import { simulate } from './engine'
import { gauss, mulberry32 } from './rng'
import { solve, waypointsToRaw } from './solver'
import { lineHitsSpawnBan, playerLine } from './strokePipeline'
import { BOARD_H, BOARD_W, DEFAULT_PHYSICS, type Physics, type Pt, type Stage } from './types'

export const HUMAN_SIGMA = 12
export const HUMAN_RUNS = 200
export const HUMAN_SEED = 20261205
export const RANDOM_N = 6000
export const RANDOM_SEED = 20261118 + 3
const REDRAWS = 4

/** 게임 입구 그대로의 한 선 시도. 무효 입력(그리는 순간 거부)이면 null. */
export function playRaw(stage: Stage, raw: Pt[], trace?: Pt[], phys: Physics = DEFAULT_PHYSICS): { outcome: string; acorns: number; line: Pt[] } | null {
  const line = playerLine(raw, stage)
  if (!line || lineHitsSpawnBan(line, stage.spawn)) return null
  const r = simulate(stage, [line], phys, trace)
  return { outcome: r.outcome, acorns: r.acorns, line }
}

/** σ0 힌트 그대로 성공하는가(정의 1의 필수 조건). */
export const hintWorks = (stage: Stage, hint: Pt[], phys: Physics = DEFAULT_PHYSICS): boolean => playRaw(stage, waypointsToRaw(hint), undefined, phys)?.outcome === 'nest'

/** 사람형 봇 성공률(정의 1). 힌트가 4점이 아니면 던진다(정의 고정). `anyLength`는 기존 판(3점 힌트) 참고값 전용. */
export function humanBotRate(stage: Stage, hint: Pt[], sigma = HUMAN_SIGMA, runs = HUMAN_RUNS, seed = HUMAN_SEED, anyLength = false, phys: Physics = DEFAULT_PHYSICS): number {
  if (hint.length !== 4 && !anyLength) throw new Error(`hint must have exactly 4 waypoints (${stage.id}: ${hint.length})`)
  const rng = mulberry32(seed)
  let ok = 0
  for (let i = 0; i < runs; i++) {
    let r: ReturnType<typeof playRaw> = null
    for (let k = 0; k < REDRAWS && !r; k++) {
      const wp = hint.map((p) => ({ x: p.x + gauss(rng) * sigma, y: p.y + gauss(rng) * sigma }))
      r = playRaw(stage, waypointsToRaw(wp), undefined, phys)
    }
    if (r && r.outcome === 'nest') ok++
  }
  return ok / runs
}

/** Wilson 95% 신뢰구간 상한. */
export function wilsonUpper(k: number, n: number, z = 1.96): number {
  if (n <= 0) return 1
  const p = k / n
  const d = 1 + (z * z) / n
  return (p + (z * z) / (2 * n) + z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d
}

/** 무작위 선 도착률(정의 2). 무효 선도 표본에 남는다(분모 N, landingLip.test와 같음). */
export function randomRate(stage: Stage, n = RANDOM_N, seed = RANDOM_SEED): { hits: number; n: number; p: number; upper: number } {
  const rng = mulberry32(seed)
  let hits = 0
  for (let i = 0; i < n; i++) {
    const k = 3 + Math.floor(rng() * 3)
    const wp: Pt[] = Array.from({ length: k }, () => ({ x: 8 + rng() * (BOARD_W - 16), y: 40 + rng() * (BOARD_H - 60) }))
    if (playRaw(stage, waypointsToRaw(wp))?.outcome === 'nest') hits++
  }
  return { hits, n, p: hits / n, upper: wilsonUpper(hits, n) }
}

/** 지형 일부를 지운 판(인덱스 목록). bouncy 인덱스는 남은 지형 기준으로 다시 맞춘다. */
export function withoutTerrain(stage: Stage, drop: number[]): Stage {
  const keep = stage.terrain.map((_, i) => i).filter((i) => !drop.includes(i))
  const remap = new Map(keep.map((old, i) => [old, i]))
  const bouncy = (stage.bouncy ?? []).filter((i) => remap.has(i)).map((i) => remap.get(i)!)
  return { ...stage, id: `${stage.id}~drop`, terrain: keep.map((i) => stage.terrain[i]), bouncy: bouncy.length ? bouncy : undefined }
}

/** 튕김판을 일반 지형으로 바꾼 판(같은 자리·같은 모양, 반발·마찰만 일반). */
export const bouncyAsNormal = (stage: Stage): Stage => ({ ...stage, id: `${stage.id}~flat`, bouncy: undefined })

/** 솔버 해 수(시드마다 CEM 탐색, 도착한 선 수 합계). 대조 관문은 0이어야 한다. */
export function solverSolutions(stage: Stage, seeds: number[], pop = 600): number {
  let n = 0
  for (const s of seeds) n += solve(stage, s, { pop }).solutions.length
  return n
}

/** 물리 9조합(g 700·900·1100 × μ 0.04·0.08·0.12, e 0.1) — 기존 scripts/slime-physics.ts와 같은 계수. */
export const PHYSICS9: Physics[] = [700, 900, 1100].flatMap((g) => [0.04, 0.08, 0.12].map((mu) => ({ g, e: 0.1, mu })))

/** 물리 9조합 강건성: 조합마다 σ0 성공 여부와 사람형 성공률(정의 1, 같은 시드), 최소·최대. 기준 변동 ≤15%p. */
export function physics9(stage: Stage, hint: Pt[], runs = HUMAN_RUNS, seed = HUMAN_SEED): { sigma0All: boolean; rates: number[]; min: number; max: number } {
  const rates = PHYSICS9.map((ph) => humanBotRate(stage, hint, HUMAN_SIGMA, runs, seed, false, ph))
  return { sigma0All: PHYSICS9.every((ph) => hintWorks(stage, hint, ph)), rates, min: Math.min(...rates), max: Math.max(...rates) }
}

/** 출발→꽃 직선 거리. */
export const spawnToNest = (st: Stage): number => Math.sqrt((st.nest.x - st.spawn.x) ** 2 + (st.nest.y - st.spawn.y) ** 2)

/** 정답 경로 래스터(4px 격자): 힌트 선 + 말랑이 궤적을 반지름 r로 칠한 칸 집합. */
export function pathRaster(stage: Stage, hint: Pt[], cell = 4, r = 8): Set<number> {
  const trace: Pt[] = []
  const res = playRaw(stage, waypointsToRaw(hint), trace)
  const W = Math.ceil(BOARD_W / cell)
  const H = Math.ceil(BOARD_H / cell)
  const out = new Set<number>()
  const stamp = (p: Pt) => {
    const cx = p.x / cell
    const cy = p.y / cell
    const rc = r / cell
    for (let y = Math.floor(cy - rc); y <= Math.ceil(cy + rc); y++) {
      for (let x = Math.floor(cx - rc); x <= Math.ceil(cx + rc); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rc * rc) out.add(y * W + x)
      }
    }
  }
  // 점 사이를 2px 간격으로 채워 끊기지 않게
  const dense = (list: Pt[]) => {
    for (let i = 0; i < list.length; i++) {
      stamp(list[i])
      if (i === 0) continue
      const a = list[i - 1]
      const b = list[i]
      const n = Math.ceil(Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2) / 2)
      for (let k = 1; k < n; k++) stamp({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
    }
  }
  dense(res?.line ?? [])
  dense(trace)
  return out
}

export function iou(a: Set<number>, b: Set<number>): number {
  let inter = 0
  for (const v of a) if (b.has(v)) inter++
  const uni = a.size + b.size - inter
  return uni === 0 ? 0 : inter / uni
}

/** sRGB hex → CIE L*(D65). 색 토큰 대비 관문(ΔL* ≥ 30). */
export function lstar(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error(`bad hex ${hex}`)
  const n = parseInt(m[1], 16)
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const Y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y
}
export const deltaL = (a: string, b: string): number => Math.abs(lstar(a) - lstar(b))
