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
  BUBBLE_COLORS,
  DEWDROP_PALETTE,
  GARDEN_FIELD_H,
  GARDEN_FIELD_W,
  KEY_AIM_STEP,
  MAX_COMBO_MULT,
  MISSES_PER_DROP,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  SHOT_SPEED_STEPS,
  aimAngleFromPoint,
  clampAimAngle,
  createGardenBubbleGame,
  drawGardenBubbleBoard,
  gardenCellCenter,
  isDangerActive,
  remainingBubbles,
  shootGardenBubble,
  statusHintCopy,
  swapGardenBubbles,
  traceGardenShot,
  type ActiveShot,
  type BubbleUiPhase,
  type CanvasScorePopup,
  type ColoredCell,
  type DewParticle,
  type DewdropSymbol,
  type FallingBubble,
  type GardenBubbleState,
  type PopRing,
  type TraceResult,
} from '@/lib/games/bubbleshooter/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { updateBestScore } from '@/lib/bestScore'
import { recordResult } from '@/lib/gameStats'
import { GameOverlay } from '@/components/game-shell'

type GatePhase = 'ready' | 'playing' | 'paused'

interface HudSnapshot {
  score: number
  current: number
  next: number
  combo: number
  bestCombo: number
  poppedTotal: number
  droppedTotal: number
  shotsFired: number
  missesLeft: number
  ceilingDrops: number
  bubblesLeft: number
  danger: boolean
}

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  current: 0,
  next: 1,
  combo: 0,
  bestCombo: 0,
  poppedTotal: 0,
  droppedTotal: 0,
  shotsFired: 0,
  missesLeft: MISSES_PER_DROP,
  ceilingDrops: 0,
  bubblesLeft: 38,
  danger: false,
}

const BUBBLE_STYLE = `
main[data-world="garden"]:has([data-bubble-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span,
main[data-world="garden"]:has([data-bubble-root]) [data-testid="objective"] .controls-glyph {
  display: none;
}
[data-bubble-root] .bs-hud-pill {
  height: 44px;
  border: 1.5px solid ${BUBBLE_COLORS.pillBorder};
  background-color: ${BUBBLE_COLORS.pillBg};
  color: ${BUBBLE_COLORS.inkDeep};
}
[data-bubble-root] .bs-hud-label {
  font-size: 10px;
  line-height: 1.05;
  letter-spacing: 0.03em;
  color: ${BUBBLE_COLORS.inkSoft};
}
[data-bubble-root] .bs-hud-val {
  font-size: 13px;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
[data-bubble-root] .bs-pill-score { width: 66px; }
[data-bubble-root] .bs-pill-best  { width: 66px; }
[data-bubble-root] .bs-btn-new    { width: 52px; font-size: 12px; }
@media (min-width: 380px) {
  [data-bubble-root] .bs-pill-score { width: 72px; }
  [data-bubble-root] .bs-pill-best  { width: 72px; }
  [data-bubble-root] .bs-btn-new    { width: 56px; }
}
@media (min-width: 640px) {
  [data-bubble-root] .bs-hud-label { font-size: 11px; letter-spacing: 0.05em; }
  [data-bubble-root] .bs-hud-val   { font-size: 14px; }
  [data-bubble-root] .bs-pill-score { width: 92px; }
  [data-bubble-root] .bs-pill-best  { width: 92px; }
  [data-bubble-root] .bs-btn-new    { width: 92px; font-size: 14px; }
}
[data-bubble-root] .bs-hud-btn {
  height: 44px;
  min-width: 44px;
  border: 1.5px solid ${BUBBLE_COLORS.btnBorder};
  background-color: ${BUBBLE_COLORS.btnBg};
  color: ${BUBBLE_COLORS.btnInk};
}
[data-bubble-root] .bs-hud-btn[aria-pressed="true"] {
  background-color: ${BUBBLE_COLORS.btnActiveBg};
  border-color: ${BUBBLE_COLORS.btnActiveBorder};
  color: ${BUBBLE_COLORS.btnActiveInk};
}
[data-bubble-root] .bs-hud-btn:disabled {
  opacity: 1;
  background-color: ${BUBBLE_COLORS.btnDisabledBg};
  border-color: ${BUBBLE_COLORS.btnDisabledBorder};
  border-style: solid;
  color: ${BUBBLE_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-bubble-root] button:focus,
[data-bubble-root] a:focus,
[data-bubble-root] canvas:focus,
[data-bubble-root] [tabindex]:focus {
  outline: none !important;
}
[data-bubble-root] .bs-focus:focus-visible,
[data-bubble-root] button:focus-visible,
[data-bubble-root] a:focus-visible {
  outline: 3px solid ${BUBBLE_COLORS.focusRing} !important;
  outline-offset: 2px;
}
[data-bubble-root] .bs-canvas-focus:focus-visible {
  outline: 3px solid ${BUBBLE_COLORS.focusRingLight} !important;
  outline-offset: -5px;
}
[data-bubble-root] .bs-board-stage:has(canvas:focus-visible) .bs-canvas-focus-ring {
  box-shadow: inset 0 0 0 3px ${BUBBLE_COLORS.focusRingLight}, inset 0 0 0 6px ${BUBBLE_COLORS.focusRingDark};
}
@keyframes bs-danger-pulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 0.92; }
}
[data-bubble-root] .bs-danger-vignette {
  box-shadow: inset 0 0 26px 4px ${BUBBLE_COLORS.dangerVignetteEdge};
  animation: bs-danger-pulse 1.7s ease-in-out infinite;
}
[data-bubble-root] .bs-primary-btn {
  background-color: ${BUBBLE_COLORS.primaryBtnBg};
  color: ${BUBBLE_COLORS.primaryBtnInk};
  border: 2px solid ${BUBBLE_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${BUBBLE_COLORS.primaryBtnShadow};
}
[data-bubble-root] .bs-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-bubble-root] .bs-secondary-btn {
  border: 2px solid ${BUBBLE_COLORS.btnBorder};
  background-color: ${BUBBLE_COLORS.btnBg};
  color: ${BUBBLE_COLORS.btnInk};
}
[data-bubble-root] .bs-secondary-btn:disabled {
  opacity: 1;
  background-color: ${BUBBLE_COLORS.btnDisabledBg};
  border-color: ${BUBBLE_COLORS.btnDisabledBorder};
  border-style: solid;
  color: ${BUBBLE_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-bubble-root] .bs-swap-tray {
  min-height: 44px;
  background-color: ${BUBBLE_COLORS.bayBg};
  border: 1.5px solid ${BUBBLE_COLORS.bayBorder};
  color: ${BUBBLE_COLORS.bayInk};
}
[data-bubble-root] .bs-swap-tray:disabled {
  opacity: 1;
  background-color: ${BUBBLE_COLORS.bayDisabledBg};
  border-color: ${BUBBLE_COLORS.bayDisabledBorder};
  border-style: solid;
  color: ${BUBBLE_COLORS.bayDisabledInk};
  cursor: not-allowed;
}
[data-bubble-root] .bs-board-frame {
  background-color: ${BUBBLE_COLORS.boardFrameBg};
  border: 2px solid ${BUBBLE_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${BUBBLE_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-bubble-root] .bs-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${BUBBLE_COLORS.boardShadow};
  }
}
[data-bubble-root] [data-testid="bubble-hint"] {
  text-wrap: balance;
}
[data-bubble-root] [role="alertdialog"] {
  z-index: 25;
  background-color: ${BUBBLE_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.25rem;
  overflow: hidden;
}
[data-bubble-root][data-phase="over"] [role="alertdialog"] > canvas {
  display: none !important;
}
[data-bubble-root] [role="alertdialog"] > canvas {
  z-index: 1;
}
[data-bubble-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-bubble-root] [data-overlay-panel] {
  position: relative;
  z-index: 2;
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
  [data-bubble-root] [data-overlay-panel] {
    max-width: 344px;
    padding: 0.5rem 0.75rem;
  }
}
[data-bubble-root] [data-overlay-panel] > p:first-child {
  order: -1;
  font-size: 1.25rem;
  line-height: 1.1;
}
[data-bubble-root] [data-overlay-panel] > p:first-child + div {
  display: contents;
}
[data-bubble-root] [data-testid="bubble-new-best-badge"] {
  order: -2;
}
[data-bubble-root] [data-testid="overlay-goal-hint"],
[data-bubble-root] [data-testid="overlay-run"] {
  color: ${BUBBLE_COLORS.overlayGoalInk};
  font-size: 0.6875rem;
  line-height: 1.15;
}
[data-bubble-root] [data-testid="overlay-submit-form"] {
  max-width: 100%;
  gap: 0.125rem;
}
[data-bubble-root] [data-testid="overlay-submit-form"] > span {
  font-size: 0.6875rem;
  line-height: 1.15;
}
[data-bubble-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
@media (prefers-reduced-motion: reduce) {
  [data-bubble-root] .anim-board-in,
  [data-bubble-root] .anim-overlay-in,
  [data-bubble-root] .anim-backdrop-in,
  [data-bubble-root] .anim-float,
  [data-bubble-root] .bs-danger-vignette {
    animation: none !important;
    transition: none !important;
  }
  [data-bubble-root] .bs-danger-vignette {
    opacity: 0.65 !important;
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
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M7 5.2L19 12L7 18.8V5.2Z" fill="currentColor" />
    </svg>
  )
}

function SwapIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M7 7H19M19 7L15.5 3.5M19 7L15.5 10.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 17H5M5 17L8.5 13.5M5 17L8.5 20.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M2.5 12C4.6 7.8 8 5.5 12 5.5C16 5.5 19.4 7.8 21.5 12C19.4 16.2 16 18.5 12 18.5C8 18.5 4.6 16.2 2.5 12Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  )
}

function DewdropGlyphSvg({ symbol, ink }: { symbol: DewdropSymbol; ink: string }) {
  if (symbol === 'heart') {
    return (
      <path
        d="M12 16.6C12 16.6 6.2 13 6.2 9.4C6.2 7.6 7.6 6.4 9.2 6.4C10.4 6.4 11.4 7.1 12 8.2C12.6 7.1 13.6 6.4 14.8 6.4C16.4 6.4 17.8 7.6 17.8 9.4C17.8 13 12 16.6 12 16.6Z"
        fill={ink}
      />
    )
  }
  if (symbol === 'star') {
    return (
      <polygon
        points="12,5.6 13.9,9.6 18.2,10.1 15,13.1 15.8,17.4 12,15.3 8.2,17.4 9,13.1 5.8,10.1 10.1,9.6"
        fill={ink}
      />
    )
  }
  if (symbol === 'leaf') {
    return (
      <>
        <circle cx="12" cy="8.4" r="2.7" fill={ink} />
        <circle cx="9.1" cy="12.6" r="2.7" fill={ink} />
        <circle cx="14.9" cy="12.6" r="2.7" fill={ink} />
        <circle cx="12" cy="11.4" r="1.6" fill={ink} />
        <path
          d="M12 12.6C12 15.2 12.9 16.8 14 17.8"
          stroke={ink}
          strokeWidth="1.9"
          strokeLinecap="round"
          fill="none"
        />
      </>
    )
  }
  if (symbol === 'drop') {
    return <path d="M12 5.6C15.4 10.2 16.6 15.8 12 17.6C7.4 15.8 8.6 10.2 12 5.6Z" fill={ink} />
  }
  return <polygon points="12,5.6 16.8,11.8 12,18 7.2,11.8" fill={ink} />
}

function DewdropBadge({ colorIndex, size = 24 }: { colorIndex: number; size?: number }) {
  const spec = DEWDROP_PALETTE[((colorIndex % DEWDROP_PALETTE.length) + DEWDROP_PALETTE.length) % DEWDROP_PALETTE.length]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="10.5" fill={spec.fill} stroke={spec.rim} strokeWidth="1.6" />
      <path
        d="M5.2 9.4A8.2 8.2 0 0 1 9.6 4.7"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
        opacity="0.58"
      />
      <path
        d="M18.6 14.4A8.2 8.2 0 0 1 14.2 19.1"
        stroke={spec.rim}
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
        opacity="0.38"
      />
      <DewdropGlyphSvg symbol={spec.symbol} ink={spec.symbolInk} />
    </svg>
  )
}

function MissOrbs({
  missesLeft,
  critical,
  warning,
  size = 8,
}: {
  missesLeft: number
  critical: boolean
  warning: boolean
  size?: number
}) {
  const filledColor = critical
    ? BUBBLE_COLORS.lightOrbDanger
    : warning
      ? BUBBLE_COLORS.lightOrbWarn
      : BUBBLE_COLORS.lightOrbFilled
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: MISSES_PER_DROP }, (_, i) => {
        const filled = i < missesLeft
        return (
          <span
            key={i}
            className="inline-block rounded-full"
            style={{
              width: size,
              height: size,
              backgroundColor: filled ? filledColor : BUBBLE_COLORS.lightOrbEmptyBg,
              border: `1.5px solid ${filled ? BUBBLE_COLORS.inkDeep : BUBBLE_COLORS.lightOrbEmptyStroke}`,
            }}
          />
        )
      })}
    </span>
  )
}

function headerButton(e: ReactMouseEvent<HTMLDivElement>): HTMLElement | null {
  const b = e.target instanceof Element ? e.target.closest('button') : null
  return b instanceof HTMLElement && e.currentTarget.contains(b) ? b : null
}

function preventPointerFocus(e: ReactMouseEvent<HTMLDivElement>) {
  if (e.button === 0 && headerButton(e)) e.preventDefault()
}

function blurAfterPointerClick(e: ReactMouseEvent<HTMLDivElement>) {
  if (e.detail > 0) headerButton(e)?.blur()
}

function blurOnPointer(e: ReactMouseEvent<HTMLButtonElement>) {
  if (e.detail > 0) e.currentTarget.blur()
}

function snapshotFromState(s: GardenBubbleState): HudSnapshot {
  return {
    score: s.score,
    current: s.current,
    next: s.next,
    combo: s.combo,
    bestCombo: s.bestCombo,
    poppedTotal: s.poppedTotal,
    droppedTotal: s.droppedTotal,
    shotsFired: s.shotsFired,
    missesLeft: s.missesLeft,
    ceilingDrops: s.ceilingDrops,
    bubblesLeft: remainingBubbles(s),
    danger: isDangerActive(s),
  }
}

export function GameBubbleShooter({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [isBest, setIsBest] = useState(false)
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD)
  const [phase, setPhase] = useState<'playing' | 'won' | 'over'>('playing')
  const [gatePhase, setGatePhase] = useState<GatePhase>('ready')
  const [ready, setReady] = useState(false)
  const [aimCancelled, setAimCancelled] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [viewingBoard, setViewingBoard] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)
  const confirmPriorGateRef = useRef<GatePhase>('playing')

  const gameRef = useRef<GardenBubbleState | null>(null)
  const rafRef = useRef<number>(0)
  const particlesRef = useRef<DewParticle[]>([])
  const popRingsRef = useRef<PopRing[]>([])
  const fallingRef = useRef<FallingBubble[]>([])
  const popupsRef = useRef<CanvasScorePopup[]>([])
  const recoilRef = useRef(0)
  const shakeRef = useRef(0)
  const shotRef = useRef<ActiveShot | null>(null)
  const aimAngleRef = useRef(0)
  const aimCancelledRef = useRef(false)
  const draggingPointerIdRef = useRef<number | null>(null)
  const traceRef = useRef<TraceResult | null>(null)
  const cssWidthRef = useRef(GARDEN_FIELD_W)
  const cssHeightRef = useRef(GARDEN_FIELD_H)
  const bestRef = useRef(0)
  const beatDuringRunRef = useRef(false)

  const phaseRef = useRef<'playing' | 'won' | 'over'>('playing')
  const gatePhaseRef = useRef<GatePhase>('ready')
  const pendingConfirmRef = useRef(false)
  const endedAtRef = useRef(0)
  const lastBoardPointerAtRef = useRef(0)
  const shieldTimerRef = useRef<number | null>(null)
  const ensureLoopRef = useRef<() => void>(() => {})

  const setGate = useCallback((next: GatePhase) => {
    gatePhaseRef.current = next
    setGatePhase(next)
  }, [])

  const stopLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  const clearShieldTimer = useCallback(() => {
    if (shieldTimerRef.current !== null) {
      window.clearTimeout(shieldTimerRef.current)
      shieldTimerRef.current = null
    }
  }, [])

  const armOverlayShield = useCallback(() => {
    clearShieldTimer()
    endedAtRef.current = Date.now()
    setOverlayGuard(true)
    shieldTimerRef.current = window.setTimeout(() => {
      shieldTimerRef.current = null
      setOverlayGuard(false)
    }, OVERLAY_SHIELD_MS)
  }, [clearShieldTimer])

  // ---- HUD/Best 동기화 ----
  const syncHud = useCallback(
    (s: GardenBubbleState) => {
      setHud(snapshotFromState(s))
      return updateBestScore(s.score, bestRef, storageKey, setBest)
    },
    [storageKey],
  )

  const spawnPops = useCallback(
    (cells: ColoredCell[]) => {
      if (reducedRef.current) return
      const g = gameRef.current
      const parity = g?.rowOffsetParity ?? 0
      const arr = particlesRef.current
      const rings = popRingsRef.current
      for (const c of cells) {
        const { x: cx, y: cy } = gardenCellCenter(c.row, c.col, parity)
        const spec = DEWDROP_PALETTE[((c.color % DEWDROP_PALETTE.length) + DEWDROP_PALETTE.length) % DEWDROP_PALETTE.length]
        rings.push({ x: cx, y: cy, color: spec.guideColor, life: 1 })
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4
          const sp = 1.7 + Math.random() * 3.3
          arr.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 0.65,
            size: 3.3 + Math.random() * 1.5,
            color: i % 3 === 0 ? spec.rim : spec.particleColor,
            life: 1,
          })
        }
      }
    },
    [reducedRef],
  )

  const spawnFallingRef = useRef((cells: ColoredCell[], parity: 0 | 1) => {
    if (reducedRef.current) return
    const list = fallingRef.current
    for (const c of cells) {
      const { x, y } = gardenCellCenter(c.row, c.col, parity)
      list.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 3.6,
        vy: -1.8 - Math.random() * 1.8,
        color: c.color,
        life: 1,
      })
    }
  })
  spawnFallingRef.current = (cells: ColoredCell[], parity: 0 | 1) => {
    if (reducedRef.current) return
    const list = fallingRef.current
    for (const c of cells) {
      const { x, y } = gardenCellCenter(c.row, c.col, parity)
      list.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 3.6,
        vy: -1.8 - Math.random() * 1.8,
        color: c.color,
        life: 1,
      })
    }
  }

  const spawnPopupRef = useRef((x: number, y: number, text: string, subtext: string | undefined, gold: boolean) => {
    if (reducedRef.current) return
    popupsRef.current.push({ x, y, vy: -0.9, text, subtext, gold, life: 1 })
  })
  spawnPopupRef.current = (x: number, y: number, text: string, subtext: string | undefined, gold: boolean) => {
    if (reducedRef.current) return
    popupsRef.current.push({ x, y, vy: -0.9, text, subtext, gold, life: 1 })
  }

  const triggerShakeRef = useRef(() => {
    if (!reducedRef.current) shakeRef.current = 1
  })
  triggerShakeRef.current = () => {
    if (!reducedRef.current) shakeRef.current = 1
  }

  const spawnLandingRingRef = useRef((cell: ColoredCell, parity: 0 | 1) => {
    if (reducedRef.current) return
    const pt = gardenCellCenter(cell.row, cell.col, parity)
    const spec = DEWDROP_PALETTE[((cell.color % DEWDROP_PALETTE.length) + DEWDROP_PALETTE.length) % DEWDROP_PALETTE.length]
    popRingsRef.current.push({ x: pt.x, y: pt.y, color: spec.rim, life: 0.55 })
  })
  spawnLandingRingRef.current = (cell: ColoredCell, parity: 0 | 1) => {
    if (reducedRef.current) return
    const pt = gardenCellCenter(cell.row, cell.col, parity)
    const spec = DEWDROP_PALETTE[((cell.color % DEWDROP_PALETTE.length) + DEWDROP_PALETTE.length) % DEWDROP_PALETTE.length]
    popRingsRef.current.push({ x: pt.x, y: pt.y, color: spec.rim, life: 0.55 })
  }

  // ---- 조준선 갱신 ----
  const updateGuide = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over || g.cleared || aimCancelledRef.current) {
      traceRef.current = null
      return
    }
    traceRef.current = traceGardenShot(g, aimAngleRef.current)
  }, [])

  // ---- 렌더 (1회 동기화 호출 — idle 시 0-스핀 rAF!) ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const g = gameRef.current
    if (!canvas || !g) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const sx = (cssWidthRef.current / GARDEN_FIELD_W) * dpr
    const sy = (cssHeightRef.current / GARDEN_FIELD_H) * dpr
    ctx.setTransform(sx, 0, 0, sy, 0, 0)

    const shake = shakeRef.current
    const shakeX = shake > 0.05 ? (Math.random() - 0.5) * shake * 6 : 0
    const shakeY = shake > 0.05 ? (Math.random() - 0.5) * shake * 4 : 0

    drawGardenBubbleBoard(ctx, g, {
      aimAngle: aimAngleRef.current,
      aimCancelled: aimCancelledRef.current,
      trace: traceRef.current,
      activeShot: shotRef.current,
      popRings: popRingsRef.current,
      particles: particlesRef.current,
      falling: fallingRef.current,
      popups: popupsRef.current,
      recoil: recoilRef.current,
      shakeX,
      shakeY,
      reducedMotion: reducedRef.current,
      paused: gatePhaseRef.current === 'paused' || pendingConfirmRef.current,
    })
  }, [reducedRef])

  const drawRef = useRef(draw)
  drawRef.current = draw

  const endRunRef = useRef((nextPhase: 'won' | 'over') => {
    phaseRef.current = nextPhase
    particlesRef.current = []
    popRingsRef.current = []
    fallingRef.current = []
    popupsRef.current = []
    recoilRef.current = 0
    shakeRef.current = 0
    setViewingBoard(false)
    armOverlayShield()
    stopLoop()
    drawRef.current()
  })
  endRunRef.current = (nextPhase: 'won' | 'over') => {
    phaseRef.current = nextPhase
    particlesRef.current = []
    popRingsRef.current = []
    fallingRef.current = []
    popupsRef.current = []
    recoilRef.current = 0
    shakeRef.current = 0
    setViewingBoard(false)
    armOverlayShield()
    stopLoop()
    drawRef.current()
  }

  // ---- 발사 착지 처리 ----
  const land = useCallback(() => {
    const g = gameRef.current
    const shot = shotRef.current
    if (!g || !shot) return
    const prevParity = g.rowOffsetParity
    const res = shootGardenBubble(g, shot.angle, Math.random)
    gameRef.current = res
    shotRef.current = null

    if (res.events.popped.length) {
      if (!res.cleared && !res.over) {
        spawnPops(res.events.popped)
        if (res.events.dropped.length) {
          spawnFallingRef.current(res.events.dropped, prevParity)
        }
        // Compute cluster centroid for floating score/combo/drop popup (spawnPopupRef skips under reduced-motion)
        let sumX = 0
        let sumY = 0
        for (const c of res.events.popped) {
          const pt = gardenCellCenter(c.row, c.col, prevParity)
          sumX += pt.x
          sumY += pt.y
        }
        const cx = sumX / res.events.popped.length
        const cy = sumY / res.events.popped.length
        const subParts: string[] = []
        if (res.events.comboMult > 1) subParts.push(`COMBO ×${res.events.comboMult}`)
        if (res.events.dropped.length > 0) subParts.push('DROP ×2!')
        spawnPopupRef.current(
          cx,
          cy,
          `+${res.events.pointsEarned}`,
          subParts.length ? subParts.join(' · ') : undefined,
          res.events.comboMult > 1 || res.events.dropped.length > 0,
        )
      }
      play('eat', { pitch: 1 + (res.events.comboMult - 1) * 0.14 })
    } else {
      if (!res.over && res.events.landed) {
        spawnLandingRingRef.current(res.events.landed, prevParity)
      }
      if (res.events.ceilingDropped) {
        if (!res.over) triggerShakeRef.current()
        play('bump')
      } else {
        play('move')
      }
    }

    const beat = syncHud(res)
    if (beat) beatDuringRunRef.current = true
    const achievedBest = beatDuringRunRef.current || beat
    if (res.cleared) {
      setIsBest((v) => v || achievedBest)
      setPhase('won')
      play('win')
      recordResult(storageKey.replace(/^best:/, ''), { won: true })
      endRunRef.current('won')
    } else if (res.over) {
      setPhase('over')
      setIsBest((v) => v || achievedBest)
      play('lose')
      recordResult(storageKey.replace(/^best:/, ''), { won: false })
      endRunRef.current('over')
    } else {
      updateGuide()
      drawRef.current()
    }
  }, [play, spawnPops, syncHud, updateGuide, storageKey])

  // ---- 0-스핀 조건부 애니메이션 루프 ----
  const hasActiveAnimation = useCallback((): boolean => {
    if (shotRef.current) return true
    if (reducedRef.current) return false
    if (popupsRef.current.length > 0) return true
    return (
      particlesRef.current.length > 0 ||
      popRingsRef.current.length > 0 ||
      fallingRef.current.length > 0 ||
      recoilRef.current > 0.01 ||
      shakeRef.current > 0.01
    )
  }, [reducedRef])

  const frame = useCallback(() => {
    rafRef.current = 0
    if (gatePhaseRef.current === 'paused' || pendingConfirmRef.current) return
    const g = gameRef.current
    if (!g) return

    const shot = shotRef.current
    if (shot) {
      const pos = shot.path[Math.min(shot.index, shot.path.length - 1)]
      shot.trail.push({ x: pos.x, y: pos.y })
      if (shot.trail.length > 6) shot.trail.shift()
      shot.index += SHOT_SPEED_STEPS
      if (shot.index >= shot.path.length - 1) {
        land()
      }
    }

    if (recoilRef.current > 0) {
      recoilRef.current = Math.max(0, recoilRef.current - 0.14)
    }
    if (shakeRef.current > 0) {
      shakeRef.current = Math.max(0, shakeRef.current - 0.1)
    }

    if (!reducedRef.current) {
      for (const p of particlesRef.current) {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.15
        p.life -= 0.036
      }
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0)

      for (const r of popRingsRef.current) {
        r.life -= 0.055
      }
      popRingsRef.current = popRingsRef.current.filter((r) => r.life > 0)

      for (const fb of fallingRef.current) {
        fb.x += fb.vx
        fb.y += fb.vy
        fb.vy += 0.48
        fb.life -= fb.y > GARDEN_FIELD_H - 18 ? 0.14 : 0.018
      }
      fallingRef.current = fallingRef.current.filter((fb) => fb.life > 0 && fb.y < GARDEN_FIELD_H + 40)
    } else {
      particlesRef.current = []
      popRingsRef.current = []
      fallingRef.current = []
      popupsRef.current = []
      recoilRef.current = 0
      shakeRef.current = 0
    }

    if (!reducedRef.current) {
      for (const pop of popupsRef.current) {
        pop.y += pop.vy
        pop.life -= 0.028
      }
      popupsRef.current = popupsRef.current.filter((p) => p.life > 0)
    }

    draw()

    if (phaseRef.current === 'playing' && hasActiveAnimation()) {
      rafRef.current = requestAnimationFrame(frame)
    }
  }, [draw, hasActiveAnimation, land, reducedRef])

  const ensureLoop = useCallback(() => {
    if (rafRef.current !== 0) return
    if (gatePhaseRef.current === 'paused' || pendingConfirmRef.current) return
    if (phaseRef.current !== 'playing') return
    if (!hasActiveAnimation()) return
    rafRef.current = requestAnimationFrame(frame)
  }, [frame, hasActiveAnimation])

  ensureLoopRef.current = ensureLoop

  // ---- 캔버스 크기(반응형 + DPR) ----
  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth || GARDEN_FIELD_W
    const cssH = wrap.clientHeight || Math.round((cssW * GARDEN_FIELD_H) / GARDEN_FIELD_W)
    cssWidthRef.current = cssW
    cssHeightRef.current = cssH
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    draw()
  }, [draw])

  // ---- 새 게임 ----
  const startFreshGame = useCallback(() => {
    stopLoop()
    clearShieldTimer()
    const fresh = createGardenBubbleGame(Math.random)
    gameRef.current = fresh
    particlesRef.current = []
    popRingsRef.current = []
    fallingRef.current = []
    popupsRef.current = []
    recoilRef.current = 0
    shakeRef.current = 0
    shotRef.current = null
    aimAngleRef.current = 0
    aimCancelledRef.current = false
    draggingPointerIdRef.current = null
    pendingConfirmRef.current = false
    phaseRef.current = 'playing'
    setAimCancelled(false)
    setPendingConfirm(false)
    setOverlayGuard(false)
    setViewingBoard(false)
    beatDuringRunRef.current = false
    setIsBest(false)
    setPhase('playing')
    setGate('ready')
    setHud(snapshotFromState(fresh))
    updateGuide()
    draw()
    const active = document.activeElement
    if (active instanceof HTMLButtonElement && active.closest('[data-bubble-root]')) {
      active.blur()
    }
  }, [clearShieldTimer, draw, setGate, stopLoop, updateGuide])

  // ---- UX #8 진행 중 New Game 확인 ----
  const requestNewGame = useCallback(
    (trigger?: HTMLElement | null) => {
      const g = gameRef.current
      const hasProgress = phaseRef.current === 'playing' && Boolean(g && (g.shotsFired > 0 || shotRef.current))
      if (hasProgress) {
        confirmTriggerRef.current =
          trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
        confirmPriorGateRef.current = gatePhaseRef.current
        draggingPointerIdRef.current = null
        stopLoop()
        pendingConfirmRef.current = true
        setPendingConfirm(true)
        draw()
        return
      }
      startFreshGame()
    },
    [draw, startFreshGame, stopLoop],
  )

  const cancelConfirm = useCallback(() => {
    const trigger = confirmTriggerRef.current
    confirmTriggerRef.current = null
    pendingConfirmRef.current = false
    setPendingConfirm(false)
    if (confirmPriorGateRef.current === 'playing' && phaseRef.current === 'playing') {
      ensureLoopRef.current()
    }
    draw()
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        if (trigger.isConnected) trigger.focus()
      }, 0)
    }
  }, [draw])

  const acceptConfirm = useCallback(() => {
    confirmTriggerRef.current = null
    startFreshGame()
  }, [startFreshGame])

  // ---- 일시정지 / 재개 ----
  const pauseGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return
    if (gatePhaseRef.current !== 'playing') return
    if (pendingConfirmRef.current) return
    draggingPointerIdRef.current = null
    stopLoop()
    setGate('paused')
    draw()
  }, [draw, setGate, stopLoop])

  const resumeGame = useCallback(() => {
    if (phaseRef.current !== 'playing' || gatePhaseRef.current !== 'paused') return
    setGate('playing')
    updateGuide()
    draw()
    ensureLoopRef.current()
    const active = document.activeElement
    if (active instanceof HTMLButtonElement && active.closest('[data-bubble-root]')) {
      active.blur()
    }
  }, [draw, setGate, updateGuide])

  const togglePause = useCallback(() => {
    if (gatePhaseRef.current === 'paused') resumeGame()
    else if (gatePhaseRef.current === 'playing') pauseGame()
  }, [pauseGame, resumeGame])

  // ---- 버블 스왑 ----
  const doSwap = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over || g.cleared || shotRef.current) return
    if (gatePhaseRef.current === 'paused' || pendingConfirmRef.current) return
    if (g.current === g.next) return
    const nextState = swapGardenBubbles(g)
    gameRef.current = nextState
    if (gatePhaseRef.current === 'ready') setGate('playing')
    setHud(snapshotFromState(nextState))
    play('flip')
    updateGuide()
    draw()
  }, [draw, play, setGate, updateGuide])

  // ---- 발사 ----
  const doShoot = useCallback(() => {
    const g = gameRef.current
    if (!g || g.over || g.cleared || shotRef.current) return
    if (gatePhaseRef.current === 'paused' || pendingConfirmRef.current) return
    if (aimCancelledRef.current) return
    const trace = traceGardenShot(g, aimAngleRef.current)
    if (!trace.cell || trace.path.length < 2) return
    if (gatePhaseRef.current === 'ready') setGate('playing')
    shotRef.current = {
      path: trace.path,
      color: g.current,
      index: 0,
      angle: trace.clampedAngle,
      trail: [],
    }
    recoilRef.current = reducedRef.current ? 0 : 1
    traceRef.current = null
    play('flip')
    draw()
    ensureLoopRef.current()
  }, [draw, play, reducedRef, setGate])

  // ---- 초기화(클라이언트 전용 · 0-스핀 rAF) ----
  useEffect(() => {
    setReady(true)
    const initial = createGardenBubbleGame(Math.random)
    gameRef.current = initial
    setHud(snapshotFromState(initial))
    const stored = Number(localStorage.getItem(storageKey))
    const b = Number.isFinite(stored) ? stored : 0
    bestRef.current = b
    setBest(b)
    updateGuide()
    resize()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (wrapRef.current && ro) ro.observe(wrapRef.current)
    return () => {
      stopLoop()
      clearShieldTimer()
      ro?.disconnect()
    }
    // 마운트 시 1회.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 포커스 이동: 일시정지 / 확인 모달 ----
  useEffect(() => {
    if (gatePhase === 'paused' && !pendingConfirm) {
      resumeBtnRef.current?.focus()
    }
  }, [gatePhase, pendingConfirm])

  useEffect(() => {
    if (pendingConfirm) {
      confirmCancelBtnRef.current?.focus()
    }
  }, [pendingConfirm])

  // ---- visibilitychange / window.blur 자동 일시정지 ----
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) pauseGame()
    }
    const onBlur = () => {
      pauseGame()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
    }
  }, [pauseGame])

  // ---- 조준(포인터 → 논리 좌표) ----
  const aimFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const px = ((clientX - rect.left) / rect.width) * GARDEN_FIELD_W
      const py = ((clientY - rect.top) / rect.height) * GARDEN_FIELD_H
      const res = aimAngleFromPoint(px, py)
      aimCancelledRef.current = res.cancelled
      setAimCancelled((prev) => (prev === res.cancelled ? prev : res.cancelled))
      if (!res.cancelled) {
        aimAngleRef.current = res.angle
      }
      updateGuide()
      draw()
    },
    [draw, updateGuide],
  )

  const onZonePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (pendingConfirmRef.current || phaseRef.current !== 'playing' || gatePhaseRef.current === 'paused') return
      lastBoardPointerAtRef.current = Date.now()
      draggingPointerIdRef.current = e.pointerId
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } catch {
        // Synthetic test events may omit pointer capture
      }
      // Drag-aim-release: pointerdown ONLY aims & previews bank-shot ghost (never misfires on touch down!)
      aimFromClient(e.clientX, e.clientY)
    },
    [aimFromClient],
  )

  const onZonePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (pendingConfirmRef.current || phaseRef.current !== 'playing' || gatePhaseRef.current === 'paused') return
      if (draggingPointerIdRef.current === e.pointerId) {
        aimFromClient(e.clientX, e.clientY)
        return
      }
      // Desktop hover updates live aim line & landing ghost smoothly
      if (e.pointerType === 'mouse' && draggingPointerIdRef.current === null) {
        aimFromClient(e.clientX, e.clientY)
      }
    },
    [aimFromClient],
  )

  const onZonePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (draggingPointerIdRef.current !== e.pointerId) return
      draggingPointerIdRef.current = null
      lastBoardPointerAtRef.current = Date.now()
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // Ignore synthetic release errors
      }
      if (pendingConfirmRef.current || phaseRef.current !== 'playing' || gatePhaseRef.current === 'paused') return
      aimFromClient(e.clientX, e.clientY)
      if (aimCancelledRef.current) {
        // Cleanly reset cancel flag after release without firing
        aimCancelledRef.current = false
        setAimCancelled(false)
        updateGuide()
        draw()
        return
      }
      doShoot()
    },
    [aimFromClient, doShoot, draw, updateGuide],
  )

  const onZonePointerCancel = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (draggingPointerIdRef.current === e.pointerId) {
        draggingPointerIdRef.current = null
      }
      aimCancelledRef.current = false
      setAimCancelled(false)
      updateGuide()
      draw()
    },
    [draw, updateGuide],
  )

  // ---- 키보드 조작 (7/7 가드 완비: Ctrl/Meta/Alt/IME/repeat/typing/state) ----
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
        if (gatePhaseRef.current === 'playing' || gatePhaseRef.current === 'paused') {
          e.preventDefault()
          togglePause()
        }
        return
      }

      if (gatePhaseRef.current === 'paused') return

      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault()
        aimCancelledRef.current = false
        setAimCancelled(false)
        aimAngleRef.current = clampAimAngle(aimAngleRef.current - KEY_AIM_STEP)
        if (gatePhaseRef.current === 'ready') setGate('playing')
        updateGuide()
        draw()
        return
      }

      if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault()
        aimCancelledRef.current = false
        setAimCancelled(false)
        aimAngleRef.current = clampAimAngle(aimAngleRef.current + KEY_AIM_STEP)
        if (gatePhaseRef.current === 'ready') setGate('playing')
        updateGuide()
        draw()
        return
      }

      if (k === 's' || k === 'S' || k === 'x' || k === 'X') {
        if (e.repeat) return
        e.preventDefault()
        doSwap()
        return
      }

      const isFireKey = k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowUp' || k === 'w' || k === 'W'
      if (isFireKey) {
        if (e.repeat) return
        if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
          const onInteractive =
            e.target instanceof Element && e.target.closest('button, a, [role="button"], summary') !== null
          if (onInteractive) return
        }
        e.preventDefault()
        doShoot()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelConfirm, doShoot, doSwap, draw, setGate, togglePause, updateGuide])

  // ---- 400ms 오버레이 쉴드 + compat-click 가드 ----
  const isOverlayClickBlocked = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) return false
    const now = Date.now()
    return (
      now - endedAtRef.current < OVERLAY_SHIELD_MS ||
      now - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS
    )
  }, [])

  const onOverlayRestart = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isOverlayClickBlocked(e)) return
      blurOnPointer(e)
      startFreshGame()
    },
    [isOverlayClickBlocked, startFreshGame],
  )

  const onOverlayViewBoard = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isOverlayClickBlocked(e)) return
      blurOnPointer(e)
      setViewingBoard(true)
    },
    [isOverlayClickBlocked],
  )

  const over = phase === 'won' || phase === 'over'
  const uiPhase: BubbleUiPhase = over ? phase : gatePhase
  const modalOpen = gatePhase === 'paused' || pendingConfirm || (over && !viewingBoard)
  const hint = statusHintCopy(uiPhase, aimCancelled)
  const currentSpec = DEWDROP_PALETTE[hud.current] ?? DEWDROP_PALETTE[0]
  const nextSpec = DEWDROP_PALETTE[hud.next] ?? DEWDROP_PALETTE[1]
  const canSwap = ready && !over && gatePhase !== 'paused' && !pendingConfirm && hud.current !== hud.next
  const activeComboMult = Math.max(1, Math.min(MAX_COMBO_MULT, hud.combo || 1))
  const dropCritical = !over && (hud.missesLeft <= 1 || hud.danger)
  const dropWarning = !over && !dropCritical && hud.missesLeft === 2

  const endTitle = phase === 'won' ? 'Cleared!' : 'Game Over'

  const ceilingHeading =
    phase === 'won'
      ? 'Greenhouse Cleared'
      : phase === 'over'
        ? 'Round Over'
        : gatePhase === 'paused'
          ? 'Ceiling Drop · Paused'
          : hud.danger
            ? 'Danger · Near Line!'
            : hud.missesLeft <= 1
              ? 'Ceiling Drop · Next Miss!'
              : 'Ceiling Drop'

  const ceilingDescription =
    phase === 'won'
      ? 'All dewdrops cleared! Start a fresh round to chase a higher score.'
      : phase === 'over'
        ? 'Bubbles crossed the danger line. Try again or view the board.'
        : gatePhase === 'paused'
          ? 'Game paused. Resume to keep aiming.'
          : hud.missesLeft <= 1
            ? 'Next non-matching shot lowers the greenhouse ceiling by 1 row.'
            : `${hud.missesLeft} non-matching shots before a new top row descends.`

  return (
    <div
      data-bubble-root
      data-phase={uiPhase}
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      className="mx-auto w-full select-none"
    >
      <style>{BUBBLE_STYLE}</style>

      {/* 1-Row 44px Fixed HUD (Score · Best · Mute SVG · Pause SVG · New) — 0px jump at 5-digit scores */}
      <div
        data-testid="game-shell-header"
        className="mb-2 flex h-11 flex-nowrap items-center justify-between gap-1.5 sm:gap-2"
        onMouseDown={preventPointerFocus}
        onClick={blurAfterPointerClick}
      >
        <div
          data-testid="game-shell-stats"
          className="flex min-w-0 flex-nowrap items-center gap-1.5 sm:gap-2"
        >
          <div className="bs-hud-pill bs-pill-score flex shrink-0 flex-col items-center justify-center rounded-lg px-1 leading-none">
            <span className="bs-hud-label font-extrabold uppercase">Score</span>
            {' '}
            <span data-testid="score" className="bs-hud-val font-extrabold">
              {hud.score}
            </span>
          </div>
          <div className="bs-hud-pill bs-pill-best flex shrink-0 flex-col items-center justify-center rounded-lg px-1 leading-none">
            <span className="bs-hud-label font-extrabold uppercase">Best</span>
            {' '}
            <span data-testid="best" className="bs-hud-val font-extrabold">
              {best}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="bubble-mute-btn"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute' : 'Mute'}
            className="btn-press bs-hud-btn bs-focus inline-flex items-center justify-center rounded-lg transition-colors"
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>

          <button
            type="button"
            data-testid="gate-pause"
            onClick={togglePause}
            disabled={!ready || gatePhase === 'ready' || over || pendingConfirm}
            aria-label={gatePhase === 'paused' ? 'Resume game' : 'Pause game'}
            aria-pressed={gatePhase === 'paused'}
            title={gatePhase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
            className="btn-press bs-hud-btn bs-focus inline-flex items-center justify-center rounded-lg transition-colors"
          >
            {gatePhase === 'paused' ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            data-testid="bubble-new-btn"
            onClick={(e) => {
              e.currentTarget.blur()
              requestNewGame(e.currentTarget)
            }}
            disabled={!ready}
            aria-label="New Game"
            className="btn-press bs-hud-btn bs-btn-new bs-focus inline-flex items-center justify-center whitespace-nowrap rounded-lg font-extrabold transition-colors"
          >
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New Game</span>
          </button>
        </div>
      </div>

      {/* Mobile-Only Real-Time Telemetry Strip (CEILING DROP 5/6 + COMBO ×N · fixed 28px · lg:hidden) */}
      <div
        data-testid="bubble-mobile-telemetry"
        className="mb-1.5 flex h-7 flex-nowrap items-center justify-between gap-1.5 lg:hidden"
      >
        <div
          className="flex h-7 min-w-0 flex-1 items-center justify-between gap-1.5 rounded-lg border px-2"
          style={{
            backgroundColor: dropCritical
              ? BUBBLE_COLORS.dangerPillBg
              : dropWarning
                ? BUBBLE_COLORS.warnPillBg
                : BUBBLE_COLORS.statBoxBg,
            borderColor: dropCritical
              ? BUBBLE_COLORS.dangerPillBorder
              : dropWarning
                ? BUBBLE_COLORS.warnPillBorder
                : BUBBLE_COLORS.panelBorder,
            color: dropCritical
              ? BUBBLE_COLORS.dangerPillInk
              : dropWarning
                ? BUBBLE_COLORS.warnPillInk
                : BUBBLE_COLORS.inkDeep,
          }}
        >
          <span className="truncate text-[10px] font-extrabold uppercase tracking-wide">
            {phase === 'won'
              ? 'Cleared'
              : phase === 'over'
                ? 'Round Over'
                : dropCritical
                  ? 'Drop Soon!'
                  : 'Ceiling Drop'}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {!over && (
              <MissOrbs missesLeft={hud.missesLeft} critical={dropCritical} warning={dropWarning} size={7} />
            )}
            <span data-testid="bubble-mobile-misses" className="text-[11px] font-extrabold tabular-nums">
              {over ? `${hud.bubblesLeft} left` : `${hud.missesLeft}/${MISSES_PER_DROP}`}
            </span>
          </div>
        </div>

        <div
          data-testid="bubble-mobile-combo"
          className="flex h-7 shrink-0 items-center justify-center rounded-lg border px-2 text-[10px] font-extrabold uppercase tracking-wide tabular-nums"
          style={{
            backgroundColor: activeComboMult >= 2 ? BUBBLE_COLORS.btnActiveBg : BUBBLE_COLORS.statBoxBg,
            borderColor: activeComboMult >= 2 ? BUBBLE_COLORS.btnActiveBorder : BUBBLE_COLORS.panelBorder,
            color: activeComboMult >= 2 ? BUBBLE_COLORS.btnActiveInk : BUBBLE_COLORS.inkDeep,
          }}
        >
          COMBO ×{activeComboMult}
        </div>
      </div>

      {/* Main Responsive Stage: 1-Col Mobile + Balanced 2-Col Greenhouse Desk on Desktop (>= 1024px) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div className="flex flex-col">
          {/* Warm Cedar Greenhouse Frame */}
          <div className="bs-board-frame anim-board-in w-full rounded-2xl p-1.5 sm:p-2">
            <div
              ref={wrapRef}
              className="bs-board-stage relative aspect-[480/524] w-full overflow-hidden rounded-xl"
              style={{ backgroundColor: BUBBLE_COLORS.canvasBgTop }}
            >
              <canvas
                ref={canvasRef}
                data-testid="bubble-board"
                tabIndex={modalOpen ? -1 : 0}
                className="bs-canvas-focus block h-full w-full cursor-crosshair"
                style={{ touchAction: 'none' }}
                aria-label="Garden Dewdrop Bubble Shooter board — drag or use arrow keys to aim, release or press Space to shoot"
              />
              {/* Subtle CSS-only DANGER edge vignette pulse (0-spin rAF · reduced-motion static) */}
              {hud.danger && !over && gatePhase === 'playing' && (
                <div
                  data-testid="bubble-danger-vignette"
                  aria-hidden="true"
                  className="bs-danger-vignette pointer-events-none absolute inset-0 z-[5] rounded-xl"
                />
              )}

              {/* Inset dual focus ring inside overflow-hidden stage (0px clipping) */}
              <div
                data-testid="bubble-canvas-focus-ring"
                aria-hidden="true"
                className="bs-canvas-focus-ring pointer-events-none absolute inset-0 z-[15] rounded-xl"
              />

              {/* Full-board pointer-capture drag-aim-release PlayZone */}
              <PlayZone
                top={0}
                bottom={0}
                left={0}
                right={0}
                axis="none"
                className={modalOpen ? 'pointer-events-none' : 'cursor-crosshair'}
                onPointerDown={onZonePointerDown}
                onPointerMove={onZonePointerMove}
                onPointerUp={onZonePointerUp}
                onPointerCancel={onZonePointerCancel}
              />

              {/* Mobile In-Stage Swap / Next Bubble Button (bottom-right of turret bay, hidden on lg where sidebar owns Swap) */}
              {!modalOpen && !over && (
                <button
                  type="button"
                  data-testid="bubble-swap-btn"
                  disabled={!canSwap}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    blurOnPointer(e)
                    doSwap()
                  }}
                  aria-label={`Swap bubble — next is ${nextSpec.name} (${nextSpec.symbol})`}
                  title="Swap current and next bubble (S)"
                  className="btn-press bs-swap-tray bs-focus absolute bottom-2 right-5 z-10 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 transition-colors lg:hidden"
                >
                  <div className="flex flex-col items-start leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: BUBBLE_COLORS.baySubInk }}>
                      Next
                    </span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-extrabold">
                      <SwapIcon />
                      <span>Swap</span>
                    </span>
                  </div>
                  <DewdropBadge colorIndex={hud.next} size={26} />
                </button>
              )}

              {/* Paused Dialog (0-spin rAF · Resume auto-focused) */}
              {gatePhase === 'paused' && !over && !pendingConfirm && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Game paused"
                  data-testid="gate-paused"
                  className="absolute inset-0 z-20 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: BUBBLE_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[264px] flex-col items-center gap-2 rounded-2xl border-[3px] px-5 py-4 text-center"
                    style={{
                      backgroundColor: BUBBLE_COLORS.modalBg,
                      borderColor: BUBBLE_COLORS.modalBorder,
                      boxShadow: `0 4px 0 ${BUBBLE_COLORS.modalShadow}`,
                      color: BUBBLE_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-xl font-extrabold tracking-tight">Paused</p>
                    <p className="text-xs font-bold tabular-nums sm:text-sm" style={{ color: BUBBLE_COLORS.inkSoft }}>
                      Score {hud.score} · {hud.bubblesLeft} bubbles left
                    </p>
                    <div className="mt-1 flex w-full items-center justify-center gap-2">
                      <button
                        ref={resumeBtnRef}
                        type="button"
                        data-testid="gate-resume"
                        onClick={resumeGame}
                        className="btn-press bs-primary-btn bs-focus min-h-11 flex-1 rounded-xl px-4 text-sm font-extrabold transition-colors"
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        data-testid="bubble-pause-new-btn"
                        onClick={(e) => requestNewGame(e.currentTarget)}
                        className="btn-press bs-secondary-btn bs-focus min-h-11 rounded-xl px-3.5 text-sm font-bold transition-colors"
                      >
                        New
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* UX #8 Mid-Run New Game Confirmation Dialog */}
              {pendingConfirm && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Confirm new board"
                  data-testid="bubble-confirm-dialog"
                  className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: BUBBLE_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[280px] flex-col items-center gap-2.5 rounded-2xl border-[3px] px-4 py-4 text-center"
                    style={{
                      backgroundColor: BUBBLE_COLORS.modalBg,
                      borderColor: BUBBLE_COLORS.modalBorder,
                      boxShadow: `0 4px 0 ${BUBBLE_COLORS.modalShadow}`,
                      color: BUBBLE_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-base font-extrabold tracking-tight">Start a new board?</p>
                    <p className="text-xs font-semibold leading-snug" style={{ color: BUBBLE_COLORS.inkSoft }}>
                      Current score ({hud.score}) and combo progress will reset.
                    </p>
                    <div className="mt-1 flex w-full items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="bubble-confirm-cancel"
                        onClick={cancelConfirm}
                        className="btn-press bs-secondary-btn bs-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Keep playing
                      </button>
                      <button
                        type="button"
                        data-testid="bubble-confirm-accept"
                        onClick={acceptConfirm}
                        className="btn-press bs-primary-btn bs-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* End-of-Run Overlay (400ms shield · Win/Lose · Separate New Best badge · 0px scroll at 360px) */}
              <GameOverlay
                show={over && !viewingBoard}
                variant={phase === 'won' ? 'win' : 'lose'}
                title={endTitle}
                testId="game-over"
                tone="cozy"
                compact
                keepSeat
                quietNext
              >
                {isBest && (
                  <span
                    data-testid="bubble-new-best-badge"
                    className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider leading-none"
                    style={{
                      backgroundColor: BUBBLE_COLORS.newBestBg,
                      borderColor: BUBBLE_COLORS.newBestBorder,
                      color: BUBBLE_COLORS.newBestInk,
                    }}
                  >
                    New Best!
                  </span>
                )}

                <div className="grid w-full grid-cols-4 gap-1" data-testid="bubble-end-stats">
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: BUBBLE_COLORS.statBoxBg,
                      borderColor: BUBBLE_COLORS.statBoxBorder,
                      color: BUBBLE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[9px] font-bold uppercase leading-none sm:text-[10px]" style={{ color: BUBBLE_COLORS.inkSoft }}>
                      Score
                    </span>
                    <span data-testid="bubble-end-score" className="mt-0.5 text-[13px] font-extrabold tabular-nums leading-none sm:text-sm">
                      {hud.score}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: BUBBLE_COLORS.statBoxBg,
                      borderColor: BUBBLE_COLORS.statBoxBorder,
                      color: BUBBLE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[9px] font-bold uppercase leading-none sm:text-[10px]" style={{ color: BUBBLE_COLORS.inkSoft }}>
                      Popped
                    </span>
                    <span data-testid="bubble-end-popped" className="mt-0.5 text-[13px] font-extrabold tabular-nums leading-none sm:text-sm">
                      {hud.poppedTotal}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: BUBBLE_COLORS.statBoxBg,
                      borderColor: BUBBLE_COLORS.statBoxBorder,
                      color: BUBBLE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[9px] font-bold uppercase leading-none sm:text-[10px]" style={{ color: BUBBLE_COLORS.inkSoft }}>
                      Dropped
                    </span>
                    <span data-testid="bubble-end-dropped" className="mt-0.5 text-[13px] font-extrabold tabular-nums leading-none sm:text-sm">
                      {hud.droppedTotal}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: BUBBLE_COLORS.statBoxBg,
                      borderColor: BUBBLE_COLORS.statBoxBorder,
                      color: BUBBLE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[9px] font-bold uppercase leading-none sm:text-[10px]" style={{ color: BUBBLE_COLORS.inkSoft }}>
                      Combo
                    </span>
                    <span data-testid="bubble-end-combo" className="mt-0.5 text-[13px] font-extrabold tabular-nums leading-none sm:text-sm">
                      ×{Math.max(1, Math.min(MAX_COMBO_MULT, hud.bestCombo || 1))}
                    </span>
                  </div>
                </div>

                <div className="flex w-full items-center justify-center gap-1.5">
                  <button
                    type="button"
                    data-testid="bubble-play-again-btn"
                    onClick={onOverlayRestart}
                    className="btn-press bs-primary-btn bs-focus inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3 text-xs font-extrabold transition-colors sm:text-sm"
                  >
                    {phase === 'won' ? 'Play again' : 'Try again'}
                  </button>
                  <button
                    type="button"
                    data-testid="bubble-view-board-btn"
                    onClick={onOverlayViewBoard}
                    className="btn-press bs-secondary-btn bs-focus inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors"
                  >
                    <EyeIcon />
                    <span>View board</span>
                  </button>
                </div>
              </GameOverlay>

              {/* View Board Floating Bar */}
              {over && viewingBoard && (
                <div
                  data-testid="bubble-review-bar"
                  className="absolute inset-x-0 bottom-3 z-20 flex items-center justify-center gap-2 px-3"
                >
                  <button
                    type="button"
                    data-testid="bubble-show-result-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      setViewingBoard(false)
                    }}
                    className="btn-press bs-secondary-btn bs-focus inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold transition-colors"
                  >
                    Show result
                  </button>
                  <button
                    type="button"
                    data-testid="bubble-review-restart-btn"
                    onClick={(e) => {
                      blurOnPointer(e)
                      startFreshGame()
                    }}
                    className="btn-press bs-primary-btn bs-focus inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-extrabold transition-colors"
                  >
                    {phase === 'won' ? 'Play again' : 'Try again'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Platform-split 1-line hint (0 desktop keys on mobile · 0 touch copy on desktop) */}
          <p
            data-testid="bubble-hint"
            className="mt-2 text-center text-xs font-semibold leading-4 sm:text-sm sm:leading-5"
            style={{ color: BUBBLE_COLORS.inkSoft }}
          >
            <span className="sm:hidden">{hint.mobile}</span>
            <span className="hidden sm:inline">{hint.desktop}</span>
          </p>
        </div>

        {/* Desktop Greenhouse Side Panel (>= 1024px) — eliminates 1440 empty whitespace */}
        <aside
          aria-label="Greenhouse shooter panel"
          data-testid="bubble-side-panel"
          className="hidden flex-col gap-2.5 rounded-2xl border-2 p-3 lg:flex"
          style={{
            backgroundColor: BUBBLE_COLORS.panelBg,
            borderColor: BUBBLE_COLORS.panelBorder,
            color: BUBBLE_COLORS.inkDeep,
          }}
        >
          {/* Active & Next Dewdrop Launcher + Swap Action */}
          <div
            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
            style={{
              backgroundColor: BUBBLE_COLORS.statBoxBg,
              borderColor: BUBBLE_COLORS.panelRule,
            }}
          >
            <div className="flex items-center gap-2.5">
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase" style={{ color: BUBBLE_COLORS.inkSoft }}>
                  Now
                </span>
                <DewdropBadge colorIndex={hud.current} size={28} />
                <span className="text-[10px] font-bold">{currentSpec.shortName}</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase" style={{ color: BUBBLE_COLORS.inkSoft }}>
                  Next
                </span>
                <DewdropBadge colorIndex={hud.next} size={24} />
                <span className="text-[10px] font-bold">{nextSpec.shortName}</span>
              </div>
            </div>
            <button
              type="button"
              data-testid="bubble-panel-swap-btn"
              disabled={!canSwap}
              onClick={(e) => {
                blurOnPointer(e)
                doSwap()
              }}
              className="btn-press bs-secondary-btn bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-colors"
            >
              <SwapIcon />
              <span>Swap (S)</span>
            </button>
          </div>

          {/* Ceiling Drop Miss Counter + Danger / End-of-Run Status (Single Desktop Source of Truth) */}
          <div
            data-testid="bubble-panel-ceiling"
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: dropCritical
                ? BUBBLE_COLORS.dangerPillBg
                : dropWarning
                  ? BUBBLE_COLORS.warnPillBg
                  : BUBBLE_COLORS.statBoxBg,
              borderColor: dropCritical
                ? BUBBLE_COLORS.dangerPillBorder
                : dropWarning
                  ? BUBBLE_COLORS.warnPillBorder
                  : BUBBLE_COLORS.panelRule,
              color: dropCritical
                ? BUBBLE_COLORS.dangerPillInk
                : dropWarning
                  ? BUBBLE_COLORS.warnPillInk
                  : BUBBLE_COLORS.inkDeep,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider">
                {ceilingHeading}
              </span>
              <span data-testid="bubble-panel-misses" className="text-xs font-extrabold tabular-nums">
                {over ? `${hud.bubblesLeft} left` : `${hud.missesLeft}/${MISSES_PER_DROP}`}
              </span>
            </div>
            {!over && (
              <div className="mt-1.5 flex items-center">
                <MissOrbs missesLeft={hud.missesLeft} critical={dropCritical} warning={dropWarning} size={9} />
              </div>
            )}
            <p
              data-testid="bubble-panel-ceiling-copy"
              className="mt-1 text-[11px] font-semibold leading-snug"
              style={{
                color: dropCritical
                  ? BUBBLE_COLORS.dangerPillInk
                  : dropWarning
                    ? BUBBLE_COLORS.warnPillInk
                    : BUBBLE_COLORS.inkSoft,
              }}
            >
              {ceilingDescription}
            </p>
          </div>

          {/* Live Run Telemetry */}
          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl border p-2 text-center"
            style={{
              backgroundColor: BUBBLE_COLORS.statBoxBg,
              borderColor: BUBBLE_COLORS.panelRule,
            }}
          >
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: BUBBLE_COLORS.inkSoft }}>
                Combo
              </div>
              <div data-testid="bubble-panel-combo" className="text-sm font-extrabold tabular-nums">
                ×{activeComboMult}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: BUBBLE_COLORS.inkSoft }}>
                Popped
              </div>
              <div data-testid="bubble-panel-popped" className="text-sm font-extrabold tabular-nums">
                {hud.poppedTotal}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: BUBBLE_COLORS.inkSoft }}>
                Dropped
              </div>
              <div data-testid="bubble-panel-dropped" className="text-sm font-extrabold tabular-nums">
                {hud.droppedTotal}
              </div>
            </div>
          </div>

          {/* 5-Color Dewdrop Legend (Natural game language — zero developer jargon) */}
          <div
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: BUBBLE_COLORS.statBoxBg,
              borderColor: BUBBLE_COLORS.panelRule,
            }}
          >
            <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: BUBBLE_COLORS.inkSoft }}>
              Dewdrop Legend
            </div>
            <div className="grid grid-cols-5 gap-1 text-center">
              {DEWDROP_PALETTE.map((spec) => (
                <div key={spec.id} className="flex flex-col items-center gap-0.5">
                  <DewdropBadge colorIndex={spec.id} size={22} />
                  <span className="text-[10px] font-bold leading-none">{spec.shortName}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Concise Controls & Scoring Guide */}
          <div
            className="rounded-xl border px-3 py-2 text-[11px] leading-snug"
            style={{
              backgroundColor: BUBBLE_COLORS.statBoxBg,
              borderColor: BUBBLE_COLORS.panelRule,
              color: BUBBLE_COLORS.inkSoft,
            }}
          >
            <p className="font-bold" style={{ color: BUBBLE_COLORS.inkDeep }}>
              Aim: Mouse or ← / → · Fire: Click or Space · Swap: S · Pause: P
            </p>
            <p className="mt-1 font-medium">
              Chain matches boost ×2–×4 · Detaching floating clusters scores 2× Drop bonus.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
