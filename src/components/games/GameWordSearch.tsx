'use client'

import { PlayZone } from '@/components/game-shell/PlayZone'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  checkSelection,
  foundCount,
  isComplete,
  readLetters,
  type Cell,
  type WordSearchState,
} from '@/lib/games/wordsearch/engine'
import {
  boardViewBoxSize,
  buildShareText,
  CAPSULE_FILL_OPACITY,
  CAPSULE_PALETTE,
  CAPSULE_STROKE_WIDTH,
  capsuleCoordsForCells,
  CELL_UNIT,
  clientPointToCell,
  computeNextHint,
  DEFAULT_DIFFICULTY,
  DEFAULT_THEME_ID,
  DIFFICULTY_CONFIGS,
  DRAG_FILL_OPACITY,
  formatWordSearchTime,
  GARDEN_DIFFICULTIES,
  generateGardenPuzzle,
  getDailyDateKey,
  getNextDifficulty,
  getNextThemeId,
  getPrevThemeId,
  getThemeById,
  OVERLAY_SHIELD_MS,
  snapLineFromClientPoint,
  snapLineToCell,
  WS_COLORS,
  type ActiveHint,
  type WordSearchDifficulty,
  type WordSearchMode,
  type WordTheme,
} from '@/lib/games/wordsearch/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameOverlay, GameShell } from '@/components/game-shell'

function loadBest(storageKey: string): number | null {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const n = Number(JSON.parse(raw))
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'difficulty'; difficulty: WordSearchDifficulty }
  | { kind: 'theme'; themeId: string }
  | { kind: 'mode'; mode: WordSearchMode }
  | null

type PreviewFlash =
  | { kind: 'found'; word: string }
  | { kind: 'error' }
  | null

const cellKey = (cell: Cell) => `${cell.r},${cell.c}`

// Component-scoped Garden Paper Word Search styles — all colors from WS_COLORS, zero hardcoded hex.
const SCOPED_CSS = `
@keyframes ws-pop {
  0% { transform: scale(1); }
  45% { transform: scale(1.24); }
  100% { transform: scale(1); }
}
@keyframes ws-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  55% { transform: translateX(4px); }
  80% { transform: translateX(-2px); }
}
@keyframes ws-hint-pulse {
  0%, 100% { opacity: 0.72; }
  50% { opacity: 1; }
}
.ws-cell-pop { animation: ws-pop 0.3s ease-out; }
.ws-preview-shake { animation: ws-shake 0.28s ease-out; }
.ws-hint-pulse { animation: ws-hint-pulse 1.15s ease-in-out infinite; }
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-ws-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-ws-root]) > h1.garden-page-title {
    margin-bottom: 0.1875rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-ws-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.1875rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-ws-root]) {
    padding: 0.375rem 0.25rem 0.5rem;
  }
}
[data-ws-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-ws-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-ws-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
/* Replace default emoji mute button with custom vector SVG mute button in headerActions */
[data-ws-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-ws-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-ws-root] [data-testid="game-shell-stats"] > div {
  height: 2.75rem;
  min-width: 0;
  justify-content: center;
  padding-inline: 0.3125rem;
  padding-block: 0;
  border: 1.5px solid ${WS_COLORS.pillBorder};
  border-radius: 0.625rem;
  background-color: ${WS_COLORS.pillBg};
  box-shadow: none;
  color: ${WS_COLORS.inkDeep};
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-ws-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.05;
  letter-spacing: 0.03em;
  color: ${WS_COLORS.inkSoft};
}
[data-ws-root] [data-testid="game-shell-stats"] > div > span:last-child {
  font-size: 0.8125rem;
  line-height: 1.15;
  color: ${WS_COLORS.inkDeep};
  text-shadow: none;
}
[data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 52px; }
[data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 58px; }
[data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 54px; }
@media (min-width: 380px) {
  [data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 58px; }
  [data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 64px; }
  [data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 60px; }
}
@media (min-width: 640px) {
  [data-ws-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 0.625rem;
  }
  [data-ws-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-ws-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.875rem;
  }
  [data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 78px; }
  [data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 84px; }
  [data-ws-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 84px; }
}
[data-ws-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  height: 2.75rem;
  min-height: 2.75rem;
  min-width: 48px;
  padding-inline: 0.5rem;
  border: 1.5px solid ${WS_COLORS.btnBorder};
  border-radius: 0.625rem;
  background-color: ${WS_COLORS.btnBg};
  color: ${WS_COLORS.btnInk};
  box-shadow: none;
  font-size: 0.75rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-ws-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 72px;
    padding-inline: 0.75rem;
    font-size: 0.875rem;
  }
}
[data-ws-root] .ws-btn {
  border: 1.5px solid ${WS_COLORS.btnBorder};
  background-color: ${WS_COLORS.btnBg};
  color: ${WS_COLORS.btnInk};
  transition: transform 90ms ease, background-color 120ms ease;
}
[data-ws-root] .ws-btn:active:not(:disabled) {
  transform: scale(0.96);
}
[data-ws-root] .ws-btn[aria-pressed="true"] {
  background-color: ${WS_COLORS.btnActiveBg};
  border-color: ${WS_COLORS.btnActiveBorder};
  color: ${WS_COLORS.btnActiveInk};
}
[data-ws-root] .ws-btn:disabled {
  background-color: ${WS_COLORS.btnDisabledBg};
  border-color: ${WS_COLORS.btnDisabledBorder};
  color: ${WS_COLORS.btnDisabledInk};
  opacity: 0.8;
  cursor: not-allowed;
}
[data-ws-root] .ws-primary-btn {
  background-color: ${WS_COLORS.primaryBtnBg};
  color: ${WS_COLORS.primaryBtnInk};
  border: 2px solid ${WS_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${WS_COLORS.primaryBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-ws-root] .ws-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-ws-root] .ws-accent-btn {
  background-color: ${WS_COLORS.accentBtnBg};
  color: ${WS_COLORS.accentBtnInk};
  border: 2px solid ${WS_COLORS.accentBtnShadow};
  box-shadow: 0 3px 0 ${WS_COLORS.accentBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-ws-root] .ws-accent-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-ws-root] button:focus-visible,
[data-ws-root] a:focus-visible,
[data-ws-root] [tabindex]:focus-visible {
  outline: none !important;
  box-shadow: inset 0 0 0 2px ${WS_COLORS.focusRingLight}, inset 0 0 0 4.5px ${WS_COLORS.focusRingDark} !important;
}
[data-ws-root] .ws-board-frame {
  background-color: ${WS_COLORS.boardFrameBg};
  border: 2px solid ${WS_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${WS_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-ws-root] .ws-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${WS_COLORS.boardShadow};
  }
}
[data-ws-root] .ws-board-size {
  width: min(100%, 326px);
}
@media (min-width: 380px) {
  [data-ws-root] .ws-board-size {
    width: min(100%, 352px);
  }
}
@media (min-width: 640px) {
  [data-ws-root] .ws-board-size {
    width: min(100%, 440px);
  }
}
@media (min-width: 1024px) {
  [data-ws-root] .ws-board-size {
    width: 100%;
    max-width: 468px;
  }
}
[data-ws-root] [role="alertdialog"],
[data-ws-root] [role="dialog"] {
  z-index: 40;
  background-color: ${WS_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-ws-root] [role="alertdialog"] canvas {
  z-index: 0;
}
[data-ws-root][data-overlay-guard="true"] [role="alertdialog"],
[data-ws-root][data-overlay-guard="true"] [role="dialog"] {
  pointer-events: none;
}
[data-ws-root] [data-overlay-panel] {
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
  padding: 0.625rem 0.75rem;
}
@media (min-width: 640px) {
  [data-ws-root] [data-overlay-panel] {
    max-width: 356px;
    padding: 0.875rem 1.125rem;
  }
}
[data-ws-root] [data-overlay-panel] > div {
  gap: 0.25rem;
}
@media (prefers-reduced-motion: reduce) {
  [data-ws-root] * {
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
      <path
        d="M12 3a6 6 0 0 0-3.8 10.6c.6.5 1 1.2 1.1 2h5.4c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.5 19h5M10.5 21.5h3" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  )
}

function CalendarSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" stroke="currentColor" strokeWidth="2.1" />
      <path d="M8 3v4M16 3v4M3.5 10h17" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  )
}

function LeafSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M5 19c2-9 8-14 15-14-1 8-6 13-15 14Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M5 19l8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function CheckSvg({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ShareSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="18" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="18" cy="18.5" r="2.5" stroke="currentColor" strokeWidth="2" />
      <path d="M8.3 10.8l7.4-4.1M8.3 13.2l7.4 4.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function EyeSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="2.1" />
    </svg>
  )
}

function ChevronSvg({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'}
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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

function capsuleTransform(x1: number, y1: number, x2: number, y2: number, strokeWidth: number) {
  const dx = x2 - x1
  const dy = y2 - y1
  const dist = Math.hypot(dx, dy)
  const cx = (x1 + x2) / 2
  const cy = (y1 + y2) / 2
  const angle = Math.atan2(dy, dx) * (180 / Math.PI)
  const w = dist + strokeWidth
  const h = strokeWidth
  return { cx, cy, angle, w, h, r: h / 2 }
}

function letterSizeClass(size: number): string {
  if (size <= 8) return 'text-[clamp(1.05rem,4.7vw,1.45rem)]'
  if (size <= 10) return 'text-[clamp(0.95rem,3.95vw,1.28rem)]'
  return 'text-[clamp(0.8rem,3.15vw,1.1rem)]'
}

export function GameWordSearch({ storageKey }: { storageKey: string }) {
  // SSR-safe: the board is generated on the client only, after mount.
  const [state, setState] = useState<WordSearchState | null>(null)
  const [difficulty, setDifficulty] = useState<WordSearchDifficulty>(DEFAULT_DIFFICULTY)
  const [mode, setMode] = useState<WordSearchMode>('theme')
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID)
  const [activeTheme, setActiveTheme] = useState<WordTheme>(() => getThemeById(DEFAULT_THEME_ID))
  const [dailyDateKey, setDailyDateKey] = useState<string>('')

  const [solved, setSolved] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [best, setBest] = useState<number | null>(null)
  const [isNewBest, setIsNewBest] = useState(false)
  const [paused, setPaused] = useState(false)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [copiedShare, setCopiedShare] = useState(false)

  // Live selection (pointer drag or keyboard) & visual feedback
  const [selection, setSelection] = useState<Cell[]>([])
  const [previewFlash, setPreviewFlash] = useState<PreviewFlash>(null)
  const [popCells, setPopCells] = useState<Set<string>>(new Set())
  const [popKey, setPopKey] = useState(0)
  const [activeHint, setActiveHint] = useState<ActiveHint | null>(null)
  const [hintsUsed, setHintsUsed] = useState(0)

  // Keyboard roving cursor state
  const [cursor, setCursor] = useState<Cell>({ r: 0, c: 0 })
  const [kbAnchor, setKbAnchor] = useState<Cell | null>(null)
  const [kbVisible, setKbVisible] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  // Refs for reading the latest values inside pointer/window handlers without stale closures.
  const stateRef = useRef<WordSearchState | null>(null)
  const solvedRef = useRef(false)
  const pausedRef = useRef(false)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const bestRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef(0)
  const runStartRef = useRef(0)
  const draggingRef = useRef(false)
  const anchorRef = useRef<Cell | null>(null)
  const selectionRef = useRef<Cell[]>([])
  const lastPlayedLenRef = useRef(0)
  const overlayOpenedAtRef = useRef(0)
  const overlayTimerRef = useRef<number | null>(null)
  const flashTimerRef = useRef<number | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  const boardRef = useRef<HTMLDivElement | null>(null)
  const gridSurfaceRef = useRef<HTMLDivElement | null>(null)
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const winPrimaryBtnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    bestRef.current = best
  }, [best])

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    pendingConfirmRef.current = pendingConfirm
  }, [pendingConfirm])

  const commit = useCallback((next: WordSearchState) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Load persisted best time once.
  useEffect(() => {
    setBest(loadBest(storageKey))
  }, [storageKey])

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

  const triggerPreviewFlash = useCallback((flash: PreviewFlash, durationMs: number) => {
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
    setPreviewFlash(flash)
    if (flash) {
      flashTimerRef.current = window.setTimeout(() => {
        flashTimerRef.current = null
        setPreviewFlash(null)
      }, durationMs)
    }
  }, [])

  const initFreshPuzzle = useCallback(
    (nextDiff: WordSearchDifficulty, nextThemeId: string, nextMode: WordSearchMode) => {
      const today = getDailyDateKey()
      const puzzle = generateGardenPuzzle({
        difficulty: nextDiff,
        themeId: nextThemeId,
        mode: nextMode,
        dateKey: today,
        rng: Math.random,
      })
      accumulatedMsRef.current = 0
      runStartRef.current = Date.now()
      solvedRef.current = false
      pausedRef.current = false
      pendingConfirmRef.current = null
      draggingRef.current = false
      anchorRef.current = null
      selectionRef.current = []
      lastPlayedLenRef.current = 0

      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current)
        flashTimerRef.current = null
      }

      commit(puzzle.state)
      setActiveTheme(puzzle.theme)
      setDailyDateKey(today)
      setSolved(false)
      setElapsed(0)
      setIsNewBest(false)
      setPaused(false)
      setViewingBoard(false)
      setPendingConfirm(null)
      setSelection([])
      setPreviewFlash(null)
      setPopCells(new Set())
      setActiveHint(null)
      setHintsUsed(0)
      setCursor({ r: 0, c: 0 })
      setKbAnchor(null)
      setCopiedShare(false)
    },
    [commit],
  )

  // Generate initial puzzle on client mount (SSR-safe, immediate render without loading flash).
  useEffect(() => {
    initFreshPuzzle(DEFAULT_DIFFICULTY, DEFAULT_THEME_ID, 'theme')
    return () => {
      if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current)
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [initFreshPuzzle])

  // Wall-clock timer, ticking only while active, unsolved, unpaused, and no confirm dialog.
  useEffect(() => {
    if (!state || solved || paused || pendingConfirm !== null) return
    const id = window.setInterval(() => {
      const totalMs = accumulatedMsRef.current + (Date.now() - runStartRef.current)
      setElapsed(Math.floor(totalMs / 1000))
    }, 250)
    return () => window.clearInterval(id)
  }, [state, solved, paused, pendingConfirm])

  const openPause = useCallback(() => {
    if (!stateRef.current || solvedRef.current || pausedRef.current || pendingConfirmRef.current !== null) return
    accumulatedMsRef.current += Date.now() - runStartRef.current
    setElapsed(Math.floor(accumulatedMsRef.current / 1000))
    pausedRef.current = true
    setPaused(true)
    draggingRef.current = false
    anchorRef.current = null
    selectionRef.current = []
    setSelection([])
    setKbAnchor(null)
    armOverlayShield()
    window.setTimeout(() => resumeBtnRef.current?.focus(), 0)
  }, [armOverlayShield])

  const resumeFromPause = useCallback(() => {
    if (!pausedRef.current || isOverlayShielded()) return
    runStartRef.current = Date.now()
    pausedRef.current = false
    setPaused(false)
    window.setTimeout(() => boardRef.current?.focus(), 0)
  }, [isOverlayShielded])

  // Auto-pause timer on tab switch (visibilitychange) or window blur.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) openPause()
    }
    const onBlur = () => {
      openPause()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
    }
  }, [openPause])

  // Focus management for confirm & win overlays.
  useEffect(() => {
    if (pendingConfirm !== null) {
      window.setTimeout(() => confirmCancelBtnRef.current?.focus(), 0)
    }
  }, [pendingConfirm])

  useEffect(() => {
    if (solved && !viewingBoard) {
      window.setTimeout(() => winPrimaryBtnRef.current?.focus(), 0)
    }
  }, [solved, viewingBoard])

  const applyGuardedAction = useCallback(
    (action: Exclude<PendingConfirm, null>) => {
      if (action.kind === 'new') {
        initFreshPuzzle(difficulty, themeId, mode)
      } else if (action.kind === 'difficulty') {
        setDifficulty(action.difficulty)
        initFreshPuzzle(action.difficulty, themeId, mode)
      } else if (action.kind === 'theme') {
        setThemeId(action.themeId)
        setMode('theme')
        initFreshPuzzle(difficulty, action.themeId, 'theme')
      } else if (action.kind === 'mode') {
        setMode(action.mode)
        initFreshPuzzle(difficulty, themeId, action.mode)
      }
    },
    [difficulty, themeId, mode, initFreshPuzzle],
  )

  const requestGuardedAction = useCallback(
    (action: Exclude<PendingConfirm, null>) => {
      const s = stateRef.current
      const inProgress = Boolean(s && !solvedRef.current && foundCount(s) > 0)
      if (!inProgress) {
        applyGuardedAction(action)
        return
      }
      if (!pausedRef.current) {
        accumulatedMsRef.current += Date.now() - runStartRef.current
        setElapsed(Math.floor(accumulatedMsRef.current / 1000))
      }
      pendingConfirmRef.current = action
      setPendingConfirm(action)
      armOverlayShield()
    },
    [applyGuardedAction, armOverlayShield],
  )

  const cancelConfirm = useCallback(() => {
    if (isOverlayShielded()) return
    if (!pausedRef.current) runStartRef.current = Date.now()
    pendingConfirmRef.current = null
    setPendingConfirm(null)
  }, [isOverlayShielded])

  const acceptConfirm = useCallback(() => {
    if (isOverlayShielded()) return
    const action = pendingConfirmRef.current
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    if (action) applyGuardedAction(action)
  }, [applyGuardedAction, isOverlayShielded])

  const startNewGame = useCallback(() => {
    requestGuardedAction({ kind: 'new' })
  }, [requestGuardedAction])

  const commitSelectionCells = useCallback(
    (cells: Cell[]) => {
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current !== null) return
      if (cells.length < 2) return

      const { state: next, matched } = checkSelection(s, cells)
      if (!matched) {
        play('error')
        triggerPreviewFlash({ kind: 'error' }, 600)
        return
      }

      commit(next)
      play(foundCount(next) % 2 === 0 ? 'match' : 'eat')
      triggerPreviewFlash({ kind: 'found', word: matched.word }, 1050)
      setActiveHint((cur) => (cur && cur.word === matched.word ? null : cur))

      if (!reducedRef.current) {
        setPopCells(new Set(matched.cells.map(cellKey)))
        setPopKey((k) => k + 1)
      }

      if (isComplete(next)) {
        const finalSec = Math.max(
          1,
          Math.floor((accumulatedMsRef.current + (Date.now() - runStartRef.current)) / 1000),
        )
        const prevBest = bestRef.current
        setIsNewBest(prevBest === null || prevBest <= 0 || finalSec < prevBest)
        solvedRef.current = true
        setElapsed(finalSec)
        setSolved(true)
        setViewingBoard(false)
        armOverlayShield()
        play('win')
      }
    },
    [armOverlayShield, commit, play, reducedRef, triggerPreviewFlash],
  )

  const triggerHint = useCallback(() => {
    const s = stateRef.current
    if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current !== null) return
    const nextHint = computeNextHint(s, activeHint)
    if (!nextHint) return
    setActiveHint(nextHint)
    setHintsUsed((h) => h + 1)
    play('flip')
  }, [activeHint, play])

  const handleShare = useCallback(async () => {
    const s = stateRef.current
    if (!s) return
    const text = buildShareText({
      themeLabel: activeTheme.label,
      difficulty,
      mode,
      dateKey: dailyDateKey || getDailyDateKey(),
      wordCount: s.words.length,
      elapsedSec: elapsed,
      hintsUsed,
    })
    let ok = false
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) {
      setCopiedShare(true)
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopiedShare(false)
      }, 2000)
    }
  }, [activeTheme.label, dailyDateKey, difficulty, elapsed, hintsUsed, mode])

  // Pointer drag handlers (8-direction angle-snap over full board PlayZone)
  const onBoardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current !== null) return
      if (e.button !== 0 && e.pointerType === 'mouse') return
      const surface = gridSurfaceRef.current
      if (!surface) return
      const rect = surface.getBoundingClientRect()
      const startCell = clientPointToCell(e.clientX, e.clientY, rect, s.size)
      if (!startCell) return

      e.preventDefault()
      setKbVisible(false)
      setKbAnchor(null)
      draggingRef.current = true
      anchorRef.current = startCell
      selectionRef.current = [startCell]
      lastPlayedLenRef.current = 1
      setSelection([startCell])
      setPreviewFlash(null)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* pointer capture optional */
      }
    },
    [],
  )

  const onBoardPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return
      const s = stateRef.current
      const anchor = anchorRef.current
      const surface = gridSurfaceRef.current
      if (!s || !anchor || !surface) return

      const rect = surface.getBoundingClientRect()
      const snapped = snapLineFromClientPoint(anchor, e.clientX, e.clientY, rect, s.size)
      selectionRef.current = snapped
      setSelection(snapped)

      if (snapped.length !== lastPlayedLenRef.current) {
        if (snapped.length > lastPlayedLenRef.current) {
          play('tick', { pitch: Math.min(1.45, 0.92 + snapped.length * 0.06) })
        }
        lastPlayedLenRef.current = snapped.length
      }
    },
    [play],
  )

  const cancelDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    anchorRef.current = null
    selectionRef.current = []
    lastPlayedLenRef.current = 0
    setSelection([])
  }, [])

  const endDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return
      draggingRef.current = false
      try {
        e.currentTarget.releasePointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
      const cells = selectionRef.current
      anchorRef.current = null
      selectionRef.current = []
      lastPlayedLenRef.current = 0
      setSelection([])
      commitSelectionCells(cells)
    },
    [commitSelectionCells],
  )

  // Persist best time on solve.
  useEffect(() => {
    if (!solved) return
    setBest((prev) => {
      if (prev !== null && prev <= elapsed) return prev
      try {
        localStorage.setItem(storageKey, JSON.stringify(elapsed))
      } catch {
        /* ignore quota errors */
      }
      return elapsed
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved])

  // Board-level keyboard navigation (roving cursor + Space/Enter anchor-and-commit)
  const onBoardKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return
      const s = stateRef.current
      if (!s || solvedRef.current || pausedRef.current || pendingConfirmRef.current !== null) return

      let dr = 0
      let dc = 0
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dr = -1
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dr = 1
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dc = -1
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dc = 1

      if (dr !== 0 || dc !== 0) {
        e.preventDefault()
        setKbVisible(true)
        const next: Cell = {
          r: Math.max(0, Math.min(s.size - 1, cursor.r + dr)),
          c: Math.max(0, Math.min(s.size - 1, cursor.c + dc)),
        }
        setCursor(next)
        if (kbAnchor) {
          const snapped = snapLineToCell(kbAnchor, next, s.size)
          selectionRef.current = snapped
          setSelection(snapped)
          play('tick', { pitch: Math.min(1.45, 0.92 + snapped.length * 0.06) })
        }
        return
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setKbVisible(true)
        if (!kbAnchor) {
          setKbAnchor(cursor)
          selectionRef.current = [cursor]
          setSelection([cursor])
          setPreviewFlash(null)
          play('flip')
        } else {
          const cells = selectionRef.current.length >= 2 ? selectionRef.current : snapLineToCell(kbAnchor, cursor, s.size)
          setKbAnchor(null)
          selectionRef.current = []
          setSelection([])
          commitSelectionCells(cells)
        }
        return
      }

      if (e.key === 'Escape' && kbAnchor) {
        e.preventDefault()
        setKbAnchor(null)
        selectionRef.current = []
        setSelection([])
      }
    },
    [commitSelectionCells, cursor, kbAnchor, play],
  )

  // Global keyboard shortcuts (H Hint, P Pause, R New Puzzle, Escape modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      if (isTypingTarget(e.target)) return

      const key = e.key.toLowerCase()
      if (key === 'escape') {
        if (pendingConfirmRef.current !== null) {
          e.preventDefault()
          cancelConfirm()
        } else if (pausedRef.current) {
          e.preventDefault()
          resumeFromPause()
        }
        return
      }
      if (pendingConfirmRef.current !== null) return

      if (key === 'p' && !solvedRef.current) {
        e.preventDefault()
        if (pausedRef.current) resumeFromPause()
        else openPause()
        return
      }
      if (pausedRef.current) return

      if (key === 'h' && !solvedRef.current) {
        e.preventDefault()
        triggerHint()
      } else if (key === 'r') {
        e.preventDefault()
        if (solvedRef.current && isOverlayShielded()) return
        startNewGame()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelConfirm, isOverlayShielded, openPause, resumeFromPause, startNewGame, triggerHint])

  const selectionSet = useMemo(() => new Set(selection.map(cellKey)), [selection])
  const previewWord = useMemo(() => (state && selection.length > 0 ? readLetters(state, selection) : ''), [state, selection])

  const found = state ? foundCount(state) : 0
  const total = state ? state.words.length : DIFFICULTY_CONFIGS[difficulty].wordCount
  const size = state ? state.size : DIFFICULTY_CONFIGS[difficulty].size
  const vbSize = boardViewBoxSize(size)
  const diffCfg = DIFFICULTY_CONFIGS[difficulty]

  const stats = useMemo(
    () => [
      { label: 'Found', value: `${found}/${total}`, testId: 'found' },
      { label: 'Time', value: formatWordSearchTime(elapsed), testId: 'time' },
      { label: 'Best', value: best !== null ? formatWordSearchTime(best) : '—', testId: 'best-time' },
    ],
    [best, elapsed, found, total],
  )

  const headerActions = (
    <>
      <button
        type="button"
        data-testid="ws-pause-btn"
        onClick={() => (paused ? resumeFromPause() : openPause())}
        disabled={!state || solved}
        aria-label={paused ? 'Resume game' : 'Pause game'}
        aria-pressed={paused}
        className="ws-btn btn-press inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-[10px]"
      >
        <PauseSvg paused={paused} />
      </button>
      <button
        type="button"
        data-testid="ws-mute-btn"
        onClick={toggleMuted}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        className="ws-btn btn-press inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-[10px]"
      >
        <SoundSvg muted={muted} />
      </button>
    </>
  )

  const activeDragCoords = useMemo(() => capsuleCoordsForCells(selection), [selection])

  const confirmMessage = useMemo(() => {
    if (!pendingConfirm) return ''
    if (pendingConfirm.kind === 'difficulty') {
      return `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label} (${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].shortLabel})? Current progress (${found}/${total}) will be reset.`
    }
    if (pendingConfirm.kind === 'theme') {
      return `Switch theme to ${getThemeById(pendingConfirm.themeId).label}? Current progress (${found}/${total}) will be reset.`
    }
    if (pendingConfirm.kind === 'mode') {
      return pendingConfirm.mode === 'daily'
        ? `Switch to today's Daily puzzle? Current progress (${found}/${total}) will be reset.`
        : `Leave Daily mode for Theme play? Current progress (${found}/${total}) will be reset.`
    }
    return `Start a fresh puzzle? Current progress (${found}/${total}) will be reset.`
  }, [found, pendingConfirm, total])

  // Preview strip visual styling
  const previewStyle = useMemo(() => {
    if (previewWord.length > 0) {
      return {
        backgroundColor: WS_COLORS.previewActiveBg,
        borderColor: WS_COLORS.previewActiveBorder,
        color: WS_COLORS.previewActiveInk,
      }
    }
    if (previewFlash?.kind === 'found') {
      return {
        backgroundColor: WS_COLORS.previewFoundBg,
        borderColor: WS_COLORS.previewFoundBorder,
        color: WS_COLORS.previewFoundInk,
      }
    }
    if (previewFlash?.kind === 'error') {
      return {
        backgroundColor: WS_COLORS.previewErrorBg,
        borderColor: WS_COLORS.previewErrorBorder,
        color: WS_COLORS.previewErrorInk,
      }
    }
    return {
      backgroundColor: WS_COLORS.previewIdleBg,
      borderColor: WS_COLORS.previewIdleBorder,
      color: WS_COLORS.previewIdleInk,
    }
  }, [previewFlash, previewWord.length])

  const nextThemeId = getNextThemeId(activeTheme.id)
  const nextTheme = getThemeById(nextThemeId)

  if (!state) {
    return (
      <div data-ws-root="" className="w-full">
        <style>{SCOPED_CSS}</style>
        <GameShell
          compactHeader
          stats={stats}
          headerActions={headerActions}
          onNewGame={startNewGame}
          newGameLabel="New"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          maxWidthClassName="max-w-[34rem] lg:max-w-[49.5rem]"
        >
          <div
            className="ws-board-size mx-auto aspect-square rounded-xl border-2 lg:aspect-auto lg:min-h-[547px] lg:w-full lg:max-w-none"
            style={{ backgroundColor: WS_COLORS.boardPaper, borderColor: WS_COLORS.boardOuterBorder }}
            data-testid="wordsearch-loading"
          />
        </GameShell>
      </div>
    )
  }

  return (
    <div data-ws-root="" data-overlay-guard={overlayGuard ? 'true' : 'false'} className="w-full">
      <style>{SCOPED_CSS}</style>
      <GameShell
        compactHeader
        stats={stats}
        headerActions={headerActions}
        onNewGame={startNewGame}
        newGameLabel="New"
        muted={muted}
        onToggleMute={toggleMuted}
        maxWidthClassName="max-w-[34rem] lg:max-w-[49.5rem]"
      >
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,468px)_minmax(0,296px)] lg:items-start lg:gap-4">
          {/* Left column (top on mobile): Live Preview Strip + Square Board */}
          <div className="flex flex-col items-center gap-1.5">
            {/* Fixed-height Live Drag Letter Preview Strip (zero layout jump) */}
            <div
              data-testid="ws-preview-pill"
              aria-live="polite"
              className={`ws-board-size flex h-9 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-extrabold transition-colors ${
                previewFlash?.kind === 'error' && !reduced ? 'ws-preview-shake' : ''
              }`}
              style={previewStyle}
            >
              {previewWord.length > 0 ? (
                <span
                  data-testid="ws-preview-letters"
                  className="truncate text-sm font-black uppercase tracking-[0.22em]"
                >
                  {previewWord.split('').join(' ')}
                </span>
              ) : previewFlash?.kind === 'found' ? (
                <span data-testid="ws-preview-found" className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
                  <CheckSvg size={14} />
                  <span>Found · {previewFlash.word}</span>
                </span>
              ) : previewFlash?.kind === 'error' ? (
                <span data-testid="ws-preview-error" className="text-xs font-extrabold tracking-wide">
                  Not in word list
                </span>
              ) : (
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-bold">
                  {mode === 'daily' ? <CalendarSvg /> : <LeafSvg />}
                  <span className="truncate">
                    {mode === 'daily' && dailyDateKey
                      ? `Daily · ${activeTheme.label}`
                      : `${activeTheme.label} · ${diffCfg.shortLabel}`}
                  </span>
                </span>
              )}
            </div>

            {/* Square Garden Paper Board Frame */}
            <div
              ref={boardRef}
              tabIndex={0}
              role="grid"
              aria-label="Word search board"
              aria-activedescendant={`ws-cell-${cursor.r}-${cursor.c}`}
              data-testid="wordsearch-board"
              data-size={size}
              data-difficulty={difficulty}
              data-mode={mode}
              data-theme={activeTheme.id}
              onKeyDown={onBoardKeyDown}
              onFocus={() => setKbVisible(true)}
              onBlur={() => setKbVisible(false)}
              className="ws-board-frame ws-board-size relative aspect-square select-none rounded-2xl p-1.5 outline-none sm:p-2"
            >
              {/* Inner Paper Sheet + Continuous SVG Highlighter Capsules + Letters + Full PlayZone */}
              <div
                ref={gridSurfaceRef}
                data-testid="ws-grid-surface"
                onPointerDown={onBoardPointerDown}
                onPointerMove={onBoardPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={cancelDrag}
                className="relative h-full w-full overflow-hidden rounded-xl border"
                style={{
                  backgroundColor: WS_COLORS.boardPaper,
                  borderColor: WS_COLORS.panelBorder,
                }}
              >
                {/* Layer 1: Continuous Rounded SVG Highlighter Capsules (below ink letters) */}
                <svg
                  viewBox={`0 0 ${vbSize} ${vbSize}`}
                  aria-hidden="true"
                  data-testid="ws-capsule-svg"
                  className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                >
                  {/* Subtle editorial grid rules */}
                  {Array.from({ length: size - 1 }, (_, i) => {
                    const pos = (i + 1) * CELL_UNIT
                    return (
                      <g key={i} stroke={WS_COLORS.boardGridLine} strokeWidth="0.85">
                        <line x1={pos} y1={0} x2={pos} y2={vbSize} />
                        <line x1={0} y1={pos} x2={vbSize} y2={pos} />
                      </g>
                    )
                  })}

                  {/* Found Word Continuous Rounded Capsules (translucent botanical pastels + crisp outline) */}
                  {state.words.map((w, wi) => {
                    if (!w.found) return null
                    const coords = capsuleCoordsForCells(w.cells)
                    if (!coords) return null
                    const cap = CAPSULE_PALETTE[wi % CAPSULE_PALETTE.length]
                    const t = capsuleTransform(coords.x1, coords.y1, coords.x2, coords.y2, CAPSULE_STROKE_WIDTH)
                    return (
                      <g key={w.word} data-testid="ws-found-capsule" data-word={w.word}>
                        <rect
                          x={-t.w / 2}
                          y={-t.h / 2}
                          width={t.w}
                          height={t.h}
                          rx={t.r}
                          ry={t.r}
                          transform={`translate(${t.cx} ${t.cy}) rotate(${t.angle})`}
                          fill={cap.fill}
                          fillOpacity={CAPSULE_FILL_OPACITY}
                          stroke={cap.stroke}
                          strokeWidth="2.1"
                          strokeOpacity="0.88"
                        />
                      </g>
                    )
                  })}

                  {/* Progressive Hint Highlight (Stage 1: first letter pulse; Stage 2: direction pill) */}
                  {activeHint && !solved && (() => {
                    const first = activeHint.firstCell
                    const second = activeHint.stage === 2 ? activeHint.secondCell : null
                    const cx1 = (first.c + 0.5) * CELL_UNIT
                    const cy1 = (first.r + 0.5) * CELL_UNIT
                    if (second) {
                      const cx2 = (second.c + 0.5) * CELL_UNIT
                      const cy2 = (second.r + 0.5) * CELL_UNIT
                      const t = capsuleTransform(cx1, cy1, cx2, cy2, CAPSULE_STROKE_WIDTH * 0.92)
                      return (
                        <g data-testid="ws-hint-layer" data-stage="2" className={reduced ? undefined : 'ws-hint-pulse'}>
                          <rect
                            x={-t.w / 2}
                            y={-t.h / 2}
                            width={t.w}
                            height={t.h}
                            rx={t.r}
                            ry={t.r}
                            transform={`translate(${t.cx} ${t.cy}) rotate(${t.angle})`}
                            fill={WS_COLORS.hintFill}
                            stroke={WS_COLORS.hintStroke}
                            strokeWidth="2.6"
                            strokeDasharray="5 3"
                          />
                        </g>
                      )
                    }
                    return (
                      <g data-testid="ws-hint-layer" data-stage="1" className={reduced ? undefined : 'ws-hint-pulse'}>
                        <circle
                          cx={cx1}
                          cy={cy1}
                          r={CELL_UNIT * 0.42}
                          fill={WS_COLORS.hintFill}
                          stroke={WS_COLORS.hintStroke}
                          strokeWidth="2.8"
                          strokeDasharray="5 3"
                        />
                      </g>
                    )
                  })()}

                  {/* Active Drag / Keyboard Selection Continuous Capsule */}
                  {activeDragCoords && (() => {
                    const t = capsuleTransform(
                      activeDragCoords.x1,
                      activeDragCoords.y1,
                      activeDragCoords.x2,
                      activeDragCoords.y2,
                      CAPSULE_STROKE_WIDTH,
                    )
                    return (
                      <rect
                        data-testid="ws-drag-capsule"
                        x={-t.w / 2}
                        y={-t.h / 2}
                        width={t.w}
                        height={t.h}
                        rx={t.r}
                        ry={t.r}
                        transform={`translate(${t.cx} ${t.cy}) rotate(${t.angle})`}
                        fill={WS_COLORS.dragFill}
                        fillOpacity={DRAG_FILL_OPACITY}
                        stroke={WS_COLORS.dragStroke}
                        strokeWidth="2.4"
                      />
                    )
                  })()}

                  {/* Keyboard Roving Cursor Ring */}
                  {kbVisible && !solved && !paused && pendingConfirm === null && (
                    <rect
                      data-testid="ws-kb-cursor"
                      x={cursor.c * CELL_UNIT + 3}
                      y={cursor.r * CELL_UNIT + 3}
                      width={CELL_UNIT - 6}
                      height={CELL_UNIT - 6}
                      rx="8"
                      ry="8"
                      fill={WS_COLORS.cursorFill}
                      stroke={WS_COLORS.cursorRing}
                      strokeWidth="2.6"
                    />
                  )}
                </svg>

                {/* Layer 2: Ink Letters Grid (sits crisply ON TOP of translucent capsules; non-button gridcells) */}
                <div
                  className="pointer-events-none relative z-20 grid h-full w-full"
                  style={{
                    gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
                  }}
                >
                  {state.grid.map((row, r) =>
                    row.map((letter, c) => {
                      const key = `${r},${c}`
                      const inSelection = selectionSet.has(key)
                      const isPopped = popCells.has(key)
                      return (
                        <div
                          key={key}
                          id={`ws-cell-${r}-${c}`}
                          role="gridcell"
                          data-r={r}
                          data-c={c}
                          data-testid="wordsearch-cell"
                          aria-selected={inSelection}
                          aria-label={`row ${r + 1}, column ${c + 1}: ${letter}`}
                          className={`flex items-center justify-center font-extrabold uppercase leading-none ${letterSizeClass(size)}`}
                          style={{ color: WS_COLORS.inkDeep }}
                        >
                          <span
                            key={isPopped ? popKey : 'v'}
                            className={isPopped && !reduced ? 'ws-cell-pop block' : 'block'}
                          >
                            {letter}
                          </span>
                        </div>
                      )
                    }),
                  )}
                </div>

                {/* Layer 3: Full-Board Touch PlayZone (zero outer-row scroll hijack) */}
                {!solved && !paused && pendingConfirm === null && (
                  <PlayZone top={0} bottom={0} left={0} right={0} axis="none" style={{ zIndex: 30 }} />
                )}
              </div>

              {/* Floating Return-to-Results Pill when viewing completed board */}
              {solved && viewingBoard && (
                <div
                  className="absolute inset-x-2 bottom-2 z-30 flex justify-center"
                  onMouseDown={preventPointerFocus}
                  onClick={blurAfterPointerClick}
                >
                  <button
                    type="button"
                    data-testid="ws-show-results-btn"
                    onClick={() => setViewingBoard(false)}
                    className="ws-primary-btn btn-press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
                  >
                    <EyeSvg />
                    <span>Show Results</span>
                  </button>
                </div>
              )}

              {/* Pause Overlay */}
              {paused && !solved && pendingConfirm === null && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Game paused"
                  data-testid="ws-pause-overlay"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div
                    data-overlay-panel=""
                    className="flex flex-col items-center rounded-2xl text-center"
                    style={{
                      backgroundColor: WS_COLORS.overlayCardBg,
                      border: `3px solid ${WS_COLORS.overlayCardBorder}`,
                      boxShadow: `0 5px 0 ${WS_COLORS.overlayCardShadow}`,
                      color: WS_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-lg font-extrabold tracking-tight">Paused</p>
                    <p className="text-xs font-semibold tabular-nums" style={{ color: WS_COLORS.inkSoft }}>
                      {activeTheme.label} · {found}/{total} found · {formatWordSearchTime(elapsed)}
                    </p>
                    <div className="mt-2 grid w-full grid-cols-2 gap-2">
                      <button
                        ref={resumeBtnRef}
                        type="button"
                        data-testid="ws-resume-btn"
                        onClick={resumeFromPause}
                        className="ws-primary-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-extrabold"
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        data-testid="ws-pause-new-btn"
                        onClick={() => {
                          if (isOverlayShielded()) return
                          initFreshPuzzle(difficulty, themeId, mode)
                        }}
                        className="ws-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        New Puzzle
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* UX #8 Confirmation Modal for destructive mid-game switch */}
              {pendingConfirm !== null && !solved && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Confirm new puzzle"
                  data-testid="ws-confirm-overlay"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div
                    data-overlay-panel=""
                    className="flex flex-col items-center rounded-2xl text-center"
                    style={{
                      backgroundColor: WS_COLORS.overlayCardBg,
                      border: `3px solid ${WS_COLORS.overlayCardBorder}`,
                      boxShadow: `0 5px 0 ${WS_COLORS.overlayCardShadow}`,
                      color: WS_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-lg font-extrabold tracking-tight">Leave current puzzle?</p>
                    <p className="text-xs font-medium leading-snug" style={{ color: WS_COLORS.inkSoft }}>
                      {confirmMessage}
                    </p>
                    <div className="mt-2 grid w-full grid-cols-2 gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="ws-confirm-cancel"
                        onClick={cancelConfirm}
                        className="ws-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        Keep Going
                      </button>
                      <button
                        type="button"
                        data-testid="ws-confirm-accept"
                        onClick={acceptConfirm}
                        className="ws-accent-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        Start New
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Victory Overlay (Cozy Garden Paper modal, Confetti behind panel, View Board, Share, Next Theme) */}
              <GameOverlay
                show={solved && !viewingBoard}
                variant="win"
                tone="cozy"
                compact
                keepSeat
                quietNext
                minimal
                title="Solved!"
                testId="wordsearch-win"
              >
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span className="text-xs font-extrabold" style={{ color: WS_COLORS.inkDeep }}>
                    {mode === 'daily' ? `Daily · ${activeTheme.label}` : activeTheme.label}
                  </span>
                  {isNewBest && (
                    <span
                      data-testid="ws-new-best-badge"
                      className="rounded-full border px-2 py-0.5 text-[11px] font-extrabold"
                      style={{
                        backgroundColor: WS_COLORS.badgeGoldBg,
                        borderColor: WS_COLORS.badgeGoldBorder,
                        color: WS_COLORS.badgeGoldInk,
                      }}
                    >
                      New Best!
                    </span>
                  )}
                </div>

                <p className="text-xs font-bold tabular-nums" style={{ color: WS_COLORS.inkSoft }}>
                  {diffCfg.label} ({diffCfg.shortLabel}) · {formatWordSearchTime(elapsed)} ·{' '}
                  {hintsUsed === 0 ? 'No hints' : `${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}`}
                </p>

                <div className="mt-0.5 flex w-full flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      ref={winPrimaryBtnRef}
                      type="button"
                      data-testid="ws-next-theme-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        setThemeId(nextThemeId)
                        setMode('theme')
                        initFreshPuzzle(difficulty, nextThemeId, 'theme')
                      }}
                      className="ws-primary-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold"
                    >
                      Next: {nextTheme.shortLabel}
                    </button>
                    <button
                      type="button"
                      data-testid="ws-win-new-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        initFreshPuzzle(difficulty, themeId, mode)
                      }}
                      className="ws-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-xs font-bold"
                    >
                      {mode === 'daily' ? 'Replay Daily' : 'New Puzzle'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="ws-view-board-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        setViewingBoard(true)
                      }}
                      className="ws-btn btn-press inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-bold"
                    >
                      <EyeSvg />
                      <span>View Board</span>
                    </button>
                    <button
                      type="button"
                      data-testid="ws-share-btn"
                      onClick={() => {
                        if (isOverlayShielded()) return
                        void handleShare()
                      }}
                      className="ws-btn btn-press inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-bold"
                    >
                      {copiedShare ? <CheckSvg size={14} /> : <ShareSvg />}
                      <span>{copiedShare ? 'Copied!' : 'Share'}</span>
                    </button>
                  </div>
                </div>
              </GameOverlay>
            </div>
          </div>

          {/* Right column on desktop / Bottom dock on mobile */}
          <div
            className="flex flex-col gap-2"
            onMouseDown={preventPointerFocus}
            onClick={blurAfterPointerClick}
          >
            {/* Desktop Theme & Daily Header Card (hidden on mobile < 1024px) */}
            <div
              className="hidden flex-col gap-2 rounded-2xl border p-3 lg:flex"
              style={{
                backgroundColor: WS_COLORS.panelBg,
                borderColor: WS_COLORS.panelBorder,
                color: WS_COLORS.inkDeep,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold">{activeTheme.label}</p>
                  <p className="truncate text-[11px] font-medium" style={{ color: WS_COLORS.inkSoft }}>
                    {mode === 'daily' && dailyDateKey ? `Daily Puzzle · ${dailyDateKey}` : activeTheme.tagline}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="ws-daily-desktop"
                  aria-pressed={mode === 'daily'}
                  onClick={() => requestGuardedAction({ kind: 'mode', mode: mode === 'daily' ? 'theme' : 'daily' })}
                  className="ws-btn btn-press inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-bold"
                >
                  <CalendarSvg />
                  <span>Daily</span>
                </button>
              </div>
              <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous theme"
                  data-testid="ws-theme-prev"
                  onClick={() => requestGuardedAction({ kind: 'theme', themeId: getPrevThemeId(activeTheme.id) })}
                  className="ws-btn btn-press inline-flex h-11 w-11 items-center justify-center rounded-xl"
                >
                  <ChevronSvg dir="left" />
                </button>
                <div
                  className="flex h-11 items-center justify-center rounded-xl border px-2 text-xs font-extrabold"
                  style={{
                    backgroundColor: WS_COLORS.pillBg,
                    borderColor: WS_COLORS.pillBorder,
                    color: WS_COLORS.inkDeep,
                  }}
                >
                  {activeTheme.shortLabel} Pack
                </div>
                <button
                  type="button"
                  aria-label="Next theme"
                  data-testid="ws-theme-next"
                  onClick={() => requestGuardedAction({ kind: 'theme', themeId: nextThemeId })}
                  className="ws-btn btn-press inline-flex h-11 w-11 items-center justify-center rounded-xl"
                >
                  <ChevronSvg dir="right" />
                </button>
              </div>
            </div>

            {/* Single Shared Word List (compact wrap on mobile, 2-col card on desktop) */}
            <div
              className="ws-board-size mx-auto rounded-2xl border px-2.5 py-2 lg:w-full lg:max-w-none lg:p-3"
              style={{
                backgroundColor: WS_COLORS.panelBg,
                borderColor: WS_COLORS.panelBorder,
              }}
            >
              <div className="mb-1.5 hidden items-center justify-between lg:flex">
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: WS_COLORS.inkSoft }}>
                  Word List
                </span>
                <span className="text-xs font-extrabold tabular-nums" style={{ color: WS_COLORS.inkDeep }}>
                  {found} / {total}
                </span>
              </div>
              <ul
                className="flex flex-wrap justify-center gap-1.5 lg:grid lg:grid-cols-2 lg:gap-1.5"
                data-testid="wordsearch-wordlist"
                aria-label="Words to find"
              >
                {state.words.map((w) => {
                  const isHinted = !w.found && activeHint?.word === w.word
                  return (
                    <li
                      key={w.word}
                      data-testid="wordsearch-word"
                      data-found={w.found ? 'true' : 'false'}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-xs font-extrabold uppercase tracking-wide transition-colors"
                      style={{
                        backgroundColor: w.found
                          ? WS_COLORS.wordFoundBg
                          : isHinted
                            ? WS_COLORS.wordHintBg
                            : WS_COLORS.wordUnfoundBg,
                        borderColor: w.found
                          ? WS_COLORS.wordFoundBorder
                          : isHinted
                            ? WS_COLORS.wordHintBorder
                            : WS_COLORS.wordUnfoundBorder,
                        color: w.found ? WS_COLORS.wordFoundInk : WS_COLORS.wordUnfoundInk,
                      }}
                    >
                      {w.found && <CheckSvg size={12} />}
                      <span className={w.found ? 'line-through decoration-2' : undefined}>{w.word}</span>
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* Mobile 1-Row Ergonomic Action Dock (all buttons >= 44px height & >= 68px width) */}
            <div className="ws-board-size mx-auto grid grid-cols-[72px_minmax(0,1fr)_70px_68px] gap-1.5 lg:hidden">
              <button
                type="button"
                data-testid="ws-hint-mobile"
                onClick={triggerHint}
                disabled={solved || paused}
                className="ws-btn btn-press inline-flex h-11 min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
              >
                <HintSvg />
                <span>Hint</span>
              </button>
              <button
                type="button"
                data-testid="ws-theme-mobile"
                onClick={() => requestGuardedAction({ kind: 'theme', themeId: nextThemeId })}
                className="ws-btn btn-press inline-flex h-11 min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold"
              >
                <LeafSvg />
                <span className="truncate">{activeTheme.shortLabel}</span>
              </button>
              <button
                type="button"
                data-testid="ws-daily-mobile"
                aria-pressed={mode === 'daily'}
                onClick={() => requestGuardedAction({ kind: 'mode', mode: mode === 'daily' ? 'theme' : 'daily' })}
                className="ws-btn btn-press inline-flex h-11 min-h-11 items-center justify-center gap-1 rounded-xl px-1.5 text-xs font-bold"
              >
                <CalendarSvg />
                <span>Daily</span>
              </button>
              <button
                type="button"
                data-testid="ws-size-mobile"
                onClick={() => requestGuardedAction({ kind: 'difficulty', difficulty: getNextDifficulty(difficulty) })}
                className="ws-btn btn-press inline-flex h-11 min-h-11 items-center justify-center rounded-xl px-1.5 text-xs font-extrabold tabular-nums"
              >
                {diffCfg.shortLabel}
              </button>
            </div>

            {/* Desktop Difficulty Selector + Hint + Controls Reference (hidden on mobile < 1024px) */}
            <div className="hidden flex-col gap-2 lg:flex">
              <div
                className="rounded-2xl border p-2.5"
                style={{
                  backgroundColor: WS_COLORS.panelBg,
                  borderColor: WS_COLORS.panelBorder,
                }}
              >
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: WS_COLORS.inkSoft }}>
                  Grid Size
                </p>
                <div className="grid grid-cols-3 gap-1" role="group" aria-label="Grid size">
                  {GARDEN_DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={d === difficulty}
                      data-testid={`ws-diff-${d}`}
                      onClick={() => requestGuardedAction({ kind: 'difficulty', difficulty: d })}
                      className="ws-btn btn-press flex min-h-11 flex-col items-center justify-center rounded-xl px-1 py-1 text-[11px] font-bold leading-tight"
                    >
                      <span>{DIFFICULTY_CONFIGS[d].label}</span>
                      <span className="text-[10px] font-semibold opacity-90">{DIFFICULTY_CONFIGS[d].shortLabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="ws-hint-desktop"
                onClick={triggerHint}
                disabled={solved || paused}
                className="ws-btn btn-press inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
              >
                <HintSvg />
                <span>Hint (H){hintsUsed > 0 ? ` · ${hintsUsed} used` : ''}</span>
              </button>

              <div
                className="rounded-2xl border px-3 py-2 text-[11px] leading-relaxed"
                style={{
                  backgroundColor: WS_COLORS.pillBg,
                  borderColor: WS_COLORS.panelBorder,
                  color: WS_COLORS.inkSoft,
                }}
              >
                <p className="font-bold" style={{ color: WS_COLORS.inkDeep }}>
                  Controls
                </p>
                <p className="mt-0.5">Drag across letters in any of 8 directions</p>
                <p>Arrows / WASD + Space to select · Esc cancel</p>
                <p>H Hint · P Pause · R New Puzzle</p>
              </div>
            </div>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
