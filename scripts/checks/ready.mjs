#!/usr/bin/env node
/**
 * check:ready — AdSense 재심사 '준비 완료' 집계(#513, D-1208-02 R1~R8). 읽기 전용: 파일·git·gh를 읽기만 하고 아무것도 바꾸지 않는다.
 * 모든 줄이 READY일 때만 'READY'. 계획 루틴이 이 표를 #488·docs/adsense/2026-12-06-rejection.md 진행표에 옮긴다.
 * 전부 READY인 날 운영 리드가 오너에게 결정 요청만 올린다(버튼·광고 설정은 오너 몫).
 *
 * 판정 출처(입력 칸):
 *   자동   — R1 check:thin(out/)·ci.yml 게이트·LIMITS 대조 테스트·main 머지 PR의 CI 연속 초록(gh) · R2 check:live 연속일(gh run list, live.mjs liveStreak — schedule만·KST 날짜) · R3 out/guides
 *            · R7 공용 틀 파일 마지막 커밋(git log) · R8의 `adsenseEnabled`(siteConfig.ts)
 *   문서   — R4 docs/team/quality/consistency-116.md(자동 모순 수 + 사람 '판정' 칸) · R5 rejection 진행표 + DECISIONS.md D-1208-04
 *   MANUAL — R6·R8의 오너 입력. docs/adsense/owner-inputs.md에서 읽는다. 비었으면 그 줄은 NOT(MANUAL 입력 없음).
 *
 * 실행: pnpm build && pnpm check:ready [--json] [--strict] [--today=YYYY-MM-DD] [--no-gh] [--no-test]
 *   --strict: NOT READY면 exit 1(기본은 보고, exit 0). --no-gh: gh 조회 생략(R1 CI 연속 = NOT). --no-test: LIMITS 대조 vitest 생략(R1 = NOT).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GATE_IDS, analyze, ciThinGates, loadGamePages, top20Slugs } from './thin.mjs'
import { streakFromGh } from './live.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const REPO = 'Piousangel/minigames-hub'

/** D-1208-02 기준(완화 금지) */
export const READY_RULES = Object.freeze({
  ciGreenStreak: 3, // R1 모두 게이트가 된 뒤 main CI 3연속 초록
  liveDays: 7, // R2 check:live KST 7일 연속
  guidesMin: 30, // R3 /guides ≥30
  guidesBaseline: 24, // R3 12-06 기존 편수(재현 명령 요구는 그 뒤 새 글, #494 수락 기준)
  sampleMin: 20, // R4 사람 표본 20쪽
  indexRateMin: 80, // R6 색인 ≥80%
  crawledNotIndexedMax: 10, // R6 '크롤링됨-색인 안 됨' ≤10
  indexAfterR1Days: 10, // R6 측정일 ≥ R1 첫 충족일 + 10일
  urlInspections: 5, // R6 보강한 하위 쪽 5쪽 URL 검사
  freezeDays: 7, // R7 신청 직전 7일 공용 틀 커밋 0
  sandlabPlusWeeks: 2, // R8 샌드랩 신청 주 + 2주
})

/** R7 게임 페이지 공용 틀(GamePageLayout — 소개·측정 블록 렌더 포함, RelatedGames + 순환 함수) */
export const FRAME_PATHS = ['src/components/GamePageLayout.tsx', 'src/components/RelatedGames.tsx', 'src/lib/games/relatedGames.ts']

const DAY = 86_400_000
const ymd = (d) => new Date(d).toISOString().slice(0, 10)
/** KST 날짜(YYYY-MM-DD) */
export const kstDate = (ms = Date.now()) => ymd(ms + 9 * 3_600_000)
const addDays = (s, n) => ymd(Date.parse(`${s}T00:00:00Z`) + n * DAY)
const daysBetween = (a, b) => Math.floor((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY)
/** 월요일 시작 주의 첫날 */
export function weekStart(s) {
  const t = Date.parse(`${s}T00:00:00Z`)
  const dow = (new Date(t).getUTCDay() + 6) % 7
  return ymd(t - dow * DAY)
}
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
const yes = (s) => /^(예|yes|y|true|o|켜짐|활성)$/i.test(String(s ?? '').trim())
const no = (s) => /^(아니오|아니요|no|n|false|x)$/i.test(String(s ?? '').trim())

/** owner-inputs.md → { fields: {키: 값}, inspections: [{ slug, merged, crawled }] } — 빈 값은 '' */
export function parseOwnerInputs(md) {
  const fields = {}
  const inspections = []
  for (const line of md.split('\n')) {
    const f = line.match(/^\s*-\s*([^:：]+?)\s*[:：]\s*(.*)$/)
    if (f) fields[f[1].trim()] = f[2].replace(/<!--[\s\S]*?-->/g, '').trim()
    const r = line.match(/^\|\s*([a-z0-9][a-z0-9-]*)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|\s*$/)
    if (r && r[1] !== 'slug') inspections.push({ slug: r[1], merged: r[2], crawled: r[3] })
  }
  return { fields, inspections }
}

/** consistency-116.md → { rows, contradictions, judged, judgedBad } */
export function parseConsistency(md) {
  const sum = md.match(/모순 게임 (\d+)쪽/)
  const rows = md.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l))
  const judged = rows.map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((c) => c.length >= 6 && c[5] !== '')
  const bad = judged.filter((c) => /모순\s*(있|[1-9])|불일치|✗|FAIL/i.test(c[5]))
  return { rows: rows.length, contradictions: sum ? Number(sum[1]) : null, judged: judged.length, judgedBad: bad.map((c) => c[1]) }
}

/** rejection 진행표 → ①~⑪ 줄 [{ id, status }] */
export function parseProgressTable(md) {
  const ids = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪']
  return ids.map((id) => {
    const line = md.split('\n').find((l) => l.startsWith(`| ${id} |`))
    const cells = line ? line.split('|').slice(1, -1).map((c) => c.trim()) : null
    return { id, present: !!cells, current: cells?.[2] ?? '', status: cells?.[5] ?? '' }
  })
}

/**
 * main에 머지된 PR(최신 먼저)의 CI 결론 → 게이트 전환 시각 이후 최신부터 연속 초록 수와 그 연속의 첫 충족 시각.
 * prs: [{ number, mergedAt, ci }] (ci = 'success'|'failure'|…|null)
 */
export function greenStreak(prs, since) {
  const after = prs.filter((p) => since && Date.parse(p.mergedAt) >= Date.parse(since)).sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt))
  let n = 0
  for (const p of after) {
    if (p.ci !== 'success') break
    n++
  }
  const streak = after.slice(0, n).reverse() // 오래된 것부터
  return { streak: n, considered: after.length, firstReadyAt: n >= READY_RULES.ciGreenStreak ? streak[READY_RULES.ciGreenStreak - 1].mergedAt : null, prs: after.slice(0, Math.max(n, 1)).map((p) => `#${p.number}:${p.ci ?? '?'}`) }
}

const row = (id, name, ok, input, evidence) => ({ id, name, verdict: ok ? 'READY' : 'NOT', input, evidence })

/** facts(수집 결과) → R1~R8 줄. 순수 함수(테스트 대상) */
export function judge(f, today) {
  const R = READY_RULES
  const rows = []

  // R1
  {
    const gatedAll = f.ciGates && GATE_IDS.every((g) => f.ciGates.includes(g))
    const thinOk = f.thin && f.thin.failures === 0 && f.thin.unmet.length === 0
    const s = f.ciStreak
    const ok = gatedAll && thinOk && f.limitsTest === 'pass' && s && s.streak >= R.ciGreenStreak
    const ev = [
      `ci.yml 게이트 ${f.ciGates ? f.ciGates.join('') || '없음' : 'check:thin 줄 없음'}${gatedAll ? '' : ' (①②③④ 전부 필요)'}`,
      f.thin ? `check:thin ${f.thin.unmet.length ? `미달 ${f.thin.unmet.join(', ')}` : '①②③④ 충족'}${f.thin.failures ? ` · FAIL ${f.thin.failures}` : ''}` : `check:thin 못 돌림(${f.thinError ?? 'out/ 없음'})`,
      `LIMITS 대조 ${f.limitsTest}`,
      s ? `전부 게이트 ${f.gatedSince ? f.gatedSince.slice(0, 10) : '전'} 이후 머지 CI 연속 초록 ${s.streak}/${R.ciGreenStreak}${s.prs.length ? ` (${s.prs.join(' ')})` : ''}` : `CI 연속 ${f.ciStreakError ?? '조회 안 함'}`,
    ]
    rows.push(row('R1', 'check:thin ①②③④ 게이트 + main CI 3연속 초록 + LIMITS 대조', ok, '자동', ev.join(' · ')))
  }
  // R2
  {
    const ok = f.live?.streak >= R.liveDays
    const ev = !f.live
      ? 'check:live 없음(#491 미구현) — KST 연속일 0'
      : f.live.streak == null
        ? `check:live 있음, 연속일 못 셈(${f.live.note})`
        : `KST 연속 ${f.live.streak}/${R.liveDays}일${f.live.from ? `(${f.live.from}~${f.live.to})` : ''}${f.live.pendingToday ? ' · 오늘 run 전' : ''}${f.live.brokenAt ? ` · 끊긴 날 ${f.live.brokenAt}(${f.live.brokenReason})` : ''}`
    rows.push(row('R2', `check:live KST ${R.liveDays}일 연속(⑧)`, ok, '자동', ev))
  }
  // R3
  {
    const g = f.guides
    const need = g ? Math.max(0, g.total - R.guidesBaseline) : 0
    const ok = g && g.total >= R.guidesMin && g.withCommand >= need
    rows.push(row('R3', `/guides ≥${R.guidesMin} + 새 글 재현 명령(⑦)`, ok, '자동', g ? `${g.total}/${R.guidesMin}편 · 재현 명령 ${g.withCommand}편(필요 ≥${need} = ${R.guidesBaseline}편 뒤 새 글)` : 'out/guides 없음 — pnpm build'))
  }
  // R4
  {
    const c = f.consistency
    const pages = f.thin?.pages ?? null
    const ok = c && c.contradictions === 0 && pages != null && c.rows === pages && c.judged >= R.sampleMin && c.judgedBad.length === 0
    const ev = c
      ? `점검표 ${c.rows}${pages != null ? `/${pages}` : ''}쪽 · 자동 모순 ${c.contradictions ?? '?'} · 사람 판정 ${c.judged}/${R.sampleMin}쪽${c.judgedBad.length ? ` · 판정 모순 ${c.judgedBad.join(', ')}` : ''}${c.judged < R.sampleMin ? ' — 표본(무작위 15 + 하위 10 중 5)을 판정 칸에' : ''}`
      : '점검표 없음(docs/team/quality/consistency-116.md)'
    rows.push(row('R4', `모순 점검표 전 쪽 + 사람 표본 ${R.sampleMin}쪽 모순 0(⑤)`, ok, c && c.judged >= R.sampleMin ? '문서' : 'MANUAL', ev))
  }
  // R5
  {
    const p = f.progress
    const missing = p ? p.filter((x) => !x.present || !x.status).map((x) => x.id) : null
    const ten = p?.find((x) => x.id === '⑩')
    const ok = p && missing.length === 0 && /충족/.test(ten?.status ?? '') && f.trademarkDecision
    const ev = p
      ? `진행표 ${11 - missing.length}/11줄${missing.length ? `(빈 줄 ${missing.join('')})` : ''} · ⑩ '${ten?.status || '-'}' · 상표 6개 결정 ${f.trademarkDecision ? 'D-1208-04' : '없음'}`
      : 'docs/adsense/2026-12-06-rejection.md 없음'
    rows.push(row('R5', '⑩ 진행표 완결 + 상표 보류 6개 결정 기록', ok, '문서', ev))
  }
  // R6
  {
    const o = f.owner?.fields ?? {}
    const rate = parseFloat(o['색인율(%)'])
    const cni = parseInt(o['크롤링됨-색인 안 됨(개)'], 10)
    const measured = o['측정일']
    const r1 = f.ciStreak?.firstReadyAt?.slice(0, 10) ?? null
    const ins = (f.owner?.inspections ?? []).filter((x) => isDate(x.merged) && isDate(x.crawled))
    const insOk = ins.filter((x) => x.crawled >= x.merged)
    const missing = !f.owner ? ['owner-inputs.md 없음'] : [Number.isNaN(rate) && '색인율', Number.isNaN(cni) && '크롤링됨-색인 안 됨', !isDate(measured) && '측정일', ins.length < R.urlInspections && `URL 검사 ${ins.length}/${R.urlInspections}`].filter(Boolean)
    const ok = missing.length === 0 && rate >= R.indexRateMin && cni <= R.crawledNotIndexedMax && r1 && measured >= addDays(r1, R.indexAfterR1Days) && insOk.length >= R.urlInspections
    const ev = missing.length
      ? `오너 입력 없음: ${missing.join(', ')}`
      : `색인 ${rate}%/≥${R.indexRateMin} · 크롤링됨-색인 안 됨 ${cni}/≤${R.crawledNotIndexedMax} · 측정일 ${measured} ${r1 ? `(≥ R1 ${r1}+${R.indexAfterR1Days}일 = ${addDays(r1, R.indexAfterR1Days)})` : '(R1 미충족 — 기준일 없음)'} · URL 검사 크롤≥보강 ${insOk.length}/${R.urlInspections}`
    rows.push(row('R6', `색인 ≥${R.indexRateMin}% · 크롤링됨-색인 안 됨 ≤${R.crawledNotIndexedMax}(⑨)`, ok, 'MANUAL', ev))
  }
  // R7
  {
    const last = f.frameLastCommit
    const age = last ? daysBetween(last.slice(0, 10), today) : null
    const ok = last && age >= R.freezeDays
    rows.push(row('R7', `공용 틀 커밋 0 — 직전 ${R.freezeDays}일`, ok, '자동', last ? `마지막 ${last.slice(0, 10)}(${age}일 전, ${f.frameLastSubject ?? ''})` : 'git log 없음'))
  }
  // R8
  {
    const o = f.owner?.fields ?? {}
    const sand = o['샌드랩 신청일']
    const earliest = isDate(sand) ? addDays(weekStart(sand), R.sandlabPlusWeeks * 7) : null
    const weekOk = earliest && weekStart(today) >= earliest
    const btn = o['재심사 버튼 활성']
    const auto = o['자동 광고 꺼짐']
    const missing = !f.owner ? ['owner-inputs.md 없음'] : [!isDate(sand) && '샌드랩 신청일', !(yes(btn) || no(btn)) && '재심사 버튼 활성', !(yes(auto) || no(auto)) && '자동 광고 꺼짐'].filter(Boolean)
    const ok = missing.length === 0 && weekOk && yes(btn) && yes(auto) && f.adsenseEnabled === false
    const ev = [
      missing.length ? `오너 입력 없음: ${missing.join(', ')}` : `샌드랩 ${sand} → 가장 이른 주 ${earliest}(오늘 주 ${weekStart(today)}) · 버튼 ${btn} · 자동 광고 꺼짐 ${auto}`,
      `adsenseEnabled ${f.adsenseEnabled == null ? '못 읽음' : f.adsenseEnabled}(자동)`,
    ]
    rows.push(row('R8', `샌드랩 신청 주 +${R.sandlabPlusWeeks}주 · 버튼 활성 · 자동 광고 꺼짐 · adsenseEnabled false(⑪)`, ok, 'MANUAL', ev.join(' · ')))
  }
  return { rows, ready: rows.every((r) => r.verdict === 'READY') }
}

export function formatReady(res, today) {
  const lines = [`check:ready — AdSense 재심사 준비(D-1208-02 R1~R8) · ${today} KST`, '', '| R | 조건 | 판정 | 입력 | 근거 |', '|---|---|---|---|---|']
  for (const r of res.rows) lines.push(`| ${r.id} | ${r.name} | ${r.verdict} | ${r.input} | ${r.evidence.replace(/\|/g, '/')} |`)
  const notReady = res.rows.filter((r) => r.verdict !== 'READY').map((r) => r.id)
  lines.push('', res.ready ? 'READY — R1~R8 전부 충족. 운영 리드가 오너에게 결정 요청(SHIFT 8장). 버튼·광고 설정은 오너 몫.' : `NOT READY — ${res.rows.length - notReady.length}/${res.rows.length} 충족, 남은 줄 ${notReady.join(' ')}`)
  return lines.join('\n')
}

// ── 수집(IO) ──────────────────────────────────────────────
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts })
const readIf = (p) => (existsSync(path.join(ROOT, p)) ? readFileSync(path.join(ROOT, p), 'utf8') : null)

/** ci.yml 이력에서 check:thin이 ①②③④ 전부 게이트가 된 첫 커밋 시각(ISO). 아직이면 null */
function gatedSinceFromGit() {
  const log = sh('git', ['log', '--reverse', '--format=%H %cI', '--', '.github/workflows/ci.yml']).trim().split('\n').filter(Boolean)
  for (const l of log) {
    const [h, t] = l.split(' ')
    const g = ciThinGates(sh('git', ['show', `${h}:.github/workflows/ci.yml`]))
    if (g && GATE_IDS.every((x) => g.includes(x))) return new Date(t).toISOString() // gh mergedAt(UTC Z)와 문자열 비교하려고 UTC로
  }
  return null
}

function mergedPrCi(since) {
  const prs = JSON.parse(sh('gh', ['pr', 'list', '-R', REPO, '--state', 'merged', '--base', 'main', '--limit', '20', '--json', 'number,mergedAt,headRefOid']))
  return prs
    .filter((p) => Date.parse(p.mergedAt) >= Date.parse(since))
    .map((p) => {
      const runs = JSON.parse(sh('gh', ['run', 'list', '-R', REPO, '--workflow', 'ci.yml', '--commit', p.headRefOid, '--limit', '5', '--json', 'conclusion,status']))
      const done = runs.find((r) => r.status === 'completed')
      return { number: p.number, mergedAt: p.mergedAt, ci: done?.conclusion ?? null }
    })
}

function guidesFacts(outDir) {
  const dir = path.join(outDir, 'guides')
  if (!existsSync(dir)) return null
  const files = readdirSync(dir).filter((n) => n.endsWith('.html'))
  const cmd = /<code[^>]*>\s*(pnpm|npx|node)\s[^<]+<\/code>/
  return { total: files.length, withCommand: files.filter((n) => cmd.test(readFileSync(path.join(dir, n), 'utf8'))).length }
}

export function collectFacts({ outDir = path.join(ROOT, 'out'), gh = true, test = true } = {}) {
  const f = {}
  const ci = readIf('.github/workflows/ci.yml')
  f.ciGates = ci ? ciThinGates(ci) : null
  try {
    const raw = readIf('scripts/checks/thin-top20.json')
    const r = analyze(loadGamePages(outDir), { top20: raw ? top20Slugs(JSON.parse(raw)) : null })
    f.thin = { pages: r.rows.length, failures: r.failures.length, unmet: r.gates.filter((g) => !g.ok).map((g) => `${g.id} ${g.name} ${g.value}`) }
  } catch (e) {
    f.thinError = e.message
  }
  if (test) {
    try {
      sh('pnpm', ['exec', 'vitest', 'run', '--project', 'checks', 'scripts/checks/thinLimits.test.mjs'])
      f.limitsTest = 'pass'
    } catch {
      f.limitsTest = 'FAIL'
    }
  } else f.limitsTest = '생략(--no-test)'
  try {
    f.gatedSince = gatedSinceFromGit()
  } catch {
    f.gatedSince = null
  }
  if (!f.gatedSince) f.ciStreakError = '①②③④ 전부 게이트인 ci.yml 커밋이 아직 없음'
  else if (!gh) f.ciStreakError = '생략(--no-gh)'
  else {
    try {
      f.ciStreak = greenStreak(mergedPrCi(f.gatedSince), f.gatedSince)
    } catch (e) {
      f.ciStreakError = `gh 조회 실패(${String(e.message).split('\n')[0]})`
    }
  }
  if (!existsSync(path.join(ROOT, 'scripts/checks/live.mjs'))) f.live = null
  else if (!gh) f.live = { streak: null, note: '생략(--no-gh)' }
  else {
    try {
      f.live = streakFromGh(kstDate())
    } catch (e) {
      f.live = { streak: null, note: `gh 조회 실패 — check-live.yml run 없음?(${String(e.message).split('\n')[0].slice(0, 80)})` }
    }
  }
  f.guides = guidesFacts(outDir)
  const cons = readIf('docs/team/quality/consistency-116.md')
  f.consistency = cons ? parseConsistency(cons) : null
  const rej = readIf('docs/adsense/2026-12-06-rejection.md')
  f.progress = rej ? parseProgressTable(rej) : null
  f.trademarkDecision = /^## [0-9-]+ D-1208-04 /m.test(readIf('DECISIONS.md') ?? '')
  const owner = readIf('docs/adsense/owner-inputs.md')
  f.owner = owner ? parseOwnerInputs(owner) : null
  try {
    const [t, ...s] = sh('git', ['log', '-1', '--format=%cI %s', '--', ...FRAME_PATHS]).trim().split(' ')
    f.frameLastCommit = t || null
    f.frameLastSubject = s.join(' ').slice(0, 60)
  } catch {
    f.frameLastCommit = null
  }
  const site = readIf('src/lib/siteConfig.ts')
  const m = site?.match(/adsenseEnabled:\s*(true|false)/)
  f.adsenseEnabled = m ? m[1] === 'true' : null
  return f
}

function main() {
  const args = process.argv.slice(2)
  const t = args.find((a) => a.startsWith('--today='))
  const today = t ? t.slice(8) : kstDate()
  const outArg = args.find((a) => !a.startsWith('--'))
  const facts = collectFacts({ outDir: outArg ? path.resolve(outArg) : undefined, gh: !args.includes('--no-gh'), test: !args.includes('--no-test') })
  const res = judge(facts, today)
  if (args.includes('--json')) console.log(JSON.stringify({ today, ...res, facts }, null, 1))
  else console.log(formatReady(res, today))
  if (args.includes('--strict') && !res.ready) process.exit(1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
