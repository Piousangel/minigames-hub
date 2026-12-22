'use client'

import { PlayZone } from '@/components/game-shell/PlayZone'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  BALL_R,
  BRICK_H,
  BRICK_W,
  FIELD_H,
  FIELD_W,
  PADDLE_H,
  PADDLE_SPEED,
  PADDLE_Y,
  START_LIVES,
} from '@/lib/games/breakout/engine'
import {
  ARENA_WALL_INSET,
  BREAKOUT_COLORS,
  BRICK_ROW_PALETTE,
  MAX_CANVAS_POPUPS,
  OVERLAY_SHIELD_MS,
  PADDLE_STROKE_W,
  POINTER_COMPAT_CLICK_MS,
  POPUP_SAFE_MARGIN,
  POPUP_SLOT_MIN_GAP,
  POWERUP_H,
  POWERUP_KINDS,
  POWERUP_SPECS,
  POWERUP_W,
  RAIL_LABEL_CENTER_DEADZONE,
  TOUR_STAGE_COUNT,
  activePaddleWidth,
  comboMultiplierFor,
  continueEndlessFromVictory,
  createGardenGame,
  launchGardenBall,
  launchPromptCopy,
  moveGardenPaddleBy,
  moveGardenPaddleTo,
  paddleRenderBounds,
  remainingBricks,
  resolvePopupLayout,
  serveLaunchAngle,
  shouldHideRailLabels,
  stageBlueprintFor,
  statusHintCopy,
  stepGarden,
  type BrickPattern,
  type GardenBreakoutState,
} from '@/lib/games/breakout/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { updateBestScore } from '@/lib/bestScore'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay } from '@/components/game-shell'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number // 1 → 0
  size: number
  rot: number
  vrot: number
  color: string
  kind: 'shard' | 'spark'
}

interface BrickFlash {
  x: number
  y: number
  w: number
  h: number
  color: string
  life: number // 1 → 0
  crackedOnly: boolean
}

interface Trail {
  x: number
  y: number
}

interface CanvasPopup {
  x: number
  y: number
  text: string
  badge?: string
  life: number // 1 → 0
  accent: boolean
}

interface StageBanner {
  title: string
  bonusText: string
  life: number // 1 → 0
}

interface HudSnapshot {
  score: number
  lives: number
  stage: number
  comboCount: number
  maxCombo: number
  bricksLeft: number
  totalBricks: number
  wideSec: number
  slowSec: number
  ballCount: number
  launched: boolean
  endlessMode: boolean
}

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  lives: START_LIVES,
  stage: 1,
  comboCount: 0,
  maxCombo: 1,
  bricksLeft: 0,
  totalBricks: 0,
  wideSec: 0,
  slowSec: 0,
  ballCount: 1,
  launched: false,
  endlessMode: false,
}

/** Component-scoped Garden Paper Board styling — zero globals.css edits, zero hardcoded hex/rgba. */
const BREAKOUT_STYLE = `
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-breakout-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-breakout-root]) > h1.garden-page-title {
    margin-bottom: 0.25rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-breakout-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.25rem;
    font-size: 0.8125rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-breakout-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-breakout-root] .bo-hud-pill {
  height: 44px;
  border: 1.5px solid ${BREAKOUT_COLORS.pillBorder};
  background-color: ${BREAKOUT_COLORS.pillBg};
  color: ${BREAKOUT_COLORS.inkDeep};
}
[data-breakout-root] .bo-hud-label {
  font-size: 10px;
  line-height: 1.05;
  letter-spacing: 0.02em;
  color: ${BREAKOUT_COLORS.inkSoft};
}
[data-breakout-root] .bo-hud-val {
  font-size: 12px;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
[data-breakout-root] .bo-pill-score { width: 56px; }
[data-breakout-root] .bo-pill-best  { width: 56px; }
[data-breakout-root] .bo-pill-stage { width: 40px; }
[data-breakout-root] .bo-pill-lives { width: 41px; }
[data-breakout-root] .bo-btn-new    { width: 44px; font-size: 12px; }
@media (min-width: 380px) {
  [data-breakout-root] .bo-pill-score { width: 62px; }
  [data-breakout-root] .bo-pill-best  { width: 62px; }
  [data-breakout-root] .bo-pill-stage { width: 44px; }
  [data-breakout-root] .bo-pill-lives { width: 46px; }
  [data-breakout-root] .bo-btn-new    { width: 48px; }
}
@media (min-width: 640px) {
  [data-breakout-root] .bo-hud-label { font-size: 11px; letter-spacing: 0.05em; }
  [data-breakout-root] .bo-hud-val   { font-size: 14px; }
  [data-breakout-root] .bo-pill-score { width: 84px; }
  [data-breakout-root] .bo-pill-best  { width: 84px; }
  [data-breakout-root] .bo-pill-stage { width: 58px; }
  [data-breakout-root] .bo-pill-lives { width: 64px; }
  [data-breakout-root] .bo-btn-new    { width: 64px; font-size: 14px; }
}
@media (min-width: 1024px) {
  [data-breakout-root] .bo-pill-score { width: 96px; }
  [data-breakout-root] .bo-pill-best  { width: 96px; }
  [data-breakout-root] .bo-pill-stage { width: 68px; }
  [data-breakout-root] .bo-pill-lives { width: 74px; }
  [data-breakout-root] .bo-btn-new    { width: 72px; font-size: 14px; }
}
[data-breakout-root][data-low-lives="true"] .bo-pill-lives {
  background-color: ${BREAKOUT_COLORS.livesLowBg};
  border-color: ${BREAKOUT_COLORS.livesLowBorder};
  color: ${BREAKOUT_COLORS.livesLowInk};
}
[data-breakout-root][data-low-lives="true"] .bo-pill-lives .bo-hud-label {
  color: ${BREAKOUT_COLORS.livesLowInk};
}
[data-breakout-root] .bo-hud-btn {
  height: 44px;
  min-width: 44px;
  border: 1.5px solid ${BREAKOUT_COLORS.btnBorder};
  background-color: ${BREAKOUT_COLORS.btnBg};
  color: ${BREAKOUT_COLORS.btnInk};
}
[data-breakout-root] .bo-hud-btn[aria-pressed="true"] {
  background-color: ${BREAKOUT_COLORS.btnActiveBg};
  border-color: ${BREAKOUT_COLORS.btnActiveBorder};
  color: ${BREAKOUT_COLORS.btnActiveInk};
}
[data-breakout-root] .bo-hud-btn:disabled {
  opacity: 1;
  background-color: ${BREAKOUT_COLORS.btnDisabledBg};
  border-color: ${BREAKOUT_COLORS.btnDisabledBorder};
  border-style: dashed;
  color: ${BREAKOUT_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-breakout-root] .bo-focus:focus-visible,
[data-breakout-root] button:focus-visible,
[data-breakout-root] a:focus-visible {
  outline: 3px solid ${BREAKOUT_COLORS.focusRing};
  outline-offset: 2px;
}
[data-breakout-root] .bo-primary-btn {
  background-color: ${BREAKOUT_COLORS.primaryBtnBg};
  color: ${BREAKOUT_COLORS.primaryBtnInk};
  border: 2px solid ${BREAKOUT_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${BREAKOUT_COLORS.primaryBtnShadow};
}
[data-breakout-root] .bo-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-breakout-root] .bo-secondary-btn {
  border: 2px solid ${BREAKOUT_COLORS.btnBorder};
  background-color: ${BREAKOUT_COLORS.btnBg};
  color: ${BREAKOUT_COLORS.btnInk};
}
[data-breakout-root] .bo-danger-btn {
  background-color: ${BREAKOUT_COLORS.confirmDangerBg};
  color: ${BREAKOUT_COLORS.confirmDangerInk};
  border: 2px solid ${BREAKOUT_COLORS.boardOuterBorder};
}
[data-breakout-root] .bo-board-frame {
  background-color: ${BREAKOUT_COLORS.boardFrameBg};
  border: 2px solid ${BREAKOUT_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${BREAKOUT_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-breakout-root] .bo-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${BREAKOUT_COLORS.boardShadow};
  }
}
[data-breakout-root] [role="alertdialog"] {
  z-index: 25;
  background-color: ${BREAKOUT_COLORS.overlayBackdrop};
  border-radius: 0.75rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-breakout-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-breakout-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
}
[data-breakout-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-breakout-root] [data-testid="overlay-goal-hint"] {
  color: ${BREAKOUT_COLORS.overlayGoalInk};
}
[data-breakout-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
@media (prefers-reduced-motion: reduce) {
  [data-breakout-root] .anim-board-in,
  [data-breakout-root] .anim-overlay-in,
  [data-breakout-root] .anim-backdrop-in {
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
      <path
        d="M15.5 8.5C16.7 9.7 16.7 14.3 15.5 15.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M18.5 6C21 8.5 21 15.5 18.5 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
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
      <path
        d="M16 9L21 15M21 9L16 15"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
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

function HeartIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 20.5C12 20.5 4 15.2 4 9.2C4 6.5 6.1 4.5 8.6 4.5C10.2 4.5 11.4 5.3 12 6.5C12.6 5.3 13.8 4.5 15.4 4.5C17.9 4.5 20 6.5 20 9.2C20 15.2 12 20.5 12 20.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function RailGripIcon() {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M5 2V10M9 2V10M13 2V10"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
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

function snapshotHud(s: GardenBreakoutState): HudSnapshot {
  return {
    score: s.score,
    lives: s.lives,
    stage: s.stage,
    comboCount: s.comboCount,
    maxCombo: s.maxCombo,
    bricksLeft: remainingBricks(s.bricks),
    totalBricks: s.totalBricksInStage,
    wideSec: Math.ceil(s.wideTicks / 60),
    slowSec: Math.ceil(s.slowTicks / 60),
    ballCount: s.balls.length,
    launched: s.launched,
    endlessMode: s.endlessMode,
  }
}

function hudEqual(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.score === b.score &&
    a.lives === b.lives &&
    a.stage === b.stage &&
    a.comboCount === b.comboCount &&
    a.maxCombo === b.maxCombo &&
    a.bricksLeft === b.bricksLeft &&
    a.totalBricks === b.totalBricks &&
    a.wideSec === b.wideSec &&
    a.slowSec === b.slowSec &&
    a.ballCount === b.ballCount &&
    a.launched === b.launched &&
    a.endlessMode === b.endlessMode
  )
}

function drawBrickPattern(
  ctx: CanvasRenderingContext2D,
  pattern: BrickPattern,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: string,
) {
  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const cx = x + w / 2
  const cy = y + h / 2 + 1

  switch (pattern) {
    case 'diamond':
      ctx.beginPath()
      ctx.moveTo(cx, cy - 3.6)
      ctx.lineTo(cx + 4.2, cy)
      ctx.lineTo(cx, cy + 3.6)
      ctx.lineTo(cx - 4.2, cy)
      ctx.closePath()
      ctx.fill()
      break
    case 'dots':
      for (const dx of [-7, 0, 7]) {
        ctx.beginPath()
        ctx.arc(cx + dx, cy, 1.7, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    case 'chevron':
      ctx.beginPath()
      ctx.moveTo(cx - 6, cy + 2)
      ctx.lineTo(cx, cy - 2.5)
      ctx.lineTo(cx + 6, cy + 2)
      ctx.stroke()
      break
    case 'clover':
      for (const [dx, dy] of [
        [-3, -1.5],
        [3, -1.5],
        [0, 2.2],
      ]) {
        ctx.beginPath()
        ctx.arc(cx + dx, cy + dy, 1.6, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    case 'wave':
      ctx.beginPath()
      ctx.moveTo(cx - 8, cy)
      ctx.quadraticCurveTo(cx - 4, cy - 3.5, cx, cy)
      ctx.quadraticCurveTo(cx + 4, cy + 3.5, cx + 8, cy)
      ctx.stroke()
      break
    case 'stitch':
      ctx.beginPath()
      ctx.moveTo(cx - 5, cy - 3)
      ctx.lineTo(cx - 5, cy + 3)
      ctx.moveTo(cx + 5, cy - 3)
      ctx.lineTo(cx + 5, cy + 3)
      ctx.stroke()
      break
  }
  ctx.restore()
}

function drawBrickCrack(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save()
  const path = () => {
    ctx.beginPath()
    ctx.moveTo(x + w * 0.28, y + 2)
    ctx.lineTo(x + w * 0.44, y + h * 0.48)
    ctx.lineTo(x + w * 0.36, y + h * 0.65)
    ctx.lineTo(x + w * 0.62, y + h - 2)
    ctx.moveTo(x + w * 0.44, y + h * 0.48)
    ctx.lineTo(x + w * 0.68, y + h * 0.32)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = BREAKOUT_COLORS.crackGlow
  ctx.lineWidth = 3.2
  path()
  ctx.stroke()
  ctx.strokeStyle = BREAKOUT_COLORS.crackInk
  ctx.lineWidth = 1.7
  path()
  ctx.stroke()
  ctx.restore()
}

export function GameBreakout({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [isBest, setIsBest] = useState(false)
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD)
  const [phase, setPhase] = useState<'idle' | 'playing' | 'won' | 'over'>('idle')
  const [paused, setPaused] = useState(false)
  const [showNewConfirm, setShowNewConfirm] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [isCoarse, setIsCoarse] = useState(false)
  const [ready, setReady] = useState(false)
  const [railDragging, setRailDragging] = useState(false)
  const [railOffCenter, setRailOffCenter] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const railRef = useRef<HTMLDivElement | null>(null)
  const railThumbRef = useRef<HTMLDivElement | null>(null)
  const gameRef = useRef<GardenBreakoutState | null>(null)
  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const keysRef = useRef<Set<string>>(new Set())
  const particlesRef = useRef<Particle[]>([])
  const flashesRef = useRef<BrickFlash[]>([])
  const trailRef = useRef<Trail[]>([])
  const popupsRef = useRef<CanvasPopup[]>([])
  const stageBannerRef = useRef<StageBanner | null>(null)
  const paddleFlashRef = useRef(0)
  const shakeRef = useRef(0)
  const cssSizeRef = useRef(FIELD_W)
  const bestRef = useRef(0)
  const recordedRef = useRef(false)
  const pausedRef = useRef(false)
  const showNewConfirmRef = useRef(false)
  const resumeAfterConfirmRef = useRef(false)
  const isCoarseRef = useRef(false)
  const railOffCenterRef = useRef(false)
  const endedAtRef = useRef(-Infinity)
  const lastBoardPointerAtRef = useRef(-Infinity)
  const railDragStartXRef = useRef<number | null>(null)
  const railDraggedRef = useRef(false)
  const overlayGuardTimerRef = useRef<number | null>(null)
  const stopLoopRef = useRef<() => void>(() => {})
  const armOverlayGuardRef = useRef<() => void>(() => {})

  pausedRef.current = paused
  showNewConfirmRef.current = showNewConfirm
  isCoarseRef.current = isCoarse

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

  const syncThumbPosition = useCallback((paddleX: number) => {
    const thumb = railThumbRef.current
    if (thumb) {
      const pct = (paddleX / FIELD_W) * 100
      thumb.style.left = `${pct}%`
    }
    const offCenter = shouldHideRailLabels(paddleX, false, FIELD_W, RAIL_LABEL_CENTER_DEADZONE)
    if (offCenter !== railOffCenterRef.current) {
      railOffCenterRef.current = offCenter
      setRailOffCenter(offCenter)
    }
  }, [])

  // ---- HUD 동기화 (값이 바뀔 때만 리렌더) ----
  const syncHud = useCallback((s: GardenBreakoutState) => {
    const nextHud = snapshotHud(s)
    setHud((prev) => (hudEqual(prev, nextHud) ? prev : nextHud))
    const beat = updateBestScore(s.score, bestRef, storageKey, setBest)
    if (beat) setIsBest(true)
    if (s.over) {
      stopLoopRef.current()
      setPhase((p) => {
        if (p !== 'over') armOverlayGuardRef.current()
        return 'over'
      })
    } else if (s.won) {
      stopLoopRef.current()
      setPhase((p) => {
        if (p !== 'won') armOverlayGuardRef.current()
        return 'won'
      })
    }
    // recordResult는 반드시 판당 1회만 호출한다.
    if ((s.over || s.won) && !recordedRef.current) {
      recordedRef.current = true
      recordResult(storageKey.replace(/^best:/, ''), { won: s.won })
    }
  }, [storageKey])

  const spawnBrickDebris = useCallback(
    (x: number, y: number, fill: string, highlight: string, crackedOnly: boolean) => {
      // 짧은 브릭 타격 플래시 (reduced-motion 시 정적·축소 플래시만 허용)
      const flashes = flashesRef.current
      flashes.push({
        x: x - BRICK_W / 2,
        y: y - BRICK_H / 2,
        w: BRICK_W,
        h: BRICK_H,
        color: crackedOnly ? BREAKOUT_COLORS.armorTrim : highlight,
        life: reducedRef.current ? 0.55 : 1,
        crackedOnly,
      })
      if (flashes.length > 6) flashes.shift()

      if (reducedRef.current) return
      const arr = particlesRef.current
      const count = crackedOnly ? 6 : 12
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55
        const sp = crackedOnly ? 1.1 + Math.random() * 1.9 : 1.5 + Math.random() * 2.9
        const isSpark = i % 3 === 0
        const jitterX = (Math.random() - 0.5) * (BRICK_W * 0.65)
        const jitterY = (Math.random() - 0.5) * (BRICK_H * 0.5)
        const color = isSpark
          ? crackedOnly
            ? BREAKOUT_COLORS.armorTrim
            : BREAKOUT_COLORS.brickFlashCore
          : i % 2 === 0
            ? fill
            : highlight
        arr.push({
          x: x + jitterX,
          y: y + jitterY,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - (crackedOnly ? 0.4 : 0.9),
          life: 1,
          size: isSpark ? 2.4 + Math.random() * 1.4 : 4.2 + Math.random() * 2.6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.34,
          color,
          kind: isSpark ? 'spark' : 'shard',
        })
      }
      if (arr.length > 72) arr.splice(0, arr.length - 72)
    },
    [reducedRef],
  )

  const spawnPopup = useCallback((x: number, y: number, text: string, badge?: string, accent = false) => {
    popupsRef.current.push({ x, y, text, badge, life: 1, accent })
    while (popupsRef.current.length > MAX_CANVAS_POPUPS) {
      popupsRef.current.shift()
    }
  }, [])

  // ---- 캔버스 렌더러 ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const g = gameRef.current
    if (!canvas || !g) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    syncThumbPosition(g.paddleX)

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const scale = (cssSizeRef.current / FIELD_W) * dpr
    const reduced = reducedRef.current
    const shakeAmt = !reduced && shakeRef.current > 0 ? shakeRef.current : 0
    const sx = shakeAmt > 0 ? (Math.random() * 2 - 1) * shakeAmt : 0
    const sy = shakeAmt > 0 ? (Math.random() * 2 - 1) * shakeAmt : 0

    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale)

    // 해질녘 올리브 정원 코트 배경
    ctx.clearRect(0, 0, FIELD_W, FIELD_H)
    const bg = ctx.createLinearGradient(0, 0, 0, FIELD_H)
    bg.addColorStop(0, BREAKOUT_COLORS.arenaTop)
    bg.addColorStop(1, BREAKOUT_COLORS.arenaBottom)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, FIELD_W, FIELD_H)

    // 미세 석재 격자 질감
    ctx.strokeStyle = BREAKOUT_COLORS.arenaGridLine
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let gx = 48; gx < FIELD_W; gx += 48) {
      ctx.moveTo(gx, 4)
      ctx.lineTo(gx, FIELD_H - 4)
    }
    for (let gy = 48; gy < FIELD_H; gy += 48) {
      ctx.moveTo(4, gy)
      ctx.lineTo(FIELD_W - 4, gy)
    }
    ctx.stroke()

    // 선명한 3면 벽면 경계(좌·상·우, WCAG ≥ 3.0:1)
    ctx.fillStyle = BREAKOUT_COLORS.arenaWall
    ctx.fillRect(0, 0, FIELD_W, 5)
    ctx.fillRect(0, 0, 5, FIELD_H)
    ctx.fillRect(FIELD_W - 5, 0, 5, FIELD_H)
    ctx.fillStyle = BREAKOUT_COLORS.arenaWallInner
    ctx.fillRect(5, 5, FIELD_W - 10, 1.5)
    ctx.fillRect(5, 5, 1.5, FIELD_H - 5)
    ctx.fillRect(FIELD_W - 6.5, 5, 1.5, FIELD_H - 5)

    // 하단 낙하 경계 점선
    ctx.save()
    ctx.setLineDash([7, 7])
    ctx.strokeStyle = BREAKOUT_COLORS.arenaDangerLine
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(12, PADDLE_Y + PADDLE_H + 10)
    ctx.lineTo(FIELD_W - 12, PADDLE_Y + PADDLE_H + 10)
    ctx.stroke()
    ctx.restore()

    // 상단 캔버스 내부 정보 띠(스테이지 · 활성 버프 · 콤보) — HUD 외부 높이 증가 0px
    const bp = stageBlueprintFor(g.stage)
    drawCanvasPill(
      ctx,
      14,
      12,
      `S${g.stage} · ${bp.name}`,
      BREAKOUT_COLORS.popupBg,
      BREAKOUT_COLORS.popupBorder,
      BREAKOUT_COLORS.popupScoreInk,
      'left',
    )

    let rightCursor = FIELD_W - 14
    const activeMult = comboMultiplierFor(g.comboCount)
    if (activeMult >= 2) {
      const label = activeMult >= 4 ? `×${activeMult} MAX` : `×${activeMult} COMBO`
      const pillW = drawCanvasPill(
        ctx,
        rightCursor,
        12,
        label,
        BREAKOUT_COLORS.popupBg,
        BREAKOUT_COLORS.popupComboInk,
        BREAKOUT_COLORS.popupComboInk,
        'right',
      )
      rightCursor -= pillW + 6
    }
    if (g.balls.length > 1) {
      const spec = POWERUP_SPECS.multi
      const pillW = drawCanvasPill(
        ctx,
        rightCursor,
        12,
        `M ×${g.balls.length}`,
        spec.pillBg,
        spec.pillBorder,
        spec.pillInk,
        'right',
      )
      rightCursor -= pillW + 6
    }
    if (g.slowTicks > 0) {
      const spec = POWERUP_SPECS.slow
      const pillW = drawCanvasPill(
        ctx,
        rightCursor,
        12,
        `S ${Math.ceil(g.slowTicks / 60)}s`,
        spec.pillBg,
        spec.pillBorder,
        spec.pillInk,
        'right',
      )
      rightCursor -= pillW + 6
    }
    if (g.wideTicks > 0) {
      const spec = POWERUP_SPECS.wide
      drawCanvasPill(
        ctx,
        rightCursor,
        12,
        `W ${Math.ceil(g.wideTicks / 60)}s`,
        spec.pillBg,
        spec.pillBorder,
        spec.pillInk,
        'right',
      )
    }

    // 벽돌 (보태니컬 행 색상 + 색각 이중 부호화 패턴 + 2-HP 내구도 테두리/균열)
    for (const b of g.bricks) {
      if (!b.alive) continue
      const rowStyle = BRICK_ROW_PALETTE[b.row % BRICK_ROW_PALETTE.length]
      ctx.fillStyle = rowStyle.fill
      roundRect(ctx, b.x, b.y, BRICK_W, BRICK_H, 4)
      ctx.fill()

      // 윗면 베벨 하이라이트
      ctx.fillStyle = rowStyle.highlight
      roundRect(ctx, b.x + 2, b.y + 2, BRICK_W - 4, 4, 2)
      ctx.fill()

      // 행별 색각 이중 부호화 마이크로 문양
      drawBrickPattern(ctx, rowStyle.pattern, b.x, b.y, BRICK_W, BRICK_H, rowStyle.patternInk)

      // 외곽선
      ctx.strokeStyle = rowStyle.border
      ctx.lineWidth = 1.5
      roundRect(ctx, b.x + 0.5, b.y + 0.5, BRICK_W - 1, BRICK_H - 1, 4)
      ctx.stroke()

      // 2-HP 내구도 표현: 미파손 시 크림 리벳 프레임, 1타 후 균열 표시
      if (b.maxHp === 2 && b.hp === 2) {
        ctx.strokeStyle = BREAKOUT_COLORS.armorBezel
        ctx.lineWidth = 2.5
        roundRect(ctx, b.x + 1.5, b.y + 1.5, BRICK_W - 3, BRICK_H - 3, 3)
        ctx.stroke()

        ctx.strokeStyle = BREAKOUT_COLORS.armorTrim
        ctx.lineWidth = 1.6
        roundRect(ctx, b.x + 2.5, b.y + 2.5, BRICK_W - 5, BRICK_H - 5, 2.5)
        ctx.stroke()

        // 모서리 리벳 2점
        ctx.fillStyle = BREAKOUT_COLORS.armorTrim
        ctx.beginPath()
        ctx.arc(b.x + 6, b.y + BRICK_H / 2, 1.5, 0, Math.PI * 2)
        ctx.arc(b.x + BRICK_W - 6, b.y + BRICK_H / 2, 1.5, 0, Math.PI * 2)
        ctx.fill()
      } else if (b.maxHp === 2 && b.hp === 1) {
        drawBrickCrack(ctx, b.x, b.y, BRICK_W, BRICK_H)
      }
    }

    // 낙하 파워업 캡슐 (색 + 문자 이중 부호화)
    for (const pu of g.powerUps) {
      const spec = POWERUP_SPECS[pu.kind]
      const px = pu.x - POWERUP_W / 2
      const py = pu.y - POWERUP_H / 2
      ctx.fillStyle = spec.pillBg
      roundRect(ctx, px, py, POWERUP_W, POWERUP_H, 9)
      ctx.fill()
      ctx.strokeStyle = spec.pillBorder
      ctx.lineWidth = 2
      roundRect(ctx, px, py, POWERUP_W, POWERUP_H, 9)
      ctx.stroke()
      ctx.fillStyle = spec.pillInk
      ctx.font = 'bold 12px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(spec.code, pu.x, pu.y + 0.5)
    }

    // 브릭 파괴/타격 짧은 플래시 VFX (prefers-reduced-motion 시 확장 없이 부드럽게 축소)
    for (const fl of flashesRef.current) {
      const expand = reduced ? 0 : (1 - fl.life) * (fl.crackedOnly ? 2 : 5)
      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, fl.life * (reduced ? 0.45 : 0.72)))
      ctx.fillStyle = fl.color
      roundRect(ctx, fl.x - expand / 2, fl.y - expand / 2, fl.w + expand, fl.h + expand, 4)
      ctx.fill()
      ctx.strokeStyle = BREAKOUT_COLORS.brickFlashCore
      ctx.lineWidth = reduced ? 1 : 1.8
      roundRect(ctx, fl.x - expand / 2, fl.y - expand / 2, fl.w + expand, fl.h + expand, 4)
      ctx.stroke()
      ctx.restore()
    }

    // 파편 파티클 (브릭 색상 기반 회전 파편 + 하이라이트 스파크, reduced-motion 시 생략)
    if (!reduced) {
      for (const p of particlesRef.current) {
        ctx.save()
        ctx.globalAlpha = Math.max(0, p.life)
        ctx.fillStyle = p.color
        if (p.kind === 'shard') {
          const sw = p.size * (0.45 + 0.55 * p.life)
          const sh = sw * 0.62
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillRect(-sw / 2, -sh / 2, sw, sh)
        } else {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * p.life + 0.6, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
      ctx.globalAlpha = 1
    }

    // 볼 트레일
    if (!reduced) {
      const tr = trailRef.current
      for (let i = 0; i < tr.length; i++) {
        const a = (i / tr.length) * 0.32
        ctx.globalAlpha = a
        ctx.fillStyle = BREAKOUT_COLORS.ballTrail
        ctx.beginPath()
        ctx.arc(tr[i].x, tr[i].y, BALL_R * (0.45 + (i / tr.length) * 0.55), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    // 패들 (Wide 버프 시 세이지 에메랄드, 기본 테라코타-허니 우드 — 외곽선·캡 포함 아레나 벽 내측 0px 돌출)
    const paddleW = activePaddleWidth(g)
    const pb = paddleRenderBounds(g.paddleX, paddleW, FIELD_W, ARENA_WALL_INSET, PADDLE_STROKE_W)
    const flash = paddleFlashRef.current > 0
    const pGrad = ctx.createLinearGradient(0, PADDLE_Y, 0, PADDLE_Y + PADDLE_H)
    if (flash) {
      pGrad.addColorStop(0, BREAKOUT_COLORS.paddleFlash)
      pGrad.addColorStop(1, g.wideTicks > 0 ? BREAKOUT_COLORS.paddleWideTop : BREAKOUT_COLORS.paddleTop)
    } else if (g.wideTicks > 0) {
      pGrad.addColorStop(0, BREAKOUT_COLORS.paddleWideTop)
      pGrad.addColorStop(1, BREAKOUT_COLORS.paddleWideBottom)
    } else {
      pGrad.addColorStop(0, BREAKOUT_COLORS.paddleTop)
      pGrad.addColorStop(1, BREAKOUT_COLORS.paddleBottom)
    }
    ctx.fillStyle = pGrad
    roundRect(ctx, pb.left, PADDLE_Y, pb.width, PADDLE_H, 6)
    ctx.fill()

    // 패들 상단 하이라이트 & 에스프레소 테두리 (stroke 외곽이 정확히 [pb.left, pb.right] 내부에 수렴)
    ctx.fillStyle = BREAKOUT_COLORS.paddleHighlight
    roundRect(ctx, pb.left + 4, PADDLE_Y + 2, pb.width - 8, 2.5, 1.5)
    ctx.fill()
    ctx.strokeStyle = BREAKOUT_COLORS.paddleBorder
    ctx.lineWidth = PADDLE_STROKE_W
    roundRect(
      ctx,
      pb.strokeLeft,
      PADDLE_Y + PADDLE_STROKE_W / 2,
      pb.strokeWidthInner,
      PADDLE_H - PADDLE_STROKE_W,
      6 - PADDLE_STROKE_W / 2,
    )
    ctx.stroke()

    // 발사 대기(serve/ready) 점선 조준선 + 명확한 시작 힌트 배지
    if (!g.launched && !g.over && !g.won && g.balls.length > 0) {
      const b0 = g.balls[0]
      const angle = serveLaunchAngle(g.paddleX)
      const len = 82
      const tipX = b0.x + Math.sin(angle) * len
      const tipY = b0.y - Math.cos(angle) * len

      ctx.save()
      ctx.setLineDash([6, 6])
      ctx.strokeStyle = BREAKOUT_COLORS.aimLine
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(b0.x, b0.y - BALL_R - 2)
      ctx.lineTo(tipX, tipY)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = BREAKOUT_COLORS.aimLine
      ctx.beginPath()
      ctx.arc(tipX, tipY, 3.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      // 중앙 하단 안내 카드 (모바일/데스크톱 분기 카피)
      const prompt = launchPromptCopy(isCoarseRef.current, g.stage)
      const boxW = 248
      const boxH = 54
      const boxX = (FIELD_W - boxW) / 2
      const boxY = 278
      ctx.fillStyle = BREAKOUT_COLORS.canvasPromptBg
      roundRect(ctx, boxX, boxY, boxW, boxH, 12)
      ctx.fill()
      ctx.strokeStyle = BREAKOUT_COLORS.canvasPromptBorder
      ctx.lineWidth = 2
      roundRect(ctx, boxX, boxY, boxW, boxH, 12)
      ctx.stroke()

      ctx.fillStyle = BREAKOUT_COLORS.popupComboInk
      ctx.font = 'bold 13px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(prompt.title, FIELD_W / 2, boxY + 19)

      ctx.fillStyle = BREAKOUT_COLORS.canvasPromptInk
      ctx.font = 'bold 14px system-ui, sans-serif'
      ctx.fillText(prompt.cue, FIELD_W / 2, boxY + 38)
    }

    // 모든 활성 볼 렌더
    for (const ball of g.balls) {
      ctx.fillStyle = BREAKOUT_COLORS.ballFill
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = BREAKOUT_COLORS.ballRim
      ctx.lineWidth = 1.8
      ctx.stroke()
    }

    // 타격점 인-캔버스 플로팅 팝업: 텍스트 폭 기반 벽 안전 여백 클램핑 + 수직 슬롯 분리(중첩 0) + 경량 반투명 필·외곽선 타이포
    const activePopups = popupsRef.current
    if (activePopups.length > 0) {
      const measured = activePopups.map((pop) => {
        const lift = reduced ? 0 : (1 - pop.life) * 18
        ctx.font = 'bold 11px system-ui, sans-serif'
        const badgeW = pop.badge ? ctx.measureText(pop.badge).width : 0
        ctx.font = 'bold 12px system-ui, sans-serif'
        const textW = ctx.measureText(pop.text).width
        const gap = pop.badge ? 4 : 0
        const pw = Math.ceil(badgeW + gap + textW) + 12
        const ph = 19
        return {
          pop,
          badgeW,
          textW,
          gap,
          input: { x: pop.x, y: pop.y - lift, width: pw, height: ph },
        }
      })

      const rects = resolvePopupLayout(
        measured.map((m) => m.input),
        {
          arenaWidth: FIELD_W,
          wallInset: ARENA_WALL_INSET,
          safeMargin: POPUP_SAFE_MARGIN,
          minTopY: 38,
          maxBottomY: PADDLE_Y - 14,
          verticalGap: POPUP_SLOT_MIN_GAP,
        },
      )

      for (let i = 0; i < measured.length; i++) {
        const { pop, badgeW, textW, gap } = measured[i]
        const rect = rects[i]
        const fadeAlpha = Math.max(0, Math.min(1, pop.life * 3.5))

        ctx.save()
        ctx.globalAlpha = fadeAlpha
        ctx.fillStyle = BREAKOUT_COLORS.popupScrim
        roundRect(ctx, rect.left, rect.top, rect.width, rect.height, 9.5)
        ctx.fill()
        ctx.strokeStyle = pop.accent
          ? BREAKOUT_COLORS.popupComboBorderSoft
          : BREAKOUT_COLORS.popupBorderSoft
        ctx.lineWidth = 1
        roundRect(ctx, rect.left + 0.5, rect.top + 0.5, rect.width - 1, rect.height - 1, 9)
        ctx.stroke()

        const contentW = badgeW + gap + textW
        const startX = rect.centerX - contentW / 2
        const cy = rect.top + rect.height / 2 + 0.5
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        ctx.strokeStyle = BREAKOUT_COLORS.popupOutline
        ctx.lineWidth = 2.4

        if (pop.badge) {
          ctx.font = 'bold 11px system-ui, sans-serif'
          ctx.strokeText?.(pop.badge, startX, cy)
          ctx.fillStyle = BREAKOUT_COLORS.popupComboInk
          ctx.fillText(pop.badge, startX, cy)
        }

        ctx.font = 'bold 12px system-ui, sans-serif'
        const scoreX = startX + badgeW + gap
        ctx.strokeText?.(pop.text, scoreX, cy)
        ctx.fillStyle =
          pop.accent && !pop.badge ? BREAKOUT_COLORS.popupComboInk : BREAKOUT_COLORS.popupScoreInk
        ctx.fillText(pop.text, scoreX, cy)
        ctx.restore()
      }
    }

    // 스테이지 클리어 보너스 배너 (전 프레임 불투명 고대비 유지)
    const banner = stageBannerRef.current
    if (banner && banner.life > 0) {
      ctx.save()
      const bw = 240
      const bh = 48
      const bx = (FIELD_W - bw) / 2
      const by = 216
      ctx.fillStyle = BREAKOUT_COLORS.canvasPromptBg
      roundRect(ctx, bx, by, bw, bh, 12)
      ctx.fill()
      ctx.strokeStyle = BREAKOUT_COLORS.popupComboInk
      ctx.lineWidth = 2
      roundRect(ctx, bx, by, bw, bh, 12)
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = BREAKOUT_COLORS.popupComboInk
      ctx.font = 'bold 14px system-ui, sans-serif'
      ctx.fillText(banner.title, FIELD_W / 2, by + 17)
      ctx.fillStyle = BREAKOUT_COLORS.canvasPromptInk
      ctx.font = 'bold 12px system-ui, sans-serif'
      ctx.fillText(banner.bonusText, FIELD_W / 2, by + 35)
      ctx.restore()
    }
  }, [reducedRef, syncThumbPosition])

  const shouldRunLoop = useCallback(() => {
    const g = gameRef.current
    return Boolean(g && g.launched && !g.over && !g.won && !pausedRef.current && !showNewConfirmRef.current)
  }, [])

  const frame = useCallback(
    (ts: number) => {
      rafRef.current = 0
      const g = gameRef.current
      if (!g || !shouldRunLoop()) return

      const last = lastTsRef.current || ts
      lastTsRef.current = ts
      let dt = (ts - last) / (1000 / 60)
      if (dt > 2.5) dt = 2.5

      let s = g
      const keys = keysRef.current
      if (keys.has('left')) s = moveGardenPaddleBy(s, -PADDLE_SPEED * dt)
      if (keys.has('right')) s = moveGardenPaddleBy(s, PADDLE_SPEED * dt)

      s = stepGarden(s, { dt, rng: Math.random })
      gameRef.current = s

      const ev = s.events
      for (const hit of ev.brickHits) {
        const rowStyle = BRICK_ROW_PALETTE[hit.row % BRICK_ROW_PALETTE.length]
        spawnBrickDebris(hit.x, hit.y, rowStyle.fill, rowStyle.highlight, hit.crackedOnly)
        if (!hit.crackedOnly && hit.multiplier >= 3 && !reducedRef.current) {
          shakeRef.current = 2.4
        }
        const badge = hit.multiplier >= 2 ? `×${hit.multiplier}` : hit.crackedOnly ? 'CRACK' : undefined
        spawnPopup(hit.x, hit.y, `+${hit.points}`, badge, hit.multiplier >= 2)
        play(hit.crackedOnly ? 'flip' : 'eat')
      }

      if (ev.paddleHit) {
        paddleFlashRef.current = 6
        play('flip')
      }
      if (ev.wallHit) play('move')

      if (ev.caughtPowerUp) {
        const spec = POWERUP_SPECS[ev.caughtPowerUp.kind]
        const label =
          ev.caughtPowerUp.bonusPoints > 0
            ? `+${ev.caughtPowerUp.bonusPoints}`
            : spec.label.toUpperCase()
        spawnPopup(ev.caughtPowerUp.x, ev.caughtPowerUp.y, label, spec.code, true)
        play('win')
      }

      if (ev.stageCleared) {
        trailRef.current = []
        play('win')
        if (!ev.stageCleared.tourCompleted) {
          stageBannerRef.current = {
            title: `Stage ${ev.stageCleared.stage} Clear!`,
            bonusText: `+${ev.stageCleared.bonus.toLocaleString()} Stage Bonus`,
            life: 1,
          }
        }
      }

      if (ev.lostLife) {
        play('lose')
        trailRef.current = []
      }

      // 트레일 갱신 (첫 볼 기준)
      if (!reducedRef.current && s.launched && !s.over && !s.won && s.balls.length > 0) {
        const tr = trailRef.current
        tr.push({ x: s.balls[0].x, y: s.balls[0].y })
        if (tr.length > 9) tr.shift()
      }

      // 파티클 & 플래시 & 팝업 & 배너 감쇠
      if (!reducedRef.current) {
        const ps = particlesRef.current
        for (const p of ps) {
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vy += 0.14 * dt
          p.rot += p.vrot * dt
          p.life -= 0.045 * dt
        }
        particlesRef.current = ps.filter((p) => p.life > 0)
      } else {
        particlesRef.current = []
      }

      const fls = flashesRef.current
      const flashDecay = reducedRef.current ? 0.22 : 0.14
      for (const fl of fls) fl.life -= flashDecay * dt
      flashesRef.current = fls.filter((fl) => fl.life > 0)

      const pops = popupsRef.current
      for (const pop of pops) pop.life -= (reducedRef.current ? 0.048 : 0.032) * dt
      popupsRef.current = pops.filter((p) => p.life > 0)

      if (stageBannerRef.current) {
        stageBannerRef.current.life -= 0.015 * dt
        if (stageBannerRef.current.life <= 0) stageBannerRef.current = null
      }

      if (paddleFlashRef.current > 0) paddleFlashRef.current = Math.max(0, paddleFlashRef.current - dt)
      if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - 0.35 * dt)

      syncHud(s)
      draw()

      if (shouldRunLoop()) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        lastTsRef.current = 0
      }
    },
    [draw, play, reducedRef, shouldRunLoop, spawnBrickDebris, spawnPopup, syncHud],
  )

  const startLoop = useCallback(() => {
    if (rafRef.current !== 0 || !shouldRunLoop()) return
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame(frame)
  }, [frame, shouldRunLoop])

  // ---- 캔버스 크기(반응형 + DPR) ----
  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth
    if (cssW <= 0) return
    cssSizeRef.current = cssW
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssW * dpr)
    canvas.style.height = `${cssW}px`
    draw()
  }, [draw])

  // ---- 새 게임 시작 ----
  const startFreshRun = useCallback(() => {
    stopLoop()
    clearOverlayGuard()
    keysRef.current.clear()
    const fresh = createGardenGame(1)
    gameRef.current = fresh
    particlesRef.current = []
    flashesRef.current = []
    trailRef.current = []
    popupsRef.current = []
    stageBannerRef.current = null
    paddleFlashRef.current = 0
    shakeRef.current = 0
    pausedRef.current = false
    showNewConfirmRef.current = false
    resumeAfterConfirmRef.current = false
    recordedRef.current = false
    railOffCenterRef.current = false
    setRailDragging(false)
    setRailOffCenter(false)
    setPaused(false)
    setShowNewConfirm(false)
    setHud(snapshotHud(fresh))
    setPhase('idle')
    setIsBest(false)
    draw()
  }, [clearOverlayGuard, draw, stopLoop])

  const isMidRun = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over || g.won) return false
    return g.score > 0 || g.stage > 1 || g.launched || g.lives < START_LIVES
  }, [])

  const requestNewGame = useCallback(() => {
    if (!isMidRun()) {
      startFreshRun()
      return
    }
    const wasRunning = !pausedRef.current
    resumeAfterConfirmRef.current = wasRunning
    keysRef.current.clear()
    stopLoop()
    showNewConfirmRef.current = true
    setShowNewConfirm(true)
  }, [isMidRun, startFreshRun, stopLoop])

  const cancelNewConfirm = useCallback(() => {
    showNewConfirmRef.current = false
    setShowNewConfirm(false)
    if (resumeAfterConfirmRef.current && !pausedRef.current) {
      startLoop()
    }
  }, [startLoop])

  const confirmNewRun = useCallback(() => {
    startFreshRun()
  }, [startFreshRun])

  const continueEndless = useCallback(() => {
    const g = gameRef.current
    if (!g || !g.won) return
    clearOverlayGuard()
    stopLoop()
    const next = continueEndlessFromVictory(g)
    gameRef.current = next
    particlesRef.current = []
    flashesRef.current = []
    trailRef.current = []
    popupsRef.current = []
    railOffCenterRef.current = false
    setRailDragging(false)
    setRailOffCenter(false)
    stageBannerRef.current = {
      title: `Endless Wave ${next.stage}`,
      bonusText: 'Faster ball · Keep climbing!',
      life: 1,
    }
    pausedRef.current = false
    setPaused(false)
    setPhase('playing')
    setHud(snapshotHud(next))
    draw()
  }, [clearOverlayGuard, draw, stopLoop])

  const togglePause = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over || g.won || showNewConfirmRef.current) return
    if (phase === 'idle' && !g.launched) return
    keysRef.current.clear()
    if (pausedRef.current) {
      pausedRef.current = false
      setPaused(false)
      startLoop()
    } else {
      pausedRef.current = true
      setPaused(true)
      stopLoop()
    }
  }, [phase, startLoop, stopLoop])

  // ---- 마운트 초기화(클라이언트 전용, idle 시 rAF 0 공회전) ----
  useEffect(() => {
    setReady(true)
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
    isCoarseRef.current = coarse
    setIsCoarse(coarse)
    const fresh = createGardenGame(1)
    gameRef.current = fresh
    setHud(snapshotHud(fresh))
    const stored = Number(localStorage.getItem(storageKey))
    const b = Number.isFinite(stored) ? stored : 0
    bestRef.current = b
    setBest(b)
    resize()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (ro && wrapRef.current) ro.observe(wrapRef.current)
    return () => {
      stopLoop()
      clearOverlayGuard()
      ro?.disconnect()
    }
    // 마운트 시 1회. resize/stopLoop/clearOverlayGuard는 안정적인 useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 창 비활성 / 탭 숨김 시 자동 일시정지 + 키 해제 ----
  useEffect(() => {
    const autoPause = () => {
      keysRef.current.clear()
      const g = gameRef.current
      if (!g || g.over || g.won || !g.launched) return
      if (!pausedRef.current) {
        pausedRef.current = true
        setPaused(true)
        stopLoop()
      }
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
  }, [stopLoop])

  // ---- 발사 ----
  const doLaunch = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over || g.won || pausedRef.current || showNewConfirmRef.current) return
    if (!g.launched) {
      const next = launchGardenBall(g, Math.random)
      gameRef.current = next
      stageBannerRef.current = null
      setPhase('playing')
      setHud(snapshotHud(next))
      draw()
      startLoop()
    }
  }, [draw, startLoop])

  // ---- 포인터(마우스/터치)로 패들 조작 ----
  const moveFromClientX = useCallback(
    (clientX: number, rectEl: HTMLElement | null) => {
      const g = gameRef.current
      if (!g || !rectEl || g.over || g.won || pausedRef.current || showNewConfirmRef.current) return
      const rect = rectEl.getBoundingClientRect()
      if (rect.width <= 0) return
      const fx = ((clientX - rect.left) / rect.width) * FIELD_W
      const next = moveGardenPaddleTo(g, fx)
      if (next !== g) {
        gameRef.current = next
        if (!next.launched) draw()
        else syncThumbPosition(next.paddleX)
      }
    },
    [draw, syncThumbPosition],
  )

  const onBoardPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.isPrimary === false) return
      moveFromClientX(e.clientX, canvasRef.current)
    },
    [moveFromClientX],
  )

  const onBoardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastBoardPointerAtRef.current = Date.now()
      if (e.pointerType === 'touch') {
        isCoarseRef.current = true
        setIsCoarse(true)
      }
      moveFromClientX(e.clientX, canvasRef.current)
      doLaunch()
    },
    [doLaunch, moveFromClientX],
  )

  const onBoardPointerEnd = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.isPrimary === false) return
    lastBoardPointerAtRef.current = Date.now()
  }, [])

  const onRailPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastBoardPointerAtRef.current = Date.now()
      railDragStartXRef.current = e.clientX
      railDraggedRef.current = false
      setRailDragging(true)
      if (e.pointerType === 'touch') {
        isCoarseRef.current = true
        setIsCoarse(true)
      }
      e.currentTarget.setPointerCapture?.(e.pointerId)
      moveFromClientX(e.clientX, railRef.current)
    },
    [moveFromClientX],
  )

  const onRailPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.isPrimary === false) return
      if (railDragStartXRef.current === null && e.buttons === 0) return
      if (railDragStartXRef.current !== null && Math.abs(e.clientX - railDragStartXRef.current) > 6) {
        railDraggedRef.current = true
      }
      moveFromClientX(e.clientX, railRef.current)
    },
    [moveFromClientX],
  )

  const onRailPointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.isPrimary === false) return
      lastBoardPointerAtRef.current = Date.now()
      const wasTap = railDragStartXRef.current !== null && !railDraggedRef.current
      railDragStartXRef.current = null
      railDraggedRef.current = false
      setRailDragging(false)
      if (wasTap) doLaunch()
    },
    [doLaunch],
  )

  // ---- 오버레이 CTA 안전 가드 (500ms compat-click 차단, detail === 0 키보드/AT 통과) ----
  const isCompatClickBlocked = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) return false
    const now = Date.now()
    return now - endedAtRef.current < OVERLAY_SHIELD_MS || now - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS
  }, [])

  const onOverlayRestartClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isCompatClickBlocked(e)) return
      if (e.detail > 0) e.currentTarget.blur()
      startFreshRun()
    },
    [isCompatClickBlocked, startFreshRun],
  )

  const onOverlayEndlessClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isCompatClickBlocked(e)) return
      if (e.detail > 0) e.currentTarget.blur()
      continueEndless()
    },
    [continueEndless, isCompatClickBlocked],
  )

  // ---- 키보드 (ArrowLeft/Right + A/D 이동, Space/Enter 발사, P/Esc 일시정지 + 안전 가드 전부) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      const k = e.key

      // 확인 모달 열림 시: Escape 취소만 허용, 보드 입력 전면 차단
      if (showNewConfirmRef.current) {
        if (k === 'Escape' && !e.repeat) {
          e.preventDefault()
          cancelNewConfirm()
        }
        return
      }

      const g = gameRef.current
      if (!g) return

      // 결과 모달(over/won) 열림 시: 보드 입력 전면 차단 (포커스된 Try again/Play again 버튼 Space/Enter 그대로 통과!)
      if (g.over || g.won) return

      // 일시정지 토글: P 또는 Escape (repeat 무시)
      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (e.repeat) return
        if (pausedRef.current || g.launched) {
          e.preventDefault()
          togglePause()
        }
        return
      }

      if (pausedRef.current) return

      // 포커스된 버튼/링크 위에서는 Space/Enter를 가로채지 않는다
      const onInteractive =
        e.target instanceof Element && e.target.closest('button, a, [role="button"], summary') !== null

      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault()
        keysRef.current.add('left')
        if (!g.launched) {
          const next = moveGardenPaddleBy(g, -PADDLE_SPEED * 2)
          if (next !== g) {
            gameRef.current = next
            draw()
          }
        }
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault()
        keysRef.current.add('right')
        if (!g.launched) {
          const next = moveGardenPaddleBy(g, PADDLE_SPEED * 2)
          if (next !== g) {
            gameRef.current = next
            draw()
          }
        }
      } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        if (onInteractive || e.repeat) return
        if (!g.launched) {
          e.preventDefault()
          doLaunch()
        }
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keysRef.current.delete('left')
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keysRef.current.delete('right')
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [cancelNewConfirm, doLaunch, draw, togglePause])

  const modalOpen = showNewConfirm || paused || phase === 'over' || phase === 'won'
  const railDimmed = modalOpen
  const hideRailLabels = railDragging || railOffCenter
  const hintPhase =
    phase === 'over'
      ? 'over'
      : phase === 'won'
        ? 'won'
        : paused
          ? 'paused'
          : !hud.launched
            ? phase === 'idle'
              ? 'idle'
              : 'serve'
            : 'playing'
  const hintCopy = statusHintCopy(hintPhase)
  const bp = stageBlueprintFor(hud.stage)
  const activeMult = comboMultiplierFor(hud.comboCount)
  const clearedInStage = Math.max(0, hud.totalBricks - hud.bricksLeft)
  const progressPct = hud.totalBricks > 0 ? Math.round((clearedInStage / hud.totalBricks) * 100) : 0

  const panelCardStyle: CSSProperties = {
    backgroundColor: BREAKOUT_COLORS.panelBg,
    borderColor: BREAKOUT_COLORS.panelBorder,
    color: BREAKOUT_COLORS.inkDeep,
  }

  return (
    <div
      ref={rootRef}
      data-breakout-root
      data-low-lives={hud.lives === 1 && phase !== 'over' ? 'true' : undefined}
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      className="mx-auto w-full max-w-[736px] select-none"
    >
      <style>{BREAKOUT_STYLE}</style>

      {/* 1행 44px 고정폭 정원 HUD (SCORE · BEST · STAGE · ♥ · Sound · Pause · New) — CLS 0px */}
      <div
        data-testid="game-shell-header"
        className="mb-1.5 flex h-11 flex-nowrap items-center justify-between gap-1 sm:mb-2.5 sm:gap-2"
        onMouseDown={preventPointerFocus}
        onClick={blurAfterPointerClick}
      >
        <div
          data-testid="game-shell-stats"
          className="flex min-w-0 flex-nowrap items-center gap-[3px] sm:gap-1.5 lg:gap-2"
        >
          <div className="bo-hud-pill bo-pill-score flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="bo-hud-label font-bold uppercase">Score</span>
            <span data-testid="score" className="bo-hud-val font-extrabold">
              {hud.score.toLocaleString()}
            </span>
          </div>
          <div className="bo-hud-pill bo-pill-best flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="bo-hud-label font-bold uppercase">Best</span>
            <span data-testid="best" className="bo-hud-val font-extrabold">
              {best.toLocaleString()}
            </span>
          </div>
          <div className="bo-hud-pill bo-pill-stage flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="bo-hud-label font-bold uppercase">Stage</span>
            <span data-testid="stage" className="bo-hud-val font-extrabold">
              {hud.stage}
            </span>
          </div>
          <div
            className="bo-hud-pill bo-pill-lives flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none"
            aria-label={`Lives: ${hud.lives}`}
          >
            <span className="bo-hud-label font-bold uppercase">Lives</span>
            <span
              data-testid="lives"
              className="bo-hud-val inline-flex items-center justify-center gap-0.5 font-extrabold"
              style={{ color: hud.lives === 1 ? BREAKOUT_COLORS.livesLowInk : BREAKOUT_COLORS.livesHeart }}
            >
              <HeartIcon />
              <span>{hud.lives}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-[3px] sm:gap-1.5 lg:gap-2">
          <button
            type="button"
            data-testid="breakout-mute-btn"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute' : 'Mute'}
            className="btn-press bo-hud-btn bo-focus inline-flex items-center justify-center rounded-lg"
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>

          <button
            type="button"
            data-testid="breakout-pause-btn"
            onClick={togglePause}
            disabled={!ready || phase === 'idle' || phase === 'over' || phase === 'won'}
            aria-label={paused ? 'Resume game' : 'Pause game'}
            aria-pressed={paused}
            title={paused ? 'Resume (P)' : 'Pause (P)'}
            className="btn-press bo-hud-btn bo-focus inline-flex items-center justify-center rounded-lg"
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            data-testid="breakout-new-btn"
            onClick={requestNewGame}
            disabled={!ready}
            aria-label="New game"
            className="btn-press bo-hud-btn bo-btn-new bo-focus inline-flex items-center justify-center whitespace-nowrap rounded-lg font-extrabold"
          >
            New
          </button>
        </div>
      </div>

      {/* 데스크톱(lg+): 좌측 아레나 + 우측 정원 상태 카드 / 모바일: 아레나 + 하단 엄지 레일 */}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,448px)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="bo-board-frame anim-board-in mx-auto w-full max-w-[344px] rounded-2xl p-1.5 min-[380px]:max-w-[366px] sm:max-w-[448px] sm:p-2 lg:mx-0 lg:max-w-none lg:p-2.5">
          <div
            ref={wrapRef}
            className="relative aspect-square w-full overflow-hidden rounded-xl"
            style={{ backgroundColor: BREAKOUT_COLORS.arenaBottom }}
          >
            <canvas
              ref={canvasRef}
              data-testid="breakout-board"
              tabIndex={modalOpen ? -1 : 0}
              className="bo-focus block h-full w-full cursor-pointer"
              style={{ touchAction: 'pan-y' }}
              aria-label="Brick Breaker game board"
            />

            {/* 위 10%는 페이지 스크롤 띠, 나머지 90%는 보드 터치/마우스 조작 구역 */}
            {!modalOpen && (
              <PlayZone
                top={0.1}
                bottom={0}
                className="cursor-pointer"
                onPointerMove={onBoardPointerMove}
                onPointerDown={onBoardPointerDown}
                onPointerUp={onBoardPointerEnd}
                onPointerCancel={onBoardPointerEnd}
              />
            )}

            {/* 일시정지 종이 카드 모달 */}
            {paused && !showNewConfirm && phase !== 'over' && phase !== 'won' && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Game paused"
                data-testid="breakout-pause-overlay"
                className="absolute inset-0 z-20 flex items-center justify-center rounded-xl p-3"
                style={{ backgroundColor: BREAKOUT_COLORS.overlayBackdrop }}
              >
                <div
                  className="flex w-full max-w-[260px] flex-col items-center gap-2.5 rounded-2xl border-[3px] px-5 py-4 text-center"
                  style={{
                    backgroundColor: BREAKOUT_COLORS.modalBg,
                    borderColor: BREAKOUT_COLORS.modalBorder,
                    boxShadow: `0 4px 0 ${BREAKOUT_COLORS.modalShadow}`,
                    color: BREAKOUT_COLORS.inkDeep,
                  }}
                >
                  <p className="text-xl font-extrabold tracking-tight">Paused</p>
                  <p className="text-xs font-bold tabular-nums sm:text-sm" style={{ color: BREAKOUT_COLORS.inkSoft }}>
                    Stage {hud.stage} · {bp.name} · Score {hud.score.toLocaleString()}
                  </p>
                  <div className="mt-1 flex w-full items-center justify-center gap-2">
                    <button
                      type="button"
                      data-testid="breakout-resume-btn"
                      onClick={togglePause}
                      className="btn-press bo-primary-btn bo-focus min-h-11 flex-1 rounded-xl px-4 text-sm font-extrabold"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      data-testid="breakout-pause-new-btn"
                      onClick={requestNewGame}
                      className="btn-press bo-secondary-btn bo-focus min-h-11 rounded-xl px-3.5 text-sm font-bold"
                    >
                      New
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* UX #8 중도 New 2탭 확인 종이 카드 다이얼로그 */}
            {showNewConfirm && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Start a new run?"
                data-testid="breakout-new-confirm"
                className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                style={{ backgroundColor: BREAKOUT_COLORS.overlayBackdrop }}
              >
                <div
                  className="flex w-full max-w-[272px] flex-col items-center gap-2.5 rounded-2xl border-[3px] px-4 py-4 text-center"
                  style={{
                    backgroundColor: BREAKOUT_COLORS.modalBg,
                    borderColor: BREAKOUT_COLORS.modalBorder,
                    boxShadow: `0 4px 0 ${BREAKOUT_COLORS.modalShadow}`,
                    color: BREAKOUT_COLORS.inkDeep,
                  }}
                >
                  <p className="text-lg font-extrabold tracking-tight">Start a new run?</p>
                  <p className="text-xs font-semibold leading-snug sm:text-sm" style={{ color: BREAKOUT_COLORS.inkSoft }}>
                    Stage {hud.stage} progress and {hud.score.toLocaleString()} pts will be reset.
                  </p>
                  <div className="mt-1 flex w-full items-center justify-center gap-2">
                    <button
                      type="button"
                      data-testid="breakout-confirm-keep"
                      onClick={cancelNewConfirm}
                      className="btn-press bo-secondary-btn bo-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-bold sm:text-sm"
                    >
                      Keep playing
                    </button>
                    <button
                      type="button"
                      data-testid="breakout-confirm-new"
                      onClick={confirmNewRun}
                      className="btn-press bo-danger-btn bo-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                    >
                      New run
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Stage 5 투어 클리어(Victory) 정원 덮개 — Endless Wave 6 진입 또는 Play again */}
            <GameOverlay
              show={phase === 'won'}
              variant="win"
              title="Garden Cleared!"
              testId="game-over"
              tone="cozy"
              compact
              keepSeat
              quietNext
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span
                  data-testid="breakout-win-badge"
                  className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: BREAKOUT_COLORS.badgeWinBg,
                    color: BREAKOUT_COLORS.badgeWinInk,
                  }}
                >
                  All {TOUR_STAGE_COUNT} Stages Cleared
                </span>
                {isBest && (
                  <span
                    data-testid="breakout-new-best-badge"
                    className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                    style={{
                      backgroundColor: BREAKOUT_COLORS.badgeBestBg,
                      color: BREAKOUT_COLORS.badgeBestInk,
                    }}
                  >
                    New best!
                  </span>
                )}
              </div>
              <p
                data-testid="breakout-result-summary"
                className="text-sm font-bold tabular-nums"
                style={{ color: BREAKOUT_COLORS.inkDeep }}
              >
                Score: {hud.score.toLocaleString()} · Best: {best.toLocaleString()} · Max ×{hud.maxCombo}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <GameButton
                  onClick={onOverlayEndlessClick}
                  data-testid="breakout-endless-btn"
                  className="bo-primary-btn bo-focus min-h-11 px-4 py-2 text-sm font-extrabold"
                >
                  Endless Wave {hud.stage + 1}
                </GameButton>
                <GameButton
                  variant="ghost"
                  onClick={onOverlayRestartClick}
                  data-testid="breakout-play-again-btn"
                  className="bo-secondary-btn bo-focus min-h-11 px-3.5 py-2 text-sm font-bold"
                >
                  Play again
                </GameButton>
              </div>
            </GameOverlay>

            {/* 게임 오버(패배) 정원 덮개 — 주 제목은 항상 Game Over 고정, 신기록은 보조 배지로 분리 */}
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
              {isBest && (
                <span
                  data-testid="breakout-new-best-badge"
                  className="rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: BREAKOUT_COLORS.badgeBestBg,
                    color: BREAKOUT_COLORS.badgeBestInk,
                  }}
                >
                  New best!
                </span>
              )}
              <p
                data-testid="breakout-result-summary"
                className="text-sm font-bold tabular-nums"
                style={{ color: BREAKOUT_COLORS.inkDeep }}
              >
                Score: {hud.score.toLocaleString()} · Best: {best.toLocaleString()} · Stage {hud.stage}
              </p>
              <GameButton
                onClick={onOverlayRestartClick}
                data-testid="breakout-try-again-btn"
                className="bo-primary-btn bo-focus min-h-11 px-5 py-2 text-sm font-extrabold"
              >
                Try again
              </GameButton>
            </GameOverlay>
          </div>

          {/* 모바일 엄지 조작 레일 (패들 하단 여유 버퍼 — 드래그/이탈 시 라벨 페이드아웃, 종료 오버레이 시 명확히 디밍) */}
          <div
            ref={railRef}
            data-testid="breakout-thumb-rail"
            data-disabled={railDimmed ? 'true' : undefined}
            role="presentation"
            aria-hidden="true"
            onPointerDown={modalOpen ? undefined : onRailPointerDown}
            onPointerMove={modalOpen ? undefined : onRailPointerMove}
            onPointerUp={modalOpen ? undefined : onRailPointerEnd}
            onPointerCancel={modalOpen ? undefined : onRailPointerEnd}
            className={`relative mt-1.5 flex h-10 w-full items-center justify-center overflow-hidden rounded-xl border-2 transition-opacity duration-150 motion-reduce:transition-none lg:hidden ${
              railDimmed ? 'pointer-events-none opacity-40' : ''
            }`}
            style={{
              touchAction: 'none',
              backgroundColor: BREAKOUT_COLORS.railTrackBg,
              borderColor: BREAKOUT_COLORS.railBorder,
            }}
          >
            <div
              className="pointer-events-none h-1.5 w-[86%] rounded-full"
              style={{ backgroundColor: BREAKOUT_COLORS.railGroove }}
            />
            <span
              data-testid="breakout-rail-label-left"
              data-hidden={hideRailLabels ? 'true' : 'false'}
              className={`pointer-events-none absolute left-2.5 text-[11px] font-bold uppercase tracking-wide transition-opacity duration-150 motion-reduce:transition-none ${
                hideRailLabels ? 'opacity-0' : 'opacity-100'
              }`}
              style={{ color: BREAKOUT_COLORS.railHintInk }}
            >
              Slide
            </span>
            <span
              data-testid="breakout-rail-label-right"
              data-hidden={hideRailLabels ? 'true' : 'false'}
              className={`pointer-events-none absolute right-2.5 text-[11px] font-bold uppercase tracking-wide transition-opacity duration-150 motion-reduce:transition-none ${
                hideRailLabels ? 'opacity-0' : 'opacity-100'
              }`}
              style={{ color: BREAKOUT_COLORS.railHintInk }}
            >
              Paddle
            </span>
            <div
              ref={railThumbRef}
              className="pointer-events-none absolute top-1/2 flex h-7 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg border-2 shadow-sm"
              style={{
                left: '50%',
                backgroundColor: BREAKOUT_COLORS.railThumbBg,
                borderColor: BREAKOUT_COLORS.railThumbBorder,
                color: BREAKOUT_COLORS.railThumbInk,
              }}
            >
              <RailGripIcon />
            </div>
          </div>
        </div>

        {/* 모바일·태블릿 전용 1줄 진행 바 + W/S/M 미니 범례 (고정 높이 h-7, lg 데스크톱은 우측 카드 사용) */}
        <div
          data-testid="breakout-mobile-status"
          className="mx-auto flex h-7 w-full max-w-[344px] items-center justify-between gap-2 overflow-hidden rounded-xl border-[1.5px] px-2 min-[380px]:max-w-[366px] sm:max-w-[448px] lg:hidden"
          style={{
            backgroundColor: BREAKOUT_COLORS.cardSubBg,
            borderColor: BREAKOUT_COLORS.railBorder,
            color: BREAKOUT_COLORS.inkDeep,
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span
              data-testid="breakout-mobile-progress-label"
              className="shrink-0 whitespace-nowrap text-[11px] font-extrabold tabular-nums"
            >
              Stage {hud.stage} · {hud.bricksLeft}/{hud.totalBricks}
            </span>
            <div
              role="progressbar"
              aria-label="Stage bricks cleared"
              aria-valuenow={clearedInStage}
              aria-valuemin={0}
              aria-valuemax={hud.totalBricks}
              data-testid="breakout-mobile-progress-bar"
              className="h-1.5 min-w-[24px] flex-1 overflow-hidden rounded-full"
              style={{ backgroundColor: BREAKOUT_COLORS.progressTrack }}
            >
              <div
                className="h-full rounded-full transition-all duration-150 motion-reduce:transition-none"
                style={{ width: `${progressPct}%`, backgroundColor: BREAKOUT_COLORS.progressFill }}
              />
            </div>
          </div>
          <div
            data-testid="breakout-mobile-legend"
            className="flex shrink-0 items-center gap-1.5"
            aria-label="Power-ups: W Wide, S Slow, M Multi"
          >
            {POWERUP_KINDS.map((kind) => {
              const spec = POWERUP_SPECS[kind]
              const shortName = kind === 'wide' ? 'Wide' : kind === 'slow' ? 'Slow' : 'Multi'
              const active =
                (kind === 'wide' && hud.wideSec > 0) ||
                (kind === 'slow' && hud.slowSec > 0) ||
                (kind === 'multi' && hud.ballCount > 1)
              return (
                <span
                  key={kind}
                  data-testid={`breakout-mobile-legend-${kind}`}
                  data-active={active ? 'true' : undefined}
                  className="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-bold leading-none"
                  style={
                    active
                      ? {
                          backgroundColor: spec.chipBg,
                          color: spec.chipInk,
                          boxShadow: `inset 0 0 0 1px ${spec.chipBorder}`,
                        }
                      : { color: BREAKOUT_COLORS.inkDeep }
                  }
                >
                  <span
                    className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-extrabold leading-none"
                    style={{ backgroundColor: spec.pillBg, color: spec.pillInk }}
                  >
                    {spec.code}
                  </span>
                  <span>{shortName}</span>
                </span>
              )
            })}
          </div>
        </div>

        {/* 데스크톱(lg+) 우측 정원 상태 카드: STAGE · COMBO · POWER-UPS · CONTROLS (HUD 중복 스탯 0) */}
        <aside
          data-testid="breakout-desktop-card"
          className="hidden flex-col gap-3 rounded-2xl border-2 p-3.5 lg:flex"
          style={panelCardStyle}
        >
          {/* STAGE */}
          <section className="rounded-xl p-2.5" style={{ backgroundColor: BREAKOUT_COLORS.cardSubBg }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: BREAKOUT_COLORS.inkSoft }}>
                Stage {hud.stage} {hud.endlessMode ? '· Endless' : `of ${TOUR_STAGE_COUNT}`}
              </span>
              <span className="text-xs font-extrabold tabular-nums">
                {hud.bricksLeft}/{hud.totalBricks} left
              </span>
            </div>
            <p className="mt-0.5 text-base font-extrabold leading-snug">{bp.name}</p>
            <p className="text-xs leading-snug" style={{ color: BREAKOUT_COLORS.inkSoft }}>
              {bp.subtitle}
            </p>
            <div
              className="mt-2 h-2 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: BREAKOUT_COLORS.progressTrack }}
            >
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${progressPct}%`, backgroundColor: BREAKOUT_COLORS.progressFill }}
              />
            </div>
          </section>

          {/* COMBO */}
          <section className="rounded-xl p-2.5" style={{ backgroundColor: BREAKOUT_COLORS.cardSubBg }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: BREAKOUT_COLORS.inkSoft }}>
                Combo Chain
              </span>
              <span
                data-testid="breakout-combo-badge"
                className="rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums"
                style={
                  activeMult >= 2
                    ? { backgroundColor: BREAKOUT_COLORS.comboBadgeBg, color: BREAKOUT_COLORS.comboBadgeInk }
                    : { backgroundColor: BREAKOUT_COLORS.comboIdleBg, color: BREAKOUT_COLORS.comboIdleInk }
                }
              >
                ×{activeMult} {activeMult >= 4 ? 'MAX' : ''}
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold tabular-nums" style={{ color: BREAKOUT_COLORS.inkSoft }}>
              Chain: {hud.comboCount} hits · Run peak: ×{hud.maxCombo}
            </p>
          </section>

          {/* POWER-UPS */}
          <section className="rounded-xl p-2.5" style={{ backgroundColor: BREAKOUT_COLORS.cardSubBg }}>
            <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: BREAKOUT_COLORS.inkSoft }}>
              Garden Power-Ups
            </span>
            <ul className="mt-1.5 space-y-1.5">
              {POWERUP_KINDS.map((kind) => {
                const spec = POWERUP_SPECS[kind]
                const statusText =
                  kind === 'wide'
                    ? hud.wideSec > 0
                      ? `${hud.wideSec}s`
                      : 'Ready'
                    : kind === 'slow'
                      ? hud.slowSec > 0
                        ? `${hud.slowSec}s`
                        : 'Ready'
                      : hud.ballCount > 1
                        ? `×${hud.ballCount} balls`
                        : 'Ready'
                const active =
                  (kind === 'wide' && hud.wideSec > 0) ||
                  (kind === 'slow' && hud.slowSec > 0) ||
                  (kind === 'multi' && hud.ballCount > 1)
                return (
                  <li
                    key={kind}
                    className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-xs"
                    style={{
                      backgroundColor: active ? spec.chipBg : BREAKOUT_COLORS.panelBg,
                      borderColor: active ? spec.chipBorder : BREAKOUT_COLORS.progressTrack,
                      color: active ? spec.chipInk : BREAKOUT_COLORS.inkDeep,
                    }}
                  >
                    <span className="flex items-center gap-1.5 font-bold">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold"
                        style={{ backgroundColor: spec.pillBg, color: spec.pillInk }}
                      >
                        {spec.code}
                      </span>
                      <span>{spec.label}</span>
                    </span>
                    <span className="font-extrabold tabular-nums">{statusText}</span>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* CONTROLS (데스크톱 전용 — 하단 중복 단축키 제거) */}
          <section className="rounded-xl p-2.5 text-xs leading-relaxed" style={{ backgroundColor: BREAKOUT_COLORS.cardSubBg }}>
            <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: BREAKOUT_COLORS.inkSoft }}>
              Controls
            </p>
            <p className="mt-1 font-semibold" style={{ color: BREAKOUT_COLORS.inkDeep }}>
              Move: Mouse or ← → / A D
            </p>
            <p className="font-semibold" style={{ color: BREAKOUT_COLORS.inkDeep }}>
              Launch: Click or Space · Pause: P / Esc
            </p>
          </section>
        </aside>
      </div>

      {/* 모바일·태블릿 전용 1줄 안내 (lg 데스크톱은 우측 CONTROLS 카드와 중복 방지 위해 숨김) */}
      <p
        data-testid="breakout-hint"
        className="mt-1.5 text-center text-xs font-semibold leading-snug sm:mt-2 sm:text-sm lg:hidden"
        style={{ color: BREAKOUT_COLORS.inkSoft }}
      >
        <span className="whitespace-nowrap sm:hidden">{hintCopy.mobile}</span>
        <span className="hidden sm:inline">{hintCopy.desktop}</span>
      </p>
    </div>
  )
}

function drawCanvasPill(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  y: number,
  text: string,
  bg: string,
  border: string,
  ink: string,
  align: 'left' | 'right',
): number {
  ctx.save()
  ctx.font = 'bold 11px system-ui, sans-serif'
  const w = Math.ceil(ctx.measureText(text).width) + 14
  const h = 22
  const x = align === 'left' ? anchorX : anchorX - w
  ctx.fillStyle = bg
  roundRect(ctx, x, y, w, h, 8)
  ctx.fill()
  ctx.strokeStyle = border
  ctx.lineWidth = 1.4
  roundRect(ctx, x, y, w, h, 8)
  ctx.stroke()
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + w / 2, y + h / 2 + 0.5)
  ctx.restore()
  return w
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}
