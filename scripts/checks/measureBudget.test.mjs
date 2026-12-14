// measure:check 예산 경보(#513, D-1208-03): 잡 >300초 또는 게임별 >30초면 경고(실패 아님). 기준값 하드코딩 대조 + 오답 검사.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUDGET, budgetFromEnv, budgetSummary, budgetWarnings, reportBudget } from './measure-budget.mjs'

const quiet = { log: () => {} }

describe('measure:check 예산 경보(D-1208-03)', () => {
  it('기준값 = 잡 300초 · 게임 30초(D-1208-03)', () => {
    expect({ ...BUDGET }).toStrictEqual({ jobSeconds: 300, gameSeconds: 30 })
    expect(Object.isFrozen(BUDGET)).toBe(true)
    expect(budgetFromEnv({})).toEqual({ jobSeconds: 300, gameSeconds: 30 })
  })

  it('지금 값(합계 142초·chess 21.5초)은 경보 없음, 경계(300초·30초 정확히)도 없음', () => {
    expect(budgetWarnings([{ slug: 'chess', ms: 21_500 }, { slug: 'unblock', ms: 28_500 }], 142_000)).toEqual([])
    expect(budgetWarnings([{ slug: 'chess', ms: 30_000 }], 300_000)).toEqual([])
  })

  it('오답: 잡 301초·게임 30.1초는 각각 경보', () => {
    const w = budgetWarnings([{ slug: 'chess', ms: 30_100 }, { slug: 'snake', ms: 100 }], 301_000)
    expect(w).toHaveLength(2)
    expect(w[0]).toMatch(/잡 벽시계 301\.0초 > 예산 300초/)
    expect(w[1]).toMatch(/chess 30\.1초 > 게임별 예산 30초/)
  })

  it('환경변수로 낮춘 임계값(로컬 확인용) — 잘못된 값은 기본값', () => {
    expect(budgetFromEnv({ MEASURE_BUDGET_JOB_S: '1', MEASURE_BUDGET_GAME_S: '0.5' })).toEqual({ jobSeconds: 1, gameSeconds: 0.5 })
    expect(budgetFromEnv({ MEASURE_BUDGET_JOB_S: '-3', MEASURE_BUDGET_GAME_S: 'x' })).toEqual({ jobSeconds: 300, gameSeconds: 30 })
  })

  it('job summary에 경고 줄을 쓰고 ::warning 주석을 찍는다(실패·throw 없음)', () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'mb-')), 'summary.md')
    const logs = []
    const w = reportBudget(
      [{ slug: 'chess', ms: 2_000 }],
      2_500,
      { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: file, MEASURE_JOB_STARTED_AT: String(Date.now() - 5_000), MEASURE_BUDGET_JOB_S: '1', MEASURE_BUDGET_GAME_S: '1' },
      { log: (s) => logs.push(s) },
    )
    expect(w).toHaveLength(2)
    expect(w[0]).toMatch(/잡 벽시계/)
    expect(logs.some((l) => l.startsWith('::warning title=measure:check 예산'))).toBe(true)
    const md = readFileSync(file, 'utf8')
    expect(md).toContain('[!WARNING]')
    expect(md).toMatch(/chess 2\.0초 > 게임별 예산 1초/)
  })

  it('잡 시작 시각이 없으면(로컬) 스크립트 합계로 판정하고, summary 파일이 없으면 쓰지 않는다', () => {
    expect(reportBudget([{ slug: 'a', ms: 10 }], 400_000, {}, quiet)[0]).toMatch(/스크립트 합계\(잡 시작 시각 없음\) 400\.0초/)
    expect(reportBudget([{ slug: 'a', ms: 10 }], 1_000, {}, quiet)).toEqual([])
    expect(budgetSummary([], 1_000, BUDGET, [])).toContain('경보 없음')
  })
})

// D-1212-01·#645: measure-check는 PR CI(ci.yml)에서 빠지고 야간 measure-nightly.yml로 옮겼다(잡 내용 그대로 — 예산 경보 시작 시각 포함).
describe('measure-check 잡 위치(#645)', () => {
  it('ci.yml에 measure:check 0 · measure-nightly.yml은 schedule + 시작 시각 + pnpm measure:check', async () => {
    const { readFileSync } = await import('node:fs')
    const wf = (f) => readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), 'utf8')
    expect(wf('ci.yml')).not.toMatch(/run: pnpm measure:check/)
    const nightly = wf('measure-nightly.yml')
    expect(nightly).toMatch(/^on:\n {2}schedule:\n {4}- cron: /m)
    expect(nightly).not.toMatch(/pull_request/)
    expect(nightly).toMatch(/MEASURE_JOB_STARTED_AT=/)
    expect(nightly).toMatch(/^\s+- run: pnpm measure:check$/m)
  })
})
