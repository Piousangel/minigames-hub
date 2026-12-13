/**
 * measure:check 예산 경보(#513, D-1208-03). 실패가 아니라 경고만 — 잡 벽시계 >300초 또는 게임별 >30초.
 * 경보가 2회 연속 뜨거나 measure-check 잡이 build·e2e 잡보다 길어지면 샤딩 카드를 연다(D-1208-03 선택).
 * 잡 벽시계 = CI 첫 스텝이 적은 MEASURE_JOB_STARTED_AT(epoch ms)부터 지금까지. 없으면(로컬) 스크립트 합계로 대신한다.
 * 로컬 확인용으로 MEASURE_BUDGET_JOB_S·MEASURE_BUDGET_GAME_S가 기준을 덮는다(경보 표시만 바뀌고 판정·exit에는 영향 없음).
 */
import { appendFileSync } from 'node:fs'

export const BUDGET = Object.freeze({ jobSeconds: 300, gameSeconds: 30 })

/** 환경변수 → 예산(양수만 받는다, 아니면 기본값) */
export function budgetFromEnv(env = process.env) {
  const num = (v, d) => {
    const n = Number(v)
    return v != null && v !== '' && Number.isFinite(n) && n > 0 ? n : d
  }
  return { jobSeconds: num(env.MEASURE_BUDGET_JOB_S, BUDGET.jobSeconds), gameSeconds: num(env.MEASURE_BUDGET_GAME_S, BUDGET.gameSeconds) }
}

/**
 * timings: [{ slug, ms }], jobMs: 잡 벽시계(ms), jobSource: 'job'|'script'
 * → 경고 문구 배열(초과 없으면 [])
 */
export function budgetWarnings(timings, jobMs, budget = BUDGET, jobSource = 'job') {
  const out = []
  const what = jobSource === 'job' ? '잡 벽시계' : '스크립트 합계(잡 시작 시각 없음)'
  if (jobMs > budget.jobSeconds * 1000) out.push(`measure-check ${what} ${(jobMs / 1000).toFixed(1)}초 > 예산 ${budget.jobSeconds}초`)
  for (const t of timings)
    if (t.ms > budget.gameSeconds * 1000) out.push(`${t.slug} ${(t.ms / 1000).toFixed(1)}초 > 게임별 예산 ${budget.gameSeconds}초`)
  return out
}

/** job summary 마크다운(경고가 없어도 한 줄 요약은 남긴다) */
export function budgetSummary(timings, jobMs, budget, warnings, jobSource = 'job') {
  const top = [...timings].sort((a, b) => b.ms - a.ms).slice(0, 3)
  const lines = ['### measure:check 예산 (D-1208-03)', '']
  lines.push(
    `- ${jobSource === 'job' ? '잡 벽시계' : '스크립트 합계'} ${(jobMs / 1000).toFixed(1)}초 / 예산 ${budget.jobSeconds}초 · 가장 느린 게임 ${top.map((t) => `${t.slug} ${(t.ms / 1000).toFixed(1)}초`).join(' · ') || '-'} / 예산 ${budget.gameSeconds}초`,
  )
  if (warnings.length) {
    lines.push('', `> [!WARNING]`, `> 예산 경보 ${warnings.length}건 — 실패 아님. 2회 연속이면 샤딩 카드(D-1208-03).`)
    for (const w of warnings) lines.push(`> - ${w}`)
  } else lines.push('- 경보 없음')
  return lines.join('\n') + '\n'
}

/** 콘솔 경고 + GitHub 경고 주석 + job summary. 반환: 경고 배열 */
export function reportBudget(timings, scriptMs, env = process.env, log = console) {
  const started = Number(env.MEASURE_JOB_STARTED_AT)
  const hasJob = Number.isFinite(started) && started > 0
  const jobMs = hasJob ? Date.now() - started : scriptMs
  const jobSource = hasJob ? 'job' : 'script'
  const budget = budgetFromEnv(env)
  const warnings = budgetWarnings(timings, jobMs, budget, jobSource)
  for (const w of warnings) {
    log.log(`예산 경보(실패 아님): ${w}`)
    if (env.GITHUB_ACTIONS) log.log(`::warning title=measure:check 예산 (D-1208-03)::${w}`)
  }
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, budgetSummary(timings, jobMs, budget, warnings, jobSource))
  return warnings
}
