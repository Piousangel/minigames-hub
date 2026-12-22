'use client'

import { PlayZone } from '@/components/game-shell/PlayZone'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  canMove,
  type Difficulty,
  type Direction,
  type MazeState,
  type Pos,
} from '@/lib/games/maze/engine'
import {
  advanceTrail,
  adjacentDirection,
  BOARD_PAD,
  boardViewBoxSize,
  BUMP_DURATION_MS,
  buildWallPathD,
  CELL_UNIT,
  cellCenter,
  cellFogStatus,
  clientPointToCell,
  computePar,
  createMazeForMode,
  createTrailTracker,
  DEFAULT_DIFFICULTY,
  DEFAULT_MODE,
  DIFFICULTY_CONFIGS,
  DIR_ROTATION_DEG,
  FOG_HIDDEN_OPACITY,
  FOG_SEEN_OPACITY,
  formatMazeTime,
  GARDEN_DIFFICULTIES,
  GARDEN_MODES,
  getDailyDateKey,
  glideStatusLabel,
  MAZE_COLORS,
  MODE_CONFIGS,
  nextDifficultyTier,
  OVERLAY_SHIELD_MS,
  parseEdgePairKey,
  pathToSvgPoints,
  rateSolve,
  resetSameMaze,
  revealAroundPlayer,
  solveHintPath,
  solveShortestPath,
  starRatingLabel,
  stepWithAutoRun,
  SWIPE_THRESHOLD_PX,
  TRAIL_ACTIVE_OPACITY,
  TRAIL_BACKTRACK_OPACITY,
  type MazeMode,
  type TrailTracker,
} from '@/lib/games/maze/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameOverlay, GameShell } from '@/components/game-shell'

const KEY_DIRS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  a: 'left',
  A: 'left',
  s: 'down',
  S: 'down',
  d: 'right',
  D: 'right',
}

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'difficulty'; difficulty: Difficulty }
  | { kind: 'mode'; mode: MazeMode }
  | null

function bestKey(storageKey: string, diff: Difficulty): string {
  return `${storageKey}:${diff}:bestMs`
}

// Component-scoped Garden Hedge-Labyrinth styles — all colors from MAZE_COLORS, zero hardcoded hex.
const MAZE_STYLES = `
@keyframes mz-exit-ring {
  0%, 100% { transform: scale(0.86); opacity: 0.72; }
  50% { transform: scale(1.16); opacity: 1; }
}
@keyframes mz-flag-wave {
  0%, 100% { transform: skewY(0deg); }
  50% { transform: skewY(-5deg); }
}
@keyframes mz-bump-up {
  0%, 100% { transform: translate(0, 0); }
  40% { transform: translate(0, -3px); }
}
@keyframes mz-bump-down {
  0%, 100% { transform: translate(0, 0); }
  40% { transform: translate(0, 3px); }
}
@keyframes mz-bump-left {
  0%, 100% { transform: translate(0, 0); }
  40% { transform: translate(-3px, 0); }
}
@keyframes mz-bump-right {
  0%, 100% { transform: translate(0, 0); }
  40% { transform: translate(3px, 0); }
}
@keyframes mz-hint-pulse {
  0%, 100% { opacity: 0.65; }
  50% { opacity: 1; }
}
main[data-world="garden"]:has([data-maze-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  visibility: hidden;
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-maze-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-maze-root]) > h1.garden-page-title {
    margin-bottom: 0.1875rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-maze-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.1875rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-maze-root]) {
    padding: 0.375rem 0.25rem 0.5rem;
  }
}
[data-maze-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-maze-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-maze-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
/* Replace default emoji mute button with custom vector SVG mute button in headerActions */
[data-maze-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-maze-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-maze-root] [data-testid="game-shell-stats"] > div {
  height: 2.75rem;
  min-width: 0;
  justify-content: center;
  padding-inline: 0.375rem;
  padding-block: 0;
  border: 1.5px solid ${MAZE_COLORS.pillBorder};
  border-radius: 0.625rem;
  background-color: ${MAZE_COLORS.pillBg};
  box-shadow: none;
  color: ${MAZE_COLORS.inkDeep};
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-maze-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.05;
  letter-spacing: 0.03em;
  color: ${MAZE_COLORS.inkSoft};
}
[data-maze-root] [data-testid="game-shell-stats"] > div > span:last-child {
  font-size: 0.8125rem;
  line-height: 1.15;
  color: ${MAZE_COLORS.inkDeep};
  text-shadow: none;
}
[data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 48px; }
[data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 58px; }
[data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 54px; }
@media (min-width: 380px) {
  [data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 54px; }
  [data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 66px; }
  [data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 62px; }
}
@media (min-width: 640px) {
  [data-maze-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 0.625rem;
  }
  [data-maze-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-maze-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.875rem;
  }
  [data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 76px; }
  [data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 88px; }
  [data-maze-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 84px; }
}
[data-maze-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  height: 2.75rem;
  min-height: 2.75rem;
  min-width: 48px;
  padding-inline: 0.5rem;
  border: 1.5px solid ${MAZE_COLORS.btnBorder};
  border-radius: 0.625rem;
  background-color: ${MAZE_COLORS.btnBg};
  color: ${MAZE_COLORS.btnInk};
  box-shadow: none;
  font-size: 0.75rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-maze-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 84px;
    padding-inline: 0.75rem;
    font-size: 0.875rem;
  }
}
[data-maze-root] .mz-btn {
  border: 1.5px solid ${MAZE_COLORS.btnBorder};
  background-color: ${MAZE_COLORS.btnBg};
  color: ${MAZE_COLORS.btnInk};
  transition: transform 90ms ease;
}
[data-maze-root] .mz-btn:active:not(:disabled) {
  transform: scale(0.96);
}
[data-maze-root] .mz-btn[aria-pressed="true"] {
  background-color: ${MAZE_COLORS.btnActiveBg};
  border-color: ${MAZE_COLORS.btnActiveBorder};
  color: ${MAZE_COLORS.btnActiveInk};
}
[data-maze-root] .mz-btn:disabled {
  background-color: ${MAZE_COLORS.btnDisabledBg};
  border-color: ${MAZE_COLORS.btnDisabledBorder};
  color: ${MAZE_COLORS.btnDisabledInk};
  opacity: 0.75;
  cursor: not-allowed;
}
[data-maze-root] .mz-seg-group {
  background-color: ${MAZE_COLORS.segTrackBg};
  border: 1.5px solid ${MAZE_COLORS.segTrackBorder};
  border-radius: 0.75rem;
  padding: 2px;
}
[data-maze-root] .mz-seg-btn {
  border: 1.5px solid transparent;
  background-color: transparent;
  color: ${MAZE_COLORS.btnInk};
  border-radius: 0.55rem;
  transition: transform 90ms ease, background-color 120ms ease;
}
[data-maze-root] .mz-seg-btn:active:not(:disabled) {
  transform: scale(0.96);
}
[data-maze-root] .mz-seg-btn[aria-pressed="true"] {
  background-color: ${MAZE_COLORS.btnActiveBg};
  border-color: ${MAZE_COLORS.btnActiveBorder};
  color: ${MAZE_COLORS.btnActiveInk};
}
[data-maze-root] .mz-seg-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}
[data-maze-root] .mz-primary-btn {
  background-color: ${MAZE_COLORS.primaryBtnBg};
  color: ${MAZE_COLORS.primaryBtnInk};
  border: 2px solid ${MAZE_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${MAZE_COLORS.primaryBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-maze-root] .mz-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-maze-root] .mz-accent-btn {
  background-color: ${MAZE_COLORS.accentBtnBg};
  color: ${MAZE_COLORS.accentBtnInk};
  border: 2px solid ${MAZE_COLORS.accentBtnShadow};
  box-shadow: 0 3px 0 ${MAZE_COLORS.accentBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-maze-root] .mz-accent-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-maze-root] button:focus,
[data-maze-root] a:focus,
[data-maze-root] [tabindex]:focus {
  outline: none !important;
}
[data-maze-root] button:focus-visible,
[data-maze-root] a:focus-visible,
[data-maze-root] [tabindex]:focus-visible {
  outline: none !important;
  box-shadow: inset 0 0 0 2px ${MAZE_COLORS.focusRingLight}, inset 0 0 0 4.5px ${MAZE_COLORS.focusRingDark} !important;
}
[data-maze-root] > div > p:last-child {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.35;
  color: ${MAZE_COLORS.inkSoft};
  text-wrap: balance;
}
@media (min-width: 1024px) {
  [data-maze-root] > div > p:last-child {
    display: none;
  }
}
[data-maze-root] .mz-board-frame {
  background-color: ${MAZE_COLORS.boardFrameBg};
  border: 2px solid ${MAZE_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${MAZE_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-maze-root] .mz-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${MAZE_COLORS.boardShadow};
  }
}
[data-maze-root] .mz-board-size {
  width: min(100%, 316px);
  height: min(100%, 316px);
}
@media (min-width: 380px) {
  [data-maze-root] .mz-board-size {
    width: min(100%, 348px);
    height: min(100%, 348px);
  }
}
@media (min-width: 640px) {
  [data-maze-root] .mz-board-size {
    width: min(100%, 440px);
    height: min(100%, 440px);
  }
}
@media (min-width: 1024px) {
  [data-maze-root] .mz-board-size {
    width: 100%;
    height: auto;
  }
}
[data-maze-root] [role="alertdialog"],
[data-maze-root] [role="dialog"] {
  z-index: 25;
  background-color: ${MAZE_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-maze-root][data-overlay-guard="true"] [role="alertdialog"],
[data-maze-root][data-overlay-guard="true"] [role="dialog"] {
  pointer-events: none;
}
[data-maze-root] [role="alertdialog"] > canvas {
  z-index: 1;
}
[data-maze-root] [data-overlay-panel] {
  position: relative;
  z-index: 2;
  animation: none !important;
  opacity: 1 !important;
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
}
@media (min-width: 640px) {
  [data-maze-root] [data-overlay-panel] {
    max-width: 348px;
    padding: 0.75rem 1rem;
  }
}
[data-maze-root] [data-overlay-panel] > div {
  gap: 0.25rem;
}
[data-maze-root] [data-testid="overlay-goal-hint"] {
  color: ${MAZE_COLORS.overlayGoalInk};
}
[data-maze-root] [data-testid="overlay-leaderboard"] {
  color: ${MAZE_COLORS.overlayLinkInk};
}
@media (prefers-reduced-motion: reduce) {
  [data-maze-root] * {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}
`

function SoundSvg({ muted }: { muted: boolean }) {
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

function PauseSvg({ paused }: { paused: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      {paused ? (
        <path
          d="M7 5.5v13l11-6.5-11-6.5Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
          <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

function HintSvg() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.1" />
      <path d="M12 6.5l2.2 5.5L12 17.5 9.8 12 12 6.5Z" fill="currentColor" />
    </svg>
  )
}

function RetrySvg() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M4 12a8 8 0 1 0 2.3-5.6L4 8.5M4 4v4.5h4.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function GlideSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M4 12h13M13 7l5 5-5 5M4 7h4M4 17h4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CalendarSvg() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" stroke="currentColor" strokeWidth="2.1" />
      <path d="M8 3v4M16 3v4M3.5 10h17" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  )
}

function LanternSvg() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M9 4h6M10 4V2.5h4V4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="6.5" y="6.5" width="11" height="12" rx="3" stroke="currentColor" strokeWidth="2.1" />
      <circle cx="12" cy="12.5" r="2.2" fill="currentColor" />
      <path d="M8.5 21h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function StarSvg({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        d="M12 2.4l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 16.95l-5.7 3.01 1.09-6.35-4.62-4.5 6.38-.93L12 2.4Z"
        fill={filled ? MAZE_COLORS.starFilled : 'none'}
        stroke={filled ? MAZE_COLORS.badgeGoldInk : MAZE_COLORS.starEmpty}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ArrowSvg({ dir }: { dir: Direction }) {
  const d =
    dir === 'up'
      ? 'M12 5v14M6 11l6-6 6 6'
      : dir === 'down'
        ? 'M12 19V5M6 13l6 6 6-6'
        : dir === 'left'
          ? 'M5 12h14M11 6l-6 6 6 6'
          : 'M19 12H5M13 6l6 6-6 6'
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d={d} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function preventPointerFocus(e: ReactMouseEvent<HTMLElement>) {
  if (e.button === 0 && e.target instanceof Element && e.target.closest('button')) {
    e.preventDefault()
  }
}

function blurAfterPointerClick(e: ReactMouseEvent<HTMLElement>) {
  if (e.detail > 0 && e.target instanceof Element) {
    const btn = e.target.closest('button')
    if (btn instanceof HTMLElement) btn.blur()
  }
}

export function GameMaze({ storageKey }: { storageKey: string }) {
  // Client-only maze generation to prevent SSR hydration mismatch.
  const [state, setState] = useState<MazeState | null>(null)
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY)
  const [mode, setMode] = useState<MazeMode>(DEFAULT_MODE)
  const [dailyDateKey, setDailyDateKey] = useState<string>('')
  const [bestMs, setBestMs] = useState<number | null>(null)
  const [isNewBest, setIsNewBest] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [glide, setGlide] = useState(true)
  const [facing, setFacing] = useState<Direction>('right')
  const [bump, setBump] = useState<{ dir: Direction; seq: number } | null>(null)
  const [trail, setTrail] = useState<TrailTracker>(() => createTrailTracker({ row: 0, col: 0 }))
  const [revealed, setRevealed] = useState<boolean[]>([])
  const [hintPath, setHintPath] = useState<Pos[]>([])
  const [hintsUsed, setHintsUsed] = useState(0)
  const [viewingPath, setViewingPath] = useState(false)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')

  const { play, muted, toggleMuted } = useGameSound()
  const { reduced } = useReducedMotion()

  const stateRef = useRef<MazeState | null>(null)
  const modeRef = useRef<MazeMode>(DEFAULT_MODE)
  const glideRef = useRef(true)
  const pausedRef = useRef(false)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const startedAtRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef(0)
  const finalMsRef = useRef(0)
  const bumpTimerRef = useRef<number | null>(null)
  const overlayOpenedAtRef = useRef(0)
  const overlayTimerRef = useRef<number | null>(null)
  const boardSvgRef = useRef<SVGSVGElement | null>(null)
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const winPrimaryBtnRef = useRef<HTMLButtonElement | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    movedCells: number
    isTouch: boolean
  } | null>(null)

  modeRef.current = mode
  glideRef.current = glide
  pausedRef.current = paused
  pendingConfirmRef.current = pendingConfirm

  const commit = useCallback((s: MazeState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const readBest = useCallback(
    (diff: Difficulty) => {
      const raw = Number(localStorage.getItem(bestKey(storageKey, diff)))
      setBestMs(Number.isFinite(raw) && raw > 0 ? raw : null)
    },
    [storageKey],
  )

  const armOverlayShield = useCallback(() => {
    overlayOpenedAtRef.current = Date.now()
    setOverlayGuard(true)
    if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current)
    overlayTimerRef.current = window.setTimeout(() => {
      overlayTimerRef.current = null
      setOverlayGuard(false)
    }, OVERLAY_SHIELD_MS)
  }, [])

  const isOverlayShielded = useCallback(
    () => Date.now() - overlayOpenedAtRef.current < OVERLAY_SHIELD_MS,
    [],
  )

  const initFreshMaze = useCallback(
    (diff: Difficulty, nextMode: MazeMode, existing?: MazeState) => {
      const dateStr = getDailyDateKey()
      setDailyDateKey(dateStr)
      startedAtRef.current = null
      accumulatedMsRef.current = 0
      finalMsRef.current = 0
      setElapsed(0)
      setTimerRunning(false)
      setPaused(false)
      setPendingConfirm(null)
      setOverlayGuard(false)
      setIsNewBest(false)
      setFacing('right')
      setBump(null)
      setHintPath([])
      setHintsUsed(0)
      setViewingPath(false)
      const fresh = existing ? resetSameMaze(existing) : createMazeForMode(diff, nextMode, dateStr)
      commit(fresh)
      setTrail(createTrailTracker(fresh.start))
      setRevealed(
        revealAroundPlayer(null, fresh.size, fresh.start, DIFFICULTY_CONFIGS[diff].lanternRadius),
      )
      readBest(diff)
      setLiveAnnouncement(
        existing
          ? `Restarted same ${fresh.size} by ${fresh.size} maze.`
          : `New ${DIFFICULTY_CONFIGS[diff].label} ${MODE_CONFIGS[nextMode].label} maze ready.`,
      )
    },
    [commit, readBest],
  )

  // Initial mount: generate default maze once.
  useEffect(() => {
    initFreshMaze(DEFAULT_DIFFICULTY, DEFAULT_MODE)
    return () => {
      if (bumpTimerRef.current !== null) window.clearTimeout(bumpTimerRef.current)
      if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current)
    }
  }, [initFreshMaze])

  // Timer: depends ONLY on timerRunning (never on state!) so rapid key presses never freeze/reset it.
  // 0-spin rAF: no animation frames run in ready, paused, solved, or playing.
  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => {
      if (startedAtRef.current !== null) {
        setElapsed(accumulatedMsRef.current + (Date.now() - startedAtRef.current))
      }
    }, 100)
    return () => window.clearInterval(id)
  }, [timerRunning])

  const pauseGame = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved || pausedRef.current || pendingConfirmRef.current !== null) return
    if (startedAtRef.current !== null) {
      accumulatedMsRef.current += Date.now() - startedAtRef.current
      startedAtRef.current = null
      setElapsed(accumulatedMsRef.current)
    }
    setTimerRunning(false)
    setPaused(true)
    armOverlayShield()
    setLiveAnnouncement('Game paused.')
  }, [armOverlayShield])

  const resumeGame = useCallback(() => {
    if (!pausedRef.current || isOverlayShielded()) return
    const s = stateRef.current
    setPaused(false)
    if (s && !s.solved && s.moves > 0) {
      startedAtRef.current = Date.now()
      setTimerRunning(true)
    }
    setLiveAnnouncement('Game resumed.')
  }, [isOverlayShielded])

  // Auto-pause on tab hidden or window blur while a run is actively in progress.
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) {
        const s = stateRef.current
        if (s && !s.solved && s.moves > 0 && !pausedRef.current && pendingConfirmRef.current === null) {
          pauseGame()
        }
      }
    }
    const onBlur = () => {
      const s = stateRef.current
      if (s && !s.solved && s.moves > 0 && !pausedRef.current && pendingConfirmRef.current === null) {
        pauseGame()
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('blur', onBlur)
    }
  }, [pauseGame])

  // Move focus cleanly into active modal dialogs for keyboard accessibility.
  useEffect(() => {
    if (paused) resumeBtnRef.current?.focus({ preventScroll: true })
  }, [paused])

  useEffect(() => {
    if (pendingConfirm !== null) confirmCancelBtnRef.current?.focus({ preventScroll: true })
  }, [pendingConfirm])

  useEffect(() => {
    if (state?.solved && !viewingPath) winPrimaryBtnRef.current?.focus({ preventScroll: true })
  }, [state?.solved, viewingPath])

  const doMove = useCallback(
    (dir: Direction, opts?: { autoRun?: boolean }) => {
      const s = stateRef.current
      if (!s || s.solved || pausedRef.current || pendingConfirmRef.current !== null) return
      const useAutoRun = opts?.autoRun ?? glideRef.current
      const run = stepWithAutoRun(s, dir, useAutoRun)
      if (!run.moved) {
        setFacing(dir)
        setBump((b) => ({ dir, seq: (b?.seq ?? 0) + 1 }))
        if (bumpTimerRef.current !== null) window.clearTimeout(bumpTimerRef.current)
        bumpTimerRef.current = window.setTimeout(() => {
          bumpTimerRef.current = null
          setBump(null)
        }, BUMP_DURATION_MS)
        setLiveAnnouncement(`Blocked by hedge wall to the ${dir}.`)
        play('bump')
        return
      }
      if (startedAtRef.current === null) {
        startedAtRef.current = Date.now()
        setTimerRunning(true)
      }
      const next = run.nextState
      commit(next)
      setFacing(run.lastDir)
      setTrail((prevTrail) => advanceTrail(prevTrail, run.steps))
      if (modeRef.current === 'lantern') {
        const radius = DIFFICULTY_CONFIGS[difficulty].lanternRadius
        setRevealed((prevRev) => {
          let acc = prevRev
          for (const st of run.steps) {
            acc = revealAroundPlayer(acc, next.size, st.pos, radius)
          }
          return acc
        })
      }
      setHintPath((prevHint) => {
        if (prevHint.length === 0) return prevHint
        const hitIdx = prevHint.findIndex((p) => p.row === next.player.row && p.col === next.player.col)
        if (hitIdx >= 0 && hitIdx < prevHint.length - 1) return prevHint.slice(hitIdx)
        return []
      })
      setLiveAnnouncement(
        next.solved
          ? `Maze solved in ${next.moves} moves.`
          : `Moved ${run.lastDir} to row ${next.player.row + 1}, column ${next.player.col + 1}.`,
      )

      if (next.solved) {
        const segMs = startedAtRef.current !== null ? Date.now() - startedAtRef.current : 0
        const finalMs = Math.max(100, accumulatedMsRef.current + segMs)
        accumulatedMsRef.current = finalMs
        startedAtRef.current = null
        setTimerRunning(false)
        finalMsRef.current = finalMs
        setElapsed(finalMs)
        setHintPath([])
        setViewingPath(false)
        overlayOpenedAtRef.current = Date.now()
        setOverlayGuard(true)
        if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current)
        overlayTimerRef.current = window.setTimeout(() => {
          overlayTimerRef.current = null
          setOverlayGuard(false)
        }, OVERLAY_SHIELD_MS)
        play('win')
        const prev = Number(localStorage.getItem(bestKey(storageKey, difficulty)))
        if (!Number.isFinite(prev) || prev <= 0 || finalMs < prev) {
          localStorage.setItem(bestKey(storageKey, difficulty), String(finalMs))
          setBestMs(finalMs)
          setIsNewBest(true)
        } else {
          setIsNewBest(false)
        }
      } else {
        play(run.steps.length > 1 ? 'tick' : 'move')
      }
    },
    [commit, difficulty, play, storageKey],
  )

  const triggerHint = useCallback(() => {
    const s = stateRef.current
    if (!s || s.solved || pausedRef.current || pendingConfirmRef.current !== null) return
    const nextSteps = solveHintPath(s)
    if (nextSteps.length <= 1) return
    setHintPath(nextSteps)
    setHintsUsed((n) => n + 1)
    play('flip')
    setLiveAnnouncement(`Hint illuminated for the next ${nextSteps.length - 1} steps.`)
  }, [play])

  const retrySameMaze = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    initFreshMaze(difficulty, mode, s)
  }, [difficulty, initFreshMaze, mode])

  const executeConfirmAction = useCallback(
    (action: NonNullable<PendingConfirm>) => {
      if (action.kind === 'new') {
        initFreshMaze(difficulty, mode)
      } else if (action.kind === 'difficulty') {
        setDifficulty(action.difficulty)
        initFreshMaze(action.difficulty, mode)
      } else if (action.kind === 'mode') {
        setMode(action.mode)
        initFreshMaze(difficulty, action.mode)
      }
    },
    [difficulty, initFreshMaze, mode],
  )

  const requestGuardedAction = useCallback(
    (action: NonNullable<PendingConfirm>) => {
      if (action.kind === 'difficulty' && action.difficulty === difficulty) return
      if (action.kind === 'mode' && action.mode === mode) return
      const s = stateRef.current
      if (s && s.moves > 0 && !s.solved) {
        if (startedAtRef.current !== null) {
          accumulatedMsRef.current += Date.now() - startedAtRef.current
          startedAtRef.current = null
          setElapsed(accumulatedMsRef.current)
        }
        setTimerRunning(false)
        setPaused(false)
        setPendingConfirm(action)
        armOverlayShield()
        return
      }
      executeConfirmAction(action)
    },
    [armOverlayShield, difficulty, executeConfirmAction, mode],
  )

  const cancelConfirm = useCallback(() => {
    if (isOverlayShielded()) return
    const s = stateRef.current
    setPendingConfirm(null)
    if (s && !s.solved && s.moves > 0) {
      startedAtRef.current = Date.now()
      setTimerRunning(true)
    }
  }, [isOverlayShielded])

  const acceptConfirm = useCallback(() => {
    if (isOverlayShielded() || !pendingConfirmRef.current) return
    const action = pendingConfirmRef.current
    setPendingConfirm(null)
    executeConfirmAction(action)
  }, [executeConfirmAction, isOverlayShielded])

  // Keyboard controls with modifier & IME guard (never hijacks Ctrl+W / Meta+A / Alt+Left).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      if (isTypingTarget(e.target)) return

      if (pendingConfirmRef.current !== null) {
        if (e.key === 'Escape') {
          e.preventDefault()
          cancelConfirm()
        }
        return
      }

      if (pausedRef.current) {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault()
          resumeGame()
        }
        return
      }

      const s = stateRef.current
      if (!s) return

      if (s.solved) {
        if ((e.key === 'r' || e.key === 'R') && !isOverlayShielded()) {
          e.preventDefault()
          retrySameMaze()
        }
        return
      }

      const dir = KEY_DIRS[e.key]
      if (dir) {
        e.preventDefault()
        doMove(dir, { autoRun: glideRef.current && !e.shiftKey })
        return
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault()
        triggerHint()
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        retrySameMaze()
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault()
        pauseGame()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cancelConfirm, doMove, isOverlayShielded, pauseGame, resumeGame, retrySameMaze, triggerHint])

  // Direct board drag, swipe, and adjacent-cell tap controls across 100% of grid cells
  // (including row 0 start cell (0,0) and bottom exit row on 12x12 and 16x16).
  const onBoardPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = stateRef.current
    if (!s || s.solved || pausedRef.current || pendingConfirmRef.current !== null) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (
      e.target instanceof Element &&
      e.target.closest('[role="dialog"], [role="alertdialog"], [data-testid="maze-viewing-path-bar"]')
    ) {
      return
    }
    const isTouch = e.pointerType === 'touch'
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      movedCells: 0,
      isTouch,
    }
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // Ignore synthetic pointer events in tests that lack active pointer capture.
    }
  }

  const onBoardPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    const s = stateRef.current
    const svg = boardSvgRef.current
    if (!s || s.solved || !svg) return
    const rect = svg.getBoundingClientRect()
    const cell = clientPointToCell(e.clientX, e.clientY, rect, s.size)
    if (!cell) return
    if (cell.row === s.player.row && cell.col === s.player.col) return

    const adj = adjacentDirection(s.player, cell)
    if (adj) {
      if (canMove(s, adj)) {
        drag.movedCells += 1
        doMove(adj, { autoRun: false })
      }
      return
    }

    // Fast finger/mouse drag bridging up to 3 cells along a valid open corridor.
    const bridge = solveShortestPath(s, s.player, cell)
    if (bridge.length >= 2 && bridge.length <= 4) {
      for (let i = 1; i < bridge.length; i++) {
        const curState = stateRef.current
        if (!curState || curState.solved) break
        const stepDir = adjacentDirection(curState.player, bridge[i])
        if (!stepDir || !canMove(curState, stepDir)) break
        drag.movedCells += 1
        doMove(stepDir, { autoRun: false })
      }
    }
  }

  const onBoardPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null

    if (drag.movedCells > 0) return
    const s = stateRef.current
    if (!s || s.solved || pausedRef.current || pendingConfirmRef.current !== null) return

    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_THRESHOLD_PX) {
      const swipeDir: Direction =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
      doMove(swipeDir)
      return
    }

    // Tap on an adjacent cell moves precisely 1 step (or bumps if walled).
    const svg = boardSvgRef.current
    if (!svg) return
    const cell = clientPointToCell(e.clientX, e.clientY, svg.getBoundingClientRect(), s.size)
    if (!cell) return
    const adj = adjacentDirection(s.player, cell)
    if (adj) {
      doMove(adj, { autoRun: false })
    }
  }

  const onBoardPointerCancel = () => {
    dragRef.current = null
  }

  const wallPathD = useMemo(() => (state ? buildWallPathD(state) : ''), [state])
  const optimalPath = useMemo(() => (state ? solveShortestPath(state) : []), [state])
  const par = useMemo(() => (state ? computePar(state) : 0), [state])
  const solveRating = useMemo(
    () => (state ? rateSolve(state.moves, par) : null),
    [state, par],
  )

  const headerActions = (
    <>
      <button
        type="button"
        onClick={() => (paused ? resumeGame() : pauseGame())}
        disabled={!state || state.solved || pendingConfirm !== null}
        aria-label={paused ? 'Resume game' : 'Pause game'}
        aria-pressed={paused}
        data-testid="maze-pause-btn"
        className="mz-btn btn-press inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center rounded-[10px]"
      >
        <PauseSvg paused={paused} />
      </button>
      <button
        type="button"
        onClick={toggleMuted}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        data-testid="maze-mute-btn"
        className="mz-btn btn-press inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center rounded-[10px]"
      >
        <SoundSvg muted={muted} />
      </button>
    </>
  )

  const responsiveHint = (
    <span className="lg:hidden">Swipe, drag paths, tap neighbors, or use D-pad.</span>
  )

  const nextDiff = nextDifficultyTier(difficulty)
  const diffCfg = DIFFICULTY_CONFIGS[difficulty]
  const modeCfg = MODE_CONFIGS[mode]

  if (!state) {
    return (
      <div data-maze-root="" className="w-full">
        <style>{MAZE_STYLES}</style>
        <GameShell
          compactHeader
          maxWidthClassName="max-w-[736px]"
          stats={[
            { label: 'Moves', value: 0, testId: 'moves' },
            { label: 'Time', value: '0:00.0', testId: 'time' },
            { label: 'Best', value: '—', testId: 'best' },
          ]}
          headerActions={headerActions}
          onNewGame={() => initFreshMaze(difficulty, mode)}
          newGameLabel="New"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          hint={responsiveHint}
        >
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start lg:gap-4">
            <div className="flex flex-col items-center gap-1.5">
              <div className="h-[51px] w-full rounded-xl lg:hidden" style={{ backgroundColor: MAZE_COLORS.panelBg }} />
              <div
                className="mz-board-frame mz-board-size aspect-square rounded-2xl"
                data-testid="maze-loading"
              />
              <div className="h-6 w-full max-w-[348px] rounded-lg lg:hidden" style={{ backgroundColor: MAZE_COLORS.panelBg }} />
              <div className="h-24 w-full max-w-[348px] rounded-xl lg:hidden" style={{ backgroundColor: MAZE_COLORS.panelBg }} />
            </div>
            <div className="hidden h-[440px] rounded-2xl lg:block" style={{ backgroundColor: MAZE_COLORS.panelBg }} />
          </div>
        </GameShell>
      </div>
    )
  }

  const { size, player, exit, start, solved } = state
  const modalOpen = paused || pendingConfirm !== null || (solved && !viewingPath)
  const vbSize = boardViewBoxSize(size)
  const wallStroke = size >= 16 ? 5.2 : size >= 12 ? 6.2 : 7.2
  const wallHighlightStroke = wallStroke * 0.46
  const wallSunlitStroke = wallStroke * 0.22
  const playerCenter = cellCenter(player.row, player.col)
  const startCenter = cellCenter(start.row, start.col)
  const exitCenter = cellCenter(exit.row, exit.col)
  const activePoints = trail.activePath.length >= 2 ? pathToSvgPoints(trail.activePath) : ''
  const hintPoints = hintPath.length >= 2 ? pathToSvgPoints(hintPath) : ''
  const optimalPoints = viewingPath && optimalPath.length >= 2 ? pathToSvgPoints(optimalPath) : ''
  const lanternRadius = diffCfg.lanternRadius
  const lanternGlowRadius = (lanternRadius + 0.65) * CELL_UNIT
  const bumpAnimStyle =
    !reduced && bump
      ? { animation: `mz-bump-${bump.dir} ${BUMP_DURATION_MS}ms ease-out` }
      : undefined
  const liveStarsPreview = rateSolve(Math.max(state.moves, par), par)
  const starLabel = starRatingLabel(state.moves)
  const checkerFill = size >= 16 ? MAZE_COLORS.floorAltHard : MAZE_COLORS.floorAlt

  const confirmMessage =
    pendingConfirm?.kind === 'difficulty'
      ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label} (${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].shortLabel})? Your current run will be lost.`
      : pendingConfirm?.kind === 'mode'
        ? `Switch to ${MODE_CONFIGS[pendingConfirm.mode].label} mode? Your current run will be lost.`
        : 'Start a fresh maze? Your current run will be lost.'

  return (
    <div
      data-maze-root=""
      data-mode={mode}
      data-difficulty={difficulty}
      data-overlay-guard={overlayGuard ? 'true' : 'false'}
      className="w-full"
    >
      <style>{MAZE_STYLES}</style>
      <span className="sr-only" role="status" aria-live="polite" data-testid="maze-live">
        {liveAnnouncement}
      </span>

      <GameShell
        compactHeader
        maxWidthClassName="max-w-[736px]"
        stats={[
          { label: 'Moves', value: state.moves, testId: 'moves' },
          { label: 'Time', value: formatMazeTime(elapsed), testId: 'time' },
          { label: 'Best', value: bestMs !== null ? formatMazeTime(bestMs) : '—', testId: 'best' },
        ]}
        headerActions={headerActions}
        onNewGame={() => requestGuardedAction({ kind: 'new' })}
        newGameLabel="New"
        newGameDisabled={modalOpen}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={responsiveHint}
      >
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start lg:gap-4">
          {/* Left column: Mobile controls bar + Hedge-Labyrinth SVG Board + Inline Status + Mobile D-pad dock */}
          <div className="flex flex-col items-center gap-1.5 lg:col-start-1">
            {/* Mobile single-row 2 segmented groups: Difficulty + Mode (6 targets >= 44x44px, unified Lantern label) */}
            <div
              className="flex w-full items-center justify-between gap-1.5 lg:hidden"
              onMouseDown={preventPointerFocus}
              onClick={blurAfterPointerClick}
            >
              <div className="mz-seg-group flex items-center gap-0.5" role="group" aria-label="Difficulty">
                {GARDEN_DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={modalOpen}
                    aria-pressed={d === difficulty}
                    data-testid={`maze-diff-mobile-${d}`}
                    onClick={() => requestGuardedAction({ kind: 'difficulty', difficulty: d })}
                    className="mz-seg-btn btn-press inline-flex h-11 min-h-11 min-w-[44px] items-center justify-center px-1.5 text-[11px] font-bold"
                  >
                    {d === 'medium' ? 'Med' : DIFFICULTY_CONFIGS[d].label}
                  </button>
                ))}
              </div>
              <div className="mz-seg-group flex items-center gap-0.5" role="group" aria-label="Mode">
                {GARDEN_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={modalOpen}
                    aria-pressed={m === mode}
                    data-testid={`maze-mode-mobile-${m}`}
                    onClick={() => requestGuardedAction({ kind: 'mode', mode: m })}
                    className="mz-seg-btn btn-press inline-flex h-11 min-h-11 min-w-[44px] items-center justify-center px-1.5 text-[11px] font-bold"
                  >
                    {MODE_CONFIGS[m].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tactile Garden Hedge-Labyrinth Board Frame */}
            <div
              className="mz-board-frame mz-board-size anim-board-in relative aspect-square overflow-hidden rounded-2xl p-1.5 sm:p-2"
              data-testid="maze-board"
              data-size={size}
              data-bump={bump?.dir ?? undefined}
              data-mode={mode}
              role="region"
              aria-roledescription="maze board"
              aria-label={`Garden Hedge Maze, ${size} by ${size}, ${modeCfg.label} mode, player at row ${player.row + 1} column ${player.col + 1}, exit at row ${exit.row + 1} column ${exit.col + 1}`}
              onPointerDown={onBoardPointerDown}
              onPointerMove={onBoardPointerMove}
              onPointerUp={onBoardPointerUp}
              onPointerCancel={onBoardPointerCancel}
              onTouchCancel={onBoardPointerCancel}
            >
              <PlayZone top={0} bottom={0} left={0} right={0} />

              <svg
                ref={boardSvgRef}
                viewBox={`0 0 ${vbSize} ${vbSize}`}
                className="block h-full w-full select-none rounded-xl"
                style={{ backgroundColor: MAZE_COLORS.floorLight }}
              >
                {/* Warm sandstone paver checkerboard (gentler contrast on Hard 16x16) */}
                <g aria-hidden="true">
                  {Array.from({ length: size * size }, (_, i) => {
                    const r = Math.floor(i / size)
                    const c = i % size
                    if ((r + c) % 2 === 0) return null
                    return (
                      <rect
                        key={i}
                        x={BOARD_PAD + c * CELL_UNIT}
                        y={BOARD_PAD + r * CELL_UNIT}
                        width={CELL_UNIT}
                        height={CELL_UNIT}
                        fill={checkerFill}
                      />
                    )
                  })}
                </g>

                {/* Backtracked dead-end branches (subtle dashed trails) */}
                {trail.backtrackEdges.length > 0 && (
                  <g aria-hidden="true" data-testid="maze-backtrack-layer">
                    {trail.backtrackEdges.map((k) => {
                      const [a, b] = parseEdgePairKey(k)
                      const pa = cellCenter(a.row, a.col)
                      const pb = cellCenter(b.row, b.col)
                      return (
                        <line
                          key={k}
                          x1={pa.x}
                          y1={pa.y}
                          x2={pb.x}
                          y2={pb.y}
                          stroke={MAZE_COLORS.trailBacktrack}
                          strokeWidth={size >= 16 ? 2.6 : 3.2}
                          strokeDasharray="3.5 5"
                          strokeLinecap="round"
                          strokeOpacity={TRAIL_BACKTRACK_OPACITY}
                        />
                      )
                    })}
                  </g>
                )}

                {/* Active continuous simple path polyline from Start to Player */}
                {activePoints && (
                  <polyline
                    aria-hidden="true"
                    data-testid="maze-active-trail"
                    points={activePoints}
                    fill="none"
                    stroke={MAZE_COLORS.trailActive}
                    strokeWidth={size >= 16 ? 4.2 : 5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={TRAIL_ACTIVE_OPACITY}
                  />
                )}

                {/* Optimal BFS route reveal (when user toggles View Path after clearing) */}
                {optimalPoints && (
                  <polyline
                    aria-hidden="true"
                    data-testid="maze-optimal-path"
                    points={optimalPoints}
                    fill="none"
                    stroke={MAZE_COLORS.optimalStroke}
                    strokeWidth={size >= 16 ? 5.2 : 6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="7 5"
                  />
                )}

                {/* Hint guide stones (next 3 optimal steps) */}
                {hintPoints && (
                  <g
                    aria-hidden="true"
                    data-testid="maze-hint-layer"
                    style={reduced ? undefined : { animation: 'mz-hint-pulse 1.1s ease-in-out infinite' }}
                  >
                    <polyline
                      points={hintPoints}
                      fill="none"
                      stroke={MAZE_COLORS.hintStroke}
                      strokeWidth={size >= 16 ? 4.8 : 5.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="5 5"
                    />
                    {hintPath.slice(1).map((p, i) => {
                      const pt = cellCenter(p.row, p.col)
                      return (
                        <circle
                          key={`${p.row}-${p.col}-${i}`}
                          cx={pt.x}
                          cy={pt.y}
                          r={size >= 16 ? 4.2 : 5}
                          fill={MAZE_COLORS.hintDotFill}
                          stroke={MAZE_COLORS.hintStroke}
                          strokeWidth="2.4"
                        />
                      )
                    })}
                  </g>
                )}

                {/* Uniform Start stepping-stone marker at (0,0) */}
                <g aria-hidden="true" data-testid="maze-start" transform={`translate(${startCenter.x}, ${startCenter.y})`}>
                  <circle r="7.5" fill={MAZE_COLORS.startFill} stroke={MAZE_COLORS.startRing} strokeWidth="2" />
                  <path d="M0 -3.5 L3.5 0 L0 3.5 L-3.5 0 Z" fill={MAZE_COLORS.startRing} />
                </g>

                {/* Continuous round-join Evergreen Boxwood Hedge Walls with tactile topiary bevel */}
                <g aria-hidden="true" data-testid="maze-walls">
                  <path
                    d={wallPathD}
                    fill="none"
                    stroke={MAZE_COLORS.hedgeShadow}
                    strokeWidth={wallStroke * 1.06}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity="0.28"
                    transform="translate(1.4, 2.0)"
                  />
                  <path
                    d={wallPathD}
                    fill="none"
                    stroke={MAZE_COLORS.hedgeShadow}
                    strokeWidth={wallStroke}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity="0.65"
                    transform="translate(0.35, 0.5)"
                  />
                  <path
                    d={wallPathD}
                    fill="none"
                    stroke={MAZE_COLORS.hedgeBody}
                    strokeWidth={wallStroke}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={wallPathD}
                    fill="none"
                    stroke={MAZE_COLORS.hedgeHighlight}
                    strokeWidth={wallHighlightStroke}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(-0.55, -0.75)"
                  />
                  <path
                    d={wallPathD}
                    fill="none"
                    stroke={MAZE_COLORS.hedgeSunlit}
                    strokeWidth={wallSunlitStroke}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity="0.74"
                    transform="translate(-0.85, -1.05)"
                  />
                </g>

                {/* Exit: Golden Garden Archway & Pennant Flag (luminous beacon halo + breathing room on Hard 16x16) */}
                <g
                  aria-hidden="true"
                  data-testid="maze-exit"
                  transform={`translate(${exitCenter.x}, ${exitCenter.y})`}
                >
                  <circle
                    r={size >= 16 ? 12.6 : 12}
                    fill={MAZE_COLORS.exitHalo}
                    fillOpacity={size >= 16 ? 0.34 : 0.24}
                  />
                  <circle
                    r={size >= 16 ? 11.8 : 11.4}
                    fill="none"
                    stroke={MAZE_COLORS.exitRing}
                    strokeWidth={size >= 16 ? 2.4 : 2.1}
                    style={
                      reduced
                        ? { opacity: 0.92 }
                        : { transformOrigin: '0px 0px', animation: 'mz-exit-ring 1.7s ease-in-out infinite' }
                    }
                  />
                  {/* Garden Arch Gate */}
                  <path
                    d="M-8.5 8.5 V-1.5 A8.5 8.5 0 0 1 8.5 -1.5 V8.5 Z"
                    fill={MAZE_COLORS.exitArch}
                    stroke={MAZE_COLORS.floorLight}
                    strokeWidth={size >= 16 ? 1.8 : 1.5}
                  />
                  {/* Golden Archway Core + Fluttering Pennant Flag */}
                  <path d="M-4.8 8.5 V0.5 A4.8 4.8 0 0 1 4.8 0.5 V8.5 Z" fill={MAZE_COLORS.exitFlag} />
                  <g
                    style={
                      reduced
                        ? undefined
                        : { transformOrigin: '-1px -3px', animation: 'mz-flag-wave 1.5s ease-in-out infinite' }
                    }
                  >
                    <line x1="-1.5" y1="6.5" x2="-1.5" y2="-7.5" stroke={MAZE_COLORS.exitArch} strokeWidth="1.6" strokeLinecap="round" />
                    <path d="M-1.5 -7.2 L7.5 -4.2 L-1.5 -1.2 Z" fill={MAZE_COLORS.exitFlag} stroke={MAZE_COLORS.exitArch} strokeWidth="1.2" strokeLinejoin="round" />
                  </g>
                </g>

                {/* Lantern Fog Layer: soft radial lantern glow + calm seen memory + 100% opaque unseen foliage */}
                {mode === 'lantern' && !solved && (
                  <>
                    <defs>
                      <clipPath id="mz-fog-clip">
                        <rect
                          x={BOARD_PAD}
                          y={BOARD_PAD}
                          width={size * CELL_UNIT}
                          height={size * CELL_UNIT}
                        />
                      </clipPath>
                      <radialGradient
                        id="mz-lantern-glow"
                        gradientUnits="userSpaceOnUse"
                        cx={playerCenter.x}
                        cy={playerCenter.y}
                        r={lanternGlowRadius}
                      >
                        <stop offset="0%" stopColor={MAZE_COLORS.lanternWarmth} stopOpacity="0.2" />
                        <stop offset="52%" stopColor={MAZE_COLORS.lanternWarmth} stopOpacity="0.09" />
                        <stop offset="82%" stopColor={MAZE_COLORS.lanternWarmth} stopOpacity="0.03" />
                        <stop offset="100%" stopColor={MAZE_COLORS.lanternWarmth} stopOpacity="0" />
                      </radialGradient>
                      <pattern id="mz-fog-pattern" width="16" height="16" patternUnits="userSpaceOnUse">
                        <circle cx="4" cy="4" r="1.4" fill={MAZE_COLORS.fogHiddenLeaf} />
                        <ellipse cx="12" cy="11" rx="2.6" ry="1.4" transform="rotate(-24 12 11)" fill={MAZE_COLORS.fogHiddenLeaf} />
                        <circle cx="11" cy="3.5" r="0.95" fill={MAZE_COLORS.fogHiddenDot} />
                        <circle cx="4.5" cy="12.5" r="1.05" fill={MAZE_COLORS.fogHiddenDot} />
                      </pattern>
                    </defs>
                    <g aria-hidden="true" data-testid="maze-fog-layer" clipPath="url(#mz-fog-clip)">
                      {/* Warm radial lantern vignette centered on player (zero hard wireframe stroke) */}
                      <circle
                        data-testid="maze-lantern-glow"
                        cx={playerCenter.x}
                        cy={playerCenter.y}
                        r={lanternGlowRadius}
                        fill="url(#mz-lantern-glow)"
                      />
                      {/* Explored memory cells (calm twilight tint preserving >= 3.6:1 wall & trail contrast) */}
                      {Array.from({ length: size * size }, (_, i) => {
                        const r = Math.floor(i / size)
                        const c = i % size
                        const fog = cellFogStatus(r, c, player, size, revealed, lanternRadius)
                        if (fog !== 'seen') return null
                        return (
                          <rect
                            key={`seen-${i}`}
                            data-fog="seen"
                            x={BOARD_PAD + c * CELL_UNIT - 0.5}
                            y={BOARD_PAD + r * CELL_UNIT - 0.5}
                            width={CELL_UNIT + 1}
                            height={CELL_UNIT + 1}
                            fill={MAZE_COLORS.fogSeenTint}
                            fillOpacity={FOG_SEEN_OPACITY}
                          />
                        )
                      })}
                      {/* Unexplored cells: 100% opaque deep nocturnal foliage completely concealing walls & exit */}
                      {Array.from({ length: size * size }, (_, i) => {
                        const r = Math.floor(i / size)
                        const c = i % size
                        const fog = cellFogStatus(r, c, player, size, revealed, lanternRadius)
                        if (fog !== 'hidden') return null
                        return (
                          <g key={`hidden-${i}`}>
                            <rect
                              data-fog="hidden"
                              x={BOARD_PAD + c * CELL_UNIT - 0.5}
                              y={BOARD_PAD + r * CELL_UNIT - 0.5}
                              width={CELL_UNIT + 1}
                              height={CELL_UNIT + 1}
                              fill={MAZE_COLORS.fogHidden}
                              fillOpacity={FOG_HIDDEN_OPACITY}
                            />
                            <rect
                              x={BOARD_PAD + c * CELL_UNIT - 0.5}
                              y={BOARD_PAD + r * CELL_UNIT - 0.5}
                              width={CELL_UNIT + 1}
                              height={CELL_UNIT + 1}
                              fill="url(#mz-fog-pattern)"
                            />
                          </g>
                        )
                      })}
                    </g>
                  </>
                )}

                {/* Player: Deep Royal Cobalt Directional Compass Explorer Arrowhead */}
                <g
                  aria-hidden="true"
                  data-testid="maze-player"
                  data-row={player.row}
                  data-col={player.col}
                  data-facing={facing}
                  style={{
                    transform: `translate(${playerCenter.x}px, ${playerCenter.y}px)`,
                    transition: reduced ? undefined : 'transform 105ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <g style={bumpAnimStyle}>
                    <circle
                      r="10.2"
                      fill={MAZE_COLORS.playerFill}
                      stroke={MAZE_COLORS.playerRing}
                      strokeWidth="2.5"
                    />
                    <g
                      style={{
                        transform: `rotate(${DIR_ROTATION_DEG[facing]}deg)`,
                        transition: reduced ? undefined : 'transform 110ms ease-out',
                      }}
                    >
                      <path
                        d="M0 -6.4 L5.2 4.6 L0 2.1 L-5.2 4.6 Z"
                        fill={MAZE_COLORS.playerArrow}
                      />
                    </g>
                  </g>
                </g>
              </svg>

              {/* Viewing Optimal Path slim floating bar */}
              {solved && viewingPath && (
                <div
                  data-testid="maze-viewing-path-bar"
                  className="absolute inset-x-2 bottom-2 z-20 flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-xs font-bold shadow-md"
                  style={{
                    backgroundColor: MAZE_COLORS.overlayCardBg,
                    borderColor: MAZE_COLORS.overlayCardBorder,
                    color: MAZE_COLORS.inkDeep,
                  }}
                >
                  <span className="truncate">
                    Optimal Par: {par} steps (dashed green)
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewingPath(false)}
                    className="mz-primary-btn btn-press inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-xs font-bold"
                  >
                    Results
                  </button>
                </div>
              )}

              {/* Pause Overlay */}
              {paused && !solved && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Game paused"
                  data-testid="maze-pause-overlay"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div
                    data-overlay-panel=""
                    className="flex flex-col items-center rounded-2xl text-center"
                    style={{
                      backgroundColor: MAZE_COLORS.overlayCardBg,
                      border: `3px solid ${MAZE_COLORS.overlayCardBorder}`,
                      boxShadow: `0 5px 0 ${MAZE_COLORS.overlayCardShadow}`,
                      color: MAZE_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-xl font-extrabold tracking-tight">Paused</p>
                    <p className="text-xs font-semibold tabular-nums" style={{ color: MAZE_COLORS.inkSoft }}>
                      {state.moves} moves · Par {par} · {formatMazeTime(elapsed)}
                    </p>
                    <div className="mt-1.5 flex w-full flex-col gap-1.5">
                      <button
                        ref={resumeBtnRef}
                        type="button"
                        data-testid="maze-resume-btn"
                        onClick={resumeGame}
                        className="mz-primary-btn btn-press inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-bold"
                      >
                        Resume
                      </button>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isOverlayShielded()) return
                            retrySameMaze()
                          }}
                          className="mz-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-bold"
                        >
                          Retry Maze
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isOverlayShielded()) return
                            initFreshMaze(difficulty, mode)
                          }}
                          className="mz-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-bold"
                        >
                          New Maze
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* UX #8 Confirmation Modal for destructive New / Difficulty / Mode switch mid-run */}
              {pendingConfirm !== null && !solved && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Confirm new maze"
                  data-testid="maze-confirm-overlay"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div
                    data-overlay-panel=""
                    className="flex flex-col items-center rounded-2xl text-center"
                    style={{
                      backgroundColor: MAZE_COLORS.overlayCardBg,
                      border: `3px solid ${MAZE_COLORS.overlayCardBorder}`,
                      boxShadow: `0 5px 0 ${MAZE_COLORS.overlayCardShadow}`,
                      color: MAZE_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-lg font-extrabold tracking-tight">Leave current maze?</p>
                    <p className="text-xs font-medium leading-snug" style={{ color: MAZE_COLORS.inkSoft }}>
                      {confirmMessage}
                    </p>
                    <div className="mt-1.5 grid w-full grid-cols-2 gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="maze-confirm-cancel"
                        onClick={cancelConfirm}
                        className="mz-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        Keep Going
                      </button>
                      <button
                        type="button"
                        data-testid="maze-confirm-accept"
                        onClick={acceptConfirm}
                        className="mz-accent-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        Start New
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Victory Overlay (compact cozy Garden Paper card with Stars, Par, New Best, View Path, Next Tier) */}
              <GameOverlay
                show={solved && !viewingPath}
                variant="win"
                tone="cozy"
                compact
                keepSeat
                quietNext
                minimal
                title={solveRating?.isOptimal ? 'Optimal Route!' : 'Maze Cleared!'}
                testId="you-win"
              >
                <div className="flex items-center justify-center gap-1" aria-label={`${solveRating?.stars ?? 1} of 3 stars`}>
                  {[1, 2, 3].map((n) => (
                    <StarSvg key={n} filled={(solveRating?.stars ?? 1) >= n} size={20} />
                  ))}
                  {isNewBest && (
                    <span
                      data-testid="maze-new-best-badge"
                      className="ml-1.5 rounded-full border px-2 py-0.5 text-[11px] font-extrabold"
                      style={{
                        backgroundColor: MAZE_COLORS.badgeGoldBg,
                        borderColor: MAZE_COLORS.badgeGoldBorder,
                        color: MAZE_COLORS.badgeGoldInk,
                      }}
                    >
                      New Best!
                    </span>
                  )}
                </div>

                <p className="text-xs font-bold tabular-nums" style={{ color: MAZE_COLORS.inkSoft }}>
                  {state.moves} moves (Par {par}) · {formatMazeTime(finalMsRef.current)}
                </p>

                <div className="mt-0.5 flex w-full flex-col gap-1.5">
                  <div className={`grid gap-1.5 ${nextDiff ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {nextDiff && (
                      <button
                        ref={winPrimaryBtnRef}
                        type="button"
                        data-testid="maze-next-diff-btn"
                        onClick={() => {
                          if (isOverlayShielded()) return
                          setDifficulty(nextDiff)
                          initFreshMaze(nextDiff, mode)
                        }}
                        className="mz-primary-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold"
                      >
                        Next: {DIFFICULTY_CONFIGS[nextDiff].label}
                      </button>
                    )}
                    <button
                      ref={nextDiff ? undefined : winPrimaryBtnRef}
                      type="button"
                      data-testid="maze-win-new-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        initFreshMaze(difficulty, mode)
                      }}
                      className={`${nextDiff ? 'mz-btn' : 'mz-primary-btn'} btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold`}
                    >
                      New Maze
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="maze-win-retry-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        retrySameMaze()
                      }}
                      className="mz-btn btn-press inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-bold"
                    >
                      <RetrySvg />
                      <span>Retry</span>
                    </button>
                    <button
                      type="button"
                      data-testid="maze-view-path-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        setViewingPath(true)
                      }}
                      className="mz-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-xs font-bold"
                    >
                      View Path
                    </button>
                  </div>
                </div>
              </GameOverlay>
            </div>

            {/* Mobile non-clickable inline status strip: Par · Hints · Live Stars (clearly separate from clickable buttons) */}
            <div
              data-testid="maze-mobile-status"
              className="flex w-full max-w-[348px] items-center justify-center gap-2 rounded-lg px-2.5 py-1 text-[11px] font-semibold tabular-nums lg:hidden"
              style={{
                backgroundColor: MAZE_COLORS.panelBg,
                color: MAZE_COLORS.inkDeep,
              }}
            >
              <span data-testid="maze-par-mobile" className="font-bold">
                Par {par}
              </span>
              <span aria-hidden="true" style={{ color: MAZE_COLORS.inkSoft }}>
                ·
              </span>
              <span data-testid="maze-hints-mobile" style={{ color: MAZE_COLORS.inkSoft }}>
                Hints {hintsUsed}
              </span>
              <span aria-hidden="true" style={{ color: MAZE_COLORS.inkSoft }}>
                ·
              </span>
              <span
                data-testid="maze-stars-mobile"
                className="inline-flex items-center gap-1"
                aria-label={`${starLabel} ${liveStarsPreview.stars} of 3 stars`}
              >
                <span style={{ color: MAZE_COLORS.inkSoft }}>{starLabel}</span>
                <span className="inline-flex items-center gap-0.5">
                  {[1, 2, 3].map((n) => (
                    <StarSvg key={n} filled={liveStarsPreview.stars >= n} size={12} />
                  ))}
                </span>
              </span>
            </div>

            {/* Mobile Ergonomic D-pad + Flanking Action Dock (hidden on desktop >= 1024px) */}
            <div
              className="grid w-full max-w-[348px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 lg:hidden"
              onMouseDown={preventPointerFocus}
              onClick={blurAfterPointerClick}
            >
              {/* Left wing: Hint + Retry */}
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={triggerHint}
                  disabled={solved || modalOpen}
                  data-testid="maze-hint-mobile"
                  className="mz-btn btn-press inline-flex h-11 min-h-11 w-full items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
                >
                  <HintSvg />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  onClick={retrySameMaze}
                  disabled={modalOpen}
                  data-testid="maze-retry-mobile"
                  className="mz-btn btn-press inline-flex h-11 min-h-11 w-full items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
                >
                  <RetrySvg />
                  <span>Retry</span>
                </button>
              </div>

              {/* Center: Compact 3x2 D-pad (each button >= 46x46px) */}
              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Direction pad">
                <span />
                <button
                  type="button"
                  aria-label="Move up"
                  onClick={() => doMove('up')}
                  disabled={solved || modalOpen}
                  className="mz-btn btn-press inline-flex h-[46px] w-[46px] items-center justify-center rounded-xl"
                >
                  <ArrowSvg dir="up" />
                </button>
                <span />
                <button
                  type="button"
                  aria-label="Move left"
                  onClick={() => doMove('left')}
                  disabled={solved || modalOpen}
                  className="mz-btn btn-press inline-flex h-[46px] w-[46px] items-center justify-center rounded-xl"
                >
                  <ArrowSvg dir="left" />
                </button>
                <button
                  type="button"
                  aria-label="Move down"
                  onClick={() => doMove('down')}
                  disabled={solved || modalOpen}
                  className="mz-btn btn-press inline-flex h-[46px] w-[46px] items-center justify-center rounded-xl"
                >
                  <ArrowSvg dir="down" />
                </button>
                <button
                  type="button"
                  aria-label="Move right"
                  onClick={() => doMove('right')}
                  disabled={solved || modalOpen}
                  className="mz-btn btn-press inline-flex h-[46px] w-[46px] items-center justify-center rounded-xl"
                >
                  <ArrowSvg dir="right" />
                </button>
              </div>

              {/* Right wing: Dedicated Glide ON/OFF toggle matching desktop terminology */}
              <button
                type="button"
                aria-pressed={glide}
                disabled={modalOpen}
                onClick={() => setGlide((g) => !g)}
                data-testid="maze-glide-mobile"
                className="mz-btn btn-press flex h-[94px] min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
              >
                <span className="inline-flex items-center gap-1">
                  <GlideSvg />
                  <span>Glide</span>
                  <span className="sr-only">: </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wide">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full"
                    style={
                      glide
                        ? { backgroundColor: MAZE_COLORS.glideDotOn }
                        : { border: `1.8px solid ${MAZE_COLORS.glideDotOff}`, backgroundColor: 'transparent' }
                    }
                  />
                  <span>{glide ? 'ON' : 'OFF'}</span>
                </span>
              </button>
            </div>
          </div>

          {/* Right column: Desktop Wide Control & Status Sidebar (hidden on mobile < 1024px) */}
          <aside
            className="hidden flex-col gap-2 lg:flex"
            aria-label="Maze controls and status"
            onMouseDown={preventPointerFocus}
            onClick={blurAfterPointerClick}
          >
            {/* Par & Mode Status Card */}
            <div
              className="rounded-2xl border p-2.5"
              style={{
                backgroundColor: MAZE_COLORS.panelBg,
                borderColor: MAZE_COLORS.panelBorder,
                color: MAZE_COLORS.inkDeep,
              }}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-extrabold">
                  {mode === 'daily' && <CalendarSvg />}
                  {mode === 'lantern' && <LanternSvg />}
                  <span className="truncate">
                    {mode === 'daily' && dailyDateKey ? `Daily · ${dailyDateKey}` : `${modeCfg.label} Labyrinth`}
                  </span>
                </span>
                <span
                  data-testid="maze-par-desktop"
                  className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums"
                  style={{
                    backgroundColor: MAZE_COLORS.pillBg,
                    color: MAZE_COLORS.inkDeep,
                  }}
                >
                  Par {par}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug" style={{ color: MAZE_COLORS.inkSoft }}>
                {modeCfg.description}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px] font-semibold tabular-nums" style={{ color: MAZE_COLORS.inkSoft }}>
                <span>Size: {diffCfg.shortLabel}</span>
                <span data-testid="maze-hints-desktop">Hints: {hintsUsed}</span>
                <span
                  data-testid="maze-stars-desktop"
                  className="inline-flex items-center gap-1"
                  aria-label={`${starLabel} ${liveStarsPreview.stars} of 3 stars`}
                >
                  <span>{starLabel}</span>
                  <span className="inline-flex items-center gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <StarSvg key={n} filled={liveStarsPreview.stars >= n} size={13} />
                    ))}
                  </span>
                </span>
              </div>
            </div>

            {/* Difficulty Selector */}
            <div
              className="rounded-2xl border p-2.5"
              style={{
                backgroundColor: MAZE_COLORS.panelBg,
                borderColor: MAZE_COLORS.panelBorder,
              }}
            >
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: MAZE_COLORS.inkSoft }}>
                Garden Size
              </p>
              <div className="mz-seg-group grid grid-cols-3 gap-0.5" role="group" aria-label="Difficulty">
                {GARDEN_DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={modalOpen}
                    aria-pressed={d === difficulty}
                    data-testid={`maze-diff-${d}`}
                    onClick={() => requestGuardedAction({ kind: 'difficulty', difficulty: d })}
                    className="mz-seg-btn btn-press flex min-h-11 flex-col items-center justify-center px-1 py-1 text-[11px] font-bold leading-tight"
                  >
                    <span>{DIFFICULTY_CONFIGS[d].label}</span>
                    <span className="text-[10px] font-semibold opacity-85">{DIFFICULTY_CONFIGS[d].shortLabel}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Mode Selector */}
            <div
              className="rounded-2xl border p-2.5"
              style={{
                backgroundColor: MAZE_COLORS.panelBg,
                borderColor: MAZE_COLORS.panelBorder,
              }}
            >
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: MAZE_COLORS.inkSoft }}>
                Mode
              </p>
              <div className="mz-seg-group grid grid-cols-3 gap-0.5" role="group" aria-label="Mode">
                {GARDEN_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={modalOpen}
                    aria-pressed={m === mode}
                    data-testid={`maze-mode-${m}`}
                    onClick={() => requestGuardedAction({ kind: 'mode', mode: m })}
                    className="mz-seg-btn btn-press inline-flex min-h-11 items-center justify-center gap-1 px-1 text-[11px] font-bold"
                  >
                    <span>{MODE_CONFIGS[m].label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Tools: Hint, Retry Same Maze, Unified Glide Toggle */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={triggerHint}
                disabled={solved || modalOpen}
                data-testid="maze-hint-btn"
                className="mz-btn btn-press inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
              >
                <HintSvg />
                <span>Hint (H)</span>
              </button>
              <button
                type="button"
                onClick={retrySameMaze}
                disabled={modalOpen}
                data-testid="maze-retry-btn"
                className="mz-btn btn-press inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
              >
                <RetrySvg />
                <span>Retry (R)</span>
              </button>
              <button
                type="button"
                aria-pressed={glide}
                disabled={modalOpen}
                onClick={() => setGlide((g) => !g)}
                data-testid="maze-glide-btn"
                title="Auto-glide through corridors to each junction"
                className="mz-btn btn-press col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold"
              >
                <GlideSvg />
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-full"
                  style={
                    glide
                      ? { backgroundColor: MAZE_COLORS.glideDotOn }
                      : { border: `1.8px solid ${MAZE_COLORS.glideDotOff}`, backgroundColor: 'transparent' }
                  }
                />
                <span>{glideStatusLabel(glide)}</span>
              </button>
            </div>

            {/* Single Consolidated Desktop Controls Reference (zero duplication across desktop chrome) */}
            <div
              className="rounded-2xl border px-3 py-2 text-[11px] leading-relaxed"
              style={{
                backgroundColor: MAZE_COLORS.pillBg,
                borderColor: MAZE_COLORS.panelBorder,
                color: MAZE_COLORS.inkSoft,
              }}
            >
              <p className="font-bold" style={{ color: MAZE_COLORS.inkDeep }}>
                Controls
              </p>
              <p className="mt-0.5">Arrows / WASD — Move (Shift = 1 step)</p>
              <p>Drag / Tap — Follow paths directly</p>
              <p>H Hint · R Retry · P Pause</p>
            </div>
          </aside>
        </div>
      </GameShell>
    </div>
  )
}
