import { describe, expect, it } from 'vitest'
import { entryTag } from '@/lib/hit'
import { gameMeta } from '@/lib/games/gameMeta'
import { gamePages } from '@/lib/games/registry'
import { ORIGINAL_SLUGS } from '@/lib/games/nextGame'
import { DAILY_HUB_DAYS, DAILY_HUB_REF, dailyHubFirst, dailyHubHref, dailyHubOrder, dailyHubWindows } from './dailyHubFirst'

const at = (iso: string) => Date.parse(iso)
const windows = dailyHubWindows(gameMeta, ORIGINAL_SLUGS)
/** /daily 목록(page.tsx와 같은 거름) */
const dailyGames = gamePages.filter((g) => gameMeta[g.slug]?.daily).map((g) => ({ slug: g.slug }))

describe('/daily 첫 칸 = 새 오리지널 데일리(카드 593)', () => {
  it('지금 기준: dailySince가 가장 최근인 오리지널은 Meadow 2048(01-18), Clover Klondike(01-17), Meadow Sudoku(01-16), Spider Bloom(01-15), Meadow FreeCell(01-14), Botanical Mahjong(01-13), Bloom Cascade(01-12), Dewdrop Pop(01-11), Honeycomb Hexa(01-10), Vine Link(01-09), Nonogram Bloom(01-08), Meadow Peaks(01-07), Petal Stack(01-06), Nectar Pour(01-05), Tile Bloom(01-04), Dead Level(01-03), True Hue(01-02), Halve It(01-01), Moss Isle(12-21), 꽃담(12-16) — Falling Blocks(12-19)는 오리지널이 아니라 제외', () => {
    expect(gameMeta.tetris?.dailySince).toBe('2026-12-19')
    expect(ORIGINAL_SLUGS.has('tetris')).toBe(false)
    expect(gameMeta['meadow-2048']?.dailySince).toBe('2027-01-18')
    expect(gameMeta['clover-klondike']?.dailySince).toBe('2027-01-17')
    expect(gameMeta['meadow-sudoku']?.dailySince).toBe('2027-01-16')
    expect(gameMeta['spider-bloom']?.dailySince).toBe('2027-01-15')
    expect(gameMeta['meadow-freecell']?.dailySince).toBe('2027-01-14')
    expect(gameMeta['botanical-mahjong']?.dailySince).toBe('2027-01-13')
    expect(gameMeta['bloom-cascade']?.dailySince).toBe('2027-01-12')
    expect(gameMeta['dewdrop-pop']?.dailySince).toBe('2027-01-11')
    expect(gameMeta['honeycomb-hexa']?.dailySince).toBe('2027-01-10')
    expect(gameMeta['vine-link']?.dailySince).toBe('2027-01-09')
    expect(gameMeta['nonogram-bloom']?.dailySince).toBe('2027-01-08')
    expect(gameMeta['meadow-peaks']?.dailySince).toBe('2027-01-07')
    expect(gameMeta['petal-stack']?.dailySince).toBe('2027-01-06')
    expect(gameMeta['nectar-pour']?.dailySince).toBe('2027-01-05')
    expect(gameMeta['tile-bloom']?.dailySince).toBe('2027-01-04')
    expect(gameMeta['dead-level']?.dailySince).toBe('2027-01-03')
    expect(gameMeta['true-hue']?.dailySince).toBe('2027-01-02')
    expect(gameMeta['halve-it']?.dailySince).toBe('2027-01-01')
    expect(gameMeta['moss-isle']?.dailySince).toBe('2026-12-21')
    expect(gameMeta['fence-garden']?.dailySince).toBe('2026-12-16')
    expect(windows.map((w) => w.slug)).not.toContain('tetris')
    expect(windows[0]).toEqual({ slug: 'meadow-2048', from: at('2027-01-18T00:00:00Z'), until: at('2027-02-09T00:00:00Z') })
    expect(windows[1]).toEqual({ slug: 'clover-klondike', from: at('2027-01-17T00:00:00Z'), until: at('2027-02-08T00:00:00Z') })
    expect(windows[2]).toEqual({ slug: 'meadow-sudoku', from: at('2027-01-16T00:00:00Z'), until: at('2027-02-07T00:00:00Z') })
    expect(windows[3]).toEqual({ slug: 'spider-bloom', from: at('2027-01-15T00:00:00Z'), until: at('2027-02-06T00:00:00Z') })
    expect(windows[4]).toEqual({ slug: 'meadow-freecell', from: at('2027-01-14T00:00:00Z'), until: at('2027-02-05T00:00:00Z') })
    expect(windows[5]).toEqual({ slug: 'botanical-mahjong', from: at('2027-01-13T00:00:00Z'), until: at('2027-02-04T00:00:00Z') })
    expect(windows[6]).toEqual({ slug: 'bloom-cascade', from: at('2027-01-12T00:00:00Z'), until: at('2027-02-03T00:00:00Z') })
    expect(windows[7]).toEqual({ slug: 'dewdrop-pop', from: at('2027-01-11T00:00:00Z'), until: at('2027-02-02T00:00:00Z') })
    expect(windows[8]).toEqual({ slug: 'honeycomb-hexa', from: at('2027-01-10T00:00:00Z'), until: at('2027-02-01T00:00:00Z') })
    expect(windows[9]).toEqual({ slug: 'vine-link', from: at('2027-01-09T00:00:00Z'), until: at('2027-01-31T00:00:00Z') })
    expect(windows[10]).toEqual({ slug: 'nonogram-bloom', from: at('2027-01-08T00:00:00Z'), until: at('2027-01-30T00:00:00Z') })
    expect(windows[11]).toEqual({ slug: 'meadow-peaks', from: at('2027-01-07T00:00:00Z'), until: at('2027-01-29T00:00:00Z') })
    expect(windows[12]).toEqual({ slug: 'petal-stack', from: at('2027-01-06T00:00:00Z'), until: at('2027-01-28T00:00:00Z') })
    expect(windows[13]).toEqual({ slug: 'nectar-pour', from: at('2027-01-05T00:00:00Z'), until: at('2027-01-27T00:00:00Z') })
    expect(windows[14]).toEqual({ slug: 'tile-bloom', from: at('2027-01-04T00:00:00Z'), until: at('2027-01-26T00:00:00Z') })
    expect(windows[15]).toEqual({ slug: 'dead-level', from: at('2027-01-03T00:00:00Z'), until: at('2027-01-25T00:00:00Z') })
    expect(windows[16]).toEqual({ slug: 'true-hue', from: at('2027-01-02T00:00:00Z'), until: at('2027-01-24T00:00:00Z') })
    expect(windows[17]).toEqual({ slug: 'halve-it', from: at('2027-01-01T00:00:00Z'), until: at('2027-01-23T00:00:00Z') })
    expect(windows[18]).toEqual({ slug: 'moss-isle', from: at('2026-12-21T00:00:00Z'), until: at('2027-01-12T00:00:00Z') })
    expect(windows[19]).toEqual({ slug: 'fence-garden', from: at('2026-12-16T00:00:00Z'), until: at('2027-01-07T00:00:00Z') })
    expect(DAILY_HUB_DAYS).toBe(21)
  })

  it('오답 검사: 12-16~12-20은 꽃담, 12-21~12-31은 Moss Isle, 01-01은 Halve It, 01-02는 True Hue, 01-03은 Dead Level, 01-04는 Tile Bloom, 01-05는 Nectar Pour, 01-06은 Petal Stack, 01-07은 Meadow Peaks, 01-08은 Nonogram Bloom, 01-09은 Vine Link, 01-10은 Honeycomb Hexa, 01-11은 Dewdrop Pop, 01-12은 Bloom Cascade, 01-13은 Botanical Mahjong, 01-14은 Meadow FreeCell, 01-15은 Spider Bloom, 01-16은 Meadow Sudoku, 01-17은 Clover Klondike, 01-18~02-08은 Meadow 2048이 첫 칸, now=2027-02-09이면 고정이 풀린다', () => {
    for (const iso of ['2026-12-18T15:00:00Z', '2026-12-19T00:00:00Z', '2026-12-20T23:59:59Z'])
      expect(dailyHubFirst(windows, at(iso)), iso).toBe('fence-garden')
    for (const iso of ['2026-12-21T00:00:00Z', '2026-12-26T12:00:00Z', '2026-12-31T23:59:59Z'])
      expect(dailyHubFirst(windows, at(iso)), iso).toBe('moss-isle')
    expect(dailyHubFirst(windows, at('2027-01-01T12:00:00Z'))).toBe('halve-it')
    expect(dailyHubFirst(windows, at('2027-01-02T12:00:00Z'))).toBe('true-hue')
    expect(dailyHubFirst(windows, at('2027-01-03T12:00:00Z'))).toBe('dead-level')
    expect(dailyHubFirst(windows, at('2027-01-04T12:00:00Z'))).toBe('tile-bloom')
    expect(dailyHubFirst(windows, at('2027-01-05T12:00:00Z'))).toBe('nectar-pour')
    expect(dailyHubFirst(windows, at('2027-01-06T12:00:00Z'))).toBe('petal-stack')
    expect(dailyHubFirst(windows, at('2027-01-07T12:00:00Z'))).toBe('meadow-peaks')
    expect(dailyHubFirst(windows, at('2027-01-08T12:00:00Z'))).toBe('nonogram-bloom')
    expect(dailyHubFirst(windows, at('2027-01-09T12:00:00Z'))).toBe('vine-link')
    expect(dailyHubFirst(windows, at('2027-01-10T12:00:00Z'))).toBe('honeycomb-hexa')
    expect(dailyHubFirst(windows, at('2027-01-11T12:00:00Z'))).toBe('dewdrop-pop')
    expect(dailyHubFirst(windows, at('2027-01-12T12:00:00Z'))).toBe('bloom-cascade')
    expect(dailyHubFirst(windows, at('2027-01-13T12:00:00Z'))).toBe('botanical-mahjong')
    expect(dailyHubFirst(windows, at('2027-01-14T12:00:00Z'))).toBe('meadow-freecell')
    expect(dailyHubFirst(windows, at('2027-01-15T12:00:00Z'))).toBe('spider-bloom')
    expect(dailyHubFirst(windows, at('2027-01-16T12:00:00Z'))).toBe('meadow-sudoku')
    expect(dailyHubFirst(windows, at('2027-01-17T12:00:00Z'))).toBe('clover-klondike')
    for (const iso of ['2027-01-18T00:00:00Z', '2027-01-28T12:00:00Z', '2027-02-08T23:59:59Z'])
      expect(dailyHubFirst(windows, at(iso)), iso).toBe('meadow-2048')
    expect(dailyHubFirst(windows, at('2027-02-09T00:00:00Z'))).toBeNull()
    expect(dailyHubFirst(windows, at('2027-02-10T00:00:00Z'))).toBeNull()
    const order = dailyHubOrder(dailyGames, dailyHubFirst(windows, at('2026-12-20T00:00:00Z')))
    expect(order[0].slug).toBe('fence-garden')
    expect(order.map((g) => g.slug).sort()).toEqual(dailyGames.map((g) => g.slug).sort())
    expect(order.slice(1)).toEqual(dailyGames.filter((g) => g.slug !== 'fence-garden'))
  })

  it('기간 밖 diff 0: 목록은 같은 배열 그대로(registry 순서)', () => {
    expect(dailyHubOrder(dailyGames, dailyHubFirst(windows, at('2027-02-09T00:00:00Z')))).toBe(dailyGames)
    expect(dailyHubOrder(dailyGames, null)).toBe(dailyGames)
    expect(dailyHubOrder(dailyGames, 'not-a-game')).toBe(dailyGames)
  })

  it('dailySince가 아직 안 온 오리지널은 그날까지 후보가 아니고, 그날부터 21일 동안 앞 후보를 이긴다', () => {
    const meta = {
      a: { daily: true, dailySince: '2026-12-16' },
      b: { daily: true, dailySince: '2026-12-25' },
      c: { daily: true, dailySince: '2026-12-30' }, // 오리지널 아님
      d: { daily: false, dailySince: '2026-12-28' }, // 데일리 아님
      e: { daily: true }, // dailySince 없음
    }
    const w = dailyHubWindows(meta, new Set(['a', 'b', 'd', 'e']))
    expect(w.map((x) => x.slug)).toEqual(['b', 'a'])
    expect(dailyHubFirst(w, at('2026-12-24T23:59:59Z'))).toBe('a')
    expect(dailyHubFirst(w, at('2026-12-25T00:00:00Z'))).toBe('b')
    expect(dailyHubFirst(w, at('2027-01-15T23:59:59Z'))).toBe('b')
    expect(dailyHubFirst(w, at('2027-01-16T00:00:00Z'))).toBeNull()
    expect(dailyHubFirst(w, at('2026-12-15T23:59:59Z'))).toBeNull()
  })

  it('유입 태그 daily-hub는 entryTag 20자 규칙을 통과한다(분석이 버리지 않는다)', () => {
    expect(DAILY_HUB_REF).toBe('daily-hub')
    expect(entryTag(`?ref=${DAILY_HUB_REF}`)).toBe('daily-hub')
    expect(DAILY_HUB_REF.length).toBeLessThanOrEqual(20)
  })

  it('카드 링크(카드 819): 첫 칸이면 ref=daily-hub 먼저, daily=1은 그 뒤 — 둘 다 아니면 undefined(SeedCard 기본 /slug)', () => {
    expect(dailyHubHref('fence-garden', true, true)).toBe('/fence-garden?ref=daily-hub&daily=1')
    expect(entryTag('?ref=daily-hub&daily=1')).toBe('daily-hub')
    expect(dailyHubHref('clusters', true, false)).toBe('/clusters?ref=daily-hub')
    expect(dailyHubHref('snake', false, true)).toBe('/snake?daily=1')
    expect(dailyHubHref('clusters', false, false)).toBeUndefined()
  })
})
