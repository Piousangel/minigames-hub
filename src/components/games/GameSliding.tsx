'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { move, newGame, SIZE, type Direction, type SlidingState } from '@/lib/games/sliding/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import {
  FEEL_MS,
  RESULT_DELAY_MS,
  TILE_SLIDE_MS,
  WAVE_MS,
  WOOD_PITCH,
  nudgeOffset,
  resultGoalNote,
  slideFeel,
  waveDelay,
  type BlockedTapFeel,
  type SlideFeel,
} from './slidingFeel'
import {
  NEON_ON_PAPER,
  RowFlowers,
  SOIL_PULSE,
  TRAY,
  TRAY_EDGE,
  TileArt,
  SoilSlot,
} from './slidingArt'

const GAP = 8 // px — matches the board's gap-2 background grid
const VALUES = Array.from({ length: SIZE * SIZE - 1 }, (_, i) => i + 1) // 1..15

const KEY_DIRS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

export function GameSliding({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 보드는 클라이언트에서만 생성
  const [state, setState] = useState<SlidingState | null>(null)
  const [best, setBest] = useState(0)
  const [solvedPrevBest, setSolvedPrevBest] = useState(0)
  const [cell, setCell] = useState(0)
  const [gen, setGen] = useState(0) // bumps on New Game to replay the entrance
  // 카드 827 2차: 마지막 미끄러짐·제자리 튐·줄 완성 꽃·안 붙은 타일 끄덕임 연출 상태(엔진과 분리)
  const [lastFeel, setLastFeel] = useState<SlideFeel | null>(null)
  const [rowBloom, setRowBloom] = useState<{ seq: number; rows: number[] } | null>(null)
  const [blockedFx, setBlockedFx] = useState<BlockedTapFeel | null>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced: reducedMotion, reducedRef } = useReducedMotion()
  // 카드 827: 첫 이동 프레임이 AudioContext 생성으로 75~100ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const boardInnerRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<SlidingState | null>(null)
  const bestRef = useRef(0)
  const solvedSeenRef = useRef(false)
  const chainRef = useRef(0)
  const feelSeqRef = useRef(0)
  const blockedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    bestRef.current = best
  }, [best])

  const clearFxTimers = useCallback(() => {
    if (blockedTimerRef.current !== null) {
      clearTimeout(blockedTimerRef.current)
      blockedTimerRef.current = null
    }
    if (rowTimerRef.current !== null) {
      clearTimeout(rowTimerRef.current)
      rowTimerRef.current = null
    }
  }, [])

  useEffect(() => clearFxTimers, [clearFxTimers])

  const commitState = useCallback((s: SlidingState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const restart = useCallback(() => {
    clearFxTimers()
    solvedSeenRef.current = false
    chainRef.current = 0
    setSolvedPrevBest(bestRef.current)
    setLastFeel(null)
    setRowBloom(null)
    setBlockedFx(null)
    commitState(newGame(Math.random))
    setGen((g) => g + 1)
  }, [clearFxTimers, commitState])

  useEffect(() => {
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) && stored > 0 ? stored : 0)
  }, [restart, storageKey])

  // Persist Best = fewest moves to solve.
  useEffect(() => {
    if (!state?.solved) return
    if (best === 0 || state.moves < best) {
      setBest(state.moves)
      localStorage.setItem(storageKey, String(state.moves))
    }
  }, [state, best, storageKey])

  // Measure the tile layer so tiles can be positioned with px transforms.
  useLayoutEffect(() => {
    const el = boardInnerRef.current
    if (!el) return
    const measure = () => setCell(Math.max(0, (el.clientWidth - GAP * (SIZE - 1)) / SIZE))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [state !== null])

  const doMove = useCallback(
    (arg: number | Direction) => {
      const s = stateRef.current
      if (!s || s.solved) return
      const next = move(s, arg)
      if (next === s) {
        // 카드 827 2차: 빈칸에 안 붙은 타일을 누르면 빈칸 쪽으로 3px 끄덕이고 빈칸 흙 자리가 한 번 반짝인다(이동 수 그대로)
        if (typeof arg === 'number') {
          const idx = s.tiles.indexOf(arg)
          const emptyIdx = s.tiles.indexOf(0)
          if (idx >= 0 && emptyIdx >= 0) {
            play('bump')
            if (!reducedRef.current) {
              feelSeqRef.current += 1
              const seq = feelSeqRef.current
              const { dx, dy } = nudgeOffset(idx, emptyIdx)
              setBlockedFx({ seq, value: arg, dx, dy })
              if (blockedTimerRef.current !== null) clearTimeout(blockedTimerRef.current)
              blockedTimerRef.current = setTimeout(() => {
                setBlockedFx((cur) => (cur?.seq === seq ? null : cur))
                blockedTimerRef.current = null
              }, FEEL_MS.nudge)
            }
          }
        }
        return
      }
      feelSeqRef.current += 1
      const seq = feelSeqRef.current
      const feel = slideFeel(s, next, chainRef.current, seq)
      chainRef.current = feel?.chain ?? 0
      setBlockedFx(null)
      if (next.solved) {
        setSolvedPrevBest(bestRef.current)
      }
      if (!reducedRef.current && feel) {
        setLastFeel(feel)
        if (feel.newRows.length > 0) {
          setRowBloom({ seq, rows: feel.newRows })
          if (rowTimerRef.current !== null) clearTimeout(rowTimerRef.current)
          rowTimerRef.current = setTimeout(() => {
            setRowBloom((cur) => (cur?.seq === seq ? null : cur))
            rowTimerRef.current = null
          }, FEEL_MS.rowBloom + 200)
        }
      } else {
        setLastFeel(null)
      }
      if (next.solved && !solvedSeenRef.current) {
        solvedSeenRef.current = true
        play('tick', { pitch: WOOD_PITCH })
        play('win')
      } else if (feel?.landedInPlace) {
        play('match', { pitch: feel.matchPitch })
      } else {
        play('tick', { pitch: WOOD_PITCH })
      }
      commitState(next)
    },
    [commitState, play, reducedRef],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      const dir = KEY_DIRS[e.key]
      if (dir) {
        e.preventDefault()
        warm()
        doMove(dir)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doMove, warm])

  // 카드 827: 다 맞춘 판(마지막 타일 도착 → 1~15 물결)을 먼저 보이고 결과 창은 그 뒤. New Game이면 예약을 버린다(판 번호 gen).
  const reveal = useEndReveal(state?.solved ? `solved:${gen}` : null, resultDelay(RESULT_DELAY_MS, reducedMotion))

  const hint = 'Click a tile next to the gap — or use arrow keys — to slide it. Order 1–15 to win.'

  if (!state) {
    return (
      <GameShell
        stats={[
          { label: 'Moves', value: 0, testId: 'moves' },
          { label: 'Best', value: best },
        ]}
        onNewGame={restart}
        newGameDisabled
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="aspect-square w-full rounded-xl bg-surface" data-testid="sliding-loading" />
      </GameShell>
    )
  }

  const empty = state.tiles.indexOf(0)
  const reduced = reducedMotion
  const goalNote = resultGoalNote(state.moves, solvedPrevBest)

  return (
    <div style={NEON_ON_PAPER as CSSProperties}>
      <GameShell
        stats={[
          { label: 'Moves', value: state.moves, testId: 'moves' },
          { label: 'Best', value: best },
        ]}
        onNewGame={restart}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div
          className="anim-board-in relative aspect-square w-full rounded-xl p-2"
          style={{
            background: TRAY,
            boxShadow: `inset 0 0 0 2px ${TRAY_EDGE}, 0 3px 0 ${TRAY_EDGE}`,
          }}
          data-testid="sliding-board"
          data-end={state.solved ? '' : undefined}
          onPointerDownCapture={() => warm()}
        >
          {/* Background grid — 흙 빈칸 자리 */}
          <div className="grid h-full w-full grid-cols-4 gap-2">
            {Array.from({ length: SIZE * SIZE }, (_, i) => (
              <SoilSlot key={i} pulsed={!reduced && blockedFx !== null && i === empty} />
            ))}
          </div>

          {/* Tile layer — 나무 조각 1~15 (완성 시 빈칸에 16번째 모서리 조각 채워짐) */}
          <div ref={boardInnerRef} className="absolute inset-2">
            {VALUES.map((value) => {
              const index = state.tiles.indexOf(value)
              const row = Math.floor(index / SIZE)
              const col = index % SIZE
              const correct = index === value - 1
              // adjacency: same row & |col diff| 1, or same col & |row diff| 1
              const adjacent =
                (row === Math.floor(empty / SIZE) && Math.abs(col - (empty % SIZE)) === 1) ||
                (col === empty % SIZE && Math.abs(row - Math.floor(empty / SIZE)) === 1)
              const clickable = !state.solved && adjacent
              const isBlocked = !reduced && blockedFx?.value === value
              const isMoved = !reduced && lastFeel?.movedValue === value
              const isPop = isMoved && lastFeel?.landedInPlace
              // 같은 동작이 연달아 와도 다시 돌도록 a·b 이름을 번갈아 건다(DOM key는 고정)
              const parity = (isBlocked ? blockedFx!.seq : lastFeel?.seq ?? 0) % 2 ? 'a' : 'b'
              let tileAnim: CSSProperties | undefined
              if (!reduced) {
                if (state.solved) {
                  tileAnim = { animation: `sl-wave ${WAVE_MS}ms ease-out ${waveDelay(value)}ms both` }
                } else if (isBlocked) {
                  tileAnim = {
                    '--sl-dx': `${blockedFx!.dx}px`,
                    '--sl-dy': `${blockedFx!.dy}px`,
                    animation: `sl-nudge-${parity} ${FEEL_MS.nudge}ms ease-out both`,
                  } as CSSProperties
                } else if (isPop) {
                  tileAnim = { animation: `sl-pop-${parity} ${FEEL_MS.pop}ms cubic-bezier(.25,1.4,.4,1) both` }
                } else if (isMoved) {
                  tileAnim = { animation: `sl-settle-${parity} ${FEEL_MS.settle}ms ease-out both` }
                }
              }
              return (
                <button
                  key={value}
                  type="button"
                  aria-label={`Tile ${value}${correct ? ', in place' : ''}`}
                  aria-disabled={!clickable}
                  data-tile={value}
                  data-in-place={correct ? '' : undefined}
                  data-fx={isBlocked ? 'nudge' : isPop ? 'pop' : isMoved ? 'settle' : undefined}
                  onClick={() => doMove(value)}
                  className={`${reduced ? '' : 'tile-slide'} absolute left-0 top-0 rounded-[9px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                  style={{
                    width: cell,
                    height: cell,
                    transform: `translate(${col * (cell + GAP)}px, ${row * (cell + GAP)}px)`,
                    visibility: cell > 0 ? 'visible' : 'hidden',
                  }}
                >
                  <div
                    key={`${gen}`}
                    className={`h-full w-full ${reduced ? '' : 'anim-spawn'}`}
                    style={!reduced ? { animationDelay: `${(value - 1) * 18}ms` } : undefined}
                  >
                    <div
                      className={`h-full w-full ${clickable ? 'transition-transform hover:brightness-[1.03]' : ''}`}
                      style={tileAnim}
                    >
                      <TileArt value={value} inPlace={correct || state.solved} />
                    </div>
                  </div>
                </button>
              )
            })}

            {/* 완성 시 빈칸(15번 자리)에 들어오는 16번째 정원 모서리 조각(버튼 아님 — smoke 타일 15개 단언 유지) */}
            {state.solved && (
              <div
                aria-hidden="true"
                data-testid="sliding-corner-16"
                className="pointer-events-none absolute left-0 top-0"
                style={{
                  width: cell,
                  height: cell,
                  transform: `translate(${(SIZE - 1) * (cell + GAP)}px, ${(SIZE - 1) * (cell + GAP)}px)`,
                  visibility: cell > 0 ? 'visible' : 'hidden',
                }}
              >
                <div
                  className="h-full w-full"
                  style={{
                    animation: reduced
                      ? undefined
                      : `sl-corner-in ${FEEL_MS.corner16}ms cubic-bezier(.2,1.25,.4,1) ${TILE_SLIDE_MS}ms both`,
                  }}
                >
                  <TileArt value={16} inPlace showNumber={false} />
                </div>
              </div>
            )}

            {/* 한 줄 완성 시 피는 꽃 */}
            {!reduced &&
              rowBloom &&
              rowBloom.rows.map((r) => <RowFlowers key={`${rowBloom.seq}-${r}`} row={r} animate />)}
          </div>

          {/* 카드 827: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. cozy peek로 완성 그림 위쪽이 비친다. */}
          <div {...armGuard(reveal.armed)}>
            <GameOverlay
              show={state.solved && reveal.shown}
              variant="win"
              title="Solved!"
              testId="you-win"
              tone="cozy"
              peek="8px"
              compact
            >
              <p className="text-sm text-fg-muted">
                Finished in <span className="font-bold text-fg">{state.moves}</span> moves
              </p>
              <p
                data-testid="sliding-goal-note"
                className={`text-sm font-semibold ${goalNote.kind === 'new-best' ? 'text-garden-leaf-text' : 'text-fg-muted'}`}
              >
                {goalNote.text}
              </p>
              <GameButton onClick={restart} className="px-4 py-2">
                New Game
              </GameButton>
            </GameOverlay>
          </div>
          <style>{`
            @keyframes sl-wave {
              0%, 100% { filter: brightness(1); transform: scale(1) }
              45% { filter: brightness(1.16); transform: scale(1.04) }
            }
            @keyframes sl-settle-a {
              0% { transform: translateY(0) }
              45% { transform: translateY(1px) scale(0.99) }
              100% { transform: none }
            }
            @keyframes sl-settle-b {
              0% { transform: translateY(0) }
              45% { transform: translateY(1px) scale(0.99) }
              100% { transform: none }
            }
            @keyframes sl-pop-a {
              0% { transform: scale(1) }
              40% { transform: scale(1.06) }
              100% { transform: scale(1) }
            }
            @keyframes sl-pop-b {
              0% { transform: scale(1) }
              40% { transform: scale(1.06) }
              100% { transform: scale(1) }
            }
            @keyframes sl-nudge-a {
              0%, 100% { transform: translate(0, 0) }
              40% { transform: translate(var(--sl-dx, 0px), var(--sl-dy, 0px)) }
            }
            @keyframes sl-nudge-b {
              0%, 100% { transform: translate(0, 0) }
              40% { transform: translate(var(--sl-dx, 0px), var(--sl-dy, 0px)) }
            }
            @keyframes sl-row-bloom {
              0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2) rotate(-18deg) }
              35% { opacity: 1; transform: translate(-50%, -50%) scale(1.15) rotate(8deg) }
              75% { opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(0deg) }
              100% { opacity: 0; transform: translate(-50%, -50%) scale(0.7) translateY(-6px) }
            }
            @keyframes sl-corner-in {
              0% { opacity: 0; transform: scale(0.75) }
              100% { opacity: 1; transform: scale(1) }
            }
            .sl-soil-pulse {
              animation: sl-soil-pulse ${FEEL_MS.nudge}ms ease-out both;
            }
            @keyframes sl-soil-pulse {
              0%, 100% { box-shadow: inset 0 2px 5px #3a2410, inset 0 0 0 0 transparent }
              45% { box-shadow: inset 0 2px 5px #3a2410, inset 0 0 0 3px ${SOIL_PULSE} }
            }
            @media (prefers-reduced-motion: reduce) {
              .sl-soil-pulse { animation: none; }
            }
          `}</style>
        </div>
      </GameShell>
    </div>
  )
}
