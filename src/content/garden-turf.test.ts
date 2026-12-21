import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { guideForGame } from '@/content'
import { guide } from '@/content/guides/garden-turf'
import { gamePages } from '@/lib/games/registry'
import {
  BOARD_N,
  FLOWERS,
  MAX_STEP,
  PIECE_OWNER,
  START_PIECES,
  edgeCount,
  hEdge,
  initialState,
  legalMoves,
  reachable,
  result,
  vEdge,
  type TurfState,
} from '@/lib/games/gardenturf/engine'
import { EASY_RANDOM_RATE, FLOWER_WEIGHT, NORMAL_MAX_NODES, NORMAL_TOP_K } from '@/lib/games/gardenturf/ai'

const allGuideText = () =>
  [
    guide.title,
    guide.description,
    ...guide.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])]),
    ...(guide.tables ?? []).flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]),
    ...(guide.howTo ? [guide.howTo.name, ...guide.howTo.steps] : []),
    ...(guide.faq ?? []).flatMap((f) => [f.q, f.a]),
  ].join(' ')

const bodyWords = () =>
  guide.sections
    .flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])])
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length

type EngineFacts = {
  boardN: number
  flowers: number
  cornerFlowers: number
  midColFlowers: number
  midRowOnlyFlowers: number
  centralFlowers: number
  piecesPerSide: number
  maxStep: number
  innerEdges: number
  firstMoves: number
  easyRandomPct: number
  flowerWeight: number
  normalTopK: number
  normalMaxNodes: number
}

function readActualEngineFacts(): EngineFacts {
  const mid = Math.floor(BOARD_N / 2)
  const cornerFlowers = [...FLOWERS].filter((c) => {
    const r = Math.floor(c / BOARD_N)
    const col = c % BOARD_N
    return (r === 0 || r === BOARD_N - 1) && (col === 0 || col === BOARD_N - 1)
  }).length
  const midColFlowers = [...FLOWERS].filter((c) => c % BOARD_N === mid).length
  const midRowOnlyFlowers = [...FLOWERS].filter((c) => Math.floor(c / BOARD_N) === mid && c % BOARD_N !== mid).length
  return {
    boardN: BOARD_N,
    flowers: FLOWERS.size,
    cornerFlowers,
    midColFlowers,
    midRowOnlyFlowers,
    centralFlowers: midColFlowers + midRowOnlyFlowers,
    piecesPerSide: PIECE_OWNER.filter((p) => p === 0).length,
    maxStep: MAX_STEP,
    innerEdges: edgeCount(BOARD_N),
    firstMoves: legalMoves(initialState()).length,
    easyRandomPct: Math.round(EASY_RANDOM_RATE * 100),
    flowerWeight: FLOWER_WEIGHT,
    normalTopK: NORMAL_TOP_K,
    normalMaxNodes: NORMAL_MAX_NODES,
  }
}

/**
 * 공략 본문에 적힌 핵심 수치가 엔진 상수(EngineFacts)와 어긋나는지 검사한다.
 * 불일치 목록이 비어 있어야 통과한다.
 */
function findEngineMismatches(text: string, facts: EngineFacts): string[] {
  const checks: [string, RegExp][] = [
    ['boardN', new RegExp(`\\b${facts.boardN}×${facts.boardN}\\b`)],
    ['flowers', new RegExp(`\\b${facts.flowers} flowers\\b`)],
    ['cornerFlowers', new RegExp(`\\b${facts.cornerFlowers} sit in the four corners|\\b${facts.cornerFlowers} corners\\b`)],
    ['midColFlowers', new RegExp(`\\b${facts.midColFlowers} run down the middle column\\b`)],
    ['midRowOnlyFlowers', new RegExp(`\\b${facts.midRowOnlyFlowers} more sit across the middle row\\b`)],
    ['centralFlowers', new RegExp(`\\b${facts.centralFlowers} (?:flowers down the middle|central flowers)\\b`)],
    ['piecesPerSide', new RegExp(`\\b${facts.piecesPerSide} pieces\\b`)],
    ['maxStep', new RegExp(`\\b0 to ${facts.maxStep} tiles\\b`)],
    ['innerEdges', new RegExp(`\\b${facts.innerEdges} inner edges\\b`)],
    ['firstMoves', new RegExp(`\\b${facts.firstMoves} legal opening moves\\b`)],
    ['easyRandomPct', new RegExp(`\\b${facts.easyRandomPct}% of the time\\b`)],
    ['flowerWeight', new RegExp(`\\b${facts.flowerWeight} times as much\\b`)],
    ['normalTopK', new RegExp(`\\btop ${facts.normalTopK} moves\\b`)],
    ['normalMaxNodes', new RegExp(`\\b${facts.normalMaxNodes.toLocaleString('en-US')}-node limit\\b`)],
  ]
  return checks.filter(([, re]) => !re.test(text)).map(([key]) => key)
}

describe('garden-turf 공략(#342)', () => {
  it('등록되어 있고 300단어 이상, 첫 문장이 꽃 수 승부를 바로 답한다', () => {
    expect(guideForGame('garden-turf')).toBe(guide)
    expect(bodyWords()).toBeGreaterThanOrEqual(300)
    const firstSentence = guide.sections[0].paragraphs[0].split(/(?<=[.!?])\s+/)[0]
    expect(firstSentence).toMatch(/flower count decides who wins/i)
    expect((guide.seoTitle ?? guide.title).length).toBeLessThanOrEqual(47)
  })

  it('표 열 수 일치, FAQ ≥ 3(게임 페이지 FAQ와 중복 0), HowTo ≥ 3, 재현 스크립트 존재', () => {
    expect(guide.tables?.length).toBeGreaterThanOrEqual(1)
    for (const t of guide.tables!) {
      expect(t.rows.every((r) => r.length === t.columns.length)).toBe(true)
    }
    expect(guide.faq!.length).toBeGreaterThanOrEqual(3)
    expect(guide.howTo!.steps.length).toBeGreaterThanOrEqual(3)
    const gameQs = new Set(gamePages.find((p) => p.slug === 'garden-turf')!.faq.map((f) => f.q))
    for (const f of guide.faq!) expect(gameQs.has(f.q), f.q).toBe(false)
    expect(readFileSync(path.resolve(process.cwd(), 'scripts/measure/garden-turf.mts'), 'utf8')).toContain(
      'npx tsx scripts/measure/garden-turf.mts',
    )
  })

  it('오답 검사(정방향): 공략 수치가 gardenturf/engine.ts·ai.ts 실제 상수와 100% 일치한다', () => {
    const actual = readActualEngineFacts()
    expect(PIECE_OWNER.filter((p) => p === 1)).toHaveLength(actual.piecesPerSide)
    expect(START_PIECES).toHaveLength(actual.piecesPerSide * 2)
    // 첫 수 원칙 검증: 말랑이 두 시작 말 모두 1수 안에 가운데 꽃 칸에 닿는다
    const s0 = initialState()
    expect(reachable(s0, 0).some((c) => FLOWERS.has(c))).toBe(true)
    expect(reachable(s0, 1).some((c) => FLOWERS.has(c))).toBe(true)
    expect(findEngineMismatches(allGuideText(), actual)).toEqual([])
  })

  it('오답 검사(역방향): 엔진 상수가 하나라도 달라지면 테스트가 불일치를 잡아낸다', () => {
    const actual = readActualEngineFacts()
    const text = allGuideText()
    const mutatedCases: Partial<EngineFacts>[] = [
      { boardN: actual.boardN + 1 },
      { flowers: actual.flowers - 1 },
      { cornerFlowers: actual.cornerFlowers - 1 },
      { midColFlowers: actual.midColFlowers + 1 },
      { midRowOnlyFlowers: actual.midRowOnlyFlowers + 1 },
      { centralFlowers: actual.centralFlowers - 1 },
      { piecesPerSide: actual.piecesPerSide + 1 },
      { maxStep: actual.maxStep + 1 },
      { innerEdges: actual.innerEdges - 2 },
      { firstMoves: actual.firstMoves - 4 },
      { easyRandomPct: actual.easyRandomPct + 10 },
      { flowerWeight: actual.flowerWeight + 2 },
      { normalTopK: actual.normalTopK + 4 },
      { normalMaxNodes: actual.normalMaxNodes + 500 },
    ]
    for (const patch of mutatedCases) {
      const key = Object.keys(patch)[0]
      expect(findEngineMismatches(text, { ...actual, ...patch }), key).toContain(key)
    }
  })

  it('예시 검증: 꽃 2송이 든 3칸 좁은 땅이 꽃 없는 넓은 빈 땅을 2–0으로 이긴다', () => {
    // 말랑이 말 0이 가운데 열 3칸 (1,3)·(2,3)·(3,3) — 꽃 2송이((1,3)·(3,3)) — 안에 울타리로 닫혀 있고,
    // 말랑이 말 1은 (0,1) 1칸에 닫혀 있으며, 토리는 나머지 꽃 없는 넓은 땅을 가진 판은 아니므로
    // 토리 두 말을 꽃 없는 넓은 영역(예: (1,1)·(1,2)·(2,1)·(2,2)·(4,1)·(4,2)·(5,1)·(5,2) 등)에 닫아 2–0 승을 검증한다.
    const fences = initialState().fences.slice()
    // 3칸 띠 {(1,3),(2,3),(3,3)} 둘레 닫기
    fences[hEdge(BOARD_N, 0, 3)] = 0 // 위 (0,3)-(1,3)
    fences[hEdge(BOARD_N, 3, 3)] = 0 // 아래 (3,3)-(4,3)
    for (const r of [1, 2, 3]) {
      fences[vEdge(BOARD_N, r, 2)] = 0 // 왼
      fences[vEdge(BOARD_N, r, 3)] = 0 // 오른
    }
    // 토리 영역: 0~2열의 1~2행·4~5행이 아니라 꽃 없는 20칸 직사각형(1~5행 × 0~2열 = 15칸 + 0행 1~5열 = 5칸 = 20칸)은 (3,1)이 꽃이므로,
    // 말랑이 3칸 띠 vs 토리 20칸 빈 땅을 정확히 구성: 토리는 4~5행×0~6열(14칸, (5,3) 제외 → 13칸) 대신
    // 토리를 0행(1..5=5칸) + 1행(0..2,4..6=6칸) + 2행(0..2,4..6=6칸) + 3행(0,2,4=3칸) = 20칸(꽃 0)에 두어 분리!
    const toriCells = new Set([
      1, 2, 3, 4, 5, // r=0, c=1..5 (5)
      7, 8, 9, 11, 12, 13, // r=1, c=0..2,4..6 (6)
      14, 15, 16, 18, 19, 20, // r=2, c=0..2,4..6 (6)
      21, 23, 25, // r=3, c=0,2,4 (3) -> total 20 empty tiles, 0 flowers
    ])
    for (let r = 0; r < BOARD_N; r++) {
      for (let c = 0; c < BOARD_N; c++) {
        const cell = r * BOARD_N + c
        if (r < BOARD_N - 1 && toriCells.has(cell) !== toriCells.has((r + 1) * BOARD_N + c)) fences[hEdge(BOARD_N, r, c)] = 1
        if (c < BOARD_N - 1 && toriCells.has(cell) !== toriCells.has(r * BOARD_N + c + 1)) fences[vEdge(BOARD_N, r, c)] = 1
      }
    }
    const s: TurfState = { ...initialState(BOARD_N, [1 * 7 + 3, 2 * 7 + 3, 1 * 7 + 1, 1 * 7 + 5]), fences }
    const r = result(s)
    expect(r).toEqual({ over: true, winner: 0, score: [2, 0], tiles: [3, 20] })
  })
})
