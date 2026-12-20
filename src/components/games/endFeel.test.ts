import { describe, expect, it } from 'vitest'
import * as recoil from '@/lib/games/recoil/engine'
import * as lagline from '@/lib/games/lagline/engine'
import * as hunch from '@/lib/games/hunch/engine'
import * as fizz from '@/lib/games/fizzbeat/engine'
import * as tetris from '@/lib/games/tetris/engine'
import { REDUCED_RESULT_MS, resultDelay } from './endReveal'
import { RESULT_DELAY_MS as RECOIL_DELAY, endMark } from './recoilFeel'
import { RESULT_DELAY_MS as LAGLINE_DELAY, deathMark } from './laglineFeel'
import { RESULT_DELAY_MS as HUNCH_DELAY, endStamp } from './hunchFeel'
import { RESULT_DELAY_MS as FIZZ_DELAY, endBanner } from './fizzbeatFeel'
import { CLASSIC_SEAT_TOP, RESULT_DELAY_MS as TETRIS_DELAY, blockedCells } from './tetrisFeel'

// 카드 796~800: 끝 장면은 엔진을 읽기만 한다 — 순수 함수 검사 + 같은 시드·같은 입력 = 같은 결과(엔진 diff 0 고정).

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o)
    for (const v of Object.values(o as object)) deepFreeze(v)
  }
  return o
}

/** 결정적 rng(mulberry32) — Falling Blocks Classic은 Math.random이라 시험에서는 이걸 넣는다 */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- 판 돌리기(입력 열은 시드와 무관하게 고정)

function recoilRun(seed: number): recoil.RecoilState {
  let s = recoil.createGameForSeed(seed)
  for (let t = 0; t < 6000 && !recoil.isOver(s); t++) {
    const fire = t % 45 === 0 ? { fire: (t / 45) * 5 % 16 } : null
    s = recoil.step(s, fire)
  }
  return s
}

function laglineRun(seed: number): lagline.LagState {
  const cmds: lagline.Cmd[] = ['left', 'stay', 'right', 'jump', 'right', 'stay', 'left']
  let s = lagline.reduce(lagline.createGame(seed), { type: 'start' })
  for (let t = 0; t < 600 && s.status === 'running'; t++) {
    if (t % 2 === 0) s = lagline.reduce(s, { type: 'input', cmd: cmds[t % cmds.length] })
    s = lagline.reduce(s, { type: 'tick' })
  }
  return s
}

function hunchRun(seed: number): hunch.HunchState {
  let s = hunch.createGame(seed)
  for (let g = 0; g < 400 && s.phase !== 'won' && s.phase !== 'lost'; g++) {
    if (s.phase === 'stageClear') s = hunch.reduce(s, { type: 'nextStage' })
    else if (s.phase === 'test') s = s.tests < 2 && hunch.canPlay(s) ? hunch.reduce(s, { type: 'play', index: g % 4 }) : hunch.reduce(s, { type: 'predict' })
    else if (s.phase === 'predict') s = hunch.reduce(s, { type: 'answer', accept: g % 3 !== 0 })
    else break
  }
  return s
}

function fizzRun(seed: number): fizz.FizzState {
  let s = fizz.reduce(fizz.createGame(seed), { type: 'start' })
  for (let t = 0; t < 20_000 && s.status !== 'over'; t++) {
    if (t % 37 === 0) s = fizz.reduce(s, { type: 'press', side: t % 74 === 0 ? 'L' : 'R' })
    s = fizz.reduce(s, { type: 'tick' })
  }
  return s
}

/** 끝난 판과, 막혀 나오지 못한 조각(끝나기 직전 판의 next) */
function tetrisRun(seed: number): tetris.TetrisState & { blockedType: tetris.PieceType | null } {
  const r = rng(seed)
  let s = tetris.newGame(r)
  let blockedType: tetris.PieceType | null = null
  for (let i = 0; i < 400 && !s.over; i++) {
    s = tetris.moveHorizontal(s, (i % 3) - 1)
    if (i % 2) s = tetris.rotate(s)
    const prev = s
    s = tetris.hardDrop(s, r)
    if (s.over) blockedType = prev.next
  }
  return { ...s, blockedType }
}

describe('같은 시드 + 같은 입력 = 같은 결과(카드 796~800, 엔진 diff 0)', () => {
  const seeds = [1, 7, 4242, 20261218]
  it.each(seeds)('Recoil seed %i', (seed) => {
    const a = recoilRun(seed)
    expect(recoil.isOver(a)).toBe(true)
    expect(recoilRun(seed)).toEqual(a)
  })
  it.each(seeds)('Lagline seed %i', (seed) => {
    const a = laglineRun(seed)
    expect(a.status).toBe('dead')
    expect(laglineRun(seed)).toEqual(a)
  })
  it.each(seeds)('Hunch seed %i', (seed) => {
    const a = hunchRun(seed)
    expect(['won', 'lost']).toContain(a.phase)
    expect(hunchRun(seed)).toEqual(a)
  })
  it.each(seeds)('FizzBeat seed %i', (seed) => {
    const a = fizzRun(seed)
    expect(a.status).toBe('over')
    expect(fizzRun(seed)).toEqual(a)
  })
  it.each(seeds)('Falling Blocks seed %i', (seed) => {
    const a = tetrisRun(seed)
    expect(a.over).toBe(true)
    expect(tetrisRun(seed)).toEqual(a)
  })
})

describe('결과 창 지연', () => {
  it('게임마다 끝 장면 600~1100ms, 움직임 줄이기면 짧게', () => {
    for (const ms of [RECOIL_DELAY, LAGLINE_DELAY, HUNCH_DELAY, FIZZ_DELAY, TETRIS_DELAY]) {
      expect(ms).toBeGreaterThanOrEqual(600)
      expect(ms).toBeLessThanOrEqual(1100)
      expect(resultDelay(ms, false)).toBe(ms)
      expect(resultDelay(ms, true)).toBe(REDUCED_RESULT_MS)
      expect(REDUCED_RESULT_MS).toBeLessThan(ms)
    }
  })
})

describe('Recoil endMark', () => {
  it('끝나지 않았으면 null', () => {
    expect(endMark('ready', null, 10, 10, 0, 3)).toBeNull()
    expect(endMark('flying', null, 10, 10, 1, 3)).toBeNull()
  })
  it('이긴 판 = 별 개수, 진 판 = 멈춤/떠내려감, 위끝 가까우면 이름표를 아래로', () => {
    expect(endMark('won', null, 100, 120, 5, 5)).toEqual({ kind: 'win', x: 100, y: 120, label: '★ 5/5', below: false })
    expect(endMark('lost', 'stalled', 50, 20, 2, 5)).toMatchObject({ kind: 'stalled', label: 'Stalled', below: true })
    expect(endMark('lost', 'drift', 50, 200, 2, 5)).toMatchObject({ kind: 'drifted', label: 'Drifted out', below: false })
  })
  it('실제 끝난 판을 바꾸지 않는다', () => {
    const s = deepFreeze(recoilRun(7))
    const before = JSON.stringify(s)
    const m = endMark(s.phase, s.endReason, s.x / recoil.FP, s.y / recoil.FP, s.collected, s.stars.length)
    expect(m).not.toBeNull()
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('Lagline deathMark', () => {
  it('살아 있거나 틱이 없으면 null', () => {
    expect(deathMark('running', null, { to: 2, cmd: 'left' }, 3)).toBeNull()
    expect(deathMark('dead', 'wall', null, 3)).toBeNull()
  })
  it('부딪힌 칸·무엇·몇 박 전 명령', () => {
    expect(deathMark('dead', 'wall', { to: 4, cmd: 'right' }, 3)).toEqual({ lane: 4, label: 'Bonk! Stone wall', cause: 'right · queued 3 beats ago' })
    expect(deathMark('dead', 'hurdle', { to: 0, cmd: 'stay' }, 4)).toMatchObject({ lane: 0, label: 'Tripped on a log!', cause: 'stay · queued 4 beats ago' })
  })
  it('실제 죽은 판에서 칸은 0..LANES-1', () => {
    for (const seed of [1, 7, 4242]) {
      const s = deepFreeze(laglineRun(seed))
      const m = deathMark(s.status, s.deathCause, s.lastTick, s.queue.length)
      expect(m).not.toBeNull()
      expect(m!.lane).toBeGreaterThanOrEqual(0)
      expect(m!.lane).toBeLessThan(lagline.LANES)
    }
  })
})

describe('Hunch endStamp', () => {
  it('진행 중이면 null, 이기면 깬 규칙, 지면 규칙 공개(덱 소진은 따로)', () => {
    expect(endStamp('test', 'Red only', false)).toBeNull()
    expect(endStamp('stageClear', 'Red only', false)).toBeNull()
    expect(endStamp('won', 'Red only', false)).toEqual({ tone: 'win', kicker: 'Rule cracked', name: 'Red only' })
    expect(endStamp('lost', 'Red only', false)).toEqual({ tone: 'lose', kicker: 'The rule was', name: 'Red only' })
    expect(endStamp('lost', 'Red only', true)?.kicker).toBe('Deck ran dry · the rule was')
  })
})

describe('FizzBeat endBanner', () => {
  it('끝나지 않았으면 null, 목숨이 남으면 끝까지 센 판', () => {
    expect(endBanner('running', 3)).toBeNull()
    expect(endBanner('ready', 3)).toBeNull()
    expect(endBanner('over', 0)).toEqual({ tone: 'lose', label: 'Out of lives' })
    expect(endBanner('over', 2)).toEqual({ tone: 'win', label: 'Counted to the end!' })
  })
})

describe('Falling Blocks blockedCells', () => {
  it('조각이 없거나 겹친 칸이 없으면 []', () => {
    const board = tetris.emptyBoard()
    expect(blockedCells(board, null)).toEqual([])
    expect(blockedCells(board, tetris.TETROMINOES.T)).toEqual([])
  })
  it('스폰 자리(맨 위, 가운데 열)에서 조각과 겹친 화단 칸만', () => {
    const board = tetris.emptyBoard()
    board[1][4] = 3 // T 스폰: 1행 3~5열
    board[1][8] = 2 // 스폰 밖 — 무시
    board[0][3] = 1 // T 0행은 4열만 — 무시
    expect(blockedCells(board, tetris.TETROMINOES.T)).toEqual([tetris.WIDTH + 4])
    board[0][4] = 1 // O 스폰: 0~1행 4~5열
    expect(blockedCells(board, tetris.TETROMINOES.O)).toEqual([4, tetris.WIDTH + 4])
  })
  it('실제 막힌 판: 나오지 못한 조각이 겹친 칸이 1개 이상, 엔진 충돌 판정과 같은 자리', () => {
    for (const seed of [1, 7, 4242, 20261218]) {
      const s = deepFreeze(tetrisRun(seed))
      expect(s.over).toBe(true)
      const cells = blockedCells(s.board, tetris.TETROMINOES[s.blockedType!])
      expect(cells.length).toBeGreaterThan(0)
      for (const i of cells) expect(s.board[Math.floor(i / tetris.WIDTH)][i % tetris.WIDTH]).not.toBe(0)
      const shape = tetris.TETROMINOES[s.blockedType!]
      const col = Math.floor((tetris.WIDTH - shape[0].length) / 2)
      expect(tetris.collides(s.board, { type: s.blockedType!, matrix: shape, row: 0, col })).toBe(true)
    }
  })
  it('Classic 결과 자리는 판 위쪽 35% 밖(막힌 꼭대기가 보인다)', () => {
    expect(parseFloat(CLASSIC_SEAT_TOP)).toBeGreaterThanOrEqual(35)
  })
})
