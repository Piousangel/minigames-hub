'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import {
  newGame,
  nextNumber,
  submit,
  type NumberMemoryState,
} from '@/lib/games/numbermemory/engine'
import {
  buildDigitSlotGroups,
  chunkDigits,
  computeDigitDiff,
  CORRECT_FLASH_MS,
  formatChunkedNumber,
  formatClearedHeadline,
  formatGameOverHeadline,
  formatGameOverSubtitle,
  formatRecallHint,
  getCognitiveBenchmark,
  HUMAN_AVG_DIGITS,
  inputDisplayFontClass,
  isInteractiveTarget,
  NM_COLORS,
  numberDisplayFontClass,
  OVERLAY_SHIELD_MS,
  showDurationMs,
  splitChunkRows,
  type DigitDiffResult,
} from '@/lib/games/numbermemory/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameOverlay, GameShell } from '@/components/game-shell'

// Component-scoped Botanical Study Desk styles — all colors come from NM_COLORS (0 hardcoded hex/rgba).
const NM_STYLE = `
@keyframes nm-shrink {
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
}
@keyframes nm-caret-blink {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}
@keyframes nm-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-4px); }
  50% { transform: translateX(4px); }
  80% { transform: translateX(-2px); }
}
.nm-bar { transform-origin: left center; }
.nm-bar-run { animation-name: nm-shrink; animation-timing-function: linear; animation-fill-mode: forwards; }
.nm-caret { animation: nm-caret-blink 1.05s steps(1, end) infinite; }
.nm-shake { animation: nm-shake 0.28s ease-out; }
.nm-digits { font-variant-numeric: tabular-nums slashed-zero; }

/* Remove raw OS keyboard glyph & separator dot in ObjectiveBanner */
main[data-world="garden"]:has([data-nm-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}

/* Compact mobile top chrome so 1-row HUD + fixed 468px stage fit above the fold on 360x740 */
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-nm-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-nm-root]) > h1.garden-page-title {
    margin-bottom: 0.1875rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-nm-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.1875rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-nm-root]) {
    padding: 0.375rem 0.25rem 0.5rem;
  }
}

[data-nm-root] [data-testid="numbermemory-board"] {
  scroll-margin-top: 4.5rem;
}

/* 1-row 44px Garden Paper HUD — zero wrap, zero height jump across all 5 phases */
[data-nm-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.375rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-nm-root] [data-testid="game-shell-stats"] {
  gap: 0.375rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-nm-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.375rem;
  align-items: center;
  flex-wrap: nowrap;
}
/* Replace default OS-emoji mute button with custom vector SVG button in headerActions */
[data-nm-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-nm-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-nm-root] [data-testid="game-shell-stats"] > div {
  height: 2.75rem;
  min-width: 0;
  justify-content: center;
  padding-inline: 0.375rem;
  padding-block: 0;
  border: 1.5px solid ${NM_COLORS.pillBorder};
  border-radius: 0.625rem;
  background-color: ${NM_COLORS.pillBg};
  box-shadow: none;
  color: ${NM_COLORS.inkDeep};
  font-size: 0.75rem;
  line-height: 1.1;
}
[data-nm-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.05;
  letter-spacing: 0.04em;
  color: ${NM_COLORS.inkSoft};
}
[data-nm-root] [data-testid="game-shell-stats"] > div > span:last-child {
  font-size: 0.875rem;
  line-height: 1.15;
  color: ${NM_COLORS.inkDeep};
  text-shadow: none;
}
[data-nm-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 70px; }
[data-nm-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 70px; }
@media (min-width: 640px) {
  [data-nm-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 0.625rem;
  }
  [data-nm-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-nm-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 0.9375rem;
  }
  [data-nm-root] [data-testid="game-shell-stats"] > div:nth-child(1) { width: 88px; }
  [data-nm-root] [data-testid="game-shell-stats"] > div:nth-child(2) { width: 88px; }
}

/* Header New button: stable width, hidden in idle & over so only 1 primary CTA exists */
[data-nm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  height: 2.75rem;
  min-height: 2.75rem;
  width: 62px;
  padding-inline: 0.5rem;
  border: 1.5px solid ${NM_COLORS.btnBorder};
  border-radius: 0.625rem;
  background-color: ${NM_COLORS.btnBg};
  color: ${NM_COLORS.btnInk};
  box-shadow: none;
  font-size: 0.75rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-nm-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    width: 82px;
    padding-inline: 0.75rem;
    font-size: 0.875rem;
  }
}
[data-nm-root][data-phase="idle"] [data-testid="game-shell-header"] > div:last-child > button:last-child,
[data-nm-root][data-phase="over"] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  visibility: hidden;
  pointer-events: none;
}

/* Hint caption spacing */
[data-nm-root] > div > p {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${NM_COLORS.inkSoft};
}

/* Tactile botanical paper surfaces & buttons */
[data-nm-root] .nm-desk-frame {
  background-color: ${NM_COLORS.deskBg};
  border: 2px solid ${NM_COLORS.cardBorder};
  box-shadow: 0 4px 0 ${NM_COLORS.cardShadow};
}
[data-nm-root] .nm-card-surface {
  background-color: ${NM_COLORS.cardBg};
  border: 1.5px solid ${NM_COLORS.panelBorder};
}
[data-nm-root] .nm-btn {
  border: 1.5px solid ${NM_COLORS.btnBorder};
  background-color: ${NM_COLORS.btnBg};
  color: ${NM_COLORS.btnInk};
  transition: transform 90ms ease, background-color 120ms ease;
}
[data-nm-root] .nm-btn:hover:not(:disabled) {
  background-color: ${NM_COLORS.btnHoverBg};
}
[data-nm-root] .nm-btn:active:not(:disabled) {
  transform: scale(0.96);
}
[data-nm-root] .nm-btn:disabled {
  opacity: 1;
  background-color: ${NM_COLORS.btnDisabledBg};
  border-color: ${NM_COLORS.btnDisabledBorder};
  color: ${NM_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-nm-root] .nm-primary-btn {
  background-color: ${NM_COLORS.primaryBtnBg};
  color: ${NM_COLORS.primaryBtnInk};
  border: 2px solid ${NM_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${NM_COLORS.primaryBtnShadow};
  transition: transform 90ms ease, box-shadow 90ms ease;
}
[data-nm-root] .nm-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-nm-root] .nm-submit-subtle {
  background-color: ${NM_COLORS.submitSubtleBg};
  border: 1.5px dashed ${NM_COLORS.submitSubtleBorder};
  color: ${NM_COLORS.submitSubtleInk};
  transition: transform 90ms ease, background-color 120ms ease;
}
[data-nm-root] .nm-submit-subtle:hover:not(:disabled) {
  background-color: ${NM_COLORS.btnHoverBg};
}
[data-nm-root] .nm-submit-subtle:active:not(:disabled) {
  transform: scale(0.96);
}
[data-nm-root] .nm-submit-subtle:disabled {
  opacity: 1;
  background-color: ${NM_COLORS.btnDisabledBg};
  border: 1.5px solid ${NM_COLORS.btnDisabledBorder};
  color: ${NM_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-nm-root] button:focus-visible,
[data-nm-root] a:focus-visible,
[data-nm-root] input:focus-visible,
[data-nm-root] [tabindex="0"]:focus-visible {
  outline: none !important;
  box-shadow: inset 0 0 0 2px ${NM_COLORS.focusRingLight}, inset 0 0 0 4.5px ${NM_COLORS.focusRingDark} !important;
}
[data-nm-root] input::placeholder {
  opacity: 1;
  color: ${NM_COLORS.inkSoft};
}

/* Game Over Overlay: strict clipping inside fixed stage, opaque scrim, clean hierarchy */
[data-nm-root] [role="alertdialog"] {
  z-index: 40;
  background-color: ${NM_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.25rem;
  overflow: hidden;
}
[data-nm-root] [role="alertdialog"] canvas {
  z-index: 0;
}
[data-nm-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-nm-root] [data-overlay-panel] {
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
  padding: 0.375rem 0.625rem;
  border-width: 3px !important;
}
@media (min-width: 640px) {
  [data-nm-root] [data-overlay-panel] {
    max-width: 444px;
    gap: 0.3125rem;
    padding: 0.625rem 0.875rem;
  }
}
[data-nm-root] [data-overlay-panel] > p:first-child {
  font-size: 1.125rem;
  line-height: 1.12;
}
[data-nm-root] [data-overlay-panel] > div {
  gap: 0.25rem;
  width: 100%;
}
[data-nm-root] [data-testid="overlay-goal-hint"],
[data-nm-root] [data-testid="overlay-run"] {
  color: ${NM_COLORS.overlayGoalInk};
  font-size: 0.6875rem;
  line-height: 1.15;
  margin-top: 0.125rem;
}
[data-nm-root] [data-testid="overlay-submit-form"] {
  max-width: 100%;
  gap: 0.125rem;
  padding: 0.25rem 0.4375rem;
  border-radius: 0.625rem;
  border: 1px solid ${NM_COLORS.panelBorder};
  background-color: ${NM_COLORS.cardBg};
}
[data-nm-root] [data-testid="overlay-submit-form"] > span {
  font-size: 0.6875rem;
  line-height: 1.2;
  color: ${NM_COLORS.inkSoft};
}
[data-nm-root] [data-testid="overlay-submit-name"] {
  border-color: ${NM_COLORS.panelBorder};
  background-color: ${NM_COLORS.inputBg};
  color: ${NM_COLORS.inkDeep};
}
[data-nm-root] [data-testid="overlay-submit"] {
  opacity: 1 !important;
  background-color: ${NM_COLORS.btnBg};
  border-color: ${NM_COLORS.btnBorder};
  color: ${NM_COLORS.btnInk};
}
[data-nm-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${NM_COLORS.btnDisabledBg};
  border-color: ${NM_COLORS.btnDisabledBorder};
  color: ${NM_COLORS.btnDisabledInk};
}
[data-nm-root][data-lb-submit-open="false"] [data-testid="overlay-submit-form"],
[data-nm-root][data-lb-submit-open="false"] [data-overlay-panel] > div:has(> [data-testid="overlay-submit"]) {
  display: none;
}
[data-nm-root] [data-testid="overlay-next-game"],
[data-nm-root] [data-testid="overlay-leaderboard"],
[data-nm-root] [data-testid="overlay-support"],
[data-nm-root] [data-testid="overlay-submit-rename"] {
  text-decoration: none;
  min-height: 44px;
  padding: 0.25rem 0.75rem;
  border-radius: 0.625rem;
  border: 1.5px solid ${NM_COLORS.panelBorder};
  background-color: ${NM_COLORS.cardBg};
  color: ${NM_COLORS.inkDeep};
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.2;
  transition: background-color 120ms ease;
}
[data-nm-root] [data-testid="overlay-next-game"]:hover,
[data-nm-root] [data-testid="overlay-leaderboard"]:hover,
[data-nm-root] [data-testid="overlay-support"]:hover,
[data-nm-root] [data-testid="overlay-submit-rename"]:hover {
  background-color: ${NM_COLORS.btnHoverBg};
}

@media (prefers-reduced-motion: reduce) {
  [data-nm-root],
  [data-nm-root] *,
  [data-nm-root] *::before,
  [data-nm-root] *::after {
    animation: none !important;
    transition: none !important;
  }
  [data-nm-root] [role="alertdialog"] canvas {
    display: none !important;
  }
}
`

const DIGIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const DESKTOP_PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']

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
        <>
          <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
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

function CheckSvg({ size = 18 }: { size?: number }) {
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

function CrossSvg({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

function BackspaceSvg({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-6-6 6-6Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M12.5 9.5l4 5M16.5 9.5l-4 5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  )
}

function KeypadSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="4" y="4" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="10" y="4" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="16" y="4" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="4" y="10" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="10" y="10" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="16" y="10" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="10" y="16" width="4" height="4" rx="1" fill="currentColor" />
    </svg>
  )
}

function PauseSvg() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="6" y="5" width="4.5" height="14" rx="1.2" fill="currentColor" />
      <rect x="13.5" y="5" width="4.5" height="14" rx="1.2" fill="currentColor" />
    </svg>
  )
}

function DeskCardEmblemSvg() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
      <rect
        x="4"
        y="6"
        width="28"
        height="24"
        rx="5"
        fill={NM_COLORS.panelBg}
        stroke={NM_COLORS.cardBorder}
        strokeWidth="2"
      />
      <path d="M9 13h18" stroke={NM_COLORS.panelBorder} strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M11 22h3.5M17.5 22h3.5M24 22h2"
        stroke={NM_COLORS.accentNumberInk}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="28" cy="9.5" r="3" fill={NM_COLORS.primaryBtnBg} />
    </svg>
  )
}

function DigitDiffBlock({
  digitDiff,
  diffRows,
  diffChipCompact,
}: {
  digitDiff: DigitDiffResult
  diffRows: DigitDiffResult['grouped'][]
  diffChipCompact: boolean
}) {
  return (
    <div
      data-testid="nm-diff"
      className={`w-full rounded-xl border px-2 text-left ${diffChipCompact ? 'py-1' : 'py-1.5'}`}
      style={{
        backgroundColor: NM_COLORS.cardBg,
        borderColor: NM_COLORS.panelBorder,
      }}
    >
      <div className={`flex flex-col items-center ${diffChipCompact ? 'gap-1' : 'gap-1.5'}`}>
        {diffRows.map((rowGroups, rIdx) => (
          <div key={rIdx} className="flex max-w-full items-center justify-center gap-1.5">
            <div
              className="flex w-10 shrink-0 flex-col items-end justify-center gap-0.5 text-[10px] font-extrabold leading-none"
              style={{ color: NM_COLORS.inkSoft }}
            >
              <span data-diff-row-label="target" className={`flex items-center ${diffChipCompact ? 'h-4' : 'h-6'}`}>
                Target
              </span>
              <span data-diff-row-label="yours" className={`flex items-center ${diffChipCompact ? 'h-5' : 'h-6'}`}>
                Yours
              </span>
            </div>
            <div className="flex flex-nowrap items-center gap-x-2">
              {rowGroups.map((group, gIdx) => (
                <div key={gIdx} className="flex items-center gap-0.5">
                  {group.map((cell) => (
                    <div
                      key={cell.index}
                      data-diff-status={cell.status}
                      className="nm-digits flex flex-col items-center gap-0.5"
                    >
                      <span
                        className={`flex items-center justify-center rounded font-extrabold ${
                          diffChipCompact ? 'h-4 w-4 text-[10px]' : 'h-6 w-5 text-xs'
                        }`}
                        style={{
                          backgroundColor: NM_COLORS.panelBg,
                          color: NM_COLORS.inkDeep,
                        }}
                        title={`Target digit ${cell.index + 1}: ${cell.targetDigit}`}
                      >
                        {cell.targetDigit}
                      </span>
                      <span
                        className={`flex items-center justify-center rounded border font-extrabold ${
                          diffChipCompact ? 'h-5 w-4 text-[10px]' : 'h-6 w-5 text-xs'
                        } ${cell.status === 'mismatch' ? 'underline decoration-2 underline-offset-2' : ''} ${
                          cell.status === 'missing' ? 'border-dashed' : ''
                        }`}
                        style={
                          cell.status === 'match'
                            ? {
                                backgroundColor: NM_COLORS.correctBg,
                                borderColor: NM_COLORS.correctBorder,
                                color: NM_COLORS.correctInk,
                              }
                            : cell.status === 'mismatch'
                              ? {
                                  backgroundColor: NM_COLORS.wrongBg,
                                  borderColor: NM_COLORS.wrongBorder,
                                  color: NM_COLORS.wrongInk,
                                }
                              : {
                                  backgroundColor: NM_COLORS.missingBg,
                                  borderColor: NM_COLORS.missingBorder,
                                  color: NM_COLORS.missingInk,
                                }
                        }
                        aria-label={
                          cell.status === 'match'
                            ? `Digit ${cell.index + 1} matched ${cell.guessDigit}`
                            : cell.status === 'mismatch'
                              ? `Digit ${cell.index + 1} wrong: typed ${cell.guessDigit}, expected ${cell.targetDigit}`
                              : `Digit ${cell.index + 1} missing, expected ${cell.targetDigit}`
                        }
                      >
                        {cell.guessDigit ?? '–'}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div
        className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] font-bold ${
          diffChipCompact ? 'mt-1' : 'mt-1.5'
        }`}
        style={{ color: NM_COLORS.inkSoft }}
      >
        <span className="inline-flex items-center gap-0.5" style={{ color: NM_COLORS.correctInk }}>
          <CheckSvg size={11} />
          <span>Match</span>
        </span>
        <span className="inline-flex items-center gap-0.5" style={{ color: NM_COLORS.wrongBg }}>
          <CrossSvg size={10} />
          <span>Miss</span>
        </span>
        <span>· {digitDiff.summary}</span>
      </div>
    </div>
  )
}

function preventPointerFocus(e: ReactMouseEvent<HTMLElement>) {
  const target = e.target instanceof Element ? e.target.closest('button') : null
  if (e.button === 0 && target) e.preventDefault()
}

function blurAfterPointerClick(e: ReactMouseEvent<HTMLElement>) {
  if (e.detail > 0) {
    const target = e.target instanceof Element ? e.target.closest('button') : null
    if (target instanceof HTMLElement) target.blur()
  }
}

export function GameNumberMemory({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성.
  const [state, setState] = useState<NumberMemoryState | null>(null)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [input, setInput] = useState('')
  const [lastGuess, setLastGuess] = useState('')
  const [feedback, setFeedback] = useState<'correct' | null>(null)
  const [showMs, setShowMs] = useState(1300)
  const [revealKey, setRevealKey] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const [paused, setPaused] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [overlayShielded, setOverlayShielded] = useState(false)
  const [isDesktop, setIsDesktop] = useState(false)
  const [desktopPadOpen, setDesktopPadOpen] = useState(false)
  const [reducedProgress, setReducedProgress] = useState(1)
  const [showNonBestSubmit, setShowNonBestSubmit] = useState(false)
  const [hasOverlaySubmit, setHasOverlaySubmit] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reduced } = useReducedMotion()

  const stateRef = useRef<NumberMemoryState | null>(null)
  const inputRef = useRef('')
  const bestRef = useRef(0)
  const bestBeforeRef = useRef(0)
  const timersRef = useRef<number[]>([])
  const showTimerRef = useRef<number | null>(null)
  const reducedIntervalRef = useRef<number | null>(null)
  const showRemainingMsRef = useRef(1300)
  const showTotalMsRef = useRef(1300)
  const showStartedAtRef = useRef(0)
  const pausedRef = useRef(false)
  const feedbackRef = useRef<'correct' | null>(null)
  const confirmResetRef = useRef(false)
  const overShieldUntilRef = useRef(0)
  const inputModalityRef = useRef<'pointer' | 'keyboard'>('pointer')
  const resetOpenedByKbRef = useRef(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const resetCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const resetAcceptBtnRef = useRef<HTMLButtonElement | null>(null)

  const blurActiveRootButton = useCallback(() => {
    const active = document.activeElement
    if (
      active instanceof HTMLElement &&
      rootRef.current?.contains(active) &&
      active.closest('button') !== null
    ) {
      active.blur()
    }
  }, [])

  const commit = useCallback((s: NumberMemoryState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const setInputBoth = useCallback((v: string) => {
    inputRef.current = v
    setInput(v)
  }, [])

  const setFeedbackBoth = useCallback((f: 'correct' | null) => {
    feedbackRef.current = f
    setFeedback(f)
  }, [])

  const clearShowTimer = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current)
      showTimerRef.current = null
    }
    if (reducedIntervalRef.current !== null) {
      window.clearInterval(reducedIntervalRef.current)
      reducedIntervalRef.current = null
    }
  }, [])

  const clearTimers = useCallback(() => {
    clearShowTimer()
    timersRef.current.forEach((t) => window.clearTimeout(t))
    timersRef.current = []
  }, [clearShowTimer])

  const after = useCallback((ms: number, fn: () => void) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
  }, [])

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

  // Track viewport width (>= 640px) for desktop keyboard-first layout without SSR mismatch.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia('(min-width: 640px)')
    const sync = () => setIsDesktop(mql.matches)
    sync()
    mql.addEventListener('change', sync)
    return () => mql.removeEventListener('change', sync)
  }, [])

  // Move focus into reset confirmation dialog when opened via keyboard.
  useEffect(() => {
    if (!confirmReset) return
    if (resetOpenedByKbRef.current) {
      resetCancelBtnRef.current?.focus({ preventScroll: true })
    }
  }, [confirmReset])

  const scheduleShowFinish = useCallback(
    (remainingMs: number) => {
      clearShowTimer()
      showRemainingMsRef.current = remainingMs
      showStartedAtRef.current = Date.now()
      showTimerRef.current = window.setTimeout(() => {
        clearShowTimer()
        const cur = stateRef.current
        if (!cur || cur.over || cur.phase !== 'show') return
        setReducedProgress(0)
        commit({ ...cur, phase: 'input' })
        boardRef.current?.focus({ preventScroll: true })
      }, remainingMs)

      if (reduced) {
        const total = Math.max(1, showTotalMsRef.current)
        setReducedProgress(Math.max(0, Math.min(1, remainingMs / total)))
        reducedIntervalRef.current = window.setInterval(() => {
          const elapsed = Date.now() - showStartedAtRef.current
          const left = Math.max(0, showRemainingMsRef.current - elapsed)
          setReducedProgress(Math.max(0, Math.min(1, left / total)))
        }, 250)
      }
    },
    [clearShowTimer, commit, reduced],
  )

  const pauseShowCountdown = useCallback(() => {
    const cur = stateRef.current
    if (!cur || cur.phase !== 'show' || cur.over || feedbackRef.current === 'correct') return
    if (pausedRef.current) return
    const elapsed = Date.now() - showStartedAtRef.current
    const remaining = Math.max(150, showRemainingMsRef.current - elapsed)
    showRemainingMsRef.current = remaining
    clearShowTimer()
    pausedRef.current = true
    setPaused(true)
  }, [clearShowTimer])

  const resumeShowCountdown = useCallback(() => {
    const cur = stateRef.current
    if (!pausedRef.current) return
    if (confirmResetRef.current) return
    pausedRef.current = false
    setPaused(false)
    if (!cur || cur.phase !== 'show' || cur.over || feedbackRef.current === 'correct') return
    scheduleShowFinish(Math.max(150, showRemainingMsRef.current))
  }, [scheduleShowFinish])

  // Pause active memorize countdown on tab switch or window blur; resume smoothly on return.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) pauseShowCountdown()
      else resumeShowCountdown()
    }
    const onBlur = () => pauseShowCountdown()
    const onFocus = () => {
      if (!document.hidden) resumeShowCountdown()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
    }
  }, [pauseShowCountdown, resumeShowCountdown])

  // show → (timer) → input: flash the number, run the countdown bar, then ask.
  const reveal = useCallback(
    (s: NumberMemoryState) => {
      pausedRef.current = false
      setPaused(false)
      confirmResetRef.current = false
      setConfirmReset(false)
      commit(s) // phase 'show', number ready
      setInputBoth('')
      setFeedbackBoth(null)
      const ms = showDurationMs(s.level)
      setShowMs(ms)
      showTotalMsRef.current = ms
      showRemainingMsRef.current = ms
      setReducedProgress(1)
      setRevealKey((k) => k + 1)
      play('flip')
      scheduleShowFinish(ms)
    },
    [commit, play, scheduleShowFinish, setFeedbackBoth, setInputBoth],
  )

  const start = useCallback(() => {
    blurActiveRootButton()
    clearTimers()
    pausedRef.current = false
    setPaused(false)
    confirmResetRef.current = false
    setConfirmReset(false)
    overShieldUntilRef.current = 0
    setOverlayShielded(false)
    setNewBest(false)
    setShowNonBestSubmit(false)
    setHasOverlaySubmit(false)
    setLastGuess('')
    bestBeforeRef.current = bestRef.current
    reveal(newGame(Math.random))
  }, [blurActiveRootButton, clearTimers, reveal])

  // UX #8: Guard in-run New Game click when level >= 2 && !over.
  const requestNewGame = useCallback(() => {
    blurActiveRootButton()
    const cur = stateRef.current
    if (!cur || cur.phase === 'idle' || cur.over) {
      start()
      return
    }
    if (cur.level >= 2) {
      resetOpenedByKbRef.current = inputModalityRef.current === 'keyboard'
      pauseShowCountdown()
      confirmResetRef.current = true
      setConfirmReset(true)
      return
    }
    start()
  }, [blurActiveRootButton, pauseShowCountdown, start])

  const cancelResetConfirm = useCallback(() => {
    confirmResetRef.current = false
    setConfirmReset(false)
    resumeShowCountdown()
    if (inputModalityRef.current === 'pointer') {
      blurActiveRootButton()
    }
    boardRef.current?.focus({ preventScroll: true })
  }, [blurActiveRootButton, resumeShowCountdown])

  const confirmResetNow = useCallback(() => {
    confirmResetRef.current = false
    setConfirmReset(false)
    start()
  }, [start])

  // Mount: prepare idle state + load best.
  useEffect(() => {
    const fresh: NumberMemoryState = { phase: 'idle', level: 1, number: '', reached: 0, over: false }
    commit(fresh)
    const stored = Number(localStorage.getItem(storageKey))
    const value = Number.isFinite(stored) && stored > 0 ? stored : 0
    bestRef.current = value
    bestBeforeRef.current = value
    setBest(value)
    return () => clearTimers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const doSubmit = useCallback(() => {
    const cur = stateRef.current
    if (!cur || cur.phase !== 'input' || cur.over) return
    if (confirmResetRef.current) return
    const guess = inputRef.current
    if (guess.length === 0) return
    setLastGuess(guess)
    const next = submit(cur, guess)

    if (next.over) {
      clearTimers()
      pausedRef.current = false
      setPaused(false)
      overShieldUntilRef.current = Date.now() + OVERLAY_SHIELD_MS
      setOverlayShielded(true)
      after(OVERLAY_SHIELD_MS, () => setOverlayShielded(false))
      commit(next)
      setShakeKey((k) => k + 1)
      recordFinish(storageKey.replace(/^best:/, ''))
      const isBest = next.reached > bestBeforeRef.current && next.reached > 0
      if (isBest) {
        bestRef.current = next.reached
        setBest(next.reached)
        localStorage.setItem(storageKey, String(next.reached))
        setNewBest(true)
        play('win')
      } else {
        play('error')
        after(140, () => play('lose'))
      }
      return
    }

    // Correct → advance a level. Live-update best, flash, then reveal the longer number.
    // `feedback='correct'` takes over the board until reveal() — otherwise the
    // engine's phase 'show' would re-render the just-answered number for 300ms.
    commit(next)
    feedbackRef.current = 'correct'
    setFeedback('correct')
    if (next.reached > bestRef.current) {
      bestRef.current = next.reached
      setBest(next.reached)
      localStorage.setItem(storageKey, String(next.reached))
    }
    play('merge')
    after(CORRECT_FLASH_MS, () => reveal(nextNumber(next, Math.random)))
  }, [after, clearTimers, commit, play, reveal, storageKey])

  const appendDigit = useCallback(
    (d: string) => {
      const cur = stateRef.current
      if (!cur || cur.phase !== 'input' || confirmResetRef.current) return
      if (inputRef.current.length >= cur.level) return
      setInputBoth(inputRef.current + d)
    },
    [setInputBoth],
  )

  const backspace = useCallback(() => {
    if (confirmResetRef.current) return
    setInputBoth(inputRef.current.slice(0, -1))
  }, [setInputBoth])

  const handlePlayAgainClick = useCallback(() => {
    if (Date.now() < overShieldUntilRef.current) return
    start()
  }, [start])

  // Physical keyboard: block Ctrl/Meta/Alt combos, e.repeat, Enter/Space hijacking on focused controls, and 400ms over shield.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.repeat) return
      const s = stateRef.current
      if (!s) return

      if (confirmResetRef.current) {
        if (e.key === 'Escape') {
          e.preventDefault()
          cancelResetConfirm()
        } else if (e.key === 'Tab') {
          const cancelBtn = resetCancelBtnRef.current
          const acceptBtn = resetAcceptBtnRef.current
          if (cancelBtn && acceptBtn) {
            if (e.shiftKey && document.activeElement === cancelBtn) {
              e.preventDefault()
              acceptBtn.focus({ preventScroll: true })
            } else if (!e.shiftKey && document.activeElement === acceptBtn) {
              e.preventDefault()
              cancelBtn.focus({ preventScroll: true })
            }
          }
        }
        return
      }

      if (s.phase === 'idle') {
        if ((e.key === 'Enter' || e.key === ' ') && !isInteractiveTarget(e.target)) {
          e.preventDefault()
          start()
        }
        return
      }

      if (s.over) {
        if (
          (e.key === 'Enter' || e.key === ' ' || e.key === 'r' || e.key === 'R') &&
          !isInteractiveTarget(e.target)
        ) {
          if (Date.now() < overShieldUntilRef.current) {
            e.preventDefault()
            return
          }
          e.preventDefault()
          start()
        }
        return
      }

      if (s.phase === 'show') {
        if (pausedRef.current && (e.key === 'Enter' || e.key === ' ') && !isInteractiveTarget(e.target)) {
          e.preventDefault()
          resumeShowCountdown()
        }
        return
      }

      if (s.phase !== 'input') return
      if (isTypingTarget(e.target)) return

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        appendDigit(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        backspace()
      } else if (e.key === 'Enter') {
        // Never hijack Enter when focus sits on a button, link, or other interactive control.
        if (isInteractiveTarget(e.target)) return
        e.preventDefault()
        doSubmit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [appendDigit, backspace, cancelResetConfirm, doSubmit, resumeShowCountdown, start])

  const phase = state?.phase ?? 'idle'
  const level = state?.level ?? 1
  const reached = state?.reached ?? 0
  const targetNumber = state?.number ?? ''
  const overOverlay = phase === 'over'
  const isCorrectFlash = phase === 'show' && feedback === 'correct'
  const isMemorize = phase === 'show' && feedback !== 'correct'
  const isReadyToSubmit = phase === 'input' && input.length === level

  const numberChunks = useMemo(() => chunkDigits(targetNumber), [targetNumber])
  const numberRows = useMemo(
    () => splitChunkRows(numberChunks, isDesktop ? 4 : 3),
    [numberChunks, isDesktop],
  )
  const inputChunks = useMemo(() => chunkDigits(input, level), [input, level])
  const slotGroups = useMemo(() => buildDigitSlotGroups(level, input.length), [level, input.length])
  const digitDiff = useMemo(
    () => (overOverlay ? computeDigitDiff(targetNumber, lastGuess) : null),
    [overOverlay, targetNumber, lastGuess],
  )
  const diffRows = useMemo(
    () => (digitDiff ? splitChunkRows(digitDiff.grouped, isDesktop ? 4 : 2) : []),
    [digitDiff, isDesktop],
  )
  const benchmark = useMemo(() => getCognitiveBenchmark(reached), [reached])

  // Detect whether GameOverlay rendered a leaderboard submit block on non-new-best finish.
  useEffect(() => {
    if (!overOverlay || newBest) {
      setShowNonBestSubmit(false)
      setHasOverlaySubmit(false)
      return
    }
    setShowNonBestSubmit(false)
    const probe = () => {
      const root = rootRef.current
      if (!root) return
      const found = root.querySelector('[data-testid="overlay-submit-form"], [data-testid="overlay-submit"]')
      setHasOverlaySubmit(found !== null)
    }
    probe()
    const t = window.setTimeout(probe, 650)
    return () => window.clearTimeout(t)
  }, [overOverlay, newBest])

  const hint =
    phase === 'idle'
      ? isDesktop
        ? 'Press Start or Enter to begin'
        : 'Tap Start to begin'
      : isMemorize
        ? paused
          ? 'Countdown paused while away'
          : 'Group digits in sets of 3–4 to hold longer runs'
        : isCorrectFlash
          ? 'Get ready for the next sequence'
          : phase === 'input'
            ? formatRecallHint(input.length, level, isDesktop)
            : isDesktop
              ? 'Play Again or press Enter for a fresh run'
              : 'Tap Play Again for a fresh run'

  const stageStatusLabel =
    phase === 'idle'
      ? 'Ready'
      : isCorrectFlash
        ? 'Correct'
        : isMemorize
          ? paused
            ? 'Paused'
            : 'Memorize'
          : phase === 'input'
            ? 'Recall'
            : ''

  const stageBadgeRight =
    phase === 'idle'
      ? '1 digit'
      : isCorrectFlash
        ? '+1'
        : isMemorize
          ? `${level} ${level === 1 ? 'digit' : 'digits'} · ${(showMs / 1000).toFixed(1)}s`
          : phase === 'input'
            ? `${input.length}/${level}`
            : ''

  const diffChipCompact = targetNumber.length >= 10

  return (
    <div
      ref={rootRef}
      data-nm-root
      data-phase={phase}
      data-overlay-guard={overlayShielded ? 'true' : 'false'}
      data-lb-submit-open={newBest || showNonBestSubmit ? 'true' : 'false'}
      className="w-full"
    >
      <style>{NM_STYLE}</style>
      <GameShell
        compactHeader
        maxWidthClassName="max-w-[600px]"
        stats={[
          { label: 'Level', value: level, testId: 'level' },
          { label: 'Best', value: best },
        ]}
        headerActions={
          <button
            type="button"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            data-testid="nm-mute-btn"
            className="nm-btn btn-press inline-flex h-11 w-11 items-center justify-center rounded-[10px]"
          >
            <SoundSvg muted={muted} />
          </button>
        }
        onNewGame={requestNewGame}
        newGameLabel="New"
        newGameVariant="ghost"
        newGameDisabled={phase === 'idle' || phase === 'over'}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div
          ref={boardRef}
          tabIndex={-1}
          data-testid="numbermemory-board"
          data-paused={paused ? 'true' : 'false'}
          data-shake={shakeKey}
          aria-label="Number Memory board"
          className={`nm-desk-frame relative flex h-[468px] min-h-[468px] w-full flex-col overflow-hidden rounded-2xl p-2.5 outline-none sm:p-3.5 ${
            overOverlay && !reduced ? 'nm-shake' : ''
          }`}
        >
          {/* Inner Archival Paper Card — fixed height fills the 468px desk frame cleanly; hidden during game-over to prevent backdrop bleed */}
          <div
            aria-hidden={overOverlay}
            className="nm-card-surface relative flex h-full w-full flex-col justify-between overflow-hidden rounded-xl px-3.5 py-2.5 sm:px-6 sm:py-4"
          >
            {!overOverlay && (
              <>
                {/* Consistent Top Index Strip across active phases */}
                <div
                  className="flex h-7 shrink-0 items-center justify-between border-b pb-1.5 sm:h-8 sm:pb-2"
                  style={{ borderColor: NM_COLORS.deskBg }}
                >
                  <span
                    className="text-[11px] font-extrabold uppercase tracking-[0.08em]"
                    style={{ color: NM_COLORS.inkSoft }}
                  >
                    {stageStatusLabel}
                  </span>
                  {isCorrectFlash ? (
                    <span
                      data-testid="nm-plus-one"
                      className="nm-digits inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                      style={{
                        backgroundColor: NM_COLORS.toastBg,
                        color: NM_COLORS.toastInk,
                      }}
                    >
                      +1 Level
                    </span>
                  ) : (
                    <span
                      data-testid="nm-stage-badge"
                      className="nm-digits inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: NM_COLORS.panelBg,
                        borderColor: NM_COLORS.panelBorder,
                        color: NM_COLORS.inkDeep,
                      }}
                    >
                      {stageBadgeRight}
                    </span>
                  )}
                </div>

                {/* Central Stage Body — zero height shift between Idle / Memorize / Correct / Input */}
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-1.5 sm:py-2">
                  {phase === 'idle' && (
                    <div className="flex w-full max-w-[360px] flex-col items-center gap-3.5 text-center sm:gap-4">
                      <DeskCardEmblemSvg />
                      <div className="flex flex-col items-center gap-1.5">
                        <p
                          className="text-xl font-extrabold tracking-tight sm:text-2xl"
                          style={{ color: NM_COLORS.inkDeep }}
                        >
                          How many digits can you hold?
                        </p>
                        <p className="text-sm font-medium leading-snug" style={{ color: NM_COLORS.inkSoft }}>
                          Numbers group in 3–4 digits for easier recall.
                        </p>
                      </div>

                      {/* Visual chunking preview badge */}
                      <div
                        aria-hidden="true"
                        className="nm-digits flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-extrabold tracking-wide"
                        style={{
                          backgroundColor: NM_COLORS.panelBg,
                          borderColor: NM_COLORS.panelBorder,
                          color: NM_COLORS.accentNumberInk,
                        }}
                      >
                        <span>453</span>
                        <span style={{ color: NM_COLORS.inkSoft }}>·</span>
                        <span>200</span>
                        <span style={{ color: NM_COLORS.inkSoft }}>·</span>
                        <span>545</span>
                      </div>

                      <button
                        type="button"
                        onClick={start}
                        data-testid="nm-start-btn"
                        className="nm-primary-btn btn-press inline-flex min-h-12 w-full max-w-[220px] items-center justify-center rounded-xl px-6 text-base font-extrabold tracking-wide"
                      >
                        Start
                      </button>

                      <p className="text-xs font-semibold" style={{ color: NM_COLORS.inkMuted }}>
                        {best > 0
                          ? `Human average is ${HUMAN_AVG_DIGITS} digits · Your best: ${best}`
                          : `Human average is ${HUMAN_AVG_DIGITS} digits`}
                      </p>
                    </div>
                  )}

                  {isCorrectFlash && (
                    <div
                      data-testid="numbermemory-correct"
                      className="flex w-full max-w-[360px] flex-col items-center gap-4 rounded-2xl border px-5 py-7 text-center"
                      style={{
                        backgroundColor: NM_COLORS.panelBg,
                        borderColor: NM_COLORS.panelBorder,
                      }}
                      aria-live="polite"
                    >
                      <div
                        className="flex h-16 w-16 items-center justify-center rounded-2xl border-2"
                        style={{
                          backgroundColor: NM_COLORS.correctBg,
                          borderColor: NM_COLORS.correctBorder,
                          color: NM_COLORS.correctInk,
                        }}
                      >
                        <CheckSvg size={34} />
                      </div>
                      <p className="text-lg font-extrabold tracking-tight" style={{ color: NM_COLORS.correctInk }}>
                        {formatClearedHeadline(reached, level)}
                      </p>
                    </div>
                  )}

                  {isMemorize && (
                    <div className="flex w-full max-w-[440px] flex-col items-center gap-4 sm:gap-5">
                      <span
                        className="text-xs font-extrabold uppercase tracking-[0.12em]"
                        style={{ color: NM_COLORS.inkSoft }}
                      >
                        Remember this
                      </span>

                      <div
                        key={`num-${revealKey}`}
                        data-testid="numbermemory-number"
                        aria-label={formatChunkedNumber(targetNumber)}
                        className={`nm-digits flex min-h-[124px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-5 text-center font-extrabold tracking-[0.04em] sm:min-h-[144px] ${numberDisplayFontClass(targetNumber.length)}`}
                        style={{
                          backgroundColor: NM_COLORS.panelBg,
                          borderColor: NM_COLORS.panelBorder,
                          color: NM_COLORS.accentNumberInk,
                        }}
                      >
                        {numberRows.map((row, rowIdx) => (
                          <div key={rowIdx} className="flex flex-nowrap items-center justify-center gap-x-3 sm:gap-x-4">
                            {row.map((chunk, chunkIdx) => (
                              <span key={`${rowIdx}-${chunkIdx}`} className="whitespace-nowrap">
                                {chunk}
                              </span>
                            ))}
                          </div>
                        ))}
                      </div>

                      {/* High-contrast countdown bar (>=3.48:1 empty track vs card, >=3.71:1 fill vs empty) */}
                      <div className="flex w-full max-w-[340px] flex-col items-center gap-2">
                        <div
                          data-testid="nm-countdown-track"
                          className="h-3.5 w-full overflow-hidden rounded-full border-2"
                          style={{
                            backgroundColor: NM_COLORS.trackEmptyBg,
                            borderColor: NM_COLORS.trackBorder,
                          }}
                        >
                          {reduced ? (
                            <div
                              key={`bar-reduced-${revealKey}`}
                              data-testid="nm-countdown-fill"
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.round(reducedProgress * 100)}%`,
                                backgroundColor: NM_COLORS.trackFillBg,
                              }}
                              aria-hidden="true"
                            />
                          ) : (
                            <div
                              key={`bar-${revealKey}`}
                              data-testid="nm-countdown-fill"
                              className="nm-bar nm-bar-run h-full w-full rounded-full"
                              style={{
                                backgroundColor: NM_COLORS.trackFillBg,
                                animationDuration: `${showMs}ms`,
                                animationPlayState: paused ? 'paused' : 'running',
                              }}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-xs font-semibold" style={{ color: NM_COLORS.inkMuted }}>
                          {level >= 5 ? 'Read in 3–4 digit groups' : 'Hold the sequence in mind'}
                        </p>
                      </div>
                    </div>
                  )}

                  {phase === 'input' && (
                    <div className="flex w-full flex-col items-center gap-2 sm:gap-3.5">
                      <div className="flex w-full max-w-[440px] flex-col items-center gap-1.5">
                        <span
                          className="text-[11px] font-extrabold uppercase tracking-[0.1em]"
                          style={{ color: NM_COLORS.inkSoft }}
                        >
                          What was the number?
                        </span>

                        {/* Real-time chunked digit progress slots (empty border >=5.28:1 Deutan) */}
                        <div
                          data-testid="nm-digit-slots"
                          aria-hidden="true"
                          className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1"
                        >
                          {slotGroups.map((group, gIdx) => (
                            <div key={gIdx} className="flex items-center gap-1">
                              {group.map((slot, sIdx) => (
                                <span
                                  key={sIdx}
                                  data-slot-state={slot}
                                  className="inline-block rounded-full border-[1.5px]"
                                  style={{
                                    height: slot === 'filled' ? '8px' : '7px',
                                    width: level > 14 ? '9px' : level > 9 ? '12px' : '16px',
                                    backgroundColor:
                                      slot === 'filled' ? NM_COLORS.slotFilledBg : NM_COLORS.panelBg,
                                    borderColor:
                                      slot === 'filled' ? NM_COLORS.primaryBtnShadow : NM_COLORS.slotEmptyBorder,
                                    boxShadow:
                                      slot === 'active'
                                        ? `0 0 0 1.5px ${NM_COLORS.cardBg}, 0 0 0 3px ${NM_COLORS.inputFocusRing}`
                                        : undefined,
                                  }}
                                />
                              ))}
                            </div>
                          ))}
                        </div>

                        {/* Chunked Answer Input Well (>=16px horizontal padding even at 20+ digits) */}
                        <div
                          data-testid="numbermemory-input"
                          role="textbox"
                          aria-live="polite"
                          aria-label={`Your answer: ${input || 'empty'} (${input.length} of ${level} digits)`}
                          className={`nm-digits flex min-h-[54px] w-full items-center justify-center rounded-xl border-2 px-4 py-1.5 font-extrabold tracking-[0.04em] sm:min-h-[68px] sm:px-5 sm:py-2 ${inputDisplayFontClass(
                            Math.max(level, input.length),
                          )}`}
                          style={{
                            backgroundColor: NM_COLORS.inputBg,
                            borderColor: isDesktop ? NM_COLORS.inputFocusRing : NM_COLORS.inputBorder,
                            color: NM_COLORS.inkDeep,
                          }}
                        >
                          {input === '' ? (
                            <span className="flex items-center gap-1.5 text-base font-bold sm:text-lg" style={{ color: NM_COLORS.inkSoft }}>
                              <span>{isDesktop ? 'Type digits…' : 'Tap digits below'}</span>
                              {isDesktop && !reduced && (
                                <span
                                  aria-hidden="true"
                                  className="nm-caret inline-block h-5 w-0.5 rounded-full"
                                  style={{ backgroundColor: NM_COLORS.inputFocusRing }}
                                />
                              )}
                            </span>
                          ) : (
                            <span className="flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 sm:gap-x-3">
                              {inputChunks.map((chunk, idx) => (
                                <span key={idx} className="whitespace-nowrap">
                                  {chunk}
                                </span>
                              ))}
                              {isDesktop && !reduced && input.length < level && (
                                <span
                                  aria-hidden="true"
                                  className="nm-caret inline-block h-[1em] w-0.5 rounded-full"
                                  style={{ backgroundColor: NM_COLORS.inputFocusRing }}
                                />
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Mobile (< 640px): Compact tactile 3x4 keypad with >=44px keys */}
                      {!isDesktop && (
                        <div
                          className="grid w-full max-w-[300px] grid-cols-3 gap-1.5"
                          onMouseDown={preventPointerFocus}
                          onClick={blurAfterPointerClick}
                        >
                          {DIGIT_KEYS.map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => appendDigit(d)}
                              aria-label={`Digit ${d}`}
                              className="nm-btn nm-digits btn-press inline-flex h-11 min-h-11 items-center justify-center rounded-xl text-xl font-extrabold"
                            >
                              {d}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={backspace}
                            disabled={input.length === 0}
                            aria-label="Delete last digit"
                            className="nm-btn btn-press inline-flex h-11 min-h-11 items-center justify-center rounded-xl"
                          >
                            <BackspaceSvg size={20} />
                          </button>
                          <button
                            type="button"
                            onClick={() => appendDigit('0')}
                            aria-label="Digit 0"
                            className="nm-btn nm-digits btn-press inline-flex h-11 min-h-11 items-center justify-center rounded-xl text-xl font-extrabold"
                          >
                            0
                          </button>
                          <button
                            type="button"
                            onClick={doSubmit}
                            disabled={input.length === 0}
                            aria-label="Submit answer"
                            data-ready={isReadyToSubmit ? 'true' : 'false'}
                            className={`btn-press inline-flex h-11 min-h-11 items-center justify-center rounded-xl font-extrabold ${
                              isReadyToSubmit ? 'nm-primary-btn' : 'nm-submit-subtle'
                            }`}
                          >
                            <CheckSvg size={22} />
                          </button>
                        </div>
                      )}

                      {/* Desktop (>= 640px): Keyboard-first Submit controls + collapsible compact keypad */}
                      {isDesktop && (
                        <div
                          className="flex w-full max-w-[440px] flex-col items-center gap-2.5"
                          onMouseDown={preventPointerFocus}
                          onClick={blurAfterPointerClick}
                        >
                          <div className="flex w-full items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={backspace}
                              disabled={input.length === 0}
                              aria-label="Delete last digit"
                              className="nm-btn btn-press inline-flex h-11 min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-bold"
                            >
                              <BackspaceSvg size={18} />
                              <span>Delete</span>
                            </button>
                            <button
                              type="button"
                              onClick={doSubmit}
                              disabled={input.length === 0}
                              aria-label="Submit answer"
                              data-ready={isReadyToSubmit ? 'true' : 'false'}
                              className={`btn-press inline-flex h-11 min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-5 text-sm font-extrabold ${
                                isReadyToSubmit ? 'nm-primary-btn' : 'nm-submit-subtle'
                              }`}
                            >
                              <CheckSvg size={18} />
                              <span>{isReadyToSubmit ? 'Submit (Enter)' : 'Submit'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDesktopPadOpen((o) => !o)}
                              aria-expanded={desktopPadOpen}
                              data-testid="nm-keypad-toggle"
                              className="nm-btn btn-press inline-flex h-11 min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                            >
                              <KeypadSvg />
                              <span>{desktopPadOpen ? 'Hide' : 'Pad'}</span>
                            </button>
                          </div>

                          {desktopPadOpen && (
                            <div className="grid w-full grid-cols-5 gap-1.5">
                              {DESKTOP_PAD_KEYS.map((d) => (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => appendDigit(d)}
                                  aria-label={`Digit ${d}`}
                                  className="nm-btn nm-digits btn-press inline-flex h-11 min-h-11 items-center justify-center rounded-xl text-base font-extrabold"
                                >
                                  {d}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Paused Veil during Memorize tab switch / window blur */}
                {isMemorize && paused && !confirmReset && (
                  <div
                    data-testid="nm-paused-veil"
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-xl px-5 text-center"
                    style={{ backgroundColor: NM_COLORS.pauseVeilBg }}
                  >
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-xl border-2"
                      style={{
                        backgroundColor: NM_COLORS.cardBg,
                        borderColor: NM_COLORS.cardBorder,
                        color: NM_COLORS.inkDeep,
                      }}
                    >
                      <PauseSvg />
                    </div>
                    <p className="text-lg font-extrabold" style={{ color: NM_COLORS.inkDeep }}>
                      Timer Paused
                    </p>
                    <p className="text-xs font-semibold" style={{ color: NM_COLORS.inkSoft }}>
                      Countdown paused while you switched away.
                    </p>
                    <button
                      type="button"
                      data-testid="nm-resume-btn"
                      onClick={resumeShowCountdown}
                      className="nm-primary-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-6 text-sm font-extrabold"
                    >
                      Resume
                    </button>
                  </div>
                )}

                {/* UX #8 In-Run Reset Confirmation Dialog */}
                {confirmReset && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Restart game confirmation"
                    data-testid="nm-reset-confirm"
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 rounded-xl px-5 text-center"
                    style={{ backgroundColor: NM_COLORS.pauseVeilBg }}
                  >
                    <p className="text-lg font-extrabold" style={{ color: NM_COLORS.inkDeep }}>
                      Restart from Level 1?
                    </p>
                    <p className="max-w-[260px] text-xs font-semibold" style={{ color: NM_COLORS.inkSoft }}>
                      You are on Level {level}. Starting a new run ends your current streak.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        ref={resetCancelBtnRef}
                        type="button"
                        data-testid="nm-reset-cancel"
                        onClick={cancelResetConfirm}
                        className="nm-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-bold"
                      >
                        Keep Going
                      </button>
                      <button
                        ref={resetAcceptBtnRef}
                        type="button"
                        data-testid="nm-reset-accept"
                        onClick={confirmResetNow}
                        className="btn-press inline-flex min-h-11 items-center justify-center rounded-xl border-2 px-4 text-sm font-extrabold"
                        style={{
                          backgroundColor: NM_COLORS.dangerBg,
                          borderColor: NM_COLORS.wrongBorder,
                          color: NM_COLORS.dangerInk,
                        }}
                      >
                        Restart
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Game Over Overlay — New Best */}
          <GameOverlay
            show={overOverlay && newBest}
            variant="win"
            tone="cozy"
            compact
            quietNext
            keepSeat
            title={formatGameOverHeadline(reached, true)}
            testId="you-win"
          >
            <p className="text-xs font-bold" style={{ color: NM_COLORS.inkSoft }}>
              {formatGameOverSubtitle(reached, level)}
            </p>
            <span
              data-testid="nm-benchmark"
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
              style={{
                backgroundColor: NM_COLORS.badgeBg,
                borderColor: NM_COLORS.badgeBorder,
                color: NM_COLORS.badgeInk,
              }}
            >
              {benchmark.shortSummary}
            </span>
            {digitDiff && (
              <DigitDiffBlock
                digitDiff={digitDiff}
                diffRows={diffRows}
                diffChipCompact={diffChipCompact}
              />
            )}
            <button
              type="button"
              onClick={handlePlayAgainClick}
              data-testid="nm-play-again-btn"
              className="nm-primary-btn btn-press mt-1 mb-1.5 inline-flex min-h-11 w-full max-w-[220px] items-center justify-center rounded-xl px-5 text-sm font-extrabold"
            >
              Play Again
            </button>
          </GameOverlay>

          {/* Game Over Overlay — Standard Finish */}
          <GameOverlay
            show={overOverlay && !newBest}
            variant="lose"
            tone="cozy"
            compact
            quietNext
            keepSeat
            title={formatGameOverHeadline(reached, false)}
            testId="game-over"
          >
            <p className="text-xs font-bold" style={{ color: NM_COLORS.inkSoft }}>
              {formatGameOverSubtitle(reached, level)}
            </p>
            <span
              data-testid="nm-benchmark"
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
              style={{
                backgroundColor: NM_COLORS.badgeBg,
                borderColor: NM_COLORS.badgeBorder,
                color: NM_COLORS.badgeInk,
              }}
            >
              {benchmark.shortSummary}
            </span>
            {digitDiff && (
              <DigitDiffBlock
                digitDiff={digitDiff}
                diffRows={diffRows}
                diffChipCompact={diffChipCompact}
              />
            )}
            <button
              type="button"
              onClick={handlePlayAgainClick}
              data-testid="nm-play-again-btn"
              className="nm-primary-btn btn-press mt-1 mb-1.5 inline-flex min-h-11 w-full max-w-[220px] items-center justify-center rounded-xl px-5 text-sm font-extrabold"
            >
              Play Again
            </button>
            {hasOverlaySubmit && (
              <button
                type="button"
                data-testid="nm-lb-toggle"
                aria-expanded={showNonBestSubmit}
                onClick={() => setShowNonBestSubmit((open) => !open)}
                className="nm-btn btn-press inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-bold"
              >
                {showNonBestSubmit ? 'Hide leaderboard form' : `Post best (${best}) to leaderboard`}
              </button>
            )}
          </GameOverlay>
        </div>
      </GameShell>
    </div>
  )
}
