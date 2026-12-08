/**
 * Unblock 난도 측정(#361, D-1202-09) — 테스트·생성 스크립트 전용. 화면은 쓰지 않는다.
 *
 * '흔들기 해결률' = 아무 블록이나 아무 거리로 무작위로 밀어(합법 수 균등 추첨) 200수 안에 깨는 비율.
 * 높을수록 생각 없이 깨지는 판(퇴화 전략). 시드 고정 선형 합동 난수라 몇 번을 돌려도 같은 값.
 * 탐욕 봇 = 출구 줄 방해 블록 수를 가장 많이 줄이는 수(동률은 무작위)만 고르는 봇 — '눈앞 장애물만 치우기'.
 *
 * 순수: `Math.random`·`Date` 없음. 엔진 `slide`와 같은 이동 규칙(블록 하나, 아무 거리)을 칸 점유 배열로 빠르게 돈다.
 */
import { EXIT_COL, EXIT_ROW, GRID, type Level, solveBFS, solvePath } from './engine'

interface Board {
  fixed: number[] // 가로 블록 = 행, 세로 블록 = 열
  len: number[]
  horiz: boolean[]
  target: number
}

function toBoard(level: Level): { b: Board; pos: number[] } {
  const bl = level.blocks
  return {
    b: {
      fixed: bl.map((x) => (x.dir === 'h' ? x.row : x.col)),
      len: bl.map((x) => x.len),
      horiz: bl.map((x) => x.dir === 'h'),
      target: bl.findIndex((x) => x.target),
    },
    pos: bl.map((x) => (x.dir === 'h' ? x.col : x.row)),
  }
}

function solved(b: Board, pos: number[]): boolean {
  return pos[b.target] + b.len[b.target] - 1 >= EXIT_COL
}

/** 합법 수 전부: [블록, 도착 좌표] 쌍을 평평한 배열로(0,1 / 2,3 …). */
function legalMoves(b: Board, pos: number[], out: number[]): void {
  out.length = 0
  const occ = new Uint8Array(GRID * GRID)
  for (let i = 0; i < pos.length; i++)
    for (let k = 0; k < b.len[i]; k++) occ[b.horiz[i] ? b.fixed[i] * GRID + pos[i] + k : (pos[i] + k) * GRID + b.fixed[i]] = 1
  for (let i = 0; i < pos.length; i++) {
    for (const sign of [1, -1]) {
      let p = pos[i]
      for (;;) {
        const lead = sign > 0 ? p + b.len[i] : p - 1
        if (lead < 0 || lead >= GRID) break
        if (occ[b.horiz[i] ? b.fixed[i] * GRID + lead : lead * GRID + b.fixed[i]]) break
        p += sign
        out.push(i, p)
      }
    }
  }
}

/** 출구 줄에서 목표 블록 오른쪽 칸을 막고 있는 블록 수. */
export function exitBlockersOf(b: Board, pos: number[]): number {
  const right = pos[b.target] + b.len[b.target]
  let n = 0
  for (let i = 0; i < pos.length; i++) {
    if (i === b.target) continue
    if (b.horiz[i]) {
      if (b.fixed[i] === EXIT_ROW && pos[i] >= right) n++
    } else if (b.fixed[i] >= right && pos[i] <= EXIT_ROW && pos[i] + b.len[i] - 1 >= EXIT_ROW) n++
  }
  return n
}

/** 시작 판에서 출구 줄을 직접 막는 블록 수. */
export function exitBlockers(level: Level): number {
  const { b, pos } = toBoard(level)
  return exitBlockersOf(b, pos)
}

function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
    return s / 0x80000000
  }
}

export interface ShakeOptions {
  runs?: number
  cap?: number
  seed?: number
}

/** 흔들기 해결률(%, 정수 반올림): `runs`번 무작위로 `cap`수까지 밀어 깬 비율. 기본 300회·200수·시드 1. */
export function shakeSolveRate(level: Level, { runs = 300, cap = 200, seed = 1 }: ShakeOptions = {}): number {
  const { b, pos: start } = toBoard(level)
  const rnd = lcg(seed)
  const mv: number[] = []
  let ok = 0
  for (let t = 0; t < runs; t++) {
    const pos = start.slice()
    for (let k = 0; k < cap && !solved(b, pos); k++) {
      legalMoves(b, pos, mv)
      const m = Math.floor(rnd() * (mv.length / 2)) * 2
      pos[mv[m]] = mv[m + 1]
    }
    if (solved(b, pos)) ok++
  }
  return Math.round((100 * ok) / runs)
}

/** 탐욕 봇 해결률(%): 매 수 출구 줄 방해 수가 가장 작아지는 수만(동률 무작위), `cap`수 안. */
export function greedySolveRate(level: Level, { runs = 300, cap = 200, seed = 1 }: ShakeOptions = {}): number {
  const { b, pos: start } = toBoard(level)
  const rnd = lcg(seed)
  const mv: number[] = []
  let ok = 0
  for (let t = 0; t < runs; t++) {
    const pos = start.slice()
    for (let k = 0; k < cap && !solved(b, pos); k++) {
      legalMoves(b, pos, mv)
      let bestScore = Infinity
      const pick: number[] = []
      for (let m = 0; m < mv.length; m += 2) {
        const prev = pos[mv[m]]
        pos[mv[m]] = mv[m + 1]
        const s = solved(b, pos) ? -1 : exitBlockersOf(b, pos)
        pos[mv[m]] = prev
        if (s < bestScore) {
          bestScore = s
          pick.length = 0
        }
        if (s === bestScore) pick.push(m)
      }
      const m = pick[Math.floor(rnd() * pick.length)]
      pos[mv[m]] = mv[m + 1]
    }
    if (solved(b, pos)) ok++
  }
  return Math.round((100 * ok) / runs)
}

/** 시작 합법 수 중 최소 수를 지키는 수의 비율(%). 첫 수를 아무렇게나 둬도 par가 유지되는 정도. */
export function optimalOpeningShare(level: Level): number {
  const par = solveBFS(level)
  if (par == null) return 0
  const { b, pos } = toBoard(level)
  const mv: number[] = []
  legalMoves(b, pos, mv)
  let good = 0
  for (let m = 0; m < mv.length; m += 2) {
    const next = pos.slice()
    next[mv[m]] = mv[m + 1]
    if (solved(b, next)) {
      good++
      continue
    }
    const blocks = level.blocks.map((x, i) => (x.dir === 'h' ? { ...x, col: next[i] } : { ...x, row: next[i] }))
    if (solveBFS({ ...level, blocks }) === par - 1) good++
  }
  return Math.round((100 * good) / (mv.length / 2))
}

/** 최소 해(`solvePath`)의 모양(#395, D-1202-26) — '긴 판이 같은 블록 왕복 노동으로 채워졌나'를 센다. */
export interface SolutionShape {
  /** 같은 블록이 직전 자기 이동과 반대 방향으로 움직인 수. */
  reversals: number
  /** 블록이 앞서 서 있던 자리(시작 자리 포함)로 되돌아간 수. */
  returns: number
  /** 한 블록이 움직인 가장 많은 수. */
  maxPerBlock: number
  /** 해에서 한 번이라도 움직인 블록 수(목표 블록 포함). */
  movedBlocks: number
}

export function solutionShape(level: Level): SolutionShape | null {
  const steps = solvePath(level)
  if (!steps) return null
  const at = new Map(level.blocks.map((b) => [b.id, b.dir === 'h' ? b.col : b.row]))
  const visited = new Map(level.blocks.map((b) => [b.id, new Set([at.get(b.id)!])]))
  const last = new Map<string, number>()
  const count = new Map<string, number>()
  let reversals = 0
  let returns = 0
  for (const { id, delta } of steps) {
    const l = last.get(id)
    if (l != null && Math.sign(l) !== Math.sign(delta)) reversals++
    last.set(id, delta)
    const p = at.get(id)! + delta
    at.set(id, p)
    if (visited.get(id)!.has(p)) returns++
    visited.get(id)!.add(p)
    count.set(id, (count.get(id) ?? 0) + 1)
  }
  return { reversals, returns, maxPerBlock: Math.max(0, ...count.values()), movedBlocks: count.size }
}
