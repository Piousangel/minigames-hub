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
  clueEquals,
  colFilledClue,
  EMPTY,
  FILLED,
  findMistakes,
  isSolved,
  MARKED,
  rowFilledClue,
  setCell,
  type Cell,
  type Difficulty,
  type NonogramState,
} from '@/lib/games/nonogram/engine'
import {
  applyAutoX,
  BEGINNER_RULE_COPY,
  countProgress,
  createCuratedGame,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  dragSpanLength,
  findHintCell,
  matchLineClues,
  NEXT_DIFFICULTY,
  nextDifficultyCta,
  NONOGRAM_COLORS,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  puzzleRevealColor,
  statusHintCopy,
  TOAST_DURATION_MS,
  type GardenPuzzleSpec,
} from '@/lib/games/nonogram/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

type Mode = 'fill' | 'mark'
type CellPos = { r: number; c: number }
type ToastState = { id: number; tone: 'ok' | 'warn' | 'info'; message: string } | null
type PendingConfirm = { kind: 'new' } | { kind: 'difficulty'; difficulty: Difficulty } | null

function fmtTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function cloneGrid(grid: Cell[][]): Cell[][] {
  return grid.map((row) => [...row])
}

type BestTimes = Partial<Record<Difficulty, number>>

function loadBest(storageKey: string): BestTimes {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object') return parsed as BestTimes
  } catch {
    /* ignore malformed storage */
  }
  return {}
}

// Component-scoped Garden Paper Board styling — zero globals.css edits, zero hardcoded hex/rgba.
const SCOPED_CSS = `
@keyframes nono-pop {
  0% { transform: scale(0.62); }
  65% { transform: scale(1.08); }
  100% { transform: scale(1); }
}
@keyframes nono-reveal {
  0% { transform: scale(0.84); opacity: 0.72; }
  100% { transform: scale(1); opacity: 1; }
}
.nono-cell-pop { animation: nono-pop 160ms ease-out; }
.nono-cell-reveal { animation: nono-reveal 320ms ease-out both; }
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-nonogram-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-nonogram-root]) > h1.garden-page-title {
    margin-bottom: 0.1875rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-nonogram-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.1875rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-nonogram-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-nonogram-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-nonogram-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-nonogram-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-nonogram-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-nonogram-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-nonogram-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-nonogram-root] [data-testid="game-shell-header"] button {
  border-color: ${NONOGRAM_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${NONOGRAM_COLORS.pillBg};
  color: ${NONOGRAM_COLORS.inkDeep};
}
[data-nonogram-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 5px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-nonogram-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${NONOGRAM_COLORS.inkSoft};
}
[data-nonogram-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 48px; }
[data-nonogram-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 48px; }
[data-nonogram-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 44px; }
[data-nonogram-root] [data-testid="time"].anim-pulse {
  animation: none;
}
[data-nonogram-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 46px;
  height: 2.75rem;
  padding-inline: 8px;
  font-size: 0.75rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-nonogram-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.625rem;
    gap: 0.5rem;
  }
  [data-nonogram-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-nonogram-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-nonogram-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-nonogram-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.75rem;
  }
  [data-nonogram-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 72px; }
  [data-nonogram-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 72px; }
  [data-nonogram-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 66px; }
  [data-nonogram-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 64px;
    padding-inline: 12px;
    font-size: 0.875rem;
  }
}
[data-nonogram-root] [data-testid="game-shell-header"] button:disabled,
[data-nonogram-root] .nono-tool-btn:disabled {
  opacity: 1;
  background-color: ${NONOGRAM_COLORS.btnDisabledBg};
  border-color: ${NONOGRAM_COLORS.btnDisabledBorder};
  border-width: 1.5px;
  border-style: solid;
  color: ${NONOGRAM_COLORS.btnDisabledInk};
  font-weight: 600;
  box-shadow: none;
  cursor: not-allowed;
}
[data-nonogram-root] .nono-focus:focus-visible,
[data-nonogram-root] .nono-cell:focus-visible,
[data-nonogram-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${NONOGRAM_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 4;
}
[data-nonogram-root] .nono-primary-btn {
  background-color: ${NONOGRAM_COLORS.primaryBtnBg};
  color: ${NONOGRAM_COLORS.primaryBtnInk};
  border: 2px solid ${NONOGRAM_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${NONOGRAM_COLORS.primaryBtnShadow};
}
[data-nonogram-root] .nono-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-nonogram-root] .nono-secondary-btn {
  border: 2px solid ${NONOGRAM_COLORS.btnBorder};
  background-color: ${NONOGRAM_COLORS.btnBg};
  color: ${NONOGRAM_COLORS.btnInk};
}
[data-nonogram-root] [data-overlay-shield="true"],
[data-nonogram-root] [data-overlay-shield="true"] * {
  pointer-events: none !important;
}
[data-nonogram-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${NONOGRAM_COLORS.overlayBackdrop};
  border-radius: 1rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-nonogram-root] [data-overlay-panel] {
  width: 100%;
  max-width: 23.5rem;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: auto;
  gap: 0.375rem;
  padding: 0.625rem 0.75rem;
}
[data-nonogram-root] [data-overlay-panel] > p:first-child {
  font-size: 1.25rem;
  line-height: 1.2;
}
[data-nonogram-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-nonogram-root] [data-testid="overlay-goal-hint"] {
  color: ${NONOGRAM_COLORS.overlayGoalInk};
  font-size: 0.8125rem;
  line-height: 1.25;
}
[data-nonogram-root] [data-testid="overlay-next-game"] {
  color: ${NONOGRAM_COLORS.ink};
}
[data-nonogram-root] > div > p {
  margin-top: 0.1875rem;
  font-size: 0.6875rem;
  line-height: 1.2;
  color: ${NONOGRAM_COLORS.inkSoft};
}
@media (min-width: 640px) {
  [data-nonogram-root] > div > p {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-nonogram-root] .nono-cell-pop,
  [data-nonogram-root] .nono-cell-reveal,
  [data-nonogram-root] .anim-board-in,
  [data-nonogram-root] .anim-pulse {
    animation: none !important;
    transition: none !important;
  }
}
`

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16 9l5 6M21 9l-5 6"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="6" y="4" width="4" height="16" rx="1.2" fill="currentColor" />
      <rect x="14" y="4" width="4" height="16" rx="1.2" fill="currentColor" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M7 4.8L19 12L7 19.2V4.8Z" fill="currentColor" />
    </svg>
  )
}

function FillIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" />
    </svg>
  )
}

function MarkIcon({ className }: { className?: string }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className ?? 'shrink-0'}
    >
      <path
        d="M6 6l12 12M18 6L6 18"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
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

function AutoXIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M5 12l4 4L19 6"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15 15l5 5M20 15l-5 5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="M8.5 12.2l2.3 2.3 4.8-5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
    </svg>
  )
}

function WrongCellOverlay() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <path
        d="M-2 10L10 -2M2 24L24 2M14 26L26 14"
        stroke={NONOGRAM_COLORS.cellWrongInk}
        strokeWidth="1.6"
        strokeOpacity="0.45"
      />
      <path
        d="M12 6.5V13.2"
        stroke={NONOGRAM_COLORS.cellWrongInk}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17.2" r="1.5" fill={NONOGRAM_COLORS.cellWrongInk} />
    </svg>
  )
}

/** Mini colored pixel-art preview shown inside the Solved overlay card. */
function MiniArtworkPreview({ puzzle }: { puzzle: GardenPuzzleSpec }) {
  const size = puzzle.art.length
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width="48"
      height="48"
      aria-hidden="true"
      data-testid="nonogram-reveal-preview"
      className="shrink-0 rounded-lg border-2 p-1"
      style={{
        backgroundColor: NONOGRAM_COLORS.cellEmptyBg,
        borderColor: NONOGRAM_COLORS.boardOuterBorder,
      }}
    >
      {puzzle.art.map((row, r) =>
        [...row].map((ch, c) => {
          const fill = puzzleRevealColor(puzzle, r, c)
          if (!fill) return null
          return (
            <rect
              key={`${r}-${c}`}
              x={c + 0.06}
              y={r + 0.06}
              width={0.88}
              height={0.88}
              rx={0.14}
              fill={fill}
            />
          )
        }),
      )}
    </svg>
  )
}

export function GameNonogram({ storageKey }: { storageKey: string }) {
  // SSR-safe: puzzle is generated on the client only, after mount.
  const [state, setState] = useState<NonogramState | null>(null)
  const [puzzle, setPuzzle] = useState<GardenPuzzleSpec | null>(null)
  const [mode, setMode] = useState<Mode>('fill')
  const [autoX, setAutoX] = useState(true)
  const [solved, setSolved] = useState(false)
  const [viewingPicture, setViewingPicture] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [hover, setHover] = useState<CellPos | null>(null)
  const [activeCell, setActiveCell] = useState<CellPos>({ r: 0, c: 0 })
  const [keyboardFocusActive, setKeyboardFocusActive] = useState(false)
  const [dragCount, setDragCount] = useState(0)

  const [difficulty, setDifficulty] = useState<Difficulty>('easy')
  const [genKey, setGenKey] = useState(0)
  const [best, setBest] = useState<BestTimes>({})
  const [isNewBest, setIsNewBest] = useState(false)
  // On-demand answer check (no live mistake counter — that leaked the answer).
  const [checks, setChecks] = useState(0)
  const [wrongCells, setWrongCells] = useState<ReadonlySet<string>>(() => new Set())
  const [hintCell, setHintCell] = useState<CellPos | null>(null)
  const [undoCount, setUndoCount] = useState(0)
  const [toast, setToast] = useState<ToastState>(null)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [overlayShielded, setOverlayShielded] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  // Refs for reading latest values inside pointer / keyboard / timer handlers.
  const rootRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<NonogramState | null>(null)
  const puzzleIdRef = useRef<string | null>(null)
  const modeRef = useRef<Mode>('fill')
  const autoXRef = useRef(true)
  const solvedRef = useRef(false)
  const pausedRef = useRef(false)
  const bestRef = useRef<BestTimes>({})
  const runningStartRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef<number>(0)
  const draggingRef = useRef(false)
  const pendingRef = useRef<{ r: number; c: number; value: Cell } | null>(null)
  const dragValueRef = useRef<Cell>(EMPTY)
  const strokeStartGridRef = useRef<Cell[][] | null>(null)
  const strokeChangedRef = useRef(false)
  const strokeStartCellRef = useRef<CellPos | null>(null)
  const strokeCellsRef = useRef<Set<string>>(new Set())
  const undoStackRef = useRef<Cell[][][]>([])
  const boardRef = useRef<HTMLDivElement | null>(null)
  const activeCellRef = useRef<CellPos>({ r: 0, c: 0 })
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const overlayShieldedRef = useRef(false)
  const toastTimerRef = useRef<number | null>(null)
  const toastSeqRef = useRef(0)
  const hintTimerRef = useRef<number | null>(null)
  const lastCellPointerAtRef = useRef<number>(-Infinity)
  const solvedAtRef = useRef<number>(-Infinity)
  const checksRef = useRef(0)

  activeCellRef.current = activeCell
  pendingConfirmRef.current = pendingConfirm
  bestRef.current = best
  checksRef.current = checks

  const clearOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    overlayShieldedRef.current = false
    setOverlayShielded(false)
  }, [])

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
  }, [])

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = null
    }
  }, [])

  const showToast = useCallback(
    (tone: 'ok' | 'warn' | 'info', message: string) => {
      clearToastTimer()
      const id = ++toastSeqRef.current
      setToast({ id, tone, message })
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null
        setToast((cur) => (cur?.id === id ? null : cur))
      }, TOAST_DURATION_MS)
    },
    [clearToastTimer],
  )

  const dismissToast = useCallback(() => {
    clearToastTimer()
    setToast(null)
  }, [clearToastTimer])

  /** Idempotent wall-clock accumulator: calling multiple times never double-counts elapsed time. */
  const flushElapsed = useCallback((): number => {
    if (runningStartRef.current !== null) {
      accumulatedMsRef.current += Math.max(0, Date.now() - runningStartRef.current)
      runningStartRef.current = null
    }
    return accumulatedMsRef.current
  }, [])

  const commit = useCallback((next: NonogramState) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Cleanup all timers on unmount.
  useEffect(
    () => () => {
      clearOverlayShield()
      clearToastTimer()
      clearHintTimer()
    },
    [clearHintTimer, clearOverlayShield, clearToastTimer],
  )

  // Load persisted best times once.
  useEffect(() => {
    setBest(loadBest(storageKey))
  }, [storageKey])

  // Generate a curated garden puzzle on the client whenever difficulty or genKey changes.
  useEffect(() => {
    clearOverlayShield()
    clearToastTimer()
    clearHintTimer()
    setState(null)
    stateRef.current = null
    runningStartRef.current = null
    accumulatedMsRef.current = 0
    let cancelled = false
    const id = window.setTimeout(() => {
      if (cancelled) return
      const { puzzle: nextPuzzle, state: g } = createCuratedGame(
        difficulty,
        Math.random,
        puzzleIdRef.current,
      )
      puzzleIdRef.current = nextPuzzle.id
      accumulatedMsRef.current = 0
      runningStartRef.current = Date.now()
      solvedRef.current = false
      pausedRef.current = false
      undoStackRef.current = []
      strokeStartGridRef.current = null
      strokeChangedRef.current = false
      draggingRef.current = false
      pendingRef.current = null
      solvedAtRef.current = -Infinity
      setPuzzle(nextPuzzle)
      commit(g)
      setSolved(false)
      setViewingPicture(false)
      setPaused(false)
      setElapsed(0)
      setHover(null)
      setActiveCell({ r: 0, c: 0 })
      setKeyboardFocusActive(false)
      setDragCount(0)
      setChecks(0)
      setWrongCells(new Set())
      setHintCell(null)
      setUndoCount(0)
      setToast(null)
      setPendingConfirm(null)
      setIsNewBest(false)
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(id)
    }
  }, [difficulty, genKey, clearHintTimer, clearOverlayShield, clearToastTimer, commit])

  // Wall-clock timer, counting up only while active (unsolved & unpaused).
  useEffect(() => {
    if (!state || solved || paused) return
    if (runningStartRef.current === null) {
      runningStartRef.current = Date.now()
    }
    const id = window.setInterval(() => {
      const liveDelta =
        runningStartRef.current !== null ? Math.max(0, Date.now() - runningStartRef.current) : 0
      setElapsed(Math.floor((accumulatedMsRef.current + liveDelta) / 1000))
    }, 250)
    return () => {
      flushElapsed()
      window.clearInterval(id)
    }
  }, [state, solved, paused, flushElapsed])

  // Auto-pause when tab becomes hidden or window loses focus so timer never drifts off-screen.
  useEffect(() => {
    const pauseIfActive = () => {
      if (stateRef.current && !solvedRef.current && !pausedRef.current) {
        const totalMs = flushElapsed()
        setElapsed(Math.floor(totalMs / 1000))
        pausedRef.current = true
        setPaused(true)
        setPendingConfirm(null)
        draggingRef.current = false
        pendingRef.current = null
        setDragCount(0)
      }
    }
    const onVisibility = () => {
      if (document.hidden) pauseIfActive()
    }
    const onBlur = () => {
      pauseIfActive()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
    }
  }, [flushElapsed])

  // Focus Keep playing when confirm modal opens so keyboard focus never stays on the board.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
  }, [pendingConfirm])

  // Blur any internal board control when solved or paused so focus isn't trapped behind overlay/curtain.
  useEffect(() => {
    if (!solved && !paused) return
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active) && !isTypingTarget(active)) {
      active.blur()
    }
  }, [solved, paused])

  const hasProgress = useCallback((): boolean => {
    if (undoStackRef.current.length > 0 || checksRef.current > 0) return true
    const s = stateRef.current
    if (!s) return false
    return s.grid.some((row) => row.some((v) => v !== EMPTY))
  }, [])

  const startNewGameNow = useCallback(() => {
    setPendingConfirm(null)
    setGenKey((k) => k + 1)
  }, [])

  const chooseDifficultyNow = useCallback(
    (d: Difficulty) => {
      setPendingConfirm(null)
      if (d === difficulty) setGenKey((k) => k + 1)
      else setDifficulty(d)
    },
    [difficulty],
  )

  const requestNewGame = useCallback(() => {
    if (!stateRef.current) return
    if (solvedRef.current || !hasProgress()) {
      startNewGameNow()
      return
    }
    setHover(null)
    setPendingConfirm({ kind: 'new' })
  }, [hasProgress, startNewGameNow])

  const requestDifficulty = useCallback(
    (d: Difficulty) => {
      if (d === difficulty) {
        setPendingConfirm(null)
        return
      }
      if (!stateRef.current || solvedRef.current || !hasProgress()) {
        chooseDifficultyNow(d)
        return
      }
      setHover(null)
      setPendingConfirm({ kind: 'difficulty', difficulty: d })
    },
    [chooseDifficultyNow, difficulty, hasProgress],
  )

  const confirmPendingAction = useCallback(() => {
    const p = pendingConfirmRef.current
    if (!p) return
    if (p.kind === 'new') startNewGameNow()
    else chooseDifficultyNow(p.difficulty)
  }, [chooseDifficultyNow, startNewGameNow])

  const setPaintMode = useCallback((nextMode: Mode) => {
    modeRef.current = nextMode
    setMode(nextMode)
  }, [])

  const togglePause = useCallback(() => {
    if (!stateRef.current || solvedRef.current) return
    setPendingConfirm(null)
    setPaused((prev) => {
      const next = !prev
      pausedRef.current = next
      if (next) {
        const totalMs = flushElapsed()
        setElapsed(Math.floor(totalMs / 1000))
      } else {
        runningStartRef.current = Date.now()
      }
      return next
    })
  }, [flushElapsed])

  // Track the most-recently-filled cell to play the pop animation once.
  const [popKey, setPopKey] = useState(0)
  const popCellRef = useRef<string | null>(null)

  const handleSolveSideEffectsRef = useRef<(finalDiff: Difficulty) => void>(() => {})
  handleSolveSideEffectsRef.current = (finalDiff: Difficulty) => {
    const finalSec = Math.floor(flushElapsed() / 1000)
    const prevBest = bestRef.current[finalDiff]
    setIsNewBest(prevBest === undefined || finalSec < prevBest)
    setElapsed(finalSec)
    solvedAtRef.current = Date.now()
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
    }
    overlayShieldedRef.current = true
    setOverlayShielded(true)
    overlayShieldTimerRef.current = window.setTimeout(() => {
      overlayShieldTimerRef.current = null
      overlayShieldedRef.current = false
      setOverlayShielded(false)
    }, OVERLAY_SHIELD_MS)
    setViewingPicture(false)
    setHover(null)
    setDragCount(0)
    clearHintTimer()
    clearToastTimer()
    setHintCell(null)
    setToast(null)
  }

  // Paint a single cell to an explicit value (used by click, drag, keyboard, and hint).
  const paintCell = useCallback(
    (r: number, c: number, value: Cell) => {
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
      if (s.grid[r][c] === value) return

      // Push exactly 1 undo snapshot per stroke (or per single click/key/hint action).
      if (draggingRef.current) {
        if (!strokeChangedRef.current && strokeStartGridRef.current) {
          undoStackRef.current.push(strokeStartGridRef.current)
          setUndoCount(undoStackRef.current.length)
          strokeChangedRef.current = true
        }
      } else {
        undoStackRef.current.push(cloneGrid(s.grid))
        setUndoCount(undoStackRef.current.length)
      }

      let next = setCell(s, r, c, value)
      if (autoXRef.current && value === FILLED) {
        next = applyAutoX(next)
      }
      commit(next)
      // Any edit makes the last Check result stale — hide it.
      setWrongCells((prev) => (prev.size === 0 ? prev : new Set()))
      setHintCell(null)

      if (value === FILLED) {
        play('move')
        if (!reducedRef.current) {
          popCellRef.current = `${r},${c}`
          setPopKey((k) => k + 1)
        }
      } else if (value === MARKED) {
        play('flag')
      } else {
        play('flip')
      }

      if (isSolved(next)) {
        solvedRef.current = true
        setSolved(true)
        handleSolveSideEffectsRef.current(next.difficulty)
        play('win')
        // 개인 기록: 완료 판수 누적(노노그램은 패배 없음 → 항상 승) → 스탯 패널이 읽는다.
        recordResult(storageKey.replace(/^best:/, ''), { won: true })
      }
    },
    [commit, play, reducedRef, storageKey],
  )

  const undo = useCallback(() => {
    const s = stateRef.current
    if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
    const prevGrid = undoStackRef.current.pop()
    if (!prevGrid) return
    setUndoCount(undoStackRef.current.length)
    setWrongCells((prev) => (prev.size === 0 ? prev : new Set()))
    setHintCell(null)
    commit({ ...s, grid: prevGrid })
    play('flip')
  }, [commit, play])

  const applyHint = useCallback(() => {
    const s = stateRef.current
    if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
    const hint = findHintCell(s, activeCellRef.current)
    if (!hint) return
    draggingRef.current = false
    setActiveCell({ r: hint.r, c: hint.c })
    paintCell(hint.r, hint.c, hint.value)
    if (!solvedRef.current) {
      clearHintTimer()
      setHintCell({ r: hint.r, c: hint.c })
      hintTimerRef.current = window.setTimeout(() => {
        hintTimerRef.current = null
        setHintCell(null)
      }, TOAST_DURATION_MS)
      showToast(
        'info',
        hint.kind === 'fix-wrong'
          ? `Cleared wrong fill at row ${hint.r + 1}, col ${hint.c + 1}`
          : `Filled cell at row ${hint.r + 1}, col ${hint.c + 1}`,
      )
    }
  }, [clearHintTimer, paintCell, showToast])

  const toggleAutoX = useCallback(() => {
    if (solvedRef.current || pausedRef.current) return
    const nextEnabled = !autoXRef.current
    autoXRef.current = nextEnabled
    setAutoX(nextEnabled)
    if (nextEnabled && stateRef.current) {
      const s = stateRef.current
      const auto = applyAutoX(s)
      if (auto !== s) {
        undoStackRef.current.push(cloneGrid(s.grid))
        setUndoCount(undoStackRef.current.length)
        commit(auto)
      }
    }
    play('flip')
  }, [commit, play])

  // Reveal wrong fills only when the player explicitly asks (each use is counted).
  const checkAnswer = useCallback(() => {
    const s = stateRef.current
    if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
    const wrong = findMistakes(s)
    setChecks((n) => n + 1)
    setWrongCells(new Set(wrong.map(([r, c]) => `${r},${c}`)))
    if (wrong.length === 0) {
      play('flag')
      showToast('ok', 'All filled cells look good!')
    } else {
      play('error')
      showToast(
        'warn',
        wrong.length === 1
          ? '1 cell needs a second look'
          : `${wrong.length} cells need a second look`,
      )
    }
  }, [play, showToast])

  // The value a click should produce, given the current cell + effective mode.
  const actionValue = useCallback((current: Cell, targetMode: Mode): Cell => {
    if (targetMode === 'fill') return current === FILLED ? EMPTY : FILLED
    return current === MARKED ? EMPTY : MARKED
  }, [])

  const onCellPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, r: number, c: number) => {
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return
      e.preventDefault()
      lastCellPointerAtRef.current = Date.now()
      setActiveCell({ r, c })
      setKeyboardFocusActive(false)

      // Desktop right-click always applies Mark (X), even when Fill mode is active.
      const effectiveMode: Mode = e.button === 2 ? 'mark' : modeRef.current
      const value = actionValue(s.grid[r][c], effectiveMode)
      dragValueRef.current = value
      draggingRef.current = true
      strokeStartGridRef.current = cloneGrid(s.grid)
      strokeChangedRef.current = false
      strokeStartCellRef.current = { r, c }
      strokeCellsRef.current = new Set([`${r},${c}`])
      setDragCount(1)
      pendingRef.current = null

      try {
        boardRef.current?.setPointerCapture(e.pointerId)
      } catch {
        /* setPointerCapture can throw on some browsers — drag still works via move */
      }
      // 위·아래 끝 줄은 세로 스크롤 띠(touch-action: pan-y)라 스크롤이 시작되면 pointercancel이 온다.
      // 그 줄에서 시작한 터치 입력은 탭(pointerup)이나 다른 칸으로의 이동이 확인된 뒤에 칠해서, 스크롤하다 칸이 칠해지지 않게 한다.
      if (e.pointerType === 'touch' && (r === 0 || r === s.size - 1)) {
        pendingRef.current = { r, c, value }
        return
      }
      setHover({ r, c })
      paintCell(r, c, value)
    },
    [actionValue, paintCell],
  )

  // Drag-fill: while a pointer is down, paint any cell it passes over.
  const onBoardPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current || solvedRef.current || pausedRef.current) return
      const el = document.elementFromPoint(e.clientX, e.clientY)
      const cell = el?.closest<HTMLElement>('[data-r][data-c]')
      if (!cell) return
      const r = Number(cell.dataset.r)
      const c = Number(cell.dataset.c)
      if (Number.isNaN(r) || Number.isNaN(c)) return
      setHover({ r, c })
      setActiveCell({ r, c })
      const pending = pendingRef.current
      if (pending) {
        if (pending.r === r && pending.c === c) return
        pendingRef.current = null
        paintCell(pending.r, pending.c, pending.value)
      }
      strokeCellsRef.current.add(`${r},${c}`)
      setDragCount(dragSpanLength(strokeStartCellRef.current, { r, c }, strokeCellsRef.current.size))
      paintCell(r, c, dragValueRef.current)
    },
    [paintCell],
  )

  // 스크롤이 시작되면 브라우저가 pointercancel을 보낸다 — 보류 중이던 칠하기와 활성 하이라이트를 버린다.
  const cancelDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    lastCellPointerAtRef.current = Date.now()
    pendingRef.current = null
    draggingRef.current = false
    strokeStartGridRef.current = null
    strokeChangedRef.current = false
    strokeStartCellRef.current = null
    setDragCount(0)
    setHover(null)
    try {
      boardRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }, [])

  const endDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      lastCellPointerAtRef.current = Date.now()
      const pending = pendingRef.current
      pendingRef.current = null
      if (pending && draggingRef.current) {
        setHover({ r: pending.r, c: pending.c })
        paintCell(pending.r, pending.c, pending.value)
      }
      draggingRef.current = false
      strokeStartGridRef.current = null
      strokeChangedRef.current = false
      strokeStartCellRef.current = null
      setDragCount(0)
      try {
        boardRef.current?.releasePointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
    },
    [paintCell],
  )

  // Compat-click guard: blocks pointer-originated click (detail > 0) within 500ms while passing AT detail === 0.
  const onCellClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>, r: number, c: number) => {
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
      if (e.detail > 0) {
        e.currentTarget.blur()
        if (Date.now() - lastCellPointerAtRef.current < POINTER_COMPAT_CLICK_MS) return
      }
      setActiveCell({ r, c })
      paintCell(r, c, actionValue(s.grid[r][c], modeRef.current))
    },
    [actionValue, paintCell],
  )

  const onCellKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>, r: number, c: number) => {
      if (e.defaultPrevented || e.nativeEvent.isComposing || e.repeat) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setHover(null)
        setActiveCell({ r, c })
        setKeyboardFocusActive(true)
        paintCell(r, c, actionValue(s.grid[r][c], modeRef.current))
      }
    },
    [actionValue, paintCell],
  )

  const moveFocus = useCallback((dr: number, dc: number) => {
    const s = stateRef.current
    if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current) return
    const cur = activeCellRef.current
    const nr = Math.max(0, Math.min(s.size - 1, cur.r + dr))
    const nc = Math.max(0, Math.min(s.size - 1, cur.c + dc))
    setHover(null)
    setActiveCell({ r: nr, c: nc })
    setKeyboardFocusActive(true)
    const nextEl = rootRef.current?.querySelector<HTMLElement>(
      `[data-testid="nonogram-board"] [data-r="${nr}"][data-c="${nc}"]`,
    )
    nextEl?.focus()
  }, [])

  // Global keyboard shortcuts & arrow navigation — guarded for modifiers, IME, repeat, typing targets, external buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (!stateRef.current) return

      const k = e.key
      if (k === 'Escape') {
        if (pendingConfirmRef.current) {
          e.preventDefault()
          setPendingConfirm(null)
        } else if (pausedRef.current) {
          e.preventDefault()
          togglePause()
        } else {
          setHintCell(null)
          dismissToast()
          setHover(null)
          setKeyboardFocusActive(false)
        }
        return
      }

      if (pendingConfirmRef.current || solvedRef.current) return

      if (k === 'p' || k === 'P') {
        e.preventDefault()
        togglePause()
        return
      }

      if (pausedRef.current) return

      const inBoard =
        e.target instanceof Element && e.target.closest('[data-testid="nonogram-board"]') !== null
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
      } else if (k === 'f' || k === 'F') {
        e.preventDefault()
        setPaintMode('fill')
      } else if (k === 'x' || k === 'X') {
        e.preventDefault()
        setPaintMode('mark')
      } else if (k === 'z' || k === 'Z') {
        e.preventDefault()
        undo()
      } else if (k === 'h' || k === 'H') {
        e.preventDefault()
        applyHint()
      } else if (k === 'c' || k === 'C') {
        e.preventDefault()
        checkAnswer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [applyHint, checkAnswer, dismissToast, moveFocus, setPaintMode, togglePause, undo])

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const onSolvedPlayAgain = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - solvedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      startNewGameNow()
    },
    [blurOnPointer, startNewGameNow],
  )

  const onSolvedNextDifficulty = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - solvedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      const nextDiff = NEXT_DIFFICULTY[difficulty]
      if (nextDiff) chooseDifficultyNow(nextDiff)
    },
    [blurOnPointer, chooseDifficultyNow, difficulty],
  )

  const onToggleViewPicture = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - solvedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      setViewingPicture((v) => !v)
    },
    [blurOnPointer],
  )

  // Which row/column clues are satisfied by the current fills (whole line & individual numbers).
  const rowDone = useMemo(() => {
    if (!state) return [] as boolean[]
    return state.rowClues.map((clue, r) => clueEquals(rowFilledClue(state, r), clue))
  }, [state])
  const colDone = useMemo(() => {
    if (!state) return [] as boolean[]
    return state.colClues.map((clue, c) => clueEquals(colFilledClue(state, c), clue))
  }, [state])
  const rowClueMatches = useMemo(() => {
    if (!state) return [] as boolean[][]
    return state.rowClues.map((clue, r) => matchLineClues(clue, state.grid[r]))
  }, [state])
  const colClueMatches = useMemo(() => {
    if (!state) return [] as boolean[][]
    return state.colClues.map((clue, c) =>
      matchLineClues(
        clue,
        state.grid.map((row) => row[c]),
      ),
    )
  }, [state])

  const progress = useMemo(() => (state ? countProgress(state) : null), [state])
  const bestForDifficulty = best[difficulty]

  // Persist best time on solve.
  useEffect(() => {
    if (!solved || !state) return
    setBest((prev) => {
      const current = prev[state.difficulty]
      if (current !== undefined && current <= elapsed) return prev
      const next = { ...prev, [state.difficulty]: elapsed }
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        /* ignore quota errors */
      }
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved])

  const hintMode = solved
    ? viewingPicture
      ? 'picture'
      : 'solved'
    : paused
      ? 'paused'
      : mode
  const hintCopy = statusHintCopy(hintMode)
  const mobileHint = (
    <span className="sm:hidden" data-testid="nonogram-mobile-hint">
      {hintCopy.mobile}
    </span>
  )

  const stats = [
    { label: 'Time', value: fmtTime(elapsed), testId: 'time' },
    {
      label: 'Best',
      value: bestForDifficulty !== undefined ? fmtTime(bestForDifficulty) : '—',
      testId: 'best-time',
    },
    { label: 'Checks', value: checks, testId: 'checks' },
  ]

  const headerActions = (
    <>
      <button
        type="button"
        data-testid="nonogram-mute-btn"
        onClick={(e) => {
          blurOnPointer(e)
          toggleMuted()
        }}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        className="btn-press nono-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px]"
      >
        <SoundIcon muted={muted} />
      </button>
      <button
        type="button"
        data-testid="nonogram-pause-btn"
        onClick={(e) => {
          blurOnPointer(e)
          togglePause()
        }}
        disabled={!state || solved}
        aria-label={paused ? 'Resume game' : 'Pause game'}
        aria-pressed={paused}
        className="btn-press nono-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px]"
      >
        {paused ? <PlayIcon /> : <PauseIcon />}
      </button>
    </>
  )

  const boardFrameStyle: CSSProperties = {
    backgroundColor: NONOGRAM_COLORS.boardFrameBg,
    border: `3px solid ${NONOGRAM_COLORS.boardOuterBorder}`,
    boxShadow: `0 4px 0 ${NONOGRAM_COLORS.boardShadow}`,
  }

  const difficultyBar = (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl border p-0.5 sm:p-1"
      style={{
        backgroundColor: NONOGRAM_COLORS.segmentTrackBg,
        borderColor: NONOGRAM_COLORS.segmentBorder,
      }}
      role="group"
      aria-label="Difficulty"
    >
      {DIFFICULTIES.map((d) => {
        const cfg = DIFFICULTY_CONFIGS[d]
        const active = difficulty === d
        return (
          <button
            key={d}
            type="button"
            data-testid={`nonogram-diff-${d}`}
            onClick={(e) => {
              blurOnPointer(e)
              requestDifficulty(d)
            }}
            aria-pressed={active}
            className="btn-press nono-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight"
            style={{
              backgroundColor: active
                ? NONOGRAM_COLORS.segmentActiveBg
                : NONOGRAM_COLORS.segmentInactiveBg,
              color: active
                ? NONOGRAM_COLORS.segmentActiveInk
                : NONOGRAM_COLORS.segmentInactiveInk,
              border: active
                ? `2px solid ${NONOGRAM_COLORS.segmentActiveBg}`
                : `1px solid ${NONOGRAM_COLORS.segmentBorder}`,
            }}
          >
            <span className="text-xs font-extrabold">{cfg.label}</span>
            <span className="text-[10px] font-bold tabular-nums opacity-95">{cfg.sizeLabel}</span>
          </button>
        )
      })}
    </div>
  )

  if (!state || !puzzle) {
    return (
      <div ref={rootRef} data-nonogram-root className="w-full">
        <style>{SCOPED_CSS}</style>
        <GameShell
          compactHeader
          readableLabels
          maxWidthClassName="max-w-[736px]"
          stats={stats}
          headerActions={headerActions}
          onNewGame={requestNewGame}
          newGameLabel="New"
          newGameVariant="ghost"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          hint={mobileHint}
        >
          <div className="grid grid-cols-1 gap-1.5 sm:gap-2 lg:grid-cols-[minmax(0,432px)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_auto_1fr] lg:items-start lg:gap-x-5 lg:gap-y-2.5">
            <div className="lg:col-start-2 lg:row-start-1">{difficultyBar}</div>
            <div
              className="mx-auto h-7 w-full max-w-[330px] rounded-lg border sm:max-w-[360px] lg:col-start-2 lg:row-start-2 lg:mx-0 lg:h-9 lg:max-w-none"
              style={{
                backgroundColor: NONOGRAM_COLORS.panelBg,
                borderColor: NONOGRAM_COLORS.panelBorder,
              }}
              aria-hidden="true"
            />
            <div
              className="mx-auto w-full max-w-[330px] rounded-2xl p-1.5 sm:max-w-[360px] sm:p-2 lg:col-start-1 lg:row-span-5 lg:row-start-1 lg:max-w-none lg:p-2.5"
              style={boardFrameStyle}
            >
              <div
                className="aspect-square w-full rounded-xl"
                style={{ backgroundColor: NONOGRAM_COLORS.cellEmptyBg }}
                data-testid="nonogram-loading"
              />
            </div>
            <div
              className="flex flex-col gap-1.5 sm:gap-2 lg:col-start-2 lg:row-start-3"
              aria-hidden="true"
            >
              <div className="grid grid-cols-3 gap-1.5">
                <div
                  className="h-11 rounded-xl border-2"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
                    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
                  }}
                />
                <div
                  className="h-11 rounded-xl border-2"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
                    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
                  }}
                />
                <div
                  className="h-11 rounded-xl border-2"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
                    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
                  }}
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div
                  className="h-11 rounded-xl border-2"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
                    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
                  }}
                />
                <div
                  className="h-11 rounded-xl border-2"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
                    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
                  }}
                />
                <div
                  className="h-11 rounded-xl border-2"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
                    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
                  }}
                />
              </div>
            </div>
          </div>
        </GameShell>
      </div>
    )
  }

  const size = state.size
  const maxRowClue = Math.max(1, ...state.rowClues.map((c) => c.length))
  const maxColClue = Math.max(1, ...state.colClues.map((c) => c.length))
  const denseCols = maxColClue >= 4
  const denseRows = maxRowClue >= 4

  // Responsive clue gutters reserving clean clearance for the ✓ completion mark on 1–4 clue stacks (clipPx === 0).
  const rowGutterPx =
    size === 5
      ? Math.max(48, maxRowClue * 14 + 18)
      : size === 7
        ? Math.max(54, maxRowClue * 13 + 18)
        : denseRows
          ? Math.max(66, maxRowClue * 11 + 16)
          : Math.max(56, maxRowClue * 12 + 18)
  const colGutterPx = denseCols
    ? Math.max(72, maxColClue * 14 + 16)
    : Math.max(40, maxColClue * 14 + 22)

  const gridTemplateColumns = `${rowGutterPx}px repeat(${size}, minmax(0, 1fr))`
  const gridTemplateRows = `${colGutterPx}px repeat(${size}, minmax(0, 1fr))`

  const crosshair = solved || paused ? null : hover ?? (keyboardFocusActive ? activeCell : null)
  const toolsDisabled = solved || paused
  const isPictureView = solved && viewingPicture
  const disabledBtnStyle: CSSProperties = {
    backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
    borderColor: NONOGRAM_COLORS.btnDisabledBorder,
    color: NONOGRAM_COLORS.btnDisabledInk,
    cursor: 'not-allowed',
  }
  const nextDiffLabel = nextDifficultyCta(difficulty)
  const diffCfg = DIFFICULTY_CONFIGS[difficulty]

  const confirmTitle =
    pendingConfirm?.kind === 'new'
      ? 'Start a new puzzle?'
      : pendingConfirm?.kind === 'difficulty'
        ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label} ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].sizeLabel}?`
        : ''
  const confirmActionLabel =
    pendingConfirm?.kind === 'new'
      ? 'New puzzle'
      : pendingConfirm?.kind === 'difficulty'
        ? `Play ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}`
        : 'Confirm'

  const toastStyle: CSSProperties | undefined = toast
    ? toast.tone === 'ok'
      ? {
          backgroundColor: NONOGRAM_COLORS.toastOkBg,
          borderColor: NONOGRAM_COLORS.toastOkBorder,
          color: NONOGRAM_COLORS.toastOkInk,
        }
      : toast.tone === 'warn'
        ? {
            backgroundColor: NONOGRAM_COLORS.toastWarnBg,
            borderColor: NONOGRAM_COLORS.toastWarnBorder,
            color: NONOGRAM_COLORS.toastWarnInk,
          }
        : {
            backgroundColor: NONOGRAM_COLORS.toastInfoBg,
            borderColor: NONOGRAM_COLORS.toastInfoBorder,
            color: NONOGRAM_COLORS.toastInfoInk,
          }
    : undefined

  return (
    <div ref={rootRef} data-nonogram-root data-difficulty={difficulty} className="w-full">
      <style>{SCOPED_CSS}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[736px]"
        stats={stats}
        headerActions={headerActions}
        onNewGame={requestNewGame}
        newGameLabel="New"
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={mobileHint}
      >
        <div className="relative grid grid-cols-1 gap-1.5 sm:gap-2 lg:grid-cols-[minmax(0,432px)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_auto_1fr] lg:items-start lg:gap-x-5 lg:gap-y-2.5">
          {/* 3-tier Difficulty selector */}
          <div className="lg:col-start-2 lg:row-start-1">{difficultyBar}</div>

          {/* Dedicated fixed-height inline status slot outside the board (0px layout shift, 0px clue overlap) */}
          <div
            data-testid="nonogram-status-slot"
            className="mx-auto flex h-7 w-full max-w-[330px] items-center sm:max-w-[360px] lg:col-start-2 lg:row-start-2 lg:mx-0 lg:h-9 lg:max-w-none"
          >
            {toast ? (
              <div
                role="status"
                aria-live="polite"
                data-testid="nonogram-toast"
                className="flex h-full w-full items-center justify-between gap-2 rounded-lg border-[1.5px] pl-2.5 pr-1 text-xs font-extrabold shadow-xs"
                style={toastStyle}
              >
                <span className="truncate">{toast.message}</span>
                <button
                  type="button"
                  data-testid="nonogram-toast-dismiss"
                  onClick={(e) => {
                    blurOnPointer(e)
                    dismissToast()
                  }}
                  aria-label="Dismiss message"
                  className="btn-press nono-focus inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sm leading-none"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </div>
            ) : (
              <>
                {progress && (
                  <div
                    data-testid="nonogram-mobile-progress"
                    className="flex h-full w-full items-center gap-2 rounded-lg border px-2.5 text-[11px] font-bold lg:hidden"
                    style={{
                      backgroundColor: NONOGRAM_COLORS.panelBg,
                      borderColor: NONOGRAM_COLORS.panelBorder,
                      color: NONOGRAM_COLORS.inkDeep,
                    }}
                  >
                    <span className="shrink-0 tabular-nums">
                      {progress.filledCount}/{progress.targetTotal} filled
                    </span>
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full"
                      style={{ backgroundColor: NONOGRAM_COLORS.progressTrackBg }}
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${progress.percent}%`,
                          backgroundColor: NONOGRAM_COLORS.progressFillBg,
                        }}
                      />
                    </div>
                    <span
                      className="shrink-0 tabular-nums"
                      style={{ color: NONOGRAM_COLORS.inkSoft }}
                    >
                      {progress.linesDone}/{progress.totalLines} lines
                    </span>
                  </div>
                )}
                <div
                  data-testid="nonogram-rule-banner"
                  className="hidden h-full w-full items-center rounded-lg border px-2.5 text-[11px] font-semibold leading-tight lg:flex"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.panelBg,
                    borderColor: NONOGRAM_COLORS.panelBorder,
                    color: NONOGRAM_COLORS.inkSoft,
                  }}
                >
                  <span>{BEGINNER_RULE_COPY}</span>
                </div>
              </>
            )}
          </div>

          {/* Nonogram Garden Paper Board */}
          <div
            className="anim-board-in relative mx-auto w-full max-w-[330px] rounded-2xl p-1.5 sm:max-w-[360px] sm:p-2 lg:col-start-1 lg:row-span-5 lg:row-start-1 lg:max-w-none lg:p-2.5"
            style={boardFrameStyle}
          >
            {/* Screen-reader status mirror for Check results */}
            <p className="sr-only" aria-live="polite" data-testid="check-result">
              {toast?.message ??
                (checks > 0 && !solved
                  ? wrongCells.size > 0
                    ? `${wrongCells.size} wrong fill${wrongCells.size === 1 ? '' : 's'}`
                    : 'All filled cells look good!'
                  : '')}
            </p>

            {/* UX #8 Board-centered confirmation modal (dims board, Escape cancels, board tabIndex=-1) */}
            {pendingConfirm && !solved && (
              <div
                data-testid="nonogram-confirm-backdrop"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setPendingConfirm(null)
                }}
                className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                style={{ backgroundColor: NONOGRAM_COLORS.confirmScrim }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="nonogram-confirm-title"
                  data-testid="nonogram-confirm-dialog"
                  className="w-full max-w-[272px] rounded-2xl border-[3px] px-4 py-3.5 text-center sm:max-w-[296px]"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.confirmBg,
                    borderColor: NONOGRAM_COLORS.confirmBorder,
                    color: NONOGRAM_COLORS.confirmInk,
                    boxShadow: `0 5px 0 ${NONOGRAM_COLORS.boardShadow}`,
                  }}
                >
                  <p
                    id="nonogram-confirm-title"
                    className="text-sm font-extrabold tracking-tight sm:text-base"
                  >
                    {confirmTitle}
                  </p>
                  <p
                    className="mt-1 text-xs font-semibold"
                    style={{ color: NONOGRAM_COLORS.inkSoft }}
                  >
                    Your current board progress will be cleared.
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                      ref={confirmCancelBtnRef}
                      type="button"
                      data-testid="nonogram-confirm-cancel"
                      onClick={(e) => {
                        blurOnPointer(e)
                        setPendingConfirm(null)
                      }}
                      className="btn-press nono-focus nono-secondary-btn min-h-11 whitespace-nowrap rounded-xl px-3 text-xs font-bold sm:text-sm"
                    >
                      Keep playing
                    </button>
                    <button
                      type="button"
                      data-testid="nonogram-confirm-yes"
                      onClick={(e) => {
                        blurOnPointer(e)
                        confirmPendingAction()
                      }}
                      className="btn-press nono-focus nono-primary-btn min-h-11 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold sm:text-sm"
                    >
                      {confirmActionLabel}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Pause curtain (hides grid & clues while clock is paused) */}
            {paused && !solved && (
              <div
                data-testid="nonogram-pause-curtain"
                role="dialog"
                aria-modal="true"
                aria-label="Game paused"
                className="absolute inset-0 z-25 flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 p-4 text-center"
                style={{
                  backgroundColor: NONOGRAM_COLORS.pauseCurtainBg,
                  borderColor: NONOGRAM_COLORS.pauseCurtainBorder,
                  color: NONOGRAM_COLORS.inkDeep,
                }}
              >
                <p className="text-lg font-extrabold tracking-tight">Paused</p>
                <p className="text-xs font-semibold" style={{ color: NONOGRAM_COLORS.inkSoft }}>
                  Timer is stopped. Take a breather.
                </p>
                <button
                  type="button"
                  data-testid="nonogram-resume-btn"
                  onClick={(e) => {
                    blurOnPointer(e)
                    togglePause()
                  }}
                  className="btn-press nono-focus nono-primary-btn mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-extrabold"
                >
                  <PlayIcon />
                  <span>Resume</span>
                </button>
              </div>
            )}

            {/* Main ARIA Grid: Corner + Column Clues + Rows (Row Clues + Cells) */}
            <div
              ref={boardRef}
              data-testid="nonogram-board"
              data-puzzle-id={puzzle.id}
              data-puzzle-title={puzzle.title}
              data-revealed={solved ? 'true' : 'false'}
              data-viewing-picture={isPictureView ? 'true' : 'false'}
              role="grid"
              aria-label={`Nonogram ${diffCfg.sizeLabel} board`}
              onContextMenu={(e) => e.preventDefault()}
              onPointerMove={onBoardPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={cancelDrag}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setHover(null)
              }}
              className="relative grid w-full select-none overflow-hidden rounded-xl border-2"
              style={{
                gridTemplateColumns,
                gridTemplateRows,
                borderColor: NONOGRAM_COLORS.boardOuterBorder,
                backgroundColor: NONOGRAM_COLORS.clueGutterBg,
              }}
            >
              {/* Header Row: Corner spacer (with live drag span badge) + Column Clues */}
              <div role="row" className="contents">
                <div
                  role="columnheader"
                  aria-label="Clue corner"
                  className="flex items-center justify-center border-b-2 border-r-2 p-0.5"
                  style={{
                    backgroundColor: NONOGRAM_COLORS.boardFrameBg,
                    borderColor: NONOGRAM_COLORS.boardOuterBorder,
                  }}
                >
                  {dragCount >= 2 ? (
                    <span
                      data-testid="nonogram-drag-badge"
                      className="inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold tabular-nums"
                      style={{
                        backgroundColor: NONOGRAM_COLORS.dragBadgeBg,
                        color: NONOGRAM_COLORS.dragBadgeInk,
                      }}
                    >
                      {dragCount}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="text-[10px] font-extrabold tabular-nums"
                      style={{ color: NONOGRAM_COLORS.inkSoft }}
                    >
                      {diffCfg.sizeLabel}
                    </span>
                  )}
                </div>

                {Array.from({ length: size }, (_, c) => {
                  const clue = state.colClues[c]
                  const done = colDone[c]
                  const matches = colClueMatches[c] ?? []
                  const hot = crosshair?.c === c
                  const isMajorRight = size >= 10 && (c + 1) % 5 === 0 && c !== size - 1
                  return (
                    <div
                      key={`cc-${c}`}
                      role="columnheader"
                      data-col-clue={c}
                      data-line-done={done ? 'true' : 'false'}
                      data-active-line={hot ? 'true' : 'false'}
                      className={`flex flex-col items-center justify-end pt-[3px] pb-[3px] font-extrabold leading-none tabular-nums transition-colors ${
                        denseCols
                          ? 'gap-[1px] text-[10px] sm:text-[11px]'
                          : 'gap-[2px] text-[11px] sm:text-xs'
                      }`}
                      style={{
                        backgroundColor: done
                          ? NONOGRAM_COLORS.clueGutterDoneBg
                          : hot
                            ? NONOGRAM_COLORS.clueGutterHotBg
                            : NONOGRAM_COLORS.clueGutterBg,
                        borderBottom: `2px solid ${NONOGRAM_COLORS.boardOuterBorder}`,
                        borderRight:
                          c === size - 1
                            ? 'none'
                            : isMajorRight
                              ? `3px solid ${NONOGRAM_COLORS.majorDivider}`
                              : `1px solid ${NONOGRAM_COLORS.cellBorder}`,
                      }}
                    >
                      {done && (
                        <span
                          aria-hidden="true"
                          data-clue-check="col"
                          className="text-[9px] font-black leading-[10px]"
                          style={{ color: NONOGRAM_COLORS.clueCheckInk }}
                        >
                          ✓
                        </span>
                      )}
                      {clue.map((n, i) => {
                        const matched = Boolean(matches[i])
                        return (
                          <span
                            key={i}
                            data-clue-done={matched ? 'true' : 'false'}
                            className={matched ? 'line-through' : undefined}
                            style={{
                              color: matched
                                ? NONOGRAM_COLORS.clueDoneInk
                                : NONOGRAM_COLORS.clueActiveInk,
                            }}
                          >
                            {n}
                          </span>
                        )
                      })}
                    </div>
                  )
                })}
              </div>

              {/* Board Rows: Row Clue + Cells */}
              {Array.from({ length: size }, (_, r) => {
                const rClue = state.rowClues[r]
                const rDone = rowDone[r]
                const rMatches = rowClueMatches[r] ?? []
                const rHot = crosshair?.r === r
                const isMajorBottom = size >= 10 && (r + 1) % 5 === 0 && r !== size - 1

                return (
                  <div key={`row-${r}`} role="row" className="contents">
                    <div
                      role="rowheader"
                      data-row-clue={r}
                      data-line-done={rDone ? 'true' : 'false'}
                      data-active-line={rHot ? 'true' : 'false'}
                      className={`flex items-center justify-end pl-1 pr-1.5 font-extrabold leading-none tabular-nums transition-colors ${
                        denseRows
                          ? 'gap-[2px] text-[10px] sm:text-[11px]'
                          : 'gap-[3px] text-[11px] sm:text-xs'
                      }`}
                      style={{
                        backgroundColor: rDone
                          ? NONOGRAM_COLORS.clueGutterDoneBg
                          : rHot
                            ? NONOGRAM_COLORS.clueGutterHotBg
                            : NONOGRAM_COLORS.clueGutterBg,
                        borderRight: `2px solid ${NONOGRAM_COLORS.boardOuterBorder}`,
                        borderBottom:
                          r === size - 1
                            ? 'none'
                            : isMajorBottom
                              ? `3px solid ${NONOGRAM_COLORS.majorDivider}`
                              : `1px solid ${NONOGRAM_COLORS.cellBorder}`,
                      }}
                    >
                      {rDone && (
                        <span
                          aria-hidden="true"
                          data-clue-check="row"
                          className="mr-auto text-[9px] font-black leading-none"
                          style={{ color: NONOGRAM_COLORS.clueCheckInk }}
                        >
                          ✓
                        </span>
                      )}
                      {rClue.map((n, i) => {
                        const matched = Boolean(rMatches[i])
                        return (
                          <span
                            key={i}
                            data-clue-done={matched ? 'true' : 'false'}
                            className={matched ? 'line-through' : undefined}
                            style={{
                              color: matched
                                ? NONOGRAM_COLORS.clueDoneInk
                                : NONOGRAM_COLORS.clueActiveInk,
                            }}
                          >
                            {n}
                          </span>
                        )
                      })}
                    </div>

                    {Array.from({ length: size }, (_, c) => {
                      const v = state.grid[r][c]
                      const isWrong = wrongCells.has(`${r},${c}`)
                      const isHint = hintCell?.r === r && hintCell?.c === c
                      const isActiveCross = crosshair !== null && crosshair.r === r && crosshair.c === c
                      const inHoverLine =
                        crosshair !== null && (crosshair.r === r || crosshair.c === c)
                      const isPopped = popCellRef.current === `${r},${c}`
                      const isMajorRight = size >= 10 && (c + 1) % 5 === 0 && c !== size - 1
                      const isTabTarget =
                        !solved && !paused && !pendingConfirm && activeCell.r === r && activeCell.c === c

                      const revealFill = solved ? puzzleRevealColor(puzzle, r, c) : null

                      let cellBg: string = NONOGRAM_COLORS.cellEmptyBg
                      if (isHint) cellBg = NONOGRAM_COLORS.cellHintGlowBg
                      else if (isActiveCross) cellBg = NONOGRAM_COLORS.cellHoverActiveBg
                      else if (inHoverLine) cellBg = NONOGRAM_COLORS.cellHoverLineBg

                      const blockInset = isPictureView
                        ? 'inset-[0.5px] rounded-[2px]'
                        : size === 10
                          ? 'inset-[1.5px] rounded-[2px]'
                          : 'inset-[2px] rounded-[3px]'

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          role="gridcell"
                          tabIndex={isTabTarget ? 0 : -1}
                          data-r={r}
                          data-c={c}
                          data-testid="nonogram-cell"
                          data-value={v === FILLED ? 'filled' : v === MARKED ? 'marked' : 'empty'}
                          data-wrong={isWrong ? 'true' : undefined}
                          data-hint={isHint ? 'true' : undefined}
                          aria-invalid={isWrong ? 'true' : undefined}
                          aria-label={`Row ${r + 1}, column ${c + 1}: ${
                            v === FILLED ? 'filled' : v === MARKED ? 'marked X' : 'empty'
                          }${isWrong ? ', wrong fill' : ''}`}
                          onPointerDown={(e) => onCellPointerDown(e, r, c)}
                          onClick={(e) => onCellClick(e, r, c)}
                          onKeyDown={(e) => onCellKeyDown(e, r, c)}
                          onPointerEnter={(e) => {
                            if (e.pointerType === 'mouse' && !solvedRef.current && !pausedRef.current) {
                              setHover({ r, c })
                            }
                          }}
                          onFocus={() => {
                            if (!solvedRef.current && !pausedRef.current) {
                              setActiveCell({ r, c })
                              if (Date.now() - lastCellPointerAtRef.current >= POINTER_COMPAT_CLICK_MS) {
                                setHover(null)
                                setKeyboardFocusActive(true)
                              }
                            }
                          }}
                          onBlur={(e) => {
                            const nextTarget = e.relatedTarget
                            const stillInBoard =
                              nextTarget instanceof Element &&
                              nextTarget.closest('[data-testid="nonogram-board"]') !== null
                            if (!stillInBoard) setKeyboardFocusActive(false)
                          }}
                          style={{
                            backgroundColor: cellBg,
                            touchAction: r === 0 || r === size - 1 ? 'pan-y' : 'none',
                            borderRight:
                              c === size - 1
                                ? 'none'
                                : isPictureView
                                  ? `1px solid ${NONOGRAM_COLORS.revealGridLine}`
                                  : isMajorRight
                                    ? `3px solid ${NONOGRAM_COLORS.majorDivider}`
                                    : `1px solid ${NONOGRAM_COLORS.cellBorder}`,
                            borderBottom:
                              r === size - 1
                                ? 'none'
                                : isPictureView
                                  ? `1px solid ${NONOGRAM_COLORS.revealGridLine}`
                                  : isMajorBottom
                                    ? `3px solid ${NONOGRAM_COLORS.majorDivider}`
                                    : `1px solid ${NONOGRAM_COLORS.cellBorder}`,
                            boxShadow: isHint
                              ? `inset 0 0 0 2.5px ${NONOGRAM_COLORS.cellHintRing}`
                              : undefined,
                          }}
                          className="nono-cell relative flex aspect-square items-center justify-center p-0 transition-colors"
                        >
                          {v === FILLED && (
                            <span
                              key={isPopped ? `p-${popKey}` : solved ? 'rev' : 'fill'}
                              className={`pointer-events-none absolute ${blockInset} ${
                                solved
                                  ? 'nono-cell-reveal'
                                  : isPopped
                                    ? 'nono-cell-pop'
                                    : ''
                              }`}
                              style={{
                                backgroundColor: isWrong
                                  ? NONOGRAM_COLORS.cellWrongBg
                                  : revealFill ?? NONOGRAM_COLORS.cellFilledBg,
                                boxShadow:
                                  !isWrong && !solved
                                    ? `inset 0 0 0 1px ${NONOGRAM_COLORS.cellFilledInnerEdge}`
                                    : undefined,
                              }}
                            >
                              {isWrong && <WrongCellOverlay />}
                            </span>
                          )}
                          {v === MARKED && !solved && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none flex h-[56%] w-[56%] items-center justify-center"
                              style={{ color: NONOGRAM_COLORS.cellMarkedInk }}
                            >
                              <MarkIcon className="h-full w-full" />
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Mode + Auto-X + Action Tools (or Show result bar while viewing revealed picture) */}
          <div className="flex flex-col gap-1.5 sm:gap-2 lg:col-start-2 lg:row-start-3">
            {isPictureView ? (
              <div
                data-testid="nonogram-picture-bar"
                className="flex flex-col gap-2 rounded-xl border-2 p-2.5"
                style={{
                  backgroundColor: NONOGRAM_COLORS.panelBg,
                  borderColor: NONOGRAM_COLORS.panelBorder,
                  color: NONOGRAM_COLORS.inkDeep,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                      style={{
                        backgroundColor: NONOGRAM_COLORS.badgeCleanBg,
                        color: NONOGRAM_COLORS.badgeCleanInk,
                      }}
                    >
                      Revealed
                    </span>
                    <span className="truncate text-sm font-extrabold">{puzzle.title}</span>
                  </div>
                  <span
                    className="shrink-0 text-xs font-bold tabular-nums"
                    style={{ color: NONOGRAM_COLORS.inkSoft }}
                  >
                    {diffCfg.sizeLabel} · {fmtTime(elapsed)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="nonogram-show-result"
                    onClick={onToggleViewPicture}
                    className="btn-press nono-focus nono-secondary-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                  >
                    <span>Show result</span>
                  </button>
                  <button
                    type="button"
                    data-testid="nonogram-picture-play-again"
                    onClick={(e) => {
                      blurOnPointer(e)
                      startNewGameNow()
                    }}
                    className="btn-press nono-focus nono-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                  >
                    Play again
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Row 1: Fill · Mark · Auto-X */}
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Paint mode and Auto-X"
                >
                  <button
                    type="button"
                    data-testid="nonogram-mode-fill"
                    onClick={(e) => {
                      blurOnPointer(e)
                      setPaintMode('fill')
                    }}
                    disabled={toolsDisabled}
                    aria-disabled={toolsDisabled}
                    aria-pressed={mode === 'fill'}
                    className="btn-press nono-focus nono-tool-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
                    style={
                      toolsDisabled
                        ? disabledBtnStyle
                        : mode === 'fill'
                          ? {
                              backgroundColor: NONOGRAM_COLORS.modeFillActiveBg,
                              borderColor: NONOGRAM_COLORS.modeFillActiveBg,
                              color: NONOGRAM_COLORS.modeFillActiveInk,
                            }
                          : {
                              backgroundColor: NONOGRAM_COLORS.btnBg,
                              borderColor: NONOGRAM_COLORS.btnBorder,
                              color: NONOGRAM_COLORS.btnInk,
                            }
                    }
                  >
                    <FillIcon />
                    <span>Fill</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nonogram-mode-mark"
                    onClick={(e) => {
                      blurOnPointer(e)
                      setPaintMode('mark')
                    }}
                    disabled={toolsDisabled}
                    aria-disabled={toolsDisabled}
                    aria-pressed={mode === 'mark'}
                    className="btn-press nono-focus nono-tool-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
                    style={
                      toolsDisabled
                        ? disabledBtnStyle
                        : mode === 'mark'
                          ? {
                              backgroundColor: NONOGRAM_COLORS.modeMarkActiveBg,
                              borderColor: NONOGRAM_COLORS.modeMarkActiveBg,
                              color: NONOGRAM_COLORS.modeMarkActiveInk,
                            }
                          : {
                              backgroundColor: NONOGRAM_COLORS.btnBg,
                              borderColor: NONOGRAM_COLORS.btnBorder,
                              color: NONOGRAM_COLORS.btnInk,
                            }
                    }
                  >
                    <MarkIcon />
                    <span>Mark</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nonogram-autox-toggle"
                    onClick={(e) => {
                      blurOnPointer(e)
                      toggleAutoX()
                    }}
                    disabled={toolsDisabled}
                    aria-disabled={toolsDisabled}
                    aria-pressed={autoX}
                    aria-label={`Auto-X ${autoX ? 'on' : 'off'}`}
                    className="btn-press nono-focus nono-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-1.5 text-xs font-extrabold transition-colors"
                    style={
                      toolsDisabled
                        ? disabledBtnStyle
                        : autoX
                          ? {
                              backgroundColor: NONOGRAM_COLORS.autoXOnBg,
                              borderColor: NONOGRAM_COLORS.autoXOnBg,
                              color: NONOGRAM_COLORS.autoXOnInk,
                            }
                          : {
                              backgroundColor: NONOGRAM_COLORS.btnBg,
                              borderColor: NONOGRAM_COLORS.btnBorder,
                              color: NONOGRAM_COLORS.btnInk,
                            }
                    }
                  >
                    <AutoXIcon />
                    <span className="whitespace-nowrap">Auto-X</span>
                    <span
                      data-testid="nonogram-autox-badge"
                      className="rounded px-1 py-0.5 text-[10px] font-black leading-none"
                      style={
                        toolsDisabled
                          ? {
                              backgroundColor: NONOGRAM_COLORS.btnDisabledBadgeBg,
                              color: NONOGRAM_COLORS.btnDisabledInk,
                            }
                          : autoX
                            ? {
                                backgroundColor: NONOGRAM_COLORS.autoXOnBadgeBg,
                                color: NONOGRAM_COLORS.autoXOnBadgeInk,
                              }
                            : {
                                backgroundColor: NONOGRAM_COLORS.autoXOffBadgeBg,
                                color: NONOGRAM_COLORS.autoXOffBadgeInk,
                              }
                      }
                    >
                      {autoX ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                {/* Row 2: Undo · Hint · Check */}
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Puzzle tools">
                  <button
                    type="button"
                    data-testid="nonogram-undo"
                    onClick={(e) => {
                      blurOnPointer(e)
                      undo()
                    }}
                    disabled={toolsDisabled || undoCount === 0}
                    aria-disabled={toolsDisabled || undoCount === 0}
                    aria-label="Undo"
                    className="btn-press nono-focus nono-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
                    style={
                      toolsDisabled || undoCount === 0
                        ? disabledBtnStyle
                        : {
                            backgroundColor: NONOGRAM_COLORS.btnBg,
                            borderColor: NONOGRAM_COLORS.btnBorder,
                            color: NONOGRAM_COLORS.btnInk,
                          }
                    }
                  >
                    <UndoIcon />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nonogram-hint"
                    onClick={(e) => {
                      blurOnPointer(e)
                      applyHint()
                    }}
                    disabled={toolsDisabled}
                    aria-disabled={toolsDisabled}
                    aria-label="Hint"
                    className="btn-press nono-focus nono-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
                    style={
                      toolsDisabled
                        ? disabledBtnStyle
                        : {
                            backgroundColor: NONOGRAM_COLORS.btnBg,
                            borderColor: NONOGRAM_COLORS.btnBorder,
                            color: NONOGRAM_COLORS.btnInk,
                          }
                    }
                  >
                    <HintIcon />
                    <span>Hint</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nonogram-check"
                    onClick={(e) => {
                      blurOnPointer(e)
                      checkAnswer()
                    }}
                    disabled={toolsDisabled}
                    aria-disabled={toolsDisabled}
                    aria-label="Check filled cells"
                    className="btn-press nono-focus nono-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:text-sm"
                    style={
                      toolsDisabled
                        ? disabledBtnStyle
                        : {
                            backgroundColor: NONOGRAM_COLORS.btnBg,
                            borderColor: NONOGRAM_COLORS.btnBorder,
                            color: NONOGRAM_COLORS.btnInk,
                          }
                    }
                  >
                    <CheckIcon />
                    <span>Check</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Desktop-only Progress Card (pure clue-based count — zero solution oracle leak) */}
          {progress && (
            <div
              data-testid="nonogram-progress-card"
              className="hidden flex-col gap-1.5 rounded-xl border-2 px-3 py-2.5 lg:col-start-2 lg:row-start-4 lg:flex"
              style={{
                backgroundColor: NONOGRAM_COLORS.panelBg,
                borderColor: NONOGRAM_COLORS.panelBorder,
                color: NONOGRAM_COLORS.inkDeep,
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{solved ? puzzle.title : `${diffCfg.label} ${diffCfg.sizeLabel} Progress`}</span>
                <span data-testid="nonogram-progress-count" className="tabular-nums">
                  {progress.filledCount} / {progress.targetTotal} filled
                </span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: NONOGRAM_COLORS.progressTrackBg }}
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${progress.percent}%`,
                    backgroundColor: NONOGRAM_COLORS.progressFillBg,
                  }}
                />
              </div>
              <div
                className="flex items-center justify-between text-[11px] font-semibold"
                style={{ color: NONOGRAM_COLORS.inkSoft }}
              >
                <span>Completed lines</span>
                <span className="tabular-nums">
                  {progress.linesDone} / {progress.totalLines}
                </span>
              </div>
            </div>
          )}

          {/* Desktop-only Shortcuts Card (single source on >= sm; mobile hint hidden at >= sm) */}
          <div
            data-testid="nonogram-shortcuts-card"
            className="hidden rounded-xl border px-3 py-2 text-xs leading-relaxed sm:block lg:col-start-2 lg:row-start-5"
            style={{
              backgroundColor: NONOGRAM_COLORS.panelBg,
              borderColor: NONOGRAM_COLORS.panelBorder,
              color: NONOGRAM_COLORS.inkSoft,
            }}
          >
            <p className="font-bold" style={{ color: NONOGRAM_COLORS.inkDeep }}>
              Controls &amp; shortcuts
            </p>
            <p className="mt-0.5">{hintCopy.desktop}</p>
          </div>

          {/* Cozy Solved Overlay with 400ms pointer-events-none shield (covers full play grid: 0px overflow on mobile, 0px board stretch) */}
          <div
            data-testid="nonogram-overlay-shield"
            data-overlay-shield={overlayShielded ? 'true' : 'false'}
            onClickCapture={(e) => {
              if (overlayShieldedRef.current && e.detail > 0) {
                e.preventDefault()
                e.stopPropagation()
              }
            }}
            className={`absolute inset-0 z-20 ${
              !solved || viewingPicture || overlayShielded
                ? 'pointer-events-none'
                : 'pointer-events-auto'
            }`}
          >
            <GameOverlay
              show={solved && !viewingPicture}
              variant="win"
              title={`${puzzle.title} revealed!`}
              testId="you-win"
              tone="cozy"
              compact
              keepSeat
              quietNext
            >
              <div className="flex items-center justify-center gap-3">
                <MiniArtworkPreview puzzle={puzzle} />
                <div className="flex flex-col items-start gap-1 text-left">
                  {(checks === 0 || isNewBest) && (
                    <div className="flex flex-wrap items-center gap-1">
                      {checks === 0 && (
                        <span
                          data-testid="nonogram-clean-badge"
                          className="rounded-full px-2 py-0.5 text-[11px] font-extrabold leading-tight"
                          style={{
                            backgroundColor: NONOGRAM_COLORS.badgeCleanBg,
                            color: NONOGRAM_COLORS.badgeCleanInk,
                          }}
                        >
                          No checks
                        </span>
                      )}
                      {isNewBest && (
                        <span
                          data-testid="nonogram-new-best-badge"
                          className="rounded-full px-2 py-0.5 text-[11px] font-extrabold leading-tight"
                          style={{
                            backgroundColor: NONOGRAM_COLORS.badgeBestBg,
                            color: NONOGRAM_COLORS.badgeBestInk,
                          }}
                        >
                          New best!
                        </span>
                      )}
                    </div>
                  )}
                  <p
                    data-testid="nonogram-solved-summary"
                    className="text-sm font-bold tabular-nums leading-snug"
                    style={{ color: NONOGRAM_COLORS.inkDeep }}
                  >
                    {diffCfg.label} {diffCfg.sizeLabel} · {fmtTime(elapsed)}
                    {checks > 0 ? ` · ${checks} ${checks === 1 ? 'check' : 'checks'}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <GameButton
                  onClick={onSolvedPlayAgain}
                  data-testid="nonogram-play-again"
                  className="nono-primary-btn nono-focus min-h-11 px-3.5 py-2 text-xs font-extrabold sm:text-sm"
                >
                  Play again
                </GameButton>
                {nextDiffLabel && (
                  <GameButton
                    variant="ghost"
                    onClick={onSolvedNextDifficulty}
                    data-testid="nonogram-next-difficulty"
                    className="nono-secondary-btn nono-focus min-h-11 px-3 py-2 text-xs font-bold sm:text-sm"
                  >
                    {nextDiffLabel}
                  </GameButton>
                )}
                <GameButton
                  variant="ghost"
                  onClick={onToggleViewPicture}
                  data-testid="nonogram-view-picture"
                  className="nono-secondary-btn nono-focus inline-flex min-h-11 items-center gap-1.5 px-3 py-2 text-xs font-bold sm:text-sm"
                >
                  <EyeIcon />
                  <span>View picture</span>
                </GameButton>
              </div>
            </GameOverlay>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
