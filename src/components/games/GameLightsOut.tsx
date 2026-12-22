'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  crossCells,
  press,
  SIZE,
  type GameState,
  type Grid,
} from '@/lib/games/lightsout/engine'
import {
  CONFIRM_TIMEOUT_MS,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  LIGHTSOUT_COLORS,
  LOW_LIT_THRESHOLD,
  NEXT_DIFFICULTY,
  POINTER_COMPAT_CLICK_MS,
  countLit,
  evaluateParRating,
  generateLightsOutPuzzle,
  getHintCell,
  nextDifficultyCta,
  statusHintCopy,
  type LightsOutDifficulty,
} from '@/lib/games/lightsout/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const RIPPLE_STEP = 35 // ms of extra delay per Manhattan step from the pressed cell

type CellPos = { row: number; col: number }
type UndoSnapshot = { grid: Grid; moves: number; origin: CellPos | null }
type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'reset' }
  | { kind: 'difficulty'; difficulty: LightsOutDifficulty }
  | null

function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => [...row])
}

/** Component-scoped Garden Paper Board styling — zero globals.css edits, zero hardcoded hex. */
const LIGHTSOUT_STYLE = `
@keyframes lo-ripple {
  0% { transform: scale(1); }
  45% { transform: scale(0.88); }
  100% { transform: scale(1); }
}
[data-lightsout-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  gap: 0.25rem;
}
[data-lightsout-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-lightsout-root] [data-testid="game-shell-header"] button {
  border-color: ${LIGHTSOUT_COLORS.pillBorder};
  background-color: ${LIGHTSOUT_COLORS.pillBg};
  color: ${LIGHTSOUT_COLORS.inkDeep};
}
[data-lightsout-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  padding-inline: 5px;
  font-size: 0.75rem;
}
[data-lightsout-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${LIGHTSOUT_COLORS.inkSoft};
}
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 44px; }
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 50px; }
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 44px; }
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(4) { min-width: 46px; }
[data-lightsout-root][data-low-lit="true"] [data-testid="game-shell-stats"] > div:nth-child(1) {
  background-color: ${LIGHTSOUT_COLORS.litLowBg};
  border-color: ${LIGHTSOUT_COLORS.litLowBorder};
  color: ${LIGHTSOUT_COLORS.litLowInk};
}
[data-lightsout-root][data-low-lit="true"] [data-testid="game-shell-stats"] > div:nth-child(1) > span {
  color: ${LIGHTSOUT_COLORS.litLowInk};
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 46px;
  padding-inline: 8px;
  font-size: 0.75rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-lightsout-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.625rem;
    gap: 0.5rem;
  }
  [data-lightsout-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-lightsout-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-lightsout-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-lightsout-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.75rem;
  }
  [data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 66px; }
  [data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 72px; }
  [data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 66px; }
  [data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(4) { min-width: 68px; }
  [data-lightsout-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 64px;
    padding-inline: 12px;
    font-size: 0.875rem;
  }
}
[data-lightsout-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${LIGHTSOUT_COLORS.btnDisabledBg};
  border-color: ${LIGHTSOUT_COLORS.btnDisabledBorder};
  border-style: dashed;
  color: ${LIGHTSOUT_COLORS.btnDisabledInk};
  font-weight: 600;
  box-shadow: none;
  cursor: not-allowed;
}
[data-lightsout-root] .lo-focus:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px ${LIGHTSOUT_COLORS.paperBg}, 0 0 0 4px ${LIGHTSOUT_COLORS.focusRing};
}
[data-lightsout-root] .lo-tile:focus-visible {
  outline: 3px solid ${LIGHTSOUT_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 3;
}
[data-lightsout-root] .lo-primary-btn {
  background-color: ${LIGHTSOUT_COLORS.primaryBtnBg};
  color: ${LIGHTSOUT_COLORS.primaryBtnInk};
  box-shadow: 0 3px 0 ${LIGHTSOUT_COLORS.primaryBtnShadow};
}
[data-lightsout-root] .lo-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-lightsout-root] .lo-secondary-btn {
  border: 2px solid ${LIGHTSOUT_COLORS.btnBorder};
  background-color: ${LIGHTSOUT_COLORS.btnBg};
  color: ${LIGHTSOUT_COLORS.btnInk};
}
[data-lightsout-root] .lo-tool-btn:disabled {
  opacity: 1;
  border-style: dashed;
  cursor: not-allowed;
}
[data-lightsout-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${LIGHTSOUT_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-lightsout-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
}
[data-lightsout-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-lightsout-root] [data-testid="overlay-goal-hint"] {
  color: ${LIGHTSOUT_COLORS.overlayGoalInk};
}
[data-lightsout-root] > div > p {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${LIGHTSOUT_COLORS.inkSoft};
}
@media (min-width: 640px) {
  [data-lightsout-root] > div > p {
    margin-top: 0.625rem;
    font-size: 0.875rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-lightsout-root] .anim-board-in,
  [data-lightsout-root] .anim-pulse,
  [data-lightsout-root] .lo-ripple-el {
    animation: none !important;
    transition: none !important;
  }
}
`

/** Lit garden lantern flat SVG — high-contrast shape + warm glow core (colorblind accessible). */
function LanternOnIcon() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-[66%] w-[66%]">
      {/* Sunburst rays */}
      <path
        d="M18 3.2V6.2M18 29.8V32.8M4.5 18H7.5M28.5 18H31.5M8.2 8.2L10.3 10.3M25.7 25.7L27.8 27.8M27.8 8.2L25.7 10.3M10.3 25.7L8.2 27.8"
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Lantern body */}
      <circle
        cx="18"
        cy="18"
        r="7.4"
        fill={LIGHTSOUT_COLORS.tileOnIconCore}
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.5"
      />
      {/* Warm star flame core */}
      <path
        d="M18 13.4L19.5 16.5L22.6 18L19.5 19.5L18 22.6L16.5 19.5L13.4 18L16.5 16.5Z"
        fill={LIGHTSOUT_COLORS.tileOnIcon}
      />
    </svg>
  )
}

/** Unlit garden lantern recessed socket SVG — quiet hollow ring + rest bar. */
function LanternOffIcon() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-[46%] w-[46%]">
      <circle
        cx="18"
        cy="18"
        r="8.4"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.4"
      />
      <path
        d="M13.5 18H22.5"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 14L4 9L9 4"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 20V13C20 10.7909 18.2091 9 16 9H4"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ResetIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M3 12a9 9 0 1 0 3-6.7L3 8"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 3v5h5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function HintIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.7 10.73c.45.36.7.91.7 1.49V15.5h6v-.28c0-.58.25-1.13.7-1.49A6 6 0 0 0 12 3Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function GameLightsOut({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 보드는 클라이언트에서만 생성
  const [state, setState] = useState<GameState | null>(null)
  const [best, setBest] = useState(0)
  const [difficulty, setDifficulty] = useState<LightsOutDifficulty>('easy')
  const [par, setPar] = useState(0)
  const [streak, setStreak] = useState(0)
  const [isNewBest, setIsNewBest] = useState(false)
  const [undoCount, setUndoCount] = useState(0)
  const [hintCell, setHintCell] = useState<CellPos | null>(null)
  const [activeCell, setActiveCell] = useState<CellPos>({ row: 0, col: 0 })
  const [hoverCell, setHoverCell] = useState<CellPos | null>(null)
  const [keyboardFocusActive, setKeyboardFocusActive] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  // Increments each press so the toggled cells' inner span remounts and re-runs
  // its cross-ripple animation exactly once per press.
  const [pressKey, setPressKey] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<GameState | null>(null)
  const initialGridRef = useRef<Grid | null>(null)
  const difficultyRef = useRef<LightsOutDifficulty>('easy')
  const undoStackRef = useRef<UndoSnapshot[]>([])
  // Origin of the last press — drives the ripple's staggered delay.
  const originRef = useRef<CellPos | null>(null)
  const activeCellRef = useRef<CellPos>({ row: 0, col: 0 })
  const bestRef = useRef(0)
  const solvedAtRef = useRef<number>(-Infinity)
  const lastCellPointerAtRef = useRef<number>(-Infinity)
  const confirmTimerRef = useRef<number | null>(null)
  const pendingConfirmRef = useRef<PendingConfirm>(null)

  pendingConfirmRef.current = pendingConfirm
  activeCellRef.current = activeCell

  const clearConfirmTimer = useCallback(() => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
  }, [])

  const dismissConfirm = useCallback(() => {
    clearConfirmTimer()
    setPendingConfirm(null)
  }, [clearConfirmTimer])

  const openConfirm = useCallback(
    (next: Exclude<PendingConfirm, null>) => {
      clearConfirmTimer()
      setPendingConfirm(next)
      confirmTimerRef.current = window.setTimeout(() => {
        confirmTimerRef.current = null
        setPendingConfirm(null)
      }, CONFIRM_TIMEOUT_MS)
    },
    [clearConfirmTimer],
  )

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const startBoard = useCallback(
    (diff: LightsOutDifficulty) => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
        confirmTimerRef.current = null
      }
      difficultyRef.current = diff
      const puzzle = generateLightsOutPuzzle(diff, Math.random)
      initialGridRef.current = cloneGrid(puzzle.grid)
      undoStackRef.current = []
      originRef.current = null
      solvedAtRef.current = -Infinity
      setDifficulty(diff)
      setPar(puzzle.par)
      setUndoCount(0)
      setHintCell(null)
      setHoverCell(null)
      setPendingConfirm(null)
      setIsNewBest(false)
      setPressKey(0)
      commit({ grid: puzzle.grid, moves: 0, solved: false })
    },
    [commit],
  )

  const restart = useCallback(() => {
    startBoard(difficultyRef.current)
  }, [startBoard])

  useEffect(() => {
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    const value = Number.isFinite(stored) && stored > 0 ? stored : 0
    bestRef.current = value
    setBest(value)
  }, [restart, storageKey])

  const handlePress = useCallback(
    (row: number, col: number) => {
      const s = stateRef.current
      if (!s || s.solved) return
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
        confirmTimerRef.current = null
      }
      setPendingConfirm(null)
      setHintCell(null)
      undoStackRef.current.push({
        grid: cloneGrid(s.grid),
        moves: s.moves,
        origin: originRef.current,
      })
      setUndoCount(undoStackRef.current.length)

      const next = press(s, row, col)
      originRef.current = { row, col }
      setPressKey((k) => k + 1)
      commit(next)

      if (next.solved) {
        solvedAtRef.current = Date.now()
        setHoverCell(null)
        setKeyboardFocusActive(false)
        setStreak((n) => n + 1)
        play('win')
        const prevBest = bestRef.current
        if (prevBest === 0 || next.moves < prevBest) {
          setIsNewBest(true)
          bestRef.current = next.moves
          setBest(next.moves)
          localStorage.setItem(storageKey, String(next.moves))
        } else {
          setIsNewBest(false)
        }
        // 개인 기록: 완료 판수 누적(라이츠아웃은 패배 없음 → 항상 승) + 사용 이동 수 분포.
        recordResult(storageKey.replace(/^best:/, ''), { won: true, bucket: next.moves })
      } else {
        // 'flip' is a soft, short tick — fits a light toggling on/off.
        play('flip')
      }
    },
    [commit, play, storageKey],
  )

  // Clear pending confirm timer on unmount.
  useEffect(() => () => clearConfirmTimer(), [clearConfirmTimer])

  // Blur any internal control when solved so keyboard focus never stays trapped behind overlay.
  useEffect(() => {
    if (!state?.solved) return
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active) && !isTypingTarget(active)) {
      active.blur()
    }
  }, [state?.solved])

  const resetSamePuzzleNow = useCallback(() => {
    const init = initialGridRef.current
    if (!init) return
    dismissConfirm()
    undoStackRef.current = []
    originRef.current = null
    setUndoCount(0)
    setHintCell(null)
    setPressKey(0)
    setIsNewBest(false)
    commit({ grid: cloneGrid(init), moves: 0, solved: false })
    play('flip')
  }, [commit, dismissConfirm, play])

  const undo = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved) return
    const snap = undoStackRef.current.pop()
    if (!snap) return
    dismissConfirm()
    setHintCell(null)
    originRef.current = snap.origin
    setUndoCount(undoStackRef.current.length)
    setPressKey(0)
    commit({ grid: snap.grid, moves: snap.moves, solved: false })
    play('flip')
  }, [commit, dismissConfirm, play])

  const requestHint = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved) return
    dismissConfirm()
    const target = getHintCell(s.grid)
    setHintCell(target)
    if (target) {
      setActiveCell(target)
      play('flip')
    }
  }, [dismissConfirm, play])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    if (s.solved || s.moves === 0) {
      startBoard(difficultyRef.current)
      return
    }
    if (pendingConfirmRef.current?.kind === 'new') {
      startBoard(difficultyRef.current)
      return
    }
    openConfirm({ kind: 'new' })
  }, [openConfirm, startBoard])

  const requestReset = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved || s.moves === 0) return
    if (pendingConfirmRef.current?.kind === 'reset') {
      resetSamePuzzleNow()
      return
    }
    openConfirm({ kind: 'reset' })
  }, [openConfirm, resetSamePuzzleNow])

  const requestDifficulty = useCallback(
    (d: LightsOutDifficulty) => {
      if (d === difficultyRef.current) {
        dismissConfirm()
        return
      }
      const s = stateRef.current
      if (!s || s.solved || s.moves === 0) {
        startBoard(d)
        return
      }
      if (pendingConfirmRef.current?.kind === 'difficulty' && pendingConfirmRef.current.difficulty === d) {
        startBoard(d)
        return
      }
      openConfirm({ kind: 'difficulty', difficulty: d })
    },
    [dismissConfirm, openConfirm, startBoard],
  )

  const confirmPendingAction = useCallback(() => {
    const p = pendingConfirmRef.current
    if (!p) return
    if (p.kind === 'new') startBoard(difficultyRef.current)
    else if (p.kind === 'reset') resetSamePuzzleNow()
    else startBoard(p.difficulty)
  }, [resetSamePuzzleNow, startBoard])

  const moveFocus = useCallback((dr: number, dc: number) => {
    const cur = activeCellRef.current
    const nr = Math.max(0, Math.min(SIZE - 1, cur.row + dr))
    const nc = Math.max(0, Math.min(SIZE - 1, cur.col + dc))
    setActiveCell({ row: nr, col: nc })
    setKeyboardFocusActive(true)
    const nextEl = rootRef.current?.querySelector<HTMLElement>(
      `[data-testid="lightsout-board"] [data-row="${nr}"][data-col="${nc}"]`,
    )
    nextEl?.focus()
  }, [])

  // Global keyboard shortcuts & arrow navigation — guarded for modifiers, IME, repeat, typing targets, external controls, solved.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (!stateRef.current) return

      const k = e.key
      if (k === 'Escape') {
        if (pendingConfirmRef.current) {
          e.preventDefault()
          dismissConfirm()
        } else {
          setHintCell(null)
          setKeyboardFocusActive(false)
        }
        return
      }

      if (stateRef.current.solved) return

      const inBoard =
        e.target instanceof Element && e.target.closest('[data-testid="lightsout-board"]') !== null
      const externalInteractive =
        !inBoard &&
        e.target instanceof Element &&
        e.target.closest('button, a, [role="button"], summary') !== null
      if (externalInteractive) return

      if (k === 'ArrowUp') {
        e.preventDefault()
        moveFocus(-1, 0)
      } else if (k === 'ArrowDown') {
        e.preventDefault()
        moveFocus(1, 0)
      } else if (k === 'ArrowLeft') {
        e.preventDefault()
        moveFocus(0, -1)
      } else if (k === 'ArrowRight') {
        e.preventDefault()
        moveFocus(0, 1)
      } else if (k === 'u' || k === 'U') {
        e.preventDefault()
        undo()
      } else if (k === 'r' || k === 'R') {
        e.preventDefault()
        requestReset()
      } else if (k === 'h' || k === 'H') {
        e.preventDefault()
        requestHint()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dismissConfirm, moveFocus, requestHint, requestReset, undo])

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const onCellPointerDown = useCallback(
    (r: number, c: number, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (stateRef.current?.solved) return
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastCellPointerAtRef.current = Date.now()
      setActiveCell({ row: r, col: c })
      setKeyboardFocusActive(false)
      handlePress(r, c)
    },
    [handlePress],
  )

  const onCellPointerEnd = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.isPrimary === false) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    lastCellPointerAtRef.current = Date.now()
  }, [])

  const onCellClick = useCallback(
    (r: number, c: number, e: ReactMouseEvent<HTMLButtonElement>) => {
      if (stateRef.current?.solved) return
      if (e.detail > 0) {
        e.currentTarget.blur()
        if (Date.now() - lastCellPointerAtRef.current < POINTER_COMPAT_CLICK_MS) return
      }
      setActiveCell({ row: r, col: c })
      handlePress(r, c)
    },
    [handlePress],
  )

  const onCellKeyDown = useCallback(
    (r: number, c: number, e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (e.defaultPrevented || e.nativeEvent.isComposing || e.repeat) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (stateRef.current?.solved) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setActiveCell({ row: r, col: c })
        setKeyboardFocusActive(true)
        handlePress(r, c)
      }
    },
    [handlePress],
  )

  const onSolvedPlayAgain = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - solvedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      startBoard(difficultyRef.current)
    },
    [startBoard],
  )

  const onSolvedNextDifficulty = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - solvedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      const nextDiff = NEXT_DIFFICULTY[difficultyRef.current]
      if (nextDiff) startBoard(nextDiff)
    },
    [startBoard],
  )

  const litCount = useMemo(() => (state ? countLit(state.grid) : 0), [state])
  const isLowLit = state !== null && !state.solved && litCount > 0 && litCount <= LOW_LIT_THRESHOLD

  const previewOrigin = state?.solved ? null : hoverCell ?? (keyboardFocusActive ? activeCell : null)
  const previewSet = useMemo(() => {
    const s = new Set<string>()
    if (!previewOrigin) return s
    for (const [rr, cc] of crossCells(previewOrigin.row, previewOrigin.col)) {
      s.add(`${rr},${cc}`)
    }
    return s
  }, [previewOrigin])

  const hintMode = state?.solved ? 'solved' : hintCell ? 'hint' : 'playing'
  const hintCopy = statusHintCopy(hintMode)
  const hint = (
    <>
      <span className="sm:hidden">{hintCopy.mobile}</span>
      <span className="hidden sm:inline">{hintCopy.desktop}</span>
    </>
  )

  const bestDisplay = best > 0 ? best : '—'
  const stats = [
    { label: 'Lit', value: litCount, testId: 'lit' },
    { label: 'Moves', value: state?.moves ?? 0, testId: 'moves' },
    { label: 'Par', value: par > 0 ? par : '—', testId: 'par' },
    { label: 'Best', value: bestDisplay, testId: 'best' },
  ]

  const boardFrameStyle: CSSProperties = {
    backgroundColor: LIGHTSOUT_COLORS.boardFrameBg,
    border: `3px solid ${LIGHTSOUT_COLORS.boardOuterBorder}`,
    boxShadow: `0 5px 0 ${LIGHTSOUT_COLORS.boardShadow}`,
  }

  const difficultyBar = (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl border p-0.5 sm:p-1"
      style={{
        backgroundColor: LIGHTSOUT_COLORS.segmentTrackBg,
        borderColor: LIGHTSOUT_COLORS.segmentBorder,
      }}
      role="group"
      aria-label="Difficulty"
    >
      {DIFFICULTIES.map((d) => {
        const cfg = DIFFICULTY_CONFIGS[d]
        const active = difficulty === d
        const isPending = pendingConfirm?.kind === 'difficulty' && pendingConfirm.difficulty === d
        return (
          <button
            key={d}
            type="button"
            data-testid={`lightsout-diff-${d}`}
            onClick={(e) => {
              blurOnPointer(e)
              requestDifficulty(d)
            }}
            aria-pressed={active}
            className="btn-press lo-focus h-11 rounded-lg px-2 text-xs font-extrabold tracking-wide sm:text-sm"
            style={{
              backgroundColor: active
                ? LIGHTSOUT_COLORS.segmentActiveBg
                : isPending
                  ? LIGHTSOUT_COLORS.confirmBg
                  : LIGHTSOUT_COLORS.segmentInactiveBg,
              color: active
                ? LIGHTSOUT_COLORS.segmentActiveInk
                : isPending
                  ? LIGHTSOUT_COLORS.confirmInk
                  : LIGHTSOUT_COLORS.segmentInactiveInk,
              border: active
                ? `2px solid ${LIGHTSOUT_COLORS.segmentActiveBg}`
                : isPending
                  ? `2px solid ${LIGHTSOUT_COLORS.confirmBorder}`
                  : `1px solid ${LIGHTSOUT_COLORS.segmentBorder}`,
            }}
          >
            {cfg.label}
          </button>
        )
      })}
    </div>
  )

  if (!state) {
    return (
      <div ref={rootRef} data-lightsout-root className="w-full">
        <style>{LIGHTSOUT_STYLE}</style>
        <GameShell
          compactHeader
          readableLabels
          maxWidthClassName="max-w-[736px]"
          stats={stats}
          onNewGame={requestNewGame}
          newGameLabel="New"
          newGameVariant="ghost"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          hint={hint}
        >
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(0,432px)_minmax(0,1fr)] md:items-start md:gap-5">
            <div className="md:col-start-2 md:row-start-1">{difficultyBar}</div>
            <div
              className="mx-auto w-[min(100%,300px)] min-[380px]:w-[min(100%,332px)] rounded-2xl p-2 md:col-start-1 md:row-span-4 md:row-start-1 md:w-full md:p-2.5"
              style={boardFrameStyle}
            >
              <div
                className="aspect-square w-full rounded-xl"
                style={{ backgroundColor: LIGHTSOUT_COLORS.tileOffBg }}
                data-testid="lightsout-loading"
              />
            </div>
          </div>
        </GameShell>
      </div>
    )
  }

  const origin = originRef.current
  const rippleActive = pressKey > 0 && !reducedRef.current
  const rating = evaluateParRating(state.moves, par)
  const nextDiffLabel = nextDifficultyCta(difficulty)

  const confirmText =
    pendingConfirm?.kind === 'new'
      ? 'Start a fresh puzzle?'
      : pendingConfirm?.kind === 'reset'
        ? 'Reset this board to 0 moves?'
        : pendingConfirm?.kind === 'difficulty'
          ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}?`
          : ''

  return (
    <div
      ref={rootRef}
      data-lightsout-root
      data-low-lit={isLowLit ? 'true' : undefined}
      className="w-full"
    >
      <style>{LIGHTSOUT_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[736px]"
        stats={stats}
        onNewGame={requestNewGame}
        newGameLabel={pendingConfirm?.kind === 'new' ? 'Confirm?' : 'New'}
        newGameVariant="ghost"
        newGameDisabled={state.solved}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="grid grid-cols-1 gap-1.5 sm:gap-2.5 md:grid-cols-[minmax(0,432px)_minmax(0,1fr)] md:grid-rows-[auto_auto_auto_1fr] md:items-start md:gap-x-5 md:gap-y-3">
          {/* Difficulty 3-tier selector: top on mobile, top of right column on desktop */}
          <div className="md:col-start-2 md:row-start-1">{difficultyBar}</div>

          {/* 5×5 Garden Lantern Board: centered on mobile, full left column on desktop */}
          <div
            className="anim-board-in relative mx-auto w-[min(100%,300px)] min-[380px]:w-[min(100%,332px)] rounded-2xl p-2 sm:p-2.5 md:col-start-1 md:row-span-4 md:row-start-1 md:w-full md:p-3"
            style={boardFrameStyle}
          >
            {/* UX #8 inline confirm banner overlaid on board — 0px CLS */}
            {pendingConfirm && !state.solved && (
              <div
                role="alert"
                data-testid="lightsout-confirm-bar"
                className="absolute inset-x-2 top-2 z-30 flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1.5 shadow-md"
                style={{
                  backgroundColor: LIGHTSOUT_COLORS.confirmBg,
                  borderColor: LIGHTSOUT_COLORS.confirmBorder,
                  color: LIGHTSOUT_COLORS.confirmInk,
                }}
              >
                <span className="text-xs font-extrabold sm:text-sm">{confirmText}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="lightsout-confirm-cancel"
                    onClick={(e) => {
                      blurOnPointer(e)
                      dismissConfirm()
                    }}
                    className="btn-press lo-focus lo-secondary-btn min-h-11 rounded-lg px-2.5 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="lightsout-confirm-yes"
                    onClick={(e) => {
                      blurOnPointer(e)
                      confirmPendingAction()
                    }}
                    className="btn-press lo-focus min-h-11 rounded-lg px-3 text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor: LIGHTSOUT_COLORS.confirmActionBg,
                      color: LIGHTSOUT_COLORS.confirmActionInk,
                    }}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}

            <div
              className="relative grid aspect-square w-full grid-rows-5 gap-1.5 sm:gap-2"
              data-testid="lightsout-board"
              role="grid"
              aria-label="Lights Out board"
              onPointerLeave={() => setHoverCell(null)}
            >
              {state.grid.map((row, r) => (
                <div key={r} role="row" className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {row.map((on, c) => {
                    const inCross =
                      rippleActive &&
                      origin != null &&
                      crossCells(origin.row, origin.col).some(([rr, cc]) => rr === r && cc === c)
                    const delay =
                      inCross && origin
                        ? (Math.abs(r - origin.row) + Math.abs(c - origin.col)) * RIPPLE_STEP
                        : 0

                    const isHint = hintCell?.row === r && hintCell?.col === c
                    const inPreview = previewSet.has(`${r},${c}`)
                    const isPreviewOrigin =
                      previewOrigin !== null && previewOrigin.row === r && previewOrigin.col === c
                    const isTabTarget =
                      !state.solved && activeCell.row === r && activeCell.col === c

                    const tileStyle: CSSProperties = {
                      backgroundColor: on ? LIGHTSOUT_COLORS.tileOnBg : LIGHTSOUT_COLORS.tileOffBg,
                      border: `2px solid ${
                        isHint
                          ? LIGHTSOUT_COLORS.hintRing
                          : on
                            ? LIGHTSOUT_COLORS.tileOnBorder
                            : LIGHTSOUT_COLORS.tileOffBorder
                      }`,
                      boxShadow: on
                        ? `0 3px 0 ${LIGHTSOUT_COLORS.tileOnShadow}`
                        : `inset 0 2px 0 ${LIGHTSOUT_COLORS.boardFrameBg}`,
                    }

                    return (
                      <div key={`${r},${c}`} role="gridcell" className="aspect-square w-full">
                        <button
                          type="button"
                          tabIndex={isTabTarget ? 0 : -1}
                          data-testid="lightsout-cell"
                          data-row={r}
                          data-col={c}
                          data-on={on}
                          data-hint={isHint ? 'true' : undefined}
                          data-preview={inPreview ? 'true' : undefined}
                          aria-label={`Light row ${r + 1}, column ${c + 1}: ${on ? 'on' : 'off'}${isHint ? ', hint' : ''}`}
                          aria-pressed={on}
                          onPointerDown={(e) => onCellPointerDown(r, c, e)}
                          onPointerUp={onCellPointerEnd}
                          onPointerCancel={onCellPointerEnd}
                          onClick={(e) => onCellClick(r, c, e)}
                          onKeyDown={(e) => onCellKeyDown(r, c, e)}
                          onPointerEnter={(e) => {
                            if (e.pointerType === 'mouse' && !stateRef.current?.solved) {
                              setHoverCell({ row: r, col: c })
                            }
                          }}
                          onFocus={() => {
                            if (!stateRef.current?.solved) {
                              setActiveCell({ row: r, col: c })
                              if (Date.now() - lastCellPointerAtRef.current >= POINTER_COMPAT_CLICK_MS) {
                                setKeyboardFocusActive(true)
                              }
                            }
                          }}
                          onBlur={(e) => {
                            const nextTarget = e.relatedTarget
                            const stillInBoard =
                              nextTarget instanceof Element &&
                              nextTarget.closest('[data-testid="lightsout-board"]') !== null
                            if (!stillInBoard) setKeyboardFocusActive(false)
                          }}
                          className="btn-press lo-tile relative h-full w-full cursor-pointer rounded-xl p-0 transition-transform"
                          style={tileStyle}
                        >
                          <span
                            key={inCross ? `p${pressKey}` : 'idle'}
                            className="lo-ripple-el flex h-full w-full items-center justify-center rounded-[10px] transition-colors duration-150"
                            style={
                              inCross
                                ? { animation: 'lo-ripple 240ms ease-out', animationDelay: `${delay}ms` }
                                : undefined
                            }
                          >
                            {on ? <LanternOnIcon /> : <LanternOffIcon />}
                          </span>

                          {/* Cross (+) impact preview ring */}
                          {inPreview && !isHint && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-[2px] rounded-[9px]"
                              style={{
                                border: isPreviewOrigin
                                  ? `2.5px solid ${LIGHTSOUT_COLORS.previewRing}`
                                  : `2px dashed ${LIGHTSOUT_COLORS.previewRing}`,
                              }}
                            />
                          )}

                          {/* Hint double dashed ring + crisp badge */}
                          {isHint && (
                            <>
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-[3px] rounded-[8px] border-2 border-dashed"
                                style={{ borderColor: LIGHTSOUT_COLORS.hintRing }}
                              />
                              <span
                                aria-hidden="true"
                                data-testid="lightsout-hint-badge"
                                className="pointer-events-none absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold leading-none"
                                style={{
                                  backgroundColor: LIGHTSOUT_COLORS.hintBadgeBg,
                                  color: LIGHTSOUT_COLORS.hintBadgeInk,
                                }}
                              >
                                ★
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}

              {/* Garden Paper Cozy Solved Overlay — GameOverlay.tsx untouched */}
              <GameOverlay
                show={state.solved}
                variant="win"
                title="Lights out!"
                testId="game-over"
                tone="cozy"
                compact
                keepSeat
                quietNext
              >
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span
                    data-testid="lightsout-par-rating"
                    className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                    style={
                      rating.tier === 'perfect'
                        ? {
                            backgroundColor: LIGHTSOUT_COLORS.badgePerfectBg,
                            color: LIGHTSOUT_COLORS.badgePerfectInk,
                          }
                        : rating.tier === 'great'
                          ? {
                              backgroundColor: LIGHTSOUT_COLORS.badgeGreatBg,
                              color: LIGHTSOUT_COLORS.badgeGreatInk,
                            }
                          : {
                              backgroundColor: LIGHTSOUT_COLORS.badgeClearedBg,
                              color: LIGHTSOUT_COLORS.badgeClearedInk,
                              border: `1px solid ${LIGHTSOUT_COLORS.badgeClearedBorder}`,
                            }
                    }
                  >
                    {rating.label}
                  </span>
                  {isNewBest && (
                    <span
                      data-testid="lightsout-new-best-badge"
                      className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                      style={{
                        backgroundColor: LIGHTSOUT_COLORS.badgeBestBg,
                        color: LIGHTSOUT_COLORS.badgeBestInk,
                      }}
                    >
                      New best!
                    </span>
                  )}
                </div>
                <p
                  data-testid="lightsout-solved-summary"
                  className="text-sm font-bold tabular-nums sm:text-base"
                  style={{ color: LIGHTSOUT_COLORS.inkDeep }}
                >
                  {DIFFICULTY_CONFIGS[difficulty].label} · {state.moves}{' '}
                  {state.moves === 1 ? 'move' : 'moves'} · Par {par}
                  {streak > 0 ? ` · Streak ×${streak}` : ''}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <GameButton
                    onClick={onSolvedPlayAgain}
                    data-testid="lightsout-play-again-btn"
                    className="lo-primary-btn lo-focus min-h-11 px-4 py-2 text-sm font-extrabold"
                  >
                    Play again
                  </GameButton>
                  {nextDiffLabel && (
                    <GameButton
                      variant="ghost"
                      onClick={onSolvedNextDifficulty}
                      data-testid="lightsout-next-difficulty-btn"
                      className="lo-secondary-btn lo-focus min-h-11 px-3.5 py-2 text-sm font-bold"
                    >
                      {nextDiffLabel}
                    </GameButton>
                  )}
                </div>
              </GameOverlay>
            </div>
          </div>

          {/* Desktop-only Status Card: Par · Lit · Streak (fills right column cleanly on 1440x900) */}
          <div
            data-testid="lightsout-desktop-status"
            className="hidden rounded-xl border-2 p-3 md:col-start-2 md:row-start-2 md:grid md:grid-cols-3 md:gap-2"
            style={{
              backgroundColor: LIGHTSOUT_COLORS.panelBg,
              borderColor: LIGHTSOUT_COLORS.panelBorder,
              color: LIGHTSOUT_COLORS.inkDeep,
            }}
          >
            <div className="flex flex-col items-center rounded-lg px-2 py-1.5" style={{ backgroundColor: LIGHTSOUT_COLORS.paperBg }}>
              <span className="text-xs font-bold uppercase tracking-wide" style={{ color: LIGHTSOUT_COLORS.inkSoft }}>
                Par
              </span>
              <span className="text-lg font-extrabold tabular-nums">{par}</span>
            </div>
            <div
              className="flex flex-col items-center rounded-lg px-2 py-1.5"
              style={{
                backgroundColor: isLowLit ? LIGHTSOUT_COLORS.litLowBg : LIGHTSOUT_COLORS.paperBg,
                color: isLowLit ? LIGHTSOUT_COLORS.litLowInk : LIGHTSOUT_COLORS.inkDeep,
              }}
            >
              <span
                className="text-xs font-bold uppercase tracking-wide"
                style={{ color: isLowLit ? LIGHTSOUT_COLORS.litLowInk : LIGHTSOUT_COLORS.inkSoft }}
              >
                Lit
              </span>
              <span className="text-lg font-extrabold tabular-nums">{litCount}</span>
            </div>
            <div className="flex flex-col items-center rounded-lg px-2 py-1.5" style={{ backgroundColor: LIGHTSOUT_COLORS.paperBg }}>
              <span className="text-xs font-bold uppercase tracking-wide" style={{ color: LIGHTSOUT_COLORS.inkSoft }}>
                Streak
              </span>
              <span data-testid="lightsout-streak" className="text-lg font-extrabold tabular-nums">
                {streak}
              </span>
            </div>
          </div>

          {/* 1-row Action Toolbar: Undo · Reset · Hint */}
          <div
            className="grid grid-cols-3 gap-1.5 md:col-start-2 md:row-start-3"
            role="group"
            aria-label="Board tools"
          >
            <button
              type="button"
              data-testid="lightsout-undo-btn"
              onClick={(e) => {
                blurOnPointer(e)
                undo()
              }}
              disabled={state.solved || undoCount === 0}
              aria-label="Undo"
              className="btn-press lo-focus lo-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
              style={{
                backgroundColor:
                  state.solved || undoCount === 0
                    ? LIGHTSOUT_COLORS.btnDisabledBg
                    : LIGHTSOUT_COLORS.btnBg,
                borderColor:
                  state.solved || undoCount === 0
                    ? LIGHTSOUT_COLORS.btnDisabledBorder
                    : LIGHTSOUT_COLORS.btnBorder,
                color:
                  state.solved || undoCount === 0
                    ? LIGHTSOUT_COLORS.btnDisabledInk
                    : LIGHTSOUT_COLORS.btnInk,
              }}
            >
              <UndoIcon />
              <span>Undo</span>
            </button>

            <button
              type="button"
              data-testid="lightsout-reset-btn"
              onClick={(e) => {
                blurOnPointer(e)
                requestReset()
              }}
              disabled={state.solved || state.moves === 0}
              aria-label="Reset current board"
              className="btn-press lo-focus lo-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
              style={{
                backgroundColor:
                  state.solved || state.moves === 0
                    ? LIGHTSOUT_COLORS.btnDisabledBg
                    : pendingConfirm?.kind === 'reset'
                      ? LIGHTSOUT_COLORS.confirmBg
                      : LIGHTSOUT_COLORS.btnBg,
                borderColor:
                  state.solved || state.moves === 0
                    ? LIGHTSOUT_COLORS.btnDisabledBorder
                    : pendingConfirm?.kind === 'reset'
                      ? LIGHTSOUT_COLORS.confirmBorder
                      : LIGHTSOUT_COLORS.btnBorder,
                color:
                  state.solved || state.moves === 0
                    ? LIGHTSOUT_COLORS.btnDisabledInk
                    : pendingConfirm?.kind === 'reset'
                      ? LIGHTSOUT_COLORS.confirmInk
                      : LIGHTSOUT_COLORS.btnInk,
              }}
            >
              <ResetIcon />
              <span>{pendingConfirm?.kind === 'reset' ? 'Confirm?' : 'Reset'}</span>
            </button>

            <button
              type="button"
              data-testid="lightsout-hint-btn"
              onClick={(e) => {
                blurOnPointer(e)
                requestHint()
              }}
              disabled={state.solved}
              aria-label="Hint"
              className="btn-press lo-focus lo-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
              style={{
                backgroundColor: state.solved
                  ? LIGHTSOUT_COLORS.btnDisabledBg
                  : LIGHTSOUT_COLORS.btnBg,
                borderColor: state.solved
                  ? LIGHTSOUT_COLORS.btnDisabledBorder
                  : LIGHTSOUT_COLORS.btnBorder,
                color: state.solved ? LIGHTSOUT_COLORS.btnDisabledInk : LIGHTSOUT_COLORS.btnInk,
              }}
            >
              <HintIcon />
              <span>Hint</span>
            </button>
          </div>

          {/* Desktop-only Keyboard Legend (hidden on mobile; zero 'Tap' copy) */}
          <div
            className="hidden rounded-xl border px-3 py-2 text-xs leading-relaxed sm:block md:col-start-2 md:row-start-4"
            style={{
              backgroundColor: LIGHTSOUT_COLORS.panelBg,
              borderColor: LIGHTSOUT_COLORS.panelBorder,
              color: LIGHTSOUT_COLORS.inkSoft,
            }}
          >
            <p className="font-bold" style={{ color: LIGHTSOUT_COLORS.inkDeep }}>
              Keyboard shortcuts
            </p>
            <p className="mt-0.5">
              Arrows move · Space/Enter flip · U undo · R reset · H hint · Esc dismiss
            </p>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
