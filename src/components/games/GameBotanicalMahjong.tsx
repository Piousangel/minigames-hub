'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  buildShareText,
  computeRating,
  createGameState,
  createRunTimer,
  findOpenPairs,
  formatTime,
  getBestHint,
  getCampaignConfig,
  getDailyConfig,
  getFreeTiles,
  getUtcDayKey,
  isTileFree,
  stateApplyRescue,
  stateMatchPair,
  stateUndo,
  tilesMatch,
  updateRunTimer,
  type MahjongMode,
  type MahjongState,
  type MahjongTile,
  type RatingInfo,
  type RunTimer,
} from '@/lib/games/botanicalMahjong'
import {
  computeMahjongLayout,
  drawMahjongStage,
  hitTestMahjongTile,
  spawnMahjongParticles,
  spawnMatchFx,
  tileScreenRect,
  type MahjongAnimStore,
  type MahjongLayout,
} from '@/lib/games/botanicalMahjongCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51]

interface BotanicalMahjongAudio {
  select: () => void
  blocked: () => void
  match: (streak: number) => void
  undo: () => void
  rescue: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalMahjongAudio(): BotanicalMahjongAudio {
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
      g.gain.linearRampToValueAtTime(vol, t + 0.008)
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

  const clack = (pitch: number) => {
    tone(pitch, pitch * 0.45, 0.042, 0.065, 0, 'triangle')
    tone(pitch * 1.9, pitch * 0.9, 0.025, 0.03, 0, 'sine')
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    select() {
      clack(1040)
    },
    blocked() {
      tone(260, 190, 0.09, 0.055, 0, 'triangle')
    },
    match(streak: number) {
      clack(1320)
      const idx = Math.max(0, Math.min(PENTATONIC.length - 1, (streak || 1) - 1))
      const f = PENTATONIC[idx]
      tone(f, f * 1.015, 0.2, 0.068, 0.028, 'sine')
      tone(f * 1.25, f * 1.26, 0.22, 0.052, 0.062, 'triangle')
    },
    undo() {
      tone(420, 310, 0.09, 0.05, 0, 'sine')
    },
    rescue() {
      ;[523, 659, 784, 1046, 1318].forEach((f, i) =>
        tone(f, f * 1.015, 0.24, 0.065, i * 0.048, 'triangle'),
      )
    },
    win() {
      ;[523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
        tone(f, f * 1.01, 0.34, 0.075, i * 0.06, 'sine'),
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
  state: MahjongState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: MahjongMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly formationName: string
  readonly title: string
  readonly totalTiles: number
  readonly tilesLeft: number
  readonly openPairs: number
  readonly score: number
  readonly bestStreak: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly won: boolean
  readonly deadlocked: boolean
  readonly rating: RatingInfo
  readonly shareText: string
  readonly activeHintPair: string
  readonly cursorId: string
  readonly selectedId: string
}

function buildHudSnapshot(
  st: MahjongState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  hintPair: readonly [number, number] | null,
  cursorId: number | null,
  selectedId: number | null,
): HudSnapshot {
  const rating = computeRating(st, elapsedSec)
  const openPairs = st.won ? 0 : findOpenPairs(st.tiles).length
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    formationName: st.config.formationName,
    title: st.config.title,
    totalTiles: st.totalTiles,
    tilesLeft: st.tilesLeft,
    openPairs,
    score: st.score,
    bestStreak: st.bestStreak,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    won: st.won,
    deadlocked: st.deadlocked,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
    activeHintPair: hintPair ? `${hintPair[0]},${hintPair[1]}` : '',
    cursorId: cursorId !== null ? String(cursorId) : '',
    selectedId: selectedId !== null ? String(selectedId) : '',
  }
}

export function GameBotanicalMahjong() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showFree, setShowFree] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showDeadlock, setShowDeadlock] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')
  const [liveStatus, setLiveStatus] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<BotanicalMahjongAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: MahjongMode
    campaignLevel: number
    runToken: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: MahjongLayout | null
    selectedId: number | null
    cursorId: number | null
    cursorVisible: boolean
    hintPair: [number, number] | null
    hintUntil: number
    showFree: boolean
    anims: MahjongAnimStore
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
    layout: null,
    selectedId: null,
    cursorId: null,
    cursorVisible: false,
    hintPair: null,
    hintUntil: 0,
    showFree: false,
    anims: {
      shakeIds: [],
      shakeT0: 0,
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
  engRef.current.showFree = showFree
  engRef.current.modalOpen = showScorecard || showDeadlock || showInfo

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1900)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.shakeIds = []
    e.anims.shakeT0 = 0
    e.anims.rings = []
    e.anims.particles = []
    e.anims.popups = []
  }, [])

  const ensureCursorValid = useCallback(() => {
    const e = engRef.current
    const st = e.activeEntry?.state
    if (!st) {
      e.cursorId = null
      return
    }
    const free = getFreeTiles(st.tiles)
    if (free.length === 0) {
      e.cursorId = null
      return
    }
    if (!free.some((t) => t.id === e.cursorId)) {
      free.sort((a, b) => b.z - a.z || a.y - b.y || a.x - b.x)
      e.cursorId = free[0].id
    }
  }, [])

  const syncLayout = useCallback(() => {
    const e = engRef.current
    const st = e.activeEntry?.state
    if (!st) return
    e.layout = computeMahjongLayout(e.stageW, e.stageH, st.tiles)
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
        e.hintPair,
        e.cursorId,
        e.selectedId,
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
    if (entry.state.won || entry.state.deadlocked) return false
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
      sendHit('botanical-mahjong', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: MahjongMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.runToken++
      e.selectedId = null
      e.hintPair = null
      e.hintUntil = 0
      clearAnims()

      e.mode = nextMode
      if (nextMode === 'campaign' && typeof nextLevel === 'number') {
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
      e.modalOpen = false
      setShowScorecard(false)
      setShowDeadlock(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      ensureCursorValid()
      syncLayout()
      syncHud()
      scheduleAnimRef.current()
    },
    [clearAnims, ensureCursorValid, pauseActiveTimer, syncHud, syncLayout],
  )

  const handleRestart = useCallback(() => {
    const e = engRef.current
    window.clearTimeout(modalTimerRef.current)
    e.runToken++
    e.selectedId = null
    e.hintPair = null
    e.hintUntil = 0
    clearAnims()

    const fresh: BoardEntry = {
      state: createGameState(
        e.mode === 'daily' ? getDailyConfig(e.dayKey) : getCampaignConfig(e.campaignLevel),
      ),
      timer: createRunTimer(Date.now()),
      started: false,
    }
    if (e.mode === 'daily') {
      e.dailyEntry = fresh
    } else {
      e.campaignCache.set(e.campaignLevel, fresh)
    }
    e.activeEntry = fresh
    e.elapsedSec = 0
    e.modalOpen = false
    setShowScorecard(false)
    setShowDeadlock(false)
    setShowInfo(false)
    setCopyStatus('idle')
    ensureCursorValid()
    syncLayout()
    syncHud()
    showToast('Board reset')
    setLiveStatus('Board reset.')
    scheduleAnimRef.current()
  }, [clearAnims, ensureCursorValid, showToast, syncHud, syncLayout])

  const performTileSelect = useCallback(
    (tileId: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || e.modalOpen) return
      const st = entry.state
      if (st.won) return
      const t = st.tiles.find((u) => u.id === tileId && !u.removed)
      if (!t) return

      if (!isTileFree(st.tiles, t)) {
        audioRef.current?.blocked()
        e.anims.shakeIds = [t.id]
        e.anims.shakeT0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
        showToast('Blocked tile — clear top or left/right edge first')
        setLiveStatus(`${t.label} is blocked. Clear tiles on top or along one side first.`)
        scheduleAnimRef.current()
        return
      }

      ensureEntryStarted()
      e.cursorId = t.id

      if (e.selectedId === null) {
        e.selectedId = t.id
        audioRef.current?.select()
        setLiveStatus(`Selected ${t.label}.`)
        syncHud()
        scheduleAnimRef.current()
        return
      }

      if (e.selectedId === t.id) {
        e.selectedId = null
        audioRef.current?.select()
        syncHud()
        scheduleAnimRef.current()
        return
      }

      const prev = st.tiles.find((u) => u.id === e.selectedId && !u.removed)
      if (!prev || !isTileFree(st.tiles, prev)) {
        e.selectedId = t.id
        audioRef.current?.select()
        syncHud()
        scheduleAnimRef.current()
        return
      }

      if (!tilesMatch(prev, t)) {
        e.selectedId = t.id
        audioRef.current?.select()
        setLiveStatus(`Switched selection to ${t.label}.`)
        syncHud()
        scheduleAnimRef.current()
        return
      }

      // Valid match!
      const res = stateMatchPair(st, prev.id, t.id)
      e.selectedId = null
      e.hintPair = null
      e.hintUntil = 0
      if (!res.matched || !res.a || !res.b) {
        syncHud()
        scheduleAnimRef.current()
        return
      }

      audioRef.current?.match(st.streak)
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (e.layout) {
        spawnMatchFx(
          e.anims,
          e.layout,
          res.a,
          res.b,
          res.points || 100,
          st.streak,
          now,
          e.reduced,
        )
      }

      ensureCursorValid()
      setLiveStatus(
        `Matched ${res.a.label} for +${res.points} points. ${st.tilesLeft} tiles remaining.`,
      )

      if (res.won) {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
        audioRef.current?.win()
        if (!e.reduced) {
          spawnMahjongParticles(
            e.anims,
            e.stageW / 2,
            e.stageH * 0.36,
            26,
            ['#fde078', '#52c484', '#5bb2f2', '#f282a2', '#fffef7'],
            now,
          )
        }
        sendHit('botanical-mahjong', 'clear')
        const tok = e.runToken
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(
          () => {
            if (tok !== engRef.current.runToken) return
            engRef.current.modalOpen = true
            setShowScorecard(true)
            syncHud()
          },
          e.reduced ? 40 : 340,
        )
      } else if (res.deadlocked) {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
        const tok = e.runToken
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          if (tok !== engRef.current.runToken) return
          engRef.current.modalOpen = true
          setShowDeadlock(true)
          syncHud()
        }, 160)
      }

      syncHud()
      scheduleAnimRef.current()
    },
    [ensureCursorValid, ensureEntryStarted, showToast, syncHud],
  )

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won) return
    const st = entry.state
    const pair = getBestHint(st)
    if (!pair) {
      showToast('No open pairs — try Shuffle & Reveal or Undo')
      setLiveStatus('No open pairs available.')
      return
    }
    st.hintsUsed++
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hintPair = [pair[0].id, pair[1].id]
    e.hintUntil = now + 4400
    e.cursorId = pair[0].id
    audioRef.current?.select()
    const suffix =
      pair[0].suit === 'season'
        ? ' + Season'
        : pair[0].suit === 'flower'
          ? ' + Blossom'
          : ''
    const msg = `Hint: ${pair[0].label}${suffix}`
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
    e.selectedId = null
    e.hintPair = null
    e.hintUntil = 0
    e.modalOpen = false
    setShowDeadlock(false)
    audioRef.current?.undo()
    ensureCursorValid()
    syncHud()
    showToast(
      res.rescueUsed ? 'Move undone — Shuffle remains used' : 'Last pair restored',
    )
    setLiveStatus('Last pair restored.')
    scheduleAnimRef.current()
  }, [ensureCursorValid, showToast, syncHud])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.rescueUsed) return
    ensureEntryStarted()
    const res = stateApplyRescue(entry.state)
    if (!res) return

    e.selectedId = null
    e.modalOpen = false
    setShowDeadlock(false)
    audioRef.current?.rescue()
    syncLayout()

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (res.revealedPair) {
      e.hintPair = [res.revealedPair[0].id, res.revealedPair[1].id]
      e.hintUntil = now + 5000
      e.cursorId = res.revealedPair[0].id
      if (e.layout && !e.reduced) {
        const rA = tileScreenRect(e.layout, res.revealedPair[0])
        const rB = tileScreenRect(e.layout, res.revealedPair[1])
        spawnMahjongParticles(
          e.anims,
          rA.x + rA.w / 2,
          rA.y + rA.h / 2,
          10,
          ['#fde078', '#52c484', '#fffef7'],
          now,
        )
        spawnMahjongParticles(
          e.anims,
          rB.x + rB.w / 2,
          rB.y + rB.h / 2,
          10,
          ['#fde078', '#52c484', '#fffef7'],
          now,
        )
      }
    }

    ensureCursorValid()
    syncHud()
    showToast('Sunbeam Shuffle — solvable board & pair revealed!')
    setLiveStatus('Remaining tiles shuffled into a solvable layout and one open pair highlighted.')
    scheduleAnimRef.current()
  }, [ensureCursorValid, ensureEntryStarted, showToast, syncHud, syncLayout])

  const toggleShowFree = useCallback(() => {
    setShowFree((prev) => {
      const next = !prev
      engRef.current.showFree = next
      showToast(next ? 'Free tiles highlighted' : 'Free tile dimming off')
      scheduleAnimRef.current()
      return next
    })
  }, [showToast])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      return next
    })
  }, [])

  const setInfoModalOpen = useCallback(
    (open: boolean) => {
      const e = engRef.current
      if (open) {
        pauseActiveTimer()
        e.modalOpen = true
        setShowInfo(true)
        syncHud()
      } else {
        e.modalOpen = false
        setShowInfo(false)
        if (e.activeEntry?.started && !e.activeEntry.state.won && !e.activeEntry.state.deadlocked) {
          e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), true)
        }
        syncHud()
        scheduleAnimRef.current()
      }
    },
    [pauseActiveTimer, syncHud],
  )

  const toggleInfoModal = useCallback(() => {
    setInfoModalOpen(!showInfo)
  }, [setInfoModalOpen, showInfo])

  // Render & rAF loop (Wave 14 safe: clamps dt in [0, 0.05] and schedules cleanly)
  const paintFrame = useCallback(
    (now: number, dt: number): boolean => {
      const cvs = canvasRef.current
      const e = engRef.current
      const entry = e.activeEntry
      if (!cvs || !entry || !e.layout) return false
      const ctx = cvs.getContext('2d')
      if (!ctx) return false

      const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
      const targetW = Math.round(e.stageW * dpr)
      const targetH = Math.round(e.stageH * dpr)
      if (cvs.width !== targetW || cvs.height !== targetH) {
        cvs.width = targetW
        cvs.height = targetH
      }

      if (e.hintPair && now >= e.hintUntil) {
        e.hintPair = null
        e.hintUntil = 0
      }

      return drawMahjongStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        dt,
        state: entry.state,
        selectedId: e.selectedId,
        cursorId: e.cursorId,
        cursorVisible: e.cursorVisible,
        canvasFocused: typeof document !== 'undefined' && document.activeElement === cvs,
        hintPair: e.hintPair,
        hintUntil: e.hintUntil,
        showFree: e.showFree,
        reduced: e.reduced,
        anims: e.anims,
      })
    },
    [],
  )

  const scheduleAnim = useCallback(() => {
    const e = engRef.current
    if (e.rafId) return
    const tick = (now: number) => {
      e.rafId = 0
      const dt = e.lastRafNow > 0 ? Math.max(0, Math.min(0.05, (now - e.lastRafNow) / 1000)) : 0
      e.lastRafNow = now
      const needsMore = paintFrame(now, dt)
      if (needsMore) {
        e.rafId = window.requestAnimationFrame(tick)
      }
    }
    e.rafId = window.requestAnimationFrame(tick)
  }, [paintFrame])

  scheduleAnimRef.current = scheduleAnim

  // Initial mount: seed Daily UTC board & initialize audio
  useEffect(() => {
    audioRef.current = createBotanicalMahjongAudio()
    const e = engRef.current
    e.dayKey = getUtcDayKey()
    setUtcCountdown(formatUtcCountdown())
    loadBoard('daily')

    const audio = audioRef.current
    return () => {
      window.cancelAnimationFrame(e.rafId)
      e.rafId = 0
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      window.clearTimeout(modalTimerRef.current)
      audio?.dispose()
    }
  }, [loadBoard])

  // Pause-safe timer ticker + UTC countdown + visibilitychange listener
  useEffect(() => {
    const onVisibility = () => {
      const e = engRef.current
      if (!e.activeEntry) return
      const active = isTimerActive()
      const sec = updateRunTimer(e.activeEntry.timer, Date.now(), active)
      if (sec !== e.elapsedSec) {
        e.elapsedSec = sec
        syncHud()
      }
    }

    const id = window.setInterval(() => {
      const e = engRef.current
      if (e.activeEntry) {
        const sec = updateRunTimer(e.activeEntry.timer, Date.now(), isTimerActive())
        if (sec !== e.elapsedSec) {
          e.elapsedSec = sec
          syncHud()
        }
      }
      if (showScorecard && e.mode === 'daily') {
        setUtcCountdown(formatUtcCountdown())
      }
    }, 250)

    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [isTimerActive, showScorecard, syncHud])

  // Responsive canvas sizing
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return
    const wrap = stageWrapRef.current
    if (!wrap) return

    const syncSize = () => {
      const rc = wrap.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rc.width))
      const h = Math.max(240, Math.floor(rc.height))
      const e = engRef.current
      if (w !== e.stageW || h !== e.stageH || !e.layout) {
        e.stageW = w
        e.stageH = h
        syncLayout()
        scheduleAnimRef.current()
      }
    }

    syncSize()
    window.addEventListener('resize', syncSize)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null
    ro?.observe(wrap)
    return () => {
      window.removeEventListener('resize', syncSize)
      ro?.disconnect()
    }
  }, [ready, syncLayout])

  // Spatial cursor movement across free tiles
  const cycleFreeCursor = useCallback((dir: 1 | -1) => {
    const e = engRef.current
    const st = e.activeEntry?.state
    if (!st) return
    const free = getFreeTiles(st.tiles).sort((a, b) => a.y - b.y || a.x - b.x || b.z - a.z)
    if (free.length === 0) return
    e.cursorVisible = true
    const curIdx = free.findIndex((t) => t.id === e.cursorId)
    if (curIdx < 0) {
      e.cursorId = free[0].id
      return
    }
    e.cursorId = free[(curIdx + dir + free.length) % free.length].id
  }, [])

  const moveFreeCursorSpatial = useCallback(
    (dx: number, dy: number) => {
      const e = engRef.current
      const st = e.activeEntry?.state
      if (!st) return
      const free = getFreeTiles(st.tiles)
      if (free.length === 0) return
      e.cursorVisible = true
      const cur = free.find((t) => t.id === e.cursorId)
      if (!cur) {
        e.cursorId = free[0].id
        return
      }
      let best: MahjongTile | null = null
      let bestSc = 1e9
      for (let i = 0; i < free.length; i++) {
        const c = free[i]
        if (c.id === cur.id) continue
        const vx = c.x - cur.x
        const vy = c.y - cur.y
        const proj = vx * dx + vy * dy
        if (proj <= 0.01) continue
        const perp = Math.abs(vx * dy - vy * dx)
        const sc = proj + perp * 2.4
        if (sc < bestSc) {
          bestSc = sc
          best = c
        }
      }
      if (best) {
        e.cursorId = best.id
      } else {
        cycleFreeCursor(dx + dy > 0 ? 1 : -1)
      }
    },
    [cycleFreeCursor],
  )

  // Keyboard navigation (Arrows move cursor & focus canvas from BODY, Tab cycles free tiles,
  // Space/Enter select/match, F highlight free, H hint, Z/U undo, S shuffle, R reset, M mute, Esc close)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showInfo) {
          ev.preventDefault()
          setInfoModalOpen(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        if (showScorecard || showDeadlock) {
          ev.preventDefault()
          engRef.current.modalOpen = false
          setShowScorecard(false)
          setShowDeadlock(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        const e = engRef.current
        if (e.selectedId !== null) {
          ev.preventDefault()
          e.selectedId = null
          syncHud()
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showDeadlock || showInfo) return
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const st = entry.state
      const key = ev.key
      const controlFocused = isFocusedInteractiveControl(canvasRef.current)

      if (key === 'Tab' && typeof document !== 'undefined' && document.activeElement === canvasRef.current) {
        if (st.won) return
        ev.preventDefault()
        cycleFreeCursor(ev.shiftKey ? -1 : 1)
        syncHud()
        scheduleAnimRef.current()
        return
      }

      const arrowMap: Record<string, [number, number]> = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
      }

      if (arrowMap[key]) {
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        moveFreeCursorSpatial(arrowMap[key][0], arrowMap[key][1])
        syncHud()
        scheduleAnimRef.current()
        return
      }

      if (key === ' ' || key === 'Enter') {
        if (controlFocused) return
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        ensureCursorValid()
        if (e.cursorId !== null) {
          performTileSelect(e.cursorId)
        }
        return
      }

      if (key === 'f' || key === 'F') {
        if (!controlFocused) {
          ev.preventDefault()
          toggleShowFree()
        }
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

      if (key === 's' || key === 'S') {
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
    cycleFreeCursor,
    ensureCursorValid,
    handleHint,
    handleRescue,
    handleRestart,
    handleUndo,
    moveFreeCursorSpatial,
    performTileSelect,
    setInfoModalOpen,
    showDeadlock,
    showInfo,
    showScorecard,
    syncHud,
    toggleMute,
    toggleShowFree,
  ])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (e.modalOpen || !entry || !e.layout || entry.state.won) return
    if (ev.pointerType === 'mouse' && ev.button !== 0) return

    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const px = ev.clientX - rect.left
    const py = ev.clientY - rect.top
    const hit = hitTestMahjongTile(e.layout, entry.state.tiles, e.selectedId, px, py)
    if (!hit) {
      if (e.selectedId !== null) {
        e.selectedId = null
        syncHud()
        scheduleAnimRef.current()
      }
      return
    }
    ev.preventDefault()
    e.cursorVisible = false
    performTileSelect(hit.id)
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
      sendHit('botanical-mahjong', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
    }
  }

  // Exact-height SSR / pre-effect skeleton (500px mobile, 560px desktop -> 0.000000 CLS)
  if (!hud) {
    return (
      <div
        className="mx-auto w-full max-w-[680px] select-none"
        data-testid="botanical-mahjong-root"
        data-botanical-mahjong
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const pairsTone = hud.won
    ? 'bg-[var(--bm-done-bg)] text-[var(--bm-done-ink)]'
    : hud.openPairs === 0
      ? 'bg-[var(--bm-low-bg)] text-[var(--bm-low-ink)]'
      : hud.openPairs <= 2
        ? 'bg-[var(--bm-gold-bg)] text-[var(--bm-gold-lo)]'
        : 'bg-[var(--bm-done-bg)] text-[var(--bm-done-ink)]'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="botanical-mahjong-root"
      data-botanical-mahjong
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
      data-tiles-left={hud.tilesLeft}
      data-open-pairs={hud.openPairs}
      data-score={hud.score}
      data-hint-pair={hud.activeHintPair}
      data-cursor-id={hud.cursorId}
      data-selected-id={hud.selectedId}
      data-rescue-used={hud.rescueUsed ? 'true' : 'false'}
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
            data-testid="botanical-mahjong-mode-daily"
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
            data-testid="botanical-mahjong-mode-campaign"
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
              data-testid="botanical-mahjong-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next garden"
              data-testid="botanical-mahjong-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="botanical-mahjong-tag"
          >
            #{hud.dayNumber} · {hud.formationName}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Botanical Mahjong"
            aria-expanded={showInfo}
            data-testid="botanical-mahjong-info"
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
            data-testid="botanical-mahjong-mute"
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

      {/* Row 2: Compact Sanctuary Status Strip (fixed 28px) */}
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--bm-bd)] bg-[var(--bm-card)] px-2 text-[var(--bm-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="botanical-mahjong-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.title}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.formationName}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1.5 font-extrabold ${pairsTone}`}
            title="Currently open matching pairs"
            data-testid="botanical-mahjong-pairs"
          >
            {hud.won ? 'Cleared' : `${hud.openPairs} open`}
          </span>
          <span
            className="font-extrabold text-[var(--bm-ink)]"
            title="Tiles remaining"
            data-testid="botanical-mahjong-tiles"
          >
            {hud.tilesLeft}t
          </span>
          <span
            className="font-extrabold text-[var(--bm-ink)]"
            title="Current score"
            data-testid="botanical-mahjong-score"
          >
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className="font-bold text-[var(--bm-soft)]"
            title="Elapsed play time (pauses in Help)"
            data-testid="botanical-mahjong-time"
          >
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main 2.5D Botanical Mahjong Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--bm-bg)] text-[var(--bm-ink)] sm:h-[472px]"
        data-testid="botanical-mahjong-workspace"
      >
        {/* High-DPI 2.5D Mahjong Tile Board Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Botanical Mahjong 3D Shanghai Solitaire board. Tap or click two matching free tiles to clear them. A tile is free when uncovered from above and clear on either its left or right edge. Seasons S1 to S4 match any Season, and Blossoms F1 to F4 match any Blossom. Keyboard: Arrow keys move cursor across free tiles, Tab cycles free tiles, Space or Enter selects, F toggles free-tile highlight, H highlights a hint, Z or U undoes, S triggers Sunbeam Shuffle and Reveal, R resets, M mutes, and Escape closes modals."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onFocus={() => scheduleAnimRef.current()}
            onBlur={() => scheduleAnimRef.current()}
            data-testid="botanical-mahjong-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--bm-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showDeadlock && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="botanical-mahjong-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--bm-gold-bd)] bg-[var(--bm-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--bm-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Single-Line >=44px (45px) Action Dock (fixed 58px mobile / 62px desktop, 0 wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.82fr_0.82fr_0.82fr_1.48fr_0.86fr] gap-[3px] border-t border-[var(--bm-bd)] bg-[var(--bm-bg2)] px-1 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Botanical Mahjong actions"
          data-testid="botanical-mahjong-dock"
        >
          <button
            type="button"
            onClick={toggleShowFree}
            aria-pressed={showFree}
            title="Highlight free tiles and dim blocked tiles (F)"
            data-testid="botanical-mahjong-free"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-1 font-mono text-[11px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)] sm:text-xs ${
              showFree
                ? 'border-[var(--bm-forest)] bg-[var(--bm-done-bg)] text-[var(--bm-done-ink)]'
                : 'border-[var(--bm-bd)] bg-[var(--bm-card)] text-[var(--bm-ink)] hover:bg-[var(--bm-card-hi)]'
            }`}
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ☀
            </span>
            <span>Free</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won || hud.openPairs === 0}
            title="Highlight an open matching pair (H)"
            data-testid="botanical-mahjong-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--bm-ink)] transition-colors hover:bg-[var(--bm-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ✧
            </span>
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won}
            title="Undo last matched pair (Z / U)"
            data-testid="botanical-mahjong-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--bm-ink)] transition-colors hover:bg-[var(--bm-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ↩
            </span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.won || hud.rescueUsed}
            title="Sunbeam Shuffle & Reveal: reshuffle remaining tiles into a solvable board and spotlight a pair (S, 1× per board)"
            data-testid="botanical-mahjong-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bm-gold-bd)] bg-[var(--bm-gold-bg)] px-1 font-mono text-[11px] font-extrabold text-[var(--bm-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.openPairs <= 1
                ? 'ring-2 ring-[var(--bm-gold)]'
                : ''
            }`}
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ✦
            </span>
            <span>Shuffle</span>
            <span
              className="rounded-full bg-[var(--bm-card)]/85 px-1.5 py-0.5 text-[10px] font-bold"
              data-testid="botanical-mahjong-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart board"
            title="Restart board (R)"
            data-testid="botanical-mahjong-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--bm-ink)] transition-colors hover:bg-[var(--bm-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ↻
            </span>
            <span>Reset</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed cabinet -> 0.000000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="botanical-mahjong-win-title"
            data-testid="botanical-mahjong-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--bm-card)] p-3 text-[var(--bm-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bm-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `GARDEN ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="botanical-mahjong-win-title"
                  className="font-display text-base leading-tight font-extrabold"
                >
                  {hud.mode === 'daily'
                    ? `Daily #${hud.dayNumber} Cleared!`
                    : `Garden ${hud.level} Cleared!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  engRef.current.modalOpen = false
                  setShowScorecard(false)
                }}
                aria-label="Close summary"
                data-testid="botanical-mahjong-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--bm-frame2)] bg-[var(--bm-bg)] text-base font-bold text-[var(--bm-ink)] hover:bg-[var(--bm-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--bm-gold-bd)] bg-[var(--bm-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--bm-ink)]">
                {hud.formationName} · {hud.totalTiles} Tiles
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--bm-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'} · Max ×{Math.max(1, hud.bestStreak)}
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--bm-soft)]">
                {hud.rescueUsed
                  ? `Sanctuary cleared with Sunbeam Shuffle (+${hud.rating.speedBonus} speed bonus)`
                  : `Pure Shanghai mastery — +${hud.rating.pureBonus} purity & +${hud.rating.speedBonus} speed bonus!`}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--bm-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="botanical-mahjong-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--bm-soft)]">
                  Max Streak
                </p>
                <p className="text-base font-black tabular-nums">×{Math.max(1, hud.bestStreak)}</p>
              </div>
              <div className="rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--bm-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="botanical-mahjong-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--bm-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--bm-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="botanical-mahjong-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Botanical Mahjong result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--bm-gold)] bg-[var(--bm-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--bm-ink)] select-text"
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
                  data-testid="botanical-mahjong-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--bm-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-ink)]"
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
                  data-testid="botanical-mahjong-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--bm-frame2)] bg-[var(--bm-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--bm-ink)] hover:bg-[var(--bm-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline No-Open-Pairs Deadlock Dialog */}
        {showDeadlock && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="botanical-mahjong-dead-title"
            data-testid="botanical-mahjong-deadlock"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--bm-card)] p-3 text-[var(--bm-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="botanical-mahjong-dead-title"
                  className="font-display text-base font-extrabold"
                >
                  No Open Pairs Left
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    engRef.current.modalOpen = false
                    setShowDeadlock(false)
                  }}
                  aria-label="Close dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--bm-frame2)] bg-[var(--bm-bg)] text-base font-bold text-[var(--bm-ink)] hover:bg-[var(--bm-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--bm-soft)]">
                {hud.rescueUsed
                  ? 'Your Sunbeam Shuffle & Reveal charge is already spent on this sanctuary. Undo a previous pair or restart fresh.'
                  : 'Use your once-per-board Sunbeam Shuffle & Reveal to re-deal remaining tiles into a guaranteed solvable layout and highlight an open pair!'}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center font-mono">
                <div className="rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--bm-soft)]">
                    Tiles Left
                  </p>
                  <p className="text-sm font-black tabular-nums">{hud.tilesLeft}</p>
                </div>
                <div className="rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--bm-soft)]">Score</p>
                  <p className="text-sm font-black tabular-nums">
                    {hud.score.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bm-bd)] bg-[var(--bm-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--bm-soft)]">Time</p>
                  <p className="text-sm font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.rescueUsed && (
                <button
                  type="button"
                  onClick={handleRescue}
                  data-testid="botanical-mahjong-dead-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--bm-gold-bd)] bg-[var(--bm-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--bm-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
                >
                  ✦ SUNBEAM SHUFFLE &amp; REVEAL (1×)
                </button>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={hud.undoCount === 0}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--bm-frame2)] bg-[var(--bm-bg)] px-3 font-mono text-xs font-extrabold text-[var(--bm-ink)] hover:bg-[var(--bm-bg2)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
                >
                  ↩ UNDO PAIR
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="botanical-mahjong-dead-restart"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--bm-ink)] px-3 font-mono text-xs font-extrabold text-[var(--bm-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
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
            aria-labelledby="botanical-mahjong-info-title"
            data-testid="botanical-mahjong-info-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--bm-card)] p-3 text-[var(--bm-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="botanical-mahjong-info-title"
                  className="font-display text-base font-extrabold"
                >
                  How to Play Botanical Mahjong
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  aria-label="Close instructions"
                  data-testid="botanical-mahjong-info-close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--bm-frame2)] bg-[var(--bm-bg)] text-base font-bold text-[var(--bm-ink)] hover:bg-[var(--bm-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-gold)]"
                >
                  ×
                </button>
              </div>

              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--bm-soft)]">
                <li>
                  <strong className="text-[var(--bm-ink)]">Free Tiles:</strong> A tile is free when
                  nothing rests on top of it and either its{' '}
                  <strong className="text-[var(--bm-ink)]">left</strong> or{' '}
                  <strong className="text-[var(--bm-ink)]">right</strong> edge is completely clear.
                  Tap <strong className="text-[var(--bm-ink)]">Free (F)</strong> to dim blocked
                  tiles.
                </li>
                <li>
                  <strong className="text-[var(--bm-ink)]">Standard Suits:</strong> Bamboo (1–9),
                  Seeds (1–9), Petals (1–9), Winds (N/E/S/W), and Dragons (Sun/Dew/Moss) match
                  identical faces (+100 base + streak + layer bonus).
                </li>
                <li>
                  <strong className="text-[var(--bm-ink)]">Wildcard Bonus Groups:</strong> Any{' '}
                  <strong className="text-[var(--bm-ink)]">Season (S1–S4)</strong> matches any
                  Season, and any{' '}
                  <strong className="text-[var(--bm-ink)]">Blossom (F1–F4)</strong> matches any
                  Blossom (+160 base!).
                </li>
                <li>
                  <strong className="text-[var(--bm-ink)]">Shuffle &amp; Keys:</strong> Use{' '}
                  <strong className="text-[var(--bm-ink)]">Sunbeam Shuffle (S, 1×)</strong> for a
                  guaranteed solvable reshuffle. Keys: Arrows/Tab move, Space/Enter select, F free,
                  H hint, Z/U undo, R reset, M mute, Esc close.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--bm-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bm-ink)]"
            >
              RESUME SANCTUARY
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
