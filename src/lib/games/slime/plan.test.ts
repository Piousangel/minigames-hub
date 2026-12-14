import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { encodeLine } from './canon'
import { currentStage, dailyTotal, parseProgress, planResetSlot, progressShareText, slimeDayKey, slimeSubmitBody, stageState, type DailyProgress } from './daily'
import { CUTOVER_END, CUTOVER_START, CUTOVER_SWAPS, LEGACY_V2_PLAN, PLAN_SIZE, planIds, planWith, type Cutover } from './plan'
import { SLIME_STAGES, STAGE_HINTS, T1_SPIKE } from './stages'
import { dist, processStroke } from './strokePipeline'
import type { Pt, Stage } from './types'
import { dayAcceptable, planForSubmit, verifyDay } from './verify'

/** 출시 판 id(칸 순서). 교체 시작일(12-14) 전 날짜는 이 판이다. */
const BASE_IDS = ['g-slide', 'c-meadow', 'g-wall', 's-wall-b', 's-bounce', 'j-hollow']
/** #473 교체 판 id: 12-14부터 4단계 칸 s-steps · 5단계 칸 b-isle. */
const SWAP_IDS = ['g-slide', 'c-meadow', 'g-wall', 's-steps', 'b-isle', 'j-hollow']

const addDays = (iso: string, n: number): string => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

/** 미래 데이터 PR 모양의 가짜 교체 표: 4·5단계 칸(3·4)을 새 id로. 판 내용은 상관없다(틀만 본다). */
const FAKE4: Stage = { ...SLIME_STAGES[3], id: 'fake-4' }
const FAKE5: Stage = { ...SLIME_STAGES[4], id: 'fake-5' }
const fakeTable = (end: string | null): Cutover[] => [{ start: '2026-12-14', end, swaps: [{ slot: 3, stage: FAKE4 }, { slot: 4, stage: FAKE5 }] }]

describe('planForDay — 12-13까지 기존 판, 12-14부터 4·5단계 칸 교체(#382 분기 틀 + #473 데이터)', () => {
  it('출시일 ~ 12-13 매일 기존 6칸 id, 12-14 ~ 2027-12-31 매일 교체 판 id, 빈 날짜(마운트 전)는 기존 판', () => {
    expect(SLIME_STAGES.map((s) => s.id)).toEqual(BASE_IDS)
    for (let d = '2026-11-20'; d <= '2027-12-31'; d = addDays(d, 1)) expect(planIds(d), d).toEqual(d < '2026-12-14' ? BASE_IDS : SWAP_IDS)
    expect(planIds('')).toEqual(BASE_IDS)
    // 형식이 틀린 비어 있지 않은 문자열은 사전순 비교라 구간 안으로 들어갈 수 있다 — 서버는 dayAcceptable이 먼저 거부하고, 클라는 todayLocal()·''만 넘긴다
  })
  it('교체 칸 = 칸 3·4, 되돌리기 줄은 시작일 뒤(또는 null)다', () => {
    expect(CUTOVER_SWAPS.map((s) => [s.slot, s.stage.id])).toEqual([[3, 's-steps'], [4, 'b-isle']])
    expect(CUTOVER_START).toBe('2026-12-14')
    expect(CUTOVER_END === null || CUTOVER_END > CUTOVER_START).toBe(true)
    expect(PLAN_SIZE).toBe(6)
    expect(LEGACY_V2_PLAN.map((s) => s.id)).toEqual(BASE_IDS)
  })
  it('교체 칸 규칙(데이터 PR이 채울 때 지킬 것): 칸 번호 유일·범위 안, 새 id는 기존 판에 없고 추천 길이 있다', () => {
    const slots = CUTOVER_SWAPS.map((s) => s.slot)
    expect(new Set(slots).size).toBe(slots.length)
    for (const s of CUTOVER_SWAPS) {
      expect(s.slot >= 0 && s.slot < PLAN_SIZE).toBe(true)
      expect(BASE_IDS).not.toContain(s.stage.id)
      expect(STAGE_HINTS[s.stage.id]?.length).toBeGreaterThan(0)
    }
  })
})

describe('planWith — 미래 날짜 매핑(가짜 표)', () => {
  it('교체 전날은 기존 판, 당일부터 3·4칸만 새 id, 칸 수 그대로', () => {
    const t = fakeTable(null)
    expect(planWith('2026-12-13', SLIME_STAGES, t).map((s) => s.id)).toEqual(BASE_IDS)
    const want = ['g-slide', 'c-meadow', 'g-wall', 'fake-4', 'fake-5', 'j-hollow']
    expect(planWith('2026-12-14', SLIME_STAGES, t).map((s) => s.id)).toEqual(want)
    expect(planWith('2027-06-01', SLIME_STAGES, t).map((s) => s.id)).toEqual(want)
    expect(planWith('2026-12-14', SLIME_STAGES, t)).toHaveLength(PLAN_SIZE)
    // 기존 칸은 같은 객체(엔진 입력이 바뀌지 않는다)
    const p = planWith('2026-12-14', SLIME_STAGES, t)
    for (const i of [0, 1, 2, 5]) expect(p[i]).toBe(SLIME_STAGES[i])
  })
  it('CUTOVER_END(되돌리기): 그날부터 기존 판, 그 전 교체 날짜는 교체 판 그대로', () => {
    const t = fakeTable('2026-12-20')
    expect(planWith('2026-12-19', SLIME_STAGES, t)[3].id).toBe('fake-4')
    expect(planWith('2026-12-20', SLIME_STAGES, t).map((s) => s.id)).toEqual(BASE_IDS)
    expect(planWith('2026-12-14', SLIME_STAGES, t)[4].id).toBe('fake-5')
  })
  it('한 칸만 교체(5단계만 통과한 경우)·범위 밖 칸 번호는 무시', () => {
    const one: Cutover[] = [{ start: '2026-12-14', end: null, swaps: [{ slot: 4, stage: FAKE5 }, { slot: 9, stage: FAKE4 }, { slot: -1, stage: FAKE4 }] }]
    expect(planWith('2026-12-14', SLIME_STAGES, one).map((s) => s.id)).toEqual(['g-slide', 'c-meadow', 'g-wall', 's-wall-b', 'fake-5', 'j-hollow'])
  })
  it('기존 판 배열을 바꾸지 않는다(불변)', () => {
    planWith('2026-12-14', SLIME_STAGES, fakeTable(null))
    expect(SLIME_STAGES.map((s) => s.id)).toEqual(BASE_IDS)
  })
})

function rawFrom(wp: Pt[]): Pt[] {
  const out: Pt[] = [wp[0]]
  for (let i = 1; i < wp.length; i++) {
    const n = Math.max(1, Math.ceil(dist(wp[i - 1], wp[i]) / 4))
    for (let k = 1; k <= n; k++) out.push({ x: wp[i - 1].x + ((wp[i].x - wp[i - 1].x) * k) / n, y: wp[i - 1].y + ((wp[i].y - wp[i - 1].y) * k) / n })
  }
  return out
}
/** 그 땅(hintOf)의 추천 길 선. 가짜 id 판은 원래 땅의 id로 찾는다. */
const hintLine = (st: Stage, hintOf = st.id) => encodeLine(processStroke(rawFrom(STAGE_HINTS[hintOf]), st.ink)!)

describe('planForSubmit — 서버가 어느 판으로 재생하는가', () => {
  // 1칸을 s-spike 땅으로 바꾼 가짜 표: 판이 실제로 달라야 재생 결과로 구분된다
  const FAKE1: Stage = { ...T1_SPIKE, id: 'fake-1' }
  const table: Cutover[] = [{ start: '2026-12-14', end: null, swaps: [{ slot: 0, stage: FAKE1 }] }]
  const dayPlan = (d: string) => planWith(d, SLIME_STAGES, table)

  it('v:3 — ids가 그날 판과 같으면 그 판, 다르면 stale, 모양이 틀리면 bad ids, 그 밖의 버전은 거부', () => {
    const st = [[{ lines: [] }]]
    expect(planForSubmit(3, '2026-12-14', ['fake-1'], st, dayPlan)).toMatchObject({ ok: true })
    expect(planForSubmit(3, '2026-12-13', ['g-slide'], st, dayPlan)).toMatchObject({ ok: true })
    expect(planForSubmit(3, '2026-12-14', ['g-slide'], st, dayPlan)).toEqual({ ok: false, error: 'stale plan @1' }) // 교체 전 판의 선
    expect(planForSubmit(3, '2026-12-13', ['fake-1'], st, dayPlan)).toEqual({ ok: false, error: 'stale plan @1' })
    expect(planForSubmit(3, '2026-12-14', undefined, st, dayPlan)).toEqual({ ok: false, error: 'bad ids' })
    expect(planForSubmit(3, '2026-12-14', 'fake-1', st, dayPlan)).toEqual({ ok: false, error: 'bad ids' })
    expect(planForSubmit(3, '2026-12-14', [], st, dayPlan)).toEqual({ ok: false, error: 'bad ids' })
    expect(planForSubmit(3, '2026-12-14', Array(7).fill('x'), Array(7).fill([]), dayPlan)).toEqual({ ok: false, error: 'bad ids' })
    expect(planForSubmit(1, '2026-12-14', ['fake-1'], st, dayPlan)).toEqual({ ok: false, error: 'bad version' })
    expect(planForSubmit('3', '2026-12-14', ['fake-1'], st, dayPlan)).toEqual({ ok: false, error: 'bad version' })
  })
  it('v:2 — 그날 판이 기존 판과 같을 때(교체 전날)만 기존 판으로 받고, 교체일에는 거부(v:2로 낮춰 ids 검사를 우회하지 못하게, 리뷰 ①)', () => {
    const before = planForSubmit(2, '2026-12-13', undefined, [[]], dayPlan)
    expect(before.ok && before.plan).toBe(LEGACY_V2_PLAN)
    expect(planForSubmit(2, '2026-12-14', undefined, [[]], dayPlan)).toEqual({ ok: false, error: 'stale client' })
    expect(planForSubmit(2, '2026-12-14', ['fake-1'], [[]], dayPlan)).toEqual({ ok: false, error: 'stale client' }) // ids를 같이 보내도 같다
    // 되돌린 뒤(END 이후)는 다시 기존 판이라 받는다
    const ended: Cutover[] = [{ start: '2026-12-14', end: '2026-12-20', swaps: [{ slot: 0, stage: FAKE1 }] }]
    const back = planForSubmit(2, '2026-12-20', undefined, [[]], (d) => planWith(d, SLIME_STAGES, ended))
    expect(back.ok).toBe(true)
    // 실제 표(#473): 교체 전날은 v:2를 받고, 교체일부터는 거부
    expect(planForSubmit(2, '2026-12-13', undefined, [[]]).ok).toBe(true)
    expect(planForSubmit(2, '2026-12-14', undefined, [[]])).toEqual({ ok: false, error: 'stale client' })
  })
  it('UTC±14 경계: 같은 순간에 +14는 교체 당일, −12는 전날 — 둘 다 받고 각자 자기 판으로 재생', () => {
    const now1 = Date.parse('2026-12-13T10:30:00Z') // UTC+14에서는 12-14 00:30
    expect(dayAcceptable('2026-12-14', now1)).toBe(true)
    expect(dayAcceptable('2026-12-13', now1)).toBe(true)
    const now2 = Date.parse('2026-12-14T11:30:00Z') // UTC−12에서는 아직 12-13 23:30
    expect(dayAcceptable('2026-12-13', now2)).toBe(true)
    expect(dayAcceptable('2026-12-14', now2)).toBe(true)

    const g = SLIME_STAGES[0]
    const newDay = planForSubmit(3, '2026-12-14', ['fake-1'], [[{ lines: [hintLine(FAKE1, 's-spike')] }]], dayPlan)
    const oldDay = planForSubmit(3, '2026-12-13', ['g-slide'], [[{ lines: [hintLine(g)] }]], dayPlan)
    expect(newDay.ok && oldDay.ok).toBe(true)
    if (!newDay.ok || !oldDay.ok) return
    const rNew = verifyDay('2026-12-14', [[{ lines: [hintLine(FAKE1, 's-spike')] }]], newDay.plan)
    const rOld = verifyDay('2026-12-13', [[{ lines: [hintLine(g)] }]], oldDay.plan)
    expect(rNew.ok && rNew.cleared).toBe(1)
    expect(rOld.ok && rOld.cleared).toBe(1)
    // 같은 선이라도 판이 다르면 재생 결과가 다르다 = 서버가 실제로 날짜별 판을 쓴다
    const cross = verifyDay('2026-12-14', [[{ lines: [hintLine(g)] }]], newDay.plan)
    const same = verifyDay('2026-12-13', [[{ lines: [hintLine(g)] }]], oldDay.plan)
    expect(cross.ok && same.ok).toBe(true)
    if (cross.ok && same.ok) expect(cross.stages[0][0]).not.toEqual(same.stages[0][0])
  })
  it('기본 dayPlan(실제 표)은 지금 모든 날짜에 기존 id를 요구한다', () => {
    expect(planForSubmit(3, '2026-12-14', ['g-slide'], [[]])).toMatchObject({ ok: true })
    expect(planForSubmit(3, '2026-12-14', ['fake-4'], [[]])).toEqual({ ok: false, error: 'stale plan @1' })
  })
})

describe('저장 호환(#382): 교체 전날·당일 — 키·칸 수 그대로, 제출 ids는 그 날짜 판', () => {
  const t = fakeTable(null)
  it('전날·당일 저장 키는 날짜만 다르고 형식이 같다, 칸 수(6)도 같다', () => {
    expect(slimeDayKey('2026-12-13')).toBe('slime:daily2:2026-12-13')
    expect(slimeDayKey('2026-12-14')).toBe('slime:daily2:2026-12-14')
    expect(planWith('2026-12-13', SLIME_STAGES, t)).toHaveLength(PLAN_SIZE)
    expect(planWith('2026-12-14', SLIME_STAGES, t)).toHaveLength(PLAN_SIZE)
    expect(parseProgress('[[],[],[],[],[]]', PLAN_SIZE)).toHaveLength(6) // 옛 5칸도 그대로 이어 읽는다
  })
  it('같은 진행이라도 날짜별 판 id가 실린다(전날 = 기존, 당일 = 새 칸)', () => {
    const a = { outcome: 'fell' as const, stars: 0, score: 0, hint: false, line: [[0, 0], [100, 100]] }
    const p: DailyProgress = [[{ ...a, outcome: 'nest', stars: 3, score: 300 }], [{ ...a, outcome: 'nest', stars: 3, score: 300 }], [{ ...a, outcome: 'nest', stars: 3, score: 300 }], [a], [], []]
    const ids = (d: string) => planWith(d, SLIME_STAGES, t).map((s) => s.id)
    expect(slimeSubmitBody('2026-12-13', p, 'n', 'v', ids('2026-12-13'))!.ids).toEqual(['g-slide', 'c-meadow', 'g-wall', 's-wall-b'])
    expect(slimeSubmitBody('2026-12-14', p, 'n', 'v', ids('2026-12-14'))!.ids).toEqual(['g-slide', 'c-meadow', 'g-wall', 'fake-4'])
  })
})

describe('저장값 칸 해석(#382 리뷰 ① 권장): 옛 탭이 교체일에 기존 판으로 남긴 칸은 새 판 칸으로 읽지 않는다', () => {
  const t = fakeTable(null)
  const ids = (d: string) => planWith(d, SLIME_STAGES, t).map((s) => s.id)
  const win = { outcome: 'nest' as const, stars: 3, score: 300, hint: false }
  const fell = { outcome: 'fell' as const, stars: 0, score: 0, hint: false }
  // 옛 번들(sid 없음)이 12-14에 1~4칸을 쓴 값: 4칸(slot 3)은 기존 s-wall-b에서 한 시도
  const OLD_TAB = JSON.stringify([[win], [win], [win], [fell, fell], []])
  it('sid 없는 시도 = 기존 판 칸. 교체일에는 바뀐 칸(3)만 비우고 나머지는 그대로', () => {
    const p = parseProgress(OLD_TAB, PLAN_SIZE, ids('2026-12-14'))
    expect(p.slice(0, 3)).toEqual([[win], [win], [win]])
    expect(p[3]).toEqual([])
    expect(p).toHaveLength(6)
  })
  it('교체 전날·판 id를 안 넘기면 예전과 같은 값(바이트 같음)', () => {
    expect(parseProgress(OLD_TAB, PLAN_SIZE, ids('2026-12-13'))).toEqual(parseProgress(OLD_TAB, PLAN_SIZE))
    expect(parseProgress(OLD_TAB, PLAN_SIZE, planIds('2026-12-13'))).toEqual(parseProgress(OLD_TAB, PLAN_SIZE)) // 실제 표, 교체 전날
  })
  it('새 번들이 쓴 시도(sid = 그 칸의 판 id)는 그 판일 때만 읽는다', () => {
    const NEW_TAB = JSON.stringify([[{ ...win, sid: 'g-slide' }], [{ ...win, sid: 'c-meadow' }], [{ ...win, sid: 'g-wall' }], [{ ...fell, sid: 'fake-4' }]])
    expect(parseProgress(NEW_TAB, PLAN_SIZE, ids('2026-12-14'))[3]).toEqual([{ ...fell, sid: 'fake-4' }])
    expect(parseProgress(NEW_TAB, PLAN_SIZE, ids('2026-12-13'))[3]).toEqual([])
  })
})

describe('교체 칸 시도를 버리면 그 뒤 칸도 비운다(#456 ②③ — 불변식: 열린 칸 앞은 모두 통과)', () => {
  // 4단계 칸(3)만 바꾼 가짜 표: 5·6단계 칸(4·5)은 기존 판이라 sid 없는 옛 시도도 '같은 판'으로 읽힌다
  const t: Cutover[] = [{ start: '2026-12-14', end: null, swaps: [{ slot: 3, stage: FAKE4 }] }]
  const DAY = '2026-12-14'
  const ids = (d: string) => planWith(d, SLIME_STAGES, t).map((s) => s.id)
  const dayPlan = (d: string) => planWith(d, SLIME_STAGES, t)
  const winAt = (i: number) => ({ outcome: 'nest' as const, stars: 3, score: 300 + i, hint: false, line: hintLine(SLIME_STAGES[i]) })
  const fellAt = (i: number) => ({ outcome: 'fell' as const, stars: 0, score: 0, hint: false, line: hintLine(SLIME_STAGES[i]) })
  // 옛 번들(sid 없음)이 교체일에 기존 판으로 1~5단계를 다 해 둔 값: 4단계(s-wall-b)는 3번 실패로 지나가고, 5단계(s-bounce)를 깼다
  const OLD_TAB = JSON.stringify([[winAt(0)], [winAt(1)], [winAt(2)], [fellAt(3), fellAt(3), fellAt(3)], [winAt(4)], []])
  const BASE_TOTAL = 300 + 301 + 302

  it('가운데 칸(4단계)이 비면 뒤 칸(5·6단계)도 빈다 — 잠긴 칸에 시도가 남지 않는다', () => {
    const p = parseProgress(OLD_TAB, PLAN_SIZE, ids(DAY))
    expect(p.slice(0, 3)).toEqual([[winAt(0)], [winAt(1)], [winAt(2)]])
    expect(p.slice(3)).toEqual([[], [], []])
    expect(currentStage(p)).toBe(3)
    for (let i = 0; i < PLAN_SIZE; i++) if (stageState(p, i) === 'locked') expect(p[i], `칸 ${i}`).toEqual([])
    expect(planResetSlot(OLD_TAB, PLAN_SIZE, ids(DAY))).toBe(3)
  })
  it('합계·공유 문구에 잠긴 칸 점수가 안 들어간다', () => {
    const p = parseProgress(OLD_TAB, PLAN_SIZE, ids(DAY))
    expect(dailyTotal(p)).toBe(BASE_TOTAL)
    const share = progressShareText(DAY, p)
    expect(share).toContain(`3/6 stages · ${BASE_TOTAL} pts`)
    expect(share.split('\n')[1]).toBe('🌟🌟🌟⬜⬜⬜')
  })
  it('제출 본문은 열린 칸 앞까지만 싣고, 서버(가짜 표 판)가 locked 없이 받는다', () => {
    const p = parseProgress(OLD_TAB, PLAN_SIZE, ids(DAY))
    const body = slimeSubmitBody(DAY, p, 'n', 'v', ids(DAY))!
    expect(body.ids).toEqual(['g-slide', 'c-meadow', 'g-wall'])
    expect(body.stages).toHaveLength(3)
    const plan = planForSubmit(3, DAY, body.ids, body.stages, dayPlan)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    const r = verifyDay(DAY, body.stages, plan.plan)
    expect(r).toMatchObject({ ok: true, cleared: 3 })
  })
  it('교체 칸 뒤가 이미 비어 있으면(가운데 칸만 빔) 앞 칸 그대로, 비움 표시는 그 칸', () => {
    const MID = JSON.stringify([[winAt(0)], [winAt(1)], [winAt(2)], [fellAt(3)], [], []])
    const p = parseProgress(MID, PLAN_SIZE, ids(DAY))
    expect(p).toEqual([[winAt(0)], [winAt(1)], [winAt(2)], [], [], []])
    expect(planResetSlot(MID, PLAN_SIZE, ids(DAY))).toBe(3)
    expect(dailyTotal(p)).toBe(BASE_TOTAL)
    expect(slimeSubmitBody(DAY, p, 'n', 'v', ids(DAY))!.stages).toHaveLength(3)
  })
  it('버린 시도가 없으면 아무것도 비우지 않는다 — 교체 전날·판 id 없음·실제 표의 교체 전날', () => {
    expect(planResetSlot(OLD_TAB, PLAN_SIZE, ids('2026-12-13'))).toBeNull()
    expect(planResetSlot(OLD_TAB, PLAN_SIZE)).toBeNull()
    const PREV = '2026-12-13'
    expect(planResetSlot(OLD_TAB, PLAN_SIZE, planIds(PREV))).toBeNull()
    expect(parseProgress(OLD_TAB, PLAN_SIZE, planIds(PREV))).toEqual(parseProgress(OLD_TAB, PLAN_SIZE))
    expect(parseProgress(OLD_TAB, PLAN_SIZE, planIds(PREV))[4]).toEqual([winAt(4)])
    // 잠긴 칸에 시도가 있는 저장값이라도(교체와 무관) 지금처럼 읽는다 — 이 PR은 교체로 버린 경우만 정리한다
    const odd = JSON.stringify([[fellAt(0)], [winAt(1)], [], [], [], []])
    expect(parseProgress(odd, PLAN_SIZE, planIds(PREV))).toEqual(parseProgress(odd, PLAN_SIZE))
    expect(planResetSlot(null, PLAN_SIZE, ids(DAY))).toBeNull()
  })
})

describe('클라이언트가 판을 planForDay로만 고른다(직접 읽기 0)', () => {
  it('SlimeProto·GameSlimeSlide에 SLIME_STAGES 참조가 없다', () => {
    for (const f of ['src/components/SlimeProto.tsx', 'src/components/games/GameSlimeSlide.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/SLIME_STAGES/)
      expect(src, f).toMatch(/planForDay/)
    }
  })
})
