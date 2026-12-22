'use client'

import { PlayZone } from '@/components/game-shell/PlayZone'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  FLAPPY_COLORS,
  GARDEN_DESKTOP_W,
  GARDEN_FIELD_H,
  GARDEN_MIN_W,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  createGardenFlappy,
  drawGardenFlappy,
  medalForScore,
  nextMedalForScore,
  resizeGardenField,
  statusHintCopy,
  stepGardenFlappy,
  type FlappyUiPhase,
  type GardenFlappyState,
} from '@/lib/games/flappy/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay } from '@/components/game-shell'

type GatePhase = 'ready' | 'running' | 'paused' | 'over'

const FLAPPY_STYLE = `
main[data-world="garden"]:has([data-flappy-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-flappy-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-flappy-root]) > h1.garden-page-title {
    margin-bottom: 0.25rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-flappy-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.25rem;
    padding-inline: 0.375rem;
    gap: 0.375rem;
    font-size: 11px;
    letter-spacing: -0.01em;
    line-height: 1.2;
  }
  main[data-world="garden"]:has([data-flappy-root]) [data-testid="objective"] > span:last-child {
    text-wrap: balance;
  }
  main[data-world="garden"] [data-garden-board]:has([data-flappy-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-flappy-root] .fl-hud-pill {
  height: 44px;
  border: 1.5px solid ${FLAPPY_COLORS.pillBorder};
  background-color: ${FLAPPY_COLORS.pillBg};
  color: ${FLAPPY_COLORS.inkDeep};
}
[data-flappy-root] .fl-hud-label {
  font-size: 10px;
  line-height: 1.05;
  letter-spacing: 0.02em;
  color: ${FLAPPY_COLORS.inkSoft};
}
[data-flappy-root] .fl-hud-val {
  font-size: 13px;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
[data-flappy-root] .fl-hud-medal-val {
  font-size: 11px;
  line-height: 1.15;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}
[data-flappy-root] .fl-pill-score { width: 48px; }
[data-flappy-root] .fl-pill-best  { width: 48px; }
[data-flappy-root] .fl-pill-medal { width: 74px; }
[data-flappy-root] .fl-btn-new    { width: 46px; font-size: 12px; }
@media (min-width: 380px) {
  [data-flappy-root] .fl-hud-medal-val { font-size: 12px; letter-spacing: 0; }
  [data-flappy-root] .fl-pill-score { width: 54px; }
  [data-flappy-root] .fl-pill-best  { width: 54px; }
  [data-flappy-root] .fl-pill-medal { width: 82px; }
  [data-flappy-root] .fl-btn-new    { width: 50px; }
}
@media (min-width: 640px) {
  [data-flappy-root] .fl-hud-label     { font-size: 11px; letter-spacing: 0.05em; }
  [data-flappy-root] .fl-hud-val       { font-size: 14px; }
  [data-flappy-root] .fl-hud-medal-val { font-size: 14px; }
  [data-flappy-root] .fl-pill-score { width: 78px; }
  [data-flappy-root] .fl-pill-best  { width: 78px; }
  [data-flappy-root] .fl-pill-medal { width: 116px; }
  [data-flappy-root] .fl-btn-new    { width: 88px; font-size: 14px; }
}
[data-flappy-root] .fl-hud-btn {
  height: 44px;
  min-width: 44px;
  border: 1.5px solid ${FLAPPY_COLORS.btnBorder};
  background-color: ${FLAPPY_COLORS.btnBg};
  color: ${FLAPPY_COLORS.btnInk};
}
[data-flappy-root] .fl-hud-btn[aria-pressed="true"] {
  background-color: ${FLAPPY_COLORS.btnActiveBg};
  border-color: ${FLAPPY_COLORS.btnActiveBorder};
  color: ${FLAPPY_COLORS.btnActiveInk};
}
[data-flappy-root] .fl-hud-btn:disabled {
  opacity: 1;
  background-color: ${FLAPPY_COLORS.btnDisabledBg};
  border-color: ${FLAPPY_COLORS.btnDisabledBorder};
  border-style: dashed;
  color: ${FLAPPY_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-flappy-root] .fl-focus:focus-visible,
[data-flappy-root] button:focus-visible,
[data-flappy-root] a:focus-visible {
  outline: 3px solid ${FLAPPY_COLORS.focusRing};
  outline-offset: 2px;
}
[data-flappy-root] .fl-canvas-focus:focus-visible {
  outline: 3px solid ${FLAPPY_COLORS.focusRingLight};
  outline-offset: -5px;
}
[data-flappy-root] .fl-board-stage:has(canvas:focus-visible) .fl-canvas-focus-ring {
  box-shadow: inset 0 0 0 3px ${FLAPPY_COLORS.focusRingLight}, inset 0 0 0 6px ${FLAPPY_COLORS.focusRingDark};
}
[data-flappy-root] .fl-primary-btn {
  background-color: ${FLAPPY_COLORS.primaryBtnBg};
  color: ${FLAPPY_COLORS.primaryBtnInk};
  border: 2px solid ${FLAPPY_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${FLAPPY_COLORS.primaryBtnShadow};
}
[data-flappy-root] .fl-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-flappy-root] .fl-secondary-btn {
  border: 2px solid ${FLAPPY_COLORS.btnBorder};
  background-color: ${FLAPPY_COLORS.btnBg};
  color: ${FLAPPY_COLORS.btnInk};
}
[data-flappy-root] .fl-board-frame {
  background-color: ${FLAPPY_COLORS.boardFrameBg};
  border: 2px solid ${FLAPPY_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${FLAPPY_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-flappy-root] .fl-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${FLAPPY_COLORS.boardShadow};
  }
}
@keyframes fl-impact-shake {
  0%, 100% { transform: translate3d(0, 0, 0); }
  25% { transform: translate3d(-4px, 2px, 0); }
  55% { transform: translate3d(4px, -2px, 0); }
  80% { transform: translate3d(-2px, 1px, 0); }
}
[data-flappy-root] .fl-shake-once {
  animation: fl-impact-shake 180ms ease-out 1;
}
@keyframes fl-petal-burst {
  0% { opacity: 0; transform: translate3d(0, -10px, 0) scale(0.72); }
  55% { opacity: 1; transform: translate3d(0, 2px, 0) scale(1.06); }
  100% { opacity: 0.92; transform: translate3d(0, 0, 0) scale(1); }
}
[data-flappy-root] .fl-celebration-piece {
  transform-box: fill-box;
  transform-origin: center;
  animation: fl-petal-burst 760ms cubic-bezier(0.22, 1, 0.36, 1) 1 both;
}
[data-flappy-root] [role="alertdialog"] {
  z-index: 25;
  background-color: ${FLAPPY_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.25rem;
  overflow: hidden;
}
[data-flappy-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-flappy-root] [data-overlay-panel] {
  position: relative;
  isolation: isolate;
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.1875rem;
  padding: 0.375rem 0.625rem;
}
[data-flappy-root] [data-overlay-panel] > p:first-child {
  font-size: 1.25rem;
  line-height: 1.15;
}
[data-flappy-root] [data-overlay-panel] > p,
[data-flappy-root] [data-overlay-panel] > a,
[data-flappy-root] [data-overlay-panel] > form,
[data-flappy-root] [data-overlay-panel] > div > *:not([data-testid="flappy-celebration"]) {
  position: relative;
  z-index: 1;
}
[data-flappy-root] [data-overlay-panel] > div {
  gap: 0.25rem;
}
[data-flappy-root] [data-testid="overlay-goal-hint"] {
  color: ${FLAPPY_COLORS.overlayGoalInk};
  font-size: 0.75rem;
  line-height: 1.2;
}
[data-flappy-root] [data-testid="overlay-submit-form"] {
  max-width: 100%;
}
[data-flappy-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
@media (min-width: 640px) {
  [data-flappy-root] [role="alertdialog"] {
    padding: 0.5rem;
  }
  [data-flappy-root] [data-overlay-panel] {
    max-width: 368px;
    gap: 0.5rem;
    padding: 0.875rem 1.25rem;
  }
  [data-flappy-root] [data-overlay-panel] > p:first-child {
    font-size: 1.4rem;
    line-height: 1.2;
  }
  [data-flappy-root] [data-overlay-panel] > div {
    gap: 0.5rem;
  }
  [data-flappy-root] [data-testid="overlay-goal-hint"] {
    font-size: 0.875rem;
    line-height: 1.3;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-flappy-root] .anim-board-in,
  [data-flappy-root] .anim-overlay-in,
  [data-flappy-root] .anim-backdrop-in,
  [data-flappy-root] .anim-float,
  [data-flappy-root] .fl-shake-once,
  [data-flappy-root] .fl-celebration-piece {
    animation: none !important;
    transition: none !important;
  }
}
`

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

function MedalIcon({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      data-icon-color={color}
      className="shrink-0"
    >
      <path d="M8 2H16L14 9H10L8 2Z" fill={color} opacity="0.82" />
      <circle cx="12" cy="15" r="7" fill={color} stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 11.4L13.1 13.7L15.6 14L13.8 15.8L14.2 18.2L12 17L9.8 18.2L10.2 15.8L8.4 14L10.9 13.7L12 11.4Z"
        fill={FLAPPY_COLORS.pillBg}
      />
    </svg>
  )
}

function CelebrationConfetti() {
  return (
    <div
      data-testid="flappy-celebration"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
    >
      <svg
        viewBox="0 0 320 96"
        preserveAspectRatio="xMidYMin meet"
        className="absolute inset-x-0 top-0 w-full"
        fill="none"
      >
        <g className="fl-celebration-piece" style={{ animationDelay: '0ms' }}>
          <ellipse cx="22" cy="20" rx="7.5" ry="4" transform="rotate(-28 22 20)" fill={FLAPPY_COLORS.celebrationCoral} />
          <path d="M50 14L52.4 20.6L59 23L52.4 25.4L50 32L47.6 25.4L41 23L47.6 20.6Z" fill={FLAPPY_COLORS.celebrationGold} />
          <ellipse cx="298" cy="20" rx="7.5" ry="4" transform="rotate(28 298 20)" fill={FLAPPY_COLORS.celebrationCoral} />
          <path d="M270 14L272.4 20.6L279 23L272.4 25.4L270 32L267.6 25.4L261 23L267.6 20.6Z" fill={FLAPPY_COLORS.celebrationGold} />
        </g>
        <g className="fl-celebration-piece" style={{ animationDelay: '70ms' }}>
          <ellipse cx="18" cy="52" rx="6.5" ry="3.4" transform="rotate(32 18 52)" fill={FLAPPY_COLORS.celebrationLeaf} />
          <circle cx="38" cy="42" r="3" fill={FLAPPY_COLORS.celebrationSky} />
          <ellipse cx="302" cy="52" rx="6.5" ry="3.4" transform="rotate(-32 302 52)" fill={FLAPPY_COLORS.celebrationLeaf} />
          <circle cx="282" cy="42" r="3" fill={FLAPPY_COLORS.celebrationSky} />
        </g>
        <g className="fl-celebration-piece" style={{ animationDelay: '130ms' }}>
          <path d="M28 74L29.8 78.8L34.5 80.5L29.8 82.2L28 87L26.2 82.2L21.5 80.5L26.2 78.8Z" fill={FLAPPY_COLORS.celebrationGold} />
          <path d="M292 74L293.8 78.8L298.5 80.5L293.8 82.2L292 87L290.2 82.2L285.5 80.5L290.2 78.8Z" fill={FLAPPY_COLORS.celebrationGold} />
        </g>
      </svg>
      <svg
        viewBox="0 0 320 40"
        preserveAspectRatio="xMidYMax meet"
        className="absolute inset-x-0 bottom-0 w-full"
        fill="none"
      >
        <g className="fl-celebration-piece" style={{ animationDelay: '160ms' }}>
          <ellipse cx="22" cy="22" rx="6" ry="3.2" transform="rotate(-22 22 22)" fill={FLAPPY_COLORS.celebrationCoral} />
          <circle cx="40" cy="28" r="2.6" fill={FLAPPY_COLORS.celebrationLeaf} />
          <ellipse cx="298" cy="22" rx="6" ry="3.2" transform="rotate(22 298 22)" fill={FLAPPY_COLORS.celebrationCoral} />
          <circle cx="280" cy="28" r="2.6" fill={FLAPPY_COLORS.celebrationLeaf} />
        </g>
      </svg>
    </div>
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

export function GameFlappy({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [score, setScore] = useState(0)
  const newBestRef = useRef(false)
  const [newBest, setNewBest] = useState(false)
  const [phase, setPhase] = useState<FlappyUiPhase>('ready')
  const [ready, setReady] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [impactShake, setImpactShake] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()
  const reducedMotionRef = useRef(reducedRef)
  reducedMotionRef.current = reducedRef

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const gameRef = useRef<GardenFlappyState | null>(null)
  const phaseRef = useRef<FlappyUiPhase>('ready')
  const gatePhaseRef = useRef<GatePhase>('ready')
  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const flapQueuedRef = useRef(false)
  const cssSizeRef = useRef({ w: GARDEN_DESKTOP_W, h: GARDEN_FIELD_H })
  const bestRef = useRef(0)
  const endedAtRef = useRef(-Infinity)
  const lastBoardPointerAtRef = useRef(-Infinity)
  const overlayGuardTimerRef = useRef<number | null>(null)
  const stopLoopRef = useRef<() => void>(() => {})
  const armOverlayGuardRef = useRef<() => void>(() => {})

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

  // ---- Draw ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const g = gameRef.current
    if (!canvas || !g) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const scale = (cssSizeRef.current.h / GARDEN_FIELD_H) * dpr
    ctx.setTransform(scale, 0, 0, scale, 0, 0)

    drawGardenFlappy(ctx, g, {
      reduced: reducedRef.current,
      readyMode: phaseRef.current === 'ready',
      showScoreOverlay: phaseRef.current === 'playing' || phaseRef.current === 'paused',
    })
  }, [reducedRef])

  // ---- Loop (playing 중일 때만 rAF 회전 · ready/paused/over 0-스핀) ----
  const frame = useCallback(
    (ts: number) => {
      rafRef.current = 0
      const g = gameRef.current
      if (!g || gatePhaseRef.current !== 'running' || phaseRef.current !== 'playing' || g.over) {
        lastTsRef.current = 0
        return
      }
      const last = lastTsRef.current || ts
      lastTsRef.current = ts
      const dt = (ts - last) / (1000 / 60)

      const flap = flapQueuedRef.current
      flapQueuedRef.current = false
      if (flap) {
        play('flip')
      }
      const s = stepGardenFlappy(g, { dt, flap, reducedMotion: reducedMotionRef.current.current }, Math.random)
      gameRef.current = s

      if (s.events.scored) {
        play('eat')
        setScore(s.score)
        if (s.score > bestRef.current) {
          bestRef.current = s.score
          setBest(s.score)
            localStorage.setItem(storageKey, String(s.score))
          newBestRef.current = true
        }
      }
      if (s.events.crashed) {
        play(newBestRef.current ? 'win' : 'lose')
        setNewBest(newBestRef.current)
        gatePhaseRef.current = 'over'
        phaseRef.current = 'over'
        stopLoopRef.current()
        armOverlayGuardRef.current()
        if (!reducedMotionRef.current.current) setImpactShake(true)
        setPhase('over')
          recordFinish(storageKey.replace(/^best:/, ''))
      }

      draw()
      if (!s.over && gatePhaseRef.current === 'running' && phaseRef.current === 'playing') {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        lastTsRef.current = 0
      }
    },
    [draw, gatePhaseRef, play, storageKey],
  )

  const startLoop = useCallback(() => {
    if (rafRef.current !== 0) return
    if (gatePhaseRef.current !== 'running' || phaseRef.current !== 'playing') return
    if (!gameRef.current || gameRef.current.over) return
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame(frame)
  }, [frame])

  // ---- Responsive canvas (DPR + ResizeObserver, 균일 1:1 원형 스케일) ----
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
    const logicalW = Math.max(
      GARDEN_MIN_W,
      Math.min(580, Math.ceil((cssW / cssH) * GARDEN_FIELD_H)),
    )
    if (gameRef.current) {
      gameRef.current = resizeGardenField(gameRef.current, logicalW)
    }
    draw()
  }, [draw])

  // ---- Pause / Resume (0-스핀 rAF 정지/재개) ----
  const pauseGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return
    flapQueuedRef.current = false
    gatePhaseRef.current = 'paused'
    phaseRef.current = 'paused'
    stopLoop()
    setPhase('paused')
    draw()
  }, [draw, stopLoop])

  const resumeGame = useCallback(() => {
    if (phaseRef.current !== 'paused') return
    gatePhaseRef.current = 'running'
    phaseRef.current = 'playing'
    setPhase('playing')
    draw()
    startLoop()
  }, [draw, startLoop])

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') pauseGame()
    else if (phaseRef.current === 'paused') resumeGame()
  }, [pauseGame, resumeGame])

  // ---- 1-Tap 즉시 이륙 & 날갯짓 ----
  const doFlap = useCallback(() => {
    const g = gameRef.current
    if (!g) return
    if (phaseRef.current === 'over' || phaseRef.current === 'paused') return
    if (gatePhaseRef.current === 'paused' || gatePhaseRef.current === 'over') return
    if (phaseRef.current === 'ready') {
      gatePhaseRef.current = 'running'
      phaseRef.current = 'playing'
      setPhase('playing')
      flapQueuedRef.current = true
      draw()
      startLoop()
      return
    }
    flapQueuedRef.current = true
  }, [draw, startLoop])

  // ---- 새 비행 (즉시 ready, 0-스핀 rAF) ----
  const restart = useCallback(() => {
    stopLoop()
    clearOverlayGuard()
    const currentW = gameRef.current?.fieldW ?? GARDEN_DESKTOP_W
    gameRef.current = createGardenFlappy(currentW)
    flapQueuedRef.current = false
    lastTsRef.current = 0
    gatePhaseRef.current = 'ready'
    phaseRef.current = 'ready'
    newBestRef.current = false
    setNewBest(false)
    setImpactShake(false)
    setScore(0)
    setPhase('ready')
    draw()
  }, [clearOverlayGuard, draw, stopLoop])

  // ---- Init (client only, SSR-safe, idle 시 rAF 0 공회전) ----
  useEffect(() => {
    setReady(true)
    gameRef.current = createGardenFlappy(GARDEN_DESKTOP_W)
    const stored = Number(localStorage.getItem(storageKey))
    const b = Number.isFinite(stored) ? stored : 0
    bestRef.current = b
    setBest(b)
    resize()
    draw()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (ro && wrapRef.current) ro.observe(wrapRef.current)
    return () => {
      stopLoop()
      clearOverlayGuard()
      ro?.disconnect()
    }
    // Mount once. resize/draw/stopLoop/clearOverlayGuard are stable useCallbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 탭 숨김 / 창 포커스 이탈 시 비행 중이면 자동 일시정지 + rAF 즉시 정지 ----
  useEffect(() => {
    const autoPause = () => {
      if (phaseRef.current === 'playing') pauseGame()
    }
    const onVisibility = () => {
      if (document.hidden) autoPause()
    }
    window.addEventListener('blur', autoPause)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', autoPause)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [pauseGame])

  // ---- Keyboard (Space/ArrowUp/W 날갯짓, P/Escape 일시정지 + 수정자·IME·repeat·입력창 가드) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return

      const k = e.key
      if (phaseRef.current === 'over') return

      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          e.preventDefault()
          togglePause()
        }
        return
      }

      if (phaseRef.current === 'paused') return

      const onInteractive =
        e.target instanceof Element && e.target.closest('button, a, [role="button"], summary') !== null
      if (onInteractive && (k === ' ' || k === 'Spacebar' || k === 'Enter')) return

      if (k === ' ' || k === 'Spacebar' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault()
        doFlap()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [doFlap, togglePause])

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch' && e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastBoardPointerAtRef.current = Date.now()
      e.preventDefault()
      doFlap()
    },
    [doFlap],
  )

  const onPointerEnd = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch' && e.isPrimary === false) return
    lastBoardPointerAtRef.current = Date.now()
  }, [])

  // ---- 오버레이 400ms 쉴드 + 500ms compat-click 차단 (detail === 0 키보드/AT 통과) ----
  const isCompatClickBlocked = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) return false
    const now = Date.now()
    return (
      now - endedAtRef.current < OVERLAY_SHIELD_MS ||
      now - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS
    )
  }, [])

  const onPlayAgainClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isCompatClickBlocked(e)) return
      if (e.detail > 0) e.currentTarget.blur()
      restart()
    },
    [isCompatClickBlocked, restart],
  )

  const earnedMedal = medalForScore(score)
  const nextMedal = nextMedalForScore(score)
  const hudMedalTier = nextMedal ? nextMedal.spec.tier : 'platinum'
  const hudMedalColor = nextMedal
    ? nextMedal.spec.icon
    : FLAPPY_COLORS.medalPlatinumIcon
  const hudMedalText = nextMedal ? `${nextMedal.spec.shortLabel} ${nextMedal.spec.threshold}` : 'PLT'
  const hudMedalDesktop = nextMedal ? `${nextMedal.spec.label} ${nextMedal.spec.threshold}` : 'Platinum'
  const hint = statusHintCopy(phase)
  const modalOpen = phase === 'paused' || phase === 'over'
  const showCelebration = phase === 'over' && (newBest || earnedMedal !== null)

  return (
    <div
      data-flappy-root
      data-phase={phase}
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      className="mx-auto w-full max-w-[680px] select-none"
    >
      <style>{FLAPPY_STYLE}</style>

      {/* 1행 44px 고정폭 정원 HUD (SCORE · BEST · MEDAL · Sound · Pause · New) — CLS 0px */}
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
          <div className="fl-hud-pill fl-pill-score flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="fl-hud-label font-bold uppercase">Score</span>
            <span data-testid="score" className="fl-hud-val font-extrabold">
              {score}
            </span>
          </div>
          <div className="fl-hud-pill fl-pill-best flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="fl-hud-label font-bold uppercase">Best</span>
            <span data-testid="best" className="fl-hud-val font-extrabold">
              {best}
            </span>
          </div>
          <div
            data-testid="flappy-hud-medal"
            data-medal-tier={hudMedalTier}
            className="fl-hud-pill fl-pill-medal flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none sm:px-1"
            aria-label={nextMedal ? `Next medal: ${nextMedal.spec.label} at ${nextMedal.spec.threshold}` : 'Platinum medal reached'}
          >
            <span className="fl-hud-label font-bold uppercase">{nextMedal ? 'Next' : 'Medal'}</span>
            <span className="fl-hud-medal-val inline-flex items-center justify-center gap-0.5 font-extrabold sm:gap-1">
              <MedalIcon color={hudMedalColor} size={12} />
              <span className="whitespace-nowrap sm:hidden">{hudMedalText}</span>
              <span className="hidden whitespace-nowrap sm:inline">{hudMedalDesktop}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-[3px] sm:gap-1.5">
          <button
            type="button"
            data-testid="flappy-mute-btn"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute' : 'Mute'}
            className="btn-press fl-hud-btn fl-focus inline-flex items-center justify-center rounded-lg"
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>

          <button
            type="button"
            data-testid="flappy-pause-btn"
            onClick={togglePause}
            disabled={!ready || phase === 'ready' || phase === 'over'}
            aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
            aria-pressed={phase === 'paused'}
            title={phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
            className="btn-press fl-hud-btn fl-focus inline-flex items-center justify-center rounded-lg"
          >
            {phase === 'paused' ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            data-testid="flappy-new-btn"
            onClick={restart}
            disabled={!ready}
            aria-label="New Game"
            className="btn-press fl-hud-btn fl-btn-new fl-focus inline-flex items-center justify-center whitespace-nowrap rounded-lg font-extrabold"
          >
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New Game</span>
          </button>
        </div>
      </div>

      {/* 정원 하늘 종이 판 보드 프레임 (모바일 1화면 수납 · 데스크톱 520:400 가로 시야) */}
      <div
        className={`fl-board-frame anim-board-in w-full rounded-2xl p-1.5 sm:p-2.5 ${impactShake ? 'fl-shake-once' : ''}`}
      >
        <div
          ref={wrapRef}
          className="fl-board-stage relative h-[372px] w-full overflow-hidden rounded-xl sm:h-auto sm:aspect-[540/400]"
          style={{ backgroundColor: FLAPPY_COLORS.paperBg }}
        >
          <canvas
            ref={canvasRef}
            data-testid="flappy-board"
            tabIndex={modalOpen ? -1 : 0}
            className="fl-canvas-focus block h-full w-full cursor-pointer"
            style={{ touchAction: 'pan-y' }}
            aria-label="Flappy garden sky game board — tap or press Space to flap"
          />
          <div
            data-testid="flappy-canvas-focus-ring"
            aria-hidden="true"
            className="fl-canvas-focus-ring pointer-events-none absolute inset-0 z-[15] rounded-xl"
          />

          {/* 조작 구역: 위 8%는 모바일 페이지 스크롤 여유 띠, 나머지는 즉시 1-Tap 이륙/날갯짓 (일시정지·종료 모달은 z-20/z-25 상위 배치) */}
          <PlayZone
            top={0.08}
            bottom={0}
            className={modalOpen ? 'pointer-events-none' : 'cursor-pointer'}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          />

          {/* 준비 상태(ready): 어두운 블러 모달 없이 살아있는 정원 하늘 하단에 가벼운 non-blocking 배지 */}
          {phase === 'ready' && (
            <div
              data-testid="gate-ready"
              className="pointer-events-none absolute inset-x-0 bottom-12 z-10 flex justify-center px-3"
            >
              <div
                className="flex flex-col items-center rounded-2xl border-2 px-4 py-2 text-center"
                style={{
                  backgroundColor: FLAPPY_COLORS.readyPillBg,
                  borderColor: FLAPPY_COLORS.readyPillBorder,
                  boxShadow: `0 3px 0 ${FLAPPY_COLORS.readyPillShadow}`,
                  color: FLAPPY_COLORS.readyPillInk,
                }}
              >
                <span className="text-sm font-extrabold tracking-tight sm:text-base">
                  <span className="sm:hidden">Tap anywhere to fly</span>
                  <span className="hidden sm:inline">Tap, click, or press Space to fly</span>
                </span>
                <span
                  className="text-[11px] font-semibold"
                  style={{ color: FLAPPY_COLORS.readyPillSubInk }}
                >
                  First flap takes off immediately
                </span>
              </div>
            </div>
          )}

          {/* 일시정지 종이 카드 (탭 숨김/P/버튼 정지 시 rAF 0 회전) */}
          {phase === 'paused' && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Game paused"
              data-testid="gate-paused"
              className="absolute inset-0 z-20 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: FLAPPY_COLORS.overlayBackdrop }}
            >
              <div
                className="flex w-full max-w-[248px] flex-col items-center gap-2 rounded-2xl border-[3px] px-5 py-4 text-center"
                style={{
                  backgroundColor: FLAPPY_COLORS.modalBg,
                  borderColor: FLAPPY_COLORS.modalBorder,
                  boxShadow: `0 4px 0 ${FLAPPY_COLORS.modalShadow}`,
                  color: FLAPPY_COLORS.inkDeep,
                }}
              >
                <p className="text-xl font-extrabold tracking-tight">Paused</p>
                <p
                  className="text-xs font-bold tabular-nums sm:text-sm"
                  style={{ color: FLAPPY_COLORS.inkSoft }}
                >
                  Score {score} · Best {best}
                </p>
                <div className="mt-1 flex w-full items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="flappy-resume-btn"
                    onClick={resumeGame}
                    className="btn-press fl-primary-btn fl-focus min-h-11 flex-1 rounded-xl px-4 text-sm font-extrabold"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    data-testid="flappy-pause-new-btn"
                    onClick={restart}
                    className="btn-press fl-secondary-btn fl-focus min-h-11 rounded-xl px-3.5 text-sm font-bold"
                  >
                    New
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 컴팩트 Game Over 카드 (충돌 지점 배경 유지 · keepSeat로 보드 팽창 0px · 400ms 쉴드) */}
          <GameOverlay
            show={phase === 'over'}
            variant="lose"
            title="Game Over"
            testId="game-over"
            tone="cozy"
            compact
            keepSeat
            quietNext
          >
            {showCelebration && <CelebrationConfetti />}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {earnedMedal ? (
                <span
                  data-testid="flappy-medal-badge"
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: earnedMedal.bg,
                    borderColor: earnedMedal.border,
                    color: earnedMedal.ink,
                  }}
                >
                  <MedalIcon color={earnedMedal.icon} size={13} />
                  <span>{earnedMedal.label} Medal</span>
                </span>
              ) : (
                <span
                  data-testid="flappy-next-medal"
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    backgroundColor: FLAPPY_COLORS.medalNoneBg,
                    borderColor: FLAPPY_COLORS.medalNoneBorder,
                    color: FLAPPY_COLORS.medalNoneInk,
                  }}
                >
                  <MedalIcon color={FLAPPY_COLORS.medalNoneIcon} size={13} />
                  <span>{nextMedal ? `${nextMedal.remaining} to ${nextMedal.spec.label}` : 'Platinum'}</span>
                </span>
              )}
              {newBest && (
                <span
                  data-testid="flappy-new-best-badge"
                  className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: FLAPPY_COLORS.badgeBestBg,
                    color: FLAPPY_COLORS.badgeBestInk,
                  }}
                >
                  New best!
                </span>
              )}
            </div>

            <p
              data-testid="flappy-result-summary"
              className="text-sm font-bold tabular-nums"
              style={{ color: FLAPPY_COLORS.inkDeep }}
            >
              Score: {score} · Best: {best}
              {earnedMedal && nextMedal ? ` · ${nextMedal.remaining} to ${nextMedal.spec.label}` : ''}
            </p>

            <GameButton
              onClick={onPlayAgainClick}
              data-testid="flappy-play-again-btn"
              className="fl-primary-btn fl-focus my-0.5 min-h-11 px-6 py-2 text-sm font-extrabold sm:my-1"
            >
              Play again
            </GameButton>
          </GameOverlay>
        </div>
      </div>

      {/* 모바일/데스크톱 분기 하단 1줄 안내 (모바일 키보드 문구 0건 · New Game 모순 0건) */}
      <p
        data-testid="flappy-hint"
        className="mt-1.5 text-center text-xs font-semibold leading-snug sm:mt-2 sm:text-sm"
        style={{ color: FLAPPY_COLORS.inkSoft }}
      >
        <span className="sm:hidden">{hint.mobile}</span>
        <span className="hidden sm:inline">{hint.desktop}</span>
      </p>
    </div>
  )
}
