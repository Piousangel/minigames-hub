import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { ARTICLES, GUIDES, guideForGame } from './index'

describe('content registry', () => {
  it('공략 slug는 모두 실제 게임 slug이고 중복이 없다', () => {
    const games = new Set(gamePages.map((g) => g.slug))
    const slugs = GUIDES.map((g) => g.slug)
    expect(slugs.filter((s) => !games.has(s))).toEqual([])
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('공략·기사 slug가 서로 겹치지 않는다(/guides/<slug> 충돌 방지)', () => {
    const all = [...GUIDES.map((g) => g.slug), ...ARTICLES.map((a) => a.slug)]
    expect(new Set(all).size).toBe(all.length)
  })

  it('battleship 공략이 등록되어 게임 페이지에서 링크된다', () => {
    const g = guideForGame('battleship')
    expect(g?.sections.length).toBeGreaterThanOrEqual(5)
    expect(g?.tables?.[0].rows.every((r) => r.length === g.tables![0].columns.length)).toBe(true)
  })
})

describe('fence-garden 공략(#326)', () => {
  const g = guideForGame('fence-garden')!
  const words = (xs: string[]) => xs.join(' ').split(/\s+/).filter(Boolean).length
  it('등록되어 있고 본문 600~900단어(섹션 제목·문단·목록)', () => {
    expect(g).toBeDefined()
    const n = words(g.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])]))
    expect(n).toBeGreaterThanOrEqual(600)
    expect(n).toBeLessThanOrEqual(900)
  })
  it('표 12행(12판)·열 수 일치, FAQ ≥ 3, HowTo 단계 ≥ 3', () => {
    expect(g.tables![0].rows).toHaveLength(12)
    expect(g.tables![0].rows.every((r) => r.length === g.tables![0].columns.length)).toBe(true)
    expect(g.faq!.length).toBeGreaterThanOrEqual(3)
    expect(g.howTo!.steps.length).toBeGreaterThanOrEqual(3)
  })
  it('공략 FAQ 질문이 게임 페이지 FAQ와 겹치지 않는다(같은 질문 두 페이지 = 중복 콘텐츠)', async () => {
    const { gamePages } = await import('@/lib/games/registry')
    const gameQs = new Set(gamePages.find((p) => p.slug === 'fence-garden')!.faq.map((f) => f.q))
    for (const f of g.faq!) expect(gameQs.has(f.q), f.q).toBe(false)
  })
})

describe('fence-garden 공략 표 = 실제 엔진(#326 — 글의 수치가 게임과 어긋나면 실패)', () => {
  it('판별 최소 턴·꽃·잡초·돌 수, 첫 수 개수, 3턴 판의 "최소 유지" 첫 수 수', async () => {
    const { GARDEN_SET, gardenPuzzleAt } = await import('@/lib/games/fencegarden/garden')
    const { applyMove, hopGoal, initialState, legalMoves, solveHop } = await import('@/lib/games/fencegarden/engine')
    const rows = guideForGame('fence-garden')!.tables![0].rows
    GARDEN_SET.forEach((def, i) => {
      const p = gardenPuzzleAt(i)
      const s0 = initialState(p)
      const ms = legalMoves(p, s0)
      expect(rows[i].slice(0, 6), `garden ${def.no}`).toEqual(
        [def.no, def.min, p.flowers.length, p.weeds.length, p.fixed.length, ms.length].map(String),
      )
      if (def.min !== 3) return // 4턴 판의 전수(3턴 탐색 × 첫 수)는 느려서 3턴 판만 다시 센다
      const keep = ms.filter((m) => {
        const s1 = applyMove(s0, m)
        if (hopGoal(p, s1)) return true
        return solveHop({ ...p, start: s1.pos, fixed: [...s1.fences], turns: 2 }, 2).min != null
      }).length
      expect(rows[i][6], `garden ${def.no} keep`).toBe(String(keep))
    })
  }, 60_000)
})

// #494(D-1208-02 R3): 트래픽 상위 20 중 공략이 없던 5게임. 수치는 측정 스냅숏에서만 읽고(파일이 snapshot을 import),
// 본문 ≥800단어·재현 명령·표 열 수·공략 FAQ가 게임 페이지 FAQ와 겹치지 않는지 본다.
describe('#494 새 공략 6편', () => {
  const NEW = ['slime-slide', 'reversi', 'snake', 'plop-landing', 'overload', 'ricochet']
  const words = (xs: string[]) => xs.join(' ').split(/\s+/).filter(Boolean).length
  for (const slug of NEW) {
    it(`${slug}: 등록·본문 ≥800단어·재현 명령·표·FAQ·HowTo`, () => {
      const g = guideForGame(slug)!
      expect(g, slug).toBeDefined()
      const body = g.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])])
      expect(words(body), slug).toBeGreaterThanOrEqual(800)
      expect(body.join(' '), slug).toContain(`npx tsx scripts/measure/${slug}.mts`)
      for (const t of g.tables!) expect(t.rows.every((r) => r.length === t.columns.length), slug).toBe(true)
      expect(g.faq!.length).toBeGreaterThanOrEqual(3)
      expect(g.howTo!.steps.length).toBeGreaterThanOrEqual(3)
      expect((g.seoTitle ?? g.title).length).toBeLessThanOrEqual(47)
      const gameQs = new Set(gamePages.find((p) => p.slug === slug)!.faq.map((f) => f.q))
      for (const f of g.faq!) expect(gameQs.has(f.q), f.q).toBe(false)
    })
  }

  // 래칫(D-1208-02 R3 /guides ≥30 충족): 하한을 30으로 올린다. 줄이면 실패.
  it('공략·기사 합계 ≥30(24 → +6, R3)', () => {
    expect(GUIDES.length + ARTICLES.length).toBeGreaterThanOrEqual(30)
  })
})
