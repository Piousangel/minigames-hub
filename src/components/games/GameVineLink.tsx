'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  VINE_PALETTES,
  buildShareText,
  computeStarsAndScore,
  createPuzzleState,
  createRunTimer,
  formatTime,
  generateCampaignPuzzle,
  generateDailyPuzzle,
  getUtcDayKey,
  stateApplyHint,
  stateBeginStroke,
  stateCommitStroke,
  stateMoveTowardCell,
  stateRestart,
  stateStepStroke,
  stateUndo,
  updateRunTimer,
  type BeginStrokeResult,
  type RatingInfo,
  type RunTimer,
  type VineGridSize,
  type VineLinkMode,
  type VineLinkState,
} from '@/lib/games/vineLink'
import {
  computeVineLayout,
  drawVineLinkStage,
  hitTestVineCell,
  spawnPairBloomPulse,
  spawnVineParticles,
  type VineAnimStore,
  type VineLayout,
} from '@/lib/games/vineLinkCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface BotanicalVineAudio {
  step: (len: number) => void
  link: (idx: number) => void
  cut: () => void
  locked: () => void
  undo: () => void
  hint: () => void
  bloom: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalVineAudio(): BotanicalVineAudio {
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
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.85)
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
    step(len: number) {
      const scale = [330, 370, 415.3, 440, 493.88, 554.37, 622.25, 659.25]
      tone('sine', scale[Math.max(0, len) % scale.length], undefined, 0.08, 0.055)
    },
    link(idx: number) {
      const base = 440 + (Math.max(0, idx) % 6) * 55
      tone('sine', base, undefined, 0.19, 0.085)
      tone('triangle', base * 1.5, undefined, 0.17, 0.055, 0.045)
    },
    cut() {
      tone('triangle', 260, 190, 0.07, 0.06)
    },
    locked() {
      tone('triangle', 220, 200, 0.08, 0.065)
    },
    undo() {
      tone('triangle', 340, 430, 0.07, 0.065)
    },
    hint() {
      const notes = [440, 554.37, 659.25, 880]
      for (let i = 0; i < notes.length; i++) {
        tone('sine', notes[i], undefined, 0.24, 0.085, i * 0.05)
      }
    },
    bloom() {
      const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66]
      for (let i = 0; i < notes.length; i++) {
        tone('sine', notes[i], undefined, 0.34, 0.1, i * 0.065)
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

interface BoardEntry {
  readonly state: VineLinkState
  readonly timer: RunTimer
  started: boolean
}

type ActiveStroke = Extract<BeginStrokeResult, { active: true }>

interface HudSnapshot {
  readonly mode: VineLinkMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly size: VineGridSize
  readonly gardenName: string
  readonly parSec: number
  readonly connectedCount: number
  readonly pairCount: number
  readonly coveragePct: number
  readonly moves: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly hintUsed: boolean
  readonly won: boolean
  readonly rating: RatingInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: VineLinkState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
): HudSnapshot {
  const rating = computeStarsAndScore(st, elapsedSec)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    size: st.size,
    gardenName: st.puzzle.name,
    parSec: st.puzzle.parSec,
    connectedCount: st.connectedCount,
    pairCount: st.pairCount,
    coveragePct: st.coveragePct,
    moves: st.moves,
    elapsedSec,
    undoCount: st.undoStack.length,
    hintUsed: st.hintUsed,
    won: st.won,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
  }
}

export function GameVineLink() {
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
  const audioRef = useRef<BotanicalVineAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: VineLinkMode
    campaignLevel: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: VineLayout
    stroke: ActiveStroke | null
    kbActive: boolean
    kbR: number
    kbC: number
    kbStroke: ActiveStroke | null
    anims: VineAnimStore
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
    stageW: 310,
    stageH: 352,
    layout: computeVineLayout(310, 352, 7),
    stroke: null,
    kbActive: false,
    kbR: 0,
    kbC: 0,
    kbStroke: null,
    anims: { pulses: [], particles: [], bloomStartMs: 0 },
    analyticsStarted: false,
    reduced: false,
    modalOpen: false,
    rafId: 0,
  })

  engRef.current.reduced = reduced
  engRef.current.modalOpen = showScorecard || showInfo

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1800)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.pulses = []
    e.anims.particles = []
    e.anims.bloomStartMs = 0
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
    if (entry.state.won) return false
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
      sendHit('vine-link', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: VineLinkMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.stroke = null
      e.kbStroke = null
      e.mode = nextMode
      if (typeof nextLevel === 'number') {
        e.campaignLevel = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(nextLevel)))
      }

      let entry: BoardEntry
      if (nextMode === 'daily') {
        if (!e.dailyEntry) {
          e.dailyEntry = {
            state: createPuzzleState(generateDailyPuzzle(e.dayKey)),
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
            state: createPuzzleState(generateCampaignPuzzle(e.campaignLevel)),
            timer: createRunTimer(Date.now()),
            started: false,
          }
          e.campaignCache.set(e.campaignLevel, entry)
        }
      }

      e.activeEntry = entry
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
      e.kbActive = false
      e.kbR = 0
      e.kbC = 0
      clearAnims()
      e.layout = computeVineLayout(e.stageW, e.stageH, entry.state.size)

      e.modalOpen = entry.state.won
      setShowScorecard(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      syncHud()
      scheduleAnimRef.current()

      if (entry.state.won) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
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
    e.anims.bloomStartMs = nowPerf
    audioRef.current?.bloom()
    sendHit('vine-link', 'finish')
    const L = e.layout
    spawnVineParticles(
      e.anims,
      L.gridX + L.gridPx * 0.5,
      L.gridY + L.gridPx * 0.5,
      28,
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
        setShowScorecard(true)
        setLiveStatus(`Garden in full bloom! 100% coverage complete.`)
      }
    }, e.reduced ? 30 : 380)
  }, [syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won) return
    if (e.kbStroke) {
      stateCommitStroke(entry.state, e.kbStroke)
      e.kbStroke = null
    }
    const res = stateUndo(entry.state)
    if (!res) return
    audioRef.current?.undo()
    showToast(
      res.hintUsed ? 'Undone — Gold-clasp Hint vine preserved!' : 'Last move undone',
    )
    setLiveStatus(
      res.hintUsed
        ? 'Last move undone. Gold-clasp hint vine preserved.'
        : 'Last move undone.',
    )
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.hintUsed) return
    ensureEntryStarted()
    if (e.kbStroke) {
      stateCommitStroke(entry.state, e.kbStroke)
      e.kbStroke = null
    }
    const res = stateApplyHint(entry.state)
    if (!res) return

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    audioRef.current?.hint()
    spawnPairBloomPulse(e.anims, e.layout, entry.state, res.pairIdx, nowPerf, e.reduced)

    const pal = VINE_PALETTES[entry.state.puzzle.pairs[res.pairIdx].colorIdx] ?? VINE_PALETTES[0]
    showToast(`Revealed & locked ${pal.name} vine!`)
    setLiveStatus(`Revealed and locked ${pal.name} vine.`)
    syncHud()
    scheduleAnimRef.current()
    if (res.won) triggerWinFlow()
  }, [ensureEntryStarted, showToast, syncHud, triggerWinFlow])

  const handleRestart = useCallback(() => {
    window.clearTimeout(modalTimerRef.current)
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    stateRestart(entry.state)
    entry.timer.elapsedMs = 0
    entry.timer.lastMs = Date.now()
    entry.timer.running = false
    entry.started = false
    e.elapsedSec = 0
    e.stroke = null
    e.kbStroke = null
    e.kbActive = false
    e.kbR = 0
    e.kbC = 0
    e.modalOpen = false
    clearAnims()
    setShowScorecard(false)
    setShowInfo(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Garden restarted')
    setLiveStatus('Garden restarted.')
    syncHud()
    scheduleAnimRef.current()
  }, [clearAnims, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.undo()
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
      e.modalOpen = next
      if (e.activeEntry) {
        const shouldRun = !next && e.activeEntry.started && !e.activeEntry.state.won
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
    e.dailyEntry = {
      state: createPuzzleState(generateDailyPuzzle(dayKey)),
      timer: createRunTimer(Date.now()),
      started: false,
    }
    e.activeEntry = e.dailyEntry
    e.elapsedSec = 0
    audioRef.current = createBotanicalVineAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computeVineLayout(e.stageW, e.stageH, e.dailyEntry.state.size)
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
      const active = isTimerActive()
      const nextSec = updateRunTimer(entry.timer, Date.now(), active)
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
  }, [isTimerActive, ready, showInfo, showScorecard, syncHud])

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

  // High-DPI canvas resize + Wave 14 render loop (schedule rAF BEFORE renderFrame(now))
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
      const activePairIdx = e.stroke ? e.stroke.pairIdx : e.kbStroke ? e.kbStroke.pairIdx : -1
      const { needsMore } = drawVineLinkStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        state: entry.state,
        activePairIdx,
        kbActive: e.kbActive,
        kbR: e.kbR,
        kbC: e.kbC,
        kbDrawing: e.kbStroke !== null,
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
      e.layout = computeVineLayout(w, h, e.activeEntry?.state.size ?? 7)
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

  // Keyboard navigation (Arrows/WASD move/draw/backtrack, Space/Enter grab/commit, U/Z undo, H hint, R reset, M mute, Escape close)
  useEffect(() => {
    const stepCursor = (dr: number, dc: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won) return
      const st = entry.state
      const n = st.size
      canvasRef.current?.focus({ preventScroll: true })
      if (!e.kbActive) {
        e.kbActive = true
        scheduleAnimRef.current()
        return
      }
      const nr = Math.max(0, Math.min(n - 1, e.kbR + dr))
      const nc = Math.max(0, Math.min(n - 1, e.kbC + dc))
      if (nr === e.kbR && nc === e.kbC) return

      if (e.kbStroke) {
        const targetCell = nr * n + nc
        const r = stateStepStroke(st, e.kbStroke.pairIdx, targetCell)
        if (r.moved) {
          e.kbR = nr
          e.kbC = nc
          if (r.cutPair !== undefined && r.cutPair >= 0) {
            audioRef.current?.cut()
          } else if (r.justConnected) {
            const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
            audioRef.current?.link(e.kbStroke.pairIdx)
            spawnPairBloomPulse(e.anims, e.layout, st, e.kbStroke.pairIdx, nowPerf, e.reduced)
            const done = stateCommitStroke(st, e.kbStroke)
            e.kbStroke = null
            syncHud()
            scheduleAnimRef.current()
            if (done.won) {
              triggerWinFlow()
            } else if (st.connectedCount === st.pairCount && st.coveragePct < 100 && done.changed) {
              showToast(`All vines linked! Fill 100% of tiles (${st.coveragePct}%)`)
            }
            return
          } else {
            audioRef.current?.step(st.paths[e.kbStroke.pairIdx].length)
          }
          syncHud()
          scheduleAnimRef.current()
        } else if (r.reason === 'locked_vine') {
          audioRef.current?.locked()
          showToast('Cannot cross gold-clasp Hint vine')
        }
        return
      }

      e.kbR = nr
      e.kbC = nc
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
        if (showScorecard) {
          ev.preventDefault()
          engRef.current.modalOpen = false
          setShowScorecard(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        const e = engRef.current
        if (e.kbStroke && e.activeEntry) {
          ev.preventDefault()
          stateCommitStroke(e.activeEntry.state, e.kbStroke)
          e.kbStroke = null
          syncHud()
          scheduleAnimRef.current()
          return
        }
        if (e.kbActive) {
          ev.preventDefault()
          e.kbActive = false
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showInfo) return

      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const st = entry.state

      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const key = ev.key

      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          stepCursor(-1, 0)
        }
        return
      }
      if (key === 'ArrowDown' || key === 's' || key === 'S') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          stepCursor(1, 0)
        }
        return
      }
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          stepCursor(0, -1)
        }
        return
      }
      if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        if (!isFocusedInteractiveControl(canvasRef.current) || key.startsWith('Arrow')) {
          ev.preventDefault()
          stepCursor(0, 1)
        }
        return
      }

      if (key === ' ' || key === 'Enter') {
        if (isFocusedInteractiveControl(canvasRef.current)) return
        if (st.won) return
        ev.preventDefault()
        e.kbActive = true
        const cell = e.kbR * st.size + e.kbC
        if (e.kbStroke) {
          const done = stateCommitStroke(st, e.kbStroke)
          e.kbStroke = null
          syncHud()
          scheduleAnimRef.current()
          if (done.won) triggerWinFlow()
          return
        }
        ensureEntryStarted()
        const stRes = stateBeginStroke(st, cell)
        if (!stRes) return
        if ('blocked' in stRes) {
          audioRef.current?.locked()
          showToast('Gold-clasp Hint vine is locked')
          return
        }
        e.kbStroke = stRes
        audioRef.current?.step(1)
        syncHud()
        scheduleAnimRef.current()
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
    ensureEntryStarted,
    handleHint,
    handleRestart,
    handleUndo,
    setInfoModalOpen,
    showInfo,
    showScorecard,
    showToast,
    syncHud,
    toggleMute,
    triggerWinFlow,
  ])

  const finishPointerStroke = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!e.stroke || !entry) return
    const st = entry.state
    const res = stateCommitStroke(st, e.stroke)
    e.stroke = null
    syncHud()
    scheduleAnimRef.current()
    if (res.won) {
      triggerWinFlow()
    } else if (st.connectedCount === st.pairCount && st.coveragePct < 100 && res.changed) {
      showToast(`All vines linked! Fill 100% of tiles (${st.coveragePct}%)`)
    }
  }, [showToast, syncHud, triggerWinFlow])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (e.modalOpen || !entry || entry.state.won) return
    if (ev.pointerType === 'mouse' && ev.button !== 0) return

    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const cell = hitTestVineCell(e.layout, ev.clientX - rect.left, ev.clientY - rect.top)
    if (cell === -1) return

    ev.preventDefault()
    e.kbActive = false
    if (e.kbStroke) {
      stateCommitStroke(entry.state, e.kbStroke)
      e.kbStroke = null
    }

    ensureEntryStarted()
    const stRes = stateBeginStroke(entry.state, cell)
    if (!stRes) return
    if ('blocked' in stRes) {
      audioRef.current?.locked()
      showToast('Gold-clasp Hint vine is locked')
      return
    }

    e.stroke = stRes
    try {
      cvs.setPointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic pointer capture failure
    }
    audioRef.current?.step(1)
    syncHud()
    scheduleAnimRef.current()
  }

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    const cvs = canvasRef.current
    if (!e.stroke || !entry || entry.state.won || !cvs) return

    const rect = cvs.getBoundingClientRect()
    const cell = hitTestVineCell(e.layout, ev.clientX - rect.left, ev.clientY - rect.top)
    if (cell === -1) return

    const st = entry.state
    const steps = stateMoveTowardCell(st, e.stroke.pairIdx, cell)
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    for (let i = 0; i < steps.length; i++) {
      const r = steps[i]
      if (r.moved) {
        if (r.cutPair !== undefined && r.cutPair >= 0) {
          audioRef.current?.cut()
        } else if (r.justConnected) {
          audioRef.current?.link(e.stroke.pairIdx)
          spawnPairBloomPulse(e.anims, e.layout, st, e.stroke.pairIdx, nowPerf, e.reduced)
        } else {
          audioRef.current?.step(st.paths[e.stroke.pairIdx].length)
        }
      } else if (r.reason === 'locked_vine') {
        audioRef.current?.locked()
        showToast('Cannot cross gold-clasp Hint vine')
      }
    }
    if (steps.length > 0) {
      syncHud()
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
      sendHit('vine-link', 'share_copy')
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
        data-testid="vine-link-root"
        data-vine-link
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const allLinkedNotFull = hud.connectedCount === hud.pairCount && hud.coveragePct < 100

  return (
    <div
      className="mx-auto w-full max-w-[520px] select-none"
      data-testid="vine-link-root"
      data-vine-link
      data-mode={hud.mode}
      data-size={hud.size}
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
            data-testid="vine-link-mode-daily"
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
            data-testid="vine-link-mode-campaign"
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
              data-testid="vine-link-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next garden"
              data-testid="vine-link-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="vine-link-tag"
          >
            #{hud.dayNumber} · 7×7
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Vine Link"
            aria-expanded={showInfo}
            data-testid="vine-link-info"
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
            data-testid="vine-link-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--vl-bd)] bg-[var(--vl-card)] px-2 text-[var(--vl-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="vine-link-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.gardenName}`
            : `GARDEN ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.size}×${hud.size}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1 font-extrabold ${
              hud.connectedCount === hud.pairCount
                ? 'bg-[var(--vl-done-bg)] text-[var(--vl-done-ink)]'
                : 'text-[var(--vl-ink)]'
            }`}
            data-testid="vine-link-vines"
          >
            {hud.connectedCount}/{hud.pairCount}
          </span>
          <span
            className={`rounded px-1 font-extrabold ${
              hud.coveragePct === 100
                ? 'bg-[var(--vl-done-bg)] text-[var(--vl-done-ink)]'
                : allLinkedNotFull
                  ? 'bg-[var(--vl-warn-bg)] text-[var(--vl-warn-ink)]'
                  : 'text-[var(--vl-ink)]'
            }`}
            data-testid="vine-link-cover"
          >
            {hud.coveragePct}%
          </span>
          <span className="font-bold text-[var(--vl-soft)]" data-testid="vine-link-moves">
            {hud.moves}m
          </span>
          <span className="font-bold text-[var(--vl-soft)]" data-testid="vine-link-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Vine Studio Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--vl-bg)] text-[var(--vl-ink)] sm:h-[472px]"
        data-testid="vine-link-workspace"
      >
        {/* High-DPI Botanical Parchment Grid Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Vine Link botanical full-cover connect puzzle grid. Drag from any botanical emblem to its matching twin to cover 100 percent of tiles, or use Arrow keys or WASD with Space or Enter to grab and draw vines, U or Z to undo, H to reveal a vine, and R to restart."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={finishPointerStroke}
            onPointerCancel={finishPointerStroke}
            data-testid="vine-link-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vl-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="vine-link-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--vl-gold-bd)] bg-[var(--vl-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--vl-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Action Dock (fixed 58px mobile / 62px desktop, all 3 buttons >= 44px touch targets) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[1fr_1.45fr_1fr] gap-1.5 border-t border-[var(--vl-bd)] bg-[var(--vl-bg2)] px-2 py-1.5 sm:h-[62px] sm:gap-2 sm:py-2"
          aria-label="Puzzle actions"
          data-testid="vine-link-dock"
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won}
            title="Undo last move (U / Z)"
            data-testid="vine-link-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[var(--vl-bd)] bg-[var(--vl-card)] px-2 font-mono text-[11px] font-extrabold text-[var(--vl-ink)] transition-colors hover:bg-[var(--vl-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)] sm:text-xs"
          >
            <span>↩</span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won || hud.hintUsed}
            title="Reveal & lock 1 guaranteed vine (H, 1× per board)"
            data-testid="vine-link-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--vl-gold-bd)] bg-[var(--vl-gold-bg)] px-2 font-mono text-[11px] font-extrabold text-[var(--vl-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)] sm:text-xs"
          >
            <span>✿</span>
            <span>Reveal Vine</span>
            <span
              className="rounded-full bg-[var(--vl-card)]/80 px-1.5 py-0.5 text-[10px] font-bold"
              data-testid="vine-link-hint-badge"
            >
              {hud.hintUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart garden"
            title="Restart garden (R)"
            data-testid="vine-link-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[var(--vl-bd)] bg-[var(--vl-card)] px-2 font-mono text-[11px] font-extrabold text-[var(--vl-ink)] transition-colors hover:bg-[var(--vl-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)] sm:text-xs"
          >
            <span>↻</span>
            <span>Reset</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed workspace -> 0.000000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vine-link-win-title"
            data-testid="vine-link-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--vl-card)] p-3 text-[var(--vl-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--vl-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `GARDEN ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.size}×${hud.size}`}
                </p>
                <h2 id="vine-link-win-title" className="font-display text-base leading-tight font-extrabold">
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
                data-testid="vine-link-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--vl-frame2)] bg-[var(--vl-bg)] text-base font-bold text-[var(--vl-ink)] hover:bg-[var(--vl-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--vl-gold-bd)] bg-[var(--vl-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--vl-ink)]">
                {hud.gardenName}
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--vl-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'}
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--vl-soft)]">
                {hud.hintUsed
                  ? '100% full-cover bloom with Reveal Vine'
                  : 'Pure 100% full-cover bloom — zero hints!'}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--vl-bd)] bg-[var(--vl-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--vl-soft)]">Time</p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
              <div className="rounded-xl border border-[var(--vl-bd)] bg-[var(--vl-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--vl-soft)]">Moves</p>
                <p className="text-base font-black tabular-nums">{hud.moves}</p>
              </div>
              <div className="rounded-xl border border-[var(--vl-bd)] bg-[var(--vl-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--vl-soft)]">Score</p>
                <p className="text-base font-black tabular-nums" data-testid="vine-link-final-score">
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="vine-link-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--vl-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--vl-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="vine-link-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Vine Link result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--vl-gold)] bg-[var(--vl-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--vl-ink)] select-text"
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
                  data-testid="vine-link-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--vl-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY GARDENS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `GARDEN ${hud.level + 1} →`
                      : 'DAILY GARDEN →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="vine-link-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--vl-frame2)] bg-[var(--vl-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--vl-ink)] hover:bg-[var(--vl-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Info Dialog (pauses run timer cleanly & syncs HUD immediately) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vine-link-info-title"
            data-testid="vine-link-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--vl-card)] p-3 text-[var(--vl-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="vine-link-info-title" className="font-mono text-sm font-extrabold tracking-wide">
                HOW TO PLAY · VINE LINK
              </h2>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                aria-label="Close guide"
                data-testid="vine-link-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--vl-frame2)] bg-[var(--vl-bg)] text-base font-bold text-[var(--vl-ink)] hover:bg-[var(--vl-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--vl-soft)]">
              <p className="rounded-lg border border-[var(--vl-bd)] bg-[var(--vl-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--vl-ink)]">LINK MATCHING EMBLEMS</strong> — Drag from any
                botanical node to its matching twin to grow a glowing vine. Every color carries a distinct white
                botanical emblem for full colorblind clarity.
              </p>
              <p className="rounded-lg border border-[var(--vl-bd)] bg-[var(--vl-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--vl-ink)]">COVER 100% OF THE GARDEN</strong> — Vines cannot
                cross. To bloom the board, connect every matching pair AND fill 100% of the soil tiles with zero empty
                cells left behind.
              </p>
              <p className="rounded-lg border border-[var(--vl-bd)] bg-[var(--vl-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--vl-ink)]">BACKTRACK, TRIM &amp; TAP-CLEAR</strong> — Drag
                back along your own stem to backtrack, sweep through an unlocked vine to trim it cleanly, or tap a
                linked endpoint to clear and redraw it.
              </p>
              <p className="rounded-lg border border-[var(--vl-bd)] bg-[var(--vl-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--vl-ink)]">REVEAL VINE (1×/BOARD)</strong> — Places and locks
                one guaranteed canonical vine with a gold-leaf clasp so Undo (U/Z) and cross-drags never break it.
              </p>
              <p className="rounded-lg border border-[var(--vl-bd)] bg-[var(--vl-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--vl-ink)]">KEYBOARD</strong> — Arrows or WASD move cursor and
                guide vines, Space or Enter grabs or commits a vine, U or Z undoes, H reveals a vine, R resets, M
                mutes, Escape closes dialogs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="mt-2.5 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl bg-[var(--vl-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vl-ink)]"
            >
              GOT IT — BACK TO GARDEN
            </button>
          </div>
        )}
      </div>

      {/* Screen-reader live region */}
      <p className="sr-only" aria-live="polite" data-testid="vine-link-live">
        {liveStatus}
      </p>
    </div>
  )
}
