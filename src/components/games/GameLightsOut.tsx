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
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  LIGHTSOUT_COLORS,
  LOW_LIT_THRESHOLD,
  NEXT_DIFFICULTY,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  countLit,
  createInitialBestByDifficulty,
  evaluateParRating,
  generateLightsOutPuzzle,
  getBestForDifficulty,
  getHintCell,
  nextDifficultyCta,
  recordDifficultyBest,
  statusHintCopy,
  type BestByDifficulty,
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
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-lightsout-root]) {
    padding-top: 0.375rem;
  }
  main[data-world="garden"]:has([data-lightsout-root]) > h1.garden-page-title {
    margin-bottom: 0.25rem;
    font-size: 1.5rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-lightsout-root]) [data-testid="objective"] {
    margin-bottom: 0.375rem;
    padding-block: 0.25rem;
    font-size: 0.8125rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-lightsout-root]) {
    padding: 0.5rem 0.75rem 0.625rem;
  }
}
[data-lightsout-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  gap: 0.25rem;
  align-items: center;
}
[data-lightsout-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-lightsout-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-lightsout-root] [data-testid="game-shell-header"] button {
  border-color: ${LIGHTSOUT_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${LIGHTSOUT_COLORS.pillBg};
  color: ${LIGHTSOUT_COLORS.inkDeep};
}
[data-lightsout-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 6px;
  padding-block: 0;
  font-size: 0.8125rem;
  line-height: 1.1;
}
[data-lightsout-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${LIGHTSOUT_COLORS.inkSoft};
}
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 46px; }
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 54px; }
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 46px; }
[data-lightsout-root] [data-testid="game-shell-stats"] > div:nth-child(4) { min-width: 48px; }
[data-lightsout-root][data-low-lit="true"] [data-testid="game-shell-stats"] > div:nth-child(1) {
  background-color: ${LIGHTSOUT_COLORS.litLowBg};
  border-color: ${LIGHTSOUT_COLORS.litLowBorder};
  color: ${LIGHTSOUT_COLORS.litLowInk};
}
[data-lightsout-root][data-low-lit="true"] [data-testid="game-shell-stats"] > div:nth-child(1) > span {
  color: ${LIGHTSOUT_COLORS.litLowInk};
}
[data-lightsout-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 50px;
  height: 2.75rem;
  padding-inline: 10px;
  font-size: 0.8125rem;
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
[data-lightsout-root] [data-testid="game-shell-header"] button:disabled,
[data-lightsout-root] .lo-tool-btn:disabled {
  opacity: 1;
  background-color: ${LIGHTSOUT_COLORS.btnDisabledBg};
  border-color: ${LIGHTSOUT_COLORS.btnDisabledBorder};
  border-width: 1.5px;
  border-style: solid;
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
[data-lightsout-root] [data-overlay-shield="true"],
[data-lightsout-root] [data-overlay-shield="true"] * {
  pointer-events: none !important;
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
  margin-top: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${LIGHTSOUT_COLORS.inkSoft};
}
@media (min-width: 640px) {
  [data-lightsout-root] > div > p {
    display: none;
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

/** Lit garden lantern flat SVG — warm radiant glow + lantern silhouette + sunburst rays (colorblind accessible). */
function LanternOnIcon() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-[72%] w-[72%]">
      {/* Warm outer glow halo */}
      <circle cx="18" cy="19.5" r="12.5" fill={LIGHTSOUT_COLORS.tileOnGlow} />
      {/* Sunburst rays */}
      <path
        d="M18 2.6V5.2M5.2 19.5H7.8M28.2 19.5H30.8M8.4 9.8L10.3 11.7M27.6 9.8L25.7 11.7M8.8 28.4L10.6 26.6M27.2 28.4L25.4 26.6"
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Lantern handle ring */}
      <path
        d="M15.6 9.2a2.4 2.4 0 0 1 4.8 0"
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Lantern cap */}
      <path
        d="M12.2 11.6h11.6"
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      {/* Glowing glass cage */}
      <rect
        x="11.6"
        y="11.6"
        width="12.8"
        height="15.2"
        rx="3.4"
        fill={LIGHTSOUT_COLORS.tileOnIconCore}
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.3"
      />
      {/* Warm star flame core */}
      <path
        d="M18 14.6L19.4 17.8L22.6 19.2L19.4 20.6L18 23.8L16.6 20.6L13.4 19.2L16.6 17.8Z"
        fill={LIGHTSOUT_COLORS.tileOnIcon}
      />
      {/* Lantern pedestal base */}
      <path
        d="M12.6 29.2h10.8"
        stroke={LIGHTSOUT_COLORS.tileOnIcon}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Unlit garden lantern outline SVG — quiet dark lantern silhouette matching the lit lantern shape. */
function LanternOffIcon() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-[62%] w-[62%]">
      {/* Lantern handle ring */}
      <path
        d="M15.6 9.2a2.4 2.4 0 0 1 4.8 0"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Lantern cap */}
      <path
        d="M12.2 11.6h11.6"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Hollow unlit glass body */}
      <rect
        x="11.8"
        y="11.6"
        width="12.4"
        height="15.2"
        rx="3.4"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.2"
      />
      {/* Quiet unlit wick stub */}
      <path
        d="M18 22.8v-3.2"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Lantern pedestal base */}
      <path
        d="M12.8 29.2h10.4"
        stroke={LIGHTSOUT_COLORS.tileOffIcon}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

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

function StreakIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 2.8c.7 3.2 4.8 5.2 4.8 9.6a4.8 4.8 0 1 1-9.6 0c0-2 .9-3.7 2-5.1.1 1.6 1 2.6 1.8 2.9-.3-2.6.2-5 1-7.4Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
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
  const [, setBest] = useState(0)
  const [bestByDiff, setBestByDiff] = useState<BestByDifficulty>(() =>
    createInitialBestByDifficulty(null),
  )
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
  const [overlayShielded, setOverlayShielded] = useState(false)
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
  const bestByDiffRef = useRef<BestByDifficulty>(createInitialBestByDifficulty(null))
  const solvedAtRef = useRef<number>(-Infinity)
  const lastCellPointerAtRef = useRef<number>(-Infinity)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const overlayShieldedRef = useRef(false)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const pendingConfirmRef = useRef<PendingConfirm>(null)

  pendingConfirmRef.current = pendingConfirm
  activeCellRef.current = activeCell

  const clearOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    overlayShieldedRef.current = false
    setOverlayShielded(false)
  }, [])

  const dismissConfirm = useCallback(() => {
    setPendingConfirm(null)
  }, [])

  const openConfirm = useCallback((next: Exclude<PendingConfirm, null>) => {
    setHoverCell(null)
    setPendingConfirm(next)
  }, [])

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const startBoard = useCallback(
    (diff: LightsOutDifficulty) => {
      clearOverlayShield()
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
    [clearOverlayShield, commit],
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
    const initialBestByDiff = createInitialBestByDifficulty(value > 0 ? value : null)
    bestByDiffRef.current = initialBestByDiff
    setBestByDiff(initialBestByDiff)
  }, [restart, storageKey])

  const handlePress = useCallback(
    (row: number, col: number) => {
      const s = stateRef.current
      if (!s || s.solved || pendingConfirmRef.current) return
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
        setHoverCell(null)
        setKeyboardFocusActive(false)
        setStreak((n) => n + 1)
        play('win')
        const prevBest = bestRef.current
        if (prevBest === 0 || next.moves < prevBest) {
          bestRef.current = next.moves
          setBest(next.moves)
          localStorage.setItem(storageKey, String(next.moves))
        }
        const diffBest = recordDifficultyBest(
          bestByDiffRef.current,
          difficultyRef.current,
          next.moves,
        )
        bestByDiffRef.current = diffBest.next
        setBestByDiff(diffBest.next)
        setIsNewBest(diffBest.isNewBest)
        // 개인 기록: 완료 판수 누적(라이츠아웃은 패배 없음 → 항상 승) + 사용 이동 수 분포.
        recordResult(storageKey.replace(/^best:/, ''), { won: true, bucket: next.moves })
      } else {
        // 'flip' is a soft, short tick — fits a light toggling on/off.
        play('flip')
      }
    },
    [commit, play, storageKey],
  )

  // Clear overlay shield timer on unmount (zero timer/memory leak).
  useEffect(() => () => clearOverlayShield(), [clearOverlayShield])

  // Move focus cleanly to the confirm dialog when opened so board cells are never trapped.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
  }, [pendingConfirm])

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
    clearOverlayShield()
    dismissConfirm()
    undoStackRef.current = []
    originRef.current = null
    setUndoCount(0)
    setHintCell(null)
    setPressKey(0)
    setIsNewBest(false)
    commit({ grid: cloneGrid(init), moves: 0, solved: false })
    play('flip')
  }, [clearOverlayShield, commit, dismissConfirm, play])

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
    openConfirm({ kind: 'new' })
  }, [openConfirm, startBoard])

  const requestReset = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved || s.moves === 0) return
    openConfirm({ kind: 'reset' })
  }, [openConfirm])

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

      if (stateRef.current.solved || pendingConfirmRef.current) return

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
    <span className="sm:hidden" data-testid="lightsout-mobile-hint">
      {hintCopy.mobile}
    </span>
  )

  const currentDiffBest = getBestForDifficulty(bestByDiff, difficulty)
  const bestDisplay = currentDiffBest !== null ? currentDiffBest : '—'
  const stats = [
    { label: 'Lit', value: litCount, testId: 'lit' },
    { label: 'Moves', value: state?.moves ?? 0, testId: 'moves' },
    { label: 'Par', value: par > 0 ? par : '—', testId: 'par' },
    { label: 'Best', value: bestDisplay, testId: 'best' },
  ]

  const soundButton = (
    <button
      type="button"
      data-testid="lightsout-mute-btn"
      onClick={toggleMuted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="btn-press lo-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px]"
    >
      <SoundIcon muted={muted} />
    </button>
  )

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
            className="btn-press lo-focus h-11 rounded-lg px-1.5 text-xs font-extrabold tracking-wide sm:px-2 sm:text-sm"
            style={{
              backgroundColor: active
                ? LIGHTSOUT_COLORS.segmentActiveBg
                : LIGHTSOUT_COLORS.segmentInactiveBg,
              color: active
                ? LIGHTSOUT_COLORS.segmentActiveInk
                : LIGHTSOUT_COLORS.segmentInactiveInk,
              border: active
                ? `2px solid ${LIGHTSOUT_COLORS.segmentActiveBg}`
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
          headerActions={soundButton}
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
  const activeDiffCfg = DIFFICULTY_CONFIGS[difficulty]

  const confirmTitle =
    pendingConfirm?.kind === 'new'
      ? 'Start a fresh puzzle?'
      : pendingConfirm?.kind === 'reset'
        ? 'Reset this board?'
        : pendingConfirm?.kind === 'difficulty'
          ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}?`
          : ''

  const confirmActionLabel =
    pendingConfirm?.kind === 'new'
      ? 'New puzzle'
      : pendingConfirm?.kind === 'reset'
        ? 'Reset board'
        : pendingConfirm?.kind === 'difficulty'
          ? `Play ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}`
          : 'Confirm'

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
        headerActions={soundButton}
        onNewGame={requestNewGame}
        newGameLabel="New"
        newGameVariant="ghost"
        newGameDisabled={state.solved}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="grid grid-cols-1 gap-1.5 sm:gap-2.5 md:grid-cols-[minmax(0,432px)_minmax(0,1fr)] md:grid-rows-[auto_auto_auto_1fr] md:items-start md:gap-x-5 md:gap-y-3">
          {/* Difficulty 3-tier selector (+ compact mobile STREAK badge when streak > 0) */}
          <div className="flex items-center gap-1.5 md:col-start-2 md:row-start-1 md:block">
            <div className="min-w-0 flex-1">{difficultyBar}</div>
            {streak > 0 && (
              <div
                data-testid="lightsout-mobile-streak"
                aria-label={`Streak ${streak}`}
                className="flex h-11 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-extrabold tabular-nums md:hidden"
                style={{
                  backgroundColor: LIGHTSOUT_COLORS.streakBg,
                  borderColor: LIGHTSOUT_COLORS.streakBorder,
                  color: LIGHTSOUT_COLORS.streakInk,
                }}
              >
                <StreakIcon />
                <span className="sr-only">Streak </span>
                <span>×{streak}</span>
              </div>
            )}
          </div>

          {/* 5×5 Garden Lantern Board: centered on mobile, full left column on desktop */}
          <div
            className="anim-board-in relative mx-auto w-[min(100%,300px)] min-[380px]:w-[min(100%,332px)] rounded-2xl p-2 sm:p-2.5 md:col-start-1 md:row-span-4 md:row-start-1 md:w-full md:p-3"
            style={boardFrameStyle}
          >
            {/* Board-centered garden paper confirm modal — dims full 5×5 board without cropping row 1 */}
            {pendingConfirm && !state.solved && (
              <div
                data-testid="lightsout-confirm-backdrop"
                onClick={(e) => {
                  if (e.target === e.currentTarget) dismissConfirm()
                }}
                className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                style={{ backgroundColor: LIGHTSOUT_COLORS.confirmScrim }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="lightsout-confirm-title"
                  data-testid="lightsout-confirm-dialog"
                  className="w-full max-w-[272px] rounded-2xl border-[3px] px-4 py-3.5 text-center sm:max-w-[296px]"
                  style={{
                    backgroundColor: LIGHTSOUT_COLORS.confirmBg,
                    borderColor: LIGHTSOUT_COLORS.confirmBorder,
                    color: LIGHTSOUT_COLORS.confirmInk,
                    boxShadow: `0 5px 0 ${LIGHTSOUT_COLORS.boardShadow}`,
                  }}
                >
                  <p
                    id="lightsout-confirm-title"
                    className="text-sm font-extrabold tracking-tight sm:text-base"
                  >
                    {confirmTitle}
                  </p>
                  <p
                    className="mt-1 text-xs font-semibold"
                    style={{ color: LIGHTSOUT_COLORS.inkSoft }}
                  >
                    Current progress ({state.moves} {state.moves === 1 ? 'move' : 'moves'}) will be
                    cleared.
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                      ref={confirmCancelBtnRef}
                      type="button"
                      data-testid="lightsout-confirm-cancel"
                      onClick={(e) => {
                        blurOnPointer(e)
                        dismissConfirm()
                      }}
                      className="btn-press lo-focus lo-secondary-btn min-h-11 whitespace-nowrap rounded-xl px-3 text-xs font-bold sm:text-sm"
                    >
                      Keep playing
                    </button>
                    <button
                      type="button"
                      data-testid="lightsout-confirm-yes"
                      onClick={(e) => {
                        blurOnPointer(e)
                        confirmPendingAction()
                      }}
                      className="btn-press lo-focus lo-primary-btn min-h-11 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold sm:text-sm"
                    >
                      {confirmActionLabel}
                    </button>
                  </div>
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
                      !state.solved &&
                      !pendingConfirm &&
                      activeCell.row === r &&
                      activeCell.col === c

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
                        ? `inset 0 0 0 2px ${LIGHTSOUT_COLORS.tileOnGlow}, 0 3px 0 ${LIGHTSOUT_COLORS.tileOnShadow}`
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

              {/* Garden Paper Cozy Solved Overlay with 400ms pointer-events-none shield — GameOverlay.tsx untouched */}
              <div
                data-testid="lightsout-overlay-shield"
                data-overlay-shield={overlayShielded ? 'true' : 'false'}
                onClickCapture={(e) => {
                  if (overlayShieldedRef.current && e.detail > 0) {
                    e.preventDefault()
                    e.stopPropagation()
                  }
                }}
                className={`absolute inset-0 z-20 ${
                  !state.solved || overlayShielded ? 'pointer-events-none' : 'pointer-events-auto'
                }`}
              >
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
          </div>

          {/* Desktop-only Streak & Tier Card (no duplicate Par/Lit — top HUD owns Lit/Moves/Par/Best) */}
          <div
            data-testid="lightsout-desktop-status"
            className="hidden items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 md:col-start-2 md:row-start-2 md:flex"
            style={{
              backgroundColor: LIGHTSOUT_COLORS.panelBg,
              borderColor: LIGHTSOUT_COLORS.panelBorder,
              color: LIGHTSOUT_COLORS.inkDeep,
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: LIGHTSOUT_COLORS.streakBg,
                  borderColor: LIGHTSOUT_COLORS.streakBorder,
                  color: LIGHTSOUT_COLORS.streakInk,
                }}
              >
                <StreakIcon />
              </span>
              <div className="flex flex-col leading-tight">
                <span
                  className="text-[11px] font-bold uppercase tracking-wide"
                  style={{ color: LIGHTSOUT_COLORS.inkSoft }}
                >
                  Streak
                </span>
                <span data-testid="lightsout-streak" className="text-lg font-extrabold tabular-nums">
                  {streak}
                </span>
              </div>
            </div>
            <div className="text-right leading-tight">
              <span
                className="block text-[11px] font-bold uppercase tracking-wide"
                style={{ color: LIGHTSOUT_COLORS.inkSoft }}
              >
                {activeDiffCfg.label} tier
              </span>
              <span className="text-xs font-bold tabular-nums">
                {activeDiffCfg.minPar}–{activeDiffCfg.maxPar} optimal moves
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
                    : LIGHTSOUT_COLORS.btnBg,
                borderColor:
                  state.solved || state.moves === 0
                    ? LIGHTSOUT_COLORS.btnDisabledBorder
                    : LIGHTSOUT_COLORS.btnBorder,
                color:
                  state.solved || state.moves === 0
                    ? LIGHTSOUT_COLORS.btnDisabledInk
                    : LIGHTSOUT_COLORS.btnInk,
              }}
            >
              <ResetIcon />
              <span>Reset</span>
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

          {/* Desktop-only Keyboard Legend (single source on >= sm; hidden on mobile; zero 'Tap' copy) */}
          <div
            data-testid="lightsout-shortcuts-card"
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
              {hintMode === 'playing'
                ? 'Arrows move · Space/Enter flip · U undo · R reset · H hint · Esc dismiss'
                : hintCopy.desktop}
            </p>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
