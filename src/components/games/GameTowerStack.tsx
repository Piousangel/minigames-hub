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
  drop,
  FIELD_W,
  MAX_WIDTH,
  newGame,
  step,
  type StackState,
} from '@/lib/games/towerstack/engine'
import {
  cameraTargetFor,
  COMBO_PIPS_COUNT,
  createTowerEffects,
  drawGardenTower,
  evaluateDropFeedback,
  hasActiveEffects,
  nextMilestoneFor,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  spawnLandFeedback,
  spawnSlivers,
  stepTowerEffects,
  TOWER_COLORS,
  towerHintCopy,
  towerOverTitle,
  VIEW_H,
  worldTopOf,
  type TowerEffectsState,
  type TowerPhase,
} from '@/lib/games/towerstack/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordFinish } from '@/lib/gameStats'
import { GameOverlay } from '@/components/game-shell'

const TOWER_STYLE = `
main[data-world="garden"]:has([data-tower-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}
@media (max-width: 639px) {
  main[data-world="garden"]:has([data-tower-root]) {
    padding-top: 0.45rem;
  }
  main[data-world="garden"]:has([data-tower-root]) > h1.garden-page-title {
    margin-bottom: 0.2rem;
    font-size: 1.35rem;
    line-height: 1.15;
  }
  main[data-world="garden"]:has([data-tower-root]) [data-testid="objective"] {
    margin-bottom: 0.2rem;
    padding-block: 0.2rem;
    padding-inline: 0.375rem;
    gap: 0.375rem;
    font-size: 11px;
    letter-spacing: -0.01em;
    line-height: 1.2;
  }
  main[data-world="garden"] [data-garden-board]:has([data-tower-root]) {
    padding: 0.375rem 0.5rem 0.45rem;
  }
}
[data-tower-root] .ts-hud-pill {
  height: 44px;
  border: 1.5px solid ${TOWER_COLORS.pillBorder};
  background-color: ${TOWER_COLORS.pillBg};
  color: ${TOWER_COLORS.inkDeep};
}
[data-tower-root] .ts-hud-pill-glow {
  background-color: ${TOWER_COLORS.comboPipGlowBg};
  border-color: ${TOWER_COLORS.boardOuterBorder};
  color: ${TOWER_COLORS.comboPipGlowInk};
}
[data-tower-root] .ts-hud-label {
  font-size: 10px;
  line-height: 1.05;
  letter-spacing: 0.02em;
  color: ${TOWER_COLORS.inkSoft};
}
[data-tower-root] .ts-hud-val {
  font-size: 13px;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
[data-tower-root] .ts-pill-height { width: 50px; }
[data-tower-root] .ts-pill-best   { width: 50px; }
[data-tower-root] .ts-pill-streak { width: 64px; }
[data-tower-root] .ts-btn-new     { width: 44px; font-size: 12px; }
@media (min-width: 380px) {
  [data-tower-root] .ts-pill-height { width: 56px; }
  [data-tower-root] .ts-pill-best   { width: 56px; }
  [data-tower-root] .ts-pill-streak { width: 74px; }
  [data-tower-root] .ts-btn-new     { width: 48px; }
}
@media (min-width: 640px) {
  [data-tower-root] .ts-hud-label   { font-size: 10px; letter-spacing: 0.04em; }
  [data-tower-root] .ts-hud-val     { font-size: 14px; }
  [data-tower-root] .ts-pill-height { width: 62px; }
  [data-tower-root] .ts-pill-best   { width: 62px; }
  [data-tower-root] .ts-pill-streak { width: 84px; }
  [data-tower-root] .ts-btn-new     { width: 56px; font-size: 13px; }
}
[data-tower-root] .ts-hud-btn {
  height: 44px;
  min-width: 44px;
  border: 1.5px solid ${TOWER_COLORS.btnBorder};
  background-color: ${TOWER_COLORS.btnBg};
  color: ${TOWER_COLORS.btnInk};
}
[data-tower-root] .ts-hud-btn[aria-pressed="true"] {
  background-color: ${TOWER_COLORS.btnActiveBg};
  border-color: ${TOWER_COLORS.btnActiveBorder};
  color: ${TOWER_COLORS.btnActiveInk};
}
[data-tower-root] .ts-hud-btn:disabled {
  opacity: 1;
  background-color: ${TOWER_COLORS.btnDisabledBg};
  border-color: ${TOWER_COLORS.btnDisabledBorder};
  border-style: solid;
  color: ${TOWER_COLORS.btnDisabledInk};
  cursor: not-allowed;
}
[data-tower-root] .ts-focus:focus-visible,
[data-tower-root] button:focus-visible,
[data-tower-root] a:focus-visible {
  outline: 3px solid ${TOWER_COLORS.focusRing};
  outline-offset: 2px;
  --tw-ring-shadow: 0 0 #0000;
  box-shadow: none;
}
[data-tower-root] .ts-primary-btn:focus-visible,
[data-tower-root] .ts-danger-btn:focus-visible {
  outline: 3px solid ${TOWER_COLORS.focusRingDark};
  outline-offset: 2px;
  --tw-ring-shadow: 0 0 #0000;
  box-shadow: none;
}
[data-tower-root] .ts-canvas-focus:focus-visible {
  outline: none;
}
[data-tower-root] .ts-board-stage:has(canvas:focus-visible) .ts-canvas-focus-ring {
  box-shadow: inset 0 0 0 3px ${TOWER_COLORS.focusRingLight}, inset 0 0 0 6px ${TOWER_COLORS.focusRingDark};
}
[data-tower-root] .ts-primary-btn {
  background-color: ${TOWER_COLORS.primaryBtnBg};
  color: ${TOWER_COLORS.primaryBtnInk};
  border: 2px solid ${TOWER_COLORS.primaryBtnShadow};
  box-shadow: 0 3px 0 ${TOWER_COLORS.primaryBtnShadow};
}
[data-tower-root] .ts-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(2px);
}
[data-tower-root] .ts-secondary-btn {
  border: 2px solid ${TOWER_COLORS.btnBorder};
  background-color: ${TOWER_COLORS.btnBg};
  color: ${TOWER_COLORS.btnInk};
}
[data-tower-root] .ts-danger-btn {
  border: 2px solid ${TOWER_COLORS.dangerBtnBorder};
  background-color: ${TOWER_COLORS.dangerBtnBg};
  color: ${TOWER_COLORS.dangerBtnInk};
}
[data-tower-root] .ts-board-frame {
  background-color: ${TOWER_COLORS.boardFrameBg};
  border: 2px solid ${TOWER_COLORS.boardOuterBorder};
  box-shadow: 0 4px 0 ${TOWER_COLORS.boardShadow};
}
@media (min-width: 640px) {
  [data-tower-root] .ts-board-frame {
    border-width: 3px;
    box-shadow: 0 5px 0 ${TOWER_COLORS.boardShadow};
  }
}
[data-tower-root] [role="alertdialog"] {
  z-index: 25;
  background: ${TOWER_COLORS.overlayBackdrop};
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 0.75rem;
  justify-content: flex-end;
  padding: 0.45rem;
  overflow: hidden;
}
[data-tower-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-tower-root] [data-overlay-panel] {
  position: relative;
  isolation: isolate;
  width: 100%;
  max-width: 100%;
  max-height: 76%;
  overflow-x: hidden;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.175rem;
  padding: 0.375rem 0.55rem;
}
[data-tower-root][data-submit-open="true"] [data-overlay-panel] {
  max-height: calc(100% - 4px);
}
[data-tower-root] [data-overlay-panel] > p:first-child {
  font-size: 1.1rem;
  line-height: 1.15;
}
[data-tower-root] [data-overlay-panel] > div {
  gap: 0.175rem;
  width: 100%;
}
[data-tower-root] [data-overlay-panel] a:hover,
[data-tower-root] [data-testid="overlay-rank"],
[data-tower-root] [data-testid="overlay-submit-rename"]:hover,
[data-tower-root] [data-overlay-panel] .text-garden-danger-text {
  color: ${TOWER_COLORS.overlayAccentInk};
}
[data-tower-root] [data-testid="overlay-submit-done"] {
  color: ${TOWER_COLORS.overlaySuccessInk};
}
[data-tower-root] [data-testid="overlay-goal-hint"],
[data-tower-root] [data-testid="overlay-run"] {
  color: ${TOWER_COLORS.overlayGoalInk};
  font-size: 0.6875rem;
  line-height: 1.15;
}
[data-tower-root] [data-testid="overlay-next-game"] {
  min-height: 44px;
  padding-inline: 8px;
}
[data-tower-root] [data-testid="overlay-submit-form"] {
  max-width: 100%;
  gap: 0.125rem;
}
[data-tower-root] [data-testid="overlay-submit-form"] > span {
  font-size: 0.6875rem;
  line-height: 1.1;
}
[data-tower-root] [data-testid="overlay-submit"] {
  opacity: 1 !important;
  background-color: ${TOWER_COLORS.btnBg};
  border-color: ${TOWER_COLORS.btnBorder};
  color: ${TOWER_COLORS.btnInk};
}
[data-tower-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${TOWER_COLORS.submitDisabledBg};
  border-color: ${TOWER_COLORS.submitDisabledBorder};
  color: ${TOWER_COLORS.submitDisabledInk};
}
[data-tower-root] [data-testid="overlay-leaderboard"],
[data-tower-root] [data-testid="overlay-support"] {
  min-height: 44px;
  padding-inline: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
@media (min-width: 640px) {
  [data-tower-root] [role="alertdialog"] {
    padding: 0.5rem;
  }
  [data-tower-root] [data-overlay-panel] {
    max-height: 76%;
    gap: 0.25rem;
    padding: 0.5rem 0.75rem;
  }
  [data-tower-root][data-submit-open="true"] [data-overlay-panel] {
    max-height: calc(100% - 4px);
  }
  [data-tower-root] [data-overlay-panel] > p:first-child {
    font-size: 1.25rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-tower-root] *,
  [data-tower-root] .anim-board-in,
  [data-tower-root] .anim-overlay-in,
  [data-tower-root] .anim-backdrop-in {
    animation: none !important;
    transition: none !important;
  }
  [data-tower-root] .ts-primary-btn:active:not(:disabled),
  [data-tower-root] .btn-press:active {
    transform: none !important;
  }
  [data-tower-root] [role="alertdialog"] > canvas {
    display: none !important;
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

function SparkStarIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 2.5L14.6 9.4L21.5 12L14.6 14.6L12 21.5L9.4 14.6L2.5 12L9.4 9.4L12 2.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function PagodaMiniIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="4" y="17" width="16" height="4" rx="1" fill="currentColor" />
      <rect x="6" y="11" width="12" height="4" rx="1" fill="currentColor" />
      <rect x="8.5" y="5" width="7" height="4" rx="1" fill="currentColor" />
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

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'

function trapTabInDialog(container: HTMLElement | null, e: KeyboardEvent): boolean {
  if (!container) return false
  const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (el) => el.getAttribute('aria-hidden') !== 'true' && !el.classList.contains('invisible'),
  )
  if (items.length === 0) {
    e.preventDefault()
    return true
  }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (!active || !container.contains(active)) {
    e.preventDefault()
    ;(e.shiftKey ? last : first).focus()
    return true
  }
  if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
    return true
  }
  if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
    return true
  }
  return true
}

export function GameTowerStack({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [pipsFilled, setPipsFilled] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [canGrow, setCanGrow] = useState(false)
  const [grewPx, setGrewPx] = useState(0)
  const [phase, setPhase] = useState<TowerPhase>('ready')
  const [ready, setReady] = useState(false)
  const [newBest, setNewBest] = useState(false)
  const [overlayGuard, setOverlayGuard] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [showSubmitForm, setShowSubmitForm] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const pauseDialogRef = useRef<HTMLDivElement | null>(null)
  const confirmDialogRef = useRef<HTMLDivElement | null>(null)
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null)
  const cancelResetBtnRef = useRef<HTMLButtonElement | null>(null)
  const playAgainBtnRef = useRef<HTMLButtonElement | null>(null)
  const lastModalTriggerRef = useRef<HTMLElement | null>(null)

  const gameRef = useRef<StackState | null>(null)
  const effectsRef = useRef<TowerEffectsState>(createTowerEffects(cameraTargetFor(1)))
  const phaseRef = useRef<TowerPhase>('ready')
  const confirmResetRef = useRef(false)
  const pendingFocusRestoreRef = useRef(false)
  const preConfirmPhaseRef = useRef<TowerPhase>('playing')
  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const cssWRef = useRef<number>(FIELD_W)

  const comboRef = useRef<number>(0)
  const maxComboRef = useRef<number>(0)
  const bestRef = useRef<number>(0)
  const newBestRef = useRef<boolean>(false)
  const endedAtRef = useRef<number>(-Infinity)
  const lastBoardPointerAtRef = useRef<number>(-Infinity)
  const lastInputModalityRef = useRef<'pointer' | 'keyboard'>('pointer')
  const overlayGuardTimerRef = useRef<number | null>(null)
  const grewTimerRef = useRef<number | null>(null)

  const stopLoopRef = useRef<() => void>(() => {})
  const startLoopRef = useRef<() => void>(() => {})
  const armOverlayGuardRef = useRef<() => void>(() => {})
  const drawRef = useRef<() => void>(() => {})

  confirmResetRef.current = confirmReset

  const blurActiveInRoot = useCallback(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
      active.blur()
    }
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
      if (phaseRef.current === 'over' && lastInputModalityRef.current === 'keyboard') {
        playAgainBtnRef.current?.focus()
      }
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
    const scale = (cssWRef.current / FIELD_W) * dpr
    ctx.setTransform(scale, 0, 0, scale, 0, 0)

    drawGardenTower(ctx, g, effectsRef.current, {
      phase: phaseRef.current,
      best: bestRef.current,
      reduced: reducedRef.current,
    })
  }, [reducedRef])

  drawRef.current = draw

  // ---- Loop (ready/paused = 0fps · over settles slivers/zoom then stops completely at 0fps) ----
  const frame = useCallback(
    (ts: number) => {
      rafRef.current = 0
      const g = gameRef.current
      if (!g || confirmResetRef.current) {
        lastTsRef.current = 0
        return
      }
      const p = phaseRef.current
      if (p === 'ready' || p === 'paused') {
        lastTsRef.current = 0
        return
      }

      const last = lastTsRef.current || ts
      lastTsRef.current = ts
      let dt = (ts - last) / (1000 / 60)
      if (dt > 2.0) dt = 2.0
      const isReduced = reducedRef.current

      const cur = p === 'playing' && !g.over ? step(g, dt) : g
      gameRef.current = cur

      const targetCam = cameraTargetFor(cur.tower.length)
      const effectsStillActive = stepTowerEffects(
        effectsRef.current,
        targetCam,
        dt,
        p === 'over' || cur.over,
        isReduced,
      )

      draw()

      const shouldContinue =
        (p === 'playing' && !cur.over) ||
        (p === 'over' && effectsStillActive && !isReduced)

      if (shouldContinue) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        lastTsRef.current = 0
      }
    },
    [draw, reducedRef],
  )

  const startLoop = useCallback(() => {
    if (rafRef.current !== 0) return
    if (confirmResetRef.current) return
    const p = phaseRef.current
    if (p === 'ready' || p === 'paused') return
    if (p === 'over' && (reducedRef.current || !hasActiveEffects(effectsRef.current, true))) return
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame(frame)
  }, [frame, reducedRef])

  startLoopRef.current = startLoop

  // ---- Responsive canvas ----
  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth
    if (cssW <= 0) return
    cssWRef.current = cssW
    const cssH = (cssW * VIEW_H) / FIELD_W
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    draw()
  }, [draw])

  const restoreFocusAfterModal = useCallback(() => {
    if (lastInputModalityRef.current === 'pointer') {
      blurActiveInRoot()
      return
    }
    const trigger = lastModalTriggerRef.current
    if (
      trigger &&
      trigger.isConnected &&
      !(trigger instanceof HTMLButtonElement && trigger.disabled) &&
      trigger.getAttribute('aria-hidden') !== 'true'
    ) {
      trigger.focus()
    } else {
      canvasRef.current?.focus()
    }
  }, [blurActiveInRoot])

  // ---- Pause / Resume ----
  const pauseGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
      lastModalTriggerRef.current = active
    }
    phaseRef.current = 'paused'
    stopLoop()
    setPhase('paused')
    draw()
  }, [draw, stopLoop])

  const resumeGame = useCallback(
    (e?: ReactMouseEvent<HTMLButtonElement>) => {
      if (phaseRef.current !== 'paused') return
      if (e) {
        lastInputModalityRef.current = e.detail === 0 ? 'keyboard' : 'pointer'
      }
      phaseRef.current = 'playing'
      setPhase('playing')
      draw()
      startLoop()
      restoreFocusAfterModal()
    },
    [draw, restoreFocusAfterModal, startLoop],
  )

  const togglePause = useCallback(
    (e?: ReactMouseEvent<HTMLButtonElement>) => {
      if (confirmResetRef.current) return
      if (e) {
        lastInputModalityRef.current = e.detail === 0 ? 'keyboard' : 'pointer'
        lastModalTriggerRef.current = e.currentTarget
      }
      if (phaseRef.current === 'playing') pauseGame()
      else if (phaseRef.current === 'paused') resumeGame(e)
    },
    [pauseGame, resumeGame],
  )

  // ---- Drop / Start ----
  const doDrop = useCallback(() => {
    const g = gameRef.current
    if (!g || confirmResetRef.current) return
    if (phaseRef.current === 'paused' || phaseRef.current === 'over') return

    // Cold-load ready state: first tap/Space starts gliding cleanly without an accidental instant miss.
    if (phaseRef.current === 'ready') {
      phaseRef.current = 'playing'
      setPhase('playing')
      drawRef.current()
      startLoopRef.current()
      return
    }

    if (g.over) return

    const level = g.tower.length
    const below = g.tower[g.tower.length - 1]
    const prevWidth = below.width
    const belowCenterX = below.x + below.width / 2
    const next = drop(g)
    gameRef.current = next
    const ev = next.events

    const isReduced = reducedRef.current
    const yTop = worldTopOf(level) - effectsRef.current.camera

    if (ev.missed) {
      comboRef.current = 0
      setCombo(0)
      setPipsFilled(0)
      effectsRef.current.shake = isReduced ? 0 : 9
      spawnSlivers(effectsRef.current, ev.slices, level, yTop, true, belowCenterX, isReduced)
      phaseRef.current = 'over'
      setShowSubmitForm(false)
      setPhase('over')
      armOverlayGuardRef.current()
      if (isReduced) {
        effectsRef.current.recapZoom = 1
        stopLoopRef.current()
        drawRef.current()
      } else {
        startLoopRef.current()
      }
      if (newBestRef.current) {
        setNewBest(true)
        play('win')
      } else {
        play('lose')
      }
      recordFinish(storageKey.replace(/^best:/, ''))
      return
    }

    setScore(next.score)
    if (next.score > bestRef.current) {
      bestRef.current = next.score
      setBest(next.score)
      try {
      localStorage.setItem(storageKey, String(next.score))
      } catch {
        // ignore storage quota or privacy-mode errors
      }
      newBestRef.current = true
    }

    const placed = next.tower[next.tower.length - 1]
    const nextCombo = ev.perfect ? comboRef.current + 1 : 0
    comboRef.current = nextCombo
    setCombo(nextCombo)
    if (nextCombo > maxComboRef.current) {
      maxComboRef.current = nextCombo
      setMaxCombo(nextCombo)
    }

    const feedback = evaluateDropFeedback({
      prevWidth,
      placedWidth: placed.width,
      perfect: ev.perfect,
      comboAfter: nextCombo,
    })
    setPipsFilled(feedback.pipsFilled)
    setCanGrow(feedback.canGrowNext)

    if (feedback.grew) {
      setGrewPx(feedback.growthPx)
      if (grewTimerRef.current !== null) window.clearTimeout(grewTimerRef.current)
      grewTimerRef.current = window.setTimeout(() => {
        grewTimerRef.current = null
        setGrewPx(0)
      }, 900)
    }

    spawnLandFeedback(
      effectsRef.current,
      { placed, level, screenY: yTop, feedback },
      isReduced,
    )

    if (ev.perfect) {
      play('match')
    } else {
      play('flip')
      spawnSlivers(effectsRef.current, ev.slices, level, yTop, false, belowCenterX, isReduced)
    }
    if (isReduced) {
      effectsRef.current.camera = cameraTargetFor(next.tower.length)
      effectsRef.current.camTarget = effectsRef.current.camera
    }
    drawRef.current()
  }, [play, reducedRef, storageKey])

  // ---- Restart (returns to clean ready state, 0-spin rAF) ----
  const restart = useCallback(() => {
    stopLoop()
    clearOverlayGuard()
    if (grewTimerRef.current !== null) {
      window.clearTimeout(grewTimerRef.current)
      grewTimerRef.current = null
    }
    const g = newGame()
    gameRef.current = g
    const initCam = cameraTargetFor(g.tower.length)
    effectsRef.current = createTowerEffects(initCam)
    comboRef.current = 0
    maxComboRef.current = 0
    newBestRef.current = false
    confirmResetRef.current = false
    phaseRef.current = 'ready'
    setConfirmReset(false)
    setShowSubmitForm(false)
    setScore(0)
    setCombo(0)
    setPipsFilled(0)
    setMaxCombo(0)
    setCanGrow(false)
    setGrewPx(0)
    setNewBest(false)
    setPhase('ready')
    draw()
  }, [clearOverlayGuard, draw, stopLoop])

  // ---- UX #8 Inline 2-step Confirm Reset ----
  const requestReset = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      const viaKeyboard = e.detail === 0
      lastInputModalityRef.current = viaKeyboard ? 'keyboard' : 'pointer'
      lastModalTriggerRef.current = e.currentTarget
      const curScore = gameRef.current?.score ?? 0
      if (phaseRef.current === 'ready' || phaseRef.current === 'over' || curScore < 1) {
        if (!viaKeyboard) e.currentTarget.blur()
        restart()
        return
      }
      preConfirmPhaseRef.current = phaseRef.current
      stopLoop()
      confirmResetRef.current = true
      setConfirmReset(true)
      if (!viaKeyboard) blurActiveInRoot()
    },
    [blurActiveInRoot, restart, stopLoop],
  )

  const cancelConfirmReset = useCallback(
    (e?: ReactMouseEvent<HTMLButtonElement>) => {
      if (e) {
        lastInputModalityRef.current = e.detail === 0 ? 'keyboard' : 'pointer'
      }
      confirmResetRef.current = false
      pendingFocusRestoreRef.current = true
      setConfirmReset(false)
      if (preConfirmPhaseRef.current === 'playing' && phaseRef.current === 'playing') {
        startLoop()
      }
    },
    [startLoop],
  )

  const confirmAndReset = useCallback(
    (e?: ReactMouseEvent<HTMLButtonElement>) => {
      if (e) {
        lastInputModalityRef.current = e.detail === 0 ? 'keyboard' : 'pointer'
      }
      if (lastInputModalityRef.current === 'pointer') {
        blurActiveInRoot()
      }
      restart()
      if (lastInputModalityRef.current === 'keyboard') {
        canvasRef.current?.focus()
      }
    },
    [blurActiveInRoot, restart],
  )

  useEffect(() => {
    if (confirmReset) {
      if (lastInputModalityRef.current === 'keyboard') {
        cancelResetBtnRef.current?.focus()
      } else {
        blurActiveInRoot()
      }
      return
    }
    if (pendingFocusRestoreRef.current) {
      pendingFocusRestoreRef.current = false
      restoreFocusAfterModal()
    }
  }, [blurActiveInRoot, confirmReset, restoreFocusAfterModal])

  useEffect(() => {
    if (phase !== 'paused' || confirmReset) return
    if (lastInputModalityRef.current === 'keyboard') {
      resumeBtnRef.current?.focus()
    } else {
      blurActiveInRoot()
    }
  }, [blurActiveInRoot, confirmReset, phase])

  // ---- Init (client only, SSR-safe, 0-spin rAF at idle) ----
  useEffect(() => {
    setReady(true)
    const g = newGame()
    gameRef.current = g
    effectsRef.current = createTowerEffects(cameraTargetFor(g.tower.length))
    let b = 0
    try {
    const stored = Number(localStorage.getItem(storageKey))
    b = Number.isFinite(stored) && stored > 0 ? stored : 0
    } catch {
      b = 0
    }
    bestRef.current = b
    setBest(b)
    resize()
    draw()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (ro && wrapRef.current) ro.observe(wrapRef.current)
    return () => {
      stopLoop()
      clearOverlayGuard()
      if (grewTimerRef.current !== null) window.clearTimeout(grewTimerRef.current)
      ro?.disconnect()
    }
    // Mount once. resize/draw/stopLoop/clearOverlayGuard are stable useCallbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- Mobile touch scroll lock while actively playing (0 vertical scroll leak on board) ----
  useEffect(() => {
    const el = wrapRef.current
    if (!el || phase !== 'playing' || confirmReset) return
    const blockTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchmove', blockTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', blockTouchMove)
  }, [confirmReset, phase])

  // ---- Tab hide / window blur auto-pause ----
  useEffect(() => {
    const autoPause = () => {
      if (phaseRef.current === 'playing' && !confirmResetRef.current) {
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

  // ---- Keyboard (Space / Enter / ArrowDown drop, P / Escape pause, 3-modal Tab trap, safe Game Over restart) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return

      const k = e.key

      // Tab focus trap across all 3 modals (confirm-reset, paused, game-over — works even when an <input> inside game-over is focused)
      if (k === 'Tab') {
        lastInputModalityRef.current = 'keyboard'
        if (confirmResetRef.current) {
          trapTabInDialog(confirmDialogRef.current, e)
          return
        }
        if (phaseRef.current === 'paused') {
          trapTabInDialog(pauseDialogRef.current, e)
          return
        }
        if (phaseRef.current === 'over') {
          const alertEl = rootRef.current?.querySelector<HTMLElement>('[role="alertdialog"]') ?? null
          trapTabInDialog(alertEl, e)
          return
        }
        return
      }

      if (isTypingTarget(e.target)) return
      lastInputModalityRef.current = 'keyboard'

      if (confirmResetRef.current) {
        if (k === 'Escape') {
          e.preventDefault()
          cancelConfirmReset()
        }
        return
      }

      if (phaseRef.current === 'over') {
        const shielded = Date.now() - endedAtRef.current < OVERLAY_SHIELD_MS
        if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
          if (shielded) {
            e.preventDefault()
            return
          }
          const onInteractive =
            e.target instanceof Element &&
            e.target.closest('button, a, input, [role="button"], summary') !== null
          if (onInteractive) {
            // Let focused Stack again / form / link activate natively!
            return
          }
          e.preventDefault()
          restart()
        }
        return
      }

      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          e.preventDefault()
          togglePause()
        }
        return
      }

      if (phaseRef.current === 'paused') return

      const onInteractive =
        e.target instanceof Element &&
        e.target.closest('button, a, [role="button"], summary') !== null
      if (onInteractive && (k === ' ' || k === 'Spacebar' || k === 'Enter')) return

      if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowDown') {
        e.preventDefault()
        doDrop()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelConfirmReset, doDrop, restart, togglePause])

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch' && e.isPrimary === false) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastInputModalityRef.current = 'pointer'
      lastBoardPointerAtRef.current = Date.now()
      e.preventDefault()
      doDrop()
    },
    [doDrop],
  )

  const onPointerEnd = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch' && e.isPrimary === false) return
    lastBoardPointerAtRef.current = Date.now()
  }, [])

  // ---- 450ms Game Over Shield + 550ms compat-click guard (keyboard detail === 0 passes after 450ms) ----
  const isPlayAgainBlocked = useCallback((e: ReactMouseEvent<HTMLButtonElement>) => {
    const now = Date.now()
    if (now - endedAtRef.current < OVERLAY_SHIELD_MS) return true
    if (e.detail === 0) return false
    return now - lastBoardPointerAtRef.current < POINTER_COMPAT_CLICK_MS
  }, [])

  const onPlayAgainClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (isPlayAgainBlocked(e)) return
      if (e.detail > 0) e.currentTarget.blur()
      restart()
    },
    [isPlayAgainBlocked, restart],
  )

  const nextMilestone = nextMilestoneFor(score)
  const hint = towerHintCopy(phase, canGrow)
  const modalOpen = phase === 'paused' || phase === 'over' || confirmReset
  const activePlayScrollLock = phase === 'playing' && !confirmReset
  const submitOpen = phase === 'over' && showSubmitForm
  const overTitle = towerOverTitle(score, newBest)
  const topBlockWidth = gameRef.current?.tower[gameRef.current.tower.length - 1]?.width ?? MAX_WIDTH
  const widthPct = Math.round((topBlockWidth / MAX_WIDTH) * 100)

  return (
    <div
      ref={rootRef}
      data-tower-root=""
      data-phase={phase}
      data-overlay-guard={overlayGuard ? 'true' : undefined}
      data-submit-open={submitOpen ? 'true' : undefined}
      className="mx-auto w-full max-w-[360px] select-none sm:max-w-[380px]"
    >
      <style>{TOWER_STYLE}</style>

      {/* 1행 44px 고정폭 정원 HUD (HEIGHT · BEST · STREAK + Sound · Pause · New) — 3자리 숫자 무붕괴 */}
      <div
        data-testid="game-shell-header"
        className="mb-1.5 flex h-11 flex-nowrap items-center justify-between gap-1 sm:mb-2 sm:gap-1.5"
        onMouseDown={preventPointerFocus}
        onClick={blurAfterPointerClick}
      >
        <div
          data-testid="game-shell-stats"
          className="flex min-w-0 flex-nowrap items-center gap-[3px] sm:gap-1.5"
        >
          <div className="ts-hud-pill ts-pill-height flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="ts-hud-label font-bold uppercase">Height</span>
            <span data-testid="score" className="ts-hud-val font-extrabold">
              {score}
            </span>
          </div>

          <div className="ts-hud-pill ts-pill-best flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none">
            <span className="ts-hud-label font-bold uppercase">Best</span>
            <span data-testid="best" className="ts-hud-val font-extrabold">
              {best}
            </span>
          </div>

          <div
            data-testid="tower-combo-pill"
            data-grew={grewPx > 0 ? 'true' : undefined}
            className={`ts-hud-pill ts-pill-streak flex shrink-0 flex-col items-center justify-center rounded-lg px-0.5 leading-none ${
              grewPx > 0 || combo >= COMBO_PIPS_COUNT ? 'ts-hud-pill-glow' : ''
            }`}
            aria-label={`Perfect streak ${combo}, block width ${widthPct} percent`}
          >
            <span className="ts-hud-label whitespace-nowrap font-bold uppercase">
              {grewPx > 0 ? '+WIDTH!' : 'Streak'}
            </span>
            <span className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap">
              <span className="inline-flex items-center gap-[1px] text-[11px] font-extrabold tabular-nums leading-none sm:text-xs">
                <SparkStarIcon size={9} />
                <span>×{combo}</span>
              </span>
              <span className="flex items-center gap-[3px]" aria-hidden="true">
                {Array.from({ length: COMBO_PIPS_COUNT }, (_, idx) => {
                  const filled = idx < pipsFilled
                  return (
                    <span
                      key={idx}
                      className="inline-block h-[7px] w-[7px] rounded-full border"
                      style={{
                        backgroundColor: filled
                          ? TOWER_COLORS.comboPipFilled
                          : TOWER_COLORS.comboPipEmpty,
                        borderColor: TOWER_COLORS.comboPipBorder,
                      }}
                    />
                  )
                })}
              </span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-[3px] sm:gap-1.5">
          <button
            type="button"
            data-testid="tower-mute-btn"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute' : 'Mute'}
            className="btn-press ts-hud-btn ts-focus inline-flex items-center justify-center rounded-lg"
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>

          <button
            type="button"
            data-testid="tower-pause-btn"
            onClick={togglePause}
            disabled={!ready || phase === 'ready' || phase === 'over' || confirmReset}
            aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
            aria-pressed={phase === 'paused'}
            title={phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
            className="btn-press ts-hud-btn ts-focus inline-flex items-center justify-center rounded-lg"
          >
            {phase === 'paused' ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            data-testid="tower-new-btn"
            onClick={requestReset}
            disabled={!ready || phase === 'over' || confirmReset}
            aria-label="New Game"
            className="btn-press ts-hud-btn ts-btn-new ts-focus inline-flex items-center justify-center whitespace-nowrap rounded-lg font-extrabold"
          >
            New
          </button>
        </div>
      </div>

      {/* Garden Sky Pagoda 보드 액자 */}
      <div
        className="ts-board-frame anim-board-in w-full rounded-2xl p-1.5 sm:p-2"
        style={activePlayScrollLock ? { touchAction: 'none', overscrollBehavior: 'contain' } : undefined}
      >
        <div
          ref={wrapRef}
          className="ts-board-stage relative w-full overflow-hidden rounded-xl"
          style={{
            aspectRatio: `${FIELD_W} / ${VIEW_H}`,
            backgroundColor: TOWER_COLORS.paperBg,
            touchAction: activePlayScrollLock ? 'none' : 'manipulation',
            overscrollBehavior: activePlayScrollLock ? 'contain' : undefined,
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="stack-board"
            tabIndex={modalOpen ? -1 : 0}
            className="ts-canvas-focus block h-full w-full cursor-pointer"
            style={{ touchAction: activePlayScrollLock ? 'none' : 'manipulation' }}
            aria-label="Tower Stack Garden Sky Pagoda board — tap or press Space to drop the moving block"
          />

          <div
            data-testid="tower-canvas-focus-ring"
            aria-hidden="true"
            className="ts-canvas-focus-ring pointer-events-none absolute inset-0 z-[15] rounded-xl"
          />

          {/* 100% 전체 조작 구역 (플레이 중 touch-action: none 스크롤 잠금, 대기/일시정지/종료는 manipulation) */}
          <PlayZone
            top={0}
            bottom={0}
            axis={activePlayScrollLock ? 'none' : 'manipulation'}
            className={modalOpen ? 'pointer-events-none' : 'cursor-pointer'}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          />

          {/* 콜드 로드 대기 & 첫 드롭 전 인라인 기기별 온보딩 (모바일 Space/click 누수 0건, 첫 드롭 시 즉시 소멸) */}
          {(phase === 'ready' || (phase === 'playing' && score === 0)) && !confirmReset && (
            <div
              data-testid={phase === 'ready' ? 'gate-ready' : 'tower-drop-cue'}
              className="pointer-events-none absolute inset-x-0 top-[116px] z-10 flex justify-center px-3"
            >
              <div
                className="flex flex-col items-center rounded-2xl border-2 px-3.5 py-1.5 text-center"
                style={{
                  backgroundColor: TOWER_COLORS.readyPillBg,
                  borderColor: TOWER_COLORS.readyPillBorder,
                  boxShadow: `0 3px 0 ${TOWER_COLORS.readyPillShadow}`,
                  color: TOWER_COLORS.readyPillInk,
                }}
              >
                <span className="text-xs font-extrabold tracking-tight sm:text-sm">
                  {phase === 'ready' ? (
                    <>
                      <span className="sm:hidden">Tap to start</span>
                      <span className="hidden sm:inline">Click or press Space to start</span>
                    </>
                  ) : (
                    <>
                      <span className="sm:hidden">Tap to drop</span>
                      <span className="hidden sm:inline">Click or press Space</span>
                    </>
                  )}
                </span>
                {phase === 'ready' && (
                  <span
                    className="text-[11px] font-semibold"
                    style={{ color: TOWER_COLORS.readyPillSubInk }}
                  >
                    <span className="sm:hidden">Tap cleanly to build &amp; regrow width</span>
                    <span className="hidden sm:inline">Perfect drops build streak &amp; regrow width</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 일시정지 모달 (blur/visibilitychange 자동 정지 · Resume으로 재개) */}
          {phase === 'paused' && !confirmReset && (
            <div
              ref={pauseDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Game paused"
              data-testid="gate-paused"
              className="absolute inset-0 z-20 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: TOWER_COLORS.pausedBackdrop }}
            >
              <div
                className="flex w-full max-w-[244px] flex-col items-center gap-2 rounded-2xl border-[3px] px-4 py-3.5 text-center"
                style={{
                  backgroundColor: TOWER_COLORS.modalBg,
                  borderColor: TOWER_COLORS.modalBorder,
                  boxShadow: `0 4px 0 ${TOWER_COLORS.modalShadow}`,
                  color: TOWER_COLORS.inkDeep,
                }}
              >
                <p className="text-lg font-extrabold tracking-tight">Paused</p>
                <p
                  className="text-xs font-bold tabular-nums"
                  style={{ color: TOWER_COLORS.inkSoft }}
                >
                  Height {score} · Best {best}
                </p>
                <div className="mt-1 flex w-full items-center justify-center gap-2">
                  <button
                    ref={resumeBtnRef}
                    type="button"
                    data-testid="tower-resume-btn"
                    onClick={resumeGame}
                    className="btn-press ts-primary-btn ts-focus min-h-11 flex-1 rounded-xl px-3.5 text-sm font-extrabold"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    data-testid="tower-pause-new-btn"
                    onClick={requestReset}
                    className="btn-press ts-secondary-btn ts-focus min-h-11 rounded-xl px-3 text-sm font-bold"
                  >
                    New
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* UX #8 플레이 중 리셋 2단계 인라인 확인 모달 */}
          {confirmReset && (
            <div
              ref={confirmDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Restart pagoda?"
              data-testid="tower-confirm-reset"
              className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
              style={{ backgroundColor: TOWER_COLORS.pausedBackdrop }}
            >
              <div
                className="flex w-full max-w-[252px] flex-col items-center gap-2 rounded-2xl border-[3px] px-4 py-3.5 text-center"
                style={{
                  backgroundColor: TOWER_COLORS.modalBg,
                  borderColor: TOWER_COLORS.modalBorder,
                  boxShadow: `0 4px 0 ${TOWER_COLORS.modalShadow}`,
                  color: TOWER_COLORS.inkDeep,
                }}
              >
                <p className="text-lg font-extrabold tracking-tight">Restart?</p>
                <p
                  className="text-xs font-semibold"
                  style={{ color: TOWER_COLORS.inkSoft }}
                >
                  Current height {score} will reset to 0.
                </p>
                <div className="mt-1 flex w-full items-center justify-center gap-2">
                  <button
                    ref={cancelResetBtnRef}
                    type="button"
                    data-testid="tower-confirm-cancel"
                    onClick={cancelConfirmReset}
                    className="btn-press ts-secondary-btn ts-focus min-h-11 flex-1 rounded-xl px-3 text-sm font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="tower-confirm-ok"
                    onClick={confirmAndReset}
                    className="btn-press ts-danger-btn ts-focus min-h-11 flex-1 rounded-xl px-3 text-sm font-extrabold"
                  >
                    Restart
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 게임오버 전체 타워 줌아웃 리캡 + 단일 Primary CTA 'Stack again' + 신기록·비신기록 공통 폼 기본 접힘 토글 */}
          <GameOverlay
            show={phase === 'over'}
            variant={newBest && !reduced ? 'win' : 'lose'}
            title={overTitle}
            testId="game-over"
            tone="cozy"
            compact
            keepSeat
            quietNext
            noBoard={!showSubmitForm}
          >
            <div className="flex items-center justify-center">
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: TOWER_COLORS.cardSubBg,
                  borderColor: TOWER_COLORS.cardSubBorder,
                  color: TOWER_COLORS.inkDeep,
                }}
              >
                <PagodaMiniIcon size={11} />
                <span>Next: {nextMilestone.target}F {nextMilestone.label}</span>
              </span>
            </div>

            <div
              data-testid="tower-result-summary"
              className="grid w-full grid-cols-3 gap-1 rounded-xl border px-2 py-1 text-center"
              style={{
                backgroundColor: TOWER_COLORS.cardSubBg,
                borderColor: TOWER_COLORS.cardSubBorder,
                color: TOWER_COLORS.inkDeep,
              }}
            >
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase" style={{ color: TOWER_COLORS.inkSoft }}>
                  Height
                </span>
                <span className="text-sm font-extrabold tabular-nums leading-tight">{score}</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase" style={{ color: TOWER_COLORS.inkSoft }}>
                  Best
                </span>
                <span className="text-sm font-extrabold tabular-nums leading-tight">{best}</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase" style={{ color: TOWER_COLORS.inkSoft }}>
                  Max Perf
                </span>
                <span className="text-sm font-extrabold tabular-nums leading-tight">×{maxCombo}</span>
              </div>
            </div>

            <button
              ref={playAgainBtnRef}
              type="button"
              onClick={onPlayAgainClick}
              data-testid="tower-play-again-btn"
              className="btn-press ts-primary-btn ts-focus inline-flex min-h-11 w-full max-w-[208px] items-center justify-center rounded-xl px-5 py-1.5 text-sm font-extrabold"
            >
              Stack again
            </button>

            {best > 0 && (
              <button
                type="button"
                data-testid="tower-toggle-submit"
                onClick={() => setShowSubmitForm((v) => !v)}
                aria-expanded={showSubmitForm}
                className="btn-press ts-focus inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-xs font-bold underline decoration-dotted underline-offset-2"
                style={{ color: TOWER_COLORS.inkSoft }}
              >
                {showSubmitForm ? 'Hide leaderboard submit' : 'Submit best to leaderboard'}
              </button>
            )}
          </GameOverlay>
        </div>
      </div>

      {/* 기기별 분기 하단 1줄 안내 (모바일 Space/click 누수 0건 · 모순된 New Game 문구 0건) */}
      <p
        data-testid="tower-hint"
        className="mt-1.5 text-center text-xs font-semibold leading-snug sm:mt-2 sm:text-sm"
        style={{ color: TOWER_COLORS.inkSoft }}
      >
        <span className="sm:hidden">{hint.mobile}</span>
        <span className="hidden sm:inline">{hint.desktop}</span>
      </p>
    </div>
  )
}
