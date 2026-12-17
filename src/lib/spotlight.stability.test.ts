import { describe, it, expect, vi } from 'vitest'

/**
 * #314 오답 검사: 데일리 게임이 1개 늘어도 그 게임의 편입 날짜(dailySince) 전까지의 선정은 그대로여야 한다.
 * 예전 방식(풀 크기 N으로 순열을 섞음)은 후보 1개 추가에 40일 중 39일이 바뀌었다(#301 32→33, #313).
 * 가상 후보를 넣으려고 gameMeta만 갈아 끼운다 — registry에 있는데 데일리가 아닌 게임(minesweeper)을 데일리로.
 */
const JOIN_DATE = '2027-01-15'

vi.mock('@/lib/games/gameMeta', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/games/gameMeta')>()
  return {
    ...actual,
    gameMeta: { ...actual.gameMeta, minesweeper: { ...actual.gameMeta.minesweeper, daily: true, dailySince: JOIN_DATE } },
  }
})

const { spotlightFor, dailyGameSlugs } = await import('./spotlight')
const { nextDayUTC } = await import('./dailyStreak')

/** 2026-12-02 main(#313 머지 뒤 후보 33개)이 보여 주던 선정 — 11-15부터 47일. 어제 예고·오늘·내일이 여기에 든다.
 * #388: Sprout Sums(dailySince 2026-12-05)가 실제 후보로 들어와 12-05부터의 선정만 바뀌었다(11-15~12-04 20일은 그대로 — 규칙대로).
 * #333: 꽃담 정원(dailySince 2026-12-16, 허브 회의 5회차)이 들어와 12-16부터의 선정만 바뀌었다(11-15~12-15 31일은 그대로).
 * #704: Falling Blocks(dailySince 2026-12-19)가 들어와 12-19부터의 선정만 바뀌었다(11-15~12-18 34일은 그대로 — 아래 BEFORE_TETRIS 검사).
 * #712: Seed Plots(dailySince 2026-12-28 = 12-26 공개 머지 + 2)가 들어와 12-28부터의 선정만 바뀌었다(11-15~12-27 43일은 그대로 — 아래 BEFORE_SEED_PLOTS 검사). */
const MAIN_PICKS =
  'interlock strata turntile sonar slime-slide clusters quadle handful hogline acorn-hop word-guess deepdive bearing unblock stackpot grasp prismbox decant handful deepdive snake quarry acorn-hop gravwell plop-landing prismbox ricochet handful slime-slide overfold hogline quarry recoil strata flapjack hunch quadle loopgrid unblock flapjack ricochet acorn-hop strata word-guess quadle fence-garden sonar'.split(
    ' ',
  )

/** #704 오답 검사: Falling Blocks(dailySince 2026-12-19)를 넣기 전 main의 11-15~12-18 34일 — 편입일 전이라 한 글자도 안 바뀌어야 한다. */
const BEFORE_TETRIS_THROUGH_1218 =
  'interlock strata turntile sonar slime-slide clusters quadle handful hogline acorn-hop word-guess deepdive bearing unblock stackpot grasp prismbox decant handful deepdive snake quarry acorn-hop gravwell plop-landing prismbox ricochet handful slime-slide overfold hogline quarry recoil strata'.split(' ')

/** #712 오답 검사: Seed Plots(dailySince 2026-12-28)를 넣기 전 main의 11-15~12-27 43일 — 편입일 전이라 한 글자도 안 바뀌어야 한다. */
const BEFORE_SEED_PLOTS_THROUGH_1227 =
  'interlock strata turntile sonar slime-slide clusters quadle handful hogline acorn-hop word-guess deepdive bearing unblock stackpot grasp prismbox decant handful deepdive snake quarry acorn-hop gravwell plop-landing prismbox ricochet handful slime-slide overfold hogline quarry recoil strata flapjack hunch quadle loopgrid unblock flapjack ricochet acorn-hop strata'.split(' ')

function datesFrom(start: string, count: number): string[] {
  const dates: string[] = []
  for (let date = start; dates.length < count; date = nextDayUTC(date)) dates.push(date)
  return dates
}

describe('스포트라이트 안정성 (#314)', () => {
  it('가상 후보(minesweeper)가 데일리 목록에 들어 있다 — 검사가 실제로 후보를 늘린 상태에서 돈다', () => {
    expect(dailyGameSlugs()).toContain('minesweeper')
  })

  it('후보를 1개 추가해도 편입 날짜 전 47일(11-15~12-31) 선정이 main과 같다', () => {
    const dates = datesFrom('2026-11-15', MAIN_PICKS.length)
    expect(dates.map((date) => spotlightFor(date))).toEqual(MAIN_PICKS)
  })

  it('#704: Falling Blocks 편입(12-19) 전 34일(11-15~12-18) 선정이 편입 전 main과 같다', () => {
    const dates = datesFrom('2026-11-15', BEFORE_TETRIS_THROUGH_1218.length)
    expect(dates.at(-1)).toBe('2026-12-18')
    expect(dates.map((date) => spotlightFor(date))).toEqual(BEFORE_TETRIS_THROUGH_1218)
  })

  it('#712: Seed Plots 편입(12-28) 전 43일(11-15~12-27) 선정이 편입 전 main과 같다', () => {
    const dates = datesFrom('2026-11-15', BEFORE_SEED_PLOTS_THROUGH_1227.length)
    expect(dates.at(-1)).toBe('2026-12-27')
    expect(dates.map((date) => spotlightFor(date))).toEqual(BEFORE_SEED_PLOTS_THROUGH_1227)
  })

  it('편입 날짜부터는 새 후보도 뽑힌다(언젠가 나온다)', () => {
    const picks = datesFrom(JOIN_DATE, 120).map((date) => spotlightFor(date))
    expect(picks).toContain('minesweeper')
  })
})
