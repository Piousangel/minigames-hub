'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BEAM_MM,
  CURSOR_MAX_U,
  CURSOR_MIN_U,
  MATERIALS,
  ROMAN,
  TOTAL_ROUNDS,
  clamp,
  evaluateAttempt,
  formatShareText,
  generateDailySet,
  generateEndlessRound,
  getUtcDayKey,
  isPhaseInputLocked,
  rankFromAverage,
  type DeadLevelAttemptResult,
  type DeadLevelDailySet,
  type DeadLevelGradeKey,
  type DeadLevelMaterialId,
  type DeadLevelPhase,
  type DeadLevelRound,
} from '@/lib/games/deadLevel'
import {
  computeBeamGeom,
  drawDeadLevelStage,
  type BeamGeom,
  type DeadLevelParticle,
} from '@/lib/games/deadLevelCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

type PlayMode = 'daily' | 'endless'

interface BalanceAudio {
  tick: () => void
  release: (score: number, isDeadLevel: boolean) => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBalanceAudio(): BalanceAudio {
  let ctx: AudioContext | null = null
  let muted = false
  let lastTickMs = 0

  const ensure = (): AudioContext | null => {
    if (muted || typeof window === 'undefined') return null
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      try {
        ctx = new AC()
      } catch {
        return null
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    return ctx
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    tick() {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (now - lastTickMs < 48) return
      lastTickMs = now
      const ac = ensure()
      if (!ac) return
      try {
        const o = ac.createOscillator()
        const g = ac.createGain()
        o.type = 'triangle'
        o.frequency.setValueAtTime(920, ac.currentTime)
        o.frequency.exponentialRampToValueAtTime(420, ac.currentTime + 0.025)
        g.gain.setValueAtTime(0.032, ac.currentTime)
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.028)
        o.connect(g)
        g.connect(ac.destination)
        o.onended = () => {
          try {
            o.disconnect()
            g.disconnect()
          } catch {
            // ignore teardown errors
          }
        }
        o.start()
        o.stop(ac.currentTime + 0.03)
      } catch {
        // ignore audio scheduling errors
      }
    },
    release(score: number, isDeadLevel: boolean) {
      const ac = ensure()
      if (!ac) return
      const t = ac.currentTime
      try {
        if (isDeadLevel) {
          ;[523.25, 783.99, 1318.5].forEach((freq, i) => {
            const o = ac.createOscillator()
            const g = ac.createGain()
            o.type = i === 0 ? 'sine' : 'triangle'
            o.frequency.setValueAtTime(freq, t + i * 0.045)
            g.gain.setValueAtTime(0.0001, t + i * 0.045)
            g.gain.linearRampToValueAtTime(0.085 / (i + 1), t + i * 0.045 + 0.018)
            g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.045 + 0.92)
            o.connect(g)
            g.connect(ac.destination)
            o.start(t + i * 0.045)
            o.stop(t + i * 0.045 + 0.96)
          })
        } else if (score >= 93.0) {
          ;[440, 659.25].forEach((freq, i) => {
            const o = ac.createOscillator()
            const g = ac.createGain()
            o.type = 'sine'
            o.frequency.setValueAtTime(freq, t + i * 0.05)
            g.gain.setValueAtTime(0.06, t + i * 0.05)
            g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.44)
            o.connect(g)
            g.connect(ac.destination)
            o.start(t + i * 0.05)
            o.stop(t + i * 0.05 + 0.48)
          })
        } else {
          const o = ac.createOscillator()
          const g = ac.createGain()
          o.type = 'triangle'
          o.frequency.setValueAtTime(165, t)
          o.frequency.exponentialRampToValueAtTime(72, t + 0.18)
          g.gain.setValueAtTime(0.085, t)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
          o.connect(g)
          g.connect(ac.destination)
          o.start(t)
          o.stop(t + 0.24)
        }
      } catch {
        // ignore audio scheduling errors
      }
    },
    dispose() {
      if (ctx) {
        ctx.close().catch(() => {})
        ctx = null
      }
    },
  }
}

function formatUtcCountdown(): string {
  const now = new Date()
  const nextUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  const diff = Math.max(0, Math.floor((nextUtc - now.getTime()) / 1000))
  return [Math.floor(diff / 3600), Math.floor((diff % 3600) / 60), diff % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':')
}

function isFocusedInteractiveControl(stageCanvas: HTMLCanvasElement | null): boolean {
  if (typeof document === 'undefined') return false
  const active = document.activeElement
  if (!active || active === document.body || active === stageCanvas) return false
  return active.closest('button, a, input, textarea, select, [role="button"]') !== null
}

function gradeBadgeClasses(key: DeadLevelGradeKey): string {
  if (key === 'dead') return 'bg-[var(--dl-emerald-bg)] text-[var(--dl-emerald-ink)] border-[var(--dl-emerald)]'
  if (key === 'poised') return 'bg-[var(--dl-poised-bg)] text-[var(--dl-poised-ink)] border-[var(--dl-brass)]'
  if (key === 'tilted') return 'bg-[var(--dl-tilted-bg)] text-[var(--dl-tilted-ink)] border-[var(--dl-tilted-ink)]'
  return 'bg-[var(--dl-toppled-bg)] text-[var(--dl-toppled-ink)] border-[var(--dl-toppled-ink)]'
}

function gradeChipClasses(key: DeadLevelGradeKey): string {
  if (key === 'dead') return 'bg-[var(--dl-emerald)] text-white'
  if (key === 'poised') return 'bg-[var(--dl-brass)] text-[var(--dl-ink)]'
  if (key === 'tilted') return 'bg-[var(--dl-tilted-chip)] text-white'
  return 'bg-[var(--dl-toppled-chip)] text-white'
}

function materialSwatchVar(mat: DeadLevelMaterialId): string {
  return `var(--dl-swatch-${mat})`
}

export function GameDeadLevel() {
  const { reduced } = useReducedMotion()
  const [daily, setDaily] = useState<DeadLevelDailySet | null>(null)
  const [mode, setMode] = useState<PlayMode>('daily')
  const [dailyIndex, setDailyIndex] = useState(0)
  const [dailyResults, setDailyResults] = useState<DeadLevelAttemptResult[]>([])
  const [dailyComplete, setDailyComplete] = useState(false)
  const [endlessIdx, setEndlessIdx] = useState(0)
  const [endlessRound, setEndlessRound] = useState<DeadLevelRound | null>(null)
  const [endlessScores, setEndlessScores] = useState<number[]>([])
  const [endlessStreak, setEndlessStreak] = useState(0)
  const [phase, setPhase] = useState<DeadLevelPhase>('aim')
  const [cursorU, setCursorU] = useState(0.5)
  const [lastResult, setLastResult] = useState<DeadLevelAttemptResult | null>(null)
  const [veilFrac, setVeilFrac] = useState(0)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<BalanceAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)

  const engineRef = useRef<{
    mode: PlayMode
    daily: DeadLevelDailySet | null
    dailyIndex: number
    dailyComplete: boolean
    endlessRound: DeadLevelRound | null
    phase: DeadLevelPhase
    cursorU: number
    angleDeg: number
    targetAngleDeg: number
    settleStartMs: number
    memorizeStartMs: number
    veilProgress: number
    lastResult: DeadLevelAttemptResult | null
    particles: DeadLevelParticle[]
    lastNotch: number
    dragging: boolean
    dragPointerId: number | null
    stageW: number
    stageH: number
    beamGeom: BeamGeom
    reduced: boolean
  }>({
    mode: 'daily',
    daily: null,
    dailyIndex: 0,
    dailyComplete: false,
    endlessRound: null,
    phase: 'aim',
    cursorU: 0.5,
    angleDeg: 0,
    targetAngleDeg: 0,
    settleStartMs: 0,
    memorizeStartMs: 0,
    veilProgress: 0,
    lastResult: null,
    particles: [],
    lastNotch: -1,
    dragging: false,
    dragPointerId: null,
    stageW: 520,
    stageH: 334,
    beamGeom: computeBeamGeom(520, 334, false),
    reduced: false,
  })

  engineRef.current.reduced = reduced

  const getCurrentRound = (): DeadLevelRound | null => {
    const e = engineRef.current
    if (e.mode === 'daily') {
      return e.daily ? e.daily.rounds[Math.min(TOTAL_ROUNDS - 1, e.dailyIndex)] : null
    }
    return e.endlessRound
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2000)
  }, [])

  const initRound = useCallback((round: DeadLevelRound, restored?: DeadLevelAttemptResult | null) => {
    const e = engineRef.current
    e.particles = []
    e.dragging = false
    e.dragPointerId = null
    e.lastNotch = -1
    if (restored) {
      e.phase = 'result'
      e.cursorU = restored.playerU
      e.angleDeg = restored.tiltDeg
      e.targetAngleDeg = restored.tiltDeg
      e.veilProgress = 0
      e.lastResult = restored
      setPhase('result')
      setCursorU(restored.playerU)
      setLastResult(restored)
      setVeilFrac(0)
    } else {
      const nextPhase: DeadLevelPhase = round.veilMs > 0 ? 'memorize' : 'aim'
      e.phase = nextPhase
      e.cursorU = round.startU
      e.angleDeg = 0
      e.targetAngleDeg = 0
      e.memorizeStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
      e.veilProgress = 0
      e.lastResult = null
      setPhase(nextPhase)
      setCursorU(round.startU)
      setLastResult(null)
      setVeilFrac(round.veilMs > 0 ? 1 : 0)
    }
  }, [])

  const applyCursor = useCallback((u: number) => {
    const e = engineRef.current
    if (isPhaseInputLocked(e.phase)) return false
    if (e.mode === 'daily' && e.dailyComplete) return false
    const clamped = clamp(u, CURSOR_MIN_U, CURSOR_MAX_U)
    e.cursorU = clamped
    setCursorU(clamped)
    const notch = Math.round(clamped * 100)
    if (notch !== e.lastNotch) {
      e.lastNotch = notch
      audioRef.current?.tick()
    }
    return true
  }, [])

  const nudgeCursor = useCallback(
    (deltaU: number) => {
      applyCursor(engineRef.current.cursorU + deltaU)
    },
    [applyCursor],
  )

  const spawnDeadSparks = useCallback((px: number, py: number) => {
    const e = engineRef.current
    if (e.reduced) return
    e.particles = []
    for (let i = 0; i < 22; i++) {
      const a = (Math.PI * 2 * i) / 22 + (Math.random() - 0.5) * 0.24
      const sp = 52 + Math.random() * 104
      e.particles.push({
        x: px,
        y: py,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 32,
        r: 2.1 + Math.random() * 2.2,
        life: 1,
        color: i % 2 === 0 ? 'seagreen' : 'goldenrod',
      })
    }
  }, [])

  const releaseBeam = useCallback(() => {
    const e = engineRef.current
    if (isPhaseInputLocked(e.phase)) return
    if (e.mode === 'daily' && e.dailyComplete) return
    const round = getCurrentRound()
    if (!round) return

    const res = evaluateAttempt(round, e.cursorU)
    e.lastResult = res
    e.targetAngleDeg = res.tiltDeg
    e.settleStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.phase = 'settling'
    e.dragging = false
    e.dragPointerId = null
    setLastResult(res)
    setPhase('settling')

    if (e.mode === 'daily') {
      const idx = e.dailyIndex
      setDailyResults((prev) => {
        const next = prev.slice()
        next[idx] = res
        return next
      })
      if (idx === 0) sendHit('dead-level', 'play')
      if (idx >= TOTAL_ROUNDS - 1) {
        e.dailyComplete = true
        setDailyComplete(true)
        sendHit('dead-level', 'finish')
      }
    } else {
      setEndlessScores((prev) => [...prev, res.score])
      setEndlessStreak((prev) => (res.score >= 93.0 ? prev + 1 : 0))
    }

    audioRef.current?.release(res.score, res.isDeadLevel)
    if (res.isDeadLevel) {
      const { x0, len, y } = e.beamGeom
      spawnDeadSparks(x0 + res.targetU * len, y - 10)
    }
  }, [spawnDeadSparks])

  const advanceRound = useCallback(() => {
    const e = engineRef.current
    if (e.phase !== 'result') return
    if (e.mode === 'daily') {
      if (e.dailyComplete || e.dailyIndex >= TOTAL_ROUNDS - 1) {
        setUtcCountdown(formatUtcCountdown())
        setCopyStatus('idle')
        setShowScorecard(true)
        return
      }
      const nextIdx = e.dailyIndex + 1
      e.dailyIndex = nextIdx
      setDailyIndex(nextIdx)
      if (e.daily) initRound(e.daily.rounds[nextIdx], null)
    } else {
      const nextIdx = endlessIdx + 1
      const salt = e.daily?.dayKey ?? getUtcDayKey()
      const nextRound = generateEndlessRound(nextIdx, salt)
      e.endlessRound = nextRound
      setEndlessIdx(nextIdx)
      setEndlessRound(nextRound)
      initRound(nextRound, null)
    }
  }, [endlessIdx, initRound])

  const handlePrimaryAction = useCallback(() => {
    const e = engineRef.current
    if (e.phase === 'memorize' || e.phase === 'settling') return
    if (e.phase === 'aim') {
      releaseBeam()
    } else if (e.phase === 'result') {
      advanceRound()
    }
  }, [advanceRound, releaseBeam])

  const switchMode = useCallback(
    (nextMode: PlayMode) => {
      const e = engineRef.current
      if (e.mode === nextMode) {
        if (nextMode === 'daily' && e.dailyComplete) {
          setUtcCountdown(formatUtcCountdown())
          setShowScorecard(true)
        }
        return
      }
      e.mode = nextMode
      setMode(nextMode)
      setShowScorecard(false)
      setShowInfo(false)

      if (nextMode === 'daily') {
        if (!e.daily) return
        if (e.dailyComplete && dailyResults.length >= TOTAL_ROUNDS) {
          e.dailyIndex = TOTAL_ROUNDS - 1
          setDailyIndex(TOTAL_ROUNDS - 1)
          initRound(e.daily.rounds[TOTAL_ROUNDS - 1], dailyResults[TOTAL_ROUNDS - 1])
          setUtcCountdown(formatUtcCountdown())
          setShowScorecard(true)
        } else {
          const idx = Math.min(TOTAL_ROUNDS - 1, dailyResults.length)
          e.dailyIndex = idx
          setDailyIndex(idx)
          initRound(e.daily.rounds[idx], null)
        }
      } else {
        const salt = e.daily?.dayKey ?? getUtcDayKey()
        const round = e.endlessRound ?? generateEndlessRound(endlessIdx, salt)
        e.endlessRound = round
        if (!endlessRound) setEndlessRound(round)
        initRound(round, null)
      }
    },
    [dailyResults, endlessIdx, endlessRound, initRound],
  )

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      showToast(next ? 'Audio muted' : 'Audio enabled')
      return next
    })
  }, [showToast])

  // Client-only UTC bootstrap (zero custom browser storage keys)
  useEffect(() => {
    const bundle = generateDailySet(getUtcDayKey())
    engineRef.current.daily = bundle
    setDaily(bundle)
    setUtcCountdown(formatUtcCountdown())
    audioRef.current = createBalanceAudio()
    initRound(bundle.rounds[0], null)
    return () => {
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      audioRef.current?.dispose()
      audioRef.current = null
    }
  }, [initRound])

  useEffect(() => {
    if (!showScorecard) return
    setUtcCountdown(formatUtcCountdown())
    const id = window.setInterval(() => setUtcCountdown(formatUtcCountdown()), 1000)
    return () => window.clearInterval(id)
  }, [showScorecard])

  useEffect(() => {
    if (copyStatus === 'fallback' && fallbackRef.current) {
      fallbackRef.current.focus()
      fallbackRef.current.select()
    }
  }, [copyStatus])

  // Retina DPR canvas resize + 60fps settling / veil animation loop
  useEffect(() => {
    if (!daily) return
    const wrap = stageWrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const syncSize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rect.width))
      const h = Math.max(220, Math.floor(rect.height))
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      engineRef.current.stageW = w
      engineRef.current.stageH = h
    }

    syncSize()
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncSize)
      ro.observe(wrap)
    }
    window.addEventListener('resize', syncSize)

    let rafId = 0
    let lastVeilPct = -1

    const frame = (nowMs: number) => {
      const e = engineRef.current
      const round = getCurrentRound()
      if (round) {
        if (e.phase === 'memorize' && round.veilMs > 0) {
          const elapsed = nowMs - e.memorizeStartMs
          const frac = clamp(1 - elapsed / round.veilMs, 0, 1)
          const pct = Math.round(frac * 50)
          if (pct !== lastVeilPct) {
            lastVeilPct = pct
            setVeilFrac(frac)
          }
          if (elapsed >= round.veilMs) {
            e.phase = 'aim'
            e.veilProgress = 1
            lastVeilPct = 0
            setVeilFrac(0)
            setPhase('aim')
          }
        }

        if (e.phase === 'settling') {
          const dur = e.reduced ? 140 : 720
          const t = clamp((nowMs - e.settleStartMs) / dur, 0, 1)
          if (e.reduced) {
            e.angleDeg = e.targetAngleDeg * t
          } else {
            const ease = 1 - Math.exp(-5.4 * t) * Math.cos(10.5 * t)
            e.angleDeg = e.targetAngleDeg * ease
          }
          e.veilProgress = Math.max(0, e.veilProgress - 0.14)
          if (t >= 1) {
            e.angleDeg = e.targetAngleDeg
            e.veilProgress = 0
            e.phase = 'result'
            setPhase('result')
          }
        }

        for (let i = e.particles.length - 1; i >= 0; i--) {
          const p = e.particles[i]
          p.x += p.vx * 0.016
          p.y += p.vy * 0.016
          p.vy += 160 * 0.016
          p.life -= 0.024
          if (p.life <= 0) e.particles.splice(i, 1)
        }

        const dpr = canvas.width / e.stageW
        e.beamGeom = drawDeadLevelStage({
          ctx,
          w: e.stageW,
          h: e.stageH,
          dpr,
          round,
          phase: e.phase,
          cursorU: e.cursorU,
          angleDeg: e.angleDeg,
          veilAlpha: e.veilProgress,
          lastResult: e.lastResult,
          particles: e.particles,
        })
      }

      rafId = window.requestAnimationFrame(frame)
    }

    rafId = window.requestAnimationFrame(frame)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', syncSize)
      ro?.disconnect()
    }
  }, [daily])

  // Keyboard controls with strict activeElement isolation & memorize/settling lock
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (isTypingTarget(ev.target)) return
      if (ev.key === 'Escape') {
        if (showScorecard) setShowScorecard(false)
        if (showInfo) setShowInfo(false)
        return
      }
      if (showScorecard || showInfo) return

      // Strict activeElement isolation: never hijack keys on Mute/Mode/Info/Nudge/Links
      if (isFocusedInteractiveControl(canvasRef.current)) return

      if (ev.key === 'm' || ev.key === 'M') {
        toggleMute()
        return
      }

      const e = engineRef.current
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        if (isPhaseInputLocked(e.phase)) {
          ev.preventDefault()
          return
        }
        ev.preventDefault()
        const step = ev.shiftKey ? 0.002 : 0.01
        nudgeCursor(ev.key === 'ArrowLeft' ? -step : step)
        return
      }

      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault()
        if (e.phase === 'memorize' || e.phase === 'settling') return
        handlePrimaryAction()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlePrimaryAction, nudgeCursor, showInfo, showScorecard, toggleMute])

  const pointerToU = (clientX: number, target: HTMLCanvasElement): number => {
    const rect = target.getBoundingClientRect()
    const localX = clientX - rect.left
    const { x0, len } = engineRef.current.beamGeom
    return clamp((localX - x0) / Math.max(1, len), CURSOR_MIN_U, CURSOR_MAX_U)
  }

  const handlePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (showScorecard || showInfo) return
    if (isPhaseInputLocked(engineRef.current.phase)) return
    if (ev.button !== undefined && ev.button !== 0) return
    ev.preventDefault()
    engineRef.current.dragging = true
    engineRef.current.dragPointerId = ev.pointerId
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic events
    }
    applyCursor(pointerToU(ev.clientX, ev.currentTarget))
  }

  const handlePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engineRef.current
    if (!e.dragging || e.dragPointerId !== ev.pointerId) return
    if (isPhaseInputLocked(e.phase)) return
    ev.preventDefault()
    applyCursor(pointerToU(ev.clientX, ev.currentTarget))
  }

  const handlePointerEnd = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engineRef.current
    if (e.dragPointerId !== ev.pointerId) return
    e.dragging = false
    e.dragPointerId = null
    try {
      ev.currentTarget.releasePointerCapture(ev.pointerId)
    } catch {
      // ignore
    }
  }

  const shareGridText =
    daily && dailyResults.length > 0 ? formatShareText(daily.dayKey, daily.dayNumber, dailyResults) : ''

  const handleCopyShare = async () => {
    if (!shareGridText) return
    window.clearTimeout(copyTimerRef.current)
    let copied = false
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareGridText)
        copied = true
      } catch {
        copied = false
      }
    }
    if (copied) {
      setCopyStatus('copied')
      showToast('Spoiler-free grid copied!')
      sendHit('dead-level', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
      showToast('Copy your grid from the box below')
    }
  }

  // Exact-height SSR / pre-effect skeleton (500px mobile & desktop) -> 0.0000 CLS
  if (!daily) {
    return (
      <div
        className="mx-auto w-full max-w-[680px] select-none"
        data-testid="dead-level-root"
        data-dead-level
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60"
          aria-hidden="true"
        />
      </div>
    )
  }

  const activeRound =
    mode === 'daily' ? daily.rounds[Math.min(TOTAL_ROUNDS - 1, dailyIndex)] : endlessRound ?? daily.rounds[0]
  const locked = isPhaseInputLocked(phase)
  const dailyAvg =
    dailyResults.length > 0
      ? Math.round((dailyResults.reduce((s, r) => s + r.score, 0) / dailyResults.length) * 10) / 10
      : 0
  const dailyRankTitle = rankFromAverage(dailyAvg)
  const endlessAvg =
    endlessScores.length > 0
      ? `${(endlessScores.reduce((a, b) => a + b, 0) / endlessScores.length).toFixed(1)}%`
      : '—'

  const actionLabel =
    phase === 'memorize'
      ? 'MEMORIZING…'
      : phase === 'settling'
        ? 'BALANCING…'
        : phase === 'aim'
          ? 'RELEASE'
          : mode === 'daily' && (dailyComplete || dailyIndex >= TOTAL_ROUNDS - 1)
            ? 'VIEW DAILY REPORT'
            : 'NEXT ROUND →'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="dead-level-root"
      data-dead-level
      data-phase={phase}
      data-round-key={activeRound.key}
    >
      {/* Row 1: Mode switcher + Daily/Endless badge + Info & Mute buttons (fixed 48px) */}
      <div className="flex h-12 items-center justify-between gap-1.5">
        <div
          role="group"
          aria-label="Game mode"
          className="inline-flex h-12 shrink-0 items-center rounded-full border-2 border-garden-ink/80 bg-garden-cream-2 p-0.5"
        >
          <button
            type="button"
            onClick={() => switchMode('daily')}
            aria-pressed={mode === 'daily'}
            data-testid="dead-level-mode-daily"
            className={`min-h-11 rounded-full px-2.5 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              mode === 'daily'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            DAILY
          </button>
          <button
            type="button"
            onClick={() => switchMode('endless')}
            aria-pressed={mode === 'endless'}
            data-testid="dead-level-mode-endless"
            className={`min-h-11 rounded-full px-2.5 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              mode === 'endless'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            ENDLESS
          </button>
        </div>

        <div
          className="min-w-0 truncate font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
          data-testid="dead-level-tag"
        >
          {mode === 'daily' ? `DAILY #${daily.dayNumber}` : `STR ${endlessStreak} · AVG ${endlessAvg}`}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowScorecard(false)
              setShowInfo((v) => !v)
            }}
            aria-label="How to play Dead Level"
            aria-expanded={showInfo}
            data-testid="dead-level-info"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
          >
            ?
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={!muted}
            title="Toggle sound (M)"
            data-testid="dead-level-mute"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper text-garden-ink transition-colors hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
          >
            {muted ? (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Row 2: 5-Round Equilibrium Pips + Active Round Name (fixed 32px) */}
      <div className="mt-1.5 flex h-8 items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1" aria-label="Round progress" data-testid="dead-level-pips">
          {mode === 'daily'
            ? ROMAN.map((rom, i) => {
                const res = dailyResults[i]
                const isActive = !res && i === dailyIndex
                return (
                  <span
                    key={rom}
                    className={`grid h-6 min-w-7 place-items-center rounded-md border px-1 font-mono text-[10px] font-extrabold ${
                      res
                        ? gradeBadgeClasses(res.grade.key)
                        : isActive
                          ? 'border-2 border-garden-ink bg-garden-paper text-garden-ink'
                          : 'border-garden-ink/30 bg-garden-paper/70 text-garden-ink-soft'
                    }`}
                  >
                    {res ? `${Math.round(res.score)}%` : rom}
                  </span>
                )
              })
            : (
                <span className="rounded-md border border-garden-ink/40 bg-garden-paper px-2 py-0.5 font-mono text-[10px] font-extrabold text-garden-ink">
                  ROUND #{endlessIdx + 1}
                </span>
              )}
        </div>

        <div
          className="min-w-0 truncate text-right font-mono text-[11px] font-extrabold uppercase tracking-wider text-garden-ink-soft"
          data-testid="dead-level-round-title"
        >
          {activeRound.roman} · {activeRound.name}
        </div>
      </div>

      {/* Main Archival Equilibrium Bench (fixed 406px mobile & desktop -> 500px total exact) */}
      <div
        className="relative mt-2 flex h-[406px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--dl-paper-hi)] text-[var(--dl-ink)]"
        data-testid="dead-level-workspace"
      >
        {/* Canvas Stage */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          {/* Round IV Veil Memorize Bar */}
          {phase === 'memorize' && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-[var(--dl-line)]">
              <div
                className="h-full origin-left bg-[var(--dl-brass)]"
                style={{ transform: `scaleX(${veilFrac})` }}
              />
            </div>
          )}

          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Dead Level balance beam stage. Drag horizontally or use ArrowLeft and ArrowRight (hold Shift for fine control) to position the fulcrum or counterweight, then press Enter or Space to release."
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            data-testid="dead-level-canvas"
            className={`block h-full w-full touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dl-brass)] ${
              locked ? 'cursor-default' : 'cursor-ew-resize'
            }`}
          />

          {/* Stage Top HUD */}
          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            <div className="max-w-[60%] rounded-lg border border-[var(--dl-line)] bg-[var(--dl-paper-hi)]/92 px-2 py-1 backdrop-blur-[2px]">
              <p className="font-mono text-[10px] font-extrabold tracking-wider text-[var(--dl-ink)]">
                {activeRound.roman} · {activeRound.name}
              </p>
              <p className="mt-0.5 text-[11px] leading-tight text-[var(--dl-ink-2)]">
                {phase === 'memorize' ? 'Memorize mass layout — input unlocks at veil' : activeRound.hint}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1">
              <span
                data-testid="dead-level-mm"
                className="rounded-lg bg-[var(--dl-ink)] px-2 py-1 font-mono text-[11px] font-extrabold tracking-wide text-[var(--dl-paper-hi)]"
              >
                {(cursorU * BEAM_MM).toFixed(1)} mm
              </span>
              {activeRound.mixed && (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-[var(--dl-line)] bg-[var(--dl-paper-hi)]/92 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[var(--dl-ink-2)]">
                  {activeRound.materials.map((mId) => {
                    const spec = MATERIALS[mId]
                    return (
                      <span key={mId} className="inline-flex items-center gap-1 whitespace-nowrap">
                        <span
                          className="inline-block h-2 w-2 rounded-[2px] border border-[var(--dl-line-hi)]"
                          style={{ backgroundColor: materialSwatchVar(mId) }}
                          aria-hidden="true"
                        />
                        {spec.name} {spec.label}
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Result Chip overlay */}
          {phase === 'result' && lastResult && (
            <div
              role="status"
              aria-live="polite"
              data-testid="dead-level-result-chip"
              className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-[var(--dl-ink)]/95 px-3 py-1.5 font-mono text-[var(--dl-paper-hi)] shadow-lg"
            >
              <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${gradeChipClasses(lastResult.grade.key)}`}>
                {lastResult.grade.label}
              </span>
              <span className="text-xs font-extrabold">{lastResult.score.toFixed(1)}%</span>
              <span className="text-[10px] opacity-80">
                {lastResult.errorMm > 0 ? '+' : ''}
                {lastResult.errorMm.toFixed(1)} mm · {lastResult.tiltDeg > 0 ? '+' : ''}
                {lastResult.tiltDeg.toFixed(1)}°
              </span>
            </div>
          )}
        </div>

        {/* Bottom Precision Control Dock (fixed 66px) */}
        <div className="flex h-[66px] shrink-0 items-center gap-2 border-t border-[var(--dl-line)] bg-[var(--dl-paper)] px-2.5 sm:px-3">
          <button
            type="button"
            disabled={locked}
            onClick={() => nudgeCursor(-0.005)}
            aria-label="Nudge left 1 mm"
            data-testid="dead-level-left"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dl-line-hi)] bg-[var(--dl-paper-hi)] font-mono text-sm font-black text-[var(--dl-ink)] transition-colors hover:bg-[var(--dl-paper-lo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            ◀
          </button>

          <button
            type="button"
            disabled={phase === 'memorize' || phase === 'settling'}
            onClick={handlePrimaryAction}
            data-testid="dead-level-action"
            className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 font-mono text-xs font-extrabold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)] disabled:cursor-not-allowed disabled:opacity-45 ${
              phase === 'result'
                ? 'bg-[var(--dl-brass-lo)] text-white hover:opacity-90'
                : 'bg-[var(--dl-ink)] text-[var(--dl-paper-hi)] hover:opacity-90'
            }`}
          >
            {actionLabel}
          </button>

          {mode === 'daily' && dailyComplete && !showScorecard && (
            <button
              type="button"
              onClick={() => {
                setUtcCountdown(formatUtcCountdown())
                setShowScorecard(true)
              }}
              data-testid="dead-level-results-btn"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dl-line-hi)] bg-[var(--dl-paper-hi)] px-2.5 font-mono text-[11px] font-extrabold text-[var(--dl-ink)] hover:bg-[var(--dl-paper-lo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)]"
            >
              REPORT
            </button>
          )}

          <button
            type="button"
            disabled={locked}
            onClick={() => nudgeCursor(0.005)}
            aria-label="Nudge right 1 mm"
            data-testid="dead-level-right"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dl-line-hi)] bg-[var(--dl-paper-hi)] font-mono text-sm font-black text-[var(--dl-ink)] transition-colors hover:bg-[var(--dl-paper-lo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            ▶
          </button>
        </div>

        {/* Non-overlapping Toast (z-30 > modal z-20) */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="dead-level-toast"
            className="pointer-events-none absolute top-2.5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--dl-brass)] bg-[var(--dl-ink)] px-3.5 py-1 font-mono text-xs font-bold text-[var(--dl-paper-hi)] shadow-lg"
          >
            {toast}
          </div>
        )}

        {/* Inline Daily Scorecard Dialog (contained inside 406px workspace -> 0.0000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dead-level-report-title"
            data-testid="dead-level-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-[var(--dl-ink)] bg-[var(--dl-paper-hi)] p-2.5 text-[var(--dl-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--dl-ink-3)]">
                  DAILY #{daily.dayNumber} · {daily.dayKey} · {utcCountdown} UTC
                </p>
                <h2 id="dead-level-report-title" className="text-sm leading-tight font-extrabold sm:text-base">
                  Equilibrium Report
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close daily report"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--dl-line-hi)] bg-[var(--dl-paper)] text-base font-bold text-[var(--dl-ink)] hover:bg-[var(--dl-paper-lo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)]"
              >
                ×
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-line)] bg-[var(--dl-paper)] px-2.5 py-1.5">
              <div>
                <p className="font-mono text-xl leading-none font-black sm:text-2xl" data-testid="dead-level-daily-avg">
                  {dailyAvg.toFixed(1)}%
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-bold text-[var(--dl-brass-lo)]">
                  {dailyRankTitle}
                </p>
              </div>
              <span className="rounded-xl border-2 border-[var(--dl-brass)] bg-[var(--dl-paper-hi)] px-2.5 py-1 font-mono text-xs font-extrabold text-[var(--dl-ink)]">
                {dailyResults.filter((r) => r.isDeadLevel).length}/{TOTAL_ROUNDS} DEAD
              </span>
            </div>

            <ul className="mt-1.5 space-y-1">
              {dailyResults.map((rec, i) => (
                <li
                  key={`${rec.key}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-line)] bg-[var(--dl-paper)] px-2 py-1 font-mono text-xs"
                >
                  <span className="w-6 shrink-0 font-extrabold text-[var(--dl-ink-2)]">{ROMAN[i]}</span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-bold">{rec.name}</span>
                  <span className="shrink-0 text-[10px] text-[var(--dl-ink-3)]">
                    {rec.errorMm > 0 ? '+' : ''}
                    {rec.errorMm.toFixed(1)}mm
                  </span>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-extrabold border ${gradeBadgeClasses(rec.grade.key)}`}>
                    {rec.score.toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="dead-level-copy-result"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--dl-ink)] px-2.5 font-mono text-xs font-extrabold tracking-wide text-[var(--dl-paper-hi)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)]"
              >
                {copyStatus === 'copied' ? 'COPIED ✓' : 'COPY RESULT'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('endless')}
                data-testid="dead-level-go-endless"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--dl-brass-lo)] bg-[var(--dl-brass)] px-2.5 font-mono text-xs font-extrabold tracking-wide text-[var(--dl-ink)] hover:bg-[var(--dl-brass-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-ink)]"
              >
                ENDLESS →
              </button>
            </div>

            {copyStatus === 'fallback' && (
              <div className="mt-2" data-testid="dead-level-copy-fallback">
                <textarea
                  ref={fallbackRef}
                  readOnly
                  value={shareGridText}
                  aria-label="Shareable Dead Level result grid"
                  className="h-24 w-full resize-none rounded-lg border border-[var(--dl-line-hi)] bg-[var(--dl-paper)] p-2 font-mono text-[11px] text-[var(--dl-ink)] select-text"
                />
              </div>
            )}
          </div>
        )}

        {/* Inline How-to-Play Dialog (contained inside 406px workspace -> 0.0000 CLS) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dead-level-info-title"
            data-testid="dead-level-info-modal"
            className="absolute inset-2 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-[var(--dl-ink)] bg-[var(--dl-paper-hi)] p-3 text-[var(--dl-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="dead-level-info-title" className="font-mono text-sm font-extrabold tracking-wide sm:text-base">
                HOW TO PLAY · DEAD LEVEL
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close guide"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--dl-line-hi)] bg-[var(--dl-paper)] text-base font-bold text-[var(--dl-ink)] hover:bg-[var(--dl-paper-lo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--dl-ink-2)]">
              <p className="rounded-lg border border-[var(--dl-line)] bg-[var(--dl-paper)] px-2.5 py-2">
                <strong className="font-mono text-[var(--dl-ink)]">BALANCE THE 200 mm BEAM</strong> — Drag across the
                rail or press <strong className="font-mono text-[var(--dl-ink)]">◀ / ▶</strong> (or ArrowLeft /
                ArrowRight; hold <strong className="font-mono">Shift</strong> for 0.4 mm fine steps), then press{' '}
                <strong className="font-mono text-[var(--dl-ink)]">RELEASE</strong> (Enter / Space).
              </p>
              <p className="rounded-lg border border-[var(--dl-line)] bg-[var(--dl-paper)] px-2.5 py-2">
                <strong className="font-mono text-[var(--dl-ink)]">MATERIAL DENSITIES</strong> — Cork &amp; Clay weigh{' '}
                <strong className="font-mono">1×</strong>, Slate weighs <strong className="font-mono">2×</strong>, and
                Brushed Brass weighs <strong className="font-mono">3×</strong>. Land within ±1.5 mm for a locked{' '}
                <strong className="font-mono text-[var(--dl-emerald-ink)]">DEAD LEVEL</strong> 0.0° balance.
              </p>
              <p className="rounded-lg border border-[var(--dl-line)] bg-[var(--dl-paper)] px-2.5 py-2">
                <strong className="font-mono text-[var(--dl-ink)]">5 DAILY ROUNDS</strong> — I Pure Form · II
                Cantilever · III Alloy · IV Veil (2.8s memorize before linen veil drops) · V Counter (pinned fulcrum,
                slide the underslung 3× brass poise weight).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--dl-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--dl-paper-hi)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brass)]"
            >
              BACK TO BENCH
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
