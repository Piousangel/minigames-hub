'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ROUND_META,
  dateKeyUTC,
  evaluateSlice,
  formatShareText,
  generateDailyRounds,
  generateEndlessRound,
  getRank,
  getWorldBodies,
  type DailyBundle,
  type HalveRound,
  type RoundScoreRecord,
  type SliceBody,
  type ValidSliceResult,
  type Vec2,
} from '@/lib/games/halveIt'
import {
  keyboardAimEndpoints,
  renderHalveItStage,
  screenToWorld,
  worldToScreen,
  type HalveDragState,
  type HalveParticle,
  type KeyboardAimState,
  type StageMetrics,
} from '@/lib/games/halveItCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

type PlayMode = 'daily' | 'endless'
type RoundPhase = 'aim' | 'sliced'

interface ProceduralAudio {
  startDrag: () => void
  updateDrag: (ratio: number) => void
  stopDrag: () => void
  playMiss: () => void
  playSlice: (score: number, heavy: boolean) => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createProceduralAudio(): ProceduralAudio {
  let ctx: AudioContext | null = null
  let muted = false
  let dragOsc: OscillatorNode | null = null
  let dragGain: GainNode | null = null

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

  const stopDrag = () => {
    if (dragGain && ctx) {
      try {
        dragGain.gain.cancelScheduledValues(ctx.currentTime)
        dragGain.gain.setTargetAtTime(1e-4, ctx.currentTime, 0.02)
      } catch {
        // ignore audio teardown errors
      }
    }
    if (dragOsc) {
      const osc = dragOsc
      window.setTimeout(() => {
        try {
          osc.stop()
          osc.disconnect()
        } catch {
          // ignore
        }
      }, 90)
    }
    dragOsc = null
    dragGain = null
  }

  return {
    setMuted(next: boolean) {
      muted = next
      if (muted) stopDrag()
    },
    startDrag() {
      const c = ensure()
      if (!c) return
      stopDrag()
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = 'triangle'
      o.frequency.setValueAtTime(190, c.currentTime)
      g.gain.setValueAtTime(1e-4, c.currentTime)
      g.gain.exponentialRampToValueAtTime(0.028, c.currentTime + 0.08)
      o.connect(g)
      g.connect(c.destination)
      o.start()
      dragOsc = o
      dragGain = g
    },
    updateDrag(ratio: number) {
      if (dragOsc && ctx && !muted) {
        dragOsc.frequency.setTargetAtTime(185 + Math.min(1, Math.max(0, ratio)) * 210, ctx.currentTime, 0.03)
      }
    },
    stopDrag,
    playMiss() {
      const c = ensure()
      if (!c) return
      const t = c.currentTime
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = 'sine'
      o.frequency.setValueAtTime(220, t)
      o.frequency.exponentialRampToValueAtTime(135, t + 0.09)
      g.gain.setValueAtTime(0.08, t)
      g.gain.exponentialRampToValueAtTime(1e-4, t + 0.1)
      o.connect(g)
      g.connect(c.destination)
      o.start(t)
      o.stop(t + 0.11)
    },
    playSlice(score: number, heavy: boolean) {
      const c = ensure()
      if (!c) return
      const t = c.currentTime
      const bl = Math.floor(c.sampleRate * 0.055)
      const buf = c.createBuffer(1, bl, c.sampleRate)
      const ch = buf.getChannelData(0)
      for (let i = 0; i < bl; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bl * 0.35))
      }
      const src = c.createBufferSource()
      src.buffer = buf
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = heavy ? 1100 : 1950
      bp.Q.value = 1.4
      const ng = c.createGain()
      ng.gain.setValueAtTime(0.18, t)
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.055)
      src.connect(bp)
      bp.connect(ng)
      ng.connect(c.destination)
      src.start(t)

      const sub = c.createOscillator()
      const sg = c.createGain()
      sub.type = 'sine'
      sub.frequency.setValueAtTime(heavy ? 115 : 155, t)
      sub.frequency.exponentialRampToValueAtTime(heavy ? 40 : 54, t + 0.14)
      sg.gain.setValueAtTime(heavy ? 0.22 : 0.14, t)
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
      sub.connect(sg)
      sg.connect(c.destination)
      sub.start(t)
      sub.stop(t + 0.16)

      const notes =
        score >= 98.5
          ? [523.25, 659.25, 783.99, 987.77, 1174.66]
          : score >= 96
            ? [523.25, 659.25, 783.99, 1046.5]
            : score >= 91.5
              ? [440, 554.37, 659.25]
              : score >= 84
                ? [392, 493.88]
                : [329.63, 261.63]
      notes.forEach((f, i) => {
        const o = c.createOscillator()
        const g = c.createGain()
        const st = t + 0.065 + i * 0.052
        o.type = score >= 96 ? 'triangle' : 'sine'
        o.frequency.setValueAtTime(f, st)
        g.gain.setValueAtTime(1e-4, st)
        g.gain.linearRampToValueAtTime(0.095, st + 0.015)
        g.gain.exponentialRampToValueAtTime(8e-4, st + 0.42)
        o.connect(g)
        g.connect(c.destination)
        o.start(st)
        o.stop(st + 0.44)
      })
    },
    dispose() {
      stopDrag()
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

function isFocusedInteractiveControl(canvas: HTMLCanvasElement | null): boolean {
  if (typeof document === 'undefined') return false
  const active = document.activeElement
  if (!active || active === document.body || active === canvas) return false
  return active.closest('button, a, input, textarea, select, [role="button"]') !== null
}

export function GameHalveIt() {
  const { reduced } = useReducedMotion()
  const [daily, setDaily] = useState<DailyBundle | null>(null)
  const [mode, setMode] = useState<PlayMode>('daily')
  const [dailyIndex, setDailyIndex] = useState(0)
  const [dailyResults, setDailyResults] = useState<RoundScoreRecord[]>([])
  const [dailyComplete, setDailyComplete] = useState(false)
  const [endlessSeed, setEndlessSeed] = useState(1)
  const [endlessRound, setEndlessRound] = useState<HalveRound | null>(null)
  const [endlessScores, setEndlessScores] = useState<number[]>([])
  const [phase, setPhase] = useState<RoundPhase>('aim')
  const [lastSlice, setLastSlice] = useState<ValidSliceResult | null>(null)
  const [muted, setMuted] = useState(false)
  const [toast, setToast] = useState('')
  const [showScorecard, setShowScorecard] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [kbAimHint, setKbAimHint] = useState<string | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<ProceduralAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)

  // Mutable animation/engine refs for smooth 60fps canvas loop without React re-renders
  const animRef = useRef<{
    mode: PlayMode
    daily: DailyBundle | null
    dailyIndex: number
    endlessRound: HalveRound | null
    phase: RoundPhase
    hasInteracted: boolean
    drag: HalveDragState | null
    keyboardAim: KeyboardAimState
    frozenBodies: SliceBody[] | null
    sliceResult: ValidSliceResult | null
    sliceElapsed: number
    hitStop: number
    shake: number
    flash: number
    particles: HalveParticle[]
    clock: number
    lastFrame: number
    metrics: StageMetrics
    reduced: boolean
  }>({
    mode: 'daily',
    daily: null,
    dailyIndex: 0,
    endlessRound: null,
    phase: 'aim',
    hasInteracted: false,
    drag: null,
    keyboardAim: { active: false, angle: -Math.PI / 4, offset: 0 },
    frozenBodies: null,
    sliceResult: null,
    sliceElapsed: 0,
    hitStop: 0,
    shake: 0,
    flash: 0,
    particles: [],
    clock: 0,
    lastFrame: 0,
    metrics: { stageW: 600, stageH: 400, unitPx: 148, centerX: 300, centerY: 206 },
    reduced: false,
  })

  animRef.current.reduced = reduced

  const currentRound = (): HalveRound | null => {
    const a = animRef.current
    if (a.mode === 'daily') return a.daily ? a.daily.rounds[Math.min(4, a.dailyIndex)] : null
    return a.endlessRound
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1900)
  }, [])

  const resetRoundVisuals = useCallback(() => {
    const a = animRef.current
    a.phase = 'aim'
    a.drag = null
    a.keyboardAim = { active: false, angle: -Math.PI / 4, offset: 0 }
    a.frozenBodies = null
    a.sliceResult = null
    a.sliceElapsed = 0
    a.hitStop = 0
    a.shake = 0
    a.flash = 0
    a.particles = []
    setPhase('aim')
    setLastSlice(null)
    setKbAimHint(null)
  }, [])

  const spawnParticles = useCallback((seams: ValidSliceResult['seams'], color: string, bars: number) => {
    const a = animRef.current
    if (!seams.length) return
    const count = a.reduced ? 8 : 14 + bars * 5
    for (let i = 0; i < count; i++) {
      const seg = seams[i % seams.length]
      const t = Math.random()
      const sp = worldToScreen(
        { x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t },
        a.metrics,
      )
      const ang = Math.random() * Math.PI * 2
      const spd = 65 + Math.random() * 190
      a.particles.push({
        x: sp.x,
        y: sp.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 26,
        size: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 9,
        life: 0.42 + Math.random() * 0.4,
        maxLife: 0.82,
        color: i % 3 === 0 ? '#F4C64E' : i % 3 === 1 ? '#FFFDF9' : color,
      })
    }
  }, [])

  const commitWorldSlice = useCallback(
    (w0: Vec2, w1: Vec2) => {
      const a = animRef.current
      const round = currentRound()
      if (!round || a.phase !== 'aim') return
      if (a.mode === 'daily' && dailyResults[a.dailyIndex]) return

      const bodies = getWorldBodies(round, a.clock, a.reduced)
      const res = evaluateSlice(bodies, w0, w1)
      if (!res.valid) {
        audioRef.current?.playMiss()
        showToast('Drag all the way across the shape!')
        return
      }

      a.hasInteracted = true
      a.phase = 'sliced'
      a.drag = null
      a.keyboardAim = { ...a.keyboardAim, active: false }
      a.frozenBodies = bodies
      a.sliceResult = res
      a.sliceElapsed = 0
      a.hitStop = a.reduced ? 0.02 : 0.06
      a.flash = a.reduced ? 0.25 : 0.85
      a.shake = a.reduced ? 0 : res.score >= 96 ? 6 : 4

      audioRef.current?.playSlice(
        res.score,
        bodies.some((b) => b.cores.length > 0),
      )
      spawnParticles(res.seams, round.meta.color, res.rank.bars)

      setPhase('sliced')
      setLastSlice(res)
      setKbAimHint(null)

      if (a.mode === 'daily') {
        const record: RoundScoreRecord = {
          score: res.score,
          pctPos: res.pctPos,
          pctNeg: res.pctNeg,
          slice: res,
          bodies,
        }
        setDailyResults((prev) => {
          const next = prev.slice()
          next[a.dailyIndex] = record
          return next
        })
        if (a.dailyIndex === 0) sendHit('halve-it', 'play')
        if (a.dailyIndex === 4) {
          setDailyComplete(true)
          sendHit('halve-it', 'finish')
        }
      } else {
        setEndlessScores((prev) => [...prev, res.score])
      }
    },
    [dailyResults, showToast, spawnParticles],
  )

  const advanceRound = useCallback(() => {
    const a = animRef.current
    if (a.phase !== 'sliced') return
    if (a.mode === 'daily') {
      if (a.dailyIndex < 4) {
        const nextIdx = a.dailyIndex + 1
        a.dailyIndex = nextIdx
        setDailyIndex(nextIdx)
        resetRoundVisuals()
      } else {
        setUtcCountdown(formatUtcCountdown())
        setCopyStatus('idle')
        setShowScorecard(true)
      }
    } else {
      const nextSeed = endlessSeed + 1
      const nextRound = generateEndlessRound(nextSeed)
      a.endlessRound = nextRound
      setEndlessSeed(nextSeed)
      setEndlessRound(nextRound)
      resetRoundVisuals()
    }
  }, [endlessSeed, resetRoundVisuals])

  const switchToDaily = useCallback(() => {
    const a = animRef.current
    if (a.mode === 'daily') {
      if (dailyComplete) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      }
      return
    }
    a.mode = 'daily'
    setMode('daily')
    setShowScorecard(false)
    const idx = dailyComplete ? 4 : dailyIndex
    a.dailyIndex = idx
    const existing = dailyResults[idx]
    if (existing) {
      a.phase = 'sliced'
      a.frozenBodies = existing.bodies
      a.sliceResult = existing.slice
      a.sliceElapsed = 1
      setPhase('sliced')
      setLastSlice(existing.slice)
      if (dailyComplete) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      }
    } else {
      resetRoundVisuals()
    }
  }, [dailyComplete, dailyIndex, dailyResults, resetRoundVisuals])

  const switchToEndless = useCallback(() => {
    const a = animRef.current
    const round = endlessRound ?? generateEndlessRound(endlessSeed)
    a.mode = 'endless'
    a.endlessRound = round
    setMode('endless')
    if (!endlessRound) setEndlessRound(round)
    setShowScorecard(false)
    resetRoundVisuals()
  }, [endlessRound, endlessSeed, resetRoundVisuals])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      return next
    })
  }, [])

  // Client-only UTC daily bootstrap (SSR-safe)
  useEffect(() => {
    const bundle = generateDailyRounds(dateKeyUTC())
    animRef.current.daily = bundle
    setDaily(bundle)
    setUtcCountdown(formatUtcCountdown())
    audioRef.current = createProceduralAudio()
    return () => {
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      audioRef.current?.dispose()
      audioRef.current = null
    }
  }, [])

  // Countdown tick while scorecard is open
  useEffect(() => {
    if (!showScorecard) return
    setUtcCountdown(formatUtcCountdown())
    const id = window.setInterval(() => setUtcCountdown(formatUtcCountdown()), 1000)
    return () => window.clearInterval(id)
  }, [showScorecard])

  // Focus fallback textarea when clipboard API is unavailable
  useEffect(() => {
    if (copyStatus === 'fallback' && fallbackRef.current) {
      fallbackRef.current.focus()
      fallbackRef.current.select()
    }
  }, [copyStatus])

  // Canvas resize + DPR + 60fps loop
  useEffect(() => {
    if (!daily) return
    const stageEl = stageRef.current
    const canvas = canvasRef.current
    if (!stageEl || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const syncSize = () => {
      const rect = stageEl.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const stageW = Math.max(260, Math.round(rect.width))
      const stageH = Math.max(260, Math.round(rect.height))
      canvas.width = Math.round(stageW * dpr)
      canvas.height = Math.round(stageH * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const unitPx = Math.max(88, Math.min(182, Math.min(stageW - 44, stageH - 122) * 0.48))
      animRef.current.metrics = {
        stageW,
        stageH,
        unitPx,
        centerX: stageW * 0.5,
        centerY: stageH * 0.5 + 4,
      }
    }

    syncSize()
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncSize)
      ro.observe(stageEl)
    }
    window.addEventListener('resize', syncSize)

    let rafId = 0
    animRef.current.lastFrame = performance.now()
    const tick = (now: number) => {
      const a = animRef.current
      const rawDt = Math.min(0.05, Math.max(0.001, (now - a.lastFrame) / 1000))
      a.lastFrame = now

      let dt = rawDt
      if (a.hitStop > 0) {
        a.hitStop = Math.max(0, a.hitStop - rawDt)
        dt = 0
      } else if (a.phase === 'aim') {
        a.clock += rawDt
      } else if (a.phase === 'sliced') {
        a.sliceElapsed += rawDt
      }

      if (a.flash > 0) a.flash = Math.max(0, a.flash - rawDt * 4.5)
      if (a.shake > 0) a.shake = Math.max(0, a.shake - rawDt * 24)

      for (let i = a.particles.length - 1; i >= 0; i--) {
        const p = a.particles[i]
        p.life -= dt
        if (p.life <= 0) {
          a.particles.splice(i, 1)
          continue
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += 320 * dt
        p.vx *= 0.98
        p.rot += p.vrot * dt
      }

      const round = currentRound()
      const bodies = round ? getWorldBodies(round, a.clock, a.reduced) : []

      renderHalveItStage({
        ctx,
        metrics: a.metrics,
        round,
        phase: a.phase,
        bodies,
        frozenBodies: a.frozenBodies,
        sliceResult: a.sliceResult,
        drag: a.drag,
        keyboardAim: a.keyboardAim,
        hasInteracted: a.hasInteracted,
        clock: a.clock,
        sliceElapsed: a.sliceElapsed,
        flash: a.flash,
        shake: a.shake,
        particles: a.particles,
        reducedMotion: a.reduced,
      })

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', syncSize)
      ro?.disconnect()
    }
  }, [daily])

  // Keyboard slice controls with strict activeElement isolation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        if (showScorecard) {
          setShowScorecard(false)
        } else if (animRef.current.keyboardAim.active) {
          animRef.current.keyboardAim.active = false
          setKbAimHint(null)
        }
        return
      }
      if (e.key === 'm' || e.key === 'M') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          toggleMute()
        }
        return
      }
      if (showScorecard) return

      // Strict activeElement isolation: never hijack Space/Enter/Arrows from focused buttons or links
      if (isFocusedInteractiveControl(canvasRef.current)) return

      const a = animRef.current
      if (a.phase === 'aim') {
        const fine = e.shiftKey
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          a.hasInteracted = true
          const stepRad = ((fine ? 1 : 4) * Math.PI) / 180
          a.keyboardAim = {
            active: true,
            angle: a.keyboardAim.angle + (e.key === 'ArrowRight' ? stepRad : -stepRad),
            offset: a.keyboardAim.offset,
          }
          const deg = Math.round((((a.keyboardAim.angle * 180) / Math.PI) % 360 + 360) % 360)
          setKbAimHint(`Keyboard cut · ${deg}° · Space/Enter to slice`)
          return
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          a.hasInteracted = true
          const stepOff = fine ? 0.012 : 0.04
          const nextOff = Math.max(-0.72, Math.min(0.72, a.keyboardAim.offset + (e.key === 'ArrowUp' ? -stepOff : stepOff)))
          a.keyboardAim = {
            active: true,
            angle: a.keyboardAim.angle,
            offset: nextOff,
          }
          const deg = Math.round((((a.keyboardAim.angle * 180) / Math.PI) % 360 + 360) % 360)
          setKbAimHint(`Keyboard cut · ${deg}° · Space/Enter to slice`)
          return
        }
        if ((e.key === ' ' || e.key === 'Enter') && a.keyboardAim.active) {
          e.preventDefault()
          const { p0, p1 } = keyboardAimEndpoints(a.keyboardAim)
          commitWorldSlice(p0, p1)
          return
        }
      } else if (a.phase === 'sliced' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        advanceRound()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [advanceRound, commitWorldSlice, showScorecard, toggleMute])

  // Pointer drag handlers on canvas
  const localPos = (e: React.PointerEvent<HTMLCanvasElement>): Vec2 => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (showScorecard) return
    if (animRef.current.phase !== 'aim') return
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    const p = localPos(e)
    animRef.current.hasInteracted = true
    animRef.current.keyboardAim.active = false
    setKbAimHint(null)
    animRef.current.drag = { sx: p.x, sy: p.y, ex: p.x, ey: p.y, pointerId: e.pointerId }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore synthetic events without pointer capture
    }
    audioRef.current?.startDrag()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = animRef.current.drag
    if (!d || d.pointerId !== e.pointerId) return
    e.preventDefault()
    const p = localPos(e)
    d.ex = p.x
    d.ey = p.y
    audioRef.current?.updateDrag(Math.hypot(p.x - d.sx, p.y - d.sy) / (animRef.current.metrics.unitPx * 1.6))
  }

  const finishPointerDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = animRef.current.drag
    if (!d || d.pointerId !== e.pointerId) return
    animRef.current.drag = null
    audioRef.current?.stopDrag()
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    if (Math.hypot(d.ex - d.sx, d.ey - d.sy) < 22) {
      showToast('Drag across the shape to cut')
      return
    }
    const w0 = screenToWorld(d.sx, d.sy, animRef.current.metrics)
    const w1 = screenToWorld(d.ex, d.ey, animRef.current.metrics)
    commitWorldSlice(w0, w1)
  }

  const shareGridText = daily && dailyResults.length > 0 ? formatShareText(daily.dayNumber, dailyResults) : ''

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
      showToast('Result grid copied!')
      sendHit('halve-it', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
      showToast('Copy your grid from the box below')
    }
  }

  // Exact-height SSR / pre-effect skeleton (450px mobile, 500px desktop) -> 0.0000 CLS
  if (!daily) {
    return (
      <div
        className="mx-auto w-full max-w-[680px] select-none"
        data-testid="halve-it-root"
        data-halve-it
      >
        <div className="h-[450px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[500px]" aria-hidden="true" />
      </div>
    )
  }

  const activeRound = mode === 'daily' ? daily.rounds[Math.min(4, dailyIndex)] : endlessRound
  const dailyAvg =
    dailyResults.length > 0
      ? dailyResults.reduce((sum, r) => sum + r.score, 0) / dailyResults.length
      : 0
  const dailyOverallRank = getRank(dailyAvg)
  const endlessAvg =
    endlessScores.length > 0
      ? `${(endlessScores.reduce((a, b) => a + b, 0) / endlessScores.length).toFixed(1)}%`
      : '—'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="halve-it-root"
      data-halve-it
    >
      {/* Row 1: Mode switcher + Daily/Endless badge + Mute toggle (fixed 48px height) */}
      <div className="flex h-12 items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Game mode"
          className="inline-flex h-12 items-center rounded-full border-2 border-garden-ink/80 bg-garden-cream-2 p-0.5"
        >
          <button
            type="button"
            onClick={switchToDaily}
            aria-pressed={mode === 'daily'}
            data-testid="halve-mode-daily"
            className={`min-h-11 rounded-full px-3 text-xs font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink ${
              mode === 'daily'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            DAILY
          </button>
          <button
            type="button"
            onClick={switchToEndless}
            aria-pressed={mode === 'endless'}
            data-testid="halve-mode-endless"
            className={`min-h-11 rounded-full px-3 text-xs font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink ${
              mode === 'endless'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            ENDLESS
          </button>
        </div>

        <div className="min-w-0 truncate font-mono text-xs font-extrabold tracking-wide text-garden-ink" data-testid="halve-tag">
          {mode === 'daily' ? `DAILY #${daily.dayNumber}` : `ENDLESS #${endlessSeed} · AVG ${endlessAvg}`}
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={!muted}
          title="Toggle sound (M)"
          data-testid="halve-mute"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper text-garden-ink transition-colors hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
            </svg>
          )}
        </button>
      </div>

      {/* Row 2: 5-Round Progress Dots or Endless Status Strip (fixed 36px height) */}
      <div className="mt-2 flex h-9 items-center justify-between gap-2">
        {mode === 'daily' ? (
          <div className="flex items-center gap-1.5" aria-label="Daily round progress" data-testid="halve-daily-dots">
            {ROUND_META.map((meta, i) => {
              const res = dailyResults[i]
              const rk = res ? getRank(res.score) : null
              const isActive = !res && i === dailyIndex
              return (
                <span
                  key={meta.id}
                  style={rk ? { backgroundColor: rk.color, borderColor: rk.color } : undefined}
                  className={`grid h-7 w-7 place-items-center rounded-full border-2 font-mono text-[11px] font-extrabold transition-transform ${
                    rk
                      ? 'text-white'
                      : isActive
                        ? 'scale-105 border-garden-ink bg-garden-paper text-garden-ink'
                        : 'border-garden-ink/30 bg-garden-paper/70 text-garden-ink-soft'
                  }`}
                >
                  {rk ? rk.code : i + 1}
                </span>
              )
            })}
          </div>
        ) : (
          <div className="inline-flex h-7 items-center gap-2 rounded-full border border-garden-ink/40 bg-garden-paper px-3 font-mono text-xs font-bold text-garden-ink">
            <span>ROUND {endlessSeed}</span>
            <span className="text-garden-ink-soft">·</span>
            <span>AVG {endlessAvg}</span>
          </div>
        )}

        <div className="min-w-0 truncate text-right text-xs font-extrabold uppercase tracking-wider text-garden-ink-soft" data-testid="halve-round-title">
          {activeRound
            ? `${mode === 'daily' ? `R${dailyIndex + 1}/5` : `#${endlessSeed}`} · ${activeRound.meta.title}`
            : 'PURE FORM'}
        </div>
      </div>

      {/* Interactive Botanical Studio Canvas Stage (fixed 350px mobile / 400px desktop) */}
      <div
        ref={stageRef}
        className="relative mt-2 h-[350px] w-full overflow-hidden rounded-2xl border-2 border-garden-ink bg-garden-paper sm:h-[400px]"
        data-testid="halve-it-stage"
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label="HALVE IT slicing canvas. Drag across the shape to slice into 50/50 halves, or use Arrow keys to aim and Space or Enter to cut."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
          data-testid="halve-it-canvas"
          className="block h-full w-full cursor-crosshair touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-garden-ink"
        />

        {/* Top floating round hint chip */}
        {activeRound && (
          <div className="pointer-events-none absolute inset-x-3 top-2.5 flex flex-col items-center gap-0.5 text-center">
            <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-garden-ink/25 bg-garden-paper/95 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-garden-ink shadow-sm">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: activeRound.meta.color }}
                aria-hidden="true"
              />
              <span className="truncate">{activeRound.meta.title}</span>
            </div>
            <p className="max-w-[92%] truncate text-xs font-semibold text-garden-ink-soft">
              {activeRound.meta.hint}
            </p>
          </div>
        )}

        {/* Toast for short/missed cuts */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-16 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-garden-ink px-3.5 py-1.5 text-xs font-bold text-garden-paper shadow-md"
          >
            {toast}
          </div>
        )}

        {/* Bottom tip during aim phase */}
        {phase === 'aim' && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-garden-ink/25 bg-garden-paper/90 px-3 py-1 text-xs font-bold text-garden-ink-soft">
            {kbAimHint ?? 'Drag across shape · Arrows + Space also cut'}
          </div>
        )}

        {/* Bottom precision result dock after cut */}
        {phase === 'sliced' && lastSlice && (
          <div
            aria-live="polite"
            data-testid="halve-result-dock"
            className="absolute inset-x-2.5 bottom-2.5 z-10 flex items-center justify-between gap-2 rounded-2xl border-2 border-garden-ink bg-garden-paper/95 px-3 py-2 shadow-md"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                style={{ backgroundColor: lastSlice.rank.color }}
                data-testid="halve-dock-rank"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono text-base font-black text-white"
              >
                {lastSlice.rank.code}
              </span>
              <div className="min-w-0">
                <p className="truncate font-mono text-base leading-tight font-black text-garden-ink" data-testid="halve-dock-score">
                  {lastSlice.score.toFixed(1)}% · {lastSlice.rank.label}
                </p>
                <p className="truncate text-xs font-semibold text-garden-ink-soft" data-testid="halve-dock-split">
                  {Math.min(lastSlice.pctPos, lastSlice.pctNeg).toFixed(1)}% /{' '}
                  {Math.max(lastSlice.pctPos, lastSlice.pctNeg).toFixed(1)}% · Gold = 50%
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={advanceRound}
              data-testid="halve-next-btn"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-garden-ink px-3.5 text-xs font-extrabold tracking-wide text-garden-paper transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2"
            >
              {mode === 'daily' ? (dailyIndex === 4 ? 'SCORECARD →' : 'NEXT →') : 'NEXT →'}
            </button>
          </div>
        )}

        {/* Inline Daily Scorecard Overlay (contained inside stage so page height never shifts) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="halve-scorecard-title"
            data-testid="halve-scorecard"
            className="absolute inset-2 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-garden-cream p-3.5 text-garden-ink shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-garden-ink-soft">
                  DAILY #{daily.dayNumber} · {daily.dayKey}
                </p>
                <h2 id="halve-scorecard-title" className="text-lg leading-tight font-black text-garden-ink">
                  Precision Scorecard
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-garden-ink/60 bg-garden-paper text-lg font-bold text-garden-ink hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                ×
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-garden-ink/25 bg-garden-paper px-3 py-2.5">
              <div>
                <p className="font-mono text-2xl leading-none font-black text-garden-ink" data-testid="halve-daily-avg">
                  {dailyAvg.toFixed(1)}%
                </p>
                <p className="mt-1 text-xs font-bold text-garden-ink-soft">
                  Rank {dailyOverallRank.code} ({dailyOverallRank.label}) · Next UTC {utcCountdown}
                </p>
              </div>
              <span
                style={{ backgroundColor: dailyOverallRank.color }}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-xl font-mono text-xl font-black text-white"
              >
                {dailyOverallRank.code}
              </span>
            </div>

            <ul className="mt-2 space-y-1">
              {dailyResults.map((rec, i) => {
                const rk = getRank(rec.score)
                const lo = Math.min(rec.pctPos, rec.pctNeg).toFixed(1)
                const hi = Math.max(rec.pctPos, rec.pctNeg).toFixed(1)
                return (
                  <li
                    key={ROUND_META[i].id}
                    className="grid grid-cols-[22px_1fr_auto_auto] items-center gap-2 rounded-lg border border-garden-ink/15 bg-garden-paper px-2.5 py-1 text-xs"
                  >
                    <span className="font-mono font-extrabold text-garden-ink-soft">{ROUND_META[i].roman}</span>
                    <span className="truncate font-bold text-garden-ink">{ROUND_META[i].title}</span>
                    <span className="font-mono text-garden-ink-soft">
                      {lo}|{hi}
                    </span>
                    <span
                      style={{ backgroundColor: rk.color }}
                      className="rounded px-1.5 py-0.5 font-mono text-[11px] font-black text-white"
                    >
                      {rec.score.toFixed(1)}%
                    </span>
                  </li>
                )
              })}
            </ul>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="halve-copy-result"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-garden-ink px-3 text-xs font-extrabold tracking-wide text-garden-paper hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                {copyStatus === 'copied' ? 'COPIED ✓' : 'COPY RESULT GRID'}
              </button>
              <button
                type="button"
                onClick={switchToEndless}
                data-testid="halve-go-endless"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-garden-ink bg-garden-paper px-3 text-xs font-extrabold tracking-wide text-garden-ink hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                ENDLESS MODE →
              </button>
            </div>

            {copyStatus === 'fallback' && (
              <div className="mt-2" data-testid="halve-copy-fallback">
                <textarea
                  ref={fallbackRef}
                  readOnly
                  value={shareGridText}
                  aria-label="Shareable HALVE IT result grid"
                  className="h-24 w-full resize-none rounded-lg border border-garden-ink/40 bg-garden-paper p-2 font-mono text-[11px] text-garden-ink select-text"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
