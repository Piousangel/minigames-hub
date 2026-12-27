import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { ORIGINAL_SLUGS } from '@/lib/games/nextGame'
import { DAILY_URL_SLUGS, wantsDailyFromUrl } from '@/lib/games/dailyFirst'
import { dailyHubWindows } from '@/lib/games/dailyHubFirst'
import { dailyAccess } from '@/lib/games/tetris/daily'
import { gameSourceMap, parseRendererCases } from '@/lib/seo/gitLastmod'
import { entryTag } from '@/lib/hit'
import { GardenGameGrid, categoryOf } from './GardenHub'
import { DailyHubGrid } from './DailyHubGrid'

// /daily 격자(카드 593): 기간 밖이면 예전 GardenGameGrid와 같은 출력(카드 819의 daily=1 4개만 빼고), 기간 안이면 꽃담 첫 칸 + 그 링크에만 ?ref=daily-hub.
const at = (iso: string) => Date.parse(iso)
const games = gamePages.filter((g) => gameMeta[g.slug]?.daily)
const cards = games.map((g) => ({ slug: g.slug, h1: g.h1, shortDescription: g.shortDescription, category: categoryOf(g.slug) }))
const windows = dailyHubWindows(gameMeta, ORIGINAL_SLUGS)
// page.tsx와 같은 props(daily=1 목록 = DAILY_URL_SLUGS)
const grid = (builtAt: number) => <DailyHubGrid games={cards} label="Daily games" windows={windows} builtAt={builtAt} dailyParamSlugs={DAILY_URL_SLUGS} />
const hrefs = (root: ParentNode) => [...root.querySelectorAll('li > div > a')].map((a) => a.getAttribute('href'))
const html = (s: string) => {
  const d = document.createElement('div')
  d.innerHTML = s
  return d
}
/** 첫 칸이 아닐 때 기대 href — `?daily=1`을 읽는 게임만 daily=1, 나머지는 예전 그대로 `/slug`. */
const plain = (slug: string) => (DAILY_URL_SLUGS.includes(slug) ? `/${slug}?daily=1` : `/${slug}`)

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

describe('DailyHubGrid(/daily 첫 칸, 카드 593)', () => {
  it('기간 밖: 02-09(Meadow 2048 dailySince 01-18 + 21일 다음 날) 빌드의 정적 HTML이 GardenGameGrid와 daily=1 4개 말고는 글자까지 같다', () => {
    vi.setSystemTime(new Date('2027-02-09T00:00:00Z'))
    const out = renderToStaticMarkup(grid(at('2027-02-09T00:00:00Z')))
    const before = renderToStaticMarkup(<GardenGameGrid games={games} label="Daily games" />)
    expect(out.split('?daily=1"').length - 1).toBe(DAILY_URL_SLUGS.length)
    expect(out.replaceAll('?daily=1"', '"')).toBe(before)
    // 마운트 뒤(클라이언트 시계)도 그대로
    const { container } = render(grid(at('2027-02-09T00:00:00Z')))
    const { container: old } = render(<GardenGameGrid games={games} label="Daily games" />)
    expect(container.innerHTML.replaceAll('?daily=1"', '"')).toBe(old.innerHTML)
  })

  it('기간 안 빌드: 정적 HTML 첫 칸이 꽃담이고 그 링크에만 ?ref=daily-hub(&daily=1), 카드 수·나머지 순서는 그대로', () => {
    vi.setSystemTime(new Date('2026-12-20T03:00:00Z'))
    const root = html(renderToStaticMarkup(grid(at('2026-12-20T03:00:00Z'))))
    const h = hrefs(root)
    expect(h).toHaveLength(cards.length)
    expect(h[0]).toBe('/fence-garden?ref=daily-hub&daily=1')
    expect(h.filter((x) => x?.includes('ref=')).length).toBe(1)
    expect(h.slice(1)).toEqual(cards.filter((c) => c.slug !== 'fence-garden').map((c) => plain(c.slug)))
    expect(cards[0].slug).not.toBe('fence-garden') // 예전 순서에서는 맨 앞이 아니었다(옮긴 게 보이는 검사)
  })

  it('클라이언트 시계로 다시 고른다: 빌드가 기간 안(12-20)이어도 지금이 02-09이면 마운트 뒤 예전 순서·태그 0', () => {
    vi.setSystemTime(new Date('2027-02-09T00:00:00Z'))
    const { container } = render(grid(at('2026-12-20T00:00:00Z')))
    expect(hrefs(container)).toEqual(cards.map((c) => plain(c.slug)))
  })

  it('빌드가 기간 전(12-15)이어도 지금이 12-19면 마운트 뒤 꽃담이 첫 칸', () => {
    vi.setSystemTime(new Date('2026-12-19T01:00:00Z'))
    const { container } = render(grid(at('2026-12-15T12:00:00Z')))
    expect(hrefs(container)[0]).toBe('/fence-garden?ref=daily-hub&daily=1')
  })
})

/**
 * 카드 819: /daily 링크 36개의 착지 판 — 빈 저장소로 처음 온 사람이 카드를 누르면 무엇이 열리나.
 * - 'today': 쿼리 없이도 오늘 판(Daily 눌림·데일리 전용 판). 링크는 예전 그대로 `/slug`.
 * - 'daily=1': 쿼리가 없으면 연습·Classic·손 레벨로 연다 → 링크에 daily=1(dailyFirst DAILY_URL_SLUGS).
 * - 'practice': 처음 온 사람에게 연습을 먼저 여는 게임 설계(링크로 바꾸지 않는다).
 *   Plop Landing은 `plop:played`가 없으면 연습부터 — 첫 판에서 착지를 익히게 한 설계라 그대로 둔다(Play next도 그때는 후보에서 뺀다, dailyFirst opensDaily).
 * 둘째 칸은 12-18 라이브 실측(390×844, 빈 저장소, `.work/hub-retention-1218/data/dailyhub-landing.json`)에서 본 첫 화면.
 * 새 데일리 게임이 생기면 이 표에 한 줄을 더해야 초록이 된다.
 */
type Landing = 'today' | 'daily=1' | 'practice'
const LANDING: Record<string, [Landing, string]> = {
  'fence-garden': ['daily=1', 'How to play → Skip → 연습 Turn 1 of 5 · daily=1이면 Daily garden #N'],
  snake: ['daily=1', 'Classic(Daily 안 눌림) · daily=1이면 Daily #N'],
  tetris: ['daily=1', 'Classic · daily=1이면 Today’s blocks · Daily #N(출시일 전엔 Classic 그대로)'],
  unblock: ['daily=1', 'data-mode=levels · daily=1이면 data-mode=daily Today’s garden'],
  'plop-landing': ['practice', 'plop:played 없으면 연습 판'],
  'word-guess': ['today', 'Daily 눌림'],
  ricochet: ['today', 'Daily 눌림'],
  stackpot: ['today', '📅 Daily 눌림'],
  overfold: ['today', 'Daily 눌림'],
  splice: ['today', 'Puzzle(오늘 날짜 시드) 눌림'],
  quarry: ['today', 'Daily(저장 모드 없으면 daily)'],
  decant: ['today', 'Daily 눌림'],
  duplex: ['today', 'Daily'],
  deepdive: ['today', 'Daily 눌림'],
  sonar: ['today', 'Daily 눌림'],
  handful: ['today', 'Daily 눌림'],
  flapjack: ['today', 'Daily 눌림'],
  interlock: ['today', 'Daily 눌림'],
  clusters: ['today', 'Daily 눌림'],
  quadle: ['today', 'Daily 눌림'],
  equate: ['today', 'Daily 눌림'],
  beatline: ['today', 'Daily 눌림'],
  turntile: ['today', 'Daily 눌림'],
  grasp: ['today', 'Daily 눌림'],
  hogline: ['today', 'Daily 눌림'],
  prismbox: ['today', 'Daily 눌림'],
  gravwell: ['today', 'Daily 눌림'],
  loopgrid: ['today', 'Daily 눌림'],
  bearing: ['today', 'Daily 눌림'],
  strata: ['today', 'Daily 눌림'],
  bankshot: ['today', 'Daily 눌림'],
  recoil: ['today', 'Daily 눌림'],
  hunch: ['today', 'Daily 눌림'],
  'acorn-hop': ['today', 'Daily 눌림'],
  'slime-slide': ['today', 'Daily #N 눌림'],
  'sprout-sums': ['today', 'How to play 연습 덩굴 → 오늘의 화단(데일리 전용 게임)'],
  'moss-isle': ['today', 'Today 눌림'],
  'halve-it': ['today', 'Daily #N 눌림'],
  'true-hue': ['today', 'Daily #N 눌림'],
  'dead-level': ['today', 'Daily #N 눌림'],
  'tile-bloom': ['today', 'Daily #N 눌림'],
  'nectar-pour': ['today', 'Daily #N 눌림'],
  'petal-stack': ['today', 'Daily #N 눌림'],
  'meadow-peaks': ['today', 'Daily #N 눌림'],
  'nonogram-bloom': ['today', 'Daily #N 눌림'],
  'vine-link': ['today', 'Daily #N 눌림'],
  'honeycomb-hexa': ['today', 'Daily #N 눌림'],
  'dewdrop-pop': ['today', 'Daily #N 눌림'],
  'bloom-cascade': ['today', 'Daily #N 눌림'],
  'botanical-mahjong': ['today', 'Daily #N 눌림'],
  'meadow-freecell': ['today', 'Daily #N 눌림'],
  'spider-bloom': ['today', 'Daily #N 눌림'],
  'meadow-sudoku': ['today', 'Daily #N 눌림'],
  'clover-klondike': ['today', 'Daily #N 눌림'],
  'meadow-2048': ['today', 'Daily #N 눌림'],
}

const root = path.resolve(__dirname, '../../..')
const filesOf = (unit: string): string[] => {
  const abs = path.join(root, unit)
  if (!statSync(abs).isDirectory()) return [unit]
  return readdirSync(abs, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => path.posix.join(unit, f))
}
/** 게임 코드가 진입 URL의 `daily`를 읽는 자리 — wantsDailyFromUrl·dailyAccess 호출, 또는 location.search에서 바로 get('daily'). */
const READS_DAILY_URL = /\b(?:wantsDailyFromUrl|dailyAccess)\(\s*(?:window\.)?location\.search|URLSearchParams\(\s*(?:window\.)?location\.search\s*\)\.get\(\s*['"]daily['"]/

describe('/daily 링크 55개 착지 표(카드 819 · #680 Moss Isle + Halve It + True Hue + Dead Level + Tile Bloom + Nectar Pour + Petal Stack + Meadow Peaks + Nonogram Bloom + Vine Link + Honeycomb Hexa + Dewdrop Pop + Bloom Cascade + Botanical Mahjong + Meadow FreeCell + Spider Bloom + Meadow Sudoku + Clover Klondike + Meadow 2048 포함)', () => {
  const daily = games.map((g) => g.slug)

  it('표가 /daily의 데일리 게임과 꼭 같다 — 새 데일리 게임이 표에 없으면 빨강', () => {
    expect(daily.filter((s) => !(s in LANDING)), '착지 표에 없는 데일리 게임 — LANDING에 한 줄 더한다').toEqual([])
    expect(Object.keys(LANDING).filter((s) => !daily.includes(s)), '데일리가 아닌데 표에 남은 줄').toEqual([])
    expect(daily).toHaveLength(55)
  })

  it("'daily=1' 줄 = dailyFirst DAILY_URL_SLUGS(한 곳) = 게임 코드에서 진입 URL의 daily를 읽는 게임", () => {
    const urlRows = Object.entries(LANDING).filter(([, [l]]) => l === 'daily=1').map(([s]) => s)
    expect([...DAILY_URL_SLUGS].sort()).toEqual(urlRows.sort())

    const cases = parseRendererCases(readFileSync(path.join(root, 'src/components/GameRenderer.tsx'), 'utf8'))
    const map = gameSourceMap(root, new Set(cases.values()))
    const readers = games
      .filter((g) => {
        const units = map.get(cases.get(g.game)!)
        expect(units, g.slug).toBeDefined()
        return units!.flatMap(filesOf).some((f) => READS_DAILY_URL.test(readFileSync(path.join(root, f), 'utf8')))
      })
      .map((g) => g.slug)
    expect(readers.sort(), '진입 URL의 daily를 읽는 데일리 게임 — DAILY_URL_SLUGS·착지 표와 같아야 한다').toEqual(urlRows.sort())
  })

  it.each(Object.entries(LANDING))('%s: 첫 칸 아님·첫 칸 링크가 착지 표대로다', (slug, [landing]) => {
    const want = landing === 'daily=1' ? `/${slug}?daily=1` : `/${slug}`
    vi.setSystemTime(new Date('2027-02-09T00:00:00Z')) // 기간 밖 = 첫 칸 없음
    const out = hrefs(html(renderToStaticMarkup(grid(at('2027-02-09T00:00:00Z')))))
    expect(out).toContain(want)
    expect(out.filter((h) => h?.split('?')[0] === `/${slug}`)).toEqual([want])
    // 이 게임이 첫 칸일 때: ref=daily-hub가 먼저, daily=1은 착지 표대로
    const one = [{ slug, from: 0, until: Number.MAX_SAFE_INTEGER }]
    const first = hrefs(html(renderToStaticMarkup(<DailyHubGrid games={cards} label="Daily games" windows={one} builtAt={0} dailyParamSlugs={DAILY_URL_SLUGS} />)))[0]
    expect(first).toBe(landing === 'daily=1' ? `/${slug}?ref=daily-hub&daily=1` : `/${slug}?ref=daily-hub`)
  })

  it('꽃담 첫 칸 링크: 유입 태그는 그대로 daily-hub, 게임은 오늘 판 쿼리로 읽는다', () => {
    const q = '?ref=daily-hub&daily=1'
    expect(entryTag(q)).toBe('daily-hub')
    expect(wantsDailyFromUrl(q)).toBe(true)
    // Falling Blocks: 출시일(12-17) 뒤엔 Daily로 열고, 그 전엔 예전처럼 무시(Classic) — 게임 쪽 동작 그대로
    expect(dailyAccess('?daily=1', '2026-12-19').startDaily).toBe(true)
    expect(dailyAccess('?daily=1', '2026-12-16').startDaily).toBe(false)
  })
})
