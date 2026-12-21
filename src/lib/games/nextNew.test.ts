import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { newSlugs, NEW_WINDOW_DAYS } from '@/lib/newGames'
import { FIRST_SLOT_HOLD, ORIGINAL_SLUGS, pickNextGames, type PickInput } from './nextGame'
import { withNewFirst } from './nextNew'

const all = gamePages.map((g) => g.slug)
const DEC2 = Date.parse('2026-12-02T12:00:00Z')
const pick = (input: PickInput, now = DEC2) => withNewFirst(pickNextGames(input), input, newSlugs(now))

describe('Play next 새 게임 우선(#326)', () => {
  // #388: Sprout Sums(Puzzle 오리지널, addedDate 12-03 — 12-02 정오 기준 '하루 앞 NEW' 허용)가 최신 NEW 퍼즐 오리지널이 됐다.
  it('퍼즐 게임 세션 첫 추천(run 1) same = Sprout Sums(같은 장르 NEW 오리지널 중 최신)', () => {
    for (const current of ['sudoku', 'unblock', 'minesweeper', 'flow', 'overfold']) {
      expect(pick({ current, all, exclude: [], run: 1 }).same, current).toEqual({ slug: 'sprout-sums', reason: 'More Puzzle', original: true })
    }
  })

  it('기본 FIRST_SLOT_HOLD 해제 후(D-1203-15 ⑥): Fence Garden 자신에서는 다음 NEW 퍼즐 오리지널(Slime Slide)이 첫 칸에 정상 포함된다', () => {
    expect(FIRST_SLOT_HOLD.has('slime-slide')).toBe(false)
    expect(pick({ current: 'fence-garden', all, exclude: [], run: 1 }).same?.slug).toBe('sprout-sums')
    expect(pick({ current: 'fence-garden', all, exclude: ['sprout-sums'], run: 1 }).same?.slug).toBe('slime-slide')
    expect(pick({ current: 'sudoku', all, exclude: ['sprout-sums', 'fence-garden'], run: 1 }).same?.slug).toBe('slime-slide')
  })

  it('#392 보류(hold) 메커니즘: 명시적 hold에 든 게임은 NEW여도 첫 칸에 오지 않는다', () => {
    const hold = new Set(['slime-slide'])
    expect(pick({ current: 'fence-garden', all, exclude: ['sprout-sums'], run: 1, hold }).same?.slug).not.toBe('slime-slide')
    expect(pick({ current: 'sudoku', all, exclude: ['sprout-sums', 'fence-garden'], run: 1, hold }).same?.slug).not.toBe('slime-slide')
  })

  it('run ≥ 2·NEW 없는 장르·NEW 창이 지난 뒤는 원래 결과 그대로(다른 게임 추천 순서 불변)', () => {
    // NEW 창이 모두 지난 시각 = 가장 늦은 addedDate + 창 + 1일(Sprout Sums 12-05 공개가 들어와도 '지난 뒤'가 되게, #388)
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
