'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { PlayZone } from '@/components/game-shell/PlayZone'
import {
  AUTO_HINT_IDLE_MS,
  BOARD_SIZE,
  COMBO_BANNER_MS,
  GARDEN_GEMS,
  GM_COLORS,
  LOW_MOVES_THRESHOLD,
  MOVES_START,
  OVERLAY_SHIELD_MS,
  PRISM_GEM_COLORS,
  STAR_THRESHOLDS,
  areAdjacent,
  cellKey,
  clientPointToBoardCell,
  createGardenGame,
  executeGardenSwap,
  findBestHintMove,
  formatGemScore,
  inBounds,
  nextStarTarget,
  starProgressPct,
  starsForScore,
  type Cell,
  type GardenGrid,
  type GardenState,
  type GemSpecial,
  type GemTile,
  type ScorePopup,
  type SpecialEffect,
} from '@/lib/games/gemmatch/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameOverlay, GameShell } from '@/components/game-shell'

const SWAP_MS = 150
const INVALID_SWAP_MS = 260
const POP_MS = 195
const DROP_MS = 215

// Component-scoped Botanical Jewel Box styles — all colors come from GM_COLORS (zero hardcoded hex/rgba).
const SCOPED_CSS = `
@keyframes gmSlide {
  from { transform: translate(0, 0); }
  to { transform: translate(var(--gx, 0px), var(--gy, 0px)); }
}
@keyframes gmSlideBack {
  0% { transform: translate(0, 0); }
  45% { transform: translate(var(--gx, 0px), var(--gy, 0px)); }
  100% { transform: translate(0, 0); }
}
@keyframes gmFall {
  from { transform: translateY(var(--drop-y, -100%)); }
  to { transform: translateY(0); }
}
@keyframes gmPop {
  0% { transform: scale(1); opacity: 1; }
  40% { transform: scale(1.22); opacity: 1; }
  100% { transform: scale(0.12); opacity: 0; }
}
@keyframes gmBurst {
  0% { transform: scale(0.32); opacity: 0.95; }
  100% { transform: scale(1.9); opacity: 0; }
}
@keyframes gmShardTL {
  0% { transform: translate(0, 0) rotate(45deg) scale(1); opacity: 1; }
  100% { transform: translate(-15px, -15px) rotate(135deg) scale(0.2); opacity: 0; }
}
@keyframes gmShardTR {
  0% { transform: translate(0, 0) rotate(45deg) scale(1); opacity: 1; }
  100% { transform: translate(15px, -15px) rotate(135deg) scale(0.2); opacity: 0; }
}
@keyframes gmShardBL {
  0% { transform: translate(0, 0) rotate(45deg) scale(1); opacity: 1; }
  100% { transform: translate(-15px, 15px) rotate(135deg) scale(0.2); opacity: 0; }
}
@keyframes gmShardBR {
  0% { transform: translate(0, 0) rotate(45deg) scale(1); opacity: 1; }
  100% { transform: translate(15px, 15px) rotate(135deg) scale(0.2); opacity: 0; }
}
@keyframes gmPopupRise {
  0% { transform: translate(-50%, -20%) scale(0.72); opacity: 0; }
  20% { transform: translate(-50%, -56%) scale(1.1); opacity: 1; }
  36% { transform: translate(-50%, -66%) scale(1); opacity: 1; }
  80% { transform: translate(-50%, -94%) scale(1); opacity: 1; }
  100% { transform: translate(-50%, -122%) scale(0.95); opacity: 0; }
}
@keyframes gmHintPulse {
  0%, 100% { transform: scale(1); opacity: 0.85; }
  50% { transform: scale(1.06); opacity: 1; }
}
@keyframes gmLowPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.03); }
}
@keyframes gmBeamFlash {
  0% { opacity: 0; transform: scale(0.6); }
  30% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.06); }
}
@keyframes gmShockwave {
  0% { transform: scale(0.25); opacity: 0.95; }
  100% { transform: scale(1.35); opacity: 0; }
}
.gm-slide { animation: gmSlide ${SWAP_MS}ms cubic-bezier(0.25, 0.8, 0.35, 1) forwards; z-index: 12; }
.gm-slide-back { animation: gmSlideBack ${INVALID_SWAP_MS}ms ease-in-out; z-index: 12; }
.gm-fall { animation: gmFall ${DROP_MS}ms cubic-bezier(0.22, 0.9, 0.35, 1); }
.gm-pop { animation: gmPop ${POP_MS}ms ease-in forwards; z-index: 14; }
.gm-burst { animation: gmBurst ${POP_MS + 45}ms ease-out forwards; }
.gm-shard-1 { animation: gmShardTL ${POP_MS + 45}ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
.gm-shard-2 { animation: gmShardTR ${POP_MS + 45}ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
.gm-shard-3 { animation: gmShardBL ${POP_MS + 45}ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
.gm-shard-4 { animation: gmShardBR ${POP_MS + 45}ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
.gm-popup { animation: gmPopupRise 680ms cubic-bezier(0.2, 0.9, 0.3, 1) forwards; }
.gm-hint-pulse { animation: gmHintPulse 1.15s ease-in-out infinite; }
.gm-low-pulse { animation: gmLowPulse 1.1s ease-in-out infinite; }
.gm-beam { animation: gmBeamFlash ${POP_MS + 60}ms ease-out forwards; }
.gm-shockwave { animation: gmShockwave ${POP_MS + 70}ms ease-out forwards; }

/* Remove raw OS emoji controls-glyph & dot from ObjectiveBanner cleanly (display: none, 0 CLS) */
main[data-world="garden"]:has([data-gm-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}

/* 1-Row 44px HUD locked across 360/390/1440 with zero wrapping even at 5+ digit scores */
[data-gm-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.125rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-gm-root] [data-testid="game-shell-stats"] {
  gap: 0.125rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-gm-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.125rem;
  align-items: center;
  flex-wrap: nowrap;
}
/* Replace default emoji mute button with custom vector SVG mute button in headerActions */
[data-gm-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-gm-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-gm-root] [data-testid="game-shell-stats"] > div {
  height: 2.75rem;
  min-width: 0;
  justify-content: center;
  padding-inline: 0.125rem;
  padding-block: 0;
  border: 1.5px solid ${GM_COLORS.pillBorder};
  border-radius: 0.625rem;
  background-color: ${GM_COLORS.pillBg};
  box-shadow: none;
  color: ${GM_COLORS.inkDeep};
  font-size: 0.6875rem;
  line-height: 1.1;
}
[data-gm-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.5625rem;
  line-height: 1.05;
  letter-spacing: 0.02em;
  color: ${GM_COLORS.inkSoft};
}
[data-gm-root] [data-testid="game-shell-stats"] > div > span:last-child {
  font-size: 0.6875rem;
  line-height: 1.15;
  color: ${GM_COLORS.inkDeep};
  text-shadow: none;
}
[data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 50px; }
[data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 40px; }
[data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 50px; }

[data-gm-root][data-low-moves="true"] [data-testid="game-shell-stats"] > div:nth-child(2) {
  background-color: ${GM_COLORS.lowMovesBg};
  border-color: ${GM_COLORS.lowMovesBorder};
}
[data-gm-root][data-low-moves="true"] [data-testid="game-shell-stats"] > div:nth-child(2) > span {
  color: ${GM_COLORS.lowMovesInk};
}

@media (min-width: 388px) {
  [data-gm-root] [data-testid="game-shell-header"],
  [data-gm-root] [data-testid="game-shell-stats"],
  [data-gm-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.1875rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.625rem;
    letter-spacing: 0.03em;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.75rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 57px; }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 44px; }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 57px; }
}
@media (min-width: 640px) {
  [data-gm-root] [data-testid="game-shell-header"],
  [data-gm-root] [data-testid="game-shell-stats"],
  [data-gm-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.375rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 0.5rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.875rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 90px; }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 64px; }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 90px; }
}
@media (min-width: 1024px) {
  [data-gm-root] [data-testid="game-shell-header"],
  [data-gm-root] [data-testid="game-shell-stats"],
  [data-gm-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 0.75rem;
  }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 118px; }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 84px; }
  [data-gm-root] [data-testid="game-shell-stats"] > div:nth-child(3) { width: 118px; }
}

/* Restrained secondary New button (removes hot-pink destructive prominence) */
[data-gm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  height: 2.75rem;
  min-height: 2.75rem;
  min-width: 44px;
  padding-inline: 0.25rem;
  border: 1.5px solid ${GM_COLORS.btnBorder};
  border-radius: 0.625rem;
  background-color: ${GM_COLORS.btnBg};
  color: ${GM_COLORS.btnInk};
  box-shadow: none;
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
}
[data-gm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child:disabled {
  background-color: ${GM_COLORS.btnDisabledBg};
  border-color: ${GM_COLORS.btnDisabledBorder};
  color: ${GM_COLORS.btnDisabledInk};
  opacity: 1;
  cursor: not-allowed;
}
/* Clean Game Over header: hide gameplay-only New, Hint & Guide buttons so Mute sits cleanly flush-right with 0px height shift */
[data-gm-root][data-game-over="true"] [data-testid="game-shell-header"] > div:last-child > button:last-child,
[data-gm-root][data-game-over="true"] [data-testid="gm-hint-btn"],
[data-gm-root][data-game-over="true"] [data-testid="gm-guide-btn"] {
  display: none;
}
@media (min-width: 388px) {
  [data-gm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 46px;
    padding-inline: 0.375rem;
  }
}
@media (min-width: 640px) {
  [data-gm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 68px;
    padding-inline: 0.75rem;
    font-size: 0.875rem;
  }
}
@media (min-width: 1024px) {
  [data-gm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 78px;
    padding-inline: 0.875rem;
  }
}

[data-gm-root] .gm-btn {
  border: 1.5px solid ${GM_COLORS.btnBorder};
  background-color: ${GM_COLORS.btnBg};
  color: ${GM_COLORS.btnInk};
  transition: transform 90ms ease, background-color 120ms ease;
}
[data-gm-root] .gm-btn:active:not(:disabled) {
  transform: scale(0.96);
}
[data-gm-root] .gm-btn[aria-pressed="true"] {
  background-color: ${GM_COLORS.btnActiveBg};
  border-color: ${GM_COLORS.btnActiveBorder};
  color: ${GM_COLORS.btnActiveInk};
}
[data-gm-root] .gm-btn:disabled {
  background-color: ${GM_COLORS.btnDisabledBg};
  border-color: ${GM_COLORS.btnDisabledBorder};
  color: ${GM_COLORS.btnDisabledInk};
  opacity: 1;
  cursor: not-allowed;
}
[data-gm-root] .gm-primary-btn {
  background-color: ${GM_COLORS.primaryBtnBg};
  color: ${GM_COLORS.primaryBtnInk};
  border: 2px solid ${GM_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${GM_COLORS.primaryBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-gm-root] .gm-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-gm-root] .gm-accent-btn {
  background-color: ${GM_COLORS.accentBtnBg};
  color: ${GM_COLORS.accentBtnInk};
  border: 2px solid ${GM_COLORS.accentBtnShadow};
  box-shadow: 0 3px 0 ${GM_COLORS.accentBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-gm-root] .gm-accent-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}

/* Crisp double-contrast focus ring that is never clipped by overflow */
[data-gm-root] button:focus-visible,
[data-gm-root] a:focus-visible,
[data-gm-root] [tabindex]:focus-visible {
  outline: none !important;
  box-shadow: inset 0 0 0 2px ${GM_COLORS.focusRingLight}, inset 0 0 0 4.5px ${GM_COLORS.focusRingDark} !important;
}

/* Responsive Botanical Jewel Box Board Size */
[data-gm-root] .gm-board-size {
  width: 100%;
}
@media (min-width: 640px) {
  [data-gm-root] .gm-board-size {
    width: min(100%, 444px);
  }
}
@media (min-width: 1024px) {
  [data-gm-root] .gm-board-size {
    width: 100%;
    max-width: 468px;
  }
}

[data-gm-root] .gm-wood-frame {
  background-color: ${GM_COLORS.woodFrame};
  border: 2.5px solid ${GM_COLORS.woodOuter};
  box-shadow: 0 4px 0 ${GM_COLORS.woodShadow}, inset 0 1px 0 ${GM_COLORS.paper};
}
@media (min-width: 640px) {
  [data-gm-root] .gm-wood-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${GM_COLORS.woodShadow}, inset 0 1px 0 ${GM_COLORS.paper};
  }
}

/* Modal & Overlay containment: zero confetti bleed, confetti below panel, zero internal scroll */
[data-gm-root] [role="alertdialog"],
[data-gm-root] [role="dialog"] {
  z-index: 40;
  background-color: ${GM_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-gm-root] [role="alertdialog"] canvas {
  z-index: 1;
}
[data-gm-root][data-overlay-guard="true"] [role="alertdialog"],
[data-gm-root][data-overlay-guard="true"] [role="dialog"] {
  pointer-events: none;
}
[data-gm-root] [data-overlay-panel] {
  position: relative;
  z-index: 2;
  animation: none !important;
  opacity: 1 !important;
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.1875rem;
  padding: 0.3125rem 0.5625rem;
}
[data-gm-root] [data-overlay-panel] > p:first-child {
  font-size: 1.0625rem;
  line-height: 1.15;
}
[data-gm-root] [data-overlay-panel] > div {
  gap: 0.1875rem;
  width: 100%;
}
[data-gm-root] [data-testid="overlay-goal-hint"],
[data-gm-root] [data-testid="overlay-run"] {
  font-size: 0.72rem;
  line-height: 1.18;
  color: ${GM_COLORS.overlayGoalInk};
}
[data-gm-root] [data-testid="overlay-next-game"] {
  min-height: 2.75rem;
  padding-inline: 0.75rem;
  padding-block: 0.25rem;
  border-radius: 0.625rem;
  border: 1.5px solid ${GM_COLORS.panelBorder};
  background-color: ${GM_COLORS.pillBg};
  color: ${GM_COLORS.inkDeep};
  text-decoration: none;
  font-weight: 700;
}
[data-gm-root] [data-testid="overlay-next-game"]:hover {
  background-color: ${GM_COLORS.paper};
}
[data-gm-root] [data-testid="overlay-leaderboard"] {
  min-height: 2.75rem;
  padding-inline: 0.5rem;
}
[data-gm-root] [data-testid="overlay-submit-form"] {
  max-width: 100%;
  gap: 0.1875rem;
}
[data-gm-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1;
  background-color: ${GM_COLORS.submitDisabledBg};
  border-color: ${GM_COLORS.submitDisabledBorder};
  color: ${GM_COLORS.submitDisabledInk};
}
@media (min-width: 640px) {
  [data-gm-root] [data-overlay-panel] {
    max-width: 368px;
    padding: 0.875rem 1.125rem;
    gap: 0.375rem;
  }
  [data-gm-root] [data-overlay-panel] > p:first-child {
    font-size: 1.4rem;
  }
  [data-gm-root] [data-overlay-panel] > div {
    gap: 0.375rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  [data-gm-root] * {
    animation: none !important;
    transition: none !important;
  }
  [data-gm-root] [role="alertdialog"] canvas {
    display: none !important;
  }
}
`

// ---------- Custom Vector Icons (Zero Raw OS Emojis) ----------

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
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18.5 5.8a8.8 8.8 0 0 1 0 12.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

function HintSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.7 10.7c.7.56 1.2 1.4 1.2 2.3h5c0-.9.5-1.74 1.2-2.3A6 6 0 0 0 12 3Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12 1.2v.6M4.4 4.4l.45.45M19.6 4.4l-.45.45" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function GuideSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.7-2.6 2.1-2.6 3.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="17.2" r="1.15" fill="currentColor" />
    </svg>
  )
}

function CloseSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function StarSvg({ filled, size = 15 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        d="M12 2.4l2.85 5.78 6.38.93-4.62 4.5 1.09 6.36L12 16.96l-5.7 3.01 1.09-6.36-4.62-4.5 6.38-.93L12 2.4Z"
        fill={filled ? GM_COLORS.starFilledCore : GM_COLORS.starEmptyFill}
        stroke={filled ? GM_COLORS.starFilled : GM_COLORS.starEmptyStroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// ---------- Faceted Botanical Gemstone SVGs (Triple-Channel: Silhouette + Luminance + Hue) ----------

function GemSvg({ color, special }: { color: number; special: GemSpecial }) {
  if (special === 'prism' || color < 0) {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" className="h-[86%] w-[86%] drop-shadow-[0_1.5px_1.5px_rgba(59,36,18,0.3)]">
        {/* High-contrast luminous crown halo around Prism Bloom */}
        <circle cx="32" cy="32" r="29" fill={GM_COLORS.prismAuraFill} stroke={GM_COLORS.prismAuraStroke} strokeWidth="2.4" />
        {/* 8-petal iridescent botanical prism bloom */}
        <polygon points="32,4 40,18 32,32 24,18" fill={PRISM_GEM_COLORS.petalRuby} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="60,32 46,40 32,32 46,24" fill={PRISM_GEM_COLORS.petalGold} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="32,60 24,46 32,32 40,46" fill={PRISM_GEM_COLORS.petalEmerald} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="4,32 18,24 32,32 18,40" fill={PRISM_GEM_COLORS.petalSapphire} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="12,12 25,18 32,32 18,25" fill={PRISM_GEM_COLORS.petalPlum} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2" strokeLinejoin="round" />
        <polygon points="52,12 46,25 32,32 39,18" fill={PRISM_GEM_COLORS.petalRuby} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2" strokeLinejoin="round" />
        <polygon points="52,52 39,46 32,32 46,39" fill={PRISM_GEM_COLORS.petalSapphire} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2" strokeLinejoin="round" />
        <polygon points="12,52 18,39 32,32 25,46" fill={PRISM_GEM_COLORS.petalGold} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="32" cy="32" r="10.5" fill={PRISM_GEM_COLORS.core} stroke={PRISM_GEM_COLORS.bezel} strokeWidth="2.4" />
        <circle cx="32" cy="32" r="5.5" fill={PRISM_GEM_COLORS.coreRim} />
        <circle cx="29.5" cy="29.5" r="2.2" fill={PRISM_GEM_COLORS.core} />
      </svg>
    )
  }

  const spec = GARDEN_GEMS[((color % GARDEN_GEMS.length) + GARDEN_GEMS.length) % GARDEN_GEMS.length]
  const isSpecial = special !== 'none'

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`${isSpecial ? 'h-[86%] w-[86%]' : 'h-[82%] w-[82%]'} drop-shadow-[0_1.5px_1.5px_rgba(59,36,18,0.24)]`}
    >
      {/* Line Gem high-contrast golden aura ring behind gem */}
      {(special === 'line-h' || special === 'line-v') && (
        <circle cx="32" cy="32" r="29" fill={GM_COLORS.specialLineAura} stroke={GM_COLORS.specialLineRing} strokeWidth="2.4" />
      )}

      {/* Bloom Bomb golden botanical floral collar behind gem */}
      {special === 'bomb' && (
        <g>
          <path
            d="M32 1.5 L38.5 10.5 L49.5 7.5 L50.5 18.5 L61 23.5 L54.5 32.5 L61 41.5 L50.5 46.5 L49.5 57.5 L38.5 54.5 L32 62.5 L25.5 54.5 L14.5 57.5 L13.5 46.5 L3 41.5 L9.5 32.5 L3 23.5 L13.5 18.5 L14.5 7.5 L25.5 10.5 Z"
            fill={GM_COLORS.bombAuraFill}
            stroke={GM_COLORS.bombAuraStroke}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Gem Silhouette + Multi-Facet Cuts */}
      {spec.shape === 'heart' && (
        <g>
          <path
            d="M32 56 C18 46 7 35 7 22.5 C7 14 13.8 8 21.8 8 C26.8 8 30.2 10.7 32 14.2 C33.8 10.7 37.2 8 42.2 8 C50.2 8 57 14 57 22.5 C57 35 46 46 32 56 Z"
            fill={spec.body}
            stroke={spec.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M32 16 C35 12 40 10.5 44 12 C51 14.5 53.5 22 50 30 L32 51 Z" fill={spec.shade} opacity="0.65" />
          <path d="M13 22 C13 15.5 18 11.5 23 12 C27 12.5 30 15.5 32 19 L22 33 Z" fill={spec.crown} />
          <polygon points="32,20 43,25 32,44 21,25" fill={spec.crown} stroke={spec.stroke} strokeWidth="1.2" opacity="0.92" />
          <path d="M17 19.5 C18.5 16 22 14.5 25 15.5" stroke={spec.highlight} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </g>
      )}

      {spec.shape === 'diamond' && (
        <g>
          <polygon points="32,5 57,32 32,59 7,32" fill={spec.body} stroke={spec.stroke} strokeWidth="3.2" strokeLinejoin="round" />
          <polygon points="32,5 57,32 32,32" fill={spec.shade} opacity="0.35" />
          <polygon points="32,59 57,32 32,32" fill={spec.shade} opacity="0.72" />
          <polygon points="32,5 7,32 32,32" fill={spec.crown} opacity="0.88" />
          <polygon points="32,17 45,32 32,47 19,32" fill={spec.crown} stroke={spec.stroke} strokeWidth="1.4" />
          <polygon points="32,21 39,32 32,43 25,32" fill={spec.highlight} opacity="0.48" />
          <path d="M21 27 L29 18" stroke={spec.highlight} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {spec.shape === 'octagon' && (
        <g>
          <polygon
            points="20,7 44,7 57,20 57,44 44,57 20,57 7,44 7,20"
            fill={spec.body}
            stroke={spec.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <polygon points="44,7 57,20 57,44 44,57 38,44 38,20" fill={spec.shade} opacity="0.65" />
          <polygon points="20,7 44,7 38,18 26,18" fill={spec.crown} opacity="0.9" />
          <polygon points="7,20 20,7 26,18 18,26" fill={spec.crown} opacity="0.8" />
          <polygon
            points="24,18 40,18 46,24 46,40 40,46 24,46 18,40 18,24"
            fill={spec.crown}
            stroke={spec.stroke}
            strokeWidth="1.5"
          />
          <line x1="23" y1="22" x2="36" y2="22" stroke={spec.highlight} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {spec.shape === 'teardrop' && (
        <g>
          <path
            d="M32 6 C32 6 54 27 54 40 C54 51.6 44.2 58 32 58 C19.8 58 10 51.6 10 40 C10 27 32 6 32 6 Z"
            fill={spec.body}
            stroke={spec.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M32 10 C38 22 51 32 50 42 C49 50 41 55 32 55 Z" fill={spec.shade} opacity="0.65" />
          <path d="M32 15 C32 15 44 30 44 40 C44 46.6 38.6 51 32 51 C25.4 51 20 46.6 20 40 C20 30 32 15 32 15 Z" fill={spec.crown} stroke={spec.stroke} strokeWidth="1.3" />
          <path d="M23 39 C23 32 27.5 24.5 31 20" stroke={spec.highlight} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </g>
      )}

      {spec.shape === 'hexagon' && (
        <g>
          <polygon
            points="32,5 56,18.5 56,45.5 32,59 8,45.5 8,18.5"
            fill={spec.body}
            stroke={spec.stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <polygon points="32,32 56,18.5 56,45.5 32,59" fill={spec.shade} opacity="0.65" />
          <polygon points="32,5 56,18.5 32,32 8,18.5" fill={spec.crown} opacity="0.72" />
          <polygon
            points="32,16 46,24 46,40 32,48 18,40 18,24"
            fill={spec.crown}
            stroke={spec.stroke}
            strokeWidth="1.5"
          />
          <path d="M21 25 L31 19" stroke={spec.highlight} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {spec.shape === 'round' && (
        <g>
          <circle cx="32" cy="32" r="25" fill={spec.body} stroke={spec.stroke} strokeWidth="3.2" />
          <path d="M32 7 A25 25 0 0 1 57 32 A25 25 0 0 1 32 57 Z" fill={spec.shade} opacity="0.48" />
          {/* Luminous pearlescent moonstone silver-blue inner crown */}
          <circle cx="32" cy="32" r="19.5" fill={spec.crown} stroke={spec.stroke} strokeWidth="1.2" opacity="0.94" />
          {/* Brilliant-cut inner star table */}
          <polygon
            points="32,12 37.5,24 50.5,26 41,35 43.5,48 32,41.5 20.5,48 23,35 13.5,26 26.5,24"
            fill={spec.highlight}
            stroke={spec.stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="32" r="7" fill={spec.crown} opacity="0.72" />
          <circle cx="30" cy="29.5" r="3.6" fill={spec.highlight} />
          <path d="M17 22 A18 18 0 0 1 28 13.5" stroke={spec.highlight} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </g>
      )}

      {/* Special Line Gem Directional Gleam Bands + High-Contrast Arrows */}
      {special === 'line-h' && (
        <g>
          <rect x="9" y="25" width="46" height="5" rx="2.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.5" />
          <rect x="9" y="34" width="46" height="5" rx="2.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.5" />
          <polygon points="2.5,32 13,24.5 13,39.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.7" strokeLinejoin="round" />
          <polygon points="61.5,32 51,24.5 51,39.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.7" strokeLinejoin="round" />
        </g>
      )}

      {special === 'line-v' && (
        <g>
          <rect x="25" y="9" width="5" height="46" rx="2.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.5" />
          <rect x="34" y="9" width="5" height="46" rx="2.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.5" />
          <polygon points="32,2.5 24.5,13 39.5,13" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.7" strokeLinejoin="round" />
          <polygon points="32,61.5 24.5,51 39.5,51" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.lineBandStroke} strokeWidth="1.7" strokeLinejoin="round" />
        </g>
      )}

      {/* Bloom Bomb Center Emblem */}
      {special === 'bomb' && (
        <g>
          <circle cx="32" cy="32" r="8.5" fill={GM_COLORS.lineBandFill} stroke={GM_COLORS.bombAuraStroke} strokeWidth="2.4" />
          <circle cx="32" cy="32" r="3.6" fill={GM_COLORS.bombAuraStroke} />
        </g>
      )}
    </svg>
  )
}

function gemAccessibleName(tile: GemTile | null): string {
  if (!tile) return 'empty slot'
  if (tile.special === 'prism' || tile.color < 0) return 'Prism Bloom crystal'
  const spec = GARDEN_GEMS[((tile.color % GARDEN_GEMS.length) + GARDEN_GEMS.length) % GARDEN_GEMS.length]
  if (tile.special === 'line-h') return `${spec.name}, row line gem`
  if (tile.special === 'line-v') return `${spec.name}, column line gem`
  if (tile.special === 'bomb') return `${spec.name}, bloom bomb`
  return spec.name
}

function emptyGardenGrid(): GardenGrid {
  return Array.from({ length: BOARD_SIZE }, () => new Array<GemTile | null>(BOARD_SIZE).fill(null))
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

export function GameGemMatch({ storageKey }: { storageKey: string }) {
  // SSR-safe: board is created only after mount.
  const [state, setState] = useState<GardenState | null>(null)
  const [best, setBest] = useState(0)
  const [ready, setReady] = useState(false)
  const [selected, setSelected] = useState<Cell | null>(null)
  const [cursor, setCursor] = useState<Cell>({ row: 0, col: 0 })
  const [kbVisible, setKbVisible] = useState(false)
  const [popping, setPopping] = useState<Set<string>>(new Set())
  const [swapAnim, setSwapAnim] = useState<{ a: Cell; b: Cell; invalid: boolean } | null>(null)
  const [fallMap, setFallMap] = useState<Record<number, number>>({})
  const [fallSeq, setFallSeq] = useState(0)
  const [activeEffects, setActiveEffects] = useState<SpecialEffect[]>([])
  const [popups, setPopups] = useState<(ScorePopup & { uid: number })[]>([])
  const [comboBanner, setComboBanner] = useState<{ text: string; key: number } | null>(null)
  const [shuffleNotice, setShuffleNotice] = useState(false)
  const [hintMove, setHintMove] = useState<{ a: Cell; b: Cell } | null>(null)
  const [showGuide, setShowGuide] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [finished, setFinished] = useState<null | 'over'>(null)
  const [newBest, setNewBest] = useState(false)
  const [firstRunBestSet, setFirstRunBestSet] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [liveStatus, setLiveStatus] = useState('')
  const [metrics, setMetrics] = useState({ cell: 0, stride: 0 })

  const { play, muted, toggleMuted } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement | null>(null)
  const gridSurfaceRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<GardenState | null>(null)
  const bestRef = useRef(0)
  const startBestRef = useRef(0)
  const beatDuringRunRef = useRef(false)
  const busyRef = useRef(false)
  const runTokenRef = useRef(0)
  const timersRef = useRef<Set<number>>(new Set())
  const hintTimerRef = useRef<number | null>(null)
  const comboTimerRef = useRef<number | null>(null)
  const showGuideRef = useRef(false)
  const inputModalityRef = useRef<'pointer' | 'keyboard'>('pointer')
  const guideOpenedByKbRef = useRef(false)
  const overlayOpenedAtRef = useRef(0)
  const comboSeq = useRef(0)
  const popupSeq = useRef(0)
  const dragRef = useRef<{ cell: Cell; x: number; y: number; swapped: boolean; pointerId: number } | null>(null)
  const suppressClick = useRef(false)
  const strideRef = useRef(0)
  const hiddenRef = useRef(false)
  const confirmCancelRef = useRef<HTMLButtonElement | null>(null)
  const guideCloseRef = useRef<HTMLButtonElement | null>(null)
  const guideBtnRef = useRef<HTMLButtonElement | null>(null)

  const blurActiveRootButton = useCallback(() => {
    const root = rootRef.current
    const active = document.activeElement
    if (root && active instanceof HTMLElement && root.contains(active) && active.closest('button')) {
      active.blur()
    }
  }, [])

  const clearManagedTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id)
    timersRef.current.clear()
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = null
    }
    if (comboTimerRef.current !== null) {
      window.clearTimeout(comboTimerRef.current)
      comboTimerRef.current = null
    }
  }, [])

  const scheduleTimeout = useCallback((fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id)
      fn()
    }, ms)
    timersRef.current.add(id)
    return id
  }, [])

  const commitState = useCallback((s: GardenState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const sleep = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        if (reducedRef.current) resolve()
        else scheduleTimeout(resolve, ms)
      }),
    [reducedRef, scheduleTimeout],
  )

  const armOverlayShield = useCallback(() => {
    overlayOpenedAtRef.current = performance.now()
    setOverlayGuard(true)
    scheduleTimeout(() => {
      setOverlayGuard(false)
    }, OVERLAY_SHIELD_MS)
  }, [scheduleTimeout])

  const isOverlayShielded = useCallback(() => {
    return performance.now() - overlayOpenedAtRef.current < OVERLAY_SHIELD_MS
  }, [])

  const resetAutoHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = null
    }
    if (hiddenRef.current || showGuideRef.current) return
    const cur = stateRef.current
    if (!cur || cur.over || busyRef.current) return
    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = null
      const latest = stateRef.current
      if (!latest || latest.over || busyRef.current || hiddenRef.current || showGuideRef.current) return
      const move = findBestHintMove(latest.grid)
      if (move) setHintMove(move)
    }, AUTO_HINT_IDLE_MS)
  }, [])

  const restart = useCallback(() => {
    runTokenRef.current += 1
    clearManagedTimers()
    busyRef.current = false
    dragRef.current = null
    suppressClick.current = false
    beatDuringRunRef.current = false
    startBestRef.current = bestRef.current
    setSelected(null)
    setPopping(new Set())
    setSwapAnim(null)
    setFallMap({})
    setActiveEffects([])
    setPopups([])
    setComboBanner(null)
    setShuffleNotice(false)
    setHintMove(null)
    showGuideRef.current = false
    setShowGuide(false)
    setConfirmRestart(false)
    setFinished(null)
    setNewBest(false)
    setFirstRunBestSet(false)
    setOverlayGuard(false)
    setLiveStatus('New game started. 30 moves remaining.')
    commitState(createGardenGame(Math.random))
    resetAutoHintTimer()
  }, [clearManagedTimers, commitState, resetAutoHintTimer])

  useEffect(() => {
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    const b = Number.isFinite(stored) ? stored : 0
    bestRef.current = b
    startBestRef.current = b
    setBest(b)
    setReady(true)
  }, [restart, storageKey])

  // Track pointer vs keyboard input modality for accessible modal focus handoff.
  useEffect(() => {
    const onPointerDown = () => {
      inputModalityRef.current = 'pointer'
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta' || e.key === 'Shift') return
      inputModalityRef.current = 'keyboard'
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])

  // Unmount cleanup: invalidate all async cascade loops and clear timers.
  useEffect(() => {
    return () => {
      runTokenRef.current += 1
      clearManagedTimers()
    }
  }, [clearManagedTimers])

  // Pause auto-hint timer on tab hide or window blur; resume cleanly on return.
  useEffect(() => {
    const pauseIdle = () => {
      hiddenRef.current = true
      dragRef.current = null
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current)
        hintTimerRef.current = null
      }
    }
    const resumeIdle = () => {
      if (document.hidden) return
      hiddenRef.current = false
      resetAutoHintTimer()
    }
    const onVisibility = () => {
      if (document.hidden) pauseIdle()
      else resumeIdle()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', pauseIdle)
    window.addEventListener('focus', resumeIdle)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', pauseIdle)
      window.removeEventListener('focus', resumeIdle)
    }
  }, [resetAutoHintTimer])

  // Measure responsive cell size for exact pixel swap translation.
  const hasBoard = state !== null
  useLayoutEffect(() => {
    const el = gridSurfaceRef.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const cell = w / BOARD_SIZE
      strideRef.current = cell
      setMetrics({ cell, stride: cell })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasBoard])

  const registerBest = useCallback(
    (score: number) => {
      if (score > bestRef.current) {
        bestRef.current = score
        setBest(score)
        localStorage.setItem(storageKey, String(score))
      }
    },
    [storageKey],
  )

  const showManualHint = useCallback(() => {
    const s = stateRef.current
    if (!s || s.over || busyRef.current || confirmRestart || showGuide) return
    const move = findBestHintMove(s.grid)
    if (move) {
      setHintMove(move)
      play('flip')
      setLiveStatus(
        `Hint: swap row ${move.a.row + 1} column ${move.a.col + 1} with row ${move.b.row + 1} column ${move.b.col + 1}.`,
      )
    }
  }, [confirmRestart, play, showGuide])

  const openGuide = useCallback(
    (via?: 'pointer' | 'keyboard') => {
      const modality = via ?? inputModalityRef.current
      guideOpenedByKbRef.current = modality === 'keyboard'
      if (confirmRestart) setConfirmRestart(false)
      showGuideRef.current = true
      setShowGuide(true)
      if (modality === 'pointer') blurActiveRootButton()
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current)
        hintTimerRef.current = null
      }
    },
    [blurActiveRootButton, confirmRestart],
  )

  const closeGuide = useCallback(
    (via?: 'pointer' | 'keyboard') => {
      const modality = via ?? inputModalityRef.current
      showGuideRef.current = false
      setShowGuide(false)
      resetAutoHintTimer()
      if (modality === 'keyboard') {
        guideBtnRef.current?.focus()
      } else {
        blurActiveRootButton()
      }
    },
    [blurActiveRootButton, resetAutoHintTimer],
  )

  const toggleGuide = useCallback(
    (via?: 'pointer' | 'keyboard') => {
      if (showGuideRef.current) closeGuide(via)
      else openGuide(via)
    },
    [closeGuide, openGuide],
  )

  const requestRestart = useCallback(() => {
    const s = stateRef.current
    if (!s || s.over) {
      if (isOverlayShielded()) return
      if (inputModalityRef.current === 'pointer') blurActiveRootButton()
      restart()
      return
    }
    if (s.movesLeft < MOVES_START) {
      showGuideRef.current = false
      setShowGuide(false)
      if (inputModalityRef.current === 'pointer') blurActiveRootButton()
      setConfirmRestart(true)
      armOverlayShield()
      return
    }
    if (inputModalityRef.current === 'pointer') blurActiveRootButton()
    restart()
  }, [armOverlayShield, blurActiveRootButton, isOverlayShielded, restart])

  const attemptSwap = useCallback(
    async (a: Cell, b: Cell) => {
      const s = stateRef.current
      if (!s || s.over || busyRef.current) return
      if (!areAdjacent(a, b) || !inBounds(a) || !inBounds(b)) return

      const myToken = runTokenRef.current
      setSelected(null)
      setHintMove(null)
      setShuffleNotice(false)
      setComboBanner(null)
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current)
        comboTimerRef.current = null
      }
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current)
        hintTimerRef.current = null
      }

      const execution = executeGardenSwap(s, a, b, Math.random)

      if (!execution.valid) {
        play('mismatch')
        if (!reducedRef.current) {
          busyRef.current = true
          setSwapAnim({ a, b, invalid: true })
          await sleep(INVALID_SWAP_MS)
          if (runTokenRef.current !== myToken) return
          setSwapAnim(null)
          busyRef.current = false
        }
        setLiveStatus('No match — swap undone.')
        resetAutoHintTimer()
        return
      }

      busyRef.current = true
      play('flip')
      if (!reducedRef.current) {
        setSwapAnim({ a, b, invalid: false })
        await sleep(SWAP_MS)
        if (runTokenRef.current !== myToken) return
        setSwapAnim(null)
      }

      commitState({ ...s, grid: execution.swappedGrid })
      play('move')

      let runningScore = s.score
      let showedBanner = false
      for (const step of execution.steps) {
        if (runTokenRef.current !== myToken) return
        setPopping(new Set(step.cleared.map(cellKey)))
        setActiveEffects(reducedRef.current ? [] : step.effects)

        if (!reducedRef.current && step.popups.length > 0) {
          const stamped = step.popups.map((p) => ({ ...p, uid: ++popupSeq.current }))
          setPopups(stamped)
        }

        if (step.synergyLabel) {
          showedBanner = true
          setComboBanner({ text: step.synergyLabel, key: ++comboSeq.current })
          play('merge', { pitch: 1.15 })
        } else if (step.multiplier > 1) {
          showedBanner = true
          setComboBanner({ text: `Combo ×${step.multiplier}`, key: ++comboSeq.current })
          play('eat', { pitch: Math.min(1.8, 1 + (step.multiplier - 1) * 0.14) })
        } else if (step.specialsTriggered > 0 || step.spawnedSpecials.length > 0) {
          play('merge')
        } else {
          play('match')
        }

        await sleep(POP_MS)
        if (runTokenRef.current !== myToken) return

        setPopping(new Set())
        setActiveEffects([])
        runningScore += step.gained
        if (startBestRef.current > 0 && runningScore > startBestRef.current) {
          beatDuringRunRef.current = true
        }
        commitState({
          ...s,
          grid: step.filledGrid,
          score: runningScore,
          movesLeft: execution.finalState.movesLeft,
          over: false,
          nextId: execution.finalState.nextId,
          stats: execution.finalState.stats,
        })
        if (!reducedRef.current) {
          setFallMap(step.fallDistances)
          setFallSeq((n) => n + 1)
        }
        await sleep(DROP_MS)
        if (runTokenRef.current !== myToken) return
        setFallMap({})
      }

      if (runTokenRef.current !== myToken) return
      setPopups([])
      if (execution.shuffled) {
        showedBanner = true
        setShuffleNotice(true)
        setComboBanner({ text: 'Shuffled!', key: ++comboSeq.current })
        play('turn')
      }

      const finalScore = execution.finalState.score
      if (startBestRef.current > 0 && finalScore > startBestRef.current) {
        beatDuringRunRef.current = true
      }
      commitState(execution.finalState)
      registerBest(finalScore)

      const gainedTotal = finalScore - s.score
      setLiveStatus(
        execution.finalState.over
          ? `Game over. Final score ${formatGemScore(finalScore)}.`
          : `Scored ${formatGemScore(gainedTotal)} points. ${execution.finalState.movesLeft} moves left.`,
      )

      if (execution.finalState.over) {
        const beatPrior = beatDuringRunRef.current || (startBestRef.current > 0 && finalScore > startBestRef.current)
        const firstSet = startBestRef.current === 0 && finalScore > 0
        setNewBest(beatPrior)
        setFirstRunBestSet(firstSet)
        setFinished('over')
        armOverlayShield()
        play(beatPrior || starsForScore(finalScore) >= 2 ? 'win' : 'lose')
        recordFinish(storageKey.replace(/^best:/, ''))
      } else {
        if (showedBanner) {
          const bannerToken = myToken
          comboTimerRef.current = window.setTimeout(() => {
            comboTimerRef.current = null
            if (runTokenRef.current !== bannerToken) return
            setComboBanner(null)
            setShuffleNotice(false)
          }, COMBO_BANNER_MS)
        }
        resetAutoHintTimer()
      }

      busyRef.current = false
    },
    // Refs carry timer and overlay shield helpers so the dependency list stays compact.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commitState, play, reducedRef, registerBest, sleep, storageKey],
  )

  const handleTap = useCallback(
    (cell: Cell) => {
      if (busyRef.current || !stateRef.current || stateRef.current.over || confirmRestart || showGuide) return
      setCursor(cell)
      setKbVisible(false)
      resetAutoHintTimer()
      setSelected((prev) => {
        if (!prev) {
          play('tick', { pitch: 1.05 })
          return cell
        }
        if (prev.row === cell.row && prev.col === cell.col) return null
        if (areAdjacent(prev, cell)) {
          void attemptSwap(prev, cell)
          return null
        }
        play('tick', { pitch: 1.05 })
        return cell
      })
    },
    [attemptSwap, confirmRestart, play, resetAutoHintTimer, showGuide],
  )

  const onSurfacePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      if (busyRef.current || !stateRef.current || stateRef.current.over || confirmRestart || showGuide) return
      const surface = gridSurfaceRef.current
      if (!surface) return
      const cell = clientPointToBoardCell(e.clientX, e.clientY, surface.getBoundingClientRect())
      if (!cell) return
      dragRef.current = { cell, x: e.clientX, y: e.clientY, swapped: false, pointerId: e.pointerId }
      setKbVisible(false)
      resetAutoHintTimer()
    },
    [confirmRestart, resetAutoHintTimer, showGuide],
  )

  const onSurfacePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = dragRef.current
      if (!d || d.swapped || d.pointerId !== e.pointerId) return
      const dx = e.clientX - d.x
      const dy = e.clientY - d.y
      const threshold = Math.max(12, strideRef.current * 0.32)
      if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return
      const horizontal = Math.abs(dx) > Math.abs(dy)
      const target: Cell = horizontal
        ? { row: d.cell.row, col: d.cell.col + (dx > 0 ? 1 : -1) }
        : { row: d.cell.row + (dy > 0 ? 1 : -1), col: d.cell.col }
      d.swapped = true
      if (e.target instanceof Element && e.target.closest('[data-testid="gem"]')) {
        suppressClick.current = true
      }
      dragRef.current = null
      if (!inBounds(target)) return
      setSelected(null)
      setCursor(target)
      void attemptSwap(d.cell, target)
    },
    [attemptSwap],
  )

  const onSurfacePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = dragRef.current
      dragRef.current = null
      if (!d || d.swapped) return
      const hitGemCell = e.target instanceof Element && e.target.closest('[data-testid="gem"]') !== null
      const dx = e.clientX - d.x
      const dy = e.clientY - d.y
      const threshold = Math.max(12, strideRef.current * 0.32)
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= threshold) {
        const horizontal = Math.abs(dx) > Math.abs(dy)
        const target: Cell = horizontal
          ? { row: d.cell.row, col: d.cell.col + (dx > 0 ? 1 : -1) }
          : { row: d.cell.row + (dy > 0 ? 1 : -1), col: d.cell.col }
        if (hitGemCell) suppressClick.current = true
        if (inBounds(target)) {
          setSelected(null)
          setCursor(target)
          void attemptSwap(d.cell, target)
        }
        return
      }
      if (hitGemCell) suppressClick.current = true
      handleTap(d.cell)
    },
    [attemptSwap, handleTap],
  )

  const onSurfacePointerCancel = useCallback(() => {
    dragRef.current = null
    suppressClick.current = false
  }, [])

  const onSurfaceClick = useCallback(() => {
    suppressClick.current = false
  }, [])

  // Keyboard roving focus on the single tabIndex=0 board container
  const onBoardKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const s = stateRef.current
      if (!s || s.over || confirmRestart || showGuide) return
      if (busyRef.current) return

      let dr = 0
      let dc = 0
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dr = -1
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dr = 1
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dc = -1
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dc = 1

      if (dr !== 0 || dc !== 0) {
        e.preventDefault()
        setKbVisible(true)
        resetAutoHintTimer()
        if (selected) {
          const target: Cell = { row: selected.row + dr, col: selected.col + dc }
          if (inBounds(target)) {
            setCursor(target)
            void attemptSwap(selected, target)
          }
          return
        }
        setCursor((prev) => ({
          row: Math.max(0, Math.min(BOARD_SIZE - 1, prev.row + dr)),
          col: Math.max(0, Math.min(BOARD_SIZE - 1, prev.col + dc)),
        }))
        return
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setKbVisible(true)
        resetAutoHintTimer()
        setSelected((prev) => {
          if (prev && prev.row === cursor.row && prev.col === cursor.col) return null
          play('tick', { pitch: 1.05 })
          return { ...cursor }
        })
        return
      }

      if (e.key === 'Escape' && selected) {
        e.preventDefault()
        setSelected(null)
      }
    },
    [attemptSwap, confirmRestart, cursor, play, resetAutoHintTimer, selected, showGuide],
  )

  // Global keyboard shortcuts (H Hint, M Mute, ? Guide, R Restart, Esc cancel) + 400ms overlay shield
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return

      // Block Enter / Space / R accidental triggers during 400ms overlay shield
      if ((finished === 'over' || confirmRestart) && isOverlayShielded()) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'r' || e.key === 'R') {
          e.preventDefault()
          e.stopPropagation()
          return
        }
      }

      if (e.key === 'Escape') {
        if (showGuide) {
          e.preventDefault()
          closeGuide('keyboard')
        } else if (confirmRestart) {
          e.preventDefault()
          setConfirmRestart(false)
        } else if (selected) {
          e.preventDefault()
          setSelected(null)
        }
        return
      }

      if (e.key === '?') {
        if (finished !== 'over' && !confirmRestart) {
          e.preventDefault()
          toggleGuide('keyboard')
        }
        return
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault()
        showManualHint()
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault()
        toggleMuted()
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        if (finished === 'over') {
          if (!isOverlayShielded()) restart()
        } else if (!confirmRestart && !showGuide) {
          requestRestart()
        }
      }
    }
    window.addEventListener('keydown', onWindowKeyDown)
    return () => window.removeEventListener('keydown', onWindowKeyDown)
  }, [closeGuide, confirmRestart, finished, isOverlayShielded, requestRestart, restart, selected, showGuide, showManualHint, toggleGuide, toggleMuted])

  useEffect(() => {
    if (confirmRestart) {
      if (inputModalityRef.current === 'keyboard') {
        confirmCancelRef.current?.focus()
      } else {
        blurActiveRootButton()
      }
    } else if (inputModalityRef.current === 'pointer') {
      blurActiveRootButton()
    }
  }, [blurActiveRootButton, confirmRestart])

  useEffect(() => {
    if (showGuide) {
      if (guideOpenedByKbRef.current) {
        guideCloseRef.current?.focus()
      } else {
        blurActiveRootButton()
      }
    }
  }, [blurActiveRootButton, showGuide])

  useEffect(() => {
    if (finished === 'over' && inputModalityRef.current === 'pointer') {
      blurActiveRootButton()
    }
  }, [blurActiveRootButton, finished])

  const movesLeft = state?.movesLeft ?? MOVES_START
  const score = state?.score ?? 0
  const displayBest = Math.max(best, score)
  const stars = starsForScore(score)
  const progressPct = starProgressPct(score)
  const nextStar = nextStarTarget(score)
  const isLowMoves = ready && !finished && movesLeft > 0 && movesLeft <= LOW_MOVES_THRESHOLD
  const stride = metrics.stride

  const stats = useMemo(
    () => [
      { label: 'Score', value: formatGemScore(score), testId: 'score' },
      { label: 'Moves', value: movesLeft, testId: 'moves' },
      { label: 'Best', value: formatGemScore(displayBest), testId: 'best' },
    ],
    [displayBest, movesLeft, score],
  )

  const headerActions = useMemo(
    () => (
      <>
        <button
          ref={guideBtnRef}
          type="button"
          data-testid="gm-guide-btn"
          aria-label="How to play and special gems guide"
          aria-expanded={showGuide}
          aria-controls="gm-guide-dialog"
          aria-pressed={showGuide}
          title="Special gems & star goals (?)"
          disabled={!ready || finished === 'over'}
          onClick={(e) => toggleGuide(e.detail > 0 ? 'pointer' : undefined)}
          className="gm-btn btn-press inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center gap-1.5 rounded-[10px] lg:w-auto lg:px-3"
        >
          <GuideSvg />
          <span className="hidden text-sm font-bold lg:inline">Rules</span>
        </button>
        <button
          type="button"
          data-testid="gm-hint-btn"
          aria-label="Show move hint (H)"
          title="Show move hint (H)"
          disabled={!ready || finished === 'over' || confirmRestart || showGuide}
          onClick={showManualHint}
          className="gm-btn btn-press inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center gap-1.5 rounded-[10px] lg:w-auto lg:px-3"
        >
          <HintSvg />
          <span className="hidden text-sm font-bold lg:inline">Hint</span>
        </button>
        <button
          type="button"
          data-testid="gm-mute-btn"
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
          onClick={toggleMuted}
          className="gm-btn btn-press inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center rounded-[10px]"
        >
          <SoundSvg muted={muted} />
        </button>
      </>
    ),
    [confirmRestart, finished, muted, ready, showGuide, showManualHint, toggleGuide, toggleMuted],
  )

  const overlayTitle = newBest ? 'New Best!' : stars >= 1 ? 'Jewel Box Complete!' : 'Out of Moves'
  const overlayVariant: 'win' | 'lose' | 'draw' = newBest || stars >= 2 ? 'win' : stars === 1 ? 'draw' : 'lose'

  const grid = state?.grid ?? emptyGardenGrid()
  const runStats = state?.stats ?? { maxCombo: 0, specialsCreated: 0, specialsTriggered: 0, gemsCleared: 0 }
  const star1NotchPct = `${(STAR_THRESHOLDS[0] / STAR_THRESHOLDS[2]) * 100}%`
  const star2NotchPct = `${(STAR_THRESHOLDS[1] / STAR_THRESHOLDS[2]) * 100}%`

  return (
    <div
      ref={rootRef}
      data-gm-root=""
      data-low-moves={isLowMoves ? 'true' : 'false'}
      data-game-over={finished === 'over' ? 'true' : 'false'}
      data-overlay-guard={overlayGuard ? 'true' : 'false'}
      className="w-full"
    >
      <style>{SCOPED_CSS}</style>
      <p className="sr-only" aria-live="polite">
        {liveStatus}
      </p>

      <GameShell
        compactHeader
        stats={stats}
        headerActions={headerActions}
        onNewGame={requestRestart}
        newGameLabel="New"
        newGameVariant="ghost"
        newGameDisabled={!ready || finished === 'over'}
        muted={muted}
        onToggleMute={toggleMuted}
        maxWidthClassName="max-w-[34rem] lg:max-w-[47.5rem]"
      >
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,468px)_minmax(0,264px)] lg:items-start lg:gap-4">
          {/* Primary Column: Compact Star Progress Strip + Botanical Jewel Box Board */}
          <div className="flex flex-col items-center gap-1.5">
            {/* Fixed-height 36px Star Milestone & Live Status Strip (zero layout shift) */}
            <div
              data-testid="gm-star-bar"
              className="gm-board-size flex h-9 items-center justify-between gap-2 rounded-xl border px-2.5"
              style={{
                backgroundColor: GM_COLORS.panelBg,
                borderColor: GM_COLORS.panelBorder,
                color: GM_COLORS.inkDeep,
              }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <div className="flex shrink-0 items-center gap-0.5" aria-label={`${stars} of 3 stars earned`}>
                  {[1, 2, 3].map((n) => (
                    <StarSvg key={n} filled={stars >= n} size={15} />
                  ))}
                </div>
                <div
                  className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full border"
                  style={{
                    backgroundColor: GM_COLORS.starTrack,
                    borderColor: GM_COLORS.panelBorder,
                  }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: GM_COLORS.starFill,
                    }}
                  />
                  {/* Dynamic star milestone notch dividers aligned with STAR_THRESHOLDS */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 w-px"
                    style={{ left: star1NotchPct, backgroundColor: GM_COLORS.woodOuter }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 w-px"
                    style={{ left: star2NotchPct, backgroundColor: GM_COLORS.woodOuter }}
                  />
                </div>
              </div>

              {/* Right status pill: Combo / Shuffle / Low Moves / Next Star Target */}
              {comboBanner && !finished ? (
                <span
                  key={comboBanner.key}
                  data-testid="gm-combo-pill"
                  className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-extrabold leading-tight"
                  style={{
                    backgroundColor: shuffleNotice ? GM_COLORS.shuffleBadgeBg : GM_COLORS.comboBadgeBg,
                    borderColor: GM_COLORS.comboBadgeBorder,
                    color: GM_COLORS.comboBadgeInk,
                  }}
                >
                  {comboBanner.text}
                </span>
              ) : isLowMoves ? (
                <span
                  data-testid="gm-low-moves"
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-extrabold leading-tight tabular-nums ${
                    reduced ? '' : 'gm-low-pulse'
                  }`}
                  style={{
                    backgroundColor: GM_COLORS.lowMovesBg,
                    borderColor: GM_COLORS.lowMovesBorder,
                    color: GM_COLORS.lowMovesInk,
                  }}
                >
                  {movesLeft} left!
                </span>
              ) : (
                <span
                  data-testid="gm-target-pill"
                  className="shrink-0 text-[11px] font-bold leading-tight tabular-nums"
                  style={{ color: GM_COLORS.inkSoft }}
                >
                  {nextStar ? `${nextStar.stars}★ ${formatGemScore(nextStar.target)}` : '3★ Crown!'}
                </span>
              )}
            </div>

            {/* Square Botanical Jewel Box Frame */}
            <div
              tabIndex={0}
              role="grid"
              aria-label="Gem Match 8 by 8 jewel box board"
              aria-activedescendant={`gm-cell-${cursor.row}-${cursor.col}`}
              data-testid="gemmatch-board"
              onKeyDown={onBoardKeyDown}
              onFocus={() => setKbVisible(true)}
              onBlur={() => setKbVisible(false)}
              className="gm-wood-frame gm-board-size relative aspect-square select-none rounded-2xl p-1.5 outline-none sm:p-2"
            >
              {/* Recessed Linen Jewel Tray */}
              <div
                ref={gridSurfaceRef}
                data-testid="gm-grid-surface"
                onPointerDown={onSurfacePointerDown}
                onPointerMove={onSurfacePointerMove}
                onPointerUp={onSurfacePointerUp}
                onPointerCancel={onSurfacePointerCancel}
                onClick={onSurfaceClick}
                className="relative h-full w-full overflow-hidden rounded-xl border"
                style={{
                  backgroundColor: GM_COLORS.trayLight,
                  borderColor: GM_COLORS.woodInnerRim,
                }}
              >
                {/* 8x8 Recessed Linen Pockets & Faceted Gems (Zero cell buttons -> ux-audit small=0, 1 tab stop) */}
                <div
                  className="grid h-full w-full"
                  style={{
                    gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
                  }}
                >
                  {grid.map((row, r) =>
                    row.map((tile, c) => {
                      const here = { row: r, col: c }
                      const k = `${r},${c}`
                      const isSel = selected?.row === r && selected?.col === c
                      const isHinted =
                        !isSel &&
                        ((hintMove?.a.row === r && hintMove?.a.col === c) ||
                          (hintMove?.b.row === r && hintMove?.b.col === c))
                      const isCursor =
                        kbVisible && !finished && !confirmRestart && !showGuide && cursor.row === r && cursor.col === c
                      const isPop = popping.has(k)
                      const inSwap =
                        swapAnim &&
                        ((swapAnim.a.row === r && swapAnim.a.col === c) ||
                          (swapAnim.b.row === r && swapAnim.b.col === c))
                      let gx = 0
                      let gy = 0
                      if (inSwap && stride > 0) {
                        const other = swapAnim.a.row === r && swapAnim.a.col === c ? swapAnim.b : swapAnim.a
                        gx = (other.col - c) * stride
                        gy = (other.row - r) * stride
                      }
                      const fallRows = tile ? fallMap[tile.id] ?? 0 : 0
                      const slideClass = inSwap ? (swapAnim.invalid ? 'gm-slide-back' : 'gm-slide') : ''
                      const fallClass = !reduced && fallRows > 0 && !isPop && !inSwap ? 'gm-fall' : ''
                      const isDarkPocket = (r + c) % 2 === 1
                      const specialKind = tile?.special ?? 'none'
                      const popGemColor =
                        tile && tile.color >= 0
                          ? GARDEN_GEMS[((tile.color % GARDEN_GEMS.length) + GARDEN_GEMS.length) % GARDEN_GEMS.length]
                          : null

                      const animStyle: CSSProperties = {
                        ['--gx' as string]: `${gx}px`,
                        ['--gy' as string]: `${gy}px`,
                        ['--drop-y' as string]: `-${fallRows * 100}%`,
                        transform: isSel && !inSwap && !isPop ? 'scale(1.07) translateY(-1px)' : undefined,
                        filter:
                          isSel && !inSwap && !isPop
                            ? `drop-shadow(0 3px 4px ${GM_COLORS.selectedGlow})`
                            : undefined,
                        transition: reduced ? undefined : 'transform 120ms ease, filter 120ms ease',
                      }

                      return (
                        <div
                          key={k}
                          id={`gm-cell-${r}-${c}`}
                          role="gridcell"
                          data-testid="gem"
                          data-row={r}
                          data-col={c}
                          data-special={specialKind}
                          aria-selected={isSel}
                          aria-label={`${gemAccessibleName(tile)} at row ${r + 1}, column ${c + 1}`}
                          onClick={() => {
                            if (suppressClick.current) {
                              suppressClick.current = false
                              return
                            }
                            handleTap(here)
                          }}
                          className="relative flex items-center justify-center"
                          style={{
                            backgroundColor: isSel
                              ? GM_COLORS.selectedFill
                              : isHinted
                                ? GM_COLORS.hintFill
                                : isDarkPocket
                                  ? GM_COLORS.trayDark
                                  : GM_COLORS.trayLight,
                            boxShadow: `inset 0 1px 2px ${GM_COLORS.trayPocketShadow}`,
                          }}
                        >
                          {/* Cell-fitted high-contrast special gem aura ring */}
                          {specialKind !== 'none' && !isSel && !isPop && (
                            <span
                              aria-hidden="true"
                              data-testid="gm-special-aura"
                              className="pointer-events-none absolute inset-[2px] rounded-[10px]"
                              style={{
                                border: `2px solid ${
                                  specialKind === 'prism'
                                    ? GM_COLORS.prismAuraStroke
                                    : specialKind === 'bomb'
                                      ? GM_COLORS.bombAuraStroke
                                      : GM_COLORS.specialLineRing
                                }`,
                                boxShadow: `inset 0 0 0 1.5px ${
                                  specialKind === 'prism'
                                    ? GM_COLORS.prismAuraFill
                                    : specialKind === 'bomb'
                                      ? GM_COLORS.bombAuraFill
                                      : GM_COLORS.specialLineAura
                                }`,
                              }}
                            />
                          )}

                          {/* Rounded botanical golden glow selection ring (replaces sharp square dark box) */}
                          {isSel && (
                            <span
                              aria-hidden="true"
                              data-testid="gm-selected-ring"
                              className="pointer-events-none absolute inset-[2px] z-10 rounded-[11px]"
                              style={{
                                border: `2.5px solid ${GM_COLORS.selectedRing}`,
                                boxShadow: `0 0 0 2px ${GM_COLORS.selectedGlow}, inset 0 0 0 1.5px ${GM_COLORS.starFilledCore}`,
                              }}
                            />
                          )}

                          {/* Rounded botanical hint ring */}
                          {isHinted && !isSel && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-[2px] z-10 rounded-[11px]"
                              style={{
                                border: `2px solid ${GM_COLORS.hintRing}`,
                              }}
                            />
                          )}

                          {/* Rounded keyboard roving cursor ring */}
                          {isCursor && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-[1.5px] z-15 rounded-[10px]"
                              style={{
                                border: `2.5px solid ${GM_COLORS.cursorRing}`,
                              }}
                            />
                          )}

                          {tile && (
                            <span
                              key={fallRows > 0 ? `${tile.id}-f${fallSeq}` : `${tile.id}`}
                              className={`pointer-events-none flex h-full w-full items-center justify-center ${slideClass} ${fallClass} ${
                                isPop && !reduced ? 'gm-pop' : ''
                              } ${isHinted && !reduced ? 'gm-hint-pulse' : ''}`}
                              style={animStyle}
                            >
                              <GemSvg color={tile.color} special={tile.special} />
                            </span>
                          )}

                          {isPop && !reduced && (
                            <>
                              <span
                                aria-hidden="true"
                                className="gm-burst pointer-events-none absolute h-[58%] w-[58%] rounded-full border-2"
                                style={{
                                  borderColor: popGemColor ? popGemColor.crown : GM_COLORS.beamGlow,
                                  backgroundColor: GM_COLORS.selectedGlow,
                                }}
                              />
                              <span
                                aria-hidden="true"
                                className="gm-shard-1 pointer-events-none absolute h-1.5 w-1.5 rounded-[1px]"
                                style={{ backgroundColor: popGemColor ? popGemColor.highlight : GM_COLORS.beamCore }}
                              />
                              <span
                                aria-hidden="true"
                                className="gm-shard-2 pointer-events-none absolute h-1.5 w-1.5 rounded-[1px]"
                                style={{ backgroundColor: popGemColor ? popGemColor.crown : GM_COLORS.starFilledCore }}
                              />
                              <span
                                aria-hidden="true"
                                className="gm-shard-3 pointer-events-none absolute h-1.5 w-1.5 rounded-[1px]"
                                style={{ backgroundColor: popGemColor ? popGemColor.crown : GM_COLORS.starFilledCore }}
                              />
                              <span
                                aria-hidden="true"
                                className="gm-shard-4 pointer-events-none absolute h-1.5 w-1.5 rounded-[1px]"
                                style={{ backgroundColor: popGemColor ? popGemColor.highlight : GM_COLORS.beamCore }}
                              />
                            </>
                          )}
                        </div>
                      )
                    }),
                  )}
                </div>

                {/* Special Detonation Beams, Shockwaves & Prism Rays SVG Layer */}
                {activeEffects.length > 0 && !reduced && (
                  <svg
                    viewBox={`0 0 ${BOARD_SIZE * 100} ${BOARD_SIZE * 100}`}
                    aria-hidden="true"
                    data-testid="gm-vfx-layer"
                    className="pointer-events-none absolute inset-0 z-20 h-full w-full"
                  >
                    {activeEffects.map((eff, idx) => {
                      const cx = (eff.col + 0.5) * 100
                      const cy = (eff.row + 0.5) * 100
                      if (eff.kind === 'beam-h') {
                        return (
                          <g key={idx} className="gm-beam" style={{ transformOrigin: `${cx}px ${cy}px` }}>
                            <rect x={0} y={cy - 22} width={BOARD_SIZE * 100} height={44} fill={GM_COLORS.beamGlow} opacity="0.55" />
                            <rect x={0} y={cy - 9} width={BOARD_SIZE * 100} height={18} fill={GM_COLORS.beamCore} />
                          </g>
                        )
                      }
                      if (eff.kind === 'beam-v') {
                        return (
                          <g key={idx} className="gm-beam" style={{ transformOrigin: `${cx}px ${cy}px` }}>
                            <rect x={cx - 22} y={0} width={44} height={BOARD_SIZE * 100} fill={GM_COLORS.beamGlow} opacity="0.55" />
                            <rect x={cx - 9} y={0} width={18} height={BOARD_SIZE * 100} fill={GM_COLORS.beamCore} />
                          </g>
                        )
                      }
                      if (eff.kind === 'bomb' || eff.kind === 'grand-bomb') {
                        const rad = eff.kind === 'grand-bomb' ? 240 : 155
                        return (
                          <circle
                            key={idx}
                            cx={cx}
                            cy={cy}
                            r={rad}
                            fill={GM_COLORS.selectedGlow}
                            stroke={GM_COLORS.shockwaveStroke}
                            strokeWidth="12"
                            className="gm-shockwave"
                            style={{ transformOrigin: `${cx}px ${cy}px` }}
                          />
                        )
                      }
                      if (eff.kind === 'prism-ray' && eff.targets) {
                        return (
                          <g key={idx} className="gm-beam" style={{ transformOrigin: `${cx}px ${cy}px` }}>
                            {eff.targets.map((t, ti) => (
                              <line
                                key={ti}
                                x1={cx}
                                y1={cy}
                                x2={(t.col + 0.5) * 100}
                                y2={(t.row + 0.5) * 100}
                                stroke={GM_COLORS.beamGlow}
                                strokeWidth="10"
                                strokeLinecap="round"
                              />
                            ))}
                          </g>
                        )
                      }
                      if (eff.kind === 'supernova') {
                        return (
                          <rect
                            key={idx}
                            x={0}
                            y={0}
                            width={BOARD_SIZE * 100}
                            height={BOARD_SIZE * 100}
                            fill={GM_COLORS.beamCore}
                            opacity="0.7"
                            className="gm-beam"
                          />
                        )
                      }
                      return null
                    })}
                  </svg>
                )}

                {/* Floating Score Popups near matched clusters (suppressed under reduced-motion) */}
                {popups.length > 0 && !reduced && (
                  <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden" aria-hidden="true">
                    {popups.map((p) => {
                      const leftPct = Math.max(18, Math.min(82, ((p.col + 0.5) / BOARD_SIZE) * 100))
                      const topPct = Math.max(14, Math.min(86, ((p.row + 0.5) / BOARD_SIZE) * 100))
                      return (
                        <span
                          key={p.uid}
                          data-testid="gm-score-popup"
                          className="gm-popup absolute whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums shadow-md"
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            backgroundColor: GM_COLORS.popupBg,
                            color: GM_COLORS.popupInk,
                            border: `1.5px solid ${GM_COLORS.starFilledCore}`,
                          }}
                        >
                          {p.label ? `${p.label} ` : ''}+{formatGemScore(p.points)}
                        </span>
                      )
                    })}
                  </div>
                )}

                {/* Full-Board 0-Inset PlayZone (touch-action: none across rows 0..7, zero scroll hijack) */}
                {!finished && !confirmRestart && !showGuide && (
                  <PlayZone top={0} bottom={0} left={0} right={0} axis="none" style={{ zIndex: 30 }} />
                )}
              </div>

              {/* Mobile & Desktop Quick Guide Sheet (? button: Special Gems + Star Goals) */}
              {showGuide && !finished && (
                <div
                  id="gm-guide-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Special gems and star goals guide"
                  data-testid="gm-guide-overlay"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) closeGuide('pointer')
                  }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div
                    data-overlay-panel=""
                    className="flex flex-col rounded-2xl text-left"
                    style={{
                      backgroundColor: GM_COLORS.overlayCardBg,
                      border: `3px solid ${GM_COLORS.overlayCardBorder}`,
                      boxShadow: `0 5px 0 ${GM_COLORS.overlayCardShadow}`,
                      color: GM_COLORS.inkDeep,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold tracking-tight sm:text-base">Jewel Box Guide</p>
                      <button
                        ref={guideCloseRef}
                        type="button"
                        data-testid="gm-guide-close"
                        aria-label="Close guide"
                        onClick={(e) => closeGuide(e.detail > 0 ? 'pointer' : undefined)}
                        className="gm-btn btn-press inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-xl"
                      >
                        <CloseSvg />
                      </button>
                    </div>

                    {/* Star Goals */}
                    <div className="mt-1">
                      <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: GM_COLORS.inkSoft }}>
                        Star Goals
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {STAR_THRESHOLDS.map((threshold, idx) => {
                          const achieved = score >= threshold
                          return (
                            <div
                              key={threshold}
                              className="flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[11px] font-extrabold tabular-nums"
                              style={{
                                background: achieved
                                  ? `linear-gradient(180deg, ${GM_COLORS.badgeGoldHighlight}, ${GM_COLORS.badgeGoldBg})`
                                  : GM_COLORS.pillBg,
                                borderColor: achieved ? GM_COLORS.badgeGoldBorder : GM_COLORS.panelBorder,
                                color: achieved ? GM_COLORS.badgeGoldInk : GM_COLORS.inkDeep,
                              }}
                            >
                              <StarSvg filled={achieved} size={12} />
                              <span>{idx + 1}★</span>
                              <span>{formatGemScore(threshold)}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Special Gems */}
                    <div className="mt-1.5">
                      <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: GM_COLORS.inkSoft }}>
                        Special Gems
                      </p>
                      <ul className="space-y-1 text-[11px] leading-tight">
                        <li className="flex items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                            style={{ backgroundColor: GM_COLORS.trayLight, borderColor: GM_COLORS.panelBorder }}
                          >
                            <GemSvg color={0} special="line-h" />
                          </span>
                          <span>
                            <strong>Match 4</strong> → Line Gem clears a row or column
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                            style={{ backgroundColor: GM_COLORS.trayLight, borderColor: GM_COLORS.panelBorder }}
                          >
                            <GemSvg color={2} special="bomb" />
                          </span>
                          <span>
                            <strong>L / T Match</strong> → Bloom Bomb blasts 3×3
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                            style={{ backgroundColor: GM_COLORS.trayLight, borderColor: GM_COLORS.panelBorder }}
                          >
                            <GemSvg color={-1} special="prism" />
                          </span>
                          <span>
                            <strong>Match 5</strong> → Prism clears all of swapped color
                          </span>
                        </li>
                      </ul>
                      <p
                        className="mt-1.5 border-t pt-1 text-[11px] font-bold"
                        style={{ borderColor: GM_COLORS.panelBorder, color: GM_COLORS.inkSoft }}
                      >
                        Swap any two special gems for a mega combo blast!
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* UX #8 Mid-Game Restart Confirmation Modal */}
              {confirmRestart && !finished && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Confirm restart"
                  data-testid="gm-confirm-overlay"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div
                    data-overlay-panel=""
                    className="flex flex-col items-center rounded-2xl text-center"
                    style={{
                      backgroundColor: GM_COLORS.overlayCardBg,
                      border: `3px solid ${GM_COLORS.overlayCardBorder}`,
                      boxShadow: `0 5px 0 ${GM_COLORS.overlayCardShadow}`,
                      color: GM_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-base font-extrabold tracking-tight">Start a fresh jewel box?</p>
                    <p className="text-xs font-medium leading-snug" style={{ color: GM_COLORS.inkSoft }}>
                      Current score ({formatGemScore(score)}) and {movesLeft} remaining move{movesLeft === 1 ? '' : 's'} will reset.
                    </p>
                    <div className="mt-2 grid w-full grid-cols-2 gap-2">
                      <button
                        ref={confirmCancelRef}
                        type="button"
                        data-testid="gm-confirm-cancel"
                        onClick={(e) => {
                          if (isOverlayShielded()) return
                          if (e.detail > 0 || inputModalityRef.current === 'pointer') blurActiveRootButton()
                          setConfirmRestart(false)
                        }}
                        className="gm-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        Keep Playing
                      </button>
                      <button
                        type="button"
                        data-testid="gm-confirm-accept"
                        onClick={(e) => {
                          if (isOverlayShielded()) return
                          if (e.detail > 0 || inputModalityRef.current === 'pointer') blurActiveRootButton()
                          restart()
                        }}
                        className="gm-accent-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                      >
                        Restart
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Game Over Cozy Botanical Overlay (400ms shield, keepSeat -> 0 board stretch, single Primary CTA) */}
              <GameOverlay
                show={finished === 'over'}
                variant={overlayVariant}
                tone="cozy"
                compact
                keepSeat
                quietNext
                title={overlayTitle}
                testId="game-over"
              >
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <div className="flex items-center gap-0.5" aria-label={`${stars} of 3 stars`}>
                    {[1, 2, 3].map((n) => (
                      <StarSvg key={n} filled={stars >= n} size={18} />
                    ))}
                  </div>
                  <span
                    data-testid="gm-final-score"
                    className="text-base font-extrabold tabular-nums"
                    style={{ color: GM_COLORS.inkDeep }}
                  >
                    {formatGemScore(score)}
                  </span>
                  {newBest && (
                    <span
                      data-testid="gm-new-best-badge"
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold shadow-xs"
                      style={{
                        background: `linear-gradient(180deg, ${GM_COLORS.badgeGoldHighlight}, ${GM_COLORS.badgeGoldBg})`,
                        borderColor: GM_COLORS.badgeGoldBorder,
                        color: GM_COLORS.badgeGoldInk,
                      }}
                    >
                      <StarSvg filled size={12} />
                      <span>New Best!</span>
                    </span>
                  )}
                  {!newBest && firstRunBestSet && (
                    <span
                      data-testid="gm-first-best-badge"
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold shadow-xs"
                      style={{
                        background: `linear-gradient(180deg, ${GM_COLORS.badgeGoldHighlight}, ${GM_COLORS.badgeGoldBg})`,
                        borderColor: GM_COLORS.badgeGoldBorder,
                        color: GM_COLORS.badgeGoldInk,
                      }}
                    >
                      <StarSvg filled size={12} />
                      <span>Best Recorded</span>
                    </span>
                  )}
                </div>

                <p className="text-xs font-semibold tabular-nums" style={{ color: GM_COLORS.inkSoft }}>
                  Max Combo ×{Math.max(1, runStats.maxCombo)} · {runStats.specialsTriggered} special
                  {runStats.specialsTriggered === 1 ? '' : 's'} · {runStats.gemsCleared} gems
                </p>

                <button
                  type="button"
                  data-testid="gm-play-again-btn"
                  onClick={(e) => {
                    if (isOverlayShielded()) return
                    if (e.detail > 0 || inputModalityRef.current === 'pointer') blurActiveRootButton()
                    restart()
                  }}
                  className="gm-primary-btn btn-press inline-flex min-h-11 w-full max-w-[200px] items-center justify-center rounded-xl px-4 text-sm font-extrabold"
                >
                  Play Again
                </button>
              </GameOverlay>
            </div>
          </div>

          {/* Desktop Right Side Card (Botanical Jewel Box Goals, Special Gem Guide & Run Stats — hidden < 1024px) */}
          <aside
            aria-label="Jewel box guide and run summary"
            className="hidden flex-col gap-2.5 lg:flex"
            onMouseDown={preventPointerFocus}
            onClick={blurAfterPointerClick}
          >
            {/* Star Milestones & Run Stats Card */}
            <div
              className="rounded-2xl border p-3"
              style={{
                backgroundColor: GM_COLORS.panelBg,
                borderColor: GM_COLORS.panelBorder,
                color: GM_COLORS.inkDeep,
              }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: GM_COLORS.inkSoft }}>
                  Star Goals
                </span>
                <span className="text-xs font-extrabold tabular-nums">{stars} / 3 ★</span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {STAR_THRESHOLDS.map((threshold, idx) => {
                  const achieved = score >= threshold
                  const labels = ['Sprout Jewel', 'Golden Bloom', 'Crown Jewel']
                  return (
                    <li
                      key={threshold}
                      className="flex items-center justify-between rounded-lg border px-2 py-1"
                      style={{
                        background: achieved
                          ? `linear-gradient(180deg, ${GM_COLORS.badgeGoldHighlight}, ${GM_COLORS.badgeGoldBg})`
                          : GM_COLORS.pillBg,
                        borderColor: achieved ? GM_COLORS.badgeGoldBorder : GM_COLORS.panelBorder,
                        color: achieved ? GM_COLORS.badgeGoldInk : GM_COLORS.inkDeep,
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <StarSvg filled={achieved} size={14} />
                        <span>{labels[idx]}</span>
                      </span>
                      <span className="font-extrabold tabular-nums">{formatGemScore(threshold)}</span>
                    </li>
                  )
                })}
              </ul>
              <div
                className="mt-2.5 grid grid-cols-3 gap-1 border-t pt-2 text-center"
                style={{ borderColor: GM_COLORS.panelBorder }}
              >
                <div>
                  <p className="text-[10px] font-bold uppercase" style={{ color: GM_COLORS.inkSoft }}>
                    Combo
                  </p>
                  <p className="text-xs font-extrabold tabular-nums">×{Math.max(1, runStats.maxCombo)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase" style={{ color: GM_COLORS.inkSoft }}>
                    Specials
                  </p>
                  <p className="text-xs font-extrabold tabular-nums">{runStats.specialsTriggered}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase" style={{ color: GM_COLORS.inkSoft }}>
                    Cleared
                  </p>
                  <p className="text-xs font-extrabold tabular-nums">{runStats.gemsCleared}</p>
                </div>
              </div>
            </div>

            {/* Special Gems & Synergies Legend Card */}
            <div
              className="rounded-2xl border p-3"
              style={{
                backgroundColor: GM_COLORS.panelBg,
                borderColor: GM_COLORS.panelBorder,
                color: GM_COLORS.inkDeep,
              }}
            >
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: GM_COLORS.inkSoft }}>
                Special Gems
              </p>
              <ul className="space-y-1.5 text-[11px] leading-snug">
                <li className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border" style={{ backgroundColor: GM_COLORS.trayLight, borderColor: GM_COLORS.panelBorder }}>
                    <GemSvg color={0} special="line-h" />
                  </span>
                  <span>
                    <strong>Match 4</strong> → Line Gem clears a full row or column
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border" style={{ backgroundColor: GM_COLORS.trayLight, borderColor: GM_COLORS.panelBorder }}>
                    <GemSvg color={2} special="bomb" />
                  </span>
                  <span>
                    <strong>L / T Match</strong> → Bloom Bomb blasts a 3×3 area
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border" style={{ backgroundColor: GM_COLORS.trayLight, borderColor: GM_COLORS.panelBorder }}>
                    <GemSvg color={-1} special="prism" />
                  </span>
                  <span>
                    <strong>Match 5</strong> → Prism clears every gem of swapped color
                  </span>
                </li>
              </ul>
              <p className="mt-2 border-t pt-1.5 text-[11px] font-semibold" style={{ borderColor: GM_COLORS.panelBorder, color: GM_COLORS.inkSoft }}>
                Swap any two special gems together for a combo blast!
              </p>
            </div>

            {/* Compact Desktop Controls Card */}
            <div
              className="rounded-2xl border px-3 py-2 text-[11px] leading-relaxed"
              style={{
                backgroundColor: GM_COLORS.pillBg,
                borderColor: GM_COLORS.panelBorder,
                color: GM_COLORS.inkSoft,
              }}
            >
              <p className="font-bold" style={{ color: GM_COLORS.inkDeep }}>
                Controls
              </p>
              <p className="mt-0.5">Drag or click two adjacent gems to swap</p>
              <p>Arrows / WASD + Space or Enter to swap</p>
              <p>H Hint · ? Guide · M Mute · R Restart</p>
            </div>
          </aside>
        </div>
      </GameShell>
    </div>
  )
}
