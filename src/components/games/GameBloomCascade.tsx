'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  GRID_SIZE,
  MAX_CAMPAIGN_LEVEL,
  SPECIAL,
  buildShareText,
  computeRating,
  createGameState,
  createRunTimer,
  findValidMoves,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getGoalProgress,
  getUtcDayKey,
  inBounds,
  isAdjacent,
  stateApplyRescue,
  stateSwap,
  stateUndo,
  updateRunTimer,
  type BloomMode,
  type BloomState,
  type GoalProgress,
  type RatingInfo,
  type RunTimer,
  type ValidMove,
} from '@/lib/games/bloomCascade'
import {
  computeBloomLayout,
  drawBloomStage,
  pxToCell,
  spawnBloomParticles,
  triggerRescueBurst,
  triggerSwapAnimations,
  type BloomAnimStore,
  type BloomLayout,
} from '@/lib/games/bloomCascadeCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51]

interface BotanicalBloomAudio {
  select: () => void
  invalid: () => void
  cascade: (waves: number, createdSpecial: boolean) => void
  blast: () => void
  shuffle: () => void
  undo: () => void
  rescue: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalBloomAudio(): BotanicalBloomAudio {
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
      g.gain.linearRampToValueAtTime(vol, t + 0.01)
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
    select() {
      tone(440, 520, 0.055, 0.045, 0, 'sine')
    },
    invalid() {
      tone(240, 180, 0.11, 0.06, 0, 'triangle')
    },
    cascade(waves: number, createdSpecial: boolean) {
      const count = Math.max(2, Math.min(8, (waves || 1) + (createdSpecial ? 2 : 1)))
      for (let i = 0; i < count; i++) {
        tone(
          PENTATONIC[i],
          PENTATONIC[i] * 1.015,
          0.19,
          0.065,
          i * 0.048,
          (i & 1) === 1 ? 'triangle' : 'sine',
        )
      }
    },
    blast() {
      tone(190, 95, 0.22, 0.08, 0, 'triangle')
      tone(784, 1046.5, 0.24, 0.055, 0.04, 'sine')
    },
    shuffle() {
      ;[523, 659, 784].forEach((f, i) => tone(f, f * 1.05, 0.14, 0.05, i * 0.045, 'triangle'))
    },
    undo() {
      tone(392, 294, 0.1, 0.055, 0, 'sine')
    },
    rescue() {
      ;[523, 659, 784, 1046, 1318].forEach((f, i) =>
        tone(f, f * 1.02, 0.26, 0.07, i * 0.05, 'triangle'),
      )
    },
    win() {
      ;[523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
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
  state: BloomState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: BloomMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly title: string
  readonly goalType: 'frost' | 'petals' | 'score'
  readonly colorCount: number
  readonly goal: GoalProgress
  readonly movesLeft: number
  readonly movesUsed: number
  readonly score: number
  readonly bestCascade: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly won: boolean
  readonly outOfMoves: boolean
  readonly rating: RatingInfo
  readonly shareText: string
  readonly activeHintPair: string
}

function buildHudSnapshot(
  st: BloomState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  activeHint: ValidMove | null,
): HudSnapshot {
  const rating = computeRating(st)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    title: st.config.title,
    goalType: st.config.goalType,
    colorCount: st.config.colorCount,
    goal: getGoalProgress(st),
    movesLeft: st.movesLeft,
    movesUsed: st.movesUsed,
    score: st.score,
    bestCascade: st.bestCascade,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    won: st.won,
    outOfMoves: st.outOfMoves,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
    activeHintPair: activeHint ? `${activeHint.r1},${activeHint.c1},${activeHint.r2},${activeHint.c2}` : '',
  }
}

export function GameBloomCascade() {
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
  const audioRef = useRef<BotanicalBloomAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: BloomMode
    campaignLevel: number
    runToken: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: BloomLayout
    selected: { r: number; c: number } | null
    cursor: { r: number; c: number; visible: boolean }
    drag: { r: number; c: number; x0: number; y0: number; pid: number; swapped: boolean } | null
    lastInputMs: number
    hintMove: ValidMove | null
    hintForcedUntil: number
    anims: BloomAnimStore
    analyticsStarted: boolean
    reduced: boolean
    modalOpen: boolean
    rafId: number
    lastRafNow: number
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
    layout: computeBloomLayout(320, 354),
    selected: null,
    cursor: { r: 3, c: 3, visible: false },
    drag: null,
    lastInputMs: 0,
    hintMove: null,
    hintForcedUntil: 0,
    anims: {
      swapAnim: null,
      dropAnims: [],
      beams: [],
      rings: [],
      particles: [],
      popups: [],
    },
    analyticsStarted: false,
    reduced: false,
    modalOpen: false,
    rafId: 0,
    lastRafNow: 0,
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
    e.anims.swapAnim = null
    e.anims.dropAnims = []
    e.anims.beams = []
    e.anims.rings = []
    e.anims.particles = []
    e.anims.popups = []
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    if (!e.activeEntry) return
    setHud(
      buildHudSnapshot(
        e.activeEntry.state,
        e.campaignLevel,
        e.dayKey,
        e.elapsedSec,
        e.hintMove,
      ),
    )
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
    if (entry.state.won || entry.state.outOfMoves) return false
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
      sendHit('bloom-cascade', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: BloomMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.runToken++
      e.selected = null
      e.drag = null
      e.hintMove = null
      e.hintForcedUntil = 0
      e.lastInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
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
      e.layout = computeBloomLayout(e.stageW, e.stageH)

      e.modalOpen = entry.state.won || entry.state.outOfMoves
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
      } else if (entry.state.outOfMoves) {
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
    sendHit('bloom-cascade', 'finish')
    spawnBloomParticles(
      e.anims,
      e.layout.stageW * 0.5,
      e.layout.stageH * 0.36,
      26,
      ['#fde078', '#6ae09e', '#74c4ff', '#ff8ea2', '#fffef8'],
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
        setLiveStatus('Garden in full bloom! Goal completed.')
      }
    }, e.reduced ? 30 : 380)
  }, [syncHud])

  const triggerOutOfMovesFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.outOfMoves || entry.state.won) return
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    e.modalOpen = true
    setShowInfo(false)
    setShowScorecard(false)
    setShowGameOver(true)
    setLiveStatus('Out of moves on this garden.')
    syncHud()
  }, [syncHud])

  const performSwap = useCallback(
    (r1: number, c1: number, r2: number, c2: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || entry.state.outOfMoves) return
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()

      e.selected = null
      e.hintMove = null
      e.hintForcedUntil = 0
      e.lastInputMs = nowPerf

      const res = stateSwap(entry.state, r1, c1, r2, c2)
      if (!res.swapped) {
        if (res.invalid) {
          audioRef.current?.invalid()
          if (!e.reduced) {
            e.anims.swapAnim = { r1, c1, r2, c2, invalid: true, t0: nowPerf, dur: 190 }
          }
          scheduleAnimRef.current()
        }
        return
      }

      ensureEntryStarted()

      if (res.comboLabel || (res.fx && res.fx.length > 0)) {
        audioRef.current?.blast()
      }
      audioRef.current?.cascade(res.cascadeWaves ?? 1, (res.createdSpecials?.length ?? 0) > 0)
      if (res.shuffled) audioRef.current?.shuffle()

      triggerSwapAnimations(e.anims, e.layout, res, nowPerf, e.reduced)

      if (res.comboLabel) {
        const msg = `${res.comboLabel} +${res.points ?? 0}`
        showToast(msg)
        setLiveStatus(msg)
      } else if (res.shuffled) {
        const msg = 'No moves left — Garden auto-shuffled!'
        showToast(msg)
        setLiveStatus(msg)
      } else if (res.createdSpecials && res.createdSpecials.length > 0) {
        const sp = res.createdSpecials[0].special
        const spName =
          sp === SPECIAL.SUNBURST
            ? 'Rainbow Sunburst'
            : sp === SPECIAL.BOMB
              ? 'Blossom Bomb'
              : 'Striped Petal'
        const msg = `Created ${spName}!`
        showToast(msg)
        setLiveStatus(msg)
      } else if ((res.cascadeWaves ?? 1) >= 2) {
        const msg = `×${res.cascadeWaves} Cascade! +${res.points ?? 0}`
        showToast(msg)
        setLiveStatus(msg)
      }

      syncHud()
      scheduleAnimRef.current()

      if (res.won) {
        triggerWinFlow()
      } else if (res.outOfMoves) {
        triggerOutOfMovesFlow()
      }
    },
    [ensureEntryStarted, showToast, syncHud, triggerOutOfMovesFlow, triggerWinFlow],
  )

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.outOfMoves) return
    const mv = findValidMoves(entry.state.grid)[0] ?? null
    if (!mv) return
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hintMove = mv
    e.hintForcedUntil = nowPerf + 3800
    e.lastInputMs = nowPerf
    audioRef.current?.select()
    const msg =
      mv.kind === 'combo'
        ? 'Hint: Swap two adjacent boosters for a combo!'
        : 'Hint highlighted on the board!'
    showToast(msg)
    setLiveStatus(msg)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won) return
    const res = stateUndo(entry.state)
    if (!res) return
    e.selected = null
    e.hintMove = null
    e.hintForcedUntil = 0
    e.anims.swapAnim = null
    e.anims.dropAnims = []
    e.modalOpen = false
    setShowGameOver(false)
    audioRef.current?.undo()
    const msg = res.rescueUsed
      ? 'Swap undone — +5 & Bomb rescue remains used'
      : 'Last swap undone'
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

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.selected = null
    e.hintMove = null
    e.hintForcedUntil = 0
    e.lastInputMs = nowPerf
    e.modalOpen = false
    setShowGameOver(false)
    audioRef.current?.rescue()

    triggerRescueBurst(e.anims, e.layout, res.bombPos.r, res.bombPos.c, nowPerf, e.reduced)

    const msg = '+5 Moves & Blossom Bomb placed!'
    showToast(msg)
    setLiveStatus(msg)
    syncHud()
    scheduleAnimRef.current()
  }, [ensureEntryStarted, showToast, syncHud])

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
    e.selected = null
    e.drag = null
    e.hintMove = null
    e.hintForcedUntil = 0
    e.lastInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.modalOpen = false
    clearAnims()
    setShowScorecard(false)
    setShowGameOver(false)
    setShowInfo(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Garden reset')
    setLiveStatus('Garden board reset.')
    syncHud()
    scheduleAnimRef.current()
  }, [clearAnims, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.select()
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
          !next && e.activeEntry.started && !e.activeEntry.state.won && !e.activeEntry.state.outOfMoves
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

  // Client-only UTC bootstrap (in-memory tab state only — zero browser storage keys)
  useEffect(() => {
    const dayKey = getUtcDayKey()
    const e = engRef.current
    e.dayKey = dayKey
    e.mode = 'daily'
    e.runToken++
    e.lastInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const dailyState = createGameState(getDailyConfig(dayKey))
    e.dailyEntry = {
      state: dailyState,
      timer: createRunTimer(Date.now()),
      started: false,
    }
    e.activeEntry = e.dailyEntry
    e.elapsedSec = 0
    audioRef.current = createBotanicalBloomAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computeBloomLayout(e.stageW, e.stageH)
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

  // Pause-safe accumulating run timer + visibilitychange guard + 5s idle smart hint check
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return

    const syncTimerAndIdle = () => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const nextSec = updateRunTimer(entry.timer, Date.now(), isTimerActive())
      if (nextSec !== e.elapsedSec) {
        e.elapsedSec = nextSec
        syncHud()
      }
      // Wake animation loop after 5s of idle play to shimmer a valid move hint
      if (!entry.state.won && !entry.state.outOfMoves && !e.modalOpen) {
        const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
        if (Math.max(0, nowPerf - e.lastInputMs) >= 5000) {
          if (!e.hintMove) {
            e.hintMove = findValidMoves(entry.state.grid)[0] ?? null
          }
          if (e.hintMove) {
            scheduleAnimRef.current()
          }
        }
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

    syncTimerAndIdle()
    const id = window.setInterval(syncTimerAndIdle, 400)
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
      const prevNow = e.lastRafNow || now
      const dt = Math.max(0, Math.min(0.05, (now - prevNow) / 1000))
      e.lastRafNow = now

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      let showHint = false
      if (!entry.state.won && !entry.state.outOfMoves && !e.modalOpen) {
        const idleElapsed = Math.max(0, now - e.lastInputMs)
        if (now < e.hintForcedUntil || idleElapsed >= 5000) {
          if (!e.hintMove) {
            e.hintMove = findValidMoves(entry.state.grid)[0] ?? null
          }
          showHint = Boolean(e.hintMove)
        }
      }

      const canvasFocused =
        typeof document !== 'undefined' && document.activeElement === cvs

      const { needsMore } = drawBloomStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        dt,
        state: entry.state,
        selected: e.selected,
        cursor: e.cursor,
        canvasFocused,
        hintMove: e.hintMove,
        showHint,
        reduced: e.reduced,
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
      const h = Math.max(260, Math.floor(rect.height))
      cvs.width = Math.floor(w * dpr)
      cvs.height = Math.floor(h * dpr)
      e.stageW = w
      e.stageH = h
      e.layout = computeBloomLayout(w, h)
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

  // Keyboard navigation (Arrows move/swap, Space/Enter select/swap, H hint, Z/U undo, B rescue, R reset, M mute, Esc close)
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
        if (e.selected) {
          ev.preventDefault()
          e.selected = null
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

      const arrowMap: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      }

      if (arrowMap[key]) {
        if (st.won || st.outOfMoves) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursor.visible = true
        e.lastInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const [dr, dc] = arrowMap[key]
        const nr = Math.max(0, Math.min(GRID_SIZE - 1, e.cursor.r + dr))
        const nc = Math.max(0, Math.min(GRID_SIZE - 1, e.cursor.c + dc))
        if (
          e.selected &&
          e.selected.r === e.cursor.r &&
          e.selected.c === e.cursor.c &&
          (nr !== e.cursor.r || nc !== e.cursor.c)
        ) {
          const sr = e.selected.r
          const sc = e.selected.c
          e.cursor.r = nr
          e.cursor.c = nc
          performSwap(sr, sc, nr, nc)
          return
        }
        e.cursor.r = nr
        e.cursor.c = nc
        scheduleAnimRef.current()
        return
      }

      if (key === ' ' || key === 'Enter') {
        if (controlFocused) return
        if (st.won || st.outOfMoves) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursor.visible = true
        e.lastInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const r = e.cursor.r
        const c = e.cursor.c
        if (e.selected) {
          if (e.selected.r === r && e.selected.c === c) {
            e.selected = null
          } else if (isAdjacent(e.selected.r, e.selected.c, r, c)) {
            performSwap(e.selected.r, e.selected.c, r, c)
            return
          } else {
            e.selected = { r, c }
            audioRef.current?.select()
          }
        } else {
          e.selected = { r, c }
          audioRef.current?.select()
        }
        scheduleAnimRef.current()
        return
      }

      if (key === 'h' || key === 'H') {
        if (!controlFocused) {
          ev.preventDefault()
          handleHint()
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

      if (key === 'b' || key === 'B') {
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
    handleHint,
    handleRescue,
    handleRestart,
    handleUndo,
    performSwap,
    setInfoModalOpen,
    showGameOver,
    showInfo,
    showScorecard,
    toggleMute,
  ])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (e.modalOpen || !entry || entry.state.won || entry.state.outOfMoves) return
    if (ev.pointerType === 'mouse' && ev.button !== 0) return

    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const x = ev.clientX - rect.left
    const y = ev.clientY - rect.top
    const cell = pxToCell(e.layout, x, y)
    if (!cell) {
      e.selected = null
      scheduleAnimRef.current()
      return
    }

    ev.preventDefault()
    e.cursor.r = cell.r
    e.cursor.c = cell.c
    e.lastInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.drag = { r: cell.r, c: cell.c, x0: x, y0: y, pid: ev.pointerId, swapped: false }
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
    if (
      !e.drag ||
      e.drag.swapped ||
      e.drag.pid !== ev.pointerId ||
      e.modalOpen ||
      !entry ||
      entry.state.won ||
      entry.state.outOfMoves
    ) {
      return
    }
    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const x = ev.clientX - rect.left
    const y = ev.clientY - rect.top
    const dx = x - e.drag.x0
    const dy = y - e.drag.y0
    const threshold = Math.max(12, e.layout.cell * 0.32)
    if (Math.hypot(dx, dy) >= threshold) {
      const nr = e.drag.r + (Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 1 : -1) : 0)
      const nc = e.drag.c + (Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : -1) : 0)
      e.drag.swapped = true
      if (inBounds(nr, nc)) {
        performSwap(e.drag.r, e.drag.c, nr, nc)
      }
    }
  }

  const handleStagePointerUp = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    if (!e.drag || e.drag.pid !== ev.pointerId) return
    const d = e.drag
    e.drag = null
    if (d.swapped) return

    if (e.selected) {
      if (e.selected.r === d.r && e.selected.c === d.c) {
        e.selected = null
      } else if (isAdjacent(e.selected.r, e.selected.c, d.r, d.c)) {
        performSwap(e.selected.r, e.selected.c, d.r, d.c)
        return
      } else {
        e.selected = { r: d.r, c: d.c }
        audioRef.current?.select()
      }
    } else {
      e.selected = { r: d.r, c: d.c }
      audioRef.current?.select()
    }
    scheduleAnimRef.current()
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
      sendHit('bloom-cascade', 'share_copy')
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
        data-testid="bloom-cascade-root"
        data-bloom-cascade
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const goalText =
    hud.goalType === 'score'
      ? `${hud.score.toLocaleString('en-US')}/${hud.goal.total.toLocaleString('en-US')}`
      : `${hud.goal.done}/${hud.goal.total}`

  return (
    <div
      className="mx-auto w-full max-w-[520px] select-none"
      data-testid="bloom-cascade-root"
      data-bloom-cascade
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
      data-moves={hud.movesLeft}
      data-score={hud.score}
      data-hint-pair={hud.activeHintPair}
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
            data-testid="bloom-cascade-mode-daily"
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
            data-testid="bloom-cascade-mode-campaign"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'campaign'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            GARDENS
          </button>
        </div>

        {hud.mode === 'campaign' ? (
          <div className="flex shrink-0 items-center gap-1" aria-label="Campaign garden navigation">
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level - 1)}
              disabled={hud.level <= 1}
              aria-label="Previous garden"
              data-testid="bloom-cascade-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next garden"
              data-testid="bloom-cascade-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="bloom-cascade-tag"
          >
            #{hud.dayNumber} · {hud.title}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Bloom Cascade"
            aria-expanded={showInfo}
            data-testid="bloom-cascade-info"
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
            data-testid="bloom-cascade-mute"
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

      {/* Row 2: Compact Garden Status Strip (fixed 28px) */}
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--bc-bd)] bg-[var(--bc-card)] px-2 text-[var(--bc-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="bloom-cascade-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.colorCount} COL`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1 font-extrabold ${
              hud.goal.pct >= 1
                ? 'bg-[var(--bc-done-bg)] text-[var(--bc-done-ink)]'
                : 'bg-[var(--bc-gold-bg)] text-[var(--bc-gold-lo)]'
            }`}
            title="Goal progress"
            data-testid="bloom-cascade-goal"
          >
            {goalText}
          </span>
          <span
            className={`rounded px-1 font-extrabold ${
              !hud.won && hud.movesLeft <= 4
                ? 'bg-[var(--bc-low-bg)] text-[var(--bc-low-ink)]'
                : 'text-[var(--bc-ink)]'
            }`}
            title="Moves remaining"
            data-testid="bloom-cascade-moves"
          >
            {hud.movesLeft}m
          </span>
          <span className="font-extrabold text-[var(--bc-ink)]" data-testid="bloom-cascade-score">
            {hud.score.toLocaleString('en-US')}
          </span>
          <span className="font-bold text-[var(--bc-soft)]" data-testid="bloom-cascade-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Match-3 Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--bc-bg)] text-[var(--bc-ink)] sm:h-[472px]"
        data-testid="bloom-cascade-workspace"
      >
        {/* High-DPI Botanical Match-3 Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Bloom Cascade 8x8 botanical match-3 playfield. Swipe or tap two adjacent tiles to match 3 or more identical emblems. Create Striped Petals with 4, Blossom Bombs with L or T shapes, and Rainbow Sunbursts with 5. Swap any two boosters for combos. Keyboard: Arrow keys move cursor and swap selected tile, Space or Enter selects, H highlights a hint, Z or U undoes, B uses +5 Moves and Blossom Bomb, R resets, M mutes, and Escape closes modals."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={() => {
              engRef.current.drag = null
            }}
            data-testid="bloom-cascade-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--bc-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showGameOver && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="bloom-cascade-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--bc-gold-bd)] bg-[var(--bc-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--bc-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Single-Line 44px Action Dock (fixed 58px mobile / 62px desktop, 0 awkward wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.88fr_0.88fr_1.42fr_0.88fr] gap-1 border-t border-[var(--bc-bd)] bg-[var(--bc-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Bloom Cascade actions"
          data-testid="bloom-cascade-dock"
        >
          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won || hud.outOfMoves}
            title="Highlight a high-priority swap (H)"
            data-testid="bloom-cascade-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--bc-ink)] transition-colors hover:bg-[var(--bc-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)] sm:text-xs"
          >
            <span aria-hidden="true">✧</span>
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won}
            title="Undo last swap (Z / U)"
            data-testid="bloom-cascade-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--bc-ink)] transition-colors hover:bg-[var(--bc-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)] sm:text-xs"
          >
            <span aria-hidden="true">↩</span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.won || hud.rescueUsed}
            title="Add +5 Moves and place a Blossom Bomb on the board (B, 1× per board)"
            data-testid="bloom-cascade-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bc-gold-bd)] bg-[var(--bc-gold-bg)] px-1 font-mono text-[11px] font-extrabold text-[var(--bc-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.movesLeft <= 4 ? 'ring-2 ring-[var(--bc-gold)]' : ''
            }`}
          >
            <span>+5 &amp; Bomb</span>
            <span
              className="rounded-full bg-[var(--bc-card)]/85 px-1 py-0.5 text-[10px] font-bold"
              data-testid="bloom-cascade-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart garden"
            title="Restart garden (R)"
            data-testid="bloom-cascade-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--bc-ink)] transition-colors hover:bg-[var(--bc-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)] sm:text-xs"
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
            aria-labelledby="bloom-cascade-win-title"
            data-testid="bloom-cascade-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--bc-card)] p-3 text-[var(--bc-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bc-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `GARDEN ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="bloom-cascade-win-title"
                  className="font-display text-base leading-tight font-extrabold"
                >
                  {hud.mode === 'daily'
                    ? `Daily #${hud.dayNumber} Bloomed!`
                    : `Garden ${hud.level} Bloomed!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  engRef.current.modalOpen = false
                  setShowScorecard(false)
                }}
                aria-label="Close summary"
                data-testid="bloom-cascade-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--bc-frame2)] bg-[var(--bc-bg)] text-base font-bold text-[var(--bc-ink)] hover:bg-[var(--bc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--bc-gold-bd)] bg-[var(--bc-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--bc-ink)]">
                {hud.title}
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--bc-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'} · Max ×{Math.max(1, hud.bestCascade)}
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--bc-soft)]">
                {hud.rescueUsed
                  ? 'Garden completed with +5 Moves & Blossom Bomb!'
                  : `Pure botanical mastery — +${hud.rating.moveBonus} unused moves & +250 purity bonus!`}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--bc-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="bloom-cascade-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--bc-soft)]">
                  Moves Left
                </p>
                <p className="text-base font-black tabular-nums">{hud.movesLeft}</p>
              </div>
              <div className="rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--bc-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="bloom-cascade-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--bc-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--bc-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="bloom-cascade-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Bloom Cascade result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--bc-gold)] bg-[var(--bc-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--bc-ink)] select-text"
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
                  data-testid="bloom-cascade-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--bc-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY GARDENS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `GARDEN ${hud.level + 1} →`
                      : 'DAILY BOARD →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="bloom-cascade-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--bc-frame2)] bg-[var(--bc-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--bc-ink)] hover:bg-[var(--bc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Out-of-Moves Dialog */}
        {showGameOver && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bloom-cascade-fail-title"
            data-testid="bloom-cascade-gameover"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--bc-card)] p-3 text-[var(--bc-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="bloom-cascade-fail-title"
                  className="font-display text-base font-extrabold"
                >
                  Out of Moves
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    engRef.current.modalOpen = false
                    setShowGameOver(false)
                  }}
                  aria-label="Close dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--bc-frame2)] bg-[var(--bc-bg)] text-base font-bold text-[var(--bc-ink)] hover:bg-[var(--bc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--bc-soft)]">
                {hud.rescueUsed
                  ? 'Your +5 Moves & Blossom Bomb charge is already spent on this garden. Undo your last swap or restart fresh.'
                  : 'Use your once-per-board +5 Moves & Blossom Bomb rescue to add five moves and place a 3×3 Blossom Bomb directly onto the grid!'}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center font-mono">
                <div className="rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--bc-soft)]">Score</p>
                  <p className="text-sm font-black tabular-nums">
                    {hud.score.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--bc-soft)]">Progress</p>
                  <p className="text-sm font-black tabular-nums">
                    {Math.round(hud.goal.pct * 100)}%
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bc-bd)] bg-[var(--bc-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--bc-soft)]">Max Chain</p>
                  <p className="text-sm font-black tabular-nums">×{Math.max(1, hud.bestCascade)}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.rescueUsed && (
                <button
                  type="button"
                  onClick={handleRescue}
                  data-testid="bloom-cascade-fail-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--bc-gold-bd)] bg-[var(--bc-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--bc-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
                >
                  ✦ +5 MOVES &amp; BLOSSOM BOMB (1×)
                </button>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={hud.undoCount === 0}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--bc-frame2)] bg-[var(--bc-bg)] px-3 font-mono text-xs font-extrabold text-[var(--bc-ink)] hover:bg-[var(--bc-bg2)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
                >
                  ↩ UNDO SWAP
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="bloom-cascade-fail-restart"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--bc-ink)] px-3 font-mono text-xs font-extrabold text-[var(--bc-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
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
            aria-labelledby="bloom-cascade-info-title"
            data-testid="bloom-cascade-info-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--bc-card)] p-3 text-[var(--bc-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="bloom-cascade-info-title"
                  className="font-display text-base font-extrabold"
                >
                  How to Play Bloom Cascade
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  aria-label="Close instructions"
                  data-testid="bloom-cascade-info-close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--bc-frame2)] bg-[var(--bc-bg)] text-base font-bold text-[var(--bc-ink)] hover:bg-[var(--bc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-gold)]"
                >
                  ×
                </button>
              </div>

              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--bc-soft)]">
                <li>
                  <strong className="text-[var(--bc-ink)]">Swap &amp; Cascade:</strong> Swipe or
                  tap two adjacent tiles to match <strong className="text-[var(--bc-ink)]">3+</strong>{' '}
                  identical botanical emblems. Falling tiles trigger escalating cascade multipliers
                  up to <strong className="text-[var(--bc-ink)]">×6</strong>.
                </li>
                <li>
                  <strong className="text-[var(--bc-ink)]">Special Boosters:</strong>{' '}
                  <strong className="text-[var(--bc-ink)]">4-in-a-row</strong> crafts a Striped
                  Petal (full row/col), <strong className="text-[var(--bc-ink)]">L/T (5+)</strong>{' '}
                  crafts a Blossom Bomb (3×3), and{' '}
                  <strong className="text-[var(--bc-ink)]">5-in-a-row</strong> crafts a Rainbow
                  Sunburst (clears 1 color).
                </li>
                <li>
                  <strong className="text-[var(--bc-ink)]">Booster Combos:</strong> Swap any two
                  adjacent boosters: Striped+Striped (Petal Cross), Striped+Bomb (3×3 Mega Cross),
                  Bomb+Bomb (5×5 Super Blossom), Sunburst+Booster (turns every tile of that color
                  into boosters), or Sunburst+Sunburst (Solar Sweep!).
                </li>
                <li>
                  <strong className="text-[var(--bc-ink)]">Controls &amp; Rescue:</strong> Use{' '}
                  <strong className="text-[var(--bc-ink)]">+5 &amp; Bomb (B)</strong> once per
                  garden. Keys: Arrows move/swap, Space/Enter select, H hint, Z/U undo, R reset, M
                  mute, Esc close.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--bc-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bc-ink)]"
            >
              RESUME GARDEN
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
