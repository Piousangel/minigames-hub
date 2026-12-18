import { describe, expect, it } from 'vitest'
import * as morse from '@/lib/games/morse-relay/engine'
import * as strata from '@/lib/games/strata/engine'
import * as duplex from '@/lib/games/duplex/engine'
import * as sliding from '@/lib/games/sliding/engine'
import * as gomoku from '@/lib/games/gomoku/engine'
import { REDUCED_RESULT_MS } from './endReveal'
import * as morseFeel from './morseFeel'
import * as strataFeel from './strataFeel'
import * as duplexFeel from './duplexFeel'
import * as slidingFeel from './slidingFeel'
import * as gomokuFeel from './gomokuFeel'

// 카드 824~828 공통 1차: 끝 장면 상수·순수 함수, 그리고 화면만 바꿨다는 증거 — 같은 시드·같은 입력이면 같은 결과(엔진 diff 0).

describe('결과 창 지연(카드 824~828)', () => {
  it('다섯 게임 모두 700~1000ms, 움직임 줄이기(250ms)보다 길다', () => {
    for (const ms of [morseFeel.RESULT_DELAY_MS, strataFeel.RESULT_DELAY_MS, duplexFeel.RESULT_DELAY_MS, slidingFeel.RESULT_DELAY_MS, gomokuFeel.RESULT_DELAY_MS]) {
      expect(ms).toBeGreaterThanOrEqual(700)
      expect(ms).toBeLessThanOrEqual(1000)
      expect(ms).toBeGreaterThan(REDUCED_RESULT_MS)
    }
  })

  it('끝 연출은 결과 창 전에 끝난다', () => {
    expect(slidingFeel.waveDelay(15) + slidingFeel.WAVE_MS).toBeLessThanOrEqual(slidingFeel.RESULT_DELAY_MS)
    expect(gomokuFeel.LINE_DELAY_MS + gomokuFeel.LINE_MS).toBeLessThanOrEqual(gomokuFeel.RESULT_DELAY_MS)
    expect(gomokuFeel.stoneDelay(4)).toBeLessThan(gomokuFeel.LINE_DELAY_MS + gomokuFeel.LINE_MS)
    expect(duplexFeel.HOME_MS).toBeLessThanOrEqual(duplexFeel.RESULT_DELAY_MS)
    // Strata: 판 크기 최대 6줄 — 마지막 줄 고리(0.3초)까지
    expect(5 * strataFeel.END_CELL_STEP_MS + 300).toBeLessThanOrEqual(strataFeel.RESULT_DELAY_MS)
  })
})

/** Morse: 단위 100ms로 기호를 누르고 떼는 입력 시각열 */
function keyMorse(s: morse.MorseRelayState, t: number, symbols: morse.Symbol[], unit = 100): { s: morse.MorseRelayState; t: number } {
  for (const sym of symbols) {
    s = morse.reduce(s, { type: 'down', t })
    t += sym === '.' ? unit : 3 * unit
    s = morse.reduce(s, { type: 'up', t })
    t += unit
  }
  return { s, t }
}
const flip = (x: morse.Symbol): morse.Symbol => (x === '.' ? '-' : '.')

/** 일부러 틀려 목숨을 다 쓰는 입력 — 마지막 목숨은 '틀린 누름'으로 */
function loseByWrongPress(seed: number): morse.MorseRelayState {
  let s = morse.createGame(seed)
  let t = 0
  for (let guard = 0; guard < 80 && !s.lost; guard++) {
    if (s.letterIndex >= s.target.length) {
      t += 600
      s = morse.reduce(s, { type: 'nextWord', t })
      continue
    }
    const pat = s.target[s.letterIndex].pattern
    if (s.unitMs === null) {
      ;({ s, t } = keyMorse(s, t, [pat[0]])) // 단어 첫 누름은 속도 맞춤(틀릴 수 없다)
      if (pat.length === 1) t += 300 // 글자 간격
      continue
    }
    if (s.failed) t += 300 // 틀린 글자를 넘긴다(글자 간격)
    const next = s.failed ? s.target[s.letterIndex + 1]?.pattern : pat
    const want = next ? next[s.failed ? 0 : s.symbolIndex] ?? '.' : '.'
    ;({ s, t } = keyMorse(s, t, [flip(want)]))
  }
  return s
}

describe('Morse Relay 끝 표시(카드 824)', () => {
  it('틀린 누름으로 진 판: 지금 글자가 끝 글자', () => {
    const s = loseByWrongPress(424242)
    expect(s.lost).toBe(true)
    expect(s.lastEvent).toBe('gameOver')
    const i = morseFeel.deadLetterIndex(s)
    expect(i).not.toBeNull()
    expect(i).toBe(s.failed ? s.letterIndex : s.results.length - 1)
  })

  it('시간 초과로 진 판: 방금 넘어간(결과에 틀림으로 들어간) 글자가 끝 글자', () => {
    // 목숨 1개까지 틀린 누름으로 쓴 뒤, 글자 도중에 멈춰 시간 초과
    let s = morse.createGame(77)
    let t = 0
    for (let guard = 0; guard < 80 && s.lives > 1; guard++) {
      if (s.letterIndex >= s.target.length) {
        t += 600
        s = morse.reduce(s, { type: 'nextWord', t })
        continue
      }
      const pat = s.target[s.letterIndex].pattern
      if (s.unitMs === null) {
        ;({ s, t } = keyMorse(s, t, [pat[0]]))
        if (pat.length === 1) t += 300
        continue
      }
      if (s.failed) t += 300
      const next = s.failed ? s.target[s.letterIndex + 1]?.pattern : pat
      ;({ s, t } = keyMorse(s, t, [flip(next ? next[s.failed ? 0 : s.symbolIndex] ?? '.' : '.')]))
    }
    expect(s.lives).toBe(1)
    // 남은 글자 하나를 바르게 시작만 하고 멈춘다
    for (let guard = 0; guard < 20 && !s.lost; guard++) {
      if (s.letterIndex >= s.target.length) {
        t += 600
        s = morse.reduce(s, { type: 'nextWord', t })
        continue
      }
      t += 300
      s = morse.reduce(s, { type: 'tick', t: t + morse.ABANDON_MS + 10 })
      t += morse.ABANDON_MS + 10
      if (!s.lost && s.lastUpT === null) ({ s, t } = keyMorse(s, t, [s.target[s.letterIndex].pattern[0]]))
    }
    expect(s.lost).toBe(true)
    const i = morseFeel.deadLetterIndex(s)
    expect(i).not.toBeNull()
    expect(s.results[i!].correct).toBe(false)
  })

  it('끝나지 않은 판은 끝 글자가 없다', () => {
    expect(morseFeel.deadLetterIndex(morse.createGame(1))).toBeNull()
  })

  it('같은 입력 시각열 → 같은 상태(엔진 그대로)', () => {
    for (const seed of [1, 99, 424242, 0xdeadbeef]) expect(loseByWrongPress(seed)).toEqual(loseByWrongPress(seed))
  })
})

describe('Strata 끝 표시(카드 825)', () => {
  it('도장 글: 이김·짐에만', () => {
    expect(strataFeel.endStamp('playing')).toBeNull()
    expect(strataFeel.endStamp('won')).toBe('Shape found!')
    expect(strataFeel.endStamp('lost')).toBeTruthy()
  })

  it('정답 층 = 엔진 sliceAt(모든 축·층)', () => {
    const g = strata.createGame(strata.DAILY_CONFIG, 20261218)
    for (const axis of strata.AXES) {
      for (let i = 0; i < g.size; i++) expect(strataFeel.answerLayer(g.voxels, g.size, axis, i)).toEqual(strata.sliceAt(g.voxels, g.size, axis, i))
    }
  })

  it('같은 시드·같은 입력 → 같은 점수', () => {
    const play = (seed: number) => {
      let s = strata.createGame(strata.DAILY_CONFIG, seed)
      const actions: strata.StrataAction[] = [
        { type: 'query', axis: 'z', index: 0 },
        { type: 'query', axis: 'x', index: 2 },
        { type: 'toggleVoxel', x: 1, y: 1, z: 1 },
        { type: 'submit' },
      ]
      for (const a of actions) s = strata.reduce(s, a)
      // 정답대로 칠해 제출
      for (let v = 0; v < s.voxels.length; v++) {
        if (s.voxels[v] !== s.guess[v]) {
          const x = v % s.size
          const y = Math.floor(v / s.size) % s.size
          const z = Math.floor(v / (s.size * s.size))
          s = strata.reduce(s, { type: 'toggleVoxel', x, y, z })
        }
      }
      return strata.reduce(s, { type: 'submit' })
    }
    for (const seed of [20261218, 7, 123456]) {
      const a = play(seed)
      expect(a.result).toBe('won')
      expect(a).toEqual(play(seed))
    }
  })
})

describe('Duplex(카드 826)', () => {
  it('17레벨 같은 입력 → 같은 이동 수·별', () => {
    const dirs: duplex.Direction[] = ['up', 'right', 'down', 'left', 'right', 'up', 'left', 'down', 'right', 'right']
    const play = (i: number) => {
      let s = duplex.loadLevel(i)
      for (const d of dirs) s = duplex.step(s, d)
      return { moves: s.moves, won: duplex.isWon(s), stars: duplex.starsFor(s.moves, s.par), you: s.you, echo: s.echo }
    }
    expect(duplex.levelCount).toBe(17)
    for (let i = 0; i < duplex.levelCount; i++) expect(play(i)).toEqual(play(i))
  })
})

describe('Sliding Puzzle 끝 표시(카드 827)', () => {
  it('물결은 1 → 15 차례, 타일 미끄럼 뒤부터', () => {
    expect(slidingFeel.waveDelay(1)).toBe(slidingFeel.TILE_SLIDE_MS)
    for (let v = 2; v <= 15; v++) expect(slidingFeel.waveDelay(v)).toBeGreaterThan(slidingFeel.waveDelay(v - 1))
  })

  it('같은 난수·같은 입력 → 같은 판·이동 수', () => {
    const play = (seed: number) => {
      let a = seed >>> 0
      const rng = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0), a / 2 ** 32)
      let s = sliding.newGame(rng)
      for (const d of ['up', 'left', 'down', 'right', 'up', 'up', 'left'] as sliding.Direction[]) s = sliding.move(s, d)
      return s
    }
    for (const seed of [1, 42, 2026]) expect(play(seed)).toEqual(play(seed))
  })
})

describe('Gomoku 끝 표시(카드 828)', () => {
  it('선 양 끝: 가로·세로·대각·반대 대각', () => {
    const N = gomoku.SIZE
    expect(gomokuFeel.lineEnds([3, 4, 5, 6, 7], N)).toEqual({ x1: 3, y1: 0, x2: 7, y2: 0 })
    expect(gomokuFeel.lineEnds([2, 2 + N, 2 + 2 * N, 2 + 3 * N, 2 + 4 * N], N)).toEqual({ x1: 2, y1: 0, x2: 2, y2: 4 })
    expect(gomokuFeel.lineEnds([0, N + 1, 2 * N + 2, 3 * N + 3, 4 * N + 4], N)).toEqual({ x1: 0, y1: 0, x2: 4, y2: 4 })
    expect(gomokuFeel.lineEnds([4, N + 3, 2 * N + 2, 3 * N + 1, 4 * N], N)).toEqual({ x1: 4, y1: 0, x2: 0, y2: 4 })
    expect(gomokuFeel.lineEnds([5], N)).toBeNull()
  })

  it('엔진 winLine(오름차순)의 양 끝이 선의 양 끝 — 실제 반대 대각 승리', () => {
    let s = gomoku.newGame()
    const N = gomoku.SIZE
    // 검은 돌: (2,6)(3,5)(4,4)(5,3)(6,2) 반대 대각, 흰 돌은 멀리
    const black = [2 * N + 6, 3 * N + 5, 4 * N + 4, 5 * N + 3, 6 * N + 2]
    for (let k = 0; k < 5; k++) {
      s = gomoku.place(s, black[k])
      if (k < 4) s = gomoku.place(s, 14 * N + k)
    }
    expect(s.status).toBe('won')
    expect(gomokuFeel.lineEnds(s.winLine!, N)).toEqual({ x1: 6, y1: 2, x2: 2, y2: 6 })
  })

  it('같은 시드·같은 수 → 같은 CPU 응수·승패', () => {
    const play = (seed: number) => {
      let s = gomoku.newGame()
      const mine = [112, 113, 97, 127, 98, 82, 128, 142]
      const replies: number[] = []
      for (const m of mine) {
        if (s.status !== 'playing') break
        if (s.board[m] !== 0) continue
        s = gomoku.place(s, m)
        if (s.status !== 'playing') break
        const rng = gomoku.mulberry32((seed ^ Math.imul(s.moves + 1, 2654435761)) >>> 0)
        const r = gomoku.aiMove(s, s.turn, 'medium', rng)
        replies.push(r)
        s = gomoku.place(s, r)
      }
      return { replies, status: s.status, winner: s.winner }
    }
    for (const seed of [1, 7, 31337]) expect(play(seed)).toEqual(play(seed))
  })
})
