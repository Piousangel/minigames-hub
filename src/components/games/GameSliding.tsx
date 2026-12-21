'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { move, newGame, SIZE, type Direction, type SlidingState } from '@/lib/games/sliding/engine'
import {
  SL_COLORS,
  formatBestStat,
  nextGoalLine,
  resultTitle,
  slideDirectionTowardEmpty,
} from '@/lib/games/sliding/garden'
import { recordResult } from '@/lib/gameStats'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, useEndReveal } from './endReveal'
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
  const [confirmReset, setConfirmReset] = useState(false)
  const [peekPicture, setPeekPicture] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced: reducedMotion, reducedRef } = useReducedMotion()
  // 카드 827: 첫 이동 프레임이 AudioContext 생성으로 75~100ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const boardInnerRef = useRef<HTMLDivElement | null>(null)
  const overlaysRef = useRef<HTMLDivElement | null>(null)
  const reopenRef = useRef<HTMLDivElement | null>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)
  const stateRef = useRef<SlidingState | null>(null)
  const bestRef = useRef(0)
  const solvedSeenRef = useRef(false)
  const confirmResetRef = useRef(false)
  const peekPictureRef = useRef(false)
  const revealShownRef = useRef(false)
  const chainRef = useRef(0)
  const feelSeqRef = useRef(0)
  const blockedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  confirmResetRef.current = confirmReset
  peekPictureRef.current = peekPicture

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
    confirmResetRef.current = false
    setConfirmReset(false)
    peekPictureRef.current = false
    setPeekPicture(false)
    setSolvedPrevBest(bestRef.current)
    setLastFeel(null)
    setRowBloom(null)
    setBlockedFx(null)
    commitState(newGame(Math.random))
    setGen((g) => g + 1)
  }, [clearFxTimers, commitState])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved || s.moves === 0) {
      restart()
      return
    }
    setConfirmReset((prev) => !prev)
  }, [restart])

  const viewPicture = useCallback(() => {
    focusNextRef.current = 'reopen'
    setPeekPicture(true)
  }, [])

  const showResultAgain = useCallback(() => {
    focusNextRef.current = 'overlay'
    setPeekPicture(false)
  }, [])

  useEffect(() => {
    const want = focusNextRef.current
    focusNextRef.current = null
    if (want === 'reopen') reopenRef.current?.querySelector('button')?.focus()
    else if (want === 'overlay') {
      overlaysRef.current?.querySelector<HTMLElement>('[data-overlay-panel] button')?.focus()
    }
  }, [peekPicture])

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

  const hasState = state !== null

  // Measure the tile layer so tiles can be positioned with px transforms.
  useLayoutEffect(() => {
    const el = boardInnerRef.current
    if (!el) return
    const measure = () => setCell(Math.max(0, (el.clientWidth - GAP * (SIZE - 1)) / SIZE))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasState])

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
      if (confirmResetRef.current) {
        confirmResetRef.current = false
        setConfirmReset(false)
      }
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
        recordResult('sliding-puzzle', { won: true })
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
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target instanceof Element && e.target.closest('button, a')) return
        return
      }
      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          e.preventDefault()
          setConfirmReset(false)
        } else if (stateRef.current?.solved && revealShownRef.current && !peekPictureRef.current) {
          e.preventDefault()
          viewPicture()
        }
        return
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        requestNewGame()
        return
      }
      const dir = KEY_DIRS[e.key]
      if (dir) {
        e.preventDefault()
        warm()
        doMove(dir)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doMove, requestNewGame, viewPicture, warm])

  // 카드 827: 다 맞춘 판(마지막 타일 도착 → 완성 그림 합체·물결)을 먼저 보이고 결과 창은 그 뒤(prefers-reduced-motion이면 0ms).
  const reveal = useEndReveal(state?.solved ? `solved:${gen}` : null, reducedMotion ? 0 : RESULT_DELAY_MS)
  revealShownRef.current = reveal.shown

  const hint = state?.solved ? (
    !reveal.shown ? (
      <span data-testid="sliding-hint-text" className="inline-block text-balance">
        Picture complete! Admiring your cottage…
      </span>
    ) : peekPicture ? (
      <span data-testid="sliding-hint-text" className="inline-block text-balance">
        Admiring your picture — tap Show result or Play again.
      </span>
    ) : (
      <span data-testid="sliding-hint-text" className="inline-block text-balance">
        Puzzle complete — tap Play again or View picture.
      </span>
    )
  ) : (
    <span data-testid="sliding-hint-text" className="inline-block text-balance">
      Tap a tile next to the gap
      <span className="hidden sm:inline"> or use arrows</span> to order 1–15.
    </span>
  )

  if (!state) {
    return (
      <GameShell
        stats={[
          { label: 'Moves', value: 0, testId: 'moves' },
          { label: 'Best', value: formatBestStat(best), testId: 'best' },
        ]}
        onNewGame={requestNewGame}
        newGameDisabled
        newGameVariant="ghost"
        compactHeader
        readableLabels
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
  const inProgress = state.moves > 0 && !state.solved
  const goalNote = resultGoalNote(state.moves, solvedPrevBest)
  const nextGoal = nextGoalLine(state.moves, solvedPrevBest)
  const overlayTitle = resultTitle(state.moves, solvedPrevBest)
  const solvedCell = cell > 0 ? (cell * SIZE + GAP * (SIZE - 1)) / SIZE : 0
  const tileSize = state.solved ? solvedCell : cell
  const tileStep = state.solved ? solvedCell : cell + GAP

  return (
    <div style={NEON_ON_PAPER as CSSProperties}>
      <GameShell
        stats={[
          { label: 'Moves', value: state.moves, testId: 'moves' },
          { label: 'Best', value: formatBestStat(best), testId: 'best' },
        ]}
        onNewGame={requestNewGame}
        newGameVariant="ghost"
        compactHeader
        readableLabels
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {confirmReset && inProgress && (
          <div
            role="alert"
            data-testid="sl-reset-confirm"
            className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-sm shadow-garden-button"
            style={{
              backgroundColor: SL_COLORS.confirmBg,
              borderColor: SL_COLORS.boardBorder,
              color: SL_COLORS.ink,
            }}
          >
            <span className="font-bold">Reset puzzle?</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={restart}
                className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold"
                style={{ backgroundColor: SL_COLORS.dangerBg, color: SL_COLORS.dangerInk }}
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold"
                style={{
                  borderColor: SL_COLORS.boardBorder,
                  color: SL_COLORS.ink,
                  backgroundColor: SL_COLORS.keepBg,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div
          className={`${reduced ? '' : 'sl-board-fade'} relative aspect-square w-full rounded-xl p-2`}
          style={{
            background: TRAY,
            boxShadow: `inset 0 0 0 2px ${TRAY_EDGE}, 0 3px 0 ${TRAY_EDGE}`,
          }}
          data-testid="sliding-board"
          data-end={state.solved ? '' : undefined}
          data-solved-art={state.solved ? 'true' : undefined}
          onPointerDownCapture={() => warm()}
        >
          {/* Background grid — 흙 빈칸 자리 (완성 시 합체 그림 뒤로 부드럽게 가라앉음) */}
          <div
            className={`grid h-full w-full grid-cols-4 gap-2 ${
              reduced ? '' : 'transition-opacity duration-300'
            } ${state.solved ? 'opacity-0' : 'opacity-100'}`}
          >
            {Array.from({ length: SIZE * SIZE }, (_, i) => (
              <SoilSlot key={i} pulsed={!reduced && blockedFx !== null && i === empty} />
            ))}
          </div>

          {/* Tile layer — 나무 조각 1~15 (완성 시 16조각이 틈 없이 이어져 한 장의 오두막 정원 그림이 된다) */}
          <div ref={boardInnerRef} className="absolute inset-2 overflow-hidden rounded-[9px]">
            {VALUES.map((value) => {
              const index = state.tiles.indexOf(value)
              const row = Math.floor(index / SIZE)
              const col = index % SIZE
              const correct = index === value - 1
              const slideDir = state.solved ? null : slideDirectionTowardEmpty(index, empty)
              const clickable = slideDir !== null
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
                  data-movable={clickable ? 'true' : undefined}
                  data-fx={isBlocked ? 'nudge' : isPop ? 'pop' : isMoved ? 'settle' : undefined}
                  onClick={() => doMove(value)}
                  className={`${reduced ? '' : state.solved ? 'sl-tile-unite' : 'tile-slide'} group absolute left-0 top-0 ${
                    state.solved ? 'rounded-none' : 'rounded-[9px]'
                  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text ${
                    clickable
                      ? 'cursor-pointer hover:brightness-[1.04] active:brightness-95'
                      : 'cursor-default active:brightness-[0.97]'
                  }`}
                  style={{
                    width: tileSize,
                    height: tileSize,
                    transform: `translate(${col * tileStep}px, ${row * tileStep}px)`,
                    visibility: cell > 0 ? 'visible' : 'hidden',
                  }}
                >
                  <div
                    key={`${gen}`}
                    className={`h-full w-full ${reduced ? '' : 'anim-spawn'}`}
                    style={!reduced ? { animationDelay: `${(value - 1) * 18}ms` } : undefined}
                  >
                    <div
                      className={`h-full w-full ${
                        clickable && !reduced ? 'transition-transform duration-100 group-active:scale-[0.96]' : ''
                      }`}
                      style={tileAnim}
                    >
                      <TileArt
                        value={value}
                        inPlace={correct || state.solved}
                        movable={clickable}
                        slideDir={slideDir}
                        solvedArt={state.solved}
                        reduced={reduced}
                      />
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
                  width: solvedCell,
                  height: solvedCell,
                  transform: `translate(${(SIZE - 1) * solvedCell}px, ${(SIZE - 1) * solvedCell}px)`,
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
                  <TileArt value={16} inPlace showNumber={false} solvedArt reduced={reduced} />
                </div>
              </div>
            )}

            {/* 한 줄 완성 시 피는 꽃 */}
            {!reduced &&
              rowBloom &&
              rowBloom.rows.map((r) => <RowFlowers key={`${rowBloom.seq}-${r}`} row={r} animate />)}
          </div>

          {/* 카드 827: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. View picture 시 hidden으로 마운트 유지(next_show 중복 방지). */}
          <div ref={overlaysRef} hidden={peekPicture} {...armGuard(reveal.armed)}>
            <GameOverlay
              show={state.solved && reveal.shown}
              variant="win"
              title={overlayTitle}
              testId="you-win"
              tone="cozy"
              peek="8px"
              compact
              quietNext
            >
              <div className="flex flex-col items-center gap-0.5 leading-snug">
                <p className="text-sm font-medium" style={{ color: SL_COLORS.ink }}>
                  Finished in <span className="font-bold" style={{ color: SL_COLORS.inkDeep }}>{state.moves}</span> moves
                </p>
                <p
                  data-testid="sliding-goal-note"
                  data-goal-kind={goalNote.kind}
                  className={
                    goalNote.kind === 'new-best'
                      ? 'my-0.5 inline-flex items-center rounded-full border px-2.5 py-0.5 text-sm font-bold leading-tight'
                      : 'text-sm font-semibold'
                  }
                  style={
                    goalNote.kind === 'new-best'
                      ? {
                          backgroundColor: SL_COLORS.newBestBg,
                          borderColor: SL_COLORS.newBestBorder,
                          color: SL_COLORS.newBestInk,
                        }
                      : { color: SL_COLORS.ink }
                  }
                >
                  {goalNote.text}
                </p>
                <p
                  data-testid="sliding-next-goal"
                  className="text-[13px] font-semibold"
                  style={{ color: SL_COLORS.inkSoft }}
                >
                  {nextGoal}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <GameButton onClick={restart} className="min-h-11 px-4 py-2">
                  Play again
                </GameButton>
                <GameButton
                  variant="ghost"
                  onClick={viewPicture}
                  data-testid="sliding-view-picture"
                  className="min-h-11 border-2 px-3.5 py-2"
                  style={{
                    borderColor: SL_COLORS.boardBorder,
                    backgroundColor: SL_COLORS.keepBg,
                    color: SL_COLORS.ink,
                  }}
                >
                  View picture
                </GameButton>
              </div>
            </GameOverlay>
          </div>
          <style>{`
            @keyframes sl-board-fade {
              from { opacity: 0 }
              to { opacity: 1 }
            }
            .sl-board-fade {
              animation: sl-board-fade 220ms ease-out both;
            }
            .sl-tile-unite {
              transition:
                transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
                width 320ms cubic-bezier(0.22, 1, 0.36, 1),
                height 320ms cubic-bezier(0.22, 1, 0.36, 1);
            }
            [data-testid="sliding-board"] [data-testid="overlay-goal-hint"] {
              color: ${SL_COLORS.overlayGoalInk};
            }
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
              .sl-board-fade, .sl-soil-pulse { animation: none; }
              .sl-tile-unite { transition: none; }
            }
          `}</style>
        </div>

        {state.solved && reveal.shown && peekPicture && (
          <div
            ref={reopenRef}
            data-testid="sliding-picture-actions"
            className="mt-2.5 flex flex-wrap items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 shadow-garden-button"
            style={{
              backgroundColor: SL_COLORS.confirmBg,
              borderColor: SL_COLORS.boardBorder,
            }}
          >
            <GameButton
              onClick={showResultAgain}
              className="min-h-11 px-4 py-2"
              data-testid="sliding-show-result"
            >
              Show result
            </GameButton>
            <GameButton
              variant="ghost"
              onClick={restart}
              className="min-h-11 border-2 px-4 py-2"
              data-testid="sliding-picture-play-again"
              style={{
                borderColor: SL_COLORS.boardBorder,
                backgroundColor: SL_COLORS.keepBg,
                color: SL_COLORS.ink,
              }}
            >
              Play again
            </GameButton>
          </div>
        )}
      </GameShell>
    </div>
  )
}
