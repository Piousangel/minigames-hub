'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  buildShareText,
  clampAngle,
  computeRating,
  createGameState,
  createRunTimer,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getUtcDayKey,
  isNearDanger,
  stateApplyRescue,
  stateShoot,
  stateSwapOrbs,
  stateUndo,
  updateRunTimer,
  type DewdropMode,
  type DewdropState,
  type RatingInfo,
  type RunTimer,
} from '@/lib/games/dewdropPop'
import {
  computeDewdropLayout,
  drawDewdropStage,
  hitTestNextOrb,
  spawnDewdropParticles,
  triggerRescueAnimations,
  triggerShotAnimations,
  type DewdropAnimStore,
  type DewdropLayout,
} from '@/lib/games/dewdropPopCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface BotanicalDewdropAudio {
  shoot: () => void
  bounce: () => void
  stick: () => void
  pop: (count: number, streak: number) => void
  avalanche: (count: number) => void
  swap: () => void
  dropRow: () => void
  undo: () => void
  rescue: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalDewdropAudio(): BotanicalDewdropAudio {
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
    freqEnd: number | null,
    dur: number,
    vol: number,
    delay = 0,
    type: OscillatorType = 'sine',
  ) => {
    const ac = ensure()
    if (!ac) return
    try {
      const t = ac.currentTime + delay
      const osc = ac.createOscillator()
      const g = ac.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t)
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(vol, t + 0.009)
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur)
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
      osc.start(t)
      osc.stop(t + dur + 0.02)
    } catch {
      // ignore audio scheduling errors
    }
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    shoot() {
      tone(320, 620, 0.09, 0.065, 0, 'sine')
    },
    bounce() {
      tone(540, 680, 0.06, 0.04, 0.03, 'triangle')
    },
    stick() {
      tone(260, 195, 0.08, 0.06, 0, 'sine')
    },
    pop(count: number, streak: number) {
      const base = 480 * Math.pow(1.06, Math.min(8, Math.max(0, streak - 1)))
      const n = Math.min(6, Math.max(3, count || 3))
      for (let i = 0; i < n; i++) {
        tone(base * (1 + i * 0.14), base * (1.28 + i * 0.15), 0.12, 0.07, i * 0.032, 'sine')
      }
    },
    avalanche(count: number) {
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51]
      const n = Math.min(6, Math.max(2, count || 2))
      for (let i = 0; i < n; i++) {
        tone(notes[i], notes[i] * 1.03, 0.22, 0.06, 0.06 + i * 0.042, 'triangle')
      }
    },
    swap() {
      tone(420, 560, 0.07, 0.055, 0, 'triangle')
    },
    dropRow() {
      tone(210, 140, 0.16, 0.075, 0, 'triangle')
    },
    undo() {
      tone(392, 293.66, 0.11, 0.06, 0, 'sine')
    },
    rescue() {
      ;[392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, f * 1.02, 0.26, 0.07, i * 0.045, 'triangle'),
      )
    },
    win() {
      ;[440, 554.37, 659.25, 880, 1108.73, 1318.51].forEach((f, i) =>
        tone(f, f * 1.01, 0.34, 0.08, i * 0.06, 'sine'),
      )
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

interface BoardEntry {
  state: DewdropState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: DewdropMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly formationLabel: string
  readonly colorCount: number
  readonly parShots: number
  readonly initOrbs: number
  readonly orbsLeft: number
  readonly shots: number
  readonly score: number
  readonly streak: number
  readonly bestStreak: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly nearDanger: boolean
  readonly won: boolean
  readonly outOfSpace: boolean
  readonly rating: RatingInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: DewdropState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
): HudSnapshot {
  const rating = computeRating(st)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    formationLabel: st.config.formationLabel,
    colorCount: st.config.colorCount,
    parShots: st.config.parShots,
    initOrbs: st.initOrbs,
    orbsLeft: st.orbsLeft,
    shots: st.shots,
    score: st.score,
    streak: st.streak,
    bestStreak: st.bestStreak,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    nearDanger: isNearDanger(st.grid),
    won: st.won,
    outOfSpace: st.outOfSpace,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
  }
}

export function GameDewdropPop() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showGameOver, setShowGameOver] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')
  const [liveStatus, setLiveStatus] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<BotanicalDewdropAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: DewdropMode
    campaignLevel: number
    runToken: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: DewdropLayout
    aimAngle: number
    aiming: boolean
    aimCanceled: boolean
    pointerId: number | null
    anims: DewdropAnimStore
    analyticsStarted: boolean
    reduced: boolean
    modalOpen: boolean
    rafId: number
  }>({
    dayKey: '',
    mode: 'daily',
    campaignLevel: 1,
    runToken: 0,
    activeEntry: null,
    dailyEntry: null,
    campaignCache: new Map(),
    elapsedSec: 0,
    stageW: 320,
    stageH: 354,
    layout: computeDewdropLayout(320, 354),
    aimAngle: -Math.PI / 2,
    aiming: false,
    aimCanceled: false,
    pointerId: null,
    anims: {
      shotAnim: null,
      falling: [],
      rings: [],
      particles: [],
      popups: [],
      sunbeam: null,
      aimCache: null,
    },
    analyticsStarted: false,
    reduced: false,
    modalOpen: false,
    rafId: 0,
  })

  engRef.current.reduced = reduced
  engRef.current.modalOpen = showScorecard || showGameOver || showInfo

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1800)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.shotAnim = null
    e.anims.falling = []
    e.anims.rings = []
    e.anims.particles = []
    e.anims.popups = []
    e.anims.sunbeam = null
    e.anims.aimCache = null
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    if (!e.activeEntry) return
    setHud(buildHudSnapshot(e.activeEntry.state, e.campaignLevel, e.dayKey, e.elapsedSec))
  }, [])

  const pauseActiveTimer = useCallback(() => {
    const e = engRef.current
    if (!e.activeEntry) return
    e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), false)
  }, [])

  const isTimerActive = useCallback((): boolean => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.started) return false
    if (entry.state.won || entry.state.outOfSpace) return false
    if (e.modalOpen) return false
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
    return true
  }, [])

  const ensureEntryStarted = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    if (!entry.started) {
      entry.started = true
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), !e.modalOpen)
    }
    if (!e.analyticsStarted) {
      e.analyticsStarted = true
      sendHit('dewdrop-pop', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: DewdropMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.runToken++
      e.aiming = false
      e.aimCanceled = false
      e.pointerId = null
      e.aimAngle = -Math.PI / 2
      e.mode = nextMode
      if (typeof nextLevel === 'number') {
        e.campaignLevel = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(nextLevel)))
      }

      let entry: BoardEntry
      if (nextMode === 'daily') {
        if (!e.dailyEntry) {
          e.dailyEntry = {
            state: createGameState(getDailyConfig(e.dayKey)),
            timer: createRunTimer(Date.now()),
            started: false,
          }
        }
        entry = e.dailyEntry
      } else {
        const cached = e.campaignCache.get(e.campaignLevel)
        if (cached) {
          entry = cached
        } else {
          entry = {
            state: createGameState(getCampaignConfig(e.campaignLevel)),
            timer: createRunTimer(Date.now()),
            started: false,
          }
          e.campaignCache.set(e.campaignLevel, entry)
        }
      }

      e.activeEntry = entry
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
      clearAnims()
      e.layout = computeDewdropLayout(e.stageW, e.stageH)

      e.modalOpen = entry.state.won || entry.state.outOfSpace
      setShowScorecard(false)
      setShowGameOver(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      syncHud()
      scheduleAnimRef.current()

      if (entry.state.won) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      } else if (entry.state.outOfSpace) {
        setShowGameOver(true)
      }
    },
    [clearAnims, pauseActiveTimer, syncHud],
  )

  const triggerWinFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.won) return
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    audioRef.current?.win()
    sendHit('dewdrop-pop', 'finish')
    spawnDewdropParticles(
      e.anims,
      e.layout.stageW * 0.5,
      e.layout.stageH * 0.36,
      26,
      ['#fbe07b', '#6ae09e', '#74c4ff', '#ff8da0', '#fffef9'],
      nowPerf,
      e.reduced,
    )
    syncHud()
    scheduleAnimRef.current()

    const token = e.runToken
    window.clearTimeout(modalTimerRef.current)
    modalTimerRef.current = window.setTimeout(() => {
      const latest = engRef.current
      if (latest.runToken === token && latest.activeEntry?.state.won) {
        latest.modalOpen = true
        setToast('')
        setUtcCountdown(formatUtcCountdown())
        setCopyStatus('idle')
        setShowInfo(false)
        setShowGameOver(false)
        setShowScorecard(true)
        setLiveStatus('Conservatory cleared! Every dewdrop popped.')
      }
    }, e.reduced ? 30 : 360)
  }, [syncHud])

  const triggerOutOfSpaceFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.outOfSpace || entry.state.won) return
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    e.modalOpen = true
    setShowInfo(false)
    setShowScorecard(false)
    setShowGameOver(true)
    setLiveStatus('Dewdrops reached the danger line.')
    syncHud()
  }, [syncHud])

  const fireShot = useCallback(
    (rawAngle?: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || entry.state.outOfSpace) return
      ensureEntryStarted()

      const angle = clampAngle(rawAngle !== undefined ? rawAngle : e.aimAngle)
      e.aimAngle = angle
      const prevParity = entry.state.rowParity
      const res = stateShoot(entry.state, angle)
      if (!res.fired) return

      audioRef.current?.shoot()
      if (res.trace.bounces > 0) audioRef.current?.bounce()
      if (res.popped.length > 0) {
        audioRef.current?.pop(res.popped.length, res.streak)
        if (res.dropped.length > 0) audioRef.current?.avalanche(res.dropped.length)
      } else {
        audioRef.current?.stick()
        if (res.ceilingDropped) audioRef.current?.dropRow()
      }

      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
      e.anims.aimCache = null
      triggerShotAnimations(
        e.anims,
        e.layout,
        res.ceilingDropped ? prevParity : entry.state.rowParity,
        res,
        nowPerf,
        e.reduced,
      )

      if (res.dropped.length > 0) {
        const msg = `Avalanche! Popped ${res.popped.length} + dropped ${res.dropped.length} (+${res.points})`
        showToast(msg)
        setLiveStatus(msg)
      } else if (res.popped.length >= 4) {
        const msg = `Splash! ${res.popped.length} dewdrops (+${res.points})`
        showToast(msg)
        setLiveStatus(msg)
      } else if (res.ceilingDropped) {
        const msg = 'Ceiling descended — clear clusters fast!'
        showToast(msg)
        setLiveStatus(msg)
      }

      syncHud()
      scheduleAnimRef.current()

      if (res.won) {
        triggerWinFlow()
      } else if (res.outOfSpace) {
        triggerOutOfSpaceFlow()
      }
    },
    [ensureEntryStarted, showToast, syncHud, triggerOutOfSpaceFlow, triggerWinFlow],
  )

  const handleSwap = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.outOfSpace) return
    if (stateSwapOrbs(entry.state)) {
      audioRef.current?.swap()
      e.anims.aimCache = null
      showToast('Swapped current & next dewdrop')
      setLiveStatus('Swapped current and next dewdrop.')
      syncHud()
      scheduleAnimRef.current()
    }
  }, [showToast, syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won) return
    const res = stateUndo(entry.state)
    if (!res) return
    e.anims.shotAnim = null
    e.anims.aimCache = null
    e.modalOpen = false
    setShowGameOver(false)
    audioRef.current?.undo()
    const msg = res.rescueUsed
      ? 'Shot undone — Sunbeam Clear remains used'
      : 'Last shot undone'
    showToast(msg)
    setLiveStatus(msg)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.rescueUsed) return
    ensureEntryStarted()
    const res = stateApplyRescue(entry.state)
    if (!res) return

    e.anims.aimCache = null
    e.modalOpen = false
    setShowGameOver(false)
    audioRef.current?.rescue()

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    triggerRescueAnimations(e.anims, e.layout, entry.state.rowParity, res, nowPerf, e.reduced)

    const msg = `Sunbeam Clear! Vaporized ${res.vaporized.length}${res.dropped.length > 0 ? ` + dropped ${res.dropped.length}` : ''} orbs`
    showToast(msg)
    setLiveStatus(msg)
    syncHud()
    scheduleAnimRef.current()

    if (res.won) {
      triggerWinFlow()
    }
  }, [ensureEntryStarted, showToast, syncHud, triggerWinFlow])

  const handleRestart = useCallback(() => {
    window.clearTimeout(modalTimerRef.current)
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    e.runToken++
    entry.state = createGameState(entry.state.config)
    entry.timer.elapsedMs = 0
    entry.timer.lastMs = Date.now()
    entry.timer.running = false
    entry.started = false
    e.elapsedSec = 0
    e.aimAngle = -Math.PI / 2
    e.aiming = false
    e.aimCanceled = false
    e.pointerId = null
    e.modalOpen = false
    clearAnims()
    setShowScorecard(false)
    setShowGameOver(false)
    setShowInfo(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Conservatory reset')
    setLiveStatus('Conservatory board reset.')
    syncHud()
    scheduleAnimRef.current()
  }, [clearAnims, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.swap()
      if (!engRef.current.modalOpen) {
        showToast(next ? 'Audio muted' : 'Audio enabled')
      }
      return next
    })
  }, [showToast])

  const setInfoModalOpen = useCallback(
    (next: boolean) => {
      const e = engRef.current
      setShowScorecard(false)
      setShowGameOver(false)
      e.modalOpen = next
      if (e.activeEntry) {
        const shouldRun =
          !next && e.activeEntry.started && !e.activeEntry.state.won && !e.activeEntry.state.outOfSpace
        e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), shouldRun)
      }
      setShowInfo(next)
      syncHud()
    },
    [syncHud],
  )

  const toggleInfoModal = useCallback(() => {
    setInfoModalOpen(!showInfo)
  }, [setInfoModalOpen, showInfo])

  // Client-only UTC bootstrap (in-memory session state only — zero browser storage keys)
  useEffect(() => {
    const dayKey = getUtcDayKey()
    const e = engRef.current
    e.dayKey = dayKey
    e.mode = 'daily'
    e.runToken++
    const dailyState = createGameState(getDailyConfig(dayKey))
    e.dailyEntry = {
      state: dailyState,
      timer: createRunTimer(Date.now()),
      started: false,
    }
    e.activeEntry = e.dailyEntry
    e.elapsedSec = 0
    audioRef.current = createBotanicalDewdropAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computeDewdropLayout(e.stageW, e.stageH)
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
  }, [syncHud])

  // Pause-safe accumulating run timer + visibilitychange guard
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return

    const syncTimer = () => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const nextSec = updateRunTimer(entry.timer, Date.now(), isTimerActive())
      if (nextSec !== e.elapsedSec) {
        e.elapsedSec = nextSec
        syncHud()
      }
    }

    const onVisibility = () => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      if (document.visibilityState === 'hidden') {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
      } else {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), isTimerActive())
      }
      syncHud()
    }

    syncTimer()
    const id = window.setInterval(syncTimer, 400)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [isTimerActive, ready, showGameOver, showInfo, showScorecard, syncHud])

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

  // High-DPI Canvas resize + Wave 14 safe render loop (schedule rAF BEFORE renderFrame(now))
  useEffect(() => {
    if (!ready) return
    const wrap = stageWrapRef.current
    const cvs = canvasRef.current
    if (!wrap || !cvs) return
    const ctx = cvs.getContext('2d')
    if (!ctx) return

    const renderFrame = (now: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const { needsMore } = drawDewdropStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        state: entry.state,
        runToken: e.runToken,
        aimAngle: e.aimAngle,
        aiming: e.aiming,
        aimCanceled: e.aimCanceled,
        anims: e.anims,
      })

      if (!needsMore && e.rafId) {
        window.cancelAnimationFrame(e.rafId)
        e.rafId = 0
      }
    }

    const tick = (now: number) => {
      const e = engRef.current
      // Wave 14 Render-Loop Safety: ALWAYS schedule next rAF BEFORE renderFrame(now)
      e.rafId = window.requestAnimationFrame(tick)
      renderFrame(now)
    }

    const scheduleAnim = () => {
      const e = engRef.current
      if (e.rafId) return
      e.rafId = window.requestAnimationFrame(tick)
    }
    scheduleAnimRef.current = scheduleAnim

    const syncSize = () => {
      const e = engRef.current
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rect.width))
      const h = Math.max(280, Math.floor(rect.height))
      cvs.width = Math.floor(w * dpr)
      cvs.height = Math.floor(h * dpr)
      e.stageW = w
      e.stageH = h
      e.layout = computeDewdropLayout(w, h)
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
  }, [ready])

  // Keyboard navigation (Left/Right or A/D fine aim, Space/Enter/ArrowUp fire, S swap, Z/U undo, C Sunbeam, R reset, M mute, Escape close)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showInfo) {
          ev.preventDefault()
          setInfoModalOpen(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        if (showScorecard || showGameOver) {
          ev.preventDefault()
          engRef.current.modalOpen = false
          setShowScorecard(false)
          setShowGameOver(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        const e = engRef.current
        if (e.aiming) {
          ev.preventDefault()
          e.aiming = false
          e.aimCanceled = false
          e.pointerId = null
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showGameOver || showInfo) return
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const st = entry.state
      const key = ev.key
      const controlFocused = isFocusedInteractiveControl(canvasRef.current)

      if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'a' || key === 'A' || key === 'd' || key === 'D') {
        if (st.won || st.outOfSpace) return
        if (controlFocused && !key.startsWith('Arrow')) return
        ev.preventDefault()
        if (controlFocused) canvasRef.current?.focus({ preventScroll: true })
        const step = ev.shiftKey ? 0.025 : 0.065
        const delta = key === 'ArrowLeft' || key === 'a' || key === 'A' ? -step : step
        e.aimAngle = clampAngle(e.aimAngle + delta)
        e.aimCanceled = false
        scheduleAnimRef.current()
        return
      }

      if (key === 'ArrowUp' || key === ' ' || key === 'Enter') {
        if (controlFocused && (key === ' ' || key === 'Enter')) return
        if (st.won || st.outOfSpace) return
        ev.preventDefault()
        fireShot(e.aimAngle)
        return
      }

      if (key === 's' || key === 'S') {
        if (!controlFocused) {
          ev.preventDefault()
          handleSwap()
        }
        return
      }

      if (key === 'z' || key === 'Z' || key === 'u' || key === 'U') {
        if (!controlFocused) {
          ev.preventDefault()
          handleUndo()
        }
        return
      }

      if (key === 'c' || key === 'C') {
        if (!controlFocused) {
          ev.preventDefault()
          handleRescue()
        }
        return
      }

      if (key === 'r' || key === 'R') {
        if (!controlFocused) {
          ev.preventDefault()
          handleRestart()
        }
        return
      }

      if (key === 'm' || key === 'M') {
        if (!controlFocused) {
          ev.preventDefault()
          toggleMute()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    fireShot,
    handleRescue,
    handleRestart,
    handleSwap,
    handleUndo,
    setInfoModalOpen,
    showGameOver,
    showInfo,
    showScorecard,
    toggleMute,
  ])

  const updateAimFromClient = (clientX: number, clientY: number) => {
    const e = engRef.current
    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    const dx = x - e.layout.shooterX
    const dy = y - e.layout.shooterY
    if (dy > e.layout.R * 1.45) {
      e.aimCanceled = true
      return
    }
    e.aimCanceled = false
    e.aimAngle = clampAngle(Math.atan2(Math.min(-8, dy), dx))
  }

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (e.modalOpen || !entry || entry.state.won || entry.state.outOfSpace) return
    if (ev.pointerType === 'mouse' && ev.button !== 0) return

    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const x = ev.clientX - rect.left
    const y = ev.clientY - rect.top

    if (hitTestNextOrb(e.layout, x, y)) {
      ev.preventDefault()
      handleSwap()
      return
    }

    ev.preventDefault()
    e.aiming = true
    e.aimCanceled = false
    e.pointerId = ev.pointerId
    updateAimFromClient(ev.clientX, ev.clientY)
    try {
      cvs.setPointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic pointer capture failure
    }
    scheduleAnimRef.current()
  }

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (e.modalOpen || !entry || entry.state.won || entry.state.outOfSpace) return
    const cvs = canvasRef.current
    if (!cvs) return

    if (e.aiming && (e.pointerId === null || ev.pointerId === e.pointerId)) {
      updateAimFromClient(ev.clientX, ev.clientY)
      scheduleAnimRef.current()
    } else if (ev.pointerType === 'mouse') {
      const rect = cvs.getBoundingClientRect()
      const y = ev.clientY - rect.top
      if (y < e.layout.shooterY) {
        updateAimFromClient(ev.clientX, ev.clientY)
        scheduleAnimRef.current()
      }
    }
  }

  const handleStagePointerUp = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    if (!e.aiming || (e.pointerId !== null && ev.pointerId !== e.pointerId)) return
    updateAimFromClient(ev.clientX, ev.clientY)
    const canceled = e.aimCanceled
    e.aiming = false
    e.aimCanceled = false
    e.pointerId = null
    if (canceled) {
      showToast('Aim canceled')
      scheduleAnimRef.current()
      return
    }
    fireShot(e.aimAngle)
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
      sendHit('dewdrop-pop', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
    }
  }

  // Exact-height SSR / pre-effect skeleton (500px mobile, 560px desktop -> 0.000000 CLS)
  if (!hud) {
    return (
      <div
        className="mx-auto w-full max-w-[520px] select-none"
        data-testid="dewdrop-pop-root"
        data-dewdrop-pop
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
      data-testid="dewdrop-pop-root"
      data-dewdrop-pop
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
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
            data-testid="dewdrop-pop-mode-daily"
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
            data-testid="dewdrop-pop-mode-campaign"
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
              data-testid="dewdrop-pop-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next level"
              data-testid="dewdrop-pop-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="dewdrop-pop-tag"
          >
            #{hud.dayNumber} · {hud.formationLabel}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Dewdrop Pop"
            aria-expanded={showInfo}
            data-testid="dewdrop-pop-info"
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
            data-testid="dewdrop-pop-mute"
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

      {/* Row 2: Compact Conservatory Status Strip (fixed 28px) */}
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--dp-bd)] bg-[var(--dp-card)] px-2 text-[var(--dp-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="dewdrop-pop-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.colorCount} COL`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.formationLabel}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1 font-extrabold ${
              hud.orbsLeft === 0
                ? 'bg-[var(--dp-done-bg)] text-[var(--dp-done-ink)]'
                : 'bg-[var(--dp-gold-bg)] text-[var(--dp-gold-lo)]'
            }`}
            title={`Orbs remaining (Par ${hud.parShots} shots)`}
            data-testid="dewdrop-pop-left"
          >
            {hud.orbsLeft} left
          </span>
          <span className="font-extrabold text-[var(--dp-ink)]" data-testid="dewdrop-pop-score">
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className={`rounded px-1 font-extrabold ${
              hud.streak >= 2
                ? 'bg-[var(--dp-hot-bg)] text-[var(--dp-hot-ink)]'
                : 'text-[var(--dp-soft)]'
            }`}
            data-testid="dewdrop-pop-streak"
          >
            ×{Math.max(1, Math.min(5, hud.streak))}
          </span>
          <span className="font-bold text-[var(--dp-soft)]" data-testid="dewdrop-pop-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Bubble Shooter Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--dp-bg)] text-[var(--dp-ink)] sm:h-[472px]"
        data-testid="dewdrop-pop-workspace"
      >
        {/* High-DPI Botanical Dewdrop Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Dewdrop Pop botanical bubble shooter playfield. Drag anywhere to aim with the wall-bounce guide and release to fire, or tap directly to shoot. Tap the Next orb dock to swap. Keyboard: Left and Right arrows or A and D aim, Space or Enter fires, S swaps, Z or U undoes, C uses Sunbeam Clear, R resets, and Escape closes modals."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={() => {
              engRef.current.aiming = false
              engRef.current.aimCanceled = false
              engRef.current.pointerId = null
              scheduleAnimRef.current()
            }}
            data-testid="dewdrop-pop-canvas"
            className="block h-full w-full cursor-crosshair touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--dp-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showGameOver && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="dewdrop-pop-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--dp-gold-bd)] bg-[var(--dp-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--dp-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Single-Line 44px Action Dock (fixed 58px mobile / 62px desktop, 0 awkward wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.9fr_0.9fr_1.3fr_0.9fr] gap-1 border-t border-[var(--dp-bd)] bg-[var(--dp-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Dewdrop Pop actions"
          data-testid="dewdrop-pop-dock"
        >
          <button
            type="button"
            onClick={handleSwap}
            disabled={hud.won || hud.outOfSpace}
            title="Swap current & next orb (S)"
            data-testid="dewdrop-pop-swap"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--dp-ink)] transition-colors hover:bg-[var(--dp-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)] sm:text-xs"
          >
            <span aria-hidden="true">⇄</span>
            <span>Swap</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won}
            title="Undo last shot (Z / U)"
            data-testid="dewdrop-pop-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--dp-ink)] transition-colors hover:bg-[var(--dp-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)] sm:text-xs"
          >
            <span aria-hidden="true">↩</span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.won || hud.rescueUsed}
            title="Sunbeam Clear: vaporize lowest 2 rows & drop detached clusters (C, 1× per board)"
            data-testid="dewdrop-pop-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--dp-gold-bd)] bg-[var(--dp-gold-bg)] px-1 font-mono text-[11px] font-extrabold text-[var(--dp-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.nearDanger ? 'ring-2 ring-[var(--dp-gold)]' : ''
            }`}
          >
            <span>Sunbeam</span>
            <span
              className="rounded-full bg-[var(--dp-card)]/85 px-1 py-0.5 text-[10px] font-bold"
              data-testid="dewdrop-pop-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart conservatory"
            title="Restart conservatory (R)"
            data-testid="dewdrop-pop-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--dp-ink)] transition-colors hover:bg-[var(--dp-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)] sm:text-xs"
          >
            <span aria-hidden="true">↻</span>
            <span>Reset</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed workspace -> 0.000000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dewdrop-pop-win-title"
            data-testid="dewdrop-pop-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--dp-card)] p-3 text-[var(--dp-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--dp-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.formationLabel}`}
                </p>
                <h2
                  id="dewdrop-pop-win-title"
                  className="font-display text-base leading-tight font-extrabold"
                >
                  {hud.mode === 'daily'
                    ? `Daily #${hud.dayNumber} Cleared!`
                    : `Level ${hud.level} Cleared!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  engRef.current.modalOpen = false
                  setShowScorecard(false)
                }}
                aria-label="Close summary"
                data-testid="dewdrop-pop-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--dp-frame2)] bg-[var(--dp-bg)] text-base font-bold text-[var(--dp-ink)] hover:bg-[var(--dp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--dp-gold-bd)] bg-[var(--dp-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--dp-ink)]">
                {hud.formationLabel}
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--dp-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'} · Max ×{Math.max(1, hud.bestStreak)}
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--dp-soft)]">
                {hud.rescueUsed
                  ? 'Conservatory cleared with 1× Sunbeam rescue'
                  : 'Pure botanical precision — zero rescues (+250 pts)!'}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--dp-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="dewdrop-pop-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--dp-soft)]">
                  Shots
                </p>
                <p className="text-base font-black tabular-nums">
                  {hud.shots}/{hud.parShots}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--dp-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="dewdrop-pop-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--dp-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--dp-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="dewdrop-pop-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Dewdrop Pop result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--dp-gold)] bg-[var(--dp-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--dp-ink)] select-text"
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
                  data-testid="dewdrop-pop-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--dp-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY LEVELS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `LEVEL ${hud.level + 1} →`
                      : 'DAILY BOARD →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="dewdrop-pop-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--dp-frame2)] bg-[var(--dp-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--dp-ink)] hover:bg-[var(--dp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Danger-Line Game Over Dialog */}
        {showGameOver && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dewdrop-pop-fail-title"
            data-testid="dewdrop-pop-gameover"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--dp-card)] p-3 text-[var(--dp-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="dewdrop-pop-fail-title"
                  className="font-display text-base font-extrabold"
                >
                  Danger Line Reached
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    engRef.current.modalOpen = false
                    setShowGameOver(false)
                  }}
                  aria-label="Close dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--dp-frame2)] bg-[var(--dp-bg)] text-base font-bold text-[var(--dp-ink)] hover:bg-[var(--dp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dp-soft)]">
                {hud.rescueUsed
                  ? 'Your Sunbeam Clear charge is already spent on this conservatory. Undo your last shot or start a fresh run.'
                  : 'Invoke your once-per-board Sunbeam Clear to vaporize the lowest 2 occupied rows and drop any detached clusters!'}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center font-mono">
                <div className="rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--dp-soft)]">Score</p>
                  <p className="text-sm font-black tabular-nums">
                    {hud.score.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--dp-soft)]">Orbs Left</p>
                  <p className="text-sm font-black tabular-nums">{hud.orbsLeft}</p>
                </div>
                <div className="rounded-xl border border-[var(--dp-bd)] bg-[var(--dp-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--dp-soft)]">Shots</p>
                  <p className="text-sm font-black tabular-nums">{hud.shots}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.rescueUsed && (
                <button
                  type="button"
                  onClick={handleRescue}
                  data-testid="dewdrop-pop-fail-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--dp-gold-bd)] bg-[var(--dp-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--dp-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
                >
                  ✦ SUNBEAM CLEAR (1×)
                </button>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={hud.undoCount === 0}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--dp-frame2)] bg-[var(--dp-bg)] px-3 font-mono text-xs font-extrabold text-[var(--dp-ink)] hover:bg-[var(--dp-bg2)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
                >
                  ↩ UNDO SHOT
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="dewdrop-pop-fail-restart"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--dp-ink)] px-3 font-mono text-xs font-extrabold text-[var(--dp-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
                >
                  ↻ RESTART
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline How to Play Dialog (pauses timer immediately via setInfoModalOpen) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dewdrop-pop-info-title"
            data-testid="dewdrop-pop-info-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--dp-card)] p-3 text-[var(--dp-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="dewdrop-pop-info-title"
                  className="font-display text-base font-extrabold"
                >
                  How to Play Dewdrop Pop
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  aria-label="Close instructions"
                  data-testid="dewdrop-pop-info-close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--dp-frame2)] bg-[var(--dp-bg)] text-base font-bold text-[var(--dp-ink)] hover:bg-[var(--dp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-gold)]"
                >
                  ×
                </button>
              </div>

              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--dp-soft)]">
                <li>
                  <strong className="text-[var(--dp-ink)]">Aim &amp; Shoot:</strong> Drag anywhere
                  on the conservatory to aim with the wall-bounce guide and release to fire (or tap
                  directly to shoot). Drag below the launcher to cancel.
                </li>
                <li>
                  <strong className="text-[var(--dp-ink)]">Match 3+ &amp; Avalanches:</strong> Pop
                  3+ matching dewdrops (7 distinct emblems). Any island severed from the top ceiling
                  drops for <strong className="text-[var(--dp-ink)]">2× avalanche points</strong>!
                </li>
                <li>
                  <strong className="text-[var(--dp-ink)]">Smart Queue &amp; Swap:</strong> You only
                  receive colors still alive on the board. Tap{' '}
                  <strong className="text-[var(--dp-ink)]">NEXT ⇄</strong>, press{' '}
                  <strong className="text-[var(--dp-ink)]">Swap</strong>, or hit{' '}
                  <strong className="text-[var(--dp-ink)]">S</strong>.
                </li>
                <li>
                  <strong className="text-[var(--dp-ink)]">Drop Pips &amp; Sunbeam 1×:</strong>{' '}
                  Non-popping shots drain a pip beside the launcher; at zero, a new ceiling row
                  descends. <strong className="text-[var(--dp-ink)]">Sunbeam (C)</strong> vaporizes
                  the lowest 2 rows + detached clusters. Keys: ←/→ or A/D aim, Space/Enter fire, Z
                  undo, R reset.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--dp-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-ink)]"
            >
              RESUME CONSERVATORY
            </button>
          </div>
        )}
      </div>

      {/* Screen-reader live region */}
      <p className="sr-only" aria-live="polite" role="status">
        {liveStatus}
      </p>
    </div>
  )
}
