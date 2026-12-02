import { describe, expect, it } from 'vitest'
import { encodeLine } from './canon'
import { attemptScore } from './daily'
import { simulate } from './engine'
import { mulberry32 } from './rng'
import { waypointsToRaw } from './solver'
import { SLIME_STAGES } from './stages'
import { addLandingLip, dist, lineHitsSpawnBan, playerLine, polyLength, processStroke } from './strokePipeline'
import { BOARD_H, BOARD_W, type Pt, type Stage } from './types'
import { checkLine, verifyDay } from './verify'

/**
 * #317 첫 선 착지 관용(리뷰 2026-12-02 C1). 말풍선대로 '말랑이 바로 아래에서 꽃 쪽으로' 그은 직선이
 * 윗끝에서 굴러떨어지거나(fell) 꼭대기에 얹혀 멈추던(stalled) 칼날 구간을 없앤다. 엔진·스테이지·골든은 그대로다.
 */
const DXS = [-30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30]
/** 카드의 직선: 시작 (spawn.x+dx, spawn.y+55) → 끝 꽃 왼쪽 위. */
const straightRaw = (st: Stage, dx: number, dy = 55): Pt[] => waypointsToRaw([{ x: st.spawn.x + dx, y: st.spawn.y + dy }, { x: st.nest.x - 30, y: st.nest.y - 30 }])

/** 말랑이가 그은 선(턱 제외 원래 선)을 탔는가: 궤적이 선 윗끝에서 24px 넘게 내려간 지점에서 선에 닿았다(중심-선 거리 ≤ D0+1). */
function rode(trace: Pt[], user: Pt[]): boolean {
  let along = 0
  for (let i = 0; i + 1 < user.length; i++) {
    const a = user[i]
    const b = user[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l2 = dx * dx + dy * dy
    const L = Math.sqrt(l2)
    for (const p of trace) {
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
      if (dist(p, { x: a.x + t * dx, y: a.y + t * dy }) <= 17 && along + t * L >= 24) return true
    }
    along += L
  }
  return false
}

/** 한 줄 판정: 'nest' | 'rode' (탄 뒤 다른 결과) | 'fell-off-top' (타기 전에 떨어짐) | 'stuck-top' (윗끝에 얹혀 멈춤) */
function landing(st: Stage, line: Pt[], user: Pt[]): string {
  const tr: Pt[] = []
  const r = simulate(st, [line], undefined, tr)
  if (r.outcome === 'nest') return 'nest'
  if (r.outcome === 'stalled' && dist(tr[tr.length - 1], user[0]) < 24) return 'stuck-top'
  if (r.outcome === 'fell' && !rode(tr, user)) return 'fell-off-top'
  return 'rode'
}

function sweep(withLip: boolean): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const st of SLIME_STAGES) {
    out[st.id] = DXS.map((dx) => {
      const user = processStroke(straightRaw(st, dx), st.ink)!
      return `${dx}:${landing(st, withLip ? addLandingLip(user, st) : user, user)}`
    })
  }
  return out
}
const bad = (rows: Record<string, string[]>) => Object.entries(rows).flatMap(([id, r]) => r.filter((c) => /off-top|stuck-top/.test(c)).map((c) => `${id} ${c}`))

describe('#317 오답 검사 — 말풍선대로 그은 직선(시작점 말랑이 x −30~+30px, 6단계 모두)', () => {
  it('턱 없이는(현재 동작) 실패 구간이 있다 — g-slide dx 0 윗끝 멈춤, +5·+10 타기 전 추락', () => {
    const rows = sweep(false)
    expect(rows['g-slide']).toContain('0:stuck-top')
    expect(rows['g-slide']).toContain('5:fell-off-top')
    expect(rows['g-slide']).toContain('10:fell-off-top')
    expect(bad(rows).length).toBeGreaterThan(30) // 6단계 × dx 0~+30 대부분
  })
  it('턱을 붙이면 전 구간에서 말랑이가 선에 착지한다(타기 전 추락·윗끝 멈춤 0)', () => {
    expect(bad(sweep(true))).toEqual([])
  })
  it('1단계 g-slide는 dx −30~+30 전부 꽃에 도착한다(카드: +10·+5·0·−10·−20 포함)', () => {
    expect(sweep(true)['g-slide'].every((c) => c.endsWith(':nest'))).toBe(true)
  })
  it('playerLine = processStroke + 턱(SlimeProto가 쓰는 입구)', () => {
    const st = SLIME_STAGES[0]
    const raw = straightRaw(st, 0)
    expect(playerLine(raw, st)).toEqual(addLandingLip(processStroke(raw, st.ink)!, st))
    expect(playerLine([{ x: 10, y: 300 }, { x: 20, y: 300 }], st)).toBeNull() // 40px 미만은 그대로 거부
  })
})

describe('#317 턱 모양 — 손으로 그을 수 있는 선의 규칙을 그대로 지킨다', () => {
  const cases: [Stage, Pt[]][] = []
  for (const st of SLIME_STAGES) for (const dx of DXS) for (const dy of [36, 40, 55, 80, 120]) cases.push([st, processStroke(straightRaw(st, dx, dy), st.ink)!])

  it('띠 밖 선(뒤에서 시작·훨씬 아래·꽃 쪽 먼 곳)은 같은 배열을 그대로 돌려준다', () => {
    for (const st of SLIME_STAGES) {
      for (const [dx, dy] of [[-20, 55], [0, 130], [40, 55], [0, -10]]) {
        const l = processStroke(straightRaw(st, dx, dy), st.ink)
        if (l) expect(addLandingLip(l, st)).toBe(l)
      }
    }
  })
  it('턱은 점선 원(34)을 지나지 않고, 간격·잉크·첫 점이 서버 검사(checkLine)를 통과한다', () => {
    let lipped = 0
    for (const [st, l] of cases) {
      if (lineHitsSpawnBan(l, st.spawn)) continue // 손으로도 못 긋는 선은 제외
      const L = addLandingLip(l, st)
      if (L !== l) lipped++
      expect(lineHitsSpawnBan(L, st.spawn)).toBe(false)
      expect(checkLine(L, st)).toBeNull()
      expect(polyLength(L)).toBeLessThanOrEqual(st.ink + 1)
      for (const p of L) expect(Number.isInteger(p.x * 2) && Number.isInteger(p.y * 2)).toBe(true) // 0.5 격자(전송 형식 손실 없음)
    }
    expect(lipped).toBeGreaterThan(100)
  })
  it('턱은 원래 선 앞에 붙고 원래 선은 (잉크가 남는 한) 그대로 이어진다', () => {
    const st = SLIME_STAGES[0]
    const l = processStroke(straightRaw(st, 0), st.ink)!
    const L = addLandingLip(l, st)
    const k = L.length - l.length
    expect(k).toBeGreaterThan(1)
    expect(L.slice(k)).toEqual(l)
    expect(L[0].x).toBeLessThan(st.spawn.x - 20) // 말랑이 뒤쪽(진행 방향 반대)
    expect(L[0].y).toBeLessThan(L[k - 1].y) // 뒤끝을 세운 턱
  })
})

describe('#317 서버 재생 일관성 — 턱이 붙은 선을 그대로 저장·제출한다', () => {
  it('하루 제출(verifyDay): 1~6단계에 말풍선대로 그은 선(턱 포함)을 내면 거절 없이 받고 결과·별·점수가 클라 계산과 같다', () => {
    for (const dx of [0, 5, 10, 20]) {
      const stages = SLIME_STAGES.map((st) => {
        const L = playerLine(straightRaw(st, dx), st)!
        return { L, st }
      })
      // 시도 1번씩: 1단계는 도착, 나머지는 실패해도 3번 채우면 다음이 열린다 → 실패 단계는 같은 선 3번
      const body = stages.map(({ L, st }) => {
        const n = simulate(st, [L]).outcome === 'nest' ? 1 : 3
        return Array.from({ length: n }, () => ({ lines: [encodeLine(L)] }))
      })
      const r = verifyDay('2026-12-02', body)
      expect(r.ok).toBe(true)
      if (!r.ok) continue
      stages.forEach(({ L, st }, i) => {
        const c = simulate(st, [L]) // 클라(SlimeProto)가 놓는 순간 계산하는 값과 같은 식
        expect(r.stages[i][0]).toMatchObject({ outcome: c.outcome, stars: c.acorns, score: attemptScore(c.outcome, c.acorns, polyLength(L), st.ink, false) })
      })
      expect(r.stages[0][0].outcome).toBe('nest')
    }
  })
})

describe('#317 관용이 퍼즐을 쉽게 만들지 않는다 — 무작위 선 성공률(합격선 해 밀도와 같은 표본)', () => {
  /**
   * gate.randomDensity와 같은 표본(웨이포인트 3~5개 균일 6,000개, 시드 20261118+3)에 턱만 더한 비교.
   * 상한: 입문(tier1)은 +1%p(1단계 직선을 살리는 것이 목적), tier2는 +0.3%p. 그리고 턱을 붙인 뒤에도 합격선 v4 해 밀도 한도(tier1 ≤8%·tier2 ≤3%) 안.
   */
  // 단계별로 나눠 돈다(표본·상한은 그대로). 한 it에 6단계 × 6,000선 × 2회 재생을 몰면 CI 러너에서 15초 기본 한도를 넘었다(12-02 PR #373·deploy 644877f).
  // 턱이 안 붙은 선(L === l, 98%+)은 같은 선이라 결과가 같다 — simulate는 결정적이므로 두 번째 재생을 건너뛴다(결과 동일, 시간 약 절반).
  it.each(SLIME_STAGES.map((st) => st.id))(
    '%s: 턱 전후 무작위 선 도착률 증가 ≤ tier1 1%%p·tier2 0.3%%p, 합격선 해 밀도 한도 안, 턱이 붙는 선은 5% 미만',
    (id) => {
      const st = SLIME_STAGES.find((s) => s.id === id)!
      const N = 6000
      const rng = mulberry32(20261118 + 3)
      let before = 0
      let after = 0
      let lipped = 0
      for (let i = 0; i < N; i++) {
        const k = 3 + Math.floor(rng() * 3)
        const wp: Pt[] = Array.from({ length: k }, () => ({ x: 8 + rng() * (BOARD_W - 16), y: 40 + rng() * (BOARD_H - 60) }))
        const l = processStroke(waypointsToRaw(wp), st.ink)
        if (!l || lineHitsSpawnBan(l, st.spawn)) continue
        const L = addLandingLip(l, st)
        const hitBefore = simulate(st, [l]).outcome === 'nest'
        if (hitBefore) before++
        if (L !== l) {
          lipped++
          if (simulate(st, [L]).outcome === 'nest') after++
        } else if (hitBefore) after++
      }
      console.info(`${id} ${((100 * before) / N).toFixed(2)}% → ${((100 * after) / N).toFixed(2)}% (턱 ${((100 * lipped) / N).toFixed(1)}%)`)
      expect((after - before) / N, id).toBeLessThanOrEqual(st.tier === 1 ? 0.01 : 0.003)
      expect(after / N, id).toBeLessThanOrEqual(st.tier === 1 ? 0.08 : 0.03)
      expect(lipped / N, id).toBeLessThan(0.05)
    },
    60_000,
  )
})
