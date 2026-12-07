import { describe, expect, it } from 'vitest'
import { collides, hardDrop, moveHorizontal, newGame, rotate, softDrop, tick, type PieceType, type Rng, type TetrisState } from './engine'
import { DAILY_EPOCH, DAILY_EVENTS, dailyNumber, dailyOpen, dailyRng, dailyShareText, flowersFor, validDate } from './daily'

const DAY_MS = 86_400_000
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
/** 출시일부터 364일(#1..#364). */
const DAYS = Array.from({ length: 364 }, (_, i) => shift(DAILY_EPOCH, i))

/** 입력 A: 탐욕 봇이 오래 살아남으며 받은 조각 순서(아래 공정성 절의 봇). */
function orderByBot(date: string, n: number): PieceType[] {
  return greedyRun(date, n).seq.slice(0, n)
}

/** 같은 날, 전혀 다른 입력(회전·좌우·소프트 드롭·중력 틱 섞기)으로 n개 조각 순서(입력 B). */
function orderByMessyInput(date: string, n: number, inputSeed: number): PieceType[] {
  const rng = dailyRng(date)
  let x = inputSeed >>> 0
  const inputRand = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296)
  let s = newGame(rng)
  const seq: PieceType[] = [s.active!.type]
  let guard = 0
  while (seq.length < n && !s.over && guard++ < 200_000) {
    const before = s.active
    const r = inputRand()
    if (r < 0.25) s = rotate(s, inputRand() < 0.5 ? 1 : -1)
    else if (r < 0.5) s = moveHorizontal(s, inputRand() < 0.5 ? -1 : 1)
    else if (r < 0.7) s = softDrop(s, rng)
    else if (r < 0.9) s = tick(s, rng)
    else s = hardDrop(s, rng)
    if (s.active && s.lastLockedCells.length > 0 && s.active !== before) seq.push(s.active.type)
  }
  return seq
}

describe('오늘의 화단 — 날짜 시드 7-bag (#422)', () => {
  it('오답 검사: 같은 날이면 플레이 입력(회전·이동·드롭 순서)을 바꿔도 조각 순서가 같다', () => {
    for (const d of [DAILY_EPOCH, '2027-01-01', '2027-06-30']) {
      const a = orderByBot(d, 40)
      for (const seed of [1, 7, 12345]) {
        const b = orderByMessyInput(d, a.length, seed)
        expect(b.slice(0, Math.min(a.length, b.length))).toEqual(a.slice(0, Math.min(a.length, b.length)))
        expect(b.length).toBeGreaterThanOrEqual(7) // 엉망 입력은 금방 쌓여 끝나므로 첫 가방 이상만
      }
    }
  })

  it('같은 날짜 → 조각 순서 바이트 동일, 다른 날짜 → 다름', () => {
    expect(orderByBot('2026-12-20', 30).join('')).toBe(orderByBot('2026-12-20', 30).join(''))
    const seen = new Set(DAYS.map((d) => orderByBot(d, 14).join('')))
    expect(seen.size).toBeGreaterThanOrEqual(360) // 364일 중 첫 두 가방(14조각)이 겹치는 날 거의 없음
    expect(orderByBot('2026-12-20', 21).join('')).not.toBe(orderByBot('2026-12-21', 21).join(''))
  })

  it('7-bag 성질 유지: 7개 묶음마다 일곱 종류가 하나씩', () => {
    const seq = orderByBot('2027-02-02', 14)
    expect(new Set(seq.slice(0, 7)).size).toBe(7)
    expect(new Set(seq.slice(7, 14)).size).toBe(7)
  })

  it('rng는 날짜 문자열만 본다 — 자정·UTC±14 경계에서 같은 UTC 날짜면 같은 판', () => {
    // 컴포넌트는 todayUTC()(= toISOString().slice(0,10))로 날짜를 만든다. 같은 순간이면 시간대와 무관하게 같은 문자열이다.
    const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
    const midnight = Date.parse('2026-12-20T00:00:00Z')
    expect(utcDay(midnight - 1)).toBe('2026-12-19')
    expect(utcDay(midnight)).toBe('2026-12-20')
    // UTC+14(키리티마티) 오전 10시 = UTC 전날 20시 → 전날 판, UTC-12 낮 = 같은 UTC 날 판
    expect(utcDay(Date.parse('2026-12-21T10:00:00+14:00'))).toBe('2026-12-20')
    expect(utcDay(Date.parse('2026-12-20T11:00:00-12:00'))).toBe('2026-12-20')
    const a = dailyRng('2026-12-20')
    const b = dailyRng(utcDay(Date.parse('2026-12-21T10:00:00+14:00')))
    expect(Array.from({ length: 20 }, a)).toEqual(Array.from({ length: 20 }, b))
  })

  it('번호·출시 게이트·이벤트 이름', () => {
    expect(dailyNumber(DAILY_EPOCH)).toBe(1)
    expect(dailyNumber(shift(DAILY_EPOCH, 363))).toBe(364)
    expect(dailyNumber('nope')).toBe(1)
    expect(dailyOpen(shift(DAILY_EPOCH, -1))).toBe(false)
    expect(dailyOpen(DAILY_EPOCH)).toBe(true)
    expect(dailyOpen('2026-02-30')).toBe(false)
    expect(validDate('2026-02-30')).toBe(false)
    for (const e of Object.values(DAILY_EVENTS)) expect(e.length).toBeLessThanOrEqual(20)
  })

  it('공유 글·꽃', () => {
    expect(flowersFor(0)).toBe(0)
    expect(flowersFor(15)).toBe(2)
    expect(dailyShareText(DAILY_EPOCH, 1, 40, 1)).toBe('Falling Blocks Daily #1\n🌱🌱🌱 1 line · 40 pts')
    expect(dailyShareText(shift(DAILY_EPOCH, 2), 31, 900, 3)).toBe('Falling Blocks Daily #3\n🌸🌸🌸 31 lines · 900 pts · 3-day streak')
  })
})

// ---------- 공정성 상한(364일 전수) ----------

type Placement = { s: TetrisState; landRow: number }

/** 현재 조각을 회전 r번·열 c로 옮겨 하드 드롭한 결과(못 놓으면 null). */
function place(s: TetrisState, rot: number, targetCol: number, rng: Rng): Placement | null {
  let t = s
  for (let i = 0; i < rot; i++) t = rotate(t, 1)
  if (!t.active) return null
  const dx = targetCol - t.active.col
  const step = dx > 0 ? 1 : -1
  for (let i = 0; i < Math.abs(dx); i++) {
    const m = moveHorizontal(t, step)
    if (m.active!.col === t.active!.col) return null
    t = m
  }
  let p = t.active!
  while (!collides(t.board, { ...p, row: p.row + 1 })) p = { ...p, row: p.row + 1 }
  return { s: hardDrop(t, rng), landRow: p.row + p.matrix.length }
}

/**
 * 회전 r번 뒤 좌우로 갈 수 있는 열(-2..9)과 그 상태를 열 오름차순으로. place(s, r, col)과 같은 결과다 — place는 스폰 열에서
 * 목표 열까지 한 칸씩 같은 방향으로 밀고 막히면 null이므로, 스폰에서 왼쪽·오른쪽으로 막힐 때까지 한 번씩 훑으면 같은 상태를
 * 같은 경로로 얻는다. 열마다 회전·이동을 처음부터 다시 하던 비용(회전당 이동 최대 ~70번 → ~12번)만 줄인다(공정성 검사 속도, 판정 불변).
 */
function reachable(s: TetrisState, rot: number): { col: number; t: TetrisState }[] {
  let t0 = s
  for (let i = 0; i < rot; i++) t0 = rotate(t0, 1)
  if (!t0.active) return []
  const out: { col: number; t: TetrisState }[] = []
  const c0 = t0.active.col
  if (c0 >= -2 && c0 < 10) out.push({ col: c0, t: t0 })
  for (const step of [-1, 1]) {
    let t = t0
    for (;;) {
      const m = moveHorizontal(t, step)
      if (m.active!.col === t.active!.col) break
      t = m
      const col = t.active!.col
      if (col < -2 || col >= 10) break
      out.push({ col, t })
    }
  }
  return out.sort((a, b) => a.col - b.col)
}

/** 탐색용 rng — 판 rng를 건드리지 않는다(후보 평가 때 가방이 비어도 판 순서가 밀리지 않게). */
const probeRng: Rng = () => 0

/** 판 특징: 열 높이 합·구멍(덮인 빈 칸)·울퉁불퉁함(이웃 열 높이 차 합). */
function features(b: TetrisState['board']): { height: number; holes: number; bump: number } {
  const H = b.length
  const hs: number[] = []
  let holes = 0
  for (let c = 0; c < b[0].length; c++) {
    let top = H
    for (let r = 0; r < H; r++) {
      if (b[r][c] !== 0) {
        if (top === H) top = r
      } else if (top < H) holes++
    }
    hs.push(H - top)
  }
  let bump = 0
  for (let c = 1; c < hs.length; c++) bump += Math.abs(hs[c] - hs[c - 1])
  return { height: hs.reduce((a, v) => a + v, 0), holes, bump }
}

/**
 * 탐욕 봇(한 수 앞만 봄, 다음 조각 미리보기 안 씀): 놓을 수 있는 모든 회전·열 가운데 '낮고 평평하고 구멍 없는' 자리를 고른다
 * (지운 줄 +0.76 · 높이 합 −0.51 · 구멍 −0.36 · 울퉁불퉁 −0.18, 널리 쓰이는 1수 휴리스틱 가중치). 같으면 먼저 찾은 자리.
 * '같은 실력이 날마다 얼마나 다른 결과를 받나'를 재는 자다. 순수 '가장 낮은 칸만' 봇은 한 번 구멍을 내면 무너져서
 * 날 운이 아니라 봇의 나비 효과를 재게 된다(측정: p10 14 · p50 39줄) — 그래서 구멍·평평함을 같이 본다.
 */
function greedyRun(date: string, maxPieces: number): { lines: number; seq: PieceType[] } {
  const rng = dailyRng(date)
  let s = newGame(rng)
  const seq: PieceType[] = [s.active!.type]
  for (let n = 0; n < maxPieces && !s.over; n++) {
    let pick: { rot: number; col: number; key: number } | null = null
    for (let rot = 0; rot < 4; rot++) {
      for (const { col, t } of reachable(s, rot)) {
        const probe = hardDrop(t, probeRng)
        const f = features(probe.board)
        const key = 0.76 * (probe.lines - s.lines) - 0.51 * f.height - 0.36 * f.holes - 0.18 * f.bump
        if (!pick || key > pick.key) pick = { rot, col, key }
      }
    }
    const chosen = pick && place(s, pick.rot, pick.col, rng)
    if (!chosen) break
    s = chosen.s
    if (s.active) seq.push(s.active.type)
  }
  return { lines: s.lines, seq }
}

/** 무작위 드롭 봇: 회전·열을 무작위로 골라 하드 드롭(봇의 무작위는 판 rng와 분리). */
function randomRun(date: string, botSeed: number): number {
  const rng = dailyRng(date)
  let x = botSeed >>> 0
  const r = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296)
  let s = newGame(rng)
  for (let n = 0; n < 2000 && !s.over; n++) {
    let t = s
    const rot = Math.floor(r() * 4)
    for (let i = 0; i < rot; i++) t = rotate(t, 1)
    const moves = Math.floor(r() * 11) - 5
    for (let i = 0; i < Math.abs(moves); i++) t = moveHorizontal(t, moves > 0 ? 1 : -1)
    s = hardDrop(t, rng)
  }
  return s.lines
}

describe('오늘의 화단 공정성 상한(364일)', () => {
  it('탐욕 봇 줄 수 p90/p10 ≤ 1.5 — 날마다 운 편차가 작다', () => {
    const lines = DAYS.map((d) => greedyRun(d, 150).lines).sort((a, b) => a - b)
    const p10 = lines[Math.floor(lines.length * 0.1)]
    const p90 = lines[Math.floor(lines.length * 0.9)]
    if (process.env.BLOCKS_DIST) console.log('greedy', { min: lines[0], p10, p50: lines[182], p90, max: lines[363] })
    expect(p10).toBeGreaterThan(0)
    expect(p90 / p10).toBeLessThanOrEqual(1.5)
  }, 120_000)

  it('무작위 드롭 봇이 10줄에 닿는 날 ≤ 5% — 아무렇게나 둬서는 꽃이 안 핀다', () => {
    const reached = DAYS.filter((d, i) => randomRun(d, 1000 + i) >= 10).length
    expect(reached / DAYS.length).toBeLessThanOrEqual(0.05)
  }, 120_000)
})
