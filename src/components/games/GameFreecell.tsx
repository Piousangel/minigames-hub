'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import {
  type Card,
  type State,
  type Suit,
  SUITS,
  autoToFoundations,
  cascadeToCascade,
  cascadeToFoundation,
  createGame,
  foundationCardCount,
  freeCellToCascade,
  freeCellToFoundation,
  maxSupermove,
  suitIndex,
} from '@/lib/games/freecell/engine'
import {
  DESKTOP_CASCADE_LAYOUT,
  DOUBLE_TAP_MS,
  FREECELL_COLORS,
  MAX_UNDO_HISTORY,
  MOBILE_CASCADE_LAYOUT,
  OVERLAY_SHIELD_MS,
  SCORE_DELTA_MS,
  computeCascadeHeightPx,
  computeCascadeStepPx,
  computeGardenScore,
  computeHint,
  computeScoreBreakdown,
  findSmartMove,
  formatCardName,
  formatTime,
  freshDealNumber,
  getLegalTargets,
  getSupermoveCapacity,
  isAutoFinishReady,
  isDeadlocked,
  movableRunLength,
  rankLabel,
  suitColor,
  suitName,
  toSpecificFreeCell,
  type DeckColorMode,
  type HintMove,
  type MoveSource,
  type Selection,
} from '@/lib/games/freecell/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { loadStats, recordResult, type GameStats } from '@/lib/gameStats'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameOverlay } from '@/components/game-shell'

type PendingConfirm = { kind: 'new' } | { kind: 'replay' } | null
type InputModality = 'pointer' | 'keyboard'

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

// Component-scoped Botanical Conservatory Card Table CSS (0 hardcoded hex/rgba, 0 globals.css edits).
const FC_STYLE = `
@keyframes fc-delta-pop {
  0%   { transform: translateY(4px) scale(0.92); opacity: 0; }
  20%  { transform: translateY(0) scale(1); opacity: 1; }
  80%  { transform: translateY(-2px) scale(1); opacity: 1; }
  100% { transform: translateY(-4px) scale(0.96); opacity: 0; }
}
@keyframes fc-hint-pulse {
  0%, 100% { box-shadow: 0 0 0 2.5px ${FREECELL_COLORS.hintRing}, 0 0 0 4px ${FREECELL_COLORS.selectedOuter}; }
  50%      { box-shadow: 0 0 0 3.5px ${FREECELL_COLORS.hintRing}, 0 0 0 5px ${FREECELL_COLORS.selectedOuter}; }
}
main[data-world="garden"]:has([data-freecell-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (max-width: 639px) {
  main[data-world="garden"] [data-garden-board]:has([data-freecell-root]) {
    padding-inline: 0.25rem;
  }
}
[data-freecell-root] {
  --fc-col-gap: 2px;
  --fc-mid-gap: 4px;
  --fc-card-h: ${MOBILE_CASCADE_LAYOUT.cardHeightPx}px;
  --fc-tableau-min: 202px;
}
[data-freecell-root] .fc-cascade-col {
  --fc-col-step: var(--fc-col-step-sm);
  min-height: var(--fc-col-h-sm);
}
@media (min-width: 640px) {
  [data-freecell-root] {
    --fc-col-gap: 7px;
    --fc-mid-gap: 12px;
    --fc-card-h: ${DESKTOP_CASCADE_LAYOUT.cardHeightPx}px;
    --fc-tableau-min: 252px;
  }
  [data-freecell-root] .fc-cascade-col {
    --fc-col-step: var(--fc-col-step-lg);
    min-height: var(--fc-col-h-lg);
  }
}
[data-freecell-root] .fc-grid-9 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)) var(--fc-mid-gap) repeat(4, minmax(0, 1fr));
  column-gap: var(--fc-col-gap);
}
[data-freecell-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-freecell-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-freecell-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-freecell-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-freecell-root] [data-testid="game-shell-header"] button {
  border-color: ${FREECELL_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${FREECELL_COLORS.pillBg};
  color: ${FREECELL_COLORS.inkDeep};
}
[data-freecell-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 6px;
  padding-block: 0;
  font-size: 0.75rem;
  line-height: 1.1;
  width: 68px;
}
[data-freecell-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${FREECELL_COLORS.inkSoft};
}
[data-freecell-root] [data-testid="game-shell-stats"] > div > span:last-child {
  color: ${FREECELL_COLORS.statAccentInk};
}
[data-freecell-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 68px;
  height: 2.75rem;
  padding-inline: 10px;
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
  background-color: ${FREECELL_COLORS.primaryBtnBg};
  border-color: ${FREECELL_COLORS.primaryBtnShadow};
  color: ${FREECELL_COLORS.primaryBtnInk};
}
@media (min-width: 640px) {
  [data-freecell-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-freecell-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-freecell-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-freecell-root] [data-testid="game-shell-stats"] > div {
    width: 92px;
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-freecell-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-freecell-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 96px;
    padding-inline: 14px;
    font-size: 0.8125rem;
  }
}
[data-freecell-root] .fc-focus:focus-visible,
[data-freecell-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${FREECELL_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-freecell-root] [data-testid="freecell-board"] .fc-focus:focus-visible {
  outline: 3px solid ${FREECELL_COLORS.boardFocusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-freecell-root] [role="dialog"] .fc-focus:focus-visible,
[data-freecell-root] [role="alertdialog"] .fc-focus:focus-visible {
  outline: 3px solid ${FREECELL_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 20;
}
[data-freecell-root] .fc-card-btn:focus-visible {
  outline: 2.5px solid ${FREECELL_COLORS.boardFocusRing};
  outline-offset: 1px;
  z-index: 30 !important;
}
[data-freecell-root] .fc-primary-btn {
  background-color: ${FREECELL_COLORS.primaryBtnBg};
  color: ${FREECELL_COLORS.primaryBtnInk};
  border: 2px solid ${FREECELL_COLORS.primaryBtnShadow};
  box-shadow: 0 2px 0 ${FREECELL_COLORS.primaryBtnShadow};
}
[data-freecell-root] .fc-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-freecell-root] .fc-forest-btn {
  background-color: ${FREECELL_COLORS.forestBtnBg};
  color: ${FREECELL_COLORS.forestBtnInk};
  border: 2px solid ${FREECELL_COLORS.forestBtnShadow};
  box-shadow: 0 2px 0 ${FREECELL_COLORS.forestBtnShadow};
}
[data-freecell-root] .fc-forest-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-freecell-root] .fc-secondary-btn {
  background-color: ${FREECELL_COLORS.secondaryBtnBg};
  color: ${FREECELL_COLORS.secondaryBtnInk};
  border: 1.5px solid ${FREECELL_COLORS.secondaryBtnBorder};
  box-shadow: 0 2px 0 ${FREECELL_COLORS.secondaryBtnBorder};
}
[data-freecell-root] .fc-secondary-btn:hover:not(:disabled) {
  background-color: ${FREECELL_COLORS.secondaryBtnHoverBg};
}
[data-freecell-root] .fc-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-freecell-root] .fc-tool-btn:disabled,
[data-freecell-root] [data-testid="game-shell-header"] button:disabled,
[data-freecell-root] [data-testid="game-shell-header"] > div:last-child button:last-child:disabled {
  opacity: 1;
  background-color: ${FREECELL_COLORS.disabledBtnBg};
  border-color: ${FREECELL_COLORS.disabledBtnBorder};
  border-width: 1.5px;
  border-style: dashed;
  color: ${FREECELL_COLORS.disabledBtnInk};
  box-shadow: none;
  transform: none !important;
  transition: none;
  cursor: not-allowed;
}
[data-freecell-root] .fc-hint-active {
  animation: fc-hint-pulse 1.2s ease-in-out infinite;
}
[data-freecell-root] .fc-delta-pill {
  animation: fc-delta-pop ${SCORE_DELTA_MS}ms ease-out forwards;
}
[data-freecell-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: auto !important;
}
[data-freecell-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel],
[data-freecell-root][data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel] * {
  pointer-events: none !important;
}
[data-freecell-root] [role="alertdialog"] {
  z-index: 40;
  background-color: ${FREECELL_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-freecell-root] [data-overlay-panel] {
  width: 100%;
  max-width: 344px;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.375rem;
  padding: 0.75rem 0.875rem;
}
[data-freecell-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-freecell-root] [data-testid="overlay-goal-hint"] {
  color: ${FREECELL_COLORS.overlayGoalInk};
}
[data-freecell-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${FREECELL_COLORS.disabledBtnBg} !important;
  border-color: ${FREECELL_COLORS.disabledBtnBorder} !important;
  color: ${FREECELL_COLORS.disabledBtnInk} !important;
  cursor: not-allowed;
}
[data-freecell-root] [data-testid="overlay-leaderboard"]:hover,
[data-freecell-root] [data-testid="overlay-support"]:hover,
[data-freecell-root] [data-testid="overlay-submit-rename"]:hover,
[data-freecell-root] [data-testid="overlay-rank"],
[data-freecell-root] [role="alertdialog"] .text-garden-danger-text {
  color: ${FREECELL_COLORS.statAccentInk} !important;
}
[data-freecell-root] [data-testid="overlay-submit-done"] {
  color: ${FREECELL_COLORS.deltaInk} !important;
}
[data-freecell-root] [data-testid="overlay-next-game"],
[data-freecell-root] [data-testid="overlay-leaderboard"],
[data-freecell-root] [data-testid="overlay-support"] {
  min-height: 44px;
  padding-inline: 8px;
}
[data-freecell-root] > div > p {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${FREECELL_COLORS.inkSoft};
}
@media (prefers-reduced-motion: reduce) {
  [data-freecell-root] *,
  [data-freecell-root] *::before,
  [data-freecell-root] *::after {
    animation: none !important;
    transition: none !important;
  }
  [data-freecell-root] .btn-press:active,
  [data-freecell-root] .fc-primary-btn:active,
  [data-freecell-root] .fc-forest-btn:active,
  [data-freecell-root] .fc-secondary-btn:active,
  [data-freecell-root] .fc-card-btn {
    transform: none !important;
  }
  [data-freecell-root] [role="alertdialog"] > canvas {
    display: none !important;
  }
}
`

// ── Custom Flat Inline SVG Icons (0 OS emojis) ───────────────────────────────

const SUIT_PATHS: Record<Suit, string> = {
  H: 'M12 21.2C6.2 16.4 2.5 13 2.5 8.6c0-3 2.3-5.2 5.1-5.2 1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.2 5.1 5.2 0 4.4-3.7 7.8-9.5 12.6z',
  D: 'M12 1.8L20.2 12 12 22.2 3.8 12z',
  S: 'M12 2.2c-3.6 4.1-8.6 7.3-8.6 11.4 0 2.6 2 4.5 4.5 4.5 1.4 0 2.6-.6 3.3-1.5-.3 2-1.2 3.6-2.8 4.8h7.2c-1.6-1.2-2.5-2.8-2.8-4.8.7.9 1.9 1.5 3.3 1.5 2.5 0 4.5-1.9 4.5-4.5 0-4.1-5-7.3-8.6-11.4z',
  C: 'M12 2.6a4.4 4.4 0 0 1 3.9 6.5 4.4 4.4 0 1 1-2.6 6.7c.2 2.2 1.1 3.9 2.8 5.3H7.9c1.7-1.4 2.6-3.1 2.8-5.3a4.4 4.4 0 1 1-2.6-6.7A4.4 4.4 0 0 1 12 2.6z',
}

function SuitSvg({ suit, className, style }: { suit: Suit; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} style={style}>
      <path d={SUIT_PATHS[suit]} fill="currentColor" />
    </svg>
  )
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16 9l5 6M21 9l-5 6"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

function PauseIcon({ paused }: { paused: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      {paused ? (
        <path d="M7 5.5L19 12L7 18.5V5.5Z" fill="currentColor" />
      ) : (
        <>
          <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
          <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M9 14L4 9l5-5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 9h10.5a5.5 5.5 0 1 1 0 11H11" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function HintIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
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

function FinishIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M12 3l2.2 5.4L20 9l-4.4 3.8 1.4 5.7L12 15.4 7 18.5l1.4-5.7L4 9l5.8-.6L12 3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

function ReplayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 4.5v4.2h4.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function DeckModeIcon({ fourColor }: { fourColor: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <circle cx="4.5" cy="4.5" r="2.7" fill={FREECELL_COLORS.suitSpade} />
      <circle cx="11.5" cy="4.5" r="2.7" fill={FREECELL_COLORS.suitHeart} />
      <circle cx="4.5" cy="11.5" r="2.7" fill={fourColor ? FREECELL_COLORS.suitDiamond4 : FREECELL_COLORS.suitDiamond2} />
      <circle cx="11.5" cy="11.5" r="2.7" fill={fourColor ? FREECELL_COLORS.suitClub4 : FREECELL_COLORS.suitClub2} />
    </svg>
  )
}

function FreeSlotGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4 sm:h-6 sm:w-6">
      <path
        d="M12 4.5L19.5 12L12 19.5L4.5 12L12 4.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  )
}

function EmptyCascadeGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4 sm:h-6 sm:w-6">
      <path
        d="M12 5v14M7 10c2.2 0 5-1.2 5-5M17 10c-2.2 0-5-1.2-5-5M7 15c2.2 0 5-1.2 5-4M17 15c-2.2 0-5-1.2-5-4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Botanical Court Badge for J / Q / K — crown + conservatory petals + crisp suit-ink crest. */
function BotanicalCourtBadge({ rank, ink }: { rank: 11 | 12 | 13; ink: string }) {
  const rankChar = rank === 11 ? 'J' : rank === 12 ? 'Q' : 'K'
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false" className="h-[24px] w-[24px] shrink-0 sm:h-[38px] sm:w-[38px]">
      <rect
        x="2.5"
        y="2.5"
        width="31"
        height="31"
        rx="5"
        fill={FREECELL_COLORS.courtAccentBg}
        stroke={FREECELL_COLORS.modalRule}
        strokeWidth="1.4"
      />
      <rect
        x="5"
        y="5"
        width="26"
        height="26"
        rx="3"
        fill="none"
        stroke={FREECELL_COLORS.courtGold}
        strokeWidth="0.9"
      />
      {rank === 11 ? (
        <>
          <path d="M12.5 26V13.5" stroke={FREECELL_COLORS.courtLeaf} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M12.5 20.5c-4 0-6.2-2.6-6.2-6.2 3.8 0 6.2 2.2 6.2 6.2Z" fill={FREECELL_COLORS.courtLeaf} />
          <path d="M12.5 16.5c0-3.6 2.3-6 5.8-6 0 3.5-2.2 6-5.8 6Z" fill={ink} />
          <path d="M8.5 26h8" stroke={ink} strokeWidth="2" strokeLinecap="round" />
          <text
            x="24"
            y="25.5"
            textAnchor="middle"
            fill={ink}
            fontSize="13.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {rankChar}
          </text>
        </>
      ) : rank === 12 ? (
        <>
          <path
            d="M8.5 11.5l3.5 3.2L15.5 8.5l3.5 6.2 3.5-3.2-1.1 7.2H9.6L8.5 11.5Z"
            fill={ink}
            stroke={FREECELL_COLORS.courtGold}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <circle cx="15.5" cy="7.5" r="1.5" fill={FREECELL_COLORS.courtGold} />
          <path d="M8.5 26.5c1.5-2.6 3.8-4.2 6.5-4.5-1.5 2.4-3.8 4-6.5 4.5Z" fill={FREECELL_COLORS.courtLeaf} />
          <text
            x="23.5"
            y="28.5"
            textAnchor="middle"
            fill={ink}
            fontSize="12.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {rankChar}
          </text>
        </>
      ) : (
        <>
          <path
            d="M8.5 17.5L7.5 9.5l4.8 3.6L16 7.5l3.7 5.6 4.8-3.6-1 8H8.5Z"
            fill={FREECELL_COLORS.courtGold}
            stroke={ink}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <rect x="8.5" y="18.2" width="15" height="2.4" rx="1.1" fill={ink} />
          <path d="M8.5 27.5c1.6-2.4 3.8-3.8 6.4-4-1.5 2.2-3.7 3.6-6.4 4Z" fill={FREECELL_COLORS.courtLeaf} />
          <text
            x="23.5"
            y="29"
            textAnchor="middle"
            fill={ink}
            fontSize="12.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {rankChar}
          </text>
        </>
      )}
    </svg>
  )
}

/** Victory laurel & crown crest (zero OS emojis). */
function VictoryCrestSvg() {
  return (
    <svg width="96" height="22" viewBox="0 0 110 26" fill="none" aria-hidden="true" className="h-5 w-24 shrink-0">
      <path d="M36 20c-8-1-14-4.5-18-10" stroke={FREECELL_COLORS.victoryLeaf} strokeWidth="2" strokeLinecap="round" />
      <path d="M30 18c-3-4-2-7.5 1-9.5 3 2 4 5.5 1 9.5Z" fill={FREECELL_COLORS.victoryLeaf} />
      <path d="M74 20c8-1 14-4.5 18-10" stroke={FREECELL_COLORS.victoryLeaf} strokeWidth="2" strokeLinecap="round" />
      <path d="M80 18c3-4 2-7.5-1-9.5-3 2-4 5.5-1 9.5Z" fill={FREECELL_COLORS.victoryLeaf} />
      <path
        d="M44 19.5L42 9l7 4.8L55 5l6 8.8 7-4.8-2 10.5H44Z"
        fill={FREECELL_COLORS.victoryGoldFill}
        stroke={FREECELL_COLORS.victoryGoldStroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect x="44.5" y="20.5" width="21" height="3" rx="1.3" fill={FREECELL_COLORS.victoryGoldFill} stroke={FREECELL_COLORS.victoryGoldStroke} strokeWidth="1.5" />
    </svg>
  )
}

/** Custom Ivory Linen Card Face: crisp top index (with tight 10 kerning), center emblem/court badge, desktop bottom-right index. */
function BotanicalCardFace({
  card,
  deckMode,
  selected,
  legalTarget,
}: {
  card: Card
  deckMode: DeckColorMode
  selected?: boolean
  legalTarget?: boolean
}) {
  const ink = suitColor(card.suit, deckMode)
  const label = rankLabel(card.rank)
  const isTen = card.rank === 10
  const isFaceOrAce = card.rank === 1 || card.rank >= 11

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[6px] border leading-none sm:rounded-[8px]"
      style={{
        background: legalTarget
          ? `linear-gradient(180deg, ${FREECELL_COLORS.legalCardBg}, ${FREECELL_COLORS.legalCardBgBottom})`
          : `linear-gradient(180deg, ${FREECELL_COLORS.cardBg}, ${FREECELL_COLORS.cardBgBottom})`,
        borderColor: selected || legalTarget ? FREECELL_COLORS.selectedOuter : FREECELL_COLORS.cardBorder,
        color: ink,
        boxShadow: `inset 0 1px 0 ${FREECELL_COLORS.cardInnerLine}, 0 2px 3px ${FREECELL_COLORS.cardShadow}`,
      }}
    >
      {/* Top-left rank + suit index (always fully visible even in compressed cascades) */}
      <div className="flex items-center justify-between px-[3px] pt-[1.5px] sm:px-1.5 sm:pt-[3px]">
        <span
          className={`inline-flex items-center leading-none ${isFaceOrAce ? 'font-black' : 'font-extrabold'} ${
            isTen
              ? 'text-[11px] tracking-[-0.09em] sm:text-[14px] sm:tracking-[-0.06em]'
              : 'text-[12px] tracking-[-0.02em] sm:text-[15px]'
          }`}
        >
          <span>{label}</span>
          <SuitSvg suit={card.suit} className="ml-[1px] h-[10px] w-[10px] shrink-0 sm:ml-[2px] sm:h-[13px] sm:w-[13px]" />
        </span>
        {legalTarget && (
          <span
            aria-hidden="true"
            className="h-[6px] w-[6px] rotate-45 rounded-[1px] sm:h-[7px] sm:w-[7px]"
            style={{ backgroundColor: FREECELL_COLORS.courtGold }}
          />
        )}
      </div>

      {/* Center botanical court badge (J/Q/K) or large SVG suit emblem */}
      <div className="pointer-events-none flex flex-1 items-center justify-center">
        {card.rank >= 11 ? (
          <BotanicalCourtBadge rank={card.rank as 11 | 12 | 13} ink={ink} />
        ) : (
          <SuitSvg suit={card.suit} className="h-[19px] w-[19px] sm:h-[28px] sm:w-[28px]" />
        )}
      </div>

      {/* Desktop bottom-right inverted mini index */}
      <div className="pointer-events-none hidden items-center justify-end px-1.5 pb-0.5 sm:flex">
        <span
          className={`inline-flex rotate-180 items-center font-bold leading-none ${
            isTen ? 'text-[11px] tracking-[-0.07em]' : 'text-[12px]'
          }`}
        >
          <span>{label}</span>
          <SuitSvg suit={card.suit} className="ml-[1px] h-[10px] w-[10px] shrink-0" />
        </span>
      </div>
    </div>
  )
}

export function GameFreecell({ storageKey }: { storageKey: string }) {
  // SSR safety: build deterministic deal on client mount (never Date/random in render).
  const [state, setState] = useState<State | null>(null)
  const [dealNumber, setDealNumber] = useState<number>(0)
  const [history, setHistory] = useState<State[]>([])
  const [sel, setSel] = useState<Selection>(null)
  const [hintMove, setHintMove] = useState<HintMove | null>(null)
  const [statusNote, setStatusNote] = useState<string | null>(null)
  const [deckMode, setDeckMode] = useState<DeckColorMode>('2-color')
  const [best, setBest] = useState(0)
  const [personalStats, setPersonalStats] = useState<GameStats>({ plays: 0, wins: 0 })
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [scoreDelta, setScoreDelta] = useState<{ id: number; amount: number } | null>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef<State | null>(null)
  const dealNumberRef = useRef<number>(0)
  const bestRef = useRef(0)
  const prevOverRef = useRef(false)
  const accumulatedMsRef = useRef(0)
  const tickStartRef = useRef<number | null>(null)
  const pausedRef = useRef(false)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const overlayGuardRef = useRef(false)
  const overlayGuardTimerRef = useRef<number | null>(null)
  const deltaTimerRef = useRef<number | null>(null)
  const focusTimerRef = useRef<number | null>(null)
  const deltaSeqRef = useRef(0)
  const lastTapRef = useRef<{ key: string; at: number } | null>(null)
  const lastModalityRef = useRef<InputModality>('pointer')
  const modalTriggerRef = useRef<HTMLElement | null>(null)
  const pauseModalRef = useRef<HTMLDivElement>(null)
  const confirmModalRef = useRef<HTMLDivElement>(null)
  const cancelConfirmBtnRef = useRef<HTMLButtonElement>(null)
  const resumeBtnRef = useRef<HTMLButtonElement>(null)
  const slug = storageKey.replace(/^best:/, '')

  useIdleWarm(warm, !muted, { timeout: 2000, fallbackMs: 1200 })

  const clearOverlayGuard = useCallback(() => {
    if (overlayGuardTimerRef.current !== null) {
      window.clearTimeout(overlayGuardTimerRef.current)
      overlayGuardTimerRef.current = null
    }
    overlayGuardRef.current = false
    setOverlayGuard(false)
  }, [])

  const armOverlayGuard = useCallback(() => {
    clearOverlayGuard()
    overlayGuardRef.current = true
    setOverlayGuard(true)
    overlayGuardTimerRef.current = window.setTimeout(() => {
      overlayGuardTimerRef.current = null
      overlayGuardRef.current = false
      setOverlayGuard(false)
    }, OVERLAY_SHIELD_MS)
  }, [clearOverlayGuard])

  const clearDelta = useCallback(() => {
    if (deltaTimerRef.current !== null) {
      window.clearTimeout(deltaTimerRef.current)
      deltaTimerRef.current = null
    }
    setScoreDelta(null)
  }, [])

  const showScoreDelta = useCallback(
    (amount: number) => {
      if (amount <= 0 || reducedRef.current) return
      clearDelta()
      const id = ++deltaSeqRef.current
      setScoreDelta({ id, amount })
      deltaTimerRef.current = window.setTimeout(() => {
        deltaTimerRef.current = null
        setScoreDelta(null)
      }, SCORE_DELTA_MS)
    },
    [clearDelta, reducedRef],
  )

  const clearFocusTimer = useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = null
    }
  }, [])

  const syncElapsedNow = useCallback((): number => {
    const runningMs = tickStartRef.current !== null ? Math.max(0, Date.now() - tickStartRef.current) : 0
    const sec = Math.floor((accumulatedMsRef.current + runningMs) / 1000)
    setElapsed(sec)
    return sec
  }, [])

  const freezeElapsed = useCallback((): number => {
    if (tickStartRef.current !== null) {
      accumulatedMsRef.current += Math.max(0, Date.now() - tickStartRef.current)
      tickStartRef.current = null
    }
    const sec = Math.floor(accumulatedMsRef.current / 1000)
    setElapsed(sec)
    return sec
  }, [])

  const resetElapsed = useCallback(() => {
    accumulatedMsRef.current = 0
    tickStartRef.current = null
    setElapsed(0)
  }, [])

  const commit = useCallback((next: State) => {
    stateRef.current = next
    setState(next)
  }, [])

  const startDeal = useCallback(
    (seed: number) => {
      clearOverlayGuard()
      clearDelta()
      resetElapsed()
      prevOverRef.current = false
      pausedRef.current = false
      pendingConfirmRef.current = null
      lastTapRef.current = null
      dealNumberRef.current = seed
      setDealNumber(seed)
      setPaused(false)
      setPendingConfirm(null)
      setHistory([])
      setSel(null)
      setHintMove(null)
      setStatusNote(null)
      commit(createGame(seed))
    },
    [clearOverlayGuard, clearDelta, resetElapsed, commit],
  )

  // Bootstrap (client only).
  useEffect(() => {
    let loadedBest = 0
    try {
    const stored = Number(localStorage.getItem(storageKey))
      loadedBest = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0
    } catch {
      loadedBest = 0
    }
    bestRef.current = loadedBest
    setBest(loadedBest)
    const initialDeal = freshDealNumber()
    dealNumberRef.current = initialDeal
    setDealNumber(initialDeal)
    prevOverRef.current = false
    accumulatedMsRef.current = 0
    tickStartRef.current = null
    setHistory([])
    setSel(null)
    setElapsed(0)
    commit(createGame(initialDeal))
  }, [storageKey, commit])

  // Load personal cumulative FreeCell stats on mount (compatible with stats:freecell).
  useEffect(() => {
    setPersonalStats(loadStats(slug))
  }, [slug])

  // Cleanup timers on unmount.
  useEffect(() => {
    return () => {
      if (overlayGuardTimerRef.current !== null) window.clearTimeout(overlayGuardTimerRef.current)
      if (deltaTimerRef.current !== null) window.clearTimeout(deltaTimerRef.current)
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
    }
  }, [])

  // Independent 1-second timer: starts on first move (moves > 0), stops on pause/confirm/win/blur/hidden.
  // Dependency is ONLY `timerActive` (never `[state]`), so rapid moves never reset the interval!
  const timerActive = Boolean(state && state.status === 'playing' && state.moves > 0 && !paused && !pendingConfirm)
  useEffect(() => {
    if (!timerActive) {
      freezeElapsed()
      return
    }
    if (tickStartRef.current === null) {
      tickStartRef.current = Date.now()
    }
    const id = window.setInterval(() => {
      syncElapsedNow()
    }, 1000)
    return () => {
      window.clearInterval(id)
      freezeElapsed()
    }
  }, [timerActive, syncElapsedNow, freezeElapsed])

  // Auto-pause on window blur or tab hidden; stay Paused when returning!
  useEffect(() => {
    const autoPause = () => {
      const s = stateRef.current
      if (!s || s.status !== 'playing' || s.moves === 0) return
      if (pausedRef.current || pendingConfirmRef.current) return
      freezeElapsed()
      pausedRef.current = true
      modalTriggerRef.current = null
      setPaused(true)
    }
    const onVisibilityChange = () => {
      if (document.hidden) autoPause()
    }
    window.addEventListener('blur', autoPause)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('blur', autoPause)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [freezeElapsed])

  const persistWin = useCallback(
    (next: State, finalElapsedSec: number) => {
      const s = computeGardenScore(next, finalElapsedSec)
      let prev = bestRef.current
      try {
      const stored = Number(localStorage.getItem(storageKey))
        prev = Math.max(prev, Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0)
      } catch {
        // storage unavailable
      }
      if (s > prev) {
        try {
          localStorage.setItem(storageKey, String(s)) // PLAIN NUMBER — leaderboard reads Number()
        } catch {
          /* storage unavailable */
        }
        bestRef.current = s
        setBest(s)
      }
      // FreeCell has no hard "lose": we only record an actual win.
      const nextStats = recordResult(slug, { won: true })
      setPersonalStats(nextStats)
    },
    [storageKey, slug],
  )

  /** Apply a computed next-state. Same ref => illegal => error + deselect. */
  const apply = useCallback(
    (next: State, forced?: 'move' | 'match' | 'flip'): boolean => {
      const prev = stateRef.current
      if (!prev || pausedRef.current || pendingConfirmRef.current) return false
      if (next === prev) {
        play('error')
        setSel(null)
        return false
      }
      const prevFound = foundationCardCount(prev)
      const nextFound = foundationCardCount(next)

      setHistory((h) => {
        const appended = [...h, prev]
        return appended.length > MAX_UNDO_HISTORY ? appended.slice(appended.length - MAX_UNDO_HISTORY) : appended
      })
      commit(next)
      setSel(null)
      setHintMove(null)
      setStatusNote(null)

      const wonNow = next.status === 'won' && !prevOverRef.current
      if (!wonNow) {
        if (nextFound > prevFound) {
          showScoreDelta((nextFound - prevFound) * 100)
          play(forced ?? 'match')
        } else {
          play(forced ?? 'move')
        }
      } else {
        clearDelta()
        const finalSec = freezeElapsed()
        prevOverRef.current = true
        armOverlayGuard()
        play('win')
        persistWin(next, finalSec)
      }
      return true
    },
    [commit, play, persistWin, showScoreDelta, clearDelta, freezeElapsed, armOverlayGuard],
  )

  const undo = useCallback(() => {
    if (pausedRef.current || pendingConfirmRef.current) return
    setHistory((h) => {
      if (h.length === 0) return h
      const prev = h[h.length - 1]
      commit(prev)
      prevOverRef.current = prev.status === 'won'
      setSel(null)
      setHintMove(null)
      setStatusNote(null)
      play('flip')
      return h.slice(0, -1)
    })
  }, [commit, play])

  const doAutoFinish = useCallback(() => {
    const s = stateRef.current
    if (!s || pausedRef.current || pendingConfirmRef.current) return
    if (!isAutoFinishReady(s)) return
    apply(autoToFoundations(s), 'match')
  }, [apply])

  const showHint = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing' || pausedRef.current || pendingConfirmRef.current) return
    const nextHint = computeHint(s)
    if (!nextHint) {
      setHintMove(null)
      setStatusNote('No legal moves left — Undo or Replay this deal.')
      play('error')
      return
    }
    setSel(nextHint.from)
    setHintMove(nextHint)
    setStatusNote(nextHint.reason)
    play('flip')
  }, [play])

  // ── Modal lifecycle (Pause & UX#8 Confirm) with modality-aware focus handoff & restore ──

  const closeConfirm = useCallback(
    (via: InputModality) => {
      pendingConfirmRef.current = null
      setPendingConfirm(null)
      clearFocusTimer()
      if (via === 'keyboard' && modalTriggerRef.current) {
        const target = modalTriggerRef.current
        modalTriggerRef.current = null
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null
          target.focus()
        }, 0)
      } else {
        modalTriggerRef.current = null
      }
    },
    [clearFocusTimer],
  )

  const openConfirm = useCallback(
    (kind: 'new' | 'replay', trigger: HTMLElement | null, modality: InputModality) => {
      if (overlayGuardRef.current || pendingConfirmRef.current || pausedRef.current) return
      const s = stateRef.current
      if (!s || s.moves === 0 || s.status === 'won') {
        if (kind === 'new') startDeal(freshDealNumber())
        else startDeal(dealNumberRef.current || freshDealNumber())
        return
      }
      freezeElapsed()
      lastModalityRef.current = modality
      modalTriggerRef.current = trigger
      const next: PendingConfirm = { kind }
      pendingConfirmRef.current = next
      setPendingConfirm(next)
      if (modality === 'pointer' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    },
    [startDeal, freezeElapsed],
  )

  const confirmResetAction = useCallback(() => {
    const current = pendingConfirmRef.current
    if (!current) return
    clearFocusTimer()
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    modalTriggerRef.current = null
    if (current.kind === 'new') startDeal(freshDealNumber())
    else startDeal(dealNumberRef.current || freshDealNumber())
  }, [startDeal, clearFocusTimer])

  const openPause = useCallback(
    (trigger: HTMLElement | null, modality: InputModality) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing' || pendingConfirmRef.current || pausedRef.current || overlayGuardRef.current) return
      freezeElapsed()
      lastModalityRef.current = modality
      modalTriggerRef.current = trigger
      pausedRef.current = true
      setPaused(true)
      if (modality === 'pointer' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    },
    [freezeElapsed],
  )

  const resumeFromPause = useCallback(
    (via: InputModality) => {
      pausedRef.current = false
      setPaused(false)
      clearFocusTimer()
      if (via === 'keyboard' && modalTriggerRef.current) {
        const target = modalTriggerRef.current
        modalTriggerRef.current = null
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null
          target.focus()
        }, 0)
      } else {
        modalTriggerRef.current = null
      }
    },
    [clearFocusTimer],
  )

  // Focus handoff when confirm or pause modal opens via keyboard.
  useEffect(() => {
    if (pendingConfirm && lastModalityRef.current === 'keyboard') {
      cancelConfirmBtnRef.current?.focus()
    }
  }, [pendingConfirm])

  useEffect(() => {
    if (paused && !pendingConfirm && lastModalityRef.current === 'keyboard') {
      resumeBtnRef.current?.focus()
    }
  }, [paused, pendingConfirm])

  // Pointer focus guard on HUD buttons (keeps keyboard Tab/Enter intact while preventing mouse/touch sticky focus ring).
  const onHeaderMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button === 0 && e.target instanceof Element && e.target.closest('button')) {
      e.preventDefault()
    }
  }, [])

  const onHeaderClick = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.detail > 0 && e.target instanceof Element) {
      const btn = e.target.closest('button')
      if (btn instanceof HTMLElement) btn.blur()
    }
  }, [])

  // Global keyboard shortcuts & 3-modal Tab focus trap (never hijacks Enter/Space on buttons!).
  useEffect(() => {
    const onPointerDown = () => {
      lastModalityRef.current = 'pointer'
    }
    const onKeyDown = (e: KeyboardEvent) => {
      lastModalityRef.current = 'keyboard'

      // 1) Active modal Tab focus trap & Escape handling (covers confirm, paused, and game-over alertdialog)
      const activeModal: HTMLElement | null = pendingConfirmRef.current
        ? confirmModalRef.current
        : pausedRef.current
          ? pauseModalRef.current
          : stateRef.current?.status === 'won'
            ? (rootRef.current?.querySelector<HTMLElement>('[role="alertdialog"]') ?? null)
            : null

      if (activeModal) {
        if (e.key === 'Tab') {
          const focusables = [...activeModal.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter((el) => {
            if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false
            const style = window.getComputedStyle(el)
            return style.display !== 'none' && style.visibility !== 'hidden'
          })
          if (focusables.length > 0) {
            const first = focusables[0]
            const last = focusables[focusables.length - 1]
            const cur = document.activeElement as HTMLElement | null
            if (e.shiftKey) {
              if (!cur || !activeModal.contains(cur) || cur === first) {
                e.preventDefault()
                last.focus()
              }
            } else if (!cur || !activeModal.contains(cur) || cur === last) {
              e.preventDefault()
              first.focus()
            }
          }
          return
        }
        if (e.key === 'Escape') {
          if (pendingConfirmRef.current) {
            e.preventDefault()
            closeConfirm('keyboard')
            return
          }
          if (pausedRef.current) {
            e.preventDefault()
            resumeFromPause('keyboard')
            return
          }
        }
        return
      }

      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return

      // Never intercept Enter or Space when focus is on an interactive control (button/link/input)!
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea, [role="button"]')) {
          return
        }
        return
      }

      switch (e.key) {
        case 'z':
        case 'Z':
        case 'u':
        case 'U':
          e.preventDefault()
          undo()
          break
        case 'h':
        case 'H':
          e.preventDefault()
          showHint()
          break
        case 'a':
        case 'A':
          if (stateRef.current && isAutoFinishReady(stateRef.current)) {
            e.preventDefault()
            doAutoFinish()
          }
          break
        case 'p':
        case 'P':
          if (stateRef.current?.status === 'playing') {
            e.preventDefault()
            const pauseBtn = rootRef.current?.querySelector<HTMLElement>('[data-testid="freecell-pause-btn"]') ?? null
            openPause(pauseBtn, 'keyboard')
          }
          break
        case 'c':
        case 'C':
          e.preventDefault()
          setDeckMode((m) => (m === '2-color' ? '4-color' : '2-color'))
          break
        case 'n':
        case 'N': {
          e.preventDefault()
          const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
          openConfirm('new', trigger, 'keyboard')
          break
        }
        case 'r':
        case 'R': {
          e.preventDefault()
          const trigger = rootRef.current?.querySelector<HTMLElement>('[data-testid="freecell-replay-btn"]') ?? null
          openConfirm('replay', trigger, 'keyboard')
          break
        }
        case 'Escape':
          e.preventDefault()
          setSel(null)
          setHintMove(null)
          setStatusNote(null)
          break
      }
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [undo, showHint, doAutoFinish, openPause, openConfirm, closeConfirm, resumeFromPause])

  // ── Card & Slot Interactions ───────────────────────────────────────────────

  const runSmartMove = useCallback(
    (src: MoveSource): boolean => {
      const s = stateRef.current
      if (!s) return false
      const smart = findSmartMove(s, src)
      if (!smart) return false
      const sound = smart.to.kind === 'foundation' ? 'match' : smart.to.kind === 'free' ? 'flip' : 'move'
      return apply(smart.nextState, sound)
    },
    [apply],
  )

  const onFreeCell = useCallback(
    (cell: number) => {
      const s = stateRef.current
      if (!s || pausedRef.current || pendingConfirmRef.current) return
      const now = Date.now()
      const tapKey = `free:${cell}`

      if (!sel) {
        if (s.freeCells[cell]) {
          setSel({ kind: 'free', cell })
          setHintMove(null)
          lastTapRef.current = { key: tapKey, at: now }
        }
        return
      }

      if (sel.kind === 'free') {
        if (sel.cell === cell) {
          // Quick second tap on same free-cell card -> smart-move! Slow second tap -> deselect.
          if (lastTapRef.current && lastTapRef.current.key === tapKey && now - lastTapRef.current.at < DOUBLE_TAP_MS) {
            lastTapRef.current = null
            if (!runSmartMove({ kind: 'free', cell })) setSel(null)
          } else {
            lastTapRef.current = null
            setSel(null)
          }
          return
        }
        if (s.freeCells[cell]) {
          setSel({ kind: 'free', cell })
          lastTapRef.current = { key: tapKey, at: now }
        } else {
          setSel(null)
        }
        return
      }

      // Cascade top card selected -> place into THIS EXACT clicked empty FreeCell index!
      const col = sel.col
      const isTop = sel.index === s.cascades[col].length - 1
      if (isTop && s.freeCells[cell] === null) {
        apply(toSpecificFreeCell(s, col, cell), 'flip')
      } else if (s.freeCells[cell]) {
        // Switching selection to an occupied free cell feels much nicer than throwing an error.
        setSel({ kind: 'free', cell })
        lastTapRef.current = { key: tapKey, at: now }
      } else {
        play('error')
        setSel(null)
      }
    },
    [apply, sel, play, runSmartMove],
  )

  const onFreeCellDouble = useCallback(
    (cell: number) => {
      const s = stateRef.current
      if (!s || !s.freeCells[cell] || pausedRef.current || pendingConfirmRef.current) return
      lastTapRef.current = null
      runSmartMove({ kind: 'free', cell })
    },
    [runSmartMove],
  )

  const onFoundation = useCallback(
    (fi: number) => {
      const s = stateRef.current
      if (!s || !sel || pausedRef.current || pendingConfirmRef.current) {
        if (!sel) play('error')
        return
      }
      if (sel.kind === 'free') {
        const card = s.freeCells[sel.cell]
        if (card && suitIndex(card.suit) === fi) {
          apply(freeCellToFoundation(s, sel.cell), 'match')
        } else {
          play('error')
          setSel(null)
        }
      } else if (sel.index === s.cascades[sel.col].length - 1) {
        const card = s.cascades[sel.col][sel.index]
        if (card && suitIndex(card.suit) === fi) {
          apply(cascadeToFoundation(s, sel.col), 'match')
        } else {
          play('error')
          setSel(null)
        }
      } else {
        play('error')
        setSel(null)
      }
    },
    [apply, sel, play],
  )

  const dropOnCascade = useCallback(
    (toCol: number) => {
      const s = stateRef.current
      if (!s || !sel) return
      if (sel.kind === 'free') {
        apply(freeCellToCascade(s, sel.cell, toCol))
        return
      }
      const col = sel.col
      const selLen = s.cascades[col].length - sel.index
      const destEmpty = s.cascades[toCol].length === 0
      const max = maxSupermove(s, destEmpty)
      const count = destEmpty ? Math.min(selLen, max) : selLen
      apply(cascadeToCascade(s, col, count, toCol))
    },
    [apply, sel],
  )

  const onCascadeCard = useCallback(
    (col: number, index: number) => {
      const s = stateRef.current
      if (!s || pausedRef.current || pendingConfirmRef.current) return
      const now = Date.now()
      const tapKey = `cascade:${col}:${index}`

      if (!sel) {
        if (movableRunLength(s, col, index) > 0) {
          setSel({ kind: 'cascade', col, index })
          setHintMove(null)
          lastTapRef.current = { key: tapKey, at: now }
        } else {
          play('error')
        }
        return
      }

      if (sel.kind === 'cascade' && sel.col === col) {
        if (sel.index === index) {
          // Quick second tap on same selected card -> smart move (Foundation -> Cascade -> FreeCell)!
          if (lastTapRef.current && lastTapRef.current.key === tapKey && now - lastTapRef.current.at < DOUBLE_TAP_MS) {
            lastTapRef.current = null
            if (!runSmartMove({ kind: 'cascade', col, index })) setSel(null)
          } else {
            lastTapRef.current = null
            setSel(null)
          }
          return
        }
        if (movableRunLength(s, col, index) > 0) {
          setSel({ kind: 'cascade', col, index })
          lastTapRef.current = { key: tapKey, at: now }
        } else {
          play('error')
        }
        return
      }

      dropOnCascade(col)
    },
    [sel, play, dropOnCascade, runSmartMove],
  )

  const onCascadeDouble = useCallback(
    (col: number, index: number) => {
      const s = stateRef.current
      if (!s || pausedRef.current || pendingConfirmRef.current) return
      if (movableRunLength(s, col, index) === 0) return
      lastTapRef.current = null
      runSmartMove({ kind: 'cascade', col, index })
    },
    [runSmartMove],
  )

  const onEmptyColumn = useCallback(
    (col: number) => {
      const s = stateRef.current
      if (!s || !sel || pausedRef.current || pendingConfirmRef.current) return
      dropOnCascade(col)
    },
    [sel, dropOnCascade],
  )

  const legalTargets = useMemo(
    () => (state ? getLegalTargets(state, sel) : { freeCells: new Set<number>(), foundations: new Set<number>(), cascades: new Set<number>() }),
    [state, sel],
  )

  const won = state?.status === 'won'
  const deadlocked = state ? isDeadlocked(state) : false
  const autoReady = state ? isAutoFinishReady(state) : false
  const foundCount = state ? foundationCardCount(state) : 0
  const supermove = useMemo(
    () => (state ? getSupermoveCapacity(state) : { toCascade: 5, toEmpty: 5, emptyFree: 4, emptyCols: 0 }),
    [state],
  )
  const emptyFreeCount = supermove.emptyFree
  const selectedRunLen =
    state && sel?.kind === 'cascade' ? state.cascades[sel.col].length - sel.index : 0
  const scoreBreakdown = useMemo(
    () => (state ? computeScoreBreakdown(state, elapsed) : { foundation: 0, clearBonus: 0, moveBonus: 0, timeBonus: 0, total: 0 }),
    [state, elapsed],
  )
  const displayBest = Math.max(best, scoreBreakdown.total)

  const renderHeader = (scoreVal: number, bestVal: number, isReady: boolean) => (
    <div
      data-testid="game-shell-header"
      className="mb-2 flex min-h-11 flex-nowrap items-center justify-between gap-1 sm:gap-2"
      onMouseDown={onHeaderMouseDown}
      onClick={onHeaderClick}
    >
      <div data-testid="game-shell-stats" className="flex min-w-0 flex-nowrap items-center gap-1 sm:gap-2">
        <div className="relative flex flex-col items-center whitespace-nowrap leading-tight">
          <span className="font-semibold uppercase tracking-wide">Score</span>
          <span data-testid="score" className="tabular-nums font-extrabold">
            {scoreVal}
          </span>
          {scoreDelta && !reduced && (
            <span
              key={scoreDelta.id}
              data-testid="freecell-score-delta"
              aria-hidden="true"
              className="fc-delta-pill pointer-events-none absolute -top-3 right-0.5 z-30 inline-flex items-center rounded-full border px-1.5 py-[1px] text-[10px] font-extrabold leading-none"
              style={{
                backgroundColor: FREECELL_COLORS.deltaBg,
                borderColor: FREECELL_COLORS.deltaBorder,
                color: FREECELL_COLORS.deltaInk,
              }}
            >
              +{scoreDelta.amount}
            </span>
          )}
        </div>
        <div className="flex flex-col items-center whitespace-nowrap leading-tight">
          <span className="font-semibold uppercase tracking-wide">Best</span>
          <span data-testid="best" className="tabular-nums font-extrabold">
            {bestVal}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <button
          type="button"
          data-testid="freecell-mute-btn"
          onClick={toggleMuted}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          className="btn-press fc-focus inline-flex h-11 w-11 items-center justify-center transition-colors"
        >
          <SoundIcon muted={muted} />
        </button>
        <button
          type="button"
          data-testid="freecell-pause-btn"
          disabled={!isReady || won || Boolean(pendingConfirm)}
          onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
            const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
            if (paused) resumeFromPause(modality)
            else openPause(e.currentTarget, modality)
          }}
          aria-label={paused ? 'Resume game' : 'Pause game'}
          aria-pressed={paused}
          className="btn-press fc-focus fc-tool-btn inline-flex h-11 w-11 items-center justify-center transition-colors"
        >
          <PauseIcon paused={paused} />
        </button>
        <button
          type="button"
          data-testid="freecell-new-btn"
          disabled={!isReady || won || paused || Boolean(pendingConfirm)}
          onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
            const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
            openConfirm('new', e.currentTarget, modality)
          }}
          className="btn-press fc-focus fc-tool-btn inline-flex h-11 items-center justify-center whitespace-nowrap transition-colors"
        >
          New deal
        </button>
      </div>
    </div>
  )

  const footerHint = (
    <p className="mt-2 text-center text-xs leading-tight" style={{ color: FREECELL_COLORS.inkSoft }}>
      <span className="sm:hidden">Tap to move · Double-tap for home</span>
      <span className="hidden sm:inline">Click to move · Double-click for home · Z Undo · H Hint · P Pause</span>
    </p>
  )

  // SSR / pre-hydration skeleton matched to exact mounted dimensions -> 0.000 cold CLS!
  if (!state) {
    return (
      <div data-freecell-root="" className="mx-auto w-full select-none">
        <style>{FC_STYLE}</style>
        <div className="mx-auto w-full max-w-full select-none">
          {renderHeader(0, 0, false)}
          <div
            data-testid="freecell-board"
            className="relative rounded-xl border-2 p-1.5 sm:rounded-2xl sm:p-2.5"
            style={{
              background: `linear-gradient(180deg, ${FREECELL_COLORS.feltTop}, ${FREECELL_COLORS.feltBottom})`,
              borderColor: FREECELL_COLORS.frameBorder,
              boxShadow: `inset 0 0 0 2px ${FREECELL_COLORS.frameBg}`,
            }}
          >
            <div className="mb-1 h-11 sm:mb-2" />
            <div className="mb-1 h-4 sm:mb-1.5" />
            <div className="mb-1.5 sm:mb-2" style={{ height: 'var(--fc-card-h)' }} />
            <div style={{ minHeight: 'var(--fc-tableau-min)' }} />
            <div className="mt-1.5 h-8 sm:mt-2 sm:h-9" />
            <div className="mt-1.5 h-11 sm:mt-2" />
          </div>
          {footerHint}
        </div>
      </div>
    )
  }

  const isSelectedCascade = (col: number, index: number) =>
    sel?.kind === 'cascade' && sel.col === col && index >= sel.index
  const isSelectedFree = (cell: number) => sel?.kind === 'free' && sel.cell === cell
  const isHintFromFree = (cell: number) => hintMove?.from.kind === 'free' && hintMove.from.cell === cell
  const isHintToFree = (cell: number) => hintMove?.to.kind === 'free' && hintMove.to.cell === cell
  const isHintToFoundation = (fi: number) => hintMove?.to.kind === 'foundation' && hintMove.to.fi === fi
  const isHintFromCascade = (col: number, index: number) =>
    hintMove?.from.kind === 'cascade' && hintMove.from.col === col && index >= hintMove.from.index
  const isHintToCascade = (col: number) => hintMove?.to.kind === 'cascade' && hintMove.to.col === col

  const cardTransition = reduced ? undefined : 'transform 130ms ease, box-shadow 130ms ease'

  return (
    <div
      ref={rootRef}
      data-freecell-root=""
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      className="mx-auto w-full select-none"
    >
      <style>{FC_STYLE}</style>
      <div className="mx-auto w-full max-w-full select-none">
        {renderHeader(scoreBreakdown.total, displayBest, true)}
        <div
          role="group"
          aria-label="FreeCell botanical card table"
          className="relative overflow-hidden rounded-xl border-2 p-1.5 sm:rounded-2xl sm:p-2.5"
          style={{
            background: `linear-gradient(180deg, ${FREECELL_COLORS.feltTop}, ${FREECELL_COLORS.feltBottom})`,
            borderColor: FREECELL_COLORS.frameBorder,
            boxShadow: `inset 0 0 0 2px ${FREECELL_COLORS.frameBg}, inset 0 0 0 3px ${FREECELL_COLORS.brassTrim}, 0 4px 0 ${FREECELL_COLORS.frameBorder}`,
          }}
          data-testid="freecell-board"
        >
          {/* Conservatory info strip: Deal # (never truncated), Moves, Time, 2C/4C toggle */}
          <div className="mb-1 flex min-h-11 items-center justify-between gap-1 rounded-lg px-1.5 py-0.5 sm:mb-2 sm:gap-2 sm:px-3 sm:py-1" style={{ backgroundColor: FREECELL_COLORS.feltDeep }}>
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold sm:gap-3 sm:text-sm" style={{ color: FREECELL_COLORS.zoneLabelInk }}>
              <span data-testid="deal-number" className="shrink-0 whitespace-nowrap font-bold tracking-tight">
                Deal #{dealNumber}
              </span>
              <span className="tabular-nums whitespace-nowrap">
                Moves{' '}
                <strong data-testid="moves" className="font-extrabold">
                  {state.moves}
                </strong>
              </span>
              <span className="tabular-nums whitespace-nowrap">
                Time{' '}
                <strong data-testid="time" className="font-extrabold">
                  {formatTime(elapsed)}
                </strong>
              </span>
            </div>

            <button
              type="button"
              data-testid="deck-color-toggle"
              disabled={won || paused || Boolean(pendingConfirm)}
              onClick={() => setDeckMode((m) => (m === '2-color' ? '4-color' : '2-color'))}
              aria-pressed={deckMode === '4-color'}
              aria-label={deckMode === '4-color' ? 'Switch to 2-color classic deck' : 'Switch to 4-color botanical deck'}
              className="btn-press fc-focus fc-secondary-btn fc-tool-btn inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors sm:gap-1.5 sm:px-2.5"
            >
              <DeckModeIcon fourColor={deckMode === '4-color'} />
              <span className="whitespace-nowrap">{deckMode === '4-color' ? '4-Color' : '2-Color'}</span>
            </button>
          </div>

          {/* Zone Labels Row: FREE 4/4 + Max N supermove capacity | divider | HOME 0/52 */}
          <div className="fc-grid-9 mb-1 items-center text-[10px] font-extrabold uppercase tracking-[0.09em] sm:mb-1.5 sm:text-xs">
            <div className="col-span-4 flex items-center justify-between gap-1 px-0.5" style={{ color: FREECELL_COLORS.zoneLabelInk }}>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span>FREE</span>
                <span className="tabular-nums font-semibold">{emptyFreeCount}/4</span>
              </span>
              <span
                data-testid="freecell-supermove-badge"
                title={`Max movable run: ${supermove.toCascade} cards${supermove.toEmpty !== supermove.toCascade ? ` (${supermove.toEmpty} to empty column)` : ''}`}
                aria-label={`Maximum movable stack ${supermove.toCascade} cards`}
                className="inline-flex items-center rounded border px-1.5 py-[1px] text-[10px] font-extrabold normal-case tracking-normal tabular-nums whitespace-nowrap sm:px-2 sm:text-[11px]"
                style={{
                  backgroundColor: FREECELL_COLORS.supermoveBg,
                  borderColor: FREECELL_COLORS.supermoveBorder,
                  color: FREECELL_COLORS.supermoveInk,
                }}
              >
                Max {supermove.toCascade}
              </span>
            </div>
            <div aria-hidden="true" className="flex justify-center">
              <span className="h-3 w-[1.5px] rounded-full" style={{ backgroundColor: FREECELL_COLORS.brassDivider }} />
            </div>
            <div className="col-span-4 flex items-center justify-between px-0.5" style={{ color: FREECELL_COLORS.zoneLabelInk }}>
              <span>HOME</span>
              <span className="tabular-nums font-semibold">{foundCount}/52</span>
            </div>
          </div>

          {/* Top 4+4 Slots Row (1:1 aligned with the 8 cascades below) */}
          <div className="fc-grid-9 mb-1.5 items-stretch sm:mb-2">
            {/* 4 Free Cells */}
            {state.freeCells.map((card, cell) => {
              const selected = isSelectedFree(cell)
              const legalDrop = !card && legalTargets.freeCells.has(cell)
              const hintSource = isHintFromFree(cell)
              const hintDest = isHintToFree(cell)
              return (
                <button
                  key={`free-${cell}`}
                  type="button"
                  onClick={() => onFreeCell(cell)}
                  onDoubleClick={() => onFreeCellDouble(cell)}
                  aria-label={
                    card
                      ? `Free cell ${cell + 1}, ${formatCardName(card)}`
                      : `Free cell ${cell + 1}, empty${legalDrop ? ', legal target' : ''}`
                  }
                  data-testid="freecell"
                  data-cell={cell}
                  data-selected={selected}
                  data-legal-target={legalDrop ? 'true' : undefined}
                  className={`btn-press fc-card-btn relative w-full touch-manipulation rounded-[6px] transition-transform sm:rounded-[8px] ${
                    hintSource || hintDest ? 'fc-hint-active' : ''
                  }`}
                  style={{
                    height: 'var(--fc-card-h)',
                    transform: selected && !reduced ? 'translateY(-3px)' : undefined,
                    boxShadow: selected
                      ? `0 0 0 2.5px ${FREECELL_COLORS.selectedRing}, 0 0 0 4px ${FREECELL_COLORS.selectedOuter}, 0 6px 12px ${FREECELL_COLORS.cardSelectedShadow}`
                      : legalDrop
                        ? `0 0 0 2px ${FREECELL_COLORS.legalRing}, 0 0 0 3.5px ${FREECELL_COLORS.selectedOuter}`
                        : undefined,
                    transition: cardTransition,
                  }}
                >
                  {card ? (
                    <BotanicalCardFace card={card} deckMode={deckMode} selected={selected} />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center rounded-[6px] border-2 border-dashed sm:rounded-[8px]"
                      style={{
                        backgroundColor: hintDest
                          ? FREECELL_COLORS.hintSlotBg
                          : legalDrop
                            ? FREECELL_COLORS.legalSlotBg
                            : FREECELL_COLORS.slotBg,
                        borderColor: hintDest
                          ? FREECELL_COLORS.hintRing
                          : legalDrop
                            ? FREECELL_COLORS.legalRing
                            : FREECELL_COLORS.slotBorder,
                        color: FREECELL_COLORS.slotGlyphInk,
                      }}
                    >
                      <FreeSlotGlyph />
                    </div>
                  )}
                </button>
              )
            })}

            {/* Center vertical conservatory brass divider */}
            <div aria-hidden="true" className="flex items-center justify-center py-1">
              <span className="h-full w-[1.5px] rounded-full" style={{ backgroundColor: FREECELL_COLORS.brassDivider }} />
            </div>

            {/* 4 Foundations (HOME) */}
            {SUITS.map((suit, fi) => {
              const pile = state.foundations[fi]
              const topCard = pile[pile.length - 1]
              const legalDrop = legalTargets.foundations.has(fi)
              const hintDest = isHintToFoundation(fi)
              const ink = suitColor(suit, deckMode)
              return (
                <button
                  key={`home-${suit}`}
                  type="button"
                  onClick={() => onFoundation(fi)}
                  aria-label={`${suitName(suit)} foundation${topCard ? `, top ${formatCardName(topCard)}` : ', empty'}${legalDrop ? ', legal target' : ''}`}
                  data-testid="foundation"
                  data-suit={suit}
                  data-legal-target={legalDrop ? 'true' : undefined}
                  className={`btn-press fc-card-btn relative w-full touch-manipulation rounded-[6px] transition-transform sm:rounded-[8px] ${
                    hintDest ? 'fc-hint-active' : ''
                  }`}
                  style={{
                    height: 'var(--fc-card-h)',
                    boxShadow: legalDrop
                      ? `0 0 0 2.5px ${FREECELL_COLORS.legalRing}, 0 0 0 4px ${FREECELL_COLORS.selectedOuter}, 0 0 10px ${FREECELL_COLORS.legalGlow}`
                      : undefined,
                    transition: cardTransition,
                  }}
                >
                  {topCard ? (
                    <BotanicalCardFace card={topCard} deckMode={deckMode} legalTarget={legalDrop} />
                  ) : (
                    <div
                      className="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-[6px] border-2 border-dashed sm:rounded-[8px]"
                      style={{
                        backgroundColor: legalDrop ? FREECELL_COLORS.legalHomeBg : FREECELL_COLORS.homeMatBg,
                        borderColor: FREECELL_COLORS.homeMatBorder,
                        color: ink,
                      }}
                    >
                      <span className="text-[10px] font-extrabold leading-none sm:text-xs">A</span>
                      <SuitSvg suit={suit} className="h-4 w-4 sm:h-6 sm:w-6" />
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Cascades (8 columns in matching 9-track grid -> 1:1 aligned under FREE & HOME!) */}
          <div className="fc-grid-9 items-start" style={{ minHeight: 'var(--fc-tableau-min)' }}>
            {state.cascades.map((column, col) => {
              const legalCol = legalTargets.cascades.has(col)
              const hintDestCol = isHintToCascade(col)
              const mobileStep = computeCascadeStepPx(column.length, MOBILE_CASCADE_LAYOUT)
              const desktopStep = computeCascadeStepPx(column.length, DESKTOP_CASCADE_LAYOUT)
              const mobileColH = computeCascadeHeightPx(column.length, MOBILE_CASCADE_LAYOUT)
              const desktopColH = computeCascadeHeightPx(column.length, DESKTOP_CASCADE_LAYOUT)
              const colVars = {
                '--fc-col-step-sm': `${mobileStep}px`,
                '--fc-col-step-lg': `${desktopStep}px`,
                '--fc-col-h-sm': `${mobileColH}px`,
                '--fc-col-h-lg': `${desktopColH}px`,
              } as CSSProperties

              const colEl = (
                <div
                  key={`col-${col}`}
                  data-testid="cascade-col"
                  data-col={col}
                  data-card-count={column.length}
                  data-legal-target={legalCol ? 'true' : undefined}
                  className="fc-cascade-col relative w-full"
                  style={colVars}
                >
                  {column.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => onEmptyColumn(col)}
                      aria-label={`Empty column ${col + 1}${legalCol ? ', legal target' : ''}`}
                      className={`btn-press fc-card-btn flex w-full touch-manipulation items-center justify-center rounded-[6px] border-2 border-dashed transition-colors sm:rounded-[8px] ${
                        hintDestCol ? 'fc-hint-active' : ''
                      }`}
                      style={{
                        height: 'var(--fc-card-h)',
                        backgroundColor: hintDestCol
                          ? FREECELL_COLORS.hintSlotBg
                          : legalCol
                            ? FREECELL_COLORS.legalSlotBg
                            : FREECELL_COLORS.slotBg,
                        borderColor: hintDestCol
                          ? FREECELL_COLORS.hintRing
                          : legalCol
                            ? FREECELL_COLORS.legalRing
                            : FREECELL_COLORS.slotBorder,
                        color: FREECELL_COLORS.slotGlyphInk,
                        boxShadow: legalCol
                          ? `0 0 0 2px ${FREECELL_COLORS.legalRing}, 0 0 0 3.5px ${FREECELL_COLORS.selectedOuter}`
                          : undefined,
                      }}
                    >
                      <EmptyCascadeGlyph />
                    </button>
                  ) : (
                    column.map((card, index) => {
                      const selectedRun = isSelectedCascade(col, index)
                      const isBottom = index === column.length - 1
                      const highlightDrop = isBottom && legalCol
                      const hintFrom = isHintFromCascade(col, index)
                      const hintDest = isBottom && hintDestCol
                      return (
                        <button
                          key={`${card.suit}-${card.rank}`}
                          type="button"
                          onClick={() => onCascadeCard(col, index)}
                          onDoubleClick={() => onCascadeDouble(col, index)}
                          aria-label={`${formatCardName(card)}, column ${col + 1}${selectedRun ? ', selected' : ''}${highlightDrop ? ', legal target' : ''}`}
                          data-testid="cascade-card"
                          data-selected={selectedRun}
                          data-legal-target={highlightDrop ? 'true' : undefined}
                          className={`btn-press fc-card-btn absolute left-0 w-full touch-manipulation rounded-[6px] transition-transform sm:rounded-[8px] ${
                            hintFrom || hintDest ? 'fc-hint-active' : ''
                          }`}
                          style={{
                            top: `calc(${index} * var(--fc-col-step))`,
                            height: 'var(--fc-card-h)',
                            zIndex: index + 1,
                            transform: selectedRun && !reduced ? 'translateY(-3px)' : undefined,
                            boxShadow: selectedRun
                              ? `0 0 0 2.5px ${FREECELL_COLORS.selectedRing}, 0 0 0 4px ${FREECELL_COLORS.selectedOuter}, 0 6px 12px ${FREECELL_COLORS.cardSelectedShadow}`
                              : highlightDrop
                                ? `0 0 0 2.5px ${FREECELL_COLORS.legalRing}, 0 0 0 4px ${FREECELL_COLORS.selectedOuter}, 0 0 10px ${FREECELL_COLORS.legalGlow}`
                                : undefined,
                            transition: cardTransition,
                          }}
                        >
                          <BotanicalCardFace card={card} deckMode={deckMode} selected={selectedRun} legalTarget={highlightDrop} />
                        </button>
                      )
                    })
                  )}
                </div>
              )

              // Insert spacer cell in column 5 of the 9-track grid between cascade col 3 and col 4!
              if (col === 3) {
                return [colEl, <div key="cascade-mid-spacer" aria-hidden="true" />]
              }
              return colEl
            })}
          </div>

          {/* Fixed-height contextual status / hint / automatic deadlock banner (0px reflow) */}
          <div className="mt-1.5 min-h-8 sm:mt-2 sm:min-h-9" data-testid="freecell-status-bar">
            {deadlocked ? (
              <div
                role="status"
                aria-live="polite"
                data-testid="freecell-deadlock-banner"
                className="flex min-h-8 items-center justify-between gap-2 rounded-lg border-2 px-2.5 py-0.5 text-xs font-bold sm:min-h-9 sm:py-1 sm:text-sm"
                style={{
                  backgroundColor: FREECELL_COLORS.deadlockBg,
                  borderColor: FREECELL_COLORS.deadlockBorder,
                  color: FREECELL_COLORS.deadlockInk,
                }}
              >
                <span>No moves left — Undo or Replay this deal</span>
              </div>
            ) : statusNote ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-8 items-center rounded-lg border px-2.5 py-0.5 text-xs font-semibold sm:min-h-9 sm:py-1 sm:text-sm"
                style={{
                  backgroundColor: FREECELL_COLORS.hintBannerBg,
                  borderColor: FREECELL_COLORS.hintBannerBorder,
                  color: FREECELL_COLORS.hintBannerInk,
                }}
              >
                {statusNote}
              </div>
            ) : (
              <div
                className="flex h-8 items-center justify-between rounded-lg px-2.5 text-xs font-medium sm:h-9"
                style={{
                  backgroundColor: FREECELL_COLORS.feltDeep,
                  color: FREECELL_COLORS.zoneLabelInk,
                }}
              >
                <span className="truncate">
                  {autoReady ? (
                    'All cards uncovered — Auto-finish ready!'
                  ) : selectedRunLen > supermove.toCascade ? (
                    `Run of ${selectedRunLen} exceeds Max ${supermove.toCascade} — free a cell or column first.`
                  ) : sel ? (
                    <>
                      <span className="sm:hidden">Tap a glowing slot to move, or tap again for home.</span>
                      <span className="hidden sm:inline">Click a glowing slot to move, or double-click for home.</span>
                    </>
                  ) : (
                    'Build HOME A→K by suit · Use FREE cells to open lines.'
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Fixed 4-slot bottom action bar (0px horizontal button jump!) */}
          <div className="mt-1.5 grid grid-cols-4 gap-1 sm:mt-2 sm:gap-2" data-testid="freecell-action-bar">
            <button
              type="button"
              data-testid="freecell-undo-btn"
              onClick={undo}
              disabled={history.length === 0 || won}
              className="btn-press fc-focus fc-secondary-btn fc-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <UndoIcon />
              <span>Undo</span>
            </button>

            <button
              type="button"
              data-testid="freecell-hint-btn"
              onClick={showHint}
              disabled={won || deadlocked}
              className="btn-press fc-focus fc-secondary-btn fc-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <HintIcon />
              <span>Hint</span>
            </button>

            <button
              type="button"
              data-testid="freecell-auto-btn"
              aria-label="Auto-finish"
              onClick={doAutoFinish}
              disabled={!autoReady || won}
              className={`btn-press fc-focus fc-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm ${
                autoReady && !won ? 'fc-forest-btn' : 'fc-secondary-btn'
              }`}
            >
              <FinishIcon />
              <span className="sm:hidden">Finish</span>
              <span className="hidden sm:inline">Auto-finish</span>
            </button>

            <button
              type="button"
              data-testid="freecell-replay-btn"
              disabled={won || paused || Boolean(pendingConfirm)}
              onClick={(e: ReactMouseEvent<HTMLButtonElement>) => {
                const modality: InputModality = e.detail === 0 ? 'keyboard' : 'pointer'
                openConfirm('replay', e.currentTarget, modality)
              }}
              className="btn-press fc-focus fc-secondary-btn fc-tool-btn inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <ReplayIcon />
              <span>Replay</span>
            </button>
          </div>

          {/* Pause Modal (covers felt to prevent peeking, Tab-trapped, modality-aware focus) */}
          {paused && !pendingConfirm && !won && (
            <div
              ref={pauseModalRef}
              role="dialog"
              aria-modal="true"
              aria-label="Game paused"
              data-testid="gate-paused"
              className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: FREECELL_COLORS.overlayBackdrop }}
            >
              <div
                className="flex w-full max-w-[310px] flex-col items-center gap-3 rounded-2xl border-[3px] px-5 py-5 text-center"
                style={{
                  backgroundColor: FREECELL_COLORS.modalBg,
                  borderColor: FREECELL_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${FREECELL_COLORS.modalShadow}`,
                  color: FREECELL_COLORS.inkDeep,
                }}
              >
                <p className="text-xl font-extrabold tracking-tight">Game Paused</p>
                <p className="text-xs font-semibold sm:text-sm" style={{ color: FREECELL_COLORS.inkSoft }}>
                  Deal #{dealNumber} · {state.moves} moves · {formatTime(elapsed)}
                </p>
                <div className="flex w-full flex-col gap-2">
                  <button
                    ref={resumeBtnRef}
                    type="button"
                    data-testid="freecell-resume-btn"
                    onClick={(e: ReactMouseEvent<HTMLButtonElement>) =>
                      resumeFromPause(e.detail === 0 ? 'keyboard' : 'pointer')
                    }
                    className="btn-press fc-focus fc-forest-btn inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-extrabold transition-colors"
                  >
                    Resume
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="freecell-pause-replay-btn"
                      onClick={() => startDeal(dealNumber)}
                      className="btn-press fc-focus fc-secondary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm"
                    >
                      Replay
                    </button>
                    <button
                      type="button"
                      data-testid="freecell-pause-new-btn"
                      onClick={() => startDeal(freshDealNumber())}
                      className="btn-press fc-focus fc-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm"
                    >
                      New deal
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* UX#8 Confirmation Modal for New Deal / Replay during active game */}
          {pendingConfirm && (
            <div
              ref={confirmModalRef}
              role="dialog"
              aria-modal="true"
              aria-label={pendingConfirm.kind === 'new' ? 'Start a new deal?' : `Replay Deal #${dealNumber}?`}
              data-testid="freecell-confirm-dialog"
              className="absolute inset-0 z-35 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: FREECELL_COLORS.overlayBackdrop }}
            >
              <div
                className="flex w-full max-w-[310px] flex-col items-center gap-3 rounded-2xl border-[3px] px-5 py-5 text-center"
                style={{
                  backgroundColor: FREECELL_COLORS.modalBg,
                  borderColor: FREECELL_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${FREECELL_COLORS.modalShadow}`,
                  color: FREECELL_COLORS.inkDeep,
                }}
              >
                <p className="text-lg font-extrabold tracking-tight">
                  {pendingConfirm.kind === 'new' ? 'Start a new deal?' : `Replay Deal #${dealNumber}?`}
                </p>
                <p className="text-xs font-medium sm:text-sm" style={{ color: FREECELL_COLORS.inkSoft }}>
                  Current progress ({state.moves} moves, {formatTime(elapsed)}) will be reset.
                </p>
                <div className="grid w-full grid-cols-2 gap-2">
                  <button
                    ref={cancelConfirmBtnRef}
                    type="button"
                    data-testid="freecell-confirm-cancel"
                    onClick={(e: ReactMouseEvent<HTMLButtonElement>) =>
                      closeConfirm(e.detail === 0 ? 'keyboard' : 'pointer')
                    }
                    className="btn-press fc-focus fc-secondary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="freecell-confirm-ok"
                    onClick={confirmResetAction}
                    className="btn-press fc-focus fc-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-extrabold transition-colors"
                  >
                    {pendingConfirm.kind === 'new' ? 'New deal' : 'Replay'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Victory Overlay (400ms shield, unified Best, detailed score breakdown, cozy garden tone) */}
          <GameOverlay show={Boolean(won)} variant="win" title="Deal Solved!" testId="game-over" tone="cozy" compact>
            <VictoryCrestSvg />
            <div className="flex w-full flex-col items-center gap-1 text-xs sm:text-sm" style={{ color: FREECELL_COLORS.inkDeep }}>
              <p className="font-semibold" style={{ color: FREECELL_COLORS.inkSoft }}>
                Deal #{dealNumber} · {state.moves} moves · {formatTime(elapsed)}
              </p>
              <div
                data-testid="freecell-personal-stats"
                className="grid w-full grid-cols-3 rounded-xl border px-1 py-1.5 text-center"
                style={{
                  backgroundColor: FREECELL_COLORS.pillBg,
                  borderColor: FREECELL_COLORS.modalRule,
                }}
              >
                <div className="flex flex-col items-center px-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: FREECELL_COLORS.inkSoft }}>
                    Score
                  </span>
                  <strong className="tabular-nums text-xs font-extrabold sm:text-sm" style={{ color: FREECELL_COLORS.statAccentInk }}>
                    {scoreBreakdown.total}
                  </strong>
                </div>
                <div className="flex flex-col items-center border-l px-1" style={{ borderColor: FREECELL_COLORS.modalRule }}>
                  <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: FREECELL_COLORS.inkSoft }}>
                    Best
                  </span>
                  <strong data-testid="modal-best" className="tabular-nums text-xs font-extrabold sm:text-sm" style={{ color: FREECELL_COLORS.inkDeep }}>
                    {displayBest}
                  </strong>
                </div>
                <div className="flex flex-col items-center border-l px-1" style={{ borderColor: FREECELL_COLORS.modalRule }}>
                  <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: FREECELL_COLORS.inkSoft }}>
                    Wins
                  </span>
                  <strong data-testid="modal-wins" className="tabular-nums text-xs font-extrabold sm:text-sm" style={{ color: FREECELL_COLORS.deltaInk }}>
                    {Math.max(1, personalStats.wins)}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] font-medium" style={{ color: FREECELL_COLORS.inkSoft }}>
                Cards {scoreBreakdown.foundation} + Clear {scoreBreakdown.clearBonus} + Moves +{scoreBreakdown.moveBonus} + Speed +{scoreBreakdown.timeBonus}
              </p>
            </div>
            <div className="flex w-full items-center justify-center gap-2">
              <button
                type="button"
                data-testid="freecell-win-replay-btn"
                onClick={() => {
                  if (overlayGuardRef.current) return
                  startDeal(dealNumber)
                }}
                className="btn-press fc-focus fc-secondary-btn inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-bold transition-colors"
              >
                Replay
              </button>
              <button
                type="button"
                data-testid="freecell-win-new-btn"
                onClick={() => {
                  if (overlayGuardRef.current) return
                  startDeal(freshDealNumber())
                }}
                className="btn-press fc-focus fc-primary-btn inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-extrabold transition-colors"
              >
                New deal
              </button>
            </div>
          </GameOverlay>
        </div>
        {footerHint}
      </div>
    </div>
  )
}
