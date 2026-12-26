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
  applyMove,
  counts,
  hasCapture,
  isDark,
  legalMoves,
  newGame,
  SIZE,
  winner,
  type Color,
  type Coord,
  type GameState,
  type Move,
} from '@/lib/games/checkers/engine'
import {
  buildSquareAriaLabel,
  CHECKERS_COLORS,
  chooseAiMove,
  COL_LABELS,
  computeChainHint,
  computeHint,
  coordEq,
  coordKey,
  CPU_DELAY_MS,
  CPU_DELAY_REDUCED_MS,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  formatCoord,
  formatEndBannerText,
  formatEndReason,
  getCapturedCounts,
  getForcedCapturePieceKeys,
  getJumpTargetKeys,
  KING_FLASH_MS,
  nextDifficultyTier,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  popUndoSnapshot,
  pushUndoSnapshot,
  ROW_LABELS,
  stepCoord,
  type CheckersDifficulty,
  type HintSuggestion,
  type LastMoveInfo,
  type TurnSnapshot,
} from '@/lib/games/checkers/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameOverlay, GameShell } from '@/components/game-shell'

// Player is red (bottom), computer is black (top).
const PLAYER: Color = 'r'
const CPU: Color = 'b'

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'difficulty'; difficulty: CheckersDifficulty }
  | null

interface WinRecord {
  w: number // player wins
  l: number // computer wins
}
const EMPTY_RECORD: WinRecord = { w: 0, l: 0 }

// Track the last landing so we can slide + crown-pulse it. `key` re-triggers the anim.
interface LastLand {
  row: number
  col: number
  dRow: number
  dCol: number
  key: number
  promoted: boolean
}

const rows = Array.from({ length: SIZE }, (_, i) => i)
const cols = Array.from({ length: SIZE }, (_, i) => i)

// Component-scoped Garden Wood & Paper Board styles — zero globals.css edits, zero hardcoded hex/rgba.
const CHK_STYLE = `
@keyframes chk-land {
  0%   { transform: translate(var(--chk-dx), var(--chk-dy)) scale(1); }
  82%  { transform: translate(0, 0) scale(1); }
  100% { transform: translate(0, 0) scale(1); }
}
@keyframes chk-crown {
  0%   { transform: scale(0.35) rotate(-18deg); opacity: 0.2; }
  60%  { transform: scale(1.22) rotate(6deg); opacity: 1; }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}
@keyframes chk-dot {
  0%   { transform: scale(0.5); opacity: 0.25; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes chk-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50%      { opacity: 0.72; transform: scale(1.04); }
}
@keyframes chk-banner-in {
  0%   { transform: translateY(-2px); opacity: 0.4; }
  100% { transform: translateY(0); opacity: 1; }
}
@keyframes chk-crest-in {
  0%   { transform: scale(0.84) translateY(3px); opacity: 0; }
  70%  { transform: scale(1.04) translateY(0); opacity: 1; }
  100% { transform: scale(1) translateY(0); opacity: 1; }
}
@keyframes chk-sparkle {
  0%, 100% { opacity: 0.95; transform: scale(1); }
  50%      { opacity: 0.5; transform: scale(0.82); }
}
[data-checkers-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-checkers-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-checkers-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-checkers-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-checkers-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-checkers-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-checkers-root] [data-testid="game-shell-header"] button {
  border-color: ${CHECKERS_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${CHECKERS_COLORS.pillBg};
  color: ${CHECKERS_COLORS.inkDeep};
}
[data-checkers-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 6px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-checkers-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${CHECKERS_COLORS.inkSoft};
}
[data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(1) {
  width: 50px;
}
[data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(1) > span:last-child {
  color: ${CHECKERS_COLORS.redStatInk};
}
[data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(2) {
  width: 50px;
}
[data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(2) > span:last-child {
  color: ${CHECKERS_COLORS.blackStatInk};
}
[data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(3) {
  width: 56px;
}
[data-checkers-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 56px;
  height: 2.75rem;
  padding-inline: 8px;
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
}
@media (min-width: 640px) {
  [data-checkers-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-checkers-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-checkers-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-checkers-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-checkers-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 68px; }
  [data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 68px; }
  [data-checkers-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 76px; }
  [data-checkers-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 84px;
    padding-inline: 12px;
    font-size: 0.8125rem;
  }
}
[data-checkers-root] .chk-focus:focus-visible,
[data-checkers-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${CHECKERS_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 6;
}
[data-checkers-root] .chk-cell:focus-visible {
  outline: 2px solid transparent;
  outline-offset: -2px;
  z-index: 12;
}
[data-checkers-root] .chk-cell:focus-visible::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 15;
  box-shadow: inset 0 0 0 3px ${CHECKERS_COLORS.boardFocusRing}, inset 0 0 0 5px ${CHECKERS_COLORS.boardFocusOuter}, 0 0 0 2px ${CHECKERS_COLORS.boardFocusOuter};
}
[data-checkers-root] .chk-primary-btn {
  background-color: ${CHECKERS_COLORS.primaryBtnBg};
  color: ${CHECKERS_COLORS.primaryBtnInk};
  border: 2px solid ${CHECKERS_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${CHECKERS_COLORS.primaryBtnShadow};
}
[data-checkers-root] .chk-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-checkers-root] .chk-sage-btn {
  background-color: ${CHECKERS_COLORS.sageBtnBg};
  color: ${CHECKERS_COLORS.sageBtnInk};
  border: 2px solid ${CHECKERS_COLORS.sageBtnShadow};
  box-shadow: 0 3px 0 ${CHECKERS_COLORS.sageBtnShadow};
}
[data-checkers-root] .chk-sage-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-checkers-root] .chk-secondary-btn {
  background-color: ${CHECKERS_COLORS.btnBg};
  color: ${CHECKERS_COLORS.btnInk};
  border: 2px solid ${CHECKERS_COLORS.btnBorder};
  box-shadow: 0 2px 0 ${CHECKERS_COLORS.btnBorder};
}
[data-checkers-root] .chk-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-checkers-root] .chk-tool-btn:disabled,
[data-checkers-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${CHECKERS_COLORS.btnDisabledBg};
  border-color: ${CHECKERS_COLORS.btnDisabledBorder};
  border-width: 1.5px;
  border-style: dashed;
  color: ${CHECKERS_COLORS.btnDisabledInk};
  box-shadow: none;
  transform: none !important;
  transition: none;
  cursor: not-allowed;
}
[data-checkers-root] .chk-dark-playable:hover {
  background-color: ${CHECKERS_COLORS.squareDarkHover} !important;
}
[data-checkers-root] [data-overlay-shield="true"],
[data-checkers-root] [data-overlay-shield="true"] * {
  pointer-events: none !important;
}
[data-checkers-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${CHECKERS_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-checkers-root] [data-overlay-panel] {
  width: 100%;
  max-width: 336px;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
}
[data-checkers-root] [data-overlay-panel] > div {
  gap: 0.25rem;
}
[data-checkers-root] [data-testid="overlay-goal-hint"] {
  color: ${CHECKERS_COLORS.overlayGoalInk};
}
[data-checkers-root] > div > p {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${CHECKERS_COLORS.inkSoft};
}
@media (max-width: 1023px) {
  [data-checkers-root] > div > p {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-checkers-root] *,
  [data-checkers-root] *::before,
  [data-checkers-root] *::after {
    animation: none !important;
    transition: none !important;
  }
}
`

// ── Flat inline SVG icons (zero OS emojis) ───────────────────────────────────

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

function UndoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 14L4 9l5-5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 9h10.5a5.5 5.5 0 1 1 0 11H11"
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
        d="M9 18h6M10 21h4M12 3a6.5 6.5 0 0 0-3.8 11.77c.52.38.8.95.8 1.58V17h6v-.65c0-.63.28-1.2.8-1.58A6.5 6.5 0 0 0 12 3Z"
        stroke="currentColor"
        strokeWidth="2.1"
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

function StepUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 19V5M5.5 11.5L12 5l6.5 6.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Garden-themed King Crown & Laurel victory crest (zero OS emojis, zero hardcoded hex).
 * Respects `prefers-reduced-motion: reduce` via both `reduced` prop and CSS media rule.
 */
function VictoryCrestSvg({ reduced }: { reduced: boolean }) {
  return (
    <svg
      data-testid="checkers-victory-crest"
      width="110"
      height="24"
      viewBox="0 0 124 28"
      fill="none"
      aria-hidden="true"
      className="h-6 w-[110px] shrink-0 overflow-visible"
      style={reduced ? undefined : { animation: 'chk-crest-in 320ms ease-out both' }}
    >
      {/* Warm parchment halo behind the central King Crown */}
      <ellipse cx="62" cy="14" rx="22" ry="12" fill={CHECKERS_COLORS.victoryHalo} opacity="0.82" />
      {/* Left garden laurel sprig */}
      <path
        d="M40 20c-8-1-15-5-19-11"
        stroke={CHECKERS_COLORS.victoryLeaf}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M34 18c-3-4-2-8 1-10 3 2 4 6 1 10ZM26 14c-3-3-3-7 0-9 3 2 4 5 0 9ZM38 20c-4 1-7 4-7 6 4 0 7-2 7-6Z"
        fill={CHECKERS_COLORS.victoryLeaf}
      />
      {/* Right garden laurel sprig */}
      <path
        d="M84 20c8-1 15-5 19-11"
        stroke={CHECKERS_COLORS.victoryLeaf}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M90 18c3-4 2-8-1-10-3 2-4 6-1 10ZM98 14c3-3 3-7 0-9-3 2-4 5 0 9ZM86 20c4 1 7 4 7 6-4 0-7-2-7-6Z"
        fill={CHECKERS_COLORS.victoryLeaf}
      />
      {/* Central Checkers King Crown */}
      <path
        d="M49 20.5L47 9.5l7.5 5L62 5.5l7.5 9 7.5-5-2 11H49Z"
        fill={CHECKERS_COLORS.victoryGoldFill}
        stroke={CHECKERS_COLORS.victoryGoldStroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect
        x="49.5"
        y="21"
        width="25"
        height="3.5"
        rx="1.5"
        fill={CHECKERS_COLORS.victoryGoldFill}
        stroke={CHECKERS_COLORS.victoryGoldStroke}
        strokeWidth="1.8"
      />
      <circle cx="62" cy="4.2" r="2" fill={CHECKERS_COLORS.victoryGoldFill} stroke={CHECKERS_COLORS.victoryGoldStroke} strokeWidth="1.4" />
      {/* Symmetrical garden sparkle stars */}
      <path
        d="M12 10l1.4 3.1L16.5 14.5l-3.1 1.4L12 19l-1.4-3.1-3.1-1.4 3.1-1.4L12 10Z"
        fill={CHECKERS_COLORS.victorySparkle}
        style={
          reduced
            ? undefined
            : { transformOrigin: '12px 14.5px', animation: 'chk-sparkle 1.8s ease-in-out infinite' }
        }
      />
      <path
        d="M112 10l1.4 3.1 3.1 1.4-3.1 1.4L112 19l-1.4-3.1-3.1-1.4 3.1-1.4L112 10Z"
        fill={CHECKERS_COLORS.victorySparkle}
        style={
          reduced
            ? undefined
            : { transformOrigin: '112px 14.5px', animation: 'chk-sparkle 1.8s ease-in-out 0.45s infinite' }
        }
      />
    </svg>
  )
}

/**
 * Turned-wood Checkers disc with CVD double-encoding:
 * - Red (Player): warm terracotta-crimson wood chip + bright cream outer rim + concentric groove + diamond emblem.
 * - Black (CPU): deep espresso-slate chip + crisp cream outer rim + concentric groove + hollow ring emblem.
 * - Kings: bold 2-tier crown SVG filling ~60% of piece diameter + double rim for instant recognition at 360px.
 */
function CheckerPieceSvg({
  color,
  king,
  justPromoted,
  reduced,
}: {
  color: Color
  king: boolean
  justPromoted: boolean
  reduced: boolean
}) {
  const isPlayer = color === PLAYER
  const body = isPlayer ? CHECKERS_COLORS.redPieceBody : CHECKERS_COLORS.blackPieceBody
  const top = isPlayer ? CHECKERS_COLORS.redPieceTop : CHECKERS_COLORS.blackPieceTop
  const deep = isPlayer ? CHECKERS_COLORS.redPieceDeep : CHECKERS_COLORS.blackPieceDeep
  const rim = isPlayer ? CHECKERS_COLORS.redPieceRim : CHECKERS_COLORS.blackPieceRim
  const groove = isPlayer ? CHECKERS_COLORS.redPieceGroove : CHECKERS_COLORS.blackPieceGroove
  const emblem = isPlayer ? CHECKERS_COLORS.redPieceEmblem : CHECKERS_COLORS.blackPieceEmblem
  const crownFill = isPlayer ? CHECKERS_COLORS.redKingCrown : CHECKERS_COLORS.blackKingCrown
  const crownStroke = isPlayer ? CHECKERS_COLORS.redKingStroke : CHECKERS_COLORS.blackKingStroke

  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-full w-full overflow-visible">
      {/* Grounded drop shadow + 2nd stacked disc rim for Kings */}
      {king && (
        <circle
          cx="32"
          cy="35"
          r="27"
          fill={deep}
          stroke={rim}
          strokeWidth="2.5"
        />
      )}
      <circle
        cx="32"
        cy={king ? 30.5 : 32}
        r="27"
        fill={body}
        stroke={rim}
        strokeWidth={king ? 3.2 : 2.8}
      />
      {/* Upper lit bevel */}
      <circle
        cx="32"
        cy={king ? 29.5 : 31}
        r="23.5"
        fill={top}
        opacity="0.35"
      />
      {/* Concentric turned-wood groove */}
      <circle
        cx="32"
        cy={king ? 30.5 : 32}
        r="20.5"
        fill="none"
        stroke={groove}
        strokeWidth="2.2"
      />
      {king && (
        <circle
          cx="32"
          cy="30.5"
          r="22.8"
          fill="none"
          stroke={crownFill}
          strokeWidth="1.5"
          opacity="0.92"
        />
      )}
      {/* CVD geometric emblem for regular men vs large 2-tier Crown SVG (~60% diameter) for Kings */}
      {king ? (
        <g
          style={
            justPromoted && !reduced
              ? {
                  transformOrigin: '32px 30.5px',
                  animation: 'chk-crown 360ms ease-out both',
                }
              : undefined
          }
        >
          {/* Bold 2-tier King Crown */}
          <path
            d="M15.5 39.5L13 21.5l10 7.5L32 16l9 13 10-7.5-2.5 18H15.5Z"
            fill={crownFill}
            stroke={crownStroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect
            x="16.5"
            y="40"
            width="31"
            height="5.2"
            rx="2.2"
            fill={crownFill}
            stroke={crownStroke}
            strokeWidth="2.1"
          />
          <circle cx="32" cy="14.5" r="2.7" fill={crownFill} stroke={crownStroke} strokeWidth="1.6" />
          <circle cx="13" cy="20" r="2.3" fill={crownFill} stroke={crownStroke} strokeWidth="1.5" />
          <circle cx="51" cy="20" r="2.3" fill={crownFill} stroke={crownStroke} strokeWidth="1.5" />
        </g>
      ) : isPlayer ? (
        /* Player (Red): crisp diamond mark */
        <path
          d="M32 21.5L42.5 32 32 42.5 21.5 32 32 21.5Z"
          fill="none"
          stroke={emblem}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : (
        /* Computer (Black): crisp hollow double-ring mark */
        <>
          <circle cx="32" cy="32" r="9.2" fill="none" stroke={emblem} strokeWidth="3" />
          <circle cx="32" cy="32" r="3" fill={emblem} />
        </>
      )}
    </svg>
  )
}

function MiniCapturedDisc({ color }: { color: Color }) {
  const isRed = color === PLAYER
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
      style={{
        backgroundColor: isRed ? CHECKERS_COLORS.redPieceBody : CHECKERS_COLORS.blackPieceBody,
        border: `1.5px solid ${CHECKERS_COLORS.inkDeep}`,
        boxShadow: `inset 0 0 0 1.5px ${isRed ? CHECKERS_COLORS.redPieceRim : CHECKERS_COLORS.blackPieceRim}`,
      }}
    />
  )
}

export function GameCheckers({ storageKey }: { storageKey: string }) {
  // SSR-safe: no board until the client mounts.
  const [state, setState] = useState<GameState | null>(null)
  const [record, setRecord] = useState<WinRecord>(EMPTY_RECORD)
  const [difficulty, setDifficulty] = useState<CheckersDifficulty>(DEFAULT_DIFFICULTY)
  const [thinking, setThinking] = useState(false)
  const [selected, setSelected] = useState<Coord | null>(null)
  // Mid multi-jump: the chains still consistent with the hops taken, and which
  // hop index comes next. When non-null the player is forced to keep jumping.
  const [chain, setChain] = useState<{ remaining: Move[]; step: number; origin: Coord } | null>(null)
  const [lastLand, setLastLand] = useState<LastLand | null>(null)
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(null)
  const [history, setHistory] = useState<TurnSnapshot[]>([])
  const [hintSuggestion, setHintSuggestion] = useState<HintSuggestion | null>(null)
  const [kingBanner, setKingBanner] = useState<string | null>(null)
  const [playerMoves, setPlayerMoves] = useState(0)
  const [playerKingsCrowned, setPlayerKingsCrowned] = useState(0)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [tabHidden, setTabHidden] = useState(false)
  const [overlayShielded, setOverlayShielded] = useState(false)
  const [focusCoord, setFocusCoord] = useState<Coord>([5, 0])

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const boardGridRef = useRef<HTMLDivElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmYesBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)

  const stateRef = useRef<GameState | null>(null)
  const recordRef = useRef<WinRecord>(EMPTY_RECORD)
  const difficultyRef = useRef<CheckersDifficulty>(DEFAULT_DIFFICULTY)
  const thinkingRef = useRef(false)
  const landKeyRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const kingBannerTimerRef = useRef<number | null>(null)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const endedAtRef = useRef<number>(-Infinity)
  const activePointerRef = useRef<{ id: number; cellKey: string } | null>(null)
  const lastPointerActionAtRef = useRef<number>(-Infinity)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const showOverlayRef = useRef(false)
  const lastMoveRef = useRef<LastMoveInfo | null>(null)
  const historyRef = useRef<TurnSnapshot[]>([])
  const playerMovesRef = useRef(0)
  const playerKingsRef = useRef(0)

  pendingConfirmRef.current = pendingConfirm
  lastMoveRef.current = lastMove
  playerMovesRef.current = playerMoves
  playerKingsRef.current = playerKingsCrowned

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const commitHistory = useCallback((next: TurnSnapshot[]) => {
    historyRef.current = next
    setHistory(next)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearKingFlash = useCallback(() => {
    if (kingBannerTimerRef.current !== null) {
      window.clearTimeout(kingBannerTimerRef.current)
      kingBannerTimerRef.current = null
    }
    setKingBanner(null)
  }, [])

  const clearOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    setOverlayShielded(false)
  }, [])

  const triggerKingFlash = useCallback(
    (msg: string) => {
      clearKingFlash()
      setKingBanner(msg)
      kingBannerTimerRef.current = window.setTimeout(() => {
        kingBannerTimerRef.current = null
        setKingBanner(null)
      }, KING_FLASH_MS)
    },
    [clearKingFlash],
  )

  const bumpRecord = useCallback(
    (key: keyof WinRecord) => {
      const next = { ...recordRef.current, [key]: recordRef.current[key] + 1 }
      recordRef.current = next
      setRecord(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // ignore storage failures (private mode, quota)
      }
    },
    [storageKey],
  )

  // End-of-game side effects (sound + record). Returns true if terminal.
  const resolve = useCallback(
    (s: GameState): boolean => {
      const win = winner(s)
      if (!win) return false
      if (win === PLAYER) {
        play('win')
        bumpRecord('w')
      } else {
        play('lose')
        bumpRecord('l')
      }
      // 개인 기록: 완료 판수/승수 누적 → 스탯 패널이 읽는다.
      recordResult(storageKey.replace(/^best:/, ''), { won: win === PLAYER })
      return true
    },
    [bumpRecord, play, storageKey],
  )

  const setLand = useCallback((from: Coord, to: Coord, promoted: boolean) => {
    setLastLand({
      row: to[0],
      col: to[1],
      dRow: from[0] - to[0],
      dCol: from[1] - to[1],
      key: ++landKeyRef.current,
      promoted,
    })
  }, [])

  // Apply a complete move (used for CPU moves).
  const playFull = useCallback(
    (s: GameState, move: Move) => {
      const next = applyMove(s, move)
      const captured = move.captures.length > 0
      const to = move.path[move.path.length - 1]
      const landed = next.board[to[0]][to[1]]
      const promoted = !!landed && landed.king && !s.board[move.from[0]][move.from[1]]?.king
      setLand(move.from, to, promoted)
      setLastMove({
        from: move.from,
        to,
        by: s.turn,
        captures: move.captures,
        promoted,
      })
      if (captured) play('eat')
      else play('move')
      if (promoted) {
        play('match')
        if (s.turn === CPU) {
          triggerKingFlash('Computer crowned a King!')
        } else {
          setPlayerKingsCrowned((n) => n + 1)
          triggerKingFlash('Crowned King!')
        }
      }
      commit(next)
      return next
    },
    [commit, play, setLand, triggerKingFlash],
  )

  // Advance one hop of the player's move. Handles both simple moves and the
  // step-by-step multi-jump prompt.
  const stepPlayer = useCallback(
    (dest: Coord) => {
      const s = stateRef.current
      if (!s || thinkingRef.current || s.turn !== PLAYER || winner(s) || !selected || pendingConfirmRef.current) {
        return
      }

      const step = chain ? chain.step : 0
      const pool = chain ? chain.remaining : legalMoves(s).filter((m) => coordEq(m.from, selected))
      const candidates = pool.filter((m) => m.path.length > step && coordEq(m.path[step], dest))
      if (candidates.length === 0) return

      // Save undo snapshot once at the start of the player's turn (before the first hop).
      if (!chain) {
        commitHistory(
          pushUndoSnapshot(historyRef.current, {
            state: s,
            lastMove: lastMoveRef.current,
            playerMoves: playerMovesRef.current,
            playerKingsCrowned: playerKingsRef.current,
          }),
        )
      }

      setHintSuggestion(null)

      const from: Coord = selected
      const origin: Coord = chain ? chain.origin : selected
      const capturing = candidates[0].captures.length > step
      const done = candidates.every((m) => m.path.length === step + 1)

      // Build the intermediate board for this single hop (turn stays PLAYER until chain completes).
      const board = s.board.map((row) => row.map((cell) => (cell ? { ...cell } : null)))
      const piece = board[from[0]][from[1]]
      if (!piece) return
      board[from[0]][from[1]] = null
      let hopCapture: Coord | null = null
      if (capturing) {
        const cap = candidates[0].captures[step]
        hopCapture = cap
        board[cap[0]][cap[1]] = null
      }
      let promoted = false
      if (done && !piece.king) {
        const backRow = piece.color === 'r' ? 0 : SIZE - 1
        if (dest[0] === backRow) promoted = true
      }
      board[dest[0]][dest[1]] = { color: piece.color, king: piece.king || promoted }

      setLand(from, dest, promoted)
      if (capturing) {
        play('eat')
      } else {
        play('move')
      }
      if (promoted) {
        play('match')
        setPlayerKingsCrowned((n) => n + 1)
        triggerKingFlash('Crowned King!')
      }

      if (done) {
        const fullCaps = candidates[0].captures
        setLastMove({
          from: origin,
          to: dest,
          by: PLAYER,
          captures: fullCaps,
          promoted,
        })
        setPlayerMoves((n) => n + 1)
        const next: GameState = { board, turn: CPU }
        commit(next)
        setSelected(null)
        setChain(null)
        resolve(next)
      } else {
        // More jumps required — keep the turn, force continuation from `dest`.
        setLastMove({
          from,
          to: dest,
          by: PLAYER,
          captures: hopCapture ? [hopCapture] : [],
          promoted: false,
        })
        commit({ board, turn: PLAYER })
        setSelected(dest)
        setChain({ remaining: candidates, step: step + 1, origin })
      }
    },
    [chain, commit, commitHistory, play, resolve, selected, setLand, triggerKingFlash],
  )

  // Handle activation on any square.
  const onSquare = useCallback(
    (r: number, c: number) => {
      const s = stateRef.current
      if (!s || thinkingRef.current || s.turn !== PLAYER || winner(s) || pendingConfirmRef.current) return
      if (!isDark(r, c)) {
        if (!chain) setSelected(null)
        return
      }
      const target: Coord = [r, c]

      // If it's a legal destination for the current selection, move there.
      if (selected) {
        const step = chain ? chain.step : 0
        const pool = chain ? chain.remaining : legalMoves(s).filter((m) => coordEq(m.from, selected))
        if (pool.some((m) => m.path.length > step && coordEq(m.path[step], target))) {
          stepPlayer(target)
          return
        }
      }

      // Otherwise (only when not locked into a multi-jump) try selecting a piece.
      if (chain) return
      const piece = s.board[r][c]
      if (piece && piece.color === PLAYER) {
        const has = legalMoves(s).some((m) => coordEq(m.from, target))
        if (has) {
          setSelected(target)
          setHintSuggestion(null)
          play('flip')
        } else {
          // Forced jump or blocked piece — gentle cue so player notices glowing capture pieces.
          play('error')
          setSelected(null)
        }
      } else {
        setSelected(null)
      }
    },
    [chain, play, selected, stepPlayer],
  )

  const restart = useCallback(() => {
    clearTimer()
    clearKingFlash()
    clearOverlayShield()
    thinkingRef.current = false
    setThinking(false)
    setSelected(null)
    setChain(null)
    setLastLand(null)
    setLastMove(null)
    commitHistory([])
    setHintSuggestion(null)
    setPlayerMoves(0)
    setPlayerKingsCrowned(0)
    setViewingBoard(false)
    setPendingConfirm(null)
    confirmTriggerRef.current = null
    setFocusCoord([5, 0])
    commit(newGame())
  }, [clearTimer, clearKingFlash, clearOverlayShield, commit, commitHistory])

  // Init on client + hydrate the wins record.
  useEffect(() => {
    restart()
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
    return clearTimer
  }, [restart, storageKey, clearTimer])

  // Cleanup secondary timers on unmount.
  useEffect(() => {
    return () => {
      clearKingFlash()
      clearOverlayShield()
    }
  }, [clearKingFlash, clearOverlayShield])

  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  // Track document visibility so CPU turn timer pauses in hidden tabs and resumes cleanly.
  useEffect(() => {
    const syncVisibility = () => setTabHidden(document.hidden)
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    return () => document.removeEventListener('visibilitychange', syncVisibility)
  }, [])

  // CPU turn effect: paused while confirm modal is open or tab is hidden; cleaned up on restart/undo/unmount.
  useEffect(() => {
    if (!state || winner(state) || state.turn !== CPU || pendingConfirm || tabHidden) {
      clearTimer()
      thinkingRef.current = false
      setThinking(false)
      return
    }
    thinkingRef.current = true
    setThinking(true)
    const delay = reducedRef.current ? CPU_DELAY_REDUCED_MS : CPU_DELAY_MS
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      const s = stateRef.current
      if (s && s.turn === CPU && !winner(s) && !pendingConfirmRef.current && !document.hidden) {
        const move = chooseAiMove(s, difficultyRef.current, Math.random)
        if (move) {
          const next = playFull(s, move)
          resolve(next)
        }
      }
      thinkingRef.current = false
      setThinking(false)
    }, delay)
    return clearTimer
  }, [state, pendingConfirm, tabHidden, clearTimer, playFull, reducedRef, resolve])

  // ── Derived render data ──────────────────────────────────────────────────
  const win = state ? winner(state) : null
  const over = Boolean(win)
  const won = win === PLAYER
  const showOverlay = over && !viewingBoard
  showOverlayRef.current = showOverlay

  // Activate 400ms overlay pointer-events shield and clear pending confirm whenever a game ends.
  useEffect(() => {
    if (!win) {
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
  }, [win, clearOverlayShield])

  // Blur board gridcell focus when end-game overlay opens so arrow keys cannot leak behind it.
  useEffect(() => {
    if (!showOverlay) return
    const active = document.activeElement
    if (active instanceof HTMLElement && boardGridRef.current?.contains(active)) {
      active.blur()
    }
  }, [showOverlay])

  // Focus "Keep playing" when UX #8 confirm dialog opens.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
  }, [pendingConfirm])

  // ── Undo / Hint / Confirm actions ────────────────────────────────────────
  const canUndo =
    Boolean(state) && !over && !thinking && !chain && state?.turn === PLAYER && history.length > 0 && !pendingConfirm
  const canHint = Boolean(state) && !over && !thinking && state?.turn === PLAYER && !pendingConfirm

  const handleUndo = useCallback(() => {
    const s = stateRef.current
    if (!s || thinkingRef.current || s.turn !== PLAYER || winner(s) || chain || pendingConfirmRef.current) return
    const popped = popUndoSnapshot(historyRef.current)
    if (!popped) return
    commitHistory(popped.rest)
    clearTimer()
    clearKingFlash()
    setSelected(null)
    setChain(null)
    setLastLand(null)
    setHintSuggestion(null)
    setLastMove(popped.snapshot.lastMove)
    setPlayerMoves(popped.snapshot.playerMoves)
    setPlayerKingsCrowned(popped.snapshot.playerKingsCrowned)
    commit(popped.snapshot.state)
    play('flip')
  }, [chain, clearKingFlash, clearTimer, commit, commitHistory, play])

  const handleHint = useCallback(() => {
    const s = stateRef.current
    if (!s || thinkingRef.current || s.turn !== PLAYER || winner(s) || pendingConfirmRef.current) return
    const suggestion = chain
      ? selected
        ? computeChainHint(selected, chain.remaining, chain.step, s)
        : null
      : computeHint(s)
    if (!suggestion) return
    setHintSuggestion(suggestion)
    if (!chain) {
      setSelected(suggestion.from)
    }
    play('flip')
  }, [chain, play, selected])

  const cancelPending = useCallback(() => {
    const trigger = confirmTriggerRef.current
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => trigger.focus(), 0)
    }
  }, [])

  const requestNewGame = useCallback(
    (trigger?: HTMLElement | null) => {
      const s = stateRef.current
      if (s && !winner(s) && playerMovesRef.current > 0) {
        const headerNewBtn = rootRef.current?.querySelector<HTMLElement>(
          '[data-testid="game-shell-header"] > div:last-child button:last-child',
        )
        confirmTriggerRef.current =
          trigger ??
          (document.activeElement instanceof HTMLElement && document.activeElement !== document.body
            ? document.activeElement
            : headerNewBtn ?? null)
        setPendingConfirm({ kind: 'new' })
        return
      }
      restart()
    },
    [restart],
  )

  const requestDifficulty = useCallback(
    (nextDiff: CheckersDifficulty, trigger?: HTMLElement | null) => {
      if (nextDiff === difficultyRef.current) {
        setPendingConfirm(null)
        return
      }
      const s = stateRef.current
      if (s && !winner(s) && playerMovesRef.current > 0) {
        confirmTriggerRef.current =
          trigger ??
          (document.activeElement instanceof HTMLElement && document.activeElement !== document.body
            ? document.activeElement
            : null)
        setPendingConfirm({ kind: 'difficulty', difficulty: nextDiff })
        return
      }
      setDifficulty(nextDiff)
      difficultyRef.current = nextDiff
      if (s && winner(s)) {
        restart()
      }
    },
    [restart],
  )

  const confirmPending = useCallback(() => {
    const p = pendingConfirmRef.current
    if (!p) return
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (p.kind === 'difficulty') {
      setDifficulty(p.difficulty)
      difficultyRef.current = p.difficulty
    }
    restart()
  }, [restart])

  // Global keyboard shortcuts: Escape, U/Z Undo, H Hint, R New Game (ignoring Ctrl/Meta/Alt & typing inputs).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        if (pendingConfirmRef.current) {
          e.preventDefault()
          cancelPending()
          return
        }
        if (!chain && (selected || hintSuggestion)) {
          e.preventDefault()
          setSelected(null)
          setHintSuggestion(null)
        }
        return
      }
      if (pendingConfirmRef.current || showOverlayRef.current || e.repeat) return
      const lower = e.key.toLowerCase()
      if (lower === 'u' || lower === 'z') {
        e.preventDefault()
        handleUndo()
      } else if (lower === 'h') {
        e.preventDefault()
        handleHint()
      } else if (lower === 'r') {
        e.preventDefault()
        requestNewGame()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelPending, chain, handleHint, handleUndo, hintSuggestion, requestNewGame, selected])

  // ── Pointer + 500ms compat-click guard (AT detail === 0 passes) ──────────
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
      action()
    },
    [],
  )

  const handleCellClick = useCallback((e: ReactMouseEvent<HTMLButtonElement>, action: () => void) => {
    if (e.detail > 0 && Date.now() - lastPointerActionAtRef.current < POINTER_COMPAT_CLICK_MS) {
      return
    }
    action()
  }, [])

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const onOverlayPlayAgain = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      restart()
    },
    [blurOnPointer, restart],
  )

  const onOverlayStepUp = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>, nextTier: CheckersDifficulty) => {
      e.stopPropagation()
      if (e.detail > 0 && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) return
      blurOnPointer(e)
      setDifficulty(nextTier)
      difficultyRef.current = nextTier
      restart()
    },
    [blurOnPointer, restart],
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

  const handleGridKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>, r: number, c: number) => {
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
        setFocusCoord(next)
        const btn = boardGridRef.current?.querySelector<HTMLButtonElement>(
          `button[data-cell="${coordKey(next[0], next[1])}"]`,
        )
        btn?.focus()
        return
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.repeat) return
        e.preventDefault()
        onSquare(r, c)
      }
    },
    [onSquare],
  )

  // ── Board tactical sets ──────────────────────────────────────────────────
  const pieceCounts = state ? counts(state.board) : { r: 12, b: 12, rKings: 0, bKings: 0 }
  const capturedCounts = state ? getCapturedCounts(state.board) : { capturedByPlayer: 0, capturedByCpu: 0 }

  const activeSelectionPool = useMemo(() => {
    if (!state || !selected || over || state.turn !== PLAYER) return []
    return chain ? chain.remaining : legalMoves(state).filter((m) => coordEq(m.from, selected))
  }, [state, selected, over, chain])

  const currentStep = chain ? chain.step : 0

  const destMap = useMemo(() => {
    const map = new Map<string, boolean>() // key -> isCapture
    for (const m of activeSelectionPool) {
      if (m.path.length > currentStep) {
        const dest = m.path[currentStep]
        const isCap = m.captures.length > currentStep
        map.set(coordKey(dest[0], dest[1]), isCap)
      }
    }
    return map
  }, [activeSelectionPool, currentStep])

  const jumpTargetKeys = useMemo(
    () => getJumpTargetKeys(activeSelectionPool, currentStep),
    [activeSelectionPool, currentStep],
  )

  const forcedCapture = Boolean(state && !over && state.turn === PLAYER && (chain || hasCapture(state)))

  const forcedPieceKeys = useMemo(() => {
    if (!state || over || state.turn !== PLAYER) return new Set<string>()
    if (chain && selected) return new Set<string>([coordKey(selected[0], selected[1])])
    return getForcedCapturePieceKeys(state)
  }, [state, over, chain, selected])

  const movableKeys = useMemo(() => {
    if (!state || over || state.turn !== PLAYER || chain) return new Set<string>()
    const set = new Set<string>()
    for (const m of legalMoves(state)) set.add(coordKey(m.from[0], m.from[1]))
    return set
  }, [state, over, chain])

  const stats = [
    { label: 'Red', value: pieceCounts.r, testId: 'checkers-red-count' },
    { label: 'Blk', value: pieceCounts.b, testId: 'checkers-black-count' },
    { label: 'W-L', value: `${record.w}-${record.l}`, testId: 'checkers-wins' },
  ]

  const headerActions = (
    <button
      type="button"
      data-testid="checkers-mute-btn"
      onClick={(e) => {
        blurOnPointer(e)
        toggleMuted()
      }}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="btn-press chk-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
    >
      <SoundIcon muted={muted} />
    </button>
  )

  if (!state) {
    return (
      <div ref={rootRef} data-checkers-root className="w-full">
        <style>{CHK_STYLE}</style>
        <GameShell
          compactHeader
          readableLabels
          maxWidthClassName="max-w-[832px]"
          stats={stats}
          headerActions={headerActions}
          onNewGame={() => {}}
          newGameLabel="New"
          newGameVariant="ghost"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
        >
          <div className="grid grid-cols-1 gap-1.5 select-none lg:grid-cols-[minmax(0,468px)_minmax(0,1fr)] lg:items-start lg:gap-3">
            <div className="relative order-3 lg:order-1">
              <div
                className="mx-auto w-full max-w-[296px] rounded-2xl border-[2.5px] p-1.5 min-[390px]:max-w-[332px] sm:max-w-[368px] lg:max-w-none lg:p-2.5"
                style={{
                  backgroundColor: CHECKERS_COLORS.boardFrameBg,
                  borderColor: CHECKERS_COLORS.boardFrameBorder,
                }}
                data-testid="checkers-loading"
              >
                <div className="mb-0.5 h-[10px] sm:h-[11px]" aria-hidden="true" />
                <div className="grid grid-cols-[14px_1fr] gap-0.5">
                  <div aria-hidden="true" />
                  <div className="aspect-square w-full rounded-xl border-2" style={{ borderColor: CHECKERS_COLORS.gridBorder }} />
                </div>
              </div>
            </div>
            <div aria-hidden="true" className="contents lg:order-2 lg:flex lg:flex-col lg:gap-1.5">
              <div className="order-1 h-[52px] lg:order-2" />
              <div className="order-2 h-8 lg:order-1" />
              <div className="order-4 h-11 lg:order-3" />
            </div>
          </div>
        </GameShell>
      </div>
    )
  }

  // ── Fixed-height Status Banner Copy (0px CLS across all states) ──────────
  const endReason = over
    ? formatEndReason({
        won,
        enemyPiecesLeft: pieceCounts.b,
        playerPiecesLeft: pieceCounts.r,
      })
    : ''

  const statusBanner: { text: string; bg: string; border: string; ink: string; urgent: boolean } = over
    ? {
        text: formatEndBannerText({
          won,
          viewingBoard,
          enemyPiecesLeft: pieceCounts.b,
          playerPiecesLeft: pieceCounts.r,
        }),
        bg: won ? CHECKERS_COLORS.bannerPlayerBg : CHECKERS_COLORS.bannerCpuBg,
        border: won ? CHECKERS_COLORS.bannerPlayerBorder : CHECKERS_COLORS.bannerCpuBorder,
        ink: won ? CHECKERS_COLORS.bannerPlayerInk : CHECKERS_COLORS.bannerCpuInk,
        urgent: false,
      }
    : hintSuggestion
      ? {
          text: hintSuggestion.message,
          bg: CHECKERS_COLORS.bannerHintBg,
          border: CHECKERS_COLORS.bannerHintBorder,
          ink: CHECKERS_COLORS.bannerHintInk,
          urgent: false,
        }
      : chain
        ? {
            text: 'Multi-jump! Continue capturing',
            bg: CHECKERS_COLORS.bannerJumpBg,
            border: CHECKERS_COLORS.bannerJumpBorder,
            ink: CHECKERS_COLORS.bannerJumpInk,
            urgent: true,
          }
        : forcedCapture
          ? {
              text: 'Jump required — capture with a glowing piece!',
              bg: CHECKERS_COLORS.bannerJumpBg,
              border: CHECKERS_COLORS.bannerJumpBorder,
              ink: CHECKERS_COLORS.bannerJumpInk,
              urgent: true,
            }
          : kingBanner
            ? {
                text: kingBanner,
                bg: CHECKERS_COLORS.bannerKingBg,
                border: CHECKERS_COLORS.bannerKingBorder,
                ink: CHECKERS_COLORS.bannerKingInk,
                urgent: true,
              }
            : thinking || state.turn === CPU
              ? {
                  text: 'Computer is thinking...',
                  bg: CHECKERS_COLORS.bannerCpuBg,
                  border: CHECKERS_COLORS.bannerCpuBorder,
                  ink: CHECKERS_COLORS.bannerCpuInk,
                  urgent: false,
                }
              : selected
                ? {
                    text: `Selected ${formatCoord(selected[0], selected[1])} — choose a highlighted square`,
                    bg: CHECKERS_COLORS.bannerPlayerBg,
                    border: CHECKERS_COLORS.bannerPlayerBorder,
                    ink: CHECKERS_COLORS.bannerPlayerInk,
                    urgent: false,
                  }
                : playerMoves === 0
                  ? {
                      text: 'Your turn · Jumps required · Back row = King',
                      bg: CHECKERS_COLORS.bannerPlayerBg,
                      border: CHECKERS_COLORS.bannerPlayerBorder,
                      ink: CHECKERS_COLORS.bannerPlayerInk,
                      urgent: false,
                    }
                  : {
                      text: 'Your turn — tap a red piece to move',
                      bg: CHECKERS_COLORS.bannerPlayerBg,
                      border: CHECKERS_COLORS.bannerPlayerBorder,
                      ink: CHECKERS_COLORS.bannerPlayerInk,
                      urgent: false,
                    }

  const confirmTitle =
    pendingConfirm?.kind === 'new'
      ? 'Start a new game?'
      : pendingConfirm?.kind === 'difficulty'
        ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label} (${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].aiSummary})?`
        : ''
  const confirmYesLabel =
    pendingConfirm?.kind === 'new'
      ? 'New game'
      : pendingConfirm?.kind === 'difficulty'
        ? `Play ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}`
        : 'Confirm'

  const boardCardStyle: CSSProperties = {
    backgroundColor: CHECKERS_COLORS.boardFrameBg,
    border: `2.5px solid ${CHECKERS_COLORS.boardFrameBorder}`,
    boxShadow: `0 4px 0 ${CHECKERS_COLORS.boardShadow}`,
  }

  const nextTier = won ? nextDifficultyTier(difficulty) : null
  const modalBlocksBoard = Boolean(pendingConfirm) || showOverlay
  const canInteractBoard = !modalBlocksBoard && !over && state.turn === PLAYER && !thinking

  return (
    <div ref={rootRef} data-checkers-root data-difficulty={difficulty} className="w-full">
      <style>{CHK_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[832px]"
        stats={stats}
        headerActions={headerActions}
        onNewGame={() => requestNewGame()}
        newGameLabel="New"
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
      >
        <div className="anim-board-in grid grid-cols-1 gap-1.5 select-none lg:grid-cols-[minmax(0,468px)_minmax(0,1fr)] lg:items-start lg:gap-3">
          {/* ── LEFT COLUMN (Desktop) / MIDDLE (Mobile): 8×8 WOOD CHECKERS BOARD ── */}
          <div className="relative order-3 lg:order-1" data-testid="checkers-stage">
            {/* Post-Game Review Bar when viewing final board */}
            {over && viewingBoard && (
              <div
                data-testid="checkers-review-bar"
                className="mb-1.5 flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1.5"
                style={{
                  backgroundColor: CHECKERS_COLORS.panelBg,
                  borderColor: CHECKERS_COLORS.panelBorder,
                }}
              >
                <button
                  type="button"
                  data-testid="checkers-show-result-btn"
                  onClick={(e) => {
                    blurOnPointer(e)
                    setViewingBoard(false)
                  }}
                  className="btn-press chk-focus chk-secondary-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-colors"
                >
                  <EyeIcon />
                  <span>Show result</span>
                </button>
                <button
                  type="button"
                  data-testid="checkers-review-play-again-btn"
                  onClick={(e) => {
                    blurOnPointer(e)
                    restart()
                  }}
                  className="btn-press chk-focus chk-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold transition-colors"
                >
                  Play again
                </button>
              </div>
            )}

            <section
              aria-label="Checkers wooden board"
              className="mx-auto w-full max-w-[296px] rounded-2xl p-1.5 min-[390px]:max-w-[332px] sm:max-w-[368px] lg:max-w-none lg:p-2.5"
              style={boardCardStyle}
            >
              {/* WAI-ARIA Grid: grid -> rowgroup -> row -> columnheader / gridcell */}
              <div
                ref={boardGridRef}
                data-testid="checkers-board"
                role="grid"
                aria-label="Checkers board"
                className="flex flex-col"
              >
                {/* Column coordinate header A–H */}
                <div role="rowgroup">
                  <div role="row" className="mb-0.5 grid grid-cols-[14px_1fr] items-center gap-0.5">
                    <div role="presentation" aria-hidden="true" />
                    <div role="none" className="grid grid-cols-8 px-[2px]">
                      {COL_LABELS.map((col) => (
                        <div
                          key={col}
                          role="columnheader"
                          className="text-center text-[10px] font-extrabold leading-none sm:text-[11px]"
                          style={{ color: CHECKERS_COLORS.coordInk }}
                        >
                          {col}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Row coordinates 8–1 + 8×8 Checkerboard */}
                <div role="none" className="grid grid-cols-[14px_1fr] gap-0.5">
                  <div role="presentation" aria-hidden="true" className="grid grid-rows-8 py-[2px]">
                    {ROW_LABELS.map((rowLabel) => (
                      <div
                        key={rowLabel}
                        className="flex items-center justify-center text-[10px] font-extrabold leading-none tabular-nums sm:text-[11px]"
                        style={{ color: CHECKERS_COLORS.coordInk }}
                      >
                        {rowLabel}
                      </div>
                    ))}
                  </div>

                  <div
                    role="rowgroup"
                    className="grid aspect-square w-full grid-rows-8 overflow-hidden rounded-xl border-2"
                    style={{
                      borderColor: CHECKERS_COLORS.gridBorder,
                      backgroundColor: CHECKERS_COLORS.gridBorder,
                    }}
                  >
                    {rows.map((r) => (
                      <div key={r} role="row" className="grid grid-cols-8">
                        {cols.map((c) => {
                          const dark = isDark(r, c)
                          const cell = state.board[r][c]
                          const k = coordKey(r, c)
                          const isSel = Boolean(selected && selected[0] === r && selected[1] === c)
                          const isDest = destMap.has(k)
                          const isCaptureDest = destMap.get(k) === true
                          const isMovable = movableKeys.has(k)
                          const isForcedPiece = forcedPieceKeys.has(k)
                          const isJumpTarget = jumpTargetKeys.has(k)
                          const isLastFrom = Boolean(lastMove && lastMove.from[0] === r && lastMove.from[1] === c)
                          const isLastTo = Boolean(lastMove && lastMove.to[0] === r && lastMove.to[1] === c)
                          const isHintFrom = Boolean(hintSuggestion && coordEq(hintSuggestion.from, [r, c]))
                          const isHintTo = Boolean(hintSuggestion && coordEq(hintSuggestion.nextHop, [r, c]))
                          const justLanded = Boolean(lastLand && lastLand.row === r && lastLand.col === c && !reduced)

                          const isActionable =
                            canInteractBoard && dark && (isDest || (!chain && isMovable))

                          const isRovingTabStop = !modalBlocksBoard && focusCoord[0] === r && focusCoord[1] === c
                          const cellTabIndex = !modalBlocksBoard ? (isRovingTabStop ? 0 : -1) : -1

                          const squareBg = !dark
                            ? CHECKERS_COLORS.squareLight
                            : isDest
                              ? isCaptureDest
                                ? CHECKERS_COLORS.squareDestCapture
                                : CHECKERS_COLORS.squareDestSimple
                              : isHintTo
                                ? CHECKERS_COLORS.squareHintBg
                                : isLastFrom
                                  ? CHECKERS_COLORS.squareLastFromBg
                                  : isLastTo
                                    ? CHECKERS_COLORS.squareLastMove
                                    : CHECKERS_COLORS.squareDark

                          const squareInsetRing = isHintTo
                            ? `inset 0 0 0 2.5px ${CHECKERS_COLORS.squareHintBorder}`
                            : isDest
                              ? `inset 0 0 0 2.5px ${isCaptureDest ? CHECKERS_COLORS.squareDestCaptureDot : CHECKERS_COLORS.squareDestSimpleDot}`
                              : isLastFrom
                                ? `inset 0 0 0 2px ${CHECKERS_COLORS.squareLastFromBorder}`
                                : isLastTo
                                  ? `inset 0 0 0 2px ${CHECKERS_COLORS.squareLastMoveBorder}`
                                  : undefined

                          const ariaLabel = buildSquareAriaLabel({
                            r,
                            c,
                            cell,
                            isSelected: isSel,
                            isDest,
                            isCaptureDest,
                            isForcedPiece,
                            isJumpTarget,
                          })

                          return (
                            <button
                              key={k}
                              type="button"
                              role="gridcell"
                              data-cell={k}
                              data-coord={formatCoord(r, c)}
                              data-piece={cell ? cell.color : undefined}
                              data-king={cell?.king ? 'true' : undefined}
                              data-last-move={isLastFrom ? 'from' : isLastTo ? 'to' : undefined}
                              data-dest={isDest ? (isCaptureDest ? 'capture' : 'simple') : undefined}
                              data-forced={isForcedPiece ? 'true' : undefined}
                              data-jump-target={isJumpTarget ? 'true' : undefined}
                              data-hint={isHintFrom ? 'from' : isHintTo ? 'to' : undefined}
                              tabIndex={cellTabIndex}
                              aria-label={ariaLabel}
                              aria-selected={isSel ? 'true' : undefined}
                              aria-disabled={!isActionable ? 'true' : undefined}
                              onFocus={() => setFocusCoord([r, c])}
                              onPointerDown={(e) => handleCellPointerDown(e, k)}
                              onPointerCancel={handleCellPointerCancel}
                              onPointerUp={(e) => handleCellPointerUp(e, k, () => onSquare(r, c))}
                              onClick={(e) => handleCellClick(e, () => onSquare(r, c))}
                              onKeyDown={(e) => handleGridKeyDown(e, r, c)}
                              className={`chk-cell relative flex aspect-square w-full items-center justify-center transition-colors ${
                                isActionable ? 'chk-dark-playable cursor-pointer' : 'cursor-default'
                              }`}
                              style={{
                                backgroundColor: squareBg,
                              }}
                            >
                              {/* Decorative tactical square inset ring (kept off button inline boxShadow so :focus-visible dual halo is never overridden) */}
                              {squareInsetRing && (
                                <span
                                  aria-hidden="true"
                                  data-square-ring="true"
                                  className="pointer-events-none absolute inset-0"
                                  style={{ boxShadow: squareInsetRing }}
                                />
                              )}

                              {/* Vacated Last-Move Origin Marker (neutral slate hollow square — distinct from gold circular capture targets) */}
                              {isLastFrom && !cell && !isDest && (
                                <span
                                  aria-hidden="true"
                                  data-last-move-marker="from"
                                  className="pointer-events-none h-2.5 w-2.5 rounded-[3px]"
                                  style={{
                                    border: `2px solid ${CHECKERS_COLORS.squareLastFromMark}`,
                                  }}
                                />
                              )}

                              {/* Valid Move / Capture Landing Marker */}
                              {isDest && !cell && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none flex items-center justify-center rounded-full"
                                  style={{
                                    width: isCaptureDest ? '50%' : '36%',
                                    height: isCaptureDest ? '50%' : '36%',
                                    backgroundColor: isCaptureDest
                                      ? CHECKERS_COLORS.squareDestCaptureDot
                                      : CHECKERS_COLORS.squareDestSimpleDot,
                                    border: isCaptureDest
                                      ? `2px solid ${CHECKERS_COLORS.boardFocusOuter}`
                                      : undefined,
                                    animation: reduced ? undefined : 'chk-dot 160ms ease-out both',
                                  }}
                                />
                              )}

                              {/* Hint Destination Ring (when not already showing dest dot) */}
                              {isHintTo && !isDest && !cell && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none h-[44%] w-[44%] rounded-full"
                                  style={{
                                    border: `3px solid ${CHECKERS_COLORS.squareHintBorder}`,
                                  }}
                                />
                              )}

                              {/* Piece State Outer Rings */}
                              {cell && isJumpTarget && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-[5%] z-10 rounded-full"
                                  style={{
                                    border: `3px solid ${CHECKERS_COLORS.captureTargetRing}`,
                                    animation: reduced ? undefined : 'chk-pulse 1.1s ease-in-out infinite',
                                  }}
                                />
                              )}

                              {cell && isForcedPiece && !isSel && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-[4%] z-10 rounded-full"
                                  style={{
                                    border: `3px dashed ${CHECKERS_COLORS.forcedJumpRing}`,
                                    animation: reduced ? undefined : 'chk-pulse 1.1s ease-in-out infinite',
                                  }}
                                />
                              )}

                              {cell && isHintFrom && !isSel && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-[4%] z-10 rounded-full"
                                  style={{
                                    border: `3px solid ${CHECKERS_COLORS.hintRing}`,
                                  }}
                                />
                              )}

                              {cell && isSel && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-[4%] z-10 rounded-full"
                                  style={{
                                    border: `3px solid ${CHECKERS_COLORS.selectedRing}`,
                                  }}
                                />
                              )}

                              {cell && isMovable && !isSel && !isForcedPiece && !isHintFrom && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-[7%] rounded-full opacity-55"
                                  style={{
                                    border: `1.5px solid ${CHECKERS_COLORS.movableRing}`,
                                  }}
                                />
                              )}

                              {/* Turned-Wood Checkers Piece */}
                              {cell && (
                                <span
                                  key={justLanded && lastLand ? lastLand.key : 'static'}
                                  aria-hidden="true"
                                  className="pointer-events-none relative z-[2] block h-[80%] w-[80%]"
                                  style={
                                    justLanded && lastLand
                                      ? ({
                                          animation: 'chk-land 240ms cubic-bezier(0.34,1.1,0.64,1) both',
                                          '--chk-dx': `${lastLand.dCol * 125}%`,
                                          '--chk-dy': `${lastLand.dRow * 125}%`,
                                          filter: `drop-shadow(0 2px 2px ${CHECKERS_COLORS.pieceShadow})`,
                                        } as CSSProperties)
                                      : {
                                          transform: isSel ? 'translateY(-1.5px) scale(1.05)' : undefined,
                                          filter: `drop-shadow(0 2px 2px ${CHECKERS_COLORS.pieceShadow})`,
                                        }
                                  }
                                >
                                  <CheckerPieceSvg
                                    color={cell.color}
                                    king={cell.king}
                                    justPromoted={Boolean(justLanded && lastLand?.promoted)}
                                    reduced={reduced}
                                  />
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* UX #8 Mid-Game Confirmation Modal (role="dialog", Escape cancels, Tab trap & focus restore) */}
            {pendingConfirm && !over && (
              <div
                data-testid="checkers-confirm-backdrop"
                onClick={(e) => {
                  if (e.target === e.currentTarget) cancelPending()
                }}
                className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl p-3"
                style={{ backgroundColor: CHECKERS_COLORS.confirmScrim }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="checkers-confirm-title"
                  data-testid="checkers-confirm-dialog"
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
                  className="w-full max-w-[292px] rounded-2xl border-[3px] px-4 py-3.5 text-center"
                  style={{
                    backgroundColor: CHECKERS_COLORS.confirmBg,
                    borderColor: CHECKERS_COLORS.confirmBorder,
                    color: CHECKERS_COLORS.confirmInk,
                    boxShadow: `0 5px 0 ${CHECKERS_COLORS.boardShadow}`,
                  }}
                >
                  <p id="checkers-confirm-title" className="text-sm font-extrabold tracking-tight sm:text-base">
                    {confirmTitle}
                  </p>
                  <p className="mt-1 text-xs font-semibold" style={{ color: CHECKERS_COLORS.inkSoft }}>
                    Your current match progress will be reset.
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                      ref={confirmCancelBtnRef}
                      type="button"
                      data-testid="checkers-confirm-cancel"
                      onClick={(e) => {
                        blurOnPointer(e)
                        cancelPending()
                      }}
                      className="btn-press chk-focus chk-secondary-btn min-h-11 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm"
                    >
                      Keep playing
                    </button>
                    <button
                      ref={confirmYesBtnRef}
                      type="button"
                      data-testid="checkers-confirm-yes"
                      onClick={(e) => {
                        blurOnPointer(e)
                        confirmPending()
                      }}
                      className="btn-press chk-focus chk-primary-btn min-h-11 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold transition-colors sm:text-sm"
                    >
                      {confirmYesLabel}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* End-Game Victory / Defeat Overlay (keepSeat => boardStretchPx === 0, 400ms pointer shield) */}
            <div data-overlay-shield={overlayShielded ? 'true' : undefined}>
              <GameOverlay
                show={showOverlay && won}
                variant="win"
                tone="cozy"
                compact
                keepSeat
                title="You win!"
                testId="checkers-result-win"
              >
                <EndGameSummary
                  won
                  reduced={reduced}
                  reason={endReason}
                  difficulty={difficulty}
                  moves={playerMoves}
                  captured={capturedCounts.capturedByPlayer}
                  kings={playerKingsCrowned}
                  nextTier={nextTier}
                  onPlayAgain={onOverlayPlayAgain}
                  onStepUp={onOverlayStepUp}
                  onViewBoard={onOverlayViewBoard}
                />
              </GameOverlay>

              <GameOverlay
                show={showOverlay && !won}
                variant="lose"
                tone="cozy"
                compact
                keepSeat
                title="Computer wins"
                testId="checkers-result-lose"
              >
                <EndGameSummary
                  won={false}
                  reduced={reduced}
                  reason={endReason}
                  difficulty={difficulty}
                  moves={playerMoves}
                  captured={capturedCounts.capturedByPlayer}
                  kings={playerKingsCrowned}
                  nextTier={null}
                  onPlayAgain={onOverlayPlayAgain}
                  onStepUp={onOverlayStepUp}
                  onViewBoard={onOverlayViewBoard}
                />
              </GameOverlay>
            </div>
          </div>

          {/* ── RIGHT STRATEGY PANEL (Desktop) / TOP & BOTTOM BARS (Mobile via contents) ── */}
          <div data-testid="checkers-right-panel" className="contents lg:order-2 lg:flex lg:flex-col lg:gap-1.5">
            {/* Fixed-height Status Banner (Mobile order-2, Desktop top of right panel) */}
            <div
              aria-live={statusBanner.urgent ? 'assertive' : 'polite'}
              data-testid="checkers-status-bar"
              className="order-2 flex h-8 items-center justify-center overflow-hidden rounded-xl border-2 px-2.5 text-center text-xs font-extrabold sm:text-[13px] lg:order-1 lg:h-8 lg:px-2 lg:text-[11px]"
              style={{
                backgroundColor: statusBanner.bg,
                borderColor: statusBanner.border,
                color: statusBanner.ink,
              }}
            >
              <span
                key={statusBanner.text}
                className="truncate"
                style={reduced ? undefined : { animation: 'chk-banner-in 160ms ease-out both' }}
              >
                {statusBanner.text}
              </span>
            </div>

            {/* Difficulty 3-Tier Segmented Selector + Desktop Description */}
            <div
              className="order-1 lg:order-2 lg:rounded-2xl lg:border-2 lg:px-2.5 lg:py-1.5"
              style={{
                backgroundColor: CHECKERS_COLORS.panelBg,
                borderColor: CHECKERS_COLORS.panelBorder,
              }}
            >
              <div className="mb-1 hidden items-center justify-between lg:flex">
                <h2
                  className="text-xs font-extrabold uppercase tracking-wider"
                  style={{ color: CHECKERS_COLORS.inkDeep }}
                >
                  AI Difficulty
                </h2>
                <span className="text-xs font-bold" style={{ color: CHECKERS_COLORS.inkSoft }}>
                  {DIFFICULTY_CONFIGS[difficulty].aiSummary}
                </span>
              </div>

              <div
                className="grid grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                style={{
                  backgroundColor: CHECKERS_COLORS.segmentTrackBg,
                  borderColor: CHECKERS_COLORS.segmentBorder,
                }}
                role="group"
                aria-label="Difficulty"
                data-testid="checkers-difficulty-group"
              >
                {DIFFICULTIES.map((d) => {
                  const cfg = DIFFICULTY_CONFIGS[d]
                  const active = difficulty === d
                  return (
                    <button
                      key={d}
                      type="button"
                      data-testid={`checkers-diff-${d}`}
                      title={cfg.description}
                      aria-label={`${cfg.label} — ${cfg.aiSummary}`}
                      aria-pressed={active}
                      onClick={(e) => {
                        const target = e.currentTarget
                        blurOnPointer(e)
                        requestDifficulty(d, target)
                      }}
                      className="btn-press chk-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors"
                      style={{
                        backgroundColor: active
                          ? CHECKERS_COLORS.segmentActiveBg
                          : CHECKERS_COLORS.segmentInactiveBg,
                        color: active
                          ? CHECKERS_COLORS.segmentActiveInk
                          : CHECKERS_COLORS.segmentInactiveInk,
                        border: active
                          ? `2px solid ${CHECKERS_COLORS.segmentActiveBg}`
                          : `1.5px solid ${CHECKERS_COLORS.segmentBorder}`,
                      }}
                    >
                      <span className="text-xs font-extrabold">{cfg.label}</span>
                      <span className="text-[10px] font-bold leading-none">{cfg.shortSummary}</span>
                    </button>
                  )
                })}
              </div>

              <p
                className="mt-1 hidden text-[11px] font-semibold leading-snug lg:block"
                style={{ color: CHECKERS_COLORS.inkSoft }}
              >
                {DIFFICULTY_CONFIGS[difficulty].description}
              </p>
            </div>

            {/* Tactical Actions (Undo / Hint) + Compact Mobile Captured Pill */}
            <div
              data-testid="checkers-action-bar"
              className="order-4 grid grid-cols-[1fr_1fr_auto] items-center gap-1.5 lg:order-3 lg:grid-cols-2 lg:gap-2"
            >
              <button
                type="button"
                data-testid="checkers-undo-btn"
                disabled={!canUndo}
                onClick={(e) => {
                  blurOnPointer(e)
                  handleUndo()
                }}
                aria-label="Undo last turn (U)"
                className={`${canUndo ? 'btn-press ' : ''}chk-focus chk-secondary-btn chk-tool-btn inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors sm:text-sm`}
              >
                <UndoIcon />
                <span>Undo</span>
              </button>

              <button
                type="button"
                data-testid="checkers-hint-btn"
                disabled={!canHint}
                onClick={(e) => {
                  blurOnPointer(e)
                  handleHint()
                }}
                aria-label="Show best move hint (H)"
                className={`${canHint ? 'btn-press ' : ''}chk-focus chk-secondary-btn chk-tool-btn inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors sm:text-sm`}
              >
                <HintIcon />
                <span>Hint</span>
              </button>

              {/* Mobile-only compact captured pieces pill (fits on same 44px row, unambiguous Cap/Lost labels) */}
              <div
                data-testid="checkers-captured-mobile"
                className="flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-2.5 text-[11px] font-extrabold tabular-nums sm:text-xs lg:hidden"
                style={{
                  backgroundColor: CHECKERS_COLORS.panelBg,
                  borderColor: CHECKERS_COLORS.panelBorder,
                  color: CHECKERS_COLORS.inkDeep,
                }}
                title="Captured by you · Lost to computer"
                aria-label={`Captured pieces: you captured ${capturedCounts.capturedByPlayer}, computer captured ${capturedCounts.capturedByCpu}`}
              >
                <span style={{ color: CHECKERS_COLORS.redStatInk }}>
                  Cap {capturedCounts.capturedByPlayer}
                </span>
                <span aria-hidden="true" style={{ color: CHECKERS_COLORS.inkSoft }}>
                  ·
                </span>
                <span style={{ color: CHECKERS_COLORS.blackStatInk }}>
                  Lost {capturedCounts.capturedByCpu}
                </span>
              </div>
            </div>

            {/* Desktop Captured Pieces Visual Tray & King Tracker */}
            <div
              data-testid="checkers-captured-tray"
              className="hidden flex-col gap-1.5 rounded-2xl border-2 px-2.5 py-1.5 lg:order-4 lg:flex"
              style={{
                backgroundColor: CHECKERS_COLORS.panelBg,
                borderColor: CHECKERS_COLORS.panelBorder,
              }}
            >
              <div className="flex items-center justify-between gap-1.5">
                <h2
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: CHECKERS_COLORS.inkDeep }}
                >
                  Captured
                </h2>
                <span
                  data-testid="checkers-active-kings"
                  className="text-[11px] font-bold tabular-nums whitespace-nowrap"
                  style={{ color: CHECKERS_COLORS.inkSoft }}
                >
                  Active kings: {pieceCounts.rKings}R · {pieceCounts.bKings}B
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                    <span style={{ color: CHECKERS_COLORS.inkDeep }}>You</span>
                    <span className="tabular-nums" style={{ color: CHECKERS_COLORS.inkSoft }}>
                      {capturedCounts.capturedByPlayer}/12
                    </span>
                  </div>
                  <div className="flex min-h-4 flex-wrap items-center gap-1">
                    {capturedCounts.capturedByPlayer === 0 ? (
                      <span className="text-[11px] font-semibold" style={{ color: CHECKERS_COLORS.inkSoft }}>
                        None yet
                      </span>
                    ) : (
                      Array.from({ length: capturedCounts.capturedByPlayer }, (_, i) => (
                        <MiniCapturedDisc key={i} color={CPU} />
                      ))
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                    <span style={{ color: CHECKERS_COLORS.inkDeep }}>Computer</span>
                    <span className="tabular-nums" style={{ color: CHECKERS_COLORS.inkSoft }}>
                      {capturedCounts.capturedByCpu}/12
                    </span>
                  </div>
                  <div className="flex min-h-4 flex-wrap items-center gap-1">
                    {capturedCounts.capturedByCpu === 0 ? (
                      <span className="text-[11px] font-semibold" style={{ color: CHECKERS_COLORS.inkSoft }}>
                        None yet
                      </span>
                    ) : (
                      Array.from({ length: capturedCounts.capturedByCpu }, (_, i) => (
                        <MiniCapturedDisc key={i} color={PLAYER} />
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Desktop Keyboard & Rules Guide */}
            <div
              data-testid="checkers-controls-card"
              className="hidden rounded-2xl border-2 px-2.5 py-1.5 text-[11px] font-semibold leading-snug lg:order-5 lg:block"
              style={{
                backgroundColor: CHECKERS_COLORS.panelBg,
                borderColor: CHECKERS_COLORS.panelBorder,
                color: CHECKERS_COLORS.inkSoft,
              }}
            >
              <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: CHECKERS_COLORS.inkDeep }}>
                Controls &amp; Rules
              </p>
              <p className="mt-1">
                Captures are mandatory — glowing amber rings mark pieces that must jump. Reach the back row to crown a King.
              </p>
              <p className="mt-1">
                Keys: Arrows navigate · Enter/Space selects · U undo · H hint · R new game.
              </p>
            </div>
          </div>
        </div>
      </GameShell>
    </div>
  )
}

// ── End-Game Summary inside GameOverlay (0 duplicate New Game button) ────────

function EndGameSummary({
  won,
  reduced,
  reason,
  difficulty,
  moves,
  captured,
  kings,
  nextTier,
  onPlayAgain,
  onStepUp,
  onViewBoard,
}: {
  won: boolean
  reduced: boolean
  reason: string
  difficulty: CheckersDifficulty
  moves: number
  captured: number
  kings: number
  nextTier: CheckersDifficulty | null
  onPlayAgain: (e: ReactMouseEvent<HTMLButtonElement>) => void
  onStepUp: (e: ReactMouseEvent<HTMLButtonElement>, next: CheckersDifficulty) => void
  onViewBoard: (e: ReactMouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <div className="flex w-full flex-col items-center gap-1">
      {won && <VictoryCrestSvg reduced={reduced} />}

      <p data-testid="checkers-end-reason" className="text-[11px] font-bold leading-tight" style={{ color: CHECKERS_COLORS.inkDeep }}>
        {reason} · {DIFFICULTY_CONFIGS[difficulty].label}
      </p>

      <div data-testid="checkers-end-stats" className="grid w-full grid-cols-3 gap-1.5">
        <div
          className="rounded-lg border px-1.5 py-1 text-center"
          style={{
            backgroundColor: CHECKERS_COLORS.overlayStatBg,
            borderColor: CHECKERS_COLORS.overlayStatBorder,
            color: CHECKERS_COLORS.inkDeep,
          }}
        >
          <div className="text-[10px] font-bold uppercase" style={{ color: CHECKERS_COLORS.inkSoft }}>
            Moves
          </div>
          <div className="text-sm font-extrabold tabular-nums" data-testid="checkers-end-moves">
            {moves}
          </div>
        </div>

        <div
          className="rounded-lg border px-1.5 py-1 text-center"
          style={{
            backgroundColor: CHECKERS_COLORS.overlayStatBg,
            borderColor: CHECKERS_COLORS.overlayStatBorder,
            color: CHECKERS_COLORS.inkDeep,
          }}
        >
          <div className="text-[10px] font-bold uppercase" style={{ color: CHECKERS_COLORS.inkSoft }}>
            Captured
          </div>
          <div className="text-sm font-extrabold tabular-nums" data-testid="checkers-end-captured">
            {captured}
          </div>
        </div>

        <div
          className="rounded-lg border px-1.5 py-1 text-center"
          style={{
            backgroundColor: CHECKERS_COLORS.overlayStatBg,
            borderColor: CHECKERS_COLORS.overlayStatBorder,
            color: CHECKERS_COLORS.inkDeep,
          }}
          title="Total Kings you crowned this match"
        >
          <div className="text-[10px] font-bold uppercase" style={{ color: CHECKERS_COLORS.inkSoft }}>
            Crowned
          </div>
          <div className="text-sm font-extrabold tabular-nums" data-testid="checkers-end-kings">
            {kings}
          </div>
        </div>
      </div>

      <div className="flex w-full items-center justify-center gap-1.5">
        <button
          type="button"
          data-testid="checkers-play-again-btn"
          onClick={onPlayAgain}
          className="btn-press chk-focus chk-primary-btn inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
        >
          Play again
        </button>

        {nextTier && (
          <button
            type="button"
            data-testid={`checkers-try-${nextTier}-btn`}
            onClick={(e) => onStepUp(e, nextTier)}
            className="btn-press chk-focus chk-sage-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
          >
            <StepUpIcon />
            <span>Try {DIFFICULTY_CONFIGS[nextTier].label}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="checkers-view-board-btn"
          onClick={onViewBoard}
          className="btn-press chk-focus chk-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
        >
          <EyeIcon />
          <span>View board</span>
        </button>
      </div>
    </div>
  )
}
