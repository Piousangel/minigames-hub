import { BOARD_W, CONST, type Pt, type Stage } from './types'

/**
 * 손을 뗄 때 1회 적용하는 선 처리(브리프 4-2): 3px 미만 점 버림 → RDP 1.5px → Chaikin 1회 → 8px 재샘플 → 0.5px 격자 반올림.
 * 프리뷰는 Chaikin(3번)까지 같은 함수를 쓰고, 시뮬은 전체를 쓴다.
 */
export function dist(a: Pt, b: Pt): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

export function dropClose(pts: Pt[], minDist = 3): Pt[] {
  const out: Pt[] = []
  for (const p of pts) if (out.length === 0 || dist(out[out.length - 1], p) >= minDist) out.push(p)
  return out
}

function perpDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return dist(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

export function rdp(pts: Pt[], eps = 1.5): Pt[] {
  if (pts.length < 3) return pts.slice()
  let maxD = 0
  let idx = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], pts[0], pts[pts.length - 1])
    if (d > maxD) {
      maxD = d
      idx = i
    }
  }
  if (maxD <= eps) return [pts[0], pts[pts.length - 1]]
  const left = rdp(pts.slice(0, idx + 1), eps)
  const right = rdp(pts.slice(idx), eps)
  return left.slice(0, -1).concat(right)
}

export function chaikin(pts: Pt[]): Pt[] {
  if (pts.length < 3) return pts.slice()
  const out: Pt[] = [pts[0]]
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 })
    out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 })
  }
  out.push(pts[pts.length - 1])
  return out
}

export function resample(pts: Pt[], step = 8): Pt[] {
  if (pts.length < 2) return pts.slice()
  const out: Pt[] = [pts[0]]
  let carry = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    let a = pts[i]
    const b = pts[i + 1]
    let segLen = dist(a, b)
    while (carry + segLen >= step) {
      const t = (step - carry) / segLen
      a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      out.push(a)
      segLen = dist(a, b)
      carry = 0
    }
    carry += segLen
  }
  const last = pts[pts.length - 1]
  if (dist(out[out.length - 1], last) > 0.5) out.push(last)
  return out
}

export const snapHalf = (p: Pt): Pt => ({ x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 })

export function polyLength(pts: Pt[]): number {
  let l = 0
  for (let i = 0; i + 1 < pts.length; i++) l += dist(pts[i], pts[i + 1])
  return l
}

/** 잉크 한도에서 선을 자른다(넘는 점은 무시). */
export function capInk(pts: Pt[], ink: number): Pt[] {
  const out: Pt[] = []
  let used = 0
  for (const p of pts) {
    if (out.length > 0) {
      const d = dist(out[out.length - 1], p)
      if (used + d > ink) {
        const t = (ink - used) / d
        const last = out[out.length - 1]
        out.push({ x: last.x + (p.x - last.x) * t, y: last.y + (p.y - last.y) * t })
        return out
      }
      used += d
    }
    out.push(p)
  }
  return out
}

/** 손으로 그은 원점 → 시뮬용 선. 40px 미만이면 null(시작 안 함). 스폰 금지 반경 안의 점은 입력 단계에서 거부된다고 가정. */
export function processStroke(raw: Pt[], ink: number): Pt[] | null {
  const capped = capInk(dropClose(raw), ink)
  const smooth = chaikin(rdp(capped, 1.5))
  const out = resample(smooth, 8).map(snapHalf)
  if (polyLength(out) < CONST.MIN_LINE) return null
  return out
}

/** 점이 스폰 금지 반경 안에 있는가. */
export function inSpawnBan(p: Pt, spawn: Pt): boolean {
  return dist(p, spawn) < CONST.SPAWN_BAN_R
}

/** 선분 a→b가 스폰 금지 원을 지나는가(점 사이를 건너뛰는 빠른 선도 잡는다). 입력·시험 판정의 단일 기준. */
export function segmentHitsSpawnBan(a: Pt, b: Pt, spawn: Pt): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((spawn.x - a.x) * dx + (spawn.y - a.y) * dy) / len2))
  const ex = a.x + t * dx - spawn.x
  const ey = a.y + t * dy - spawn.y
  return ex * ex + ey * ey < CONST.SPAWN_BAN_R * CONST.SPAWN_BAN_R // hypot 대신 제곱 비교(스펙 D-6, 엔진·서버와 같은 연산만)
}

export function lineHitsSpawnBan(pts: Pt[], spawn: Pt): boolean {
  if (pts.length === 1) return inSpawnBan(pts[0], spawn)
  for (let i = 1; i < pts.length; i++) if (segmentHitsSpawnBan(pts[i - 1], pts[i], spawn)) return true
  return false
}

/**
 * 첫 선 착지 관용(#317, 리뷰 2026-12-02 C1). 말랑이는 놓으면 **바로 아래로 떨어진다**. 선 윗끝이 말랑이 바로 아래(점선 원 아래 띠)에 있으면
 * 말랑이가 선의 둥근 끝(모서리)에 떨어져 뒤로 굴러떨어지거나(fell) 꼭대기에 얹혀 멈춘다(stalled) — 시작점이 말랑이보다 10px 이상
 * 뒤에 있어야만 탔다. 그래서 윗끝이 그 띠 안이면 **말랑이 뒤쪽으로 짧은 턱**(뒤로 뻗은 받침 + 끝을 살짝 세운 턱)을 선 앞에 붙인다.
 *
 * - 엔진·스테이지·점수식은 그대로다. 턱은 **선의 일부**라 잉크에 들어가고(`capInk`로 끝을 자른다), 시뮬·저장·서버 제출이 모두 이 선을 쓴다
 *   → 서버 재생(`verifyDay`)은 받은 선을 그대로 다시 시뮬하므로 결과가 같다(서버 검사: 간격 ≤ MAX_GAP·스폰 금지 원·잉크 한도 — 턱은 셋 다 지킨다).
 * - 턱의 모든 선분은 스폰 원 중심에서 `LIP.clear`(36) 이상 떨어져 점선 원(34)을 지나지 않고, 보드 밖으로 나가지 않는다(손으로 못 긋는 곳에 자동으로 긋지 않는다).
 * - 띠 밖(이미 충분히 뒤에서 시작했거나, 훨씬 아래·옆에서 시작한 선)은 **같은 배열을 그대로** 돌려준다(6단계 젤리 받침처럼 낮게 긋는 풀이는 안 건드린다).
 * - 솔버·봇·골든(`runLine`)은 이 함수를 쓰지 않는다(골든 30행+6단계 3행 비트 동일). 관용이 무작위 선을 얼마나 쉽게 하는지는 `landingLip.test.ts`가 잰다.
 */
export const LIP = {
  /** 띠: 진행 방향 기준 말랑이 x에서 뒤로 12px ~ 앞으로 34px(점선 원 반지름), 말랑이 y 아래 0 ~ 120px. */
  behind: 12,
  ahead: 34,
  below: 120,
  /** 받침 뒤끝: 말랑이 x에서 뒤로 28px부터(원에 걸리면 2px씩 더 뒤로, 최대 +40px). 윗끝까지 기울기 0.3(안 되면 0.18·0.105), 최소 낙차 8px.
   * 28은 무작위 선 표본에서 6단계 젤리 판의 도착률이 늘지 않는 값(24는 +0.4%p, landingLip.test.ts). */
  back: 28,
  slope: 0.3,
  minDrop: 8,
  /** 턱 높이(뒤끝을 위로 세운 길이, 원에 걸리면 2px씩 줄이고 0이면 생략). */
  up: 10,
  /** 턱 선분과 스폰 중심의 최소 거리(점선 원 34 + 스냅 여유 2). */
  clear: 36,
} as const

function inLipBand(line: Pt[], stage: Stage): 1 | -1 | 0 {
  const sp = stage.spawn
  const p0 = line[0]
  const last = line[line.length - 1]
  const f = last.x > p0.x ? 1 : last.x < p0.x ? -1 : stage.nest.x >= sp.x ? 1 : -1
  const u = (p0.x - sp.x) * f
  const dy = p0.y - sp.y
  return u >= -LIP.behind && u <= LIP.ahead && dy > 0 && dy <= LIP.below ? f : 0
}

/** `processStroke` 결과에 턱을 붙인다(윗끝 = 그은 시작점이 띠 밖이면 같은 배열). */
export function addLandingLip(line: Pt[], stage: Stage): Pt[] {
  if (line.length < 2) return line
  const f = inLipBand(line, stage)
  if (!f) return line
  const sp = stage.spawn
  const p0 = line[0]
  // 보드 밖(서버는 첫 점이 보드 밖이면 거절)·원 근처에는 긋지 않는다. 선분까지 재므로 0.5 격자 스냅(점당 ≤0.36px)으로 밀려도 점선 원(34)에 안 닿는다
  const hits = (pts: Pt[]) => pts.some((q, i) => q.x < 0 || q.x > BOARD_W || perpDist(sp, i ? pts[i - 1] : q, q) < LIP.clear)
  let B: Pt | null = null
  for (const slope of [LIP.slope, LIP.slope * 0.6, LIP.slope * 0.35]) {
    for (let back = LIP.back; back <= LIP.back + 40 && !B; back += 2) {
      const bx = sp.x - f * back
      const cand = { x: bx, y: p0.y - Math.max(LIP.minDrop, slope * Math.abs(p0.x - bx)) }
      if (!hits([cand, p0])) B = cand
    }
    if (B) break
  }
  if (!B) return line
  let guide: Pt[] = [B, p0]
  for (let up = LIP.up; up > 0; up -= 2) {
    const C = { x: B.x - f * 2, y: B.y - up }
    if (!hits([C, B])) {
      guide = [C, B, p0]
      break
    }
  }
  // 7px 간격(스냅 오차를 더해도 서버 MAX_GAP 8.75 안). 마지막 점(= 윗끝)은 원래 선의 첫 점이 맡는다
  const lip = resample(guide, 7).map(snapHalf)
  while (lip.length && dist(lip[lip.length - 1], p0) < 1) lip.pop()
  return capInk(lip.concat(line), stage.ink).map(snapHalf)
}

/** 손으로 그은 원점 → 실제로 시뮬·저장·제출하는 선(파이프라인 + 첫 선 착지 턱). 40px 미만이면 null. */
export function playerLine(raw: Pt[], stage: Stage): Pt[] | null {
  const l = processStroke(raw, stage.ink)
  return l && addLandingLip(l, stage)
}
