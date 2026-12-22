// #582 미점검 게임 14일 사람 수 순위(scripts/metrics-unscored-rank.mjs) 오답 검사.
// 카드 오답 검사: 같은 vid가 view 5번을 보내도 사람 1 · 점수 있는 slug(minesweeper)·plop-landing이 표에 나오면 실패 · 1위 7명·2위 5명이면 '동률 → connect-four'.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  EXCLUDED_SLUGS,
  TIE_SLUG,
  formatUnavailable,
  formatUnscoredRank,
  rankBySlug,
  targetSlugs,
  unscoredSlugs,
  verdict,
  verdictLine,
} from './metrics-unscored-rank.mjs'

const LEDGER = readFileSync(new URL('../docs/team/quality/ledger.md', import.meta.url), 'utf8')

// 장부와 같은 모양의 작은 표 + 다른 표(UX 항목) — 다른 표의 행은 읽지 않아야 한다.
const MINI = `# 장부

| slug | 첫 10초 | 상태 | 마지막 점검·PR |
|---|---|---|---|
| minesweeper | 3 | 23 (전 21) · #479 | 2026-12-09 |
| connect-four | - | 미점검 | |
| nonogram | - | 미점검 | |
| reversi | 2 | 12 · #481 기준 채점 | 2026-12-12 |
| yahtzee | 2 | 12 · #480 기준 채점 | 2026-12-21 |
| plop-landing | - | 미점검 | |
| acorn-hop | - | 미점검 | |
| gridlock | - | 미점검 | |
| flywheel | - | 10 · 미점검 메모 | |

## 다른 표
| 게임 | 상태 | 메모 |
|---|---|---|
| sudoku | 미점검 | 다른 표 |
`

const v = (slug, vid, n = 1) => ({ slug, vid, n })

describe('대상 = 장부 미점검 − plop-landing·acorn-hop', () => {
  it('작은 장부: 상태가 정확히 미점검인 행만, 다른 표는 안 읽는다', () => {
    expect(unscoredSlugs(MINI)).toEqual(['connect-four', 'nonogram', 'plop-landing', 'acorn-hop', 'gridlock'])
    expect(targetSlugs(MINI)).toEqual(['connect-four', 'nonogram', 'gridlock'])
  })

  it('실제 장부: 제외 2개·점수 있는 게임·장부 밖 slug가 대상에 없다', () => {
    const t = targetSlugs(LEDGER)
    for (const s of EXCLUDED_SLUGS) expect(t).not.toContain(s)
    for (const s of ['minesweeper', '2048', 'snake', 'tetris', 'memory-game', 'reversi', 'connect-four', 'yahtzee', 'gridlock', 'hangman', 'simon', 'whack-a-mole', 'reaction-time', 'aim-trainer', 'sudoku', 'lights-out', 'mastermind', 'breakout', 'nonogram', 'sokoban', 'battleship', 'checkers', 'dots-and-boxes', 'flappy', 'pong', 'maze', 'bubble-shooter', 'word-search', 'number-memory', 'rock-paper-scissors']) expect(t).not.toContain(s)
    for (const s of ['fence-garden', 'sprout-sums', 'garden-turf', 'slug']) expect(t).not.toContain(s)
    for (const s of ['prospector', 'zero-hour', 'mahjong']) expect(t).toContain(s)
    // 제외 2개는 실제로 장부 미점검이다(목록이 헛돌지 않음).
    for (const s of EXCLUDED_SLUGS) expect(unscoredSlugs(LEDGER)).toContain(s)
    expect(new Set(t).size).toBe(t.length)
  })

  it('빈 장부·표 없는 문서 → 대상 0', () => {
    expect(targetSlugs('')).toEqual([])
    expect(targetSlugs(undefined)).toEqual([])
    expect(targetSlugs('# 제목\n본문')).toEqual([])
  })
})

describe('사람 = view distinct vid, 상위 컷 없음', () => {
  const targets = ['connect-four', 'nonogram', 'gridlock']

  it('같은 vid가 view 5번 → 사람 1·이벤트 5', () => {
    const r = rankBySlug([v('nonogram', 'v-a', 1), v('nonogram', 'v-a', 1), v('nonogram', 'v-a', 3)], targets)
    expect(r.find((x) => x.slug === 'nonogram')).toEqual({ slug: 'nonogram', people: 1, events: 5 })
  })

  it('대상 밖(minesweeper·plop-landing) 행은 표에 안 나온다, 0명 대상은 나온다', () => {
    const r = rankBySlug([v('minesweeper', 'v-a', 9), v('plop-landing', 'v-b', 9), v('gridlock', 'v-c')], targets)
    expect(r.map((x) => x.slug)).toEqual(['gridlock', 'connect-four', 'nonogram'])
    expect(r.map((x) => x.people)).toEqual([1, 0, 0])
  })

  it('빈 vid는 이벤트에만 들어간다', () => {
    const r = rankBySlug([v('gridlock', '', 4), v('gridlock', 'v-a', 1)], targets)
    expect(r[0]).toEqual({ slug: 'gridlock', people: 1, events: 5 })
  })

  it('상위 컷 없음: 대상 15개면 15줄', () => {
    const many = Array.from({ length: 15 }, (_, i) => `g${String(i).padStart(2, '0')}`)
    const rows = many.flatMap((s, i) => Array.from({ length: i }, (_, k) => v(s, `v-${k}`)))
    const r = rankBySlug(rows, many)
    expect(r).toHaveLength(15)
    expect(r[0]).toMatchObject({ slug: 'g14', people: 14 })
    expect(r[14]).toMatchObject({ slug: 'g00', people: 0 })
  })

  it('빈 데이터 → 대상 전부 0명, 이름순', () => {
    expect(rankBySlug([], targets)).toEqual([
      { slug: 'connect-four', people: 0, events: 0 },
      { slug: 'gridlock', people: 0, events: 0 },
      { slug: 'nonogram', people: 0, events: 0 },
    ])
    expect(rankBySlug(undefined, [])).toEqual([])
  })
})

const ranked = (...people) => people.map((p, i) => ({ slug: `s${i + 1}`, people: p, events: p }))

describe('판정: 1·2위 차이 ≤2명이면 동률 → connect-four', () => {
  it('1위 7명·2위 5명(차이 2) → 동률 → connect-four', () => {
    expect(verdict(ranked(7, 5, 1))).toMatchObject({ kind: 'tie', slug: TIE_SLUG, gap: 2 })
  })

  it('차이 3 → 1위 slug', () => {
    expect(verdict(ranked(8, 5, 1))).toMatchObject({ kind: 'top', slug: 's1', gap: 3 })
  })

  it('차이 0(같은 사람 수) → 동률', () => {
    expect(verdict(ranked(4, 4))).toMatchObject({ kind: 'tie', slug: TIE_SLUG, gap: 0 })
  })

  it('빈 데이터(대상 전부 0명) → 차이 0 → 동률', () => {
    expect(verdict(ranked(0, 0, 0))).toMatchObject({ kind: 'tie', slug: TIE_SLUG, gap: 0 })
  })

  it('대상 0개 → none, 대상 1개 → 그 slug', () => {
    expect(verdict([])).toMatchObject({ kind: 'none', slug: null })
    expect(verdict(ranked(1))).toMatchObject({ kind: 'top', slug: 's1' })
  })

  it('표본 부족은 1위 n<30일 때만, 판정은 그대로', () => {
    expect(verdict(ranked(29, 20))).toMatchObject({ kind: 'top', slug: 's1', lowSample: true })
    expect(verdict(ranked(30, 20))).toMatchObject({ kind: 'top', lowSample: false })
    expect(verdict(ranked(31, 29))).toMatchObject({ kind: 'tie', lowSample: false })
  })
})

describe('출력', () => {
  const asOf = Date.parse('2026-12-19T12:17:00Z')

  it('절 머리에 실행 시각·14일 창, 판정 1줄, 순위표(0명 포함), vid 원값 없음', () => {
    const r = rankBySlug([v('connect-four', 'v-secret-1'), v('nonogram', 'v-secret-2'), v('nonogram', 'v-secret-3')], ['connect-four', 'nonogram', 'gridlock'])
    const md = formatUnscoredRank({ ranked: r, asOf, excludedVids: 2 })
    expect(md).toContain('실행: 2026-12-19 12:17 UTC · 창: 2026-12-05 12:17 ~ 2026-12-19 12:17 UTC(14일)')
    expect(md).toContain('판정: 동률 → connect-four(Four in a Row) — 1위 nonogram 2명 · 2위 connect-four 1명, 차이 1 ≤ 2 · 표본 부족')
    expect(md).toContain('| 1 | nonogram | 2 | 2 |')
    expect(md).toContain('| 3 | gridlock | 0 | 0 |')
    expect(md).toContain('vid 2명의 모든 행')
    expect(md).not.toMatch(/v-secret/)
  })

  it('차이 3이면 1위 slug 판정 줄', () => {
    expect(verdictLine(verdict(ranked(8, 5)), ranked(8, 5))).toBe('판정: 1위 s1 — 1위 s1 8명 · 2위 s2 5명, 차이 3 > 2 · 표본 부족(1위 n<30, 판정은 그대로)')
  })

  it('대상 0개·행 상한 표기', () => {
    const md = formatUnscoredRank({ ranked: [], asOf, capHit: true })
    expect(md).toContain('판정: 대상 없음')
    expect(md).toContain('| - | 없음 | 0 | 0 |')
    expect(md).toContain('행 상한 도달')
  })

  it('오류는 절 머리 + 측정 없음(코드) 1줄', () => {
    const lines = formatUnavailable('AE 403').trim().split('\n').filter(Boolean)
    expect(lines).toEqual(['## 미점검 게임 14일 사람 수 순위 (#582, D-1210-01 ①)', '측정 없음(AE 403)'])
  })
})
