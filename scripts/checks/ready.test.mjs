// check:ready(#513, D-1208-02 R1~R8) 판정 함수: 기준값 하드코딩 대조 + 오답 검사(한 줄이라도 모자라면 NOT READY, 오너 입력 없으면 그 줄 NOT).
import { readFileSync } from 'node:fs'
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
    guides: { total: 30, withCommand: 6 },
    consistency: { rows: 116, contradictions: 0, judged: 20, judgedBad: [] },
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
