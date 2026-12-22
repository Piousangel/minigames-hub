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
} from 'react'
import {
  aiMove,
  CENTER,
  mulberry32,
  newGame,
  place,
  SIZE,
  type Difficulty,
  type Player,
  type State,
} from '@/lib/games/gomoku/engine'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { GameOverlay, GameShell } from '@/components/game-shell'
import { resultDelay, useEndReveal } from './endReveal'
import { LeaderboardStrip } from './ResultStrip'
import {
  CLACK_PITCH,
  FEEL_MS,
  LINE_DELAY_MS,
  LINE_MS,
  PETAL_DELAY_MS,
  RESULT_DELAY_MS,
  SPARKLE_LAG_MS,
  dustBits,
  lineEnds,
  stoneDelay,
} from './gomokuFeel'
import {
  BoardArt,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  KAYA_COLORS,
  KAYA_EDGE_UNITS,
  KAYA_STONE_PCT,
  OVERLAY_SHIELD_MS,
  PetalBurst,
  SPARKLE_PATH,
  STONE,
  WIN_LINE,
  formatCoord,
  kayaBoardUnits,
  kayaGridInsetPct,
  nearestKayaPoint,
  nextDifficultyTier,
  stepGridIndex,
  stoneBackground,
  stoneShadow,
} from './gomokuArt'

type Mode = 'cpu' | 'two'
type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'mode'; mode: Mode }
  | { kind: 'color'; color: Player }
  | { kind: 'difficulty'; difficulty: Difficulty }
  | null

const CPU_DELAY = 360
const CPU_DELAY_REDUCED = 140
const AIM_KEEP_MS = 2000
const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

const cells = Array.from({ length: SIZE * SIZE }, (_, i) => i)
const UNITS = kayaBoardUnits(SIZE)
const GRID_INSET = `${kayaGridInsetPct(SIZE)}%`

type PlacedFx = { i: number; moves: number; cpu: boolean }
type Nope = { i: number; n: number }

// Scoped Garden Kaya Tea-House CSS — 0 hardcoded hex/rgba, 0 globals.css edits.
const GM_STYLE = `
body:has([data-gomoku-root]) header {
  background-color: var(--garden-cream) !important;
}
main[data-world="garden"]:has([data-gomoku-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
main[data-world="garden"]:has([data-gomoku-root]) [data-testid="objective"] {
  gap: 0.375rem;
}
@media (max-width: 380px) {
  main[data-world="garden"]:has([data-gomoku-root]) [data-testid="objective"] {
    font-size: 0.72rem;
    line-height: 1.25;
    min-height: 58px;
  }
}
@media (min-width: 381px) {
  main[data-world="garden"]:has([data-gomoku-root]) [data-testid="objective"] {
    min-height: 40px;
  }
}
@media (max-width: 639px) {
  main[data-world="garden"] [data-garden-board]:has([data-gomoku-root]) {
    padding-inline: 0.5rem;
  }
}
[data-gomoku-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-gomoku-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-gomoku-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-gomoku-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-gomoku-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-gomoku-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-gomoku-root] [data-testid="game-shell-header"] button {
  border-color: ${KAYA_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${KAYA_COLORS.pillBg};
  color: ${KAYA_COLORS.inkDeep};
}
[data-gomoku-root] [data-testid="game-shell-stats"] > div:not([data-testid="gomoku-turn-badge"]) {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 5px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
  width: 48px;
}
[data-gomoku-root] [data-testid="game-shell-stats"] > div:not([data-testid="gomoku-turn-badge"]) > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${KAYA_COLORS.inkSoft};
}
[data-gomoku-root] [data-testid="game-shell-stats"] > div:not([data-testid="gomoku-turn-badge"]) > span:last-child {
  color: ${KAYA_COLORS.statAccentInk};
}
[data-gomoku-root] [data-testid="gomoku-turn-badge"] {
  width: auto;
  min-width: 78px;
  flex-shrink: 0;
  height: 2.75rem;
  padding-inline: 10px;
}
[data-gomoku-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  min-width: 50px;
  height: 2.75rem;
  padding-inline: 8px;
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
  background-color: ${KAYA_COLORS.primaryBtnBg};
  border-color: ${KAYA_COLORS.primaryBtnShadow};
  color: ${KAYA_COLORS.primaryBtnInk};
}
@media (min-width: 640px) {
  [data-gomoku-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-gomoku-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-gomoku-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-gomoku-root] [data-testid="game-shell-stats"] > div:not([data-testid="gomoku-turn-badge"]) {
    width: 72px;
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-gomoku-root] [data-testid="game-shell-stats"] > div:not([data-testid="gomoku-turn-badge"]) > span:first-child {
    font-size: 0.6875rem;
  }
  [data-gomoku-root] [data-testid="gomoku-turn-badge"] {
    min-width: 96px;
    padding-inline: 12px;
  }
  [data-gomoku-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 88px;
    padding-inline: 14px;
    font-size: 0.8125rem;
  }
}
[data-gomoku-root][data-modal-open="true"] [data-testid="game-shell-header"] button:not([data-testid="gomoku-mute-btn"]) {
  pointer-events: none;
}
[data-gomoku-root] .gm-focus:focus-visible,
[data-gomoku-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${KAYA_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-gomoku-root] .gm-cell:focus-visible {
  outline: 2px solid transparent;
  outline-offset: -2px;
  z-index: 12;
}
[data-gomoku-root] .gm-cell:focus-visible::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  pointer-events: none;
  z-index: 15;
  box-shadow: inset 0 0 0 2.5px ${KAYA_COLORS.boardFocusInner}, inset 0 0 0 4.5px ${KAYA_COLORS.boardFocusOuter}, 0 0 0 2px ${KAYA_COLORS.boardFocusOuter};
}
@media (hover: hover) and (pointer: fine) {
  [data-gomoku-root] .gm-cell:hover .gm-hover-ghost {
    opacity: 1;
  }
}
[data-gomoku-root] .gm-cell:focus-visible .gm-hover-ghost {
  opacity: 1;
}
[data-gomoku-root] .gm-primary-btn {
  background-color: ${KAYA_COLORS.primaryBtnBg};
  color: ${KAYA_COLORS.primaryBtnInk};
  border: 2px solid ${KAYA_COLORS.primaryBtnShadow};
  box-shadow: 0 2px 0 ${KAYA_COLORS.primaryBtnShadow};
}
[data-gomoku-root] .gm-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-gomoku-root] .gm-forest-btn {
  background-color: ${KAYA_COLORS.forestBtnBg};
  color: ${KAYA_COLORS.forestBtnInk};
  border: 2px solid ${KAYA_COLORS.forestBtnShadow};
  box-shadow: 0 2px 0 ${KAYA_COLORS.forestBtnShadow};
}
[data-gomoku-root] .gm-forest-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-gomoku-root] .gm-secondary-btn {
  background-color: ${KAYA_COLORS.secondaryBtnBg};
  color: ${KAYA_COLORS.secondaryBtnInk};
  border: 1.5px solid ${KAYA_COLORS.secondaryBtnBorder};
  box-shadow: 0 2px 0 ${KAYA_COLORS.secondaryBtnBorder};
}
[data-gomoku-root] .gm-secondary-btn:hover:not(:disabled) {
  background-color: ${KAYA_COLORS.secondaryBtnHoverBg};
}
[data-gomoku-root] .gm-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-gomoku-root] .gm-tool-btn:disabled,
[data-gomoku-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${KAYA_COLORS.disabledBtnBg};
  border-color: ${KAYA_COLORS.disabledBtnBorder};
  border-width: 1.5px;
  border-style: dashed;
  color: ${KAYA_COLORS.disabledBtnInk};
  box-shadow: none;
  transform: none !important;
  transition: none;
  cursor: not-allowed;
}
[data-gomoku-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: auto !important;
}
[data-gomoku-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel],
[data-gomoku-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel] * {
  pointer-events: none !important;
}
[data-gomoku-root] [role="alertdialog"] {
  z-index: 35;
  background-color: ${KAYA_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-gomoku-root] [data-overlay-panel] {
  width: 100%;
  max-width: 340px;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
}
[data-gomoku-root] [data-overlay-panel] > p:first-child {
  font-size: 1.25rem;
  line-height: 1.15;
}
[data-gomoku-root] [data-overlay-panel] > div {
  width: 100%;
  gap: 0.25rem;
}
[data-gomoku-root] [data-testid="overlay-goal-hint"],
[data-gomoku-root] [data-testid="overlay-run"] {
  font-size: 0.75rem;
  line-height: 1.25;
}
@media (min-width: 640px) {
  [data-gomoku-root] [role="alertdialog"] {
    padding: 0.5rem;
  }
  [data-gomoku-root] [data-overlay-panel] {
    gap: 0.375rem;
    padding: 0.625rem 0.875rem;
  }
  [data-gomoku-root] [data-overlay-panel] > p:first-child {
    font-size: 1.4rem;
  }
  [data-gomoku-root] [data-overlay-panel] > div {
    gap: 0.375rem;
  }
}
[data-gomoku-root] [data-testid="overlay-goal-hint"] {
  color: ${KAYA_COLORS.overlayGoalInk};
}
[data-gomoku-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${KAYA_COLORS.disabledBtnBg} !important;
  border-color: ${KAYA_COLORS.disabledBtnBorder} !important;
  color: ${KAYA_COLORS.disabledBtnInk} !important;
  cursor: not-allowed;
}
[data-gomoku-root] [data-testid="overlay-submit-done"] {
  color: ${KAYA_COLORS.overlayDoneInk} !important;
}
[data-gomoku-root] [role="alertdialog"] .text-garden-danger-text,
[data-gomoku-root] [data-testid="gomoku-lb-drawer"] .text-garden-danger-text {
  color: ${KAYA_COLORS.overlayDangerInk} !important;
}
[data-gomoku-root] [data-testid="overlay-rank"],
[data-gomoku-root] [data-testid="overlay-leaderboard"]:hover,
[data-gomoku-root] [data-testid="overlay-support"]:hover,
[data-gomoku-root] [data-testid="overlay-submit-rename"]:hover {
  color: ${KAYA_COLORS.overlayLinkHover} !important;
}
[data-gomoku-root] [data-testid="overlay-next-game"] {
  min-height: 44px;
  padding-block: 4px;
  padding-inline: 12px;
  font-size: 0.8125rem;
  line-height: 1.2;
}
[data-gomoku-root] [data-testid="overlay-leaderboard"],
[data-gomoku-root] [data-testid="overlay-support"] {
  min-height: 44px;
  padding-inline: 8px;
}
@media (prefers-reduced-motion: reduce) {
  [data-gomoku-root] *:not([data-fx="nope"]),
  [data-gomoku-root] *::before,
  [data-gomoku-root] *::after {
    animation: none !important;
    transition: none !important;
  }
  [data-gomoku-root] .btn-press:active,
  [data-gomoku-root] .gm-primary-btn:active,
  [data-gomoku-root] .gm-forest-btn:active,
  [data-gomoku-root] .gm-secondary-btn:active {
    transform: none !important;
  }
  [data-gomoku-root] [role="alertdialog"] > canvas {
    display: none !important;
  }
}
@keyframes gm-win { 0%, 100% { transform: scale(1); filter: brightness(1) } 45% { transform: scale(1.18); filter: brightness(1.35) } }
@keyframes gm-line { to { stroke-dashoffset: 0 } }
@keyframes gm-drop { 0% { transform: translateY(-34%) scale(1.2); opacity: 0 } 40% { opacity: 1 } 62% { transform: translateY(0) scale(1.05, 0.9) } 82% { transform: scale(0.98, 1.03) } 100% { transform: none; opacity: 1 } }
@keyframes gm-drop-cpu { 0% { transform: translateY(-64%) scale(1.28); opacity: 0 } 40% { opacity: 1 } 64% { transform: translateY(0) scale(1.06, 0.88) } 84% { transform: scale(0.98, 1.03) } 100% { transform: none; opacity: 1 } }
@keyframes gm-shake-a { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-2px) } 40% { transform: translateX(2px) } 60% { transform: translateX(-2px) } 80% { transform: translateX(1px) } }
@keyframes gm-shake-b { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-2px) } 40% { transform: translateX(2px) } 60% { transform: translateX(-2px) } 80% { transform: translateX(1px) } }
@keyframes gm-nope { from { transform: scale(0.95); opacity: 1 } to { transform: scale(1.28); opacity: 0 } }
@keyframes gm-still { 0% { opacity: 1 } 100% { opacity: 0 } }
@keyframes gm-ripple { 0% { transform: translate(-50%, -50%) scale(0.95); opacity: 0 } 1% { opacity: 0.95 } 100% { transform: translate(-50%, -50%) scale(1.75); opacity: 0 } }
@keyframes gm-dust { 0% { transform: translate(var(--sx), var(--sy)) scale(1); opacity: 0 } 1% { opacity: 1 } 70% { opacity: 1 } 100% { transform: translate(var(--tx), var(--ty)) scale(0.5); opacity: 0 } }
@keyframes gm-mark { 0% { transform: translate(-50%, -50%) scale(1.22); opacity: 1 } 100% { transform: translate(-50%, -50%) scale(1); opacity: 1 } }
@keyframes gm-spark { 0% { transform: scale(0) rotate(-45deg); opacity: 0 } 35% { transform: scale(1.15) rotate(0deg); opacity: 1 } 100% { transform: scale(0.2) rotate(40deg); opacity: 0 } }
@keyframes gm-petal { 0% { transform: translate(var(--x0), var(--y0)) rotate(0deg) scale(0.3); opacity: 0 } 15% { opacity: 1 } 70% { opacity: 1 } 100% { transform: translate(var(--x1), var(--y1)) rotate(var(--rot)) scale(1); opacity: 0 } }
@keyframes gm-bob { from { transform: translateY(1px) } to { transform: translateY(-2px) } }
`

// ── Custom Flat Inline SVG Icons (0 OS emojis) ───────────────────────────────

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M11 5L6 9H3v6h3l5 4V5Z" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      {muted ? (
        <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

function SlidersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="9" cy="6" r="2.2" fill="currentColor" />
      <circle cx="15" cy="12" r="2.2" fill="currentColor" />
      <circle cx="10" cy="18" r="2.2" fill="currentColor" />
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M9 14L4 9l5-5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 9h10.5a5.5 5.5 0 1 1 0 11H11" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function StepUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function TrophyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4Z" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function MiniStone({ color, onDark = false }: { color: Player; onDark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
      style={{
        background: stoneBackground(color),
        boxShadow:
          color === 1
            ? onDark
              ? `0 0 0 1.5px ${KAYA_COLORS.stoneRingLight}`
              : `0 0 0 1px ${KAYA_COLORS.stoneRingDark}`
            : `0 0 0 1.5px ${KAYA_COLORS.stoneRingDark}`,
      }}
    />
  )
}

export function GameGomoku({ storageKey }: { storageKey: string }) {
  const slug = storageKey.replace(/^best:/, '')

  // SSR-safe: nothing until the client mounts.
  const [state, setState] = useState<State | null>(null)
  const [history, setHistory] = useState<State[]>([])
  const [mode, setMode] = useState<Mode>('cpu')
  const [playerColor, setPlayerColor] = useState<Player>(1)
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [wins, setWins] = useState(0)
  const [twoScore, setTwoScore] = useState<{ black: number; white: number }>({ black: 0, white: 0 })
  const [thinking, setThinking] = useState(false)
  const [round, setRound] = useState(0)
  const [placedFx, setPlacedFx] = useState<PlacedFx | null>(null)
  const [nope, setNope] = useState<Nope | null>(null)
  const [aim, setAim] = useState<number | null>(null)
  const [pendingCell, setPendingCell] = useState<number | null>(null)
  const [focusCell, setFocusCell] = useState<number>(CENTER)
  const [showCoords, setShowCoords] = useState(true)
  const [showMoveNumbers, setShowMoveNumbers] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [unshieldedKey, setUnshieldedKey] = useState<string | null>(null)
  const [leaderboardExpanded, setLeaderboardExpanded] = useState(false)

  const aimRef = useRef<{ i: number; t: number } | null>(null)
  const dragActiveRef = useRef(false)
  const lastPointerTypeRef = useRef<'mouse' | 'touch' | 'pen'>('mouse')
  const nopeN = useRef(0)
  const boardRef = useRef<HTMLDivElement>(null)
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([])
  const confirmModalRef = useRef<HTMLDivElement>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)
  const settingsBtnRef = useRef<HTMLButtonElement>(null)
  const settingsPopoverRef = useRef<HTMLDivElement>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<State | null>(null)
  const historyRef = useRef<State[]>([])
  const modeRef = useRef<Mode>('cpu')
  const colorRef = useRef<Player>(1)
  const difficultyRef = useRef<Difficulty>('medium')
  const winsRef = useRef(0)
  const thinkingRef = useRef(false)
  const cpuPausedRef = useRef(false)
  const recordedRef = useRef(false)
  const seedRef = useRef(1)
  const seedSeqRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const focusTimerRef = useRef<number | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearFocusTimer = useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = null
    }
  }, [])

  const commit = useCallback((s: State, hist: State[]) => {
    stateRef.current = s
    historyRef.current = hist
    setState(s)
    setHistory(hist)
  }, [])

  const bumpWins = useCallback(() => {
    const next = winsRef.current + 1
    winsRef.current = next
    setWins(next)
    try {
      localStorage.setItem(storageKey, String(next))
    } catch {
      // ignore storage failures (private mode, quota)
    }
  }, [storageKey])

  const resolve = useCallback(
    (s: State) => {
      if (s.status === 'playing' || recordedRef.current) return
      recordedRef.current = true
      if (modeRef.current === 'two') {
        play(s.status === 'won' ? 'win' : 'lose')
        if (s.status === 'won' && s.winner) {
          setTwoScore((prev) => ({
            black: prev.black + (s.winner === 1 ? 1 : 0),
            white: prev.white + (s.winner === 2 ? 1 : 0),
          }))
        }
        return
      }
      const humanWon = s.status === 'won' && s.winner === colorRef.current
      play(humanWon ? 'win' : 'lose')
      if (humanWon) bumpWins()
      recordResult(slug, { won: humanWon })
    },
    [bumpWins, play, slug],
  )

  const doPlace = useCallback(
    (index: number): State => {
      const s = stateRef.current
      if (!s) return newGame()
      const next = place(s, index)
      if (next === s) return s
      const byCpu = modeRef.current === 'cpu' && s.turn !== colorRef.current
      play('move')
      play('tick', { pitch: byCpu ? CLACK_PITCH.cpu : CLACK_PITCH.me })
      setPlacedFx({ i: index, moves: next.moves, cpu: byCpu })
      setPendingCell(null)
      const hist = [...historyRef.current, s]
      commit(next, hist)
      resolve(next)
      return next
    },
    [commit, play, resolve],
  )

  const scheduleCpu = useCallback(() => {
    clearTimer()
    if (typeof document !== 'undefined' && document.hidden) {
      cpuPausedRef.current = true
      return
    }
    cpuPausedRef.current = false
    const delay = reducedRef.current ? CPU_DELAY_REDUCED : CPU_DELAY
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      if (typeof document !== 'undefined' && document.hidden) {
        cpuPausedRef.current = true
        return
      }
      const s = stateRef.current
      if (s && s.status === 'playing' && modeRef.current === 'cpu' && s.turn !== colorRef.current) {
        const rng = mulberry32((seedRef.current ^ Math.imul(s.moves + 1, 2654435761)) >>> 0)
        const move = aiMove(s, s.turn, difficultyRef.current, rng)
        if (move >= 0) doPlace(move)
      }
      thinkingRef.current = false
      setThinking(false)
    }, delay)
  }, [clearTimer, doPlace, reducedRef])

  const humanToMove = useCallback((): boolean => {
    const s = stateRef.current
    if (!s || s.status !== 'playing' || thinkingRef.current) return false
    return modeRef.current === 'two' || s.turn === colorRef.current
  }, [])

  const onCell = useCallback(
    (index: number) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing') return
      if (!humanToMove()) return
      if (s.board[index] !== 0) {
        play('error')
        nopeN.current += 1
        setNope({ i: index, n: nopeN.current })
        setPendingCell(null)
        return
      }
      const next = doPlace(index)
      if (next === s || next.status !== 'playing') return
      if (modeRef.current === 'cpu') {
        thinkingRef.current = true
        setThinking(true)
        scheduleCpu()
      }
    },
    [doPlace, humanToMove, play, scheduleCpu],
  )

  const restart = useCallback(() => {
    clearTimer()
    // First mount (seedSeq === 0) keeps the exact Math.random seed formula; every restart rotates freshly.
    const rawRand = Math.floor(Math.random() * 0xffffffff) >>> 0
    const seq = seedSeqRef.current
    seedSeqRef.current = seq + 1
    seedRef.current = (seq === 0 ? rawRand : (rawRand ^ Math.imul(seq, 0x9e3779b1)) >>> 0) || 1
    thinkingRef.current = false
    cpuPausedRef.current = false
    setThinking(false)
    recordedRef.current = false
    setRound((r) => r + 1)
    setPlacedFx(null)
    setNope(null)
    setAim(null)
    setPendingCell(null)
    setViewingBoard(false)
    setUnshieldedKey(null)
    setLeaderboardExpanded(false)
    setPendingConfirm(null)
    setFocusCell(CENTER)
    const fresh = newGame()
    commit(fresh, [])
    if (modeRef.current === 'cpu' && colorRef.current === 2) {
      thinkingRef.current = true
      setThinking(true)
      scheduleCpu()
    }
  }, [clearTimer, commit, scheduleCpu])

  const undo = useCallback(() => {
    if (thinkingRef.current) return
    if (stateRef.current?.status !== 'playing') return
    const hist = historyRef.current
    if (hist.length === 0) return
    let steps = 1
    if (modeRef.current === 'cpu' && hist.length >= 2) steps = 2
    const target = hist.length - steps
    if (target < 0) return
    const prev = hist[target]
    commit(prev, hist.slice(0, target))
    setPlacedFx(null)
    setNope(null)
    setPendingCell(null)
    clearTimer()
    thinkingRef.current = false
    cpuPausedRef.current = false
    setThinking(false)
  }, [clearTimer, commit])

  // Init on client + hydrate the wins counter.
  useEffect(() => {
    restart()
    try {
      const raw = localStorage.getItem(storageKey)
      const n = raw ? Number(raw) : 0
      if (Number.isFinite(n) && n >= 0) {
        winsRef.current = n
        setWins(n)
      }
    } catch {
      // ignore malformed storage
    }
    return () => {
      clearTimer()
      clearFocusTimer()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Pause CPU thinking timer when tab is hidden or window loses focus; resume cleanly on return.
  useEffect(() => {
    const pauseCpu = () => {
      if (thinkingRef.current && timerRef.current !== null) {
        clearTimer()
        cpuPausedRef.current = true
      }
    }
    const resumeCpu = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      if (cpuPausedRef.current && thinkingRef.current) {
        scheduleCpu()
      }
    }
    const onVisibility = () => {
      if (document.hidden) pauseCpu()
      else resumeCpu()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', pauseCpu)
    window.addEventListener('focus', resumeCpu)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', pauseCpu)
      window.removeEventListener('focus', resumeCpu)
    }
  }, [clearTimer, scheduleCpu])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    colorRef.current = playerColor
  }, [playerColor])
  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  const over = Boolean(state && state.status !== 'playing')
  const reveal = useEndReveal(state && state.status !== 'playing' ? `${state.status}:${round}` : null, resultDelay(RESULT_DELAY_MS, reduced))
  const shown = over && reveal.shown
  const showOverlay = shown && !viewingBoard

  // Synchronous 400ms accidental-tap shield from frame 0 whenever the game-over overlay becomes visible.
  const overlayKey = showOverlay ? `${state?.status ?? 'over'}:${round}` : null
  const overlayShielded = overlayKey !== null && unshieldedKey !== overlayKey
  useEffect(() => {
    if (!overlayKey) {
      setUnshieldedKey(null)
      return
    }
    const t = window.setTimeout(() => setUnshieldedKey(overlayKey), OVERLAY_SHIELD_MS)
    return () => window.clearTimeout(t)
  }, [overlayKey])

  // Close settings popover automatically on game over or when any modal opens.
  useEffect(() => {
    if (over || pendingConfirm) setSettingsOpen(false)
  }, [over, pendingConfirm])

  // Close settings popover on outside click.
  useEffect(() => {
    if (!settingsOpen) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (
        target &&
        !settingsPopoverRef.current?.contains(target) &&
        !settingsBtnRef.current?.contains(target)
      ) {
        setSettingsOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [settingsOpen])

  // UX #8 confirm modal helpers + Tab trap + Esc + focus restore.
  const requestAction = useCallback(
    (action: NonNullable<PendingConfirm>, trigger?: HTMLElement | null) => {
      const s = stateRef.current
      const midGame = Boolean(s && s.status === 'playing' && s.moves > 0)
      if (!midGame) {
        if (action.kind === 'mode') {
          if (action.mode === modeRef.current) return
          modeRef.current = action.mode
          setMode(action.mode)
        } else if (action.kind === 'color') {
          if (action.color === colorRef.current) return
          colorRef.current = action.color
          setPlayerColor(action.color)
        } else if (action.kind === 'difficulty') {
          if (action.difficulty === difficultyRef.current) return
          difficultyRef.current = action.difficulty
          setDifficulty(action.difficulty)
        }
        setSettingsOpen(false)
        restart()
        return
      }
      if (
        (action.kind === 'mode' && action.mode === modeRef.current) ||
        (action.kind === 'color' && action.color === colorRef.current) ||
        (action.kind === 'difficulty' && action.difficulty === difficultyRef.current)
      ) {
        return
      }
      confirmTriggerRef.current = trigger ?? (document.activeElement as HTMLElement | null)
      setSettingsOpen(false)
      setPendingConfirm(action)
    },
    [restart],
  )

  const cancelConfirm = useCallback(() => {
    setPendingConfirm(null)
    const back = confirmTriggerRef.current
    confirmTriggerRef.current = null
    if (back && document.contains(back)) {
      clearFocusTimer()
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null
        back.focus()
      }, 0)
    }
  }, [clearFocusTimer])

  const acceptConfirm = useCallback(() => {
    const act = pendingConfirm
    if (!act) return
    confirmTriggerRef.current = null
    if (act.kind === 'mode') {
      modeRef.current = act.mode
      setMode(act.mode)
    } else if (act.kind === 'color') {
      colorRef.current = act.color
      setPlayerColor(act.color)
    } else if (act.kind === 'difficulty') {
      difficultyRef.current = act.difficulty
      setDifficulty(act.difficulty)
    }
    setPendingConfirm(null)
    restart()
  }, [pendingConfirm, restart])

  // Focus cancel button when confirm modal opens & trap Tab inside it.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
    const onTrap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        cancelConfirm()
        return
      }
      if (e.key !== 'Tab') return
      const root = confirmModalRef.current
      if (!root) return
      const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      const active = document.activeElement as HTMLElement | null
      const inside = Boolean(active && root.contains(active))
      if (!inside) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      } else if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onTrap)
    return () => window.removeEventListener('keydown', onTrap)
  }, [cancelConfirm, pendingConfirm])

  // Global keyboard shortcuts: N (new game with UX#8), U (undo), Esc — strictly guarded against modifiers/modals/reveal.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return
      if (pendingConfirm) return
      if (e.key === 'Escape') {
        if (settingsOpen) {
          e.preventDefault()
          setSettingsOpen(false)
          settingsBtnRef.current?.focus()
          return
        }
        if (pendingCell !== null) {
          e.preventDefault()
          setPendingCell(null)
          return
        }
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        return
      }
      // Block N/U during end-of-game reveal animation or 400ms overlay shield.
      if (over && (!reveal.shown || overlayShielded)) return
      const k = e.key.toLowerCase()
      if (k === 'n') {
        e.preventDefault()
        requestAction({ kind: 'new' })
      } else if (k === 'u') {
        e.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [over, overlayShielded, pendingCell, pendingConfirm, requestAction, reveal.shown, settingsOpen, undo])

  // Derive move number map cleanly from history + current state (always in sync with Undo/New).
  const moveNumberMap = useMemo(() => {
    const map = new Map<number, number>()
    if (!state) return map
    for (const prev of history) {
      if (prev.last !== null && prev.moves > 0) map.set(prev.last, prev.moves)
    }
    if (state.last !== null && state.moves > 0) map.set(state.last, state.moves)
    return map
  }, [history, state])

  const winSet = useMemo(() => new Set(state?.winLine ?? []), [state])

  // Inert board when confirm dialog or game-over overlay is open.
  const modalOpen = Boolean(pendingConfirm) || showOverlay
  useEffect(() => {
    const el = boardRef.current as (HTMLDivElement & { inert?: boolean }) | null
    if (el) el.inert = modalOpen
  }, [modalOpen])

  // Coordinate mapping & pointer handling (drag-aim updates smoothly on move; touch uses 2-step confirm).
  const pointAt = (clientX: number, clientY: number): number | null => {
    const el = boardRef.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    return nearestKayaPoint(clientX - r.left, clientY - r.top, r.width, r.height, SIZE)
  }

  const onBoardPointerDown = (e: React.PointerEvent) => {
    if (!e.isPrimary || modalOpen) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    lastPointerTypeRef.current = e.pointerType === 'touch' || e.pointerType === 'pen' ? e.pointerType : 'mouse'
    dragActiveRef.current = true
    const i = pointAt(e.clientX, e.clientY)
    aimRef.current = i === null ? null : { i, t: e.timeStamp }
    const s = stateRef.current
    setAim(i !== null && s && humanToMove() && s.board[i] === 0 ? i : null)
  }

  const onBoardPointerMove = (e: React.PointerEvent) => {
    if (!e.isPrimary || !dragActiveRef.current || modalOpen) return
    const i = pointAt(e.clientX, e.clientY)
    aimRef.current = i === null ? null : { i, t: e.timeStamp }
    const s = stateRef.current
    setAim(i !== null && s && humanToMove() && s.board[i] === 0 ? i : null)
  }

  const onBoardPointerUp = (e: React.PointerEvent) => {
    if (!e.isPrimary) return
    dragActiveRef.current = false
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      const i = pointAt(e.clientX, e.clientY) ?? aimRef.current?.i ?? null
      aimRef.current = i === null ? null : { i, t: e.timeStamp }
    }
    setAim(null)
  }

  const cancelAim = () => {
    dragActiveRef.current = false
    aimRef.current = null
    setAim(null)
  }

  const onBoardPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') cancelAim()
    else setAim(null)
  }

  const onBoardClick = (e: ReactMouseEvent) => {
    if (e.detail === 0 || modalOpen) return
    const held = aimRef.current
    const fromPoint = pointAt(e.clientX, e.clientY)
    const i = fromPoint ?? (held && e.timeStamp - held.t < AIM_KEEP_MS ? held.i : null)
    aimRef.current = null
    dragActiveRef.current = false
    setAim(null)
    if (i === null) return
    setFocusCell(i)
    const s = stateRef.current
    if (!s || s.status !== 'playing' || !humanToMove()) return
    if (s.board[i] !== 0) {
      onCell(i)
      return
    }
    if (lastPointerTypeRef.current === 'touch' || lastPointerTypeRef.current === 'pen') {
      if (pendingCell === i) {
        setPendingCell(null)
        onCell(i)
      } else {
        setPendingCell(i)
      }
      return
    }
    setPendingCell(null)
    onCell(i)
  }

  const onCellKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, i: number) => {
    let dr = 0
    let dc = 0
    if (e.key === 'ArrowUp') dr = -1
    else if (e.key === 'ArrowDown') dr = 1
    else if (e.key === 'ArrowLeft') dc = -1
    else if (e.key === 'ArrowRight') dc = 1
    else if (e.key === 'Home') {
      e.preventDefault()
      const next = Math.floor(i / SIZE) * SIZE
      setFocusCell(next)
      cellRefs.current[next]?.focus()
      return
    } else if (e.key === 'End') {
      e.preventDefault()
      const next = Math.floor(i / SIZE) * SIZE + (SIZE - 1)
      setFocusCell(next)
      cellRefs.current[next]?.focus()
      return
    } else {
      return
    }
    e.preventDefault()
    const next = stepGridIndex(i, dr, dc, SIZE)
    setFocusCell(next)
    cellRefs.current[next]?.focus()
  }

  const confirmPendingCell = () => {
    if (pendingCell === null || modalOpen) return
    const target = pendingCell
    setPendingCell(null)
    onCell(target)
  }

  const boardFrame = `rounded-[10px] shadow-[0_0_0_2.5px_${KAYA_COLORS.frameEdge},0_5px_0_2.5px_${KAYA_COLORS.frameEdge}]`

  const headerActions = (
    <div className="relative flex items-center gap-1 sm:gap-2">
      <button
        ref={settingsBtnRef}
        type="button"
        data-testid="gomoku-settings-btn"
        aria-label="Board settings"
        aria-expanded={settingsOpen}
        aria-haspopup="dialog"
        disabled={modalOpen}
        onClick={() => setSettingsOpen((o) => !o)}
        className="btn-press gm-focus flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
      >
        <SlidersIcon />
      </button>
      <button
        type="button"
        data-testid="gomoku-mute-btn"
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        disabled={Boolean(pendingConfirm)}
        onClick={toggleMuted}
        className="btn-press gm-focus flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
      >
        <SoundIcon muted={muted} />
      </button>

      {/* Compact Board Settings Popover (coords, move numbers, and player stone color on mobile) */}
      {settingsOpen && !modalOpen && (
        <div
          ref={settingsPopoverRef}
          role="dialog"
          aria-label="Board settings"
          data-testid="gomoku-settings-popover"
          className="absolute right-0 top-[calc(100%+6px)] z-30 w-64 rounded-2xl border-2 p-3 shadow-xl"
          style={{
            backgroundColor: KAYA_COLORS.confirmBg,
            borderColor: KAYA_COLORS.confirmBorder,
            boxShadow: `0 6px 0 ${KAYA_COLORS.confirmShadow}`,
            color: KAYA_COLORS.inkDeep,
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider">Tea-House Board</span>
            <button
              type="button"
              aria-label="Close settings"
              onClick={() => setSettingsOpen(false)}
              className="btn-press gm-focus gm-secondary-btn flex h-11 w-11 items-center justify-center rounded-lg"
            >
              <CloseIcon />
            </button>
          </div>

          {mode === 'cpu' && (
            <div className="mb-2.5">
              <p className="mb-1 text-xs font-bold" style={{ color: KAYA_COLORS.inkSoft }}>
                Your stone
              </p>
              <div
                className="grid grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
                style={{ backgroundColor: KAYA_COLORS.segmentTrackBg, borderColor: KAYA_COLORS.segmentBorder }}
                role="group"
                aria-label="Your colour"
              >
                {([1, 2] as const).map((c) => {
                  const active = playerColor === c
                  return (
                    <button
                      key={c}
                      type="button"
                      data-testid={`gomoku-color-${c === 1 ? 'black' : 'white'}`}
                      aria-pressed={active}
                      onClick={(e) => requestAction({ kind: 'color', color: c }, e.currentTarget)}
                      className="btn-press gm-focus flex h-11 items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition-colors"
                      style={{
                        backgroundColor: active ? KAYA_COLORS.segmentActiveBg : KAYA_COLORS.segmentInactiveBg,
                        color: active ? KAYA_COLORS.segmentActiveInk : KAYA_COLORS.segmentInactiveInk,
                      }}
                    >
                      <MiniStone color={c} onDark={active} />
                      <span>{c === 1 ? 'Black' : 'White'}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="gomoku-toggle-coords"
              aria-pressed={showCoords}
              onClick={() => setShowCoords((v) => !v)}
              className="btn-press gm-focus gm-secondary-btn flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-xs font-bold"
            >
              <span>Coordinates (A–O, 1–15)</span>
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-extrabold"
                style={{
                  backgroundColor: showCoords ? KAYA_COLORS.forestBtnBg : KAYA_COLORS.segmentTrackBg,
                  color: showCoords ? KAYA_COLORS.forestBtnInk : KAYA_COLORS.inkDeep,
                }}
              >
                {showCoords ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              data-testid="gomoku-toggle-numbers"
              aria-pressed={showMoveNumbers}
              onClick={() => setShowMoveNumbers((v) => !v)}
              className="btn-press gm-focus gm-secondary-btn flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-xs font-bold"
            >
              <span>Move numbers (1, 2, 3)</span>
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-extrabold"
                style={{
                  backgroundColor: showMoveNumbers ? KAYA_COLORS.forestBtnBg : KAYA_COLORS.segmentTrackBg,
                  color: showMoveNumbers ? KAYA_COLORS.forestBtnInk : KAYA_COLORS.inkDeep,
                }}
              >
                {showMoveNumbers ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  )

  if (!state) {
    return (
      <div data-gomoku-root="" className="mx-auto min-h-[502px] w-full sm:min-h-[640px] lg:min-h-[532px]">
        <style>{GM_STYLE}</style>
        <GameShell
          compactHeader
          stats={[
            { label: 'Wins', value: 0, testId: 'gomoku-wins' },
            { label: 'Moves', value: 0 },
          ]}
          headerActions={headerActions}
          onNewGame={restart}
          newGameLabel="New"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          maxWidthClassName="max-w-[540px] lg:max-w-[740px]"
        >
          <div className="flex flex-col gap-1.5 lg:grid lg:grid-cols-[minmax(0,1fr)_240px] lg:items-start lg:gap-4">
            <div className="order-2 mx-auto w-full max-w-[480px] lg:order-1">
              <div
                className={`aspect-square w-full ${boardFrame}`}
                style={{ background: KAYA_COLORS.kayaCenter }}
                data-testid="gomoku-loading"
              />
            </div>
          </div>
        </GameShell>
      </div>
    )
  }

  const humanWon = state.status === 'won' && (mode === 'two' || state.winner === playerColor)
  const cpuWon = mode === 'cpu' && state.status === 'won' && !humanWon
  const turnLabel = state.turn === 1 ? 'Black' : 'White'
  const canPlay = !over && (mode === 'two' || (state.turn === playerColor && !thinking))
  const winOrder = state.winLine ?? []
  const ends = state.status === 'won' && state.winLine ? lineEnds(state.winLine, SIZE) : null
  const lineColor = cpuWon ? WIN_LINE.cpu : WIN_LINE.mine
  const lineGlow = cpuWon ? WIN_LINE.cpuGlow : WIN_LINE.mineGlow
  const lineUnderColor = cpuWon ? WIN_LINE.cpuUnder : WIN_LINE.under
  const at = (k: number) => KAYA_EDGE_UNITS + k
  const cpuColor: Player = playerColor === 1 ? 2 : 1
  const previewCell =
    (aim !== null && canPlay && state.board[aim] === 0 ? aim : null) ??
    (pendingCell !== null && canPlay && state.board[pendingCell] === 0 ? pendingCell : null)
  const nextTier = mode === 'cpu' && humanWon ? nextDifficultyTier(difficulty) : null

  const statusTextMobile = over
    ? state.status === 'draw'
      ? 'Draw — board full.'
      : mode === 'two'
        ? `${state.winner === 1 ? 'Black' : 'White'} wins!`
        : humanWon
          ? 'You win! Five in a row.'
          : 'Computer wins.'
    : thinking
      ? 'Computer is thinking…'
      : mode === 'two'
        ? `${turnLabel} turn — tap to aim.`
        : `Your move (${playerColor === 1 ? 'Black' : 'White'}) — tap to aim.`

  const statusTextDesktop = over
    ? statusTextMobile
    : thinking
      ? 'Computer is thinking…'
      : mode === 'two'
        ? `${turnLabel} to move — click an intersection.`
        : `Your move (${playerColor === 1 ? 'Black' : 'White'}) — click an intersection.`

  const stats =
    mode === 'cpu'
      ? [
          { label: 'Wins', value: wins, testId: 'gomoku-wins' },
          { label: 'Moves', value: state.moves },
        ]
      : [{ label: 'Moves', value: state.moves }]

  const headerTurnPill = (
    <div
      data-testid="gomoku-turn-badge"
      className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-xs font-extrabold whitespace-nowrap sm:px-3 sm:text-sm"
      style={{
        backgroundColor: KAYA_COLORS.turnActiveBg,
        borderColor: KAYA_COLORS.pillBorder,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        color: KAYA_COLORS.inkDeep,
      }}
      aria-live="polite"
    >
      <MiniStone color={state.turn} />
      <span>{over ? (state.status === 'draw' ? 'Draw' : `${state.winner === 1 ? 'Black' : 'White'}`) : turnLabel}</span>
    </div>
  )

  const confirmHeading =
    pendingConfirm?.kind === 'mode'
      ? `Switch to ${pendingConfirm.mode === 'cpu' ? 'vs CPU' : '2 Player'}?`
      : pendingConfirm?.kind === 'color'
        ? `Play as ${pendingConfirm.color === 1 ? 'Black' : 'White'}?`
        : pendingConfirm?.kind === 'difficulty'
          ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}?`
          : 'Start a new game?'

  const confirmCtaLabel = pendingConfirm?.kind === 'new' ? 'Start fresh' : 'Switch & restart'

  return (
    <div
      data-gomoku-root=""
      data-modal-open={modalOpen ? 'true' : undefined}
      data-overlay-guard={overlayShielded ? 'true' : undefined}
      className="mx-auto w-full"
    >
      <style>{GM_STYLE}</style>
      {/* Keep vs-CPU wins accessible to tests in 2P mode without rendering an orphan "Wins 0" pill */}
      {mode === 'two' && (
        <span className="sr-only" data-testid="gomoku-wins">
          {wins}
        </span>
      )}

      <GameShell
        compactHeader
        stats={stats}
        headerExtra={headerTurnPill}
        headerActions={headerActions}
        onNewGame={() => requestAction({ kind: 'new' })}
        newGameLabel="New"
        newGameDisabled={modalOpen}
        muted={muted}
        onToggleMute={toggleMuted}
        maxWidthClassName="max-w-[540px] lg:max-w-[740px]"
      >
        <div className="flex flex-col gap-1.5 lg:grid lg:grid-cols-[minmax(0,1fr)_240px] lg:items-start lg:gap-4">
          {/* ── KAYA TEA-HOUSE BOARD COLUMN (Mobile order-2, Desktop left col) ── */}
          <div
            className="order-2 relative mx-auto w-full max-w-[480px] lg:order-1"
            onPointerDownCapture={() => warm()}
          >
            <div
              ref={boardRef}
              data-testid="gomoku-board"
              role="grid"
              aria-label="Gomoku 15 by 15 board"
              className={`relative mx-auto aspect-square w-full touch-manipulation select-none ${boardFrame}`}
              onPointerDown={onBoardPointerDown}
              onPointerMove={onBoardPointerMove}
              onPointerUp={onBoardPointerUp}
              onPointerCancel={cancelAim}
              onPointerLeave={onBoardPointerLeave}
              onClick={onBoardClick}
            >
              <BoardArt size={SIZE} showCoords={showCoords} />

              {/* 15×15 intersection grid with single-tab-stop roving tabindex + Arrow keys */}
              <div
                className="absolute grid"
                style={{
                  inset: GRID_INSET,
                  gridTemplateColumns: `repeat(${SIZE}, 1fr)`,
                  gridTemplateRows: `repeat(${SIZE}, 1fr)`,
                }}
              >
                {cells.map((i) => {
                  const stone = state.board[i]
                  const isLast = state.last === i
                  const isWin = winSet.has(i)
                  const r = Math.floor(i / SIZE)
                  const c = i % SIZE
                  const k = isWin ? winOrder.indexOf(i) : -1
                  const shaken = nope?.i === i
                  const cpuStone = mode === 'cpu' && stone !== 0 && stone !== playerColor
                  const fxHere = !reduced && placedFx?.i === i && stone !== 0
                  const moveNum = moveNumberMap.get(i)
                  const isPending = pendingCell === i && stone === 0
                  const isFocusedCell = i === focusCell

                  return (
                    <button
                      key={i}
                      ref={(el) => {
                        cellRefs.current[i] = el
                      }}
                      type="button"
                      tabIndex={modalOpen ? -1 : isFocusedCell ? 0 : -1}
                      onFocus={() => setFocusCell(i)}
                      onKeyDown={(e) => onCellKeyDown(e, i)}
                      onClick={(e) => {
                        if (e.detail === 0) onCell(i)
                      }}
                      disabled={!canPlay}
                      aria-disabled={stone !== 0 || undefined}
                      aria-label={`Row ${r + 1}, column ${c + 1}, ${formatCoord(i, SIZE)}${
                        stone === 1 ? ', Black stone' : stone === 2 ? ', White stone' : ', empty'
                      }${isLast ? ', last move' : ''}${isPending ? ', aimed' : ''}`}
                      className="gm-cell relative flex items-center justify-center focus:outline-none disabled:cursor-default aria-disabled:cursor-default"
                    >
                      {/* Desktop mouse / keyboard focus translucent preview stone with dashed aim ring */}
                      {stone === 0 && canPlay && !isPending && (
                        <span
                          aria-hidden="true"
                          data-testid="gomoku-hover-preview"
                          className="gm-hover-ghost pointer-events-none absolute rounded-full opacity-0 transition-opacity duration-100"
                          style={{
                            width: `${KAYA_STONE_PCT}%`,
                            height: `${KAYA_STONE_PCT}%`,
                            backgroundColor: state.turn === 1 ? KAYA_COLORS.hoverBlack : KAYA_COLORS.hoverWhite,
                            border: `2px dashed ${state.turn === 1 ? KAYA_COLORS.aimCrossDark : KAYA_COLORS.aimCrossLight}`,
                            boxShadow:
                              state.turn === 1
                                ? `0 0 0 1px ${KAYA_COLORS.aimCrossLight}`
                                : `0 0 0 1px ${KAYA_COLORS.aimCrossDark}`,
                          }}
                        />
                      )}

                      {/* Placement dust & ripple beneath stone */}
                      {fxHere && (
                        <span
                          key={`fx${placedFx!.moves}`}
                          aria-hidden="true"
                          data-fx={placedFx!.cpu ? 'cpu' : 'me'}
                          className="pointer-events-none absolute inset-0"
                        >
                          <span
                            className="absolute left-1/2 top-1/2 rounded-full border-2"
                            style={{
                              width: `${KAYA_STONE_PCT}%`,
                              height: `${KAYA_STONE_PCT}%`,
                              borderColor: KAYA_COLORS.coordInk,
                              animation: `gm-ripple ${FEEL_MS.ripple}ms ease-out ${FEEL_MS.drop * 0.5}ms both`,
                            }}
                          />
                          {placedFx!.cpu && (
                            <span
                              className="absolute left-1/2 top-1/2 rounded-full border-2"
                              style={{
                                width: `${KAYA_STONE_PCT}%`,
                                height: `${KAYA_STONE_PCT}%`,
                                borderColor: KAYA_COLORS.coordInk,
                                animation: `gm-ripple ${FEEL_MS.ripple}ms ease-out ${FEEL_MS.drop * 0.5 + 130}ms both`,
                              }}
                            />
                          )}
                          {dustBits(placedFx!.moves).map((b, n) => (
                            <span
                              key={n}
                              className="absolute inset-0"
                              style={
                                {
                                  '--sx': `${(b.sx * KAYA_STONE_PCT).toFixed(1)}%`,
                                  '--sy': `${(b.sy * KAYA_STONE_PCT).toFixed(1)}%`,
                                  '--tx': `${(b.dx * KAYA_STONE_PCT).toFixed(1)}%`,
                                  '--ty': `${(b.dy * KAYA_STONE_PCT).toFixed(1)}%`,
                                  animation: `gm-dust ${FEEL_MS.dust}ms cubic-bezier(0.2,0.6,0.4,1) ${FEEL_MS.drop * 0.5}ms both`,
                                } as CSSProperties
                              }
                            >
                              <span
                                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                                style={{
                                  width: `${b.r * 2 * KAYA_STONE_PCT}%`,
                                  height: `${b.r * 2 * KAYA_STONE_PCT}%`,
                                  backgroundColor: n % 2 ? KAYA_COLORS.frameTop : KAYA_COLORS.frameInlay,
                                }}
                              />
                            </span>
                          ))}
                        </span>
                      )}

                      {/* Placed stone (Nachi black / Hamaguri clamshell white) */}
                      {stone !== 0 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex items-center justify-center"
                          style={
                            shaken && !reduced
                              ? { animation: `gm-shake-${nope!.n % 2 ? 'a' : 'b'} ${FEEL_MS.shake}ms ease-in-out` }
                              : undefined
                          }
                        >
                          <span
                            data-testid="gomoku-stone"
                            data-color={stone === 1 ? 'black' : 'white'}
                            className={`relative flex items-center justify-center rounded-full ${isWin ? 'z-[3]' : ''}`}
                            style={{
                              width: `${KAYA_STONE_PCT}%`,
                              height: `${KAYA_STONE_PCT}%`,
                              background: stoneBackground(stone as 1 | 2),
                              boxShadow: isWin
                                ? `${stoneShadow(stone as 1 | 2)}, 0 0 0 2.5px ${lineColor}, 0 0 0 4.5px ${lineUnderColor}, 0 0 12px 3px ${lineGlow}`
                                : stoneShadow(stone as 1 | 2),
                              animation: reduced
                                ? undefined
                                : isWin
                                  ? `gm-win 420ms ease-out ${stoneDelay(k)}ms both`
                                  : `${cpuStone ? 'gm-drop-cpu' : 'gm-drop'} ${FEEL_MS.drop}ms cubic-bezier(0.3,0.7,0.4,1) both`,
                            }}
                          >
                            {/* Subtle specular crescent */}
                            <span
                              className="absolute left-[18%] top-[12%] h-[24%] w-[38%] -rotate-[24deg] rounded-full"
                              style={{
                                backgroundColor:
                                  stone === 1 ? KAYA_COLORS.specularBlack : KAYA_COLORS.specularWhite,
                              }}
                            />

                            {/* Optional move number inside stone */}
                            {showMoveNumbers && moveNum !== undefined && (
                              <span
                                data-testid="gomoku-move-num"
                                className="relative z-[2] text-[8px] font-extrabold leading-none tabular-nums sm:text-[10px]"
                                style={{ color: stone === 1 ? KAYA_COLORS.coordInk : KAYA_COLORS.furrow }}
                              >
                                {moveNum}
                              </span>
                            )}

                            {/* Always-visible high-contrast last-move ring marker (frame 0 visible!) */}
                            {isLast && (
                              <span
                                key={state.moves}
                                data-testid="gomoku-last"
                                className="absolute left-1/2 top-1/2 rounded-full"
                                style={{
                                  width: showMoveNumbers ? '76%' : '42%',
                                  height: showMoveNumbers ? '76%' : '42%',
                                  border: `2px solid ${stone === 1 ? KAYA_COLORS.lastOnBlack : KAYA_COLORS.lastOnWhite}`,
                                  backgroundColor: showMoveNumbers
                                    ? 'transparent'
                                    : stone === 1
                                      ? KAYA_COLORS.lastOnBlack
                                      : KAYA_COLORS.lastOnWhite,
                                  boxShadow: showMoveNumbers ? undefined : `inset 0 0 0 1.5px ${KAYA_COLORS.lastInnerShadow}`,
                                  transform: 'translate(-50%, -50%)',
                                  animation: reduced ? undefined : `gm-mark ${FEEL_MS.mark}ms ease-out both`,
                                }}
                              />
                            )}
                          </span>
                        </span>
                      )}

                      {/* Occupied-cell nope ring */}
                      {shaken && (
                        <span
                          key={`nope${nope!.n}`}
                          aria-hidden="true"
                          data-fx="nope"
                          className="pointer-events-none absolute z-[2] rounded-full border-[2.5px]"
                          style={{
                            width: `${KAYA_STONE_PCT + 14}%`,
                            height: `${KAYA_STONE_PCT + 14}%`,
                            borderColor: KAYA_COLORS.nopeRing,
                            boxShadow: `0 0 0 1.5px ${KAYA_COLORS.nopeUnder}`,
                            animation: reduced ? 'gm-still 420ms steps(1, end) both' : 'gm-nope 420ms ease-out both',
                          }}
                        />
                      )}

                      {/* Player/2P victory star sparkles */}
                      {isWin && !cpuWon && !reduced && (
                        <svg
                          aria-hidden="true"
                          data-fx="sparkle"
                          viewBox="-1 -1 2 2"
                          className="pointer-events-none absolute -right-[28%] -top-[32%] z-[5] h-[82%] w-[82%]"
                          style={{
                            animation: `gm-spark ${FEEL_MS.sparkle}ms ease-out ${stoneDelay(k) + SPARKLE_LAG_MS}ms both`,
                          }}
                        >
                          <path
                            d={SPARKLE_PATH}
                            fill={WIN_LINE.mine}
                            stroke={WIN_LINE.under}
                            strokeWidth="0.11"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </button>
                  )
                })}
              </div>

              {/* High-contrast Crosshair + Enlarged Preview Stone (during drag-aim or 2-step touch pending) */}
              {previewCell !== null && (
                <svg
                  viewBox={`0 0 ${UNITS} ${UNITS}`}
                  className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
                  aria-hidden="true"
                  data-testid={aim !== null ? 'gomoku-aim' : 'gomoku-pending'}
                  data-point={previewCell}
                >
                  {/* Dual-tone crosshair lines (espresso casing + warm cream hairline >= 3.0:1 on Kaya center & edge across all CVD) */}
                  <g strokeLinecap="round">
                    <line
                      x1={at(0)}
                      y1={at(Math.floor(previewCell / SIZE))}
                      x2={at(SIZE - 1)}
                      y2={at(Math.floor(previewCell / SIZE))}
                      stroke={KAYA_COLORS.aimCrossDark}
                      strokeWidth="0.14"
                      opacity="0.95"
                    />
                    <line
                      x1={at(previewCell % SIZE)}
                      y1={at(0)}
                      x2={at(previewCell % SIZE)}
                      y2={at(SIZE - 1)}
                      stroke={KAYA_COLORS.aimCrossDark}
                      strokeWidth="0.14"
                      opacity="0.95"
                    />
                    <line
                      x1={at(0)}
                      y1={at(Math.floor(previewCell / SIZE))}
                      x2={at(SIZE - 1)}
                      y2={at(Math.floor(previewCell / SIZE))}
                      stroke={KAYA_COLORS.aimCrossLight}
                      strokeWidth="0.06"
                      opacity="0.95"
                    />
                    <line
                      x1={at(previewCell % SIZE)}
                      y1={at(0)}
                      x2={at(previewCell % SIZE)}
                      y2={at(SIZE - 1)}
                      stroke={KAYA_COLORS.aimCrossLight}
                      strokeWidth="0.06"
                      opacity="0.95"
                    />
                  </g>
                  {/* Translucent preview stone with crisp dual dashed reticle ring */}
                  <circle
                    cx={at(previewCell % SIZE)}
                    cy={at(Math.floor(previewCell / SIZE))}
                    r={KAYA_STONE_PCT / 185}
                    fill={state.turn === 1 ? STONE.black.body : STONE.white.body}
                    fillOpacity="0.40"
                    stroke={state.turn === 1 ? KAYA_COLORS.aimCrossDark : KAYA_COLORS.aimCrossLight}
                    strokeWidth="0.09"
                    strokeDasharray="0.22 0.14"
                  />
                  <circle
                    cx={at(previewCell % SIZE)}
                    cy={at(Math.floor(previewCell / SIZE))}
                    r={KAYA_STONE_PCT / 150}
                    fill="none"
                    stroke={KAYA_COLORS.boardFocusInner}
                    strokeWidth="0.065"
                    strokeDasharray="0.18 0.14"
                  />
                </svg>
              )}

              {/* Winning 5-in-a-row line (CVD double-encoded: solid sunlit gold vs dashed rose-ivory + vivid glow) */}
              {ends && (
                <svg
                  viewBox={`0 0 ${UNITS} ${UNITS}`}
                  className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
                  aria-hidden="true"
                >
                  <line
                    data-testid="gomoku-win-glow"
                    x1={at(ends.x1)}
                    y1={at(ends.y1)}
                    x2={at(ends.x2)}
                    y2={at(ends.y2)}
                    pathLength={1}
                    stroke={lineGlow}
                    strokeWidth="0.62"
                    strokeOpacity="0.62"
                    strokeLinecap="round"
                    strokeDasharray={1}
                    strokeDashoffset={reduced ? 0 : 1}
                    style={{ animation: reduced ? undefined : `gm-line ${LINE_MS}ms ease-out ${LINE_DELAY_MS}ms forwards` }}
                  />
                  <line
                    x1={at(ends.x1)}
                    y1={at(ends.y1)}
                    x2={at(ends.x2)}
                    y2={at(ends.y2)}
                    pathLength={1}
                    stroke={lineUnderColor}
                    strokeWidth="0.40"
                    strokeLinecap="round"
                    strokeDasharray={1}
                    strokeDashoffset={reduced ? 0 : 1}
                    style={{ animation: reduced ? undefined : `gm-line ${LINE_MS}ms ease-out ${LINE_DELAY_MS}ms forwards` }}
                  />
                  <line
                    data-testid="gomoku-win-line"
                    data-pattern={cpuWon ? 'dashed' : 'solid'}
                    x1={at(ends.x1)}
                    y1={at(ends.y1)}
                    x2={at(ends.x2)}
                    y2={at(ends.y2)}
                    pathLength={1}
                    stroke={lineColor}
                    strokeWidth="0.22"
                    strokeLinecap="round"
                    strokeDasharray={cpuWon ? '0.075 0.055' : 1}
                    strokeDashoffset={reduced || cpuWon ? 0 : 1}
                    style={{ animation: reduced || cpuWon ? undefined : `gm-line ${LINE_MS}ms ease-out ${LINE_DELAY_MS}ms forwards` }}
                  />
                  {!cpuWon && !reduced && (
                    <PetalBurst
                      cx={at((ends.x1 + ends.x2) / 2)}
                      cy={at((ends.y1 + ends.y2) / 2)}
                      delayMs={PETAL_DELAY_MS}
                      durMs={FEEL_MS.petals}
                    />
                  )}
                </svg>
              )}

              {/* CPU Thinking pill */}
              {thinking && mode === 'cpu' && !over && (
                <div
                  data-testid="gomoku-thinking"
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-0 z-[6] flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-2.5 text-[13px] font-bold leading-5"
                  style={{
                    borderColor: KAYA_COLORS.confirmBorder,
                    backgroundColor: KAYA_COLORS.pillBg,
                    color: KAYA_COLORS.inkDeep,
                    boxShadow: `0 2px 0 ${KAYA_COLORS.confirmShadow}`,
                  }}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{
                      background: stoneBackground(cpuColor),
                      boxShadow: stoneShadow(cpuColor),
                      animation: reduced ? undefined : 'gm-bob 300ms ease-in-out infinite alternate',
                    }}
                  />
                  Thinking…
                </div>
              )}
            </div>

            {/* UX #8 Confirm Modal (Tab-trapped, Esc-dismissable, restores focus) */}
            {pendingConfirm && (
              <div
                ref={confirmModalRef}
                role="dialog"
                aria-modal="true"
                aria-label={confirmHeading}
                data-testid="gomoku-confirm-modal"
                className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                style={{ backgroundColor: KAYA_COLORS.overlayBackdrop }}
              >
                <div
                  className="flex w-full max-w-[300px] flex-col items-center gap-3 rounded-2xl border-[3px] px-5 py-4 text-center"
                  style={{
                    backgroundColor: KAYA_COLORS.confirmBg,
                    borderColor: KAYA_COLORS.confirmBorder,
                    boxShadow: `0 5px 0 ${KAYA_COLORS.confirmShadow}`,
                    color: KAYA_COLORS.inkDeep,
                  }}
                >
                  <p className="text-lg font-extrabold leading-tight">{confirmHeading}</p>
                  <p className="text-xs font-semibold sm:text-sm" style={{ color: KAYA_COLORS.inkSoft }}>
                    Current match ({state.moves} {state.moves === 1 ? 'move' : 'moves'}) will be cleared.
                  </p>
                  <div className="flex w-full items-center justify-center gap-2">
                    <button
                      ref={confirmCancelBtnRef}
                      type="button"
                      data-testid="gomoku-confirm-cancel"
                      onClick={cancelConfirm}
                      className="btn-press gm-focus gm-secondary-btn min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                    >
                      Keep playing
                    </button>
                    <button
                      type="button"
                      data-testid="gomoku-confirm-yes"
                      onClick={acceptConfirm}
                      className="btn-press gm-focus gm-primary-btn min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                    >
                      {confirmCtaLabel}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Non-Blocking Game-Over Overlay (keepSeat => 0px stretch, 400ms pointer shield, View Board toggle, collapsed leaderboard) */}
            <GameOverlay
              show={showOverlay && (mode === 'two' ? state.status === 'won' : humanWon)}
              variant="win"
              title={mode === 'two' ? `${state.winner === 1 ? 'Black' : 'White'} wins!` : 'You win!'}
              testId="gomoku-result-win"
              tone="cozy"
              compact
              keepSeat
              noBoard
            >
              <EndSummary
                mode={mode}
                difficulty={difficulty}
                moves={state.moves}
                winner={state.winner}
                wins={wins}
                humanWon
                nextTier={nextTier}
                leaderboardExpanded={leaderboardExpanded}
                onToggleLeaderboard={() => setLeaderboardExpanded((v) => !v)}
                onPlayAgain={restart}
                onStepUp={(d) => {
                  difficultyRef.current = d
                  setDifficulty(d)
                  restart()
                }}
                onViewBoard={() => setViewingBoard(true)}
                shown={shown}
              />
            </GameOverlay>

            <GameOverlay
              show={showOverlay && cpuWon}
              variant="lose"
              title="Computer wins"
              testId="gomoku-result-lose"
              tone="cozy"
              compact
              keepSeat
              noBoard
            >
              <EndSummary
                mode={mode}
                difficulty={difficulty}
                moves={state.moves}
                winner={state.winner}
                wins={wins}
                humanWon={false}
                nextTier={null}
                leaderboardExpanded={false}
                onToggleLeaderboard={() => {}}
                onPlayAgain={restart}
                onStepUp={() => {}}
                onViewBoard={() => setViewingBoard(true)}
                shown={shown}
              />
            </GameOverlay>

            <GameOverlay
              show={showOverlay && state.status === 'draw'}
              variant="draw"
              title="Draw"
              testId="gomoku-result-draw"
              tone="cozy"
              compact
              keepSeat
              noBoard
            >
              <EndSummary
                mode={mode}
                difficulty={difficulty}
                moves={state.moves}
                winner={null}
                wins={wins}
                humanWon={false}
                nextTier={null}
                leaderboardExpanded={false}
                onToggleLeaderboard={() => {}}
                onPlayAgain={restart}
                onStepUp={() => {}}
                onViewBoard={() => setViewingBoard(true)}
                shown={shown}
              />
            </GameOverlay>
          </div>

          {/* ── CONTROLS & MATCH SIDE PANEL (Mobile top/bottom bars via contents, Desktop right column) ── */}
          <div data-testid="gomoku-side-panel" className="contents lg:order-2 lg:flex lg:flex-col lg:gap-2">
            {/* Fixed-height 44px Match Mode & Difficulty/2P-Score Bar (0px vertical jump on vs CPU <-> 2 Player!) */}
            <div
              data-testid="gomoku-match-bar"
              className="order-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-center gap-1.5 lg:order-1 lg:flex lg:flex-col lg:gap-2 lg:rounded-2xl lg:border-2 lg:p-2.5"
              style={{
                borderColor: KAYA_COLORS.panelBorder,
                backgroundColor: KAYA_COLORS.panelBg,
              }}
            >
              {/* Mode selector (vs CPU | 2 Player) — 44px touch targets */}
              <div
                className="grid w-full grid-cols-2 gap-0.5 rounded-xl border-2 p-0.5"
                style={{ backgroundColor: KAYA_COLORS.segmentTrackBg, borderColor: KAYA_COLORS.segmentBorder }}
                role="group"
                aria-label="Mode"
              >
                {(['cpu', 'two'] as const).map((m) => {
                  const active = mode === m
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      disabled={modalOpen}
                      onClick={(e) => requestAction({ kind: 'mode', mode: m }, e.currentTarget)}
                      className="btn-press gm-focus flex h-11 min-w-[44px] items-center justify-center rounded-lg px-1 text-xs font-extrabold whitespace-nowrap transition-colors"
                      style={{
                        backgroundColor: active ? KAYA_COLORS.segmentActiveBg : KAYA_COLORS.segmentInactiveBg,
                        color: active ? KAYA_COLORS.segmentActiveInk : KAYA_COLORS.segmentInactiveInk,
                      }}
                    >
                      {m === 'cpu' ? 'vs CPU' : '2 Player'}
                    </button>
                  )
                })}
              </div>

              {/* Same-height slot: CPU Difficulty (vs CPU) OR Black/White Scoreboard (2 Player) -> 0px jump! */}
              {mode === 'cpu' ? (
                <div
                  className="grid w-full grid-cols-3 gap-0.5 rounded-xl border-2 p-0.5"
                  style={{ backgroundColor: KAYA_COLORS.segmentTrackBg, borderColor: KAYA_COLORS.segmentBorder }}
                  role="group"
                  aria-label="Difficulty"
                  data-testid="gomoku-difficulty-group"
                >
                  {DIFFICULTIES.map((d) => {
                    const active = difficulty === d
                    const cfg = DIFFICULTY_CONFIGS[d]
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-label={cfg.label}
                        aria-pressed={active}
                        disabled={modalOpen}
                        onClick={(e) => requestAction({ kind: 'difficulty', difficulty: d }, e.currentTarget)}
                        className="btn-press gm-focus flex h-11 min-w-[44px] items-center justify-center rounded-lg px-1 text-xs font-extrabold whitespace-nowrap transition-colors"
                        style={{
                          backgroundColor: active ? KAYA_COLORS.segmentActiveBg : KAYA_COLORS.segmentInactiveBg,
                          color: active ? KAYA_COLORS.segmentActiveInk : KAYA_COLORS.segmentInactiveInk,
                        }}
                      >
                        <span className="sm:hidden">{cfg.shortLabel}</span>
                        <span className="hidden sm:inline">{cfg.label}</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div
                  data-testid="gomoku-2p-board"
                  className="grid w-full grid-cols-2 gap-1 rounded-xl border-2 p-0.5 text-xs font-extrabold"
                  style={{ backgroundColor: KAYA_COLORS.segmentTrackBg, borderColor: KAYA_COLORS.segmentBorder }}
                >
                  <div
                    className="flex h-11 items-center justify-center gap-1 rounded-lg px-1.5"
                    style={{
                      backgroundColor: !over && state.turn === 1 ? KAYA_COLORS.turnActiveBg : KAYA_COLORS.segmentInactiveBg,
                      color: KAYA_COLORS.inkDeep,
                      border: !over && state.turn === 1 ? `1.5px solid ${KAYA_COLORS.turnActiveBorder}` : '1.5px solid transparent',
                    }}
                  >
                    <MiniStone color={1} />
                    <span className="tabular-nums">B {twoScore.black}</span>
                  </div>
                  <div
                    className="flex h-11 items-center justify-center gap-1 rounded-lg px-1.5"
                    style={{
                      backgroundColor: !over && state.turn === 2 ? KAYA_COLORS.turnActiveBg : KAYA_COLORS.segmentInactiveBg,
                      color: KAYA_COLORS.inkDeep,
                      border: !over && state.turn === 2 ? `1.5px solid ${KAYA_COLORS.turnActiveBorder}` : '1.5px solid transparent',
                    }}
                  >
                    <MiniStone color={2} />
                    <span className="tabular-nums">W {twoScore.white}</span>
                  </div>
                </div>
              )}

              {/* Desktop-only Stone Color selector (same container height in both modes via min-h) */}
              <div className="hidden w-full lg:block">
                {mode === 'cpu' ? (
                  <div className="flex flex-col gap-1">
                    <p className="text-[11px] font-bold" style={{ color: KAYA_COLORS.inkSoft }}>
                      {DIFFICULTY_CONFIGS[difficulty].summary}
                    </p>
                    <div
                      className="grid w-full grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
                      style={{ backgroundColor: KAYA_COLORS.segmentTrackBg, borderColor: KAYA_COLORS.segmentBorder }}
                      role="group"
                      aria-label="Your colour"
                    >
                      {([1, 2] as const).map((c) => {
                        const active = playerColor === c
                        return (
                          <button
                            key={c}
                            type="button"
                            aria-pressed={active}
                            disabled={modalOpen}
                            onClick={(e) => requestAction({ kind: 'color', color: c }, e.currentTarget)}
                            className="btn-press gm-focus flex h-11 items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition-colors"
                            style={{
                              backgroundColor: active ? KAYA_COLORS.segmentActiveBg : KAYA_COLORS.segmentInactiveBg,
                              color: active ? KAYA_COLORS.segmentActiveInk : KAYA_COLORS.segmentInactiveInk,
                            }}
                          >
                            <MiniStone color={c} onDark={active} />
                            <span>{c === 1 ? 'Black' : 'White'}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <div
                    className="flex h-[76px] flex-col justify-center rounded-xl border px-2.5 text-xs font-semibold"
                    style={{
                      backgroundColor: KAYA_COLORS.segmentInactiveBg,
                      borderColor: KAYA_COLORS.panelBorder,
                      color: KAYA_COLORS.inkSoft,
                    }}
                  >
                    <span className="font-extrabold" style={{ color: KAYA_COLORS.inkDeep }}>
                      Pass &amp; Play (2P)
                    </span>
                    <span>Black opens. First to 5 in a row wins.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom / Side Tactical Action Bar (fixed 44px height: Undo + Confirm Place / Show Result / Live Status) */}
            <div
              data-testid="gomoku-action-bar"
              className="order-3 flex h-11 items-center gap-1.5 lg:order-2 lg:h-auto lg:flex-col lg:items-stretch lg:gap-2"
            >
              <button
                type="button"
                data-testid="gomoku-undo-btn"
                onClick={undo}
                disabled={history.length === 0 || thinking || over || modalOpen}
                className="btn-press gm-focus gm-secondary-btn gm-tool-btn inline-flex h-11 min-w-[78px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm lg:w-full"
              >
                <UndoIcon />
                <span>Undo</span>
              </button>

              {pendingCell !== null && canPlay ? (
                <div className="flex min-w-0 flex-1 items-center gap-1.5 lg:w-full">
                  <button
                    type="button"
                    data-testid="gomoku-confirm-place"
                    disabled={modalOpen}
                    onClick={confirmPendingCell}
                    className="btn-press gm-focus gm-forest-btn gm-tool-btn inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm"
                  >
                    <CheckIcon />
                    <span>Place Stone ({formatCoord(pendingCell, SIZE)})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="gomoku-cancel-place"
                    aria-label="Cancel aimed stone"
                    disabled={modalOpen}
                    onClick={() => {
                      if (!modalOpen) setPendingCell(null)
                    }}
                    className="btn-press gm-focus gm-secondary-btn gm-tool-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                  >
                    <CloseIcon />
                  </button>
                </div>
              ) : viewingBoard && shown ? (
                <div className="flex min-w-0 flex-1 items-center gap-1.5 lg:w-full">
                  <button
                    type="button"
                    data-testid="gomoku-show-result"
                    onClick={() => setViewingBoard(false)}
                    className="btn-press gm-focus gm-forest-btn inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm"
                  >
                    <EyeIcon />
                    <span>Show Result</span>
                  </button>
                  <button
                    type="button"
                    data-testid="gomoku-review-new"
                    onClick={restart}
                    className="btn-press gm-focus gm-primary-btn inline-flex h-11 shrink-0 items-center justify-center rounded-xl px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm"
                  >
                    New Game
                  </button>
                </div>
              ) : (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="gomoku-status-bar"
                  className="flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl border px-2.5 text-center text-xs font-bold lg:h-auto lg:min-h-11 lg:py-2"
                  style={{
                    backgroundColor: KAYA_COLORS.panelBg,
                    borderColor: KAYA_COLORS.panelBorder,
                    color: KAYA_COLORS.inkDeep,
                  }}
                >
                  <span className="truncate lg:whitespace-normal">
                    <span className="sm:hidden">{statusTextMobile}</span>
                    <span className="hidden sm:inline">{statusTextDesktop}</span>
                  </span>
                </div>
              )}
            </div>

            {/* Desktop-only Board Display & Keyboard Guide card */}
            <div
              data-testid="gomoku-desktop-guide"
              className="hidden flex-col gap-2 rounded-2xl border-2 p-2.5 lg:order-3 lg:flex"
              style={{
                backgroundColor: KAYA_COLORS.panelBg,
                borderColor: KAYA_COLORS.panelBorder,
                color: KAYA_COLORS.inkSoft,
              }}
            >
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: KAYA_COLORS.inkDeep }}>
                Board Display
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-pressed={showCoords}
                  disabled={modalOpen}
                  onClick={() => setShowCoords((v) => !v)}
                  className="btn-press gm-focus gm-secondary-btn flex h-11 items-center justify-center rounded-xl px-2 text-xs font-extrabold"
                  style={
                    showCoords
                      ? { backgroundColor: KAYA_COLORS.forestBtnBg, color: KAYA_COLORS.forestBtnInk, borderColor: KAYA_COLORS.forestBtnShadow }
                      : undefined
                  }
                >
                  A–O / 1–15
                </button>
                <button
                  type="button"
                  aria-pressed={showMoveNumbers}
                  disabled={modalOpen}
                  onClick={() => setShowMoveNumbers((v) => !v)}
                  className="btn-press gm-focus gm-secondary-btn flex h-11 items-center justify-center rounded-xl px-2 text-xs font-extrabold"
                  style={
                    showMoveNumbers
                      ? { backgroundColor: KAYA_COLORS.forestBtnBg, color: KAYA_COLORS.forestBtnInk, borderColor: KAYA_COLORS.forestBtnShadow }
                      : undefined
                  }
                >
                  Move #
                </button>
              </div>
              <p className="text-[11px] font-semibold leading-snug">
                Keys: Arrows move · Enter/Space place · U undo · N new game · Esc cancel.
              </p>
            </div>
          </div>
        </div>
      </GameShell>
    </div>
  )
}

function EndSummary({
  mode,
  difficulty,
  moves,
  winner,
  wins,
  humanWon,
  nextTier,
  leaderboardExpanded,
  onToggleLeaderboard,
  onPlayAgain,
  onStepUp,
  onViewBoard,
  shown,
}: {
  mode: Mode
  difficulty: Difficulty
  moves: number
  winner: Player | null
  wins: number
  humanWon: boolean
  nextTier: Difficulty | null
  leaderboardExpanded: boolean
  onToggleLeaderboard: () => void
  onPlayAgain: () => void
  onStepUp: (d: Difficulty) => void
  onViewBoard: () => void
  shown: boolean
}) {
  const showLbToggle = mode === 'cpu' && humanWon
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <p data-testid="gomoku-end-summary" className="text-xs font-bold leading-tight" style={{ color: KAYA_COLORS.inkDeep }}>
        {mode === 'cpu' ? `${DIFFICULTY_CONFIGS[difficulty].label} CPU` : '2 Player'} · {moves} moves
        {winner ? ` · ${winner === 1 ? 'Black' : 'White'} 5-in-a-row` : ''}
      </p>

      <div className="grid w-full grid-cols-2 gap-1.5">
        <div
          className="flex items-center justify-between rounded-lg border px-2.5 py-1"
          style={{
            backgroundColor: KAYA_COLORS.overlayStatBg,
            borderColor: KAYA_COLORS.overlayStatBorder,
            color: KAYA_COLORS.inkDeep,
          }}
        >
          <span className="text-[10px] font-bold uppercase" style={{ color: KAYA_COLORS.inkSoft }}>
            Moves
          </span>
          <span className="text-xs font-extrabold tabular-nums sm:text-sm">{moves}</span>
        </div>
        <div
          className="flex items-center justify-between rounded-lg border px-2.5 py-1"
          style={{
            backgroundColor: KAYA_COLORS.overlayStatBg,
            borderColor: KAYA_COLORS.overlayStatBorder,
            color: KAYA_COLORS.inkDeep,
          }}
        >
          <span className="text-[10px] font-bold uppercase" style={{ color: KAYA_COLORS.inkSoft }}>
            {mode === 'cpu' ? 'Your Wins' : 'Winner'}
          </span>
          <span className="text-xs font-extrabold tabular-nums sm:text-sm">
            {mode === 'cpu' ? wins : winner === 1 ? 'Black' : winner === 2 ? 'White' : 'Draw'}
          </span>
        </div>
      </div>

      {/* Compact 2-column action grid keeps mobile 360/390 win modal overflow at 0px with ≥44px targets */}
      <div className="grid w-full grid-cols-2 gap-1.5">
        <button
          type="button"
          data-testid="gomoku-play-again"
          onClick={onPlayAgain}
          className="btn-press gm-focus gm-primary-btn inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold"
        >
          {humanWon || mode === 'two' ? 'New Game' : 'Try again'}
        </button>

        {nextTier ? (
          <button
            type="button"
            data-testid={`gomoku-try-${nextTier}`}
            onClick={() => onStepUp(nextTier)}
            className="btn-press gm-focus gm-forest-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold"
          >
            <StepUpIcon />
            <span>Try {DIFFICULTY_CONFIGS[nextTier].label}</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="gomoku-view-board"
            onClick={onViewBoard}
            className="btn-press gm-focus gm-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold"
          >
            <EyeIcon />
            <span>View board</span>
          </button>
        )}

        {nextTier && (
          <button
            type="button"
            data-testid="gomoku-view-board"
            onClick={onViewBoard}
            className="btn-press gm-focus gm-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold"
          >
            <EyeIcon />
            <span>View board</span>
          </button>
        )}

        {showLbToggle && (
          <button
            type="button"
            data-testid="gomoku-lb-toggle"
            aria-expanded={leaderboardExpanded}
            aria-label={leaderboardExpanded ? 'Hide leaderboard submit' : 'Submit score to leaderboard'}
            onClick={onToggleLeaderboard}
            className={`btn-press gm-focus gm-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold ${
              nextTier ? '' : 'col-span-2'
            }`}
          >
            <TrophyIcon />
            <span>
              {nextTier
                ? leaderboardExpanded
                  ? 'Hide score'
                  : 'Leaderboard'
                : leaderboardExpanded
                  ? 'Hide leaderboard submit'
                  : 'Submit score to leaderboard'}
            </span>
          </button>
        )}
      </div>

      {/* Collapsible weekly leaderboard submit — starts collapsed so mobile 390/360 never clips at bottom */}
      {showLbToggle && leaderboardExpanded && (
        <div data-testid="gomoku-lb-drawer" className="flex w-full flex-col items-center gap-1 pt-0.5">
          <LeaderboardStrip show={shown} tone="garden" />
        </div>
      )}
    </div>
  )
}
