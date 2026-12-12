import { describe, expect, it } from 'vitest'
import { doneKey } from '@/lib/daily/result'
import { DAILY_ANCHOR, bestOn, dailyGarden, parseDailyRecord } from '@/lib/games/fencegarden/daily'
import { editionFor } from './edition'
import { FIRST_GARDEN, readGarden } from './garden'
import { CARD_SLUGS, LEAD_ANCHOR, LEAD_SLUG, LEAD_SOLVED_KEY, cardPick, leadMin, leadSolvedOn, readLeadDone } from './lead'

function store(entries: Record<string, string>): Pick<Storage, 'getItem'> {
  return { getItem: (k) => (k in entries ? entries[k] : null) }
}
const DAY = '2026-12-12'
const today = editionFor(new Date(`${DAY}T12:00:00Z`))
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** 게임이 푼 날 남기는 기록(턴 = 그날 최소). */
const solved = (date: string, turns = dailyGarden(date).min) => ({ [LEAD_SOLVED_KEY]: JSON.stringify({ date, turns }) })
/** 오늘의 정원 한 판이 끝난 R5 완료 기록(결과 무관 — fenced 0 = 턴을 다 씀, 1 = 풀었음). */
const ended = (day: string, fenced = 0) => ({ [doneKey(day, LEAD_SLUG)]: JSON.stringify({ slug: LEAD_SLUG, day, primary: { label: 'fenced', value: fenced }, streak: 1, bloomed: true }) })
const gardenDone = (day: string, slug: string) => ({ [doneKey(day, slug)]: JSON.stringify({ slug, day, primary: { label: 'points', value: 58 }, streak: 1, bloomed: true }) })

describe('꽃담 오늘 판 기록 판정 = 게임 parseDailyRecord와 같은 엄격도(#648 리뷰 ③)', () => {
  it('풀 슬롯 0번 날짜가 게임과 같고, 400일(앵커 전후) 최소 턴이 게임 dailyGarden(date).min과 같다', () => {
    expect(LEAD_ANCHOR).toBe(DAILY_ANCHOR)
    for (let i = -20; i < 380; i++) {
      const d = shift(DAILY_ANCHOR, i)
      expect(leadMin(d), d).toBe(dailyGarden(d).min)
    }
  })

  it('저장값 × 날짜 행렬에서 홈 판정 = 게임 판정(bestOn(parseDailyRecord(raw), date) !== null)', () => {
    const dates = [DAY, shift(DAY, -1), shift(DAY, 1), '2026-12-10', '2027-03-01']
    const raws: (string | null)[] = [null, '', '{', 'null', '[]', '42', '"x"', JSON.stringify({ date: DAY }), JSON.stringify({ turns: 4 }), JSON.stringify({ date: 20261212, turns: 4 })]
    for (const d of dates) {
      const min = dailyGarden(d).min
      for (const t of [min - 1, min, min + 1, min + 2, min + 3, min + 0.5, -1, 0, '4'] as unknown[]) raws.push(JSON.stringify({ date: d, turns: t }))
      raws.push(JSON.stringify({ date: '2026-02-31', turns: min }), JSON.stringify({ date: `${d}T00:00`, turns: min }))
    }
    for (const date of dates) {
      for (const raw of raws) expect(leadSolvedOn(raw, date), `${date} ${raw}`).toBe(bestOn(parseDailyRecord(raw), date) !== null)
    }
  })
})

describe('오늘 꽃담을 끝냄(readLeadDone) = 오늘의 정원 한 판 끝(결과 무관) ∪ 오늘 판 풀이', () => {
  it('빈 저장소 = 안 끝냄', () => {
    expect(readLeadDone(store({}), today)).toBe(false)
  })

  it('R5 완료 기록(garden:done:<UTC>:fence-garden)이 오늘이면 결과와 무관하게 끝냄 — 턴을 다 쓴 판(fenced 0)도', () => {
    expect(readLeadDone(store(ended(DAY, 0)), today)).toBe(true)
    expect(readLeadDone(store(ended(DAY, 1)), today)).toBe(true)
    expect(readLeadDone(store(ended(shift(DAY, -1))), today)).toBe(false) // 어제 판
  })

  it('오늘 판을 푼 기록만 있어도(#649 배포 전 기록) 끝냄, 어제 기록·턴이 그날 범위 밖이면 안 끝냄', () => {
    const min = dailyGarden(DAY).min
    expect(readLeadDone(store(solved(DAY)), today)).toBe(true)
    expect(readLeadDone(store(solved(DAY, min + 2)), today)).toBe(true)
    expect(readLeadDone(store(solved(DAY, min + 3)), today)).toBe(false)
    expect(readLeadDone(store(solved(DAY, min - 1)), today)).toBe(false)
    expect(readLeadDone(store(solved(shift(DAY, -1))), today)).toBe(false)
  })

  it.each([
    ['완료 기록 slug 다름', { [doneKey(DAY, LEAD_SLUG)]: JSON.stringify({ slug: 'plop-landing', day: DAY, primary: { label: 'fenced', value: 0 } }) }],
    ['완료 기록 깨짐', { [doneKey(DAY, LEAD_SLUG)]: '{broken' }],
    ['풀이 기록 깨짐', { [LEAD_SOLVED_KEY]: '{broken' }],
    ['세트 진행만 있음(연습 판은 세지 않음)', { 'best:fence-garden:set': JSON.stringify({ v: 1, cur: 3, best: [3, 3, 3, null, null, null, null, null, null, null, null, null] }) }],
  ])('%s → 안 끝냄, 던지지 않는다', (_name, entries) => {
    expect(readLeadDone(store(entries), today)).toBe(false)
  })

  it('getItem이 던지는 저장소는 안 끝냄', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError')
      },
    }
    expect(readLeadDone(throwing, today)).toBe(false)
  })

  // UTC 자정 = KST 09:00. 꽃담 오늘 판·R5 키 모두 UTC 날짜라 그 순간에 카드가 꽃담으로 돌아간다.
  it.each([
    ['UTC 12-12 23:59:59 (KST 12-13 08:59:59)', '2026-12-12T23:59:59Z', true],
    ['UTC 12-13 00:00:00 (KST 12-13 09:00:00)', '2026-12-13T00:00:00Z', false],
  ])('자정 경계 %s: 12-12 기록은 %s', (_label, iso, expected) => {
    const ed = editionFor(new Date(iso))
    expect(readLeadDone(store(solved('2026-12-12')), ed)).toBe(expected)
    expect(readLeadDone(store(ended('2026-12-12')), ed)).toBe(expected)
  })
})

describe('카드 권유(cardPick)', () => {
  const mid = readGarden(store(gardenDone(DAY, 'plop-landing')), today, DAY)
  const full = readGarden(store({ ...gardenDone(DAY, 'slime-slide'), ...gardenDone(DAY, 'plop-landing'), ...gardenDone(DAY, 'acorn-hop') }), today, DAY)

  it('권할 수 있는 게임 = 꽃담 + 정원 3종', () => {
    expect(CARD_SLUGS).toEqual(['fence-garden', 'slime-slide', 'plop-landing', 'acorn-hop'])
  })

  it('꽃담을 안 끝냈으면 정원 상태와 무관하게 꽃담', () => {
    expect(cardPick(FIRST_GARDEN, false)).toBe('fence-garden')
    expect(cardPick(mid, false)).toBe('fence-garden')
    expect(cardPick(full, false)).toBe('fence-garden')
  })

  it('꽃담을 끝냈으면 정원의 안 핀 첫 칸(말랑 → 뿅 → 도토리), 다 피었으면 null(/daily)', () => {
    expect(cardPick(FIRST_GARDEN, true)).toBe('slime-slide')
    expect(cardPick(mid, true)).toBe('slime-slide')
    expect(cardPick(readGarden(store(gardenDone(DAY, 'slime-slide')), today, DAY), true)).toBe('plop-landing')
    expect(cardPick(full, true)).toBeNull()
  })
})
