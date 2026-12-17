import { describe, expect, it } from 'vitest'
import { guide } from '@/content/guides/rock-grove'
import { GAME_INTROS } from '@/lib/games/gameIntros'
import { OBJECTIVES } from '@/lib/games/objectives'
import { gamePages } from '@/lib/games/registry'
import { TABLE_DAYS, todayPuzzle } from './daily'
import { blindCount, countSolutions, isStructural, N, PER_LINE, practicePuzzle, SOLUTIONS, touchingCells, transformPuzzle, wrongCount, type Layout, type Puzzle } from './engine'

// #726 리뷰 ② 2 교훈(소개·FAQ 문장이 엔진과 어긋남)을 처음부터: 공개 글(registry·소개·공략·목표 띠)의 수치·규칙 문장을 엔진과 대조한다.
// 오답 검사: 글의 수치(722 · 12/93/319 · 바위 수 표 · 숫자 0~4)가 엔진 계산과 다르거나, '틀린 개수 1'·'군더더기 바위'처럼 글이 부정한 일이
// 엔진에서 일어나면 빨강. 상용 퍼즐 이름이 섞여도 빨강(카드 이름 규칙).
const page = gamePages.find((g) => g.slug === 'rock-grove')!
const DATES = Array.from({ length: TABLE_DAYS }, (_, i) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10))
const puzzles = DATES.map(todayPuzzle)
const allText = [
  page.title,
  page.metaDescription,
  page.shortDescription,
  ...page.howToPlay,
  ...page.strategy,
  ...page.faq.flatMap((f) => [f.q, f.a]),
  GAME_INTROS['rock-grove'],
  OBJECTIVES['rock-grove'],
  guide.title,
  guide.description,
  ...guide.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])]),
  ...(guide.faq ?? []).flatMap((f) => [f.q, f.a]),
  ...(guide.howTo?.steps ?? []),
].join('\n')

describe('Rock Grove 공개 글 = 엔진 사실', () => {
  it('규칙 문장: 6×6 · 줄·칸 2그루 · 둘레 8칸 · 대각은 됨 — 엔진 상수와 같고, 없는 기능(힌트·시간·대각 금지)은 0', () => {
    expect(N).toBe(6)
    expect(PER_LINE).toBe(2)
    expect(allText).toContain('6×6')
    expect(allText).toMatch(/two trees in every row and (every )?column/)
    expect(allText).toContain('eight squares around')
    expect(allText).toMatch(/corner to corner is fine|touch corner to corner/)
    expect(allText).not.toMatch(/\bhint|timer|time limit|seconds|diagonal(ly)? (is|are) not allowed/i)
    expect(allText).not.toMatch(/[가-힯]/)
  })

  it('상용 퍼즐 이름·그 일부 단어 0', () => {
    expect(allText).not.toMatch(/star ?battle|\btents?\b|two not touch|queens|norinori/i)
  })

  it('빈 판 해 722(소개 문장) = 엔진 표', () => {
    expect(GAME_INTROS['rock-grove']).toContain('There are 722 ways')
    expect(SOLUTIONS.length).toBe(722)
  })

  it('바위 자리만으로 남는 후보 12 / 93 / 319(FAQ·공략) = 364일 blindCount 최소·중앙·최대', () => {
    const b = puzzles.map((p) => blindCount(p.rocks)).sort((x, y) => x - y)
    const median = (b[b.length / 2 - 1] + b[b.length / 2]) / 2
    expect([b[0], median, b[b.length - 1]]).toEqual([12, 93, 319])
    const said = 'between 12 and 319 possible layouts, 93 on a typical day'
    expect(page.faq.some((f) => f.a.includes(said))).toBe(true)
    expect(guide.sections[0].paragraphs.join(' ')).toContain(said)
  })

  it('공략 표(바위 수별 날 수) = 364일 표, 숫자는 0~4 · 2와 3이 가장 많다', () => {
    const dist = new Map<number, number>()
    for (const p of puzzles) dist.set(p.rocks.length, (dist.get(p.rocks.length) ?? 0) + 1)
    const rows = [...dist.entries()].sort((a, b) => a[0] - b[0]).map(([k, n]) => [String(k), String(n)])
    expect(guide.tables![0].rows).toEqual(rows)
    const nums = puzzles.flatMap((p) => p.rocks.map((k) => k.n))
    expect([Math.min(...nums), Math.max(...nums)]).toEqual([0, 4])
    const count = (v: number) => nums.filter((n) => n === v).length
    expect(count(2) + count(3)).toBeGreaterThan(nums.length / 2)
    expect(allText).toContain('every rock shows a number from 0 to 4')
  })

  it("공략 FAQ '군더더기 바위 0': 364일 모든 바위가 하나라도 빠지면 해가 둘 이상", () => {
    for (const p of puzzles) for (const k of p.rocks) expect(countSolutions(p.rocks.filter((x) => x !== k), 2)).toBe(2)
  })

  it("공략 FAQ '틀린 개수 1은 없고 2는 직사각형': 규칙을 지키는 배치 722×722 쌍 전수", () => {
    const cells = (l: Layout) => {
      const out: number[] = []
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if ((l[r] >> c) & 1) out.push(r * N + c)
      return out
    }
    let twos = 0
    for (const a of SOLUTIONS)
      for (const b of SOLUTIONS) {
        const w = wrongCount(b, a)
        expect(w).not.toBe(1)
        if (w !== 2) continue
        twos++
        const sb = new Set(cells(b))
        const sa = new Set(cells(a))
        const off = cells(a).filter((c) => !sb.has(c))
        const miss = cells(b).filter((c) => !sa.has(c))
        const [p, q] = off.map((c) => [(c / N) | 0, c % N])
        // 틀린 두 그루 = 직사각형 맞은편 두 모서리, 빠진 두 칸 = 나머지 두 모서리
        expect(p[0] !== q[0] && p[1] !== q[1]).toBe(true)
        expect(miss.sort((x, y) => x - y)).toEqual([p[0] * N + q[1], q[0] * N + p[1]].sort((x, y) => x - y))
      }
    expect(twos).toBeGreaterThan(0)
    expect(guide.faq!.some((f) => f.a.includes('a count of 1 can never happen'))).toBe(true)
  })

  // ── #733 마케팅 회의(12-17) 뒤 문장 대조: 수정안 몫 + 같은 종류 전수. 옛 문장이 돌아오면 빨강 ──

  it("닿기 규칙: 'side by side'는 늘 위아래와 함께, 대각까지 금지로 읽히는 'none touch'·'never side by side' 0 (엔진: 위아래옆만 금지, 대각 허용)", () => {
    // 엔진 사실: 규칙 판정·닿음 표시는 위아래옆만 본다 — 대각으로 맞닿은 해가 있고, 그 두 그루는 닿음 표시가 없다
    const diag = SOLUTIONS.find((l) => l.some((row, r) => r < N - 1 && (row & (l[r + 1] << 1)) !== 0))!
    expect(isStructural(diag)).toBe(true)
    expect(touchingCells(diag)).toEqual([])
    for (const m of allText.matchAll(/side by side/gi)) expect(allText.slice(m.index!, m.index! + 60), `…${allText.slice(m.index!, m.index! + 60)}`).toMatch(/above and below|one above the other/)
    expect(allText).not.toMatch(/\bnone touch|\bno (two )?trees touch(?! side)|trees that touch\b|no-touching|never side by side/i)
    expect(OBJECTIVES['rock-grove']).toContain('touching only at corners')
  })

  it("연습 판: 새 판은 지금 판을 끝낸 뒤 결과 시트에서 — 'whenever you like/want'·'any time' 0", () => {
    expect(allText).not.toMatch(/whenever you (like|want)|any ?time you|fresh random grove/i)
    const guideText = guide.sections.flatMap((x) => x.paragraphs).join(' ')
    for (const t of [page.howToPlay.join(' '), GAME_INTROS['rock-grove'], guideText]) expect(t).toMatch(/Practice[^.]*result sheet/)
  })

  it("Check 열림: 같은 배치 다시 확인만 닫힘 — '같은 추측 두 번 0'·'나무를 옮기면 열림' 과장 0", () => {
    expect(allText).not.toMatch(/pay twice for the same guess|until you move a tree/i)
    expect(page.faq[0].a).toContain('never pay for the same guess twice in a row')
    expect(page.faq[1].a).toContain('until your trees differ from the layout you checked')
  })

  it("찍기 주장 0: '몇 번 안에는 못 푼다'·'찍기는 느리다'·'아무것도 안 숨김' 없음(G1 위험 1 — 바위를 안 보는 거르기 봇 3확인 56%)", () => {
    expect(allText).not.toMatch(/not in a few checks|guessing is slow|solved by reading, not by checking|nothing is hidden|can'?t (be )?guess/i)
  })

  it('0 바위: 364일 중 8일에만 있고 모두 가장자리 — 공략 문장, "둘레 8칸 전부"·"0부터 시작" 0', () => {
    const zeros = puzzles.map((p) => p.rocks.filter((k) => k.n === 0))
    expect(zeros.filter((z) => z.length > 0)).toHaveLength(8)
    const edge = (c: number) => c % N === 0 || c % N === N - 1 || c < N || c >= N * (N - 1)
    expect(zeros.flat().every((k) => edge(k.cell))).toBe(true)
    expect(guide.sections[1].list!.join(' ')).toContain('only 8 of the first 364 daily groves have one')
    expect(allText).not.toMatch(/all eight squares around it|start with the zeros|most useful rock/i)
  })

  it('수 문장: 나무 12그루 = 6×2, 가장자리 바위 둘레 5칸·모서리 3칸, 한 줄 연속 세 칸에는 많아야 두 그루(양 끝)', () => {
    expect(N * PER_LINE).toBe(12)
    expect(allText).toContain('twelve trees')
    const ring = (c: number) => {
      let n = 0
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const r = ((c / N) | 0) + dr
          const col = (c % N) + dc
          if ((dr || dc) && r >= 0 && r < N && col >= 0 && col < N) n++
        }
      return n
    }
    expect([ring(2), ring(0), ring(14)]).toEqual([5, 3, 8])
    expect(allText).toContain('only five neighbours, and a rock in a corner has three')
    for (const l of SOLUTIONS)
      for (let r = 0; r < N; r++)
        for (let c = 0; c + 2 < N; c++) {
          const row = [0, 1, 2].map((k) => (l[r] >> (c + k)) & 1)
          const col = [0, 1, 2].map((k) => (l[c + k] >> r) & 1)
          for (const t of [row, col]) {
            expect(t[0] + t[1] + t[2]).toBeLessThanOrEqual(2)
            if (t[0] + t[1] + t[2] === 2) expect(t[1]).toBe(0)
          }
        }
  })

  it('표지·썸네일 판(연습 판 시드 2027 — thumbs.ts·브리프 장면 alt): 바위 5개, 1~4행 나무 8그루, 오늘의 판 364일과 회전·반사 포함 겹침 0', () => {
    const cover = practicePuzzle(2027)
    expect(cover.rocks).toHaveLength(5)
    expect(cover.solution.slice(0, 4).reduce((n, row) => n + bits(row), 0)).toBe(8)
    const key = (p: Puzzle) => p.rocks.map((k) => `${k.cell}:${k.n}`).sort().join(',')
    const days = new Set(puzzles.map(key))
    for (let t = 0; t < 8; t++) expect(days.has(key(transformPuzzle(cover, t)))).toBe(false)
  })
})

function bits(v: number): number {
  let n = 0
  for (let x = v; x; x &= x - 1) n++
  return n
}

