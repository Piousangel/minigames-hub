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
  isDrawn,
  isLegal,
  isOver,
  winner,
  type Edge,
  type GameState,
  type Player,
} from '@/lib/games/dotsandboxes/engine'
import {
  applyGardenMove,
  BOARD_SIZE_MAP,
  BOARD_SIZES,
  CAPTURE_POP_MS,
  CAPTURE_POP_REDUCED_MS,
  COMBO_FLASH_MS,
  computeCaptureCenterPct,
  CORE_RULE_HINT,
  CPU_CHAIN_DELAY_MS,
  CPU_DELAY_REDUCED_MS,
  CPU_FIRST_DELAY_MS,
  createGardenSession,
  DEFAULT_BOARD_SIZE,
  DEFAULT_DIFFICULTY,
  DEFAULT_MODE,
  DIFFICULTY_CONFIGS,
  DOTS_COLORS,
  edgeKey,
  formatEdgeAriaLabel,
  formatGameOverSummary,
  GARDEN_DIFFICULTIES,
  gardenAiMove,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  popUndoTarget,
  pushHistory,
  remainingEdgeCount,
  stepEdge,
  type BoardSizeId,
  type GameMode,
  type GardenDifficulty,
  type GardenSession,
} from '@/lib/games/dotsandboxes/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameOverlay, GameShell } from '@/components/game-shell'

// Player 0 is You / P1 (Forest Teal), Player 1 is CPU / P2 (Terracotta Coral).
const YOU: Player = 0
const CPU: Player = 1

interface WinRecord {
  w: number // player wins
  l: number // computer wins
  d: number // ties
}
const EMPTY_RECORD: WinRecord = { w: 0, l: 0, d: 0 }

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'mode'; mode: GameMode }
  | { kind: 'difficulty'; difficulty: GardenDifficulty }
  | { kind: 'size'; size: BoardSizeId }
  | null

interface ComboCallout {
  text: string
  actor: Player
  seq: number
}

interface BoardCapturePop {
  count: number
  actor: Player
  xPct: number
  yPct: number
  seq: number
}

// Component-scoped Garden Notebook Paper styles — zero globals.css edits, zero hardcoded hex/rgba.
const DAB_STYLE = `
@keyframes dab-edge-in {
  0%   { transform: scale(0.25); opacity: 0.35; }
  65%  { transform: scale(1.06); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes dab-box-pop {
  0%   { transform: scale(0.42); opacity: 0; }
  60%  { transform: scale(1.09); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes dab-last-pulse {
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.65; }
}
@keyframes dab-banner-in {
  0%   { transform: translateY(-2px) scale(0.97); opacity: 0; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}
@keyframes dab-capture-float {
  0%   { transform: translate(-50%, -45%) scale(0.88); opacity: 1; }
  20%  { transform: translate(-50%, -58%) scale(1.08); opacity: 1; }
  75%  { transform: translate(-50%, -74%) scale(1); opacity: 1; }
  100% { transform: translate(-50%, -94%) scale(0.95); opacity: 0; }
}
main[data-world="garden"]:has([data-dab-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  visibility: hidden;
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-dab-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-dab-root]) > h1.garden-page-title {
    margin-bottom: 0.1875rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-dab-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.1875rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-dab-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-dab-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-dab-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-dab-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-dab-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-dab-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-dab-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-dab-root] [data-testid="game-shell-header"] button {
  border-color: ${DOTS_COLORS.pillBorder};
  border-width: 1.5px;
  border-style: solid;
  border-radius: 0.625rem;
  background-color: ${DOTS_COLORS.pillBg};
  color: ${DOTS_COLORS.inkDeep};
}
[data-dab-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  height: 2.75rem;
  justify-content: center;
  padding-inline: 7px;
  padding-block: 0;
  font-size: 0.8125rem;
  line-height: 1.1;
}
[data-dab-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  color: ${DOTS_COLORS.inkSoft};
}
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(1) {
  min-width: 52px;
  border-color: ${DOTS_COLORS.p1BoxBorder};
  background-color: ${DOTS_COLORS.p1BoxBg};
}
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(1) > span:first-child,
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(1) > span:last-child {
  color: ${DOTS_COLORS.p1BoxInk};
}
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(2) {
  min-width: 52px;
  border-color: ${DOTS_COLORS.p2BoxBorder};
  background-color: ${DOTS_COLORS.p2BoxBg};
}
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(2) > span:first-child,
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(2) > span:last-child {
  color: ${DOTS_COLORS.p2BoxInk};
}
[data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(3) {
  min-width: 64px;
}
[data-dab-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  min-width: 54px;
  height: 2.75rem;
  padding-inline: 10px;
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
}
@media (min-width: 640px) {
  [data-dab-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-dab-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-dab-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-dab-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 11px;
    font-size: 0.875rem;
  }
  [data-dab-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.6875rem;
  }
  [data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(1),
  [data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(2) {
    min-width: 68px;
  }
  [data-dab-root] [data-testid="game-shell-stats"] > div:nth-child(3) {
    min-width: 82px;
  }
  [data-dab-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    min-width: 72px;
    padding-inline: 14px;
    font-size: 0.8125rem;
  }
}
[data-dab-root] .dab-focus:focus-visible,
[data-dab-root] [data-testid="game-shell-header"] button:focus-visible {
  outline: 3px solid ${DOTS_COLORS.focusRing};
  outline-offset: 2px;
  z-index: 6;
}
[data-dab-root] .dab-edge-btn {
  outline: none;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
[data-dab-root] .dab-edge-h {
  clip-path: polygon(0% 50%, min(22px, 49%) 0%, max(calc(100% - 22px), 51%) 0%, 100% 50%, max(calc(100% - 22px), 51%) 100%, min(22px, 49%) 100%);
}
[data-dab-root] .dab-edge-v {
  clip-path: polygon(50% 0%, 100% min(22px, 49%), 100% max(calc(100% - 22px), 51%), 50% 100%, 0% max(calc(100% - 22px), 51%), 0% min(22px, 49%));
}
[data-dab-root] .dab-edge-focus {
  z-index: 5;
  opacity: 0;
  border: 3px solid ${DOTS_COLORS.focusOuter};
  box-shadow: inset 0 0 0 2px ${DOTS_COLORS.focusInner};
  transition: opacity 100ms ease;
}
[data-dab-root] .dab-edge-btn:focus-visible .dab-edge-focus {
  opacity: 1;
}
[data-dab-root] .dab-edge-btn:hover .dab-edge-preview,
[data-dab-root] .dab-edge-btn:focus-visible .dab-edge-preview {
  opacity: 0.92;
}
[data-dab-root] .dab-primary-btn {
  background-color: ${DOTS_COLORS.primaryBtnBg};
  color: ${DOTS_COLORS.primaryBtnInk};
  border: 2px solid ${DOTS_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${DOTS_COLORS.primaryBtnShadow};
}
[data-dab-root] .dab-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-dab-root] .dab-teal-btn {
  background-color: ${DOTS_COLORS.tealBtnBg};
  color: ${DOTS_COLORS.tealBtnInk};
  border: 2px solid ${DOTS_COLORS.tealBtnShadow};
  box-shadow: 0 3px 0 ${DOTS_COLORS.tealBtnShadow};
}
[data-dab-root] .dab-teal-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-dab-root] .dab-secondary-btn {
  background-color: ${DOTS_COLORS.btnBg};
  color: ${DOTS_COLORS.btnInk};
  border: 2px solid ${DOTS_COLORS.btnBorder};
  box-shadow: 0 2px 0 ${DOTS_COLORS.frameShadow};
}
[data-dab-root] .dab-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-dab-root] .dab-secondary-btn:disabled {
  background-color: ${DOTS_COLORS.btnDisabledBg};
  color: ${DOTS_COLORS.btnDisabledInk};
  border: 2px dashed ${DOTS_COLORS.btnDisabledBorder};
  box-shadow: none;
  cursor: not-allowed;
}
[data-dab-root] [data-overlay-shield="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-dab-root] [data-testid^="dab-result-"] {
  background-color: ${DOTS_COLORS.overlayBackdrop};
}
[data-dab-root] [data-testid^="dab-result-"] [data-overlay-panel] {
  max-width: min(94%, 332px);
  width: 100%;
  padding: 0.625rem 0.875rem;
  gap: 0.375rem;
}
[data-dab-root] [data-testid^="dab-result-"] [data-overlay-panel] > p:first-child {
  font-size: 1.25rem;
  line-height: 1.1;
}
`

// ── Flat Garden SVG Icons (0 OS emojis) ──────────────────────────────────────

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
        d="M9 7L4 12l5 5M5 12h9a6 6 0 1 1 0 12h-1"
        stroke="currentColor"
        strokeWidth="2.3"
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

/** P1 dual-encoded emblem: botanical leaf/diamond. */
function LeafMark({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path d="M8 1.4L14.2 8L8 14.6L1.8 8L8 1.4Z" />
    </svg>
  )
}

/** P2 dual-encoded emblem: 4-point garden star/cross. */
function StarMark({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path d="M8 1.2L9.9 6.1L14.8 8L9.9 9.9L8 14.8L6.1 9.9L1.2 8L6.1 6.1L8 1.2Z" />
    </svg>
  )
}

function blurOnPointer(e: ReactMouseEvent<HTMLButtonElement>) {
  if (e.detail > 0) e.currentTarget.blur()
}

export function GameDotsAndBoxes({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성.
  const [session, setSession] = useState<GardenSession | null>(() => createGardenSession(DEFAULT_BOARD_SIZE))
  const [record, setRecord] = useState<WinRecord>(EMPTY_RECORD)
  const [mode, setMode] = useState<GameMode>(DEFAULT_MODE)
  const [difficulty, setDifficulty] = useState<GardenDifficulty>(DEFAULT_DIFFICULTY)
  const [boardSize, setBoardSize] = useState<BoardSizeId>(DEFAULT_BOARD_SIZE)
  const [thinking, setThinking] = useState(false)
  const [historyLen, setHistoryLen] = useState(0)
  const [callout, setCallout] = useState<ComboCallout | null>(null)
  const [capturePop, setCapturePop] = useState<BoardCapturePop | null>(null)
  const [focusedEdge, setFocusedEdge] = useState<Edge>({ type: 'h', r: 0, c: 0 })
  const [viewingBoard, setViewingBoard] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [tabHidden, setTabHidden] = useState(false)
  const [overlayShielded, setOverlayShielded] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  useIdleWarm(warm, !muted && session !== null)

  const boardRef = useRef<HTMLDivElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmYesBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)

  const sessionRef = useRef<GardenSession | null>(null)
  const historyRef = useRef<GardenSession[]>([])
  const recordRef = useRef<WinRecord>(EMPTY_RECORD)
  const modeRef = useRef<GameMode>(DEFAULT_MODE)
  const difficultyRef = useRef<GardenDifficulty>(DEFAULT_DIFFICULTY)
  const boardSizeRef = useRef<BoardSizeId>(DEFAULT_BOARD_SIZE)
  const thinkingRef = useRef(false)
  const resolvedRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const calloutTimerRef = useRef<number | null>(null)
  const calloutSeqRef = useRef(0)
  const capturePopTimerRef = useRef<number | null>(null)
  const capturePopSeqRef = useRef(0)
  const overlayShieldTimerRef = useRef<number | null>(null)
  const endedAtRef = useRef<number>(-Infinity)
  const activePointerRef = useRef<{ id: number; key: string } | null>(null)
  const lastPointerActionAtRef = useRef<number>(-Infinity)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const tabHiddenRef = useRef(false)
  const cpuStepWasChainRef = useRef(false)

  pendingConfirmRef.current = pendingConfirm
  tabHiddenRef.current = tabHidden

  const commitSession = useCallback((next: GardenSession) => {
    sessionRef.current = next
    setSession(next)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearCallout = useCallback(() => {
    if (calloutTimerRef.current !== null) {
      window.clearTimeout(calloutTimerRef.current)
      calloutTimerRef.current = null
    }
    setCallout(null)
  }, [])

  const clearCapturePop = useCallback(() => {
    if (capturePopTimerRef.current !== null) {
      window.clearTimeout(capturePopTimerRef.current)
      capturePopTimerRef.current = null
    }
    setCapturePop(null)
  }, [])

  const clearOverlayShield = useCallback(() => {
    if (overlayShieldTimerRef.current !== null) {
      window.clearTimeout(overlayShieldTimerRef.current)
      overlayShieldTimerRef.current = null
    }
    setOverlayShielded(false)
  }, [])

  const showCallout = useCallback((text: string, actor: Player) => {
    if (calloutTimerRef.current !== null) window.clearTimeout(calloutTimerRef.current)
    const seq = ++calloutSeqRef.current
    setCallout({ text, actor, seq })
    calloutTimerRef.current = window.setTimeout(() => {
      calloutTimerRef.current = null
      setCallout(null)
    }, COMBO_FLASH_MS)
  }, [])

  const showCapturePop = useCallback(
    (count: number, actor: Player, boxes: ReadonlyArray<readonly [number, number]>, boxesPerSide: number) => {
      const center = computeCaptureCenterPct(boxes, boxesPerSide)
      if (!center) return
      if (capturePopTimerRef.current !== null) window.clearTimeout(capturePopTimerRef.current)
      const seq = ++capturePopSeqRef.current
      setCapturePop({ count, actor, xPct: center.xPct, yPct: center.yPct, seq })
      capturePopTimerRef.current = window.setTimeout(
        () => {
          capturePopTimerRef.current = null
          setCapturePop(null)
        },
        reducedRef.current ? CAPTURE_POP_REDUCED_MS : CAPTURE_POP_MS,
      )
    },
    [reducedRef],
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

  // Apply end-of-game side effects (sound + record) exactly once.
  const resolve = useCallback(
    (s: GameState): boolean => {
      if (!isOver(s)) return false
      if (resolvedRef.current) return true
      resolvedRef.current = true
      const win = winner(s)
      if (modeRef.current === '2p') {
        play(win?.player === null ? 'match' : 'win')
        return true
      }
      if (win?.player === YOU) {
        play('win')
        bumpRecord('w')
      } else if (win?.player === CPU) {
        play('lose')
        bumpRecord('l')
      } else {
        play('match')
        bumpRecord('d')
      }
      recordResult(storageKey.replace(/^best:/, ''), { won: win?.player === YOU })
      return true
    },
    [bumpRecord, play, storageKey],
  )

  // Draw a single edge; returns whether it moved, ended, and how many boxes were claimed.
  const doDraw = useCallback(
    (edge: Edge): { moved: boolean; over: boolean; claimed: number } => {
      const cur = sessionRef.current
      if (!cur) return { moved: false, over: false, claimed: 0 }
      const actor = cur.state.current
      const next = applyGardenMove(cur, edge)
      if (next === cur) return { moved: false, over: false, claimed: 0 }

      historyRef.current = pushHistory(historyRef.current, cur)
      setHistoryLen(historyRef.current.length)

      const claimed = next.lastCapturedBoxes.length
      play(claimed > 0 ? 'eat' : 'move')

      const finished = resolve(next.state)
      commitSession(next)

      if (finished) {
        clearCallout()
        clearCapturePop()
      } else if (claimed > 0) {
        showCapturePop(claimed, actor, next.lastCapturedBoxes, next.state.dots - 1)
        const isCpuMode = modeRef.current === 'cpu'
        const actorLabel = isCpuMode
          ? actor === YOU
            ? 'You'
            : 'CPU'
          : actor === YOU
            ? 'Player 1'
            : 'Player 2'
        if (next.currentChain >= 2) {
          const msg =
            isCpuMode && actor === CPU
              ? `CPU ${next.currentChain}× CHAIN! (${next.currentChain} boxes)`
              : `${next.currentChain}× CHAIN! ${actorLabel === 'You' ? 'Extra turn!' : `${actorLabel} goes again!`}`
          showCallout(msg, actor)
        } else {
          const msg =
            isCpuMode && actor === CPU
              ? `CPU captured ${claimed} ${claimed === 1 ? 'box' : 'boxes'}!`
              : `+${claimed} · ${actorLabel === 'You' ? 'Extra turn!' : `${actorLabel} goes again!`}`
          showCallout(msg, actor)
        }
      }

      return { moved: true, over: finished, claimed }
    },
    [clearCallout, clearCapturePop, commitSession, play, resolve, showCallout, showCapturePop],
  )

  // Run the computer's turn sequentially (250ms chain beat) with pause/resume safety.
  const scheduleCpu = useCallback(
    (isChainContinuation: boolean) => {
      clearTimer()
      cpuStepWasChainRef.current = isChainContinuation
      if (pendingConfirmRef.current || tabHiddenRef.current) return
      const delay = reducedRef.current
        ? CPU_DELAY_REDUCED_MS
        : isChainContinuation
          ? CPU_CHAIN_DELAY_MS
          : CPU_FIRST_DELAY_MS

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (pendingConfirmRef.current || tabHiddenRef.current) return
        const cur = sessionRef.current
        if (!cur || modeRef.current !== 'cpu' || cur.state.current !== CPU || isOver(cur.state)) {
          thinkingRef.current = false
          setThinking(false)
          return
        }
        const edge = gardenAiMove(cur.state, difficultyRef.current, Math.random)
        if (!edge) {
          thinkingRef.current = false
          setThinking(false)
          return
        }
        doDraw(edge)
        const after = sessionRef.current
        if (after && modeRef.current === 'cpu' && after.state.current === CPU && !isOver(after.state)) {
          scheduleCpu(true)
        } else {
          thinkingRef.current = false
          setThinking(false)
        }
      }, delay)
    },
    [clearTimer, doDraw, reducedRef],
  )

  const onEdge = useCallback(
    (edge: Edge) => {
      const cur = sessionRef.current
      if (!cur || pendingConfirmRef.current) return
      if (modeRef.current === 'cpu' && (thinkingRef.current || cur.state.current !== YOU)) return
      if (isOver(cur.state) || !isLegal(cur.state, edge)) return
      const { moved, over } = doDraw(edge)
      if (!moved || over) return
      const after = sessionRef.current
      if (after && modeRef.current === 'cpu' && after.state.current === CPU) {
        thinkingRef.current = true
        setThinking(true)
        scheduleCpu(false)
      }
    },
    [doDraw, scheduleCpu],
  )

  const startFreshGame = useCallback(
    (sizeOverride?: BoardSizeId) => {
      const targetSize = sizeOverride ?? boardSizeRef.current
      clearTimer()
      clearCallout()
      clearCapturePop()
      clearOverlayShield()
      thinkingRef.current = false
      resolvedRef.current = false
      historyRef.current = []
      setHistoryLen(0)
      setThinking(false)
      setViewingBoard(false)
      setPendingConfirm(null)
      setFocusedEdge({ type: 'h', r: 0, c: 0 })
      commitSession(createGardenSession(targetSize))
    },
    [clearCallout, clearCapturePop, clearOverlayShield, clearTimer, commitSession],
  )

  const restart = useCallback(() => {
    startFreshGame()
  }, [startFreshGame])

  // Init on client + hydrate the wins record.
  useEffect(() => {
    restart()
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WinRecord>
        const loaded: WinRecord = {
          w: Number(parsed.w) || 0,
          l: Number(parsed.l) || 0,
          d: Number(parsed.d) || 0,
        }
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
      clearCallout()
      clearCapturePop()
      clearOverlayShield()
    }
  }, [clearCallout, clearCapturePop, clearOverlayShield])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  useEffect(() => {
    boardSizeRef.current = boardSize
  }, [boardSize])

  // Pause CPU timer when tab hides; resume cleanly on return.
  useEffect(() => {
    const syncVisibility = () => {
      const hidden = document.hidden
      tabHiddenRef.current = hidden
      setTabHidden(hidden)
    }
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    return () => document.removeEventListener('visibilitychange', syncVisibility)
  }, [])

  // Pause/resume CPU turn around UX#8 confirm modal and document visibility.
  useEffect(() => {
    if (pendingConfirm || tabHidden) {
      clearTimer()
      return
    }
    const cur = sessionRef.current
    if (
      cur &&
      modeRef.current === 'cpu' &&
      cur.state.current === CPU &&
      !isOver(cur.state) &&
      thinkingRef.current
    ) {
      scheduleCpu(cpuStepWasChainRef.current)
    }
  }, [pendingConfirm, tabHidden, clearTimer, scheduleCpu])

  const state = session?.state ?? null
  const win = useMemo(() => (state ? winner(state) : null), [state])
  const over = Boolean(win)

  // Activate 400ms pointer-events overlay shield and clear transient callouts/confirm on game over.
  useEffect(() => {
    if (!over) {
      clearOverlayShield()
      return
    }
    clearCallout()
    clearCapturePop()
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
  }, [over, clearCallout, clearCapturePop, clearOverlayShield])

  // Focus "Keep playing" whenever UX#8 confirmation dialog opens.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
  }, [pendingConfirm])

  const showOverlay = over && !viewingBoard

  // Blur board edge focus when overlay appears so arrow keys do not leak behind it.
  useEffect(() => {
    if (!showOverlay) return
    const active = document.activeElement
    if (active instanceof HTMLElement && boardRef.current?.contains(active)) {
      active.blur()
    }
  }, [showOverlay])

  // ── Undo handler ───────────────────────────────────────────────────────────
  const canUndo = Boolean(session && !over && !thinking && !pendingConfirm && historyLen > 0)

  const handleUndo = useCallback(() => {
    const cur = sessionRef.current
    if (!cur || isOver(cur.state) || thinkingRef.current || pendingConfirmRef.current) return
    const popped = popUndoTarget(historyRef.current, modeRef.current)
    if (!popped) return
    clearTimer()
    clearCallout()
    clearCapturePop()
    historyRef.current = popped.remaining
    setHistoryLen(popped.remaining.length)
    play('flip')
    commitSession(popped.target)
  }, [clearCallout, clearCapturePop, clearTimer, commitSession, play])

  // ── UX #8 Guarded Actions (New / Mode / Difficulty / Size) ─────────────────
  const needsConfirm = Boolean(session && session.moveCount > 0 && !over)

  const openConfirm = useCallback((action: NonNullable<PendingConfirm>, trigger?: HTMLElement | null) => {
    confirmTriggerRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    setPendingConfirm(action)
  }, [])

  const applyPendingAction = useCallback(
    (action: NonNullable<PendingConfirm>) => {
      if (action.kind === 'new') {
        startFreshGame()
        return
      }
      if (action.kind === 'mode') {
        modeRef.current = action.mode
        setMode(action.mode)
        startFreshGame()
        return
      }
      if (action.kind === 'difficulty') {
        difficultyRef.current = action.difficulty
        setDifficulty(action.difficulty)
        startFreshGame()
        return
      }
      if (action.kind === 'size') {
        boardSizeRef.current = action.size
        setBoardSize(action.size)
        startFreshGame(action.size)
      }
    },
    [startFreshGame],
  )

  const requestAction = useCallback(
    (action: NonNullable<PendingConfirm>, trigger?: HTMLElement | null) => {
      if (action.kind === 'mode' && action.mode === modeRef.current) return
      if (action.kind === 'difficulty' && action.difficulty === difficultyRef.current) return
      if (action.kind === 'size' && action.size === boardSizeRef.current) return
      if (needsConfirm) {
        openConfirm(action, trigger)
        return
      }
      applyPendingAction(action)
    },
    [applyPendingAction, needsConfirm, openConfirm],
  )

  const cancelPending = useCallback(() => {
    const trigger = confirmTriggerRef.current
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        if (trigger.isConnected) trigger.focus()
      }, 0)
    }
  }, [])

  const confirmPending = useCallback(() => {
    const action = pendingConfirmRef.current
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (action) applyPendingAction(action)
  }, [applyPendingAction])

  // ── Global keyboard shortcuts (U/Z undo, R restart, Escape cancel) ─────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return

      if (e.key === 'Escape' && pendingConfirmRef.current) {
        e.preventDefault()
        cancelPending()
        return
      }

      if (pendingConfirmRef.current) return

      if (e.key === 'u' || e.key === 'U' || e.key === 'z' || e.key === 'Z') {
        if (!over && !thinkingRef.current && historyRef.current.length > 0) {
          e.preventDefault()
          handleUndo()
        }
        return
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        requestAction({ kind: 'new' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelPending, handleUndo, over, requestAction])

  // ── Pointer & compat-click guards for edges ────────────────────────────────
  const handleEdgePointerDown = useCallback((e: ReactPointerEvent<HTMLButtonElement>, key: string) => {
    if (e.button !== 0) return
    activePointerRef.current = { id: e.pointerId, key }
  }, [])

  const handleEdgePointerCancel = useCallback(() => {
    activePointerRef.current = null
  }, [])

  const handleEdgePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, edge: Edge, key: string) => {
      if (e.button !== 0) return
      const active = activePointerRef.current
      activePointerRef.current = null
      if (!active || active.id !== e.pointerId || active.key !== key) return
      lastPointerActionAtRef.current = Date.now()
      e.currentTarget.blur()
      onEdge(edge)
    },
    [onEdge],
  )

  const handleEdgeClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>, edge: Edge) => {
      if (e.detail > 0 && Date.now() - lastPointerActionAtRef.current < POINTER_COMPAT_CLICK_MS) {
        return
      }
      if (e.detail > 0) e.currentTarget.blur()
      onEdge(edge)
    },
    [onEdge],
  )

  const handleEdgeKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>, edge: Edge) => {
      if (!sessionRef.current || pendingConfirmRef.current || showOverlay) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onEdge(edge)
        return
      }
      const next = stepEdge(sessionRef.current.state.dots, edge, e.key)
      if (!next) return
      e.preventDefault()
      setFocusedEdge(next)
      const btn = boardRef.current?.querySelector<HTMLButtonElement>(`button[data-edge="${edgeKey(next)}"]`)
      btn?.focus()
    },
    [onEdge, showOverlay],
  )

  // ── Overlay button guards (400ms pointer shield; AT detail === 0 passes) ───
  const isShieldedPointerClick = (e: ReactMouseEvent<HTMLButtonElement>): boolean =>
    e.detail > 0 && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS

  const onOverlayPlayAgain = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (isShieldedPointerClick(e)) return
    blurOnPointer(e)
    startFreshGame()
  }

  const onOverlayViewBoard = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (isShieldedPointerClick(e)) return
    blurOnPointer(e)
    setViewingBoard(true)
  }

  const onOverlayStepUp = (e: ReactMouseEvent<HTMLButtonElement>, nextDiff: GardenDifficulty) => {
    if (isShieldedPointerClick(e)) return
    blurOnPointer(e)
    difficultyRef.current = nextDiff
    setDifficulty(nextDiff)
    startFreshGame()
  }

  // ── Derived HUD & Banner State ─────────────────────────────────────────────
  const p1Score = state ? state.scores[YOU] : 0
  const p2Score = state ? state.scores[CPU] : 0
  const p1Label = mode === '2p' ? 'P1' : 'You'
  const p2Label = mode === '2p' ? 'P2' : 'CPU'
  const wldValue = `${record.w}-${record.l}-${record.d}`

  const stats = [
    { label: p1Label, value: p1Score, testId: 'dab-you-score' },
    { label: p2Label, value: p2Score, testId: 'dab-cpu-score' },
    { label: 'W-L-D', value: wldValue, testId: 'dab-wld' },
  ]

  const headerActions = (
    <button
      type="button"
      data-testid="dab-mute-btn"
      onClick={(e) => {
        blurOnPointer(e)
        toggleMuted()
      }}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="btn-press dab-focus inline-flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
    >
      <SoundIcon muted={muted} />
    </button>
  )

  if (!session || !state) {
    return (
      <div data-dab-root className="w-full">
        <style>{DAB_STYLE}</style>
        <GameShell
          compactHeader
          readableLabels
          maxWidthClassName="max-w-[780px]"
          stats={stats}
          headerActions={headerActions}
          onNewGame={() => {}}
          newGameLabel="New"
          newGameDisabled
          newGameVariant="ghost"
          muted={muted}
          onToggleMute={toggleMuted}
        >
          <div
            className="mx-auto aspect-square w-full max-w-[356px] rounded-2xl border-2"
            style={{
              backgroundColor: DOTS_COLORS.frameBg,
              borderColor: DOTS_COLORS.frameBorder,
            }}
            data-testid="dab-loading"
          />
        </GameShell>
      </div>
    )
  }

  const dots = state.dots
  const boxesPerSide = dots - 1
  const lastEdgeKey = session.lastEdge ? edgeKey(session.lastEdge) : null
  const activePlayer: Player = state.current
  const canInteractBoard = !over && !pendingConfirm && !showOverlay && (mode === '2p' || (!thinking && activePlayer === YOU))
  const edgesLeft = remainingEdgeCount(state)
  const focusedKey = edgeKey(focusedEdge)

  const banner: { text: string; bg: string; border: string; ink: string; urgent: boolean; actor: Player | null } =
    over
      ? {
          text: formatGameOverSummary(win?.player ?? null, [p1Score, p2Score], mode),
          bg:
            win?.player === YOU
              ? DOTS_COLORS.turnP1Bg
              : win?.player === CPU
                ? DOTS_COLORS.turnP2Bg
                : DOTS_COLORS.turnNeutralBg,
          border:
            win?.player === YOU
              ? DOTS_COLORS.turnP1Border
              : win?.player === CPU
                ? DOTS_COLORS.turnP2Border
                : DOTS_COLORS.turnNeutralBorder,
          ink:
            win?.player === YOU
              ? DOTS_COLORS.turnP1Ink
              : win?.player === CPU
                ? DOTS_COLORS.turnP2Ink
                : DOTS_COLORS.turnNeutralInk,
          urgent: false,
          actor: win?.player ?? null,
        }
      : callout
        ? {
            text: callout.text,
            bg: callout.actor === YOU ? DOTS_COLORS.comboBg : DOTS_COLORS.comboCpuBg,
            border: callout.actor === YOU ? DOTS_COLORS.comboBg : DOTS_COLORS.comboCpuBg,
            ink: callout.actor === YOU ? DOTS_COLORS.comboInk : DOTS_COLORS.comboCpuInk,
            urgent: true,
            actor: callout.actor,
          }
        : mode === 'cpu' && (thinking || activePlayer === CPU)
          ? {
              text: 'CPU thinking…',
              bg: DOTS_COLORS.turnP2Bg,
              border: DOTS_COLORS.turnP2Border,
              ink: DOTS_COLORS.turnP2Ink,
              urgent: false,
              actor: CPU,
            }
          : activePlayer === YOU
            ? {
                text:
                  mode === '2p'
                    ? `Player 1's turn · ${edgesLeft} lines left`
                    : `Your turn · Draw a line (${edgesLeft} left)`,
                bg: DOTS_COLORS.turnP1Bg,
                border: DOTS_COLORS.turnP1Border,
                ink: DOTS_COLORS.turnP1Ink,
                urgent: false,
                actor: YOU,
              }
            : {
                text: `Player 2's turn · ${edgesLeft} lines left`,
                bg: DOTS_COLORS.turnP2Bg,
                border: DOTS_COLORS.turnP2Border,
                ink: DOTS_COLORS.turnP2Ink,
                urgent: false,
                actor: CPU,
              }

  const confirmTitle =
    pendingConfirm?.kind === 'new'
      ? 'Start a fresh notebook board?'
      : pendingConfirm?.kind === 'mode'
        ? `Switch to ${pendingConfirm.mode === '2p' ? '2P Pass & Play' : 'vs CPU'}?`
        : pendingConfirm?.kind === 'difficulty'
          ? `Switch CPU to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}?`
          : pendingConfirm?.kind === 'size'
            ? `Switch board to ${BOARD_SIZE_MAP[pendingConfirm.size].shortLabel}?`
            : ''

  const confirmYesLabel =
    pendingConfirm?.kind === 'new'
      ? 'New board'
      : pendingConfirm?.kind === 'mode'
        ? pendingConfirm.mode === '2p'
          ? 'Play 2P'
          : 'Play vs CPU'
        : pendingConfirm?.kind === 'difficulty'
          ? `Play ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}`
          : pendingConfirm?.kind === 'size'
            ? `Use ${BOARD_SIZE_MAP[pendingConfirm.size].shortLabel}`
            : 'Confirm'

  const notebookFrameStyle: CSSProperties = {
    backgroundColor: DOTS_COLORS.frameBg,
    border: `2.5px solid ${DOTS_COLORS.frameBorder}`,
    boxShadow: `0 4px 0 ${DOTS_COLORS.frameShadow}`,
  }

  const nextTier = mode === 'cpu' && win?.player === YOU ? DIFFICULTY_CONFIGS[difficulty].nextTier : null
  const yourBestChain = session.bestChain[YOU]
  const oppBestChain = session.bestChain[CPU]
  const setupSummary =
    mode === '2p'
      ? `${BOARD_SIZE_MAP[boardSize].shortLabel} · 2P`
      : `${BOARD_SIZE_MAP[boardSize].shortLabel} · ${DIFFICULTY_CONFIGS[difficulty].label}`

  // Helper to render one horizontal or vertical edge button with 44px Voronoi hit slab
  const renderEdgeButton = (edge: Edge) => {
    const key = edgeKey(edge)
    const drawn = isDrawn(state, edge)
    const owner = session.edgeOwners[key]
    const horizontal = edge.type === 'h'
    const clickable = canInteractBoard && !drawn
    const isLast = drawn && lastEdgeKey === key
    const isFocusedTarget = focusedKey === key

    const posStyle: CSSProperties = horizontal
      ? {
          left: `${(edge.c / boxesPerSide) * 100}%`,
          width: `${(1 / boxesPerSide) * 100}%`,
          top: `calc(${(edge.r / boxesPerSide) * 100}% - 22px)`,
          height: '44px',
        }
      : {
          top: `${(edge.r / boxesPerSide) * 100}%`,
          height: `${(1 / boxesPerSide) * 100}%`,
          left: `calc(${(edge.c / boxesPerSide) * 100}% - 22px)`,
          width: '44px',
        }

    const strokeColor = owner === CPU ? DOTS_COLORS.p2Line : DOTS_COLORS.p1Line
    const previewColor = activePlayer === CPU ? DOTS_COLORS.guideEdgeHoverP2 : DOTS_COLORS.guideEdgeHoverP1
    const ariaLabel = formatEdgeAriaLabel(edge, state, session.edgeOwners, mode)

    return (
      <button
        key={key}
        type="button"
        data-edge={key}
        data-drawn={drawn ? 'true' : 'false'}
        data-owner={drawn && owner !== undefined ? String(owner) : undefined}
        data-last-edge={isLast ? 'true' : undefined}
        tabIndex={isFocusedTarget ? 0 : -1}
        aria-label={ariaLabel}
        aria-disabled={!clickable ? 'true' : undefined}
        onFocus={() => setFocusedEdge(edge)}
        onPointerDown={(e) => handleEdgePointerDown(e, key)}
        onPointerCancel={handleEdgePointerCancel}
        onPointerUp={(e) => handleEdgePointerUp(e, edge, key)}
        onClick={(e) => handleEdgeClick(e, edge)}
        onKeyDown={(e) => handleEdgeKeyDown(e, edge)}
        className={`dab-edge-btn btn-press ${horizontal ? 'dab-edge-h' : 'dab-edge-v'} absolute z-[2] flex items-center justify-center transition-opacity ${
          clickable ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={posStyle}
      >
        {/* Undrawn high-contrast guide dashed line (symmetric & centered) OR drawn dual-encoded owner stroke */}
        {!drawn ? (
          <>
            <span
              aria-hidden="true"
              data-edge-guide="true"
              className="pointer-events-none relative z-[1] block rounded-full"
              style={
                horizontal
                  ? {
                      width: 'calc(100% - 18px)',
                      height: '2px',
                      backgroundImage: `repeating-linear-gradient(to right, ${DOTS_COLORS.guideEdge} 0 4px, transparent 4px 10px)`,
                      backgroundPosition: 'center',
                    }
                  : {
                      height: 'calc(100% - 18px)',
                      width: '2px',
                      backgroundImage: `repeating-linear-gradient(to bottom, ${DOTS_COLORS.guideEdge} 0 4px, transparent 4px 10px)`,
                      backgroundPosition: 'center',
                    }
              }
            />
            {clickable && (
              <span
                aria-hidden="true"
                className="dab-edge-preview pointer-events-none absolute z-[2] rounded-full opacity-0 transition-opacity duration-100"
                style={
                  horizontal
                    ? {
                        width: 'calc(100% - 12px)',
                        height: '6px',
                        backgroundColor: previewColor,
                      }
                    : {
                        height: 'calc(100% - 12px)',
                        width: '6px',
                        backgroundColor: previewColor,
                      }
                }
              />
            )}
          </>
        ) : (
          <span
            aria-hidden="true"
            data-edge-stroke="true"
            className="pointer-events-none relative z-[1] flex items-center justify-center rounded-full"
            style={
              horizontal
                ? {
                    width: 'calc(100% - 8px)',
                    height: boardSize === '5x5' ? '6px' : '7px',
                    backgroundColor: strokeColor,
                    outline: isLast ? `2.5px solid ${DOTS_COLORS.lastMoveRing}` : undefined,
                    outlineOffset: isLast ? '2px' : undefined,
                    animation: isLast && !reduced ? 'dab-edge-in 200ms ease-out both' : undefined,
                  }
                : {
                    height: 'calc(100% - 8px)',
                    width: boardSize === '5x5' ? '6px' : '7px',
                    backgroundColor: strokeColor,
                    outline: isLast ? `2.5px solid ${DOTS_COLORS.lastMoveRing}` : undefined,
                    outlineOffset: isLast ? '2px' : undefined,
                    animation: isLast && !reduced ? 'dab-edge-in 200ms ease-out both' : undefined,
                  }
            }
          >
            {/* P2 subtle inner dash motif for grayscale/CVD pattern redundancy */}
            {owner === CPU && (
              <span
                aria-hidden="true"
                className="pointer-events-none block"
                style={
                  horizontal
                    ? {
                        width: 'calc(100% - 12px)',
                        height: '0px',
                        borderTop: `2px dotted ${DOTS_COLORS.p2LineStripe}`,
                      }
                    : {
                        height: 'calc(100% - 12px)',
                        width: '0px',
                        borderLeft: `2px dotted ${DOTS_COLORS.p2LineStripe}`,
                      }
                }
              />
            )}
            {/* Crisp center marker on the most recently drawn edge */}
            {isLast && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute flex h-3 w-3 items-center justify-center rounded-full"
                style={{
                  backgroundColor: DOTS_COLORS.lastMoveBadgeBg,
                  animation: reduced ? undefined : 'dab-last-pulse 1.6s ease-in-out infinite',
                }}
              >
                <span
                  className="block h-1 w-1 rounded-full"
                  style={{ backgroundColor: DOTS_COLORS.lastMoveBadgeInk }}
                />
              </span>
            )}
          </span>
        )}

        {/* Dual-contrast focus halo painted ABOVE stroke/isLast outline and strictly outside isLast outline bounds */}
        <span
          aria-hidden="true"
          data-edge-focus="true"
          className={`dab-edge-focus pointer-events-none absolute z-[5] rounded-full ${
            horizontal ? 'inset-x-[12px] top-[9px] bottom-[9px]' : 'inset-y-[12px] left-[9px] right-[9px]'
          }`}
        />
      </button>
    )
  }

  // Build all boxes, horizontal edges, vertical edges, and espresso peg dots
  const boxNodes: React.ReactNode[] = []
  for (let br = 0; br < boxesPerSide; br++) {
    for (let bc = 0; bc < boxesPerSide; bc++) {
      const boxOwner = state.owner[br][bc]
      const isP1 = boxOwner === YOU
      const initial = mode === '2p' ? (isP1 ? 'P1' : 'P2') : isP1 ? 'Y' : 'C'
      const markSize = boardSize === '5x5' ? 9 : boardSize === '3x3' ? 14 : 11
      const initialClass =
        boardSize === '5x5'
          ? 'text-[11px] font-black leading-none'
          : boardSize === '3x3'
            ? 'text-lg font-black leading-none'
            : 'text-sm font-black leading-none'

      boxNodes.push(
        <div
          key={`b-${br}-${bc}`}
          data-testid={`dab-cell-${br}-${bc}`}
          className="pointer-events-none absolute z-[1]"
          style={{
            left: `${(bc / boxesPerSide) * 100}%`,
            top: `${(br / boxesPerSide) * 100}%`,
            width: `${(1 / boxesPerSide) * 100}%`,
            height: `${(1 / boxesPerSide) * 100}%`,
            padding: boardSize === '5x5' ? '5px' : '6px',
          }}
        >
          {boxOwner !== null && (
            <div
              data-testid={`dab-box-${br}-${bc}`}
              data-owner={String(boxOwner)}
              className="flex aspect-square h-full w-full flex-col items-center justify-center gap-0.5 rounded-lg"
              style={{
                backgroundColor: isP1 ? DOTS_COLORS.p1BoxBg : DOTS_COLORS.p2BoxBg,
                border: `2px solid ${isP1 ? DOTS_COLORS.p1BoxBorder : DOTS_COLORS.p2BoxBorder}`,
                color: isP1 ? DOTS_COLORS.p1BoxInk : DOTS_COLORS.p2BoxInk,
                animation: reduced ? undefined : 'dab-box-pop 280ms cubic-bezier(0.34,1.3,0.64,1) both',
              }}
            >
              <span className={initialClass}>{initial}</span>
              {isP1 ? <LeafMark size={markSize} /> : <StarMark size={markSize} />}
            </div>
          )}
        </div>,
      )
    }
  }

  const edgeNodes: React.ReactNode[] = []
  for (let r = 0; r < dots; r++) {
    for (let c = 0; c < dots - 1; c++) {
      edgeNodes.push(renderEdgeButton({ type: 'h', r, c }))
    }
  }
  for (let r = 0; r < dots - 1; r++) {
    for (let c = 0; c < dots; c++) {
      edgeNodes.push(renderEdgeButton({ type: 'v', r, c }))
    }
  }

  const dotNodes: React.ReactNode[] = []
  const dotSizeClass = boardSize === '5x5' ? 'h-2.5 w-2.5' : 'h-3 w-3'
  for (let r = 0; r < dots; r++) {
    for (let c = 0; c < dots; c++) {
      dotNodes.push(
        <span
          key={`d-${r}-${c}`}
          aria-hidden="true"
          className={`pointer-events-none absolute z-[4] -translate-x-1/2 -translate-y-1/2 rounded-full ${dotSizeClass}`}
          style={{
            left: `${(c / boxesPerSide) * 100}%`,
            top: `${(r / boxesPerSide) * 100}%`,
            backgroundColor: DOTS_COLORS.dotPeg,
            boxShadow: `0 0 0 2px ${DOTS_COLORS.dotRing}`,
          }}
        />,
      )
    }
  }

  const overlayTitle =
    win?.player === YOU
      ? mode === '2p'
        ? 'Player 1 wins!'
        : 'You win!'
      : win?.player === CPU
        ? mode === '2p'
          ? 'Player 2 wins!'
          : 'CPU wins'
        : 'Tie game!'

  const overlayVariant: 'win' | 'lose' | 'draw' =
    win?.player === null ? 'draw' : win?.player === YOU || mode === '2p' ? 'win' : 'lose'

  const overlayTestId =
    win?.player === YOU ? 'dab-result-win' : win?.player === CPU ? 'dab-result-lose' : 'dab-result-tie'

  const overlaySubtitle =
    win?.player === null
      ? `Dead heat on ${setupSummary} — every box claimed.`
      : win?.player === YOU
        ? mode === '2p'
          ? `Player 1 claimed ${p1Score} boxes to ${p2Score}.`
          : `You outscored ${DIFFICULTY_CONFIGS[difficulty].label} CPU ${p1Score}–${p2Score}.`
        : mode === '2p'
          ? `Player 2 claimed ${p2Score} boxes to ${p1Score}.`
          : `${DIFFICULTY_CONFIGS[difficulty].label} CPU finished ahead ${p2Score}–${p1Score}.`

  return (
    <div data-dab-root data-mode={mode} data-difficulty={difficulty} data-size={boardSize} className="w-full">
      <style>{DAB_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[780px]"
        stats={stats}
        headerActions={headerActions}
        onNewGame={() => requestAction({ kind: 'new' })}
        newGameLabel="New"
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
      >
        <div className="anim-board-in flex flex-col gap-1.5 select-none sm:gap-2">
          {/* Fixed-height Status / Turn / Chain Banner (0px CLS) */}
          <div
            aria-live={banner.urgent ? 'assertive' : 'polite'}
            data-testid="dab-status-bar"
            className="flex h-9 items-center justify-center gap-2 overflow-hidden rounded-xl border-2 px-3 text-center text-xs font-extrabold sm:text-[13px]"
            style={{
              backgroundColor: banner.bg,
              borderColor: banner.border,
              color: banner.ink,
            }}
          >
            {banner.actor !== null && (
              <span aria-hidden="true" className="inline-flex shrink-0 items-center">
                {banner.actor === YOU ? <LeafMark size={12} /> : <StarMark size={12} />}
              </span>
            )}
            <span
              key={callout ? `c-${callout.seq}` : banner.text}
              className="truncate"
              style={reduced ? undefined : { animation: 'dab-banner-in 180ms ease-out both' }}
            >
              {banner.text}
            </span>
          </div>

          {/* Post-Game Review Bar when viewing finished board */}
          {over && viewingBoard && (
            <div
              data-testid="dab-review-bar"
              className="flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1.5"
              style={{
                backgroundColor: DOTS_COLORS.panelBg,
                borderColor: DOTS_COLORS.panelBorder,
              }}
            >
              <button
                type="button"
                data-testid="dab-show-result-btn"
                onClick={(e) => {
                  blurOnPointer(e)
                  setViewingBoard(false)
                }}
                className="btn-press dab-focus dab-secondary-btn inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-colors"
              >
                <EyeIcon />
                <span>Show result</span>
              </button>
              <button
                type="button"
                data-testid="dab-review-again-btn"
                onClick={(e) => {
                  blurOnPointer(e)
                  startFreshGame()
                }}
                className="btn-press dab-focus dab-primary-btn inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-extrabold transition-colors"
              >
                Play again
              </button>
            </div>
          )}

          {/* Mobile 1-line Core Rule + Y/C Dual-Encoded Legend (0px fold clip on 360×740) */}
          <div
            data-testid="dab-mobile-legend"
            className="mx-auto flex h-6 w-full max-w-[324px] items-center justify-between gap-2 rounded-lg border px-2 text-[11px] font-bold min-[390px]:max-w-[358px] sm:max-w-[408px] lg:hidden"
            style={{
              backgroundColor: DOTS_COLORS.panelBg,
              borderColor: DOTS_COLORS.boardRule,
              color: DOTS_COLORS.inkSoft,
            }}
          >
            <span className="truncate">{CORE_RULE_HINT}</span>
            <span className="inline-flex shrink-0 items-center gap-2 font-extrabold">
              <span className="inline-flex items-center gap-0.5" style={{ color: DOTS_COLORS.p1BoxInk }}>
                <LeafMark size={10} />
                <span>{mode === '2p' ? 'P1' : 'Y'}</span>
              </span>
              <span className="inline-flex items-center gap-0.5" style={{ color: DOTS_COLORS.p2BoxInk }}>
                <StarMark size={10} />
                <span>{mode === '2p' ? 'P2' : 'C'}</span>
              </span>
            </span>
          </div>

          {/* Main Arena: Left Notebook Paper Board + Right Desktop Strategy Panel */}
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,432px)_minmax(0,1fr)] lg:items-start lg:gap-4">
            {/* Garden Notebook Paper Board Container */}
            <div className="relative mx-auto w-full max-w-[324px] min-[390px]:max-w-[358px] sm:max-w-[408px] lg:max-w-none">
              <div className="rounded-2xl p-1.5 sm:p-2" style={notebookFrameStyle}>
                <div
                  ref={boardRef}
                  data-testid="dab-board"
                  role="group"
                  aria-label={`Dots and Boxes ${BOARD_SIZE_MAP[boardSize].shortLabel} board`}
                  className="relative aspect-square w-full rounded-xl"
                  style={{
                    aspectRatio: '1 / 1',
                    backgroundColor: DOTS_COLORS.boardBg,
                    border: `1.5px solid ${DOTS_COLORS.boardRule}`,
                  }}
                >
                  {/* Inner playfield inset 22px so outer-edge 44px Voronoi touch slabs never clip */}
                  <div
                    data-testid="dab-playfield"
                    className="absolute inset-[22px]"
                    style={{ aspectRatio: '1 / 1' }}
                  >
                    {boxNodes}
                    {edgeNodes}
                    {dotNodes}
                    {capturePop && (
                      <span
                        key={capturePop.seq}
                        data-testid="dab-capture-pop"
                        data-actor={String(capturePop.actor)}
                        aria-hidden="true"
                        className="pointer-events-none absolute z-[6] inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-black leading-none tabular-nums"
                        style={{
                          left: `${capturePop.xPct}%`,
                          top: `${capturePop.yPct}%`,
                          transform: 'translate(-50%, -50%)',
                          backgroundColor: capturePop.actor === YOU ? DOTS_COLORS.comboBg : DOTS_COLORS.comboCpuBg,
                          color: capturePop.actor === YOU ? DOTS_COLORS.comboInk : DOTS_COLORS.comboCpuInk,
                          boxShadow: `0 0 0 2px ${DOTS_COLORS.boardBg}`,
                          animation: reduced ? undefined : 'dab-capture-float 850ms ease-out both',
                        }}
                      >
                        +{capturePop.count}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* UX #8 Mid-Game Confirmation Modal (role="dialog", Escape cancels, Tab trap & focus restore) */}
              {pendingConfirm && !over && (
                <div
                  data-testid="dab-confirm-backdrop"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) cancelPending()
                  }}
                  className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl p-3"
                  style={{ backgroundColor: DOTS_COLORS.confirmScrim }}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="dab-confirm-title"
                    data-testid="dab-confirm-dialog"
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
                      backgroundColor: DOTS_COLORS.confirmBg,
                      borderColor: DOTS_COLORS.confirmBorder,
                      color: DOTS_COLORS.confirmInk,
                      boxShadow: `0 5px 0 ${DOTS_COLORS.frameShadow}`,
                    }}
                  >
                    <p id="dab-confirm-title" className="text-sm font-extrabold tracking-tight sm:text-base">
                      {confirmTitle}
                    </p>
                    <p className="mt-1 text-xs font-semibold" style={{ color: DOTS_COLORS.inkSoft }}>
                      Your current boxes and lines will be reset.
                    </p>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="dab-confirm-cancel"
                        onClick={(e) => {
                          blurOnPointer(e)
                          cancelPending()
                        }}
                        className="btn-press dab-focus dab-secondary-btn min-h-11 whitespace-nowrap rounded-xl px-3 text-xs font-bold sm:text-sm"
                      >
                        Keep playing
                      </button>
                      <button
                        ref={confirmYesBtnRef}
                        type="button"
                        data-testid="dab-confirm-yes"
                        onClick={(e) => {
                          blurOnPointer(e)
                          confirmPending()
                        }}
                        className="btn-press dab-focus dab-primary-btn min-h-11 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold sm:text-sm"
                      >
                        {confirmYesLabel}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* End-Game Overlay (keepSeat => boardStretchPx === 0, 400ms pointer shield, draw variant for tie!) */}
              <div data-overlay-shield={overlayShielded ? 'true' : undefined}>
                <GameOverlay
                  show={showOverlay}
                  variant={overlayVariant}
                  tone="cozy"
                  compact
                  quietNext
                  keepSeat
                  title={overlayTitle}
                  testId={overlayTestId}
                >
                  <div className="flex w-full flex-col items-center gap-1.5">
                    <p className="text-xs font-bold leading-tight" style={{ color: DOTS_COLORS.inkSoft }}>
                      {overlaySubtitle}
                    </p>

                    <div
                      data-testid="dab-end-stats"
                      className="grid w-full grid-cols-[minmax(0,0.72fr)_minmax(0,1.26fr)_minmax(0,1.02fr)] gap-1.5"
                    >
                      <div
                        className="flex flex-col justify-center rounded-lg border px-1.5 py-0.5 text-center"
                        style={{
                          backgroundColor: DOTS_COLORS.overlayStatBg,
                          borderColor: DOTS_COLORS.overlayStatBorder,
                          color: DOTS_COLORS.inkDeep,
                        }}
                      >
                        <div className="text-[10px] font-bold uppercase leading-tight" style={{ color: DOTS_COLORS.inkSoft }}>
                          Score
                        </div>
                        <div className="text-sm font-extrabold leading-tight tabular-nums" data-testid="dab-end-score">
                          {p1Score}–{p2Score}
                        </div>
                      </div>
                      <div
                        className="flex flex-col justify-center rounded-lg border px-1.5 py-0.5 text-center"
                        style={{
                          backgroundColor: DOTS_COLORS.overlayStatBg,
                          borderColor: DOTS_COLORS.overlayStatBorder,
                          color: DOTS_COLORS.inkDeep,
                        }}
                      >
                        <div
                          className="text-[9.5px] font-bold uppercase tracking-tight leading-tight"
                          data-testid="dab-end-chain-label"
                          style={{ color: DOTS_COLORS.inkSoft }}
                        >
                          {mode === '2p' ? 'Best chain' : 'Your best chain'}
                        </div>
                        <div
                          className="text-xs font-extrabold leading-tight tabular-nums"
                          data-testid="dab-end-chain"
                          style={{ color: DOTS_COLORS.p1BoxInk }}
                        >
                          {mode === '2p' ? `P1 ×${yourBestChain}` : `×${yourBestChain}`}
                        </div>
                        <div
                          className="text-[10px] font-bold leading-tight tabular-nums"
                          data-testid="dab-end-opp-chain"
                          style={{ color: DOTS_COLORS.p2BoxInk }}
                        >
                          {mode === '2p' ? `P2 ×${oppBestChain}` : `CPU ×${oppBestChain}`}
                        </div>
                      </div>
                      <div
                        className="flex flex-col justify-center rounded-lg border px-1.5 py-0.5 text-center"
                        style={{
                          backgroundColor: DOTS_COLORS.overlayStatBg,
                          borderColor: DOTS_COLORS.overlayStatBorder,
                          color: DOTS_COLORS.inkDeep,
                        }}
                      >
                        <div className="text-[10px] font-bold uppercase leading-tight" style={{ color: DOTS_COLORS.inkSoft }}>
                          Board
                        </div>
                        <div className="truncate text-xs font-extrabold leading-tight" data-testid="dab-end-setup">
                          {setupSummary}
                        </div>
                      </div>
                    </div>

                    <div className="flex w-full items-center justify-center gap-1.5">
                      <button
                        type="button"
                        data-testid="dab-play-again-btn"
                        onClick={onOverlayPlayAgain}
                        className="btn-press dab-focus dab-primary-btn inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3 text-xs font-extrabold transition-colors sm:text-sm"
                      >
                        Play again
                      </button>
                      <button
                        type="button"
                        data-testid="dab-view-board-btn"
                        onClick={onOverlayViewBoard}
                        className="btn-press dab-focus dab-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
                      >
                        <EyeIcon />
                        <span>View board</span>
                      </button>
                    </div>

                    {nextTier && (
                      <button
                        type="button"
                        data-testid="dab-step-up-btn"
                        onClick={(e) => onOverlayStepUp(e, nextTier)}
                        className="btn-press dab-focus dab-teal-btn inline-flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Try {DIFFICULTY_CONFIGS[nextTier].label} ({DIFFICULTY_CONFIGS[nextTier].summary})
                      </button>
                    )}
                  </div>
                </GameOverlay>
              </div>
            </div>

            {/* ── Mobile Compact Controls (2 separated 44px rows, fits above 360×740 fold!) ── */}
            <div className="mx-auto flex w-full max-w-[324px] flex-col gap-1.5 min-[390px]:max-w-[358px] sm:max-w-[408px] lg:hidden">
              {/* Row 1: Two distinct segmented groups — Mode [CPU|2P] + Board Size [3×3|4×4|5×5] */}
              <div className="flex items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Game mode"
                  data-testid="dab-mobile-mode-group"
                  className="grid flex-[2] grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
                  style={{
                    backgroundColor: DOTS_COLORS.segmentTrackBg,
                    borderColor: DOTS_COLORS.segmentBorder,
                  }}
                >
                  {(['cpu', '2p'] as const).map((m) => {
                    const active = mode === m
                    return (
                      <button
                        key={m}
                        type="button"
                        data-testid={`dab-mobile-mode-${m}`}
                        aria-pressed={active}
                        aria-label={m === 'cpu' ? 'Play versus CPU' : 'Play 2 players pass and play'}
                        onClick={(e) => {
                          const t = e.currentTarget
                          blurOnPointer(e)
                          requestAction({ kind: 'mode', mode: m }, t)
                        }}
                        className="btn-press dab-focus flex h-11 items-center justify-center rounded-lg px-1 text-xs font-extrabold transition-colors"
                        style={{
                          backgroundColor: active ? DOTS_COLORS.segmentActiveBg : DOTS_COLORS.segmentInactiveBg,
                          color: active ? DOTS_COLORS.segmentActiveInk : DOTS_COLORS.segmentInactiveInk,
                          border: active
                            ? `2px solid ${DOTS_COLORS.segmentActiveBg}`
                            : `1.5px solid ${DOTS_COLORS.segmentBorder}`,
                        }}
                      >
                        {m === 'cpu' ? 'CPU' : '2P'}
                      </button>
                    )
                  })}
                </div>

                <div
                  role="group"
                  aria-label="Board size"
                  data-testid="dab-mobile-size-group"
                  className="grid flex-[3] grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                  style={{
                    backgroundColor: DOTS_COLORS.segmentTrackBg,
                    borderColor: DOTS_COLORS.segmentBorder,
                  }}
                >
                  {BOARD_SIZES.map((sz) => {
                    const active = boardSize === sz.id
                    return (
                      <button
                        key={sz.id}
                        type="button"
                        data-testid={`dab-mobile-size-${sz.id}`}
                        aria-pressed={active}
                        aria-label={`Board size ${sz.label}`}
                        onClick={(e) => {
                          const t = e.currentTarget
                          blurOnPointer(e)
                          requestAction({ kind: 'size', size: sz.id }, t)
                        }}
                        className="btn-press dab-focus flex h-11 items-center justify-center rounded-lg px-1 text-xs font-extrabold tabular-nums transition-colors"
                        style={{
                          backgroundColor: active ? DOTS_COLORS.segmentActiveBg : DOTS_COLORS.segmentInactiveBg,
                          color: active ? DOTS_COLORS.segmentActiveInk : DOTS_COLORS.segmentInactiveInk,
                          border: active
                            ? `2px solid ${DOTS_COLORS.segmentActiveBg}`
                            : `1.5px solid ${DOTS_COLORS.segmentBorder}`,
                        }}
                      >
                        {sz.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Row 2: Difficulty segmented group (or 2P legend) clearly separated from standalone Undo */}
              <div className="flex items-center gap-2.5">
                {mode === 'cpu' ? (
                  <div
                    role="group"
                    aria-label="CPU difficulty"
                    data-testid="dab-mobile-diff-group"
                    className="grid flex-1 grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                    style={{
                      backgroundColor: DOTS_COLORS.segmentTrackBg,
                      borderColor: DOTS_COLORS.segmentBorder,
                    }}
                  >
                    {GARDEN_DIFFICULTIES.map((d) => {
                      const cfg = DIFFICULTY_CONFIGS[d]
                      const active = difficulty === d
                      return (
                        <button
                          key={d}
                          type="button"
                          data-testid={`dab-mobile-diff-${d}`}
                          aria-pressed={active}
                          aria-label={`Difficulty ${cfg.label} — ${cfg.summary}`}
                          onClick={(e) => {
                            const t = e.currentTarget
                            blurOnPointer(e)
                            requestAction({ kind: 'difficulty', difficulty: d }, t)
                          }}
                          className="btn-press dab-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors"
                          style={{
                            backgroundColor: active ? DOTS_COLORS.primaryBtnBg : DOTS_COLORS.segmentInactiveBg,
                            color: active ? DOTS_COLORS.primaryBtnInk : DOTS_COLORS.segmentInactiveInk,
                            border: active
                              ? `2px solid ${DOTS_COLORS.primaryBtnShadow}`
                              : `1.5px solid ${DOTS_COLORS.segmentBorder}`,
                          }}
                        >
                          <span className="text-xs font-extrabold">{cfg.label}</span>
                          <span className="text-[10px] font-bold leading-none">{cfg.summary}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div
                    className="flex h-11 flex-1 items-center justify-around rounded-xl border-2 px-2 text-xs font-extrabold"
                    style={{
                      backgroundColor: DOTS_COLORS.panelBg,
                      borderColor: DOTS_COLORS.panelBorder,
                      color: DOTS_COLORS.inkDeep,
                    }}
                  >
                    <span className="inline-flex items-center gap-1" style={{ color: DOTS_COLORS.p1BoxInk }}>
                      <LeafMark size={11} /> P1 Teal
                    </span>
                    <span aria-hidden="true" style={{ color: DOTS_COLORS.inkSoft }}>
                      vs
                    </span>
                    <span className="inline-flex items-center gap-1" style={{ color: DOTS_COLORS.p2BoxInk }}>
                      <StarMark size={11} /> P2 Coral
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="dab-mobile-undo-btn"
                  disabled={!canUndo}
                  onClick={(e) => {
                    blurOnPointer(e)
                    handleUndo()
                  }}
                  aria-label="Undo last turn"
                  className="btn-press dab-focus dab-secondary-btn flex h-11 w-[74px] shrink-0 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold transition-colors"
                >
                  <UndoIcon />
                  <span>Undo</span>
                </button>
              </div>
            </div>

            {/* ── Desktop Strategy Side Panel (>= 1024px, zero duplicate New button) ── */}
            <aside
              aria-label="Match controls and strategy guide"
              data-testid="dab-strategy-panel"
              className="hidden flex-col gap-3 rounded-2xl border-2 p-3.5 lg:flex"
              style={{
                backgroundColor: DOTS_COLORS.panelBg,
                borderColor: DOTS_COLORS.panelBorder,
              }}
            >
              {/* Mode selector */}
              <div>
                <div
                  className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: DOTS_COLORS.inkSoft }}
                >
                  Mode
                </div>
                <div
                  role="group"
                  aria-label="Game mode"
                  className="grid grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
                  style={{
                    backgroundColor: DOTS_COLORS.segmentTrackBg,
                    borderColor: DOTS_COLORS.segmentBorder,
                  }}
                >
                  {(['cpu', '2p'] as const).map((m) => {
                    const active = mode === m
                    return (
                      <button
                        key={m}
                        type="button"
                        data-testid={`dab-mode-${m}`}
                        aria-pressed={active}
                        onClick={(e) => {
                          const t = e.currentTarget
                          blurOnPointer(e)
                          requestAction({ kind: 'mode', mode: m }, t)
                        }}
                        className="btn-press dab-focus flex h-11 items-center justify-center rounded-lg px-2 text-xs font-extrabold transition-colors"
                        style={{
                          backgroundColor: active ? DOTS_COLORS.segmentActiveBg : DOTS_COLORS.segmentInactiveBg,
                          color: active ? DOTS_COLORS.segmentActiveInk : DOTS_COLORS.segmentInactiveInk,
                          border: active
                            ? `2px solid ${DOTS_COLORS.segmentActiveBg}`
                            : `1.5px solid ${DOTS_COLORS.segmentBorder}`,
                        }}
                      >
                        {m === 'cpu' ? 'vs CPU' : '2P Pass & Play'}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Difficulty selector (CPU mode) */}
              {mode === 'cpu' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className="text-[11px] font-extrabold uppercase tracking-wider"
                      style={{ color: DOTS_COLORS.inkSoft }}
                    >
                      Difficulty
                    </span>
                    <span className="text-[11px] font-bold" style={{ color: DOTS_COLORS.inkDeep }}>
                      {DIFFICULTY_CONFIGS[difficulty].summary}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="CPU difficulty"
                    className="grid grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                    style={{
                      backgroundColor: DOTS_COLORS.segmentTrackBg,
                      borderColor: DOTS_COLORS.segmentBorder,
                    }}
                  >
                    {GARDEN_DIFFICULTIES.map((d) => {
                      const cfg = DIFFICULTY_CONFIGS[d]
                      const active = difficulty === d
                      return (
                        <button
                          key={d}
                          type="button"
                          data-testid={`dab-diff-${d}`}
                          aria-pressed={active}
                          title={cfg.description}
                          onClick={(e) => {
                            const t = e.currentTarget
                            blurOnPointer(e)
                            requestAction({ kind: 'difficulty', difficulty: d }, t)
                          }}
                          className="btn-press dab-focus flex h-11 items-center justify-center rounded-lg px-1.5 text-xs font-extrabold transition-colors"
                          style={{
                            backgroundColor: active ? DOTS_COLORS.primaryBtnBg : DOTS_COLORS.segmentInactiveBg,
                            color: active ? DOTS_COLORS.primaryBtnInk : DOTS_COLORS.segmentInactiveInk,
                            border: active
                              ? `2px solid ${DOTS_COLORS.primaryBtnShadow}`
                              : `1.5px solid ${DOTS_COLORS.segmentBorder}`,
                          }}
                        >
                          {cfg.label}
                        </button>
                      )
                    })}
                  </div>
                  <p className="mt-1.5 text-xs leading-snug" style={{ color: DOTS_COLORS.inkSoft }}>
                    {DIFFICULTY_CONFIGS[difficulty].description}
                  </p>
                </div>
              )}

              {/* Board Size selector */}
              <div>
                <div
                  className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: DOTS_COLORS.inkSoft }}
                >
                  Board Size
                </div>
                <div
                  role="group"
                  aria-label="Board size"
                  className="grid grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                  style={{
                    backgroundColor: DOTS_COLORS.segmentTrackBg,
                    borderColor: DOTS_COLORS.segmentBorder,
                  }}
                >
                  {BOARD_SIZES.map((sz) => {
                    const active = boardSize === sz.id
                    return (
                      <button
                        key={sz.id}
                        type="button"
                        data-testid={`dab-size-${sz.id}`}
                        aria-pressed={active}
                        onClick={(e) => {
                          const t = e.currentTarget
                          blurOnPointer(e)
                          requestAction({ kind: 'size', size: sz.id }, t)
                        }}
                        className="btn-press dab-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors"
                        style={{
                          backgroundColor: active ? DOTS_COLORS.segmentActiveBg : DOTS_COLORS.segmentInactiveBg,
                          color: active ? DOTS_COLORS.segmentActiveInk : DOTS_COLORS.segmentInactiveInk,
                          border: active
                            ? `2px solid ${DOTS_COLORS.segmentActiveBg}`
                            : `1.5px solid ${DOTS_COLORS.segmentBorder}`,
                        }}
                      >
                        <span className="text-xs font-extrabold tabular-nums">{sz.shortLabel}</span>
                        <span className="text-[10px] font-bold leading-none">{sz.boxes} boxes</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Undo action */}
              <button
                type="button"
                data-testid="dab-undo-btn"
                disabled={!canUndo}
                onClick={(e) => {
                  blurOnPointer(e)
                  handleUndo()
                }}
                className="btn-press dab-focus dab-secondary-btn inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-extrabold transition-colors"
              >
                <UndoIcon />
                <span>Undo turn (U)</span>
              </button>

              {/* Dual-encoded Player Key + Keyboard Legend */}
              <div
                className="rounded-xl border px-3 py-2.5 text-xs"
                style={{
                  backgroundColor: DOTS_COLORS.boardBg,
                  borderColor: DOTS_COLORS.boardRule,
                  color: DOTS_COLORS.ink,
                }}
              >
                <div className="mb-2 flex items-center justify-between gap-2 font-extrabold">
                  <span className="inline-flex items-center gap-1.5" style={{ color: DOTS_COLORS.p1BoxInk }}>
                    <LeafMark size={12} />
                    <span>{mode === '2p' ? 'P1 · Forest Teal' : 'Y · You (Teal)'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5" style={{ color: DOTS_COLORS.p2BoxInk }}>
                    <StarMark size={12} />
                    <span>{mode === '2p' ? 'P2 · Coral' : 'C · CPU (Coral)'}</span>
                  </span>
                </div>
                <p className="mb-1 text-[11px] font-bold leading-snug" style={{ color: DOTS_COLORS.inkDeep }}>
                  {CORE_RULE_HINT}.
                </p>
                <p className="text-[11px] font-semibold leading-relaxed" style={{ color: DOTS_COLORS.inkSoft }}>
                  Arrows move · Enter/Space draws · U undoes · R starts fresh
                </p>
              </div>
            </aside>
          </div>
        </div>
      </GameShell>
    </div>
  )
}
