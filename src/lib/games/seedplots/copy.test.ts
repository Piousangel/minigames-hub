import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { guide } from '@/content/guides/seed-plots'
import { GAME_INTROS } from '@/lib/games/gameIntros'
import { OBJECTIVES } from '@/lib/games/objectives'
import { gamePages } from '@/lib/games/registry'
import {
  anchorOfMove,
  applyMove,
  CELLS,
  colOf,
  COLOR_COUNT,
  dailyPuzzle,
  dailySeed,
  generate,
  initialState,
  legalMoves,
  KINDS,
  LINE_POINTS,
  LINES,
  moveOf,
  N,
  practicePuzzle,
  PURE_MULT,
  QUEUE_LEN,
  replay,
  ROTATIONS,
  rotOfMove,
  rowOf,
  SOIL,
  STONE_COUNT,
  type Color,
  type GameState,
  type Puzzle,
} from './engine'

// #726 리뷰 ② 2 교훈(소개·FAQ 문장이 엔진과 어긋남)을 처음부터: 공개 글(registry·소개·공략·목표 띠)의 수치·규칙 문장을 엔진과 대조한다.
// 오답 검사: 글의 수치(7×7·돌 5·24·7/21·84·점수 표·첫 줄 175/189/269일·모양 최소 2번)가 엔진 계산과 다르거나,
// 글이 부정한 기능(시간·낙하·되돌리기·뒤집기)이 엔진에 있거나, 상용 게임 이름이 섞이면 빨강(카드 이름 규칙).
const page = gamePages.find((g) => g.slug === 'seed-plots')!
const DATES = Array.from({ length: 364 }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10))
const allText = [
  page.title,
  page.metaDescription,
  page.shortDescription,
  ...page.howToPlay,
  ...page.strategy,
  ...page.faq.flatMap((f) => [f.q, f.a]),
  GAME_INTROS['seed-plots'],
  OBJECTIVES['seed-plots'],
  guide.title,
  guide.description,
  ...guide.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])]),
  ...(guide.faq ?? []).flatMap((f) => [f.q, f.a]),
  ...(guide.howTo?.steps ?? []),
  ...(guide.tables ?? []).flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]),
].join('\n')

/** 줄 k개(가로 0번 + 세로 0..k−2번)를 조각 하나로 끝내는 판의 점수 — scripts/measure/seed-plots.mts와 같은 계산 */
function harvest(k: number, pure: boolean): number {
  const cells = new Array<number>(CELLS).fill(SOIL)
  for (const line of [LINES[0], ...LINES.slice(N, N + k - 1)]) for (const c of line) cells[c] = pure ? 1 : 1 + (c % 2)
  const len = Math.max(1, k - 1)
  for (let c = 0; c < len; c++) cells[c] = SOIL
  const p: Puzzle = { stones: [], queue: [{ kind: [0, 0, 1, 2][len], color: 1 as Color }, { kind: 0, color: 1 as Color }] }
  const s: GameState = { cells, placed: 0, score: 0, harvests: 0, last: null, status: 'play' }
  const after = applyMove(p, s, 0)
  expect(after.last?.lines, `${k}줄`).toHaveLength(k)
  return after.score
}

describe('Seed Plots 공개 글 = 엔진 사실', () => {
  it('규칙 문장: 7×7 · 돌 5 · 24개 · 1~4칸 9종 · 3색 · 90° 회전 — 엔진 상수와 같고, 없는 기능(시간·낙하·되돌리기·뒤집기·힌트)은 0', () => {
    expect([N, STONE_COUNT, QUEUE_LEN, KINDS.length, COLOR_COUNT, ROTATIONS]).toEqual([7, 5, 24, 9, 3, 4])
    expect(Math.max(...KINDS.map((k) => k.cells.length))).toBe(4)
    expect(allText).toContain('7×7')
    expect(allText).toMatch(/\b(five|5) stones/i)
    expect(allText).toContain('24 flower seedlings')
    expect(allText).toContain('one to four squares')
    expect(allText).toContain('quarter turn')
    expect(allText).toContain('lavender, apricot or sunflower')
    expect(allText).toContain('never two in the same row or column')
    expect(allText).not.toMatch(/\bhint|time limit|countdown|gravity|\bundo button|you can (flip|mirror)/i)
    expect(allText).toMatch(/no undo/)
    expect(allText).not.toMatch(/[가-힯]/)
  })

  it('상용 게임 이름·그 일부 단어 0(블록 퍼즐 계열)', () => {
    expect(allText).not.toMatch(/tetr|block ?blast|1010|woodoku|blockudoku|\bblocks?\b|candy|bejeweled/i)
  })

  it('점수 문장·공략 표 = 엔진: 줄 7점, 한 색 ×3(21), n줄 동시 = 합 × n (84 · 28 · 63 · 189)', () => {
    expect([LINE_POINTS, LINE_POINTS * PURE_MULT]).toEqual([7, 21])
    const table = [1, 2, 3].map((k) => [String(k), String(harvest(k, false)), String(harvest(k, true))])
    expect(guide.tables![0].rows).toEqual(table)
    expect(harvest(2, true)).toBe(84)
    expect(allText).toContain('(21 + 21) × 2 = 84')
    expect(allText).toMatch(/worth 7 points, or 21/)
  })

  it("첫 줄 문장('첫 세 조각 = 한 줄을 정확히 채우는 곧은 조각, 한 색') + 공략 수치(가로 175 · 세로 189 · 돌 지남 269일) = 364일 생성기", () => {
    let row = 0
    let col = 0
    let stone = 0
    for (const d of DATES) {
      const g = generate(dailySeed(d))
      const q = g.puzzle.queue.slice(0, 3)
      expect(new Set(q.map((x) => x.color)).size, d).toBe(1)
      expect(q.every((x) => [0, 1, 2, 4].includes(x.kind)), d).toBe(true)
      const first = g.opening[0]
      const vertical = rotOfMove(first) !== 0
      if (vertical) col++
      else row++
      const line = vertical ? LINES[N + colOf(anchorOfMove(first))] : LINES[rowOf(anchorOfMove(first))]
      const open = line.filter((c) => !g.puzzle.stones.includes(c)).length
      expect(q.reduce((n, x) => n + KINDS[x.kind].cells.length, 0), `${d} 세 조각 = 그 줄의 흙 칸 수`).toBe(open)
      if (open === 6) stone++
    }
    expect({ row, col, stone }).toEqual({ row: 175, col: 189, stone: 269 })
    expect(allText).toContain('runs across a row on 175 days and down a column on 189 days')
    expect(allText).toContain('On 269 of the 364 days it passes a stone')
  })

  it("'첫 세 개 뒤 9종이 모두 최소 2번' = 364일 + 연습 500시드 생성기", () => {
    const seeds = [...DATES.map(dailySeed), ...Array.from({ length: 500 }, (_, i) => (i * 2654435761) >>> 0)]
    for (const s of seeds) {
      const n = new Array<number>(9).fill(0)
      for (const q of generate(s).puzzle.queue.slice(3)) n[q.kind]++
      expect(Math.min(...n), String(s)).toBeGreaterThanOrEqual(2)
    }
    expect(page.faq.some((f) => f.a.includes('every bed deals each of the nine shapes at least twice'))).toBe(true)
    expect(allText).toContain('Every shape arrives at least twice')
  })

  // #741 마케팅 회의(12-17): copy 테스트가 못 잡은 사실 오류 4종(연습 새 판 'whenever'·첫 줄 'always fill·within seconds'·
  // 'multiply together'·'섞인 줄은 영영 7점')과 잰 값 없는 문장. 고친 문장의 규칙을 엔진으로 고정하고, 옛 문장이 돌아오면 빨강.
  it("첫 세 모종: 그 줄에 심으면 둘째까지 0점, 셋째에서 한 색 한 줄 21점 수확(364일) — 'always fill'·'within seconds' 0", () => {
    for (const d of DATES) {
      const g = generate(dailySeed(d))
      const p = dailyPuzzle(d)
      const two = replay(p, g.opening.slice(0, 2))
      const three = replay(p, g.opening)
      expect([two.score, two.harvests], d).toEqual([0, 0])
      expect([three.placed, three.score, three.harvests, three.last?.pure], d).toEqual([3, 21, 1, 1])
    }
    expect(GAME_INTROS['seed-plots']).toContain('so planting them there harvests it for 21 points on the third seedling')
    expect(allText).toContain('every bed offers a one-color harvest by the third seedling')
    expect(allText).not.toMatch(/within seconds|always fill/i)
  })

  it("동시 수확 = 줄 점수 합 × 줄 수 — 'multiply together'처럼 줄 점수끼리 곱하는 것으로 읽히는 문장 0(화면 도움말 포함)", () => {
    expect(harvest(2, true)).toBe((21 + 21) * 2)
    expect(harvest(3, false)).toBe((7 + 7 + 7) * 3)
    expect(GAME_INTROS['seed-plots']).toContain('their total is multiplied by the number of lines')
    const screen = readFileSync(join(__dirname, '../../../components/seedplots/SeedPlots.tsx'), 'utf8')
    for (const t of [allText, screen]) expect(t).not.toMatch(/multiply together|harvested together multiply/)
    expect(screen).toContain('multiplies their total by the number of lines')
  })

  it("섞인 줄도 다시 한 색이 될 수 있다(교차 수확이 칸을 비움) — '두 색 줄은 영영 7점' 0", () => {
    // 가로 0줄: (0,0) 살구 + (0,1..5) 라벤더, (0,6) 빈칸. 세로 0줄: (0..5,0) 채움, (6,0) 빈칸.
    const cells = new Array<number>(CELLS).fill(SOIL)
    for (let c = 1; c <= 5; c++) cells[c] = 1
    cells[0] = 2
    for (let r = 1; r <= 5; r++) cells[r * N] = 3
    const one = (color: Color) => ({ kind: 0, color })
    const p: Puzzle = { stones: [], queue: [one(3), one(1), one(1), one(1)] }
    expect(KINDS[0].cells).toHaveLength(1)
    let s: GameState = { cells, placed: 0, score: 0, harvests: 0, last: null, status: 'play' }
    s = applyMove(p, s, moveOf(0, 6 * N)) // 세로 0줄 완성 → 섞인 수확 7, (0,0) 살구가 흙으로
    expect([s.score, s.last?.lines]).toEqual([7, [N]])
    expect(s.cells[0]).toBe(SOIL)
    s = applyMove(p, s, moveOf(0, 0))
    s = applyMove(p, s, moveOf(0, 6)) // 가로 0줄 = 라벤더만 → 한 색 21
    expect([s.score, s.last?.lines, s.last?.pure]).toEqual([7 + 21, [0], 1])
    expect(allText).not.toMatch(/only ever be worth 7/)
    expect(allText).toContain('A line harvested with two colors in it is worth only 7')
  })

  it("점수는 줄지 않는다(무작위 200판) · 연습 새 판은 판이 끝난 뒤 결과 시트에서 — 'whenever'·'always … the next one'·잰 값 없는 말 0", () => {
    let r = 12345
    const rand = () => ((r = (r * 1103515245 + 12345) >>> 0) / 2 ** 32)
    for (let seed = 0; seed < 200; seed++) {
      const p = practicePuzzle(seed)
      let s = initialState(p)
      while (s.status === 'play') {
        const ms = legalMoves(s.cells, p.queue[s.placed].kind)
        const next = applyMove(p, s, ms[Math.floor(rand() * ms.length)])
        expect(next.score, String(seed)).toBeGreaterThanOrEqual(s.score)
        s = next
      }
    }
    expect(allText).toContain('Your score never goes down')
    expect(allText).not.toMatch(/only way to lose points/)
    expect(allText).not.toMatch(/whenever you (like|want)|any time/i)
    for (const t of [page.howToPlay.join('\n'), GAME_INTROS['seed-plots'], guide.sections.map((x) => x.paragraphs.join('\n')).join('\n')])
      expect(t).toContain('the result sheet offers a new one')
    expect(allText).not.toMatch(/always see the (seedling|one) in your hand and the next one|next seedling is always shown/)
    expect(allText).not.toMatch(/biggest common|usually be filled/)
  })
})
