'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  CODE_LENGTH,
  NUM_COLORS,
  isValidGuess,
  type GameState,
  type Peg,
} from '@/lib/games/mastermind/engine'
import {
  CONFIRM_TIMEOUT_MS,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  LOW_LEFT_THRESHOLD,
  MASTERMIND_COLORS,
  NEXT_DIFFICULTY,
  OVERLAY_SHIELD_MS,
  PEG_PALETTE,
  POINTER_COMPAT_CLICK_MS,
  PREV_DIFFICULTY,
  bestTriesFromStats,
  createMastermindGame,
  draftToCode,
  easierDifficultyCta,
  emptyDraft,
  evaluateWinRating,
  guessesRemainingForDifficulty,
  nextDifficultyCta,
  nextEmptySlot,
  statusHintCopy,
  submitMastermindGuess,
  type DraftSlots,
  type MastermindDifficulty,
  type PegShape,
} from '@/lib/games/mastermind/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { loadStats, recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

type DraftUndoEntry = { index: number; prev: Peg | null }
type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'difficulty'; difficulty: MastermindDifficulty }
  | null

/** Component-scoped Garden Paper Board styling — zero globals.css edits, zero hardcoded hex. */
const MASTERMIND_STYLE = `
@keyframes mm-pop {
  0% { transform: scale(0.72); opacity: 0.4; }
  65% { transform: scale(1.06); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes mm-reveal {
  0% { transform: scale(0.5); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
.mm-pop { animation: mm-pop 180ms ease-out both; }
.mm-reveal { animation: mm-reveal 220ms ease-out both; }
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-mastermind-root]) {
    padding-top: 0.375rem;
  }
  main[data-world="garden"]:has([data-mastermind-root]) > h1.garden-page-title {
    margin-bottom: 0.25rem;
    font-size: 1.5rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-mastermind-root]) [data-testid="objective"] {
    margin-bottom: 0.375rem;
    padding-block: 0.25rem;
    font-size: 0.8125rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-mastermind-root]) {
    padding: 0.5rem 0.75rem 0.625rem;
  }
}
[data-mastermind-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  gap: 0.25rem;
  align-items: center;
}
[data-mastermind-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
}
[data-mastermind-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
}
[data-mastermind-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-mastermind-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-mastermind-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-mastermind-root] [data-testid="game-shell-header"] button {
  border-color: ${MASTERMIND_COLORS.pillBorder};
  background-color: ${MASTERMIND_COLORS.pillBg};
  color: ${MASTERMIND_COLORS.inkDeep};
}
[data-mastermind-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  padding-inline: 7px;
  font-size: 0.75rem;
}
[data-mastermind-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${MASTERMIND_COLORS.inkSoft};
}
[data-mastermind-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 48px; }
[data-mastermind-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 50px; }
[data-mastermind-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 48px; }
[data-mastermind-root][data-low-left="true"] [data-testid="game-shell-stats"] > div:nth-child(1) {
  background-color: ${MASTERMIND_COLORS.leftLowBg};
  border-color: ${MASTERMIND_COLORS.leftLowBorder};
  color: ${MASTERMIND_COLORS.leftLowInk};
}
[data-mastermind-root][data-low-left="true"] [data-testid="game-shell-stats"] > div:nth-child(1) > span {
  color: ${MASTERMIND_COLORS.leftLowInk};
}
[data-mastermind-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 48px;
  padding-inline: 9px;
  font-size: 0.75rem;
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-mastermind-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.625rem;
    gap: 0.5rem;
  }
  [data-mastermind-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-mastermind-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-mastermind-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 11px;
    font-size: 0.875rem;
  }
  [data-mastermind-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.75rem;
  }
  [data-mastermind-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 66px; }
  [data-mastermind-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 68px; }
  [data-mastermind-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 66px; }
  [data-mastermind-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 64px;
    padding-inline: 12px;
    font-size: 0.875rem;
  }
}
[data-mastermind-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${MASTERMIND_COLORS.btnDisabledBg};
  border-color: ${MASTERMIND_COLORS.btnDisabledBorder};
  border-style: dashed;
  color: ${MASTERMIND_COLORS.btnDisabledInk};
  font-weight: 600;
  box-shadow: none;
  cursor: not-allowed;
}
[data-mastermind-root] .mm-peg:focus-visible,
[data-mastermind-root] .mm-slot:focus-visible,
[data-mastermind-root] .mm-btn:focus-visible {
  outline: 3px solid ${MASTERMIND_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 3;
}
[data-mastermind-root] .mm-primary-btn {
  background-color: ${MASTERMIND_COLORS.primaryBtnBg};
  color: ${MASTERMIND_COLORS.primaryBtnInk};
  border: 2px solid ${MASTERMIND_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${MASTERMIND_COLORS.primaryBtnShadow};
}
[data-mastermind-root] .mm-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-mastermind-root] .mm-secondary-btn {
  border: 2px solid ${MASTERMIND_COLORS.btnBorder};
  background-color: ${MASTERMIND_COLORS.btnBg};
  color: ${MASTERMIND_COLORS.btnInk};
}
[data-mastermind-root] .mm-tool-btn:disabled,
[data-mastermind-root] .mm-primary-btn:disabled {
  opacity: 1;
  background-color: ${MASTERMIND_COLORS.btnDisabledBg};
  border: 2px dashed ${MASTERMIND_COLORS.btnDisabledBorder};
  color: ${MASTERMIND_COLORS.btnDisabledInk};
  box-shadow: none;
  cursor: not-allowed;
}
[data-mastermind-root] [data-overlay-shield="true"],
[data-mastermind-root] [data-overlay-shield="true"] * {
  pointer-events: none !important;
}
[data-mastermind-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${MASTERMIND_COLORS.overlayBackdrop};
  border-radius: 1rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-mastermind-root] [data-overlay-panel] {
  width: 100%;
  max-width: 24rem;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: auto;
  gap: 0.375rem;
  padding: 0.625rem 0.875rem;
}
[data-mastermind-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-mastermind-root] [data-testid="overlay-goal-hint"] {
  color: ${MASTERMIND_COLORS.overlayGoalInk};
}
[data-mastermind-root] [data-testid="overlay-next-game"],
[data-mastermind-root] [data-testid="overlay-leaderboard"] {
  color: ${MASTERMIND_COLORS.inkSoft};
}
[data-mastermind-root] > div > p {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.25;
  color: ${MASTERMIND_COLORS.inkSoft};
}
[data-mastermind-root][data-low-left="true"] > div > p {
  color: ${MASTERMIND_COLORS.leftLowInk};
  font-weight: 700;
}
@media (min-width: 640px) {
  [data-mastermind-root] > div > p {
    margin-top: 0.5rem;
    font-size: 0.875rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-mastermind-root] .anim-board-in,
  [data-mastermind-root] .anim-pulse,
  [data-mastermind-root] .mm-pop,
  [data-mastermind-root] .mm-reveal {
    animation: none !important;
    transition: none !important;
  }
}
`

function readWins(key: string): number {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return 0
    const parsed = JSON.parse(raw) as { wins?: unknown }
    return Number.isFinite(parsed.wins) ? Number(parsed.wins) : 0
  } catch {
    return 0
  }
}

/** Geometric CVD-safe SVG glyph paired with every peg color & number (1–6). */
function PegGlyph({ shape, color, size = 14 }: { shape: PegShape; color: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {shape === 'circle' && <circle cx="8" cy="8" r="5.2" fill={color} />}
      {shape === 'triangle' && <path d="M8 2.2L14 13H2L8 2.2Z" fill={color} />}
      {shape === 'square' && <rect x="3" y="3" width="10" height="10" rx="1.6" fill={color} />}
      {shape === 'diamond' && <path d="M8 1.8L14.2 8L8 14.2L1.8 8L8 1.8Z" fill={color} />}
      {shape === 'star' && (
        <path
          d="M8 1.6L9.9 5.6L14.3 6.2L11.1 9.3L11.9 13.7L8 11.6L4.1 13.7L4.9 9.3L1.7 6.2L6.1 5.6L8 1.6Z"
          fill={color}
        />
      )}
      {shape === 'cross' && (
        <path d="M6 2H10V6H14V10H10V14H6V10H2V6H6V2Z" fill={color} />
      )}
    </svg>
  )
}

/** Dual-coded garden peg badge (color + geometric shape + digit 1–6) used in history, draft, and modal reveal. */
function PegBadge({
  color,
  size = 'row',
  animate = false,
  label,
  testId,
}: {
  color: Peg
  size?: 'row' | 'draft' | 'reveal'
  animate?: boolean
  label?: string
  testId?: string
}) {
  const spec = PEG_PALETTE[color]
  const dims =
    size === 'draft'
      ? 'h-9 w-9 text-[11px]'
      : size === 'reveal'
        ? 'h-9 w-9 text-[11px]'
        : 'h-[26px] w-[26px] text-[9.5px] sm:h-7 sm:w-7 sm:text-[10px]'
  const glyphSize = size === 'row' ? 10 : 13
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-testid={testId}
      data-peg-color={color}
      data-peg-shape={spec.shape}
      className={`inline-flex flex-col items-center justify-center rounded-full font-extrabold leading-none ${dims} ${animate ? 'mm-pop' : ''}`}
      style={{
        backgroundColor: spec.fill,
        color: spec.ink,
        border: `2px solid ${spec.border}`,
        boxShadow: `0 2px 0 ${spec.shadow}`,
      }}
    >
      <PegGlyph shape={spec.shape} color={spec.ink} size={glyphSize} />
      <span className="-mt-[1px] leading-none tabular-nums">{spec.number}</span>
    </span>
  )
}

/**
 * 1:1 shared feedback pin component used identically in BOTH the legend and the 2×2 board grids.
 * - exact: deep espresso filled disc with crisp inner checkmark (>= 12:1 contrast)
 * - misplaced: vivid terracotta thick hollow ring (>= 4:1 contrast)
 * - empty: compact recessed miss dot (visually distinct from hollow ring even at 12px on mobile)
 */
function FeedbackPin({
  kind,
  size = 12,
  animate = false,
}: {
  kind: 'exact' | 'misplaced' | 'empty'
  size?: number
  animate?: boolean
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      data-pin-kind={kind}
      className={`shrink-0 ${animate ? 'mm-reveal' : ''}`}
    >
      {kind === 'exact' && (
        <>
          <circle cx="8" cy="8" r="7" fill={MASTERMIND_COLORS.pinExactFill} />
          <path
            d="M4.6 8.2L7 10.6L11.6 5.6"
            stroke={MASTERMIND_COLORS.pinExactCheck}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === 'misplaced' && (
        <circle
          cx="8"
          cy="8"
          r="5.4"
          fill={MASTERMIND_COLORS.pinMisplacedFill}
          stroke={MASTERMIND_COLORS.pinMisplacedStroke}
          strokeWidth="3.4"
        />
      )}
      {kind === 'empty' && (
        <circle
          cx="8"
          cy="8"
          r="2.4"
          fill={MASTERMIND_COLORS.pinEmptyBorder}
        />
      )}
    </svg>
  )
}

/** 2×2 feedback pin cluster rendered inside every board row. */
function FeedbackPegs({
  black,
  white,
  reveal,
}: {
  black: number
  white: number
  reveal: boolean
}) {
  const empty = Math.max(0, CODE_LENGTH - black - white)
  const label = `${black} exact, ${white} wrong spot`
  return (
    <div
      className="grid grid-cols-2 grid-rows-2 gap-[3px] rounded-md p-[3px]"
      style={{
        backgroundColor: MASTERMIND_COLORS.rowEmptyBg,
        border: `1px solid ${MASTERMIND_COLORS.rowBorder}`,
      }}
      role="img"
      aria-label={label}
      data-testid="mastermind-feedback"
    >
      {Array.from({ length: black }, (_, i) => (
        <FeedbackPin key={`b${i}`} kind="exact" size={11} animate={reveal} />
      ))}
      {Array.from({ length: white }, (_, i) => (
        <FeedbackPin key={`w${i}`} kind="misplaced" size={11} animate={reveal} />
      ))}
      {Array.from({ length: empty }, (_, i) => (
        <FeedbackPin key={`e${i}`} kind="empty" size={11} />
      ))}
    </div>
  )
}

/** Flat inline SVG speaker icon replacing OS 3D emoji — inherits currentColor. */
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

function ClearIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M6 6L18 18M18 6L6 18"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function GameMastermind({ storageKey }: { storageKey: string }) {
  // SSR-safe: the secret is rng-generated on the client only.
  const [state, setState] = useState<GameState | null>(null)
  const [difficulty, setDifficulty] = useState<MastermindDifficulty>('classic')
  const [draft, setDraft] = useState<DraftSlots>(emptyDraft)
  const [activeSlot, setActiveSlot] = useState(0)
  const [wins, setWins] = useState(0)
  const [best, setBest] = useState<number | null>(null)
  const [isNewBest, setIsNewBest] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [overlayShielded, setOverlayShielded] = useState(false)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [scrollMask, setScrollMask] = useState<{ top: boolean; bottom: boolean }>({
    top: false,
    bottom: false,
  })

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const historyListRef = useRef<HTMLOListElement | null>(null)
  const stateRef = useRef<GameState | null>(null)
  const difficultyRef = useRef<MastermindDifficulty>('classic')
  const draftRef = useRef<DraftSlots>(emptyDraft())
  const activeSlotRef = useRef(0)
  const draftUndoRef = useRef<DraftUndoEntry[]>([])
  const bestRef = useRef<number | null>(null)
  const endedAtRef = useRef<number>(-Infinity)
  const lastPointerAtRef = useRef<number>(-Infinity)
  const confirmTimerRef = useRef<number | null>(null)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const overlayShieldedRef = useRef(false)
  const viewingBoardRef = useRef(false)

  draftRef.current = draft
  activeSlotRef.current = activeSlot
  pendingConfirmRef.current = pendingConfirm
  viewingBoardRef.current = viewingBoard

  const clearConfirmTimer = useCallback(() => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
  }, [])

  const clearOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    overlayShieldedRef.current = false
    setOverlayShielded(false)
  }, [])

  const syncHistoryScrollMask = useCallback(() => {
    const list = historyListRef.current
    if (!list) {
      setScrollMask((prev) => (prev.top || prev.bottom ? { top: false, bottom: false } : prev))
      return
    }
    const maxScroll = list.scrollHeight - list.clientHeight
    const nextTop = maxScroll > 4 && list.scrollTop > 4
    const nextBottom = maxScroll > 4 && list.scrollTop < maxScroll - 4
    setScrollMask((prev) =>
      prev.top === nextTop && prev.bottom === nextBottom ? prev : { top: nextTop, bottom: nextBottom },
    )
  }, [])

  const dismissConfirm = useCallback(() => {
    clearConfirmTimer()
    setPendingConfirm(null)
  }, [clearConfirmTimer])

  const openConfirm = useCallback(
    (next: Exclude<PendingConfirm, null>) => {
      clearConfirmTimer()
      setPendingConfirm(next)
      confirmTimerRef.current = window.setTimeout(() => {
        confirmTimerRef.current = null
        setPendingConfirm(null)
      }, CONFIRM_TIMEOUT_MS)
    },
    [clearConfirmTimer],
  )

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const startRound = useCallback(
    (diff: MastermindDifficulty) => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
        confirmTimerRef.current = null
      }
      clearOverlayShield()
      const fresh = emptyDraft()
      difficultyRef.current = diff
      draftRef.current = fresh
      activeSlotRef.current = 0
      draftUndoRef.current = []
      pendingConfirmRef.current = null
      viewingBoardRef.current = false
      endedAtRef.current = -Infinity
      setDifficulty(diff)
      setDraft(fresh)
      setActiveSlot(0)
      setPendingConfirm(null)
      setViewingBoard(false)
      setIsNewBest(false)
      setLiveMessage('')
      setScrollMask({ top: false, bottom: false })
      commit(createMastermindGame(diff, Math.random))
    },
    [clearOverlayShield, commit],
  )

  const restart = useCallback(() => {
    startRound(difficultyRef.current)
  }, [startRound])

  useEffect(() => {
    restart()
    setWins(readWins(storageKey))
  }, [restart, storageKey])

  useEffect(() => {
    const initialBest = bestTriesFromStats(loadStats('mastermind'))
    bestRef.current = initialBest
    setBest(initialBest)
  }, [])

  useEffect(
    () => () => {
      clearConfirmTimer()
      clearOverlayShield()
    },
    [clearConfirmTimer, clearOverlayShield],
  )

  const recordWin = useCallback(() => {
    setWins((prev) => {
      const next = prev + 1
      try {
        localStorage.setItem(storageKey, JSON.stringify({ wins: next }))
      } catch {
        /* storage may be unavailable; keep in-memory count */
      }
      return next
    })
  }, [storageKey])

  const addPeg = useCallback(
    (color: Peg) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing') return
      dismissConfirm()
      const cur = draftRef.current
      const idx = activeSlotRef.current
      const target =
        cur[idx] === null ? idx : cur.findIndex((p) => p === null)
      if (target === -1) return
      const nextDraft: DraftSlots = [...cur] as DraftSlots
      draftUndoRef.current.push({ index: target, prev: nextDraft[target] })
      nextDraft[target] = color
      draftRef.current = nextDraft
      const nextIdx = nextEmptySlot(nextDraft, target)
      activeSlotRef.current = nextIdx
      setDraft(nextDraft)
      setActiveSlot(nextIdx)
      play('flip')
    },
    [dismissConfirm, play],
  )

  const handleSlotTap = useCallback(
    (index: number) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing') return
      dismissConfirm()
      const cur = draftRef.current
      if (cur[index] !== null) {
        const nextDraft: DraftSlots = [...cur] as DraftSlots
        draftUndoRef.current.push({ index, prev: nextDraft[index] })
        nextDraft[index] = null
        draftRef.current = nextDraft
        activeSlotRef.current = index
        setDraft(nextDraft)
        setActiveSlot(index)
        play('move')
      } else {
        activeSlotRef.current = index
        setActiveSlot(index)
      }
    },
    [dismissConfirm, play],
  )

  const undoDraft = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing') return
    const cur = draftRef.current
    if (!cur.some((p) => p !== null)) return
    dismissConfirm()
    const nextDraft: DraftSlots = [...cur] as DraftSlots
    let targetIdx = -1
    while (draftUndoRef.current.length > 0) {
      const entry = draftUndoRef.current.pop()!
      if (nextDraft[entry.index] !== null) {
        nextDraft[entry.index] = null
        targetIdx = entry.index
        break
      }
    }
    if (targetIdx === -1) {
      for (let i = CODE_LENGTH - 1; i >= 0; i--) {
        if (nextDraft[i] !== null) {
          nextDraft[i] = null
          targetIdx = i
          break
        }
      }
    }
    if (targetIdx !== -1) {
      draftRef.current = nextDraft
      activeSlotRef.current = targetIdx
      setDraft(nextDraft)
      setActiveSlot(targetIdx)
      play('move')
    }
  }, [dismissConfirm, play])

  const clearDraft = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing') return
    if (!draftRef.current.some((p) => p !== null)) return
    dismissConfirm()
    const fresh = emptyDraft()
    draftRef.current = fresh
    draftUndoRef.current = []
    activeSlotRef.current = 0
    setDraft(fresh)
    setActiveSlot(0)
    play('move')
  }, [dismissConfirm, play])

  const handleSubmit = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing') return
    const code = draftToCode(draftRef.current)
    if (!code || !isValidGuess(code)) {
      play('error')
      return
    }
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    const diff = difficultyRef.current
    const next = submitMastermindGuess(s, code, diff)
    commit(next)
    const fresh = emptyDraft()
    draftRef.current = fresh
    draftUndoRef.current = []
    activeSlotRef.current = 0
    setDraft(fresh)
    setActiveSlot(0)

    const last = next.guesses[next.guesses.length - 1]
    const leftNow = guessesRemainingForDifficulty(next, diff)
    if (next.status === 'won' || next.status === 'lost') {
      endedAtRef.current = Date.now()
      viewingBoardRef.current = false
      setViewingBoard(false)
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
    }
    if (next.status === 'won') {
      const tries = next.guesses.length
      if (bestRef.current === null || tries < bestRef.current) {
        bestRef.current = tries
        setBest(tries)
        setIsNewBest(true)
      } else {
        setIsNewBest(false)
      }
      setLiveMessage(`Code cracked in ${tries} ${tries === 1 ? 'try' : 'tries'}!`)
      play('win')
      recordWin()
    } else if (next.status === 'lost') {
      setLiveMessage('Out of guesses. Secret code revealed.')
      play('lose')
    } else {
      setLiveMessage(
        `Guess ${next.guesses.length}: ${last.black} exact, ${last.white} wrong spot. ${leftNow} ${leftNow === 1 ? 'try' : 'tries'} left.`,
      )
      play('move')
    }
    if (next.status !== 'playing') {
      // 개인 기록: 완료 판수/승수 + 사용한 추측 수 분포 누적 → 스탯 패널이 읽는다.
      // (storageKey에는 {wins} JSON이 들어가지만 recordResult는 별도 stats: 키에 쓴다.)
      recordResult(storageKey.replace(/^best:/, ''), {
        won: next.status === 'won',
        bucket: next.guesses.length,
      })
    }
    // Keep original dep line untouched; global keydown reads handleSubmitRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, play, commit, recordWin, storageKey])

  const handleSubmitRef = useRef(handleSubmit)
  handleSubmitRef.current = handleSubmit

  // Auto-scroll history list to keep the latest completed guess aligned at the bottom without page shift.
  useEffect(() => {
    const list = historyListRef.current
    if (!list || !state) return
    if (state.guesses.length === 0) {
      if (typeof list.scrollTo === 'function') {
        list.scrollTo({ top: 0, behavior: 'auto' })
      }
      syncHistoryScrollMask()
      return
    }
    if (typeof list.scrollTo === 'function') {
      const top = Math.max(0, list.scrollHeight - list.clientHeight)
      list.scrollTo({ top, behavior: reducedRef.current ? 'auto' : 'smooth' })
    }
    syncHistoryScrollMask()
  }, [state, difficulty, reducedRef, syncHistoryScrollMask])

  useEffect(() => {
    const list = historyListRef.current
    if (!list || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => syncHistoryScrollMask())
    ro.observe(list)
    return () => ro.disconnect()
  }, [state, syncHistoryScrollMask])

  // Blur any internal control when game ends so keyboard focus never stays trapped behind overlay.
  useEffect(() => {
    if (!state || state.status === 'playing') return
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active) && !isTypingTarget(active)) {
      active.blur()
    }
  }, [state])

  const isInProgress = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing') return false
    return s.guesses.length > 0 || draftRef.current.some((p) => p !== null)
  }, [])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    if (!isInProgress()) {
      startRound(difficultyRef.current)
      return
    }
    if (pendingConfirmRef.current?.kind === 'new') {
      startRound(difficultyRef.current)
      return
    }
    openConfirm({ kind: 'new' })
  }, [isInProgress, openConfirm, startRound])

  const requestDifficulty = useCallback(
    (d: MastermindDifficulty) => {
      if (d === difficultyRef.current) {
        dismissConfirm()
        return
      }
      if (!isInProgress()) {
        startRound(d)
        return
      }
      if (pendingConfirmRef.current?.kind === 'difficulty' && pendingConfirmRef.current.difficulty === d) {
        startRound(d)
        return
      }
      openConfirm({ kind: 'difficulty', difficulty: d })
    },
    [dismissConfirm, isInProgress, openConfirm, startRound],
  )

  const confirmPendingAction = useCallback(() => {
    const p = pendingConfirmRef.current
    if (!p) return
    if (p.kind === 'new') startRound(difficultyRef.current)
    else startRound(p.difficulty)
  }, [startRound])

  // Global keyboard shortcuts: 1-6 choose peg, Backspace undo, Escape clear/dismiss/return, Enter submit.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const s = stateRef.current
      if (!s) return

      if (s.status !== 'playing') {
        if (e.key === 'Escape' && viewingBoardRef.current) {
          e.preventDefault()
          viewingBoardRef.current = false
          setViewingBoard(false)
        }
        return
      }

      if (
        e.target instanceof Element &&
        e.target.closest('button, a, [role="button"], summary') !== null
      ) {
        return
      }

      const k = e.key
      if (k >= '1' && k <= String(NUM_COLORS)) {
        e.preventDefault()
        addPeg(Number(k) - 1)
      } else if (k === 'Backspace') {
        e.preventDefault()
        undoDraft()
      } else if (k === 'Escape') {
        if (pendingConfirmRef.current) {
          e.preventDefault()
          dismissConfirm()
        } else if (draftRef.current.some((p) => p !== null)) {
          e.preventDefault()
          clearDraft()
        }
      } else if (k === 'Enter') {
        if (draftToCode(draftRef.current) !== null) {
          e.preventDefault()
          handleSubmitRef.current()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [addPeg, clearDraft, dismissConfirm, undoDraft])

  const blurOnPointer = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur()
  }, [])

  const onPegPointerDown = useCallback(
    (c: Peg, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (stateRef.current?.status !== 'playing') return
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastPointerAtRef.current = Date.now()
      addPeg(c)
    },
    [addPeg],
  )

  const onSlotPointerDown = useCallback(
    (idx: number, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (stateRef.current?.status !== 'playing') return
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastPointerAtRef.current = Date.now()
      handleSlotTap(idx)
    },
    [handleSlotTap],
  )

  const onControlPointerEnd = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.isPrimary === false) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    lastPointerAtRef.current = Date.now()
  }, [])

  const onPegClick = useCallback(
    (c: Peg, e: ReactMouseEvent<HTMLButtonElement>) => {
      if (stateRef.current?.status !== 'playing') return
      if (e.detail > 0) {
        e.currentTarget.blur()
        if (Date.now() - lastPointerAtRef.current < POINTER_COMPAT_CLICK_MS) return
      }
      addPeg(c)
    },
    [addPeg],
  )

  const onSlotClick = useCallback(
    (idx: number, e: ReactMouseEvent<HTMLButtonElement>) => {
      if (stateRef.current?.status !== 'playing') return
      if (e.detail > 0) {
        e.currentTarget.blur()
        if (Date.now() - lastPointerAtRef.current < POINTER_COMPAT_CLICK_MS) return
      }
      handleSlotTap(idx)
    },
    [handleSlotTap],
  )

  const onOverlayPlayAgain = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - endedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      startRound(difficultyRef.current)
    },
    [startRound],
  )

  const onOverlayNextDifficulty = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - endedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      const nextDiff = NEXT_DIFFICULTY[difficultyRef.current]
      if (nextDiff) startRound(nextDiff)
    },
    [startRound],
  )

  const onOverlayEasierDifficulty = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (Date.now() - endedAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      const prevDiff = PREV_DIFFICULTY[difficultyRef.current]
      if (prevDiff) startRound(prevDiff)
    },
    [startRound],
  )

  const onOverlayViewBoard = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (overlayShieldedRef.current && e.detail > 0) return
    if (e.detail > 0) e.currentTarget.blur()
    viewingBoardRef.current = true
    setViewingBoard(true)
  }, [])

  const onBackToResult = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (e.detail > 0) e.currentTarget.blur()
    viewingBoardRef.current = false
    setViewingBoard(false)
  }, [])

  const diffCfg = DIFFICULTY_CONFIGS[difficulty]
  const draftFilledCount = useMemo(() => draft.filter((p) => p !== null).length, [draft])
  const isDraftComplete = draftFilledCount === CODE_LENGTH
  const gameOver = state !== null && state.status !== 'playing'
  const remaining = state ? guessesRemainingForDifficulty(state, difficulty) : diffCfg.maxGuesses
  const isLowLeft = state !== null && state.status === 'playing' && remaining <= LOW_LEFT_THRESHOLD
  const canSubmit = state !== null && state.status === 'playing' && isDraftComplete

  const hintMode = gameOver
    ? viewingBoard
      ? 'reviewing'
      : 'gameover'
    : isLowLeft
      ? 'lastTry'
      : canSubmit
        ? 'ready'
        : 'building'
  const hintCopy = statusHintCopy(hintMode)
  const hint = (
    <>
      <span className="sm:hidden">{hintCopy.mobile}</span>
      <span className="hidden sm:inline">{hintCopy.desktop}</span>
    </>
  )

  const stats = [
    { label: 'Left', value: remaining, testId: 'mastermind-remaining' },
    { label: 'Wins', value: wins, testId: 'mastermind-wins' },
    { label: 'Best', value: best !== null ? best : '—', testId: 'mastermind-best' },
  ]

  const soundButton = (
    <button
      type="button"
      data-testid="mastermind-mute-btn"
      onClick={toggleMuted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="btn-press mm-btn inline-flex h-11 w-11 items-center justify-center rounded-lg border"
    >
      <SoundIcon muted={muted} />
    </button>
  )

  const boardFrameStyle: CSSProperties = {
    backgroundColor: MASTERMIND_COLORS.boardFrameBg,
    border: `3px solid ${MASTERMIND_COLORS.boardOuterBorder}`,
    boxShadow: `0 4px 0 ${MASTERMIND_COLORS.boardShadow}`,
  }

  const ruleBadgeStyle: CSSProperties = diffCfg.allowDuplicates
    ? {
        backgroundColor: MASTERMIND_COLORS.dupOnBg,
        border: `1.5px solid ${MASTERMIND_COLORS.dupOnBorder}`,
        color: MASTERMIND_COLORS.dupOnInk,
      }
    : {
        backgroundColor: MASTERMIND_COLORS.dupOffBg,
        border: `1.5px solid ${MASTERMIND_COLORS.dupOffBorder}`,
        color: MASTERMIND_COLORS.dupOffInk,
      }

  const difficultyBar = (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl border p-0.5 sm:p-1"
      style={{
        backgroundColor: MASTERMIND_COLORS.segmentTrackBg,
        borderColor: MASTERMIND_COLORS.segmentBorder,
      }}
      role="group"
      aria-label="Difficulty"
    >
      {DIFFICULTIES.map((d) => {
        const cfg = DIFFICULTY_CONFIGS[d]
        const active = difficulty === d
        const isPending = pendingConfirm?.kind === 'difficulty' && pendingConfirm.difficulty === d
        return (
          <button
            key={d}
            type="button"
            tabIndex={gameOver ? -1 : 0}
            disabled={gameOver}
            data-testid={`mastermind-diff-${d}`}
            onClick={(e) => {
              blurOnPointer(e)
              requestDifficulty(d)
            }}
            aria-pressed={active}
            className="btn-press mm-btn flex h-11 flex-col items-center justify-center rounded-lg px-1.5 leading-tight transition-colors"
            style={{
              backgroundColor: active
                ? MASTERMIND_COLORS.segmentActiveBg
                : isPending
                  ? MASTERMIND_COLORS.confirmBg
                  : MASTERMIND_COLORS.segmentInactiveBg,
              color: active
                ? MASTERMIND_COLORS.segmentActiveInk
                : isPending
                  ? MASTERMIND_COLORS.confirmInk
                  : MASTERMIND_COLORS.segmentInactiveInk,
              border: active
                ? `2px solid ${MASTERMIND_COLORS.segmentActiveBg}`
                : isPending
                  ? `2px solid ${MASTERMIND_COLORS.confirmBorder}`
                  : `1px solid ${MASTERMIND_COLORS.segmentBorder}`,
            }}
          >
            <span className="whitespace-nowrap text-xs font-extrabold tracking-wide sm:text-[13px]">
              {cfg.label}
            </span>
            <span
              data-testid={`mastermind-diff-spec-${d}`}
              className="whitespace-nowrap text-[10px] font-bold leading-none"
              style={{
                color: active
                  ? MASTERMIND_COLORS.segmentActiveInk
                  : isPending
                    ? MASTERMIND_COLORS.confirmInk
                    : MASTERMIND_COLORS.inkSoft,
              }}
            >
              {cfg.tabSpec}
            </span>
          </button>
        )
      })}
    </div>
  )

  if (!state) {
    return (
      <div ref={rootRef} data-mastermind-root className="w-full">
        <style>{MASTERMIND_STYLE}</style>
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
          <div className="grid grid-cols-1 gap-1.5 sm:gap-2 md:grid-cols-[minmax(0,388px)_minmax(0,1fr)] md:items-start md:gap-x-5 md:gap-y-2.5">
            <div className="md:col-start-2 md:row-start-1">{difficultyBar}</div>
            <div
              className="w-full rounded-2xl p-2 md:col-start-1 md:row-span-5 md:row-start-1 md:p-2.5"
              style={boardFrameStyle}
            >
              <div
                className="h-[314px] w-full rounded-xl md:h-[508px]"
                style={{ backgroundColor: MASTERMIND_COLORS.rowEmptyBg }}
                data-testid="mastermind-loading"
              />
            </div>
            <div className="h-[46px] w-full rounded-xl md:hidden" style={{ backgroundColor: MASTERMIND_COLORS.rowEmptyBg }} />
            <div className="h-11 w-full rounded-xl md:hidden" style={{ backgroundColor: MASTERMIND_COLORS.rowEmptyBg }} />
          </div>
        </GameShell>
      </div>
    )
  }

  const totalRows = diffCfg.maxGuesses
  const currentTurnNumber = Math.min(totalRows, state.guesses.length + 1)
  const rating = evaluateWinRating(state.guesses.length)
  const nextDiffLabel = nextDifficultyCta(difficulty)
  const easierDiffLabel = easierDifficultyCta(difficulty)
  const lastGuess = state.guesses[state.guesses.length - 1]
  const showWinOverlay = state.status === 'won' && !viewingBoard
  const showLoseOverlay = state.status === 'lost' && !viewingBoard
  const showOverlay = showWinOverlay || showLoseOverlay

  const confirmText =
    pendingConfirm?.kind === 'new'
      ? 'Start a fresh code?'
      : pendingConfirm?.kind === 'difficulty'
        ? `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}?`
        : ''

  return (
    <div
      ref={rootRef}
      data-mastermind-root
      data-low-left={isLowLeft ? 'true' : undefined}
      className="w-full"
    >
      <style>{MASTERMIND_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[736px]"
        stats={stats}
        headerActions={soundButton}
        onNewGame={requestNewGame}
        newGameLabel={pendingConfirm?.kind === 'new' ? 'Confirm?' : 'New'}
        newGameVariant="ghost"
        newGameDisabled={gameOver}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {/* Polite live region for guess feedback & round end */}
        <p className="sr-only" aria-live="polite" data-testid="mastermind-live">
          {liveMessage}
        </p>

        <div className="relative grid grid-cols-1 gap-1.5 sm:gap-2 md:grid-cols-[minmax(0,388px)_minmax(0,1fr)] md:grid-rows-[auto_auto_auto_auto_1fr] md:items-start md:gap-x-5 md:gap-y-2.5">
          {/* Difficulty 3-tier selector: top on mobile, top of right column on desktop */}
          <div className="md:col-start-2 md:row-start-1">{difficultyBar}</div>

          {/* Fixed-height 10-row numbered board + docked working input row */}
          <div
            className="anim-board-in relative w-full rounded-2xl p-2 md:col-start-1 md:row-span-5 md:row-start-1 md:p-2.5"
            style={boardFrameStyle}
            data-testid="mastermind-board"
            aria-label="Code Breaker board"
          >
            {/* UX #8 inline confirm banner overlaid inside board — 0px CLS */}
            {pendingConfirm && !gameOver && (
              <div
                role="alert"
                data-testid="mastermind-confirm-bar"
                className="absolute inset-x-2 top-2 z-30 flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1.5 shadow-md"
                style={{
                  backgroundColor: MASTERMIND_COLORS.confirmBg,
                  borderColor: MASTERMIND_COLORS.confirmBorder,
                  color: MASTERMIND_COLORS.confirmInk,
                }}
              >
                <span className="text-xs font-extrabold sm:text-sm">{confirmText}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="mastermind-confirm-cancel"
                    onClick={(e) => {
                      blurOnPointer(e)
                      dismissConfirm()
                    }}
                    className="btn-press mm-btn mm-secondary-btn min-h-11 rounded-lg px-2.5 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="mastermind-confirm-yes"
                    onClick={(e) => {
                      blurOnPointer(e)
                      confirmPendingAction()
                    }}
                    className="btn-press mm-btn min-h-11 rounded-lg px-3 text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor: MASTERMIND_COLORS.confirmActionBg,
                      color: MASTERMIND_COLORS.confirmActionInk,
                    }}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}

            {/* Mobile-only compact rule badge + 1:1 feedback pin legend (+ non-overlapping scroll hint slot) */}
            <div className="mb-1.5 flex items-center justify-between gap-1 md:hidden">
              <span
                data-testid="mastermind-rule-badge-mobile"
                className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold leading-tight"
                style={ruleBadgeStyle}
              >
                {diffCfg.ruleBadge}
              </span>
              <div className="flex min-w-0 items-center gap-1.5">
                <div
                  className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold"
                  style={{ color: MASTERMIND_COLORS.inkDeep }}
                  data-testid="mastermind-legend-mobile"
                >
                  <span className="inline-flex items-center gap-1">
                    <FeedbackPin kind="exact" size={11} />
                    <span>Exact</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FeedbackPin kind="misplaced" size={11} />
                    <span>Wrong spot</span>
                  </span>
                </div>
                {(scrollMask.top || scrollMask.bottom) && (
                  <span
                    aria-hidden="true"
                    data-testid="mastermind-scroll-hint"
                    className="shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none"
                    style={{
                      backgroundColor: MASTERMIND_COLORS.pillBg,
                      border: `1px solid ${MASTERMIND_COLORS.pillBorder}`,
                      color: MASTERMIND_COLORS.inkDeep,
                    }}
                  >
                    {scrollMask.top && scrollMask.bottom
                      ? '↑↓'
                      : scrollMask.top
                        ? '↑ Earlier'
                        : '↓ Latest'}
                  </span>
                )}
              </div>
            </div>

            {/* Fixed-height compact guess history — completed guesses only + 0-turn starter guide + soft scroll fades */}
            <div className="relative">
              <ol
                ref={historyListRef}
                onScroll={syncHistoryScrollMask}
                className="flex h-[226px] flex-col gap-1 overflow-y-auto pr-0.5 md:h-[446px]"
                data-testid="mastermind-history"
                aria-label="Guess history"
              >
                {state.guesses.length === 0 ? (
                  <li
                    data-testid="mastermind-empty-state"
                    className="flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2"
                    style={{
                      backgroundColor: MASTERMIND_COLORS.rowActiveBg,
                      border: `1.5px solid ${MASTERMIND_COLORS.rowActiveBorder}`,
                    }}
                  >
                    <span
                      className="w-6 shrink-0 text-center text-xs font-extrabold tabular-nums"
                      style={{ color: MASTERMIND_COLORS.rowActiveBorder }}
                    >
                      #1
                    </span>
                    <span
                      className="min-w-0 flex-1 text-xs font-bold leading-snug"
                      style={{ color: MASTERMIND_COLORS.inkDeep }}
                    >
                      <span className="sm:hidden">
                        Choose 4 pegs below &amp; tap Guess ({totalRows} tries)
                      </span>
                      <span className="hidden sm:inline">
                        Choose 4 pegs or press 1–6, then Guess ({totalRows} tries)
                      </span>
                    </span>
                  </li>
                ) : (
                  state.guesses.map((g, rowIdx) => {
                    const isLatest = rowIdx === state.guesses.length - 1
                    return (
                      <li
                        key={rowIdx}
                        className="flex shrink-0 items-center justify-between gap-2 rounded-lg px-2 py-[3px]"
                        style={{
                          backgroundColor: MASTERMIND_COLORS.rowCardBg,
                          border: `1px solid ${MASTERMIND_COLORS.rowBorder}`,
                        }}
                        data-testid="mastermind-guess-row"
                      >
                        <span
                          className="w-6 shrink-0 text-center text-xs font-extrabold tabular-nums"
                          style={{ color: MASTERMIND_COLORS.inkSoft }}
                        >
                          #{rowIdx + 1}
                        </span>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          {g.pegs.map((c, pi) => (
                            <PegBadge
                              key={pi}
                              color={c}
                              size="row"
                              label={`${PEG_PALETTE[c].number} ${PEG_PALETTE[c].name} ${PEG_PALETTE[c].shapeLabel}`}
                            />
                          ))}
                        </div>
                        <FeedbackPegs
                          black={g.black}
                          white={g.white}
                          reveal={!reducedRef.current && isLatest}
                        />
                      </li>
                    )
                  })
                )}
              </ol>

              {scrollMask.top && (
                <div
                  aria-hidden="true"
                  data-testid="mastermind-scroll-fade-top"
                  className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 rounded-t-lg"
                  style={{
                    background: `linear-gradient(to bottom, ${MASTERMIND_COLORS.boardFrameBg}, transparent)`,
                  }}
                />
              )}
              {scrollMask.bottom && (
                <div
                  aria-hidden="true"
                  data-testid="mastermind-scroll-fade-bottom"
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-5 rounded-b-lg"
                  style={{
                    background: `linear-gradient(to top, ${MASTERMIND_COLORS.boardFrameBg}, transparent)`,
                  }}
                />
              )}
            </div>

            {/* Docked bottom bar — swaps cleanly to Secret Code Review Banner during View board (0px CLS) */}
            {gameOver && viewingBoard ? (
              <div
                data-testid="mastermind-review-banner"
                className="mt-1.5 flex min-h-[56px] items-center justify-between gap-1.5 rounded-xl px-2 py-1"
                style={{
                  backgroundColor: MASTERMIND_COLORS.draftRowBg,
                  border: `2px solid ${MASTERMIND_COLORS.boardOuterBorder}`,
                }}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="shrink-0 text-[11px] font-extrabold uppercase tracking-wide"
                    style={{ color: MASTERMIND_COLORS.inkSoft }}
                  >
                    Secret
                  </span>
                  <div className="flex items-center gap-1" data-testid="mastermind-review-secret">
                    {state.secret.map((c, i) => (
                      <PegBadge
                        key={i}
                        color={c}
                        size="row"
                        label={`${PEG_PALETTE[c].number} ${PEG_PALETTE[c].name} ${PEG_PALETTE[c].shapeLabel}`}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="mastermind-back-to-result-btn"
                  onClick={onBackToResult}
                  className="btn-press mm-btn mm-primary-btn inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-2.5 text-xs font-extrabold whitespace-nowrap"
                >
                  Back to result
                </button>
              </div>
            ) : (
              <div
                className="mt-1.5 flex min-h-[56px] items-center justify-between gap-2 rounded-xl px-2 py-1"
                style={{
                  backgroundColor: MASTERMIND_COLORS.draftRowBg,
                  border: `2px solid ${MASTERMIND_COLORS.boardOuterBorder}`,
                }}
              >
                <span
                  className="w-7 shrink-0 text-center text-xs font-extrabold tabular-nums"
                  style={{ color: MASTERMIND_COLORS.inkDeep }}
                  data-testid="mastermind-turn-badge"
                >
                  #{currentTurnNumber}
                </span>
                <div className="flex items-center gap-1.5 sm:gap-2" data-testid="mastermind-draft">
                  {draft.map((peg, i) => {
                    const isActive = !gameOver && !isDraftComplete && i === activeSlot
                    const spec = peg !== null ? PEG_PALETTE[peg] : null
                    return (
                      <button
                        key={i}
                        type="button"
                        tabIndex={gameOver ? -1 : 0}
                        disabled={gameOver}
                        data-testid={
                          peg !== null ? 'mastermind-draft-peg' : `mastermind-draft-slot-${i}`
                        }
                        data-slot-index={i}
                        data-active-slot={isActive ? 'true' : undefined}
                        aria-label={
                          spec
                            ? `Slot ${i + 1}: ${spec.number} ${spec.name} ${spec.shapeLabel}, activate to clear`
                            : `Empty slot ${i + 1}${isActive ? ', active' : ''}`
                        }
                        onPointerDown={(e) => onSlotPointerDown(i, e)}
                        onPointerUp={onControlPointerEnd}
                        onPointerCancel={onControlPointerEnd}
                        onClick={(e) => onSlotClick(i, e)}
                        className="btn-press mm-slot relative inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl transition-transform"
                        style={{
                          backgroundColor: isActive
                            ? MASTERMIND_COLORS.draftSlotActiveBg
                            : MASTERMIND_COLORS.draftSlotBg,
                          border: isActive
                            ? `2.5px solid ${MASTERMIND_COLORS.draftSlotActiveBorder}`
                            : `1.5px dashed ${MASTERMIND_COLORS.draftSlotBorder}`,
                        }}
                      >
                        {peg !== null ? (
                          <PegBadge color={peg} size="draft" animate={!reducedRef.current} />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor: isActive
                                ? MASTERMIND_COLORS.draftSlotActiveBorder
                                : MASTERMIND_COLORS.rowBorder,
                            }}
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
                <span
                  className="w-8 shrink-0 text-right text-xs font-extrabold tabular-nums"
                  style={{ color: MASTERMIND_COLORS.inkSoft }}
                  aria-hidden="true"
                >
                  {draftFilledCount}/{CODE_LENGTH}
                </span>
              </div>
            )}
          </div>

          {/* Desktop-only Rule & 1:1 Pin Legend Card */}
          <div
            data-testid="mastermind-desktop-info"
            className="hidden rounded-xl border-2 p-3 md:col-start-2 md:row-start-2 md:flex md:flex-col md:gap-2"
            style={{
              backgroundColor: MASTERMIND_COLORS.panelBg,
              borderColor: MASTERMIND_COLORS.panelBorder,
              color: MASTERMIND_COLORS.inkDeep,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                data-testid="mastermind-rule-badge"
                className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                style={ruleBadgeStyle}
              >
                {diffCfg.ruleBadge}
              </span>
              <span className="text-xs font-bold" style={{ color: MASTERMIND_COLORS.inkSoft }}>
                {diffCfg.ruleDetail}
              </span>
            </div>
            <div
              className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: MASTERMIND_COLORS.paperBg,
                border: `1px solid ${MASTERMIND_COLORS.rowBorder}`,
                color: MASTERMIND_COLORS.inkDeep,
              }}
              data-testid="mastermind-legend"
            >
              <span className="inline-flex items-center gap-1.5">
                <FeedbackPin kind="exact" size={13} />
                <span>Exact spot</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FeedbackPin kind="misplaced" size={13} />
                <span>Wrong spot</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FeedbackPin kind="empty" size={13} />
                <span>Miss</span>
              </span>
            </div>
          </div>

          {/* 6-Color Dual-Coded Peg Palette (>= 44px targets on all viewports) */}
          <div
            className="grid grid-cols-6 gap-1.5 md:col-start-2 md:row-start-3 md:grid-cols-3 md:gap-2"
            data-testid="mastermind-palette"
            role="group"
            aria-label="Color pegs"
          >
            {PEG_PALETTE.map((spec) => (
              <button
                key={spec.id}
                type="button"
                tabIndex={gameOver ? -1 : 0}
                disabled={gameOver}
                data-testid={`mastermind-color-${spec.id}`}
                data-peg-shape={spec.shape}
                aria-label={`Add ${spec.number} ${spec.name} ${spec.shapeLabel} peg`}
                onPointerDown={(e) => onPegPointerDown(spec.id, e)}
                onPointerUp={onControlPointerEnd}
                onPointerCancel={onControlPointerEnd}
                onClick={(e) => onPegClick(spec.id, e)}
                className="btn-press mm-peg flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-transform md:min-h-[54px] md:px-2"
                style={{
                  backgroundColor: spec.fill,
                  color: spec.ink,
                  border: `2px solid ${spec.border}`,
                  boxShadow: `0 3px 0 ${spec.shadow}`,
                }}
              >
                <span className="inline-flex items-center gap-1">
                  <PegGlyph shape={spec.shape} color={spec.ink} size={14} />
                  <span className="text-xs font-extrabold leading-none tabular-nums sm:text-sm">
                    {spec.number}
                  </span>
                </span>
                <span className="hidden text-[11px] font-bold leading-none md:inline">
                  {spec.name}
                </span>
              </button>
            ))}
          </div>

          {/* 1-Row Action Toolbar: Undo · Clear · Guess (>= 44px targets) */}
          <div
            className="grid grid-cols-[1fr_1fr_1.4fr] gap-1.5 sm:gap-2 md:col-start-2 md:row-start-4"
            role="group"
            aria-label="Guess controls"
          >
            <button
              type="button"
              tabIndex={gameOver ? -1 : 0}
              data-testid="mastermind-undo-btn"
              onClick={(e) => {
                blurOnPointer(e)
                undoDraft()
              }}
              disabled={gameOver || draftFilledCount === 0}
              aria-label="Undo last peg"
              className="btn-press mm-btn mm-secondary-btn mm-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold transition-colors sm:text-sm"
            >
              <UndoIcon />
              <span>Undo</span>
            </button>

            <button
              type="button"
              tabIndex={gameOver ? -1 : 0}
              data-testid="mastermind-clear-btn"
              onClick={(e) => {
                blurOnPointer(e)
                clearDraft()
              }}
              disabled={gameOver || draftFilledCount === 0}
              aria-label="Clear current row"
              className="btn-press mm-btn mm-secondary-btn mm-tool-btn inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold transition-colors sm:text-sm"
            >
              <ClearIcon />
              <span>Clear</span>
            </button>

            <button
              type="button"
              tabIndex={gameOver ? -1 : 0}
              data-testid="mastermind-submit"
              onClick={(e) => {
                blurOnPointer(e)
                handleSubmit()
              }}
              disabled={!canSubmit}
              className="btn-press mm-btn mm-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-extrabold transition-colors"
            >
              Guess
            </button>
          </div>

          {/* Desktop-only Keyboard Shortcuts Card (hidden on mobile; zero 'Tap' copy) */}
          <div
            className="hidden rounded-xl border px-3 py-2 text-xs leading-relaxed sm:block md:col-start-2 md:row-start-5"
            style={{
              backgroundColor: MASTERMIND_COLORS.panelBg,
              borderColor: MASTERMIND_COLORS.panelBorder,
              color: MASTERMIND_COLORS.inkSoft,
            }}
          >
            <p className="font-bold" style={{ color: MASTERMIND_COLORS.inkDeep }}>
              Keyboard shortcuts
            </p>
            <p className="mt-0.5">1–6 choose peg · Backspace undo · Esc clear · Enter guess</p>
          </div>

          {/* 400ms pointer-events-none shield wrapper around Win/Lose GameOverlay — GameOverlay.tsx untouched */}
          <div
            data-testid="mastermind-overlay-shield"
            data-overlay-shield={overlayShielded ? 'true' : 'false'}
            onClickCapture={(e) => {
              if (overlayShieldedRef.current && e.detail > 0) {
                e.preventDefault()
                e.stopPropagation()
              }
            }}
            className={`absolute inset-0 z-20 ${
              !showOverlay || overlayShielded ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {/* Garden Paper Cozy Win Overlay — GameOverlay.tsx untouched, 0px board stretch */}
            <GameOverlay
              show={showWinOverlay}
              variant="win"
              title="Code cracked!"
              testId="mastermind-win"
              tone="cozy"
              compact
              keepSeat
              quietNext
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span
                  data-testid="mastermind-rating"
                  className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                  style={
                    rating.tier === 'genius'
                      ? {
                          backgroundColor: MASTERMIND_COLORS.badgeGeniusBg,
                          color: MASTERMIND_COLORS.badgeGeniusInk,
                        }
                      : rating.tier === 'sharp'
                        ? {
                            backgroundColor: MASTERMIND_COLORS.badgeSharpBg,
                            color: MASTERMIND_COLORS.badgeSharpInk,
                          }
                        : {
                            backgroundColor: MASTERMIND_COLORS.badgeCrackedBg,
                            color: MASTERMIND_COLORS.badgeCrackedInk,
                            border: `1px solid ${MASTERMIND_COLORS.badgeCrackedBorder}`,
                          }
                  }
                >
                  {rating.label}
                </span>
                {isNewBest && (
                  <span
                    data-testid="mastermind-new-best-badge"
                    className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                    style={{
                      backgroundColor: MASTERMIND_COLORS.badgeBestBg,
                      color: MASTERMIND_COLORS.badgeBestInk,
                    }}
                  >
                    New best!
                  </span>
                )}
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <span
                  className="text-xs font-bold uppercase tracking-wide"
                  style={{ color: MASTERMIND_COLORS.inkSoft }}
                >
                  Secret code
                </span>
                <div className="flex items-center gap-2" data-testid="mastermind-reveal">
                  {state.secret.map((c, i) => (
                    <PegBadge
                      key={i}
                      color={c}
                      size="reveal"
                      label={`${PEG_PALETTE[c].number} ${PEG_PALETTE[c].name} ${PEG_PALETTE[c].shapeLabel}`}
                    />
                  ))}
                </div>
              </div>

              <p
                data-testid="mastermind-win-summary"
                className="text-sm font-bold tabular-nums"
                style={{ color: MASTERMIND_COLORS.inkDeep }}
              >
                {diffCfg.label} · Solved in {state.guesses.length}{' '}
                {state.guesses.length === 1 ? 'try' : 'tries'}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <GameButton
                  onClick={onOverlayPlayAgain}
                  data-testid="mastermind-play-again-btn"
                  className="mm-primary-btn mm-btn min-h-11 px-3.5 py-2 text-sm font-extrabold"
                >
                  Play again
                </GameButton>
                {nextDiffLabel && (
                  <GameButton
                    variant="ghost"
                    onClick={onOverlayNextDifficulty}
                    data-testid="mastermind-next-difficulty-btn"
                    className="mm-secondary-btn mm-btn min-h-11 px-3 py-2 text-sm font-bold"
                  >
                    {nextDiffLabel}
                  </GameButton>
                )}
                <GameButton
                  variant="ghost"
                  onClick={onOverlayViewBoard}
                  data-testid="mastermind-view-board-btn"
                  className="mm-secondary-btn mm-btn min-h-11 px-3 py-2 text-sm font-bold"
                >
                  View board
                </GameButton>
              </div>
            </GameOverlay>

            {/* Garden Paper Cozy Lose Overlay — reveals dual-coded secret code + easier tier cushion + View board */}
            <GameOverlay
              show={showLoseOverlay}
              variant="lose"
              title="Out of guesses"
              testId="mastermind-lose"
              tone="cozy"
              compact
              keepSeat
              quietNext
            >
              <div className="flex flex-col items-center gap-1.5">
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: MASTERMIND_COLORS.badgeLoseBg,
                    color: MASTERMIND_COLORS.badgeLoseInk,
                  }}
                >
                  Secret code
                </span>
                <div className="flex items-center gap-2" data-testid="mastermind-reveal">
                  {state.secret.map((c, i) => (
                    <PegBadge
                      key={i}
                      color={c}
                      size="reveal"
                      label={`${PEG_PALETTE[c].number} ${PEG_PALETTE[c].name} ${PEG_PALETTE[c].shapeLabel}`}
                    />
                  ))}
                </div>
              </div>

              {lastGuess && (
                <p
                  data-testid="mastermind-lose-summary"
                  className="text-sm font-bold tabular-nums"
                  style={{ color: MASTERMIND_COLORS.inkDeep }}
                >
                  {diffCfg.label} · Last guess: {lastGuess.black} exact, {lastGuess.white} wrong spot
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <GameButton
                  onClick={onOverlayPlayAgain}
                  data-testid="mastermind-play-again-btn"
                  className="mm-primary-btn mm-btn min-h-11 px-3.5 py-2 text-sm font-extrabold"
                >
                  Play again
                </GameButton>
                {easierDiffLabel && (
                  <GameButton
                    variant="ghost"
                    onClick={onOverlayEasierDifficulty}
                    data-testid="mastermind-easier-difficulty-btn"
                    className="mm-secondary-btn mm-btn min-h-11 px-3 py-2 text-sm font-bold"
                  >
                    {easierDiffLabel}
                  </GameButton>
                )}
                <GameButton
                  variant="ghost"
                  onClick={onOverlayViewBoard}
                  data-testid="mastermind-view-board-btn"
                  className="mm-secondary-btn mm-btn min-h-11 px-3 py-2 text-sm font-bold"
                >
                  View board
                </GameButton>
              </div>
            </GameOverlay>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
