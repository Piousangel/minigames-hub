'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  LADDER,
  MAX_CAMPAIGN_LEVEL,
  boardSignature,
  buildShareText,
  canUndo,
  computeRating,
  createGameState,
  createRunTimer,
  findHint,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getEndlessConfig,
  getUtcDayKey,
  ladderGoalFor,
  stateApplySunbeamPrune,
  stateMove,
  stateUndo,
  tierOf,
  tileInfo,
  updateRunTimer,
  type HintResult,
  type Meadow2048Mode,
  type Meadow2048State,
  type MoveDir,
  type RatingInfo,
  type RunTimer,
} from '@/lib/games/meadow2048'
import {
  cellXY,
  computeMeadow2048Layout,
  createMeadow2048AnimStore,
  drawMeadow2048Stage,
  spawnMeadowParticles,
  swipeDirection,
  type Meadow2048AnimStore,
  type Meadow2048Layout,
} from '@/lib/games/meadow2048Canvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const WIN_COLORS = ['#fde078', '#7be09b', '#f4a6b8', '#fffef7', '#e5a91f'] as const
const SUNBEAM_COLORS = ['#fde078', '#e5a91f', '#fffef7'] as const

const KEYMAP: Readonly<Record<string, MoveDir>> = {
  ArrowUp: 0,
  'w': 0,
  'W': 0,
  ArrowRight: 1,
  'd': 1,
  'D': 1,
  ArrowDown: 2,
  's': 2,
  'S': 2,
  ArrowLeft: 3,
  'a': 3,
  'A': 3,
}

interface Meadow2048Audio {
  slide: () => void
  merge: (v: number) => void
  jam: () => void
  undo: () => void
  sunbeam: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createMeadow2048Audio(): Meadow2048Audio {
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
      g.gain.linearRampToValueAtTime(vol, t + 0.007)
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
    slide() {
      tone(300, 240, 0.06, 0.03, 0, 'triangle')
    },
    merge(v: number) {
      const k = Math.max(0, Math.min(12, tierOf(v)))
      const f = 392 * Math.pow(2, k / 7)
      tone(f, f * 1.03, 0.12, 0.05, 0, 'sine')
      tone(f * 1.5, f * 1.52, 0.14, 0.028, 0.03, 'triangle')
    },
    jam() {
      tone(180, 90, 0.24, 0.07, 0, 'sawtooth')
    },
    undo() {
      tone(520, 380, 0.07, 0.035, 0, 'triangle')
    },
    sunbeam() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
        tone(f, f * 1.01, 0.26, 0.06, i * 0.048, 'triangle'),
      )
    },
    win() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) =>
        tone(f, f * 1.01, 0.36, 0.07, i * 0.06, 'sine'),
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
  state: Meadow2048State
  readonly timer: RunTimer
  started: boolean
}

interface SwipeTracker {
  readonly id: number
  readonly x: number
  readonly y: number
  done: boolean
}

interface HudSnapshot {
  readonly mode: Meadow2048Mode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly tierName: string
  readonly title: string
  readonly n: number
  readonly stones: number
  readonly target: number
  readonly par: number
  readonly score: number
  readonly moves: number
  readonly maxTile: number
  readonly maxTileName: string
  readonly ladderGoal: number
  readonly ladderGoalName: string
  readonly ladderPct: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly canUndoNow: boolean
  readonly canPruneNow: boolean
  readonly rescueUsed: boolean
  readonly won: boolean
  readonly over: boolean
  readonly lost: boolean
  readonly boardSig: string
  readonly rating: RatingInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: Meadow2048State,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
): HudSnapshot {
  const goal = ladderGoalFor(st)
  const goalInfo = tileInfo(goal)
  const maxInfo = tileInfo(st.maxTile)
  const pct =
    st.maxTile > 0 && goal > 0
      ? Math.max(0, Math.min(100, (Math.log2(st.maxTile) / Math.log2(goal)) * 100))
      : 0
  let activeTiles = 0
  for (let i = 0; i < st.board.length; i++) {
    if (st.board[i] > 0) activeTiles++
  }
  const rating = computeRating(st)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    tierName: st.config.tierName,
    title: st.config.title,
    n: st.n,
    stones: st.config.stones,
    target: st.target,
    par: st.config.par,
    score: st.score,
    moves: st.moves,
    maxTile: st.maxTile,
    maxTileName: maxInfo?.name ?? '',
    ladderGoal: goal,
    ladderGoalName: goal <= 8192 ? (goalInfo?.name ?? '') : '',
    ladderPct: pct,
    elapsedSec,
    undoCount: st.undoStack.length,
    canUndoNow: canUndo(st),
    canPruneNow: !st.won && !st.lost && !st.rescueUsed && activeTiles >= 2,
    rescueUsed: st.rescueUsed,
    won: st.won,
    over: st.over,
    lost: st.lost,
    boardSig: boardSignature(st.n, st.board),
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
  }
}

export function GameMeadow2048() {
  const { reduced: reducedMotion } = useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<Meadow2048Audio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const hintTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  // Pure in-memory session caches (zero custom browser storage keys)
  const dailyCacheRef = useRef<Map<string, BoardEntry>>(new Map())
  const campaignCacheRef = useRef<Map<number, BoardEntry>>(new Map())
  const endlessEntryRef = useRef<BoardEntry | null>(null)

  const engRef = useRef<{
    mode: Meadow2048Mode
    dayKey: string
    campaignLevel: number
    endlessRunCount: number
    activeEntry: BoardEntry | null
    layout: Meadow2048Layout | null
    stageW: number
    stageH: number
    dpr: number
    hint: HintResult | null
    hintUntil: number
    swipe: SwipeTracker | null
    elapsedSec: number
    reduced: boolean
    modalOpen: boolean
    rafId: number
    anims: Meadow2048AnimStore
  }>({
    mode: 'daily',
    dayKey: '2026-12-27',
    campaignLevel: 1,
    endlessRunCount: 0,
    activeEntry: null,
    layout: null,
    stageW: 360,
    stageH: 320,
    dpr: 1,
    hint: null,
    hintUntil: 0,
    swipe: null,
    elapsedSec: 0,
    reduced: false,
    modalOpen: false,
    rafId: 0,
    anims: createMeadow2048AnimStore(),
  })

  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [toast, setToast] = useState('')
  const [showScorecard, setShowScorecard] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')

  const showToast = useCallback((msg: string, ms = 2400) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), ms)
  }, [])

  const clearAnims = useCallback(() => {
    const a = engRef.current.anims
    a.slide = null
    a.shake = null
    a.particles.length = 0
    a.popups.length = 0
  }, [])

  const isTimerActive = useCallback((): boolean => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.started || entry.state.won || entry.state.lost || e.modalOpen) return false
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false
    return true
  }, [])

  const syncLayout = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    e.layout = computeMeadow2048Layout(e.stageW, e.stageH, entry.state.n)
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    setHud(buildHudSnapshot(entry.state, e.campaignLevel, e.dayKey, e.elapsedSec))
  }, [])

  useEffect(() => {
    const e = engRef.current
    e.reduced = reducedMotion
    if (reducedMotion) {
      clearAnims()
      scheduleAnimRef.current()
    }
  }, [clearAnims, reducedMotion])

  // Clean modal open/close order: update e.modalOpen BEFORE updateRunTimer so timer
  // pauses instantaneously on open and resumes immediately on close with zero idle lag.
  const setInfoModalOpen = useCallback(
    (open: boolean) => {
      const e = engRef.current
      e.modalOpen = open || showScorecard
      if (e.activeEntry) {
        e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), isTimerActive())
      }
      setShowInfo(open)
      syncHud()
    },
    [isTimerActive, showScorecard, syncHud],
  )

  const toggleInfoModal = useCallback(() => {
    setInfoModalOpen(!showInfo)
  }, [setInfoModalOpen, showInfo])

  const closeScorecard = useCallback(() => {
    const e = engRef.current
    e.modalOpen = showInfo
    if (e.activeEntry) {
      e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), isTimerActive())
    }
    setShowScorecard(false)
    syncHud()
  }, [isTimerActive, showInfo, syncHud])

  const loadBoard = useCallback(
    (mode: Meadow2048Mode, level?: number, forceReset = false) => {
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(hintTimerRef.current)
      const e = engRef.current
      if (e.activeEntry) {
        updateRunTimer(e.activeEntry.timer, Date.now(), false)
      }
      e.mode = mode
      e.hint = null
      e.hintUntil = 0
      e.swipe = null
      e.modalOpen = false
      clearAnims()
      setShowScorecard(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')

      let entry: BoardEntry
      const nowMs = Date.now()
      if (mode === 'daily') {
        const dk = e.dayKey
        const existing = forceReset ? undefined : dailyCacheRef.current.get(dk)
        if (existing) {
          entry = existing
        } else {
          entry = {
            state: createGameState(getDailyConfig(dk)),
            timer: createRunTimer(nowMs),
            started: false,
          }
          dailyCacheRef.current.set(dk, entry)
        }
      } else if (mode === 'campaign') {
        const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(level ?? e.campaignLevel) || 1))
        e.campaignLevel = lvl
        const existing = forceReset ? undefined : campaignCacheRef.current.get(lvl)
        if (existing) {
          entry = existing
        } else {
          entry = {
            state: createGameState(getCampaignConfig(lvl)),
            timer: createRunTimer(nowMs),
            started: false,
          }
          campaignCacheRef.current.set(lvl, entry)
        }
      } else {
        if (!forceReset && endlessEntryRef.current) {
          entry = endlessEntryRef.current
        } else {
          e.endlessRunCount++
          const seed = (nowMs ^ Math.imul(e.endlessRunCount, 2654435761)) >>> 0
          entry = {
            state: createGameState(getEndlessConfig(seed)),
            timer: createRunTimer(nowMs),
            started: false,
          }
          endlessEntryRef.current = entry
        }
      }

      e.activeEntry = entry
      e.elapsedSec = updateRunTimer(entry.timer, nowMs, isTimerActive())
      syncLayout()
      syncHud()
      scheduleAnimRef.current()
    },
    [clearAnims, isTimerActive, syncHud, syncLayout],
  )

  const ensureStarted = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.started) return
    entry.started = true
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), isTimerActive())
    sendHit('meadow-2048', 'start')
  }, [isTimerActive])

  const triggerWinFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.won) return
    e.modalOpen = true
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    audioRef.current?.win()
    if (e.layout && !e.reduced) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      spawnMeadowParticles(
        e.anims,
        e.layout.w * 0.5,
        e.layout.h * 0.42,
        32,
        WIN_COLORS,
        now,
        e.reduced,
      )
    }
    sendHit('meadow-2048', 'win')
    setShowScorecard(true)
    syncHud()
    scheduleAnimRef.current()
  }, [syncHud])

  const handleMove = useCallback(
    (dir: MoveDir): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || entry.state.lost || e.modalOpen) return false
      const st = entry.state
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const res = stateMove(st, dir)
      if (!res.moved) {
        if (res.reason === 'blocked' && !e.reduced) {
          e.anims.shake = { d: dir, t0: now }
          scheduleAnimRef.current()
        }
        return false
      }

      ensureStarted()
      window.clearTimeout(hintTimerRef.current)
      e.hint = null
      e.hintUntil = 0

      if (!e.reduced && res.anims && res.merged) {
        e.anims.slide = {
          t0: now,
          dur: 110,
          moves: res.anims,
          merged: res.merged,
          spawn: res.spawn ? res.spawn.idx : -1,
        }
      } else {
        e.anims.slide = null
      }

      if (res.merged && res.merged.length > 0) {
        audioRef.current?.merge(res.maxMerge ?? 4)
        if (e.layout && !e.reduced) {
          const topIdx = res.merged.reduce((a, i) => (st.board[i] > st.board[a] ? i : a))
          const p = cellXY(e.layout, topIdx)
          const ti = tileInfo(st.board[topIdx]) ?? LADDER[0]
          e.anims.popups.push({
            x: p.x + e.layout.cell / 2,
            y: p.y + e.layout.cell * 0.22,
            text: `+${res.gained ?? 0}`,
            t0: now + 110,
            dur: 650,
          })
          if ((res.maxMerge ?? 0) >= 16) {
            spawnMeadowParticles(
              e.anims,
              p.x + e.layout.cell / 2,
              p.y + e.layout.cell / 2,
              (res.maxMerge ?? 0) >= 256 ? 14 : 8,
              [ti.ic, ti.a, '#fffef7'],
              now,
              e.reduced,
            )
          }
        }
      } else {
        audioRef.current?.slide()
      }

      syncHud()
      scheduleAnimRef.current()

      for (const m of res.milestones ?? []) {
        const ti = tileInfo(m)
        showToast(`🌸 ${m} ${ti ? ti.name : ''} bloomed! Keep growing in Endless.`, 2600)
        audioRef.current?.win()
      }

      if (res.won) {
        triggerWinFlow()
      } else if (res.lost) {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
        audioRef.current?.jam()
        showToast(`Garden withered at ${st.maxTile} — tap Reset (R) to plant a fresh board.`, 2600)
        syncHud()
      } else if (res.over) {
        audioRef.current?.jam()
        showToast('Garden jammed — use 1× Sunbeam Prune, Undo (U), or Reset (R).', 2600)
      }
      return true
    },
    [ensureStarted, showToast, syncHud, triggerWinFlow],
  )

  const handleUndo = useCallback((): boolean => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || e.modalOpen) return false
    const st = entry.state
    const res = stateUndo(st)
    if (!res) {
      if (st.rescueUsed && !st.won && !st.lost) {
        showToast('Sunbeam Prune sealed earlier moves — nothing to undo.', 1800)
      }
      return false
    }
    window.clearTimeout(hintTimerRef.current)
    e.anims.slide = null
    e.hint = null
    e.hintUntil = 0
    audioRef.current?.undo()
    syncHud()
    scheduleAnimRef.current()
    showToast(
      res.rescueUsed
        ? `Move undone (${res.remaining} left · Sunbeam stays used)`
        : `Move undone${res.remaining ? ` (${res.remaining} more)` : ''}`,
      1400,
    )
    return true
  }, [showToast, syncHud])

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.lost || e.modalOpen) return
    const st = entry.state
    const h = findHint(st)
    if (!h) {
      audioRef.current?.jam()
      showToast(
        st.rescueUsed
          ? 'No moves left — tap Reset (R) for a fresh board.'
          : 'No moves left — try 1× Sunbeam Prune or Undo (U).',
        2200,
      )
      return
    }
    st.hintsUsed++
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hint = h
    e.hintUntil = now + 3200
    window.clearTimeout(hintTimerRef.current)
    hintTimerRef.current = window.setTimeout(() => {
      if (engRef.current.hint === h) {
        engRef.current.hint = null
        engRef.current.hintUntil = 0
        scheduleAnimRef.current()
      }
    }, 3250)
    audioRef.current?.slide()
    showToast(h.message, 3200)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleSunbeam = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.lost || entry.state.rescueUsed || e.modalOpen) return
    const res = stateApplySunbeamPrune(entry.state)
    if (!res) return
    ensureStarted()
    window.clearTimeout(hintTimerRef.current)
    e.anims.slide = null
    e.hint = null
    e.hintUntil = 0
    audioRef.current?.sunbeam()
    if (e.layout && !e.reduced) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      for (const idx of res.cells.slice(0, 6)) {
        const p = cellXY(e.layout, idx)
        spawnMeadowParticles(
          e.anims,
          p.x + e.layout.cell / 2,
          p.y + e.layout.cell / 2,
          8,
          SUNBEAM_COLORS,
          now,
          e.reduced,
        )
      }
    }
    syncHud()
    scheduleAnimRef.current()
    showToast(
      `☀ Sunbeam pruned ${res.count} × ${res.value} tile${res.count > 1 ? 's' : ''} — garden breathes again!`,
      2600,
    )
  }, [ensureStarted, showToast, syncHud])

  const handleRestart = useCallback(() => {
    const e = engRef.current
    loadBoard(e.mode, e.campaignLevel, true)
    showToast('Board reset', 1400)
  }, [loadBoard, showToast])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      return next
    })
  }, [])

  const paintFrame = useCallback((now: number): boolean => {
    const e = engRef.current
    const cvs = canvasRef.current
    const entry = e.activeEntry
    if (!cvs || !entry || !e.layout) return false
    const ctx = cvs.getContext('2d')
    if (!ctx) return false

    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
    const targetW = Math.max(1, Math.round(e.stageW * dpr))
    const targetH = Math.max(1, Math.round(e.stageH * dpr))
    if (cvs.width !== targetW || cvs.height !== targetH) {
      cvs.width = targetW
      cvs.height = targetH
    }
    e.dpr = dpr

    return drawMeadow2048Stage({
      ctx,
      layout: e.layout,
      dpr,
      now,
      state: entry.state,
      hint: e.hint,
      hintUntil: e.hintUntil,
      reduced: e.reduced,
      anims: e.anims,
    })
  }, [])

  const scheduleAnim = useCallback(() => {
    const e = engRef.current
    if (e.rafId) return
    const tick = (now: number) => {
      e.rafId = 0
      const needsMore = paintFrame(now)
      if (needsMore && !e.reduced) {
        e.rafId = window.requestAnimationFrame(tick)
      }
    }
    e.rafId = window.requestAnimationFrame(tick)
  }, [paintFrame])

  scheduleAnimRef.current = scheduleAnim

  // Initial mount: seed Daily UTC board & Web Audio
  useEffect(() => {
    audioRef.current = createMeadow2048Audio()
    const e = engRef.current
    e.dayKey = getUtcDayKey()
    setUtcCountdown(formatUtcCountdown())
    loadBoard('daily')

    const audio = audioRef.current
    return () => {
      window.cancelAnimationFrame(e.rafId)
      e.rafId = 0
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(hintTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      audio?.dispose()
    }
  }, [loadBoard])

  // Pause-safe accumulating timer + UTC countdown + visibilitychange pause
  useEffect(() => {
    const onVisibility = () => {
      const e = engRef.current
      if (!e.activeEntry) return
      const sec = updateRunTimer(e.activeEntry.timer, Date.now(), isTimerActive())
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
      const w = Math.max(200, Math.floor(rc.width))
      const h = Math.max(200, Math.floor(rc.height))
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

  // Keyboard control directly from document.body or canvas (with Space-on-Help & modal guards)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showInfo) {
          ev.preventDefault()
          setInfoModalOpen(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        if (showScorecard) {
          ev.preventDefault()
          closeScorecard()
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        const e = engRef.current
        if (e.hint) {
          ev.preventDefault()
          window.clearTimeout(hintTimerRef.current)
          e.hint = null
          e.hintUntil = 0
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showInfo) return

      // Preserve standard Space / Enter activation on focused buttons (including Help button!)
      if ((ev.key === ' ' || ev.key === 'Enter') && isFocusedInteractiveControl(canvasRef.current)) {
        return
      }

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault()
        handleUndo()
        return
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const dir = KEYMAP[ev.key]
      if (dir !== undefined) {
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        handleMove(dir)
        return
      }

      const lk = ev.key.toLowerCase()
      if (lk === 'u' || lk === 'z') {
        ev.preventDefault()
        handleUndo()
      } else if (lk === 'h') {
        ev.preventDefault()
        handleHint()
      } else if (lk === 'r') {
        ev.preventDefault()
        handleRestart()
      } else if (lk === 'm') {
        ev.preventDefault()
        toggleMute()
      } else if (ev.key === '?') {
        ev.preventDefault()
        setInfoModalOpen(true)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    closeScorecard,
    handleHint,
    handleMove,
    handleRestart,
    handleUndo,
    setInfoModalOpen,
    showInfo,
    showScorecard,
    toggleMute,
  ])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    if (e.modalOpen || !e.activeEntry) return
    if (ev.pointerType === 'mouse' && ev.button !== 0) return
    e.swipe = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, done: false }
    try {
      canvasRef.current?.setPointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic pointer capture errors
    }
    try {
      canvasRef.current?.focus({ preventScroll: true })
    } catch {
      // ignore synthetic focus errors
    }
  }

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const s = e.swipe
    if (!s || s.id !== ev.pointerId || s.done) return
    const d = swipeDirection(ev.clientX - s.x, ev.clientY - s.y, e.layout?.cell ?? 60)
    if (d !== -1) {
      s.done = true
      handleMove(d)
    }
  }

  const finishSwipe = (ev: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const e = engRef.current
    const s = e.swipe
    if (!s || s.id !== ev.pointerId) return
    e.swipe = null
    try {
      canvasRef.current?.releasePointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic pointer capture errors
    }
    if (!cancelled && !s.done) {
      const d = swipeDirection(ev.clientX - s.x, ev.clientY - s.y, e.layout?.cell ?? 60)
      if (d !== -1) handleMove(d)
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
      sendHit('meadow-2048', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
    }
  }

  // Exact-height SSR / pre-effect skeleton (512px mobile, 580px desktop -> 0.000000 CLS)
  if (!hud) {
    return (
      <div
        className="mx-auto w-full max-w-[680px] select-none"
        data-testid="meadow-2048-root"
        data-meadow-2048
      >
        <div
          className="h-[512px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[580px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const overPar = hud.mode !== 'endless' && hud.par > 0 && hud.moves > hud.par

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="meadow-2048-root"
      data-meadow-2048
      data-mode={hud.mode}
      data-grid={`${hud.n}x${hud.n}`}
      data-target={hud.target}
      data-score={hud.score}
      data-moves={hud.moves}
      data-max-tile={hud.maxTile}
      data-undo-count={hud.undoCount}
      data-rescue-used={hud.rescueUsed ? 'true' : 'false'}
      data-won={hud.won ? 'true' : 'false'}
      data-over={hud.over ? 'true' : 'false'}
      data-lost={hud.lost ? 'true' : 'false'}
      data-elapsed-sec={hud.elapsedSec}
      data-board-sig={hud.boardSig}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
    >
      {/* Row 1: 3-Mode Switcher + Help/Mute Controls (fixed 48px, fits cleanly at 360px) */}
      <div className="flex h-12 items-center justify-between gap-1">
        <div
          role="tablist"
          aria-label="Meadow 2048 mode"
          className="inline-flex h-12 shrink-0 items-center rounded-full border-2 border-garden-ink/80 bg-garden-cream-2 p-0.5"
        >
          <button
            type="button"
            role="tab"
            onClick={() => loadBoard('daily')}
            aria-selected={hud.mode === 'daily'}
            data-testid="meadow-2048-mode-daily"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'daily'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            DAILY
          </button>
          <button
            type="button"
            role="tab"
            onClick={() => loadBoard('campaign')}
            aria-selected={hud.mode === 'campaign'}
            data-testid="meadow-2048-mode-campaign"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'campaign'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            CAMPAIGN
          </button>
          <button
            type="button"
            role="tab"
            onClick={() => loadBoard('endless')}
            aria-selected={hud.mode === 'endless'}
            data-testid="meadow-2048-mode-endless"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'endless'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            ENDLESS
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Meadow 2048"
            aria-expanded={showInfo}
            data-testid="meadow-2048-info"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
          >
            ?
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={!muted}
            title="Toggle sound (M)"
            data-testid="meadow-2048-mute"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper text-garden-ink hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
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

      {/* Row 2: Botanical Level / Daily / Endless Status Strip (fixed 44px so Campaign ◀ ▶ are >=44px targets!) */}
      <div className="mt-1.5 flex h-11 items-center justify-between gap-1 rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-card)] px-1.5 text-[var(--m2-ink)] sm:px-2">
        {hud.mode === 'campaign' ? (
          <div className="flex min-w-0 items-center gap-1" aria-label="Campaign level navigation">
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level - 1)}
              disabled={hud.level <= 1}
              aria-label="Previous level"
              data-testid="meadow-2048-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--m2-bd)] bg-[var(--m2-bg)] font-mono text-xs font-black text-[var(--m2-ink)] hover:bg-[var(--m2-bg2)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <div className="min-w-0 leading-tight">
              <div
                className="truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-xs"
                data-testid="meadow-2048-badge"
              >
                LVL {hud.level}/{MAX_CAMPAIGN_LEVEL} · {hud.tierName}
              </div>
              <div className="hidden truncate text-[10px] font-semibold text-[var(--m2-soft)] sm:block">
                {hud.title} · {hud.n}×{hud.n}
                {hud.stones > 0 ? ` · ${hud.stones} Stone${hud.stones > 1 ? 's' : ''}` : ''} · Goal {hud.target}
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next level"
              data-testid="meadow-2048-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--m2-bd)] bg-[var(--m2-bg)] font-mono text-xs font-black text-[var(--m2-ink)] hover:bg-[var(--m2-bg2)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div className="min-w-0 pl-1 leading-tight">
            <div
              className="truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-xs"
              data-testid="meadow-2048-badge"
            >
              {hud.mode === 'daily'
                ? `DAILY #${hud.dayNumber} · ${hud.title}`
                : 'CLASSIC ENDLESS · 4×4'}
            </div>
            <div className="truncate text-[10px] font-semibold text-[var(--m2-soft)]">
              {hud.mode === 'daily'
                ? `${hud.n}×${hud.n}${hud.stones > 0 ? ` · ${hud.stones} Stone` : ''} · Goal ${hud.target}`
                : `Endless milestones · Next ${hud.ladderGoal}`}
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5 pr-0.5 font-mono text-[10.5px] tabular-nums sm:gap-2.5 sm:text-xs">
          <span
            className="rounded bg-[var(--m2-done-bg)] px-1.5 py-0.5 font-extrabold text-[var(--m2-done-ink)]"
            title="Current board score"
            data-testid="meadow-2048-score"
          >
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className={`font-extrabold ${overPar ? 'rounded bg-[var(--m2-warn-bg)] px-1 text-[var(--m2-warn-ink)]' : 'text-[var(--m2-ink)]'}`}
            title={hud.mode === 'endless' ? 'Total slides made' : 'Moves vs par'}
            data-testid="meadow-2048-moves"
          >
            {hud.mode === 'endless' ? `${hud.moves}m` : `${hud.moves}/${hud.par}`}
          </span>
          <span
            className="font-bold text-[var(--m2-soft)]"
            title="Elapsed play time (pauses in Help)"
            data-testid="meadow-2048-time"
          >
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical 2048 Cabinet (fixed 408px mobile / 476px desktop -> 512px / 580px exact total -> 0.000000 CLS) */}
      <div
        className="relative mt-1.5 flex h-[408px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--m2-bg)] text-[var(--m2-ink)] sm:h-[476px]"
        data-testid="meadow-2048-workspace"
      >
        {/* High-DPI Botanical 2048 Board Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full bg-[#244a32]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Meadow 2048 botanical merge puzzle board. Swipe, drag, or press Arrow keys or WASD to slide and merge matching tiles along the botanical ladder from Seed 2 to Golden Lotus 2048 and Eternal Canopy 8192. Press H for a Smart Hint, U or Z or Ctrl+Z to Undo, R to Reset, M to Mute, question mark for Help, and Escape to close dialogs."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={(ev) => finishSwipe(ev, false)}
            onPointerCancel={(ev) => finishSwipe(ev, true)}
            data-testid="meadow-2048-canvas"
            className="block h-full w-full cursor-grab touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--m2-gold)]"
          />

          {/* Jammed / Withered Garden Rescue Banner */}
          {(hud.over || hud.lost) && !showScorecard && !showInfo && (
            <div
              role="region"
              aria-live="polite"
              aria-label="Garden jammed options"
              data-testid="meadow-2048-rescue-bar"
              className="absolute inset-x-2 bottom-2 z-10 flex flex-col items-center gap-1.5 rounded-xl border border-[var(--m2-gold-bd)] bg-[var(--m2-rescue-bg)] px-2.5 py-2 text-center text-[var(--m2-rescue-fg)] shadow-xl"
            >
              <p className="text-[11px] font-bold leading-snug sm:text-xs">
                {hud.lost
                  ? `Garden withered at ${hud.maxTile} (Sunbeam already used). Plant a fresh board!`
                  : 'Garden jammed — no moves left! Use 1× Sunbeam Prune, Undo, or Reset.'}
              </p>
              <div className="flex w-full flex-wrap justify-center gap-1.5">
                {!hud.lost && !hud.rescueUsed && (
                  <button
                    type="button"
                    onClick={handleSunbeam}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[var(--m2-gold-bd)] bg-[var(--m2-gold-bg)] px-3 font-mono text-xs font-extrabold text-[var(--m2-gold-lo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold-bg)]"
                  >
                    ☀ Sunbeam Prune
                  </button>
                )}
                {hud.canUndoNow && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-card)] px-3 font-mono text-xs font-extrabold text-[var(--m2-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold-bg)]"
                  >
                    ↩ Undo
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-card)] px-3 font-mono text-xs font-extrabold text-[var(--m2-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold-bg)]"
                >
                  ↻ Reset
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Compact Botanical Ladder Progress Strip (fixed 22px mobile / 24px desktop) */}
        <div
          className="flex h-[22px] shrink-0 items-center gap-2 border-t border-[var(--m2-bd)] bg-[var(--m2-bg)] px-2 sm:h-[24px]"
          data-testid="meadow-2048-ladder"
        >
          <div
            role="progressbar"
            aria-label="Botanical goal ladder progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hud.ladderPct)}
            className="h-2 flex-1 overflow-hidden rounded-full border border-[var(--m2-bd)] bg-[var(--m2-bg2)]"
          >
            <div
              className="h-full rounded-full bg-[var(--m2-forest)]"
              style={{ width: `${hud.ladderPct.toFixed(1)}%` }}
            />
          </div>
          <span className="shrink-0 font-mono text-[10px] font-bold text-[var(--m2-ink)] sm:text-[11px]">
            Best {hud.maxTile} {hud.maxTileName} · Goal {hud.ladderGoal}{' '}
            {hud.ladderGoalName}
          </span>
        </div>

        {/* Dedicated Fixed-Height Status & Smart Hint Bar (strictly BELOW canvas, NO transition-colors mid-fade grey frame, full 1-2 line wrapping!) */}
        <div
          className={`flex h-[36px] shrink-0 items-center justify-center border-t border-[var(--m2-bd)] px-2 text-center sm:h-[32px] ${
            toast && !showScorecard && !showInfo
              ? 'bg-[var(--m2-ink)] text-[var(--m2-card)]'
              : 'bg-[var(--m2-card)] text-[var(--m2-soft)]'
          }`}
          data-testid="meadow-2048-status-bar"
        >
          {toast && !showScorecard && !showInfo ? (
            <p
              role="status"
              aria-live="polite"
              data-testid="meadow-2048-toast"
              className="w-full text-[10.5px] leading-[1.18] font-semibold sm:text-[11.5px]"
            >
              {toast}
            </p>
          ) : (
            <p className="w-full font-mono text-[10px] leading-[1.18] font-semibold sm:text-[11px]">
              Swipe or Arrows/WASD · H Hint · U Undo · 1× Sunbeam Prune
            </p>
          )}
        </div>

        {/* Single-Row Tactile >=44px Action Dock (fixed 58px mobile / 62px desktop) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.85fr_1fr_1.4fr_0.85fr] gap-1 border-t border-[var(--m2-bd)] bg-[var(--m2-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Meadow 2048 actions"
          data-testid="meadow-2048-dock"
        >
          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won || hud.lost}
            title="Smart Move Hint (H)"
            data-testid="meadow-2048-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--m2-ink)] hover:bg-[var(--m2-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ✧
            </span>
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!hud.canUndoNow}
            title="Undo Move (U / Z / Ctrl+Z)"
            data-testid="meadow-2048-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--m2-ink)] hover:bg-[var(--m2-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold)] sm:text-xs"
          >
            <span>Undo</span>
            <span
              className="rounded-full bg-[var(--m2-bg2)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--m2-ink)]"
              data-testid="meadow-2048-undo-badge"
            >
              {hud.undoCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSunbeam}
            disabled={!hud.canPruneNow}
            title="Sunbeam Prune — clear every lowest-value tile (1×/board)"
            data-testid="meadow-2048-sunbeam"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--m2-gold-bd)] bg-[var(--m2-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--m2-gold-lo)] hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold)] sm:text-xs ${
              hud.over && !hud.rescueUsed ? 'ring-2 ring-[var(--m2-gold)]' : ''
            }`}
          >
            <span aria-hidden="true">☀</span>
            <span>Sunbeam</span>
            <span
              className="rounded-full bg-[var(--m2-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--m2-gold-lo)]"
              data-testid="meadow-2048-sunbeam-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Reset board"
            title="Reset board (R)"
            data-testid="meadow-2048-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--m2-ink)] hover:bg-[var(--m2-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m2-gold)] sm:text-xs"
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
            aria-labelledby="meadow-2048-win-title"
            data-testid="meadow-2048-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--m2-card)] p-3 text-[var(--m2-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--m2-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="meadow-2048-win-title"
                  className="font-display text-base leading-tight font-extrabold"
                >
                  {hud.mode === 'daily'
                    ? `Daily #${hud.dayNumber} Bloomed!`
                    : `Level ${hud.level} Bloomed!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeScorecard}
                aria-label="Close summary"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] font-mono text-sm font-black text-[var(--m2-ink)] hover:bg-[var(--m2-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                ✕
              </button>
            </div>

            <div className="mt-2 inline-flex w-fit items-center rounded-full border border-[var(--m2-gold-bd)] bg-[var(--m2-gold-bg)] px-3 py-1 font-mono text-xs font-extrabold text-[var(--m2-gold-lo)]">
              {'★'.repeat(hud.rating.stars)}
              {'☆'.repeat(3 - hud.rating.stars)} {hud.rating.stars}{' '}
              {hud.rating.stars === 1 ? 'Star' : 'Stars'} · {hud.target} {tileInfo(hud.target)?.name ?? ''}
            </div>

            <p className="mt-1.5 text-xs text-[var(--m2-soft)]">
              {hud.rescueUsed
                ? 'Target tile grown with Sunbeam Prune.'
                : `Pure botanical bloom! +${hud.rating.pureBonus} pure bonus${
                    hud.rating.parBonus > 0 ? ` · +${hud.rating.parBonus} under par.` : '.'
                  }`}
            </p>

            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono">
              <div className="rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] p-2">
                <div className="text-[10px] font-bold uppercase text-[var(--m2-soft)]">Score</div>
                <div className="text-sm font-black tabular-nums">
                  {hud.rating.score.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] p-2">
                <div className="text-[10px] font-bold uppercase text-[var(--m2-soft)]">Moves</div>
                <div className="text-sm font-black tabular-nums">
                  {hud.moves}/{hud.par}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] p-2">
                <div className="text-[10px] font-bold uppercase text-[var(--m2-soft)]">Time</div>
                <div className="text-sm font-black tabular-nums">{formatTime(hud.elapsedSec)}</div>
              </div>
            </div>

            <pre className="mt-2.5 overflow-x-auto rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] p-2.5 font-mono text-[11px] leading-snug text-[var(--m2-ink)]">
              {hud.shareText}
            </pre>

            <div className="mt-auto flex flex-wrap gap-2 pt-3">
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[var(--m2-gold-bd)] bg-[var(--m2-gold-bg)] px-3 font-mono text-xs font-extrabold text-[var(--m2-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                {copyStatus === 'copied'
                  ? 'Copied!'
                  : copyStatus === 'fallback'
                    ? 'Copy Above'
                    : 'Copy Result'}
              </button>
              {hud.mode === 'daily' ? (
                <button
                  type="button"
                  onClick={() => loadBoard('campaign', hud.level)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[var(--m2-forest)] px-3 font-mono text-xs font-extrabold text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
                >
                  Play Campaign →
                </button>
              ) : hud.level < MAX_CAMPAIGN_LEVEL ? (
                <button
                  type="button"
                  onClick={() => loadBoard('campaign', hud.level + 1)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[var(--m2-forest)] px-3 font-mono text-xs font-extrabold text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
                >
                  Level {hud.level + 1} →
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] px-3 font-mono text-xs font-extrabold text-[var(--m2-ink)] hover:bg-[var(--m2-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                Replay
              </button>
            </div>
          </div>
        )}

        {/* Inline Compact How to Play Modal (contained inside fixed cabinet -> above fold on 360x740 & pauses timer!) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-2048-help-title"
            data-testid="meadow-2048-help"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--m2-card)] p-3 text-[var(--m2-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="meadow-2048-help-title" className="font-display text-base font-extrabold">
                How to Play Meadow 2048
              </h2>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                aria-label="Close help"
                data-testid="meadow-2048-help-close-x"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--m2-bd)] bg-[var(--m2-bg)] font-mono text-sm font-black text-[var(--m2-ink)] hover:bg-[var(--m2-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                ✕
              </button>
            </div>

            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-snug text-[var(--m2-soft)] sm:text-xs sm:leading-relaxed">
              <li>
                <strong className="text-[var(--m2-ink)]">Slide &amp; merge:</strong> Swipe, drag, or
                press <code className="font-mono font-bold text-[var(--m2-ink)]">Arrows/WASD</code>.
                Equal tiles merge once per move; each valid move spawns Seed 2 (90%) or Sprout 4 (10%).
              </li>
              <li>
                <strong className="text-[var(--m2-ink)]">Ladder:</strong> Seed 2 → Sprout 4 →
                Clover 8 → Fern 16 → Daisy 32 → Tulip 64 → Poppy 128 → Iris 256 → Orchid 512 →
                Magnolia 1024 → Golden Lotus 2048 → Solar Crown 4096 → Eternal Canopy 8192.
              </li>
              <li>
                <strong className="text-[var(--m2-ink)]">Modes:</strong> Shared Daily UTC goals,
                100-level Campaign (Meadow, Orchard, Canopy w/ 2 Mossy Stones, Master w/ 1 Stone),
                and Classic 4×4 Endless past 2048.
              </li>
              <li>
                <strong className="text-[var(--m2-ink)]">Undo &amp; Sunbeam (1×):</strong> Multi-step
                Undo (<code className="font-mono font-bold text-[var(--m2-ink)]">U/Z/Ctrl+Z</code>)
                replays the exact seed stream. ☀ Sunbeam Prune clears every lowest-value tile once per
                board and seals pre-prune history.
              </li>
              <li>
                <strong className="text-[var(--m2-ink)]">Keys:</strong>{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">Arrows/WASD</code> slide,{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">H</code> hint,{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">U/Z</code> undo,{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">R</code> reset,{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">M</code> mute,{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">?</code> help,{' '}
                <code className="font-mono font-bold text-[var(--m2-ink)]">Esc</code> close.
              </li>
            </ul>

            <div className="mt-auto pt-2">
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                data-testid="meadow-2048-help-play"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--m2-forest)] px-4 font-mono text-xs font-extrabold text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                Play Meadow 2048
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
