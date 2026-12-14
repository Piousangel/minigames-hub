import { describe, expect, it } from 'vitest'
import { encodeLine } from './canon'
import { slimeSubmitBody, type DailyProgress } from './daily'
import { SHOWN_HINT_OVERRIDES, shownHintLine } from './guide'
import { waypointsToRaw } from './solver'
import { playerLine } from './strokePipeline'
import { CUTOVER_END, CUTOVER_START, CUTOVER_SWAPS, LEGACY_V2_PLAN, PLAN_SIZE, planForDay, planIds } from './plan'
import { C4_HINT, C4_STEPS } from './stage4Candidate'
import { C5_HINT, C5_ISLE } from './stage5Candidate'
import { SLIME_STAGES, STAGE_HINTS } from './stages'
import { EN, KO } from './strings'
import { THEME_BY_STAGE, stageName, themeOf } from './theme'
import type { Stage } from './types'
import { planForSubmit, verifyDay } from './verify'

/**
 * #473 말랑 4·5단계 12-14 교체 데이터(D-1203-15·D-1204-04·D-1209-07 ⑤⑥).
 * - 옛 날짜(교체 전)는 기존 6판 그대로(정답값 — main에서도 초록이어야 한다).
 * - 12-14 이후 = 4단계 칸(3) s-steps · 5단계 칸(4) b-isle, THEME sunset/dusk, STAGE_HINTS 두 id(12-15 03:07 중단 조건 항목).
 */
const BASE_IDS = ['g-slide', 'c-meadow', 'g-wall', 's-wall-b', 's-bounce', 'j-hollow']
const NEW_IDS = ['g-slide', 'c-meadow', 'g-wall', 's-steps', 'b-isle', 'j-hollow']

const addDays = (iso: string, n: number): string => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

/** 추천 길 웨이포인트를 손으로 그대로 따라 그린 선 — 게임 입구(playerLine: 파이프라인 + 첫 선 착지 턱)를 거친 저장·제출 값. */
const hintLine = (st: Stage) => encodeLine(playerLine(waypointsToRaw(SHOWN_HINT_OVERRIDES[st.id] ?? STAGE_HINTS[st.id]), st)!)

describe('옛 날짜 = 기존 판(정답값, 교체 전 diff 0)', () => {
  it('출시일 ~ 12-13 매일, 그리고 마운트 전 빈 날짜(\'\')는 기존 6칸 id', () => {
    expect(SLIME_STAGES.map((s) => s.id)).toEqual(BASE_IDS)
    for (let d = '2026-11-20'; d < '2026-12-14'; d = addDays(d, 1)) expect(planIds(d), d).toEqual(BASE_IDS)
    expect(planIds('')).toEqual(BASE_IDS) // GameSlimeSlide 마운트 전 planForDay(day ?? '')
    expect(planForDay('2026-12-13')).toEqual(SLIME_STAGES)
    expect(LEGACY_V2_PLAN.map((s) => s.id)).toEqual(BASE_IDS)
  })
  it('교체 전날 v:2·v:3(기존 ids) 제출을 받는다', () => {
    expect(planForSubmit(2, '2026-12-13', undefined, [[]]).ok).toBe(true)
    expect(planForSubmit(3, '2026-12-13', ['g-slide', 'c-meadow', 'g-wall', 's-wall-b'], [[], [], [], []])).toMatchObject({ ok: true })
  })
})

describe('#473 교체 표 — 12-14부터 4단계 s-steps · 5단계 b-isle', () => {
  it('CUTOVER_SWAPS = 칸 3 s-steps · 칸 4 b-isle(후보 판 객체 그대로), START 12-14, END null', () => {
    expect(CUTOVER_START).toBe('2026-12-14')
    expect(CUTOVER_END).toBeNull()
    expect(CUTOVER_SWAPS.map((s) => [s.slot, s.stage.id])).toEqual([
      [3, 's-steps'],
      [4, 'b-isle'],
    ])
    expect(CUTOVER_SWAPS[0].stage).toBe(C4_STEPS)
    expect(CUTOVER_SWAPS[1].stage).toBe(C5_ISLE)
  })
  it('12-14 ~ 2027-12-31 매일 새 판 id, 칸 수 6 그대로, 나머지 칸은 같은 객체', () => {
    for (let d = '2026-12-14'; d <= '2027-12-31'; d = addDays(d, 1)) expect(planIds(d), d).toEqual(NEW_IDS)
    const p = planForDay('2026-12-14')
    expect(p).toHaveLength(PLAN_SIZE)
    for (const i of [0, 1, 2, 5]) expect(p[i]).toBe(SLIME_STAGES[i])
    expect(SLIME_STAGES.map((s) => s.id)).toEqual(BASE_IDS) // 기존 배열 불변
  })
  it('THEME: s-steps = sunset, b-isle = dusk — 명시 줄(기본값 sunset 대체가 아님)', () => {
    expect(THEME_BY_STAGE['s-steps']).toBe('sunset')
    expect(THEME_BY_STAGE['b-isle']).toBe('dusk')
    expect(themeOf('b-isle')).toBe('dusk')
  })
  it('STAGE_HINTS: 두 id = #381 C4_HINT·C5_HINT(사람형 봇 정의와 같은 4점), 반전본 키는 만들지 않는다', () => {
    expect(STAGE_HINTS['s-steps']).toEqual(C4_HINT)
    expect(STAGE_HINTS['b-isle']).toEqual(C5_HINT)
    expect(STAGE_HINTS['s-steps']).toHaveLength(4)
    expect(STAGE_HINTS['b-isle']).toHaveLength(4)
    expect(STAGE_HINTS['s-steps-m']).toBeUndefined()
    expect(STAGE_HINTS['b-isle-m']).toBeUndefined()
  })
  it('게임 안 2차 힌트(전체 추천 길)가 두 판에서 null이 아니다(guide.ts shownHintLine)', () => {
    for (const st of [C4_STEPS, C5_ISLE]) expect(shownHintLine(st), st.id).not.toBeNull()
  })
})

describe('#473 리뷰 ②-⑧ 교체 판 시작 말풍선·상태줄(KO/EN) — fallback(1단계 문구) 0', () => {
  it('s-steps·b-isle 말풍선·상태줄이 KO·EN 모두 비어 있지 않고 기본 문구와 다르다', () => {
    for (const tx of [KO, EN]) {
      for (const id of ['s-steps', 'b-isle']) {
        expect(tx.stageBubble[id]?.trim(), id).toBeTruthy()
        expect(tx.stageStatus[id]?.trim(), id).toBeTruthy()
        expect(tx.stageBubble[id], id).not.toBe(tx.startBubble)
        expect(tx.stageStatus[id], id).not.toBe(tx.startStatus)
      }
    }
  })
  it('12-14 판 순서로도 #319 규칙 그대로: 1단계 = startBubble, 2~6단계 말풍선은 서로 다르고 상태줄은 모두 있다', () => {
    const plan = planForDay('2026-12-14')
    for (const tx of [KO, EN]) {
      const bubbles = plan.map((s) => tx.stageBubble[s.id])
      expect(bubbles[0]).toBe(tx.startBubble)
      expect(new Set(bubbles.slice(1)).size).toBe(5)
      expect(plan.every((s) => !!tx.stageStatus[s.id])).toBe(true)
    }
  })
  it('b-isle은 s-bounce가 빠진 뒤 튕김판을 처음 만나는 판 — 말풍선이 발판을 소개한다', () => {
    expect(KO.stageBubble['b-isle']).toMatch(/발판/)
    expect(EN.stageBubble['b-isle']).toMatch(/pad/i)
  })
})

describe('#473 재리뷰 ① 타이틀 카드·여정 이름은 판 기준 — 돌계단 판이 Stone Steps', () => {
  const names = (day: string) => planForDay(day).map((s, i) => stageName(i, s.id))
  it('12-14부터 4단계(s-steps) = Stone Steps, 5단계(b-isle) = Bounce Isle, 3단계(기둥) ≠ Stone Steps, 6칸 이름이 모두 다르다', () => {
    const n = names('2026-12-14')
    expect(n).toEqual(['First Light', 'Morning Meadow', 'Tall Post', 'Stone Steps', 'Bounce Isle', 'Jelly Hollow'])
    expect(new Set(n).size).toBe(6)
  })
  it('교체 전 판도 6칸 이름이 모두 다르고, 기둥 판(g-wall)이 돌계단 이름을 쓰지 않는다', () => {
    const n = names('2026-12-13')
    expect(n).toEqual(['First Light', 'Morning Meadow', 'Tall Post', 'Twin Hills', 'Two Banks', 'Jelly Hollow'])
    expect(new Set(n).size).toBe(6)
  })
})

describe('#473 서버 검증 — 12-14 v:3 ids·verifyDay locked 0', () => {
  const DAY = '2026-12-14'
  it('그날 판 ids로 받고, 옛 판 ids·v:2는 거부(stale)', () => {
    expect(planForSubmit(3, DAY, NEW_IDS, NEW_IDS.map(() => []))).toMatchObject({ ok: true })
    expect(planForSubmit(3, DAY, BASE_IDS, BASE_IDS.map(() => []))).toEqual({ ok: false, error: 'stale plan @4' })
    expect(planForSubmit(2, DAY, undefined, [[]])).toEqual({ ok: false, error: 'stale client' })
  })
  it('6단계 모두 추천 길로 깬 제출 본문 → 서버 재생 cleared 6, locked 오류 0', () => {
    const plan = planForDay(DAY)
    const p: DailyProgress = plan.map((st, i) => [{ outcome: 'nest', stars: 3, score: 300 + i, hint: false, line: hintLine(st) }])
    const body = slimeSubmitBody(DAY, p, 'n', 'v')!
    expect(body.ids).toEqual(NEW_IDS)
    const sub = planForSubmit(3, DAY, body.ids, body.stages)
    expect(sub.ok).toBe(true)
    if (!sub.ok) return
    const r = verifyDay(DAY, body.stages, sub.plan)
    expect(r).toMatchObject({ ok: true, cleared: 6 })
    expect(JSON.stringify(r)).not.toMatch(/locked/)
  })
})
