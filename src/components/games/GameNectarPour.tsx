'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  NECTARS,
  buildShareText,
  computeStars,
  countSealedVials,
  createPuzzleState,
  generateCampaignLevel,
  generateDailyPuzzle,
  getUtcDayKey,
  isCompleteVial,
  starString,
  stateAddSpareVial,
  statePour,
  stateRestart,
  stateUndo,
  type NectarPourMode,
  type NectarPourState,
} from '@/lib/games/nectarPour'
import {
  computeVialLayout,
  drawNectarPourStage,
  hitTestVialSlot,
  spawnSealSparkles,
  type PourAnimState,
  type SparkleParticle,
  type VialBoardLayout,
} from '@/lib/games/nectarPourCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface ApothecaryAudio {
  select: () => void
  pour: (units: number) => void
  seal: (sealedCount: number) => void
  win: () => void
  invalid: () => void
  spare: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createApothecaryAudio(): ApothecaryAudio {
  let ctx: AudioContext | null = null
  let muted = false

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

  const tone = (
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.065,
    delay = 0,
    slideTo?: number,
  ) => {
    const ac = ensure()
    if (!ac) return
    try {
      const t0 = ac.currentTime + delay
      const osc = ac.createOscillator()
      const g = ac.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t0)
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.014)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      osc.connect(g)
      g.connect(ac.destination)
      osc.onended = () => {
        try {
          osc.disconnect()
          g.disconnect()
        } catch {
          // ignore teardown errors
        }
      }
      osc.start(t0)
      osc.stop(t0 + dur + 0.02)
    } catch {
      // ignore audio scheduling errors
    }
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    select() {
      tone(587.33, 0.08, 'sine', 0.055, 0, 659.25)
    },
    pour(units: number) {
      const n = Math.max(1, Math.min(4, units || 1))
      const base = 310
      for (let i = 0; i < n; i++) {
        tone(base + i * 52, 0.11, 'sine', 0.06, i * 0.065, base + i * 52 + 88)
      }
    },
    seal(sealedCount: number) {
      const pent = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]
      const idx = Math.min(pent.length - 3, Math.max(0, (sealedCount || 1) - 1))
      tone(pent[idx], 0.24, 'triangle', 0.08, 0)
      tone(pent[idx + 1], 0.26, 'sine', 0.075, 0.07)
      tone(pent[idx + 2], 0.34, 'sine', 0.07, 0.14)
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
      for (let i = 0; i < notes.length; i++) {
        tone(notes[i], 0.42, 'sine', 0.07, i * 0.075)
      }
    },
    invalid() {
      tone(220, 0.07, 'triangle', 0.05, 0, 175)
      tone(195, 0.07, 'triangle', 0.04, 0.06, 160)
    },
    spare() {
      tone(659.25, 0.18, 'sine', 0.07, 0)
      tone(987.77, 0.28, 'triangle', 0.075, 0.08)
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

interface HudSnapshot {
  readonly mode: NectarPourMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly numColors: number
  readonly vialCount: number
  readonly sealedCount: number
  readonly moves: number
  readonly par: number
  readonly stars: 1 | 2 | 3
  readonly undoCount: number
  readonly spareUsed: boolean
  readonly solved: boolean
  readonly deadlocked: boolean
  readonly shareText: string
}

function buildHudSnapshot(st: NectarPourState, campaignLevel: number, dayKey: string): HudSnapshot {
  const p = st.puzzle
  return {
    mode: p.mode,
    dayKey: p.dayKey ?? dayKey,
    dayNumber: p.dayNumber ?? 1,
    level: p.level ?? campaignLevel,
    numColors: p.numColors,
    vialCount: st.vials.length,
    sealedCount: countSealedVials(st.vials),
    moves: st.moves,
    par: p.par,
    stars: computeStars(st.moves, p.par),
    undoCount: st.history.length,
    spareUsed: st.spareUsed,
    solved: st.solved,
    deadlocked: st.deadlocked,
    shareText: buildShareText(st),
  }
}

export function GameNectarPour() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')
  const [liveStatus, setLiveStatus] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<ApothecaryAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: NectarPourMode
    campaignLevel: number
    state: NectarPourState | null
    dailyState: NectarPourState | null
    campaignCache: Map<number, NectarPourState>
    selected: number
    kbFocus: number
    kbActive: boolean
    stageW: number
    stageH: number
    layout: VialBoardLayout
    lifts: number[]
    shakes: number[]
    corkPops: number[]
    wobbles: number[]
    pourAnim: PourAnimState | null
    particles: SparkleParticle[]
    sessionStarted: boolean
    reduced: boolean
    rafId: number
    lastTs: number
  }>({
    dayKey: '',
    mode: 'daily',
    campaignLevel: 1,
    state: null,
    dailyState: null,
    campaignCache: new Map<number, NectarPourState>(),
    selected: -1,
    kbFocus: 0,
    kbActive: false,
    stageW: 308,
    stageH: 350,
    layout: computeVialLayout(308, 350, 8),
    lifts: [],
    shakes: [],
    corkPops: [],
    wobbles: [],
    pourAnim: null,
    particles: [],
    sessionStarted: false,
    reduced: false,
    rafId: 0,
    lastTs: 0,
  })

  engRef.current.reduced = reduced

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1900)
  }, [])

  const resetAnimForState = useCallback((st: NectarPourState) => {
    const e = engRef.current
    const n = st.vials.length
    e.lifts = new Array<number>(n).fill(0)
    e.shakes = new Array<number>(n).fill(0)
    e.wobbles = new Array<number>(n).fill(0)
    e.corkPops = st.vials.map((v) => (isCompleteVial(v) ? 1 : 0))
    e.pourAnim = null
    e.particles = []
    e.selected = -1
    e.kbFocus = Math.min(e.kbFocus, Math.max(0, n - 1))
    e.layout = computeVialLayout(e.stageW, e.stageH, n)
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    if (!e.state) return
    setHud(buildHudSnapshot(e.state, e.campaignLevel, e.dayKey))
  }, [])

  const onLevelSolved = useCallback(() => {
    const e = engRef.current
    const st = e.state
    if (!st || !st.solved) return
    audioRef.current?.win()
    sendHit('nectar-pour', 'finish')
    window.clearTimeout(modalTimerRef.current)
    const delay = e.reduced ? 40 : 380
    modalTimerRef.current = window.setTimeout(() => {
      const latest = engRef.current.state
      if (latest?.solved) {
        setToast('')
        setUtcCountdown(formatUtcCountdown())
        setCopyStatus('idle')
        setShowInfo(false)
        setShowScorecard(true)
        setLiveStatus(`Puzzle bottled in ${latest.moves} moves!`)
      }
    }, delay)
  }, [])

  const finishPourAnim = useCallback(() => {
    const e = engRef.current
    const anim = e.pourAnim
    const st = e.state
    if (!anim || !st) return
    e.pourAnim = null
    if (!e.reduced && anim.to < e.wobbles.length) {
      e.wobbles[anim.to] = 0.85
    }
    if (anim.completedTarget) {
      const slot = e.layout.slots[anim.to]
      if (slot) spawnSealSparkles(e.particles, slot.cx, slot.y + 8, anim.color, e.reduced, 16)
      audioRef.current?.seal(countSealedVials(st.vials))
      setLiveStatus('Vial corked and sealed!')
    }
    if (anim.solved) {
      onLevelSolved()
    } else if (st.deadlocked) {
      showToast('No pours left — use Undo, +1 Spare Vial, or Restart')
      setLiveStatus('No pours left. Use Undo, Spare Vial, or Restart.')
    }
    syncHud()
    scheduleAnimRef.current()
  }, [onLevelSolved, showToast, syncHud])

  const commitInstantFinish = useCallback(() => {
    if (engRef.current.pourAnim) finishPourAnim()
  }, [finishPourAnim])

  const loadBoard = useCallback(
    (nextMode: NectarPourMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      commitInstantFinish()
      e.mode = nextMode
      if (typeof nextLevel === 'number') {
        e.campaignLevel = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(nextLevel)))
      }
      let nextState: NectarPourState
      if (nextMode === 'daily') {
        if (!e.dailyState) {
          e.dailyState = createPuzzleState(generateDailyPuzzle(e.dayKey))
        }
        nextState = e.dailyState
      } else {
        const cached = e.campaignCache.get(e.campaignLevel)
        if (cached) {
          nextState = cached
        } else {
          nextState = createPuzzleState(generateCampaignLevel(e.campaignLevel))
          e.campaignCache.set(e.campaignLevel, nextState)
        }
      }
      e.state = nextState
      setShowScorecard(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      resetAnimForState(nextState)
      syncHud()
      scheduleAnimRef.current()
      if (nextState.solved) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      }
    },
    [commitInstantFinish, resetAnimForState, syncHud],
  )

  const tryPour = useCallback(
    (from: number, to: number): boolean => {
      commitInstantFinish()
      const e = engRef.current
      const st = e.state
      if (!st || st.solved) return false

      const srcBefore = st.vials[from]?.slice() ?? []
      const dstBefore = st.vials[to]?.slice() ?? []
      const res = statePour(st, from, to)
      if (!res) {
        if (to >= 0 && to < e.shakes.length) e.shakes[to] = 1
        e.selected = -1
        audioRef.current?.invalid()
        showToast('Match top nectar or pour into an empty vial')
        setLiveStatus('Cannot pour into that vial.')
        scheduleAnimRef.current()
        return false
      }

      if (!e.sessionStarted) {
        e.sessionStarted = true
        sendHit('nectar-pour', 'play')
      }

      e.selected = -1
      audioRef.current?.pour(res.count)

      if (e.reduced) {
        if (res.completedTarget) {
          audioRef.current?.seal(countSealedVials(st.vials))
        }
        if (res.solved) {
          onLevelSolved()
        } else if (res.deadlocked) {
          showToast('No pours left — use Undo, +1 Spare Vial, or Restart')
          setLiveStatus('No pours left. Use Undo, Spare Vial, or Restart.')
        }
      } else {
        e.pourAnim = {
          from,
          to,
          color: res.color,
          count: res.count,
          srcBefore,
          dstBefore,
          completedTarget: res.completedTarget,
          solved: res.solved,
          elapsed: 0,
        }
      }

      syncHud()
      scheduleAnimRef.current()
      return true
    },
    [commitInstantFinish, onLevelSolved, showToast, syncHud],
  )

  const tapVial = useCallback(
    (idx: number) => {
      if (showScorecard || showInfo) return
      commitInstantFinish()
      const e = engRef.current
      const st = e.state
      if (!st || st.solved) return
      if (idx < 0 || idx >= st.vials.length) return

      if (e.selected === -1) {
        const v = st.vials[idx]
        if (v.length === 0) {
          e.shakes[idx] = 0.7
          audioRef.current?.invalid()
          scheduleAnimRef.current()
          return
        }
        if (isCompleteVial(v)) {
          e.shakes[idx] = 0.5
          showToast('This vial is already cork-sealed!')
          scheduleAnimRef.current()
          return
        }
        e.selected = idx
        if (!e.reduced) e.wobbles[idx] = 0.55
        audioRef.current?.select()
        setLiveStatus(`Selected vial ${idx + 1}.`)
        scheduleAnimRef.current()
        return
      }

      if (e.selected === idx) {
        e.selected = -1
        setLiveStatus(`Deselected vial ${idx + 1}.`)
        scheduleAnimRef.current()
        return
      }

      tryPour(e.selected, idx)
    },
    [commitInstantFinish, showInfo, showScorecard, showToast, tryPour],
  )

  const handleUndo = useCallback(() => {
    commitInstantFinish()
    const e = engRef.current
    const st = e.state
    if (!st || !stateUndo(st)) return
    e.selected = -1
    const n = st.vials.length
    while (e.lifts.length < n) e.lifts.push(0)
    while (e.shakes.length < n) e.shakes.push(0)
    while (e.corkPops.length < n) e.corkPops.push(0)
    while (e.wobbles.length < n) e.wobbles.push(0)
    e.lifts.length = n
    e.shakes.length = n
    e.corkPops.length = n
    e.wobbles.length = n
    for (let i = 0; i < n; i++) e.corkPops[i] = isCompleteVial(st.vials[i]) ? 1 : 0
    e.kbFocus = Math.min(e.kbFocus, Math.max(0, n - 1))
    if (e.layout.slots.length !== n) {
      e.layout = computeVialLayout(e.stageW, e.stageH, n)
    }
    audioRef.current?.select()
    setLiveStatus('Undid last pour.')
    syncHud()
    scheduleAnimRef.current()
  }, [commitInstantFinish, syncHud])

  const handleRestart = useCallback(() => {
    window.clearTimeout(modalTimerRef.current)
    commitInstantFinish()
    const e = engRef.current
    const st = e.state
    if (!st) return
    stateRestart(st)
    setShowScorecard(false)
    setCopyStatus('idle')
    resetAnimForState(st)
    audioRef.current?.select()
    showToast('Puzzle restarted')
    setLiveStatus('Puzzle restarted.')
    syncHud()
    scheduleAnimRef.current()
  }, [commitInstantFinish, resetAnimForState, showToast, syncHud])

  const handleAddSpare = useCallback(() => {
    commitInstantFinish()
    const e = engRef.current
    const st = e.state
    if (!st || !stateAddSpareVial(st)) return
    e.lifts.push(0)
    e.shakes.push(0)
    e.corkPops.push(0)
    e.wobbles.push(0)
    e.selected = -1
    e.layout = computeVialLayout(e.stageW, e.stageH, st.vials.length)
    const slot = e.layout.slots[st.spareIdx]
    if (slot) spawnSealSparkles(e.particles, slot.cx, slot.cy, 0, e.reduced, 14)
    audioRef.current?.spare()
    showToast('+1 Spare Vial added to shelf!')
    setLiveStatus('Added one spare empty vial to the shelf.')
    syncHud()
    scheduleAnimRef.current()
  }, [commitInstantFinish, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.select()
      if (!showScorecard && !showInfo) showToast(next ? 'Audio muted' : 'Audio enabled')
      return next
    })
  }, [showInfo, showScorecard, showToast])

  // Client-only UTC bootstrap (zero custom browser storage keys)
  useEffect(() => {
    const dayKey = getUtcDayKey()
    const e = engRef.current
    e.dayKey = dayKey
    e.mode = 'daily'
    e.dailyState = createPuzzleState(generateDailyPuzzle(dayKey))
    e.state = e.dailyState
    audioRef.current = createApothecaryAudio()
    setUtcCountdown(formatUtcCountdown())
    resetAnimForState(e.dailyState)
    syncHud()
    return () => {
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      window.clearTimeout(modalTimerRef.current)
      if (e.rafId) window.cancelAnimationFrame(e.rafId)
      e.rafId = 0
      audioRef.current?.dispose()
      audioRef.current = null
    }
  }, [resetAnimForState, syncHud])

  useEffect(() => {
    if (!showScorecard) return
    setUtcCountdown(formatUtcCountdown())
    const id = window.setInterval(() => setUtcCountdown(formatUtcCountdown()), 1000)
    return () => window.clearInterval(id)
  }, [showScorecard])

  // Non-jumping focus on read-only share fallback textarea
  useEffect(() => {
    if (copyStatus === 'fallback' && fallbackRef.current) {
      fallbackRef.current.focus({ preventScroll: true })
      fallbackRef.current.select()
    }
  }, [copyStatus])

  // High-DPI canvas resize + Wave 14 render loop (rAF scheduled BEFORE render(now))
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return
    const wrap = stageWrapRef.current
    const cvs = canvasRef.current
    if (!wrap || !cvs) return
    const ctx = cvs.getContext('2d')
    if (!ctx) return

    const renderFrame = (now: number) => {
      const e = engRef.current
      const st = e.state
      if (!st) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const rawDt = e.lastTs > 0 ? (now - e.lastTs) / 1000 : 0.016
      const dt = Math.max(0, Math.min(0.05, Number.isFinite(rawDt) ? rawDt : 0.016))
      e.lastTs = now

      const step = drawNectarPourStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        dt,
        vials: st.vials,
        spareIdx: st.spareIdx,
        selected: e.selected,
        kbFocus: e.kbFocus,
        kbActive: e.kbActive,
        reducedMotion: e.reduced,
        lifts: e.lifts,
        shakes: e.shakes,
        corkPops: e.corkPops,
        wobbles: e.wobbles,
        pourAnim: e.pourAnim,
        particles: e.particles,
      })

      if (step.pourFinished) {
        finishPourAnim()
      }
      if (!step.needsMore && !e.pourAnim && e.particles.length === 0) {
        if (e.rafId) {
          window.cancelAnimationFrame(e.rafId)
          e.rafId = 0
        }
        e.lastTs = 0
      }
    }

    const tick = (now: number) => {
      const e = engRef.current
      // Wave 14 Render-Loop Safety: schedule next rAF BEFORE renderFrame(now)
      e.rafId = window.requestAnimationFrame(tick)
      renderFrame(now)
    }

    const scheduleAnim = () => {
      const e = engRef.current
      if (e.rafId) return
      e.lastTs = 0
      e.rafId = window.requestAnimationFrame(tick)
    }
    scheduleAnimRef.current = scheduleAnim

    const syncSize = () => {
      const e = engRef.current
      const st = e.state
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rect.width))
      const h = Math.max(240, Math.floor(rect.height))
      cvs.width = Math.floor(w * dpr)
      cvs.height = Math.floor(h * dpr)
      e.stageW = w
      e.stageH = h
      e.layout = computeVialLayout(w, h, st ? st.vials.length : 8)
      e.lastTs = 0
      renderFrame(typeof performance !== 'undefined' ? performance.now() : Date.now())
    }

    syncSize()
    const eng = engRef.current
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncSize)
      ro.observe(wrap)
    }
    window.addEventListener('resize', syncSize)

    return () => {
      if (eng.rafId) {
        window.cancelAnimationFrame(eng.rafId)
        eng.rafId = 0
      }
      window.removeEventListener('resize', syncSize)
      ro?.disconnect()
    }
  }, [finishPourAnim, ready])

  // Keyboard navigation with strict activeElement isolation & Escape modal close
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showScorecard || showInfo) {
          ev.preventDefault()
          setShowScorecard(false)
          setShowInfo(false)
          return
        }
        const e = engRef.current
        if (e.selected !== -1) {
          ev.preventDefault()
          e.selected = -1
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showInfo) return

      const e = engRef.current
      const st = e.state
      if (!st) return

      if (ev.key === 'm' || ev.key === 'M') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          toggleMute()
        }
        return
      }

      if (ev.key === 'z' || ev.key === 'Z') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleUndo()
        }
        return
      }

      if (ev.key === 'r' || ev.key === 'R') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleRestart()
        }
        return
      }

      // Direct number hotkeys 1-9 and 0 (for vial 10)
      if (/^[0-9]$/.test(ev.key) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        if (isFocusedInteractiveControl(canvasRef.current)) return
        const idx = ev.key === '0' ? 9 : Number(ev.key) - 1
        if (idx >= 0 && idx < st.vials.length) {
          ev.preventDefault()
          e.kbActive = true
          e.kbFocus = idx
          canvasRef.current?.focus({ preventScroll: true })
          tapVial(idx)
        }
        return
      }

      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
        if (isFocusedInteractiveControl(canvasRef.current)) return
        ev.preventDefault()
        const n = st.vials.length
        e.kbActive = true
        if (ev.key === 'ArrowLeft') {
          e.kbFocus = (e.kbFocus - 1 + n) % n
        } else if (ev.key === 'ArrowRight') {
          e.kbFocus = (e.kbFocus + 1) % n
        } else if (e.layout.twoRows) {
          const topCount = Math.ceil(n / 2)
          if (e.kbFocus < topCount) {
            e.kbFocus = Math.min(n - 1, topCount + e.kbFocus)
          } else {
            e.kbFocus = Math.min(topCount - 1, e.kbFocus - topCount)
          }
        }
        canvasRef.current?.focus({ preventScroll: true })
        scheduleAnimRef.current()
        return
      }

      if (ev.key === 'Enter' || ev.key === ' ') {
        // Strict activeElement isolation: never hijack Enter/Space on focused buttons/links
        if (isFocusedInteractiveControl(canvasRef.current)) return
        ev.preventDefault()
        e.kbActive = true
        tapVial(e.kbFocus)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleRestart, handleUndo, showInfo, showScorecard, tapVial, toggleMute])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (showScorecard || showInfo) return
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return
    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const px = ev.clientX - rect.left
    const py = ev.clientY - rect.top
    const e = engRef.current
    const idx = hitTestVialSlot(e.layout, e.lifts, px, py)
    if (idx !== -1) {
      ev.preventDefault()
      e.kbActive = false
      tapVial(idx)
    } else if (e.selected !== -1) {
      e.selected = -1
      scheduleAnimRef.current()
    }
  }

  const handleCopyShare = async () => {
    if (!hud?.shareText) return
    window.clearTimeout(copyTimerRef.current)
    let copied = false
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(hud.shareText)
        copied = true
      } catch {
        copied = false
      }
    }
    if (copied) {
      setCopyStatus('copied')
      sendHit('nectar-pour', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
    }
  }

  // Exact-height SSR / pre-effect skeleton (500px mobile, 560px desktop -> 0.0000 CLS)
  if (!hud) {
    return (
      <div
        className="mx-auto w-full max-w-[520px] select-none"
        data-testid="nectar-pour-root"
        data-nectar-pour
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  return (
    <div
      className="mx-auto w-full max-w-[520px] select-none"
      data-testid="nectar-pour-root"
      data-nectar-pour
      data-mode={hud.mode}
      data-solved={hud.solved ? 'true' : 'false'}
      data-deadlocked={hud.deadlocked ? 'true' : 'false'}
    >
      {/* Row 1: Mode switcher + Campaign prev/next (or Daily #) + Info / Mute (fixed 48px) */}
      <div className="flex h-12 items-center justify-between gap-1">
        <div
          role="group"
          aria-label="Game mode"
          className="inline-flex h-12 shrink-0 items-center rounded-full border-2 border-garden-ink/80 bg-garden-cream-2 p-0.5"
        >
          <button
            type="button"
            onClick={() => loadBoard('daily')}
            aria-pressed={hud.mode === 'daily'}
            data-testid="nectar-pour-mode-daily"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'daily'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            DAILY
          </button>
          <button
            type="button"
            onClick={() => loadBoard('campaign')}
            aria-pressed={hud.mode === 'campaign'}
            data-testid="nectar-pour-mode-campaign"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'campaign'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            LEVELS
          </button>
        </div>

        {hud.mode === 'campaign' ? (
          <div className="flex shrink-0 items-center gap-1" aria-label="Campaign level navigation">
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level - 1)}
              disabled={hud.level <= 1}
              aria-label="Previous level"
              data-testid="nectar-pour-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next level"
              data-testid="nectar-pour-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="nectar-pour-tag"
          >
            #{hud.dayNumber}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowScorecard(false)
              setShowInfo((v) => !v)
            }}
            aria-label="How to play Nectar Pour"
            aria-expanded={showInfo}
            data-testid="nectar-pour-info"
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
            data-testid="nectar-pour-mute"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper text-garden-ink transition-colors hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
          >
            {muted ? (
              <svg
                viewBox="0 0 24 24"
                className="h-[18px] w-[18px]"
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
                className="h-[18px] w-[18px]"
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

      {/* Row 2: Compact Apothecary Status Strip (fixed 28px) */}
      <div className="mt-1.5 flex h-7 items-center justify-between gap-2 rounded-lg border border-[var(--np-bd)] bg-[var(--np-card)] px-2 text-[var(--np-ink)]">
        <span
          className="truncate font-mono text-[11px] font-extrabold tracking-tight"
          data-testid="nectar-pour-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.numColors}N`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.numColors}N`}
        </span>

        <div className="flex shrink-0 items-center gap-2.5 font-mono text-xs tabular-nums">
          <span className="flex items-baseline gap-1 font-extrabold">
            <span className="text-[9.5px] uppercase tracking-wider text-[var(--np-soft)]">MOV</span>
            <span data-testid="nectar-pour-moves">{hud.moves}</span>
          </span>
          <span className="flex items-baseline gap-1 font-bold text-[var(--np-soft)]">
            <span className="text-[9.5px] uppercase tracking-wider">PAR</span>
            <span data-testid="nectar-pour-par">{hud.par}</span>
          </span>
          <span
            className="tracking-tight text-[var(--np-gold)]"
            aria-label={`${hud.stars} of 3 stars`}
            data-testid="nectar-pour-stars"
          >
            {starString(hud.stars)}
          </span>
        </div>
      </div>

      {/* Main Botanical Apothecary Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px total exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--np-bg)] text-[var(--np-ink)] sm:h-[472px]"
        data-testid="nectar-pour-workspace"
      >
        {/* Apothecary Glass Vial Stage Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Nectar Pour botanical vial shelf. Tap a vial to lift and another to pour, or use Arrow keys or number keys 1 to 9 and 0 with Enter or Space, Z to undo, and R to restart."
            onPointerDown={handleStagePointerDown}
            data-testid="nectar-pour-canvas"
            className="block h-full w-full cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--np-gold)]"
          />

          {/* Non-overlapping Toast (only shown when modals are closed so it never overlaps Scorecard) */}
          {toast && !showScorecard && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="nectar-pour-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--np-gold)] bg-[var(--np-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--np-card)] shadow-md"
            >
              {toast}
            </div>
          )}

          {/* Exact Deadlock Alert Pill (non-shifting overlay inside stage) */}
          {hud.deadlocked && !hud.solved && !showScorecard && !showInfo && !toast && (
            <div
              role="status"
              aria-live="polite"
              data-testid="nectar-pour-deadlock"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[94%] -translate-x-1/2 truncate rounded-full border border-[var(--np-gold-bd)] bg-[var(--np-gold-bg)] px-3 py-1 font-mono text-[11px] font-extrabold text-[var(--np-gold-lo)] shadow-sm"
            >
              No pours left · Undo, +1 Spare, or Restart
            </div>
          )}
        </div>

        {/* Lower Tactile Action Dock (fixed 58px mobile / 62px desktop, all >= 44px touch targets) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-3 gap-1.5 border-t border-[var(--np-bd)] bg-[var(--np-bg2)] px-2 py-1.5 sm:h-[62px] sm:gap-2 sm:px-2.5 sm:py-2"
          aria-label="Puzzle controls"
          data-testid="nectar-pour-dock"
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.solved}
            data-testid="nectar-pour-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[var(--np-bd)] bg-[var(--np-card)] px-1.5 font-mono text-[11px] font-extrabold text-[var(--np-ink)] transition-colors hover:bg-[var(--np-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)] sm:text-xs"
          >
            <span>↩ Undo</span>
            <span
              className="rounded-full bg-[var(--np-bg2)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--np-soft)]"
              data-testid="nectar-pour-undo-count"
            >
              {hud.undoCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            data-testid="nectar-pour-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[var(--np-bd)] bg-[var(--np-card)] px-1.5 font-mono text-[11px] font-extrabold text-[var(--np-ink)] transition-colors hover:bg-[var(--np-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)] sm:text-xs"
          >
            <span>↻ Restart</span>
          </button>

          <button
            type="button"
            onClick={handleAddSpare}
            disabled={hud.spareUsed || hud.solved}
            data-testid="nectar-pour-spare"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--np-gold-bd)] bg-[var(--np-gold-bg)] px-1.5 font-mono text-[11px] font-extrabold text-[var(--np-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)] sm:text-xs"
          >
            {hud.spareUsed ? 'Spare Used' : '+1 Spare Vial'}
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nectar-pour-win-title"
            data-testid="nectar-pour-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--np-card)] p-3 text-[var(--np-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--np-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `CAMPAIGN LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL}`}
                </p>
                <h2 id="nectar-pour-win-title" className="font-display text-base leading-tight font-extrabold">
                  {hud.mode === 'daily' ? `Daily #${hud.dayNumber} Bottled!` : `Level ${hud.level} Bottled!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close summary"
                data-testid="nectar-pour-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--np-frame2)] bg-[var(--np-bg)] text-base font-bold text-[var(--np-ink)] hover:bg-[var(--np-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--np-gold-bd)] bg-[var(--np-gold-bg)] px-3 py-1.5 font-mono text-sm font-extrabold text-[var(--np-gold-lo)]">
              <span aria-label={`${hud.stars} of 3 stars`}>{starString(hud.stars)}</span>
              <span className="text-[11px]">
                {hud.stars === 3 ? 'On or Under Par!' : 'Pure Botanical Harmony'}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--np-bd)] bg-[var(--np-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--np-soft)]">Moves</p>
                <p className="text-base font-black tabular-nums" data-testid="nectar-pour-final-moves">
                  {hud.moves}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--np-bd)] bg-[var(--np-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--np-soft)]">Par</p>
                <p className="text-base font-black tabular-nums">{hud.par}</p>
              </div>
              <div className="rounded-xl border border-[var(--np-bd)] bg-[var(--np-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--np-soft)]">Sealed</p>
                <p className="text-base font-black tabular-nums">
                  {hud.sealedCount}/{hud.numColors}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="nectar-pour-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--np-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--np-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="nectar-pour-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Nectar Pour result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--np-gold)] bg-[var(--np-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--np-ink)] select-text"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (hud.mode === 'daily') {
                      loadBoard('campaign')
                    } else if (hud.level < MAX_CAMPAIGN_LEVEL) {
                      loadBoard('campaign', hud.level + 1)
                    } else {
                      loadBoard('daily')
                    }
                  }}
                  data-testid="nectar-pour-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--np-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY LEVELS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `LEVEL ${hud.level + 1} →`
                      : 'DAILY POUR →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="nectar-pour-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--np-frame2)] bg-[var(--np-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--np-ink)] hover:bg-[var(--np-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Info Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nectar-pour-info-title"
            data-testid="nectar-pour-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--np-card)] p-3 text-[var(--np-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="nectar-pour-info-title" className="font-mono text-sm font-extrabold tracking-wide">
                HOW TO POUR · NECTAR POUR
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close guide"
                data-testid="nectar-pour-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--np-frame2)] bg-[var(--np-bg)] text-base font-bold text-[var(--np-ink)] hover:bg-[var(--np-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--np-soft)]">
              <p className="rounded-lg border border-[var(--np-bd)] bg-[var(--np-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--np-ink)]">SORT INTO PURE VIALS</strong> — Tap a vial to lift
                it, then tap another vial to pour every contiguous matching top layer that fits (capacity 4). Fill a
                vial with 4 matching nectars to cork-seal it.
              </p>
              <p className="rounded-lg border border-[var(--np-bd)] bg-[var(--np-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--np-ink)]">UNDO &amp; +1 SPARE VIAL</strong> — You may only
                pour onto a matching top nectar or into an empty vial. Stuck? Use{' '}
                <strong className="font-mono text-[var(--np-ink)]">Undo (Z)</strong>,{' '}
                <strong className="font-mono text-[var(--np-ink)]">Restart (R)</strong>, or your 1× per-board{' '}
                <strong className="font-mono text-[var(--np-ink)]">+1 Spare Vial</strong> (preserved even if you undo).
              </p>
              <p className="rounded-lg border border-[var(--np-bd)] bg-[var(--np-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--np-ink)]">KEYBOARD &amp; 12 MOTIFS</strong> — Use{' '}
                <strong className="font-mono text-[var(--np-ink)]">Arrows</strong> or{' '}
                <strong className="font-mono text-[var(--np-ink)]">1–9/0</strong> with{' '}
                <strong className="font-mono text-[var(--np-ink)]">Space/Enter</strong>,{' '}
                <strong className="font-mono text-[var(--np-ink)]">M</strong> for mute, and{' '}
                <strong className="font-mono text-[var(--np-ink)]">Esc</strong> to close. All 12 botanical nectars
                carry unique colorblind-safe emblems.
              </p>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 font-mono text-[10px] font-bold text-[var(--np-ink)]">
              {NECTARS.map((n) => (
                <div
                  key={n.id}
                  className="truncate rounded-md border border-[var(--np-bd)] bg-[var(--np-bg)] px-1.5 py-1"
                >
                  {n.emoji} {n.name}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--np-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--np-ink)]"
            >
              START POURING
            </button>
          </div>
        )}
      </div>

      <div className="sr-only" aria-live="polite">
        {liveStatus}
      </div>
    </div>
  )
}
