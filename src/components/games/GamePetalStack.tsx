'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DOCK_CAP,
  MAX_CAMPAIGN_LEVEL,
  SYMBOLS,
  buildShareText,
  computeStars,
  countRemaining,
  createPuzzleState,
  formatTime,
  generateCampaignLevel,
  generateDailyPuzzle,
  getFreeTiles,
  getUtcDayKey,
  isTileFree,
  starString,
  statePickTile,
  stateRestart,
  stateShuffleBoard,
  stateTrayRescue,
  stateUndo,
  type ArchName,
  type PetalStackMode,
  type PetalStackState,
} from '@/lib/games/petalStack'
import {
  computePetalLayout,
  drawPetalStackStage,
  getTileRect,
  hitTestPetalTile,
  spawnTripleBurst,
  type PetalAnimStore,
  type PetalBoardLayout,
} from '@/lib/games/petalStackCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface BotanicalWoodAudio {
  tap: () => void
  blocked: () => void
  undo: () => void
  triple: (streak: number) => void
  rescue: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalWoodAudio(): BotanicalWoodAudio {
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
    type: OscillatorType,
    f0: number,
    f1: number | undefined,
    dur: number,
    vol: number,
    delay = 0,
  ) => {
    const ac = ensure()
    if (!ac) return
    try {
      const t0 = ac.currentTime + delay
      const osc = ac.createOscillator()
      const g = ac.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(f0, t0)
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.9)
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01)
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
      osc.stop(t0 + dur + 0.015)
    } catch {
      // ignore audio scheduling errors
    }
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    tap() {
      tone('triangle', 440, 210, 0.065, 0.09)
    },
    blocked() {
      tone('sine', 145, 92, 0.075, 0.075)
    },
    undo() {
      tone('triangle', 310, 390, 0.07, 0.065)
    },
    triple(streak: number) {
      const base = 523.25 * Math.pow(1.059463, Math.min(8, Math.max(0, streak - 1) * 2))
      const ratios = [1, 1.25, 1.5]
      for (let i = 0; i < ratios.length; i++) {
        tone('sine', base * ratios[i], undefined, 0.24, 0.085, i * 0.055)
      }
    },
    rescue() {
      const notes = [392, 493.88, 587.33]
      for (let i = 0; i < notes.length; i++) {
        tone('triangle', notes[i], undefined, 0.22, 0.075, i * 0.06)
      }
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5]
      for (let i = 0; i < notes.length; i++) {
        tone('sine', notes[i], undefined, 0.34, 0.09, i * 0.08)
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

interface HudSnapshot {
  readonly mode: PetalStackMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly archName: ArchName
  readonly tileCount: number
  readonly layers: number
  readonly remaining: number
  readonly dockCount: number
  readonly score: number
  readonly streak: number
  readonly maxStreak: number
  readonly elapsedSec: number
  readonly parSec: number
  readonly stars: 1 | 2 | 3
  readonly undoCount: number
  readonly shuffleUsed: boolean
  readonly rescueUsed: boolean
  readonly solved: boolean
  readonly failed: boolean
  readonly shareText: string
}

function buildHudSnapshot(
  st: PetalStackState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
): HudSnapshot {
  const stars = computeStars(elapsedSec, st.parSec, st.rescueUsed, st.maxStreak)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    archName: st.puzzle.archName,
    tileCount: st.puzzle.tileCount,
    layers: st.puzzle.layers,
    remaining: countRemaining(st),
    dockCount: st.dock.length,
    score: st.score,
    streak: st.streak,
    maxStreak: st.maxStreak,
    elapsedSec,
    parSec: st.parSec,
    stars,
    undoCount: st.undoStack.length,
    shuffleUsed: st.shuffleUsed,
    rescueUsed: st.rescueUsed,
    solved: st.solved,
    failed: st.failed,
    shareText: buildShareText(st, elapsedSec, stars),
  }
}

export function GamePetalStack() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showDockFull, setShowDockFull] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')
  const [liveStatus, setLiveStatus] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<BotanicalWoodAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: PetalStackMode
    campaignLevel: number
    state: PetalStackState | null
    dailyState: PetalStackState | null
    dailyElapsedSec: number
    campaignCache: Map<number, { state: PetalStackState; elapsedSec: number }>
    startMs: number
    elapsedSec: number
    stageW: number
    stageH: number
    layout: PetalBoardLayout
    hoverTileId: number
    kbActive: boolean
    kbTileId: number
    anims: PetalAnimStore
    sessionStarted: boolean
    reduced: boolean
    rafId: number
  }>({
    dayKey: '',
    mode: 'daily',
    campaignLevel: 1,
    state: null,
    dailyState: null,
    dailyElapsedSec: 0,
    campaignCache: new Map(),
    startMs: 0,
    elapsedSec: 0,
    stageW: 310,
    stageH: 354,
    layout: computePetalLayout(310, 354, []),
    hoverTileId: -1,
    kbActive: false,
    kbTileId: -1,
    anims: { glides: [], flashes: [], pops: [], floats: [], shakes: {} },
    sessionStarted: false,
    reduced: false,
    rafId: 0,
  })

  engRef.current.reduced = reduced

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1800)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.glides = []
    e.anims.flashes = []
    e.anims.pops = []
    e.anims.floats = []
    e.anims.shakes = {}
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    if (!e.state) return
    setHud(buildHudSnapshot(e.state, e.campaignLevel, e.dayKey, e.elapsedSec))
  }, [])

  const persistActiveElapsed = useCallback(() => {
    const e = engRef.current
    if (!e.state) return
    if (e.mode === 'daily') {
      e.dailyElapsedSec = e.elapsedSec
    } else {
      const entry = e.campaignCache.get(e.campaignLevel)
      if (entry) entry.elapsedSec = e.elapsedSec
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: PetalStackMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      persistActiveElapsed()
      e.mode = nextMode
      if (typeof nextLevel === 'number') {
        e.campaignLevel = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(nextLevel)))
      }

      let nextState: PetalStackState
      let nextElapsed = 0
      if (nextMode === 'daily') {
        if (!e.dailyState) {
          e.dailyState = createPuzzleState(generateDailyPuzzle(e.dayKey))
          e.dailyElapsedSec = 0
        }
        nextState = e.dailyState
        nextElapsed = e.dailyElapsedSec
      } else {
        const cached = e.campaignCache.get(e.campaignLevel)
        if (cached) {
          nextState = cached.state
          nextElapsed = cached.elapsedSec
        } else {
          nextState = createPuzzleState(generateCampaignLevel(e.campaignLevel))
          e.campaignCache.set(e.campaignLevel, { state: nextState, elapsedSec: 0 })
          nextElapsed = 0
        }
      }

      e.state = nextState
      e.elapsedSec = nextElapsed
      e.startMs = Date.now() - nextElapsed * 1000
      e.hoverTileId = -1
      e.kbTileId = -1
      clearAnims()
      e.layout = computePetalLayout(e.stageW, e.stageH, nextState.tiles)

      setShowScorecard(false)
      setShowDockFull(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      syncHud()
      scheduleAnimRef.current()

      if (nextState.solved) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      } else if (nextState.failed) {
        setShowDockFull(true)
      }
    },
    [clearAnims, persistActiveElapsed, syncHud],
  )

  const handleTilePick = useCallback(
    (tileId: number) => {
      if (showScorecard || showDockFull || showInfo) return
      const e = engRef.current
      const st = e.state
      if (!st || st.solved || st.failed) return
      const tile = st.tiles[tileId]
      if (!tile) return

      const srcRect = getTileRect(e.layout, tile)
      const res = statePickTile(st, tileId, Date.now())
      if (!res) return

      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()

      if (res.blocked) {
        e.anims.shakes[tileId] = nowPerf
        audioRef.current?.blocked()
        showToast('Covered tile — clear the tile above it first')
        setLiveStatus('Covered tile. Pick an unblocked bright tile.')
        scheduleAnimRef.current()
        return
      }

      if (!e.sessionStarted) {
        e.sessionStarted = true
        sendHit('petal-stack', 'play')
      }

      audioRef.current?.tap()

      if (!e.reduced) {
        const targetSlot = e.layout.dockSlots[Math.min(DOCK_CAP - 1, Math.max(0, res.insertAt))]
        if (targetSlot) {
          e.anims.glides.push({
            tileId,
            sym: tile.sym,
            sx: srcRect.x,
            sy: srcRect.y,
            sw: srcRect.w,
            sh: srcRect.h,
            tx: targetSlot.x,
            ty: targetSlot.y - 2,
            tw: targetSlot.w,
            th: targetSlot.h,
            t0: nowPerf,
            dur: 175,
          })
        }
      }

      if (res.triple) {
        audioRef.current?.triple(res.streak)
        spawnTripleBurst(
          e.anims,
          e.layout,
          res.triple.start,
          res.triple.sym,
          res.pointsEarned,
          res.streak,
          nowPerf,
          e.reduced,
        )
        const symName = SYMBOLS[res.triple.sym]?.name ?? 'Botanical'
        setLiveStatus(`Matched three ${symName} tiles for +${res.pointsEarned} points.`)
      }

      if (e.kbActive) {
        const free = getFreeTiles(st.tiles)
        e.kbTileId = free.length > 0 ? free[0].id : -1
      }

      syncHud()
      scheduleAnimRef.current()

      if (res.solved) {
        audioRef.current?.win()
        sendHit('petal-stack', 'finish')
        persistActiveElapsed()
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          const latest = engRef.current.state
          if (latest?.solved) {
            setToast('')
            setUtcCountdown(formatUtcCountdown())
            setCopyStatus('idle')
            setShowInfo(false)
            setShowDockFull(false)
            setShowScorecard(true)
            setLiveStatus(`Stack cleared! Final score ${latest.score}.`)
          }
        }, e.reduced ? 30 : 280)
      } else if (res.failed) {
        audioRef.current?.blocked()
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          const latest = engRef.current.state
          if (latest?.failed) {
            setToast('')
            setShowInfo(false)
            setShowDockFull(true)
            setLiveStatus('Wooden dock full. Use Tray Rescue, Undo, or Restart.')
          }
        }, e.reduced ? 30 : 200)
      }
    },
    [persistActiveElapsed, showDockFull, showInfo, showScorecard, showToast, syncHud],
  )

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const st = e.state
    if (!st || st.solved) return
    const res = stateUndo(st)
    if (!res) return
    e.anims.glides = e.anims.glides.filter((g) => g.tileId !== res.tileId)
    setShowDockFull(false)
    audioRef.current?.undo()
    showToast('Returned last tile cleanly')
    setLiveStatus('Undid last pick.')
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleShuffle = useCallback(() => {
    const e = engRef.current
    const st = e.state
    if (!st || st.solved || st.failed || st.shuffleUsed) return
    if (!stateShuffleBoard(st)) return
    audioRef.current?.rescue()
    showToast('Remaining board emblems shuffled!')
    setLiveStatus('Shuffled remaining board tiles.')
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const st = e.state
    if (!st || st.solved || st.rescueUsed || st.dock.length === 0) return
    const res = stateTrayRescue(st)
    if (!res) return
    const ejectedSet = new Set<number>(res.ejectedIds)
    e.anims.glides = e.anims.glides.filter((g) => !ejectedSet.has(g.tileId))
    setShowDockFull(false)
    audioRef.current?.rescue()
    const n = res.ejectedIds.length
    showToast(`Moved ${n} tile${n > 1 ? 's' : ''} to Rescue Holding Shelf!`)
    setLiveStatus(`Moved ${n} dock tiles to Rescue Holding Shelf.`)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleRestart = useCallback(() => {
    window.clearTimeout(modalTimerRef.current)
    const e = engRef.current
    const st = e.state
    if (!st) return
    stateRestart(st)
    e.elapsedSec = 0
    e.startMs = Date.now()
    persistActiveElapsed()
    e.hoverTileId = -1
    e.kbTileId = -1
    clearAnims()
    e.layout = computePetalLayout(e.stageW, e.stageH, st.tiles)
    setShowScorecard(false)
    setShowDockFull(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Stack restarted')
    setLiveStatus('Board restarted.')
    syncHud()
    scheduleAnimRef.current()
  }, [clearAnims, persistActiveElapsed, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.tap()
      if (!showScorecard && !showDockFull && !showInfo) {
        showToast(next ? 'Audio muted' : 'Audio enabled')
      }
      return next
    })
  }, [showDockFull, showInfo, showScorecard, showToast])

  // Client-only UTC bootstrap (zero custom browser storage keys)
  useEffect(() => {
    const dayKey = getUtcDayKey()
    const e = engRef.current
    e.dayKey = dayKey
    e.mode = 'daily'
    e.dailyState = createPuzzleState(generateDailyPuzzle(dayKey))
    e.dailyElapsedSec = 0
    e.state = e.dailyState
    e.elapsedSec = 0
    e.startMs = Date.now()
    audioRef.current = createBotanicalWoodAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computePetalLayout(e.stageW, e.stageH, e.dailyState.tiles)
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

  // Elapsed timer tick (1 Hz while playing, paused during modals/win/loss)
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return
    const id = window.setInterval(() => {
      const e = engRef.current
      const st = e.state
      if (!st || st.solved || st.failed || showScorecard || showDockFull || showInfo) {
        e.startMs = Date.now() - e.elapsedSec * 1000
        return
      }
      const nextSec = Math.max(0, Math.floor((Date.now() - e.startMs) / 1000))
      if (nextSec !== e.elapsedSec) {
        e.elapsedSec = nextSec
        syncHud()
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [ready, showDockFull, showInfo, showScorecard, syncHud])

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
      const { needsMore } = drawPetalStackStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        state: st,
        hoverTileId: e.hoverTileId,
        kbActive: e.kbActive,
        kbTileId: e.kbTileId,
        anims: e.anims,
      })

      if (!needsMore) {
        if (e.rafId) {
          window.cancelAnimationFrame(e.rafId)
          e.rafId = 0
        }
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
      e.rafId = window.requestAnimationFrame(tick)
    }
    scheduleAnimRef.current = scheduleAnim

    const syncSize = () => {
      const e = engRef.current
      const st = e.state
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rect.width))
      const h = Math.max(280, Math.floor(rect.height))
      cvs.width = Math.floor(w * dpr)
      cvs.height = Math.floor(h * dpr)
      e.stageW = w
      e.stageH = h
      e.layout = computePetalLayout(w, h, st ? st.tiles : [])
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

  // Keyboard navigation (Arrow keys + Tab cycling free tiles + Enter/Space pick + Z/R/M/Escape)
  // with strict activeElement focus isolation
  useEffect(() => {
    const cycleKeyboardTile = (dir: 'next' | 'prev' | 'up' | 'down'): boolean => {
      const e = engRef.current
      const st = e.state
      if (!st) return false
      const free = getFreeTiles(st.tiles)
      if (free.length === 0) {
        e.kbTileId = -1
        return false
      }
      free.sort((a, b) => {
        const ra = getTileRect(e.layout, a)
        const rb = getTileRect(e.layout, b)
        return Math.round(ra.y / 14) - Math.round(rb.y / 14) || ra.x - rb.x
      })
      e.kbActive = true
      const curIdx = free.findIndex((t) => t.id === e.kbTileId)
      if (curIdx < 0) {
        e.kbTileId = dir === 'prev' ? free[free.length - 1].id : free[0].id
        scheduleAnimRef.current()
        return true
      }
      if (dir === 'next') {
        e.kbTileId = free[(curIdx + 1) % free.length].id
      } else if (dir === 'prev') {
        e.kbTileId = free[(curIdx - 1 + free.length) % free.length].id
      } else {
        const curRect = getTileRect(e.layout, free[curIdx])
        const wantUp = dir === 'up'
        let bestId = -1
        let bestDist = Infinity
        for (let i = 0; i < free.length; i++) {
          if (i === curIdx) continue
          const r = getTileRect(e.layout, free[i])
          const dy = r.y - curRect.y
          if (wantUp ? dy < -8 : dy > 8) {
            const d = Math.hypot((r.x - curRect.x) * 1.4, dy)
            if (d < bestDist) {
              bestDist = d
              bestId = free[i].id
            }
          }
        }
        e.kbTileId =
          bestId >= 0 ? bestId : free[(curIdx + (wantUp ? free.length - 1 : 1)) % free.length].id
      }
      scheduleAnimRef.current()
      return true
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      // Escape closes ANY modal cleanly—even when read-only share fallback textarea is focused!
      if (ev.key === 'Escape') {
        if (showScorecard || showDockFull || showInfo) {
          ev.preventDefault()
          setShowScorecard(false)
          setShowDockFull(false)
          setShowInfo(false)
          return
        }
        const e = engRef.current
        if (e.kbActive) {
          ev.preventDefault()
          e.kbActive = false
          e.kbTileId = -1
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showDockFull || showInfo) return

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

      if ((ev.key === 'z' || ev.key === 'Z') && !ev.ctrlKey && !ev.metaKey) {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleUndo()
        }
        return
      }

      if ((ev.key === 'r' || ev.key === 'R') && !ev.ctrlKey && !ev.metaKey) {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleRestart()
        }
        return
      }

      // Tab cycling unblocked tiles when canvas is focused (releases cleanly at boundaries -> no focus trap)
      if (ev.key === 'Tab' && document.activeElement === canvasRef.current) {
        const free = getFreeTiles(st.tiles)
        if (free.length > 0) {
          free.sort((a, b) => {
            const ra = getTileRect(e.layout, a)
            const rb = getTileRect(e.layout, b)
            return Math.round(ra.y / 14) - Math.round(rb.y / 14) || ra.x - rb.x
          })
          const curIdx = free.findIndex((t) => t.id === e.kbTileId)
          if (!ev.shiftKey) {
            if (curIdx < free.length - 1) {
              ev.preventDefault()
              e.kbActive = true
              e.kbTileId = free[curIdx + 1].id
              scheduleAnimRef.current()
              return
            }
          } else {
            if (curIdx > 0) {
              ev.preventDefault()
              e.kbActive = true
              e.kbTileId = free[curIdx - 1].id
              scheduleAnimRef.current()
              return
            }
          }
          e.kbActive = false
          scheduleAnimRef.current()
        }
        return
      }

      if (
        ev.key === 'ArrowRight' ||
        ev.key === 'ArrowLeft' ||
        ev.key === 'ArrowUp' ||
        ev.key === 'ArrowDown'
      ) {
        ev.preventDefault()
        canvasRef.current?.focus({ preventScroll: true })
        const dir =
          ev.key === 'ArrowRight'
            ? 'next'
            : ev.key === 'ArrowLeft'
              ? 'prev'
              : ev.key === 'ArrowUp'
                ? 'up'
                : 'down'
        cycleKeyboardTile(dir)
        return
      }

      if (ev.key === 'Enter' || ev.key === ' ') {
        // Strict activeElement isolation: never hijack Enter/Space on focused buttons/links/inputs
        if (isFocusedInteractiveControl(canvasRef.current)) return
        if (e.kbActive && e.kbTileId >= 0) {
          ev.preventDefault()
          handleTilePick(e.kbTileId)
        } else if (document.activeElement === canvasRef.current) {
          ev.preventDefault()
          cycleKeyboardTile('next')
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleRestart, handleTilePick, handleUndo, showDockFull, showInfo, showScorecard, toggleMute])

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const cvs = canvasRef.current
    const e = engRef.current
    if (!cvs || !e.state) return
    const rect = cvs.getBoundingClientRect()
    const id = hitTestPetalTile(e.layout, e.state, ev.clientX - rect.left, ev.clientY - rect.top)
    if (id !== e.hoverTileId) {
      e.hoverTileId = id
      cvs.style.cursor = id >= 0 && isTileFree(e.state.tiles[id], e.state.tiles) ? 'pointer' : 'default'
      scheduleAnimRef.current()
    }
  }

  const handleStagePointerLeave = () => {
    const e = engRef.current
    if (e.hoverTileId !== -1) {
      e.hoverTileId = -1
      scheduleAnimRef.current()
    }
  }

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (showScorecard || showDockFull || showInfo) return
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return
    const cvs = canvasRef.current
    const e = engRef.current
    if (!cvs || !e.state) return
    const rect = cvs.getBoundingClientRect()
    const id = hitTestPetalTile(e.layout, e.state, ev.clientX - rect.left, ev.clientY - rect.top)
    if (id >= 0) {
      ev.preventDefault()
      e.kbActive = false
      handleTilePick(id)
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
      sendHit('petal-stack', 'share_copy')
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
        data-testid="petal-stack-root"
        data-petal-stack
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
      data-testid="petal-stack-root"
      data-petal-stack
      data-mode={hud.mode}
      data-solved={hud.solved ? 'true' : 'false'}
      data-failed={hud.failed ? 'true' : 'false'}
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
            data-testid="petal-stack-mode-daily"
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
            data-testid="petal-stack-mode-campaign"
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
              data-testid="petal-stack-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next level"
              data-testid="petal-stack-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="petal-stack-tag"
          >
            #{hud.dayNumber}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowScorecard(false)
              setShowDockFull(false)
              setShowInfo((v) => !v)
            }}
            aria-label="How to play Petal Stack"
            aria-expanded={showInfo}
            data-testid="petal-stack-info"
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
            data-testid="petal-stack-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--ps-bd)] bg-[var(--ps-card)] px-2 text-[var(--ps-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="petal-stack-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.archName}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.archName}`}
        </span>

        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums sm:gap-2.5 sm:text-xs">
          <span className="flex items-baseline gap-0.5 font-extrabold">
            <span className="text-[9px] uppercase tracking-wider text-[var(--ps-soft)]">LEFT</span>
            <span data-testid="petal-stack-left">{hud.remaining}</span>
          </span>
          <span className="flex items-baseline gap-0.5 font-extrabold">
            <span className="text-[9px] uppercase tracking-wider text-[var(--ps-soft)]">PTS</span>
            <span data-testid="petal-stack-score">{hud.score}</span>
          </span>
          <span
            className={`font-extrabold ${hud.streak >= 2 ? 'text-[var(--ps-gold)]' : 'text-[var(--ps-soft)]'}`}
            data-testid="petal-stack-streak"
          >
            ×{Math.max(1, hud.streak)}
          </span>
          <span className="font-bold text-[var(--ps-soft)]" data-testid="petal-stack-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Mahjong Studio Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--ps-bg)] text-[var(--ps-ink)] sm:h-[472px]"
        data-testid="petal-stack-workspace"
      >
        {/* Layered Tile Pyramid + Holding Shelf + 7-Slot Wooden Dock Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Petal Stack botanical triple-tile match board. Tap bright unblocked tiles to move them into the 7-slot wooden dock and match three identical emblems, or use Arrow keys or Tab with Space or Enter, Z to undo, and R to restart."
            onPointerMove={handleStagePointerMove}
            onPointerLeave={handleStagePointerLeave}
            onPointerDown={handleStagePointerDown}
            data-testid="petal-stack-canvas"
            className="block h-full w-full cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ps-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open so it never overlaps Scorecard) */}
          {toast && !showScorecard && !showDockFull && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="petal-stack-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--ps-gold)] bg-[var(--ps-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--ps-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Action Dock (fixed 58px mobile / 62px desktop, all >= 44px touch targets) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-4 gap-1 border-t border-[var(--ps-bd)] bg-[var(--ps-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Board tools"
          data-testid="petal-stack-dock"
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.solved}
            title="Undo last pick (Z)"
            data-testid="petal-stack-undo"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--ps-ink)] transition-colors hover:bg-[var(--ps-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)] sm:gap-1 sm:text-xs"
          >
            <span>↩ Undo</span>
          </button>

          <button
            type="button"
            onClick={handleShuffle}
            disabled={hud.shuffleUsed || hud.solved || hud.failed || hud.remaining < 2}
            title="Shuffle remaining board emblems (1x per stack)"
            data-testid="petal-stack-shuffle"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--ps-ink)] transition-colors hover:bg-[var(--ps-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)] sm:gap-1 sm:text-xs"
          >
            <span>⇄ Shuf</span>
            <span className="rounded-full bg-[var(--ps-bg2)] px-1 py-0.5 text-[9.5px] font-bold text-[var(--ps-soft)]">
              {hud.shuffleUsed ? '0' : '1'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.rescueUsed || hud.solved || hud.dockCount === 0}
            title="Move up to 3 dock tiles to Rescue Holding Shelf (1x per stack)"
            data-testid="petal-stack-rescue"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--ps-gold-bd)] bg-[var(--ps-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--ps-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)] sm:gap-1 sm:text-xs"
          >
            <span>✦ Rescue</span>
            <span className="rounded-full bg-[var(--ps-card)]/70 px-1 py-0.5 text-[9.5px] font-bold text-[var(--ps-gold-lo)]">
              {hud.rescueUsed ? '0' : '1'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            title="Restart stack (R)"
            data-testid="petal-stack-restart"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--ps-ink)] transition-colors hover:bg-[var(--ps-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)] sm:gap-1 sm:text-xs"
          >
            <span>↻ Reset</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="petal-stack-win-title"
            data-testid="petal-stack-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ps-card)] p-3 text-[var(--ps-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ps-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `CAMPAIGN LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.archName}`}
                </p>
                <h2 id="petal-stack-win-title" className="font-display text-base leading-tight font-extrabold">
                  {hud.mode === 'daily' ? `Daily #${hud.dayNumber} Cleared!` : `Level ${hud.level} Cleared!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close summary"
                data-testid="petal-stack-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--ps-frame2)] bg-[var(--ps-bg)] text-base font-bold text-[var(--ps-ink)] hover:bg-[var(--ps-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--ps-gold-bd)] bg-[var(--ps-gold-bg)] px-3 py-1.5 font-mono text-sm font-extrabold text-[var(--ps-gold-lo)]">
              <span aria-label={`${hud.stars} of 3 stars`}>{starString(hud.stars)}</span>
              <span className="text-[11px]">
                {hud.rescueUsed ? 'Rescued & Harmonized' : 'Pure Botanical Clear'}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ps-soft)]">Score</p>
                <p className="text-base font-black tabular-nums" data-testid="petal-stack-final-score">
                  {hud.score}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ps-soft)]">Time</p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
              <div className="rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ps-soft)]">Max Streak</p>
                <p className="text-base font-black tabular-nums">×{Math.max(1, hud.maxStreak)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="petal-stack-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--ps-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--ps-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="petal-stack-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Petal Stack result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--ps-gold)] bg-[var(--ps-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--ps-ink)] select-text"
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
                  data-testid="petal-stack-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--ps-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY LEVELS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `LEVEL ${hud.level + 1} →`
                      : 'DAILY STACK →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="petal-stack-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ps-frame2)] bg-[var(--ps-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--ps-ink)] hover:bg-[var(--ps-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Dock Full / Rescue Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showDockFull && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="petal-stack-dockfull-title"
            data-testid="petal-stack-dockfull-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ps-card)] p-3.5 text-[var(--ps-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 id="petal-stack-dockfull-title" className="font-display text-lg font-extrabold">
                  {hud.rescueUsed ? 'Wooden Dock Full (7/7)' : 'Dock Full — Rescue Ready!'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowDockFull(false)}
                  aria-label="Close dock full dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--ps-frame2)] bg-[var(--ps-bg)] text-base font-bold text-[var(--ps-ink)] hover:bg-[var(--ps-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ps-soft)]">
                {hud.rescueUsed
                  ? 'All 7 mahogany dock slots are occupied without a triple, and Tray Rescue was already used on this stack. Step back with Undo or restart the formation.'
                  : 'All 7 mahogany dock slots are occupied without a triple. Use your 1× Tray Rescue to eject 3 dock tiles onto the Holding Shelf and keep matching!'}
              </p>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.rescueUsed && (
                <button
                  type="button"
                  onClick={handleRescue}
                  data-testid="petal-stack-modal-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--ps-gold-bd)] bg-[var(--ps-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--ps-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
                >
                  ✦ TRAY RESCUE (MOVE 3 TILES TO SHELF)
                </button>
              )}
              {hud.undoCount > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  data-testid="petal-stack-modal-undo"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--ps-bd)] bg-[var(--ps-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--ps-ink)] hover:bg-[var(--ps-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
                >
                  ↩ UNDO LAST PICK
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                data-testid="petal-stack-modal-restart"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--ps-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-ink)]"
              >
                ↻ TRY STACK AGAIN
              </button>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Info Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="petal-stack-info-title"
            data-testid="petal-stack-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ps-card)] p-3 text-[var(--ps-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="petal-stack-info-title" className="font-mono text-sm font-extrabold tracking-wide">
                HOW TO PLAY · PETAL STACK
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close guide"
                data-testid="petal-stack-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--ps-frame2)] bg-[var(--ps-bg)] text-base font-bold text-[var(--ps-ink)] hover:bg-[var(--ps-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--ps-soft)]">
              <p className="rounded-lg border border-[var(--ps-bd)] bg-[var(--ps-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--ps-ink)]">PEEL &amp; TRIPLE-MATCH</strong> — Tap bright
                unblocked ivory tiles (uncovered by any upper layer) to glide them into the 7-slot mahogany dock.
                Matching emblems auto-group side by side; 3 identical tiles burst for{' '}
                <strong className="font-mono text-[var(--ps-ink)]">+30 × Streak</strong> (up to ×5).
              </p>
              <p className="rounded-lg border border-[var(--ps-bd)] bg-[var(--ps-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--ps-ink)]">RESCUE, SHUFFLE &amp; UNDO</strong> — Never fill all
                7 dock slots without a triple. Each stack provides{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Undo (Z)</strong>, 1×{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Shuffle</strong>, and 1×{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Tray Rescue</strong> (ejects up to 3 dock tiles
                onto the always-selectable Holding Shelf, safely preserved across Undo).
              </p>
              <p className="rounded-lg border border-[var(--ps-bd)] bg-[var(--ps-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--ps-ink)]">KEYBOARD &amp; 12 EMBLEMS</strong> — Cycle
                unblocked tiles with <strong className="font-mono text-[var(--ps-ink)]">Arrow keys</strong> or{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Tab</strong>, pick with{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Space/Enter</strong>, press{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Z</strong> to undo,{' '}
                <strong className="font-mono text-[var(--ps-ink)]">R</strong> to reset,{' '}
                <strong className="font-mono text-[var(--ps-ink)]">M</strong> to mute, and{' '}
                <strong className="font-mono text-[var(--ps-ink)]">Esc</strong> to close dialogs.
              </p>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 font-mono text-[10px] font-bold text-[var(--ps-ink)]">
              {SYMBOLS.map((s) => (
                <div
                  key={s.id}
                  className="truncate rounded-md border border-[var(--ps-bd)] bg-[var(--ps-bg)] px-1.5 py-1"
                >
                  {s.emoji} {s.name}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--ps-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ps-ink)]"
            >
              START MATCHING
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
