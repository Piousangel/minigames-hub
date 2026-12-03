import { describe, expect, it } from 'vitest'
import { survival } from './bots'
import { checksFor, gateStage } from './gate'
import { bouncyAsNormal, deltaL, hintWorks, humanBotRate, iou, pathRaster, physics9, randomRate, solverSolutions, spawnToNest, withoutTerrain } from './measure'
import { C4_HINT, C4_STEP_INDICES, C4_STEPS } from './stage4Candidate'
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
  it('현 판 1~6 + 4·5단계 후보: 무작위 선·단조 감소·사람형 봇·물리 9조합·대조·IoU·색·합격선 v4', () => {
    const rows: string[] = ['| 칸 | 판 | 무작위 선 N=6000 (95% 상한) | 힌트 점 수 | σ0 | 사람형 σ12·200 |', '|---|---|---|---|---|---|']
    const cur = SLIME_STAGES.map((st, i) => {
      const r = randomRate(st)
      const h = STAGE_HINTS[st.id]
      rows.push(`| ${i + 1} | ${st.id} | ${pct(r.p)} (${pct(r.upper)}) | ${h.length} | ${hintWorks(st, h) ? '성공' : '실패'} | ${pct(humanBotRate(st, h, undefined, undefined, undefined, true))}${h.length === 4 ? '' : ' (참고: 4점 아님)'} |`)
      return r
    })
    const c4 = randomRate(C4_STEPS)
    rows.push(`| 4(후보) | ${C4_STEPS.id} | ${pct(c4.p)} (${pct(c4.upper)}) | 4 | ${hintWorks(C4_STEPS, C4_HINT) ? '성공' : '실패'} | ${pct(humanBotRate(C4_STEPS, C4_HINT))} |`)
    const c5 = randomRate(C5_ISLE)
    const h5 = humanBotRate(C5_ISLE, C5_HINT)
    rows.push(`| 5(후보) | ${C5_ISLE.id} | ${pct(c5.p)} (${pct(c5.upper)}) | 4 | ${hintWorks(C5_ISLE, C5_HINT) ? '성공' : '실패'} | ${pct(h5)} |`)
    // 단조 감소(1→5, 교체 판 기준): 새 판 95% 상한 ≤ 바로 앞 단계 점추정
    const chain: [string, { p: number; upper: number }][] = [['1 g-slide', cur[0]], ['2 c-meadow', cur[1]], ['3 g-wall', cur[2]], ['4 s-steps(후보)', c4], ['5 b-isle(후보)', c5]]
    const mono = chain.slice(1).map(([n, r], i) => `${n} 상한 ${pct(r.upper)} ≤ ${chain[i][0]} 점추정 ${pct(chain[i][1].p)} → ${r.upper <= chain[i][1].p ? 'PASS' : 'FAIL'}`)
    const sixth = `6 j-hollow(교체 아님) 상한 ${pct(cur[5].upper)} ≤ tier2 3% → ${cur[5].upper <= 0.03 ? 'PASS' : 'FAIL'}`

    const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
    const flat = solverSolutions(bouncyAsNormal(C5_ISLE), seeds)
    const drop = solverSolutions(withoutTerrain(C5_ISLE, [C5_BOUNCY_INDEX]), seeds)
    const orig = solverSolutions(C5_ISLE, seeds)
    const stepsDrop = solverSolutions(withoutTerrain(C4_STEPS, C4_STEP_INDICES), seeds)
    const stepsOrig = solverSolutions(C4_STEPS, seeds)

    const paths: [string, Stage, Pt[]][] = [
      ['3 g-wall', SLIME_STAGES[2], STAGE_HINTS['g-wall']],
      ['4 s-wall-b(현)', SLIME_STAGES[3], STAGE_HINTS['s-wall-b']],
      ['4 s-steps(후보)', C4_STEPS, C4_HINT],
      ['5 s-bounce(현)', SLIME_STAGES[4], STAGE_HINTS['s-bounce']],
      ['5 b-isle(후보)', C5_ISLE, C5_HINT],
      ['6 j-hollow', SLIME_STAGES[5], STAGE_HINTS['j-hollow']],
    ]
    const rasters = paths.map(([, st, h]) => pathRaster(st, h))
    const iouRows = ['| IoU | ' + paths.map(([n]) => n).join(' | ') + ' |', '|---|' + paths.map(() => '---').join('|') + '|']
    paths.forEach(([n], i) => iouRows.push(`| ${n} | ${rasters.map((r) => iou(rasters[i], r).toFixed(2)).join(' | ')} |`))

    // 물리 9조합(g × μ, 기존 slime-physics 방식의 계수): 힌트 σ0·사람형 σ12(정의 1)
    const physTable = (name: string, r: ReturnType<typeof physics9>) => {
      const out = [`#### ${name} — σ0 9조합 모두 ${r.sigma0All ? '성공' : '실패 있음'}, 사람형 ${pct(r.min)}~${pct(r.max)} (변동 ${((r.max - r.min) * 100).toFixed(1)}%p)`, '| g \\ μ | 0.04 | 0.08 | 0.12 |', '|---|---|---|---|']
      for (let gi = 0; gi < 3; gi++) out.push(`| ${[700, 900, 1100][gi]} | ${r.rates.slice(gi * 3, gi * 3 + 3).map(pct).join(' | ')} |`)
      return out
    }
    const physRows = [...physTable('4 s-steps(후보)', physics9(C4_STEPS, C4_HINT)), '', ...physTable('5 b-isle(후보)', physics9(C5_ISLE, C5_HINT))]
    // 옛 측정(참고, D-1203-15가 쓰지 않기로 한 것): survival() = 힌트 선 전체 상관 잡음 σ12
    const surv = (st: Stage, h: Pt[]) => survival(st, { waypoints: h, line: [], res: { outcome: 'nest', acorns: 0, acornMask: 0, steps: 0, minNest: 0 }, inkUsed: 0 }, 12, 200, 20261118 + 7)
    const survRow = `- survival(σ12, 힌트 선 전체 흔들기 — 참고): 후보 s-steps ${pct(surv(C4_STEPS, C4_HINT))} · 후보 b-isle ${pct(surv(C5_ISLE, C5_HINT))} · 현 s-bounce ${pct(surv(SLIME_STAGES[4], STAGE_HINTS['s-bounce']))} · j-hollow ${pct(surv(SLIME_STAGES[5], STAGE_HINTS['j-hollow']))}`

    const g = gateStage(C5_ISLE, { runs: 200 })
    const g4 = gateStage(C4_STEPS, { runs: 200 })
    const gateRows = checksFor(g).map((c) => `- ${c.pass ? 'PASS' : 'FAIL'} ${c.item} → ${c.value}`)

    console.info(
      [
        '### 무작위 선·사람형 봇',
        ...rows,
        '',
        '### 무작위 선 단조 감소(1→5, 교체 판 기준)',
        ...mono.map((m) => `- ${m}`),
        `- ${sixth}`,
        '',
        `### 대조(솔버 시드 ${seeds.length}개 × pop 600, 도착 해 수): 5 b-isle 원판 ${orig} · 튕김판→일반 지형 ${flat} · 튕김판 제거 ${drop} / 4 s-steps 원판 ${stepsOrig} · 돌계단 제거 ${stepsDrop} · 잉크 ${C4_STEPS.ink} = 직선 거리의 ${((100 * C4_STEPS.ink) / spawnToNest(C4_STEPS)).toFixed(0)}%`,
        '',
        '### 실루엣 IoU(정답 경로 래스터 4px·반지름 8)',
        ...iouRows,
        '',
        `### 색: ΔL*(튕김 ${STAGE_COLORS.bounce} vs 초록 ${STAGE_COLORS.grass}) = ${deltaL(STAGE_COLORS.bounce, STAGE_COLORS.grass).toFixed(1)}, 돌계단 몸통 ${STAGE_COLORS.stepBody} vs 초록 = ${deltaL(STAGE_COLORS.stepBody, STAGE_COLORS.grass).toFixed(1)}, 윗면 ${STAGE_COLORS.stepTop} vs 몸통 = ${deltaL(STAGE_COLORS.stepTop, STAGE_COLORS.stepBody).toFixed(1)}`,
        '',
        '### 물리 9조합 — 후보 힌트 σ0·사람형 σ12',
        ...physRows,
        '',
        survRow,
        '',
        `### 합격선 v4(gateStage runs 200, 참고 — 솔버 해에서 고른 기존 봇) — 해 ${g.solutions}, 강건 ${g.robust}, 밀도 ${pct(g.density)}`,
        ...gateRows,
        '',
        `### 합격선 v4(참고) 4 s-steps — 해 ${g4.solutions}, 강건 ${g4.robust}, 밀도 ${pct(g4.density)}`,
        ...checksFor(g4).map((c) => `- ${c.pass ? 'PASS' : 'FAIL'} ${c.item} → ${c.value}`),
      ].join('\n'),
    )
    expect(cur).toHaveLength(6)
    expect(flat + drop + stepsDrop).toBe(0)
  }, 900_000)
})
