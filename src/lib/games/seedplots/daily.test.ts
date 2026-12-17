import { describe, expect, it, vi } from 'vitest'

// 카드 #712 PR-B 체크리스트 ③(#733 리뷰 '최악 날 생성 시간 → 미리 계산 표' 교훈). 이 판은 되뽑기가 없어(어느 시드든 PRNG 62번 —
// engine.test.ts) 표를 두지 않는다. 대신 공개 화면이 실제로 부르는 dailyPuzzle을 새 모듈에서 364일 차례로 불러 가장 느린 날을 잰다.
// 오답 검사: 생성기에 되뽑기 루프가 들어와 어떤 날이 30ms(#733 표 상한과 같은 값)를 넘으면 빨강 — 그때는 표(또는 생성기 수정)가 필요하다.
const DATES = Array.from({ length: 364 }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10))

describe('오늘의 판 생성 시간 — 표 없이 생성기', () => {
  it('새 모듈에서 364일(2026-12-26~) 첫 생성: 가장 느린 날 ≤ 30ms, 364일 합 ≤ 300ms', async () => {
    vi.resetModules()
    const { dailyPuzzle } = await import('./engine')
    const ms = DATES.map((d) => {
      const t = performance.now()
      dailyPuzzle(d)
      return performance.now() - t
    })
    const worst = Math.max(...ms)
    expect(worst, `가장 느린 날 ${DATES[ms.indexOf(worst)]} ${worst.toFixed(2)}ms`).toBeLessThanOrEqual(30)
    expect(ms.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(300)
  })
})
