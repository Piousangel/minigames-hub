/**
 * 체스 손맛(카드 777) — 화면 연출의 시간표·모양·판 색만 정한다(순수 함수, React·DOM 없음).
 * 엔진 상태(판·차례·결과 판정·승수 기록)는 수를 두는 순간 그대로 바뀌고, 여기 값은 그 위에 얹는 그림과 결과 창 시각만 고른다.
 * 엔진 함수에 들어가는 값은 하나도 없다 — 연출을 꺼도(움직임 줄이기) 판·컴퓨터 수·승수 기록은 같다.
 */
import { fileOf, rankOf, sq, type Move } from '@/lib/games/chess/engine'

/** 연출 시간(ms). 화면 시계만 쓴다 — 엔진에는 시간이 없다. */
export const CHESS_FEEL = {
  /** 말이 출발 칸에서 도착 칸으로 미끄러지는 시간(사람·컴퓨터 수 같음) */
  slideMs: 180,
  /** 잡힌 말이 작아지며 사라지기 시작하는 때(공격 말이 거의 닿을 때)와 걸리는 시간 */
  takenDelayMs: 110,
  takenMs: 220,
  /** 체크: 왕 칸 표시가 두 번 맥박친다(한 번 길이) */
  checkPulseMs: 340,
  /** 메이트: 말이 닿은 뒤 진 왕이 쓰러지기 시작하는 때와 걸리는 시간 */
  mateFallDelayMs: 200,
  mateFallMs: 560,
  /** 메이트·비김 수가 놓인 뒤 결과 창까지 — 판(쓰러진 왕·마지막 수)을 먼저 보여 준다 */
  resultDelayMs: 1000,
} as const

/** 결과 창까지 기다릴 시간. 움직임 줄이기면 0(예전처럼 바로 — 기다리며 볼 연출이 없다). */
export function resultDelayMs(reduced: boolean): number {
  return reduced ? 0 : CHESS_FEEL.resultDelayMs
}

/**
 * 결과 창 예약. 0ms면 바로 부른다. 돌려준 함수로 취소한다 —
 * 지연 중 새 게임·되돌리기·모드/색 바꾸기로 판이 바뀌면 부르는 쪽 effect 정리가 이걸 부른다.
 */
export function scheduleResult(onShow: () => void, ms: number): () => void {
  if (ms <= 0) {
    onShow()
    return () => {}
  }
  const id = setTimeout(onShow, ms)
  return () => clearTimeout(id)
}

// ── 수 하나의 그림: 어떤 말이 어디서 어디로 미끄러지고, 무엇이 어디서 잡히는가 ──

export type Slide = { from: number; to: number }
export type MoveFx = {
  /** 미끄러지는 말들(캐슬링이면 왕 + 룩) */
  slides: Slide[]
  /** 잡힌 말과 그 말이 있던 칸(앙파상이면 도착 칸이 아니라 지나간 폰 칸) */
  taken: { square: number; piece: number } | null
}

/** 엔진이 돌려준 수(Move)만 읽어 그림을 고른다. 판을 바꾸지 않는다. */
export function moveFx(move: Move): MoveFx {
  const slides: Slide[] = [{ from: move.from, to: move.to }]
  if (move.flag === 'castle' && move.rookFrom !== undefined && move.rookTo !== undefined) {
    slides.push({ from: move.rookFrom, to: move.rookTo })
  }
  const taken =
    move.captured === 0
      ? null
      : { piece: move.captured, square: move.flag === 'ep' ? sq(rankOf(move.from), fileOf(move.to)) : move.to }
  return { slides, taken }
}

/** 화면 칸 위치: col 0..7 왼→오, row 0..7 위→아래. whiteBottom = 흰 말이 아래(뒤집지 않은 판). */
export function screenCell(square: number, whiteBottom: boolean): { col: number; row: number } {
  const rank = rankOf(square)
  const file = fileOf(square)
  return whiteBottom ? { col: file, row: 7 - rank } : { col: 7 - file, row: rank }
}

/** 도착 칸에서 출발 칸까지(칸 단위, 화면 방향). 말 그림을 여기서 시작해 0으로 옮기면 출발 칸에서 미끄러져 온다. */
export function slideOffset(slide: Slide, whiteBottom: boolean): { dx: number; dy: number } {
  const a = screenCell(slide.from, whiteBottom)
  const b = screenCell(slide.to, whiteBottom)
  return { dx: a.col - b.col, dy: a.row - b.row }
}

// ── 판 크기: md 이상에서 판 아래끝이 첫 화면 안(카드 767 Acorn Hop과 같은 식) ──

/** 판 아래 여백(px) */
export const BOARD_GAP_BOTTOM = 16
/** md 두 칸에서 판 폭 상한(44rem 틀 − 옆 칸 12.5rem − 간격 1.25rem) */
export const BOARD_MAX_REM = 30.25
/** 아주 낮은 화면에서도 이보다 작게 줄이지 않는다 */
export const BOARD_MIN_REM = 20

/** md 이상 판 폭에 쓰는 --chess-fit 값(판 윗변 + 아래 여백). CSS가 min(상한, max(하한, 100svh − 이 값))으로 판 폭을 정한다(ChessFx). */
export function boardFitVar(top: number): string {
  return `${Math.round(top) + BOARD_GAP_BOTTOM}px`
}

// ── 판 색(밤 정원 판 위 크림·이끼). 대비는 아래 함수로 계산해 테스트가 고정한다. ──

export const BOARD_COLORS = {
  light: '#eee2c4',
  dark: '#5c7b46',
  /** 칸 좌표 글자: 밝은 칸 위 이끼 먹색, 어두운 칸 위 크림 */
  coordOnLight: '#3d4a2c',
  coordOnDark: '#fff8e6',
  /** 마지막 수(출발·도착 칸 채움) */
  lastMove: '#f6d36b',
  lastMoveAlpha: 0.5,
  /** 고른 칸 모서리 괄호 */
  select: '#0f2a38',
  /** 갈 수 있는 칸 점·잡을 수 있는 말 고리 */
  hint: '#1d2a14',
  hintAlpha: 0.42,
  /** 체크 별 */
  check: '#e0412f',
  /** 메이트를 건 말 빛 */
  mateGlow: '#ffd966',
} as const

export const PIECE_COLORS = {
  white: { body: '#fffaf0', edge: '#2a2118' },
  black: { body: '#1e1a15', edge: '#e9dcb8' },
} as const

/** '#rrggbb' → [r, g, b] (0..255) */
export function hexRgb(hex: string): [number, number, number] {
  const n = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)) as [number, number, number]
}

/** WCAG 상대 휘도 */
export function luminance(rgb: readonly [number, number, number]): number {
  const ch = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])
}

/** 두 색(hex 또는 rgb)의 대비 */
export function contrast(a: string | readonly [number, number, number], b: string | readonly [number, number, number]): number {
  const la = luminance(typeof a === 'string' ? hexRgb(a) : a)
  const lb = luminance(typeof b === 'string' ? hexRgb(b) : b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** top 색을 alpha로 under 위에 얹은 색 */
export function over(top: string, alpha: number, under: string): [number, number, number] {
  const t = hexRgb(top)
  const u = hexRgb(under)
  return [0, 1, 2].map((i) => Math.round(t[i] * alpha + u[i] * (1 - alpha))) as [number, number, number]
}

/** '#rrggbb' + alpha → CSS rgba() */
export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
