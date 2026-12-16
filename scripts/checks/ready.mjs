#!/usr/bin/env node
/**
 * check:ready — AdSense 재신청 판정(D-1212-01 ③, #645) + 옛 '준비 완료' 집계(#513, D-1208-02 R1~R8). 읽기 전용: 파일·git·gh를 읽기만 하고 아무것도 바꾸지 않는다.
 * 재신청 판정 = G1~G3 + R8이 모두 READY일 때만 'READY'(REAPPLY_RULES):
 *   G1 GSC 색인 ≥ sitemap URL 50% · G2 GSC 노출 7일 연속 >0 — 오너 입력 docs/daily/seo/gsc.md에서 오늘(KST) 이전 맨 늦은 줄(#642, 7일 넘으면
 *     '오너 입력 없음(이번 주)'). 오늘 뒤 날짜 줄이 하나라도 있으면 G1·G2 '입력 오류' NOT(건너뛰지 않는다 — 연도 오타 줄이 실제 최신
 *     입력일 수 있어서, #652 리뷰 ②). 근거 칸에 그 줄 날짜를 적고, 오너가 날짜를 고치면 풀린다. 판정 줄이 칸 수·색인 > sitemap·
 *     노출 < 노출>0 일수 등 입력 오류여도 NOT.
 *   G3 사람 표본 20쪽 결함 0 — 카드 #644 검수 표를 사람이 확인한 값 + 확인일(docs/adsense/owner-inputs.md), 확인일 14일 안. 비었으면 '오너 입력 없음'.
 *   R8 — 폐기는 오너 승인 대기(D-1212-01 제안)라 승인 전까지 판정에 그대로 둔다(PENDING_ROWS, 표시 '오너 승인 대기').
 * R1~R7은 계산·출력 그대로 '참고' 표로 남는다. R1~R4·R7은 보고용(DISABLED_ROWS — 판정 칸 '비활성 — D-1212-01', 계산값은 근거 앞),
 *   R5·R6은 참고(재신청 판정 밖). 비활성 줄을 다시 판정에 넣는 변경은 오너 또는 결정 회의 승인 뒤(SHIFT 10장, D-1212-02).
 * 전부 READY인 날 운영 리드가 오너에게 결정 요청만 올린다(버튼·광고 설정은 오너 몫).
 *
 * 판정 출처(입력 칸):
 *   자동   — R1 check:thin(out/)·ci.yml 게이트·LIMITS 대조 테스트·main 머지 PR의 CI 연속 초록(gh, 게이트 전 run 제외) · R2 check:live 연속일
 *            (gh run list, live.mjs liveStreak — schedule만·KST 날짜) · R3 out/guides 새 글 각각: 독자 본문 셸 명령 0 + 재현 명령은
 *            측정 스크립트(scripts/measure/<slug>.mts) 머리 주석에(#644·#651 뒤 기준, D-1212-02)
 *            · R7 공용 틀(GamePageLayout이 import하는 src/components/** 전체·globals.css·relatedGames.ts) 마지막 커밋 + registry slug 추가·삭제
 *            · R8의 `adsenseEnabled`(siteConfig.ts)
 *   문서   — R4 consistency-116.md(자동 모순 수·쪽 수) + consistency-sample.md(독립 2인 판정 칸 — 형식·SHA 무효화·R/L 표식, D-1209-02)
 *            · R5 rejection 진행표(⑩ 상태가 '충족'으로 시작) + DECISIONS.md D-1208-04
 *   MANUAL — G1·G2는 docs/daily/seo/gsc.md, G3·R6·R8은 docs/adsense/owner-inputs.md의 오너 입력. 비었으면 그 줄은 NOT(오너 입력 없음).
 *   `--today` 형식(YYYY-MM-DD)이 틀리면 exit 2 — 날짜 계산이 NaN이 되어 기한 판정이 꺼지지 않게.
 *
 * 실행: pnpm build && pnpm check:ready [--json] [--strict] [--today=YYYY-MM-DD] [--no-gh] [--no-test]
 *   --strict: G1~G3·R8 중 하나라도 NOT이면(NOT READY) exit 1(기본은 보고, exit 0). --no-gh: gh 조회 생략(R1 CI 연속 = NOT). --no-test: LIMITS 대조 vitest 생략(R1 = NOT).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GATE_IDS, analyze, ciThinGates, loadGamePages, textOf, top20Slugs } from './thin.mjs'
import { streakFromGh } from './live.mjs'
import { GSC_CELLS, GSC_INPUT, GSC_STALE_DAYS, gscRows } from '../metrics-breakdown.mjs'

const isFile = (p) => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const REPO = 'Piousangel/minigames-hub'

/** D-1208-02 기준(완화 금지) */
export const READY_RULES = Object.freeze({
  ciGreenStreak: 3, // R1 모두 게이트가 된 뒤 main CI 3연속 초록
  liveDays: 7, // R2 check:live KST 7일 연속
  guidesMin: 30, // R3 /guides ≥30
  guidesBaseline: 24, // R3 12-06 기존 편수(새 글 확인은 그 뒤 글만, #494 수락 기준)
  sampleMin: 20, // R4 독립 표본 20쪽(D-1209-02 2)
  sampleRandom: 15, // R4 무작위(R) ≥15
  sampleLow: 5, // R4 하위(L) ≥5 — check:thin 편집 본문 하위 10 안
  indexRateMin: 80, // R6 색인 ≥80%
  crawledNotIndexedMax: 10, // R6 '크롤링됨-색인 안 됨' ≤10
  indexAfterR1Days: 10, // R6 측정일 ≥ R1 첫 충족일 + 10일
  urlInspections: 5, // R6 보강한 하위 쪽 5쪽 URL 검사
  freezeDays: 7, // R7 신청 직전 7일 공용 틀 커밋 0
  sandlabPlusWeeks: 2, // R8 샌드랩 신청 주 + 2주
})

/** D-1212-01 ③ AdSense 재신청 관문(#645). 완화 금지 — 값을 바꾸면 ready.test.mjs가 빨강 */
export const REAPPLY_RULES = Object.freeze({
  indexShareMin: 0.5, // G1 GSC 색인 ≥ sitemap URL 50%
  impressionDays: 7, // G2 노출 7일 연속 >0(gsc.md '노출>0 일수(7일)' = 7)
  sampleMin: 20, // G3 사람 표본 20쪽
  sampleDefectsMax: 0, // G3 결함 0
  sampleMaxAgeDays: 14, // G3 사람 확인일이 오늘부터 14일 안
})
/** 보고용으로 내린 줄(D-1212-01 ②, #645) — 계산·근거 출력은 그대로, 재신청 판정에서 뺀다 */
export const DISABLED_ROWS = Object.freeze(['R1', 'R2', 'R3', 'R4', 'R7'])
export const DISABLED_VERDICT = '비활성 — D-1212-01'
/** 폐기 제안이 오너 승인 대기인 줄 — 승인 전까지 재신청 판정에 그대로 둔다(버튼 활성·자동 광고 꺼짐·adsenseEnabled false 포함, D-1212-02) */
export const PENDING_ROWS = Object.freeze(['R8'])
export const PENDING_LABEL = '오너 승인 대기 — 폐기 제안(D-1212-01), 승인 전 판정 유지'
/** G3 오너 입력 키(docs/adsense/owner-inputs.md)와 출처 */
export const SAMPLE_KEYS = Object.freeze({ pages: '사람 표본 쪽 수(#644)', defects: '사람 표본 결함 수(#644)', date: '사람 표본 확인일(#644)' })
export const SAMPLE_SOURCE = '카드 #644 검수 표(PR #651 본문 \'사람 확인\' 칸)'

/**
 * R7 게임 페이지 공용 틀의 뿌리(D-1209-02 4). 실제 감시 범위 = 이것 + GamePageLayout이 (전이로) import하는 src/components/** 전부
 * (frameFiles) + registry `slug:` 추가·삭제(새 게임 = RelatedGames 순환 변경). 데이터 문구(gameIntros·measured·registry 문구)는 제외.
 */
export const FRAME_PATHS = ['src/components/GamePageLayout.tsx', 'src/components/RelatedGames.tsx', 'src/lib/games/relatedGames.ts', 'src/app/globals.css']
export const REGISTRY_PATH = 'src/lib/games/registry.ts'

/** R3 12-06 기존 24편(D-1206-01 ⑦ '24') — 새 글 확인은 이 목록 밖 새 글 각각(D-1209-02 1). 고정 목록, 늘리지 않는다 */
export const GUIDES_1206 = Object.freeze([
  '2048', 'battleship', 'beatline', 'bisect', 'clusters', 'connect-four-first-player-vs-our-ai', 'designing-morse-relay', 'designing-pinwheel',
  'designing-polytap', 'fence-garden', 'flow', 'mahjong', 'minesweeper', 'morse-relay', 'overfold', 'prismbox', 'quarry', 'reactor',
  'sprout-sums', 'sudoku', 'tetris', 'unblock', 'word-guess-best-opening-words', 'yahtzee-300000-games-three-strategies',
])
/** R3 재현 명령: `npx tsx scripts/…`(npx --yes·tsx@버전 포함) · `pnpm …scripts/…` · `node scripts/…` — 독자 본문에서는 0이어야, 스크립트 머리 주석에서는 있어야 한다 */
export const REPRO_CMD = /(?:npx(?: --yes)? tsx(?:@[\w.]+)?|pnpm(?: exec)?(?: tsx)?|node) (scripts\/[^\s,;:)'"`]*[^\s,;:)'"`.])/g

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

/** consistency-116.md → { rows, contradictions, judged, judgedBad } (judged·judgedBad는 옛 판정 칸 — R4 판정은 consistency-sample.md로 옮겼다) */
export function parseConsistency(md) {
  const sum = md.match(/모순 게임 (\d+)쪽/)
  const rows = md.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l))
  const judged = rows.map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((c) => c.length >= 6 && c[5] !== '')
  const bad = judged.filter((c) => /모순\s*(있|[1-9])|불일치|✗|FAIL/i.test(c[5]))
  return { rows: rows.length, contradictions: sum ? Number(sum[1]) : null, judged: judged.length, judgedBad: bad.map((c) => c[1]) }
}

/** R3: 글 하나 → 재현 명령 [{ cmd, path, exists }] */
export function reproCommands(text, exists) {
  return [...text.matchAll(REPRO_CMD)].map((m) => ({ cmd: m[0], path: m[1], exists: exists(m[1]) }))
}

/** R3: 새 글 slug → 재현 명령이 있어야 할 측정 스크립트(#651이 측정 블록·공략의 명령을 이 파일 머리 주석으로 옮겼다) */
export const guideScript = (slug) => `scripts/measure/${slug}.mts`

/** 파일 글 → 머리 주석(맨 앞 연속 주석 줄 `//`·`/*`·` *`·`#!`, 첫 코드 줄 전까지) */
export function headerComment(text) {
  const out = []
  for (const line of String(text ?? '').split('\n')) {
    const t = line.trim()
    if (t === '' && out.length === 0) continue
    if (!/^(\/\/|\/\*|\*|#!)/.test(t)) break
    out.push(line)
  }
  return out.join('\n')
}

/**
 * R3(#644·#651 뒤 기준, D-1212-02): 공략·기사 [{ slug, text }] → { total, newSlugs, missing: [{ slug, why, reasons }] }.
 * 새 글 = GUIDES_1206 밖. 새 글 각각: 독자 본문(text)에 재현 명령 0(독자에게 개발자 명령을 보이지 않는다) + 측정 스크립트
 * guideScript(slug)가 있고 그 머리 주석에 `… <그 경로>` 재현 명령이 있어야 한다. readScript(경로) → 파일 글 또는 null(없음).
 */
export function guidesVerdict(pages, readScript) {
  const newer = pages.filter((p) => !GUIDES_1206.includes(p.slug))
  const missing = []
  for (const p of newer) {
    const reasons = []
    const inBody = reproCommands(p.text, () => true)
    if (inBody.length) reasons.push(`독자 본문 셸 명령 ${inBody.length}(${inBody[0].cmd})`)
    const script = guideScript(p.slug)
    const src = readScript(script)
    if (src == null) reasons.push(`스크립트 없음 ${script}`)
    else if (!reproCommands(headerComment(src), () => true).some((c) => c.path === script)) reasons.push(`머리 주석 재현 명령 없음 ${script}`)
    if (reasons.length) missing.push({ slug: p.slug, why: reasons.join(' · '), reasons })
  }
  return { total: pages.length, newSlugs: newer.map((p) => p.slug), missing }
}

/** R4 판정 칸 형식(D-1209-02 2): `OK · <SHA7> · <판정자> · <R|L>` 또는 `모순: <내용> · <SHA7> · <판정자> · <R|L>` */
export const JUDGMENT_RE = /^(OK|모순: .+?) · ([0-9a-f]{7}) · ([^·|]+?) · ([RL])$/

/** 판정 칸 하나 → { verdict: 'OK'|'모순', note, sha, judge, mark } 또는 null(형식 밖 = 무효) */
export function parseJudgment(cell) {
  const m = String(cell ?? '').trim().match(JUDGMENT_RE)
  if (!m) return null
  return { verdict: m[1] === 'OK' ? 'OK' : '모순', note: m[1] === 'OK' ? '' : m[1].slice(4), sha: m[2], judge: m[3].trim(), mark: m[4] }
}

/** consistency-sample.md 표 → [{ slug, cells: [판정 A, 판정 B, 판정 C] }] (머리 줄·구분 줄 제외) */
export function parseSample(md) {
  const out = []
  for (const line of md.split('\n')) {
    const c = line.match(/^\|(.*)\|\s*$/)
    if (!c) continue
    const cells = c[1].split('|').map((x) => x.trim())
    if (!/^[a-z0-9][a-z0-9-]*$/.test(cells[0] ?? '') || cells[0] === 'slug') continue
    out.push({ slug: cells[0], cells: cells.slice(1, 4) })
  }
  return out
}

/**
 * R4 표본 판정(D-1209-02 2). rows: parseSample 결과.
 * ctx: { changedSince(sha) → Set<slug> | null(SHA 없음), bottom10: Set<slug> }
 * 쪽마다: 형식 밖 칸은 무효. 판정 SHA 뒤 그 쪽 편집 본문(registry·gameIntros·measured 항목)이 바뀌었으면 그 칸은 미판정.
 *   유효·최신 칸 중 판정자가 다른 A·B 2개가 같은 결론이면 그 결론, 다르면 C(세 번째, A·B와 다른 판정자)가 정한다. R/L 표식은 칸끼리 같아야 한다.
 *   L은 bottom10(check:thin 편집 본문 하위 10) 안이어야 센다.
 * → { judged, judgedBad, R, L, invalid: [], stale: [], pending: [], lOutside: [] }
 */
export function evaluateSample(rows, ctx) {
  const res = { judged: 0, judgedBad: [], R: 0, L: 0, invalid: [], stale: [], pending: [], lOutside: [] }
  for (const { slug, cells } of rows) {
    const fresh = []
    for (const raw of cells) {
      if (!raw) continue
      const j = parseJudgment(raw)
      if (!j) {
        res.invalid.push(`${slug}('${raw.slice(0, 20)}')`)
        continue
      }
      const changed = ctx.changedSince(j.sha)
      if (changed == null) {
        res.invalid.push(`${slug}(SHA ${j.sha} 없음)`)
        continue
      }
      if (changed.has(slug)) {
        if (!res.stale.includes(slug)) res.stale.push(slug)
        continue
      }
      fresh.push(j)
    }
    if (fresh.length === 0) continue
    const marks = new Set(fresh.map((j) => j.mark))
    if (marks.size > 1) {
      res.invalid.push(`${slug}(R/L 표식 불일치)`)
      continue
    }
    const a = fresh[0]
    const b = fresh.find((j) => j.judge !== a.judge)
    let final = null
    if (a && b) {
      if (a.verdict === b.verdict) final = a.verdict
      else {
        const third = fresh.find((j) => j.judge !== a.judge && j.judge !== b.judge)
        if (third) final = third.verdict
      }
    }
    if (!final) {
      res.pending.push(slug)
      continue
    }
    const mark = a.mark
    if (mark === 'L' && !ctx.bottom10.has(slug)) {
      res.lOutside.push(slug)
      continue
    }
    res.judged++
    res[mark]++
    if (final === '모순') res.judgedBad.push(slug)
  }
  return res
}

/**
 * R4 SHA 무효화용: diff(-U0) 글 + 파일 내용(옛·새) → 바뀐 줄이 속한 slug 집합. keyRe는 항목 시작 줄(첫 캡처 = slug).
 * 옛 쪽 줄 번호는 oldText, 새 쪽은 newText에서 가장 가까운 위 항목 시작 줄로 slug를 정한다.
 */
export function slugsInDiff(diff, oldText, newText, keyRe) {
  const ownerAt = (text) => {
    const owner = []
    let cur = null
    for (const line of text.split('\n')) {
      const m = line.match(keyRe)
      if (m) cur = m[1]
      owner.push(cur)
    }
    return (n) => owner[Math.max(0, Math.min(owner.length - 1, n - 1))] ?? null
  }
  const oldOwner = ownerAt(oldText)
  const newOwner = ownerAt(newText)
  const out = new Set()
  for (const m of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const [a, b, c, d] = [Number(m[1]), m[2] == null ? 1 : Number(m[2]), Number(m[3]), m[4] == null ? 1 : Number(m[4])]
    for (let i = 0; i < b; i++) out.add(oldOwner(a + i))
    for (let i = 0; i < d; i++) out.add(newOwner(c + i))
    if (d === 0) out.add(newOwner(c))
  }
  out.delete(null)
  return out
}

/** 편집 본문 원천 파일과 항목 시작 줄(slug) 정규식 — R4 SHA 무효화 범위(D-1209-02 2) */
export const EDITORIAL_SOURCES = [
  ['src/lib/games/registry.ts', /^\s{4}slug: '([a-z0-9-]+)'/],
  ['src/lib/games/gameIntros.ts', /^ {2}['"]?([a-z0-9-]+)['"]?:/], // 키는 맨 이름·'…'·"…" 셋 다 쓴다("tic-tac-toe" 등 23개, #703)
  ['src/lib/games/measured.ts', /^ {2}'?([a-z0-9-]+)'?: \{/],
  ['src/lib/games/measured.snapshot.json', /^ "([a-z0-9-]+)": \{/],
]

/** registry 글 → slug 집합(`slug: '…'` 줄) */
export const registrySlugs = (text) => new Set([...text.matchAll(/^\s+slug: '([a-z0-9-]+)'/gm)].map((m) => m[1]))

/** R7: 파일 글의 import 지정자 중 src/components 안 파일로 풀리는 것(@/components/… · 상대 경로) */
export function componentImports(file, text, exists) {
  const out = []
  for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = m[1] ?? m[2]
    let base = null
    if (spec.startsWith('@/components/')) base = `src/components/${spec.slice('@/components/'.length)}`
    else if (spec.startsWith('.')) base = path.posix.join(path.posix.dirname(file), spec)
    if (!base || !base.startsWith('src/components/')) continue
    const hit = [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`].find((p) => /\.(tsx?|css)$/.test(p) && exists(p))
    if (hit) out.push(hit)
  }
  return out
}

/** R7: GamePageLayout에서 전이로 닿는 src/components/** 파일 전부(자기 포함, 정렬) */
export function frameFiles(read, exists, root = FRAME_PATHS[0]) {
  const seen = new Set([root])
  const queue = [root]
  while (queue.length) {
    const f = queue.shift()
    for (const g of componentImports(f, read(f), exists))
      if (!seen.has(g)) {
        seen.add(g)
        queue.push(g)
      }
  }
  return [...seen].sort()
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
 * prs: [{ number, mergedAt, ci, ciAt? }] (ci = 'success'|'failure'|…|null, ciAt = 그 run 시작 시각)
 * ciAt이 게이트 시각보다 이르면 게이트 전 CI = 미확인 → 초록으로 세지 않는다(D-1209-02 4, 예: #333 head의 12-03 run).
 */
export function greenStreak(prs, since) {
  const after = prs
    .filter((p) => since && Date.parse(p.mergedAt) >= Date.parse(since))
    .map((p) => (p.ciAt && Date.parse(p.ciAt) < Date.parse(since) ? { ...p, ci: 'pre-gate' } : p))
    .sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt))
  let n = 0
  for (const p of after) {
    if (p.ci !== 'success') break
    n++
  }
  const streak = after.slice(0, n).reverse() // 오래된 것부터
  return { streak: n, considered: after.length, firstReadyAt: n >= READY_RULES.ciGreenStreak ? streak[READY_RULES.ciGreenStreak - 1].mergedAt : null, prs: after.slice(0, n + 1).map((p) => `#${p.number}:${p.ci ?? '?'}`) }
}

const row = (id, name, ok, input, evidence) => ({ id, name, verdict: ok ? 'READY' : 'NOT', input, evidence })

/** facts(수집 결과) → R1~R8 계산 줄(READY/NOT, D-1208-02 그대로). 순수 함수 — judge가 보고용 표시를 덧씌운다 */
export function judgeLegacy(f, today) {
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
      s ? `전부 게이트 ${f.gatedSince ? f.gatedSince.slice(0, 10) : '전'} 이후 머지 CI 연속 초록 ${s.streak}/${R.ciGreenStreak}${s.considered != null ? `(게이트 뒤 머지 ${s.considered}건)` : ''}${s.firstReadyAt ? ` · 첫 충족 ${s.firstReadyAt}` : ''}${s.prs.length ? ` (${s.prs.join(' ')})` : ''}` : `CI 연속 ${f.ciStreakError ?? '조회 안 함'}`,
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
    const ok = g && g.total >= R.guidesMin && Array.isArray(g.missing) && Array.isArray(g.newSlugs) && g.missing.length === 0
    const ev = !g
      ? 'out/guides 없음 — pnpm build'
      : !Array.isArray(g.missing)
        ? `${g.total}/${R.guidesMin}편 · 새 글 판정 없음`
        : `${g.total}/${R.guidesMin}편 · 새 글 ${g.newSlugs.length}편(12-06 ${R.guidesBaseline}편 밖) 중 본문 명령 0·머리 주석 재현 명령 확인 ${g.newSlugs.length - g.missing.length}편${g.missing.length ? ` · 빠짐 ${g.missing.map((x) => `${x.slug}(${x.why})`).join(', ')}` : ''}`
    rows.push(row('R3', `/guides ≥${R.guidesMin} + 새 글 각각 본문 셸 명령 0·재현 명령은 스크립트 머리 주석(⑦, #644)`, ok, '자동', ev))
  }
  // R4
  {
    // f.consistency = consistency-116.md(rows·contradictions) + consistency-sample.md evaluateSample 결과(judged·judgedBad·R·L·invalid…).
    // 표본 파일이 없으면 sample = false → NOT
    const c = f.consistency
    const sm = c?.sample ? c : null
    const pages = f.thin?.pages ?? null
    const judged = c?.judged ?? 0
    const bad = c?.judgedBad ?? []
    const comp = sm && sm.R >= R.sampleRandom && sm.L >= R.sampleLow
    const ok = c && c.contradictions === 0 && pages != null && c.rows === pages && sm && judged >= R.sampleMin && bad.length === 0 && comp
    const ev = c
      ? [
          `점검표 ${c.rows}${pages != null ? `/${pages}` : ''}쪽 · 자동 모순 ${c.contradictions ?? '?'}`,
          sm
            ? `독립 2인 판정 ${judged}/${R.sampleMin}쪽(R ${sm.R}/≥${R.sampleRandom} · L ${sm.L}/≥${R.sampleLow})` +
              (bad.length ? ` · 판정 모순 ${bad.join(', ')}` : '') +
              (sm.invalid.length ? ` · 무효 ${sm.invalid.length}(${sm.invalid.slice(0, 5).join(', ')})` : '') +
              (sm.stale.length ? ` · 미판정(판정 뒤 본문 바뀜) ${sm.stale.join(', ')}` : '') +
              (sm.pending.length ? ` · 판정 2인 미달·불일치 ${sm.pending.slice(0, 5).join(', ')}` : '') +
              (sm.lOutside.length ? ` · L 하위 10 밖 ${sm.lOutside.join(', ')}` : '')
            : '표본 판정 파일 없음(docs/team/quality/consistency-sample.md)',
        ].join(' · ')
      : '점검표 없음(docs/team/quality/consistency-116.md)'
    rows.push(row('R4', `모순 점검표 전 쪽 + 독립 표본 ${R.sampleMin}쪽(R ${R.sampleRandom}·L ${R.sampleLow}) 판정 모순 0(⑤)`, ok, sm && judged >= R.sampleMin ? '문서' : 'MANUAL', ev))
  }
  // R5
  {
    const p = f.progress
    const missing = p ? p.filter((x) => !x.present || !x.status).map((x) => x.id) : null
    const ten = p?.find((x) => x.id === '⑩')
    const ok = p && missing.length === 0 && /^충족/.test(ten?.status ?? '') && f.trademarkDecision // '미충족'에 걸리지 않게(D-1209-02 3)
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
    const r1 = f.ciStreak?.firstReadyAt ? kstDate(Date.parse(f.ciStreak.firstReadyAt)) : null // KST 날짜(D-1210-08 ①) — UTC로 자르면 15:00Z~ 머지가 하루 이르게 잡힌다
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
    const lastDay = last ? kstDate(Date.parse(last)) : null // KST 날짜(D-1210-08 ①) — %cI 앞 10자는 커밋한 사람 시간대
    const age = last ? daysBetween(lastDay, today) : null
    const ok = last && age >= R.freezeDays
    rows.push(
      row('R7', `공용 틀 커밋 0 — 직전 ${R.freezeDays}일`, ok, '자동', last ? `마지막 ${lastDay}(${age}일 전, ${f.frameLastSubject ?? ''})${f.frameFileCount ? ` · 감시 ${f.frameFileCount}파일 + registry slug 추가·삭제` : ''}` : 'git log 없음'),
    )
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

/** gsc.md 한 줄의 입력 오류 목록(빈 배열 = 정상). 오늘 뒤 날짜·칸 수·색인 > sitemap·노출>0 일수 > 7·노출 < 노출>0 일수 */
export function gscRowErrors(r, today) {
  const e = []
  if (r.date > today) e.push('오늘 뒤 날짜')
  if (r.cells !== GSC_CELLS) e.push(`칸 수 ${r.cells}/${GSC_CELLS}`)
  if (r.index != null && r.sitemap != null && r.index > r.sitemap) e.push(`색인 ${r.index} > sitemap URL ${r.sitemap}`)
  if (r.impressionDays != null && r.impressionDays > 7) e.push(`노출>0 일수 ${r.impressionDays} > 7`)
  if (r.impressions != null && r.impressionDays != null && r.impressions < r.impressionDays) e.push(`노출 ${r.impressions} < 노출>0 일수 ${r.impressionDays}`)
  return e
}

/**
 * G1~G3 재신청 관문(D-1212-01 ③). f.gscRows = gscRows(gsc.md) 결과(없으면 [] 또는 null), f.owner = parseOwnerInputs 결과 또는 null.
 * G1·G2: 오늘(KST) 이전 맨 늦은 줄을 쓴다. 오늘 뒤 날짜 줄이 하나라도 있거나 그 줄에 입력 오류가 있으면 '입력 오류' NOT — 근거에 문제 줄을 적는다.
 */
export function reapplyGates(f, today) {
  if (!isDate(today)) throw new Error(`today 형식이 YYYY-MM-DD가 아님: '${today}'`)
  const R = REAPPLY_RULES
  const gates = []
  const all = f.gscRows ?? []
  const future = all.filter((r) => r.date > today)
  const g = all.filter((r) => r.date <= today).at(-1) ?? null
  const errors = g ? gscRowErrors(g, today) : []
  const age = g ? daysBetween(g.date, today) : null
  const stale = g != null && age > GSC_STALE_DAYS
  const when = g ? `${stale ? `오너 입력 없음(이번 주) · 마지막 ` : ''}${g.date} 입력` : ''
  const none = `오너 입력 없음 — ${GSC_INPUT}에 한 줄`
  const problems = [...future.map((r) => `${r.date} 줄 오늘(${today}) 뒤 날짜`), ...(errors.length ? [`${errors.join(' · ')}(${g.date} 줄)`] : [])]
  const bad = problems.length ? `입력 오류: ${problems.join(' · ')} — ${GSC_INPUT}에서 고친다` : null
  // G1
  {
    const has = g && g.index != null && g.sitemap > 0
    const share = has ? g.index / g.sitemap : null
    const ok = has && !bad && !stale && share >= R.indexShareMin
    const ev = bad ? bad : !g ? none : !has ? `오너 입력 없음: 색인·sitemap URL 칸(${g.date} 줄)` : `색인 ${g.index}/${g.sitemap} sitemap URL = ${(share * 100).toFixed(1)}%/≥${R.indexShareMin * 100}% — ${when}`
    gates.push(row('G1', `GSC 색인 ≥ sitemap URL ${R.indexShareMin * 100}%`, ok, 'MANUAL', ev))
  }
  // G2
  {
    const d = g?.impressionDays ?? null
    const ok = d != null && !bad && !stale && d >= R.impressionDays
    const ev = bad ? bad : !g ? none : d == null ? `오너 입력 없음: 노출>0 일수 칸(${g.date} 줄)` : `노출>0 ${d}/${R.impressionDays}일 · 노출(7일) ${g.impressions ?? '—'} — ${when}`
    gates.push(row('G2', `GSC 노출 ${R.impressionDays}일 연속 >0`, ok, 'MANUAL', ev))
  }
  // G3
  {
    const o = f.owner?.fields ?? {}
    const num = (v) => (/^\d+$/.test(String(v ?? '').trim()) ? Number(String(v).trim()) : null)
    const pages = num(o[SAMPLE_KEYS.pages])
    const defects = num(o[SAMPLE_KEYS.defects])
    const date = String(o[SAMPLE_KEYS.date] ?? '').trim()
    const missing = !f.owner ? ['owner-inputs.md 없음'] : [pages == null && '쪽 수', defects == null && '결함 수', date === '' && '확인일'].filter(Boolean)
    const dateErr = date === '' ? null : !isDate(date) ? `확인일 '${date.slice(0, 20)}' 형식(YYYY-MM-DD) 아님` : date > today ? `확인일 ${date} 오늘 뒤 날짜` : null
    const sAge = date && !dateErr ? daysBetween(date, today) : null
    const ok = missing.length === 0 && !dateErr && sAge <= R.sampleMaxAgeDays && pages >= R.sampleMin && defects <= R.sampleDefectsMax
    const ev = missing.length
      ? `오너 입력 없음: 사람 표본 ${missing.join('·')} — ${SAMPLE_SOURCE}를 사람이 확인해 docs/adsense/owner-inputs.md에`
      : dateErr
        ? `입력 오류: ${dateErr} — docs/adsense/owner-inputs.md`
        : `사람 표본 ${pages}/≥${R.sampleMin}쪽 · 결함 ${defects}/≤${R.sampleDefectsMax} · 확인일 ${date}(${sAge}일 전/≤${R.sampleMaxAgeDays}일${sAge > R.sampleMaxAgeDays ? ' — 다시 확인' : ''}) — ${SAMPLE_SOURCE}`
    gates.push(row('G3', `사람 표본 ${R.sampleMin}쪽 결함 ${R.sampleDefectsMax}(확인 ${R.sampleMaxAgeDays}일 안)`, ok, 'MANUAL', ev))
  }
  return gates
}

/**
 * facts → { gates: G1~G3 + R8(오너 승인 대기), rows: R1~R8(참고 표), ready }. 재신청 판정(ready)은 gates만 본다(D-1212-01 ③, D-1212-02).
 * DISABLED_ROWS 줄은 판정 칸이 '비활성 — D-1212-01'이고 계산값(READY/NOT)은 computed에 남는다 — 실패해도 ready를 막지 않는다.
 * PENDING_ROWS(R8)는 계산값 그대로 gates에 들어가 판정을 막는다(폐기 오너 승인 전).
 */
export function judge(f, today) {
  if (!isDate(today)) throw new Error(`today 형식이 YYYY-MM-DD가 아님: '${today}'`)
  const legacy = judgeLegacy(f, today).rows
  const rows = legacy.map((r) => (DISABLED_ROWS.includes(r.id) ? { ...r, verdict: DISABLED_VERDICT, computed: r.verdict } : PENDING_ROWS.includes(r.id) ? { ...r, pending: PENDING_LABEL } : r))
  const gates = [...reapplyGates(f, today), ...rows.filter((r) => r.pending)]
  return { gates, rows, ready: gates.every((g) => g.verdict === 'READY') }
}

export function formatReady(res, today) {
  const cell = (s) => s.replace(/\|/g, '/')
  const lines = [`check:ready — AdSense 재신청 판정(D-1212-01 ③ G1~G3 + R8 오너 승인 대기) · ${today} KST`, '', '| 관문 | 조건 | 판정 | 입력 | 근거 |', '|---|---|---|---|---|']
  for (const g of res.gates) lines.push(`| ${g.id} | ${g.name}${g.pending ? ` — ${g.pending}` : ''} | ${g.verdict} | ${g.input} | ${cell(g.evidence)} |`)
  const notReady = res.gates.filter((g) => g.verdict !== 'READY').map((g) => g.id)
  lines.push('', res.ready ? `READY — ${res.gates.map((g) => g.id).join('·')} 전부 충족. 운영 리드가 오너에게 결정 요청(SHIFT 8장). 버튼·광고 설정은 오너 몫.` : `NOT READY — ${res.gates.length - notReady.length}/${res.gates.length} 충족, 남은 관문 ${notReady.join(' ')}`)
  const ref = res.rows.filter((r) => !r.pending)
  lines.push('', `참고 — D-1208-02 ${ref.map((r) => r.id).join('·')}(재신청 판정 밖). ${DISABLED_ROWS.join('·')} = 보고용(${DISABLED_VERDICT}, 근거 앞 '계산'이 지금 값), R5·R6 = 참고. R8은 위 판정 표(오너 승인 대기).`, '', '| R | 조건 | 판정 | 입력 | 근거 |', '|---|---|---|---|---|')
  for (const r of ref) lines.push(`| ${r.id} | ${r.name} | ${r.verdict} | ${r.input} | ${r.computed ? `계산 ${r.computed} · ` : ''}${cell(r.evidence)} |`)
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

/**
 * R1: 게이트 시각 뒤 main에 머지된 PR **전부**(D-1210-08 ①, #611) + 각 head의 ci.yml 결론.
 * `gh pr list --limit 20`은 생성 순 상위 20건이라 늦게 머지된 옛 번호(#333·#451·#557)가 빠지고 첫 충족 시각이 매일 밀렸다.
 * 머지 날짜로 검색(게이트 UTC 날짜 하루 앞부터 넓게 받고 시각으로 다시 거름)하고, 상한에 닿으면 잘림이라 throw한다.
 * CI run은 한 번에 받아 head SHA로 잇고(같은 head 재실행은 최신), 거기 없는 head만 따로 조회한다. 게이트 전 run은 greenStreak가 pre-gate로 본다.
 */
export const MERGED_PR_LIMIT = 1000
export function mergedPrCi(since, run = sh) {
  const day = new Date(since).toISOString().slice(0, 10)
  const prs = JSON.parse(run('gh', ['pr', 'list', '-R', REPO, '--state', 'merged', '--base', 'main', '--search', `merged:>=${addDays(day, -1)}`, '--limit', String(MERGED_PR_LIMIT), '--json', 'number,mergedAt,headRefOid']))
  if (prs.length >= MERGED_PR_LIMIT) throw new Error(`머지 PR ${prs.length}건 — 조회 상한 ${MERGED_PR_LIMIT}에 닿음(잘림 가능)`)
  const after = prs.filter((p) => Date.parse(p.mergedAt) >= Date.parse(since))
  const runs = JSON.parse(run('gh', ['run', 'list', '-R', REPO, '--workflow', 'ci.yml', '--created', `>=${addDays(day, -30)}`, '--limit', String(MERGED_PR_LIMIT * 5), '--json', 'headSha,conclusion,status,createdAt']))
  const bySha = new Map()
  for (const r of [...runs].sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt))) if (r.status === 'completed' && !bySha.has(r.headSha)) bySha.set(r.headSha, r)
  const oneHead = (sha) => JSON.parse(run('gh', ['run', 'list', '-R', REPO, '--workflow', 'ci.yml', '--commit', sha, '--limit', '5', '--json', 'conclusion,status,createdAt'])).find((r) => r.status === 'completed')
  return after.map((p) => {
    const done = bySha.get(p.headRefOid) ?? oneHead(p.headRefOid)
    return { number: p.number, mergedAt: p.mergedAt, ci: done?.conclusion ?? null, ciAt: done?.createdAt ?? null }
  })
}

/** R3: out/guides/*.html → 본문 텍스트(태그·script 제거 — ContentBody는 글을 `<p>` 산문으로 렌더한다) + root의 측정 스크립트 */
export function guidesFacts(outDir, root = ROOT) {
  const dir = path.join(outDir, 'guides')
  if (!existsSync(dir)) return null
  const pages = readdirSync(dir)
    .filter((n) => n.endsWith('.html'))
    .map((n) => ({ slug: n.slice(0, -5), text: textOf(readFileSync(path.join(dir, n), 'utf8')) }))
  return guidesVerdict(pages, (p) => (isFile(path.join(root, p)) ? readFileSync(path.join(root, p), 'utf8') : null))
}

/** R4: 판정 SHA 뒤 편집 본문이 바뀐 slug 집합(SHA가 저장소에 없으면 null) */
function changedSinceFactory() {
  const cache = new Map()
  return (sha) => {
    if (cache.has(sha)) return cache.get(sha)
    let out = null
    try {
      sh('git', ['cat-file', '-e', `${sha}^{commit}`])
      out = new Set()
      for (const [file, keyRe] of EDITORIAL_SOURCES) {
        const diff = sh('git', ['diff', '-U0', sha, 'HEAD', '--', file])
        if (!diff.trim()) continue
        let old = ''
        try {
          old = sh('git', ['show', `${sha}:${file}`])
        } catch {
          old = ''
        }
        for (const s of slugsInDiff(diff, old, readIf(file) ?? '', keyRe)) out.add(s)
      }
    } catch {
      out = null
    }
    cache.set(sha, out)
    return out
  }
}

/** R7: registry slug 집합이 바뀐 마지막 커밋 { at, subject } (최근 80커밋 안) */
export function lastSlugChange(run = sh) {
  const log = run('git', ['log', '-80', '--format=%H%x09%cI%x09%s', '--', REGISTRY_PATH]).trim().split('\n').filter(Boolean)
  for (const l of log) {
    const [h, at, subject] = l.split('\t')
    const now = registrySlugs(run('git', ['show', `${h}:${REGISTRY_PATH}`]))
    let before = new Set()
    try {
      before = registrySlugs(run('git', ['show', `${h}^:${REGISTRY_PATH}`]))
    } catch {
      before = new Set()
    }
    if (now.size !== before.size || [...now].some((x) => !before.has(x))) return { at, subject }
  }
  return null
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
  f.consistency = cons ? { ...parseConsistency(cons), judged: 0, judgedBad: [], sample: false } : null
  const sample = readIf('docs/team/quality/consistency-sample.md')
  if (sample && f.consistency) {
    let bottom10 = new Set()
    try {
      bottom10 = new Set(analyze(loadGamePages(outDir)).rows.sort((a, b) => a.editorialWords - b.editorialWords).slice(0, 10).map((r) => r.slug))
    } catch {
      bottom10 = new Set()
    }
    Object.assign(f.consistency, evaluateSample(parseSample(sample), { changedSince: changedSinceFactory(), bottom10 }), { sample: true })
  }
  const rej = readIf('docs/adsense/2026-12-06-rejection.md')
  f.progress = rej ? parseProgressTable(rej) : null
  f.trademarkDecision = /^## [0-9-]+ D-1208-04 /m.test(readIf('DECISIONS.md') ?? '')
  const owner = readIf('docs/adsense/owner-inputs.md')
  f.owner = owner ? parseOwnerInputs(owner) : null
  f.gscRows = gscRows(readIf(GSC_INPUT))
  try {
    const files = [...new Set([...FRAME_PATHS, ...frameFiles((p) => readIf(p) ?? '', (p) => existsSync(path.join(ROOT, p)))])]
    f.frameFileCount = files.length
    const [t, ...s] = sh('git', ['log', '-1', '--format=%cI %s', '--', ...files]).trim().split(' ')
    let last = t ? { at: t, subject: s.join(' ') } : null
    const slug = lastSlugChange()
    if (slug && (!last || Date.parse(slug.at) > Date.parse(last.at))) last = { at: slug.at, subject: `registry slug 추가·삭제 — ${slug.subject}` }
    f.frameLastCommit = last?.at ?? null
    f.frameLastSubject = last?.subject.slice(0, 60) ?? ''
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
  if (!isDate(today)) {
    console.error(`check:ready: --today 형식이 YYYY-MM-DD가 아님: '${today}' — 기한 판정이 꺼지지 않게 멈춘다`)
    process.exit(2)
  }
  const outArg = args.find((a) => !a.startsWith('--'))
  const facts = collectFacts({ outDir: outArg ? path.resolve(outArg) : undefined, gh: !args.includes('--no-gh'), test: !args.includes('--no-test') })
  const res = judge(facts, today)
  if (args.includes('--json')) console.log(JSON.stringify({ today, ...res, facts }, null, 1))
  else console.log(formatReady(res, today))
  if (args.includes('--strict') && !res.ready) process.exit(1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
