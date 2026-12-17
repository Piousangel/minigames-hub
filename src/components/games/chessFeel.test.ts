import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyMove, createGame, legalMoves, parseFEN, type State } from '@/lib/games/chess/engine'
import {
  BOARD_COLORS,
  BOARD_GAP_BOTTOM,
  CHESS_FEEL,
  PIECE_COLORS,
  boardFitVar,
  contrast,
  moveFx,
  over,
  resultDelayMs,
  scheduleResult,
  screenCell,
  slideOffset,
} from './chessFeel'

// 카드 777 — 화면 연출이 '그럴듯하지만 틀린' 모습이 되는 길을 막는다:
// ① 판 대비가 다시 낮아짐(진단: 칸 1.42:1, 검은 말 ↔ 어두운 칸 1.19:1) ② 미끄러짐·잡기 그림이 엔진의 실제 수와 다름
// ③ 결과 창이 메이트 순간에 뜨거나, 연출이 끝나기 전에 뜸 ④ 연출 파일이 엔진·저장을 건드림.

describe('판 대비(색 토큰에서 계산)', () => {
  const tinted = (sq: string) => over(BOARD_COLORS.lastMove, BOARD_COLORS.lastMoveAlpha, sq)

  it('칸 두 톤 ≥ 1.8:1 (진단 1.42:1)', () => {
    expect(contrast(BOARD_COLORS.light, BOARD_COLORS.dark)).toBeGreaterThanOrEqual(1.8)
    expect(+contrast(BOARD_COLORS.light, BOARD_COLORS.dark).toFixed(2)).toBe(3.73)
  })

  it('검은 말 몸통 ↔ 두 칸 모두 ≥ 3:1 (진단 어두운 칸 1.19:1) — 마지막 수로 칠한 칸 위에서도', () => {
    for (const sq of [BOARD_COLORS.light, BOARD_COLORS.dark]) {
      expect(contrast(PIECE_COLORS.black.body, sq)).toBeGreaterThanOrEqual(3)
      expect(contrast(PIECE_COLORS.black.body, tinted(sq))).toBeGreaterThanOrEqual(3)
    }
    expect(+contrast(PIECE_COLORS.black.body, BOARD_COLORS.dark).toFixed(2)).toBe(3.61)
  })

  it('흰 말: 몸통 ↔ 어두운 칸 ≥ 3:1, 밝은 칸에서는 먹 외곽선 ↔ 칸 ≥ 3:1(칠한 칸 포함)', () => {
    expect(contrast(PIECE_COLORS.white.body, BOARD_COLORS.dark)).toBeGreaterThanOrEqual(3)
    for (const sq of [BOARD_COLORS.light, tinted(BOARD_COLORS.light), tinted(BOARD_COLORS.dark)]) {
      expect(contrast(PIECE_COLORS.white.edge, sq)).toBeGreaterThanOrEqual(3)
    }
  })

  it('검은 말 크림 외곽선 ↔ 어두운 칸 ≥ 3:1 (어두운 칸에서 실루엣이 끊기지 않게)', () => {
    expect(contrast(PIECE_COLORS.black.edge, BOARD_COLORS.dark)).toBeGreaterThanOrEqual(3)
  })

  it('칸 좌표 글자 ≥ 4.5:1 (정원 틀 대비 검사와 같은 기준)', () => {
    expect(contrast(BOARD_COLORS.coordOnLight, BOARD_COLORS.light)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(BOARD_COLORS.coordOnDark, BOARD_COLORS.dark)).toBeGreaterThanOrEqual(4.5)
  })

  it('고른 칸 괄호는 두 칸 모두에서 ≥ 3:1', () => {
    expect(contrast(BOARD_COLORS.select, BOARD_COLORS.light)).toBeGreaterThanOrEqual(3)
    expect(contrast(BOARD_COLORS.select, BOARD_COLORS.dark)).toBeGreaterThanOrEqual(3)
  })
})

/** 화면 그림대로 판을 옮겨 본다: 잡힌 말을 지우고, 미끄러지는 말을 도착 칸으로. 승격은 도착 칸 말 종류만 엔진을 따른다. */
function boardAfterFx(prev: State, move: ReturnType<typeof legalMoves>[number]): number[] {
  const b = [...prev.board]
  const fx = moveFx(move)
  if (fx.taken) {
    expect(b[fx.taken.square]).toBe(fx.taken.piece) // 그 칸에 정말 그 말이 있었다
    b[fx.taken.square] = 0
  }
  const moving = fx.slides.map((s) => ({ ...s, piece: b[s.from] }))
  for (const s of moving) b[s.from] = 0
  for (const s of moving) b[s.to] = s.piece
  if (move.promotion) b[move.to] = Math.sign(move.piece) * move.promotion
  return b
}

describe('연출 그림 = 엔진의 실제 수(엔진은 읽기만)', () => {
  const positions = {
    start: createGame(),
    kiwipete: parseFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'),
    epWhite: parseFEN('rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3'),
    epBlack: parseFEN('rnbqkbnr/pppp1ppp/8/8/3Pp3/4P3/PPP2PPP/RNBQKBNR b KQkq d3 0 3'),
    promo: parseFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'),
    castleBlack: parseFEN('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'),
  }

  for (const [name, pos] of Object.entries(positions)) {
    it(`${name}: 모든 합법 수에서 그림대로 옮긴 판 = applyMove 판`, () => {
      const moves = legalMoves(pos)
      expect(moves.length).toBeGreaterThan(0)
      for (const m of moves) {
        const snapshot = JSON.stringify(m)
        expect(boardAfterFx(pos, m)).toEqual(applyMove(pos, m).board)
        expect(JSON.stringify(m)).toBe(snapshot) // 수 객체를 바꾸지 않는다
      }
    })
  }

  it('캐슬링은 왕 + 룩 두 말이, 앙파상은 지나간 폰 칸에서 잡힌다', () => {
    const castle = legalMoves(positions.kiwipete).filter((m) => m.flag === 'castle')
    expect(castle).toHaveLength(2)
    for (const m of castle) expect(moveFx(m).slides).toHaveLength(2)
    const ep = legalMoves(positions.epWhite).find((m) => m.flag === 'ep')!
    expect(moveFx(ep).taken!.square).not.toBe(ep.to)
    expect(moveFx(ep).taken!.square).toBe(ep.to - 16)
  })

  it('미끄러짐 시작 위치: 판을 뒤집으면 좌우·위아래가 바뀐다', () => {
    const e2e4 = legalMoves(createGame()).find((m) => m.from === 0x14 && m.to === 0x34)!
    expect(slideOffset(moveFx(e2e4).slides[0], true)).toEqual({ dx: 0, dy: 2 })
    expect(slideOffset(moveFx(e2e4).slides[0], false)).toEqual({ dx: 0, dy: -2 })
    expect(screenCell(0x00, true)).toEqual({ col: 0, row: 7 }) // a1 왼쪽 아래
    expect(screenCell(0x00, false)).toEqual({ col: 7, row: 0 })
  })
})

describe('결과 창 지연·취소', () => {
  afterEach(() => vi.useRealTimers())

  it('메이트·비김 뒤 0.8~1.2초(진단 0ms), 움직임 줄이기면 0', () => {
    expect(resultDelayMs(false)).toBeGreaterThanOrEqual(800)
    expect(resultDelayMs(false)).toBeLessThanOrEqual(1200)
    expect(resultDelayMs(true)).toBe(0)
  })

  it('왕이 다 쓰러지고 체크 맥박이 끝난 뒤에 창이 열린다', () => {
    const fallEnd = CHESS_FEEL.slideMs + CHESS_FEEL.mateFallDelayMs + CHESS_FEEL.mateFallMs
    const pulseEnd = CHESS_FEEL.slideMs + 2 * CHESS_FEEL.checkPulseMs
    expect(fallEnd).toBeLessThanOrEqual(CHESS_FEEL.resultDelayMs)
    expect(pulseEnd).toBeLessThanOrEqual(CHESS_FEEL.resultDelayMs)
    expect(CHESS_FEEL.slideMs).toBeGreaterThanOrEqual(160)
    expect(CHESS_FEEL.slideMs).toBeLessThanOrEqual(200)
  })

  it('예약은 1ms 전엔 부르지 않고, 취소하면 끝까지 부르지 않는다. 0ms는 바로', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    const cancel = scheduleResult(show, 1000)
    vi.advanceTimersByTime(999)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledTimes(1)
    cancel()

    const late = vi.fn()
    const stop = scheduleResult(late, 1000)
    vi.advanceTimersByTime(500)
    stop()
    vi.advanceTimersByTime(5000)
    expect(late).not.toHaveBeenCalled()

    const now = vi.fn()
    scheduleResult(now, 0)
    expect(now).toHaveBeenCalledTimes(1)
  })

  it('md 판 폭 변수 = 판 윗변 + 아래 여백', () => {
    expect(boardFitVar(273.4)).toBe(`${273 + BOARD_GAP_BOTTOM}px`)
  })
})

describe('연출 파일은 엔진·저장을 건드리지 않는다', () => {
  const src = (f: string) => readFileSync(join(__dirname, f), 'utf8')
  it('chessFeel.ts·ChessFx.tsx: 엔진 수 계산·AI·기록·저장 호출 0, 엔진에서는 좌표 도우미와 타입만', () => {
    for (const f of ['chessFeel.ts', 'ChessFx.tsx']) {
      const s = src(f)
      expect(s, f).not.toMatch(/\b(applyMove|bestMove|legalMoves|outcome|recordResult)\s*\(/)
      expect(s, f).not.toMatch(/localStorage|sessionStorage/)
      expect(s, f).not.toMatch(/Math\.random/)
      const engineImports = [...s.matchAll(/import\s*\{([^}]*)\}\s*from\s*'@\/lib\/games\/chess\/engine'/g)].flatMap((m) =>
        m[1].split(',').map((x) => x.trim()).filter(Boolean),
      )
      for (const name of engineImports) expect(['fileOf', 'rankOf', 'sq', 'type Move'], `${f}: ${name}`).toContain(name)
    }
  })

  it('GameChess는 컴퓨터 수를 예전과 같은 호출로 고른다(bestMove(지금 판, 난이도, Math.random)), 생각 시간 380·120ms 그대로', () => {
    const s = src('GameChess.tsx')
    expect(s.match(/bestMove\(/g)).toHaveLength(1)
    expect(s).toContain('bestMove(cur, difficultyRef.current, Math.random)')
    expect(s).toContain('const CPU_DELAY = 380')
    expect(s).toContain('reducedRef.current ? 120 : CPU_DELAY')
  })
})
