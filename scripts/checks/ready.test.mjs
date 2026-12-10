// check:ready(#513, D-1208-02 R1~R8) 판정 함수: 기준값 하드코딩 대조 + 오답 검사(한 줄이라도 모자라면 NOT READY, 오너 입력 없으면 그 줄 NOT).
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FRAME_PATHS, READY_RULES, formatReady, greenStreak, judge, parseConsistency, parseOwnerInputs, parseProgressTable, weekStart } from './ready.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const TODAY = '2026-01-20'

/** 전부 충족한 사실 묶음 — 오답 검사는 여기서 한 칸씩 깬다 */
function allGood() {
  return {
    ciGates: ['①', '②', '③', '④'],
    thin: { pages: 116, failures: 0, unmet: [] },
    limitsTest: 'pass',
    gatedSince: '2025-12-15T00:00:00Z',
    ciStreak: { streak: 3, considered: 3, firstReadyAt: '2025-12-20T00:00:00Z', prs: ['#1:success', '#2:success', '#3:success'] },
    live: { streak: 7 },
    guides: { total: 30, newSlugs: ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'], missing: [] },
    consistency: { rows: 116, contradictions: 0, judged: 20, judgedBad: [], sample: true, R: 15, L: 5, invalid: [], stale: [], pending: [], lOutside: [] },
    progress: parseProgressTable(['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪'].map((id) => `| ${id} | c | v | m | o | ${id === '⑩' ? '충족' : '충족'} |`).join('\n')),
    trademarkDecision: true,
    owner: parseOwnerInputs(
      [
        '- 측정일: 2026-01-05',
        '- 색인율(%): 85',
        '- 크롤링됨-색인 안 됨(개): 4',
        '| slug | 보강 머지일 | 마지막 크롤일 |',
        '|---|---|---|',
        ...['a', 'b', 'c', 'd', 'e'].map((s) => `| ${s} | 2025-12-14 | 2025-12-30 |`),
        '- 샌드랩 신청일: 2025-12-29',
        '- 재심사 버튼 활성: 예',
        '- 자동 광고 꺼짐: 예',
      ].join('\n'),
    ),
    frameLastCommit: '2026-01-10T00:00:00Z',
    adsenseEnabled: false,
  }
}
const verdicts = (f, today = TODAY) => Object.fromEntries(judge(f, today).rows.map((r) => [r.id, r.verdict]))

describe('check:ready 기준값 = D-1208-02(#513)', () => {
  it('READY_RULES는 D-1208-02 값과 정확히 같고 얼어 있다', () => {
    expect({ ...READY_RULES }).toStrictEqual({
      ciGreenStreak: 3,
      liveDays: 7,
      guidesMin: 30,
      guidesBaseline: 24,
      sampleMin: 20,
      sampleRandom: 15, // D-1209-02 2 (R ≥15)
      sampleLow: 5, // D-1209-02 2 (L ≥5)
      indexRateMin: 80,
      crawledNotIndexedMax: 10,
      indexAfterR1Days: 10,
      urlInspections: 5,
      freezeDays: 7,
      sandlabPlusWeeks: 2,
    })
    expect(Object.isFrozen(READY_RULES)).toBe(true)
  })

  it('R7 공용 틀 경로는 실제 파일이다(이름이 바뀌면 동결 판정이 조용히 비지 않게)', async () => {
    const { existsSync } = await import('node:fs')
    for (const p of FRAME_PATHS) expect(existsSync(path.join(ROOT, p)), p).toBe(true)
  })

  it('오너 입력 템플릿(docs/adsense/owner-inputs.md)은 키를 다 갖고 값은 비어 있다 → R6·R8 NOT', () => {
    const o = parseOwnerInputs(readFileSync(path.join(ROOT, 'docs/adsense/owner-inputs.md'), 'utf8'))
    for (const k of ['측정일', '색인율(%)', '크롤링됨-색인 안 됨(개)', '샌드랩 신청일', '재심사 버튼 활성', '자동 광고 꺼짐']) expect(o.fields[k], k).toBe('')
    expect(o.inspections).toEqual([])
    const v = verdicts({ ...allGood(), owner: o })
    expect(v.R6).toBe('NOT')
    expect(v.R8).toBe('NOT')
  })
})

describe('check:ready 판정(#513)', () => {
  it('전부 충족이면 READY', () => {
    const res = judge(allGood(), TODAY)
    expect(res.rows.map((r) => r.verdict)).toEqual(Array(8).fill('READY'))
    expect(res.ready).toBe(true)
    expect(formatReady(res, TODAY)).toMatch(/^READY — R1~R8 전부 충족/m)
  })

  const broken = [
    ['R1', 'ci.yml 게이트에 ③ 빠짐', (f) => (f.ciGates = ['①', '②', '④'])],
    ['R1', 'check:thin 미달', (f) => (f.thin.unmet = ['① 편집 본문 최소 499'])],
    ['R1', 'LIMITS 대조 빨강', (f) => (f.limitsTest = 'FAIL')],
    ['R1', 'CI 연속 2/3', (f) => (f.ciStreak = { ...f.ciStreak, streak: 2, firstReadyAt: null })],
    ['R2', 'check:live 없음', (f) => (f.live = null)],
    ['R2', 'KST 6일', (f) => (f.live = { streak: 6 })],
    ['R3', '공략 29편', (f) => (f.guides = { total: 29, withCommand: 5 })],
    ['R3', '새 글 재현 명령 5/6', (f) => (f.guides = { total: 30, withCommand: 5 })],
    ['R4', '사람 판정 19쪽', (f) => (f.consistency.judged = 19)],
    ['R4', '판정 칸 모순 1', (f) => (f.consistency.judgedBad = ['rps'])],
    ['R4', '점검표 115/116', (f) => (f.consistency.rows = 115)],
    ['R5', '상표 결정 기록 없음', (f) => (f.trademarkDecision = false)],
    ['R5', '⑩ 미충족', (f) => (f.progress = f.progress.map((x) => (x.id === '⑩' ? { ...x, status: '진행' } : x)))],
    ['R6', '색인 79%', (f) => (f.owner.fields['색인율(%)'] = '79')],
    ['R6', '크롤링됨-색인 안 됨 11', (f) => (f.owner.fields['크롤링됨-색인 안 됨(개)'] = '11')],
    ['R6', '측정일이 R1+10일 전', (f) => (f.owner.fields['측정일'] = '2025-12-29')],
    ['R6', 'URL 검사 크롤이 보강 전', (f) => (f.owner.inspections[0].crawled = '2025-12-01')],
    ['R7', '공용 틀 6일 전 커밋', (f) => (f.frameLastCommit = '2026-01-14T09:00:00Z')],
    ['R8', '샌드랩 신청 주 +1주(오늘 01-20 주 < 01-12 주 +2주)', (f) => (f.owner.fields['샌드랩 신청일'] = '2026-01-12')],
    ['R8', '버튼 비활성', (f) => (f.owner.fields['재심사 버튼 활성'] = '아니오')],
    ['R8', 'adsenseEnabled true', (f) => (f.adsenseEnabled = true)],
    ['R6', '오너 입력 파일 없음', (f) => (f.owner = null)],
  ]
  for (const [id, what, breakIt] of broken)
    it(`오답: ${what} → ${id} NOT, 전체 NOT READY`, () => {
      const f = structuredClone(allGood())
      breakIt(f)
      const res = judge(f, TODAY)
      expect(res.rows.find((r) => r.id === id).verdict).toBe('NOT')
      expect(res.ready).toBe(false)
      expect(formatReady(res, TODAY)).toMatch(new RegExp(`NOT READY — .*${id}`))
    })

  it('R6·R8은 입력 칸이 MANUAL로 표시된다', () => {
    const rows = judge(allGood(), TODAY).rows
    expect(rows.find((r) => r.id === 'R6').input).toBe('MANUAL')
    expect(rows.find((r) => r.id === 'R8').input).toBe('MANUAL')
  })
})

describe('check:ready 보조 함수', () => {
  it('weekStart는 월요일', () => {
    expect(weekStart('2026-12-08')).toBe('2026-12-07') // 화
    expect(weekStart('2026-12-07')).toBe('2026-12-07') // 월
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // 일
  })

  it('greenStreak: 게이트 전 PR은 세지 않고, 최신부터 연속 초록만 센다', () => {
    const prs = [
      { number: 1, mergedAt: '2026-12-01T00:00:00Z', ci: 'success' },
      { number: 2, mergedAt: '2026-12-10T00:00:00Z', ci: 'failure' },
      { number: 3, mergedAt: '2026-12-11T00:00:00Z', ci: 'success' },
      { number: 4, mergedAt: '2026-12-12T00:00:00Z', ci: 'success' },
      { number: 5, mergedAt: '2026-12-13T00:00:00Z', ci: 'success' },
    ]
    const s = greenStreak(prs, '2026-12-09T00:00:00Z')
    expect(s.streak).toBe(3)
    expect(s.firstReadyAt).toBe('2026-12-13T00:00:00Z')
    expect(greenStreak(prs.slice(0, 4), '2026-12-09T00:00:00Z').streak).toBe(2)
    expect(greenStreak(prs, null).streak).toBe(0)
  })

  it('parseConsistency: 판정 칸이 채워진 줄과 모순 판정을 센다', () => {
    const md = ['요약: 게임 페이지 3쪽 · 모순 게임 0쪽(0건)', '| # | slug | a | b | c | 판정 |', '|---|---|---|---|---|---|', '| 1 | a | 1 | x | 0 | 모순 0 |', '| 2 | b | 1 | x | 0 |  |', '| 3 | c | 1 | x | 0 | 모순 있음 |'].join('\n')
    expect(parseConsistency(md)).toEqual({ rows: 3, contradictions: 0, judged: 2, judgedBad: ['c'] })
  })

  it('실제 진행표(rejection.md)는 ①~⑪ 11줄을 다 읽는다', () => {
    const p = parseProgressTable(readFileSync(path.join(ROOT, 'docs/adsense/2026-12-06-rejection.md'), 'utf8'))
    expect(p.filter((x) => x.present)).toHaveLength(11)
  })
})

describe('check:ready 시간대', () => {
  it('greenStreak은 오프셋이 다른 ISO 시각도 같은 순간으로 비교한다(git %cI +09:00 vs gh mergedAt Z)', () => {
    const prs = [{ number: 1, mergedAt: '2026-12-08T14:30:00Z', ci: 'success' }]
    expect(greenStreak(prs, '2026-12-08T23:00:00+09:00').streak).toBe(1) // = 14:00Z, 머지가 뒤(문자열 비교면 0)
    expect(greenStreak(prs, '2026-12-08T23:30:00+09:00').streak).toBe(1) // = 14:30Z, 같은 순간
    expect(greenStreak(prs, '2026-12-09T00:00:00+09:00').streak).toBe(0) // = 15:00Z, 머지가 앞
  })
})

describe('check:ready R2 ← check:live 연속일(#491)', () => {
  it('liveStreak 결과 그대로: 7일이면 READY, 6일이면 NOT, 근거에 끊긴 날', () => {
    const f = structuredClone(allGood())
    f.live = { streak: 7, from: '2026-01-13', to: '2026-01-19', pendingToday: true, brokenAt: '2026-01-12', brokenReason: 'schedule run 없음' }
    const r = judge(f, TODAY).rows.find((x) => x.id === 'R2')
    expect(r.verdict).toBe('READY')
    expect(r.evidence).toMatch(/KST 연속 7\/7일\(2026-01-13~2026-01-19\) · 오늘 run 전 · 끊긴 날 2026-01-12/)
    f.live = { ...f.live, streak: 6 }
    expect(judge(f, TODAY).rows.find((x) => x.id === 'R2').verdict).toBe('NOT')
    f.live = { streak: null, note: 'gh 조회 실패' }
    expect(judge(f, TODAY).rows.find((x) => x.id === 'R2').verdict).toBe('NOT')
  })
})

// ── D-1209-02 정정(#532) — 정정마다 오답 검사 ──
describe('check:ready 정정 D-1209-02(#532)', async () => {
  const { existsSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readdirSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { execFileSync } = await import('node:child_process')
  const m = await import('./ready.mjs')
  const OUT = path.join(ROOT, 'out')
  const built = existsSync(path.join(OUT, 'guides', 'snake.html'))

  describe('R3 = 새 글 각각의 산문 속 재현 명령 + 경로 존재', () => {
    const exists = (p) => {
      try {
        return statSync(path.join(ROOT, p)).isFile()
      } catch {
        return false
      }
    }
    it('12-06 고정 목록은 24편·중복 없음', () => {
      expect(m.GUIDES_1206).toHaveLength(24)
      expect(new Set(m.GUIDES_1206).size).toBe(24)
    })
    it('산문 속 명령(npx tsx·npx --yes tsx@ver·pnpm·node)을 찾고 끝 문장부호는 경로에서 뺀다', () => {
      const c = m.reproCommands('Reproduce: npx tsx scripts/measure/snake.mts, then compare. Or npx --yes tsx@4.23.15 scripts/measure/check.mts. node scripts/checks/thin.mjs.', exists)
      expect(c.map((x) => x.path)).toEqual(['scripts/measure/snake.mts', 'scripts/measure/check.mts', 'scripts/checks/thin.mjs'])
      expect(c.every((x) => x.exists)).toBe(true)
    })
    it('오답: 새 글 1편의 명령이 없거나 없는 파일이면 그 slug가 근거에 나오고 NOT', () => {
      const old = m.GUIDES_1206.slice(0, 24).map((slug) => ({ slug, text: 'old guide without command' }))
      const fresh = ['a', 'b', 'c', 'd', 'e'].map((slug) => ({ slug, text: `Run npx tsx scripts/measure/snake.mts to reproduce.` }))
      const ok = m.guidesVerdict([...old, ...fresh, { slug: 'f', text: 'npx tsx scripts/measure/reversi.mts' }], exists)
      expect(ok.missing).toEqual([])
      const noCmd = m.guidesVerdict([...old, ...fresh, { slug: 'f', text: 'no command here' }], exists)
      expect(noCmd.missing).toEqual([{ slug: 'f', why: '재현 명령 없음' }])
      const ghost = m.guidesVerdict([...old, ...fresh, { slug: 'f', text: 'npx tsx scripts/measure/없는파일.mts' }], exists)
      expect(ghost.missing[0].slug).toBe('f')
      const f = structuredClone(allGood())
      f.guides = ghost
      const r = judge(f, TODAY).rows.find((x) => x.id === 'R3')
      expect(r.verdict).toBe('NOT')
      expect(r.evidence).toMatch(/빠짐 f\(경로 없음/)
    })
    it.skipIf(!built)('실제 빌드: 30편·새 글 6편 전부 명령·경로 확인 → READY, 사본에서 명령 문장 1개 지우면 그 slug가 NOT', () => {
      const real = m.guidesFacts(OUT)
      expect(real.total).toBeGreaterThanOrEqual(30)
      expect(real.newSlugs.length).toBeGreaterThanOrEqual(6)
      expect(real.missing).toEqual([])
      const dir = mkdtempSync(path.join(tmpdir(), 'ready-r3-'))
      mkdirSync(path.join(dir, 'guides'))
      for (const n of readdirSync(path.join(OUT, 'guides')).filter((x) => x.endsWith('.html'))) copyFileSync(path.join(OUT, 'guides', n), path.join(dir, 'guides', n))
      const snake = readFileSync(path.join(dir, 'guides', 'snake.html'), 'utf8')
      expect(snake).toMatch(/npx tsx scripts\/measure\/snake\.mts/)
      writeFileSync(path.join(dir, 'guides', 'snake.html'), snake.replace(/npx tsx scripts\/measure\/snake\.mts/g, ''))
      expect(m.guidesFacts(dir).missing.map((x) => x.slug)).toEqual(['snake'])
      writeFileSync(path.join(dir, 'guides', 'snake.html'), snake.replace(/scripts\/measure\/snake\.mts/g, 'scripts/measure/없는파일.mts'))
      expect(m.guidesFacts(dir).missing[0]).toMatchObject({ slug: 'snake' })
    })
  })

  describe('R4 = 판정 칸 형식·SHA 무효화·R/L 표식·독립 2인', () => {
    const SHA = 'abc1234'
    const cell = (v, j, mark = 'R', sha = SHA) => `${v} · ${sha} · ${j} · ${mark}`
    const ctx = (changed = new Set(), bottom10 = new Set(['l1', 'l2', 'l3', 'l4', 'l5'])) => ({ changedSince: (sha) => (sha === SHA ? changed : null), bottom10 })
    const sample = (nR = 15, nL = 5, over = {}) => [
      ...Array.from({ length: nR }, (_, i) => ({ slug: `r${i}`, cells: [cell('OK', 'agent-a'), cell('OK', 'agent-b'), ''] })),
      ...Array.from({ length: nL }, (_, i) => ({ slug: `l${i + 1}`, cells: [cell('OK', 'agent-a', 'L'), cell('OK', 'agent-b', 'L'), ''] })),
      ...(over.extra ?? []),
    ]
    it('형식: OK·모순 두 꼴만, 판정자·SHA7·R|L 필수', () => {
      expect(m.parseJudgment('OK · abc1234 · agent-a · R')).toMatchObject({ verdict: 'OK', sha: 'abc1234', judge: 'agent-a', mark: 'R' })
      expect(m.parseJudgment('모순: FAQ가 3판이라 함 · abc1234 · agent-b · L')).toMatchObject({ verdict: '모순', note: 'FAQ가 3판이라 함' })
      for (const bad of ['모순 의심', 'X', 'NG', '보류', '일치함', 'OK', 'OK · abc123 · a · R', 'OK · abc1234 · a · Q', 'ok · abc1234 · a · R']) expect(m.parseJudgment(bad), bad).toBe(null)
    })
    it('정상: R 15 + L 5, 독립 2인 일치 → 20쪽 판정', () => {
      expect(m.evaluateSample(sample(), ctx())).toMatchObject({ judged: 20, R: 15, L: 5, judgedBad: [], invalid: [], stale: [] })
    })
    it("오답: 형식 밖 값('모순 의심'·'X'·'NG'·'보류')은 각각 무효 → 판정으로 안 셈", () => {
      for (const v of ['모순 의심', 'X', 'NG', '보류']) {
        const rows = sample(14, 5, { extra: [{ slug: 'rx', cells: [v, v, ''] }] })
        const e = m.evaluateSample(rows, ctx())
        expect(e.invalid.length, v).toBe(2)
        expect(e.R, v).toBe(14)
      }
    })
    it("오답: 판정 칸에 '일치함'만 20줄 → R4 READY 아님", () => {
      const rows = Array.from({ length: 20 }, (_, i) => ({ slug: `s${i}`, cells: ['일치함', '일치함', ''] }))
      const f = structuredClone(allGood())
      Object.assign(f.consistency, m.evaluateSample(rows, ctx()))
      expect(f.consistency.judged).toBe(0)
      expect(judge(f, TODAY).rows.find((x) => x.id === 'R4').verdict).toBe('NOT')
    })
    it('오답: R 14개면 NOT, L이 하위 10 밖이면 NOT', () => {
      const f = structuredClone(allGood())
      Object.assign(f.consistency, m.evaluateSample(sample(14, 6, {}), ctx(new Set(), new Set(['l1', 'l2', 'l3', 'l4', 'l5', 'l6']))))
      expect(f.consistency.R).toBe(14)
      expect(judge(f, TODAY).rows.find((x) => x.id === 'R4').verdict).toBe('NOT')
      const g = structuredClone(allGood())
      Object.assign(g.consistency, m.evaluateSample(sample(15, 5), ctx(new Set(), new Set(['l1', 'l2', 'l3', 'l4']))))
      expect(g.consistency.lOutside).toEqual(['l5'])
      expect(judge(g, TODAY).rows.find((x) => x.id === 'R4').verdict).toBe('NOT')
    })
    it('오답: 판정 SHA 뒤 본문이 바뀐 쪽은 미판정(그 쪽만), 없는 SHA는 무효', () => {
      const e = m.evaluateSample(sample(), ctx(new Set(['r3'])))
      expect(e.stale).toEqual(['r3'])
      expect(e.R).toBe(14)
      const f = structuredClone(allGood())
      Object.assign(f.consistency, e)
      expect(judge(f, TODAY).rows.find((x) => x.id === 'R4').evidence).toMatch(/미판정\(판정 뒤 본문 바뀜\) r3/)
      expect(m.evaluateSample([{ slug: 'r0', cells: [cell('OK', 'a', 'R', 'deadbee'), cell('OK', 'b', 'R', 'deadbee'), ''] }], ctx()).invalid).toHaveLength(2)
    })
    it('오답: 판정자 1명(같은 이름 2칸)·A/B 불일치에 C 없음 → 미판정, C가 있으면 C 결론, R/L 섞이면 무효', () => {
      expect(m.evaluateSample([{ slug: 'r0', cells: [cell('OK', 'a'), cell('OK', 'a'), ''] }], ctx())).toMatchObject({ judged: 0, pending: ['r0'] })
      expect(m.evaluateSample([{ slug: 'r0', cells: [cell('OK', 'a'), cell('모순: x', 'b'), ''] }], ctx())).toMatchObject({ judged: 0, pending: ['r0'] })
      expect(m.evaluateSample([{ slug: 'r0', cells: [cell('OK', 'a'), cell('모순: x', 'b'), cell('모순: x', 'c')] }], ctx())).toMatchObject({ judged: 1, judgedBad: ['r0'] })
      expect(m.evaluateSample([{ slug: 'r0', cells: [cell('OK', 'a'), cell('OK', 'b', 'L'), ''] }], ctx()).invalid).toEqual(['r0(R/L 표식 불일치)'])
    })
    it('slugsInDiff: 바뀐 줄을 가장 가까운 위 항목에 돌린다(registry·gameIntros 꼴)', () => {
      const oldT = ["export const gamePages = [", "  {", "    slug: 'a',", "    h1: 'A',", "  },", "  {", "    slug: 'b',", "    h1: 'B',", "  },"].join('\n')
      const newT = oldT.replace("h1: 'B'", "h1: 'Bee'")
      expect([...m.slugsInDiff('@@ -8 +8 @@\n', oldT, newT, m.EDITORIAL_SOURCES[0][1])]).toEqual(['b'])
      const intros = "export const GAME_INTROS = {\n  '2048':\n    'x',\n  snake:\n    'y',\n}"
      expect([...m.slugsInDiff('@@ -5 +5 @@\n', intros, intros, m.EDITORIAL_SOURCES[1][1])]).toEqual(['snake'])
    })
    it('실제 표본 파일(consistency-sample.md) = #533 R 15쪽 판정(판정 SHA 기준 결과 고정) → L 0이라 R4 NOT', () => {
      const rows = m.parseSample(readFileSync(path.join(ROOT, 'docs/team/quality/consistency-sample.md'), 'utf8'))
      expect(rows.map((r) => r.slug)).toEqual(['checkers', 'lights-out', 'fizzbeat', 'reversi', 'pyramid', 'stakehouse', 'dominoes', 'kakuro', 'polytap', 'ricochet', 'sprout-sums', 'interlock', 'shadowfit', 'nonogram', 'prospector'])
      // 판정 뒤 본문 변경(SHA 무효화)은 git 상태에 달려 있어 check:ready가 본다. 여기서는 판정 SHA 시점 결과만 고정한다.
      // 판정 SHA는 추출 시드 48f6b5c 하나만 유효(그 밖 SHA = 무효) — git 없이 고정 대응표로 본다. 재판정 PR은 이 SHA·단언값을 함께 바꾼다.
      const e = m.evaluateSample(rows, { changedSince: (sha) => (sha === '48f6b5c' ? new Set() : null), bottom10: new Set() })
      expect(e).toEqual({ judged: 15, judgedBad: ['lights-out', 'nonogram'], R: 15, L: 0, invalid: [], stale: [], pending: [], lOutside: [] })
      const f = structuredClone(allGood())
      Object.assign(f.consistency, e, { sample: true })
      expect(judge(f, TODAY).rows.find((x) => x.id === 'R4').verdict).toBe('NOT')
    })
    it.skipIf(!built)('consistency.mjs --write 뒤에도 표본 판정 파일은 그대로(별도 파일)', () => {
      const p = path.join(ROOT, 'docs/team/quality/consistency-sample.md')
      const before = readFileSync(p, 'utf8')
      const gen = readFileSync(path.join(ROOT, 'docs/team/quality/consistency-116.md'), 'utf8')
      execFileSync('node', [path.join(ROOT, 'scripts/checks/consistency.mjs'), OUT, '--write'], { cwd: ROOT, stdio: 'pipe' })
      expect(readFileSync(p, 'utf8')).toBe(before)
      writeFileSync(path.join(ROOT, 'docs/team/quality/consistency-116.md'), gen) // 생성 파일은 원래대로
    })
  })

  describe('R5 = ⑩ 상태가 충족으로 시작', () => {
    it("오답: ⑩ '미충족' → NOT", () => {
      const f = structuredClone(allGood())
      f.progress = f.progress.map((x) => (x.id === '⑩' ? { ...x, status: '미충족' } : x))
      expect(judge(f, TODAY).rows.find((x) => x.id === 'R5').verdict).toBe('NOT')
    })
  })

  describe('R1 = 게이트 전 CI 제외', () => {
    it('오답: 게이트 전에 끝난 CI run을 가진 PR이 머지되면 연속에서 빠진다(#333 꼴)', () => {
      const since = '2026-12-08T14:00:00.000Z'
      const prs = [
        { number: 1, mergedAt: '2026-12-09T01:00:00Z', ci: 'success', ciAt: '2026-12-09T00:00:00Z' },
        { number: 2, mergedAt: '2026-12-10T01:00:00Z', ci: 'success', ciAt: '2026-12-03T05:00:00Z' }, // 12-03 run
        { number: 3, mergedAt: '2026-12-11T01:00:00Z', ci: 'success', ciAt: '2026-12-11T00:00:00Z' },
        { number: 4, mergedAt: '2026-12-12T01:00:00Z', ci: 'success', ciAt: '2026-12-12T00:00:00Z' },
      ]
      const s = greenStreak(prs, since)
      expect(s.streak).toBe(2)
      expect(s.prs.join(' ')).toMatch(/#2:pre-gate/)
      expect(greenStreak(prs.filter((p) => p.number !== 2), since).streak).toBe(3)
    })
  })

  describe('R7 = GamePageLayout이 import하는 src/components/** 전체 + globals.css + relatedGames.ts + registry slug 추가·삭제', () => {
    const read = (p) => readFileSync(path.join(ROOT, p), 'utf8')
    const exists = (p) => existsSync(path.join(ROOT, p))
    it('감시 파일에 DailyDock·NextRail·GameSwitcher·RelatedGames가 들어 있다', () => {
      const files = m.frameFiles(read, exists)
      for (const f of ['src/components/GamePageLayout.tsx', 'src/components/DailyDock.tsx', 'src/components/NextRail.tsx', 'src/components/GameSwitcher.tsx', 'src/components/RelatedGames.tsx']) expect(files, f).toContain(f)
      expect(m.FRAME_PATHS).toContain('src/app/globals.css')
      expect(m.FRAME_PATHS).toContain('src/lib/games/relatedGames.ts')
    })
    it('componentImports: @/components·상대 경로만, src/lib는 제외', () => {
      const text = "import { A } from '@/components/DailyDock'\nimport { B } from './NextRail'\nimport { C } from '@/lib/games/registry'\nconst D = dynamic(() => import('@/components/GameSwitcher'))"
      expect(m.componentImports('src/components/GamePageLayout.tsx', text, exists)).toEqual(['src/components/DailyDock.tsx', 'src/components/NextRail.tsx', 'src/components/GameSwitcher.tsx'])
    })
    it('오답: registry slug 추가 커밋은 잡고, 문구만 바꾼 커밋은 잡지 않는다(임시 git 저장소)', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'ready-r7-'))
      const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      git('init', '-q')
      git('config', 'user.email', 't@example.invalid')
      git('config', 'user.name', 't')
      mkdirSync(path.join(dir, 'src/lib/games'), { recursive: true })
      const reg = (slugs, h1 = 'A') => `export const gamePages = [\n${slugs.map((s) => `  {\n    slug: '${s}',\n    h1: '${h1}',\n  },`).join('\n')}\n]\n`
      const commit = (text, msg, date) => {
        writeFileSync(path.join(dir, m.REGISTRY_PATH), text)
        git('add', '-A')
        execFileSync('git', ['commit', '-q', '-m', msg], { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } })
      }
      commit(reg(['a', 'b']), 'init', '2026-12-01T00:00:00Z')
      commit(reg(['a', 'b', 'c']), 'add slug c', '2026-12-05T00:00:00Z')
      commit(reg(['a', 'b', 'c'], 'Alpha'), 'copy only', '2026-12-08T00:00:00Z')
      const run = (cmd, a) => execFileSync(cmd, a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      const last = m.lastSlugChange(run)
      expect(last.subject).toBe('add slug c')
      expect(Date.parse(last.at)).toBe(Date.parse('2026-12-05T00:00:00Z'))
      commit(reg(['a', 'c'], 'Alpha'), 'remove slug b', '2026-12-09T00:00:00Z')
      expect(m.lastSlugChange(run).subject).toBe('remove slug b')
    })
  })
})

// ── D-1210-08 정정(#611) — R1 게이트 뒤 전체 이력 · R6·R7 KST 날짜 ──
describe('check:ready 정정 D-1210-08(#611)', async () => {
  const m = await import('./ready.mjs')
  const SINCE = '2026-12-08T14:00:00.000Z'
  const at = (base, minutes) => new Date(Date.parse(base) + minutes * 60_000).toISOString()

  /**
   * gh 대역: `pr list`는 gh 기본처럼 생성 순(번호 큰 것 먼저)으로 정렬한 뒤 --search merged:>=D(UTC 날짜)와 --limit을 적용한다.
   * `run list`는 최신 먼저, --commit·--created >=D·--limit을 적용한다. 받은 인자는 calls에 남는다.
   */
  function fakeGh({ prs, runs }) {
    const calls = []
    const run = (cmd, args) => {
      calls.push([cmd, ...args])
      const opt = (k) => {
        const i = args.indexOf(k)
        return i >= 0 ? args[i + 1] : undefined
      }
      if (cmd !== 'gh') throw new Error(`gh 아님: ${cmd}`)
      if (args[0] === 'pr' && args[1] === 'list') {
        let list = [...prs].sort((a, b) => b.number - a.number)
        const d = opt('--search')?.match(/merged:>=(\d{4}-\d{2}-\d{2})/)?.[1]
        if (d) list = list.filter((p) => p.mergedAt.slice(0, 10) >= d)
        return JSON.stringify(list.slice(0, Number(opt('--limit') ?? 30)).map(({ number, mergedAt, headRefOid }) => ({ number, mergedAt, headRefOid })))
      }
      if (args[0] === 'run' && args[1] === 'list') {
        let list = [...runs].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        if (opt('--commit')) list = list.filter((r) => r.headSha === opt('--commit'))
        const c = opt('--created')?.match(/^>=(\d{4}-\d{2}-\d{2})$/)?.[1]
        if (c) list = list.filter((r) => r.createdAt.slice(0, 10) >= c)
        return JSON.stringify(list.slice(0, Number(opt('--limit') ?? 20)).map((r) => ({ ...r, status: r.status ?? 'completed' })))
      }
      throw new Error(`예상 밖 gh 호출: ${args.join(' ')}`)
    }
    return { run, calls }
  }
  /** PR 하나 + 그 head의 ci.yml run 하나. ciAt 기본 = 머지 10분 전 */
  const pr = (number, mergedAt, ci = 'success', ciAt = at(mergedAt, -10)) => ({ number, mergedAt, headRefOid: `sha${number}`, ci, ciAt })
  const world = (list) => fakeGh({ prs: list, runs: list.map((p) => ({ headSha: p.headRefOid, conclusion: p.ci, createdAt: p.ciAt })) })
  /** 새 번호 n건: #500부터 번호·머지 순이 같다(1시간 간격) */
  const fresh = (n, start, from = 500) => Array.from({ length: n }, (_, i) => pr(from + i, at(start, i * 60)))

  describe('R1 = 게이트 뒤 전체 이력(생성 순 20건 창 아님)', () => {
    it('오답: 옛 번호가 창 밖에서 가장 늦게 빨강으로 머지되면 연속이 끊긴다(#333 꼴, 이력 23건)', () => {
      const list = [...fresh(22, '2026-12-09T00:00:00Z'), pr(333, '2026-12-10T05:00:00Z', 'failure')]
      const s = m.greenStreak(m.mergedPrCi(SINCE, world(list).run), SINCE)
      expect(s.considered).toBe(23)
      expect(s.streak).toBe(0)
      expect(s.firstReadyAt).toBeNull()
      expect(s.prs).toEqual(['#333:failure'])
    })

    it('오답: 옛 번호의 CI가 게이트 전 run이면(pre-gate) 늦게 머지돼도 연속이 끊긴다', () => {
      const list = [...fresh(22, '2026-12-09T00:00:00Z'), pr(451, '2026-12-10T05:00:00Z', 'success', '2026-12-03T05:00:00Z')]
      const s = m.greenStreak(m.mergedPrCi(SINCE, world(list).run), SINCE)
      expect(s.streak).toBe(0)
      expect(s.prs).toEqual(['#451:pre-gate'])
    })

    it('첫 충족 = 게이트 뒤 전체 이력의 세 번째 초록 — 옛 번호 3건이 먼저 머지되고 새 번호 21건이 뒤따라도 그대로', () => {
      const old = [pr(331, '2026-12-08T15:00:00Z'), pr(332, '2026-12-08T15:30:00Z'), pr(334, '2026-12-08T15:46:00Z')]
      const list = [...old, ...fresh(21, '2026-12-09T00:00:00Z')]
      const s = m.greenStreak(m.mergedPrCi(SINCE, world(list).run), SINCE)
      expect(s.considered).toBe(24)
      expect(s.streak).toBe(24)
      expect(s.firstReadyAt).toBe('2026-12-08T15:46:00Z')
    })

    it('초록 20건을 더 붙여도 첫 충족 시각은 밀리지 않는다', () => {
      const old = [pr(331, '2026-12-08T15:00:00Z'), pr(332, '2026-12-08T15:30:00Z'), pr(334, '2026-12-08T15:46:00Z')]
      const before = m.greenStreak(m.mergedPrCi(SINCE, world([...old, ...fresh(5, '2026-12-09T00:00:00Z')]).run), SINCE)
      const after = m.greenStreak(m.mergedPrCi(SINCE, world([...old, ...fresh(25, '2026-12-09T00:00:00Z')]).run), SINCE)
      expect(before.firstReadyAt).toBe('2026-12-08T15:46:00Z')
      expect(after.firstReadyAt).toBe(before.firstReadyAt)
      expect(after.streak).toBe(28)
    })

    it('게이트 전 머지는 이력에 넣지 않고, 게이트 날짜 앞 UTC 하루까지 넓혀 조회한다(시간대 경계에서 빠짐 0)', () => {
      const list = [pr(100, '2026-12-08T13:59:00Z'), pr(101, '2026-12-08T14:00:00Z'), ...fresh(3, '2026-12-09T00:00:00Z')]
      const g = world(list)
      const got = m.mergedPrCi(SINCE, g.run)
      expect(got.map((p) => p.number).sort((a, b) => a - b)).toEqual([101, 500, 501, 502])
      const prCall = g.calls.find((c) => c[1] === 'pr')
      expect(prCall[prCall.indexOf('--search') + 1]).toMatch(/^merged:>=2026-12-0[1-7]$/)
    })

    it('오답: 조회 상한에 닿으면(잘림 가능) 조용히 세지 않고 실패한다', () => {
      const list = fresh(1000, '2026-12-09T00:00:00Z', 2000)
      expect(() => m.mergedPrCi(SINCE, world(list).run)).toThrow(/잘림/)
    })

    it('CI run은 한 번에 받아 head SHA로 잇고, 거기 없는 head만 따로 조회한다(같은 결론)', () => {
      const list = fresh(4, '2026-12-09T00:00:00Z')
      const runs = list.map((p) => ({ headSha: p.headRefOid, conclusion: 'success', createdAt: p.ciAt }))
      runs.push({ headSha: 'sha501', conclusion: 'failure', createdAt: at(list[1].ciAt, 5) }) // 같은 head 재실행 — 최신이 이긴다
      runs[3] = { headSha: 'sha503', conclusion: 'success', createdAt: '2026-10-01T00:00:00Z' } // 일괄 창(게이트 -30일) 밖
      const g = fakeGh({ prs: list, runs })
      const got = Object.fromEntries(m.mergedPrCi(SINCE, g.run).map((p) => [p.number, p.ci]))
      expect(got).toEqual({ 500: 'success', 501: 'failure', 502: 'success', 503: 'success' })
      const perCommit = g.calls.filter((c) => c.includes('--commit')).map((c) => c[c.indexOf('--commit') + 1])
      expect(perCommit).toEqual(['sha503'])
    })
  })

  describe('R6·R7 날짜 = KST', () => {
    const v = (f, today = TODAY) => judge(f, today).rows
    it('오답: R6 기준일은 R1 첫 충족의 KST 날짜(15:46Z = KST 다음 날) → +10일 전 측정은 NOT', () => {
      const f = structuredClone(allGood())
      f.ciStreak.firstReadyAt = '2025-12-20T15:46:00Z' // KST 12-21 00:46
      f.owner.fields['측정일'] = '2025-12-30' // UTC로 자르면 12-20+10 = 12-30 → 통과(틀림)
      expect(v(f).find((r) => r.id === 'R6').verdict).toBe('NOT')
      expect(v(f).find((r) => r.id === 'R6').evidence).toMatch(/R1 2025-12-21\+10일 = 2025-12-31/)
      f.owner.fields['측정일'] = '2025-12-31'
      expect(v(f).find((r) => r.id === 'R6').verdict).toBe('READY')
    })
    it('R6 경계: KST 23:59(14:59Z)는 같은 날', () => {
      const f = structuredClone(allGood())
      f.ciStreak.firstReadyAt = '2025-12-20T14:59:00Z'
      f.owner.fields['측정일'] = '2025-12-30'
      expect(v(f).find((r) => r.id === 'R6').verdict).toBe('READY')
    })
    it('오답: R7 마지막 커밋은 커밋한 사람 시간대가 아니라 KST 날짜로 센다(c9e0184 꼴 -08:00)', () => {
      const f = structuredClone(allGood())
      f.frameLastCommit = '2026-01-13T08:15:00-08:00' // KST 01-14 01:15 → 01-20까지 6일
      const r = v(f).find((x) => x.id === 'R7')
      expect(r.verdict).toBe('NOT')
      expect(r.evidence).toMatch(/마지막 2026-01-14\(6일 전/)
    })
    it('오답: R7 UTC 15:00 = KST 다음 날 00:00', () => {
      const f = structuredClone(allGood())
      f.frameLastCommit = '2026-01-13T15:00:00Z'
      expect(v(f).find((x) => x.id === 'R7').verdict).toBe('NOT')
      f.frameLastCommit = '2026-01-13T23:59:00+09:00'
      expect(v(f).find((x) => x.id === 'R7').verdict).toBe('READY')
    })
  })
})
