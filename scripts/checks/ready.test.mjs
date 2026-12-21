// check:ready 판정 함수: 기준값 하드코딩 대조 + 오답 검사.
// 재신청 판정 = G1~G3(D-1212-01 ③, #645) + R8(폐기 오너 승인 대기, D-1212-02) — 하나라도 모자라면 NOT READY, 오너 입력 없으면 그 관문 NOT.
// R1~R7(#513, D-1208-02)은 계산 그대로 참고 표에 남는다. R1~R4·R7은 보고용 — 판정 칸 '비활성 — D-1212-01', 계산값은 computed.
// 오답 검사: 비활성 줄을 일부러 깨도 READY가 그대로여야 하고(막지 않음), 계산값은 여전히 NOT이어야 한다(검사 코드가 살아 있음).
//   G1·G2 입력 오류(오늘 뒤 날짜 줄이 하나라도 있음·칸 빠짐·색인 > sitemap·노출 모순)와 G3 확인일 기한, --today 형식 오류는 READY가 되면 안 된다.
import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { gscRows } from '../metrics-breakdown.mjs'
import {
  DISABLED_ROWS,
  DISABLED_VERDICT,
  FRAME_PATHS,
  PENDING_LABEL,
  PENDING_ROWS,
  READY_RULES,
  REAPPLY_RULES,
  SAMPLE_KEYS,
  formatReady,
  greenStreak,
  judge,
  judgeLegacy,
  parseConsistency,
  parseOwnerInputs,
  parseProgressTable,
  weekStart,
} from './ready.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const TODAY = '2026-01-20'
const GSC_HEAD = '| 입력일(KST) | 색인 | sitemap URL | 노출(7일) | 노출>0 일수(7일) | 클릭(7일) | 메모 |\n|---|---:|---:|---:|---:|---:|---|\n'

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
        `- ${SAMPLE_KEYS.pages}: 20`,
        `- ${SAMPLE_KEYS.defects}: 0`,
        `- ${SAMPLE_KEYS.date}: 2026-01-10`,
      ].join('\n'),
    ),
    frameLastCommit: '2026-01-10T00:00:00Z',
    adsenseEnabled: false,
    // gsc.md 줄(gscRows 꼴) — 색인 100/153(65%) · 노출>0 7/7일, 오늘(01-20) 기준 1일 전 입력
    gscRows: gscRows(`${GSC_HEAD}| 2026-01-19 | 100 | 153 | 420 | 7 | 9 | |\n`),
  }
}
const verdicts = (f, today = TODAY) => Object.fromEntries(judge(f, today).rows.map((r) => [r.id, r.verdict]))
/** 줄의 계산값 — 비활성 줄은 computed, 나머지는 verdict */
const computedOf = (f, id, today = TODAY) => {
  const r = judge(f, today).rows.find((x) => x.id === id)
  return r.computed ?? r.verdict
}
const gate = (f, id, today = TODAY) => judge(f, today).gates.find((g) => g.id === id)
/** gsc.md 줄 글 → facts.gscRows */
const gscOf = (...lines) => gscRows(GSC_HEAD + lines.join('\n') + '\n')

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

  it('REAPPLY_RULES는 D-1212-01 ③ 값과 정확히 같고 얼어 있다 · 비활성 줄은 R1~R4·R7, 오너 승인 대기 줄은 R8 정확히', () => {
    expect({ ...REAPPLY_RULES }).toStrictEqual({ indexShareMin: 0.5, impressionDays: 7, sampleMin: 20, sampleDefectsMax: 0, sampleMaxAgeDays: 14 })
    expect(Object.isFrozen(REAPPLY_RULES)).toBe(true)
    expect([...DISABLED_ROWS]).toEqual(['R1', 'R2', 'R3', 'R4', 'R7'])
    expect(Object.isFrozen(DISABLED_ROWS)).toBe(true)
    expect(DISABLED_VERDICT).toBe('비활성 — D-1212-01')
    expect([...PENDING_ROWS]).toEqual(['R8'])
    expect(Object.isFrozen(PENDING_ROWS)).toBe(true)
    expect(PENDING_LABEL).toMatch(/^오너 승인 대기/)
  })

  it('오너 입력 템플릿(docs/adsense/owner-inputs.md)은 키를 다 갖고 값은 비어 있다 → G3·R6·R8 NOT', () => {
    const o = parseOwnerInputs(readFileSync(path.join(ROOT, 'docs/adsense/owner-inputs.md'), 'utf8'))
    for (const k of ['측정일', '색인율(%)', '크롤링됨-색인 안 됨(개)', '샌드랩 신청일', '재심사 버튼 활성', '자동 광고 꺼짐', SAMPLE_KEYS.pages, SAMPLE_KEYS.defects, SAMPLE_KEYS.date]) expect(o.fields[k], k).toBe('')
    expect(o.inspections).toEqual([])
    const f = { ...allGood(), owner: o }
    const v = verdicts(f)
    expect(v.R6).toBe('NOT')
    expect(v.R8).toBe('NOT')
    expect(gate(f, 'R8').verdict).toBe('NOT')
    expect(gate(f, 'G3').verdict).toBe('NOT')
    expect(gate(f, 'G3').evidence).toMatch(/^오너 입력 없음: 사람 표본 쪽 수·결함 수·확인일 — 카드 #644 검수 표/)
    expect(formatReady(judge(f, TODAY), TODAY)).toMatch(/^NOT READY — 2\/4 충족, 남은 관문 G3 R8$/m)
  })

  it("실제 GSC 입력표(docs/daily/seo/gsc.md)가 비어 있으면 G1·G2 '오너 입력 없음' → NOT READY", () => {
    const f = { ...allGood(), gscRows: gscRows(readFileSync(path.join(ROOT, 'docs/daily/seo/gsc.md'), 'utf8')) }
    expect(f.gscRows).toEqual([])
    for (const id of ['G1', 'G2']) {
      expect(gate(f, id).verdict, id).toBe('NOT')
      expect(gate(f, id).evidence, id).toBe('오너 입력 없음 — docs/daily/seo/gsc.md에 한 줄')
    }
    expect(formatReady(judge(f, TODAY), TODAY)).toMatch(/^NOT READY — 2\/4 충족, 남은 관문 G1 G2$/m)
  })
})

describe('check:ready 판정(#513 → D-1212-01 ③ G1~G3 + R8 오너 승인 대기, #645)', () => {
  it('전부 충족이면 READY — G1~G3·R8 READY, 비활성 줄은 판정 칸 비활성·계산 READY, R5·R6 READY', () => {
    const res = judge(allGood(), TODAY)
    expect(res.gates.map((g) => [g.id, g.verdict])).toEqual([['G1', 'READY'], ['G2', 'READY'], ['G3', 'READY'], ['R8', 'READY']])
    expect(res.gates.find((g) => g.id === 'R8').pending).toBe(PENDING_LABEL)
    expect(res.rows.map((r) => r.verdict)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8'].map((id) => (DISABLED_ROWS.includes(id) ? DISABLED_VERDICT : 'READY')))
    expect(res.rows.filter((r) => r.computed).map((r) => r.computed)).toEqual(Array(5).fill('READY'))
    expect(judgeLegacy(allGood(), TODAY).rows.map((r) => r.verdict)).toEqual(Array(8).fill('READY'))
    expect(res.ready).toBe(true)
    const out = formatReady(res, TODAY)
    expect(out).toMatch(/^READY — G1·G2·G3·R8 전부 충족/m)
    expect(out).toMatch(/^\| G1 \| GSC 색인 ≥ sitemap URL 50% \| READY \| MANUAL \| 색인 100\/153 sitemap URL = 65\.4%\/≥50% — 2026-01-19 입력 \|$/m)
    expect(out).toMatch(/^\| R8 \| .* — 오너 승인 대기 — 폐기 제안\(D-1212-01\), 승인 전 판정 유지 \| READY \| MANUAL \| /m)
    expect(out).toMatch(/^\| R1 \| .* \| 비활성 — D-1212-01 \| 자동 \| 계산 READY · /m)
  })

  it('오답(막지 않음): R1~R4·R7을 한꺼번에 깨도 재신청 판정은 READY, 각 줄은 비활성·계산 NOT으로 보인다', () => {
    const f = structuredClone(allGood())
    f.ciGates = ['①', '②', '④']
    f.live = { streak: 0 }
    f.guides = { total: 29, newSlugs: [], missing: [] }
    f.consistency.judged = 3
    f.frameLastCommit = '2026-01-19T00:00:00Z'
    const res = judge(f, TODAY)
    expect(res.ready).toBe(true)
    for (const id of DISABLED_ROWS) {
      const r = res.rows.find((x) => x.id === id)
      expect(r.verdict, id).toBe(DISABLED_VERDICT)
      expect(r.computed, id).toBe('NOT')
    }
    expect(judgeLegacy(f, TODAY).ready).toBe(false) // 옛 판정이었다면 막았다
    const out = formatReady(res, TODAY)
    expect(out).toMatch(/^READY — G1·G2·G3·R8 전부 충족/m)
    for (const id of DISABLED_ROWS) expect(out).toMatch(new RegExp(`^\\| ${id} \\| .* \\| 비활성 — D-1212-01 \\| [^|]+ \\| 계산 NOT · `, 'm'))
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
  ]
  // 끈 관문(R1~R4·R7)은 계산 NOT + 판정 칸 비활성 + 재신청 판정 READY 그대로. R5·R6은 참고 줄이라 NOT으로 보이지만 판정 밖.
  for (const [id, what, breakIt] of broken)
    it(`오답: ${what} → ${id} 계산 NOT${DISABLED_ROWS.includes(id) ? '(비활성)' : '(참고)'}, 재신청 판정은 READY 그대로`, () => {
      const f = structuredClone(allGood())
      breakIt(f)
      const res = judge(f, TODAY)
      const r = res.rows.find((x) => x.id === id)
      expect(r.computed ?? r.verdict).toBe('NOT')
      expect(r.verdict).toBe(DISABLED_ROWS.includes(id) ? DISABLED_VERDICT : 'NOT')
      expect(judgeLegacy(f, TODAY).ready).toBe(false)
      expect(res.ready).toBe(true)
      expect(formatReady(res, TODAY)).toMatch(/^READY — G1·G2·G3·R8 전부 충족/m)
    })

  // R8은 폐기가 오너 승인 대기라 판정에 그대로(D-1212-02) — 시점·버튼·자동 광고·adsenseEnabled 어느 하나라도 NOT이면 NOT READY.
  const brokenR8 = [
    ['샌드랩 신청 주 +1주(오늘 01-20 주 < 01-12 주 +2주)', (f) => (f.owner.fields['샌드랩 신청일'] = '2026-01-12')],
    ['재심사 버튼 비활성', (f) => (f.owner.fields['재심사 버튼 활성'] = '아니오')],
    ['자동 광고 꺼짐 아니오', (f) => (f.owner.fields['자동 광고 꺼짐'] = '아니오')],
    ['adsenseEnabled true', (f) => (f.adsenseEnabled = true)],
  ]
  for (const [what, breakIt] of brokenR8)
    it(`오답: ${what} → R8 NOT(오너 승인 대기), 재신청 NOT READY`, () => {
      const f = structuredClone(allGood())
      breakIt(f)
      const res = judge(f, TODAY)
      expect(res.gates.find((g) => g.id === 'R8')).toMatchObject({ verdict: 'NOT', pending: PENDING_LABEL })
      expect(res.rows.find((r) => r.id === 'R8').verdict).toBe('NOT')
      expect(res.ready).toBe(false)
      expect(formatReady(res, TODAY)).toMatch(/^NOT READY — 3\/4 충족, 남은 관문 R8$/m)
    })

  it('오답: 오너 입력 파일 없음 → R6·R8 NOT, G3 오너 입력 없음 → NOT READY', () => {
    const f = structuredClone(allGood())
    f.owner = null
    const res = judge(f, TODAY)
    expect(computedOf(f, 'R6')).toBe('NOT')
    expect(gate(f, 'R8').verdict).toBe('NOT')
    expect(gate(f, 'G3').evidence).toMatch(/^오너 입력 없음: 사람 표본 owner-inputs\.md 없음/)
    expect(res.ready).toBe(false)
    expect(formatReady(res, TODAY)).toMatch(/^NOT READY — 2\/4 충족, 남은 관문 G3 R8$/m)
  })

  const brokenGates = [
    ['G1', '색인 76/153 = 49.7%', (f) => (f.gscRows[0].index = 76), /색인 76\/153 sitemap URL = 49\.7%\/≥50%/],
    ['G1', 'sitemap URL 칸 모름(-)', (f) => (f.gscRows = gscOf('| 2026-01-19 | 100 | - | 420 | 7 | 9 | |')), /^오너 입력 없음: 색인·sitemap URL 칸\(2026-01-19 줄\)/],
    ['G1', 'GSC 입력 없음', (f) => (f.gscRows = []), /^오너 입력 없음 — docs\/daily\/seo\/gsc\.md에 한 줄$/],
    ['G1', '입력 8일 전(이번 주 입력 없음)', (f) => (f.gscRows[0].date = '2026-01-12'), /^색인 100\/153 .* — 오너 입력 없음\(이번 주\) · 마지막 2026-01-12 입력$/],
    ['G2', '노출>0 6/7일', (f) => (f.gscRows[0].impressionDays = 6), /^노출>0 6\/7일 · 노출\(7일\) 420/],
    ['G2', '노출>0 일수 칸 모름', (f) => (f.gscRows = gscOf('| 2026-01-19 | 100 | 153 | 420 | - | 9 | |')), /^오너 입력 없음: 노출>0 일수 칸/],
    ['G2', '입력 8일 전(이번 주 입력 없음)', (f) => (f.gscRows[0].date = '2026-01-12'), /오너 입력 없음\(이번 주\)/],
    ['G3', '결함 1', (f) => (f.owner.fields[SAMPLE_KEYS.defects] = '1'), /^사람 표본 20\/≥20쪽 · 결함 1\/≤0/],
    ['G3', '표본 19쪽', (f) => (f.owner.fields[SAMPLE_KEYS.pages] = '19'), /^사람 표본 19\/≥20쪽/],
    ['G3', '결함 수 칸 빔', (f) => (f.owner.fields[SAMPLE_KEYS.defects] = ''), /^오너 입력 없음: 사람 표본 결함 수/],
    ['G3', '결함 수가 숫자 아님(\'0개\')', (f) => (f.owner.fields[SAMPLE_KEYS.defects] = '0개'), /^오너 입력 없음: 사람 표본 결함 수/],
    ['G3', '확인일 빔', (f) => (f.owner.fields[SAMPLE_KEYS.date] = ''), /^오너 입력 없음: 사람 표본 확인일/],
    ['G3', '확인일 형식 틀림(2026/01/10)', (f) => (f.owner.fields[SAMPLE_KEYS.date] = '2026/01/10'), /^입력 오류: 확인일 '2026\/01\/10' 형식\(YYYY-MM-DD\) 아님/],
    ['G3', '확인일 오늘 뒤(연도 오타 2027-01-10)', (f) => (f.owner.fields[SAMPLE_KEYS.date] = '2027-01-10'), /^입력 오류: 확인일 2027-01-10 오늘 뒤 날짜/],
    ['G3', '확인일 15일 전(기한 14일)', (f) => (f.owner.fields[SAMPLE_KEYS.date] = '2026-01-05'), /확인일 2026-01-05\(15일 전\/≤14일 — 다시 확인\)/],
  ]
  for (const [id, what, breakIt, ev] of brokenGates)
    it(`오답: ${what} → ${id} NOT, 재신청 NOT READY`, () => {
      const f = structuredClone(allGood())
      breakIt(f)
      const res = judge(f, TODAY)
      const g = res.gates.find((x) => x.id === id)
      expect(g.verdict).toBe('NOT')
      expect(g.evidence).toMatch(ev)
      expect(res.ready).toBe(false)
      expect(formatReady(res, TODAY)).toMatch(new RegExp(`^NOT READY — .*${id}`, 'm'))
    })

  // 리뷰 ②(#652) 재현 입력 — gsc.md 글 그대로 gscRows로 읽어 판정한다. 어느 줄도 READY를 만들면 안 된다.
  describe("G1·G2 '입력 오류' 줄은 READY가 되지 않는다(#652 리뷰 ②)", () => {
    const both = (f) => ['G1', 'G2'].map((id) => gate(f, id))
    // 오늘 뒤 날짜 줄이 하나라도 있으면 G1·G2 입력 오류 NOT(#652 재리뷰 ② 결정 — 건너뛰지 않는다. 연도 오타 줄이 실제 최신 입력일 수 있다).
    it('오답: 미래 날짜 줄(연도 오타, 좋은 값) + 실제 최신 줄(나쁜 값) → G1·G2 입력 오류 NOT, 근거에 문제 줄', () => {
      const f = { ...allGood(), gscRows: gscOf('| 2027-01-15 | 80 | 152 | 30 | 7 | 1 | 연도 오타 |', '| 2026-01-19 | 10 | 152 | 0 | 0 | 0 | |') }
      for (const g of both(f)) {
        expect(g.verdict, g.id).toBe('NOT')
        expect(g.evidence, g.id).toBe('입력 오류: 2027-01-15 줄 오늘(2026-01-20) 뒤 날짜 — docs/daily/seo/gsc.md에서 고친다')
      }
      expect(gate(f, 'G1').evidence).not.toMatch(/^색인 /)
      expect(judge(f, TODAY).ready).toBe(false)
    })
    it('오답: 실제 최신 줄이 충족이어도 미래 날짜 줄(연도 오타)이 있으면 G1·G2 입력 오류 NOT — 날짜를 고치면 READY', () => {
      const f = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 100 | 153 | 420 | 7 | 9 | |', '| 2027-01-15 | 10 | 152 | 0 | 0 | 0 | 연도 오타 |') }
      for (const g of both(f)) expect(g.verdict, g.id).toBe('NOT')
      expect(gate(f, 'G1').evidence).toBe('입력 오류: 2027-01-15 줄 오늘(2026-01-20) 뒤 날짜 — docs/daily/seo/gsc.md에서 고친다')
      expect(judge(f, TODAY).ready).toBe(false)
      // 리뷰 ② 재현(today 2026-12-20): 6일 전 좋은 줄 + 2027 오타 줄(노출 0) → NOT
      const r = { ...allGood(), gscRows: gscOf('| 2026-12-14 | 80 | 152 | 30 | 7 | 1 | |', '| 2027-12-19 | 10 | 152 | 0 | 0 | 0 | 오타 |') }
      for (const g of both(r)) expect(g.verdict, g.id).toBe('NOT')
      expect(judge({ ...r, owner: parseOwnerInputs(`- ${SAMPLE_KEYS.pages}: 20\n- ${SAMPLE_KEYS.defects}: 0\n- ${SAMPLE_KEYS.date}: 2026-12-19`) }, '2026-12-20').gates.slice(0, 2).map((g) => g.verdict)).toEqual(['NOT', 'NOT'])
      // 오너가 오타 날짜를 고치면(2027 → 2026) 풀린다
      const fixed = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 100 | 153 | 420 | 7 | 9 | |', '| 2026-01-15 | 10 | 152 | 0 | 0 | 0 | 고침 |') }
      for (const g of both(fixed)) expect(g.verdict, g.id).toBe('READY')
    })
    it('오답: 미래 날짜 줄만 있으면 입력 오류로 NOT', () => {
      const f = { ...allGood(), gscRows: gscOf('| 2027-01-15 | 80 | 152 | 30 | 7 | 1 | |') }
      for (const g of both(f)) expect(g.evidence, g.id).toMatch(/^입력 오류: 2027-01-15 줄 오늘\(2026-01-20\) 뒤 날짜 — docs\/daily\/seo\/gsc\.md에서 고친다$/)
      for (const g of both(f)) expect(g.verdict, g.id).toBe('NOT')
    })
    it('오답: 색인 > sitemap URL(400/152 = 263%) → 입력 오류로 G1·G2 NOT', () => {
      const f = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 400 | 152 | 30 | 7 | 1 | |') }
      for (const g of both(f)) {
        expect(g.verdict, g.id).toBe('NOT')
        expect(g.evidence, g.id).toBe('입력 오류: 색인 400 > sitemap URL 152(2026-01-19 줄) — docs/daily/seo/gsc.md에서 고친다')
      }
    })
    it('오답: 칸이 빠진 줄(sitemap 칸 누락 → 80/30 = 266.7%로 읽힘) → 입력 오류로 G1·G2 NOT', () => {
      const f = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 80 | 30 | 7 | 1 | |') }
      expect(f.gscRows[0].cells).toBe(5)
      for (const g of both(f)) {
        expect(g.verdict, g.id).toBe('NOT')
        expect(g.evidence, g.id).toMatch(/^입력 오류: 칸 수 5\/6 · 색인 80 > sitemap URL 30\(2026-01-19 줄\)/)
      }
    })
    it('오답: 메모 칸을 통째로 뺀 줄도 칸 수 오류(어느 칸이 빠졌는지 모름)', () => {
      const f = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 100 | 153 | 420 | 7 | 9 |') }
      for (const g of both(f)) expect(g.evidence, g.id).toMatch(/^입력 오류: 칸 수 5\/6/)
    })
    it('오답: 노출(7일) 0인데 노출>0 일수 7(모순) · 노출>0 일수 8 → 입력 오류로 NOT', () => {
      const a = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 100 | 153 | 0 | 7 | 0 | |') }
      for (const g of both(a)) expect(g.evidence, g.id).toMatch(/^입력 오류: 노출 0 < 노출>0 일수 7/)
      const b = { ...allGood(), gscRows: gscOf('| 2026-01-19 | 100 | 153 | 420 | 8 | 9 | |') }
      for (const g of both(b)) expect(g.evidence, g.id).toMatch(/^입력 오류: 노출>0 일수 8 > 7/)
      expect(judge(a, TODAY).ready).toBe(false)
      expect(judge(b, TODAY).ready).toBe(false)
    })
  })

  it('경계: 색인 정확히 50%(76/152)·GSC 입력 7일 전·사람 확인 14일 전은 READY, 노출>0 7/7일은 READY', () => {
    const f = structuredClone(allGood())
    f.gscRows = gscOf('| 2026-01-13 | 76 | 152 | 420 | 7 | 9 | |')
    f.owner.fields[SAMPLE_KEYS.date] = '2026-01-06'
    expect(gate(f, 'G1').verdict).toBe('READY')
    expect(gate(f, 'G2').verdict).toBe('READY')
    expect(gate(f, 'G3').evidence).toMatch(/확인일 2026-01-06\(14일 전\/≤14일\)/)
    expect(judge(f, TODAY).ready).toBe(true)
    f.owner.fields[SAMPLE_KEYS.date] = TODAY // 오늘 확인 = 0일 전
    expect(gate(f, 'G3').verdict).toBe('READY')
  })

  it('R6·R8·G1~G3은 입력 칸이 MANUAL로 표시된다', () => {
    const res = judge(allGood(), TODAY)
    expect(res.rows.find((r) => r.id === 'R6').input).toBe('MANUAL')
    expect(res.rows.find((r) => r.id === 'R8').input).toBe('MANUAL')
    expect(res.gates.map((g) => g.input)).toEqual(['MANUAL', 'MANUAL', 'MANUAL', 'MANUAL'])
  })

  it("오답: today 형식이 틀리면(2026/01/20) 판정하지 않는다 — judge는 throw, CLI --today는 exit 2", () => {
    for (const bad of ['2026/01/20', '2026-1-20', '', '2026-13-01']) expect(() => judge(allGood(), bad), bad).toThrow(/today 형식/)
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/checks/ready.mjs'), '--today=2026/12/20', '--no-gh', '--no-test'], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status).toBe(2)
    expect(r.stderr).toMatch(/--today 형식이 YYYY-MM-DD가 아님: '2026\/12\/20'/)
    expect(r.stdout).toBe('')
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
  it('liveStreak 결과 그대로(계산값, 판정 칸은 비활성): 7일이면 READY, 6일이면 NOT, 근거에 끊긴 날', () => {
    const f = structuredClone(allGood())
    f.live = { streak: 7, from: '2026-01-13', to: '2026-01-19', pendingToday: true, brokenAt: '2026-01-12', brokenReason: 'schedule run 없음' }
    const r = judge(f, TODAY).rows.find((x) => x.id === 'R2')
    expect(r.verdict).toBe(DISABLED_VERDICT)
    expect(r.computed).toBe('READY')
    expect(r.evidence).toMatch(/KST 연속 7\/7일\(2026-01-13~2026-01-19\) · 오늘 run 전 · 끊긴 날 2026-01-12/)
    f.live = { ...f.live, streak: 6 }
    expect(computedOf(f, 'R2')).toBe('NOT')
    f.live = { streak: null, note: 'gh 조회 실패' }
    expect(computedOf(f, 'R2')).toBe('NOT')
    expect(judge(f, TODAY).ready).toBe(true)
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

  // R3 기준(#644·#651 뒤, D-1212-02): 독자 본문에 셸 명령 0이 정상, 재현 명령은 측정 스크립트 머리 주석. 옛 단언(본문 명령·경로 존재)은
  // '머리 주석 명령·경로 존재'로 옮기고, '명령 없음 → NOT'은 '본문에 명령 → NOT'으로 뒤집었다. 판정 칸은 비활성(보고용).
  describe('R3 = 새 글 각각 독자 본문 셸 명령 0 + 재현 명령은 스크립트 머리 주석', () => {
    const exists = (p) => {
      try {
        return statSync(path.join(ROOT, p)).isFile()
      } catch {
        return false
      }
    }
    const readReal = (p) => (exists(p) ? readFileSync(path.join(ROOT, p), 'utf8') : null)
    it('12-06 고정 목록은 24편·중복 없음', () => {
      expect(m.GUIDES_1206).toHaveLength(24)
      expect(new Set(m.GUIDES_1206).size).toBe(24)
    })
    it('산문 속 명령(npx tsx·npx --yes tsx@ver·pnpm·node)을 찾고 끝 문장부호는 경로에서 뺀다', () => {
      const c = m.reproCommands('Reproduce: npx tsx scripts/measure/snake.mts, then compare. Or npx --yes tsx@4.23.15 scripts/measure/check.mts. node scripts/checks/thin.mjs.', exists)
      expect(c.map((x) => x.path)).toEqual(['scripts/measure/snake.mts', 'scripts/measure/check.mts', 'scripts/checks/thin.mjs'])
      expect(c.every((x) => x.exists)).toBe(true)
    })
    it('headerComment: 맨 앞 연속 주석 줄만(첫 코드 줄 뒤 주석은 머리 주석 아님)', () => {
      expect(m.headerComment('// a 실행: npx tsx scripts/measure/a.mts\n// b\nimport x from "y"\n// 뒤 주석')).toBe('// a 실행: npx tsx scripts/measure/a.mts\n// b')
      expect(m.headerComment('\n/**\n * 실행: x\n */\nconst a = 1')).toBe('/**\n * 실행: x\n */')
      expect(m.headerComment('const a = 1 // npx tsx scripts/measure/a.mts')).toBe('')
    })
    it('오답: 새 글 1편의 본문에 명령이 있거나, 스크립트가 없거나, 머리 주석에 그 경로 명령이 없으면 그 slug가 근거에 나오고 계산 NOT', () => {
      const old = m.GUIDES_1206.slice(0, 24).map((slug) => ({ slug, text: 'old guide npx tsx scripts/measure/old.mts' })) // 12-06 글은 보지 않는다
      const fresh = ['a', 'b', 'c', 'd', 'e', 'f'].map((slug) => ({ slug, text: 'We played 1,000 seeded games and counted the wins.' }))
      const head = (slug) => `// ${slug} 측정 블록 수치. 실행: npx tsx scripts/measure/${slug}.mts — 대조는 measure:check.\nimport x from 'y'\n`
      const scripts = Object.fromEntries(fresh.map((p) => [m.guideScript(p.slug), head(p.slug)]))
      const read = (over = {}) => (p) => ({ ...scripts, ...over })[p] ?? null
      expect(m.guideScript('snake')).toBe('scripts/measure/snake.mts')
      const ok = m.guidesVerdict([...old, ...fresh], read())
      expect(ok.missing).toEqual([])
      expect(ok.newSlugs).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
      const inBody = m.guidesVerdict([...old, ...fresh.slice(0, 5), { slug: 'f', text: 'Run npx tsx scripts/measure/f.mts to reproduce.' }], read())
      expect(inBody.missing).toEqual([{ slug: 'f', why: '독자 본문 셸 명령 1(npx tsx scripts/measure/f.mts)', reasons: ['독자 본문 셸 명령 1(npx tsx scripts/measure/f.mts)'] }])
      const noScript = m.guidesVerdict([...old, ...fresh], read({ 'scripts/measure/f.mts': null }))
      expect(noScript.missing.map((x) => x.why)).toEqual(['스크립트 없음 scripts/measure/f.mts'])
      const afterCode = m.guidesVerdict([...old, ...fresh], read({ 'scripts/measure/f.mts': "import x from 'y'\n// 실행: npx tsx scripts/measure/f.mts\n" }))
      expect(afterCode.missing.map((x) => x.why)).toEqual(['머리 주석 재현 명령 없음 scripts/measure/f.mts'])
      const ghost = m.guidesVerdict([...old, ...fresh], read({ 'scripts/measure/f.mts': head('없는파일') }))
      expect(ghost.missing[0].slug).toBe('f')
      expect(ghost.missing[0].why).toBe('머리 주석 재현 명령 없음 scripts/measure/f.mts')
      const f = structuredClone(allGood())
      f.guides = ghost
      const r = judge(f, TODAY).rows.find((x) => x.id === 'R3')
      expect(r.computed).toBe('NOT')
      expect(r.verdict).toBe(DISABLED_VERDICT)
      expect(r.evidence).toMatch(/빠짐 f\(머리 주석 재현 명령 없음/)
      expect(judge(f, TODAY).ready).toBe(true)
    })
    it('실제 저장소: #494 새 공략 6편의 측정 스크립트 머리 주석에 그 경로 재현 명령이 있다(#651 머지 전후 모두 참)', () => {
      for (const slug of ['slime-slide', 'reversi', 'snake', 'plop-landing', 'overload', 'ricochet']) {
        const src = readReal(m.guideScript(slug))
        expect(src, slug).not.toBe(null)
        expect(m.reproCommands(m.headerComment(src), exists).filter((c) => c.path === m.guideScript(slug) && c.exists), slug).toHaveLength(1)
      }
    })
    // #651 머지 전 빌드(본문에 명령 있음)와 뒤 빌드(명령 0) 모두에서 같은 단언이 서도록, 본문 판정은 사본으로 상태를 만들어 본다.
    it.skipIf(!built)('실제 빌드: 30편·새 글 6편 머리 주석 확인, 본문 명령을 지운 사본(= #651 뒤) → 빠짐 0, 사본에 명령 1개를 넣거나 머리 주석을 빼면 그 slug가 계산 NOT', async () => {
      const real = m.guidesFacts(OUT)
      expect(real.total).toBeGreaterThanOrEqual(30)
      expect(real.newSlugs.length).toBeGreaterThanOrEqual(6)
      expect(real.missing.flatMap((x) => x.reasons.filter((why) => !why.startsWith('독자 본문 셸 명령')))).toEqual([])
      // 사본 = 본문 글(textOf — React 텍스트 사이 `<!-- -->`도 걷힌 글)에서 명령만 뺀 것. HTML에서 바로 지우면 `<!-- -->`로 끊긴 명령이 남는다.
      const { textOf } = await import('./thin.mjs')
      const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
      const dir = mkdtempSync(path.join(tmpdir(), 'ready-r3-'))
      mkdirSync(path.join(dir, 'guides'))
      for (const n of readdirSync(path.join(OUT, 'guides')).filter((x) => x.endsWith('.html')))
        writeFileSync(path.join(dir, 'guides', n), `<html><body><p>${esc(textOf(readFileSync(path.join(OUT, 'guides', n), 'utf8')).replace(m.REPRO_CMD, ''))}</p></body></html>`)
      expect(m.guidesFacts(dir).missing).toEqual([])
      const snake = readFileSync(path.join(dir, 'guides', 'snake.html'), 'utf8')
      writeFileSync(path.join(dir, 'guides', 'snake.html'), snake.replace('</body>', '<p>Type npx tsx scripts/measure/snake.mts in the project folder.</p></body>'))
      expect(m.guidesFacts(dir).missing.map((x) => x.slug)).toEqual(['snake'])
      writeFileSync(path.join(dir, 'guides', 'snake.html'), snake)
      const root = mkdtempSync(path.join(tmpdir(), 'ready-r3-root-'))
      mkdirSync(path.join(root, 'scripts/measure'), { recursive: true })
      for (const slug of real.newSlugs) {
        const src = readReal(m.guideScript(slug)) ?? ''
        writeFileSync(path.join(root, m.guideScript(slug)), slug === 'snake' ? src.split('\n').filter((l) => !l.includes('npx tsx')).join('\n') : src)
      }
      expect(m.guidesFacts(dir, root).missing).toMatchObject([{ slug: 'snake', why: '머리 주석 재현 명령 없음 scripts/measure/snake.mts' }])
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
      expect(computedOf(f, 'R4')).toBe('NOT')
    })
    it('오답: R 14개면 NOT, L이 하위 10 밖이면 NOT', () => {
      const f = structuredClone(allGood())
      Object.assign(f.consistency, m.evaluateSample(sample(14, 6, {}), ctx(new Set(), new Set(['l1', 'l2', 'l3', 'l4', 'l5', 'l6']))))
      expect(f.consistency.R).toBe(14)
      expect(computedOf(f, 'R4')).toBe('NOT')
      const g = structuredClone(allGood())
      Object.assign(g.consistency, m.evaluateSample(sample(15, 5), ctx(new Set(), new Set(['l1', 'l2', 'l3', 'l4']))))
      expect(g.consistency.lOutside).toEqual(['l5'])
      expect(computedOf(g, 'R4')).toBe('NOT')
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
    it('#703 slugsInDiff: gameIntros 큰따옴표 키("tic-tac-toe":)도 항목 시작 — 바뀐 줄이 앞 항목(snake)에 붙지 않는다', () => {
      const intros = "export const GAME_INTROS = {\n  snake:\n    'y',\n  \"tic-tac-toe\":\n    \"z\",\n  '2048':\n    'w',\n}"
      expect([...m.slugsInDiff('@@ -5 +5 @@\n', intros, intros, m.EDITORIAL_SOURCES[1][1])]).toEqual(['tic-tac-toe'])
      expect([...m.slugsInDiff('@@ -7 +7 @@\n', intros, intros, m.EDITORIAL_SOURCES[1][1])]).toEqual(['2048'])
    })
    it('#703 실제 gameIntros.ts: 정규식이 잡는 키 = registry slug 전부(큰따옴표 키 포함, 하나도 안 빠짐)', () => {
      const re = m.EDITORIAL_SOURCES.find(([f]) => f === 'src/lib/games/gameIntros.ts')[1]
      const keys = new Set()
      for (const line of readFileSync(path.join(ROOT, 'src/lib/games/gameIntros.ts'), 'utf8').split('\n')) {
        const hit = line.match(re)
        if (hit) keys.add(hit[1])
      }
      const slugs = m.registrySlugs(readFileSync(path.join(ROOT, 'src/lib/games/registry.ts'), 'utf8'))
      expect([...slugs].filter((s) => !keys.has(s))).toEqual([])
      expect(keys.has('tic-tac-toe') && keys.has('aim-trainer')).toBe(true)
    })
    it('실제 표본 파일(consistency-sample.md) = #533 R 15 + L 5쪽 판정(판정 SHA 기준 결과 고정) → 20/20 OK · 모순 0 · stale 0이라 R4 계산 READY(비활성)', () => {
      const rows = m.parseSample(readFileSync(path.join(ROOT, 'docs/team/quality/consistency-sample.md'), 'utf8'))
      expect(rows.map((r) => r.slug)).toEqual(['checkers', 'lights-out', 'fizzbeat', 'reversi', 'pyramid', 'stakehouse', 'dominoes', 'kakuro', 'polytap', 'ricochet', 'sprout-sums', 'interlock', 'shadowfit', 'nonogram', 'prospector', 'skew', 'aim-trainer', 'carousel', 'strata', 'number-memory', 'bearing'])
      // 판정 뒤 본문 변경(SHA 무효화)은 git 상태에 달려 있어 check:ready가 본다. 여기서는 판정 SHA 시점 결과만 고정한다.
      // 판정 SHA는 12-16(a6f0cf5) · 12-17(9442e7e) · 12-21(f464fee) · 12-22(bfec433) 넷만 유효(그 밖 SHA = 무효), bottom10은 최신 판정 SHA bfec433 빌드의 check:thin 하위 10 — git 없이 고정 대응표로 본다. 재판정 PR은 이 SHA·단언값을 함께 바꾼다.
      // aim-trainer는 f464fee 재판정에서 OK로 해소됐으나 본문이 늘어 하위 10 밖이라 lOutside로 빠지고, PR #872 교정 뒤 bfec433 재판정으로 fizzbeat·sprout-sums·bearing(2:1 OK)이 모두 해소되어 R 15 + L 5 = 20/20 모순 0을 충족한다.
      const e = m.evaluateSample(rows, { changedSince: (sha) => (sha === 'a6f0cf5' || sha === '9442e7e' || sha === 'f464fee' || sha === 'bfec433' ? new Set() : null), bottom10: new Set(['carousel', 'bankshot', 'skew', 'number-memory', 'strata', 'bearing', 'loopgrid', 'kakuro', 'pong', 'grasp']) })
      expect(e).toEqual({ judged: 20, judgedBad: [], R: 15, L: 5, invalid: [], stale: [], pending: [], lOutside: ['aim-trainer'] })
      // 하위 10 밖으로 빠져도 aim-trainer 칸의 결론(A OK · B OK → 모순 0)은 파일에 그대로 남아 있어야 한다.
      expect(m.evaluateSample(rows.filter((r) => r.slug === 'aim-trainer'), { changedSince: () => new Set(), bottom10: new Set(['aim-trainer']) })).toEqual({ judged: 1, judgedBad: [], R: 0, L: 1, invalid: [], stale: [], pending: [], lOutside: [] })
      const f = structuredClone(allGood())
      Object.assign(f.consistency, e, { sample: true })
      expect(computedOf(f, 'R4')).toBe('READY')
      expect(judge(f, TODAY).rows.find((x) => x.id === 'R4').verdict).toBe(DISABLED_VERDICT)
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
      expect(r.computed).toBe('NOT')
      expect(r.verdict).toBe(DISABLED_VERDICT)
      expect(r.evidence).toMatch(/마지막 2026-01-14\(6일 전/)
    })
    it('오답: R7 UTC 15:00 = KST 다음 날 00:00', () => {
      const f = structuredClone(allGood())
      f.frameLastCommit = '2026-01-13T15:00:00Z'
      expect(computedOf(f, 'R7')).toBe('NOT')
      f.frameLastCommit = '2026-01-13T23:59:00+09:00'
      expect(computedOf(f, 'R7')).toBe('READY')
    })
  })
})
