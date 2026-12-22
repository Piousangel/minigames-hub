'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  COURT_DESKTOP_W,
  COURT_H,
  DEFAULT_DIFFICULTY,
  DEFAULT_MODE,
  DIFFICULTY_CONFIGS,
  GARDEN_DIFFICULTIES,
  KEY_PADDLE_SPEED,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  PONG_COLORS,
  SERVE_HOLD_MS as GARDEN_SERVE_HOLD_MS,
  WIN_SCORE,
  clampPaddleY,
  computeCourtWidth,
  createGardenPong,
  drawGardenPong,
  nextDifficultyTier,
  resizeGardenPong,
  statusHintCopy,
  stepGardenPong,
  type CourtSide,
  type GameMode,
  type GardenDifficulty,
  type GardenPongState,
  type PongUiPhase,
} from '@/lib/games/pong/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordResult } from '@/lib/gameStats'
import { GameOverlay } from '@/components/game-shell'
import { PlayZone } from '@/components/game-shell/PlayZone'

/** Post-score serve preparation pause (ms). Re-exported for compatibility. */
export const SERVE_HOLD_MS = GARDEN_SERVE_HOLD_MS

const COUNT_FROM = 3
const COUNT_STEP_MS = 400

type GatePhase = 'ready' | 'running' | 'paused' | 'countdown'

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'mode'; mode: GameMode }
  | { kind: 'difficulty'; difficulty: GardenDifficulty }
  | { kind: 'preset'; mode: GameMode; difficulty?: GardenDifficulty }
  | null

interface HudState {
  player: number
  cpu: number
  rally: number
  bestRally: number
  totalHits: number
}

const INITIAL_HUD: HudState = {
  player: 0,
  cpu: 0,
  rally: 0,
  bestRally: 0,
  totalHits: 0,
}

const PONG_STYLE = `
main[data-world="garden"]:has([data-pong-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-pong-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-pong-root]) > h1.garden-page-title {
    margin-bottom: 0.25rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-pong-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.25rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-pong-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-pong-root] .pg-hud-pill {
  height: 44px;
  border: 1.5px solid ${PONG_COLORS.pillBorder};
  background-color: ${PONG_COLORS.pillBg};
  color: ${PONG_COLORS.inkDeep};
}
[data-pong-root] .pg-hud-pill-p1 {
  border-color: ${PONG_COLORS.p1PillBorder};
  background-color: ${PONG_COLORS.p1PillBg};
  color: ${PONG_COLORS.p1PillInk};
}
[data-pong-root] .pg-hud-pill-p2 {
  border-color: ${PONG_COLORS.p2PillBorder};
  background-color: ${PONG_COLORS.p2PillBg};
  color: ${PONG_COLORS.p2PillInk};
}
[data-pong-root] .pg-hud-label {
  font-size: 10px;
  line-height: 1.05;
  letter-spacing: 0.02em;
}
[data-pong-root] .pg-hud-val {
  font-size: 13px;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
[data-pong-root] .pg-pill-p1   { width: 52px; }
[data-pong-root] .pg-pill-p2   { width: 52px; }
[data-pong-root] .pg-pill-wins { width: 48px; }
[data-pong-root] .pg-btn-new   { width: 50px; font-size: 12px; }
@media (min-width: 380px) {
  [data-pong-root] .pg-pill-p1   { width: 58px; }
  [data-pong-root] .pg-pill-p2   { width: 58px; }
  [data-pong-root] .pg-pill-wins { width: 54px; }
  [data-pong-root] .pg-btn-new   { width: 56px; }
}
@media (min-width: 640px) {
  [data-pong-root] .pg-hud-label { font-size: 11px; letter-spacing: 0.05em; }
  [data-pong-root] .pg-hud-val   { font-size: 14px; }
  [data-pong-root] .pg-pill-p1   { width: 78px; }
  [data-pong-root] .pg-pill-p2   { width: 78px; }
  [data-pong-root] .pg-pill-wins { width: 74px; }
  [data-pong-root] .pg-btn-new   { width: 92px; font-size: 14px; }
}
[data-pong-root] .pg-hud-btn {
  height: 44px;
  min-width: 44px;
  border: 1.5px solid ${PONG_COLORS.btnBorder};
  background-color: ${PONG_COLORS.btnBg};
  color: ${PONG_COLORS.btnInk};
}
[data-pong-root] .pg-hud-btn[aria-pressed="true"] {
  background-color: ${PONG_COLORS.btnActiveBg};
  border-color: ${PONG_COLORS.btnActiveBorder};
  color: ${PONG_COLORS.btnActiveInk};
}
[data-pong-root] .pg-hud-btn:disabled {
  opacity: 1;
  background-color: ${PONG_COLORS.btnDisabledBg};
  border-color: ${PONG_COLORS.btnDisabledBorder};
  border-style: solid;
  color: ${PONG_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-pong-root] .pg-mode-strip-live {
  opacity: 0.85;
}
[data-pong-root] .pg-focus:focus-visible,
[data-pong-root] button:focus-visible,
[data-pong-root] a:focus-visible {
  outline: 3px solid ${PONG_COLORS.focusRing};
  outline-offset: 2px;
}
[data-pong-root] .pg-canvas-focus:focus-visible {
  outline: 3px solid ${PONG_COLORS.focusRingLight};
  outline-offset: -5px;
}
[data-pong-root] .pg-board-stage:has(canvas:focus-visible) .pg-canvas-focus-ring {
  box-shadow: inset 0 0 0 3px ${PONG_COLORS.focusRingLight}, inset 0 0 0 6px ${PONG_COLORS.focusRingDark};
}
[data-pong-root] .pg-primary-btn {
  background-color: ${PONG_COLORS.primaryBtnBg};
  color: ${PONG_COLORS.primaryBtnInk};
  border: 2px solid ${PONG_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${PONG_COLORS.primaryBtnShadow};
}
[data-pong-root] .pg-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-pong-root] .pg-teal-btn {
  background-color: ${PONG_COLORS.tealBtnBg};
  color: ${PONG_COLORS.tealBtnInk};
  border: 2px solid ${PONG_COLORS.tealBtnShadow};
  box-shadow: 0 3px 0 ${PONG_COLORS.tealBtnShadow};
}
[data-pong-root] .pg-teal-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-pong-root] .pg-secondary-btn {
  border: 2px solid ${PONG_COLORS.btnBorder};
  background-color: ${PONG_COLORS.btnBg};
  color: ${PONG_COLORS.btnInk};
}
[data-pong-root] .pg-board-frame {
  background-color: ${PONG_COLORS.boardFrameBg};
  border: 2px solid ${PONG_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${PONG_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-pong-root] .pg-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${PONG_COLORS.boardShadow};
  }
}
[data-pong-root] [role="alertdialog"] {
  z-index: 25;
  background-color: ${PONG_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-pong-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-pong-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.2rem;
  padding: 0.375rem 0.625rem;
}
[data-pong-root] [data-overlay-panel] > p:first-child {
  font-size: 1.25rem;
  line-height: 1.15;
}
@media (min-width: 640px) {
  [data-pong-root] [data-overlay-panel] {
    max-width: 344px;
    padding: 0.45rem 0.75rem;
  }
}
[data-pong-root] [data-overlay-panel] > div {
  gap: 0.2rem;
}
[data-pong-root] [data-testid="overlay-goal-hint"] {
  color: ${PONG_COLORS.overlayGoalInk};
}
[data-pong-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
@media (prefers-reduced-motion: reduce) {
  [data-pong-root] .anim-board-in,
  [data-pong-root] .anim-overlay-in,
  [data-pong-root] .anim-backdrop-in {
    animation: none !important;
    transition: none !important;
  }
}
`

// ── Flat Garden SVG Icons (0 OS emojis) ──────────────────────────────────────

function SoundOnIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3V15H6L11 19V5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M15.5 8.5C16.7 9.7 16.7 14.3 15.5 15.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M18.5 6C21 8.5 21 15.5 18.5 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function SoundOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3V15H6L11 19V5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M16 9L21 15M21 9L16 15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="6" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" />
      <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M7 4.8L19.2 12L7 19.2V4.8Z" fill="currentColor" />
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
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 19V5M6.5 10.5L12 5L17.5 10.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ServeArrowIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="7" cy="12" r="3.2" fill="currentColor" />
      <path
        d="M12 12H20M16.5 8.5L20 12L16.5 15.5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MatchStarIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 2.5L14.8 8.8L21.5 9.5L16.4 14L17.9 20.6L12 17.1L6.1 20.6L7.6 14L2.5 9.5L9.2 8.8L12 2.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function PaddleBadgeIcon({ side }: { side: CourtSide }) {
  return (
    <svg width="12" height="16" viewBox="0 0 12 16" fill="none" aria-hidden="true" className="shrink-0">
      <rect
        x="1"
        y="1"
        width="10"
        height="14"
        rx="3.5"
        fill={side === 'player' ? PONG_COLORS.p1PaddleFill : PONG_COLORS.p2PaddleFill}
        stroke={PONG_COLORS.ballOutline}
        strokeWidth="1.5"
      />
      {side === 'cpu' && (
        <path
          d="M2 5L10 10M2 9L10 14M2 1L10 6"
          stroke={PONG_COLORS.p2PaddleStripe}
          strokeWidth="1.4"
        />
      )}
    </svg>
  )
}

function headerButtonOf(e: ReactMouseEvent<HTMLDivElement>): HTMLElement | null {
  const b = e.target instanceof Element ? e.target.closest('button') : null
  return b instanceof HTMLElement && e.currentTarget.contains(b) ? b : null
}

function preventPointerFocus(e: ReactMouseEvent<HTMLDivElement>) {
  if (e.button === 0 && headerButtonOf(e)) e.preventDefault()
}

function blurAfterPointerClick(e: ReactMouseEvent<HTMLDivElement>) {
  if (e.detail > 0) headerButtonOf(e)?.blur()
}

function blurOnPointer(e: ReactMouseEvent<HTMLButtonElement>) {
  if (e.detail > 0) e.currentTarget.blur()
}

export function GamePong({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [hud, setHud] = useState<HudState>(INITIAL_HUD)
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing')
  const [gatePhase, setGatePhase] = useState<GatePhase>('ready')
  const [countdown, setCountdown] = useState(0)
  const [difficulty, setDifficulty] = useState<GardenDifficulty>(DEFAULT_DIFFICULTY)
  const [mode, setMode] = useState<GameMode>(DEFAULT_MODE)
  const [ready, setReady] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [viewingCourt, setViewingCourt] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)

  const gameRef = useRef<GardenPongState | null>(null)
  const gatePhaseRef = useRef<GatePhase>('ready')
  const phaseRef = useRef<'playing' | 'won' | 'lost'>('playing')
  const modeRef = useRef<GameMode>(DEFAULT_MODE)
  const difficultyRef = useRef<GardenDifficulty>(DEFAULT_DIFFICULTY)
  const pendingConfirmRef = useRef<PendingConfirm>(null)
  const confirmPausedFromRef = useRef<GatePhase>('running')
  const resolvedRef = useRef(false)

  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const countdownTimerRef = useRef<number | null>(null)
  const overlayGuardTimerRef = useRef<number | null>(null)
  const endedAtRef = useRef<number>(-Infinity)
  const lastBoardPointerAtRef = useRef<number>(-Infinity)

  const keysRef = useRef<Set<string>>(new Set())
  const activePointersRef = useRef<Map<number, CourtSide>>(new Map())
  const playerTargetRef = useRef<number>(COURT_H / 2)
  const p2TargetRef = useRef<number>(COURT_H / 2)
  const cssSizeRef = useRef<{ w: number; h: number }>({ w: COURT_DESKTOP_W, h: COURT_H })

  const stopLoopRef = useRef<() => void>(() => {})
  const startLoopRef = useRef<() => void>(() => {})
  const armOverlayGuardRef = useRef<() => void>(() => {})

  pendingConfirmRef.current = pendingConfirm

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearTimeout(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
    setCountdown(0)
  }, [])

  const clearOverlayGuard = useCallback(() => {
    if (overlayGuardTimerRef.current !== null) {
      window.clearTimeout(overlayGuardTimerRef.current)
      overlayGuardTimerRef.current = null
    }
    setOverlayGuard(false)
  }, [])

  const armOverlayGuard = useCallback(() => {
    if (overlayGuardTimerRef.current !== null) {
      window.clearTimeout(overlayGuardTimerRef.current)
    }
    endedAtRef.current = Date.now()
    setOverlayGuard(true)
    overlayGuardTimerRef.current = window.setTimeout(() => {
      overlayGuardTimerRef.current = null
      setOverlayGuard(false)
    }, OVERLAY_SHIELD_MS)
  }, [])

  armOverlayGuardRef.current = armOverlayGuard

  const stopLoop = useCallback(() => {
    if (rafRef.current !== 0) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    lastTsRef.current = 0
  }, [])

  stopLoopRef.current = stopLoop

  const setGate = useCallback((next: GatePhase) => {
    gatePhaseRef.current = next
    setGatePhase(next)
  }, [])

  // ---- HUD synchronization (only re-renders on actual stat/result change) ----
  const syncHud = useCallback((s: GardenPongState) => {
    setHud((prev) =>
      prev.player === s.playerScore &&
      prev.cpu === s.cpuScore &&
      prev.rally === s.rally &&
      prev.bestRally === s.bestRally &&
      prev.totalHits === s.totalHits
        ? prev
        : {
            player: s.playerScore,
            cpu: s.cpuScore,
            rally: s.rally,
            bestRally: s.bestRally,
            totalHits: s.totalHits,
          },
    )
    if (s.over) {
      if (resolvedRef.current) return
      resolvedRef.current = true
      if (modeRef.current === '2p') {
        const nextPhase = s.winner === 'player' ? 'won' : 'lost'
        phaseRef.current = nextPhase
        setPhase(nextPhase)
        return
      }
      if (s.winner === 'player') {
        phaseRef.current = 'won'
        setPhase((p) => (p === 'won' ? p : 'won'))
        setBest((b) => {
          const next = b + 1
          localStorage.setItem(storageKey, String(next))
          return next
        })
      } else {
        phaseRef.current = 'lost'
        setPhase((p) => (p === 'lost' ? p : 'lost'))
      }
      recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === 'player' })
    }
  }, [storageKey])

  // ---- Draw ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const g = gameRef.current
    if (!canvas || !g) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const scaleX = (cssSizeRef.current.w / g.fieldW) * dpr
    const scaleY = (cssSizeRef.current.h / COURT_H) * dpr
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)

    drawGardenPong(ctx, g, {
      reduced: reducedRef.current,
      readyMode: gatePhaseRef.current === 'ready',
      mode: modeRef.current,
    })
  }, [reducedRef])

  // ---- 0-Spin rAF Loop (ONLY runs while running & not over & no modal) ----
  const frame = useCallback(
    (ts: number) => {
      rafRef.current = 0
      const g = gameRef.current
      if (!g || gatePhaseRef.current !== 'running' || g.over || pendingConfirmRef.current) {
        lastTsRef.current = 0
        return
      }
      const last = lastTsRef.current || ts
      lastTsRef.current = ts
      const dt = (ts - last) / (1000 / 60)

      const keys = keysRef.current
      if (modeRef.current === '2p') {
        if (keys.has('w') || keys.has('W')) {
          playerTargetRef.current = clampPaddleY(playerTargetRef.current - KEY_PADDLE_SPEED * dt)
        }
        if (keys.has('s') || keys.has('S')) {
          playerTargetRef.current = clampPaddleY(playerTargetRef.current + KEY_PADDLE_SPEED * dt)
        }
        if (keys.has('ArrowUp')) {
          p2TargetRef.current = clampPaddleY(p2TargetRef.current - KEY_PADDLE_SPEED * dt)
        }
        if (keys.has('ArrowDown')) {
          p2TargetRef.current = clampPaddleY(p2TargetRef.current + KEY_PADDLE_SPEED * dt)
        }
      } else {
        if (keys.has('ArrowUp') || keys.has('w') || keys.has('W')) {
          playerTargetRef.current = clampPaddleY(playerTargetRef.current - KEY_PADDLE_SPEED * dt)
        }
        if (keys.has('ArrowDown') || keys.has('s') || keys.has('S')) {
          playerTargetRef.current = clampPaddleY(playerTargetRef.current + KEY_PADDLE_SPEED * dt)
        }
      }

      const s = stepGardenPong(g, {
        dt,
        mode: modeRef.current,
        difficulty: difficultyRef.current,
        playerTargetY: playerTargetRef.current,
        p2TargetY: p2TargetRef.current,
        reducedMotion: reducedRef.current,
      })
      gameRef.current = s

      const ev = s.events
      if (ev.wallHit) play('move')
      if (ev.paddleHit) play('flip')
      if (ev.scored && !s.over) {
        play(ev.scored === 'player' ? 'eat' : 'error')
      }
      if (s.over) {
        play(s.winner === 'player' || modeRef.current === '2p' ? 'win' : 'lose')
        stopLoopRef.current()
        armOverlayGuardRef.current()
      }

      syncHud(s)
      draw()

      if (!s.over && gatePhaseRef.current === 'running' && !pendingConfirmRef.current) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        lastTsRef.current = 0
      }
    },
    [draw, play, reducedRef, syncHud],
  )

  const startLoop = useCallback(() => {
    if (rafRef.current !== 0) return
    if (gatePhaseRef.current !== 'running' || pendingConfirmRef.current) return
    if (!gameRef.current || gameRef.current.over) return
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame(frame)
  }, [frame])

  startLoopRef.current = startLoop

  // ---- Responsive Canvas (DPR + ResizeObserver + 1:1 uniform logical court) ----
  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth
    const cssH = wrap.clientHeight
    if (cssW <= 0 || cssH <= 0) return
    cssSizeRef.current = { w: cssW, h: cssH }
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    const logicalW = computeCourtWidth(cssW, cssH)
    if (gameRef.current) {
      gameRef.current = resizeGardenPong(gameRef.current, logicalW)
    }
    draw()
  }, [draw])

  // ---- Start / Pause / Resume (with 3-2-1 countdown & 0-spin rAF) ----
  const startGame = useCallback(() => {
    if (gatePhaseRef.current !== 'ready') return
    clearCountdownTimer()
    setGate('running')
    draw()
    startLoopRef.current()
  }, [clearCountdownTimer, draw, setGate])

  const pauseGame = useCallback(() => {
    const p = gatePhaseRef.current
    if (p !== 'running' && p !== 'countdown') return
    if (gameRef.current?.over) return
    clearCountdownTimer()
    keysRef.current.clear()
    activePointersRef.current.clear()
    stopLoopRef.current()
    setGate('paused')
    draw()
  }, [clearCountdownTimer, draw, setGate])

  const resumeGame = useCallback(() => {
    if (gatePhaseRef.current !== 'paused') return
    clearCountdownTimer()
    setGate('countdown')
    let n = COUNT_FROM
    setCountdown(n)
    const tick = () => {
      n -= 1
      if (n <= 0) {
        countdownTimerRef.current = null
        setCountdown(0)
        if (gatePhaseRef.current === 'countdown' && !pendingConfirmRef.current) {
          setGate('running')
          draw()
          startLoopRef.current()
        }
        return
      }
      setCountdown(n)
      countdownTimerRef.current = window.setTimeout(tick, COUNT_STEP_MS)
    }
    countdownTimerRef.current = window.setTimeout(tick, COUNT_STEP_MS)
  }, [clearCountdownTimer, draw, setGate])

  const togglePause = useCallback(() => {
    if (gatePhaseRef.current === 'running' || gatePhaseRef.current === 'countdown') {
      pauseGame()
    } else if (gatePhaseRef.current === 'paused') {
      resumeGame()
    }
  }, [pauseGame, resumeGame])

  // ---- Fresh Match (skips ready gate straight to serve-hold play) ----
  const startFreshMatch = useCallback(() => {
    stopLoopRef.current()
    clearCountdownTimer()
    clearOverlayGuard()
    keysRef.current.clear()
    activePointersRef.current.clear()
    resolvedRef.current = false
    const logicalW = gameRef.current?.fieldW ?? COURT_DESKTOP_W
    gameRef.current = createGardenPong(logicalW, Math.random)
    playerTargetRef.current = COURT_H / 2
    p2TargetRef.current = COURT_H / 2
    phaseRef.current = 'playing'
    setPhase('playing')
    setHud(INITIAL_HUD)
    setViewingCourt(false)
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    setGate('running')
    draw()
    startLoopRef.current()
  }, [clearCountdownTimer, clearOverlayGuard, draw, setGate])

  // ---- Client-only Initialization (0-spin in ready state!) ----
  useEffect(() => {
    setReady(true)
    gameRef.current = createGardenPong(COURT_DESKTOP_W, Math.random)
    playerTargetRef.current = COURT_H / 2
    p2TargetRef.current = COURT_H / 2
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) ? stored : 0)
    resize()
    draw()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (ro && wrapRef.current) ro.observe(wrapRef.current)
    return () => {
      stopLoop()
      clearCountdownTimer()
      clearOverlayGuard()
      ro?.disconnect()
    }
    // Mount once. Stable callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- Focus Resume button when paused panel opens ----
  useEffect(() => {
    if (gatePhase === 'paused') {
      resumeBtnRef.current?.focus({ preventScroll: true })
    }
  }, [gatePhase])

  // ---- Focus Keep playing when UX#8 confirm modal opens ----
  useEffect(() => {
    if (pendingConfirm) {
      confirmCancelBtnRef.current?.focus({ preventScroll: true })
    }
  }, [pendingConfirm])

  // ---- Auto-pause on tab hidden or window blur (0-spin immediately!) ----
  useEffect(() => {
    const autoPause = () => {
      keysRef.current.clear()
      activePointersRef.current.clear()
      if (
        (gatePhaseRef.current === 'running' || gatePhaseRef.current === 'countdown') &&
        !gameRef.current?.over &&
        !pendingConfirmRef.current
      ) {
        pauseGame()
      }
    }
    const onVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') autoPause()
    }
    window.addEventListener('blur', autoPause)
    window.addEventListener('pagehide', autoPause)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', autoPause)
      window.removeEventListener('pagehide', autoPause)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [pauseGame])

  // ---- UX #8 Guarded Reset / Mode / Difficulty Actions ----
  const hasMatchProgress = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over) return false
    return g.playerScore > 0 || g.cpuScore > 0 || g.totalHits > 0
  }, [])

  const applyPendingAction = useCallback(
    (action: NonNullable<PendingConfirm>) => {
      if (action.kind === 'new') {
        startFreshMatch()
        return
      }
      if (action.kind === 'mode') {
        modeRef.current = action.mode
        setMode(action.mode)
        startFreshMatch()
        return
      }
      if (action.kind === 'difficulty') {
        difficultyRef.current = action.difficulty
        setDifficulty(action.difficulty)
        startFreshMatch()
        return
      }
      if (action.kind === 'preset') {
        modeRef.current = action.mode
        setMode(action.mode)
        if (action.difficulty) {
          difficultyRef.current = action.difficulty
          setDifficulty(action.difficulty)
        }
        startFreshMatch()
      }
    },
    [startFreshMatch],
  )

  const requestAction = useCallback(
    (action: NonNullable<PendingConfirm>, trigger?: HTMLElement | null) => {
      if (action.kind === 'mode' && action.mode === modeRef.current) return
      if (action.kind === 'difficulty' && action.difficulty === difficultyRef.current) return
      if (
        action.kind === 'preset' &&
        action.mode === modeRef.current &&
        (action.mode === '2p' || action.difficulty === difficultyRef.current)
      ) {
        return
      }
      if (hasMatchProgress()) {
        confirmTriggerRef.current =
          trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
        confirmPausedFromRef.current = gatePhaseRef.current
        clearCountdownTimer()
        keysRef.current.clear()
        activePointersRef.current.clear()
        stopLoopRef.current()
        pendingConfirmRef.current = action
        setPendingConfirm(action)
        return
      }
      if (action.kind === 'new') {
        startFreshMatch()
        return
      }
      // Changing mode/difficulty before any rally/score updates settings cleanly
      if (action.kind === 'mode') {
        modeRef.current = action.mode
        setMode(action.mode)
        if (gatePhaseRef.current === 'ready') {
          draw()
        } else {
          startFreshMatch()
        }
        return
      }
      if (action.kind === 'difficulty') {
        difficultyRef.current = action.difficulty
        setDifficulty(action.difficulty)
        if (gatePhaseRef.current === 'ready') {
          draw()
        } else {
          startFreshMatch()
        }
        return
      }
      if (action.kind === 'preset') {
        modeRef.current = action.mode
        setMode(action.mode)
        if (action.difficulty) {
          difficultyRef.current = action.difficulty
          setDifficulty(action.difficulty)
        }
        if (gatePhaseRef.current === 'ready') {
          draw()
        } else {
          startFreshMatch()
        }
      }
    },
    [clearCountdownTimer, draw, hasMatchProgress, startFreshMatch],
  )

  const cancelConfirm = useCallback(() => {
    const trigger = confirmTriggerRef.current
    confirmTriggerRef.current = null
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    if (confirmPausedFromRef.current === 'running' && !gameRef.current?.over) {
      setGate('running')
      startLoopRef.current()
    } else if (confirmPausedFromRef.current === 'countdown' && !gameRef.current?.over) {
      setGate('paused')
    }
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        if (trigger.isConnected) trigger.focus()
      }, 0)
    }
  }, [setGate])

  const acceptConfirm = useCallback(() => {
    const action = pendingConfirmRef.current
    confirmTriggerRef.current = null
    pendingConfirmRef.current = null
    setPendingConfirm(null)
    if (action) applyPendingAction(action)
  }, [applyPendingAction])

  // ---- Keyboard Controls (Ctrl/Meta/Alt/IME/repeat/input guarded) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const k = e.key
      if (pendingConfirmRef.current) {
        if (k === 'Escape' && !e.repeat) {
          e.preventDefault()
          cancelConfirm()
        }
        return
      }

      if (phaseRef.current !== 'playing') return

      const isPauseKey = e.code === 'KeyP' || k === 'p' || k === 'P' || k === 'Escape'
      if (isPauseKey) {
        if (e.repeat) return
        if (gatePhaseRef.current === 'running' || gatePhaseRef.current === 'countdown' || gatePhaseRef.current === 'paused') {
          e.preventDefault()
          togglePause()
        }
        return
      }

      const isMoveKey =
        k === 'ArrowUp' || k === 'ArrowDown' || k === 'w' || k === 'W' || k === 's' || k === 'S'
      if (isMoveKey) {
        e.preventDefault()
        if (gatePhaseRef.current === 'ready') {
          if (e.repeat) return
          startGame()
        } else if (gatePhaseRef.current === 'paused' || gatePhaseRef.current === 'countdown') {
          return
        }
        keysRef.current.add(k)
        return
      }

      if ((k === 'Enter' || k === ' ' || k === 'Spacebar') && gatePhaseRef.current === 'ready') {
        if (e.repeat) return
        const onInteractive =
          e.target instanceof Element && e.target.closest('button, a, [role="button"], summary') !== null
        if (onInteractive) return
        e.preventDefault()
        startGame()
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [cancelConfirm, startGame, togglePause])

  // ---- Pointer Capture Touch & Mouse Drag (0 left dead-zone · 2P split touch) ----
  const mapClientY = useCallback((clientY: number): number | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.height <= 0) return null
    return clampPaddleY(((clientY - rect.top) / rect.height) * COURT_H)
  }, [])

  const sideForPointer = useCallback((clientX: number): CourtSide => {
    if (modeRef.current !== '2p') return 'player'
    const canvas = canvasRef.current
    if (!canvas) return 'player'
    const rect = canvas.getBoundingClientRect()
    return clientX < rect.left + rect.width / 2 ? 'player' : 'cpu'
  }, [])

  const applyPointerToSide = useCallback(
    (side: CourtSide, clientY: number) => {
      const fy = mapClientY(clientY)
      if (fy === null) return
      if (side === 'player') playerTargetRef.current = fy
      else p2TargetRef.current = fy
    },
    [mapClientY],
  )

  const onZonePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (pendingConfirmRef.current || phaseRef.current !== 'playing') return
      lastBoardPointerAtRef.current = Date.now()
      if (gatePhaseRef.current === 'paused' || gatePhaseRef.current === 'countdown') return
      if (gatePhaseRef.current === 'ready') startGame()

      const side = sideForPointer(e.clientX)
      activePointersRef.current.set(e.pointerId, side)
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } catch {
        // Ignore if pointer capture is unsupported in synthetic events
      }
      applyPointerToSide(side, e.clientY)
    },
    [applyPointerToSide, sideForPointer, startGame],
  )

  const onZonePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (pendingConfirmRef.current || phaseRef.current !== 'playing') return
      if (gatePhaseRef.current !== 'running') return

      const capturedSide = activePointersRef.current.get(e.pointerId)
      if (capturedSide) {
        applyPointerToSide(capturedSide, e.clientY)
        return
      }
      // Desktop mouse hover follows left paddle smoothly in vs CPU mode
      if (e.pointerType === 'mouse' && modeRef.current === 'cpu') {
        applyPointerToSide('player', e.clientY)
      }
    },
    [applyPointerToSide],
  )

  const onZonePointerEnd = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.delete(e.pointerId)
      lastBoardPointerAtRef.current = Date.now()
    }
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore synthetic pointer capture cleanup errors
    }
  }, [])

  // ---- 400ms Overlay Shield + 500ms Compat-Click Guard (AT detail === 0 passes) ----
  const isOverlayClickBlocked = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) return false
    const now = Date.now()
    return (
      now - endedAtRef.current < OVERLAY_SHIELD_MS ||
      now - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS
    )
  }, [])

  const onOverlayPlayAgain = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isOverlayClickBlocked(e)) return
      blurOnPointer(e)
      startFreshMatch()
    },
    [isOverlayClickBlocked, startFreshMatch],
  )

  const onOverlayViewCourt = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isOverlayClickBlocked(e)) return
      blurOnPointer(e)
      setViewingCourt(true)
    },
    [isOverlayClickBlocked],
  )

  const onOverlayStepUp = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>, nextDiff: GardenDifficulty) => {
      e.stopPropagation()
      if (isOverlayClickBlocked(e)) return
      blurOnPointer(e)
      difficultyRef.current = nextDiff
      setDifficulty(nextDiff)
      startFreshMatch()
    },
    [isOverlayClickBlocked, startFreshMatch],
  )

  const over = phase === 'won' || phase === 'lost'
  const uiPhase: PongUiPhase = over ? 'over' : gatePhase
  const modalOpen = gatePhase === 'paused' || Boolean(pendingConfirm) || (over && !viewingCourt)
  const isLiveRally = gatePhase === 'running' && !over && !pendingConfirm
  const isMatchPoint = !over && (hud.player === WIN_SCORE - 1 || hud.cpu === WIN_SCORE - 1)
  const nextTier = mode === 'cpu' && phase === 'won' ? nextDifficultyTier(difficulty) : null
  const hint = statusHintCopy(uiPhase, mode)
  const activeDiffSpec = DIFFICULTY_CONFIGS[difficulty]
  const rallyTier =
    hud.rally >= 10 ? 'hot' : hud.rally >= 5 ? 'milestone' : hud.rally >= 3 ? 'warm' : 'base'
  const rallyBadgeStyle =
    rallyTier === 'hot'
      ? {
          backgroundColor: PONG_COLORS.primaryBtnBg,
          borderColor: PONG_COLORS.primaryBtnShadow,
          color: PONG_COLORS.primaryBtnInk,
        }
      : rallyTier === 'milestone'
        ? {
            backgroundColor: PONG_COLORS.btnActiveBg,
            borderColor: PONG_COLORS.btnActiveBorder,
            color: PONG_COLORS.btnActiveInk,
          }
        : rallyTier === 'warm'
          ? {
              backgroundColor: PONG_COLORS.rallyWarmBg,
              borderColor: PONG_COLORS.rallyWarmBorder,
              color: PONG_COLORS.rallyWarmInk,
            }
          : {
              backgroundColor: PONG_COLORS.courtRallyBg,
              borderColor: PONG_COLORS.courtRallyBorder,
              color: PONG_COLORS.courtRallyInk,
            }
  const endModeLabel =
    mode === '2p'
      ? '2P Local'
      : `vs CPU · ${activeDiffSpec.label} (${activeDiffSpec.tag})`
  const hasHighRally = hud.bestRally >= 5

  const endTitle =
    mode === '2p'
      ? phase === 'won'
        ? 'Player 1 wins!'
        : 'Player 2 wins!'
      : phase === 'won'
        ? 'You win!'
        : 'CPU wins'

  const confirmMessage = pendingConfirm
    ? pendingConfirm.kind === 'new'
      ? 'Start a fresh match? Current points will reset.'
      : pendingConfirm.kind === 'mode'
        ? `Switch to ${pendingConfirm.mode === '2p' ? '2P Local' : 'vs CPU'}? Current match will reset.`
        : pendingConfirm.kind === 'difficulty'
          ? `Switch CPU to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty].label}? Current match will reset.`
          : pendingConfirm.mode === '2p'
            ? 'Switch to 2P Local? Current match will reset.'
            : `Switch to ${DIFFICULTY_CONFIGS[pendingConfirm.difficulty ?? DEFAULT_DIFFICULTY].label} CPU? Current match will reset.`
    : ''

  return (
    <div
      data-pong-root
      data-phase={uiPhase}
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      className="mx-auto w-full select-none"
    >
      <style>{PONG_STYLE}</style>

      {/* 1-Row 44px Fixed HUD (Color-linked P1 Teal · P2/CPU Terracotta · Wins · Mute · Pause · New) */}
      <div
        data-testid="game-shell-header"
        className="mb-1.5 flex h-11 flex-nowrap items-center justify-between gap-1 sm:mb-2.5 sm:gap-2"
        onMouseDown={preventPointerFocus}
        onClick={blurAfterPointerClick}
      >
        <div
          data-testid="game-shell-stats"
          className="flex min-w-0 flex-nowrap items-center gap-[3px] sm:gap-1.5"
        >
          <div className="pg-hud-pill pg-hud-pill-p1 pg-pill-p1 flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="pg-hud-label font-extrabold uppercase">{mode === '2p' ? 'P1' : 'You'}</span>
            {' '}
            <span data-testid="score" className="pg-hud-val font-extrabold">
              {hud.player}
            </span>
          </div>
          <div className="pg-hud-pill pg-hud-pill-p2 pg-pill-p2 flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="pg-hud-label font-extrabold uppercase">{mode === '2p' ? 'P2' : 'CPU'}</span>
            {' '}
            <span data-testid="cpu-score" className="pg-hud-val font-extrabold">
              {hud.cpu}
            </span>
          </div>
          <div className="pg-hud-pill pg-pill-wins flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="pg-hud-label font-bold uppercase" style={{ color: PONG_COLORS.inkSoft }}>
              Wins
            </span>
            {' '}
            <span data-testid="wins" className="pg-hud-val font-extrabold">
              {best}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-[3px] sm:gap-1.5">
          <button
            type="button"
            data-testid="pong-mute-btn"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute' : 'Mute'}
            className="btn-press pg-hud-btn pg-focus inline-flex items-center justify-center rounded-lg transition-colors"
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>

          <button
            type="button"
            data-testid="gate-pause"
            onClick={togglePause}
            disabled={!ready || gatePhase === 'ready' || over || Boolean(pendingConfirm)}
            aria-label={gatePhase === 'paused' ? 'Resume game' : 'Pause game'}
            aria-pressed={gatePhase === 'paused'}
            title={gatePhase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
            className="btn-press pg-hud-btn pg-focus inline-flex items-center justify-center rounded-lg transition-colors"
          >
            {gatePhase === 'paused' ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            data-testid="pong-new-btn"
            onClick={(e) => requestAction({ kind: 'new' }, e.currentTarget)}
            disabled={!ready}
            aria-label="New Game"
            className="btn-press pg-hud-btn pg-btn-new pg-focus inline-flex items-center justify-center whitespace-nowrap rounded-lg font-extrabold transition-colors"
          >
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New Game</span>
          </button>
        </div>
      </div>

      {/* Main Responsive Stage: Balanced Court + Desktop Right Match Panel */}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_224px] lg:items-stretch lg:gap-3.5">
        <div className="flex flex-col">
          {/* Warm Garden Wood Court Frame */}
          <div className="pg-board-frame anim-board-in w-full rounded-2xl p-1.5 sm:p-2.5">
            <div
              ref={wrapRef}
              className="pg-board-stage relative h-[326px] w-full overflow-hidden rounded-xl sm:h-auto sm:aspect-[16/10] lg:aspect-[6/5]"
              style={{ backgroundColor: PONG_COLORS.courtBgTop }}
            >
              <canvas
                ref={canvasRef}
                data-testid="pong-board"
                tabIndex={modalOpen ? -1 : 0}
                className="pg-canvas-focus block h-full w-full cursor-pointer"
                style={{ touchAction: 'none' }}
                aria-label="Garden table-tennis court — drag or use arrow keys to move your paddle"
              />
              {/* Inset dual focus ring inside overflow-hidden stage (0px clipping) */}
              <div
                data-testid="pong-canvas-focus-ring"
                aria-hidden="true"
                className="pg-canvas-focus-ring pointer-events-none absolute inset-0 z-[15] rounded-xl"
              />

              {/* Full-court pointer-capture touch & mouse play zone (0 left dead-zone!) */}
              <PlayZone
                top={0}
                bottom={0}
                left={0}
                right={0}
                axis="none"
                className={modalOpen ? 'pointer-events-none' : 'cursor-pointer'}
                onPointerDown={onZonePointerDown}
                onPointerMove={onZonePointerMove}
                onPointerUp={onZonePointerEnd}
                onPointerCancel={onZonePointerEnd}
              />

              {/* Live In-Court Rally & Match Point Badges (non-intrusive top-center, visible on mobile & desktop) */}
              {isLiveRally && (
                <div className="pointer-events-none absolute inset-x-0 top-6 z-10 flex flex-col items-center gap-1 px-2">
                  <div
                    data-testid="pong-live-rally-badge"
                    data-rally-tier={rallyTier}
                    className="inline-flex items-center gap-1 rounded-full border-2 px-2.5 py-0.5 text-[11px] font-extrabold leading-tight tracking-wide tabular-nums"
                    style={rallyBadgeStyle}
                  >
                    <span>{hud.rally > 0 ? `RALLY ×${hud.rally}` : 'RALLY 0'}</span>
                  </div>
                  {isMatchPoint && (
                    <div
                      data-testid="pong-match-point-badge"
                      className="inline-flex items-center gap-1 rounded-full border-2 px-2.5 py-0.5 text-[10px] font-extrabold uppercase leading-tight tracking-wider"
                      style={{
                        backgroundColor: PONG_COLORS.matchPointBg,
                        borderColor: PONG_COLORS.matchPointBorder,
                        color: PONG_COLORS.matchPointInk,
                      }}
                    >
                      <MatchStarIcon />
                      <span>Match Point</span>
                    </div>
                  )}
                </div>
              )}

              {/* Ready Prompt: Non-blocking garden CTA card lifted clear above bottom net post */}
              {gatePhase === 'ready' && !over && (
                <div
                  data-testid="gate-ready"
                  className="pointer-events-none absolute inset-x-0 bottom-9 z-10 flex justify-center px-3 sm:bottom-8"
                >
                  <div
                    className="flex flex-col items-center rounded-2xl border-2 px-4 py-2 text-center"
                    style={{
                      backgroundColor: PONG_COLORS.readyPillBg,
                      borderColor: PONG_COLORS.readyPillBorder,
                      boxShadow: `0 3px 0 ${PONG_COLORS.readyPillShadow}`,
                      color: PONG_COLORS.readyPillInk,
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-tight sm:text-base">
                      <span style={{ color: PONG_COLORS.primaryBtnBg }}>
                        <ServeArrowIcon />
                      </span>
                      <span className="sm:hidden">Tap or drag to serve</span>
                      <span className="hidden sm:inline">Click, drag, or press arrows to serve</span>
                    </span>
                    <span className="text-[11px] font-semibold" style={{ color: PONG_COLORS.readyPillSubInk }}>
                      {mode === '2p'
                        ? 'P1 Teal vs P2 Terracotta'
                        : `${activeDiffSpec.label} (${activeDiffSpec.tag})`}
                    </span>
                  </div>
                </div>
              )}

              {/* Resume Countdown (3 · 2 · 1) */}
              {gatePhase === 'countdown' && !over && (
                <div
                  data-testid="gate-countdown"
                  aria-live="polite"
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                >
                  <span
                    className="inline-flex h-20 w-20 items-center justify-center rounded-full border-[3px] text-5xl font-extrabold tabular-nums"
                    style={{
                      backgroundColor: PONG_COLORS.modalBg,
                      borderColor: PONG_COLORS.modalBorder,
                      color: PONG_COLORS.inkDeep,
                      boxShadow: `0 4px 0 ${PONG_COLORS.modalShadow}`,
                    }}
                  >
                    {countdown > 0 ? countdown : ''}
                  </span>
                </div>
              )}

              {/* Paused Dialog (0-spin rAF · Resume auto-focused) */}
              {gatePhase === 'paused' && !over && !pendingConfirm && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Game paused"
                  data-testid="gate-paused"
                  className="absolute inset-0 z-20 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: PONG_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[260px] flex-col items-center gap-2 rounded-2xl border-[3px] px-5 py-4 text-center"
                    style={{
                      backgroundColor: PONG_COLORS.modalBg,
                      borderColor: PONG_COLORS.modalBorder,
                      boxShadow: `0 4px 0 ${PONG_COLORS.modalShadow}`,
                      color: PONG_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-xl font-extrabold tracking-tight">Paused</p>
                    <p className="text-xs font-bold tabular-nums sm:text-sm" style={{ color: PONG_COLORS.inkSoft }}>
                      {mode === '2p' ? 'P1' : 'You'} {hud.player} – {hud.cpu} {mode === '2p' ? 'P2' : 'CPU'} · Best Rally{' '}
                      {hud.bestRally}
                    </p>
                    <div className="mt-1 flex w-full items-center justify-center gap-2">
                      <button
                        ref={resumeBtnRef}
                        type="button"
                        data-testid="gate-resume"
                        onClick={resumeGame}
                        className="btn-press pg-primary-btn pg-focus min-h-11 flex-1 rounded-xl px-4 text-sm font-extrabold transition-colors"
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        data-testid="pong-pause-new-btn"
                        onClick={(e) => requestAction({ kind: 'new' }, e.currentTarget)}
                        className="btn-press pg-secondary-btn pg-focus min-h-11 rounded-xl px-3.5 text-sm font-bold transition-colors"
                      >
                        New
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* UX #8 Mid-Match Confirmation Modal */}
              {pendingConfirm && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Confirm match reset"
                  data-testid="pong-confirm-dialog"
                  className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: PONG_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[288px] flex-col items-center gap-2.5 rounded-2xl border-[3px] px-4 py-4 text-center"
                    style={{
                      backgroundColor: PONG_COLORS.modalBg,
                      borderColor: PONG_COLORS.modalBorder,
                      boxShadow: `0 4px 0 ${PONG_COLORS.modalShadow}`,
                      color: PONG_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-base font-extrabold tracking-tight">Reset current match?</p>
                    <p className="text-xs font-semibold leading-snug" style={{ color: PONG_COLORS.inkSoft }}>
                      {confirmMessage}
                    </p>
                    <div className="mt-1 flex w-full items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="pong-confirm-cancel"
                        onClick={cancelConfirm}
                        className="btn-press pg-secondary-btn pg-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Keep playing
                      </button>
                      <button
                        type="button"
                        data-testid="pong-confirm-accept"
                        onClick={acceptConfirm}
                        className="btn-press pg-primary-btn pg-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* End-of-Match Overlay (0 blurred paddle bleed · 400ms shield · Play again + View court + Step-up CTA) */}
              <GameOverlay
                show={over && !viewingCourt}
                variant={phase === 'won' || mode === '2p' ? 'win' : 'lose'}
                title={endTitle}
                testId="game-over"
                tone="cozy"
                compact
                keepSeat
                quietNext
              >
                <div
                  data-testid="pong-end-mode-badge"
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold leading-tight"
                  style={
                    phase === 'won' || mode === '2p'
                      ? {
                          backgroundColor: PONG_COLORS.p1PillBg,
                          borderColor: PONG_COLORS.p1PillBorder,
                          color: PONG_COLORS.p1PillInk,
                        }
                      : {
                          backgroundColor: PONG_COLORS.p2PillBg,
                          borderColor: PONG_COLORS.p2PillBorder,
                          color: PONG_COLORS.p2PillInk,
                        }
                  }
                >
                  <span>{endModeLabel}</span>
                  {mode === 'cpu' && phase === 'won' && best > 0 && (
                    <span data-testid="pong-end-win-badge" className="tabular-nums">
                      · Win #{best}
                    </span>
                  )}
                </div>

                <div className="grid w-full grid-cols-3 gap-1.5" data-testid="pong-end-stats">
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1.5 py-1 text-center"
                    style={
                      phase === 'won'
                        ? {
                            backgroundColor: PONG_COLORS.p1PillBg,
                            borderColor: PONG_COLORS.p1PillBorder,
                            color: PONG_COLORS.p1PillInk,
                          }
                        : {
                            backgroundColor: PONG_COLORS.statBoxBg,
                            borderColor: PONG_COLORS.statBoxBorder,
                            color: PONG_COLORS.inkDeep,
                          }
                    }
                  >
                    <span
                      className="text-[10px] font-bold uppercase leading-none"
                      style={{ color: phase === 'won' ? PONG_COLORS.p1PillInk : PONG_COLORS.inkSoft }}
                    >
                      Score
                    </span>
                    <span data-testid="pong-end-score" className="mt-0.5 text-sm font-extrabold tabular-nums leading-none">
                      {hud.player} – {hud.cpu}
                    </span>
                  </div>
                  <div
                    data-highlight={hasHighRally ? 'true' : undefined}
                    className="flex flex-col items-center justify-center rounded-lg border px-1.5 py-1 text-center"
                    style={
                      hasHighRally
                        ? {
                            backgroundColor: PONG_COLORS.rallyWarmBg,
                            borderColor: PONG_COLORS.rallyWarmBorder,
                            color: PONG_COLORS.rallyWarmInk,
                          }
                        : {
                            backgroundColor: PONG_COLORS.statBoxBg,
                            borderColor: PONG_COLORS.statBoxBorder,
                            color: PONG_COLORS.inkDeep,
                          }
                    }
                  >
                    <span
                      className="text-[10px] font-bold uppercase leading-none"
                      style={{ color: hasHighRally ? PONG_COLORS.rallyWarmInk : PONG_COLORS.inkSoft }}
                    >
                      Best Rally
                    </span>
                    <span data-testid="pong-end-best-rally" className="mt-0.5 text-sm font-extrabold tabular-nums leading-none">
                      {hud.bestRally}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1.5 py-1 text-center"
                    style={{
                      backgroundColor: PONG_COLORS.statBoxBg,
                      borderColor: PONG_COLORS.statBoxBorder,
                      color: PONG_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[10px] font-bold uppercase leading-none" style={{ color: PONG_COLORS.inkSoft }}>
                      Hits
                    </span>
                    <span data-testid="pong-end-hits" className="mt-0.5 text-sm font-extrabold tabular-nums leading-none">
                      {hud.totalHits}
                    </span>
                  </div>
                </div>

                <div className="flex w-full items-center justify-center gap-1.5">
                  <button
                    type="button"
                    data-testid="pong-play-again-btn"
                    onClick={onOverlayPlayAgain}
                    className="btn-press pg-primary-btn pg-focus inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3 text-xs font-extrabold transition-colors sm:text-sm"
                  >
                    Play again
                  </button>
                  <button
                    type="button"
                    data-testid="pong-view-court-btn"
                    onClick={onOverlayViewCourt}
                    className="btn-press pg-secondary-btn pg-focus inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
                  >
                    <EyeIcon />
                    <span>View court</span>
                  </button>
                </div>

                {nextTier && (
                  <button
                    type="button"
                    data-testid="pong-step-up-btn"
                    onClick={(e) => onOverlayStepUp(e, nextTier)}
                    className="btn-press pg-teal-btn pg-focus inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                  >
                    <StepUpIcon />
                    <span>
                      Try {DIFFICULTY_CONFIGS[nextTier].label} ({DIFFICULTY_CONFIGS[nextTier].tag})
                    </span>
                  </button>
                )}
              </GameOverlay>

              {/* View Court Floating Action Strip */}
              {over && viewingCourt && (
                <div
                  data-testid="pong-review-bar"
                  className="absolute inset-x-0 bottom-3 z-20 flex items-center justify-center gap-2 px-3"
                >
                  <button
                    type="button"
                    data-testid="pong-show-result-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      setViewingCourt(false)
                    }}
                    className="btn-press pg-secondary-btn pg-focus inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold transition-colors"
                  >
                    Show result
                  </button>
                  <button
                    type="button"
                    data-testid="pong-review-play-again-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      startFreshMatch()
                    }}
                    className="btn-press pg-primary-btn pg-focus inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-extrabold transition-colors"
                  >
                    Play again
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Single-Row 44px Mode & Difficulty Selector (safety margin + live-rally dimming) */}
          <div
            role="group"
            aria-label="Match mode and CPU difficulty"
            data-testid="pong-mobile-mode-strip"
            data-live-dimmed={isLiveRally ? 'true' : undefined}
            className={`mt-2.5 grid grid-cols-4 gap-1 rounded-xl border-2 p-0.5 transition-opacity lg:hidden ${isLiveRally ? 'pg-mode-strip-live' : ''}`}
            style={{
              backgroundColor: PONG_COLORS.segmentTrackBg,
              borderColor: PONG_COLORS.segmentBorder,
            }}
          >
            {GARDEN_DIFFICULTIES.map((d) => {
              const active = mode === 'cpu' && difficulty === d
              const cfg = DIFFICULTY_CONFIGS[d]
              return (
                <button
                  key={d}
                  type="button"
                  data-testid={`pong-mobile-diff-${d}`}
                  aria-pressed={active}
                  aria-label={`CPU ${cfg.label} (${cfg.tag})`}
                  onClick={(e) => {
                    const t = e.currentTarget
                    blurOnPointer(e)
                    requestAction({ kind: 'preset', mode: 'cpu', difficulty: d }, t)
                  }}
                  className="btn-press pg-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors"
                  style={{
                    backgroundColor: active ? PONG_COLORS.btnActiveBg : PONG_COLORS.btnBg,
                    color: active ? PONG_COLORS.btnActiveInk : PONG_COLORS.btnInk,
                    border: active
                      ? `2px solid ${PONG_COLORS.btnActiveBorder}`
                      : `1.5px solid ${PONG_COLORS.segmentBorder}`,
                  }}
                >
                  <span className="text-xs font-extrabold">{cfg.label}</span>
                  <span className="text-[10px] font-bold leading-none">{cfg.tag}</span>
                </button>
              )
            })}
            <button
              type="button"
              data-testid="pong-mobile-mode-2p"
              aria-pressed={mode === '2p'}
              aria-label="2P Local split-court match"
              onClick={(e) => {
                const t = e.currentTarget
                blurOnPointer(e)
                requestAction({ kind: 'preset', mode: '2p' }, t)
              }}
              className="btn-press pg-focus flex h-11 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors"
              style={{
                backgroundColor: mode === '2p' ? PONG_COLORS.btnActiveBg : PONG_COLORS.btnBg,
                color: mode === '2p' ? PONG_COLORS.btnActiveInk : PONG_COLORS.btnInk,
                border:
                  mode === '2p'
                    ? `2px solid ${PONG_COLORS.btnActiveBorder}`
                    : `1.5px solid ${PONG_COLORS.segmentBorder}`,
              }}
            >
              <span className="text-xs font-extrabold">2P</span>
              <span className="text-[10px] font-bold leading-none">Local</span>
            </button>
          </div>

          {/* Platform-split 1-line hint (hidden on lg desktop where side panel shows controls) */}
          <p
            data-testid="pong-hint"
            className="mt-1.5 text-center text-xs font-semibold leading-snug [text-wrap:balance] sm:mt-2 sm:text-sm lg:hidden"
            style={{ color: PONG_COLORS.inkSoft }}
          >
            <span className="sm:hidden">{hint.mobile}</span>
            <span className="hidden sm:inline">{hint.desktop}</span>
          </p>
        </div>

        {/* Desktop Garden Match Info & Strategy Side Panel (>= 1024px) */}
        <aside
          aria-label="Match settings and court guide"
          data-testid="pong-side-panel"
          className="hidden flex-col justify-between gap-3 rounded-2xl border-2 p-3.5 lg:flex"
          style={{
            backgroundColor: PONG_COLORS.panelBg,
            borderColor: PONG_COLORS.panelBorder,
            color: PONG_COLORS.inkDeep,
          }}
        >
          {/* Mode Segmented Control */}
          <div>
            <div
              className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: PONG_COLORS.inkSoft }}
            >
              Match Mode
            </div>
            <div
              role="group"
              aria-label="Game mode"
              className="grid grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
              style={{
                backgroundColor: PONG_COLORS.segmentTrackBg,
                borderColor: PONG_COLORS.segmentBorder,
              }}
            >
              {(['cpu', '2p'] as const).map((m) => {
                const active = mode === m
                return (
                  <button
                    key={m}
                    type="button"
                    data-testid={`pong-mode-${m}`}
                    aria-pressed={active}
                    onClick={(e) => {
                      const t = e.currentTarget
                      blurOnPointer(e)
                      requestAction({ kind: 'mode', mode: m }, t)
                    }}
                    className="btn-press pg-focus flex h-11 items-center justify-center rounded-lg px-2 text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor: active ? PONG_COLORS.btnActiveBg : PONG_COLORS.btnBg,
                      color: active ? PONG_COLORS.btnActiveInk : PONG_COLORS.btnInk,
                      border: active
                        ? `2px solid ${PONG_COLORS.btnActiveBorder}`
                        : `1.5px solid ${PONG_COLORS.segmentBorder}`,
                    }}
                  >
                    {m === 'cpu' ? 'vs CPU' : '2P Local'}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3-Tier AI Difficulty Selector */}
          {mode === 'cpu' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: PONG_COLORS.inkSoft }}
                >
                  CPU Level
                </span>
                <span className="text-[11px] font-extrabold" style={{ color: PONG_COLORS.inkDeep }}>
                  {activeDiffSpec.tag}
                </span>
              </div>
              <div
                role="group"
                aria-label="CPU difficulty"
                className="grid grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                style={{
                  backgroundColor: PONG_COLORS.segmentTrackBg,
                  borderColor: PONG_COLORS.segmentBorder,
                }}
              >
                {GARDEN_DIFFICULTIES.map((d) => {
                  const cfg = DIFFICULTY_CONFIGS[d]
                  const active = difficulty === d
                  return (
                    <button
                      key={d}
                      type="button"
                      data-testid={`pong-diff-${d}`}
                      aria-pressed={active}
                      title={cfg.description}
                      onClick={(e) => {
                        const t = e.currentTarget
                        blurOnPointer(e)
                        requestAction({ kind: 'difficulty', difficulty: d }, t)
                      }}
                      className="btn-press pg-focus flex h-11 items-center justify-center rounded-lg px-1.5 text-xs font-extrabold transition-colors"
                      style={{
                        backgroundColor: active ? PONG_COLORS.btnActiveBg : PONG_COLORS.btnBg,
                        color: active ? PONG_COLORS.btnActiveInk : PONG_COLORS.btnInk,
                        border: active
                          ? `2px solid ${PONG_COLORS.btnActiveBorder}`
                          : `1.5px solid ${PONG_COLORS.segmentBorder}`,
                      }}
                    >
                      {cfg.label}
                    </button>
                  )
                })}
              </div>
              <p
                className="mt-1.5 text-[11px] font-medium leading-snug [text-wrap:balance]"
                style={{ color: PONG_COLORS.inkSoft }}
              >
                {activeDiffSpec.description}
              </p>
            </div>
          )}

          {/* Live Rally & Match Telemetry */}
          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl border p-2 text-center"
            style={{
              backgroundColor: PONG_COLORS.statBoxBg,
              borderColor: PONG_COLORS.panelRule,
            }}
          >
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: PONG_COLORS.inkSoft }}>
                Rally
              </div>
              <div data-testid="pong-panel-rally" className="text-sm font-extrabold tabular-nums">
                {hud.rally}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: PONG_COLORS.inkSoft }}>
                Best
              </div>
              <div data-testid="pong-panel-best-rally" className="text-sm font-extrabold tabular-nums">
                {hud.bestRally}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: PONG_COLORS.inkSoft }}>
                Hits
              </div>
              <div data-testid="pong-panel-hits" className="text-sm font-extrabold tabular-nums">
                {hud.totalHits}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Desktop Full-Width Paddle Key & Compact Controls Strip (>= 1024px · 0 duplicate hints) */}
      <div
        data-testid="pong-desktop-guide-bar"
        className="mt-3 hidden min-h-11 items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2 text-xs lg:flex"
        style={{
          backgroundColor: PONG_COLORS.panelBg,
          borderColor: PONG_COLORS.panelBorder,
          color: PONG_COLORS.inkDeep,
        }}
      >
        <div className="flex shrink-0 items-center gap-3 font-extrabold">
          <span className="inline-flex items-center gap-1.5" style={{ color: PONG_COLORS.p1PillInk }}>
            <PaddleBadgeIcon side="player" />
            <span>{mode === '2p' ? 'P1 · Solid' : 'You · Solid'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5" style={{ color: PONG_COLORS.p2PillInk }}>
            <PaddleBadgeIcon side="cpu" />
            <span>{mode === '2p' ? 'P2 · Striped' : 'CPU · Striped'}</span>
          </span>
        </div>
        <p className="text-right text-xs font-semibold [text-wrap:balance]" style={{ color: PONG_COLORS.inkSoft }}>
          <span className="font-extrabold" style={{ color: PONG_COLORS.inkDeep }}>
            {mode === '2p' ? 'P1: W / S · P2: ↑ / ↓' : 'Move: Mouse, ↑ / ↓, or W / S'}
          </span>
          {' · Fast swings curve spin · P pauses'}
        </p>
      </div>
    </div>
  )
}
