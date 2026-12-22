'use client'

import { PlayZone } from '@/components/game-shell/PlayZone'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  ENEMY_TIER_SPECS,
  GARDEN_FIELD_H,
  GARDEN_FIELD_W,
  MAX_CANVAS_POPUPS,
  OVERLAY_SHIELD_MS,
  PLAYER_CY,
  PLAYER_SPEED,
  POINTER_COMPAT_CLICK_MS,
  SPACE_COLORS,
  SPREAD_DURATION_FRAMES,
  START_LIVES,
  UFO_POINTS,
  comboMultiplierFor,
  createGardenSpaceGame,
  drawGardenSpaceBoard,
  enemyTierForRow,
  overReasonCopy,
  seedStarField,
  snapPlayerToward,
  statusHintCopy,
  stepGardenSpace,
  type EnemySilhouette,
  type GardenSpaceState,
  type OverReason,
  type RenderFx,
  type SpaceUiPhase,
} from '@/lib/games/spaceshooter/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordFinish } from '@/lib/gameStats'
import { GameOverlay } from '@/components/game-shell'

interface HudSnapshot {
  score: number
  lives: number
  wave: number
  comboMult: number
  maxComboMult: number
  killsTotal: number
  spreadPct: number
  shieldActive: boolean
  overReason: OverReason
}

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  lives: START_LIVES,
  wave: 1,
  comboMult: 1,
  maxComboMult: 1,
  killsTotal: 0,
  spreadPct: 0,
  shieldActive: false,
  overReason: null,
}

const SPACE_STYLE = `
main[data-world="garden"]:has([data-space-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (min-width: 640px) {
  main[data-world="garden"]:has([data-space-root]) [data-testid="objective"] {
    min-height: 60px;
  }
  main[data-world="garden"]:has([data-space-root]) [data-testid="objective"] > span.text-fg {
    flex: 1 1 0%;
  }
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-space-root]) {
    padding-top: 0.25rem;
  }
  main[data-world="garden"]:has([data-space-root]) > h1.garden-page-title {
    margin-bottom: 0.25rem;
    font-size: 1.375rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-space-root]) [data-testid="objective"] {
    margin-bottom: 0.25rem;
    padding-block: 0.25rem;
    padding-inline: 0.5rem;
    font-size: 0.75rem;
    line-height: 1.25;
  }
  main[data-world="garden"] [data-garden-board]:has([data-space-root]) {
    padding: 0.375rem 0.5rem 0.5rem;
  }
}
[data-space-root] .sp-hud-pill {
  height: 44px;
  border: 1.5px solid ${SPACE_COLORS.pillBorder};
  background-color: ${SPACE_COLORS.pillBg};
  color: ${SPACE_COLORS.inkDeep};
}
[data-space-root] .sp-hud-label {
  font-size: 10px;
  line-height: 1.05;
  letter-spacing: 0.03em;
  color: ${SPACE_COLORS.inkSoft};
}
[data-space-root] .sp-hud-val {
  font-size: 12px;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
[data-space-root] .sp-pill-score { width: 62px; }
[data-space-root] .sp-pill-best  { width: 78px; }
[data-space-root] .sp-pill-wave  { width: 44px; }
[data-space-root] .sp-pill-lives { width: 56px; }
[data-space-root] .sp-btn-new    { width: 46px; font-size: 12px; }
@media (min-width: 380px) {
  [data-space-root] .sp-pill-score { width: 68px; }
  [data-space-root] .sp-pill-wave  { width: 48px; }
  [data-space-root] .sp-pill-lives { width: 62px; }
  [data-space-root] .sp-btn-new    { width: 50px; }
}
@media (min-width: 640px) {
  [data-space-root] .sp-hud-label  { font-size: 11px; letter-spacing: 0.04em; }
  [data-space-root] .sp-hud-val    { font-size: 14px; }
  [data-space-root] .sp-pill-score { width: 88px; }
  [data-space-root] .sp-pill-best  { width: 88px; }
  [data-space-root] .sp-pill-wave  { width: 60px; }
  [data-space-root] .sp-pill-lives { width: 78px; }
  [data-space-root] .sp-btn-new    { width: 82px; font-size: 14px; }
}
[data-space-root][data-low-lives="true"] .sp-pill-lives {
  background-color: ${SPACE_COLORS.livesLowBg};
  border-color: ${SPACE_COLORS.livesLowBorder};
  color: ${SPACE_COLORS.livesLowInk};
}
[data-space-root][data-low-lives="true"] .sp-pill-lives .sp-hud-label {
  color: ${SPACE_COLORS.livesLowInk};
}
[data-space-root] .sp-hud-btn {
  height: 44px;
  min-width: 44px;
  border: 1.5px solid ${SPACE_COLORS.btnBorder};
  background-color: ${SPACE_COLORS.btnBg};
  color: ${SPACE_COLORS.btnInk};
}
[data-space-root] .sp-hud-btn[aria-pressed="true"] {
  background-color: ${SPACE_COLORS.btnActiveBg};
  border-color: ${SPACE_COLORS.btnActiveBorder};
  color: ${SPACE_COLORS.btnActiveInk};
}
[data-space-root] .sp-hud-btn:disabled {
  opacity: 1;
  background-color: ${SPACE_COLORS.btnDisabledBg};
  border-color: ${SPACE_COLORS.btnDisabledBorder};
  border-style: solid;
  color: ${SPACE_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-space-root][data-phase="playing"] .sp-board-frame,
[data-space-root][data-phase="playing"] .sp-board-stage {
  touch-action: none;
  overscroll-behavior: contain;
}
[data-space-root] button:focus,
[data-space-root] a:focus,
[data-space-root] canvas:focus,
[data-space-root] [tabindex]:focus {
  outline: none !important;
}
[data-space-root] .sp-focus:focus-visible,
[data-space-root] button:focus-visible,
[data-space-root] a:focus-visible {
  outline: 3px solid ${SPACE_COLORS.focusRing} !important;
  outline-offset: 2px;
}
[data-space-root] .sp-board-stage:has(canvas:focus-visible) .sp-canvas-focus-ring {
  box-shadow: inset 0 0 0 3px ${SPACE_COLORS.focusRingLight}, inset 0 0 0 6px ${SPACE_COLORS.focusRingDark};
}
[data-space-root] .sp-primary-btn {
  background-color: ${SPACE_COLORS.primaryBtnBg};
  color: ${SPACE_COLORS.primaryBtnInk};
  border: 2px solid ${SPACE_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${SPACE_COLORS.primaryBtnShadow};
}
[data-space-root] .sp-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-space-root] .sp-secondary-btn {
  border: 2px solid ${SPACE_COLORS.btnBorder};
  background-color: ${SPACE_COLORS.btnBg};
  color: ${SPACE_COLORS.btnInk};
}
[data-space-root] .sp-board-frame {
  background-color: ${SPACE_COLORS.boardFrameBg};
  border: 2px solid ${SPACE_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${SPACE_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-space-root] .sp-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${SPACE_COLORS.boardShadow};
  }
}
@keyframes sp-danger-pulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 0.9; }
}
[data-space-root] .sp-danger-vignette {
  box-shadow: inset 0 0 24px 4px ${SPACE_COLORS.dangerVignetteEdge};
  animation: sp-danger-pulse 1.5s ease-in-out infinite;
}
[data-space-root] [role="alertdialog"] {
  z-index: 25;
  background-color: ${SPACE_COLORS.overlayBackdrop};
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  padding: 0.25rem;
  overflow: hidden;
}
[data-space-root][data-phase="over"] [role="alertdialog"] > canvas {
  display: none !important;
}
[data-space-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-space-root] [data-overlay-panel] {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
  border-width: 3px !important;
}
[data-space-root] [data-overlay-panel] > p:first-child {
  font-size: 1.25rem;
  line-height: 1.12;
}
[data-space-root] [data-overlay-panel] > div {
  gap: 0.25rem;
  width: 100%;
}
[data-space-root] [data-testid="overlay-goal-hint"],
[data-space-root] [data-testid="overlay-run"] {
  color: ${SPACE_COLORS.overlayGoalInk};
  font-size: 0.6875rem;
  line-height: 1.2;
}
[data-space-root] [data-testid="overlay-submit-form"] {
  max-width: 100%;
  gap: 0.2rem;
}
[data-space-root] [data-testid="overlay-submit-form"] > span {
  font-size: 0.6875rem;
  line-height: 1.2;
}
[data-space-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1;
  background-color: ${SPACE_COLORS.btnDisabledBg};
  border-color: ${SPACE_COLORS.btnDisabledBorder};
  color: ${SPACE_COLORS.btnDisabledInk};
}
[data-space-root][data-lb-submit-open="false"] [data-testid="overlay-submit-form"],
[data-space-root][data-lb-submit-open="false"] [data-overlay-panel] > div:has(> [data-testid="overlay-submit"]) {
  display: none;
}
@media (max-width: 639px) {
  [data-space-root][data-lb-expanded="true"] [data-overlay-panel] {
    padding: 0.25rem 0.5rem;
    gap: 0.125rem;
  }
  [data-space-root][data-lb-expanded="true"] [data-overlay-panel] > div {
    gap: 0.125rem;
  }
  [data-space-root][data-lb-expanded="true"] [data-testid="space-over-detail"],
  [data-space-root][data-lb-expanded="true"] [data-testid="overlay-goal-hint"],
  [data-space-root][data-lb-expanded="true"] [data-testid="overlay-run"] {
    display: none;
  }
}
[data-space-root] [data-testid="overlay-leaderboard"],
[data-space-root] [data-testid="overlay-support"] {
  min-height: 44px;
  padding-inline: 8px;
}
[data-space-root] [data-overlay-panel] a:hover,
[data-space-root] [data-testid="overlay-submit-rename"]:hover {
  color: ${SPACE_COLORS.inkDeep};
}
[data-space-root] [data-testid="overlay-submit-done"] {
  color: ${SPACE_COLORS.primaryBtnBg};
}
[data-space-root] [data-testid="overlay-rank"] {
  color: ${SPACE_COLORS.overlayGoalInk};
}
@media (min-width: 640px) {
  [data-space-root] [role="alertdialog"] {
    padding: 0.5rem;
  }
  [data-space-root] [data-overlay-panel] {
    max-width: 360px;
    gap: 0.375rem;
    padding: 0.75rem 1rem;
  }
  [data-space-root] [data-overlay-panel] > p:first-child {
    font-size: 1.375rem;
    line-height: 1.15;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-space-root] [role="alertdialog"] > canvas {
    display: none !important;
  }
  [data-space-root] .anim-board-in,
  [data-space-root] .anim-overlay-in,
  [data-space-root] .anim-backdrop-in,
  [data-space-root] .sp-danger-vignette {
    animation: none !important;
    transition: none !important;
  }
  [data-space-root] a {
    transition: none !important;
  }
  [data-space-root] .btn-press:active,
  [data-space-root] .sp-primary-btn:active:not(:disabled) {
    transform: none !important;
  }
  [data-space-root] .sp-danger-vignette {
    opacity: 0.68 !important;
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
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor" />
    </svg>
  )
}

function PlayIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M7 4.8L19.2 12L7 19.2V4.8Z" fill="currentColor" />
    </svg>
  )
}

function LifeHeartIcon({ active }: { active: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M8 14L2.4 8.6C1.2 7.4 1.2 5.4 2.4 4.2C3.6 3 5.5 3 6.7 4.2L8 5.5L9.3 4.2C10.5 3 12.4 3 13.6 4.2C14.8 5.4 14.8 7.4 13.6 8.6L8 14Z"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        opacity={active ? 1 : 0.75}
      />
    </svg>
  )
}

function EnemyTierIcon({ silhouette, fill }: { silhouette: EnemySilhouette; fill: string }) {
  return (
    <svg width="24" height="18" viewBox="-18 -14 36 28" aria-hidden="true" className="shrink-0 rounded bg-[#121a3a] p-0.5">
      {silhouette === 'crown' && (
        <polygon points="-15,-1 -11,-10 -5,-5 0,-12 5,-5 11,-10 15,-1 16,7 8,9 0,5 -8,9 -16,7" fill={fill} />
      )}
      {silhouette === 'interceptor' && (
        <polygon points="0,-10 6,-4 16,-7 13,6 6,2 0,10 -6,2 -13,6 -16,-7 -6,-4" fill={fill} />
      )}
      {silhouette === 'diamond' && (
        <polygon points="0,-11 11,-4 15,2 8,10 -8,10 -15,2 -11,-4" fill={fill} />
      )}
      {silhouette === 'scout' && (
        <>
          <path d="M-11 -1 A11 11 0 0 1 11 -1 L14 4 Q0 8 -14 4 Z" fill={fill} />
          <rect x="-9" y="5" width="4" height="5" fill={fill} />
          <rect x="5" y="5" width="4" height="5" fill={fill} />
        </>
      )}
    </svg>
  )
}

function UfoTierIcon() {
  return (
    <svg width="24" height="18" viewBox="-24 -14 48 28" aria-hidden="true" className="shrink-0 rounded bg-[#121a3a] p-0.5">
      <path d="M-10 -2 A10 10 0 0 1 10 -2 Z" fill={SPACE_COLORS.ufoDome} />
      <ellipse cx="0" cy="2" rx="20" ry="7" fill={SPACE_COLORS.ufoGold} />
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

function pushCanvasPopup(fx: RenderFx, popup: { x: number; y: number; text: string; life: number; accent: boolean }) {
  while (fx.popups.length >= MAX_CANVAS_POPUPS) {
    const dropIdx = fx.popups.findIndex((p) => !p.accent)
    fx.popups.splice(dropIdx >= 0 ? dropIdx : 0, 1)
  }
  fx.popups.push({ ...popup, maxLife: popup.life })
}

function createInitialFx(): RenderFx {
  return {
    stars: seedStarField(),
    particles: [],
    rings: [],
    popups: [],
    shakeX: 0,
    shakeY: 0,
    tick: 0,
  }
}

export function GameSpaceShooter({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD)
  const [phase, setPhase] = useState<SpaceUiPhase>('ready')
  const [isBest, setIsBest] = useState(false)
  const [ready, setReady] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState(false)
  const [showNonBestSubmit, setShowNonBestSubmit] = useState(false)
  const [hasOverlaySubmit, setHasOverlaySubmit] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const gameRef = useRef<GardenSpaceState | null>(null)
  const fxRef = useRef<RenderFx>(createInitialFx())
  const shakeRef = useRef(0)
  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const keysRef = useRef<Set<string>>(new Set())
  const pointerRef = useRef<{ active: boolean; x: number; pointerId: number | null }>({
    active: false,
    x: GARDEN_FIELD_W / 2,
    pointerId: null,
  })
  const autoFireRef = useRef(false)
  const cssSizeRef = useRef({ w: GARDEN_FIELD_W, h: GARDEN_FIELD_H })
  const bestRef = useRef(0)
  const beatDuringRunRef = useRef(false)
  const gatePhaseRef = useRef<SpaceUiPhase>('ready')
  const pendingConfirmRef = useRef(false)
  const preConfirmPhaseRef = useRef<SpaceUiPhase>('playing')
  const endedAtRef = useRef(-Infinity)
  const lastBoardPointerAtRef = useRef(-Infinity)
  const overlayGuardTimerRef = useRef<number | null>(null)
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null)
  const pauseNewBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmAcceptBtnRef = useRef<HTMLButtonElement | null>(null)
  const inputModalityRef = useRef<'pointer' | 'keyboard'>('pointer')
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const prevDialogStateRef = useRef<{ phase: SpaceUiPhase; confirm: boolean }>({ phase: 'ready', confirm: false })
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

  // ---- HUD Sync (only re-renders when display values change) ----
  const syncHud = useCallback(
    (s: GardenSpaceState) => {
      const comboMult = comboMultiplierFor(s.comboCount)
      const spreadPct = Math.round((s.spreadFrames / SPREAD_DURATION_FRAMES) * 100)
      setHud((prev) =>
        prev.score === s.score &&
        prev.lives === s.lives &&
        prev.wave === s.wave &&
        prev.comboMult === comboMult &&
        prev.maxComboMult === s.maxComboMult &&
        prev.killsTotal === s.killsTotal &&
        prev.spreadPct === spreadPct &&
        prev.shieldActive === s.shieldActive &&
        prev.overReason === s.overReason
          ? prev
          : {
              score: s.score,
              lives: s.lives,
              wave: s.wave,
              comboMult,
              maxComboMult: s.maxComboMult,
              killsTotal: s.killsTotal,
              spreadPct,
              shieldActive: s.shieldActive,
              overReason: s.overReason,
            },
      )
      if (s.score > 0 && s.score > bestRef.current) {
        bestRef.current = s.score
        beatDuringRunRef.current = true
        try {
        localStorage.setItem(storageKey, String(s.score))
        } catch {
          // Storage disabled or full — preserve in-session best without aborting rAF
        }
        setBest(s.score)
      }
      if (s.over) {
        setIsBest(beatDuringRunRef.current)
        setPhase((p) => (p === 'over' ? p : 'over'))
      }
    },
    [storageKey],
  )

  const spawnExplosion = useCallback(
    (x: number, y: number, color: string, count = 12, ringRadius = 24) => {
      if (reducedRef.current) return
      const fx = fxRef.current
      const sparkCount = Math.ceil(count * 0.55)
      for (let i = 0; i < count; i++) {
        const isSpark = i < sparkCount
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4
        const sp = isSpark ? 2.1 + Math.random() * 2.8 : 1.1 + Math.random() * 2.1
        fx.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: isSpark ? 2.1 + Math.random() * 1.1 : 2.4 + Math.random() * 1.4,
          color,
          life: 1,
          kind: isSpark ? 'spark' : 'ember',
        })
      }
      if (fx.particles.length > 96) {
        fx.particles.splice(0, fx.particles.length - 96)
      }
      fx.rings.push({ x, y, r: 4, maxR: ringRadius, color, life: 1 })
    },
    [reducedRef],
  )

  // ---- Canvas Draw ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const g = gameRef.current
    if (!canvas || !g) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const canvasW = Math.max(1, Math.round(cssSizeRef.current.w * dpr))
    const canvasH = Math.max(1, Math.round(cssSizeRef.current.h * dpr))
    if (canvas.width !== canvasW || canvas.height !== canvasH) {
      canvas.width = canvasW
      canvas.height = canvasH
    }

    drawGardenSpaceBoard(ctx, g, fxRef.current, {
      canvasW,
      canvasH,
      reduced: reducedRef.current,
    })
  }, [reducedRef])

  // ---- Active Game Loop (0-spin rAF: runs ONLY when gatePhaseRef === 'playing' && !pendingConfirmRef) ----
  const frame = useCallback(
    (ts: number) => {
      rafRef.current = 0
      const g = gameRef.current
      if (!g || gatePhaseRef.current !== 'playing' || pendingConfirmRef.current || g.over) {
        lastTsRef.current = 0
        return
      }
      const last = lastTsRef.current || ts
      lastTsRef.current = ts
      let dt = (ts - last) / (1000 / 60)
      if (dt > 2.5) dt = 2.5

      const reduced = reducedRef.current
      const keys = keysRef.current

      let cur = g
      let moveDir: -1 | 0 | 1 = 0
      if (pointerRef.current.active) {
        cur = { ...g, playerX: snapPlayerToward(g.playerX, pointerRef.current.x, PLAYER_SPEED * dt * 2.2) }
      } else {
        const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A')
        const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D')
        if (left && !right) moveDir = -1
        else if (right && !left) moveDir = 1
      }

      const fire = keys.has(' ') || keys.has('Spacebar') || autoFireRef.current
      const s = stepGardenSpace(cur, { dt, moveDir, fire }, Math.random)
      gameRef.current = s

      const ev = s.events
      const fx = fxRef.current

      if (ev.fired) play(Math.random() < 0.5 ? 'flip' : 'move')

      if (ev.kills.length > 0) {
        for (const k of ev.kills) {
          const spec = enemyTierForRow(k.row)
          spawnExplosion(k.x, k.y, spec.fill, 12, 24)
          if (!reduced) {
            pushCanvasPopup(fx, {
              x: k.x,
              y: k.y - 10,
              text: k.comboMult > 1 ? `+${k.points} ×${k.comboMult}` : `+${k.points}`,
              life: 0.95,
              accent: k.comboMult >= 3,
            })
          }
        }
        play(ev.kills.length > 1 ? 'merge' : 'eat')
        if (!reduced) shakeRef.current = Math.min(shakeRef.current + 1.4, 4.5)
      }

      if (ev.ufoKilled) {
        spawnExplosion(ev.ufoKilled.x, ev.ufoKilled.y, SPACE_COLORS.ufoGold, 18, 38)
        if (!reduced) {
          pushCanvasPopup(fx, {
            x: ev.ufoKilled.x,
            y: ev.ufoKilled.y + 4,
            text:
              ev.ufoKilled.comboMult > 1
                ? `UFO +${ev.ufoKilled.points} ×${ev.ufoKilled.comboMult}`
                : `UFO +${ev.ufoKilled.points}`,
            life: 1.15,
            accent: true,
          })
          shakeRef.current = Math.min(shakeRef.current + 3.5, 6)
        }
        play('win')
      }

      if (ev.bunkerHits.length > 0 && !reduced) {
        for (const bh of ev.bunkerHits) {
          spawnExplosion(bh.x, bh.y, SPACE_COLORS.bunkerIntact, 5, 13)
        }
      }

      if (ev.powerUpCollected) {
        const isSpread = ev.powerUpCollected.kind === 'spread'
        spawnExplosion(
          ev.powerUpCollected.x,
          ev.powerUpCollected.y,
          isSpread ? SPACE_COLORS.powerSpread : SPACE_COLORS.powerShield,
          12,
          28,
        )
        if (!reduced) {
          pushCanvasPopup(fx, {
            x: ev.powerUpCollected.x,
            y: ev.powerUpCollected.y - 12,
            text: isSpread ? 'SPREAD ×3!' : 'SHIELD ON!',
            life: 1.1,
            accent: true,
          })
        }
        play('merge')
      }

      if (ev.shieldBroken) {
        spawnExplosion(s.playerX, PLAYER_CY, SPACE_COLORS.powerShield, 16, 38)
        if (!reduced) {
          pushCanvasPopup(fx, { x: s.playerX, y: 422, text: 'SHIELD BLOCK!', life: 1.05, accent: true })
          shakeRef.current = 5
        }
        play('flip')
      }

      if (ev.lostLife) {
        spawnExplosion(s.playerX, PLAYER_CY, SPACE_COLORS.enemyShotOuter, 16, 36)
        play('lose')
        if (!reduced) shakeRef.current = 8
      }

      if (ev.waveCleared) {
        play('win')
        if (!reduced) {
          pushCanvasPopup(fx, {
            x: GARDEN_FIELD_W / 2,
            y: 190,
            text: `WAVE ${s.wave} · +${ev.waveBonus}`,
            life: 1.25,
            accent: true,
          })
          shakeRef.current = 4
        }
      }

        if (ev.over) {
          play('lose')
          gatePhaseRef.current = 'over'
          pointerRef.current.active = false
          autoFireRef.current = false
          keysRef.current.clear()
          stopLoopRef.current()
          armOverlayGuardRef.current()
          recordFinish(storageKey.replace(/^best:/, ''))
        }

        syncHud(s)

      // Advance visual effects
      fx.tick += dt
      if (!reduced) {
        for (const p of fx.particles) {
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vy += 0.05 * dt
          p.life -= 0.035 * dt
        }
        fx.particles = fx.particles.filter((p) => p.life > 0)

        for (const r of fx.rings) {
          r.r += ((r.maxR - r.r) * 0.2 + 0.7) * dt
          r.life -= 0.055 * dt
        }
        fx.rings = fx.rings.filter((r) => r.life > 0)

        for (const pop of fx.popups) {
          pop.y -= (0.42 + 0.48 * Math.min(1, pop.life)) * dt
          pop.life -= 0.036 * dt
        }
        fx.popups = fx.popups.filter((pop) => pop.life > 0)

        for (const st of fx.stars) {
          st.y += st.speed * dt
          if (st.y > GARDEN_FIELD_H) {
            st.y = 0
            st.x = Math.random() * GARDEN_FIELD_W
          }
        }

        if (shakeRef.current > 0) {
          const m = shakeRef.current
          fx.shakeX = (Math.random() - 0.5) * m
          fx.shakeY = (Math.random() - 0.5) * m
          shakeRef.current = Math.max(0, shakeRef.current - 0.5 * dt)
        } else {
          fx.shakeX = 0
          fx.shakeY = 0
        }
      } else {
        fx.particles = []
        fx.rings = []
        fx.popups = []
        fx.shakeX = 0
        fx.shakeY = 0
      }

      draw()

      if (!s.over && gatePhaseRef.current === 'playing' && !pendingConfirmRef.current) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        lastTsRef.current = 0
      }
    },
    [draw, gatePhaseRef, play, reducedRef, spawnExplosion, syncHud, storageKey],
  )

  const startLoop = useCallback(() => {
    if (rafRef.current !== 0) return
    if (gatePhaseRef.current !== 'playing' || pendingConfirmRef.current) return
    if (!gameRef.current || gameRef.current.over) return
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame(frame)
  }, [frame])

  // ---- Responsive Canvas ----
  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth
    const cssH = wrap.clientHeight
    if (cssW <= 0 || cssH <= 0) return
    cssSizeRef.current = { w: cssW, h: cssH }
    draw()
  }, [draw])

  // ---- Pause / Resume / Start ----
  const clearInputs = useCallback(() => {
    keysRef.current.clear()
    pointerRef.current.active = false
    pointerRef.current.pointerId = null
    autoFireRef.current = false
  }, [])

  const startFromReady = useCallback(() => {
    if (gatePhaseRef.current !== 'ready') return
    gatePhaseRef.current = 'playing'
    setPhase('playing')
    draw()
    startLoop()
  }, [draw, startLoop])

  const pauseGame = useCallback(
    (viaKeyboard = false) => {
      if (gatePhaseRef.current !== 'playing') return
      inputModalityRef.current = viaKeyboard ? 'keyboard' : 'pointer'
      const active = document.activeElement
      returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null
      clearInputs()
      gatePhaseRef.current = 'paused'
      stopLoop()
      setPhase('paused')
      draw()
    },
    [clearInputs, draw, stopLoop],
  )

  const resumeGame = useCallback(
    (viaPointer = false) => {
      if (gatePhaseRef.current !== 'paused' || pendingConfirmRef.current) return
      if (viaPointer) inputModalityRef.current = 'pointer'
      gatePhaseRef.current = 'playing'
      setPhase('playing')
      draw()
      startLoop()
    },
    [draw, startLoop],
  )

  const togglePause = useCallback(
    (viaKeyboard = false) => {
      if (pendingConfirmRef.current) return
      if (gatePhaseRef.current === 'playing') pauseGame(viaKeyboard)
      else if (gatePhaseRef.current === 'paused') resumeGame(!viaKeyboard)
    },
    [pauseGame, resumeGame],
  )

  // ---- Fresh Run ----
  const startFreshRun = useCallback(() => {
    stopLoop()
    clearOverlayGuard()
    clearInputs()
    pendingConfirmRef.current = false
    returnFocusRef.current = null
    setPendingConfirm(false)
    setShowNonBestSubmit(false)
    setHasOverlaySubmit(false)
    beatDuringRunRef.current = false
    setIsBest(false)
    const fresh = createGardenSpaceGame()
    gameRef.current = fresh
    fxRef.current = createInitialFx()
    shakeRef.current = 0
    setHud(INITIAL_HUD)
    gatePhaseRef.current = 'playing'
    setPhase('playing')
    draw()
    startLoop()
  }, [clearInputs, clearOverlayGuard, draw, startLoop, stopLoop])

  // ---- UX #8 Mid-Run New Game Confirmation ----
  const requestNewGame = useCallback(
    (viaKeyboard: boolean) => {
      if (pendingConfirmRef.current) return
      if (gatePhaseRef.current === 'over' && Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) return
      const g = gameRef.current
      const curPhase = gatePhaseRef.current
      const hasProgress =
        !!g &&
        (curPhase === 'playing' || curPhase === 'paused') &&
        (g.score > 0 || g.wave > 1 || g.lives < START_LIVES || g.shotsFired > 0)

      if (!hasProgress) {
        startFreshRun()
        return
      }
      preConfirmPhaseRef.current = curPhase
      inputModalityRef.current = viaKeyboard ? 'keyboard' : 'pointer'
      if (curPhase !== 'paused') {
        const active = document.activeElement
        returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null
      }
      clearInputs()
      stopLoop()
      pendingConfirmRef.current = true
      setPendingConfirm(true)
      draw()
    },
    [clearInputs, draw, startFreshRun, stopLoop],
  )

  const cancelConfirm = useCallback(
    (e?: ReactMouseEvent<HTMLButtonElement>) => {
      if (e && e.detail > 0) {
        inputModalityRef.current = 'pointer'
        e.currentTarget.blur()
      }
      pendingConfirmRef.current = false
      setPendingConfirm(false)
      if (preConfirmPhaseRef.current === 'playing' && gatePhaseRef.current === 'playing') {
        startLoop()
      }
    },
    [startLoop],
  )

  const acceptConfirm = useCallback(
    (e?: ReactMouseEvent<HTMLButtonElement>) => {
      if (e && e.detail > 0) e.currentTarget.blur()
      startFreshRun()
    },
    [startFreshRun],
  )

  // ---- Client Init (0-spin rAF on ready) ----
  useEffect(() => {
    setReady(true)
    gameRef.current = createGardenSpaceGame()
    fxRef.current = createInitialFx()
    setHud(INITIAL_HUD)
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
    // Mount once; callbacks are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- Auto-Pause on visibilitychange & window.blur (0-spin rAF) ----
  useEffect(() => {
    const autoPause = () => {
      keysRef.current.clear()
      if (gatePhaseRef.current === 'playing' && !pendingConfirmRef.current) {
        pauseGame()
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
  }, [pauseGame])

  // ---- Global Input Modality Tracking (capture phase) ----
  useEffect(() => {
    const onPointerDownCapture = () => {
      inputModalityRef.current = 'pointer'
    }
    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        inputModalityRef.current = 'keyboard'
      }
    }
    window.addEventListener('pointerdown', onPointerDownCapture, true)
    window.addEventListener('keydown', onKeyDownCapture, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDownCapture, true)
      window.removeEventListener('keydown', onKeyDownCapture, true)
    }
  }, [])

  // ---- Focus management & restoration for Pause & Confirm Dialogs (input modality guarded) ----
  useEffect(() => {
    const prev = prevDialogStateRef.current
    prevDialogStateRef.current = { phase, confirm: pendingConfirm }

    if (pendingConfirm) {
      if (inputModalityRef.current === 'keyboard') {
        confirmCancelBtnRef.current?.focus()
      }
      return
    }

    if (phase === 'paused') {
      if (inputModalityRef.current === 'keyboard') {
        resumeBtnRef.current?.focus()
      } else if (prev.confirm) {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        returnFocusRef.current = null
      }
      return
    }

    const closedDialog = (prev.phase === 'paused' || prev.confirm) && phase === 'playing'
    if (closedDialog) {
      if (inputModalityRef.current === 'keyboard') {
        const target = returnFocusRef.current
        if (target && target.isConnected && !target.hasAttribute('disabled')) {
          target.focus()
        } else {
          canvasRef.current?.focus()
        }
      } else {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        returnFocusRef.current = null
      }
    }
  }, [phase, pendingConfirm])

  // ---- Non-passive touchmove guard during active gameplay (prevents vertical page scroll) ----
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onTouchMove = (e: TouchEvent) => {
      if (gatePhaseRef.current === 'playing' && !pendingConfirmRef.current) {
        e.preventDefault()
      }
    }
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [])

  // ---- Detect GameOverlay leaderboard submit block on non-new-best finish (instant + cleans up after submit) ----
  useEffect(() => {
    if (phase !== 'over' || isBest) {
      setShowNonBestSubmit(false)
      setHasOverlaySubmit(false)
      return
    }
    setShowNonBestSubmit(false)
    const root = rootRef.current
    if (!root) return
    const probe = () => {
      const found = root.querySelector('[data-testid="overlay-submit-form"], [data-testid="overlay-submit"]') !== null
      setHasOverlaySubmit(found)
      if (!found) setShowNonBestSubmit(false)
    }
    probe()
    if (typeof MutationObserver === 'undefined') return
    const mo = new MutationObserver(probe)
    mo.observe(root, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [phase, isBest])

  // ---- Coordinate conversion for uniform aspect-fitted playfield ----
  const clientXToLogical = useCallback((clientX: number) => {
    const canvas = canvasRef.current
    if (!canvas) return GARDEN_FIELD_W / 2
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return GARDEN_FIELD_W / 2
    const scale = Math.min(rect.width / GARDEN_FIELD_W, rect.height / GARDEN_FIELD_H)
    const ox = (rect.width - GARDEN_FIELD_W * scale) / 2
    return (clientX - rect.left - ox) / scale
  }, [])

  const beginPointerDrag = useCallback(
    (clientX: number, pointerId: number) => {
      const g = gameRef.current
      if (!g || g.over || pendingConfirmRef.current) return
      if (gatePhaseRef.current === 'paused' || gatePhaseRef.current === 'over') return
      if (gatePhaseRef.current === 'ready') {
        startFromReady()
      }
      lastBoardPointerAtRef.current = Date.now()
      pointerRef.current = { active: true, x: clientXToLogical(clientX), pointerId }
      autoFireRef.current = true
      try {
        wrapRef.current?.setPointerCapture?.(pointerId)
      } catch {
        // Synthetic test events may lack active pointerId
      }
    },
    [clientXToLogical, startFromReady],
  )

  const onZonePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch' && e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      e.preventDefault()
      beginPointerDrag(e.clientX, e.pointerId)
    },
    [beginPointerDrag],
  )

  const onPlayBtnPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'touch' && e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      e.preventDefault()
      e.stopPropagation()
      beginPointerDrag(e.clientX, e.pointerId)
    },
    [beginPointerDrag],
  )

  const onPlayBtnClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0) e.currentTarget.blur()
      if (gatePhaseRef.current === 'ready') startFromReady()
    },
    [startFromReady],
  )

  const onStagePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!pointerRef.current.active) return
      if (pointerRef.current.pointerId !== null && e.pointerId !== pointerRef.current.pointerId) return
      e.preventDefault()
      pointerRef.current.x = clientXToLogical(e.clientX)
    },
    [clientXToLogical],
  )

  const endPointerDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerRef.current.active) return
    if (pointerRef.current.pointerId !== null && e.pointerId !== pointerRef.current.pointerId) return
    lastBoardPointerAtRef.current = Date.now()
    pointerRef.current.active = false
    pointerRef.current.pointerId = null
    autoFireRef.current = false
  }, [])

  // ---- Keyboard Controls (← → / A D, Space fire, P/Esc pause, 400ms over shield) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const k = e.key

      if (pendingConfirmRef.current) {
        if (k === 'Tab') {
          const first = confirmCancelBtnRef.current
          const second = confirmAcceptBtnRef.current
          if (first && second && document.activeElement !== first && document.activeElement !== second) {
            e.preventDefault()
            ;(e.shiftKey ? second : first).focus()
          }
          return
        }
        if (k === 'Escape') {
          e.preventDefault()
          cancelConfirm()
        }
        return
      }

      if (gatePhaseRef.current === 'over') {
        if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'r' || k === 'R') {
          if (Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS) {
            e.preventDefault()
            return
          }
          if (k === 'r' || k === 'R') {
            e.preventDefault()
            startFreshRun()
          }
        }
        return
      }

      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (gatePhaseRef.current === 'playing' || gatePhaseRef.current === 'paused') {
          e.preventDefault()
          togglePause(true)
        }
        return
      }

      if (gatePhaseRef.current === 'paused') {
        if (k === 'Tab') {
          const first = resumeBtnRef.current
          const second = pauseNewBtnRef.current
          if (first && second && document.activeElement !== first && document.activeElement !== second) {
            e.preventDefault()
            ;(e.shiftKey ? second : first).focus()
          }
        }
        return
      }

      const onInteractive =
        e.target instanceof Element && e.target.closest('button, a, [role="button"], summary') !== null
      if (onInteractive && (k === ' ' || k === 'Spacebar' || k === 'Enter')) return

      if (
        k === 'ArrowLeft' ||
        k === 'ArrowRight' ||
        k === 'a' ||
        k === 'A' ||
        k === 'd' ||
        k === 'D' ||
        k === ' ' ||
        k === 'Spacebar'
      ) {
        e.preventDefault()
        if (gatePhaseRef.current === 'ready') startFromReady()
        keysRef.current.add(k)
      } else if (k === 'Enter' && gatePhaseRef.current === 'ready' && e.target === document.body) {
        e.preventDefault()
        startFromReady()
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
  }, [cancelConfirm, startFreshRun, startFromReady, togglePause])

  // ---- 400ms Overlay Shield + 500ms compat-click guard ----
  const onPlayAgainClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      const now = Date.now()
      if (now - endedAtRef.current < OVERLAY_SHIELD_MS) return
      if (e.detail > 0 && now - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (e.detail > 0) e.currentTarget.blur()
      startFreshRun()
    },
    [startFreshRun],
  )

  const trapTwoButtonFocus = useCallback(
    (
      e: ReactKeyboardEvent<HTMLDivElement>,
      first: HTMLButtonElement | null,
      second: HTMLButtonElement | null,
    ) => {
      if (e.key !== 'Tab' || !first || !second) return
      e.preventDefault()
      if (document.activeElement === first) {
        second.focus()
      } else {
        first.focus()
      }
    },
    [],
  )

  const modalOpen = phase === 'paused' || phase === 'over' || pendingConfirm
  const lowLives = phase === 'playing' && hud.lives === 1
  const hint = statusHintCopy(phase)
  const reasonCopy = overReasonCopy(hud.overReason)
  const scoreFormatted = hud.score.toLocaleString('en-US')
  const bestFormatted = best.toLocaleString('en-US')

  return (
    <div
      ref={rootRef}
      data-space-root
      data-phase={phase}
      data-low-lives={lowLives ? 'true' : undefined}
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      data-lb-submit-open={phase === 'over' && !isBest && !showNonBestSubmit ? 'false' : 'true'}
      data-lb-expanded={phase === 'over' && !isBest && showNonBestSubmit ? 'true' : undefined}
      className="mx-auto w-full max-w-[820px] select-none"
    >
      <style>{SPACE_STYLE}</style>

      {/* 1-Row 44px Fixed HUD spanning full cabinet width (0px jump at 12,345 · 0 overlap at 360–1440) */}
      <div
        data-testid="game-shell-header"
        className="mb-1.5 flex h-11 flex-nowrap items-center justify-between gap-1 sm:mb-2 sm:gap-2"
        onMouseDown={preventPointerFocus}
        onClick={blurAfterPointerClick}
      >
        <div
          data-testid="game-shell-stats"
          className="flex min-w-0 flex-nowrap items-center gap-[3px] sm:gap-1.5"
        >
          <div className="sp-hud-pill sp-pill-score flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="sp-hud-label font-bold uppercase">Score</span>
            <span data-testid="score" className="sp-hud-val font-extrabold">
              {scoreFormatted}
            </span>
          </div>

          <div className="sp-hud-pill sp-pill-best hidden shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none sm:flex">
            <span className="sp-hud-label font-bold uppercase">Best</span>
            <span data-testid="best" className="sp-hud-val font-extrabold">
              {bestFormatted}
            </span>
          </div>

          <div className="sp-hud-pill sp-pill-wave flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="sp-hud-label font-bold uppercase">Wave</span>
            <span data-testid="wave" className="sp-hud-val font-extrabold">
              {hud.wave}
            </span>
          </div>

          <div
            data-testid="lives"
            className="sp-hud-pill sp-pill-lives flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none"
            aria-label={`Lives: ${hud.lives}`}
          >
            <span className="sp-hud-label font-bold uppercase">Lives</span>{' '}
            <span className="sp-hud-val inline-flex items-center justify-center gap-0.5 font-extrabold">
              <span className="inline-flex items-center gap-[1px]" aria-hidden="true">
                {Array.from({ length: START_LIVES }, (_, idx) => (
                  <LifeHeartIcon key={idx} active={idx < hud.lives} />
                ))}
              </span>
              <span>{hud.lives}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-[3px] sm:gap-1.5">
          <button
            type="button"
            data-testid="gate-pause"
            onClick={(e) => togglePause(e.detail === 0)}
            disabled={!ready || phase === 'ready' || phase === 'over' || pendingConfirm}
            aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
            aria-pressed={phase === 'paused'}
            title={phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
            className="btn-press sp-hud-btn sp-focus inline-flex items-center justify-center rounded-lg transition-colors"
          >
            {phase === 'paused' ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            data-testid="space-mute-btn"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute sound' : 'Mute sound'}
            className="btn-press sp-hud-btn sp-focus inline-flex items-center justify-center rounded-lg transition-colors"
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>

          <button
            type="button"
            data-testid="space-new-btn"
            onClick={(e) => requestNewGame(e.detail === 0)}
            disabled={!ready || pendingConfirm || (phase === 'over' && overlayGuard)}
            aria-label="New Game"
            className="btn-press sp-hud-btn sp-btn-new sp-focus inline-flex items-center justify-center whitespace-nowrap rounded-lg font-extrabold transition-colors"
          >
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New Game</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_272px] lg:items-start lg:gap-4">
        {/* Primary Column: Star Garden Observatory Canvas + 1-Line Hint */}
        <div className="mx-auto w-full min-w-0 max-w-[500px] lg:max-w-none">

          {/* Warm Brass & Cream Observatory Frame enclosing Deep Indigo Starfield Canvas */}
          <div className="sp-board-frame anim-board-in w-full rounded-2xl p-1.5 sm:p-2">
            <div
              ref={wrapRef}
              onPointerMove={onStagePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
              className="sp-board-stage relative h-[388px] w-full overflow-hidden rounded-xl sm:h-auto sm:aspect-[480/500]"
              style={{ backgroundColor: SPACE_COLORS.skyTop }}
            >
              <canvas
                ref={canvasRef}
                data-testid="space-board"
                tabIndex={modalOpen ? -1 : 0}
                className="block h-full w-full cursor-pointer"
                style={{ touchAction: 'none' }}
                aria-label="Space Shooter observatory game board"
              />

              {/* Mobile In-Canvas Slim Telemetry Strip (Combo ×N · Spread S gauge · Shield +) */}
              {(phase === 'playing' || phase === 'paused') && (
                <div
                  data-testid="space-mobile-telemetry"
                  aria-label={`Combo times ${hud.comboMult}, Spread ${hud.spreadPct} percent, Shield ${hud.shieldActive ? 'Active' : 'Standby'}`}
                  className="pointer-events-none absolute inset-x-1.5 top-0.5 z-[4] flex h-5 items-center justify-between gap-1.5 rounded-md border px-2 text-[10px] font-extrabold leading-none lg:hidden"
                  style={{
                    backgroundColor: SPACE_COLORS.telemetryBg,
                    borderColor: SPACE_COLORS.telemetryBorder,
                    color: SPACE_COLORS.popupText,
                  }}
                >
                  <span
                    data-testid="space-mobile-combo"
                    className="inline-flex shrink-0 items-center gap-1 tabular-nums"
                    style={{ color: hud.comboMult >= 2 ? SPACE_COLORS.popupBonus : SPACE_COLORS.popupText }}
                  >
                    <span>COMBO</span>
                    <span>×{hud.comboMult}</span>
                  </span>

                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      data-testid="space-mobile-spread"
                      className="inline-flex items-center gap-1 tabular-nums"
                      style={{ color: hud.spreadPct > 0 ? SPACE_COLORS.powerSpread : SPACE_COLORS.telemetryMuted }}
                    >
                      <span
                        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] text-[9px] font-black"
                        style={{
                          backgroundColor: hud.spreadPct > 0 ? SPACE_COLORS.powerSpread : SPACE_COLORS.telemetryTrack,
                          color: hud.spreadPct > 0 ? SPACE_COLORS.powerSpreadInk : SPACE_COLORS.telemetryMuted,
                        }}
                      >
                        S
                      </span>
                      <span
                        className="h-1.5 w-11 overflow-hidden rounded-full"
                        style={{
                          backgroundColor: SPACE_COLORS.telemetryTrack,
                          border: `1px solid ${SPACE_COLORS.telemetryBorder}`,
                        }}
                        aria-hidden="true"
                      >
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${hud.spreadPct}%`,
                            backgroundColor: SPACE_COLORS.powerSpread,
                          }}
                        />
                      </span>
                      <span className="w-6 text-right">{hud.spreadPct > 0 ? `${hud.spreadPct}%` : '—'}</span>
                    </span>

                    <span
                      data-testid="space-mobile-shield"
                      className="inline-flex shrink-0 items-center gap-0.5 tabular-nums"
                      style={{ color: hud.shieldActive ? SPACE_COLORS.powerShield : SPACE_COLORS.telemetryMuted }}
                    >
                      <span
                        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[10px] font-black"
                        style={{
                          backgroundColor: hud.shieldActive ? SPACE_COLORS.powerShield : SPACE_COLORS.telemetryTrack,
                          color: hud.shieldActive ? SPACE_COLORS.powerShieldInk : SPACE_COLORS.telemetryMuted,
                        }}
                      >
                        +
                      </span>
                      <span>{hud.shieldActive ? 'ON' : '—'}</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Low-Lives (Lives === 1) High-Contrast Danger Pulse Vignette */}
              {lowLives && (
                <div
                  data-testid="space-danger-vignette"
                  aria-hidden="true"
                  className="sp-danger-vignette pointer-events-none absolute inset-0 z-[5] rounded-xl"
                />
              )}

              {/* Inset Dual Focus Ring (0px clipping inside overflow-hidden) */}
              <div
                aria-hidden="true"
                className="sp-canvas-focus-ring pointer-events-none absolute inset-0 z-[15] rounded-xl"
              />

              {/* Full-Board Touch-Locked PlayZone (0 vertical scroll hijack during combat) */}
              <PlayZone
                top={0}
                bottom={0}
                left={0}
                right={0}
                axis="none"
                className={modalOpen ? 'pointer-events-none' : 'cursor-pointer'}
                onPointerDown={onZonePointerDown}
              />

              {/* Ready Launch Overlay (centered in open corridor between formation and bunkers; drag on Play immediately starts & steers!) */}
              {phase === 'ready' && !pendingConfirm && (
                <div
                  data-testid="gate-ready"
                  className="pointer-events-none absolute inset-x-0 top-[57%] z-10 flex -translate-y-1/2 justify-center px-3"
                >
                  <div
                    className="flex flex-col items-center gap-1.5 rounded-2xl border-2 px-4 py-2.5 text-center"
                    style={{
                      backgroundColor: SPACE_COLORS.readyBg,
                      borderColor: SPACE_COLORS.readyBorder,
                      boxShadow: `0 4px 0 ${SPACE_COLORS.readyShadow}`,
                      color: SPACE_COLORS.readyInk,
                    }}
                  >
                    <button
                      type="button"
                      data-testid="space-play-btn"
                      onPointerDown={onPlayBtnPointerDown}
                      onClick={onPlayBtnClick}
                      style={{ touchAction: 'none' }}
                      className="btn-press sp-primary-btn sp-focus pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-extrabold transition-colors"
                    >
                      <PlayIcon size={15} />
                      <span>Play</span>
                    </button>
                    <span
                      className="text-[11px] font-bold leading-tight"
                      style={{ color: SPACE_COLORS.readySubInk }}
                    >
                      <span className="sm:hidden">Drag anywhere to steer · Auto-fire</span>
                      <span className="hidden sm:inline">← → / A D move · Space fire · or drag</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Paused Dialog (0-spin rAF · mobile-clean copy with zero 'Press P' on mobile) */}
              {phase === 'paused' && !pendingConfirm && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Game paused"
                  data-testid="gate-paused"
                  onKeyDown={(e) => trapTwoButtonFocus(e, resumeBtnRef.current, pauseNewBtnRef.current)}
                  className="absolute inset-0 z-20 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: SPACE_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[260px] flex-col items-center gap-2 rounded-2xl border-[3px] px-5 py-4 text-center"
                    style={{
                      backgroundColor: SPACE_COLORS.modalBg,
                      borderColor: SPACE_COLORS.modalBorder,
                      boxShadow: `0 4px 0 ${SPACE_COLORS.modalShadow}`,
                      color: SPACE_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-xl font-extrabold tracking-tight">Paused</p>
                    <p className="text-xs font-bold tabular-nums sm:text-sm" style={{ color: SPACE_COLORS.inkSoft }}>
                      Score {scoreFormatted} · Wave {hud.wave} · Lives {hud.lives}
                    </p>
                    <p className="text-[11px] font-semibold" style={{ color: SPACE_COLORS.inkSoft }}>
                      <span className="sm:hidden">Tap Resume to continue</span>
                      <span className="hidden sm:inline">Press P or click Resume</span>
                    </p>
                    <div className="mt-1 flex w-full items-center justify-center gap-2">
                      <button
                        ref={resumeBtnRef}
                        type="button"
                        data-testid="gate-resume"
                        onClick={(e) => {
                          if (e.detail > 0) e.currentTarget.blur()
                          resumeGame(e.detail > 0)
                        }}
                        className="btn-press sp-primary-btn sp-focus min-h-11 flex-1 rounded-xl px-4 text-sm font-extrabold transition-colors"
                      >
                        Resume
                      </button>
                      <button
                        ref={pauseNewBtnRef}
                        type="button"
                        data-testid="space-pause-new-btn"
                        onClick={(e) => {
                          if (e.detail > 0) e.currentTarget.blur()
                          requestNewGame(e.detail === 0)
                        }}
                        className="btn-press sp-secondary-btn sp-focus min-h-11 rounded-xl px-3.5 text-sm font-bold transition-colors"
                      >
                        New
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* UX #8 Mid-Run Reset Confirmation Dialog */}
              {pendingConfirm && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Confirm new game"
                  data-testid="space-confirm-dialog"
                  onKeyDown={(e) => trapTwoButtonFocus(e, confirmCancelBtnRef.current, confirmAcceptBtnRef.current)}
                  className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: SPACE_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[276px] flex-col items-center gap-2.5 rounded-2xl border-[3px] px-4 py-4 text-center"
                    style={{
                      backgroundColor: SPACE_COLORS.modalBg,
                      borderColor: SPACE_COLORS.modalBorder,
                      boxShadow: `0 4px 0 ${SPACE_COLORS.modalShadow}`,
                      color: SPACE_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-base font-extrabold tracking-tight">Start a new game?</p>
                    <p className="text-xs font-semibold leading-snug" style={{ color: SPACE_COLORS.inkSoft }}>
                      Current run (Score {scoreFormatted}, Wave {hud.wave}) will reset.
                    </p>
                    <div className="mt-1 flex w-full items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="space-confirm-cancel"
                        onClick={cancelConfirm}
                        className="btn-press sp-secondary-btn sp-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Keep Playing
                      </button>
                      <button
                        ref={confirmAcceptBtnRef}
                        type="button"
                        data-testid="space-confirm-accept"
                        onClick={acceptConfirm}
                        className="btn-press sp-primary-btn sp-focus min-h-11 flex-1 rounded-xl px-3 text-xs font-extrabold transition-colors"
                      >
                        Start New
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Game Over Overlay (0 confetti · explicit Breach/Destroyed reason · keepSeat 0px stretch · 400ms shield) */}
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
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span
                    data-testid="space-over-reason"
                    className="rounded-full border px-2.5 py-0.5 text-xs font-extrabold"
                    style={{
                      backgroundColor: SPACE_COLORS.badgeReasonBg,
                      borderColor: SPACE_COLORS.badgeReasonBorder,
                      color: SPACE_COLORS.badgeReasonInk,
                    }}
                  >
                    {reasonCopy.badge}
                  </span>
                  {isBest && (
                    <span
                      data-testid="space-new-best-badge"
                      className="rounded-full border px-2.5 py-0.5 text-xs font-extrabold"
                      style={{
                        backgroundColor: SPACE_COLORS.badgeBestBg,
                        borderColor: SPACE_COLORS.badgeBestBorder,
                        color: SPACE_COLORS.badgeBestInk,
                      }}
                    >
                      New Best!
                    </span>
                  )}
                </div>

                <p
                  data-testid="space-over-detail"
                  className="text-xs font-semibold leading-tight"
                  style={{ color: SPACE_COLORS.inkSoft }}
                >
                  {reasonCopy.detail}
                </p>

                <div className="grid w-full grid-cols-3 gap-1.5">
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: SPACE_COLORS.statBoxBg,
                      borderColor: SPACE_COLORS.panelRule,
                      color: SPACE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[10px] font-bold uppercase leading-none" style={{ color: SPACE_COLORS.inkSoft }}>
                      Score
                    </span>
                    <span data-testid="space-end-score" className="mt-0.5 text-sm font-extrabold tabular-nums leading-none">
                      {scoreFormatted}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: SPACE_COLORS.statBoxBg,
                      borderColor: SPACE_COLORS.panelRule,
                      color: SPACE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[10px] font-bold uppercase leading-none" style={{ color: SPACE_COLORS.inkSoft }}>
                      Wave
                    </span>
                    <span data-testid="space-end-wave" className="mt-0.5 text-sm font-extrabold tabular-nums leading-none">
                      {hud.wave}
                    </span>
                  </div>
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border px-1 py-1 text-center"
                    style={{
                      backgroundColor: SPACE_COLORS.statBoxBg,
                      borderColor: SPACE_COLORS.panelRule,
                      color: SPACE_COLORS.inkDeep,
                    }}
                  >
                    <span className="text-[10px] font-bold uppercase leading-none" style={{ color: SPACE_COLORS.inkSoft }}>
                      Max Combo
                    </span>
                    <span data-testid="space-end-combo" className="mt-0.5 text-sm font-extrabold tabular-nums leading-none">
                      ×{hud.maxComboMult}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="space-play-again-btn"
                  onClick={onPlayAgainClick}
                  className="btn-press sp-primary-btn sp-focus inline-flex min-h-11 w-full items-center justify-center rounded-xl px-5 text-sm font-extrabold transition-colors"
                >
                  Play Again
                </button>
                {!isBest && hasOverlaySubmit && (
                  <button
                    type="button"
                    data-testid="space-lb-toggle"
                    aria-expanded={showNonBestSubmit}
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur()
                      setShowNonBestSubmit((open) => !open)
                    }}
                    className="btn-press sp-secondary-btn sp-focus inline-flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-xs font-bold transition-colors"
                  >
                    {showNonBestSubmit ? 'Hide leaderboard form' : `Post best (${bestFormatted}) to leaderboard`}
                  </button>
                )}
              </GameOverlay>
            </div>
          </div>

          {/* Platform-Split 1-Line Hint (0 desktop keys on mobile · 0 contradictory copy on Game Over) */}
          <p
            data-testid="space-hint"
            className="mt-1.5 text-center text-xs font-semibold leading-4 sm:mt-2 sm:text-sm sm:leading-5"
            style={{ color: SPACE_COLORS.inkSoft }}
          >
            <span className="sm:hidden">{hint.mobile}</span>
            <span className="hidden sm:inline">{hint.desktop}</span>
          </p>
        </div>

        {/* Desktop Star Garden Observatory Telemetry Cabinet (>= 1024px) */}
        <aside
          aria-label="Observatory telemetry panel"
          data-testid="space-side-panel"
          className="hidden flex-col gap-2.5 rounded-2xl border-2 p-3 lg:flex"
          style={{
            backgroundColor: SPACE_COLORS.panelBg,
            borderColor: SPACE_COLORS.panelBorder,
            color: SPACE_COLORS.inkDeep,
          }}
        >
          {/* Mission Telemetry */}
          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl border p-2 text-center"
            style={{
              backgroundColor: SPACE_COLORS.statBoxBg,
              borderColor: SPACE_COLORS.panelRule,
            }}
          >
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: SPACE_COLORS.inkSoft }}>
                Combo
              </div>
              <div data-testid="space-panel-combo" className="text-sm font-extrabold tabular-nums">
                ×{hud.comboMult}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: SPACE_COLORS.inkSoft }}>
                Max Combo
              </div>
              <div data-testid="space-panel-max-combo" className="text-sm font-extrabold tabular-nums">
                ×{hud.maxComboMult}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase" style={{ color: SPACE_COLORS.inkSoft }}>
                Kills
              </div>
              <div className="text-sm font-extrabold tabular-nums">{hud.killsTotal}</div>
            </div>
          </div>

          {/* Active Power-Up Systems */}
          <div
            className="flex flex-col gap-1.5 rounded-xl border px-3 py-2"
            style={{
              backgroundColor: SPACE_COLORS.statBoxBg,
              borderColor: SPACE_COLORS.panelRule,
            }}
          >
            <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: SPACE_COLORS.inkSoft }}>
              Active Systems
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Spread ×3 (S)</span>
              <span className="tabular-nums" style={{ color: SPACE_COLORS.inkSoft }}>
                {hud.spreadPct > 0 ? `${hud.spreadPct}%` : 'Standby'}
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full"
              style={{
                backgroundColor: SPACE_COLORS.btnDisabledBg,
                border: `1px solid ${SPACE_COLORS.panelRule}`,
              }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${hud.spreadPct}%`,
                  backgroundColor: SPACE_COLORS.pillBorder,
                }}
              />
            </div>
            <div className="mt-0.5 flex items-center justify-between text-xs font-bold">
              <span>Energy Shield (+)</span>
              <span style={{ color: hud.shieldActive ? SPACE_COLORS.primaryBtnBg : SPACE_COLORS.inkSoft }}>
                {hud.shieldActive ? 'Active' : 'Standby'}
              </span>
            </div>
          </div>

          {/* 4-Tier Fleet Silhouettes + Bonus UFO */}
          <div
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: SPACE_COLORS.statBoxBg,
              borderColor: SPACE_COLORS.panelRule,
            }}
          >
            <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: SPACE_COLORS.inkSoft }}>
              Star Fleet Points
            </div>
            <div className="flex flex-col gap-1.5">
              {ENEMY_TIER_SPECS.map((spec) => (
                <div key={spec.row} className="flex items-center justify-between text-xs font-bold">
                  <span className="inline-flex items-center gap-2">
                    <EnemyTierIcon silhouette={spec.silhouette} fill={spec.fill} />
                    <span>{spec.name}</span>
                  </span>
                  <span className="tabular-nums" style={{ color: SPACE_COLORS.inkSoft }}>
                    {spec.points}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t pt-1.5 text-xs font-bold" style={{ borderColor: SPACE_COLORS.panelRule }}>
                <span className="inline-flex items-center gap-2">
                  <UfoTierIcon />
                  <span>Golden UFO</span>
                </span>
                <span className="tabular-nums" style={{ color: SPACE_COLORS.inkSoft }}>
                  {UFO_POINTS}+
                </span>
              </div>
            </div>
          </div>

          {/* Controls & Tactical Guide */}
          <div
            className="rounded-xl border px-3 py-2 text-[11px] leading-snug"
            style={{
              backgroundColor: SPACE_COLORS.statBoxBg,
              borderColor: SPACE_COLORS.panelRule,
              color: SPACE_COLORS.inkSoft,
            }}
          >
            <p className="font-bold" style={{ color: SPACE_COLORS.inkDeep }}>
              ← → / A D move · Space fire · P pause
            </p>
            <p className="mt-1 font-medium">
              Chain kills for ×2–×5 combo. Catch S (3-way Spread) and + (Shield) drops. Brass bunkers absorb enemy fire.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
