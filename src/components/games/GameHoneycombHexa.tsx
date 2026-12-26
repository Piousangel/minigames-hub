'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HONEYCOMB_PALETTES,
  MAX_CAMPAIGN_LEVEL,
  buildShareText,
  computeRating,
  countOpenEmptyCells,
  createGameState,
  createRunTimer,
  findBestPlacementHint,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getUtcDayKey,
  stateApplyRescue,
  statePlaceTrayStack,
  stateUndo,
  updateRunTimer,
  type HexBoardShape,
  type HintSuggestion,
  type HoneycombMode,
  type HoneycombState,
  type RatingInfo,
  type RunTimer,
} from '@/lib/games/honeycombHexa'
import {
  computeHoneycombLayout,
  drawHoneycombStage,
  hitTestBoardHex,
  hitTestTraySlot,
  spawnHoneycombParticles,
  triggerCascadeAnimations,
  type HoneycombAnimStore,
  type HoneycombDragState,
  type HoneycombLayout,
} from '@/lib/games/honeycombHexaCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface BotanicalMarimbaAudio {
  pick: () => void
  place: () => void
  flip: (step: number) => void
  clear: (combo: number) => void
  undo: () => void
  hint: () => void
  rescue: () => void
  locked: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalMarimbaAudio(): BotanicalMarimbaAudio {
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

  const marimba = (freq: number, dur: number, vol: number, delay = 0) => {
    const ac = ensure()
    if (!ac) return
    try {
      const t = ac.currentTime + delay
      const osc = ac.createOscillator()
      const harm = ac.createOscillator()
      const g = ac.createGain()
      const hg = ac.createGain()
      osc.type = 'sine'
      harm.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      harm.frequency.setValueAtTime(freq * 4, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(vol, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.001, t + dur)
      hg.gain.setValueAtTime(vol * 0.22, t)
      hg.gain.exponentialRampToValueAtTime(0.0008, t + Math.min(0.045, dur * 0.4))
      osc.connect(g)
      harm.connect(hg)
      hg.connect(g)
      g.connect(ac.destination)
      osc.onended = () => {
        try {
          osc.disconnect()
          harm.disconnect()
          hg.disconnect()
          g.disconnect()
        } catch {
          // ignore teardown errors
        }
      }
      osc.start(t)
      harm.start(t)
      osc.stop(t + dur + 0.02)
      harm.stop(t + dur + 0.02)
    } catch {
      // ignore audio scheduling errors
    }
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    pick() {
      marimba(392, 0.09, 0.065)
    },
    place() {
      marimba(293.66, 0.11, 0.085)
      marimba(440, 0.09, 0.048, 0.02)
    },
    flip(step: number) {
      const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99, 880]
      marimba(scale[Math.max(0, step) % scale.length], 0.13, 0.07, Math.min(0.3, step * 0.05))
    },
    clear(combo: number) {
      const base = 440 * Math.pow(1.06, Math.min(8, Math.max(0, combo - 1)))
      ;[1, 1.25, 1.5, 2].forEach((m, i) => marimba(base * m, 0.26, 0.085, i * 0.045))
    },
    undo() {
      marimba(349.23, 0.1, 0.065)
      marimba(293.66, 0.1, 0.055, 0.04)
    },
    hint() {
      marimba(523.25, 0.14, 0.065)
      marimba(659.25, 0.16, 0.065, 0.05)
    },
    rescue() {
      ;[392, 523.25, 659.25, 783.99].forEach((f, i) => marimba(f, 0.24, 0.085, i * 0.05))
    },
    locked() {
      marimba(185, 0.09, 0.055)
    },
    win() {
      ;[392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) =>
        marimba(f, 0.36, 0.095, i * 0.06),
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
  state: HoneycombState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: HoneycombMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly shape: HexBoardShape
  readonly apiaryName: string
  readonly colorCount: number
  readonly clearedTiles: number
  readonly goalTiles: number
  readonly score: number
  readonly combo: number
  readonly bestCombo: number
  readonly moves: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly openEmptyCount: number
  readonly won: boolean
  readonly outOfSpace: boolean
  readonly rating: RatingInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: HoneycombState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
): HudSnapshot {
  const rating = computeRating(st, elapsedSec)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    shape: st.config.shape,
    apiaryName: st.config.name,
    colorCount: st.config.colorCount,
    clearedTiles: st.clearedTiles,
    goalTiles: st.goalTiles,
    score: st.score,
    combo: st.combo,
    bestCombo: st.bestCombo,
    moves: st.moves,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    openEmptyCount: countOpenEmptyCells(st),
    won: st.won,
    outOfSpace: st.outOfSpace,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
  }
}

export function GameHoneycombHexa() {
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
  const audioRef = useRef<BotanicalMarimbaAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: HoneycombMode
    campaignLevel: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: HoneycombLayout
    selectedTray: number
    selectedBoardCell: number
    drag: HoneycombDragState | null
    kbActive: boolean
    kbCell: number
    hint: HintSuggestion | null
    anims: HoneycombAnimStore
    analyticsStarted: boolean
    reduced: boolean
    modalOpen: boolean
    rafId: number
  }>({
    dayKey: '',
    mode: 'daily',
    campaignLevel: 1,
    activeEntry: null,
    dailyEntry: null,
    campaignCache: new Map(),
    elapsedSec: 0,
    stageW: 320,
    stageH: 354,
    layout: computeHoneycombLayout(320, 354, []),
    selectedTray: -1,
    selectedBoardCell: -1,
    drag: null,
    kbActive: false,
    kbCell: 0,
    hint: null,
    anims: { flyers: [], rings: [], particles: [], popups: [] },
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
    e.anims.flyers = []
    e.anims.rings = []
    e.anims.particles = []
    e.anims.popups = []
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
      sendHit('honeycomb-hexa', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: HoneycombMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.selectedTray = -1
      e.selectedBoardCell = -1
      e.drag = null
      e.hint = null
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
      e.kbActive = false
      const firstOpen = entry.state.cells.findIndex((c) => c.locked === 0 && c.stack.length === 0)
      e.kbCell = firstOpen >= 0 ? firstOpen : 0
      clearAnims()
      e.layout = computeHoneycombLayout(e.stageW, e.stageH, entry.state.cells)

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
    sendHit('honeycomb-hexa', 'finish')
    spawnHoneycombParticles(
      e.anims,
      e.layout.stageW * 0.5,
      e.layout.trayTop * 0.45,
      28,
      ['#f6c14c', '#d98614', '#4fbe80', '#f27086', '#fffdf7'],
      nowPerf,
      e.reduced,
    )
    syncHud()
    scheduleAnimRef.current()

    window.clearTimeout(modalTimerRef.current)
    modalTimerRef.current = window.setTimeout(() => {
      const latest = engRef.current.activeEntry?.state
      if (latest?.won) {
        engRef.current.modalOpen = true
        setToast('')
        setUtcCountdown(formatUtcCountdown())
        setCopyStatus('idle')
        setShowInfo(false)
        setShowGameOver(false)
        setShowScorecard(true)
        setLiveStatus('Honeycomb goal harvested! Board cleared.')
      }
    }, e.reduced ? 30 : 380)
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
    setLiveStatus('Honeycomb full. No empty hexes remain.')
    syncHud()
  }, [syncHud])

  const applyPlayerPlacement = useCallback(
    (slotIdx: number, cellIdx: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || entry.state.outOfSpace) return
      ensureEntryStarted()
      const res = statePlaceTrayStack(entry.state, slotIdx, cellIdx)
      if (!res.placed) {
        audioRef.current?.locked()
        if (res.reason === 'locked') {
          showToast('Frost hex locked — burst an adjacent stack first!')
        } else if (res.reason === 'occupied') {
          showToast('Choose an empty honeycomb hex')
        }
        return
      }

      e.selectedTray = -1
      e.selectedBoardCell = -1
      e.hint = null
      audioRef.current?.place()

      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
      let flipStep = 0
      for (const ev of res.trace) {
        if (ev.type === 'transfer') {
          audioRef.current?.flip(flipStep++)
        } else if (ev.type === 'clear') {
          audioRef.current?.clear(ev.combo)
        }
      }
      triggerCascadeAnimations(e.anims, e.layout, res.trace, nowPerf, e.reduced)

      if (res.cleared > 0) {
        const msg = `Burst +${res.cleared} tiles${res.maxCombo > 1 ? ` (×${res.maxCombo} Cascade!)` : ''}`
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

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won) return
    const res = stateUndo(entry.state)
    if (!res) return
    e.selectedTray = -1
    e.selectedBoardCell = -1
    e.hint = null
    e.modalOpen = false
    setShowGameOver(false)
    audioRef.current?.undo()
    const msg = res.rescueUsed
      ? 'Undone — Honey Clear remains spent'
      : 'Last placement undone'
    showToast(msg)
    setLiveStatus(msg)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won) return
    if (entry.state.outOfSpace) {
      showToast(
        entry.state.rescueUsed
          ? 'No open hexes left — tap Reset for a fresh hive'
          : 'Hive full — use Clear 1× to free space!',
      )
      return
    }
    const suggestion = findBestPlacementHint(entry.state)
    if (!suggestion) {
      showToast('No open hexes available — try Clear 1×')
      return
    }
    e.hint = suggestion
    e.selectedTray = suggestion.slotIdx
    e.selectedBoardCell = -1
    e.kbActive = true
    e.kbCell = suggestion.cellIdx
    audioRef.current?.hint()
    const pal =
      HONEYCOMB_PALETTES[suggestion.color % HONEYCOMB_PALETTES.length] ?? HONEYCOMB_PALETTES[0]
    const detail =
      suggestion.expectedCleared > 0
        ? `bursts +${suggestion.expectedCleared} ${pal.name} tiles!`
        : suggestion.matchingNeighbors > 0
          ? `merges with adjacent ${pal.name}`
          : `opens central space`
    const msg = `Hint: Tray ${suggestion.slotIdx + 1} → ${detail}`
    showToast(msg)
    setLiveStatus(msg)
    scheduleAnimRef.current()
  }, [showToast])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.rescueUsed) return
    ensureEntryStarted()
    const res = stateApplyRescue(entry.state, e.selectedBoardCell)
    if (!res) return

    e.selectedTray = -1
    e.selectedBoardCell = -1
    e.hint = null
    e.modalOpen = false
    setShowGameOver(false)
    audioRef.current?.rescue()

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (res.targetId >= 0 && e.layout.cellPos[res.targetId]) {
      const p = e.layout.cellPos[res.targetId]
      const pal =
        HONEYCOMB_PALETTES[res.removedColor % HONEYCOMB_PALETTES.length] ?? HONEYCOMB_PALETTES[0]
      spawnHoneycombParticles(
        e.anims,
        p.x,
        p.y - e.layout.layerH * 2,
        16,
        [pal.hi, '#f6c14c', '#fffdf7'],
        nowPerf,
        e.reduced,
      )
      if (!e.reduced) {
        e.anims.rings.push({
          x: p.x,
          y: p.y,
          color: '#f2b53d',
          t0: nowPerf,
          dur: 500,
          r0: Math.max(4, e.layout.hexR * 0.35),
          r1: Math.max(12, e.layout.hexR * 1.55),
        })
      }
    }

    const msg =
      res.removedCount > 0
        ? `Honey Clear! Removed ${res.removedCount}-tile stack & dealt fresh tray`
        : 'Honey Clear! Fresh 3-stack tray dealt'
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
    entry.state = createGameState(entry.state.config)
    entry.timer.elapsedMs = 0
    entry.timer.lastMs = Date.now()
    entry.timer.running = false
    entry.started = false
    e.elapsedSec = 0
    e.selectedTray = -1
    e.selectedBoardCell = -1
    e.drag = null
    e.hint = null
    e.kbActive = false
    const firstOpen = entry.state.cells.findIndex((c) => c.locked === 0 && c.stack.length === 0)
    e.kbCell = firstOpen >= 0 ? firstOpen : 0
    e.modalOpen = false
    clearAnims()
    setShowScorecard(false)
    setShowGameOver(false)
    setShowInfo(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Honeycomb restarted')
    setLiveStatus('Honeycomb restarted.')
    syncHud()
    scheduleAnimRef.current()
  }, [clearAnims, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.pick()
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
    const dailyState = createGameState(getDailyConfig(dayKey))
    e.dailyEntry = {
      state: dailyState,
      timer: createRunTimer(Date.now()),
      started: false,
    }
    e.activeEntry = e.dailyEntry
    e.elapsedSec = 0
    const firstOpen = dailyState.cells.findIndex((c) => c.locked === 0 && c.stack.length === 0)
    e.kbCell = firstOpen >= 0 ? firstOpen : 0
    audioRef.current = createBotanicalMarimbaAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computeHoneycombLayout(e.stageW, e.stageH, dailyState.cells)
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

  // High-DPI 2.5D Canvas resize + Wave 14 safe render loop (schedule rAF BEFORE renderFrame(now))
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
      const { needsMore } = drawHoneycombStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        state: entry.state,
        selectedTray: e.selectedTray,
        selectedBoardCell: e.selectedBoardCell,
        drag: e.drag,
        kbActive: e.kbActive,
        kbCell: e.kbCell,
        hint: e.hint,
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
      const h = Math.max(280, Math.floor(rect.height))
      cvs.width = Math.floor(w * dpr)
      cvs.height = Math.floor(h * dpr)
      e.stageW = w
      e.stageH = h
      e.layout = computeHoneycombLayout(w, h, e.activeEntry?.state.cells ?? [])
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

  // Keyboard navigation (1/2/3 tray, Arrows/WASD hex cursor, Space/Enter place, U/Z undo, H hint, C clear, R reset, M mute, Escape close)
  useEffect(() => {
    const moveKbHex = (dx: number, dy: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won) return
      canvasRef.current?.focus({ preventScroll: true })
      if (!e.kbActive) {
        e.kbActive = true
        if (e.selectedTray < 0) {
          e.selectedTray = entry.state.tray.findIndex(Boolean)
        }
        scheduleAnimRef.current()
        return
      }
      const cur = e.layout.cellPos[e.kbCell]
      if (!cur) return
      let best = e.kbCell
      let bestScore = Infinity
      for (let i = 0; i < entry.state.cells.length; i++) {
        if (i === e.kbCell) continue
        const p = e.layout.cellPos[i]
        if (!p) continue
        const vx = p.x - cur.x
        const vy = p.y - cur.y
        const proj = vx * dx + vy * dy
        if (proj <= 5) continue
        const perp = Math.abs(vx * dy - vy * dx)
        const sc = proj + perp * 2.1
        if (sc < bestScore) {
          bestScore = sc
          best = i
        }
      }
      e.kbCell = best
      scheduleAnimRef.current()
    }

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
        if (e.selectedTray >= 0 || e.selectedBoardCell >= 0 || e.hint) {
          ev.preventDefault()
          e.selectedTray = -1
          e.selectedBoardCell = -1
          e.hint = null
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

      if (key === '1' || key === '2' || key === '3') {
        if (st.won || st.outOfSpace) return
        const slot = Number(key) - 1
        if (st.tray[slot]) {
          ev.preventDefault()
          e.kbActive = true
          e.selectedTray = slot
          e.selectedBoardCell = -1
          audioRef.current?.pick()
          scheduleAnimRef.current()
        }
        return
      }

      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          moveKbHex(0, -1)
        }
        return
      }
      if (key === 'ArrowDown' || key === 's' || key === 'S') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          moveKbHex(0, 1)
        }
        return
      }
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          moveKbHex(-1, 0)
        }
        return
      }
      if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          moveKbHex(1, 0)
        }
        return
      }

      if (key === ' ' || key === 'Enter') {
        if (isFocusedInteractiveControl(canvasRef.current)) return
        if (st.won || st.outOfSpace) return
        ev.preventDefault()
        e.kbActive = true
        const slot =
          e.selectedTray >= 0 && st.tray[e.selectedTray]
            ? e.selectedTray
            : st.tray.findIndex(Boolean)
        if (slot >= 0) {
          applyPlayerPlacement(slot, e.kbCell)
        }
        return
      }

      if (key === 'u' || key === 'U' || key === 'z' || key === 'Z') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleUndo()
        }
        return
      }

      if (key === 'h' || key === 'H') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleHint()
        }
        return
      }

      if (key === 'c' || key === 'C') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleRescue()
        }
        return
      }

      if (key === 'r' || key === 'R') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleRestart()
        }
        return
      }

      if (key === 'm' || key === 'M') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          toggleMute()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    applyPlayerPlacement,
    handleHint,
    handleRescue,
    handleRestart,
    handleUndo,
    setInfoModalOpen,
    showGameOver,
    showInfo,
    showScorecard,
    toggleMute,
  ])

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
    e.kbActive = false

    const slot = hitTestTraySlot(e.layout, entry.state, x, y)
    if (slot >= 0) {
      ev.preventDefault()
      e.selectedTray = slot
      e.selectedBoardCell = -1
      e.drag = { slotIdx: slot, x, y, startX: x, startY: y, moved: false, hoverCell: -1 }
      try {
        cvs.setPointerCapture(ev.pointerId)
      } catch {
        // ignore synthetic pointer capture failure
      }
      audioRef.current?.pick()
      scheduleAnimRef.current()
      return
    }

    const cellIdx = hitTestBoardHex(e.layout, entry.state, x, y)
    if (cellIdx >= 0) {
      const cell = entry.state.cells[cellIdx]
      if (e.selectedTray >= 0 && cell.locked === 0 && cell.stack.length === 0) {
        ev.preventDefault()
        applyPlayerPlacement(e.selectedTray, cellIdx)
        return
      }
      if (cell.locked === 0 && cell.stack.length > 0) {
        e.selectedBoardCell = e.selectedBoardCell === cellIdx ? -1 : cellIdx
        audioRef.current?.pick()
        if (e.selectedBoardCell >= 0 && !entry.state.rescueUsed) {
          showToast('Stack targeted for Clear 1× (tap tray to keep stacking)')
        }
        scheduleAnimRef.current()
        return
      }
      if (cell.locked > 0) {
        audioRef.current?.locked()
        showToast('Frost hex locked — burst an adjacent stack to shatter!')
      }
    }
  }

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    const cvs = canvasRef.current
    if (!e.drag || !entry || !cvs) return

    const rect = cvs.getBoundingClientRect()
    const x = ev.clientX - rect.left
    const y = ev.clientY - rect.top
    e.drag.x = x
    e.drag.y = y
    if (!e.drag.moved && Math.hypot(x - e.drag.startX, y - e.drag.startY) > 7) {
      e.drag.moved = true
    }
    e.drag.hoverCell = e.drag.moved ? hitTestBoardHex(e.layout, entry.state, x, y - 14) : -1
    scheduleAnimRef.current()
  }

  const finishPointerDrag = useCallback(() => {
    const e = engRef.current
    if (!e.drag) return
    const d = e.drag
    e.drag = null
    if (d.moved && d.hoverCell >= 0) {
      applyPlayerPlacement(d.slotIdx, d.hoverCell)
    } else {
      scheduleAnimRef.current()
    }
  }, [applyPlayerPlacement])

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
      sendHit('honeycomb-hexa', 'share_copy')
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
        data-testid="honeycomb-hexa-root"
        data-honeycomb-hexa
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const goalPct = Math.min(100, Math.round((hud.clearedTiles / Math.max(1, hud.goalTiles)) * 100))

  return (
    <div
      className="mx-auto w-full max-w-[520px] select-none"
      data-testid="honeycomb-hexa-root"
      data-honeycomb-hexa
      data-mode={hud.mode}
      data-shape={hud.shape}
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
            data-testid="honeycomb-hexa-mode-daily"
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
            data-testid="honeycomb-hexa-mode-campaign"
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
              data-testid="honeycomb-hexa-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next level"
              data-testid="honeycomb-hexa-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="honeycomb-hexa-tag"
          >
            #{hud.dayNumber} · 19 HEX
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Honeycomb Hexa"
            aria-expanded={showInfo}
            data-testid="honeycomb-hexa-info"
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
            data-testid="honeycomb-hexa-mute"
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

      {/* Row 2: Compact Botanical Status Strip (fixed 28px) */}
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--hc-bd)] bg-[var(--hc-card)] px-2 text-[var(--hc-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="honeycomb-hexa-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.apiaryName}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.shape} HEX`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1 font-extrabold ${
              hud.clearedTiles >= hud.goalTiles
                ? 'bg-[var(--hc-done-bg)] text-[var(--hc-done-ink)]'
                : 'bg-[var(--hc-gold-bg)] text-[var(--hc-gold-lo)]'
            }`}
            title={`Goal progress: ${goalPct}%`}
            data-testid="honeycomb-hexa-goal"
          >
            {hud.clearedTiles}/{hud.goalTiles}
          </span>
          <span className="font-extrabold text-[var(--hc-ink)]" data-testid="honeycomb-hexa-score">
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className={`rounded px-1 font-extrabold ${
              hud.combo >= 2
                ? 'bg-[var(--hc-hot-bg)] text-[var(--hc-hot-ink)]'
                : 'text-[var(--hc-soft)]'
            }`}
            data-testid="honeycomb-hexa-combo"
          >
            ×{hud.combo}
          </span>
          <span className="font-bold text-[var(--hc-soft)]" data-testid="honeycomb-hexa-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main 2.5D Botanical Honeycomb Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--hc-bg)] text-[var(--hc-ink)] sm:h-[472px]"
        data-testid="honeycomb-hexa-workspace"
      >
        {/* High-DPI 2.5D Botanical Hexa Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Honeycomb Hexa 2.5D botanical stack-sort board. Drag any of the three bottom stacks onto an empty hex or tap a tray stack then tap an empty hex. Keyboard: 1, 2, or 3 selects a tray stack, Arrow keys or WASD move the hex cursor, Space or Enter places, U or Z undoes, H shows a hint, C uses Honey Clear, R resets, and Escape closes modals."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={finishPointerDrag}
            onPointerCancel={() => {
              engRef.current.drag = null
              scheduleAnimRef.current()
            }}
            data-testid="honeycomb-hexa-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--hc-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showGameOver && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="honeycomb-hexa-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--hc-gold-bd)] bg-[var(--hc-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--hc-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Single-Line 44px Action Dock (fixed 58px mobile / 62px desktop, 0 awkward wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-4 gap-1 border-t border-[var(--hc-bd)] bg-[var(--hc-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Honeycomb actions"
          data-testid="honeycomb-hexa-dock"
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won}
            title="Undo last placement (U / Z)"
            data-testid="honeycomb-hexa-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--hc-ink)] transition-colors hover:bg-[var(--hc-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)] sm:text-xs"
          >
            <span aria-hidden="true">↩</span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won}
            title="Highlight best placement (H)"
            data-testid="honeycomb-hexa-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--hc-ink)] transition-colors hover:bg-[var(--hc-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)] sm:text-xs"
          >
            <span aria-hidden="true">✦</span>
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.won || hud.rescueUsed}
            title="Honey Clear: remove tallest or tapped stack & refresh tray (C, 1× per board)"
            data-testid="honeycomb-hexa-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--hc-gold-bd)] bg-[var(--hc-gold-bg)] px-1 font-mono text-[11px] font-extrabold text-[var(--hc-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.openEmptyCount <= 3
                ? 'ring-2 ring-[var(--hc-gold)]'
                : ''
            }`}
          >
            <span>Clear</span>
            <span
              className="rounded-full bg-[var(--hc-card)]/85 px-1 py-0.5 text-[10px] font-bold"
              data-testid="honeycomb-hexa-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart honeycomb"
            title="Restart honeycomb (R)"
            data-testid="honeycomb-hexa-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--hc-ink)] transition-colors hover:bg-[var(--hc-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)] sm:text-xs"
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
            aria-labelledby="honeycomb-hexa-win-title"
            data-testid="honeycomb-hexa-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--hc-card)] p-3 text-[var(--hc-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.shape} HEXES`}
                </p>
                <h2
                  id="honeycomb-hexa-win-title"
                  className="font-display text-base leading-tight font-extrabold"
                >
                  {hud.mode === 'daily'
                    ? `Daily #${hud.dayNumber} Harvested!`
                    : `Level ${hud.level} Harvested!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  engRef.current.modalOpen = false
                  setShowScorecard(false)
                }}
                aria-label="Close summary"
                data-testid="honeycomb-hexa-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--hc-frame2)] bg-[var(--hc-bg)] text-base font-bold text-[var(--hc-ink)] hover:bg-[var(--hc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--hc-gold-bd)] bg-[var(--hc-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--hc-ink)]">
                {hud.apiaryName}
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--hc-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'} · Max ×{hud.bestCombo}
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--hc-soft)]">
                {hud.rescueUsed
                  ? 'Harvest cleared with 1× Honey Clear rescue'
                  : 'Pure botanical harvest — zero rescues (+250 pts)!'}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="honeycomb-hexa-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  Tiles
                </p>
                <p className="text-base font-black tabular-nums">
                  {hud.clearedTiles}/{hud.goalTiles}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="honeycomb-hexa-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--hc-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--hc-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="honeycomb-hexa-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Honeycomb Hexa result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--hc-gold)] bg-[var(--hc-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--hc-ink)] select-text"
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
                  data-testid="honeycomb-hexa-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--hc-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY LEVELS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `LEVEL ${hud.level + 1} →`
                      : 'DAILY HIVE →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="honeycomb-hexa-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--hc-frame2)] bg-[var(--hc-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--hc-ink)] hover:bg-[var(--hc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Out-of-Space Game Over Dialog */}
        {showGameOver && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="honeycomb-hexa-fail-title"
            data-testid="honeycomb-hexa-gameover"
            className="absolute inset-1 z-20 flex flex-col justify-center overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--hc-card)] p-4 text-center text-[var(--hc-ink)] shadow-2xl"
          >
            <h2
              id="honeycomb-hexa-fail-title"
              className="font-display text-lg font-extrabold text-[var(--hc-ink)]"
            >
              Honeycomb Full!
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--hc-soft)]">
              {hud.rescueUsed
                ? 'No open hexes or rescues remain — start a fresh harvest!'
                : 'Use your 1× Honey Clear rescue to remove the tallest stack and deal a fresh 3-stack tray.'}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-1.5 font-mono">
              <div className="rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-bg)] py-2">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  Score
                </p>
                <p className="text-base font-black tabular-nums">
                  {hud.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-bg)] py-2">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  Goal
                </p>
                <p className="text-base font-black tabular-nums">
                  {hud.clearedTiles}/{hud.goalTiles}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--hc-bd)] bg-[var(--hc-bg)] py-2">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--hc-soft)]">
                  Moves
                </p>
                <p className="text-base font-black tabular-nums">{hud.moves}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.rescueUsed && (
                <button
                  type="button"
                  onClick={handleRescue}
                  data-testid="honeycomb-hexa-fail-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--hc-gold-bd)] bg-[var(--hc-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--hc-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)]"
                >
                  ✦ HONEY CLEAR RESCUE (1×)
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                data-testid="honeycomb-hexa-fail-restart"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--hc-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-ink)]"
              >
                RESTART HIVE
              </button>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Info Dialog (pauses run timer immediately & syncs HUD) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="honeycomb-hexa-info-title"
            data-testid="honeycomb-hexa-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--hc-card)] p-3 text-[var(--hc-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="honeycomb-hexa-info-title"
                className="font-mono text-sm font-extrabold tracking-wide"
              >
                HOW TO PLAY · HONEYCOMB HEXA
              </h2>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                aria-label="Close guide"
                data-testid="honeycomb-hexa-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--hc-frame2)] bg-[var(--hc-bg)] text-base font-bold text-[var(--hc-ink)] hover:bg-[var(--hc-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--hc-soft)]">
              <p className="rounded-lg border border-[var(--hc-bd)] bg-[var(--hc-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--hc-ink)]">PLACE HEX STACKS</strong> — Drag
                any of the 3 bottom stacks onto an empty honeycomb cell, or tap a tray stack and tap
                an empty hex. All 3 tray stacks deal fresh once spent.
              </p>
              <p className="rounded-lg border border-[var(--hc-bd)] bg-[var(--hc-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--hc-ink)]">FLIP-CASCADE MERGE</strong> —
                Adjacent stacks sharing the same top color &amp; botanical emblem flip-transfer
                automatically into one unified tower.
              </p>
              <p className="rounded-lg border border-[var(--hc-bd)] bg-[var(--hc-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--hc-ink)]">10+ BLOOM BURST &amp; FROST</strong>{' '}
                — Build 10 or more matching top tiles to burst-clear for combo points, goal
                progress, and shatter adjacent frost-locked hexes.
              </p>
              <p className="rounded-lg border border-[var(--hc-bd)] bg-[var(--hc-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--hc-ink)]">HINT &amp; HONEY CLEAR (1×)</strong>{' '}
                — Hint (H) highlights the highest-impact move. Clear 1× (C) removes the tallest (or
                tapped) stack and refreshes your tray once per board.
              </p>
              <p className="rounded-lg border border-[var(--hc-bd)] bg-[var(--hc-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--hc-ink)]">KEYBOARD</strong> — 1–3 selects
                tray slots, Arrows or WASD move hex cursor, Space or Enter places, U or Z undoes, H
                hints, C clears, R resets, M mutes, Escape closes modals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="mt-2.5 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl bg-[var(--hc-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-ink)]"
            >
              GOT IT — START STACKING
            </button>
          </div>
        )}
      </div>

      {/* Screen-reader live region */}
      <p className="sr-only" aria-live="polite" data-testid="honeycomb-hexa-live">
        {liveStatus}
      </p>
    </div>
  )
}
