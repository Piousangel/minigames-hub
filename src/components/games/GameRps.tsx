'use client'

import Link from 'next/link'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import {
  MOVES,
  type GameState,
  type Move,
  type Outcome,
} from '@/lib/games/rps/engine'
import {
  AI_PERSONALITIES,
  DEFAULT_PERSONALITY,
  DEFAULT_TARGET,
  MATCH_MODES,
  MATCH_REVEAL_DELAY_MS,
  MAX_HISTORY,
  MOVE_META,
  OVERLAY_SHIELD_MS,
  REDUCED_MATCH_REVEAL_MS,
  RPS_COLORS,
  SHOOT_BEATS,
  SHOOT_BEAT_MS,
  createDuelSession,
  formatDailyThreeCopy,
  formatFinalRoundSummary,
  formatGardenerReaction,
  formatOutcomeBanner,
  gardenerMood,
  hasProgressInMatch,
  isMatchComplete,
  isMatchPoint,
  resetDuelForMode,
  resolveGardenRound,
  type AiPersonality,
  type DuelPhase,
  type DuelSession,
  type GardenerMood,
  type MatchTarget,
} from '@/lib/games/rps/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { todayUTC } from '@/lib/dailyDate'
import { loadPlayedToday } from '@/lib/today'
import { useGameNav } from '@/components/GameNav'
import { GameShell } from '@/components/game-shell'
import { Confetti } from '@/components/game-shell/Confetti'
import { GardenGlyph } from '@/components/icons/GardenGlyph'

interface Stored {
  wins: number
  losses: number
  draws: number
}

function loadTallies(storageKey: string): Stored {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { wins: 0, losses: 0, draws: 0 }
    const parsed = JSON.parse(raw) as Partial<Stored>
    return {
      wins: Number(parsed.wins) || 0,
      losses: Number(parsed.losses) || 0,
      draws: Number(parsed.draws) || 0,
    }
  } catch {
    return { wins: 0, losses: 0, draws: 0 }
  }
}

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'mode'; target: MatchTarget }
  | { kind: 'ai'; personality: AiPersonality }

// Component-scoped Botanical Duel Table styles — 100% sourced from RPS_COLORS (zero hardcoded hex/rgba).
const SCOPED_CSS = `
@keyframes rpsShootLeft {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  45% { transform: translateY(-9px) rotate(-10deg); }
}
@keyframes rpsShootRight {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  45% { transform: translateY(-9px) rotate(10deg); }
}
@keyframes rpsRevealPop {
  0% { transform: scale(0.76); opacity: 0.4; }
  62% { transform: scale(1.07); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes rpsBannerIn {
  0% { transform: translateY(3px); opacity: 0.35; }
  100% { transform: translateY(0); opacity: 1; }
}
.rps-pump-left { animation: rpsShootLeft ${SHOOT_BEAT_MS}ms ease-in-out infinite; }
.rps-pump-right { animation: rpsShootRight ${SHOOT_BEAT_MS}ms ease-in-out infinite; }
.rps-reveal-pop { animation: rpsRevealPop 240ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.rps-banner-in { animation: rpsBannerIn 180ms ease-out both; }

/* Remove raw OS emoji controls-glyph & separator dot cleanly (display: none -> 0 CLS, 0 orphan line) */
main[data-world="garden"]:has([data-rps-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}

/* 1-Row 44px HUD locked across 360/390/1440 with zero wrapping even at 3+ digit counters */
[data-rps-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-rps-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-rps-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
/* Replace default emoji mute button with custom vector SVG mute button in headerActions */
[data-rps-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-rps-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-rps-root] [data-testid="game-shell-stats"] > div {
  height: 2.75rem;
  min-width: 0;
  width: 56px;
  justify-content: center;
  padding-inline: 0.1875rem;
  padding-block: 0;
  border: 1.5px solid ${RPS_COLORS.pillBorder};
  border-radius: 0.625rem;
  background-color: ${RPS_COLORS.pillBg};
  box-shadow: none;
  color: ${RPS_COLORS.inkDeep};
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-rps-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.05;
  letter-spacing: 0.03em;
  color: ${RPS_COLORS.inkSoft};
}
[data-rps-root] [data-testid="game-shell-stats"] > div > span:last-child {
  font-size: 0.75rem;
  line-height: 1.15;
  color: ${RPS_COLORS.inkDeep};
  text-shadow: none;
}
@media (min-width: 380px) {
  [data-rps-root] [data-testid="game-shell-stats"] > div {
    width: 64px;
  }
  [data-rps-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.8125rem;
  }
}
@media (min-width: 640px) {
  [data-rps-root] [data-testid="game-shell-stats"] > div {
    width: 82px;
    padding-inline: 0.5rem;
  }
  [data-rps-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-rps-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.875rem;
  }
}

/* Restrained secondary New button in HUD (disabled during match-over modal) */
[data-rps-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  height: 2.75rem;
  min-height: 2.75rem;
  min-width: 50px;
  padding-inline: 0.5rem;
  border: 1.5px solid ${RPS_COLORS.btnBorder};
  border-radius: 0.625rem;
  background-color: ${RPS_COLORS.btnBg};
  color: ${RPS_COLORS.btnInk};
  box-shadow: none;
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
}
[data-rps-root] [data-testid="game-shell-header"] > div:last-child > button:last-child:disabled {
  background-color: ${RPS_COLORS.btnDisabledBg};
  border-style: dashed;
  border-color: ${RPS_COLORS.btnDisabledBorder};
  color: ${RPS_COLORS.btnDisabledInk};
  box-shadow: none;
  opacity: 1;
  cursor: not-allowed;
}
@media (min-width: 640px) {
  [data-rps-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 68px;
    padding-inline: 0.75rem;
    font-size: 0.875rem;
  }
}

[data-rps-root] .rps-wood-frame {
  background-color: ${RPS_COLORS.woodFrame};
  border: 2.5px solid ${RPS_COLORS.woodOuter};
  box-shadow: 0 4px 0 ${RPS_COLORS.woodShadow}, inset 0 1px 0 ${RPS_COLORS.paper};
}
@media (min-width: 640px) {
  [data-rps-root] .rps-wood-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${RPS_COLORS.woodShadow}, inset 0 1px 0 ${RPS_COLORS.paper};
  }
}

[data-rps-root] .rps-btn {
  border: 1.5px solid ${RPS_COLORS.btnBorder};
  background-color: ${RPS_COLORS.btnBg};
  color: ${RPS_COLORS.btnInk};
  transition: transform 90ms ease, background-color 120ms ease, border-color 120ms ease;
}
[data-rps-root] .rps-btn:active:not(:disabled) {
  transform: scale(0.97);
}
[data-rps-root] .rps-btn[aria-pressed="true"] {
  background-color: ${RPS_COLORS.btnActiveBg};
  border-color: ${RPS_COLORS.btnActiveBorder};
  color: ${RPS_COLORS.btnActiveInk};
}

/* Slim segmented controls on mobile (< 1024px) expanding to full desktop buttons (>= 1024px) */
[data-rps-root] .rps-seg-tray {
  background-color: ${RPS_COLORS.panelBg};
  border: 1.5px solid ${RPS_COLORS.panelBorder};
}
[data-rps-root] .rps-seg-btn {
  border: 1.5px solid transparent;
  background-color: transparent;
  color: ${RPS_COLORS.btnInk};
  transition: transform 90ms ease, background-color 120ms ease, border-color 120ms ease;
}
[data-rps-root] .rps-seg-btn:active:not(:disabled) {
  transform: scale(0.97);
}
[data-rps-root] .rps-seg-btn[aria-pressed="true"] {
  background-color: ${RPS_COLORS.btnActiveBg};
  border-color: ${RPS_COLORS.btnActiveBorder};
  color: ${RPS_COLORS.btnActiveInk};
}
@media (min-width: 1024px) {
  [data-rps-root] .rps-seg-tray {
    background-color: transparent;
    border: 0;
  }
  [data-rps-root] .rps-seg-btn {
    border: 1.5px solid ${RPS_COLORS.btnBorder};
    background-color: ${RPS_COLORS.btnBg};
  }
  [data-rps-root] .rps-seg-btn[aria-pressed="true"] {
    background-color: ${RPS_COLORS.btnActiveBg};
    border-color: ${RPS_COLORS.btnActiveBorder};
    color: ${RPS_COLORS.btnActiveInk};
  }
}

[data-rps-root] .rps-primary-btn {
  background-color: ${RPS_COLORS.primaryBtnBg};
  color: ${RPS_COLORS.primaryBtnInk};
  border: 2px solid ${RPS_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${RPS_COLORS.primaryBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-rps-root] .rps-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}

[data-rps-root] .rps-accent-btn {
  background-color: ${RPS_COLORS.accentBtnBg};
  color: ${RPS_COLORS.accentBtnInk};
  border: 2px solid ${RPS_COLORS.accentBtnShadow};
  box-shadow: 0 3px 0 ${RPS_COLORS.accentBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-rps-root] .rps-accent-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}

[data-rps-root] .rps-choice-card {
  transition: transform 90ms ease, border-color 120ms ease, background-color 120ms ease;
}
[data-rps-root] .rps-choice-card:active:not(:disabled) {
  transform: translateY(2px) scale(0.98);
}

/* Crisp double-contrast focus ring (>= 3.0:1 across all vision modes) */
[data-rps-root] button:focus-visible,
[data-rps-root] a:focus-visible {
  outline: none !important;
  box-shadow: inset 0 0 0 2px ${RPS_COLORS.focusRingLight}, inset 0 0 0 4.5px ${RPS_COLORS.focusRingDark} !important;
}

[data-rps-root] .rps-controls-card {
  background-color: transparent;
}
@media (min-width: 1024px) {
  [data-rps-root] .rps-controls-card {
    background-color: ${RPS_COLORS.panelBg};
  }
}

/* Modal & Overlay containment: single opaque paper card, confetti confined, zero clipping */
[data-rps-root] [role="dialog"] {
  z-index: 30;
  background-color: ${RPS_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-rps-root] [role="dialog"] canvas {
  z-index: 1;
}
[data-rps-root][data-overlay-guard="true"] [role="dialog"] {
  pointer-events: none;
}
[data-rps-root] [data-overlay-panel] {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
}
@media (min-width: 640px) {
  [data-rps-root] [data-overlay-panel] {
    max-width: 356px;
  }
}

@media (prefers-reduced-motion: reduce) {
  [data-rps-root] *,
  [data-rps-root] *::before,
  [data-rps-root] *::after {
    animation: none !important;
    transition: none !important;
  }
  [data-rps-root] [role="dialog"] > canvas {
    display: none !important;
  }
  [data-rps-root] button:active,
  [data-rps-root] .rps-btn:active,
  [data-rps-root] .rps-seg-btn:active,
  [data-rps-root] .rps-primary-btn:active,
  [data-rps-root] .rps-accent-btn:active,
  [data-rps-root] .rps-choice-card:active {
    transform: none !important;
  }
}
`

// ---------- Custom Vector SVG Icons & Botanical Hand Illustrations (Zero OS Emojis) ----------

function SoundSvg({ muted }: { muted: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3v6h3l5 4V5Z"
        fill={muted ? 'none' : 'currentColor'}
        fillOpacity={muted ? 0 : 0.16}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {muted ? (
        <>
          <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M15.3 8.4a5.2 5.2 0 0 1 0 7.2" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M18.6 5.4a9.2 9.2 0 0 1 0 13.2" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

function OutcomeBadgeIcon({ kind }: { kind: 'win' | 'lose' | 'draw' }) {
  if (kind === 'win') {
    return (
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
        <path
          d="M2.5 11.5L1.5 5l3.7 2.4L8 3l2.8 4.4L14.5 5l-1 6.5h-11Z"
          fill="currentColor"
        />
      </svg>
    )
  }
  if (kind === 'lose') {
    return (
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
        <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M3 5.5h10M3 10.5h10" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  )
}

function FlameStreakSvg() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M10.8 2.2c.6 2.8-1.4 4.2-1.4 6.2 0 1.2.9 2.1 2 2.1 1.3 0 2.1-1.2 2.1-2.8 1.9 1.6 3 3.8 3 6.1 0 3.4-2.9 5.2-6.5 5.2s-6.5-1.9-6.5-5.3c0-3.4 2.6-6.2 4.3-8.1.9-1 2.2-2.2 3-3.4Z"
        fill="currentColor"
      />
    </svg>
  )
}

/**
 * Symmetrical Botanical Duel Hand Illustration.
 * `facing="right"` = player's throw aiming right; `facing="left"` = AI's throw mirrored to face left.
 */
function HandSvg({
  move,
  facing,
  sizeClass = 'h-16 w-16 sm:h-20 sm:w-20',
}: {
  move: Move | 'ready'
  facing: 'right' | 'left'
  sizeClass?: string
}) {
  const flip = facing === 'left' ? 'translate(88 0) scale(-1 1)' : undefined

  const palette =
    move === 'rock'
      ? { bg: RPS_COLORS.rockFill, shade: RPS_COLORS.rockShade, stroke: RPS_COLORS.rockStroke }
      : move === 'paper'
        ? { bg: RPS_COLORS.paperFill, shade: RPS_COLORS.paperShade, stroke: RPS_COLORS.paperStroke }
        : move === 'scissors'
          ? { bg: RPS_COLORS.scissorsFill, shade: RPS_COLORS.scissorsShade, stroke: RPS_COLORS.scissorsStroke }
          : { bg: RPS_COLORS.readyBg, shade: RPS_COLORS.readyShade, stroke: RPS_COLORS.readyStroke }

  return (
    <svg viewBox="0 0 88 88" fill="none" aria-hidden="true" className={`${sizeClass} shrink-0`}>
      {/* Botanical circular tabletop medallion behind the hand */}
      <circle cx="44" cy="44" r="39" fill={palette.bg} stroke={palette.stroke} strokeWidth="2.4" />
      <circle cx="44" cy="44" r="33.5" fill="none" stroke={palette.shade} strokeWidth="1.4" strokeDasharray="3 3" />

      {/* Neutral Botanical Waiting / Concealed Seal (visually distinct from Rock fist, never mirrored) */}
      {move === 'ready' && (
        <g data-medallion="ready">
          <circle cx="44" cy="44" r="24" fill={RPS_COLORS.paper} stroke={palette.shade} strokeWidth="1.8" />
          {/* Top & bottom botanical leaf crests */}
          <path
            d="M44 13 C41 17 41 21 44 23 C47 21 47 17 44 13 Z"
            fill={RPS_COLORS.leafGreen}
            stroke={palette.stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M44 75 C41 71 41 67 44 65 C47 67 47 71 44 75 Z"
            fill={RPS_COLORS.leafGreen}
            stroke={palette.stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Crisp botanical '?' silhouette */}
          <path
            d="M36.5 36.2 C36.5 31.4 40 28.5 44.4 28.5 C48.9 28.5 52 31.3 52 35.4 C52 39 49.5 41 46.7 42.6 C44.7 43.8 44 45 44 47.4 V48.8"
            stroke={palette.stroke}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="56.5" r="2.7" fill={palette.stroke} />
        </g>
      )}

      <g transform={flip}>
        {move === 'rock' && (
          <g>
            {/* Wrist sleeve cuff */}
            <rect
              x="12"
              y="34"
              width="14"
              height="24"
              rx="4"
              fill={palette.shade}
              stroke={palette.stroke}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Sculpted clenched fist facing right */}
            <path
              d="M25 32 C25 24 33 20 44 20 L58 20 C65 20 69 24.5 69 30.5 C69 33.5 68 35.5 66 37 C68.5 38.5 70 41 70 44 C70 47.2 68.4 49.5 66 51 C68 52.5 69 54.8 69 57.5 C69 63 64 67 56.5 67 L38 67 C30 67 25 61.5 25 53 Z"
              fill={RPS_COLORS.paper}
              stroke={palette.stroke}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Forward knuckle ridges */}
            <path
              d="M52 32 H67 M53 44 H68.5 M52 55.5 H66.5"
              stroke={palette.stroke}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Tucked thumb locking across fist */}
            <path
              d="M36 53 C36 46 43 43 51 44 C56 44.8 58 49 56 53.5 C54 57.5 46 58.5 38 56.5 Z"
              fill={palette.bg}
              stroke={palette.stroke}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Stone highlight contour */}
            <path
              d="M33 27.5 C38 25.5 46 25.5 52 26.5"
              stroke={palette.shade}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </g>
        )}

        {move === 'paper' && (
          <g>
            {/* Wrist sleeve cuff */}
            <rect
              x="10"
              y="36"
              width="13"
              height="22"
              rx="4"
              fill={palette.shade}
              stroke={palette.stroke}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Open botanical palm & extended fingers facing right */}
            <path
              d="M22 36 C25 32 30 27 35 20.5 C37.2 17.6 41.5 17.5 43.2 20.4 C44.5 22.8 43.4 26 40.5 29 L63 26.5 C67 26 70 28.5 70 31.8 C70 34.8 67.5 36.8 64 37 L69.5 38 C73.2 38.5 75.5 41 75.2 44.2 C74.8 47.4 72 49.4 68 49.2 L65 49.2 L68.5 50.5 C71.8 51.6 73.2 54.4 72 57.2 C70.8 60 67.8 61.2 64 60.4 L54 58.6 L59.5 60.8 C62.5 62 63.6 64.8 62.2 67.2 C60.8 69.6 57.6 70.4 53.5 69.2 L35 64.2 C27 62 22 57 22 49.5 Z"
              fill={RPS_COLORS.paper}
              stroke={palette.stroke}
              strokeWidth="2.7"
              strokeLinejoin="round"
            />
            {/* Finger separation lines */}
            <path
              d="M47 37.5 L64 37 M47 48.5 L65.5 49.2 M45 58.2 L56.5 59.5"
              stroke={palette.stroke}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Pressed-leaf palm vein detail */}
            <path
              d="M31 48 C36 44 41 44 45 47"
              stroke={palette.shade}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        )}

        {move === 'scissors' && (
          <g>
            {/* Wrist sleeve cuff */}
            <rect
              x="10"
              y="36"
              width="13"
              height="22"
              rx="4"
              fill={palette.shade}
              stroke={palette.stroke}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Extended V-scissor blades (index + middle fingers) */}
            <path
              d="M23 36 C26 30 33 27 42 27 L67 18.5 C71 17.2 74.8 19.4 75.6 23 C76.4 26.6 74 30 69.8 31.4 L50 38 L70.5 42.5 C74.6 43.4 77 46.8 76 50.4 C75 54 71.2 56 67 55 L46 50.5 L49.5 54.5 C52 57.5 51.5 61.8 48.2 64.2 C45 66.5 40.2 66.8 34 65.5 C27 64 23 58.5 23 51.5 Z"
              fill={RPS_COLORS.paper}
              stroke={palette.stroke}
              strokeWidth="2.7"
              strokeLinejoin="round"
            />
            {/* Curled ring/pinky knuckles tucked cleanly */}
            <path
              d="M36 53.5 C40 52 46 53 48.5 57.5 M33 60 C38 59.5 43.5 60.5 45.5 63.5"
              stroke={palette.stroke}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            {/* Thumb tucked over curled fingers */}
            <path
              d="M34 45.5 C39 44.5 45 46.5 46.5 50.5 C47.5 53.5 44.5 56 39.5 55.2 C35 54.5 32.5 51 34 45.5 Z"
              fill={palette.bg}
              stroke={palette.stroke}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
          </g>
        )}
      </g>
    </svg>
  )
}

/** Expressive Gardener AI Opponent Avatar — 4 states (idle, tense, shocked, smug) + personality hatband. */
function GardenerAvatarSvg({
  mood,
  personality,
  sizeClass = 'h-6 w-6 shrink-0 sm:h-7 sm:w-7',
}: {
  mood: GardenerMood
  personality: AiPersonality
  sizeClass?: string
}) {
  const spec = AI_PERSONALITIES.find((p) => p.id === personality) ?? AI_PERSONALITIES[0]
  const ribbonColor = RPS_COLORS[spec.ribbonKey]

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={sizeClass}
    >
      {/* Face */}
      <circle cx="32" cy="39" r="18" fill={RPS_COLORS.skinTone} stroke={RPS_COLORS.hatStroke} strokeWidth="2.8" />
      {/* Opaque pre-blended rosy cheeks */}
      <ellipse cx="21.5" cy="43" rx="3.4" ry="2.2" fill={RPS_COLORS.cheekRosy} />
      <ellipse cx="42.5" cy="43" rx="3.4" ry="2.2" fill={RPS_COLORS.cheekRosy} />

      {/* Straw Sunhat */}
      <ellipse cx="32" cy="24.5" rx="26" ry="6.5" fill={RPS_COLORS.hatStraw} stroke={RPS_COLORS.hatStroke} strokeWidth="2.6" />
      <path
        d="M17 24 C18 12.5 23 9 32 9 C41 9 46 12.5 47 24 Z"
        fill={RPS_COLORS.hatStraw}
        stroke={RPS_COLORS.hatStroke}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Personality Ribbon */}
      <path d="M18 22.5 Q32 25.5 46 22.5" stroke={ribbonColor} strokeWidth="4.2" strokeLinecap="round" />
      {/* Botanical Leaf Sprig on Hat */}
      <path
        d="M42 15 C46 9 52 9 53 14 C48 16.5 44 17 42 15 Z"
        fill={RPS_COLORS.leafGreen}
        stroke={RPS_COLORS.hatStroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Dynamic Eyes & Mouth by Mood */}
      {mood === 'idle' && (
        <g>
          <circle cx="25.5" cy="37.5" r="2.5" fill={RPS_COLORS.inkDeep} />
          <circle cx="38.5" cy="37.5" r="2.5" fill={RPS_COLORS.inkDeep} />
          <path d="M26.5 45 Q32 49.5 37.5 45" stroke={RPS_COLORS.inkDeep} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {mood === 'tense' && (
        <g>
          <path d="M21 33.5 L29 36" stroke={RPS_COLORS.inkDeep} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M43 33.5 L35 36" stroke={RPS_COLORS.inkDeep} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="25.5" cy="38.5" r="2.3" fill={RPS_COLORS.inkDeep} />
          <circle cx="38.5" cy="38.5" r="2.3" fill={RPS_COLORS.inkDeep} />
          <path d="M26.5 46.5 Q32 44.5 37.5 46.5" stroke={RPS_COLORS.inkDeep} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {mood === 'shocked' && (
        <g>
          <circle cx="25.5" cy="37.5" r="3.4" fill={RPS_COLORS.paper} stroke={RPS_COLORS.inkDeep} strokeWidth="2.2" />
          <circle cx="38.5" cy="37.5" r="3.4" fill={RPS_COLORS.paper} stroke={RPS_COLORS.inkDeep} strokeWidth="2.2" />
          <circle cx="25.5" cy="37.5" r="1.4" fill={RPS_COLORS.inkDeep} />
          <circle cx="38.5" cy="37.5" r="1.4" fill={RPS_COLORS.inkDeep} />
          <ellipse cx="32" cy="46.5" rx="3.4" ry="4" fill={RPS_COLORS.inkDeep} />
          {/* Sweat drop */}
          <path d="M51 30 C51 30 54.5 34.2 54.5 36.2 A3.5 3.5 0 0 1 47.5 36.2 C47.5 34.2 51 30 51 30 Z" fill={RPS_COLORS.winBorder} />
        </g>
      )}
      {mood === 'smug' && (
        <g>
          <path d="M22.5 38 Q25.5 34.5 28.5 38" stroke={RPS_COLORS.inkDeep} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M35.5 38 Q38.5 34.5 41.5 38" stroke={RPS_COLORS.inkDeep} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M25.5 44.5 Q32 50.5 38.5 44.5" stroke={RPS_COLORS.inkDeep} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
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

export function GameRps({ storageKey }: { storageKey: string }) {
  // All-time persisted tallies (exact legacy best:rock-paper-scissors compatibility).
  const [state, setState] = useState<GameState | null>(null)
  const [session, setSession] = useState<DuelSession>(() =>
    createDuelSession(DEFAULT_TARGET, DEFAULT_PERSONALITY),
  )
  const [phase, setPhase] = useState<DuelPhase>('idle')
  const [pending, setPending] = useState<Move | null>(null)
  const [beatIndex, setBeatIndex] = useState(0)
  const [showMatchModal, setShowMatchModal] = useState(false)
  const [confirmAction, setConfirmAction] = useState<PendingConfirm | null>(null)
  const [overlayShielded, setOverlayShielded] = useState(false)
  const [dailyPlayed, setDailyPlayed] = useState(0)

  const { play: playSound, muted, toggleMuted } = useGameSound()
  const { reduced } = useReducedMotion()
  const nav = useGameNav()

  const stateRef = useRef<GameState | null>(null)
  const isReducedRef = useRef(reduced)
  isReducedRef.current = reduced
  const sessionRef = useRef<DuelSession>(session)
  const phaseRef = useRef<DuelPhase>(phase)
  const confirmRef = useRef<PendingConfirm | null>(confirmAction)
  const showMatchModalRef = useRef(showMatchModal)
  const overlayShieldUntilRef = useRef(0)

  const beatTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const modalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shieldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const modalPanelRef = useRef<HTMLDivElement | null>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)
  const inputModalityRef = useRef<'pointer' | 'keyboard'>('pointer')

  const blurActiveInRoot = useCallback((rememberTrigger = false) => {
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
      if (rememberTrigger) lastTriggerRef.current = active
      active.blur()
    }
  }, [])

  const captureModalTrigger = useCallback(() => {
    if (inputModalityRef.current === 'keyboard') {
      const active = document.activeElement
      if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
        lastTriggerRef.current = active
      }
    } else {
      lastTriggerRef.current = null
      blurActiveInRoot(false)
    }
  }, [blurActiveInRoot])

  const restoreTriggerFocus = useCallback(() => {
    const target = lastTriggerRef.current
    lastTriggerRef.current = null
    if (
      target &&
      target.isConnected &&
      rootRef.current?.contains(target) &&
      !target.hasAttribute('disabled')
    ) {
      target.focus()
    }
  }, [])

  // Track global input modality (pointer vs keyboard) in capture phase for modal focus handoff.
  useEffect(() => {
    const onPointerDown = () => {
      inputModalityRef.current = 'pointer'
    }
    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        inputModalityRef.current = 'keyboard'
      }
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('mousedown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDownCapture, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('mousedown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDownCapture, true)
    }
  }, [])

  sessionRef.current = session
  phaseRef.current = phase
  confirmRef.current = confirmAction
  showMatchModalRef.current = showMatchModal

  const clearBeatTimers = useCallback(() => {
    for (const id of beatTimersRef.current) clearTimeout(id)
    beatTimersRef.current = []
  }, [])

  const clearModalTimer = useCallback(() => {
    if (modalTimerRef.current !== null) {
      clearTimeout(modalTimerRef.current)
      modalTimerRef.current = null
    }
  }, [])

  const clearShieldTimer = useCallback(() => {
    if (shieldTimerRef.current !== null) {
      clearTimeout(shieldTimerRef.current)
      shieldTimerRef.current = null
    }
  }, [])

  const armOverlayShield = useCallback(() => {
    clearShieldTimer()
    overlayShieldUntilRef.current = Date.now() + OVERLAY_SHIELD_MS
    setOverlayShielded(true)
    shieldTimerRef.current = setTimeout(() => {
      shieldTimerRef.current = null
      setOverlayShielded(false)
    }, OVERLAY_SHIELD_MS)
  }, [clearShieldTimer])

  const isOverlayShielded = useCallback(
    () => Date.now() < overlayShieldUntilRef.current,
    [],
  )

  const armOverlayShieldRef = useRef(armOverlayShield)
  armOverlayShieldRef.current = armOverlayShield

  // Hydrate persisted tallies after mount.
  useEffect(() => {
    const t = loadTallies(storageKey)
    const s: GameState = { tallies: t, last: null, streak: 0 }
    stateRef.current = s
    setState(s)
    setDailyPlayed(loadPlayedToday(todayUTC()).length)
  }, [storageKey])

  useEffect(
    () => () => {
      clearBeatTimers()
      clearModalTimer()
      clearShieldTimer()
    },
    [clearBeatTimers, clearModalTimer, clearShieldTimer],
  )

  // Track next_show beacon once per match-complete modal reveal.
  useEffect(() => {
    if (showMatchModal && nav.slug && nav.nextSlug) {
      sendHit(nav.slug, 'next_show')
    }
  }, [showMatchModal, nav.slug, nav.nextSlug])

  // Refresh Daily Three count & handle modality-aware focus handoff when modals open.
  useEffect(() => {
    if (showMatchModal) {
      setDailyPlayed(loadPlayedToday(todayUTC()).length)
      if (inputModalityRef.current === 'keyboard') {
        const active = document.activeElement
        if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
          lastTriggerRef.current = active
        }
        modalPanelRef.current
          ?.querySelector<HTMLElement>('[data-testid="rps-play-again-btn"]')
          ?.focus()
      } else {
        lastTriggerRef.current = null
        blurActiveInRoot(false)
      }
    }
  }, [showMatchModal, blurActiveInRoot])

  useEffect(() => {
    if (confirmAction !== null) {
      if (inputModalityRef.current === 'keyboard') {
        modalPanelRef.current
          ?.querySelector<HTMLElement>('[data-testid="rps-confirm-cancel"]')
          ?.focus()
      } else {
        lastTriggerRef.current = null
        blurActiveInRoot(false)
      }
    }
  }, [confirmAction, blurActiveInRoot])

  // Cancel in-flight countdown safely on tab hide or window blur (no ghost background reveals).
  useEffect(() => {
    const handleInterrupt = () => {
      if (phaseRef.current === 'suspense') {
        clearBeatTimers()
        setPhase('idle')
        setPending(null)
        setBeatIndex(0)
        return
      }
      if (modalTimerRef.current !== null) {
        clearModalTimer()
        setShowMatchModal(true)
        armOverlayShieldRef.current()
      }
    }
    const handleVisibility = () => {
      if (document.hidden) handleInterrupt()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('blur', handleInterrupt)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('blur', handleInterrupt)
    }
  }, [clearBeatTimers, clearModalTimer])

  const resolve = useCallback(
    (playerMove: Move) => {
      const base = stateRef.current
      if (!base) return

      const { next: nextSession, round } = resolveGardenRound(
        sessionRef.current,
        playerMove,
        Math.random,
      )
      const outcome: Outcome = round.outcome

      const next: GameState = {
        tallies: {
          wins: base.tallies.wins + (outcome === 'win' ? 1 : 0),
          losses: base.tallies.losses + (outcome === 'lose' ? 1 : 0),
          draws: base.tallies.draws + (outcome === 'draw' ? 1 : 0),
        },
        last: { player: round.player, computer: round.computer, outcome },
        streak: nextSession.streak,
      }

      stateRef.current = next
      sessionRef.current = nextSession
      setState(next)
      setSession(nextSession)
      setPhase('result')

      // Persist all-time tallies.
      localStorage.setItem(storageKey, JSON.stringify(next.tallies))

      playSound('flip')
      if (outcome === 'win') playSound('win')
      else if (outcome === 'lose') playSound('lose')
      else playSound('match')

      // Fix Stage-1 critical bug: draws record neutral outcome:'draw' so /api/hit never logs 'lose'.
      if (outcome === 'draw') {
        recordResult('rock-paper-scissors', { won: false, outcome: 'draw' })
      } else {
      recordResult(storageKey.replace(/^best:/, ''), { won: outcome === 'win' })
      }

      const winner = isMatchComplete(nextSession.match, nextSession.target)
      if (winner !== null) {
        const delay = isReducedRef.current ? REDUCED_MATCH_REVEAL_MS : MATCH_REVEAL_DELAY_MS
        if (modalTimerRef.current !== null) clearTimeout(modalTimerRef.current)
        modalTimerRef.current = setTimeout(() => {
          modalTimerRef.current = null
          setShowMatchModal(true)
          armOverlayShieldRef.current()
        }, delay)
      }
    },
    [playSound, storageKey],
  )

  const matchWinner = isMatchComplete(session.match, session.target)
  const matchOver = matchWinner !== null

  const pick = useCallback(
    (move: Move) => {
      if (!stateRef.current) return
      if (phaseRef.current === 'suspense') return
      if (isMatchComplete(sessionRef.current.match, sessionRef.current.target) !== null) return
      if (confirmRef.current !== null || showMatchModalRef.current) return

      clearBeatTimers()
      setPending(move)
      setBeatIndex(0)
      setPhase('suspense')
      playSound('move')

      // Synchronized 1-2-3 shoot countdown (1 · Rock -> 2 · Paper -> 3 · Shoot! -> simultaneous reveal).
      const t1 = setTimeout(() => setBeatIndex(1), SHOOT_BEAT_MS)
      const t2 = setTimeout(() => setBeatIndex(2), SHOOT_BEAT_MS * 2)
      const t3 = setTimeout(() => {
        beatTimersRef.current = []
        resolve(move)
      }, SHOOT_BEAT_MS * 3)
      beatTimersRef.current = [t1, t2, t3]
    },
    [clearBeatTimers, playSound, resolve],
  )

  const executeReset = useCallback(
    (nextTarget: MatchTarget, nextPersonality: AiPersonality) => {
      lastTriggerRef.current = null
      blurActiveInRoot(false)
      clearBeatTimers()
      clearModalTimer()
      clearShieldTimer()
      overlayShieldUntilRef.current = 0
      setOverlayShielded(false)
      setShowMatchModal(false)
      setConfirmAction(null)
      setPhase('idle')
      setPending(null)
      setBeatIndex(0)

      const fresh = resetDuelForMode(nextTarget, nextPersonality)
      sessionRef.current = fresh
      setSession(fresh)
      setState((s) => {
        const next: GameState = s
          ? { ...s, last: null, streak: 0 }
          : { tallies: { wins: 0, losses: 0, draws: 0 }, last: null, streak: 0 }
        stateRef.current = next
        return next
      })
    },
    [blurActiveInRoot, clearBeatTimers, clearModalTimer, clearShieldTimer],
  )

  const requestNewMatch = useCallback(() => {
    if (
      !stateRef.current ||
      showMatchModalRef.current ||
      confirmRef.current !== null ||
      isMatchComplete(sessionRef.current.match, sessionRef.current.target) !== null
    ) {
      return
    }
    const cur = sessionRef.current
    if (hasProgressInMatch(cur) || phaseRef.current === 'suspense') {
      if (phaseRef.current === 'suspense') {
        clearBeatTimers()
        setPhase('idle')
        setPending(null)
      }
      captureModalTrigger()
      setConfirmAction({ kind: 'new' })
      armOverlayShield()
      return
    }
    executeReset(cur.target, cur.personality)
  }, [armOverlayShield, captureModalTrigger, clearBeatTimers, executeReset])

  const requestModeChange = useCallback(
    (nextTarget: MatchTarget) => {
      if (confirmRef.current !== null) return
      const cur = sessionRef.current
      if (cur.target === nextTarget) return
      if (showMatchModalRef.current) {
        if (isOverlayShielded()) return
        executeReset(nextTarget, cur.personality)
        return
      }
      if (isMatchComplete(cur.match, cur.target) !== null) return
      if (hasProgressInMatch(cur) || phaseRef.current === 'suspense') {
        if (phaseRef.current === 'suspense') {
          clearBeatTimers()
          setPhase('idle')
          setPending(null)
        }
        captureModalTrigger()
        setConfirmAction({ kind: 'mode', target: nextTarget })
        armOverlayShield()
        return
      }
      executeReset(nextTarget, cur.personality)
    },
    [armOverlayShield, captureModalTrigger, clearBeatTimers, executeReset, isOverlayShielded],
  )

  const requestAiChange = useCallback(
    (nextAi: AiPersonality) => {
      if (confirmRef.current !== null) return
      const cur = sessionRef.current
      if (cur.personality === nextAi) return
      if (showMatchModalRef.current) {
        if (isOverlayShielded()) return
        executeReset(cur.target, nextAi)
        return
      }
      if (isMatchComplete(cur.match, cur.target) !== null) return
      if (hasProgressInMatch(cur) || phaseRef.current === 'suspense') {
        if (phaseRef.current === 'suspense') {
          clearBeatTimers()
          setPhase('idle')
          setPending(null)
        }
        captureModalTrigger()
        setConfirmAction({ kind: 'ai', personality: nextAi })
        armOverlayShield()
        return
      }
      executeReset(cur.target, nextAi)
    },
    [armOverlayShield, captureModalTrigger, clearBeatTimers, executeReset, isOverlayShielded],
  )

  const confirmPendingAction = useCallback(() => {
    if (isOverlayShielded()) return
    const act = confirmRef.current
    if (!act) return
    const cur = sessionRef.current
    if (act.kind === 'new') executeReset(cur.target, cur.personality)
    else if (act.kind === 'mode') executeReset(act.target, cur.personality)
    else executeReset(cur.target, act.personality)
  }, [executeReset, isOverlayShielded])

  // Full keyboard support: 1/R (Rock), 2/P (Paper), 3/S (Scissors), M (Mute), N (New), Escape, 400ms shield.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      const key = e.key.toLowerCase()

      if (showMatchModalRef.current || confirmRef.current !== null) {
        if (e.key === 'Tab') {
          const panel = modalPanelRef.current
          if (panel) {
            const focusables = Array.from(
              panel.querySelectorAll<HTMLElement>(
                'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
              ),
            )
            if (focusables.length > 0) {
              const first = focusables[0]
              const lastEl = focusables[focusables.length - 1]
              const curEl = document.activeElement
              if (!panel.contains(curEl)) {
                e.preventDefault()
                ;(e.shiftKey ? lastEl : first).focus()
              } else if (e.shiftKey && curEl === first) {
                e.preventDefault()
                lastEl.focus()
              } else if (!e.shiftKey && curEl === lastEl) {
                e.preventDefault()
                first.focus()
              }
            }
          }
          return
        }
        if (isOverlayShielded()) {
          if (
            key === 'enter' ||
            key === ' ' ||
            key === '1' ||
            key === '2' ||
            key === '3' ||
            key === 'r' ||
            key === 'p' ||
            key === 's' ||
            key === 'escape'
          ) {
            e.preventDefault()
          }
          return
        }
        if (key === 'escape' && confirmRef.current !== null) {
          e.preventDefault()
          setConfirmAction(null)
          restoreTriggerFocus()
          return
        }
        if ((key === 'enter' || key === ' ') && showMatchModalRef.current) {
          if (document.activeElement?.tagName !== 'A') {
            e.preventDefault()
            executeReset(sessionRef.current.target, sessionRef.current.personality)
          }
          return
        }
        return
      }

      if (key === '1' || key === 'r') {
        e.preventDefault()
        pick('rock')
      } else if (key === '2' || key === 'p') {
        e.preventDefault()
        pick('paper')
      } else if (key === '3' || key === 's') {
        e.preventDefault()
        pick('scissors')
      } else if (key === 'm') {
        e.preventDefault()
        toggleMuted()
      } else if (key === 'n') {
        e.preventDefault()
        requestNewMatch()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [executeReset, isOverlayShielded, pick, requestNewMatch, restoreTriggerFocus, toggleMuted])

  const last = session.last
  const outcome: Outcome | null = phase === 'result' && last ? last.outcome : null
  const matchPoint = isMatchPoint(session.match, session.target)
  const mood = gardenerMood(phase, outcome, matchPoint, matchWinner)
  const activeAi = useMemo(
    () => AI_PERSONALITIES.find((p) => p.id === session.personality) ?? AI_PERSONALITIES[0],
    [session.personality],
  )

  const choicesDisabled = phase === 'suspense' || matchOver || !state || confirmAction !== null

  // During idle & suspense, BOTH sides show neutral botanical '?' seals — player throw is never leaked early.
  const playerCardMove: Move | 'ready' =
    phase === 'result' && last ? last.player : 'ready'
  const computerCardMove: Move | 'ready' =
    phase === 'result' && last ? last.computer : 'ready'

  const stats = useMemo(
    () => [
      { label: 'Wins', value: state?.tallies.wins ?? 0, testId: 'wins' as const },
      { label: 'Losses', value: state?.tallies.losses ?? 0 },
      { label: 'Draws', value: state?.tallies.draws ?? 0 },
    ],
    [state],
  )

  const headerActions = (
    <button
      type="button"
      data-testid="rps-mute-btn"
      onClick={toggleMuted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="rps-btn btn-press inline-flex h-11 w-11 items-center justify-center rounded-xl"
    >
      <SoundSvg muted={muted} />
    </button>
  )

  // Styling for player & AI arena cards on result (winner highlighted, loser uses opaque WCAG-safe dimmed tokens).
  const playerDimmed = phase === 'result' && outcome === 'lose'
  const aiDimmed = phase === 'result' && outcome === 'win'

  const playerCardStyle =
    phase === 'result' && outcome === 'win'
      ? {
          backgroundColor: RPS_COLORS.winBg,
          borderColor: RPS_COLORS.winBorder,
          boxShadow: `0 0 0 2px ${RPS_COLORS.winBorder}`,
          opacity: 1,
        }
      : playerDimmed
        ? {
            backgroundColor: RPS_COLORS.dimCardBg,
            borderColor: RPS_COLORS.dimCardBorder,
            opacity: 1,
          }
        : phase === 'result' && outcome === 'draw'
          ? {
              backgroundColor: RPS_COLORS.drawBg,
              borderColor: RPS_COLORS.drawBorder,
              opacity: 1,
            }
          : {
              backgroundColor: RPS_COLORS.cardBg,
              borderColor: RPS_COLORS.cardBorder,
              opacity: 1,
            }

  const aiCardStyle =
    phase === 'result' && outcome === 'lose'
      ? {
          backgroundColor: RPS_COLORS.loseBg,
          borderColor: RPS_COLORS.loseBorder,
          boxShadow: `0 0 0 2px ${RPS_COLORS.loseBorder}`,
          opacity: 1,
        }
      : aiDimmed
        ? {
            backgroundColor: RPS_COLORS.dimCardBg,
            borderColor: RPS_COLORS.dimCardBorder,
            opacity: 1,
          }
        : phase === 'result' && outcome === 'draw'
          ? {
              backgroundColor: RPS_COLORS.drawBg,
              borderColor: RPS_COLORS.drawBorder,
              opacity: 1,
            }
          : {
              backgroundColor: RPS_COLORS.cardBg,
              borderColor: RPS_COLORS.cardBorder,
              opacity: 1,
            }

  const outcomeTextColor =
    outcome === 'win'
      ? RPS_COLORS.winInk
      : outcome === 'lose'
        ? RPS_COLORS.loseInk
        : outcome === 'draw'
          ? RPS_COLORS.drawInk
          : RPS_COLORS.inkSoft

  const confirmHeading =
    confirmAction?.kind === 'mode'
      ? `Switch to ${confirmAction.target === 0 ? 'Endless' : `First to ${confirmAction.target}`}?`
      : confirmAction?.kind === 'ai'
        ? `Switch opponent to ${AI_PERSONALITIES.find((p) => p.id === confirmAction.personality)?.label ?? 'AI'}?`
        : 'Start a fresh match?'

  const confirmBody =
    session.target > 0
      ? `Current match (${session.match.p}–${session.match.c}) and streak will reset. All-time totals stay saved.`
      : `Current session streak and round history will reset. All-time totals stay saved.`

  const finalSummary = formatFinalRoundSummary(session.last)

  return (
    <div
      ref={rootRef}
      data-rps-root=""
      data-overlay-guard={overlayShielded ? 'true' : 'false'}
      style={{ color: RPS_COLORS.inkDeep }}
    >
      <style>{SCOPED_CSS}</style>
      <GameShell
        compactHeader
        stats={stats}
        headerActions={headerActions}
        onNewGame={requestNewMatch}
        newGameLabel="New"
        newGameVariant="ghost"
        newGameDisabled={!state || matchOver}
        muted={muted}
        onToggleMute={toggleMuted}
        maxWidthClassName="max-w-[34rem] lg:max-w-[47.5rem]"
      >
        <div
          className="grid grid-cols-1 gap-1.5 lg:grid-cols-[minmax(0,444px)_minmax(0,276px)] lg:grid-rows-[auto_1fr] lg:items-stretch lg:gap-3"
          onMouseDown={preventPointerFocus}
          onClick={blurAfterPointerClick}
        >
          {/* Controls Deck: slim 1-row segmented bar + AI tagline on mobile, top-right card on desktop */}
          <section
            aria-label="Match rules and opponent"
            className="rps-controls-card flex flex-col gap-1 lg:col-start-2 lg:row-start-1 lg:gap-1.5 lg:rounded-2xl lg:border lg:p-3"
            style={{
              borderColor: RPS_COLORS.panelBorder,
            }}
          >
            <div className="flex items-center gap-1.5 lg:flex-col lg:items-stretch lg:gap-1.5">
              <div className="hidden items-center justify-between lg:flex">
                <span
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: RPS_COLORS.inkSoft }}
                >
                  Match Mode
                </span>
                <span className="text-[11px] font-bold" style={{ color: RPS_COLORS.inkSoft }}>
                  {session.target === 0 ? 'Open Play' : `Best of ${session.target * 2 - 1}`}
                </span>
              </div>

              {/* Mode Segmented Control: slim 1-row segment on mobile (hit-44), 3-col buttons on desktop */}
              <div
                role="group"
                aria-label="Match length"
                className="rps-seg-tray inline-flex shrink-0 items-center rounded-xl p-0.5 lg:grid lg:grid-cols-3 lg:gap-1.5 lg:p-0"
              >
                {MATCH_MODES.map((m) => (
                  <button
                    key={m.target}
                    type="button"
                    data-testid={`rps-mode-btn-${m.target}`}
                    aria-label={m.label}
                    aria-pressed={session.target === m.target}
                    onClick={() => requestModeChange(m.target)}
                    className="rps-seg-btn hit-44 btn-press inline-flex h-[36px] min-w-[44px] items-center justify-center whitespace-nowrap rounded-lg px-1.5 text-[11px] font-extrabold sm:px-2.5 sm:text-xs lg:h-11 lg:rounded-xl lg:px-2 lg:text-[13px]"
                  >
                    <span className="sm:hidden">{m.shortLabel}</span>
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                ))}
              </div>

              <div className="hidden items-center justify-between pt-1 lg:flex">
                <span
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: RPS_COLORS.inkSoft }}
                >
                  Gardener AI Style
                </span>
              </div>

              {/* AI Personality Segmented Control: slim 1-row segment on mobile (hit-44), 3-col buttons on desktop */}
              <div
                role="group"
                aria-label="Opponent personality"
                className="rps-seg-tray flex min-w-0 flex-1 items-center rounded-xl p-0.5 lg:grid lg:grid-cols-3 lg:gap-1.5 lg:p-0"
              >
                {AI_PERSONALITIES.map((ai) => (
                  <button
                    key={ai.id}
                    type="button"
                    data-testid={`rps-ai-btn-${ai.id}`}
                    aria-pressed={session.personality === ai.id}
                    onClick={() => requestAiChange(ai.id)}
                    className={`rps-seg-btn hit-44 btn-press inline-flex h-[36px] min-w-[44px] items-center justify-center whitespace-nowrap rounded-lg px-1 text-[11px] font-extrabold sm:px-2 sm:text-xs lg:h-11 lg:rounded-xl lg:px-2 lg:text-[13px] ${
                      ai.id === 'fair' ? 'flex-[0.82]' : 'flex-[1.09]'
                    }`}
                  >
                    {ai.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 1-Line AI Style Description (mobile & desktop parity) */}
            <p
              data-testid="rps-ai-tagline"
              className="flex items-center gap-1.5 px-1 text-[11px] font-semibold leading-tight lg:px-0 lg:pt-0.5 lg:leading-snug"
              style={{ color: RPS_COLORS.inkSoft }}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: RPS_COLORS[activeAi.ribbonKey] }}
              />
              <span className="truncate lg:whitespace-normal">
                <strong style={{ color: RPS_COLORS.inkDeep }}>{activeAi.label}:</strong> {activeAi.tagline}
              </span>
            </p>
          </section>

          {/* Primary Botanical Duel Table Arena (left column on desktop, full width on mobile) */}
          <div
            data-testid="rps-board"
            className="rps-wood-frame relative rounded-2xl p-1.5 sm:p-3 lg:col-start-1 lg:row-start-1 lg:row-span-2"
          >
            <div
              className="flex flex-col gap-1.5 rounded-xl border p-1.5 sm:gap-2.5 sm:p-3"
              style={{
                backgroundColor: RPS_COLORS.tableMat,
                borderColor: RPS_COLORS.panelBorder,
              }}
            >
              {/* Fixed-Height Match Pips / Mode Header Bar (32px, always preserves numeric score) */}
              <div
                data-testid="rps-match"
                className="flex h-8 items-center justify-between gap-1 rounded-lg border px-1.5 sm:gap-2 sm:px-2.5"
                style={{
                  backgroundColor: RPS_COLORS.panelBg,
                  borderColor: RPS_COLORS.panelBorder,
                }}
              >
                {session.target > 0 ? (
                  <>
                    {/* Player Win Pips */}
                    <div
                      className={`flex items-center ${session.target === 5 ? 'gap-0.5 sm:gap-1' : 'gap-1'}`}
                      aria-label={`You ${session.match.p} of ${session.target}`}
                    >
                      <span
                        className="mr-0.5 text-[11px] font-extrabold uppercase tracking-wide"
                        style={{ color: RPS_COLORS.inkDeep }}
                      >
                        You
                      </span>
                      {Array.from({ length: session.target }, (_, idx) => {
                        const filled = idx < session.match.p
                        return (
                          <span
                            key={idx}
                            data-testid="rps-player-pip"
                            data-filled={filled ? 'true' : 'false'}
                            className={`inline-block rounded-full border-2 ${
                              session.target === 5
                                ? 'h-2.5 w-2.5 sm:h-3.5 sm:w-3.5'
                                : 'h-3 w-3 sm:h-3.5 sm:w-3.5'
                            }`}
                            style={{
                              backgroundColor: filled
                                ? RPS_COLORS.pipPlayerFill
                                : RPS_COLORS.pipEmptyBg,
                              borderColor: filled
                                ? RPS_COLORS.winBorder
                                : RPS_COLORS.pipEmptyBorder,
                            }}
                          />
                        )
                      })}
                    </div>

                    {/* Center Status Pill (Always keeps numeric score visible, even on Match Point!) */}
                    {matchPoint !== null ? (
                      <span
                        data-testid="rps-match-point"
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-normal tabular-nums sm:px-2 sm:tracking-wide"
                        style={{
                          backgroundColor: RPS_COLORS.matchPointBg,
                          borderColor: RPS_COLORS.matchPointBorder,
                          color: RPS_COLORS.matchPointInk,
                        }}
                      >
                        <span data-testid="rps-match-score-inline">
                          {session.match.p}–{session.match.c}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{matchPoint === 'both' ? 'Final Point' : 'Match Point'}</span>
                      </span>
                    ) : (
                      <span
                        data-testid="rps-match-score-inline"
                        className="whitespace-nowrap text-[11px] font-extrabold tabular-nums"
                        style={{ color: RPS_COLORS.inkSoft }}
                      >
                        {session.match.p} – {session.match.c}
                      </span>
                    )}

                    {/* AI Win Pips */}
                    <div
                      className={`flex items-center ${session.target === 5 ? 'gap-0.5 sm:gap-1' : 'gap-1'}`}
                      aria-label={`Gardener AI ${session.match.c} of ${session.target}`}
                    >
                      {Array.from({ length: session.target }, (_, idx) => {
                        const filled = idx < session.match.c
                        return (
                          <span
                            key={idx}
                            data-testid="rps-ai-pip"
                            data-filled={filled ? 'true' : 'false'}
                            className={`inline-block rounded-full border-2 ${
                              session.target === 5
                                ? 'h-2.5 w-2.5 sm:h-3.5 sm:w-3.5'
                                : 'h-3 w-3 sm:h-3.5 sm:w-3.5'
                            }`}
                            style={{
                              backgroundColor: filled
                                ? RPS_COLORS.pipAiFill
                                : RPS_COLORS.pipEmptyBg,
                              borderColor: filled
                                ? RPS_COLORS.loseBorder
                                : RPS_COLORS.pipEmptyBorder,
                            }}
                          />
                        )
                      })}
                      <span
                        className="ml-0.5 text-[11px] font-extrabold uppercase tracking-wide"
                        style={{ color: RPS_COLORS.inkDeep }}
                      >
                        AI
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <span
                      className="text-[11px] font-extrabold uppercase tracking-wider"
                      style={{ color: RPS_COLORS.inkDeep }}
                    >
                      Endless Duel
                    </span>
                    <span
                      className="text-xs font-bold tabular-nums"
                      style={{ color: RPS_COLORS.inkSoft }}
                    >
                      Run {session.match.p}W – {session.match.c}L
                    </span>
                  </>
                )}
              </div>

              {/* Symmetrical Facing Duel Stage (Fixed Height: 140px mobile / 152px sm / 192px lg) */}
              <div className="grid h-[140px] grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:h-[152px] sm:gap-3 lg:h-[192px]">
                {/* Player Duel Card (Symmetrical Header: Left role fixed, Right dedicated result badge slot) */}
                <div
                  data-testid="rps-player-hand"
                  data-move={playerCardMove}
                  className="relative flex h-full flex-col items-center justify-between rounded-xl border-2 px-1.5 py-1.5 sm:px-2 sm:py-2"
                  style={playerCardStyle}
                >
                  <div className="flex h-5 w-full items-center justify-between gap-1">
                    <span
                      data-testid="rps-player-label"
                      className="truncate text-[10px] font-extrabold uppercase tracking-normal sm:text-[11px] sm:tracking-wide"
                      style={{ color: playerDimmed ? RPS_COLORS.dimCardInk : RPS_COLORS.inkDeep }}
                    >
                      You
                    </span>
                    <div className="flex shrink-0 items-center justify-end">
                      {phase === 'result' && outcome === 'win' && (
                        <span
                          data-testid="rps-player-badge"
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                          style={{
                            backgroundColor: RPS_COLORS.winBadgeBg,
                            color: RPS_COLORS.winBadgeInk,
                          }}
                        >
                          <OutcomeBadgeIcon kind="win" />
                          <span>Win</span>
                        </span>
                      )}
                      {phase === 'result' && outcome === 'draw' && (
                        <span
                          data-testid="rps-player-badge"
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                          style={{
                            backgroundColor: RPS_COLORS.drawBadgeBg,
                            color: RPS_COLORS.drawBadgeInk,
                          }}
                        >
                          <OutcomeBadgeIcon kind="draw" />
                          <span>Tie</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    key={`p-${session.roundSeq}-${phase}`}
                    className={
                      reduced
                        ? 'flex items-center justify-center'
                        : phase === 'suspense'
                          ? 'rps-pump-left flex items-center justify-center'
                          : phase === 'result'
                            ? 'rps-reveal-pop flex items-center justify-center'
                            : 'flex items-center justify-center'
                    }
                  >
                    <HandSvg
                      move={playerCardMove}
                      facing="right"
                      sizeClass="h-[64px] w-[64px] sm:h-[78px] sm:w-[78px] lg:h-[104px] lg:w-[104px]"
                    />
                  </div>

                  <div className="flex h-6 w-full items-center justify-center sm:h-7">
                    <span
                      className="text-[11px] font-bold"
                      style={{ color: playerDimmed ? RPS_COLORS.dimCardSoftInk : RPS_COLORS.inkSoft }}
                    >
                      {phase === 'result' && last
                        ? MOVE_META[last.player].label
                        : phase === 'suspense'
                          ? 'Ready…'
                          : 'Your Throw'}
                    </span>
                  </div>
                </div>

                {/* Center VS & Conditional 1-2-3 Shoot Beat Indicator (dots visible ONLY during suspense) */}
                <div className="flex w-9 flex-col items-center justify-center gap-1 sm:w-12 sm:gap-1.5">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-black tracking-tight sm:h-9 sm:w-9"
                    style={{
                      backgroundColor: RPS_COLORS.paper,
                      borderColor: RPS_COLORS.panelBorder,
                      color: RPS_COLORS.inkDeep,
                    }}
                  >
                    VS
                  </span>
                  <div className="flex h-3 items-center justify-center">
                    {phase === 'suspense' && (
                      <div
                        data-testid="rps-shoot-dots"
                        aria-hidden="true"
                        className="flex items-center gap-1"
                      >
                        {[0, 1, 2].map((dot) => {
                          const lit = beatIndex >= dot
                          return (
                            <span
                              key={dot}
                              className="h-2 w-2 rounded-full border"
                              style={{
                                backgroundColor: lit
                                  ? RPS_COLORS.inkDeep
                                  : RPS_COLORS.pipEmptyBg,
                                borderColor: RPS_COLORS.panelBorder,
                              }}
                            />
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Gardener AI Duel Card (Symmetrical Header: Left AI style fixed, Right dedicated result badge slot) */}
                <div
                  data-testid="rps-computer-hand"
                  data-move={computerCardMove}
                  className="relative flex h-full flex-col items-center justify-between rounded-xl border-2 px-1.5 py-1.5 sm:px-2 sm:py-2"
                  style={aiCardStyle}
                >
                  <div className="flex h-5 w-full items-center justify-between gap-1">
                    <span
                      data-testid="rps-ai-label"
                      className="truncate text-[10px] font-extrabold uppercase tracking-normal sm:text-[11px] sm:tracking-wide"
                      style={{ color: aiDimmed ? RPS_COLORS.dimCardInk : RPS_COLORS.inkDeep }}
                    >
                      {activeAi.label}
                    </span>
                    <div className="flex shrink-0 items-center justify-end">
                      {phase === 'result' && outcome === 'lose' && (
                        <span
                          data-testid="rps-ai-badge"
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                          style={{
                            backgroundColor: RPS_COLORS.loseBadgeBg,
                            color: RPS_COLORS.loseBadgeInk,
                          }}
                        >
                          <OutcomeBadgeIcon kind="win" />
                          <span>Win</span>
                        </span>
                      )}
                      {phase === 'result' && outcome === 'draw' && (
                        <span
                          data-testid="rps-ai-badge"
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                          style={{
                            backgroundColor: RPS_COLORS.drawBadgeBg,
                            color: RPS_COLORS.drawBadgeInk,
                          }}
                        >
                          <OutcomeBadgeIcon kind="draw" />
                          <span>Tie</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    key={`c-${session.roundSeq}-${phase}`}
                    className={
                      reduced
                        ? 'flex items-center justify-center'
                        : phase === 'suspense'
                          ? 'rps-pump-right flex items-center justify-center'
                          : phase === 'result'
                            ? 'rps-reveal-pop flex items-center justify-center'
                            : 'flex items-center justify-center'
                    }
                  >
                    <HandSvg
                      move={computerCardMove}
                      facing="left"
                      sizeClass="h-[64px] w-[64px] sm:h-[78px] sm:w-[78px] lg:h-[104px] lg:w-[104px]"
                    />
                  </div>

                  <div className="flex h-6 w-full items-center justify-center gap-1 sm:h-7">
                    <div
                      data-testid="rps-gardener-avatar"
                      data-mood={mood}
                      className="flex shrink-0 items-center"
                      aria-label={`Gardener AI (${activeAi.label}, ${mood})`}
                    >
                      <GardenerAvatarSvg
                        mood={mood}
                        personality={session.personality}
                        sizeClass="h-6 w-6 shrink-0 sm:h-7 sm:w-7"
                      />
                    </div>
                    <span
                      className="truncate text-[11px] font-bold"
                      style={{ color: aiDimmed ? RPS_COLORS.dimCardSoftInk : RPS_COLORS.inkSoft }}
                    >
                      {phase === 'result' && last
                        ? MOVE_META[last.computer].label
                        : phase === 'suspense'
                          ? 'Hidden…'
                          : 'Gardener AI'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Fixed-Height Result & Streak Banner Slot (48px reserved -> 0px button Y shift!) */}
              <div
                className="flex h-[48px] flex-col items-center justify-center rounded-lg border px-2 text-center"
                style={{
                  backgroundColor: RPS_COLORS.panelBg,
                  borderColor: RPS_COLORS.panelBorder,
                }}
                aria-live="polite"
              >
                {phase === 'result' && last && outcome ? (
                  <p
                    key={`res-${session.roundSeq}`}
                    data-testid="rps-result"
                    data-outcome={outcome}
                    className={`${reduced ? '' : 'rps-banner-in'} inline-flex items-center gap-1.5 text-sm font-extrabold leading-tight sm:text-base`}
                    style={{ color: outcomeTextColor }}
                  >
                    <OutcomeBadgeIcon kind={outcome} />
                    <span>{formatOutcomeBanner(last.player, last.computer, outcome)}</span>
                  </p>
                ) : phase === 'suspense' ? (
                  <div
                    data-testid="rps-countdown-text"
                    data-beat={beatIndex}
                    className="flex items-center justify-center gap-1 text-xs font-extrabold tracking-wide sm:gap-1.5 sm:text-sm"
                  >
                    {SHOOT_BEATS.map((label, idx) => {
                      const active = idx === beatIndex
                      return (
                        <span
                          key={label}
                          data-beat-step={idx}
                          data-active={active ? 'true' : 'false'}
                          className="inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5"
                          style={
                            active
                              ? {
                                  backgroundColor: RPS_COLORS.btnActiveBg,
                                  color: RPS_COLORS.btnActiveInk,
                                }
                              : {
                                  backgroundColor: 'transparent',
                                  color: RPS_COLORS.inkSoft,
                                }
                          }
                        >
                          {idx + 1} · {label}
                        </span>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs font-bold sm:text-sm" style={{ color: RPS_COLORS.inkSoft }}>
                    {session.target > 0
                      ? `Pick a throw — first to ${session.target} wins the duel`
                      : 'Pick a throw — build a streak in Endless mode'}
                  </p>
                )}

                {/* Reserved 20px sub-line: Dedicated Win Streak badge (never overwrites Last N log!) */}
                <div className="mt-0.5 flex h-5 items-center justify-center gap-1.5">
                  {phase !== 'suspense' && session.streak >= 2 && !matchOver ? (
                    <span
                      data-testid="rps-streak"
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.2 text-[11px] font-extrabold"
                      style={{
                        backgroundColor: RPS_COLORS.streakBg,
                        borderColor: RPS_COLORS.streakBorder,
                        color: RPS_COLORS.streakInk,
                      }}
                    >
                      <FlameStreakSvg />
                      <span>
                        {session.streak} Win Streak
                        {outcome === 'draw' ? ' · Streak intact' : ''}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold" style={{ color: RPS_COLORS.inkSoft }}>
                      {phase === 'suspense'
                        ? 'Simultaneous reveal on Shoot!'
                        : 'Draws keep your streak intact'}
                    </span>
                  )}
                </div>
              </div>

              {/* Dedicated Mobile/Tablet Recent Move Pattern Strip (coexists cleanly with Win Streak!) */}
              <div
                data-testid="rps-recent-log"
                className="flex h-[26px] items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-bold lg:hidden"
                style={{
                  backgroundColor: RPS_COLORS.pillBg,
                  borderColor: RPS_COLORS.panelBorder,
                  color: RPS_COLORS.inkSoft,
                }}
              >
                {session.history.length > 0 ? (
                  <>
                    <span className="shrink-0">Last {session.history.length}:</span>
                    <div className="flex items-center gap-1">
                      {session.history.map((r) => {
                        const pKey = MOVE_META[r.player].letterKey
                        const cKey = MOVE_META[r.computer].letterKey
                        const outLetter = r.outcome === 'win' ? 'W' : r.outcome === 'lose' ? 'L' : 'D'
                        return (
                          <span
                            key={r.id}
                            data-testid="rps-recent-chip"
                            className="inline-flex h-[18px] items-center justify-center whitespace-nowrap rounded px-1 text-[10px] font-extrabold tabular-nums"
                            style={{
                              backgroundColor:
                                r.outcome === 'win'
                                  ? RPS_COLORS.winBadgeBg
                                  : r.outcome === 'lose'
                                    ? RPS_COLORS.loseBadgeBg
                                    : RPS_COLORS.drawBadgeBg,
                              color:
                                r.outcome === 'win'
                                  ? RPS_COLORS.winBadgeInk
                                  : r.outcome === 'lose'
                                    ? RPS_COLORS.loseBadgeInk
                                    : RPS_COLORS.drawBadgeInk,
                            }}
                            title={`#${r.id} ${MOVE_META[r.player].label} vs ${MOVE_META[r.computer].label}`}
                            aria-label={`Round ${r.id}: ${MOVE_META[r.player].label} vs ${MOVE_META[r.computer].label}, ${r.outcome}`}
                          >
                            {outLetter} {pKey}·{cKey}
                          </span>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <span>Recent throws (R/P/S) appear here for pattern reads</span>
                )}
              </div>

              {/* 3 Throw Choice Cards (Fixed Height: 82px mobile / 100px sm / 112px lg, zero residual win-yellow on loss!) */}
              <div
                className="grid grid-cols-3 gap-2"
                role="group"
                aria-label="Choose your throw"
              >
                {MOVES.map((m) => {
                  const meta = MOVE_META[m]
                  const isCurrentPick = pending === m && phase !== 'idle'
                  let cardStyle: { backgroundColor: string; borderColor: string; color: string } = {
                    backgroundColor: RPS_COLORS.cardBg,
                    borderColor: RPS_COLORS.btnBorder,
                    color: RPS_COLORS.inkDeep,
                  }
                  if (isCurrentPick && phase === 'suspense') {
                    cardStyle = {
                      backgroundColor: RPS_COLORS.pickedBg,
                      borderColor: RPS_COLORS.pickedBorder,
                      color: RPS_COLORS.inkDeep,
                    }
                  } else if (isCurrentPick && phase === 'result') {
                    if (outcome === 'win') {
                      cardStyle = {
                        backgroundColor: RPS_COLORS.winBg,
                        borderColor: RPS_COLORS.winBorder,
                        color: RPS_COLORS.winInk,
                      }
                    } else if (outcome === 'lose') {
                      cardStyle = {
                        backgroundColor: RPS_COLORS.loseBg,
                        borderColor: RPS_COLORS.loseBorder,
                        color: RPS_COLORS.loseInk,
                      }
                    } else if (outcome === 'draw') {
                      cardStyle = {
                        backgroundColor: RPS_COLORS.drawBg,
                        borderColor: RPS_COLORS.drawBorder,
                        color: RPS_COLORS.drawInk,
                      }
                    }
                  }

                  return (
                    <button
                      key={m}
                      type="button"
                      data-testid="rps-choice"
                      data-move={m}
                      data-picked={isCurrentPick ? 'true' : 'false'}
                      aria-label={`${meta.label} (Key ${meta.numKey} or ${meta.letterKey})`}
                      disabled={choicesDisabled}
                      onClick={() => pick(m)}
                      style={cardStyle}
                      className="rps-choice-card btn-press relative flex h-[82px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-1 py-1 disabled:cursor-not-allowed sm:h-[100px] lg:h-[112px]"
                    >
                      <HandSvg move={m} facing="right" sizeClass="h-11 w-11 sm:h-12 sm:w-12" />
                      <span className="text-xs font-extrabold leading-tight sm:text-sm">
                        {meta.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className="hidden rounded border px-1.5 py-0.2 text-[10px] font-bold sm:inline-block"
                        style={{
                          backgroundColor: RPS_COLORS.choiceKeyBg,
                          borderColor: RPS_COLORS.choiceKeyBorder,
                          color: RPS_COLORS.choiceKeyInk,
                        }}
                      >
                        {meta.numKey} / {meta.letterKey}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* UX #8 Mid-Match Reset / Mode Switch Confirmation Modal */}
            {confirmAction !== null && !showMatchModal && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Confirm match reset"
                data-testid="rps-confirm-overlay"
                className="absolute inset-0 flex items-center justify-center"
              >
                <div
                  ref={modalPanelRef}
                  data-overlay-panel=""
                  className="flex flex-col items-center gap-2 rounded-2xl p-4 text-center"
                  style={{
                    backgroundColor: RPS_COLORS.overlayCardBg,
                    border: `3px solid ${RPS_COLORS.overlayCardBorder}`,
                    boxShadow: `0 5px 0 ${RPS_COLORS.overlayCardShadow}`,
                    color: RPS_COLORS.inkDeep,
                  }}
                >
                  <p className="text-base font-extrabold tracking-tight">{confirmHeading}</p>
                  <p className="text-xs font-medium leading-snug" style={{ color: RPS_COLORS.inkSoft }}>
                    {confirmBody}
                  </p>
                  <div className="mt-1 grid w-full grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="rps-confirm-cancel"
                      onClick={(e) => {
                        if (isOverlayShielded()) return
                        setConfirmAction(null)
                        if (e.detail === 0) {
                          restoreTriggerFocus()
                        } else {
                          lastTriggerRef.current = null
                        }
                      }}
                      className="rps-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                    >
                      Keep Playing
                    </button>
                    <button
                      type="button"
                      data-testid="rps-confirm-accept"
                      onClick={confirmPendingAction}
                      className="rps-accent-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Match Complete Single-Border Opaque Botanical Modal (Final move summary + Gardener AI reaction) */}
            {showMatchModal && matchWinner !== null && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={matchWinner === 'player' ? 'You Won the Match!' : 'Gardener AI Won'}
                data-testid={matchWinner === 'player' ? 'match-win' : 'match-lose'}
                className="absolute inset-0 flex items-center justify-center"
              >
                {!reduced && matchWinner === 'player' && <Confetti active={showMatchModal} />}
                <div
                  ref={modalPanelRef}
                  data-overlay-panel=""
                  className="flex flex-col items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-center sm:gap-2 sm:px-5 sm:py-3.5"
                  style={{
                    backgroundColor: RPS_COLORS.overlayCardBg,
                    border: `3px solid ${RPS_COLORS.overlayCardBorder}`,
                    boxShadow: `0 5px 0 ${RPS_COLORS.overlayCardShadow}`,
                    color: RPS_COLORS.inkDeep,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor:
                          matchWinner === 'player'
                            ? RPS_COLORS.winBadgeBg
                            : RPS_COLORS.loseBadgeBg,
                        color:
                          matchWinner === 'player'
                            ? RPS_COLORS.winBadgeInk
                            : RPS_COLORS.loseBadgeInk,
                      }}
                    >
                      <OutcomeBadgeIcon kind={matchWinner === 'player' ? 'win' : 'lose'} />
                      <span>{matchWinner === 'player' ? 'Victory' : 'Defeat'}</span>
                    </span>
                    {session.bestStreakInMatch >= 2 && (
                      <span
                        data-testid="rps-best-streak-badge"
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-extrabold"
                        style={{
                          backgroundColor: RPS_COLORS.streakBg,
                          borderColor: RPS_COLORS.streakBorder,
                          color: RPS_COLORS.streakInk,
                        }}
                      >
                        <FlameStreakSvg />
                        <span>Best Streak {session.bestStreakInMatch}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-lg font-extrabold leading-tight tracking-tight sm:text-xl">
                    {matchWinner === 'player' ? 'You Won the Match!' : 'Gardener AI Won'}
                  </p>

                  <p
                    data-testid="rps-match-score"
                    className="text-xs font-bold tabular-nums sm:text-sm"
                    style={{ color: RPS_COLORS.inkSoft }}
                  >
                    {session.match.p} — {session.match.c} · {session.roundSeq} round
                    {session.roundSeq === 1 ? '' : 's'} vs {activeAi.label}
                  </p>

                  {finalSummary && (
                    <p
                      data-testid="rps-modal-final-round"
                      className="rounded-lg border px-2.5 py-0.5 text-xs font-extrabold"
                      style={
                        matchWinner === 'player'
                          ? {
                              backgroundColor: RPS_COLORS.winBg,
                              borderColor: RPS_COLORS.winBorder,
                              color: RPS_COLORS.winInk,
                            }
                          : {
                              backgroundColor: RPS_COLORS.loseBg,
                              borderColor: RPS_COLORS.loseBorder,
                              color: RPS_COLORS.loseInk,
                            }
                      }
                    >
                      {finalSummary}
                    </p>
                  )}

                  {/* Gardener AI Reaction Illustration & Quip */}
                  <div
                    data-testid="rps-modal-gardener"
                    data-mood={matchWinner === 'player' ? 'shocked' : 'smug'}
                    className="flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left"
                    style={{
                      backgroundColor: RPS_COLORS.panelBg,
                      borderColor: RPS_COLORS.panelBorder,
                    }}
                  >
                    <GardenerAvatarSvg
                      mood={matchWinner === 'player' ? 'shocked' : 'smug'}
                      personality={session.personality}
                      sizeClass="h-10 w-10 shrink-0 sm:h-11 sm:w-11"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[10px] font-extrabold uppercase tracking-wider"
                        style={{ color: RPS_COLORS.inkSoft }}
                      >
                        Gardener AI · {activeAi.label}
                      </p>
                      <p
                        data-testid="rps-modal-reaction"
                        className="text-xs font-bold leading-snug"
                        style={{ color: RPS_COLORS.inkDeep }}
                      >
                        &ldquo;{formatGardenerReaction(matchWinner, session.personality)}&rdquo;
                      </p>
                    </div>
                  </div>

                  {/* Single Primary CTA */}
                  <button
                    type="button"
                    data-testid="rps-play-again-btn"
                    onClick={() => {
                      if (isOverlayShielded()) return
                      executeReset(session.target, session.personality)
                    }}
                    className="rps-primary-btn btn-press mt-0.5 inline-flex min-h-11 w-full max-w-[210px] items-center justify-center rounded-xl px-5 text-sm font-extrabold"
                  >
                    Play Again
                  </button>

                  {/* Accurate Daily Three Progress Copy (Zero contradictory "— one more?") */}
                  <p
                    data-testid="rps-daily-progress"
                    className="text-[11px] font-semibold leading-snug"
                    style={{ color: RPS_COLORS.inkSoft }}
                  >
                    {formatDailyThreeCopy(dailyPlayed)}
                  </p>

                  {nav.nextSlug && nav.nextTitle && (
                    <Link
                      href={nav.nextHref ?? `/${nav.nextSlug}?ref=next`}
                      onClick={() => sendHit(nav.slug, 'next_ovl')}
                      data-testid="overlay-next-game"
                      className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold underline decoration-dotted underline-offset-2 transition-colors"
                      style={{ color: RPS_COLORS.inkSoft }}
                    >
                      <GardenGlyph name="next" size="md" className="h-4 w-4 shrink-0" />
                      <span>Next: {nav.nextTitle}</span>
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Desktop Right-Bottom Strategy & Read Ledger (hidden < 1024px, evenly spaced flush with board) */}
          <aside
            aria-label="Recent rounds and session tally"
            className="hidden flex-col justify-between gap-3 lg:col-start-2 lg:row-start-2 lg:flex lg:h-full"
          >
            {/* Recent 5 Rounds Mind-Game Read Strip */}
            <div
              data-testid="rps-history"
              className="flex flex-1 flex-col rounded-2xl border p-3"
              style={{
                backgroundColor: RPS_COLORS.panelBg,
                borderColor: RPS_COLORS.panelBorder,
              }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: RPS_COLORS.inkSoft }}
                >
                  Recent {MAX_HISTORY} Rounds
                </span>
                <span className="text-[11px] font-bold tabular-nums" style={{ color: RPS_COLORS.inkSoft }}>
                  {session.roundSeq} played
                </span>
              </div>

              {session.history.length === 0 ? (
                <p className="my-auto py-2 text-xs font-semibold leading-relaxed" style={{ color: RPS_COLORS.inkSoft }}>
                  Throws appear here so you can read {activeAi.label}&apos;s patterns.
                </p>
              ) : (
                <ol className="max-h-[152px] space-y-1 overflow-y-auto text-xs">
                  {[...session.history].reverse().map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between rounded-lg border px-2 py-0.5"
                      style={{
                        backgroundColor: RPS_COLORS.paper,
                        borderColor: RPS_COLORS.panelBorder,
                      }}
                    >
                      <span className="font-bold tabular-nums" style={{ color: RPS_COLORS.inkDeep }}>
                        #{r.id} {MOVE_META[r.player].label} vs {MOVE_META[r.computer].label}
                      </span>
                      <span
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase"
                        style={{
                          backgroundColor:
                            r.outcome === 'win'
                              ? RPS_COLORS.winBadgeBg
                              : r.outcome === 'lose'
                                ? RPS_COLORS.loseBadgeBg
                                : RPS_COLORS.drawBadgeBg,
                          color:
                            r.outcome === 'win'
                              ? RPS_COLORS.winBadgeInk
                              : r.outcome === 'lose'
                                ? RPS_COLORS.loseBadgeInk
                                : RPS_COLORS.drawBadgeInk,
                        }}
                      >
                        <OutcomeBadgeIcon kind={r.outcome} />
                        <span>{r.outcome === 'win' ? 'W' : r.outcome === 'lose' ? 'L' : 'D'}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Session Tally & Keyboard Legend (separated cleanly from match pips) */}
            <div
              className="rounded-2xl border px-3 py-2.5 text-[11px] leading-relaxed"
              style={{
                backgroundColor: RPS_COLORS.pillBg,
                borderColor: RPS_COLORS.panelBorder,
                color: RPS_COLORS.inkSoft,
              }}
            >
              <div className="flex items-center justify-between font-bold" style={{ color: RPS_COLORS.inkDeep }}>
                <span>All-Time Session</span>
                <span className="tabular-nums">
                  {state?.tallies.wins ?? 0}W · {state?.tallies.losses ?? 0}L · {state?.tallies.draws ?? 0}D
                </span>
              </div>
              <p className="mt-1 font-medium">
                Keys: <strong style={{ color: RPS_COLORS.inkDeep }}>1/R</strong> Rock ·{' '}
                <strong style={{ color: RPS_COLORS.inkDeep }}>2/P</strong> Paper ·{' '}
                <strong style={{ color: RPS_COLORS.inkDeep }}>3/S</strong> Scissors ·{' '}
                <strong style={{ color: RPS_COLORS.inkDeep }}>M</strong> Mute ·{' '}
                <strong style={{ color: RPS_COLORS.inkDeep }}>N</strong> New
              </p>
            </div>
          </aside>
        </div>
      </GameShell>
    </div>
  )
}
