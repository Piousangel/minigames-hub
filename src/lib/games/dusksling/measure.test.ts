import { describe, expect, it } from 'vitest'
import { PROTO_BOARDS } from './boards'
import { humanSummary, oneShotStats, randomBot } from './measure'

// go/no-go 판정표(#421 PR 본문)의 숫자. 판을 고치면 이 밴드가 먼저 깨진다.
// 합격선 출처: 명세 12장 ⑥(P* 탑 1 ≥ 0.85, 일일 판 ≥ 0.25, 무작위 3발 < 0.2, 저격 ≤ 0.3) + 카드 #421 퇴화 상한.
const rows = PROTO_BOARDS.map((b) => {
  const s = oneShotStats(b)
  const v2 = oneShotStats({ ...b, pots: [] })
  return { b, s, v2, rnd: randomBot(b, 1000, 1), h: humanSummary(b, 40, 7) }
})

describe('노을 새총 시제품 5판 측정', () => {
  it('판 1(튜토리얼) P* ≥ 0.85, 모든 판 P* ≥ 0.25, 판 번호가 오를수록 P*가 내려간다(난도 계단)', () => {
    expect(rows[0].s.pStar).toBeGreaterThanOrEqual(0.85)
    for (const r of rows) expect(r.s.pStar, r.b.id).toBeGreaterThanOrEqual(0.25)
    for (let i = 1; i < rows.length; i++) expect(rows[i].s.pStar, rows[i].b.id).toBeLessThanOrEqual(rows[i - 1].s.pStar + 0.01)
  })

  it('퇴화 상한: 무작위 3발 클리어 < 0.2, 해바라기 저격 비율 ≤ 0.3', () => {
    for (const r of rows) {
      expect(r.rnd, r.b.id).toBeLessThan(0.2)
      expect(r.s.snipeShare, r.b.id).toBeLessThanOrEqual(0.3)
    }
  })

  it('심을 자리가 판을 바꾼다: 판 1·2·4에서 "무너뜨리기만 하면 성공"(v2)보다 맞힌 샷 중 핀 비율이 낮다', () => {
    for (const r of [rows[0], rows[1], rows[3]]) expect(r.s.bloomPerHit, r.b.id).toBeLessThan(r.v2.bloomPerHit - 0.2)
  })

  it('재미 대리 지표: 사람형 봇 5번 안 클리어 ≥ 90%, 판당 추정 시간 10~60초', () => {
    for (const r of rows) {
      expect(r.h.clearWithin5, r.b.id).toBeGreaterThanOrEqual(0.9)
      expect(r.h.secondsPerBoard, r.b.id).toBeGreaterThanOrEqual(10)
      expect(r.h.secondsPerBoard, r.b.id).toBeLessThanOrEqual(60)
    }
    if (process.env.DUSK_REPORT) {
      const f = (n: number) => n.toFixed(3)
      for (const r of rows)
        console.info(
          `| ${r.b.name} | ${r.s.hits} | ${r.s.blooms} | ${r.s.wilts} | ${f(r.s.bloomPerHit)} (v2 ${f(r.v2.bloomPerHit)}) | ${f(r.s.pStar)} @${r.s.best?.a}°·${r.s.best?.p} | ${f(r.s.snipeShare)} | ${f(r.rnd)} | ${f(r.h.clearRate)} | ${f(r.h.clearWithin5)} | ${r.h.meanAttempts.toFixed(2)} | ${Math.round(r.h.secondsPerBoard)} | ${f(r.h.nearMissShare)} |`,
        )
    }
  })
})
