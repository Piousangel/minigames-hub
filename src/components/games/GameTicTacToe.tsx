'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  aiMove,
  applyMove,
  newGame,
  type Difficulty,
  type GameState,
  type Mark,
} from '@/lib/games/tictactoe/engine'
import {
  NEON_ON_PAPER,
  RESULT_DELAY_MS,
  TTT_COLORS,
  cellAriaLabel,
  hintText,
  nextGoalLine,
  outcomeBadgeText,
  strikeLineCoords,
} from '@/lib/games/tictactoe/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, useEndReveal } from './endReveal'

const AI_DELAY_MS = 420

interface Record {
  wins: number
  losses: number
  draws: number
}

const EMPTY_RECORD: Record = { wins: 0, losses: 0, draws: 0 }

function loadRecord(storageKey: string): Record {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return EMPTY_RECORD
    const parsed = JSON.parse(raw) as Partial<Record>
    return {
      wins: Number(parsed.wins) || 0,
      losses: Number(parsed.losses) || 0,
      draws: Number(parsed.draws) || 0,
    }
  } catch {
    return EMPTY_RECORD
  }
}

type PendingAction = { kind: 'reset' } | { kind: 'difficulty'; level: Difficulty }

const TTT_SCOPED_CSS = `
  [data-ttt-root] {
    --fg-muted: ${TTT_COLORS.inkSoft};
  }
  [data-ttt-root] [data-testid="game-shell-stats"] > div {
    background-color: ${TTT_COLORS.statBg};
    border-color: ${TTT_COLORS.statBorder};
    box-shadow: none;
    min-width: 0;
    padding-inline: 7px;
  }
  [data-ttt-root] [data-testid="wins"] {
    color: ${TTT_COLORS.statWinsInk};
  }
  [data-ttt-root] [data-testid="losses"] {
    color: ${TTT_COLORS.statLossesInk};
  }
  [data-ttt-root] [data-testid="draws"] {
    color: ${TTT_COLORS.statDrawsInk};
  }
  [data-ttt-root] [data-testid="game-shell-header"] button {
    border-color: ${TTT_COLORS.statBorder};
  }
  @media (max-width: 380px) {
    [data-ttt-root] [data-testid="game-shell-stats"] > div {
      padding-inline: 6px;
    }
  }
  [data-ttt-root] [data-testid="overlay-goal-hint"] {
    color: ${TTT_COLORS.overlayGoalInk};
  }
  [data-ttt-root] [data-testid="ttt-cell"][data-empty="true"] {
    background-color: ${TTT_COLORS.cellEmptyBg};
  }
  [data-ttt-root] [data-testid="ttt-cell"][data-empty="true"]:hover:not([aria-disabled="true"]) {
    background-color: ${TTT_COLORS.cellEmptyHoverBg};
  }
  @keyframes ttt-mark-in {
    0% { opacity: 0; transform: scale(0.55) rotate(-6deg); }
    65% { opacity: 1; transform: scale(1.08) rotate(2deg); }
    100% { opacity: 1; transform: scale(1) rotate(0deg); }
  }
  .ttt-mark-in {
    animation: ttt-mark-in 220ms cubic-bezier(0.22, 1.35, 0.36, 1) both;
  }
  @keyframes ttt-strike-draw {
    from { stroke-dashoffset: var(--strike-len, 340); }
    to { stroke-dashoffset: 0; }
  }
  .ttt-strike-draw {
    animation: ttt-strike-draw 420ms cubic-bezier(0.22, 1, 0.36, 1) 60ms both;
  }
  @keyframes ttt-think-dot {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.35; transform: scale(0.75); }
  }
  .ttt-think-dot {
    animation: ttt-think-dot 900ms ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .ttt-mark-in, .ttt-strike-draw, .ttt-think-dot { animation: none; }
  }
`

function MarkGlyph({ mark, winning, reduced }: { mark: Mark; winning: boolean; reduced: boolean }) {
  const animClass = reduced ? '' : winning ? 'ttt-mark-in anim-pulse' : 'ttt-mark-in'
  if (mark === PLAYER) {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`h-[62%] w-[62%] ${animClass}`}
        fill="none"
        aria-hidden="true"
        data-ttt-glyph="X"
      >
        <path
          d="M15 15L49 49M49 15L15 49"
          stroke={TTT_COLORS.markXShade}
          strokeWidth="10"
          strokeLinecap="round"
          transform="translate(0 1.8)"
          opacity="0.3"
        />
        <path
          d="M15 15L49 49M49 15L15 49"
          stroke={TTT_COLORS.markX}
          strokeWidth="9.5"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  return (
    <svg
      viewBox="0 0 64 64"
      className={`h-[64%] w-[64%] ${animClass}`}
      fill="none"
      aria-hidden="true"
      data-ttt-glyph="O"
    >
      <circle
        cx="32"
        cy="33.8"
        r="19"
        stroke={TTT_COLORS.markOShade}
        strokeWidth="9.5"
        opacity="0.28"
      />
      <circle cx="32" cy="32" r="19" stroke={TTT_COLORS.markO} strokeWidth="9" />
      <path
        d="M22 21.5A14.5 14.5 0 0 1 36 18"
        stroke={TTT_COLORS.cellFilledBg}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  )
}

function MiniMarkIcon({ mark }: { mark: Mark }) {
  if (mark === PLAYER) {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
        <path
          d="M3 3L13 13M13 3L3 13"
          stroke={TTT_COLORS.markX}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="8" cy="8" r="5.2" stroke={TTT_COLORS.markO} strokeWidth="2.6" />
    </svg>
  )
}

// Player is X, computer is O.
const PLAYER = 'X'
const COMPUTER = 'O'

export function GameTicTacToe({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<GameState | null>(null)
  const [difficulty, setDifficulty] = useState<Difficulty>('hard')
  const [record, setRecord] = useState<Record>(EMPTY_RECORD)
  const [lastMove, setLastMove] = useState<number | null>(null)
  const [gen, setGen] = useState(0)
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  const [peekBoard, setPeekBoard] = useState(false)
  const [cursor, setCursor] = useState(4)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced: reducedMotion, reducedRef } = useReducedMotion()
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<GameState | null>(null)
  const difficultyRef = useRef<Difficulty>('hard')
  const aiTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recordedRef = useRef(false)
  const pendingActionRef = useRef<PendingAction | null>(null)
  const peekBoardRef = useRef(false)
  const revealShownRef = useRef(false)
  const cursorRef = useRef(4)
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([])
  const overlaysRef = useRef<HTMLDivElement | null>(null)
  const reopenRef = useRef<HTMLDivElement | null>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)

  pendingActionRef.current = pendingAction
  peekBoardRef.current = peekBoard
  cursorRef.current = cursor

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const clearAiTimer = useCallback(() => {
    if (aiTimer.current !== null) {
      clearTimeout(aiTimer.current)
      aiTimer.current = null
    }
  }, [])

  const persistResult = useCallback(
    (s: GameState) => {
      if (recordedRef.current || !s.over) return
      recordedRef.current = true
      setRecord((prev) => {
        const next: Record = {
          wins: prev.wins + (s.winner === PLAYER ? 1 : 0),
          losses: prev.losses + (s.winner === COMPUTER ? 1 : 0),
          draws: prev.draws + (s.winner === 'draw' ? 1 : 0),
        }
        localStorage.setItem(storageKey, JSON.stringify(next))
        return next
      })
      if (s.winner === PLAYER) play('win')
      else if (s.winner === COMPUTER) play('lose')
      else play('match')
      recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === PLAYER })
    },
    [play, storageKey],
  )

  const restart = useCallback(() => {
    clearAiTimer()
    recordedRef.current = false
    pendingActionRef.current = null
    setPendingAction(null)
    peekBoardRef.current = false
    setPeekBoard(false)
    setLastMove(null)
    setGen((g) => g + 1)
    commit(newGame())
  }, [clearAiTimer, commit])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (!s || s.over || !s.board.some(Boolean)) {
      restart()
      return
    }
    setPendingAction((cur) => (cur?.kind === 'reset' ? null : { kind: 'reset' }))
  }, [restart])

  const viewBoard = useCallback(() => {
    focusNextRef.current = 'reopen'
    setPeekBoard(true)
  }, [])

  const showResultAgain = useCallback(() => {
    focusNextRef.current = 'overlay'
    setPeekBoard(false)
  }, [])

  useEffect(() => {
    const want = focusNextRef.current
    focusNextRef.current = null
    if (want === 'reopen') reopenRef.current?.querySelector('button')?.focus()
    else if (want === 'overlay') {
      overlaysRef.current?.querySelector<HTMLElement>('[data-overlay-panel] button')?.focus()
    }
  }, [peekBoard])

  useEffect(() => {
    restart()
    setRecord(loadRecord(storageKey))
  }, [restart, storageKey])

  useEffect(() => () => clearAiTimer(), [clearAiTimer])

  // The computer (O) responds a short beat after the player moves.
  const scheduleComputer = useCallback(() => {
    clearAiTimer()
    const run = () => {
      aiTimer.current = null
      const s = stateRef.current
      if (!s || s.over || s.turn !== COMPUTER) return
      const move = aiMove(s, difficultyRef.current, Math.random)
      if (move < 0) return
      const next = applyMove(s, move)
      if (next.over && pendingActionRef.current !== null) {
        pendingActionRef.current = null
        setPendingAction(null)
      }
      play('flip')
      setLastMove(move)
      commit(next)
      persistResult(next)
    }
    if (reducedRef.current) {
      run()
    } else {
      aiTimer.current = setTimeout(run, AI_DELAY_MS)
    }
  }, [clearAiTimer, commit, persistResult, play, reducedRef])

  const handleCell = useCallback(
    (index: number) => {
      const s = stateRef.current
      // Block clicks after game over, during the computer's turn, or on filled cells.
      if (!s || s.over || s.turn !== PLAYER || s.board[index] !== null) return
      if (aiTimer.current !== null) return
      const next = applyMove(s, index)
      if (next === s) return
      if (pendingActionRef.current !== null) {
        pendingActionRef.current = null
        setPendingAction(null)
      }
      play('move')
      setLastMove(index)
      setCursor(index)
      commit(next)
      if (next.over) {
        persistResult(next)
      } else {
        scheduleComputer()
      }
    },
    [commit, persistResult, play, scheduleComputer],
  )

  const changeDifficulty = useCallback(
    (level: Difficulty) => {
      // Already selected difficulty: no-op (never wipes an in-progress board).
      if (level === difficultyRef.current) {
        if (pendingActionRef.current?.kind === 'difficulty') {
          pendingActionRef.current = null
          setPendingAction(null)
        }
        return
      }
      const s = stateRef.current
      if (s && !s.over && s.board.some(Boolean)) {
        setPendingAction({ kind: 'difficulty', level })
        return
      }
      difficultyRef.current = level
      setDifficulty(level)
      restart()
    },
    [restart],
  )

  const startHardMatch = useCallback(() => {
    difficultyRef.current = 'hard'
    setDifficulty('hard')
    restart()
  }, [restart])

  const confirmPendingAction = useCallback(() => {
    const action = pendingActionRef.current
    if (!action) return
    if (action.kind === 'difficulty') {
      difficultyRef.current = action.level
      setDifficulty(action.level)
    }
    restart()
  }, [restart])

  const cancelPendingAction = useCallback(() => {
    pendingActionRef.current = null
    setPendingAction(null)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        if (pendingActionRef.current !== null) {
          e.preventDefault()
          cancelPendingAction()
        } else if (stateRef.current?.over && revealShownRef.current && !peekBoardRef.current) {
          e.preventDefault()
          viewBoard()
        }
        return
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        requestNewGame()
        return
      }
      if (stateRef.current?.over && revealShownRef.current && !peekBoardRef.current) {
        return
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target instanceof Element && e.target.closest('button, a')) return
        e.preventDefault()
        warm()
        handleCell(cursorRef.current)
        return
      }
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault()
        warm()
        const idx = Number(e.key) - 1
        setCursor(idx)
        cellRefs.current[idx]?.focus()
        handleCell(idx)
        return
      }
      const delta: { [key: string]: [number, number] | undefined } = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      }
      const d = delta[e.key]
      if (d) {
        e.preventDefault()
        const activeIdx = cellRefs.current.indexOf(document.activeElement as HTMLButtonElement | null)
        const base = activeIdx >= 0 ? activeIdx : cursorRef.current
        const row = (Math.floor(base / 3) + d[0] + 3) % 3
        const col = ((base % 3) + d[1] + 3) % 3
        const nextIdx = row * 3 + col
        setCursor(nextIdx)
        cellRefs.current[nextIdx]?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cancelPendingAction, handleCell, requestNewGame, viewBoard, warm])

  const reveal = useEndReveal(state?.over ? `over:${gen}` : null, reducedMotion ? 0 : RESULT_DELAY_MS)
  const revealShown = state?.over ? (reducedMotion ? true : reveal.shown) : false
  const revealArmed = state?.over ? (reducedMotion ? true : reveal.armed) : false
  revealShownRef.current = revealShown

  const line = state?.line ?? null
  const isWinningCell = (i: number) => line !== null && line.includes(i)
  const strikeCoords = strikeLineCoords(line)

  const overlay = (() => {
    if (!state || !state.over || !state.winner) return null
    const badge = outcomeBadgeText(state.winner, difficulty)
    const goal = nextGoalLine(state.winner, difficulty, record)
    if (state.winner === PLAYER) {
      return {
        variant: 'win' as const,
        title: 'You win!',
        testId: 'you-win',
        badge,
        badgeStyle: {
          backgroundColor: TTT_COLORS.winBadgeBg,
          borderColor: TTT_COLORS.winBadgeBorder,
          color: TTT_COLORS.winBadgeInk,
        },
        goal,
        canTryHard: difficulty === 'easy',
      }
    }
    if (state.winner === COMPUTER) {
      return {
        variant: 'lose' as const,
        title: 'Computer wins',
        testId: 'you-lose',
        badge,
        badgeStyle: {
          backgroundColor: TTT_COLORS.loseBadgeBg,
          borderColor: TTT_COLORS.loseBadgeBorder,
          color: TTT_COLORS.loseBadgeInk,
        },
        goal,
        canTryHard: false,
      }
    }
    return {
      variant: 'draw' as const,
      title: "It's a draw",
      testId: 'draw',
      badge,
      badgeStyle: {
        backgroundColor: TTT_COLORS.drawBadgeBg,
        borderColor: TTT_COLORS.drawBadgeBorder,
        color: TTT_COLORS.drawBadgeInk,
      },
      goal,
      canTryHard: false,
    }
  })()

  const inProgress = Boolean(state && !state.over && state.board.some(Boolean))

  const hintMessage = hintText({
    over: state?.over ?? false,
    winner: state?.winner ?? null,
    turn: state?.turn ?? PLAYER,
    difficulty,
    revealShown,
    peekBoard,
  })

  const hint = (
    <span data-testid="ttt-hint-text" className="inline-block text-balance">
      {hintMessage}
      {state && !state.over && state.turn === PLAYER && (
        <span className="hidden sm:inline"> Keys: arrows or 1–9.</span>
      )}
    </span>
  )

  const turnBadge = (() => {
    if (!state || (!state.over && state.turn === PLAYER)) {
      return {
        label: 'Your turn',
        mark: PLAYER as Mark,
        thinking: false,
        style: {
          backgroundColor: TTT_COLORS.turnPlayerBg,
          borderColor: TTT_COLORS.turnPlayerBorder,
          color: TTT_COLORS.turnPlayerInk,
        },
      }
    }
    if (!state.over && state.turn === COMPUTER) {
      return {
        label: 'Thinking…',
        mark: COMPUTER as Mark,
        thinking: true,
        style: {
          backgroundColor: TTT_COLORS.turnCpuBg,
          borderColor: TTT_COLORS.turnCpuBorder,
          color: TTT_COLORS.turnCpuInk,
        },
      }
    }
    if (state.winner === PLAYER) {
      return {
        label: 'You win!',
        mark: PLAYER as Mark,
        thinking: false,
        style: {
          backgroundColor: TTT_COLORS.winBadgeBg,
          borderColor: TTT_COLORS.winBadgeBorder,
          color: TTT_COLORS.winBadgeInk,
        },
      }
    }
    if (state.winner === COMPUTER) {
      return {
        label: 'Computer wins',
        mark: COMPUTER as Mark,
        thinking: false,
        style: {
          backgroundColor: TTT_COLORS.loseBadgeBg,
          borderColor: TTT_COLORS.loseBadgeBorder,
          color: TTT_COLORS.loseBadgeInk,
        },
      }
    }
    return {
      label: 'Draw',
      mark: null,
      thinking: false,
      style: {
        backgroundColor: TTT_COLORS.drawBadgeBg,
        borderColor: TTT_COLORS.drawBadgeBorder,
        color: TTT_COLORS.drawBadgeInk,
      },
    }
  })()

  const controlBar = (
    <div className="mb-2 flex w-full items-center justify-between gap-2">
      <div
        role="status"
        data-testid="ttt-turn-status"
        aria-live="polite"
        className="inline-flex cursor-default select-none items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold whitespace-nowrap shadow-none"
        style={turnBadge.style}
      >
        {turnBadge.mark && <MiniMarkIcon mark={turnBadge.mark} />}
        <span>{turnBadge.label}</span>
        {turnBadge.thinking && (
          <span
            aria-hidden="true"
            className="ttt-think-dot inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: TTT_COLORS.markO }}
          />
        )}
      </div>

      <div
        className="flex shrink-0 overflow-hidden rounded-xl border-2 p-0.5"
        style={{
          backgroundColor: TTT_COLORS.diffTrackBg,
          borderColor: TTT_COLORS.diffTrackBorder,
        }}
        role="group"
        aria-label="Difficulty"
        onMouseDown={(e) => {
          if (e.button === 0) e.preventDefault()
        }}
        onClick={(e) => {
          if (e.detail > 0 && e.target instanceof Element) {
            e.target.closest('button')?.blur()
          }
        }}
      >
        {(['easy', 'hard'] as const).map((level) => {
          const active = difficulty === level
          return (
            <button
              key={level}
              type="button"
              onClick={() => changeDifficulty(level)}
              aria-pressed={active}
              className="btn-press flex min-h-11 min-w-14 items-center justify-center rounded-lg px-3 text-sm font-bold capitalize transition-transform active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
              style={
                active
                  ? { backgroundColor: TTT_COLORS.diffActiveBg, color: TTT_COLORS.diffActiveInk }
                  : { backgroundColor: 'transparent', color: TTT_COLORS.diffIdleInk }
              }
            >
              {level}
            </button>
          )
        })}
      </div>
    </div>
  )

  const stats = [
    { label: 'Wins', value: record.wins, testId: 'wins' as const },
    { label: 'Losses', value: record.losses, testId: 'losses' as const },
    { label: 'Draws', value: record.draws, testId: 'draws' as const },
  ]

  if (!state) {
    return (
      <div data-ttt-root="" style={NEON_ON_PAPER as CSSProperties}>
        <style>{TTT_SCOPED_CSS}</style>
        <GameShell
          stats={stats}
          onNewGame={requestNewGame}
          newGameVariant="ghost"
          newGameDisabled
          compactHeader
          maxWidthClassName="max-w-[348px]"
          muted={muted}
          onToggleMute={toggleMuted}
          hint={hint}
        >
          {controlBar}
          <div
            className="aspect-square w-full rounded-2xl border-2"
            style={{ backgroundColor: TTT_COLORS.boardBg, borderColor: TTT_COLORS.boardBorder }}
            data-testid="ttt-loading"
          />
        </GameShell>
      </div>
    )
  }

  return (
    <div data-ttt-root="" style={NEON_ON_PAPER as CSSProperties} onPointerDownCapture={() => warm()}>
      <style>{TTT_SCOPED_CSS}</style>
      <GameShell
        stats={stats}
        onNewGame={requestNewGame}
        newGameVariant="ghost"
        compactHeader
        maxWidthClassName="max-w-[348px]"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {controlBar}

        {pendingAction && inProgress && (
          <div
            role="alert"
            data-testid="ttt-reset-confirm"
            className="mb-2.5 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-sm shadow-garden-button"
            style={{
              backgroundColor: TTT_COLORS.confirmBg,
              borderColor: TTT_COLORS.boardBorder,
              color: TTT_COLORS.ink,
            }}
          >
            <span className="font-bold">
              {pendingAction.kind === 'reset'
                ? 'Reset this match?'
                : `Switch to ${pendingAction.level === 'hard' ? 'Hard' : 'Easy'}?`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={confirmPendingAction}
                className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold transition-transform active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                style={{ backgroundColor: TTT_COLORS.dangerBg, color: TTT_COLORS.dangerInk }}
              >
                {pendingAction.kind === 'reset' ? 'Confirm' : 'Switch'}
              </button>
              <button
                type="button"
                onClick={cancelPendingAction}
                className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold transition-transform active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                style={{
                  borderColor: TTT_COLORS.boardBorder,
                  color: TTT_COLORS.ink,
                  backgroundColor: TTT_COLORS.keepBg,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div
          className="relative grid aspect-square w-full grid-cols-3 gap-2 rounded-2xl border-2 p-2"
          style={{
            backgroundColor: TTT_COLORS.boardBg,
            borderColor: TTT_COLORS.boardBorder,
            boxShadow: `0 4px 0 ${TTT_COLORS.boardShadow}`,
          }}
          data-testid="ttt-board"
          data-over={state.over ? 'true' : undefined}
        >
          {state.board.map((cell, i) => {
            const winning = isWinningCell(i)
            const isLast = lastMove === i && cell !== null && !winning
            const isLastCpu = isLast && cell === COMPUTER
            const clickable = !state.over && state.turn === PLAYER && cell === null
            const isDrawBoard = state.over && state.winner === 'draw'

            const cellStyle: CSSProperties = winning
              ? state.winner === PLAYER
                ? {
                    backgroundColor: TTT_COLORS.cellWinPlayerBg,
                    borderColor: TTT_COLORS.cellWinPlayerBorder,
                    boxShadow: `inset 0 0 0 2px ${TTT_COLORS.cellWinPlayerBorder}`,
                  }
                : {
                    backgroundColor: TTT_COLORS.cellWinCpuBg,
                    borderColor: TTT_COLORS.cellWinCpuBorder,
                    boxShadow: `inset 0 0 0 2px ${TTT_COLORS.cellWinCpuBorder}`,
                  }
              : isLast
                ? isLastCpu
                  ? {
                      backgroundColor: TTT_COLORS.cellLastCpuBg,
                      borderColor: TTT_COLORS.cellLastCpuBorder,
                      boxShadow: `inset 0 0 0 2px ${TTT_COLORS.cellLastCpuBorder}`,
                    }
                  : {
                      backgroundColor: TTT_COLORS.cellLastBg,
                      borderColor: TTT_COLORS.cellLastBorder,
                      boxShadow: `inset 0 0 0 2px ${TTT_COLORS.cellLastBorder}`,
                    }
                : isDrawBoard
                  ? {
                      backgroundColor: TTT_COLORS.cellDrawBg,
                      borderColor: TTT_COLORS.cellEmptyBorder,
                    }
                  : cell
                    ? {
                        backgroundColor: TTT_COLORS.cellFilledBg,
                        borderColor: TTT_COLORS.cellEmptyBorder,
                        boxShadow: `inset 0 -2px 0 ${TTT_COLORS.cellBevel}`,
                      }
                    : {
                        borderColor: TTT_COLORS.cellEmptyBorder,
                        boxShadow: `inset 0 -2px 0 ${TTT_COLORS.cellBevel}`,
                      }

            return (
              <button
                key={i}
                ref={(el) => {
                  cellRefs.current[i] = el
                }}
                type="button"
                data-testid="ttt-cell"
                data-empty={cell === null ? 'true' : undefined}
                data-mark={cell ?? undefined}
                data-winning={winning ? 'true' : undefined}
                data-last-move={isLast ? 'true' : undefined}
                aria-label={cellAriaLabel(i, cell, { lastMove: isLast, winning })}
                aria-disabled={!clickable}
                onClick={() => handleCell(i)}
                style={cellStyle}
                className={`btn-press relative flex aspect-square items-center justify-center rounded-xl border transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text focus-visible:ring-offset-1 ${
                  clickable ? 'cursor-pointer active:scale-[0.95]' : 'cursor-default active:scale-[0.98]'
                }`}
              >
                {isLast && (
                  <span
                    aria-hidden="true"
                    data-testid="ttt-last-move-dot"
                    className="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: isLastCpu
                        ? TTT_COLORS.cellLastCpuBorder
                        : TTT_COLORS.cellLastBorder,
                    }}
                  />
                )}
                {cell && (
                  <>
                    <MarkGlyph mark={cell} winning={winning} reduced={reducedMotion} />
                    <span className="sr-only">{cell}</span>
                  </>
                )}
              </button>
            )
          })}

          {state.over && strikeCoords && (
            <svg
              viewBox="0 0 300 300"
              aria-hidden="true"
              data-testid="ttt-strike-line"
              className="pointer-events-none absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)]"
            >
              <line
                x1={strikeCoords.x1}
                y1={strikeCoords.y1}
                x2={strikeCoords.x2}
                y2={strikeCoords.y2}
                stroke={TTT_COLORS.strikeHalo}
                strokeWidth="15"
                strokeLinecap="round"
                strokeDasharray={strikeCoords.length}
                className={reducedMotion ? undefined : 'ttt-strike-draw'}
                style={{ '--strike-len': strikeCoords.length } as CSSProperties}
              />
              <line
                x1={strikeCoords.x1}
                y1={strikeCoords.y1}
                x2={strikeCoords.x2}
                y2={strikeCoords.y2}
                stroke={state.winner === PLAYER ? TTT_COLORS.strikePlayer : TTT_COLORS.strikeCpu}
                strokeWidth="8.5"
                strokeLinecap="round"
                strokeDasharray={strikeCoords.length}
                className={reducedMotion ? undefined : 'ttt-strike-draw'}
                style={{ '--strike-len': strikeCoords.length } as CSSProperties}
              />
            </svg>
          )}

          {overlay && (
            <div
              ref={overlaysRef}
              hidden={peekBoard}
              className={revealShown ? 'absolute inset-0 z-10' : 'pointer-events-none absolute inset-0 z-10'}
              {...armGuard(revealArmed)}
            >
              <GameOverlay
                show={revealShown}
                variant={overlay.variant}
                title={overlay.title}
                testId={overlay.testId}
                tone="cozy"
                peek="6px"
                keepSeat
                compact
                quietNext
              >
                <div className="flex flex-col items-center gap-0.5 leading-snug">
                  <span
                    data-testid="ttt-outcome-badge"
                    className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold"
                    style={overlay.badgeStyle}
                  >
                    {overlay.badge}
                  </span>
                  <p
                    data-testid="ttt-next-goal"
                    className="max-w-[16rem] text-[13px] font-semibold"
                    style={{ color: TTT_COLORS.ink }}
                  >
                    {overlay.goal}
                  </p>
                </div>
                {overlay.canTryHard ? (
                  <div className="grid w-full max-w-[16rem] grid-cols-2 gap-1.5">
                    <GameButton onClick={restart} className="col-span-2 min-h-11 w-full px-4 py-2">
                      Play again
                    </GameButton>
                    <GameButton
                      variant="ghost"
                      onClick={startHardMatch}
                      data-testid="ttt-try-hard"
                      className="min-h-11 w-full whitespace-nowrap border-2 px-3 py-2"
                      style={{
                        borderColor: TTT_COLORS.diffActiveBg,
                        backgroundColor: TTT_COLORS.diffActiveBg,
                        color: TTT_COLORS.diffActiveInk,
                      }}
                    >
                      Try Hard
                    </GameButton>
                    <GameButton
                      variant="ghost"
                      onClick={viewBoard}
                      data-testid="ttt-view-board"
                      className="min-h-11 w-full whitespace-nowrap border-2 px-3 py-2"
                      style={{
                        borderColor: TTT_COLORS.boardBorder,
                        backgroundColor: TTT_COLORS.keepBg,
                        color: TTT_COLORS.ink,
                      }}
                    >
                      View board
                    </GameButton>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <GameButton onClick={restart} className="min-h-11 px-4 py-2">
                      Play again
                    </GameButton>
                    <GameButton
                      variant="ghost"
                      onClick={viewBoard}
                      data-testid="ttt-view-board"
                      className="min-h-11 border-2 px-3.5 py-2"
                      style={{
                        borderColor: TTT_COLORS.boardBorder,
                        backgroundColor: TTT_COLORS.keepBg,
                        color: TTT_COLORS.ink,
                      }}
                    >
                      View board
                    </GameButton>
                  </div>
                )}
              </GameOverlay>
            </div>
          )}
        </div>

        {state.over && revealShown && peekBoard && (
          <div
            ref={reopenRef}
            data-testid="ttt-review-bar"
            className="mt-2.5 flex w-full flex-wrap items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 shadow-garden-button"
            style={{
              backgroundColor: TTT_COLORS.confirmBg,
              borderColor: TTT_COLORS.boardBorder,
            }}
          >
            <GameButton
              onClick={showResultAgain}
              data-testid="ttt-show-result"
              className="min-h-11 px-4 py-2"
            >
              Show result
            </GameButton>
            <GameButton
              variant="ghost"
              onClick={restart}
              data-testid="ttt-review-play-again"
              className="min-h-11 border-2 px-4 py-2"
              style={{
                borderColor: TTT_COLORS.boardBorder,
                backgroundColor: TTT_COLORS.keepBg,
                color: TTT_COLORS.ink,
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
