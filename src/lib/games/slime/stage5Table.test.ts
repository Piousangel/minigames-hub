import { describe, expect, it } from 'vitest'
import { survival } from './bots'
import { checksFor, gateStage } from './gate'
import { bouncyAsNormal, deltaL, hintWorks, humanBotRate, iou, pathRaster, randomRate, solverSolutions, withoutTerrain } from './measure'
import { C5_BOUNCY_INDEX, C5_HINT, C5_ISLE, STAGE_COLORS } from './stage5Candidate'
import { SLIME_STAGES, STAGE_HINTS } from './stages'
import type { Pt, Stage } from './types'

/**
 * 12-06 판정용 수치 표(#381). 무거워서 평소에는 건너뛴다:
 *   SLIME_TABLE=1 pnpm exec vitest run src/lib/games/slime/stage5Table.test.ts
 * 출력은 마크다운 표(console.info). 관문 판정은 stage5Candidate.test.ts가 CI에서 지킨다 — 여기는 표와 시드 8개 대조만 더한다.
 */
const pct = (v: number) => `${(v * 100).toFixed(2)}%`

describe.skipIf(!process.env.SLIME_TABLE)('#381 12-06 판정 표', () => {
  it('현 판 1~6 + 5단계 후보: 무작위 선·사람형 봇·대조·IoU·색·합격선 v4', () => {
    const rows: string[] = ['| 칸 | 판 | 무작위 선 N=6000 (95% 상한) | 힌트 점 수 | σ0 | 사람형 σ12·200 |', '|---|---|---|---|---|---|']
    const cur = SLIME_STAGES.map((st, i) => {
      const r = randomRate(st)
      const h = STAGE_HINTS[st.id]
      rows.push(`| ${i + 1} | ${st.id} | ${pct(r.p)} (${pct(r.upper)}) | ${h.length} | ${hintWorks(st, h) ? '성공' : '실패'} | ${pct(humanBotRate(st, h, undefined, undefined, undefined, true))}${h.length === 4 ? '' : ' (참고: 4점 아님)'} |`)
      return r
    })
    const c5 = randomRate(C5_ISLE)
    const h5 = humanBotRate(C5_ISLE, C5_HINT)
    rows.push(`| 5(후보) | ${C5_ISLE.id} | ${pct(c5.p)} (${pct(c5.upper)}) | 4 | ${hintWorks(C5_ISLE, C5_HINT) ? '성공' : '실패'} | ${pct(h5)} |`)

    const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
    const flat = solverSolutions(bouncyAsNormal(C5_ISLE), seeds)
    const drop = solverSolutions(withoutTerrain(C5_ISLE, [C5_BOUNCY_INDEX]), seeds)
    const orig = solverSolutions(C5_ISLE, seeds)

    const paths: [string, Stage, Pt[]][] = [
      ['3 g-wall', SLIME_STAGES[2], STAGE_HINTS['g-wall']],
      ['4 s-wall-b(현)', SLIME_STAGES[3], STAGE_HINTS['s-wall-b']],
      ['5 s-bounce(현)', SLIME_STAGES[4], STAGE_HINTS['s-bounce']],
      ['5 b-isle(후보)', C5_ISLE, C5_HINT],
      ['6 j-hollow', SLIME_STAGES[5], STAGE_HINTS['j-hollow']],
    ]
    const rasters = paths.map(([, st, h]) => pathRaster(st, h))
    const iouRows = ['| IoU | ' + paths.map(([n]) => n).join(' | ') + ' |', '|---|' + paths.map(() => '---').join('|') + '|']
    paths.forEach(([n], i) => iouRows.push(`| ${n} | ${rasters.map((r) => iou(rasters[i], r).toFixed(2)).join(' | ')} |`))

    // 물리 9조합(g × μ, 기존 slime-physics 방식의 계수): 힌트 σ0·사람형 σ12(정의 1)
    const physRows = ['| g \\ μ | 0.04 | 0.08 | 0.12 |', '|---|---|---|---|']
    let physMin = 1
    let physMax = 0
    for (const gg of [700, 900, 1100]) {
      const cells = [0.04, 0.08, 0.12].map((mu) => {
        const phys = { g: gg, e: 0.1, mu }
        const v = humanBotRate(C5_ISLE, C5_HINT, undefined, undefined, undefined, false, phys)
        physMin = Math.min(physMin, v)
        physMax = Math.max(physMax, v)
        return `${hintWorks(C5_ISLE, C5_HINT, phys) ? 'σ0 ✓' : 'σ0 ✕'} ${pct(v)}`
      })
      physRows.push(`| ${gg} | ${cells.join(' | ')} |`)
    }
    // 옛 측정(참고, D-1203-15가 쓰지 않기로 한 것): survival() = 힌트 선 전체 상관 잡음 σ12
    const surv = (st: Stage, h: Pt[]) => survival(st, { waypoints: h, line: [], res: { outcome: 'nest', acorns: 0, acornMask: 0, steps: 0, minNest: 0 }, inkUsed: 0 }, 12, 200, 20261118 + 7)
    const survRow = `- survival(σ12, 힌트 선 전체 흔들기 — 참고): 후보 b-isle ${pct(surv(C5_ISLE, C5_HINT))} · 현 s-bounce ${pct(surv(SLIME_STAGES[4], STAGE_HINTS['s-bounce']))} · j-hollow ${pct(surv(SLIME_STAGES[5], STAGE_HINTS['j-hollow']))}`

    const g = gateStage(C5_ISLE, { runs: 200 })
    const gateRows = checksFor(g).map((c) => `- ${c.pass ? 'PASS' : 'FAIL'} ${c.item} → ${c.value}`)

    console.info(
      [
        '### 무작위 선·사람형 봇',
        ...rows,
        '',
        `### 대조(솔버 시드 ${seeds.length}개 × pop 600, 도착 해 수): 원판 ${orig} · 튕김판→일반 지형 ${flat} · 튕김판 제거 ${drop}`,
        '',
        '### 실루엣 IoU(정답 경로 래스터 4px·반지름 8)',
        ...iouRows,
        '',
        `### 색: ΔL*(튕김 ${STAGE_COLORS.bounce} vs 초록 ${STAGE_COLORS.grass}) = ${deltaL(STAGE_COLORS.bounce, STAGE_COLORS.grass).toFixed(1)}, 돌계단 몸통 ${STAGE_COLORS.stepBody} vs 초록 = ${deltaL(STAGE_COLORS.stepBody, STAGE_COLORS.grass).toFixed(1)}, 윗면 ${STAGE_COLORS.stepTop} vs 몸통 = ${deltaL(STAGE_COLORS.stepTop, STAGE_COLORS.stepBody).toFixed(1)}`,
        '',
        `### 물리 9조합 — 후보 힌트 σ0·사람형 σ12 (변동 ${((physMax - physMin) * 100).toFixed(1)}%p)`,
        ...physRows,
        '',
        survRow,
        '',
        `### 합격선 v4(gateStage runs 200, 참고 — 솔버 해에서 고른 기존 봇) — 해 ${g.solutions}, 강건 ${g.robust}, 밀도 ${pct(g.density)}`,
        ...gateRows,
      ].join('\n'),
    )
    expect(cur).toHaveLength(6)
    expect(flat + drop).toBe(0)
  }, 900_000)
})
