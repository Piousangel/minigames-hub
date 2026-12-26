'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AFTERIMAGE_PEEK_SEC,
  ROMAN,
  TOTAL_ROUNDS,
  clamp,
  dateKeyUTC,
  evaluateColorPick,
  formatShareText,
  generateDailyRounds,
  generateEndlessRound,
  hsvToRgb,
  rankForScore,
  rgbStr,
  rgbToHsv,
  type Hsv,
  type TrueHueDailyBundle,
  type TrueHueRound,
  type TrueHueRoundResult,
} from '@/lib/games/trueHue'
import {
  computeDialGeom,
  createDialCache,
  drawTrueHueDial,
  drawTrueHueStage,
  type DialCache,
  type DialGeom,
  type TrueHueParticle,
} from '@/lib/games/trueHueCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

type PlayMode = 'daily' | 'endless'
type RoundPhase = 'mixing' | 'revealed'
type DragZone = 'ring' | 'sv' | null

interface ProceduralAudio {
  playDragPing: (hueDeg: number) => void
  playShutterClick: () => void
  playRevealSound: (score: number) => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createProceduralAudio(): ProceduralAudio {
  let ctx: AudioContext | null = null
  let muted = false
  let lastDragMs = 0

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

  const playTone = (
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.055,
    delay = 0,
  ) => {
    const c = ensure()
    if (!c) return
    try {
      const now = c.currentTime + delay
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, now)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
      osc.connect(gain)
      gain.connect(c.destination)
      osc.onended = () => {
        try {
          osc.disconnect()
          gain.disconnect()
        } catch {
          // ignore teardown errors
        }
      }
      osc.start(now)
      osc.stop(now + dur + 0.02)
    } catch {
      // ignore audio scheduling errors
    }
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    playDragPing(hueDeg: number) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (now - lastDragMs < 85) return
      lastDragMs = now
      const pent = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]
      const idx = Math.floor((((hueDeg % 360) + 360) % 360 / 360) * pent.length) % pent.length
      playTone(pent[idx], 0.09, 'triangle', 0.026, 0)
    },
    playShutterClick() {
      playTone(175, 0.06, 'square', 0.028, 0)
      playTone(110, 0.08, 'triangle', 0.032, 0.03)
    },
    playRevealSound(score: number) {
      if (score >= 94) {
        ;[523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) =>
          playTone(f, 0.36, 'sine', 0.05, i * 0.055),
        )
      } else if (score >= 82) {
        ;[440, 554.37, 659.25].forEach((f, i) => playTone(f, 0.26, 'triangle', 0.045, i * 0.06))
      } else {
        playTone(329.63, 0.16, 'triangle', 0.04, 0)
        playTone(261.63, 0.22, 'sine', 0.038, 0.09)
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

function isFocusedInteractiveControl(dialCanvas: HTMLCanvasElement | null): boolean {
  if (typeof document === 'undefined') return false
  const active = document.activeElement
  if (!active || active === document.body || active === dialCanvas) return false
  return active.closest('button, a, input, textarea, select, [role="button"]') !== null
}

export function GameTrueHue() {
  const { reduced } = useReducedMotion()
  const [daily, setDaily] = useState<TrueHueDailyBundle | null>(null)
  const [mode, setMode] = useState<PlayMode>('daily')
  const [dailyIndex, setDailyIndex] = useState(0)
  const [dailyResults, setDailyResults] = useState<TrueHueRoundResult[]>([])
  const [dailyComplete, setDailyComplete] = useState(false)
  const [endlessIdx, setEndlessIdx] = useState(0)
  const [endlessRound, setEndlessRound] = useState<TrueHueRound | null>(null)
  const [endlessHistory, setEndlessHistory] = useState<TrueHueRoundResult[]>([])
  const [phase, setPhase] = useState<RoundPhase>('mixing')
  const [pickHsv, setPickHsv] = useState<Hsv>({ h: 180, s: 0.6, v: 0.75 })
  const [peekRemaining, setPeekRemaining] = useState(0)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const dialWrapRef = useRef<HTMLDivElement | null>(null)
  const dialCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<ProceduralAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)

  const engineRef = useRef<{
    mode: PlayMode
    daily: TrueHueDailyBundle | null
    dailyIndex: number
    dailyComplete: boolean
    dailyResultsCount: number
    endlessRound: TrueHueRound | null
    phase: RoundPhase
    pickHsv: Hsv
    lastResult: TrueHueRoundResult | null
    roundElapsed: number
    revealElapsed: number
    shutterPlayed: boolean
    particles: TrueHueParticle[]
    dragZone: DragZone
    dragPointerId: number | null
    stageW: number
    stageH: number
    dialW: number
    dialH: number
    dialGeom: DialGeom
    dialCache: DialCache
    lastFrameMs: number
    reduced: boolean
  }>({
    mode: 'daily',
    daily: null,
    dailyIndex: 0,
    dailyComplete: false,
    dailyResultsCount: 0,
    endlessRound: null,
    phase: 'mixing',
    pickHsv: { h: 180, s: 0.6, v: 0.75 },
    lastResult: null,
    roundElapsed: 0,
    revealElapsed: 0,
    shutterPlayed: false,
    particles: [],
    dragZone: null,
    dragPointerId: null,
    stageW: 360,
    stageH: 180,
    dialW: 280,
    dialH: 220,
    dialGeom: computeDialGeom(280, 220),
    dialCache: createDialCache(),
    lastFrameMs: 0,
    reduced: false,
  })

  engineRef.current.reduced = reduced

  const currentRound = (): TrueHueRound | null => {
    const e = engineRef.current
    if (e.mode === 'daily') return e.daily ? e.daily.rounds[Math.min(TOTAL_ROUNDS - 1, e.dailyIndex)] : null
    return e.endlessRound
  }

  const isAfterimagePeekingNow = useCallback((): boolean => {
    const e = engineRef.current
    const r = e.mode === 'daily' ? (e.daily ? e.daily.rounds[Math.min(TOTAL_ROUNDS - 1, e.dailyIndex)] : null) : e.endlessRound
    return !!(
      r &&
      r.twistId === 'afterimage' &&
      e.phase === 'mixing' &&
      e.roundElapsed < (r.meta.peekSec ?? AFTERIMAGE_PEEK_SEC)
    )
  }, [])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2000)
  }, [])

  const initRoundState = useCallback((round: TrueHueRound, restored?: TrueHueRoundResult | null) => {
    const e = engineRef.current
    e.roundElapsed = 0
    e.revealElapsed = restored ? 1.5 : 0
    e.shutterPlayed = !!restored
    e.particles = []
    e.dragZone = null
    e.dragPointerId = null
    if (restored) {
      e.phase = 'revealed'
      e.lastResult = restored
      const hsv = rgbToHsv(restored.pick)
      e.pickHsv = hsv
      setPhase('revealed')
      setPickHsv(hsv)
      setPeekRemaining(0)
    } else {
      e.phase = 'mixing'
      e.lastResult = null
      const start = { h: round.startHsv.h, s: round.startHsv.s, v: round.startHsv.v }
      e.pickHsv = start
      setPhase('mixing')
      setPickHsv(start)
      setPeekRemaining(round.twistId === 'afterimage' ? (round.meta.peekSec ?? AFTERIMAGE_PEEK_SEC) : 0)
    }
  }, [])

  const spawnCelebration = useCallback((round: TrueHueRound, pick: Hsv, score: number) => {
    const e = engineRef.current
    if (e.reduced) return
    const count = score >= 94 ? 32 : score >= 82 ? 18 : 8
    const cx = e.stageW * 0.5
    const cy = e.stageH * 0.48
    const cols = [rgbStr(round.target), rgbStr(hsvToRgb(pick.h, pick.s, pick.v)), 'gold', 'white']
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35
      const sp = 68 + Math.random() * 175
      e.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 36,
        size: 4 + Math.random() * 4.5,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 7,
        color: cols[i % cols.length],
        life: 0.72 + Math.random() * 0.4,
        maxLife: 1.12,
      })
    }
  }, [])

  const lockCurrentRound = useCallback(() => {
    const e = engineRef.current
    if (e.mode === 'daily' && e.dailyComplete) return
    if (e.phase !== 'mixing') return
    const round = currentRound()
    if (!round) return
    if (isAfterimagePeekingNow()) return

    const pick = hsvToRgb(e.pickHsv.h, e.pickHsv.s, e.pickHsv.v)
    const res = evaluateColorPick(round, pick)
    e.phase = 'revealed'
    e.revealElapsed = 0
    e.lastResult = res
    e.dragZone = null
    setPhase('revealed')
    setPeekRemaining(0)

    if (e.mode === 'daily') {
      const nextCount = e.dailyIndex + 1
      e.dailyResultsCount = Math.max(e.dailyResultsCount, nextCount)
      setDailyResults((prev) => {
        const next = prev.slice()
        next[e.dailyIndex] = res
        return next
      })
      if (e.dailyIndex === 0) sendHit('true-hue', 'play')
      if (e.dailyIndex >= TOTAL_ROUNDS - 1) {
        e.dailyComplete = true
        setDailyComplete(true)
        sendHit('true-hue', 'finish')
      }
    } else {
      setEndlessHistory((prev) => [...prev, res])
    }

    if (round.twistId === 'lamp') audioRef.current?.playShutterClick()
    audioRef.current?.playRevealSound(res.score)
    spawnCelebration(round, e.pickHsv, res.score)
  }, [isAfterimagePeekingNow, spawnCelebration])

  const advanceNext = useCallback(() => {
    const e = engineRef.current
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
      if (e.daily) initRoundState(e.daily.rounds[nextIdx], null)
    } else {
      const nextIdx = endlessIdx + 1
      const dayKey = e.daily?.dayKey ?? dateKeyUTC()
      const nextRound = generateEndlessRound(dayKey, nextIdx)
      e.endlessRound = nextRound
      setEndlessIdx(nextIdx)
      setEndlessRound(nextRound)
      initRoundState(nextRound, null)
    }
  }, [endlessIdx, initRoundState])

  const handlePrimaryAction = useCallback(() => {
    const e = engineRef.current
    if (e.mode === 'daily' && e.dailyComplete) {
      setUtcCountdown(formatUtcCountdown())
      setCopyStatus('idle')
      setShowScorecard(true)
      return
    }
    if (e.phase === 'mixing') {
      lockCurrentRound()
    } else {
      advanceNext()
    }
  }, [advanceNext, lockCurrentRound])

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
          initRoundState(e.daily.rounds[TOTAL_ROUNDS - 1], dailyResults[TOTAL_ROUNDS - 1])
          setUtcCountdown(formatUtcCountdown())
          setShowScorecard(true)
        } else {
          const idx = Math.min(TOTAL_ROUNDS - 1, dailyResults.length)
          e.dailyIndex = idx
          setDailyIndex(idx)
          initRoundState(e.daily.rounds[idx], null)
        }
      } else {
        const dayKey = e.daily?.dayKey ?? dateKeyUTC()
        const round = e.endlessRound ?? generateEndlessRound(dayKey, endlessIdx)
        e.endlessRound = round
        if (!endlessRound) setEndlessRound(round)
        initRoundState(round, null)
      }
    },
    [dailyResults, endlessIdx, endlessRound, initRoundState],
  )

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      showToast(next ? 'Audio muted' : 'Audio enabled')
      return next
    })
  }, [showToast])

  // Client-only UTC bootstrap (SSR-safe, zero browser storage writes)
  useEffect(() => {
    const bundle = generateDailyRounds(dateKeyUTC())
    engineRef.current.daily = bundle
    setDaily(bundle)
    setUtcCountdown(formatUtcCountdown())
    audioRef.current = createProceduralAudio()
    initRoundState(bundle.rounds[0], null)
    return () => {
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      audioRef.current?.dispose()
      audioRef.current = null
    }
  }, [initRoundState])

  // UTC countdown tick while scorecard is open
  useEffect(() => {
    if (!showScorecard) return
    setUtcCountdown(formatUtcCountdown())
    const id = window.setInterval(() => setUtcCountdown(formatUtcCountdown()), 1000)
    return () => window.clearInterval(id)
  }, [showScorecard])

  // Focus fallback textarea when clipboard fails
  useEffect(() => {
    if (copyStatus === 'fallback' && fallbackRef.current) {
      fallbackRef.current.focus()
      fallbackRef.current.select()
    }
  }, [copyStatus])

  // Canvas resize + DPR + 60fps loop
  useEffect(() => {
    if (!daily) return
    const stageWrap = stageWrapRef.current
    const stageCanvas = stageCanvasRef.current
    const dialWrap = dialWrapRef.current
    const dialCanvas = dialCanvasRef.current
    if (!stageWrap || !stageCanvas || !dialWrap || !dialCanvas) return
    const sCtx = stageCanvas.getContext('2d')
    const dCtx = dialCanvas.getContext('2d')
    if (!sCtx || !dCtx) return

    const syncSizes = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const sr = stageWrap.getBoundingClientRect()
      const sw = Math.max(220, Math.floor(sr.width))
      const sh = Math.max(120, Math.floor(sr.height))
      stageCanvas.width = Math.floor(sw * dpr)
      stageCanvas.height = Math.floor(sh * dpr)

      const dr = dialWrap.getBoundingClientRect()
      const dw = Math.max(200, Math.floor(dr.width))
      const dh = Math.max(140, Math.floor(dr.height))
      dialCanvas.width = Math.floor(dw * dpr)
      dialCanvas.height = Math.floor(dh * dpr)

      const e = engineRef.current
      e.stageW = sw
      e.stageH = sh
      e.dialW = dw
      e.dialH = dh
      e.dialGeom = computeDialGeom(dw, dh)
    }

    syncSizes()
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncSizes)
      ro.observe(stageWrap)
      ro.observe(dialWrap)
    }
    window.addEventListener('resize', syncSizes)

    let rafId = 0
    let lastShownTenths = -1
    engineRef.current.lastFrameMs = performance.now()

    const tick = (now: number) => {
      const e = engineRef.current
      const dt = Math.min(0.05, Math.max(0.001, (now - e.lastFrameMs) / 1000))
      e.lastFrameMs = now

      const round = currentRound()
      if (e.phase === 'mixing') {
        const prevElapsed = e.roundElapsed
        e.roundElapsed += dt
        if (round && round.twistId === 'afterimage') {
          const peek = round.meta.peekSec ?? AFTERIMAGE_PEEK_SEC
          if (prevElapsed < peek && e.roundElapsed >= peek && !e.shutterPlayed) {
            e.shutterPlayed = true
            audioRef.current?.playShutterClick()
          }
          const remain = Math.max(0, peek - e.roundElapsed)
          const tenths = Math.ceil(remain * 10)
          if (tenths !== lastShownTenths) {
            lastShownTenths = tenths
            setPeekRemaining(remain > 0 ? tenths / 10 : 0)
          }
        } else if (lastShownTenths !== 0) {
          lastShownTenths = 0
          setPeekRemaining(0)
        }
      } else {
        e.revealElapsed += dt
      }

      for (let i = e.particles.length - 1; i >= 0; i--) {
        const pt = e.particles[i]
        pt.x += pt.vx * dt
        pt.y += pt.vy * dt
        pt.vy += 320 * dt
        pt.rot += pt.vr * dt
        pt.life -= dt
        if (pt.life <= 0) e.particles.splice(i, 1)
      }

      const peeking = isAfterimagePeekingNow()
      const sDpr = stageCanvas.width / e.stageW
      drawTrueHueStage({
        ctx: sCtx,
        w: e.stageW,
        h: e.stageH,
        dpr: sDpr,
        round,
        pickHsv: e.pickHsv,
        phase: e.phase,
        roundElapsed: e.roundElapsed,
        revealElapsed: e.revealElapsed,
        lastResult: e.lastResult,
        particles: e.particles,
        reducedMotion: e.reduced,
        isPeeking: peeking,
      })

      const dDpr = dialCanvas.width / e.dialW
      drawTrueHueDial({
        ctx: dCtx,
        w: e.dialW,
        h: e.dialH,
        dpr: dDpr,
        geom: e.dialGeom,
        cache: e.dialCache,
        pickHsv: e.pickHsv,
        phase: e.phase,
        round,
        isPeeking: peeking,
      })

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', syncSizes)
      ro?.disconnect()
    }
  }, [daily, isAfterimagePeekingNow])

  // Keyboard controls with strict activeElement isolation & Afterimage peek lock
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (isTypingTarget(ev.target)) return
      if (ev.key === 'Escape') {
        if (showScorecard) setShowScorecard(false)
        if (showInfo) setShowInfo(false)
        return
      }
      if (showScorecard || showInfo) return

      // Strict activeElement isolation: never hijack keys when focus sits on Mute/Mode/Info/Reset/Link controls
      if (isFocusedInteractiveControl(dialCanvasRef.current)) return

      if (ev.key === 'm' || ev.key === 'M') {
        toggleMute()
        return
      }
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault()
        handlePrimaryAction()
        return
      }

      const e = engineRef.current
      if (e.phase !== 'mixing') return
      if (e.mode === 'daily' && e.dailyComplete) return
      if (isAfterimagePeekingNow()) return

      const hueStep = ev.shiftKey ? 1 : 4
      const svStep = ev.shiftKey ? 0.01 : 0.04
      let changed = false
      const next = { ...e.pickHsv }

      if (ev.key === 'ArrowLeft') {
        ev.preventDefault()
        next.h = (next.h - hueStep + 360) % 360
        changed = true
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault()
        next.h = (next.h + hueStep) % 360
        changed = true
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault()
        next.v = clamp(next.v + svStep, 0, 1)
        changed = true
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault()
        next.v = clamp(next.v - svStep, 0, 1)
        changed = true
      } else if (ev.key === '[') {
        ev.preventDefault()
        next.s = clamp(next.s - svStep, 0, 1)
        changed = true
      } else if (ev.key === ']') {
        ev.preventDefault()
        next.s = clamp(next.s + svStep, 0, 1)
        changed = true
      }

      if (changed) {
        e.pickHsv = next
        setPickHsv(next)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlePrimaryAction, isAfterimagePeekingNow, showInfo, showScorecard, toggleMute])

  // Pointer drag interaction on Chromatic Dial canvas
  const applyDialPointer = (px: number, py: number, isDown: boolean) => {
    const e = engineRef.current
    if (e.phase !== 'mixing') return
    if (e.mode === 'daily' && e.dailyComplete) return
    if (isAfterimagePeekingNow()) return

    const g = e.dialGeom
    const dx = px - g.cx
    const dy = py - g.cy
    const dist = Math.hypot(dx, dy)

    if (isDown) {
      if (dist >= g.rIn - 6 && dist <= g.rOut + 18) {
        e.dragZone = 'ring'
      } else if (
        px >= g.sqX - 10 &&
        px <= g.sqX + g.sqS + 10 &&
        py >= g.sqY - 10 &&
        py <= g.sqY + g.sqS + 10
      ) {
        e.dragZone = 'sv'
      } else {
        e.dragZone = null
        return
      }
    }

    if (e.dragZone === 'ring') {
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI
      const next = { ...e.pickHsv, h: (deg + 360) % 360 }
      e.pickHsv = next
      setPickHsv(next)
      audioRef.current?.playDragPing(next.h)
    } else if (e.dragZone === 'sv') {
      const next = {
        ...e.pickHsv,
        s: clamp((px - g.sqX) / g.sqS, 0, 1),
        v: clamp(1 - (py - g.sqY) / g.sqS, 0, 1),
      }
      e.pickHsv = next
      setPickHsv(next)
    }
  }

  const handleDialPointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (showScorecard || showInfo) return
    if (ev.button !== undefined && ev.button !== 0) return
    ev.preventDefault()
    const rect = ev.currentTarget.getBoundingClientRect()
    engineRef.current.dragPointerId = ev.pointerId
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic events without pointer capture
    }
    applyDialPointer(ev.clientX - rect.left, ev.clientY - rect.top, true)
  }

  const handleDialPointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engineRef.current
    if (!e.dragZone || e.dragPointerId !== ev.pointerId) return
    ev.preventDefault()
    const rect = ev.currentTarget.getBoundingClientRect()
    applyDialPointer(ev.clientX - rect.left, ev.clientY - rect.top, false)
  }

  const handleDialPointerEnd = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engineRef.current
    if (e.dragPointerId !== ev.pointerId) return
    e.dragZone = null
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
      sendHit('true-hue', 'share_copy')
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
        data-testid="true-hue-root"
        data-true-hue
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60"
          aria-hidden="true"
        />
      </div>
    )
  }

  const activeRound = mode === 'daily' ? daily.rounds[Math.min(TOTAL_ROUNDS - 1, dailyIndex)] : endlessRound
  const isPeeking = phase === 'mixing' && activeRound?.twistId === 'afterimage' && peekRemaining > 0
  const pickRgb = hsvToRgb(pickHsv.h, pickHsv.s, pickHsv.v)
  const dailyAvg =
    dailyResults.length > 0
      ? Math.round((dailyResults.reduce((s, r) => s + r.score, 0) / dailyResults.length) * 10) / 10
      : 0
  const dailyRank = rankForScore(dailyAvg)
  const endlessBest =
    endlessHistory.length > 0 ? Math.max(...endlessHistory.map((r) => r.score)).toFixed(1) : '—'

  const actionLabel =
    mode === 'daily' && dailyComplete
      ? 'VIEW DAILY REPORT'
      : phase === 'mixing'
        ? isPeeking
          ? `MEMORIZE ${peekRemaining.toFixed(1)}s`
          : 'LOCK COLOR'
        : mode === 'daily' && dailyIndex >= TOTAL_ROUNDS - 1
          ? 'VIEW DAILY REPORT'
          : 'NEXT ROUND →'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="true-hue-root"
      data-true-hue
      data-phase={phase}
      data-peeking={String(isPeeking)}
      data-twist={activeRound?.twistId ?? 'pure'}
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
            data-testid="true-hue-mode-daily"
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
            data-testid="true-hue-mode-endless"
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
          data-testid="true-hue-tag"
        >
          {mode === 'daily' ? `DAILY #${daily.dayNumber}` : `BEST ${endlessBest}%`}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowScorecard(false)
              setShowInfo((v) => !v)
            }}
            aria-label="How to play True Hue"
            aria-expanded={showInfo}
            data-testid="true-hue-info"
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
            data-testid="true-hue-mute"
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

      {/* Row 2: 5-Round Split-Swatch Progress Pips + Active Twist Badge (fixed 32px) */}
      <div className="mt-1.5 flex h-8 items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1" aria-label="Round progress" data-testid="true-hue-pips">
          {mode === 'daily'
            ? ROMAN.map((rom, i) => {
                const res = dailyResults[i]
                const isActive = !res && i === dailyIndex
                return (
                  <span
                    key={rom}
                    className={`relative grid h-6 w-7 place-items-center overflow-hidden rounded-md border font-mono text-[10px] font-extrabold ${
                      res
                        ? 'border-garden-ink/60 text-white'
                        : isActive
                          ? 'border-2 border-garden-ink bg-garden-paper text-garden-ink'
                          : 'border-garden-ink/30 bg-garden-paper/70 text-garden-ink-soft'
                    }`}
                  >
                    {res ? (
                      <span className="absolute inset-0 flex" aria-label={`Round ${rom} scored ${res.score.toFixed(1)}%`}>
                        <span className="flex-1" style={{ backgroundColor: rgbStr(res.target) }} />
                        <span className="flex-1" style={{ backgroundColor: rgbStr(res.pick) }} />
                      </span>
                    ) : (
                      rom
                    )}
                  </span>
                )
              })
            : Array.from({ length: 5 }, (_, i) => {
                const keep = phase === 'mixing' ? 4 : 5
                const recent = endlessHistory.slice(-keep)
                const startNum = Math.max(1, endlessHistory.length - recent.length + 1)
                const res = recent[i]
                const isActive = !res && i === recent.length
                return (
                  <span
                    key={i}
                    className={`relative grid h-6 w-7 place-items-center overflow-hidden rounded-md border font-mono text-[10px] font-extrabold ${
                      res
                        ? 'border-garden-ink/60 text-white'
                        : isActive
                          ? 'border-2 border-garden-ink bg-garden-paper text-garden-ink'
                          : 'border-garden-ink/30 bg-garden-paper/70 text-garden-ink-soft'
                    }`}
                  >
                    {res ? (
                      <span className="absolute inset-0 flex">
                        <span className="flex-1" style={{ backgroundColor: rgbStr(res.target) }} />
                        <span className="flex-1" style={{ backgroundColor: rgbStr(res.pick) }} />
                      </span>
                    ) : (
                      String(startNum + i)
                    )}
                  </span>
                )
              })}
        </div>

        <div
          className="min-w-0 truncate text-right font-mono text-[11px] font-extrabold uppercase tracking-wider text-garden-ink-soft"
          data-testid="true-hue-twist"
        >
          {activeRound
            ? `${mode === 'daily' ? activeRound.roman : `#${endlessIdx + 1}`} · ${activeRound.twistName}`
            : 'I · PURE SWATCH'}
        </div>
      </div>

      {/* Main D65 Darkroom Workspace (fixed 406px mobile & desktop -> total 500px exact) */}
      <div
        className="relative mt-2 flex h-[406px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--th-bg)] text-[var(--th-ink)] sm:grid sm:grid-cols-[1.12fr_0.88fr]"
        data-testid="true-hue-workspace"
      >
        {/* Left/Top: Specimen Stage Canvas */}
        <div
          ref={stageWrapRef}
          className="relative h-[146px] w-full shrink-0 border-b border-[var(--th-line)] sm:h-full sm:border-r sm:border-b-0"
        >
          <canvas
            ref={stageCanvasRef}
            aria-label="True Hue color specimen comparison stage showing target swatch and your live color mix"
            data-testid="true-hue-stage-canvas"
            className="block h-full w-full"
          />
        </div>

        {/* Right/Bottom: Chromatic Dial + Action Footer */}
        <div className="flex min-h-0 flex-1 flex-col bg-[var(--th-panel)]">
          <div ref={dialWrapRef} className="relative min-h-0 flex-1 w-full touch-none">
            <canvas
              ref={dialCanvasRef}
              tabIndex={0}
              role="application"
              aria-label="True Hue chromatic dial. Drag the outer ring for hue and inner square for saturation and lightness, or use Arrow keys (Shift for fine) and bracket keys, then press Enter to lock."
              onPointerDown={handleDialPointerDown}
              onPointerMove={handleDialPointerMove}
              onPointerUp={handleDialPointerEnd}
              onPointerCancel={handleDialPointerEnd}
              data-testid="true-hue-dial-canvas"
              className="block h-full w-full cursor-crosshair touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--th-gold)]"
            />
          </div>

          <div className="flex h-[72px] shrink-0 flex-col justify-center gap-1 border-t border-[var(--th-line)] bg-[var(--th-foot)] px-2.5 py-1.5 sm:h-[84px] sm:gap-1.5 sm:px-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="h-4 w-4 shrink-0 rounded border border-white/25"
                  style={{ backgroundColor: isPeeking ? 'var(--th-panel2)' : rgbStr(pickRgb) }}
                  aria-hidden="true"
                />
                <span
                  className="truncate font-mono text-[11px] font-semibold text-[var(--th-ink-soft)]"
                  data-testid="true-hue-hsv"
                >
                  H {Math.round(pickHsv.h)}° · S {Math.round(pickHsv.s * 100)}% · V {Math.round(pickHsv.v * 100)}%
                </span>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--th-gold)]">
                OKLab
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isPeeking}
                onClick={handlePrimaryAction}
                data-testid="true-hue-action"
                className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-xs font-extrabold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-gold)] disabled:cursor-not-allowed disabled:opacity-45 ${
                  phase === 'mixing' && !isPeeking
                    ? 'bg-[var(--th-gold)] text-[var(--th-gold-ink)] hover:bg-[var(--th-gold-hi)]'
                    : 'bg-[var(--th-ink)] text-[var(--th-bg)] hover:bg-white'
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
                  data-testid="true-hue-results-btn"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-[var(--th-line-hi)] bg-[var(--th-panel2)] px-3 text-xs font-bold text-[var(--th-ink)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-gold)]"
                >
                  REPORT
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Toast overlay */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-2.5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--th-line-hi)] bg-[var(--th-toast)] px-3.5 py-1 text-xs font-bold text-white shadow-lg"
          >
            {toast}
          </div>
        )}

        {/* Inline Daily Report Dialog (contained inside 406px workspace -> 0.0000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="true-hue-report-title"
            data-testid="true-hue-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-[var(--th-line-hi)] bg-[var(--th-panel)] p-2.5 text-[var(--th-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--th-muted)]">
                  DAILY #{daily.dayNumber} · {daily.dayKey} · {utcCountdown} UTC
                </p>
                <h2 id="true-hue-report-title" className="text-sm leading-tight font-extrabold text-[var(--th-ink)] sm:text-base">
                  Daily Lab Report
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close daily report"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--th-line-hi)] bg-[var(--th-panel2)] text-base font-bold text-[var(--th-ink)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--th-line)] bg-[var(--th-hero)] px-2.5 py-1.5">
              <div>
                <p className="font-mono text-xl leading-none font-black text-white sm:text-2xl" data-testid="true-hue-daily-avg">
                  {dailyAvg.toFixed(1)}%
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-semibold text-[var(--th-muted)]">
                  OKLab Mean · {dailyRank.title}
                </p>
              </div>
              <span
                style={{ borderColor: dailyRank.color, color: dailyRank.color }}
                className="grid h-10 min-w-12 place-items-center rounded-xl border-2 bg-[var(--th-panel)] px-2 font-mono text-base font-black"
              >
                {dailyRank.grade}
              </span>
            </div>

            <ul className="mt-1.5 space-y-1">
              {dailyResults.map((rec, i) => {
                const rrk = rankForScore(rec.score)
                return (
                  <li
                    key={`${rec.twistId}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--th-line)] bg-[var(--th-row)] px-2 py-1 text-xs"
                  >
                    <span className="flex h-5 w-11 shrink-0 overflow-hidden rounded border border-white/15">
                      <span className="flex-1" style={{ backgroundColor: rgbStr(rec.target) }} />
                      <span className="flex-1" style={{ backgroundColor: rgbStr(rec.pick) }} />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-[var(--th-ink-soft)]">
                      {ROMAN[i]} · {rec.twistName}
                    </span>
                    <span style={{ color: rrk.color }} className="shrink-0 font-mono text-xs font-extrabold">
                      {rec.score.toFixed(1)}%
                    </span>
                  </li>
                )
              })}
            </ul>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="true-hue-copy-result"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--th-gold)] px-2.5 text-xs font-extrabold tracking-wide text-[var(--th-gold-ink)] hover:bg-[var(--th-gold-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {copyStatus === 'copied' ? 'COPIED ✓' : 'COPY RESULT'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('endless')}
                data-testid="true-hue-go-endless"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--th-line-hi)] bg-[var(--th-panel2)] px-2.5 text-xs font-extrabold tracking-wide text-[var(--th-ink)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-gold)]"
              >
                ENDLESS →
              </button>
            </div>

            {copyStatus === 'fallback' && (
              <div className="mt-2" data-testid="true-hue-copy-fallback">
                <textarea
                  ref={fallbackRef}
                  readOnly
                  value={shareGridText}
                  aria-label="Shareable True Hue result grid"
                  className="h-24 w-full resize-none rounded-lg border border-[var(--th-line-hi)] bg-[var(--th-code)] p-2 font-mono text-[11px] text-[var(--th-ink-soft)] select-text"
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
            aria-labelledby="true-hue-info-title"
            data-testid="true-hue-info-modal"
            className="absolute inset-2 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-[var(--th-line-hi)] bg-[var(--th-panel)] p-3 text-[var(--th-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="true-hue-info-title" className="text-base font-extrabold tracking-wide text-[var(--th-ink)]">
                HOW TO PLAY · TRUE HUE
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close guide"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--th-line-hi)] bg-[var(--th-panel2)] text-base font-bold text-[var(--th-ink)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--th-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--th-ink-soft)]">
              <p className="rounded-lg border border-[var(--th-line)] bg-[var(--th-row)] px-2.5 py-2">
                Drag the outer <strong className="font-mono text-[var(--th-gold)]">HUE RING</strong> and inner{' '}
                <strong className="font-mono text-[var(--th-gold)]">CHROMA / LIGHT</strong> field to match the target
                pigment, then press <strong className="font-mono text-[var(--th-gold)]">LOCK COLOR</strong>.
              </p>
              <p className="rounded-lg border border-[var(--th-line)] bg-[var(--th-row)] px-2.5 py-2">
                <strong className="font-mono text-[var(--th-gold)]">KEYBOARD</strong> — Arrow Left/Right tunes Hue, Arrow
                Up/Down tunes Lightness, <strong className="font-mono">[ / ]</strong> tunes Saturation (hold{' '}
                <strong className="font-mono">Shift</strong> for 1°/1% fine control), Enter locks, M mutes.
              </p>
              <p className="rounded-lg border border-[var(--th-line)] bg-[var(--th-row)] px-2.5 py-2">
                <strong className="font-mono text-[var(--th-gold)]">5 DAILY ROUNDS</strong> — I Pure Swatch · II Afterimage
                (1.8s memorize peek before darkroom shutter) · III Albers Trap (ignore deceptive surround) · IV
                Pigment Mix (OKLab ratio blend) · V Gel Lamp (true daylight color under studio gel).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--th-gold)] px-3 text-xs font-extrabold tracking-wide text-[var(--th-gold-ink)] hover:bg-[var(--th-gold-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              START MIXING
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
