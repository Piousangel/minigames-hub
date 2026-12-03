import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { newSlugs, NEW_WINDOW_DAYS } from '@/lib/newGames'
import { ORIGINAL_SLUGS, pickNextGames, type PickInput } from './nextGame'
import { withNewFirst } from './nextNew'

const all = gamePages.map((g) => g.slug)
const DEC2 = Date.parse('2026-12-02T12:00:00Z')
const DEC5 = Date.parse('2026-12-05T00:00:00Z')
const pick = (input: PickInput, now = DEC2) => withNewFirst(pickNextGames(input), input, newSlugs(now), now)

describe('Play next 새 게임 우선(#326)', () => {
  // #413 리뷰 ②: Sprout Sums(Puzzle 오리지널, addedDate 12-03)는 nextFrom 12-05부터 후보 — 그 전에는 main처럼 Fence Garden(꽃담 상시 홍보)
  it('12-04까지 퍼즐 게임 세션 첫 추천(run 1) same = Fence Garden(Sprout Sums는 아직 후보 아님)', () => {
    for (const now of [DEC2, Date.parse('2026-12-03T15:00:00Z'), Date.parse('2026-12-04T23:59:00Z')]) {
      for (const current of ['sudoku', 'unblock', 'minesweeper', 'flow', 'overfold']) {
        expect(pick({ current, all, exclude: [], run: 1 }, now).same, `${current} ${now}`).toEqual({ slug: 'fence-garden', reason: 'More Puzzle', original: true })
      }
    }
  })

  it('12-05 UTC부터 same = Sprout Sums(같은 장르 NEW 오리지널 중 최신)', () => {
    for (const current of ['sudoku', 'unblock', 'minesweeper', 'flow', 'overfold']) {
      expect(pick({ current, all, exclude: [], run: 1 }, DEC5).same, current).toEqual({ slug: 'sprout-sums', reason: 'More Puzzle', original: true })
    }
  })

  it('Fence Garden 자신에서는 다음 NEW 퍼즐 오리지널, 최근에 한 게임은 건너뛴다 — 첫 칸 보류가 없을 때', () => {
    const none = new Set<string>()
    expect(pick({ current: 'fence-garden', all, exclude: [], run: 1, hold: none }).same?.slug).toBe('slime-slide')
    expect(pick({ current: 'fence-garden', all, exclude: [], run: 1, hold: none }, DEC5).same?.slug).toBe('sprout-sums')
    expect(pick({ current: 'fence-garden', all, exclude: ['sprout-sums'], run: 1, hold: none }, DEC5).same?.slug).toBe('slime-slide')
    expect(pick({ current: 'sudoku', all, exclude: ['sprout-sums', 'fence-garden'], run: 1, hold: none }, DEC5).same?.slug).toBe('slime-slide')
  })

  it('#392 관문 미달(말랑, FIRST_SLOT_HOLD)은 NEW여도 첫 칸에 오지 않는다', () => {
    expect(pick({ current: 'fence-garden', all, exclude: [], run: 1 }).same?.slug).not.toBe('slime-slide')
    expect(pick({ current: 'sudoku', all, exclude: ['fence-garden'], run: 1 }).same?.slug).not.toBe('slime-slide')
  })

  it('run ≥ 2·NEW 없는 장르·NEW 창이 지난 뒤는 원래 결과 그대로(다른 게임 추천 순서 불변)', () => {
    // NEW 창이 모두 지난 시각 = 가장 늦은 addedDate + 창 + 1일(Sprout Sums 12-03 공개가 들어와도 '지난 뒤'가 되게, #388)
    const latestAdded = Math.max(...Object.values(gameMeta).map((m) => (m.addedDate ? Date.parse(`${m.addedDate}T00:00:00Z`) : 0)))
    const later = Math.max(DEC2, latestAdded) + (NEW_WINDOW_DAYS + 1) * 86_400_000
    for (const current of all) {
      for (const run of [2, 3, 4]) {
        const input = { current, all, exclude: [], run }
        expect(pick(input), `${current} run ${run}`).toEqual(pickNextGames(input))
      }
      const first = { current, all, exclude: [], run: 1 }
      expect(pick(first, later), `${current} expired`).toEqual(pickNextGames(first))
      // 같은 장르에 NEW 오리지널이 없으면(예: Classic) run 1도 그대로
      const freshSame = newSlugs(DEC2).filter((s) => s !== current && ORIGINAL_SLUGS.has(s) && gameMeta[s]?.category === gameMeta[current]?.category)
      if (freshSame.length === 0) expect(pick(first), `${current} no new in category`).toEqual(pickNextGames(first))
    }
  })

  it('규칙 유지: same은 같은 장르, diff와 다르고, diff 카드는 바뀌지 않는다', () => {
    for (const current of all) {
      const input = { current, all, exclude: [], run: 1 }
      const a = pickNextGames(input)
      const b = pick(input)
      expect(b.diff).toEqual(a.diff)
      if (b.same) expect(gameMeta[b.same.slug].category).toBe(gameMeta[current].category)
      if (b.same && b.diff) expect(b.same.slug).not.toBe(b.diff.slug)
      expect(b.same?.slug).not.toBe(current)
    }
  })
})
