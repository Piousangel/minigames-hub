'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  chord,
  flagCount,
  MS_MINES,
  MS_SIZE,
  newMinesweeper,
  reveal,
  safeLeft,
  toggleFlag,
  type MsState,
} from '@/lib/games/minesweeper/engine'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { MS_BOARD_COLORS, MS_NUMBER_COLORS, MS_TILE_SHADOWS, nextGoal } from '@/lib/games/minesweeper/garden'
import { BurrArt, BurstArt, FlagArt, TrowelArt, WrongFlagArt } from './MinesweeperGardenArt'

/**
 * 크림 종이 판(#544) 숫자 1~8의 비색상(굵기·모양/장식) 구분 단서.
 * 색상은 MS_NUMBER_COLORS(garden.ts)에서 단일 출처로 읽고, 흑백/색약 환경에서도 위험도 단계가 바로 읽히도록
 * 굵기(bold → extrabold → black)와 내부 장식(밑줄 바 · 사각/원/점선/이중 테두리)을 조합한다.
 */
const NUMBER_WEIGHTS: Record<number, string> = {
  1: 'font-bold',
  2: 'font-extrabold',
  3: 'font-black',
  4: 'font-black',
  5: 'font-black',
  6: 'font-black',
  7: 'font-black',
  8: 'font-black',
}

type NumberCue = { id: string; className: string }
const NUMBER_CUES: Partial<Record<number, NumberCue>> = {
  2: { id: 'bar', className: 'bottom-[3px] h-[2.5px] w-3.5 rounded-full bg-current opacity-85' },
  3: { id: 'square', className: 'inset-[3px] rounded-[4px] border-[1.5px] border-current opacity-55' },
  4: { id: 'circle', className: 'inset-[3px] rounded-full border-[1.5px] border-current opacity-60' },
  5: { id: 'dashed-square', className: 'inset-[3px] rounded-[4px] border-[1.5px] border-dashed border-current opacity-65' },
  6: { id: 'dashed-circle', className: 'inset-[3px] rounded-full border-[1.5px] border-dashed border-current opacity-65' },
  7: { id: 'double-square', className: 'inset-[2px] rounded-[4px] border-[3px] border-double border-current opacity-70' },
  8: { id: 'bold-circle', className: 'inset-[3px] rounded-full border-2 border-current opacity-80' },
}

// Flood-fill ripple: cells further from the click reveal slightly later.
const RIPPLE_STEP = 16 // ms per Manhattan step
const RIPPLE_CAP = 200 // ms

// 터치 길게 누르기 → 깃발. iOS Safari는 contextmenu를 쏘지 않아 직접 잰다. 손가락이 이만큼 움직이면(스크롤) 취소.
const LONG_PRESS_MS = 350
const LONG_PRESS_SLOP = 10 // px
// 진행 중 판에서 New Game을 한 번 누르면 'Restart?'로 바뀌고, 이 시간 안에 한 번 더 눌러야 판을 버린다(실수 방지).
const RESTART_CONFIRM_MS = 3000
// 패배 직후 결과 창을 늦게 띄운다 — 덮개(흐림)가 밟은 칸(터진 밤송이)·틀린 깃발(X)을 가리기 전에 판을 보여 준다.
const LOSE_OVERLAY_DELAY_MS = 900

// 개인 베스트(클리어 시간, 낮을수록 좋음) 전용 키. 리더보드엔 넣지 않는다 —
// 리더보드는 "높을수록 좋은 정수" 규약이라 시간(낮을수록 좋음)과 맞지 않는다.
const MS_BEST_KEY = 'best:minesweeper:time'

const TOTAL_SAFE = MS_SIZE * MS_SIZE - MS_MINES

function fmtTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function vibrate(ms: number) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms)
  } catch {
    // 권한 정책·미지원 — 무시
  }
}

export function GameMinesweeper() {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<MsState | null>(null)
  const [flagMode, setFlagMode] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [best, setBest] = useState<number | null>(null)
  // 승리 직전의 최고 기록 — 결과 화면의 'New best!' / '+Ns' 비교용
  const [prevBest, setPrevBest] = useState<number | null>(null)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const confirmTimerRef = useRef<number | null>(null)
  // 결과 창 표시(승리는 즉시, 패배는 LOSE_OVERLAY_DELAY_MS 뒤)
  const [showOverlay, setShowOverlay] = useState(false)
  const overlayTimerRef = useRef<number | null>(null)
  const elapsedRef = useRef(0)
  const bestRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const runningRef = useRef(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()
  const mutedRef = useRef(muted)
  useEffect(() => {
    mutedRef.current = muted
  }, [muted])
  useEffect(() => {
    bestRef.current = best
  }, [best])
  // 진동은 음소거를 따른다(소리 끈 사람에게 떨림도 끔).
  const buzz = useCallback((ms: number) => {
    if (!mutedRef.current) vibrate(ms)
  }, [])

  // Latest state read synchronously in handlers (avoids stale closures / double
  // side-effects from running sound inside a setState updater).
  const stateRef = useRef<MsState | null>(null)
  // Origin of the last reveal — drives the flood-fill ripple delay.
  const originRef = useRef<{ x: number; y: number } | null>(null)

  const commit = useCallback((s: MsState | null) => {
    stateRef.current = s
    setState(s)
  }, [])

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    runningRef.current = false
  }, [])

  const startTimer = useCallback(() => {
    if (runningRef.current) return
    runningRef.current = true
    timerRef.current = window.setInterval(() => {
      elapsedRef.current += 1
      setElapsed(elapsedRef.current)
    }, 1000)
  }, [])

  const clearConfirm = useCallback(() => {
    if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
    confirmTimerRef.current = null
    setConfirmRestart(false)
  }, [])

  const clearOverlayTimer = useCallback(() => {
    if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current)
    overlayTimerRef.current = null
  }, [])

  const restart = useCallback(() => {
    clearConfirm()
    clearOverlayTimer()
    setShowOverlay(false)
    originRef.current = null
    stopTimer()
    elapsedRef.current = 0
    setElapsed(0)
    commit(newMinesweeper())
    setFlagMode(false)
  }, [clearConfirm, clearOverlayTimer, commit, stopTimer])

  // 헤더 New Game: 진행 중(첫 칸을 연 뒤, 끝나기 전)이면 두 번 눌러야 판을 버린다. 시작 전·종료 후는 바로.
  const onNewGame = useCallback(() => {
    const s = stateRef.current
    const inProgress = !!s && s.minesPlaced && !s.over
    if (!inProgress || confirmTimerRef.current !== null) {
      restart()
      return
    }
    setConfirmRestart(true)
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null
      setConfirmRestart(false)
    }, RESTART_CONFIRM_MS)
  }, [restart])

  useEffect(() => {
    restart()
    const raw = Number(localStorage.getItem(MS_BEST_KEY))
    setBest(Number.isFinite(raw) && raw > 0 ? raw : null)
    return () => {
      stopTimer()
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
      if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleCell = useCallback(
    (x: number, y: number, flag: boolean) => {
      const s = stateRef.current
      if (!s || s.over) return
      if (flag && !s.grid[y][x].revealed) {
        const next = toggleFlag(s, x, y)
        if (next === s) return
        play('flag')
        commit(next)
        return
      }
      // 열린 숫자 칸을 누르면 코드(주변 깃발이 숫자만큼이면 나머지 닫힌 이웃을 한 번에 연다). 깃발 모드에서도 같다.
      const next = s.grid[y][x].revealed ? chord(s, x, y) : reveal(s, x, y, Math.random)
      if (next === s) return
      clearConfirm()
      const wasFirstReveal = originRef.current === null
      originRef.current = { x, y }
      if (next.over) {
        stopTimer()
        if (next.won) {
          const t = elapsedRef.current
          setPrevBest(bestRef.current)
          setBest((prev) => {
            if (prev === null || t < prev) {
              try {
                localStorage.setItem(MS_BEST_KEY, String(t))
              } catch {
                /* ignore */
              }
              return t
            }
            return prev
          })
          play('win')
          setShowOverlay(true)
        } else {
          play('lose')
          buzz(40)
          clearOverlayTimer()
          overlayTimerRef.current = window.setTimeout(() => {
            overlayTimerRef.current = null
            setShowOverlay(true)
          }, LOSE_OVERLAY_DELAY_MS)
        }
        // 개인 기록: 완료 판수/승수 누적 → 게임 페이지 스탯 패널이 읽는다.
        recordResult('minesweeper', { won: next.won })
      } else {
        if (wasFirstReveal) startTimer() // 첫 오픈에서 시계 시작
        play('move')
      }
      commit(next)
    },
    [buzz, clearConfirm, clearOverlayTimer, commit, play, startTimer, stopTimer],
  )

  // 길게 누르기(터치·펜) → 깃발. 깃발이 꽂히면 뒤따르는 click(공개)은 버린다.
  const pressRef = useRef<{ px: number; py: number; timer: number } | null>(null)
  const suppressClickRef = useRef(false)
  const lastPointerRef = useRef<string>('mouse')
  const cancelPress = useCallback(() => {
    if (pressRef.current) window.clearTimeout(pressRef.current.timer)
    pressRef.current = null
  }, [])
  useEffect(() => cancelPress, [cancelPress])

  const onCellPointerDown = (e: React.PointerEvent, x: number, y: number) => {
    lastPointerRef.current = e.pointerType
    suppressClickRef.current = false
    cancelPress()
    if (e.pointerType === 'mouse') return
    const timer = window.setTimeout(() => {
      pressRef.current = null
      const s = stateRef.current
      if (!s || s.over || s.grid[y][x].revealed) return
      suppressClickRef.current = true
      buzz(12)
      handleCell(x, y, true)
    }, LONG_PRESS_MS)
    pressRef.current = { px: e.clientX, py: e.clientY, timer }
  }
  const onCellPointerMove = (e: React.PointerEvent) => {
    const p = pressRef.current
    if (p && Math.hypot(e.clientX - p.px, e.clientY - p.py) > LONG_PRESS_SLOP) cancelPress()
  }
  const onCellClick = (x: number, y: number) => {
    cancelPress()
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    handleCell(x, y, flagMode)
  }

  // 판 아래 엄지 자리의 모드 스위치(파기 / 깃발). 크림 종이 판 위 따뜻한 양피지 홈 + 해바라기 활성 탭.
  const modeSwitch = (
    <div
      role="group"
      aria-label="Tap mode"
      className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border-2 border-garden-ink/35 p-1"
      style={{ backgroundColor: MS_BOARD_COLORS.switchTrack }}
    >
      {(
        [
          ['dig', 'Dig', false],
          ['flag', 'Flag', true],
        ] as const
      ).map(([id, label, isFlag]) => {
        const on = flagMode === isFlag
        return (
          <button
            key={id}
            type="button"
            data-testid={`ms-mode-${id}`}
            onClick={() => setFlagMode(isFlag)}
            aria-pressed={on}
            className={`btn-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-bold ${
              on
                ? 'border border-garden-ink/40 text-garden-ink-deep shadow-garden-button'
                : 'text-garden-ink hover:bg-garden-cream/70'
            }`}
            style={on ? { backgroundColor: MS_BOARD_COLORS.switchActive } : undefined}
          >
            {isFlag ? <FlagArt className="h-[1.3em] w-[1.3em]" /> : <TrowelArt className="h-[1.3em] w-[1.3em]" />}
            {label}
          </button>
        )
      })}
    </div>
  )

  // compactHeader의 Stat과 같은 모양(라벨 위·값 아래, 고정 높이) — Time은 매초 바뀌어 Stat의 pulse를 쓰지 않는다.
  const chip = (label: string, value: string, testId: string) => (
    <div className="flex min-w-14 flex-col items-center whitespace-nowrap rounded-lg border border-border bg-surface/80 px-2 py-0.5 leading-tight sm:px-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{label}</span>{' '}
      <span className="font-bold tabular-nums text-fg" data-testid={testId}>
        {value}
      </span>
    </div>
  )
  const headerChips = (
    <>
      {chip('Time', fmtTime(elapsed), 'ms-time')}
      {chip('Best', best !== null ? fmtTime(best) : '—', 'ms-best')}
    </>
  )

  const hint = 'Long-press or right-click to flag. Tap a number once its flags are placed to clear around it.'

  if (!state) {
    return (
      <GameShell
        stats={[{ label: 'Mines', value: MS_MINES, testId: 'mines-left' }]}
        headerExtra={headerChips}
        onNewGame={restart}
        newGameDisabled
        compactHeader
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="aspect-square rounded-xl bg-surface" data-testid="ms-loading" />
        {modeSwitch}
      </GameShell>
    )
  }

  const origin = originRef.current
  const lost = state.over && !state.won
  const exploded = state.exploded
  const left = safeLeft(state)

  return (
    <GameShell
      stats={[
        {
          label: 'Mines',
          // 이기면 판에 지뢰 자리 깃발이 다 보이므로 0
          value: state.won ? 0 : MS_MINES - flagCount(state),
          testId: 'mines-left',
        },
      ]}
      headerExtra={headerChips}
      onNewGame={onNewGame}
      newGameLabel={confirmRestart ? 'Restart?' : 'New Game'}
      compactHeader
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
    >
      <div
        className="anim-board-in relative grid aspect-square gap-[2px] rounded-xl border-[3px] p-1.5"
        style={{
          gridTemplateColumns: `repeat(${MS_SIZE}, minmax(0, 1fr))`,
          backgroundColor: MS_BOARD_COLORS.boardGroove,
          borderColor: MS_BOARD_COLORS.frameBorder,
          boxShadow: MS_TILE_SHADOWS.boardFrame,
        }}
        data-testid="ms-board"
      >
        {state.grid.flatMap((row, y) =>
          row.map((cell, x) => {
            // A key that only changes when the cell's face changes, so the inner
            // span remounts (and re-runs its entrance animation) exactly once per
            // transition — on reveal or flag — and never on unrelated re-renders.
            const face = cell.revealed ? 'r' : cell.flagged ? 'f' : 'e'
            const isExploded = !!exploded && exploded[0] === x && exploded[1] === y
            const wrongFlag = lost && cell.flagged && !cell.mine
            const isAlt = (x + y) % 2 === 1
            const showNumber = cell.revealed && !cell.mine && cell.adjacent > 0
            const numberCue = showNumber ? NUMBER_CUES[cell.adjacent] : undefined
            // 스크린리더용 칸 상태: 'hidden' / 'flagged' / 'empty' / 숫자 / 'mine' / 'wrong flag'
            const cellState =
              (state.won && cell.mine) || (cell.flagged && !wrongFlag && !cell.revealed)
                ? 'flagged'
                : wrongFlag
                  ? 'wrong flag'
                  : !cell.revealed
                    ? 'hidden'
                    : cell.mine
                      ? 'mine'
                      : cell.adjacent > 0
                        ? String(cell.adjacent)
                        : 'empty'

            // 숫자는 글자, 깃발·밤송이·터짐·틀린 깃발은 손그림 SVG(#479 — 판 안 이모지 0)
            let content: React.ReactNode = null
            let faceAnim = ''
            let faceStyle: React.CSSProperties | undefined
            if (state.won && cell.mine) {
              // 이기면 남은 지뢰 자리에 깃발을 꽂아 '다 찾았다'를 보여준다
              content = <FlagArt />
            } else if (wrongFlag) {
              // 지고 나면 틀린 깃발을 표시 — 어디서 추론이 어긋났는지 보인다
              content = <WrongFlagArt />
            } else if (cell.revealed) {
              content = cell.mine ? (
                isExploded ? (
                  <BurstArt />
                ) : (
                  <BurrArt />
                )
              ) : cell.adjacent > 0 ? (
                String(cell.adjacent)
              ) : null
              if (content && !reducedRef.current) {
                faceAnim = 'anim-spawn'
                const delay = origin
                  ? Math.min((Math.abs(x - origin.x) + Math.abs(y - origin.y)) * RIPPLE_STEP, RIPPLE_CAP)
                  : 0
                faceStyle = delay ? { animationDelay: `${delay}ms` } : undefined
              }
            } else if (cell.flagged) {
              content = <FlagArt />
              if (!reducedRef.current) faceAnim = 'anim-pop'
            }

            const tileStyle: React.CSSProperties = isExploded
              ? {
                  backgroundColor: MS_BOARD_COLORS.explodedTile,
                  boxShadow: MS_TILE_SHADOWS.explodedTile,
                }
              : cell.revealed
                ? {
                    backgroundColor: isAlt ? MS_BOARD_COLORS.openTileAlt : MS_BOARD_COLORS.openTile,
                    boxShadow: MS_TILE_SHADOWS.openTile,
                    color: showNumber ? MS_NUMBER_COLORS[cell.adjacent] : undefined,
                  }
                : {
                    backgroundColor: isAlt ? MS_BOARD_COLORS.closedTileAlt : MS_BOARD_COLORS.closedTile,
                    boxShadow: MS_TILE_SHADOWS.closedTile,
                  }

            return (
              <button
                key={`${x},${y}`}
                data-testid="ms-cell"
                data-revealed={cell.revealed}
                data-ms-cue={numberCue?.id}
                aria-label={`cell ${x + 1}, ${y + 1}: ${cellState}`}
                onPointerDown={(e) => onCellPointerDown(e, x, y)}
                onPointerMove={onCellPointerMove}
                onPointerUp={cancelPress}
                onPointerCancel={cancelPress}
                onPointerLeave={cancelPress}
                onClick={() => onCellClick(x, y)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  // 터치 길게 누르기는 위 타이머가 처리한다(Android가 contextmenu도 쏴서 깃발이 두 번 토글되지 않게).
                  if (lastPointerRef.current !== 'mouse') return
                  handleCell(x, y, true)
                }}
                style={tileStyle}
                className={`btn-press relative flex aspect-square items-center justify-center rounded-md text-lg leading-none [-webkit-touch-callout:none] sm:text-xl ${
                  cell.revealed ? (NUMBER_WEIGHTS[cell.adjacent] ?? 'font-bold') : 'font-bold hover:brightness-[1.08]'
                }`}
              >
                {numberCue && (
                  <span aria-hidden="true" className={`pointer-events-none absolute ${numberCue.className}`} />
                )}
                <span key={face} className={`relative flex h-full w-full items-center justify-center ${faceAnim}`} style={faceStyle}>
                  {content}
                </span>
              </button>
            )
          }),
        )}
        <GameOverlay
          show={state.over && showOverlay}
          variant={state.won ? 'win' : 'lose'}
          title={state.won ? 'You win!' : 'Boom!'}
          testId="game-over"
          tone="cozy"
          compact
          peek="10%"
        >
          <p data-testid="ms-result" className="text-sm font-semibold text-garden-ink">
            {state.won ? (
              <>
                Cleared in <span className="tabular-nums">{fmtTime(elapsed)}</span>
                {' · '}
                {prevBest === null || elapsed < prevBest ? (
                  <span className="font-bold" style={{ color: MS_BOARD_COLORS.winBadgeInk }}>
                    {prevBest === null ? 'First clear!' : 'New best!'}
                  </span>
                ) : (
                  <span className="text-garden-ink-soft">
                    best <span className="tabular-nums">{fmtTime(prevBest)}</span>
                    {elapsed > prevBest ? ` (+${elapsed - prevBest}s)` : ''}
                  </span>
                )}
              </>
            ) : (
              <>
                {TOTAL_SAFE - left}/{TOTAL_SAFE} safe squares cleared
                <span className="text-garden-ink-soft"> · {left} to go</span>
              </>
            )}
          </p>
          <p data-testid="ms-next-goal" className="text-sm font-bold" style={{ color: MS_BOARD_COLORS.goalInk }}>
            {nextGoal({ won: state.won, elapsed, prevBest: state.won ? prevBest : best })}
          </p>
          <GameButton onClick={restart} className="px-4 py-2">
            {state.won ? 'Play again' : 'Try again'}
          </GameButton>
        </GameOverlay>
      </div>
      {modeSwitch}
    </GameShell>
  )
}
