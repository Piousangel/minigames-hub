// #472 오답 검사: 기존 캡처 스크립트(시계 2026-11-20 고정·dpr 1)로는 12-14 교체 판을 찍을 수 없다 — 새 스크립트의 기본값·매니페스트가
// 교체 날짜의 판·실제 THEME·390 dpr3으로 72장을 고정하는지 본다. 브라우저 없이 순수 함수만(실제 캡처는 --dry-run·로컬 빌드로).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CUTOVER_START, LEGACY_V2_PLAN, planWith } from '../src/lib/games/slime/plan.ts'
import { SLIME_STAGES } from '../src/lib/games/slime/stages.ts'
import { themeOf } from '../src/lib/games/slime/theme.ts'
import { CROP_45, DEFAULT_DATE, SCENES, VIEWPORTS, buildManifest, cutoverNote, setupProblems } from './slime-capture.mjs'

const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
const all = Object.values(VIEWPORTS)
/** 가짜 교체 판(4단계 칸) — 데이터 PR(#473)이 넣을 모양 그대로 */
const FAKE = { ...SLIME_STAGES[3], id: 'x-new4' }
const fakeCutover = [{ start: CUTOVER_START, end: null, swaps: [{ slot: 3, stage: FAKE }] }]

describe('slime-capture 설정 (#472, D-1203-19 5 · D-1204-04)', () => {
  it('옛 캡처 스크립트의 시계·dpr은 오답으로 걸린다 — 교체 전 날짜·390 dpr 1', () => {
    for (const f of ['garden-capture.mjs', 'hub-capture.mjs']) {
      const s = src(f)
      const clock = s.match(/setFixedTime\(new Date\('(\d{4}-\d{2}-\d{2})/)?.[1]
      const dpr = Number(s.match(/deviceScaleFactor:\s*(\d+)/)?.[1])
      expect(clock).toBe('2026-11-20')
      const problems = setupProblems({ date: clock, cutoverStart: CUTOVER_START, viewports: [{ width: 390, height: 844, dpr }] })
      expect(problems.some((p) => p.includes('CUTOVER_START'))).toBe(true)
      expect(problems.some((p) => p.includes('dpr 1'))).toBe(true)
    }
  })

  it('새 기본값은 통과한다: 날짜 ≥ CUTOVER_START, 390 = dpr3·844, 1366 = dpr1·768', () => {
    expect(DEFAULT_DATE >= CUTOVER_START).toBe(true)
    expect(VIEWPORTS[390]).toEqual({ width: 390, height: 844, dpr: 3 })
    expect(VIEWPORTS[1366]).toEqual({ width: 1366, height: 768, dpr: 1 })
    expect(setupProblems({ date: DEFAULT_DATE, cutoverStart: CUTOVER_START, viewports: all })).toEqual([])
    expect(CROP_45.width * VIEWPORTS[390].dpr).toBe(1080)
    expect(CROP_45.height * VIEWPORTS[390].dpr).toBe(1350)
  })

  it('교체 판이 있으면 12-14 시계 매니페스트에만 새 판이 찍힌다(11-20 시계는 옛 판)', () => {
    const at = (day) => buildManifest({ plan: planWith(day, SLIME_STAGES, fakeCutover), themeOf })
    expect(at('2026-11-20').some((e) => e.stageId === 'x-new4')).toBe(false)
    const swapped = at(DEFAULT_DATE).filter((e) => e.stageId === 'x-new4')
    expect(swapped).toHaveLength(SCENES.length * 2)
    expect(swapped.every((e) => e.slot === 4 && e.file.startsWith('s4-x-new4-'))).toBe(true)
  })

  it('72장: 6칸 × 6장면 × 2폭, 이름 중복 0, 실제 THEME가 이름에, 4:5 크롭은 390만', () => {
    const m = buildManifest({ plan: SLIME_STAGES, themeOf })
    expect(m).toHaveLength(72)
    expect(new Set(m.map((e) => e.file)).size).toBe(72)
    expect(SCENES).toEqual(['title', 'landing', 'fail', 'hint', 'success', 'result'])
    for (const e of m) {
      expect(e.file).toBe(`s${e.slot}-${e.stageId}-${themeOf(e.stageId)}-${e.scene}-${e.width}.png`)
      expect(e.dpr).toBe(e.width === 390 ? 3 : 1)
      expect(e.crop45 !== null).toBe(e.width === 390)
    }
    expect(m.find((e) => e.stageId === 's-bounce')?.theme).toBe('dusk') // D-1203-19: sunset으로 찍혀 dusk 대비 문제가 숨었던 판
  })

  it('교체 칸이 비어 있으면 출력이 그 사실을 말한다(지금 = 기존 판)', () => {
    const legacyIds = LEGACY_V2_PLAN.map((s) => s.id)
    const empty = cutoverNote({ date: DEFAULT_DATE, cutoverStart: CUTOVER_START, cutoverEnd: null, swaps: [], legacyIds, planIds: legacyIds })
    expect(empty.inRange).toBe(true)
    expect(empty.swapped).toEqual([])
    expect(empty.text).toContain('CUTOVER_SWAPS = []')
    const ids = planWith(DEFAULT_DATE, SLIME_STAGES, fakeCutover).map((s) => s.id)
    const full = cutoverNote({ date: DEFAULT_DATE, cutoverStart: CUTOVER_START, cutoverEnd: null, swaps: fakeCutover[0].swaps, legacyIds, planIds: ids })
    expect(full.swapped).toEqual([4])
    expect(full.text).toContain('4단계 x-new4')
  })

  it('스크립트는 ?ref=qa·/api 차단·시간대·가짜 시계를 쓴다', () => {
    const s = src('slime-capture.mjs')
    expect(s).toContain('?ref=qa')
    expect(s).toMatch(/\.route\('\*\*\/api\/\*\*'/)
    expect(s).toMatch(/timezoneId: o\.tz/)
    expect(s).toMatch(/clock\.install\(/)
  })
})
