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
  findConflicts,
  isSolved,
  newGame,
  setCell,
  SIZE,
  type Difficulty,
  type Grid,
  type SudokuGame,
} from '@/lib/games/sudoku/engine'
import {
  BOX_DIVIDER_PX,
  CONFIRM_TIMEOUT_MS,
  NEXT_DIFFICULTY,
  POINTER_COMPAT_CLICK_MS,
  SUDOKU_COLORS,
  clearPeerNotes,
  findHintTarget,
  isPeerCell,
  isWrongEntry,
  nextDifficultyCta,
  remainingDigitCounts,
  statusHintCopy,
} from '@/lib/games/sudoku/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard']
const DIFF_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

type CellAnim = { cls: string; key: number } | null
type UndoSnapshot = { grid: Grid; notes: number[][]; sel: { r: number; c: number } | null }
type PendingConfirm = { kind: 'new' } | { kind: 'difficulty'; difficulty: Difficulty } | null

const idxOf = (r: number, c: number) => r * SIZE + c

function fmtTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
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

/** True if the 9 given cells form a complete, correct (dup-free) unit. */
function unitComplete(grid: Grid, cells: Array<[number, number]>): boolean {
  const seen = new Set<number>()
  for (const [r, c] of cells) {
    const v = grid[r][c]
    if (v === 0 || seen.has(v)) return false
    seen.add(v)
  }
  return seen.size === SIZE
}

function rowCells(r: number): Array<[number, number]> {
  return Array.from({ length: SIZE }, (_, c) => [r, c] as [number, number])
}
function colCells(c: number): Array<[number, number]> {
  return Array.from({ length: SIZE }, (_, r) => [r, c] as [number, number])
}
function boxCells(r: number, c: number): Array<[number, number]> {
  const br = r - (r % 3)
  const bc = c - (c % 3)
  const out: Array<[number, number]> = []
  for (let rr = br; rr < br + 3; rr++) for (let cc = bc; cc < bc + 3; cc++) out.push([rr, cc])
  return out
}

function cloneNotes(n: number[][]): number[][] {
  return n.map((arr) => [...arr])
}

/** Component-scoped Garden Paper Board styling — outer-frame mobile spacing lives in globals.css for 0 CLS. */
const SUDOKU_STYLE = `
[data-sudoku-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.25rem;
  gap: 0.25rem;
}
[data-sudoku-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
}
[data-sudoku-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
}
[data-sudoku-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-sudoku-root] [data-testid="game-shell-header"] button {
  border-color: ${SUDOKU_COLORS.pillBorder};
  background-color: ${SUDOKU_COLORS.pillBg};
  color: ${SUDOKU_COLORS.inkDeep};
}
[data-sudoku-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  padding-inline: 5px;
  font-size: 0.75rem;
}
[data-sudoku-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${SUDOKU_COLORS.inkSoft};
}
[data-sudoku-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 54px; }
[data-sudoku-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 52px; }
[data-sudoku-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 50px; }
[data-sudoku-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 46px;
  padding-inline: 8px;
  font-size: 0.75rem;
  font-weight: 700;
}
[data-sudoku-root] [data-testid="time"].anim-pulse {
  animation: none;
}
@media (min-width: 640px) {
  [data-sudoku-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.625rem;
    gap: 0.5rem;
  }
  [data-sudoku-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-sudoku-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-sudoku-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-sudoku-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.75rem;
  }
  [data-sudoku-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 78px; }
  [data-sudoku-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 72px; }
  [data-sudoku-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 72px; }
  [data-sudoku-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 64px;
    padding-inline: 12px;
    font-size: 0.875rem;
  }
}
[data-sudoku-root] .sudoku-board-frame {
  background-color: ${SUDOKU_COLORS.boardFrameBg};
  border: 2px solid ${SUDOKU_COLORS.boardOuterBorder};
  box-shadow: 0 3px 0 ${SUDOKU_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-sudoku-root] .sudoku-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${SUDOKU_COLORS.boardShadow};
  }
}
[data-sudoku-root] [data-testid="game-shell-header"] button:disabled,
[data-sudoku-root] .sudoku-tool-btn:disabled,
[data-sudoku-root] .sudoku-pad-btn:disabled {
  opacity: 1;
  background-color: ${SUDOKU_COLORS.btnDisabledBg};
  border-color: ${SUDOKU_COLORS.btnDisabledBorder};
  border-width: 1.5px;
  border-style: dashed;
  color: ${SUDOKU_COLORS.btnDisabledInk};
  font-weight: 600;
  box-shadow: none;
  cursor: not-allowed;
}
[data-sudoku-root] .sudoku-focus:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px ${SUDOKU_COLORS.paperBg}, 0 0 0 4px ${SUDOKU_COLORS.focusRing};
}
[data-sudoku-root] .sudoku-cell:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 3px ${SUDOKU_COLORS.focusRing};
  z-index: 2;
}
[data-sudoku-root] .sudoku-primary-btn {
  background-color: ${SUDOKU_COLORS.primaryBtnBg};
  color: ${SUDOKU_COLORS.primaryBtnInk};
  box-shadow: 0 3px 0 ${SUDOKU_COLORS.primaryBtnShadow};
}
[data-sudoku-root] .sudoku-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-sudoku-root] .sudoku-secondary-btn {
  border: 2px solid ${SUDOKU_COLORS.btnBorder};
  background-color: ${SUDOKU_COLORS.btnBg};
  color: ${SUDOKU_COLORS.btnInk};
}
[data-sudoku-root] .sudoku-tool-btn.btn-press,
[data-sudoku-root] .sudoku-diff-btn.btn-press {
  transition: transform var(--dur-fast) var(--ease-out), box-shadow var(--dur-fast) var(--ease-out);
}
[data-sudoku-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${SUDOKU_COLORS.overlayBackdrop};
  border-radius: 0.5rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-sudoku-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
}
[data-sudoku-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-sudoku-root] [data-testid="overlay-goal-hint"] {
  color: ${SUDOKU_COLORS.overlayGoalInk};
}
[data-sudoku-root] > div > p {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${SUDOKU_COLORS.inkSoft};
}
@media (min-width: 640px) {
  [data-sudoku-root] > div > p {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-sudoku-root] .anim-board-in,
  [data-sudoku-root] .anim-pop,
  [data-sudoku-root] .anim-shake,
  [data-sudoku-root] .anim-pulse {
    animation: none !important;
    transition: none !important;
  }
}
`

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

function PencilIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M16.862 3.487a2.1 2.1 0 0 1 2.97 2.97L7.5 18.79 3 20l1.21-4.5L16.862 3.487Z"
        stroke="currentColor"
        strokeWidth="2.2"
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

function EraseIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M20 5H9l-6 7 6 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M16 9l-4 6M12 9l4 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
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

export function GameSudoku({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 퍼즐 생성은 클라이언트 effect에서만 (생성이 다소 무거워 로딩 표시 후 진행)
  const [game, setGame] = useState<SudokuGame | null>(null)
  const [grid, setGrid] = useState<Grid | null>(null)
  const [givens, setGivens] = useState<boolean[][] | null>(null)
  const [sel, setSel] = useState<{ r: number; c: number } | null>(null)
  const [notes, setNotes] = useState<number[][]>([]) // length 81, each a list of pencil digits
  const [pencil, setPencil] = useState(false)
  const [mistakes, setMistakes] = useState(0)
  const [solved, setSolved] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [anims, setAnims] = useState<CellAnim[]>([])
  const [undoCount, setUndoCount] = useState(0)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [isNewBest, setIsNewBest] = useState(false)

  const [difficulty, setDifficulty] = useState<Difficulty>('easy')
  const [genKey, setGenKey] = useState(0) // bump → regenerate a puzzle
  const [best, setBest] = useState<BestTimes>({})

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && game !== null)

  // Refs for reading latest values inside keyboard / timer / pointer handlers.
  const rootRef = useRef<HTMLDivElement | null>(null)
  const gridRef = useRef<Grid | null>(null)
  const notesRef = useRef<number[][]>([])
  const selRef = useRef<{ r: number; c: number } | null>(null)
  const pencilRef = useRef(false)
  const solvedRef = useRef(false)
  const pausedRef = useRef(false)
  const gameRef = useRef<SudokuGame | null>(null)
  const givensRef = useRef<boolean[][] | null>(null)
  const bestRef = useRef<BestTimes>({})
  const undoStackRef = useRef<UndoSnapshot[]>([])
  const runningStartRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef<number>(0)
  const seqRef = useRef(0)
  const solvedAtRef = useRef<number>(-Infinity)
  const lastCellPointerAtRef = useRef<number>(-Infinity)
  const confirmTimerRef = useRef<number | null>(null)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const mistakesRef = useRef<number>(0)

  pendingConfirmRef.current = pendingConfirm
  bestRef.current = best
  mistakesRef.current = mistakes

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

  const commitGrid = useCallback((g: Grid) => {
    gridRef.current = g
    setGrid(g)
  }, [])
  const commitNotes = useCallback((n: number[][]) => {
    notesRef.current = n
    setNotes(n)
  }, [])
  const commitSel = useCallback((s: { r: number; c: number } | null) => {
    selRef.current = s
    setSel(s)
  }, [])

  const flushElapsed = useCallback((): number => {
    if (runningStartRef.current !== null) {
      accumulatedMsRef.current += Math.max(0, Date.now() - runningStartRef.current)
      runningStartRef.current = null
    }
    return accumulatedMsRef.current
  }, [])

  // Load persisted best times once.
  useEffect(() => {
    setBest(loadBest(storageKey))
  }, [storageKey])

  // Clear timers on unmount.
  useEffect(() => () => clearConfirmTimer(), [clearConfirmTimer])

  // Generate the puzzle on the client whenever difficulty or genKey changes.
  useEffect(() => {
    clearConfirmTimer()
    setPendingConfirm(null)
    setGame(null)
    setGrid(null)
    gameRef.current = null
    gridRef.current = null
    runningStartRef.current = null
    accumulatedMsRef.current = 0
    let cancelled = false
    const id = window.setTimeout(() => {
      if (cancelled) return
      const g = newGame(difficulty, Math.random)
      const mask = g.puzzle.map((row) => row.map((v) => v !== 0))
      gameRef.current = g
      givensRef.current = mask
      accumulatedMsRef.current = 0
      runningStartRef.current = Date.now()
      solvedRef.current = false
      pausedRef.current = false
      pencilRef.current = false
      undoStackRef.current = []
      solvedAtRef.current = -Infinity
      setGame(g)
      setGivens(mask)
      commitGrid(g.puzzle.map((row) => [...row]))
      commitNotes(Array.from({ length: SIZE * SIZE }, () => []))
      commitSel(null)
      setPencil(false)
      setMistakes(0)
      setSolved(false)
      setPaused(false)
      setElapsed(0)
      setUndoCount(0)
      setIsNewBest(false)
      setAnims(Array.from({ length: SIZE * SIZE }, () => null))
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(id)
    }
  }, [difficulty, genKey, clearConfirmTimer, commitGrid, commitNotes, commitSel])

  // Wall-clock timer, counting up only while active (unsolved & unpaused).
  useEffect(() => {
    if (!game || solved || paused) return
    runningStartRef.current = Date.now()
    const id = window.setInterval(() => {
      const liveDelta = runningStartRef.current !== null ? Math.max(0, Date.now() - runningStartRef.current) : 0
      setElapsed(Math.floor((accumulatedMsRef.current + liveDelta) / 1000))
    }, 250)
    return () => {
      flushElapsed()
      window.clearInterval(id)
    }
  }, [game, solved, paused, flushElapsed])

  // Auto-pause when tab becomes hidden so timer never ticks away off-screen.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && gameRef.current && !solvedRef.current && !pausedRef.current) {
        const totalMs = flushElapsed()
        setElapsed(Math.floor(totalMs / 1000))
        pausedRef.current = true
        setPaused(true)
        dismissConfirm()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [dismissConfirm, flushElapsed])

  // Blur any internal element when paused or solved so keyboard focus never stays trapped behind overlay.
  useEffect(() => {
    if (!solved && !paused) return
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active) && !isTypingTarget(active)) {
      active.blur()
    }
  }, [solved, paused])

  const setAnimFor = useCallback(
    (updates: Array<[number, string]>) => {
      if (reducedRef.current) return
      setAnims((prev) => {
        const next = [...prev]
        for (const [i, cls] of updates) next[i] = { cls, key: ++seqRef.current }
        return next
      })
    },
    [reducedRef],
  )

  const hasGameProgress = useCallback((): boolean => {
    if (mistakesRef.current > 0 || undoStackRef.current.length > 0) return true
    const g = gridRef.current
    const gv = givensRef.current
    if (g && gv) {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (!gv[r][c] && g[r][c] !== 0) return true
        }
      }
    }
    return notesRef.current.some((arr) => arr.length > 0)
  }, [])

  const startNewGameNow = useCallback(() => {
    dismissConfirm()
    setGenKey((k) => k + 1)
  }, [dismissConfirm])

  const chooseDifficultyNow = useCallback(
    (d: Difficulty) => {
      dismissConfirm()
      if (d === difficulty) setGenKey((k) => k + 1)
      else setDifficulty(d)
    },
    [difficulty, dismissConfirm],
  )

  const requestNewGame = useCallback(() => {
    if (!gameRef.current) return
    if (solvedRef.current || !hasGameProgress()) {
      startNewGameNow()
      return
    }
    if (pendingConfirmRef.current?.kind === 'new') {
      startNewGameNow()
      return
    }
    openConfirm({ kind: 'new' })
  }, [hasGameProgress, openConfirm, startNewGameNow])

  const requestDifficulty = useCallback(
    (d: Difficulty) => {
      if (d === difficulty) {
        dismissConfirm()
        return
      }
      if (!gameRef.current || solvedRef.current || !hasGameProgress()) {
        chooseDifficultyNow(d)
        return
      }
      if (pendingConfirmRef.current?.kind === 'difficulty' && pendingConfirmRef.current.difficulty === d) {
        chooseDifficultyNow(d)
        return
      }
      openConfirm({ kind: 'difficulty', difficulty: d })
    },
    [chooseDifficultyNow, difficulty, dismissConfirm, hasGameProgress, openConfirm],
  )

  const confirmPendingAction = useCallback(() => {
    const p = pendingConfirmRef.current
    if (!p) return
    if (p.kind === 'new') startNewGameNow()
    else chooseDifficultyNow(p.difficulty)
  }, [chooseDifficultyNow, startNewGameNow])

  const togglePause = useCallback(() => {
    if (!gameRef.current || solvedRef.current) return
    dismissConfirm()
    setPaused((prev) => {
      const next = !prev
      pausedRef.current = next
      return next
    })
  }, [dismissConfirm])

  const pushUndo = useCallback((g: Grid, n: number[][], s: { r: number; c: number } | null) => {
    undoStackRef.current.push({
      grid: g.map((row) => [...row]),
      notes: cloneNotes(n),
      sel: s ? { ...s } : null,
    })
    setUndoCount(undoStackRef.current.length)
  }, [])

  // Core entry: place a digit into the selected (non-given) cell (or explicit override cell for Hint).
  const inputDigit = useCallback(
    (d: number, opts?: { forceValue?: boolean; target?: { r: number; c: number } }) => {
      const g = gridRef.current
      const gm = gameRef.current
      const gv = givensRef.current
      const s = opts?.target ?? selRef.current
      if (!g || !gm || !gv || !s || solvedRef.current || pausedRef.current) return
      const { r, c } = s
      if (gv[r][c]) return // givens are immutable
      const i = idxOf(r, c)
      dismissConfirm()

      if (pencilRef.current && !opts?.forceValue) {
        // Guard: never silently mutate hidden notes behind an already-filled cell.
        if (g[r][c] !== 0) return
        pushUndo(g, notesRef.current, s)
        const nn = notesRef.current.map((arr, k) => (k === i ? [...arr] : arr))
        const at = nn[i].indexOf(d)
        if (at >= 0) nn[i].splice(at, 1)
        else nn[i].push(d)
        commitNotes(nn)
        play('flip')
        return
      }

      if (g[r][c] === d) return // no change

      pushUndo(g, notesRef.current, s)

      // Which units were already complete before the move?
      const beforeRow = unitComplete(g, rowCells(r))
      const beforeCol = unitComplete(g, colCells(c))
      const beforeBox = unitComplete(g, boxCells(r, c))

      const next = setCell(g, r, c, d)
      const correct = d === gm.solution[r][c]
      // Auto-clear peer notes only on correct placements so non-duplicate wrong entries never erase valid candidates; always clear notes in this cell.
      if (correct) {
        commitNotes(clearPeerNotes(notesRef.current, r, c, d))
      } else if (notesRef.current[i]?.length) {
        commitNotes(notesRef.current.map((arr, k) => (k === i ? [] : arr)))
      }
      commitGrid(next)

      if (!correct) {
        setMistakes((m) => m + 1)
        setAnimFor([[i, 'anim-shake']])
        play('error')
      } else {
        setAnimFor([[i, 'anim-pop']])
        play('move')
      }

      // Flash newly-completed correct units.
      const flashIdx = new Set<number>()
      const addUnit = (before: boolean, cells: Array<[number, number]>) => {
        if (!before && unitComplete(next, cells)) for (const [rr, cc] of cells) flashIdx.add(idxOf(rr, cc))
      }
      addUnit(beforeRow, rowCells(r))
      addUnit(beforeCol, colCells(c))
      addUnit(beforeBox, boxCells(r, c))
      if (flashIdx.size) setAnimFor([...flashIdx].map((k) => [k, 'anim-pulse'] as [number, string]))

      if (isSolved(next)) {
        solvedRef.current = true
        solvedAtRef.current = Date.now()
        const finalTotalMs = flushElapsed()
        const finalSec = Math.floor(finalTotalMs / 1000)
        const prevBest = bestRef.current[gm.difficulty]
        setIsNewBest(prevBest === undefined || finalSec < prevBest)
        setSolved(true)
        setElapsed(finalSec)
        play('win')
        // 개인 기록: 완료 판수 누적(스도쿠는 패배 없음 → 항상 승) → 스탯 패널이 읽는다.
        recordResult(storageKey.replace(/^best:/, ''), { won: true })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commitGrid, commitNotes, dismissConfirm, flushElapsed, play, pushUndo, setAnimFor],
  )

  const eraseCell = useCallback(() => {
    const g = gridRef.current
    const gv = givensRef.current
    const s = selRef.current
    if (!g || !gv || !s || solvedRef.current || pausedRef.current) return
    const { r, c } = s
    if (gv[r][c]) return
    const i = idxOf(r, c)
    const hadNotes = notesRef.current[i]?.length
    if (g[r][c] === 0 && !hadNotes) return
    dismissConfirm()
    pushUndo(g, notesRef.current, s)
    if (g[r][c] !== 0) {
      commitGrid(setCell(g, r, c, 0))
      setAnimFor([[i, 'anim-pop']])
    }
    if (hadNotes) commitNotes(notesRef.current.map((arr, k) => (k === i ? [] : arr)))
    play('flip')
  }, [commitGrid, commitNotes, dismissConfirm, play, pushUndo, setAnimFor])

  const undo = useCallback(() => {
    if (solvedRef.current || pausedRef.current) return
    const snap = undoStackRef.current.pop()
    if (!snap) return
    dismissConfirm()
    commitGrid(snap.grid)
    commitNotes(snap.notes)
    commitSel(snap.sel)
    setUndoCount(undoStackRef.current.length)
    play('flip')
  }, [commitGrid, commitNotes, commitSel, dismissConfirm, play])

  const applyHint = useCallback(() => {
    const g = gridRef.current
    const gm = gameRef.current
    const gv = givensRef.current
    if (!g || !gm || !gv || solvedRef.current || pausedRef.current) return
    const target = findHintTarget(g, gm.solution, gv, selRef.current)
    if (!target) return
    commitSel({ r: target.r, c: target.c })
    inputDigit(target.digit, { forceValue: true, target: { r: target.r, c: target.c } })
  }, [commitSel, inputDigit])

  const moveSel = useCallback(
    (dr: number, dc: number) => {
      if (solvedRef.current || pausedRef.current) return
      const s = selRef.current ?? { r: 0, c: 0 }
      const r = Math.max(0, Math.min(SIZE - 1, s.r + dr))
      const c = Math.max(0, Math.min(SIZE - 1, s.c + dc))
      commitSel({ r, c })
      // Keep roving focus synced when user is navigating inside the grid.
      const board = rootRef.current?.querySelector<HTMLElement>('[data-testid="sudoku-board"]')
      if (board && document.activeElement && board.contains(document.activeElement)) {
        const nextCell = board.querySelector<HTMLElement>(`[data-row="${r}"][data-col="${c}"]`)
        nextCell?.focus()
      }
    },
    [commitSel],
  )

  const togglePencil = useCallback(() => {
    if (solvedRef.current || pausedRef.current) return
    setPencil((p) => {
      pencilRef.current = !p
      return !p
    })
  }, [])

  // Physical keyboard support — guarded for modifiers, IME, repeat, typing targets, external buttons, pause, solved.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (!gameRef.current) return

      const k = e.key

      if (k === 'Escape') {
        if (pendingConfirmRef.current) {
          e.preventDefault()
          dismissConfirm()
        } else if (pausedRef.current) {
          e.preventDefault()
          togglePause()
        }
        return
      }

      if (solvedRef.current) return

      // Guard external interactive elements (Mute, New, Difficulty, toolbar buttons, links) so keyboard focus is never hijacked.
      const interactive =
        e.target instanceof Element ? e.target.closest('button, a, [role="button"], summary') : null
      if (interactive !== null) return

      if (k === 'p' || k === 'P') {
        e.preventDefault()
        togglePause()
        return
      }

      if (pausedRef.current) return

      if (k >= '1' && k <= '9') {
        e.preventDefault()
        inputDigit(Number(k))
      } else if (k === 'Backspace' || k === 'Delete' || k === '0') {
        e.preventDefault()
        eraseCell()
      } else if (k === 'ArrowLeft') {
        e.preventDefault()
        moveSel(0, -1)
      } else if (k === 'ArrowRight') {
        e.preventDefault()
        moveSel(0, 1)
      } else if (k === 'ArrowUp') {
        e.preventDefault()
        moveSel(-1, 0)
      } else if (k === 'ArrowDown') {
        e.preventDefault()
        moveSel(1, 0)
      } else if (k === 'n' || k === 'N') {
        e.preventDefault()
        togglePencil()
      } else if (k === 'z' || k === 'Z') {
        e.preventDefault()
        undo()
      } else if (k === 'h' || k === 'H') {
        e.preventDefault()
        applyHint()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [applyHint, dismissConfirm, eraseCell, inputDigit, moveSel, togglePause, togglePencil, undo])

  // Persist best time on solve.
  useEffect(() => {
    if (!solved || !game) return
    setBest((prev) => {
      const current = prev[game.difficulty]
      if (current !== undefined && current <= elapsed) return prev
      const next = { ...prev, [game.difficulty]: elapsed }
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        /* ignore quota errors */
      }
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved])

  const conflicts = useMemo(() => (grid ? findConflicts(grid) : new Set<string>()), [grid])

  // Per-digit remaining counts based on accurate placements so wrong entries never exhaust a digit key.
  const remaining = useMemo(
    () => (grid && game ? remainingDigitCounts(grid, game.solution) : new Array<number>(SIZE + 1).fill(SIZE)),
    [grid, game],
  )

  const selValue = sel && grid ? grid[sel.r][sel.c] : 0
  const bestForDifficulty = best[difficulty]

  const onSolvedPrimary = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - solvedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      if (!gameRef.current) return
      const nextDiff = NEXT_DIFFICULTY[gameRef.current.difficulty]
      if (nextDiff) chooseDifficultyNow(nextDiff)
      else startNewGameNow()
    },
    [chooseDifficultyNow, startNewGameNow],
  )

  const onSolvedReplay = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - solvedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      startNewGameNow()
    },
    [startNewGameNow],
  )

  const onCellPointerDown = useCallback(
    (r: number, c: number, e: ReactPointerEvent<HTMLDivElement>) => {
      if (solvedRef.current || pausedRef.current) return
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastCellPointerAtRef.current = Date.now()
      commitSel({ r, c })
    },
    [commitSel],
  )

  const onCellClick = useCallback(
    (r: number, c: number) => {
      if (solvedRef.current || pausedRef.current) return
      if (Date.now() - lastCellPointerAtRef.current < POINTER_COMPAT_CLICK_MS) return
      commitSel({ r, c })
    },
    [commitSel],
  )

  const onCellKeyDown = useCallback(
    (r: number, c: number, e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        if (!solvedRef.current && !pausedRef.current) commitSel({ r, c })
      }
    },
    [commitSel],
  )

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const hintMode = solved ? 'solved' : paused ? 'paused' : pencil ? 'notes' : 'playing'
  const hintCopy = statusHintCopy(hintMode)
  const hint = (
    <span className="sm:hidden" data-testid="sudoku-mobile-hint">
      {hintCopy.mobile}
    </span>
  )

  const stats = [
    { label: 'Mistakes', value: mistakes, testId: 'mistakes' },
    { label: 'Time', value: fmtTime(elapsed), testId: 'time' },
    { label: 'Best', value: bestForDifficulty !== undefined ? fmtTime(bestForDifficulty) : '—', testId: 'best-time' },
  ]

  const pauseHeaderButton = (
    <button
      type="button"
      onClick={togglePause}
      disabled={!game || solved}
      aria-label={paused ? 'Resume game' : 'Pause game'}
      aria-pressed={paused}
      title={paused ? 'Resume (P)' : 'Pause (P)'}
      data-testid="sudoku-pause-btn"
      className="btn-press sudoku-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2 text-sm font-bold transition-colors"
    >
      {paused ? <PlayIcon /> : <PauseIcon />}
    </button>
  )

  const difficultyBar = (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl border p-0.5 sm:p-1"
      style={{
        backgroundColor: SUDOKU_COLORS.segmentTrackBg,
        borderColor: SUDOKU_COLORS.segmentBorder,
      }}
      role="group"
      aria-label="Difficulty"
    >
      {DIFFICULTIES.map((d) => {
        const active = difficulty === d
        const isPending = pendingConfirm?.kind === 'difficulty' && pendingConfirm.difficulty === d
        return (
          <button
            key={d}
            type="button"
            onClick={(e) => {
              blurOnPointer(e)
              requestDifficulty(d)
            }}
            aria-pressed={active}
            className="btn-press sudoku-diff-btn sudoku-focus h-11 rounded-lg px-2 text-xs font-extrabold tracking-wide sm:text-sm"
            style={{
              backgroundColor: active
                ? SUDOKU_COLORS.segmentActiveBg
                : isPending
                  ? SUDOKU_COLORS.confirmBg
                  : SUDOKU_COLORS.segmentInactiveBg,
              color: active
                ? SUDOKU_COLORS.segmentActiveInk
                : isPending
                  ? SUDOKU_COLORS.confirmInk
                  : SUDOKU_COLORS.segmentInactiveInk,
              border: active
                ? `2px solid ${SUDOKU_COLORS.segmentActiveBg}`
                : isPending
                  ? `2px solid ${SUDOKU_COLORS.confirmBorder}`
                  : `1px solid ${SUDOKU_COLORS.segmentBorder}`,
            }}
          >
            {DIFF_LABEL[d]}
          </button>
        )
      })}
    </div>
  )

  if (!grid || !givens || !game) {
    return (
      <div ref={rootRef} data-sudoku-root className="w-full">
        <style>{SUDOKU_STYLE}</style>
        <GameShell
          compactHeader
          readableLabels
          maxWidthClassName="max-w-[736px]"
          stats={stats}
          headerActions={pauseHeaderButton}
          onNewGame={requestNewGame}
          newGameLabel="New"
          newGameVariant="ghost"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          hint={hint}
        >
          <div className="grid grid-cols-1 gap-1 sm:gap-2.5 md:grid-cols-[minmax(0,416px)_minmax(0,1fr)] md:items-start md:gap-3.5">
            <div className="md:col-start-2 md:row-start-1">{difficultyBar}</div>
            <div className="sudoku-board-frame mx-auto w-[min(100%,324px)] rounded-2xl p-[3px] sm:p-2 md:col-start-1 md:row-span-4 md:row-start-1 md:w-full md:p-2.5">
              <div
                className="aspect-square w-full rounded-lg"
                style={{
                  backgroundColor: SUDOKU_COLORS.cellDefaultBg,
                  border: `${BOX_DIVIDER_PX}px solid ${SUDOKU_COLORS.boardOuterBorder}`,
                }}
                data-testid="sudoku-loading"
              />
            </div>
            {/* Skeleton placeholders matched to mounted toolbar + numpad + shortcuts card -> 0px internal CLS */}
            <div aria-hidden="true" className="h-11 md:col-start-2 md:row-start-2" />
            <div aria-hidden="true" className="grid grid-cols-5 gap-1 md:col-start-2 md:row-start-3 md:grid-cols-3 md:gap-1.5">
              {Array.from({ length: 9 }, (_, i) => (
                <div key={i} className="h-11 rounded-xl md:min-h-[50px]" />
              ))}
              <div className="h-11 rounded-xl md:col-span-3" />
            </div>
            <div
              aria-hidden="true"
              className="hidden rounded-xl border px-3 py-2 text-xs leading-relaxed sm:block md:col-start-2 md:row-start-4"
              style={{ borderColor: 'transparent' }}
            >
              <p className="font-bold">&nbsp;</p>
              <p className="mt-0.5">&nbsp;</p>
            </div>
          </div>
        </GameShell>
      </div>
    )
  }

  const nextDiff = NEXT_DIFFICULTY[game.difficulty]

  return (
    <div ref={rootRef} data-sudoku-root className="w-full">
      <style>{SUDOKU_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[736px]"
        stats={stats}
        headerActions={pauseHeaderButton}
        onNewGame={requestNewGame}
        newGameLabel="New"
        newGameVariant="ghost"
        newGameDisabled={solved}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="grid grid-cols-1 gap-1 sm:gap-2.5 md:grid-cols-[minmax(0,416px)_minmax(0,1fr)] md:items-start md:gap-3.5">
          {/* Difficulty segment: top row on mobile, top of right column on desktop */}
          <div className="md:col-start-2 md:row-start-1">{difficultyBar}</div>

          {/* 9x9 Garden Paper Board: centered on mobile, full left column on desktop */}
          <div className="sudoku-board-frame anim-board-in relative mx-auto w-[min(100%,324px)] rounded-2xl p-[3px] sm:p-2 md:col-start-1 md:row-span-4 md:row-start-1 md:w-full md:p-2.5">
            {/* UX #8 inline confirm banner overlaid on top of board — 0px CLS */}
            {pendingConfirm && !solved && (
              <div
                role="alert"
                data-testid="sudoku-confirm-bar"
                className="absolute inset-x-2 top-2 z-30 flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1.5 shadow-md"
                style={{
                  backgroundColor: SUDOKU_COLORS.confirmBg,
                  borderColor: SUDOKU_COLORS.confirmBorder,
                  color: SUDOKU_COLORS.confirmInk,
                }}
              >
                <span className="text-xs font-extrabold sm:text-sm">
                  {pendingConfirm.kind === 'new'
                    ? 'Reset current puzzle?'
                    : `Switch to ${DIFF_LABEL[pendingConfirm.difficulty]}?`}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      blurOnPointer(e)
                      dismissConfirm()
                    }}
                    className="btn-press sudoku-focus sudoku-secondary-btn min-h-11 rounded-lg px-2.5 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="sudoku-confirm-yes"
                    onClick={(e) => {
                      blurOnPointer(e)
                      confirmPendingAction()
                    }}
                    className="btn-press sudoku-focus min-h-11 rounded-lg px-3 text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor: SUDOKU_COLORS.confirmActionBg,
                      color: SUDOKU_COLORS.confirmActionInk,
                    }}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}

            <div
              className="relative grid aspect-square w-full grid-rows-9 overflow-hidden rounded-lg"
              style={{
                border: `${BOX_DIVIDER_PX}px solid ${SUDOKU_COLORS.boardOuterBorder}`,
                backgroundColor: SUDOKU_COLORS.cellDefaultBg,
              }}
              data-testid="sudoku-board"
              role="grid"
              aria-label="Sudoku board"
            >
              {grid.map((row, r) => (
                <div key={r} role="row" className="grid grid-cols-9">
                  {row.map((val, c) => {
                    const i = idxOf(r, c)
                    const given = givens[r][c]
                    const isSel = sel?.r === r && sel?.c === c
                    const inPeer = isPeerCell(sel, r, c)
                    const sameNumber = selValue !== 0 && val === selValue && !isSel
                    const duplicateConflict = conflicts.has(`${r},${c}`)
                    const wrongUserEntry = isWrongEntry(grid, game.solution, givens, r, c)
                    const hasError = wrongUserEntry || duplicateConflict
                    const cellNotes = notes[i] ?? []
                    const anim = anims[i]

                    // Roving tabIndex: only 1 tabbable cell while active; -1 for all cells during Pause/Solved.
                    const isTabTarget = !solved && !paused && (sel ? isSel : r === 0 && c === 0)

                    // Determine background color with crisp hierarchy:
                    // Error/conflict → Selected → Same number → Peer → Given → Default.
                    let bg: string = given ? SUDOKU_COLORS.cellGivenBg : SUDOKU_COLORS.cellDefaultBg
                    if (given && duplicateConflict) bg = SUDOKU_COLORS.cellGivenConflictBg
                    else if (hasError) bg = SUDOKU_COLORS.cellErrorBg
                    else if (isSel) bg = SUDOKU_COLORS.cellSelectedBg
                    else if (sameNumber) bg = SUDOKU_COLORS.cellSameNumBg
                    else if (inPeer) bg = SUDOKU_COLORS.cellPeerBg

                    // Ink color & weight: conflicting givens ALWAYS keep font-extrabold + distinct oxblood ink.
                    const textColor =
                      given && duplicateConflict
                        ? SUDOKU_COLORS.givenConflictInk
                        : hasError
                          ? SUDOKU_COLORS.errorInk
                          : given
                            ? SUDOKU_COLORS.givenInk
                            : SUDOKU_COLORS.userInk

                    const fontWeightClass = given ? 'font-extrabold' : 'font-bold'

                    const cellStyle: CSSProperties = {
                      backgroundColor: bg,
                      color: textColor,
                      borderRight:
                        c === 8
                          ? 'none'
                          : c % 3 === 2
                            ? `${BOX_DIVIDER_PX}px solid ${SUDOKU_COLORS.boxDivider}`
                            : `1px solid ${SUDOKU_COLORS.cellBorder}`,
                      borderBottom:
                        r === 8
                          ? 'none'
                          : r % 3 === 2
                            ? `${BOX_DIVIDER_PX}px solid ${SUDOKU_COLORS.boxDivider}`
                            : `1px solid ${SUDOKU_COLORS.cellBorder}`,
                      // Preserve crisp selection ring (2px inset + 1px outer) so candidate notes have breathing space from the border.
                      boxShadow: isSel
                        ? `inset 0 0 0 2px ${SUDOKU_COLORS.cellSelectedRing}, 0 0 0 1px ${SUDOKU_COLORS.cellSelectedRing}`
                        : undefined,
                      zIndex: isSel ? 1 : undefined,
                    }

                    const statusDesc = [
                      val ? `${val}` : 'empty',
                      given ? 'given' : '',
                      hasError ? 'error' : '',
                      val === 0 && cellNotes.length > 0 ? `notes ${cellNotes.join(' ')}` : '',
                    ]
                      .filter(Boolean)
                      .join(', ')

                    return (
                      <div
                        key={i}
                        role="gridcell"
                        tabIndex={isTabTarget ? 0 : -1}
                        aria-selected={isSel}
                        aria-readonly={given ? 'true' : undefined}
                        aria-invalid={hasError ? 'true' : undefined}
                        aria-label={`Row ${r + 1}, Column ${c + 1}, ${statusDesc}`}
                        data-testid="sudoku-cell"
                        data-row={r}
                        data-col={c}
                        data-given={given}
                        data-selected={isSel ? 'true' : undefined}
                        data-peer={inPeer ? 'true' : undefined}
                        data-same-number={sameNumber ? 'true' : undefined}
                        data-error={hasError ? 'true' : undefined}
                        data-conflict={duplicateConflict ? 'true' : undefined}
                        onPointerDown={(e) => onCellPointerDown(r, c, e)}
                        onClick={() => onCellClick(r, c)}
                        onKeyDown={(e) => onCellKeyDown(r, c, e)}
                        style={cellStyle}
                        className={`sudoku-cell relative flex cursor-pointer select-none items-center justify-center text-lg leading-none transition-colors sm:text-xl md:text-2xl ${fontWeightClass}`}
                      >
                        {val !== 0 ? (
                          <span key={anim?.key ?? 'v'} className={anim?.cls ?? ''}>
                            {val}
                          </span>
                        ) : cellNotes.length > 0 ? (
                          <span
                            data-testid="cell-notes"
                            className="box-border grid h-full w-full grid-cols-3 grid-rows-3 p-[4px] text-[9px] leading-none sm:p-[5px] sm:text-[10px]"
                          >
                            {Array.from({ length: 9 }, (_, n) => {
                              const digit = n + 1
                              const activeNote = cellNotes.includes(digit)
                              const matchedNote = activeNote && selValue === digit
                              return (
                                <span
                                  key={n}
                                  className={`flex items-center justify-center ${
                                    matchedNote ? 'font-extrabold underline' : 'font-bold'
                                  }`}
                                  style={{
                                    color: matchedNote ? SUDOKU_COLORS.noteMatchInk : SUDOKU_COLORS.noteInk,
                                  }}
                                >
                                  {activeNote ? digit : ''}
                                </span>
                              )
                            })}
                          </span>
                        ) : null}

                        {/* Non-color error marker for user mistakes (colorblind accessible) */}
                        {wrongUserEntry && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: SUDOKU_COLORS.errorInk }}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}

              {/* Anti-peek Pause Curtain */}
              {paused && !solved && (
                <div
                  data-testid="sudoku-pause-curtain"
                  role="dialog"
                  aria-label="Game paused"
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 p-4 text-center"
                  style={{
                    backgroundColor: SUDOKU_COLORS.pauseCurtainBg,
                    color: SUDOKU_COLORS.inkDeep,
                  }}
                >
                  <p className="text-xl font-extrabold tracking-tight">Game Paused</p>
                  <p className="text-sm font-semibold tabular-nums" style={{ color: SUDOKU_COLORS.inkSoft }}>
                    {DIFF_LABEL[game.difficulty]} · {fmtTime(elapsed)}
                  </p>
                  <button
                    type="button"
                    data-testid="sudoku-resume-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      togglePause()
                    }}
                    className="btn-press sudoku-focus sudoku-primary-btn inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-extrabold"
                  >
                    <PlayIcon />
                    <span>Resume</span>
                  </button>
                </div>
              )}

              {/* Garden Paper Cozy Solved Overlay — GameOverlay.tsx untouched */}
              <GameOverlay show={solved} variant="win" title="Solved!" testId="you-win" tone="cozy" compact keepSeat quietNext>
                {(mistakes === 0 || isNewBest) && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {mistakes === 0 && (
                      <span
                        data-testid="sudoku-flawless-badge"
                        className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                        style={{
                          backgroundColor: SUDOKU_COLORS.badgeFlawlessBg,
                          color: SUDOKU_COLORS.badgeFlawlessInk,
                        }}
                      >
                        Flawless · 0 mistakes
                      </span>
                    )}
                    {isNewBest && (
                      <span
                        data-testid="sudoku-new-best-badge"
                        className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                        style={{
                          backgroundColor: SUDOKU_COLORS.badgeBestBg,
                          color: SUDOKU_COLORS.badgeBestInk,
                        }}
                      >
                        New best!
                      </span>
                    )}
                  </div>
                )}
                <p className="text-sm font-bold tabular-nums sm:text-base" style={{ color: SUDOKU_COLORS.inkDeep }}>
                  {DIFF_LABEL[game.difficulty]} · {fmtTime(elapsed)}
                  {mistakes > 0 ? ` · ${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'}` : ''}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <GameButton
                    onClick={onSolvedPrimary}
                    data-testid="sudoku-next-difficulty-btn"
                    className="sudoku-primary-btn sudoku-focus min-h-11 px-4 py-2 text-sm font-extrabold"
                  >
                    {nextDifficultyCta(game.difficulty)}
                  </GameButton>
                  {nextDiff && (
                    <GameButton
                      variant="ghost"
                      onClick={onSolvedReplay}
                      data-testid="sudoku-replay-btn"
                      className="sudoku-secondary-btn sudoku-focus min-h-11 px-3 py-2 text-xs font-bold"
                    >
                      Play {DIFF_LABEL[game.difficulty]} again
                    </GameButton>
                  )}
                </div>
              </GameOverlay>
            </div>
          </div>

          {/* Compact 1-row Action Toolbar: Undo · Notes ON/OFF · Hint */}
          <div
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] gap-1.5 md:col-start-2 md:row-start-2"
            role="group"
            aria-label="Board tools"
          >
            <button
              type="button"
              data-testid="sudoku-undo-btn"
              onClick={(e) => {
                blurOnPointer(e)
                undo()
              }}
              disabled={solved || paused || undoCount === 0}
              aria-label="Undo"
              className="btn-press sudoku-focus sudoku-tool-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:gap-1.5 sm:text-sm"
              style={{
                backgroundColor:
                  solved || paused || undoCount === 0 ? SUDOKU_COLORS.btnDisabledBg : SUDOKU_COLORS.btnBg,
                borderColor:
                  solved || paused || undoCount === 0 ? SUDOKU_COLORS.btnDisabledBorder : SUDOKU_COLORS.btnBorder,
                color: solved || paused || undoCount === 0 ? SUDOKU_COLORS.btnDisabledInk : SUDOKU_COLORS.btnInk,
              }}
            >
              <UndoIcon />
              <span>Undo</span>
            </button>

            <button
              type="button"
              data-testid="sudoku-notes-btn"
              onClick={(e) => {
                blurOnPointer(e)
                togglePencil()
              }}
              disabled={solved || paused}
              aria-pressed={pencil}
              aria-label={`Notes ${pencil ? 'ON' : 'OFF'}`}
              className="btn-press sudoku-focus sudoku-tool-btn inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-2.5 text-xs font-extrabold sm:text-sm"
              style={{
                backgroundColor:
                  solved || paused
                    ? SUDOKU_COLORS.btnDisabledBg
                    : pencil
                      ? SUDOKU_COLORS.notesOnBg
                      : SUDOKU_COLORS.btnBg,
                borderColor:
                  solved || paused
                    ? SUDOKU_COLORS.btnDisabledBorder
                    : pencil
                      ? SUDOKU_COLORS.notesOnBg
                      : SUDOKU_COLORS.btnBorder,
                color:
                  solved || paused
                    ? SUDOKU_COLORS.btnDisabledInk
                    : pencil
                      ? SUDOKU_COLORS.notesOnInk
                      : SUDOKU_COLORS.btnInk,
              }}
            >
              <PencilIcon />
              <span>Notes</span>
              <span
                data-testid="notes-state-badge"
                className="rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none"
                style={{
                  backgroundColor:
                    solved || paused
                      ? SUDOKU_COLORS.btnDisabledBadgeBg
                      : pencil
                        ? SUDOKU_COLORS.notesOnBadgeBg
                        : SUDOKU_COLORS.notesOffBadgeBg,
                  color:
                    solved || paused
                      ? SUDOKU_COLORS.btnDisabledBadgeInk
                      : pencil
                        ? SUDOKU_COLORS.notesOnBadgeInk
                        : SUDOKU_COLORS.notesOffBadgeInk,
                }}
              >
                {pencil ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              data-testid="sudoku-hint-btn"
              onClick={(e) => {
                blurOnPointer(e)
                applyHint()
              }}
              disabled={solved || paused}
              aria-label="Hint"
              className="btn-press sudoku-focus sudoku-tool-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border-2 px-2 text-xs font-extrabold transition-colors sm:gap-1.5 sm:text-sm"
              style={{
                backgroundColor: solved || paused ? SUDOKU_COLORS.btnDisabledBg : SUDOKU_COLORS.btnBg,
                borderColor: solved || paused ? SUDOKU_COLORS.btnDisabledBorder : SUDOKU_COLORS.btnBorder,
                color: solved || paused ? SUDOKU_COLORS.btnDisabledInk : SUDOKU_COLORS.btnInk,
              }}
            >
              <HintIcon />
              <span>Hint</span>
            </button>
          </div>

          {/* Number Pad: 5x2 (1-9 + Erase, 0 empty slots) on mobile; 3x3 + full-width Erase on desktop */}
          <div
            className="grid grid-cols-5 gap-1 md:col-start-2 md:row-start-3 md:grid-cols-3 md:gap-1.5"
            role="group"
            aria-label="Number pad"
          >
            {Array.from({ length: 9 }, (_, n) => {
              const d = n + 1
              const left = remaining[d]
              const done = left === 0
              const isMatched = selValue === d && !done
              const isLocked = solved || paused
              return (
                <button
                  key={d}
                  type="button"
                  data-testid={`numpad-${d}`}
                  onClick={(e) => {
                    blurOnPointer(e)
                    inputDigit(d)
                  }}
                  disabled={isLocked || done}
                  aria-label={done ? `${d}, completed` : `Enter ${d}, ${left} left`}
                  className="btn-press sudoku-focus sudoku-pad-btn flex h-11 flex-col items-center justify-center rounded-xl border-2 leading-none md:h-auto md:min-h-[50px] md:py-1"
                  style={{
                    backgroundColor: isLocked
                      ? SUDOKU_COLORS.btnDisabledBg
                      : done
                        ? SUDOKU_COLORS.numpadDoneBg
                        : isMatched
                          ? SUDOKU_COLORS.numpadSelectedBg
                          : SUDOKU_COLORS.numpadActiveBg,
                    borderColor: isLocked
                      ? SUDOKU_COLORS.btnDisabledBorder
                      : done
                        ? SUDOKU_COLORS.numpadDoneBorder
                        : SUDOKU_COLORS.btnBorder,
                    color: isLocked
                      ? SUDOKU_COLORS.btnDisabledInk
                      : done
                        ? SUDOKU_COLORS.numpadDoneInk
                        : SUDOKU_COLORS.numpadActiveInk,
                  }}
                >
                  <span className="text-[15px] font-extrabold leading-none md:text-xl">{d}</span>
                  <span
                    data-testid={`numpad-rem-${d}`}
                    className="mt-0.5 text-[10px] font-bold tabular-nums leading-none"
                    style={{
                      color: isLocked
                        ? SUDOKU_COLORS.btnDisabledInk
                        : done
                          ? SUDOKU_COLORS.numpadDoneInk
                          : SUDOKU_COLORS.numpadCountInk,
                    }}
                  >
                    {done ? '✓' : left}
                  </span>
                </button>
              )
            })}
            <button
              type="button"
              data-testid="sudoku-erase-btn"
              onClick={(e) => {
                blurOnPointer(e)
                eraseCell()
              }}
              disabled={solved || paused}
              aria-label="Erase"
              className="btn-press sudoku-focus sudoku-pad-btn flex h-11 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border-2 px-1 text-[11px] font-extrabold leading-none md:col-span-3 md:flex-row md:gap-2 md:text-sm"
              style={{
                backgroundColor: solved || paused ? SUDOKU_COLORS.btnDisabledBg : SUDOKU_COLORS.btnBg,
                borderColor: solved || paused ? SUDOKU_COLORS.btnDisabledBorder : SUDOKU_COLORS.btnBorder,
                color: solved || paused ? SUDOKU_COLORS.btnDisabledInk : SUDOKU_COLORS.btnInk,
              }}
            >
              <EraseIcon />
              <span>Erase</span>
            </button>
          </div>

          {/* Desktop-only Keyboard Legend (single source on >= sm; hidden on mobile; zero 'Tap' copy) */}
          <div
            data-testid="sudoku-shortcuts-card"
            className="hidden rounded-xl border px-3 py-2 text-xs leading-relaxed sm:block md:col-start-2 md:row-start-4"
            style={{
              backgroundColor: SUDOKU_COLORS.pillBg,
              borderColor: SUDOKU_COLORS.pillBorder,
              color: SUDOKU_COLORS.inkSoft,
            }}
          >
            <p className="font-bold" style={{ color: SUDOKU_COLORS.inkDeep }}>
              Keyboard shortcuts
            </p>
            <p className="mt-0.5">
              {hintMode === 'playing'
                ? 'Arrows move · 1–9 place · Backspace erase · N notes · Z undo · H hint · P pause'
                : hintCopy.desktop}
            </p>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
