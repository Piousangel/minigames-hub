/**
 * 체스 연출 층(카드 777) — 말 그림(SVG 한 벌)·칸 표시 모양·CSS 애니메이션. 움직임은 전부 CSS라 매 프레임 React 재렌더가 없다
 * (꽃담 정원 GardenFx와 같은 방식). 판 상태는 읽기만 한다 — 이 파일은 엔진 함수를 부르지 않는다.
 * 표시는 색이 아니라 모양으로도 갈린다: 고른 칸 = 네 모서리 괄호, 갈 수 있는 빈칸 = 가운데 점, 잡을 수 있는 말 = 고리,
 * 마지막 수 = 칸 전체 채움, 체크 = 왕 뒤 톱니 별.
 * 움직임 줄이기: 부르는 쪽(GameChess)이 움직임 클래스를 넣지 않고, 아래 CSS도 한 번 더 막는다. 표시(모양)는 그대로 보인다.
 */
import type { CSSProperties } from 'react'
import { BOARD_COLORS, BOARD_MAX_REM, BOARD_MIN_REM, CHESS_FEEL, PIECE_COLORS, rgba } from './chessFeel'

// ── 말 그림: viewBox 45×45, 몸통(채움 + 외곽선) + 안쪽 선. 흰 말 = 크림 몸통·먹 외곽선, 검은 말 = 먹 몸통·크림 외곽선 ──
const BASE = 'M10.5 37a1.5 1.5 0 0 1 1.5-1.5h21a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5H12a1.5 1.5 0 0 1-1.5-1.5z'
const SHAPES: Record<number, { body: string[]; detail?: string; eye?: [number, number, number] }> = {
  1: {
    body: [
      'M15 37.5C15 31 18.6 27 20 22.5h5c1.4 4.5 5 8.5 5 15z',
      'M17.5 20.75a1.75 1.75 0 0 1 1.75-1.75h6.5a1.75 1.75 0 0 1 0 3.5h-6.5a1.75 1.75 0 0 1-1.75-1.75z',
      'M17.5 13.5a5 5 0 1 0 10 0a5 5 0 1 0-10 0z',
      'M11.5 37.5a1.5 1.5 0 0 1 1.5-1.5h19a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-19a1.5 1.5 0 0 1-1.5-1.5z',
    ],
  },
  2: {
    body: [
      BASE,
      'M13 35.5c-.4-5.4 2-9 5.6-12.4-2.4 1.4-4.8 2.4-6.8 2.1-2.2-.3-3.6-2-3-3.9 1.3-3.8 4-7.2 7.4-9.8 1.6-1.2 3.3-2 4.8-2.4l2-4.6 2.6 4.8c5.6 1.8 8.6 7.2 8.3 13.6-.2 4.6-1.4 8.2-1 12.6z',
    ],
    detail: 'M26.4 12.2c3 3.6 3.9 8.6 2.9 14',
    eye: [17.6, 14.8, 1.5],
  },
  3: {
    body: [
      BASE,
      'M14 35.5c1.6-3.2 4.4-4.3 8.5-4.3s6.9 1.1 8.5 4.3z',
      'M16.5 30.2c0-.9.7-1.6 1.6-1.6h8.8c.9 0 1.6.7 1.6 1.6s-.7 1.6-1.6 1.6h-8.8c-.9 0-1.6-.7-1.6-1.6z',
      'M17.6 28.6c-3.6-4.4-2.8-11 4.9-17.3 7.7 6.3 8.5 12.9 4.9 17.3z',
      'M20 8.6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0z',
    ],
    detail: 'M25 16.5l-4.5 5M19.5 25.2h6',
  },
  4: {
    body: [
      'M10 37a1.5 1.5 0 0 1 1.5-1.5h22a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-22a1.5 1.5 0 0 1-1.5-1.5z',
      'M12.5 32.5h20v3h-20z',
      'M15 32.5l1.2-15h12.6l1.2 15z',
      'M12.5 17.5v-3.5h20v3.5z',
      'M12.5 14V7.5h4v3h3.5v-3h5v3h3.5v-3h4V14z',
    ],
    detail: 'M16 20.5h13M15.6 29.5h13.8',
  },
  5: {
    body: [
      BASE,
      'M13.5 35.5L10.8 15.5l5.7 9.6.6-12.6 4.1 11.8 1.3-13.3 1.3 13.3 4.1-11.8.6 12.6 5.7-9.6-2.7 20z',
      'M8.8 14a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M15 11a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M20.4 9.6a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M25.8 11a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
      'M32 14a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z',
    ],
    detail: 'M14.6 31.2c5-1.4 10.8-1.4 15.8 0',
  },
  6: {
    body: [
      BASE,
      'M22.5 25.5c-1.8-3.4-5.6-6.2-9.4-4.2-4.6 2.4-3.3 8.4-.6 14.2h20c2.7-5.8 4-11.8-.6-14.2-3.8-2-7.6.8-9.4 4.2z',
      'M19.8 24.5c0-4.2 1-7 2.7-8.4 1.7 1.4 2.7 4.2 2.7 8.4z',
      'M21.3 4.5h2.4v3.2h3v2.4h-3v5h-2.4v-5h-3V7.7h3z',
    ],
    detail: 'M13.8 31.2c5.6-1.8 11.8-1.8 17.4 0M22.5 25.5v6',
  },
}
export const PIECE_NAME: Record<number, string> = { 1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king' }
const SHADOW = 'rgba(0, 0, 0, 0.35)'

/** 말 하나(type 1..6). 판·잡은 말 줄·승격 고르기가 같은 그림을 쓴다 — 기기 글꼴과 무관하게 같은 모양. */
export function ChessPiece({ type, white, size = '1em', className }: { type: number; white: boolean; size?: string; className?: string }) {
  const s = SHAPES[type]
  const c = white ? PIECE_COLORS.white : PIECE_COLORS.black
  if (!s) return null
  return (
    <svg
      data-piece={PIECE_NAME[type]}
      data-color={white ? 'white' : 'black'}
      viewBox="0 0 45 45"
      width={size}
      height={size}
      aria-hidden="true"
      fill={c.body}
      stroke={c.edge}
      strokeWidth={1.5}
      strokeLinejoin="round"
      className={className}
    >
      {/* 바닥 그림자: 몸통을 살짝 아래로 한 번 더(필터 없이 — 그리기 비용 0에 가깝다) */}
      <g fill={SHADOW} stroke="none" transform="translate(0.6 1.4)">
        {s.body.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      {s.body.map((d, i) => (
        <path key={i} d={d} />
      ))}
      {s.detail && <path d={s.detail} fill="none" strokeWidth={1.3} strokeLinecap="round" />}
      {s.eye && <circle cx={s.eye[0]} cy={s.eye[1]} r={s.eye[2]} fill={c.edge} stroke="none" />}
    </svg>
  )
}

// ── 칸 표시(모양으로 갈린다) ──
const POS = 'pointer-events-none absolute'

/** 마지막 수: 출발·도착 칸 전체를 노랗게 채운다 */
export function LastMoveFill() {
  return <span aria-hidden="true" data-mark="last" className={`${POS} inset-0`} style={{ background: rgba(BOARD_COLORS.lastMove, BOARD_COLORS.lastMoveAlpha) }} />
}

/** 고른 칸: 네 모서리 괄호 + 옅은 밝힘 */
export function SelectCorners() {
  return (
    <svg aria-hidden="true" data-mark="select" viewBox="0 0 100 100" preserveAspectRatio="none" className={`${POS} inset-0 z-[5] h-full w-full`}>
      <rect width="100" height="100" fill="rgba(255, 255, 255, 0.24)" />
      <path
        d="M5 30V5h25M70 5h25v25M95 70v25H70M30 95H5V70"
        fill="none"
        stroke={BOARD_COLORS.select}
        strokeWidth={8}
        strokeLinecap="square"
      />
    </svg>
  )
}

/** 갈 수 있는 빈칸 = 가운데 점, 잡을 수 있는 말 = 말을 두르는 고리 */
export function MoveHint({ capture }: { capture: boolean }) {
  const color = rgba(BOARD_COLORS.hint, capture ? 0.55 : BOARD_COLORS.hintAlpha)
  if (capture) {
    return (
      <svg aria-hidden="true" data-mark="capture" viewBox="0 0 100 100" className={`${POS} inset-0 z-20 h-full w-full`}>
        <circle cx="50" cy="50" r="44" fill="none" stroke={color} strokeWidth="9" />
      </svg>
    )
  }
  return <span aria-hidden="true" data-mark="dest" className={`${POS} left-1/2 top-1/2 z-20 h-[30%] w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full`} style={{ background: color }} />
}

/** 12갈래 톱니 별(체크) — 모양이 다른 표시와 겹치지 않는다 */
const STAR = Array.from({ length: 24 }, (_, i) => {
  const r = i % 2 === 0 ? 49 : 36
  const a = (Math.PI * i) / 12 - Math.PI / 2
  return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`
}).join(' ')

/** 체크(또는 메이트)된 왕 칸: 붉은 톱니 별. pulse면 두 번 맥박친다(움직임 줄이기면 부르는 쪽이 false). */
export function CheckMark({ pulse, mate }: { pulse: boolean; mate: boolean }) {
  return (
    <svg
      aria-hidden="true"
      data-mark={mate ? 'mate' : 'check'}
      viewBox="0 0 100 100"
      className={`${POS} inset-0 z-[6] h-full w-full ${pulse ? 'cfx-check' : ''}`}
      style={pulse ? ({ '--ms': `${CHESS_FEEL.checkPulseMs}ms`, '--d': `${CHESS_FEEL.slideMs}ms` } as CSSProperties) : undefined}
    >
      <defs>
        <radialGradient id="cfx-check-glow">
          <stop offset="0" stopColor={BOARD_COLORS.check} stopOpacity="0.95" />
          <stop offset="1" stopColor={BOARD_COLORS.check} stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <polygon points={STAR} fill="url(#cfx-check-glow)" stroke={BOARD_COLORS.check} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  )
}

/** 메이트를 건 말 칸: 금빛 테두리가 두 번 번진다 */
export function MateGlow() {
  return (
    <span
      aria-hidden="true"
      data-mark="mate-glow"
      className={`${POS} inset-0 z-[7] cfx-glow`}
      style={{ '--d': `${CHESS_FEEL.slideMs}ms`, boxShadow: `inset 0 0 0 3px ${BOARD_COLORS.mateGlow}, inset 0 0 14px ${rgba(BOARD_COLORS.mateGlow, 0.7)}` } as CSSProperties}
    />
  )
}

/** 미끄러짐 시작 위치(칸 단위) → 말 span에 거는 CSS 변수 */
export function slideStyle(dx: number, dy: number): CSSProperties {
  return { '--dx': `${dx * 100}%`, '--dy': `${dy * 100}%`, '--ms': `${CHESS_FEEL.slideMs}ms` } as CSSProperties
}

export const TAKEN_STYLE = { '--ms': `${CHESS_FEEL.takenMs}ms`, '--d': `${CHESS_FEEL.takenDelayMs}ms` } as CSSProperties
export const FALL_STYLE = { '--ms': `${CHESS_FEEL.mateFallMs}ms`, '--d': `${CHESS_FEEL.slideMs + CHESS_FEEL.mateFallDelayMs}ms` } as CSSProperties
export const POP_STYLE = { '--d': `${CHESS_FEEL.slideMs}ms` } as CSSProperties

/** 연출 CSS. 판 묶음 안에 한 번 넣는다. md 이상 판 폭(--chess-fit = 판 윗변 + 여백)도 여기서 정한다. */
export const CHESS_FX_CSS = `
.cfx-piece{transition:transform 120ms ease-out}
.cfx-lift{transform:translateY(-6%) scale(1.1)}
.cfx-slide{z-index:30;will-change:transform;animation:cfx-slide var(--ms) cubic-bezier(.25,.75,.3,1) both}
@keyframes cfx-slide{0%{transform:translate(var(--dx),var(--dy)) scale(1.12)}78%{transform:translate(0px,0px) scale(1.05)}100%{transform:translate(0px,0px) scale(1)}}
.cfx-taken{animation:cfx-taken var(--ms) ease-in var(--d) both}
@keyframes cfx-taken{0%{transform:scale(1) rotate(0deg);opacity:1}100%{transform:scale(.3) rotate(-24deg);opacity:0}}
.cfx-check{transform-origin:50% 50%;animation:cfx-check var(--ms) ease-in-out var(--d) 2}
@keyframes cfx-check{0%,100%{transform:scale(.92);opacity:.8}50%{transform:scale(1.14);opacity:1}}
.cfx-fall{transform-origin:50% 88%;animation:cfx-fall var(--ms) cubic-bezier(.55,.05,.7,1.3) var(--d) both}
@keyframes cfx-fall{0%{transform:rotate(0deg)}62%{transform:rotate(-86deg) translateX(-4%)}80%{transform:rotate(-74deg) translateX(-4%)}100%{transform:rotate(-80deg) translateX(-4%)}}
.cfx-glow{animation:cfx-glow 520ms ease-out var(--d) 2 both}
@keyframes cfx-glow{0%{opacity:0}35%{opacity:1}100%{opacity:.55}}
.cfx-pop{display:inline-block;animation:cfx-pop 280ms cubic-bezier(.3,.7,.4,1.6) var(--d) both}
@keyframes cfx-pop{0%{transform:scale(0);opacity:0}100%{transform:scale(1);opacity:1}}
@media (min-width:48rem){.chess-board-col{width:min(${BOARD_MAX_REM}rem,max(${BOARD_MIN_REM}rem,calc(100svh - var(--chess-fit,0px))))}}
@media (prefers-reduced-motion:reduce){
.cfx-slide,.cfx-taken,.cfx-check,.cfx-fall,.cfx-glow,.cfx-pop{animation:none!important}
.cfx-taken{opacity:0}
.cfx-piece{transition:none}
.cfx-lift{transform:none}
}
`
