'use client'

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
  aiMove,
  canPlace,
  createGame,
  emptyBoard,
  fire,
  FLEET,
  fleetComplete,
  mulberry32,
  placeShip,
  randomFleet,
  shipsRemaining,
  SIZE,
  type Board,
  type Coord,
  type Difficulty,
  type GameState,
  type Orientation,
  type Ship,
  type ShipDef,
  type ShipId,
} from '@/lib/games/battleship/engine'
import {
  BATTLESHIP_COLORS,
  buildHullMap,
  COL_LABELS,
  computeBoardStats,
  computePlacementPreview,
  computeVictoryRating,
  coordKey,
  CPU_DELAY_MS,
  CPU_DELAY_REDUCED_MS,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  FLASH_DURATION_MS,
  formatCoord,
  getBattleRoster,
  getPlacementRoster,
  getShipDeckFeature,
  getShipsHudLabel,
  hullSegmentInset,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  removeShip,
  ROW_LABELS,
  stepCoord,
  type FleetShipStatus,
  type HullCellInfo,
  type HullPart,
  type ShipDeckFeature,
} from '@/lib/games/battleship/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameOverlay, GameShell } from '@/components/game-shell'

type Phase = 'place' | 'play'
type MobileBoardTab = 'enemy' | 'player'
type PendingConfirm = { kind: 'new' } | { kind: 'difficulty'; difficulty: Difficulty } | null

interface WinRecord {
  w: number // player wins
  l: number // computer wins
}
const EMPTY_RECORD: WinRecord = { w: 0, l: 0 }

const rows = Array.from({ length: SIZE }, (_, i) => i)
const cols = Array.from({ length: SIZE }, (_, i) => i)
const seed = (): number => (Math.random() * 0x100000000) >>> 0

// Component-scoped Nautical Paper Chart styles — zero globals.css edits, zero hardcoded hex/rgba.
const BS_STYLE = `
@keyframes bs-hit {
  0%   { transform: scale(0.45); opacity: 0.2; }
  65%  { transform: scale(1.16); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes bs-miss {
  0%   { transform: scale(0.35); opacity: 0.2; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes bs-flash-in {
  0%   { transform: translateY(-1px) scale(0.985); }
  100% { transform: translateY(0) scale(1); }
}
@keyframes bs-last-shot-pulse {
  0%, 100% { transform: scale(1); }
  50%      { transform: scale(0.93); }
}
[data-battleship-root] .bs-chart-card {
  background-color: ${BATTLESHIP_COLORS.chartFrameBg};
  background-image:
    linear-gradient(to right, ${BATTLESHIP_COLORS.chartTextureLine} 1px, transparent 1px),
    linear-gradient(to bottom, ${BATTLESHIP_COLORS.chartTextureLine} 1px, transparent 1px);
  background-size: 28px 28px;
  border: 2.5px solid ${BATTLESHIP_COLORS.chartFrameBorder};
  box-shadow: 0 4px 0 ${BATTLESHIP_COLORS.chartShadow};
}
main[data-world="garden"]:has([data-battleship-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-battleship-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-battleship-root]) > h1.garden-page-title {
    margin-bottom: 0.1875rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-battleship-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.1875rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-battleship-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-battleship-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-battleship-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-battleship-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-battleship-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-battleship-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-battleship-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-battleship-root] [data-testid="game-shell-header"] button {
  border-color: ${BATTLESHIP_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${BATTLESHIP_COLORS.pillBg};
  color: ${BATTLESHIP_COLORS.inkDeep};
}
[data-battleship-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 6px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-battleship-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${BATTLESHIP_COLORS.inkSoft};
}
[data-battleship-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 44px; }
[data-battleship-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 50px; }
[data-battleship-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 54px; }
[data-battleship-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 56px;
  height: 2.75rem;
  padding-inline: 8px;
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
}
@media (min-width: 640px) {
  [data-battleship-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-battleship-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-battleship-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-battleship-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-battleship-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-battleship-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 68px; }
  [data-battleship-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 74px; }
  [data-battleship-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 72px; }
  [data-battleship-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 84px;
    padding-inline: 12px;
    font-size: 0.8125rem;
  }
}
[data-battleship-root] .bs-focus:focus-visible,
[data-battleship-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${BATTLESHIP_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 6;
}
[data-battleship-root] .bs-sea-cell:focus:not(:focus-visible) {
  outline: none;
}
[data-battleship-root] .bs-sea-cell:focus-visible {
  outline: 3px solid ${BATTLESHIP_COLORS.seaFocusRing};
  outline-offset: -3px;
  box-shadow: inset 0 0 0 5px ${BATTLESHIP_COLORS.seaFocusOuter}, 0 0 0 2px ${BATTLESHIP_COLORS.seaFocusOuter};
  z-index: 8;
}
[data-battleship-root] .bs-primary-btn {
  background-color: ${BATTLESHIP_COLORS.primaryBtnBg};
  color: ${BATTLESHIP_COLORS.primaryBtnInk};
  border: 2px solid ${BATTLESHIP_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${BATTLESHIP_COLORS.primaryBtnShadow};
}
[data-battleship-root] .bs-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-battleship-root] .bs-sage-btn {
  background-color: ${BATTLESHIP_COLORS.sageBtnBg};
  color: ${BATTLESHIP_COLORS.sageBtnInk};
  border: 2px solid ${BATTLESHIP_COLORS.sageBtnShadow};
  box-shadow: 0 3px 0 ${BATTLESHIP_COLORS.sageBtnShadow};
}
[data-battleship-root] .bs-sage-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-battleship-root] .bs-secondary-btn {
  background-color: ${BATTLESHIP_COLORS.btnBg};
  color: ${BATTLESHIP_COLORS.btnInk};
  border: 2px solid ${BATTLESHIP_COLORS.btnBorder};
}
[data-battleship-root] .bs-tool-btn:disabled,
[data-battleship-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${BATTLESHIP_COLORS.btnDisabledBg};
  border-color: ${BATTLESHIP_COLORS.btnDisabledBorder};
  border-width: 2px;
  border-style: solid;
  color: ${BATTLESHIP_COLORS.btnDisabledInk};
  box-shadow: none;
  cursor: not-allowed;
}
[data-battleship-root] .bs-sea-cell-aim:hover {
  background-color: ${BATTLESHIP_COLORS.seaHoverBg} !important;
}
[data-battleship-root] [data-overlay-shield="true"],
[data-battleship-root] [data-overlay-shield="true"] * {
  pointer-events: none !important;
}
[data-battleship-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${BATTLESHIP_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-battleship-root] [data-overlay-panel] {
  width: 100%;
  max-width: 340px;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.375rem;
  padding: 0.625rem 0.75rem;
}
[data-battleship-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-battleship-root] [data-testid="overlay-goal-hint"] {
  color: ${BATTLESHIP_COLORS.overlayGoalInk};
}
[data-battleship-root] > div > p {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${BATTLESHIP_COLORS.inkSoft};
}
@media (max-width: 1023px) {
  [data-battleship-root] > div > p {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-battleship-root] *,
  [data-battleship-root] *::before,
  [data-battleship-root] *::after {
    animation: none !important;
    transition: none !important;
  }
}
`

// ── Flat inline SVG icons (currentColor / palette tokens, zero OS emojis) ────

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

function RotateIcon({ orient }: { orient: Orientation }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 4v4.5h-4.5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {orient === 'H' ? (
        <path d="M9 12h6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <path d="M12 9v6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      )}
    </svg>
  )
}

function CompassShuffleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M15.6 8.4l-2.2 5-5 2.2 2.2-5 5-2.2Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ClearIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M8 7l.8 12.2a1 1 0 0 0 1 .8h4.4a1 1 0 0 0 1-.8L16 7"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function AnchorHelmIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="5.5" r="2.2" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M12 8v12M8.5 11.5h7M5 14.5a7 7 0 0 0 14 0"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CrosshairIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function ShieldFleetIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M4 15.5l2.2 3.5h11.6l2.2-3.5-8-2.5-8 2.5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M7.5 13V8.5h9V13M10 8.5V6h4v2.5" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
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

function CompassRoseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 3.5L14.2 10L20.5 12L14.2 14L12 20.5L9.8 14L3.5 12L9.8 10Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    </svg>
  )
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        d="M12 2.6l2.85 5.77 6.37.93-4.61 4.49 1.09 6.34L12 17.13l-5.7 3 1.09-6.34-4.61-4.49 6.37-.93L12 2.6Z"
        fill={filled ? BATTLESHIP_COLORS.starFilled : 'none'}
        stroke={filled ? BATTLESHIP_COLORS.starFilled : BATTLESHIP_COLORS.starEmptyStroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function GameBattleship({ storageKey }: { storageKey: string }) {
  // SSR-safe: nothing until the client mounts (seeds come from an effect).
  const [phase, setPhase] = useState<Phase | null>(null)
  const [playerShips, setPlayerShips] = useState<Ship[]>([])
  const [selectedShipId, setSelectedShipId] = useState<ShipId | null>(null)
  const [orient, setOrient] = useState<Orientation>('H')
  const [hover, setHover] = useState<[number, number] | null>(null)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [mobileTab, setMobileTab] = useState<MobileBoardTab>('enemy')
  const [fleetAlertCoord, setFleetAlertCoord] = useState<string | null>(null)

  const [game, setGame] = useState<GameState | null>(null)
  const [lastPlayerShot, setLastPlayerShot] = useState<Coord | null>(null)
  const [lastCpuShot, setLastCpuShot] = useState<Coord | null>(null)
  const [record, setRecord] = useState<WinRecord>(EMPTY_RECORD)
  const [thinking, setThinking] = useState(false)
  const [flash, setFlash] = useState<{ text: string; good: boolean } | null>(null)
  const [shakeKey, setShakeKey] = useState(0)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [tabHidden, setTabHidden] = useState(false)
  const [overlayShielded, setOverlayShielded] = useState(false)
  const [enemyFocus, setEnemyFocus] = useState<Coord>([0, 0])
  const [placeFocus, setPlaceFocus] = useState<Coord>([0, 0])
  const [keyboardPlaceActive, setKeyboardPlaceActive] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && phase !== null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const enemyGridRef = useRef<HTMLDivElement | null>(null)
  const placeGridRef = useRef<HTMLDivElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmYesBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)

  const gameRef = useRef<GameState | null>(null)
  const recordRef = useRef<WinRecord>(EMPTY_RECORD)
  const difficultyRef = useRef<Difficulty>('normal')
  const resolvedRef = useRef(false)
  const flashTimer = useRef<number | null>(null)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const endedAtRef = useRef<number>(-Infinity)
  const activePointerRef = useRef<{ id: number; cellKey: string } | null>(null)
  const lastPointerActionAtRef = useRef<number>(-Infinity)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const showOverlayRef = useRef(false)
  const phaseRef = useRef<Phase | null>(null)

  pendingConfirmRef.current = pendingConfirm
  phaseRef.current = phase

  const commitGame = useCallback((g: GameState) => {
    gameRef.current = g
    setGame(g)
  }, [])

  const clearOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    setOverlayShielded(false)
  }, [])

  // ── persistence ────────────────────────────────────────────────────────────
  const persist = useCallback(
    (next: WinRecord) => {
      recordRef.current = next
      setRecord(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // ignore (private mode / quota)
      }
    },
    [storageKey],
  )

  const showFlash = useCallback((text: string, good: boolean) => {
    setFlash({ text, good })
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(null), FLASH_DURATION_MS)
  }, [])

  // Resolve a finished game exactly once: sound, W/L record, personal stats.
  const resolve = useCallback(
    (g: GameState) => {
      if (resolvedRef.current || !g.winner) return
      resolvedRef.current = true
      const won = g.winner === 'player'
      play(won ? 'win' : 'lose')
      const next: WinRecord = { w: recordRef.current.w + (won ? 1 : 0), l: recordRef.current.l + (won ? 0 : 1) }
      persist(next)
      // 개인 기록(스탯 패널): 완료 1판/승수 누적. slug = storageKey에서 best: 제거 → 'battleship'.
      recordResult(storageKey.replace(/^best:/, ''), { won })
    },
    [persist, play, storageKey],
  )

  // Activate 400ms overlay pointer-events shield and clear any pending confirm whenever a winner is decided.
  useEffect(() => {
    if (!game?.winner) {
      clearOverlayShield()
      return
    }
    setPendingConfirm(null)
    confirmTriggerRef.current = null
    endedAtRef.current = Date.now()
    setOverlayShielded(true)
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
    }
    overlayShieldTimerRef.current = window.setTimeout(() => {
      overlayShieldTimerRef.current = null
      setOverlayShielded(false)
    }, OVERLAY_SHIELD_MS)
    return () => clearOverlayShield()
  }, [game?.winner, clearOverlayShield])

  // Cleanup overlay shield timer on unmount.
  useEffect(() => () => clearOverlayShield(), [clearOverlayShield])

  // Track document visibility so CPU turn timer pauses in hidden tabs and resumes cleanly on return.
  useEffect(() => {
    const syncVisibility = () => setTabHidden(document.hidden)
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    return () => document.removeEventListener('visibilitychange', syncVisibility)
  }, [])

  // Focus "Keep fighting" when confirm modal opens.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
  }, [pendingConfirm])

  // ── one shot (player or CPU), driven by whose turn it currently is ───────────
  const doFire = useCallback(
    (cell: [number, number]) => {
      const cur = gameRef.current
      if (!cur) return
      const next = fire(cur, cell)
      if (next === cur) return // illegal / no-op
      const ls = next.lastShot
      if (ls) {
        if (ls.by === 'player') setLastPlayerShot(ls.cell)
        else setLastCpuShot(ls.cell)
        const label = formatCoord(ls.cell[0], ls.cell[1])
        if (ls.result === 'sunk') {
          play('match')
          const def = FLEET.find((f) => f.id === ls.sunk)
          const name = def?.name ?? 'ship'
          showFlash(
            ls.by === 'player' ? `Sank enemy ${name} at ${label}!` : `Enemy sank your ${name} at ${label}!`,
            ls.by === 'player',
          )
          if (ls.by === 'cpu') {
            setShakeKey((k) => k + 1)
            setFleetAlertCoord(`Sunk ${label}`)
          }
        } else if (ls.result === 'hit') {
          play('eat')
          if (ls.by === 'cpu') {
            setShakeKey((k) => k + 1)
            setFleetAlertCoord(`Hit ${label}`)
            showFlash(`Enemy hit your fleet at ${label}!`, false)
          } else {
            showFlash(`Direct hit at ${label}!`, true)
          }
        } else {
          play('flip')
          if (ls.by === 'cpu') {
            setFleetAlertCoord(null)
          }
        }
      }
      commitGame(next)
      if (next.winner) {
        setPendingConfirm(null)
        confirmTriggerRef.current = null
        resolve(next)
      }
    },
    [commitGame, play, resolve, showFlash],
  )

  // Player fires at an Enemy Waters cell.
  const onFire = useCallback(
    (r: number, c: number) => {
      const cur = gameRef.current
      if (!cur || cur.winner || cur.turn !== 'player' || thinking || pendingConfirmRef.current) return
      if (cur.cpuBoard.shots[r][c] !== 'none') {
        play('flag')
        return
      }
      doFire([r, c])
    },
    [doFire, play, thinking],
  )

  // ── CPU turn: scheduled in an effect, paused during confirm modal or hidden tab ──
  useEffect(() => {
    if (!game || game.winner || game.turn !== 'cpu' || pendingConfirm || tabHidden) {
      setThinking(false)
      return
    }
    setThinking(true)
    const delay = reducedRef.current ? CPU_DELAY_REDUCED_MS : CPU_DELAY_MS
    const t = window.setTimeout(() => {
      const cur = gameRef.current
      if (!cur || cur.winner || cur.turn !== 'cpu' || pendingConfirmRef.current || document.hidden) return
      const move = aiMove(cur, difficultyRef.current, mulberry32(seed()))
      if (move) doFire(move)
      setThinking(false)
    }, delay)
    return () => window.clearTimeout(t)
  }, [game, doFire, reducedRef, pendingConfirm, tabHidden])

  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  // ── setup: placement helpers ─────────────────────────────────────────────────
  const activeDef: ShipDef | undefined = useMemo(() => {
    if (selectedShipId) {
      const chosen = FLEET.find((d) => d.id === selectedShipId)
      if (chosen && !playerShips.some((s) => s.id === chosen.id)) return chosen
    }
    return FLEET.find((d) => !playerShips.some((s) => s.id === d.id))
  }, [playerShips, selectedShipId])

  const complete = fleetComplete(playerShips)

  const autoPlace = useCallback(() => {
    setPlayerShips(randomFleet(mulberry32(seed())))
    setSelectedShipId(null)
    setHover(null)
    play('flag')
  }, [play])

  const clearShips = useCallback(() => {
    setPlayerShips([])
    setSelectedShipId(FLEET[0].id)
    setHover(null)
    play('flip')
  }, [play])

  const rotate = useCallback(() => {
    setOrient((o) => (o === 'H' ? 'V' : 'H'))
    play('flip')
  }, [play])

  const selectDockShip = useCallback(
    (id: ShipId) => {
      const existing = playerShips.find((s) => s.id === id)
      if (existing) {
        setOrient(existing.dir)
        setPlayerShips((prev) => removeShip(prev, id))
      }
      setSelectedShipId(id)
      setHover(null)
      play('flip')
    },
    [playerShips, play],
  )

  const tryPlaceAt = useCallback(
    (r: number, c: number) => {
      if (!activeDef) {
        // Clicking an already placed ship on the board picks it up for individual relocation.
        const hull = buildHullMap(playerShips)
        const hit = hull.get(coordKey(r, c))
        if (hit) {
          setOrient(hit.ship.dir)
          setPlayerShips((prev) => removeShip(prev, hit.ship.id))
          setSelectedShipId(hit.ship.id)
          setHover(null)
          play('flip')
        }
        return
      }
      if (canPlace(playerShips, r, c, orient, activeDef.length, activeDef.id)) {
        const placed = placeShip(playerShips, activeDef, r, c, orient)
        if (placed) {
          setPlayerShips(placed)
          setSelectedShipId(null)
          setHover(null)
          play('flag')
        }
      } else {
        play('error')
      }
    },
    [activeDef, orient, play, playerShips],
  )

  // ── start / restart / confirm guard ──────────────────────────────────────────
  const startBattle = useCallback(
    (ships: Ship[]) => {
      clearOverlayShield()
      resolvedRef.current = false
      setThinking(false)
      setFlash(null)
      setShakeKey(0)
      setViewingBoard(false)
      setPendingConfirm(null)
      setMobileTab('enemy')
      setFleetAlertCoord(null)
      setLastPlayerShot(null)
      setLastCpuShot(null)
      setEnemyFocus([0, 0])
      const g = createGame({ ships, shots: emptyBoard().shots }, mulberry32(seed()))
      commitGame(g)
      setPhase('play')
      play('merge')
    },
    [clearOverlayShield, commitGame, play],
  )

  const newSetup = useCallback(() => {
    clearOverlayShield()
    resolvedRef.current = false
    setThinking(false)
    setFlash(null)
    setViewingBoard(false)
    setPendingConfirm(null)
    setFleetAlertCoord(null)
    setLastPlayerShot(null)
    setLastCpuShot(null)
    setSelectedShipId(null)
    setHover(null)
    gameRef.current = null
    setGame(null)
    setPlayerShips(randomFleet(mulberry32(seed())))
    setPhase('place')
  }, [clearOverlayShield])

  const cancelPending = useCallback(() => {
    const trigger = confirmTriggerRef.current
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => trigger.focus(), 0)
    }
  }, [])

  const requestNewFleet = useCallback(() => {
    if (phaseRef.current === 'play' && gameRef.current && !gameRef.current.winner) {
      const headerNewBtn = rootRef.current?.querySelector<HTMLElement>(
        '[data-testid="game-shell-header"] > div:last-child button:last-child',
      )
      confirmTriggerRef.current =
        document.activeElement instanceof HTMLElement && document.activeElement !== document.body
          ? document.activeElement
          : headerNewBtn ?? null
      setPendingConfirm({ kind: 'new' })
      return
    }
    newSetup()
  }, [newSetup])

  const requestDifficulty = useCallback(
    (nextDiff: Difficulty, trigger?: HTMLElement | null) => {
      if (nextDiff === difficultyRef.current) {
        setPendingConfirm(null)
        return
      }
      if (phaseRef.current === 'play' && gameRef.current && !gameRef.current.winner) {
        confirmTriggerRef.current =
          trigger ??
          (document.activeElement instanceof HTMLElement && document.activeElement !== document.body
            ? document.activeElement
            : null)
        setPendingConfirm({ kind: 'difficulty', difficulty: nextDiff })
        return
      }
      setDifficulty(nextDiff)
    },
    [],
  )

  const confirmPending = useCallback(() => {
    const p = pendingConfirmRef.current
    if (!p) return
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (p.kind === 'new') {
      newSetup()
    } else {
      setDifficulty(p.difficulty)
      difficultyRef.current = p.difficulty
      const ships = playerShips.length ? playerShips : randomFleet(mulberry32(seed()))
      startBattle(ships)
    }
  }, [newSetup, playerShips, startBattle])

  // Overlay "Rematch" → instant new battle reusing the current fleet.
  const rematch = useCallback(() => {
    const ships = playerShips.length ? playerShips : randomFleet(mulberry32(seed()))
    startBattle(ships)
  }, [playerShips, startBattle])

  // Init on client: auto-place a fleet so a first-timer can start in one tap.
  useEffect(() => {
    setPlayerShips(randomFleet(mulberry32(seed())))
    setPhase('place')
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WinRecord>
        const loaded: WinRecord = { w: Number(parsed.w) || 0, l: Number(parsed.l) || 0 }
        recordRef.current = loaded
        setRecord(loaded)
      }
    } catch {
      // ignore malformed storage
    }
    return () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current)
    }
  }, [storageKey])

  // Global keyboard shortcuts: Escape cancels confirm, R rotates during placement.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || isTypingTarget(e.target)) return
      if (e.key === 'Escape' && pendingConfirmRef.current) {
        e.preventDefault()
        cancelPending()
        return
      }
      if (pendingConfirmRef.current || showOverlayRef.current) return
      if ((e.key === 'r' || e.key === 'R') && phaseRef.current === 'place') {
        if (e.repeat) return
        e.preventDefault()
        rotate()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelPending, rotate])

  // ── pointer + compat-click guard helpers (500ms window, AT detail === 0 passes) ─
  const handleCellPointerDown = useCallback((e: ReactPointerEvent<HTMLButtonElement>, cellKey: string) => {
    if (e.button !== 0) return
    activePointerRef.current = { id: e.pointerId, cellKey }
  }, [])

  const handleCellPointerCancel = useCallback(() => {
    activePointerRef.current = null
  }, [])

  const handleCellPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, cellKey: string, action: () => void) => {
      const active = activePointerRef.current
      activePointerRef.current = null
      if (!active || active.id !== e.pointerId || active.cellKey !== cellKey) return
      lastPointerActionAtRef.current = Date.now()
      // Blur on pointer interaction so keyboard :focus-visible ring never lingers after a tap/click.
      e.currentTarget.blur()
      action()
    },
    [],
  )

  const handleCellClick = useCallback((e: ReactMouseEvent<HTMLButtonElement>, action: () => void) => {
    if (e.detail > 0) {
      e.currentTarget.blur()
      if (Date.now() - lastPointerActionAtRef.current < POINTER_COMPAT_CLICK_MS) {
        return
      }
    }
    action()
  }, [])

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const onOverlayRematch = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      rematch()
    },
    [blurOnPointer, rematch],
  )

  const onOverlayViewBoard = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      setViewingBoard(true)
    },
    [blurOnPointer],
  )

  const onOverlayNewFleet = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      newSetup()
    },
    [blurOnPointer, newSetup],
  )

  // Roving keyboard navigation for both 10x10 grids.
  const handleGridKeyDown = useCallback(
    (
      e: ReactKeyboardEvent<HTMLButtonElement>,
      kind: 'enemy' | 'place',
      r: number,
      c: number,
      activate: () => void,
    ) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.nativeEvent.isComposing ||
        pendingConfirmRef.current ||
        showOverlayRef.current
      ) {
        return
      }
      const next = stepCoord([r, c], e.key)
      if (next) {
        e.preventDefault()
        if (kind === 'enemy') {
          setEnemyFocus(next)
          const btn = enemyGridRef.current?.querySelector<HTMLButtonElement>(
            `button[data-cell="${coordKey(next[0], next[1])}"]`,
          )
          btn?.focus()
        } else {
          setPlaceFocus(next)
          setKeyboardPlaceActive(true)
          const btn = placeGridRef.current?.querySelector<HTMLButtonElement>(
            `button[data-cell="${coordKey(next[0], next[1])}"]`,
          )
          btn?.focus()
        }
        return
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.repeat) return
        e.preventDefault()
        activate()
      }
    },
    [],
  )

  // ── derived hull maps, previews & stats ──────────────────────────────────────
  const previewAnchor = hover ?? (keyboardPlaceActive ? placeFocus : null)
  const preview = useMemo(() => {
    if (phase !== 'place' || !activeDef) return null
    return computePlacementPreview(playerShips, previewAnchor, orient, activeDef)
  }, [phase, activeDef, playerShips, previewAnchor, orient])

  const playerHullMap = useMemo(
    () => buildHullMap(phase === 'play' && game ? game.playerBoard.ships : playerShips),
    [phase, game, playerShips],
  )
  const enemyHullMap = useMemo(
    () => (game ? buildHullMap(game.cpuBoard.ships) : new Map<string, HullCellInfo>()),
    [game],
  )

  const over = Boolean(game?.winner)
  const won = game?.winner === 'player'
  const showOverlay = over && !viewingBoard
  showOverlayRef.current = showOverlay

  // Blur board gridcell focus when end-game overlay opens so arrow keys cannot leak behind it.
  useEffect(() => {
    if (!showOverlay) return
    const active = document.activeElement
    if (
      active instanceof HTMLElement &&
      (enemyGridRef.current?.contains(active) || placeGridRef.current?.contains(active))
    ) {
      active.blur()
    }
  }, [showOverlay])

  const enemyStats = useMemo(() => (game ? computeBoardStats(game.cpuBoard) : null), [game])
  const enemyRemaining = game ? shipsRemaining(game.cpuBoard) : FLEET.length
  const playerRemaining = game ? shipsRemaining(game.playerBoard) : FLEET.length

  const placementRoster = useMemo(
    () => getPlacementRoster(playerShips, activeDef?.id ?? null),
    [playerShips, activeDef],
  )
  const enemyRoster = useMemo(() => (game ? getBattleRoster(game.cpuBoard) : []), [game])
  const playerBattleRoster = useMemo(() => (game ? getBattleRoster(game.playerBoard) : []), [game])

  const stats = [
    { label: 'Wins', value: record.w, testId: 'battleship-wins', float: 'above' as const },
    { label: 'Losses', value: record.l, testId: 'battleship-losses' },
    {
      label: getShipsHudLabel(phase),
      value: phase === 'play' ? `${enemyRemaining}/${FLEET.length}` : `${playerShips.length}/${FLEET.length}`,
      testId: 'battleship-ships',
    },
  ]

  const headerActions = (
    <button
      type="button"
      data-testid="battleship-mute-btn"
      onClick={(e) => {
        blurOnPointer(e)
        toggleMuted()
      }}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="btn-press bs-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
    >
      <SoundIcon muted={muted} />
    </button>
  )

  const difficultyBar = (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
      style={{
        backgroundColor: BATTLESHIP_COLORS.segmentTrackBg,
        borderColor: BATTLESHIP_COLORS.segmentBorder,
      }}
      role="group"
      aria-label="Difficulty"
      data-testid="battleship-difficulty-group"
    >
      {DIFFICULTIES.map((d) => {
        const cfg = DIFFICULTY_CONFIGS[d]
        const active = difficulty === d
        return (
          <button
            key={d}
            type="button"
            data-testid={`battleship-diff-${d}`}
            title={cfg.description}
            aria-label={`${cfg.label} — ${cfg.aiSummary}`}
            aria-pressed={active}
            onClick={(e) => {
              const target = e.currentTarget
              blurOnPointer(e)
              requestDifficulty(d, target)
            }}
            className="btn-press bs-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors"
            style={{
              backgroundColor: active
                ? BATTLESHIP_COLORS.segmentActiveBg
                : BATTLESHIP_COLORS.segmentInactiveBg,
              color: active
                ? BATTLESHIP_COLORS.segmentActiveInk
                : BATTLESHIP_COLORS.segmentInactiveInk,
              border: active
                ? `2px solid ${BATTLESHIP_COLORS.segmentActiveBg}`
                : `1.5px solid ${BATTLESHIP_COLORS.segmentBorder}`,
            }}
          >
            <span className="text-xs font-extrabold">{cfg.label}</span>
            <span className="text-[10px] font-bold leading-none">{cfg.shortSummary}</span>
          </button>
        )
      })}
    </div>
  )

  // ── loading state ────────────────────────────────────────────────────────────
  if (phase === null) {
    return (
      <div ref={rootRef} data-battleship-root className="w-full">
        <style>{BS_STYLE}</style>
        <GameShell
          compactHeader
          readableLabels
          maxWidthClassName="max-w-[832px]"
          stats={stats}
          headerActions={headerActions}
          onNewGame={() => {}}
          newGameLabel="Reset"
          newGameVariant="ghost"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
        >
          <div
            className="bs-chart-card mx-auto h-[539px] w-full rounded-2xl min-[390px]:h-[586px] sm:h-[644px] lg:h-[544px]"
            data-testid="battleship-loading"
          />
        </GameShell>
      </div>
    )
  }

  // ── status banner copy (fixed height slot -> 0px CLS) ────────────────────────
  const statusBanner: { text: string; bg: string; border: string; ink: string; urgent: boolean } = flash
    ? {
        text: flash.text,
        bg: flash.good ? BATTLESHIP_COLORS.flashGoodBg : BATTLESHIP_COLORS.flashBadBg,
        border: flash.good ? BATTLESHIP_COLORS.flashGoodBg : BATTLESHIP_COLORS.flashBadBg,
        ink: flash.good ? BATTLESHIP_COLORS.flashGoodInk : BATTLESHIP_COLORS.flashBadInk,
        urgent: true,
      }
    : over
      ? {
          text: viewingBoard
            ? won
              ? 'Victory! Reviewing final chart'
              : 'Fleet destroyed · Enemy ships revealed'
            : won
              ? 'Victory! Enemy fleet sunk'
              : 'Fleet destroyed',
          bg: won ? BATTLESHIP_COLORS.turnPlayerBg : BATTLESHIP_COLORS.turnCpuBg,
          border: won ? BATTLESHIP_COLORS.turnPlayerBorder : BATTLESHIP_COLORS.turnCpuBorder,
          ink: won ? BATTLESHIP_COLORS.turnPlayerInk : BATTLESHIP_COLORS.turnCpuInk,
          urgent: false,
        }
      : phase === 'place'
        ? activeDef
          ? {
              text: `Placing ${activeDef.name} (${activeDef.length}) · ${orient === 'H' ? 'Horizontal' : 'Vertical'}`,
              bg: BATTLESHIP_COLORS.turnNeutralBg,
              border: BATTLESHIP_COLORS.turnNeutralBorder,
              ink: BATTLESHIP_COLORS.turnNeutralInk,
              urgent: false,
            }
          : {
              text: 'Fleet ready (5/5) · Tap a ship to move or press Start',
              bg: BATTLESHIP_COLORS.turnPlayerBg,
              border: BATTLESHIP_COLORS.turnPlayerBorder,
              ink: BATTLESHIP_COLORS.turnPlayerInk,
              urgent: false,
            }
        : thinking || game?.turn === 'cpu'
          ? {
              text: 'Enemy Firing...',
              bg: BATTLESHIP_COLORS.turnCpuBg,
              border: BATTLESHIP_COLORS.turnCpuBorder,
              ink: BATTLESHIP_COLORS.turnCpuInk,
              urgent: false,
            }
          : {
              text: 'Your Turn — Tap a square in Enemy Waters to fire',
              bg: BATTLESHIP_COLORS.turnPlayerBg,
              border: BATTLESHIP_COLORS.turnPlayerBorder,
              ink: BATTLESHIP_COLORS.turnPlayerInk,
              urgent: false,
            }

  const desktopHint =
    phase === 'place'
      ? 'Arrow keys move across the chart · Enter/Space places or picks up a ship · R rotates'
      : 'Arrow keys aim across Enemy Waters · Enter or Space fires · Focus stays locked during enemy turn'

  const confirmTitle =
    pendingConfirm?.kind === 'new'
      ? 'Abandon battle & place a new fleet?'
      : pendingConfirm?.kind === 'difficulty'
        ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label} (${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].aiSummary})?`
        : ''
  const confirmYesLabel =
    pendingConfirm?.kind === 'new'
      ? 'New fleet'
      : pendingConfirm?.kind === 'difficulty'
        ? `Play ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}`
        : 'Confirm'

  const modalBlocksBoard = Boolean(pendingConfirm) || showOverlay

  return (
    <div ref={rootRef} data-battleship-root data-phase={phase} data-difficulty={difficulty} className="w-full">
      <style>{BS_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[832px]"
        stats={stats}
        headerActions={headerActions}
        onNewGame={requestNewFleet}
        newGameLabel={phase === 'place' ? 'Reset' : 'New Fleet'}
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={desktopHint}
      >
        <div data-testid="battleship-board" className="anim-board-in flex flex-col gap-1.5 select-none sm:gap-2">
          {/* Row 2: Difficulty (44px) + Fixed-height Status/Turn Bar (0px CLS) */}
          <div className="grid grid-cols-1 gap-1.5 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:items-center lg:gap-3">
            {difficultyBar}

            <div
              aria-live={statusBanner.urgent ? 'assertive' : 'polite'}
              data-testid="battleship-status-bar"
              className="flex h-8 items-center justify-center overflow-hidden rounded-xl border-2 px-2.5 text-center text-xs font-extrabold sm:text-[13px] lg:h-[52px]"
              style={{
                backgroundColor: statusBanner.bg,
                borderColor: statusBanner.border,
                color: statusBanner.ink,
              }}
            >
              <span
                key={statusBanner.text}
                className="truncate"
                style={reduced ? undefined : { animation: 'bs-flash-in 180ms ease-out both' }}
              >
                {statusBanner.text}
              </span>
            </div>
          </div>

          {/* ── PLACEMENT PHASE ─────────────────────────────────────────────── */}
          {phase === 'place' && (
            <div className="grid grid-cols-1 gap-1.5 lg:grid-cols-[minmax(0,364px)_minmax(0,1fr)] lg:items-start lg:gap-3">
              {/* Compact 5-ship Fleet Dock (mobile: 1-row 44px chips; desktop: right-column detailed dock) */}
              <div
                data-testid="battleship-ship-dock"
                className="order-1 lg:order-2 lg:flex lg:flex-col lg:gap-3"
              >
                <div
                  className="rounded-2xl border-2 p-1 lg:p-3"
                  style={{
                    backgroundColor: BATTLESHIP_COLORS.panelBg,
                    borderColor: BATTLESHIP_COLORS.panelBorder,
                  }}
                >
                  <div className="mb-1 hidden items-center justify-between lg:flex">
                    <h2
                      className="text-sm font-extrabold uppercase tracking-wide"
                      style={{ color: BATTLESHIP_COLORS.inkDeep }}
                    >
                      Fleet Dock
                    </h2>
                    <span className="text-xs font-bold" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
                      {playerShips.length}/{FLEET.length} placed
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Fleet dock — select a ship to place or relocate"
                    className="grid grid-cols-6 gap-1 lg:grid-cols-1 lg:gap-1.5"
                  >
                    {placementRoster.map((ship, idx) => {
                      const isActive = ship.active
                      return (
                        <button
                          key={ship.id}
                          type="button"
                          data-testid={`dock-ship-${ship.id}`}
                          aria-pressed={isActive}
                          aria-label={`${ship.name}, length ${ship.length}, ${
                            isActive ? 'selected for placement' : ship.placed ? 'placed, activate to relocate' : 'unplaced'
                          }`}
                          onClick={(e) => {
                            blurOnPointer(e)
                            selectDockShip(ship.id)
                          }}
                          className={`btn-press bs-focus flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border-2 px-1.5 py-1 text-center transition-colors lg:flex-row lg:justify-between lg:px-3 ${
                            idx < 3 ? 'col-span-2 lg:col-span-1' : 'col-span-3 lg:col-span-1'
                          }`}
                          style={{
                            backgroundColor: isActive
                              ? BATTLESHIP_COLORS.rosterActiveBg
                              : BATTLESHIP_COLORS.rosterCardBg,
                            borderColor: isActive
                              ? BATTLESHIP_COLORS.rosterActiveBorder
                              : BATTLESHIP_COLORS.rosterCardBorder,
                            color: BATTLESHIP_COLORS.inkDeep,
                          }}
                        >
                          <span className="whitespace-nowrap text-[11px] font-extrabold leading-none lg:text-xs">
                            {ship.name}
                          </span>
                          <div className="flex items-center gap-1">
                            <ShipSilhouettePips
                              length={ship.length}
                              filled={ship.placed}
                              sunk={false}
                              active={isActive}
                            />
                            <span
                              className="hidden text-[11px] font-bold tabular-nums lg:inline"
                              style={{ color: BATTLESHIP_COLORS.inkSoft }}
                            >
                              {ship.length}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Mobile 1-line AI Difficulty Hint (zero fold clipping) */}
                <p
                  data-testid="battleship-ai-hint-mobile"
                  className="mt-1 truncate rounded-lg border px-2 py-0.5 text-center text-[11px] font-semibold leading-tight lg:hidden"
                  style={{
                    backgroundColor: BATTLESHIP_COLORS.panelBg,
                    borderColor: BATTLESHIP_COLORS.panelBorder,
                    color: BATTLESHIP_COLORS.inkSoft,
                  }}
                >
                  {DIFFICULTY_CONFIGS[difficulty].mobileHint}
                </p>

                {/* Desktop Placement Actions (44px buttons) */}
                <div className="hidden flex-col gap-2 lg:flex">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      data-testid="battleship-rotate-desktop"
                      onClick={(e) => {
                        blurOnPointer(e)
                        rotate()
                      }}
                      className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-colors"
                    >
                      <RotateIcon orient={orient} />
                      <span>Rotate ({orient})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="battleship-auto-desktop"
                      onClick={(e) => {
                        blurOnPointer(e)
                        autoPlace()
                      }}
                      className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-colors"
                    >
                      <CompassShuffleIcon />
                      <span>Auto</span>
                    </button>
                    <button
                      type="button"
                      data-testid="battleship-clear-desktop"
                      disabled={playerShips.length === 0}
                      onClick={(e) => {
                        blurOnPointer(e)
                        clearShips()
                      }}
                      className="btn-press bs-focus bs-secondary-btn bs-tool-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-colors"
                    >
                      <ClearIcon />
                      <span>Clear</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="battleship-start-desktop"
                    disabled={!complete}
                    onClick={(e) => {
                      blurOnPointer(e)
                      startBattle(playerShips)
                    }}
                    className="btn-press bs-focus bs-primary-btn bs-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold transition-colors"
                  >
                    <AnchorHelmIcon />
                    <span>{complete ? 'Start Battle' : `Place ${FLEET.length - playerShips.length} more`}</span>
                  </button>
                  <p
                    className="rounded-xl border px-3 py-2 text-xs font-semibold leading-snug"
                    style={{
                      backgroundColor: BATTLESHIP_COLORS.panelBg,
                      borderColor: BATTLESHIP_COLORS.panelBorder,
                      color: BATTLESHIP_COLORS.inkSoft,
                    }}
                  >
                    {DIFFICULTY_CONFIGS[difficulty].description} Tap any ship in the dock or on the chart to move it.
                  </p>
                </div>
              </div>

              {/* Placement 10x10 Nautical Chart */}
              <section
                aria-label="Your fleet placement chart"
                className="bs-chart-card order-2 mx-auto w-full max-w-[244px] rounded-2xl p-1.5 min-[390px]:max-w-[292px] sm:max-w-[344px] lg:order-1 lg:max-w-none lg:p-2.5"
              >
                <div className="mb-1 flex items-center justify-between gap-1 px-0.5 sm:px-1">
                  <h2
                    className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-extrabold uppercase tracking-wide sm:text-sm sm:tracking-wider"
                    style={{ color: BATTLESHIP_COLORS.inkDeep }}
                  >
                    <CompassRoseIcon />
                    <span>Your Fleet Chart</span>
                  </h2>
                  <span className="truncate whitespace-nowrap text-[10px] font-bold sm:text-[11px]" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
                    {activeDef ? `${activeDef.name} (${activeDef.length}) · ${orient}` : 'Ready'}
                  </span>
                </div>

                <SeaGrid
                  gridRef={placeGridRef}
                  ariaLabel="Your fleet placement grid"
                  kind="place"
                  hullMap={playerHullMap}
                  shots={null}
                  preview={preview}
                  focusCoord={placeFocus}
                  interactive={!modalBlocksBoard}
                  lastShotCell={null}
                  revealEnemyShips={false}
                  reduced={reduced}
                  onCellActivate={(r, c) => tryPlaceAt(r, c)}
                  onCellHover={(r, c) => setHover([r, c])}
                  onGridLeave={() => setHover(null)}
                  onCellFocus={(r, c) => setPlaceFocus([r, c])}
                  onCellBlur={() => setKeyboardPlaceActive(false)}
                  onCellPointerDown={handleCellPointerDown}
                  onCellPointerCancel={handleCellPointerCancel}
                  onCellPointerUp={handleCellPointerUp}
                  onCellClick={handleCellClick}
                  onCellKeyDown={(e, r, c) => handleGridKeyDown(e, 'place', r, c, () => tryPlaceAt(r, c))}
                />
              </section>

              {/* Mobile 1-row 44px Action Bar (Rotate · Auto · Clear · Start, 0 wrapping!) */}
              <div
                data-testid="battleship-place-actions"
                className="order-3 grid grid-cols-[1fr_1fr_auto_1.2fr] gap-1.5 lg:hidden"
                role="group"
                aria-label="Fleet placement actions"
              >
                <button
                  type="button"
                  data-testid="battleship-rotate-btn"
                  aria-label={`Rotate ship orientation, currently ${orient === 'H' ? 'Horizontal' : 'Vertical'}`}
                  onClick={(e) => {
                    blurOnPointer(e)
                    rotate()
                  }}
                  className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1.5 text-xs font-extrabold transition-colors"
                >
                  <RotateIcon orient={orient} />
                  <span>{orient === 'H' ? 'Horiz' : 'Vert'}</span>
                </button>
                <button
                  type="button"
                  data-testid="battleship-auto-btn"
                  aria-label="Auto-place fleet"
                  onClick={(e) => {
                    blurOnPointer(e)
                    autoPlace()
                  }}
                  className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1.5 text-xs font-extrabold transition-colors"
                >
                  <CompassShuffleIcon />
                  <span>Auto</span>
                </button>
                <button
                  type="button"
                  data-testid="battleship-clear-btn"
                  aria-label="Clear all ships"
                  disabled={playerShips.length === 0}
                  onClick={(e) => {
                    blurOnPointer(e)
                    clearShips()
                  }}
                  className="btn-press bs-focus bs-secondary-btn bs-tool-btn inline-flex min-h-11 min-w-[60px] items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 text-xs font-extrabold transition-colors"
                >
                  <ClearIcon />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  data-testid="battleship-start-btn"
                  disabled={!complete}
                  onClick={(e) => {
                    blurOnPointer(e)
                    startBattle(playerShips)
                  }}
                  className="btn-press bs-focus bs-primary-btn bs-tool-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
                >
                  <AnchorHelmIcon />
                  <span>Start</span>
                </button>
              </div>
            </div>
          )}

          {/* ── BATTLE PHASE ────────────────────────────────────────────────── */}
          {phase === 'play' && game && (
            <div className="relative" data-testid="battleship-battle-arena">
              {/* Mobile View-Board Post-Game Control Bar */}
              {over && viewingBoard && (
                <div
                  data-testid="battleship-review-bar"
                  className="mb-1.5 flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1.5"
                  style={{
                    backgroundColor: BATTLESHIP_COLORS.panelBg,
                    borderColor: BATTLESHIP_COLORS.panelBorder,
                  }}
                >
                  <button
                    type="button"
                    data-testid="battleship-show-result-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      setViewingBoard(false)
                    }}
                    className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-colors"
                  >
                    <EyeIcon />
                    <span>Show result</span>
                  </button>
                  <button
                    type="button"
                    data-testid="battleship-review-rematch-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      rematch()
                    }}
                    className="btn-press bs-focus bs-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold transition-colors"
                  >
                    Rematch
                  </button>
                </div>
              )}

              {/* Dual Side-by-Side Boards on Desktop (>= lg); Single Active Board + Switcher on Mobile (< lg) */}
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:items-start lg:gap-3">
                {/* ENEMY WATERS (Left on desktop; visible on mobile when mobileTab === 'enemy') */}
                <section
                  aria-label="Enemy waters"
                  data-testid="enemy-waters-section"
                  className={`bs-chart-card mx-auto w-full max-w-[276px] rounded-2xl p-1.5 min-[390px]:max-w-[312px] sm:max-w-[344px] lg:max-w-none lg:p-2.5 ${
                    mobileTab === 'enemy' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between px-1">
                    <h2
                      className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider sm:text-sm"
                      style={{ color: BATTLESHIP_COLORS.inkDeep }}
                    >
                      <CrosshairIcon />
                      <span>Enemy Waters</span>
                    </h2>
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums"
                      style={{
                        backgroundColor:
                          !over && game.turn === 'player' && !thinking
                            ? BATTLESHIP_COLORS.turnPlayerBg
                            : BATTLESHIP_COLORS.panelBg,
                        color:
                          !over && game.turn === 'player' && !thinking
                            ? BATTLESHIP_COLORS.turnPlayerInk
                            : BATTLESHIP_COLORS.inkSoft,
                      }}
                    >
                      {enemyRemaining} afloat
                    </span>
                  </div>

                  <SeaGrid
                    gridRef={enemyGridRef}
                    ariaLabel="Enemy waters — tap or press Enter to fire"
                    kind="enemy"
                    hullMap={enemyHullMap}
                    shots={game.cpuBoard.shots}
                    preview={null}
                    focusCoord={enemyFocus}
                    interactive={!modalBlocksBoard}
                    canAct={!over && game.turn === 'player' && !thinking && !pendingConfirm}
                    lastShotCell={lastPlayerShot}
                    revealEnemyShips={over}
                    reduced={reduced}
                    onCellActivate={(r, c) => onFire(r, c)}
                    onCellFocus={(r, c) => setEnemyFocus([r, c])}
                    onCellPointerDown={handleCellPointerDown}
                    onCellPointerCancel={handleCellPointerCancel}
                    onCellPointerUp={handleCellPointerUp}
                    onCellClick={handleCellClick}
                    onCellKeyDown={(e, r, c) => handleGridKeyDown(e, 'enemy', r, c, () => onFire(r, c))}
                  />

                  {/* Desktop Enemy 5-Ship Silhouette Tracker */}
                  <div className="mt-2 hidden lg:block">
                    <FleetRosterStrip
                      title="Enemy Fleet"
                      roster={enemyRoster}
                      testId="enemy-fleet-roster-desktop"
                    />
                  </div>
                </section>

                {/* YOUR FLEET (Right on desktop; visible on mobile when mobileTab === 'player') */}
                <section
                  aria-label="Your fleet"
                  data-testid="your-fleet-section"
                  key={shakeKey}
                  className={`bs-chart-card mx-auto w-full max-w-[276px] rounded-2xl p-1.5 min-[390px]:max-w-[312px] sm:max-w-[344px] lg:max-w-none lg:p-2.5 ${
                    mobileTab === 'player' ? 'block' : 'hidden lg:block'
                  } ${shakeKey > 0 && !reduced ? 'anim-shake' : ''}`}
                >
                  <div className="mb-1 flex items-center justify-between px-1">
                    <h2
                      className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider sm:text-sm"
                      style={{ color: BATTLESHIP_COLORS.inkDeep }}
                    >
                      <ShieldFleetIcon />
                      <span>Your Fleet</span>
                    </h2>
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums"
                      style={{
                        backgroundColor:
                          !over && game.turn === 'cpu'
                            ? BATTLESHIP_COLORS.turnCpuBg
                            : BATTLESHIP_COLORS.panelBg,
                        color:
                          !over && game.turn === 'cpu'
                            ? BATTLESHIP_COLORS.turnCpuInk
                            : BATTLESHIP_COLORS.inkSoft,
                      }}
                    >
                      {playerRemaining} afloat
                    </span>
                  </div>

                  <SeaGrid
                    ariaLabel="Your fleet — defended waters"
                    kind="player"
                    hullMap={playerHullMap}
                    shots={game.playerBoard.shots}
                    preview={null}
                    focusCoord={[0, 0]}
                    interactive={false}
                    lastShotCell={lastCpuShot}
                    revealEnemyShips={false}
                    reduced={reduced}
                    onCellActivate={() => {}}
                    onCellPointerDown={handleCellPointerDown}
                    onCellPointerCancel={handleCellPointerCancel}
                    onCellPointerUp={handleCellPointerUp}
                    onCellClick={handleCellClick}
                  />

                  {/* Desktop Your Fleet 5-Ship Silhouette Tracker */}
                  <div className="mt-2 hidden lg:block">
                    <FleetRosterStrip
                      title="Your Fleet"
                      roster={playerBattleRoster}
                      testId="player-fleet-roster-desktop"
                    />
                  </div>
                </section>
              </div>

              {/* Mobile-only Compact Switcher + Fleet Silhouette Tracker + Live Mini-Map (0px fold clipping!) */}
              <div className="mt-1.5 flex flex-col gap-1.5 lg:hidden">
                <div
                  className="grid grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
                  style={{
                    backgroundColor: BATTLESHIP_COLORS.segmentTrackBg,
                    borderColor: BATTLESHIP_COLORS.segmentBorder,
                  }}
                  role="tablist"
                  aria-label="Switch sea chart view"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="mobile-tab-enemy"
                    aria-selected={mobileTab === 'enemy'}
                    onClick={(e) => {
                      blurOnPointer(e)
                      setMobileTab('enemy')
                    }}
                    className="btn-press bs-focus inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor:
                        mobileTab === 'enemy'
                          ? BATTLESHIP_COLORS.segmentActiveBg
                          : BATTLESHIP_COLORS.segmentInactiveBg,
                      color:
                        mobileTab === 'enemy'
                          ? BATTLESHIP_COLORS.segmentActiveInk
                          : BATTLESHIP_COLORS.segmentInactiveInk,
                      border:
                        mobileTab === 'enemy'
                          ? `2px solid ${BATTLESHIP_COLORS.segmentActiveBg}`
                          : `1.5px solid ${BATTLESHIP_COLORS.segmentBorder}`,
                    }}
                  >
                    <CrosshairIcon />
                    <span>Enemy ({enemyRemaining})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="mobile-tab-player"
                    aria-selected={mobileTab === 'player'}
                    onClick={(e) => {
                      blurOnPointer(e)
                      setMobileTab('player')
                      setFleetAlertCoord(null)
                    }}
                    className="btn-press bs-focus inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor:
                        mobileTab === 'player'
                          ? BATTLESHIP_COLORS.segmentActiveBg
                          : BATTLESHIP_COLORS.segmentInactiveBg,
                      color:
                        mobileTab === 'player'
                          ? BATTLESHIP_COLORS.segmentActiveInk
                          : BATTLESHIP_COLORS.segmentInactiveInk,
                      border:
                        mobileTab === 'player'
                          ? `2px solid ${BATTLESHIP_COLORS.segmentActiveBg}`
                          : `1.5px solid ${BATTLESHIP_COLORS.segmentBorder}`,
                    }}
                  >
                    <ShieldFleetIcon />
                    <span>My Fleet ({playerRemaining})</span>
                    {fleetAlertCoord && mobileTab === 'enemy' && (
                      <span
                        data-testid="mobile-fleet-hit-badge"
                        className="rounded px-1 py-0.5 text-[10px] font-black leading-none"
                        style={{
                          backgroundColor: BATTLESHIP_COLORS.flashBadBg,
                          color: BATTLESHIP_COLORS.flashBadInk,
                        }}
                      >
                        {fleetAlertCoord}
                      </span>
                    )}
                  </button>
                </div>

                {/* Mobile 5-Ship Tracker + Live 56px Mini-Map of the other board */}
                <div
                  className="flex items-center gap-2 rounded-xl border-2 px-2 py-1.5"
                  style={{
                    backgroundColor: BATTLESHIP_COLORS.panelBg,
                    borderColor: BATTLESHIP_COLORS.panelBorder,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <FleetRosterStrip
                      title={mobileTab === 'enemy' ? 'Enemy Ships' : 'Your Ships'}
                      roster={mobileTab === 'enemy' ? enemyRoster : playerBattleRoster}
                      compact
                      testId="mobile-fleet-roster"
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="mobile-minimap-btn"
                    aria-label={
                      mobileTab === 'enemy'
                        ? 'Your fleet radar preview — activate to view full My Fleet board'
                        : 'Enemy waters radar preview — activate to view full Enemy board'
                    }
                    onClick={(e) => {
                      blurOnPointer(e)
                      setMobileTab((t) => (t === 'enemy' ? 'player' : 'enemy'))
                      setFleetAlertCoord(null)
                    }}
                    className="btn-press bs-focus shrink-0 rounded-lg border-2 p-0.5 transition-colors"
                    style={{
                      backgroundColor: BATTLESHIP_COLORS.chartFrameBg,
                      borderColor: BATTLESHIP_COLORS.seaOuterBorder,
                    }}
                  >
                    <MiniChartSvg
                      board={mobileTab === 'enemy' ? game.playerBoard : game.cpuBoard}
                      showShips={mobileTab === 'enemy' || over}
                      lastShot={mobileTab === 'enemy' ? lastCpuShot : lastPlayerShot}
                    />
                  </button>
                </div>
              </div>

              {/* UX #8 Mid-Battle Confirmation Modal (role="dialog", Escape cancels, focus trap & restore) */}
              {pendingConfirm && !over && (
                <div
                  data-testid="battleship-confirm-backdrop"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) cancelPending()
                  }}
                  className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: BATTLESHIP_COLORS.confirmScrim }}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="battleship-confirm-title"
                    data-testid="battleship-confirm-dialog"
                    onKeyDown={(e) => {
                      if (e.key !== 'Tab') return
                      const first = confirmCancelBtnRef.current
                      const last = confirmYesBtnRef.current
                      if (!first || !last) return
                      if (e.shiftKey && document.activeElement === first) {
                        e.preventDefault()
                        last.focus()
                      } else if (!e.shiftKey && document.activeElement === last) {
                        e.preventDefault()
                        first.focus()
                      }
                    }}
                    className="w-full max-w-[296px] rounded-2xl border-[3px] px-4 py-3.5 text-center"
                    style={{
                      backgroundColor: BATTLESHIP_COLORS.confirmBg,
                      borderColor: BATTLESHIP_COLORS.confirmBorder,
                      color: BATTLESHIP_COLORS.confirmInk,
                      boxShadow: `0 5px 0 ${BATTLESHIP_COLORS.chartShadow}`,
                    }}
                  >
                    <p id="battleship-confirm-title" className="text-sm font-extrabold tracking-tight sm:text-base">
                      {confirmTitle}
                    </p>
                    <p className="mt-1 text-xs font-semibold" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
                      Your current sea battle progress will be reset.
                    </p>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="battleship-confirm-cancel"
                        onClick={(e) => {
                          blurOnPointer(e)
                          cancelPending()
                        }}
                        className="btn-press bs-focus bs-secondary-btn min-h-11 whitespace-nowrap rounded-xl px-3 text-xs font-bold sm:text-sm"
                      >
                        Keep fighting
                      </button>
                      <button
                        ref={confirmYesBtnRef}
                        type="button"
                        data-testid="battleship-confirm-yes"
                        onClick={(e) => {
                          blurOnPointer(e)
                          confirmPending()
                        }}
                        className="btn-press bs-focus bs-primary-btn min-h-11 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold sm:text-sm"
                      >
                        {confirmYesLabel}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* End-Game Victory / Fleet Destroyed Overlay (keepSeat => boardStretchPx === 0, 400ms pointer shield) */}
              <div data-overlay-shield={overlayShielded ? 'true' : undefined}>
                <GameOverlay
                  show={showOverlay && won}
                  variant="win"
                  tone="cozy"
                  compact
                  keepSeat
                  title="Victory!"
                  testId="battleship-result-win"
                >
                  <EndGameSummary
                    won
                    stats={enemyStats}
                    onRematch={onOverlayRematch}
                    onViewBoard={onOverlayViewBoard}
                    onNewFleet={onOverlayNewFleet}
                  />
                </GameOverlay>

                <GameOverlay
                  show={showOverlay && !won}
                  variant="lose"
                  tone="cozy"
                  compact
                  keepSeat
                  title="Fleet destroyed"
                  testId="battleship-result-lose"
                >
                  <EndGameSummary
                    won={false}
                    stats={enemyStats}
                    onRematch={onOverlayRematch}
                    onViewBoard={onOverlayViewBoard}
                    onNewFleet={onOverlayNewFleet}
                  />
                </GameOverlay>
              </div>
            </div>
          )}
        </div>
      </GameShell>
    </div>
  )
}

// ── End-game summary block inside GameOverlay ────────────────────────────────

function EndGameSummary({
  won,
  stats,
  onRematch,
  onViewBoard,
  onNewFleet,
}: {
  won: boolean
  stats: ReturnType<typeof computeBoardStats> | null
  onRematch: (e: ReactMouseEvent<HTMLButtonElement>) => void
  onViewBoard: (e: ReactMouseEvent<HTMLButtonElement>) => void
  onNewFleet: (e: ReactMouseEvent<HTMLButtonElement>) => void
}) {
  const victoryRating = won && stats ? computeVictoryRating(stats.shots) : null
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      {victoryRating && (
        <div
          data-testid="battleship-victory-stars"
          data-stars={victoryRating.stars}
          aria-label={`${victoryRating.stars} of 3 stars — ${victoryRating.label}`}
          className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1"
          style={{
            backgroundColor: BATTLESHIP_COLORS.starBadgeBg,
            borderColor: BATTLESHIP_COLORS.starBadgeBorder,
            color: BATTLESHIP_COLORS.inkDeep,
          }}
        >
          <span className="inline-flex items-center gap-0.5" aria-hidden="true">
            {[1, 2, 3].map((idx) => (
              <StarIcon key={idx} filled={idx <= victoryRating.stars} />
            ))}
          </span>
          <span className="text-right text-[11px] font-extrabold leading-tight">
            <span>{victoryRating.label}</span>
            {victoryRating.nextGoalHint && (
              <span className="ml-1 font-bold" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
                ({victoryRating.nextGoalHint})
              </span>
            )}
          </span>
        </div>
      )}
      <p className="text-xs font-bold" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
        {won ? 'You sank the entire enemy fleet.' : 'Remaining enemy ships are now revealed on the chart.'}
      </p>
      {stats && (
        <div
          data-testid="battleship-end-stats"
          className="grid w-full grid-cols-3 gap-1.5"
        >
          <div
            className="rounded-lg border px-1.5 py-1 text-center"
            style={{
              backgroundColor: BATTLESHIP_COLORS.overlayStatBg,
              borderColor: BATTLESHIP_COLORS.overlayStatBorder,
              color: BATTLESHIP_COLORS.inkDeep,
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
              Accuracy
            </div>
            <div className="text-sm font-extrabold tabular-nums" data-testid="battleship-end-accuracy">
              {stats.accuracyPct}%
            </div>
          </div>
          <div
            className="rounded-lg border px-1.5 py-1 text-center"
            style={{
              backgroundColor: BATTLESHIP_COLORS.overlayStatBg,
              borderColor: BATTLESHIP_COLORS.overlayStatBorder,
              color: BATTLESHIP_COLORS.inkDeep,
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
              Shots
            </div>
            <div className="text-sm font-extrabold tabular-nums" data-testid="battleship-end-shots">
              {stats.shots}
            </div>
          </div>
          <div
            className="rounded-lg border px-1.5 py-1 text-center"
            style={{
              backgroundColor: BATTLESHIP_COLORS.overlayStatBg,
              borderColor: BATTLESHIP_COLORS.overlayStatBorder,
              color: BATTLESHIP_COLORS.inkDeep,
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: BATTLESHIP_COLORS.inkSoft }}>
              Sunk
            </div>
            <div className="text-sm font-extrabold tabular-nums" data-testid="battleship-end-sunk">
              {stats.shipsSunk}/{stats.totalShips}
            </div>
          </div>
        </div>
      )}
      <div className="flex w-full items-center justify-center gap-1.5">
        <button
          type="button"
          data-testid="battleship-rematch-btn"
          onClick={onRematch}
          className="btn-press bs-focus bs-primary-btn inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-xs font-extrabold transition-colors sm:text-sm"
        >
          Rematch
        </button>
        <button
          type="button"
          data-testid="battleship-view-board-btn"
          onClick={onViewBoard}
          className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
        >
          <EyeIcon />
          <span>View board</span>
        </button>
        <button
          type="button"
          data-testid="battleship-overlay-new-btn"
          onClick={onNewFleet}
          className="btn-press bs-focus bs-secondary-btn inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
        >
          New fleet
        </button>
      </div>
    </div>
  )
}

// ── 10x10 Sea Grid with A-J / 1-10 Coordinates, WAI-ARIA rows, Connected Hulls ──

function SeaGrid({
  gridRef,
  ariaLabel,
  kind,
  hullMap,
  shots,
  preview,
  focusCoord,
  interactive,
  canAct = true,
  lastShotCell,
  revealEnemyShips,
  reduced,
  onCellActivate,
  onCellHover,
  onGridLeave,
  onCellFocus,
  onCellBlur,
  onCellPointerDown,
  onCellPointerCancel,
  onCellPointerUp,
  onCellClick,
  onCellKeyDown,
}: {
  gridRef?: React.RefObject<HTMLDivElement | null>
  ariaLabel: string
  kind: 'enemy' | 'player' | 'place'
  hullMap: Map<string, HullCellInfo>
  shots: Board['shots'] | null
  preview: ReturnType<typeof computePlacementPreview>
  focusCoord: Coord
  interactive: boolean
  canAct?: boolean
  lastShotCell: Coord | null
  revealEnemyShips: boolean
  reduced: boolean
  onCellActivate: (r: number, c: number) => void
  onCellHover?: (r: number, c: number) => void
  onGridLeave?: () => void
  onCellFocus?: (r: number, c: number) => void
  onCellBlur?: () => void
  onCellPointerDown: (e: ReactPointerEvent<HTMLButtonElement>, cellKey: string) => void
  onCellPointerCancel: () => void
  onCellPointerUp: (e: ReactPointerEvent<HTMLButtonElement>, cellKey: string, action: () => void) => void
  onCellClick: (e: ReactMouseEvent<HTMLButtonElement>, action: () => void) => void
  onCellKeyDown?: (e: ReactKeyboardEvent<HTMLButtonElement>, r: number, c: number) => void
}) {
  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={ariaLabel}
      data-testid={`battleship-grid-${kind}`}
      onPointerLeave={onGridLeave}
      className="flex flex-col"
    >
      {/* Column coordinates A..J */}
      <div role="rowgroup">
        <div role="row" className="mb-0.5 grid grid-cols-[16px_1fr] items-center gap-0.5">
          <div role="presentation" aria-hidden="true" />
          <div role="none" className="grid grid-cols-10 gap-[2px] px-[2px]">
            {COL_LABELS.map((col) => (
              <div
                key={col}
                role="columnheader"
                className="text-center text-[10px] font-extrabold leading-none"
                style={{ color: BATTLESHIP_COLORS.coordInk }}
              >
                {col}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 10 Rows with 1..10 Row Labels + Harbor Slate Sea Container */}
      <div role="none" className="grid grid-cols-[16px_1fr] gap-0.5">
        {/* Visual row coordinates 1..10 (cell aria-labels carry full A1..J10 coordinates) */}
        <div role="presentation" aria-hidden="true" className="grid grid-rows-10 gap-[2px] py-[2px]">
          {ROW_LABELS.map((row) => (
            <div
              key={row}
              className="flex items-center justify-center text-[10px] font-extrabold leading-none tabular-nums"
              style={{ color: BATTLESHIP_COLORS.coordInk }}
            >
              {row}
            </div>
          ))}
        </div>

        {/* 10x10 Ocean Sea Grid */}
        <div
          role="rowgroup"
          className="relative grid grid-rows-10 gap-[2px] overflow-hidden rounded-xl border-2 p-[2px]"
          style={{
            backgroundColor: BATTLESHIP_COLORS.seaGridLine,
            borderColor: BATTLESHIP_COLORS.seaOuterBorder,
          }}
        >
          {rows.map((r) => (
            <div key={r} role="row" className="grid grid-cols-10 gap-[2px]">
              {cols.map((c) => {
                const k = coordKey(r, c)
                const shot = shots ? shots[r][c] : 'none'
                const hull = hullMap.get(k) ?? null
                const sunk = Boolean(hull?.sunk)
                const previewCell = preview?.cells.get(k) ?? null
                const isLastShot = Boolean(lastShotCell && lastShotCell[0] === r && lastShotCell[1] === c)

                const showIntactHull =
                  kind === 'place' || kind === 'player'
                    ? Boolean(hull) && !sunk
                    : Boolean(hull) && revealEnemyShips && !sunk
                const showSunkHull = Boolean(hull) && sunk
                const exposeHull = showIntactHull || showSunkHull

                const cellBg = showSunkHull
                  ? BATTLESHIP_COLORS.seaSunkBg
                  : shot === 'hit'
                    ? BATTLESHIP_COLORS.seaHitBg
                    : shot === 'miss'
                      ? BATTLESHIP_COLORS.seaMissBg
                      : BATTLESHIP_COLORS.seaUnfiredBg

                const isAimable = kind === 'enemy' && canAct && shot === 'none'
                const isRovingTabStop = interactive && focusCoord[0] === r && focusCoord[1] === c
                const cellTabIndex = interactive ? (isRovingTabStop ? 0 : -1) : -1
                const isAriaDisabled =
                  kind === 'enemy'
                    ? !isAimable
                    : kind === 'place'
                      ? !interactive
                      : true

                const coord = formatCoord(r, c)
                const ariaDesc =
                  kind === 'enemy'
                    ? `Enemy ${coord}, ${
                        shot === 'none'
                          ? revealEnemyShips && hull
                            ? `${hull.ship.name} revealed`
                            : 'unknown, fire here'
                          : shot === 'miss'
                            ? 'miss'
                            : sunk
                              ? `${hull?.ship.name ?? 'ship'} sunk`
                              : 'hit'
                      }`
                    : `${coord}${hull ? `, ${hull.ship.name}` : ', open water'}${
                        shot === 'miss'
                          ? ', enemy missed'
                          : shot === 'hit'
                            ? sunk
                              ? ', ship sunk'
                              : ', ship hit'
                            : ''
                      }`

                return (
                  <button
                    key={k}
                    type="button"
                    role="gridcell"
                    data-cell={k}
                    data-shot={shot}
                    data-sunk={sunk ? 'true' : undefined}
                    data-last-shot={isLastShot ? 'true' : undefined}
                    data-hull={exposeHull && hull ? `${hull.ship.id}:${hull.part}` : undefined}
                    tabIndex={cellTabIndex}
                    aria-label={ariaDesc}
                    aria-disabled={isAriaDisabled ? 'true' : undefined}
                    onPointerEnter={
                      kind === 'place' && onCellHover
                        ? (e) => {
                            if (e.pointerType === 'mouse') onCellHover(r, c)
                          }
                        : undefined
                    }
                    onFocus={onCellFocus ? () => onCellFocus(r, c) : undefined}
                    onBlur={onCellBlur}
                    onPointerDown={
                      interactive ? (e) => onCellPointerDown(e, `${kind}:${k}`) : undefined
                    }
                    onPointerCancel={interactive ? onCellPointerCancel : undefined}
                    onPointerUp={
                      interactive
                        ? (e) => onCellPointerUp(e, `${kind}:${k}`, () => onCellActivate(r, c))
                        : undefined
                    }
                    onClick={
                      interactive ? (e) => onCellClick(e, () => onCellActivate(r, c)) : undefined
                    }
                    onKeyDown={onCellKeyDown ? (e) => onCellKeyDown(e, r, c) : undefined}
                    className={`btn-press bs-sea-cell relative flex aspect-square w-full items-center justify-center rounded-[2px] transition-colors ${
                      isAimable ? 'bs-sea-cell-aim cursor-crosshair' : kind === 'place' ? 'cursor-pointer' : 'cursor-default'
                    }`}
                    style={{
                      backgroundColor: cellBg,
                    }}
                  >
                    {/* Subtle nautical rhumb-line accent on unfired open water */}
                    {shot === 'none' && !exposeHull && !previewCell && (r + c) % 4 === 0 && (
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        <path
                          d="M4 12h16M12 4v16"
                          stroke={BATTLESHIP_COLORS.seaChartAccent}
                          strokeWidth="0.9"
                          strokeDasharray="2 3"
                        />
                      </svg>
                    )}

                    {/* Connected Intact Ship Hull with Ship-Class Top-Down Deck Details */}
                    {showIntactHull && hull && !previewCell && (
                      <ConnectedHullPiece
                        shipId={hull.ship.id}
                        index={hull.index}
                        length={hull.ship.length}
                        part={hull.part}
                        dir={hull.dir}
                        variant={kind === 'enemy' ? 'revealed' : 'intact'}
                      />
                    )}

                    {/* Connected Sunk Ship Hull Silhouette */}
                    {showSunkHull && hull && (
                      <ConnectedHullPiece
                        shipId={hull.ship.id}
                        index={hull.index}
                        length={hull.ship.length}
                        part={hull.part}
                        dir={hull.dir}
                        variant="sunk"
                      />
                    )}

                    {/* Placement Ghost Preview (Valid Sage vs Invalid Collision Coral) */}
                    {previewCell && preview && (
                      <PreviewHullPiece part={previewCell.part} dir={previewCell.dir} ok={preview.ok} />
                    )}

                    {/* Colorblind-Safe Battle Markers (Miss Ring / Hit Burst / Sunk Cross) */}
                    <BattleMarker
                      shot={shot}
                      sunk={sunk}
                      onShip={showIntactHull}
                      justPlaced={isLastShot && !reduced}
                    />

                    {/* Distinct Cyan Corner Reticle for Most Recent Shot (separate from yellow :focus-visible ring) */}
                    {isLastShot && <LastShotReticle reduced={reduced} />}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function LastShotReticle({ reduced }: { reduced: boolean }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      data-testid="last-shot-reticle"
      className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
      style={reduced ? undefined : { animation: 'bs-last-shot-pulse 1400ms ease-in-out infinite' }}
    >
      <path
        d="M2.5 9V2.5H9M23 2.5H29.5V9M29.5 23V29.5H23M9 29.5H2.5V23"
        fill="none"
        stroke={BATTLESHIP_COLORS.lastShotOuter}
        strokeWidth="4.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M2.5 9V2.5H9M23 2.5H29.5V9M29.5 23V29.5H23M9 29.5H2.5V23"
        fill="none"
        stroke={BATTLESHIP_COLORS.lastShotRing}
        strokeWidth="2.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

function ConnectedHullPiece({
  shipId,
  index,
  length,
  part,
  dir,
  variant,
}: {
  shipId: ShipId
  index: number
  length: number
  part: HullPart
  dir: Orientation
  variant: 'intact' | 'sunk' | 'revealed'
}) {
  const inset = hullSegmentInset(part, dir, shipId)
  const fill =
    variant === 'sunk'
      ? BATTLESHIP_COLORS.sunkHullFill
      : variant === 'revealed'
        ? BATTLESHIP_COLORS.revealHullFill
        : BATTLESHIP_COLORS.shipHullFill
  const border =
    variant === 'sunk'
      ? BATTLESHIP_COLORS.sunkHullBorder
      : variant === 'revealed'
        ? BATTLESHIP_COLORS.revealHullBorder
        : BATTLESHIP_COLORS.shipHullBorder
  const feature = getShipDeckFeature(shipId, index, length)

  return (
    <span
      aria-hidden="true"
      data-deck-feature={variant === 'sunk' ? undefined : feature}
      className="pointer-events-none absolute z-[1] flex items-center justify-center overflow-hidden"
      style={{
        ...inset,
        backgroundColor: fill,
        borderStyle: variant === 'revealed' ? 'dashed' : 'solid',
        borderColor: border,
      }}
    >
      {variant !== 'sunk' && <ShipDeckDetailSvg feature={feature} dir={dir} />}
    </span>
  )
}

/** Distinct top-down naval vector deck architecture for each of the 5 vessel classes. */
function ShipDeckDetailSvg({ feature, dir }: { feature: ShipDeckFeature; dir: Orientation }) {
  const ink = BATTLESHIP_COLORS.shipDetailInk
  const accent = BATTLESHIP_COLORS.shipDeckAccent
  const stripe = BATTLESHIP_COLORS.shipDeckStripe
  const deck = BATTLESHIP_COLORS.shipHullDeck

  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      preserveAspectRatio="none"
      className="h-full w-full"
    >
      <g transform={dir === 'V' ? 'rotate(90 16 16)' : undefined}>
        {/* ── Carrier (5): angled flight deck runway, catapults, starboard island ── */}
        {feature === 'carrier-bow-catapult' && (
          <>
            <rect x="4" y="6" width="28" height="20" rx="2" fill={accent} />
            <path d="M8 12h22M8 20h22" stroke={stripe} strokeWidth="1.8" strokeLinecap="round" />
            <path d="M6 16h24" stroke={deck} strokeWidth="1.2" strokeDasharray="3 3" />
          </>
        )}
        {feature === 'carrier-runway' && (
          <>
            <rect x="0" y="6" width="32" height="20" fill={accent} />
            <path d="M2 16h28" stroke={stripe} strokeWidth="1.8" strokeDasharray="5 4" />
            <path d="M0 9l32 3" stroke={deck} strokeWidth="1.1" />
          </>
        )}
        {feature === 'carrier-island' && (
          <>
            <rect x="0" y="6" width="32" height="20" fill={accent} />
            <path d="M2 18h28" stroke={stripe} strokeWidth="1.6" strokeDasharray="5 4" />
            <rect x="9" y="6" width="14" height="7" rx="1.5" fill={deck} stroke={ink} strokeWidth="1.5" />
            <circle cx="16" cy="9.5" r="1.7" fill={ink} />
          </>
        )}
        {feature === 'carrier-stern-deck' && (
          <>
            <rect x="0" y="6" width="28" height="20" rx="2" fill={accent} />
            <path d="M2 16h18" stroke={stripe} strokeWidth="1.8" strokeDasharray="4 3" />
            <path d="M22 9v14M25.5 9v14" stroke={stripe} strokeWidth="1.6" />
          </>
        )}

        {/* ── Battleship (4): heavy twin-barrel turrets + armored bridge & funnels ── */}
        {feature === 'battleship-twin-bow' && (
          <>
            <circle cx="20" cy="16" r="6" fill={deck} stroke={ink} strokeWidth="2" />
            <path d="M5 13.8h12M5 18.2h12" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="20" cy="16" r="1.8" fill={ink} />
          </>
        )}
        {feature === 'battleship-bridge' && (
          <>
            <rect x="6" y="7" width="20" height="18" rx="3" fill={accent} stroke={ink} strokeWidth="1.8" />
            <rect x="11" y="10" width="10" height="12" rx="1.5" fill={deck} stroke={ink} strokeWidth="1.4" />
            <path d="M16 5v22" stroke={ink} strokeWidth="1.6" />
          </>
        )}
        {feature === 'battleship-funnel' && (
          <>
            <rect x="4" y="9" width="24" height="14" rx="3" fill={deck} stroke={ink} strokeWidth="1.6" />
            <circle cx="11.5" cy="16" r="3.4" fill={ink} />
            <circle cx="21" cy="16" r="3.4" fill={ink} />
          </>
        )}
        {feature === 'battleship-twin-aft' && (
          <>
            <circle cx="12" cy="16" r="6" fill={deck} stroke={ink} strokeWidth="2" />
            <path d="M15 13.8h12M15 18.2h12" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="12" cy="16" r="1.8" fill={ink} />
          </>
        )}

        {/* ── Cruiser (3): breakwater bow turret + compact bridge + stern mount ── */}
        {feature === 'cruiser-turret-bow' && (
          <>
            <path d="M10 9l-4 7 4 7" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="21" cy="16" r="4.8" fill={deck} stroke={ink} strokeWidth="1.9" />
            <path d="M11 16h7" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
        {feature === 'cruiser-bridge' && (
          <>
            <rect x="5" y="8.5" width="22" height="15" rx="3" fill={accent} stroke={ink} strokeWidth="1.6" />
            <rect x="9" y="12" width="6" height="8" rx="1" fill={deck} />
            <circle cx="20.5" cy="13" r="2.1" fill={deck} />
            <circle cx="20.5" cy="19" r="2.1" fill={deck} />
          </>
        )}
        {feature === 'cruiser-aft' && (
          <>
            <rect x="5" y="10" width="10" height="12" rx="2" fill={deck} stroke={ink} strokeWidth="1.5" />
            <circle cx="20" cy="16" r="3.6" fill={ink} />
            <path d="M22 16h5.5" stroke={ink} strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}

        {/* ── Submarine (3): streamlined dive planes + circular conning tower & periscope ── */}
        {feature === 'sub-bow-planes' && (
          <>
            <path d="M15 6v20" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M8 16h24" stroke={ink} strokeWidth="2" strokeLinecap="round" />
            <circle cx="15" cy="16" r="2.5" fill={deck} stroke={ink} strokeWidth="1.6" />
          </>
        )}
        {feature === 'sub-conning-tower' && (
          <>
            <path d="M0 16h32" stroke={ink} strokeWidth="2" />
            <circle cx="16" cy="16" r="7.2" fill={accent} stroke={ink} strokeWidth="2" />
            <circle cx="16" cy="16" r="3.2" fill={deck} stroke={ink} strokeWidth="1.4" />
            <circle cx="14.5" cy="16" r="1.3" fill={ink} />
          </>
        )}
        {feature === 'sub-stern-fins' && (
          <>
            <path d="M0 16h23" stroke={ink} strokeWidth="2" strokeLinecap="round" />
            <path d="M18 8l6 8-6 8" fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {/* ── Destroyer (2): sleek chevron bow gun + angular bridge/depth racks ── */}
        {feature === 'destroyer-bow-gun' && (
          <>
            <path d="M13 8l-6 8 6 8" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="22" cy="16" r="4.4" fill={deck} stroke={ink} strokeWidth="1.8" />
            <path d="M13 16h6" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {feature === 'destroyer-stern-bridge' && (
          <>
            <polygon points="5,9 17,11 17,21 5,23" fill={accent} stroke={ink} strokeWidth="1.6" />
            <path d="M21 11.5h5M21 16h5M21 20.5h5" stroke={ink} strokeWidth="2" strokeLinecap="round" />
          </>
        )}
      </g>
    </svg>
  )
}

function PreviewHullPiece({ part, dir, ok }: { part: HullPart; dir: Orientation; ok: boolean }) {
  const inset = hullSegmentInset(part, dir)
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute flex items-center justify-center"
      style={{
        ...inset,
        backgroundColor: ok ? BATTLESHIP_COLORS.previewOkFill : BATTLESHIP_COLORS.previewBadFill,
        borderStyle: 'solid',
        borderColor: ok ? BATTLESHIP_COLORS.previewOkBorder : BATTLESHIP_COLORS.previewBadBorder,
      }}
    >
      {!ok && (
        <svg viewBox="0 0 16 16" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <path
            d="M4 4l8 8M12 4l-8 8"
            stroke={BATTLESHIP_COLORS.previewBadInk}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  )
}

/** Colorblind-safe double-encoded SVG shot markers (never OS emojis). */
function BattleMarker({
  shot,
  sunk,
  onShip,
  justPlaced,
}: {
  shot: 'none' | 'miss' | 'hit'
  sunk: boolean
  onShip: boolean
  justPlaced: boolean
}) {
  if (shot === 'miss') {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="pointer-events-none relative z-[2] h-[58%] w-[58%]"
        style={justPlaced ? { animation: 'bs-miss 220ms ease-out both' } : undefined}
      >
        <circle
          cx="12"
          cy="12"
          r="6.5"
          fill="none"
          stroke={BATTLESHIP_COLORS.missRingInk}
          strokeWidth="2.8"
        />
      </svg>
    )
  }

  if (shot === 'hit' && sunk) {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="pointer-events-none relative z-[3] h-[72%] w-[72%]"
        style={justPlaced ? { animation: 'bs-hit 260ms ease-out both' } : undefined}
      >
        <path
          d="M5 5l14 14M19 5L5 19"
          stroke={BATTLESHIP_COLORS.sunkCrossInk}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (shot === 'hit') {
    const bg = onShip ? BATTLESHIP_COLORS.hitOnShipBg : BATTLESHIP_COLORS.hitBurstBg
    const ink = onShip ? BATTLESHIP_COLORS.hitOnShipInk : BATTLESHIP_COLORS.hitBurstInk
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="pointer-events-none relative z-[3] h-[76%] w-[76%]"
        style={justPlaced ? { animation: 'bs-hit 260ms ease-out both' } : undefined}
      >
        <path
          d="M12 2.5L21.5 12L12 21.5L2.5 12Z"
          fill={bg}
          stroke={onShip ? BATTLESHIP_COLORS.shipHullBorder : undefined}
          strokeWidth={onShip ? '1.4' : undefined}
        />
        <path
          d="M12 7.5v9M7.5 12h9"
          stroke={ink}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  return null
}

// ── 5-Ship Silhouette Roster Tracker ─────────────────────────────────────────

function ShipSilhouettePips({
  length,
  filled,
  sunk,
  active,
}: {
  length: number
  filled: boolean
  sunk: boolean
  active: boolean
}) {
  const color = sunk
    ? BATTLESHIP_COLORS.rosterPipSunk
    : active
      ? BATTLESHIP_COLORS.primaryBtnBg
      : filled
        ? BATTLESHIP_COLORS.rosterPipPlaced
        : BATTLESHIP_COLORS.rosterPipEmpty

  return (
    <span aria-hidden="true" className="inline-flex items-center gap-[1.5px]">
      {Array.from({ length }, (_, idx) => (
        <span
          key={idx}
          className={`inline-block h-1.5 w-1.5 sm:h-2 sm:w-2 ${
            idx === 0 ? 'rounded-l-full' : idx === length - 1 ? 'rounded-r-sm' : ''
          }`}
          style={{ backgroundColor: color }}
        />
      ))}
    </span>
  )
}

function FleetRosterStrip({
  title,
  roster,
  compact = false,
  testId,
}: {
  title: string
  roster: readonly FleetShipStatus[]
  compact?: boolean
  testId: string
}) {
  return (
    <div data-testid={testId} aria-label={`${title} status`}>
      <div className={compact ? 'grid grid-cols-6 gap-1' : 'grid grid-cols-5 gap-1'}>
        {roster.map((ship, idx) => (
          <div
            key={ship.id}
            data-ship-id={ship.id}
            data-ship-sunk={ship.sunk ? 'true' : 'false'}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border text-center ${
              compact
                ? `${idx < 3 ? 'col-span-2' : 'col-span-3'} px-1 py-0.5`
                : 'px-0.5 py-1'
            }`}
            style={{
              backgroundColor: ship.sunk ? BATTLESHIP_COLORS.rosterSunkBg : BATTLESHIP_COLORS.rosterCardBg,
              borderColor: ship.sunk ? BATTLESHIP_COLORS.rosterSunkBorder : BATTLESHIP_COLORS.rosterCardBorder,
              color: ship.sunk ? BATTLESHIP_COLORS.rosterSunkInk : BATTLESHIP_COLORS.inkDeep,
            }}
          >
            <span
              data-ship-label={ship.id}
              className={`whitespace-nowrap text-[10px] font-extrabold leading-none ${
                ship.sunk ? 'line-through' : ''
              }`}
            >
              {ship.name}
            </span>
            <ShipSilhouettePips length={ship.length} filled={!ship.sunk} sunk={ship.sunk} active={false} />
            <span className="sr-only">
              {ship.name} ({ship.length}): {ship.sunk ? 'sunk' : 'afloat'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Live 52x52 SVG Radar Mini-Map (Mobile Battle Phase) ──────────────────────

function MiniChartSvg({
  board,
  showShips,
  lastShot,
}: {
  board: Board
  showShips: boolean
  lastShot: Coord | null
}) {
  const hull = showShips ? buildHullMap(board.ships) : null
  return (
    <svg width="48" height="48" viewBox="0 0 100 100" aria-hidden="true" className="block rounded-[4px]">
      <rect x="0" y="0" width="100" height="100" fill={BATTLESHIP_COLORS.seaUnfiredBg} />
      {rows.map((r) =>
        cols.map((c) => {
          const shot = board.shots[r][c]
          const h = hull?.get(coordKey(r, c))
          const isLast = Boolean(lastShot && lastShot[0] === r && lastShot[1] === c)
          const x = c * 10
          const y = r * 10
          return (
            <g key={coordKey(r, c)}>
              {h && (
                <rect
                  x={x + 1}
                  y={y + 1}
                  width="8"
                  height="8"
                  rx="1.5"
                  fill={h.sunk ? BATTLESHIP_COLORS.miniSunkFill : BATTLESHIP_COLORS.shipHullFill}
                />
              )}
              {h?.sunk && (
                <path
                  d={`M${x + 2.4} ${y + 2.4}L${x + 7.6} ${y + 7.6}M${x + 7.6} ${y + 2.4}L${x + 2.4} ${y + 7.6}`}
                  stroke={BATTLESHIP_COLORS.seaOuterBorder}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              )}
              {shot === 'miss' && (
                <circle cx={x + 5} cy={y + 5} r="2.2" fill={BATTLESHIP_COLORS.missRingInk} />
              )}
              {shot === 'hit' && !h?.sunk && (
                <rect
                  x={x + 2}
                  y={y + 2}
                  width="6"
                  height="6"
                  rx="1"
                  fill={h ? BATTLESHIP_COLORS.hitOnShipBg : BATTLESHIP_COLORS.hitBurstBg}
                />
              )}
              {isLast && (
                <rect
                  x={x + 0.5}
                  y={y + 0.5}
                  width="9"
                  height="9"
                  fill="none"
                  stroke={BATTLESHIP_COLORS.lastShotRing}
                  strokeWidth="1.8"
                />
              )}
            </g>
          )
        }),
      )}
    </svg>
  )
}
