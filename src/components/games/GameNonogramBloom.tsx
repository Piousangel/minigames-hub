'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  buildShareText,
  computeAxisLockedSteps,
  computeStarsAndScore,
  createDragSession,
  createPuzzleState,
  createRunTimer,
  formatTime,
  generateCampaignPuzzle,
  generateDailyPuzzle,
  getUtcDayKey,
  stateApplyCell,
  stateApplyHint,
  stateCommitStroke,
  stateRestart,
  stateUndo,
  updateRunTimer,
  type CellAction,
  type DragSession,
  type NonogramBloomMode,
  type NonogramBloomState,
  type NonogramTool,
  type RatingInfo,
  type RunTimer,
} from '@/lib/games/nonogramBloom'
import {
  computeNonogramLayout,
  drawNonogramBloomStage,
  drawRevealPreviewCanvas,
  hitTestNonogramCell,
  spawnBloomParticles,
  type NonogramAnimStore,
  type NonogramLayout,
} from '@/lib/games/nonogramBloomCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface BotanicalKalimbaAudio {
  fill: (step: number) => void
  mark: () => void
  lineClear: () => void
  mistake: () => void
  undo: () => void
  hint: () => void
  bloom: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalAudio(): BotanicalKalimbaAudio {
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
    fill(step: number) {
      const scale = [392, 440, 493.88, 523.25, 587.33, 659.25]
      const f = scale[Math.max(0, step) % scale.length]
      tone('sine', f, undefined, 0.14, 0.085)
      tone('triangle', f * 2, undefined, 0.06, 0.03)
    },
    mark() {
      tone('triangle', 270, 210, 0.055, 0.06)
    },
    lineClear() {
      const notes = [523.25, 659.25, 783.99]
      for (let i = 0; i < notes.length; i++) {
        tone('sine', notes[i], undefined, 0.22, 0.08, i * 0.045)
      }
    },
    mistake() {
      tone('sawtooth', 165, 110, 0.14, 0.07)
    },
    undo() {
      tone('triangle', 330, 420, 0.07, 0.065)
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
  readonly state: NonogramBloomState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: NonogramBloomMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly size: 5 | 7 | 10
  readonly motifName: string
  readonly parSec: number
  readonly hearts: number
  readonly maxHearts: number
  readonly filledCount: number
  readonly targetFill: number
  readonly elapsedSec: number
  readonly tool: NonogramTool
  readonly undoCount: number
  readonly hintUsed: boolean
  readonly won: boolean
  readonly lost: boolean
  readonly rating: RatingInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: NonogramBloomState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  tool: NonogramTool,
): HudSnapshot {
  const rating = computeStarsAndScore(st, elapsedSec)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    size: st.size,
    motifName: st.puzzle.name,
    parSec: st.puzzle.parSec,
    hearts: st.hearts,
    maxHearts: st.maxHearts,
    filledCount: st.filledCount,
    targetFill: st.puzzle.targetFill,
    elapsedSec,
    tool,
    undoCount: st.undoStack.length,
    hintUsed: st.hintUsed,
    won: st.won,
    lost: st.lost,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
  }
}

export function GameNonogramBloom() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showFail, setShowFail] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')
  const [liveStatus, setLiveStatus] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const revealCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<BotanicalKalimbaAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: NonogramBloomMode
    campaignLevel: number
    tool: NonogramTool
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: NonogramLayout
    hoverR: number
    hoverC: number
    kbActive: boolean
    kbR: number
    kbC: number
    drag: DragSession | null
    anims: NonogramAnimStore
    analyticsStarted: boolean
    reduced: boolean
    modalOpen: boolean
    rafId: number
  }>({
    dayKey: '',
    mode: 'daily',
    campaignLevel: 1,
    tool: 'fill',
    activeEntry: null,
    dailyEntry: null,
    campaignCache: new Map(),
    elapsedSec: 0,
    stageW: 310,
    stageH: 352,
    layout: computeNonogramLayout(310, 352, null),
    hoverR: -1,
    hoverC: -1,
    kbActive: false,
    kbR: 0,
    kbC: 0,
    drag: null,
    anims: { cellPops: {}, cellShakes: {}, bloomStartMs: 0, particles: [] },
    analyticsStarted: false,
    reduced: false,
    modalOpen: false,
    rafId: 0,
  })

  engRef.current.reduced = reduced
  engRef.current.modalOpen = showScorecard || showFail || showInfo

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1750)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.cellPops = {}
    e.anims.cellShakes = {}
    e.anims.bloomStartMs = 0
    e.anims.particles = []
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
        e.tool,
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
    if (entry.state.won || entry.state.lost) return false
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
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), true)
    }
    if (!e.analyticsStarted) {
      e.analyticsStarted = true
      sendHit('nonogram-bloom', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: NonogramBloomMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.drag = null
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
      e.hoverR = -1
      e.hoverC = -1
      e.kbActive = false
      e.kbR = 0
      e.kbC = 0
      clearAnims()
      e.layout = computeNonogramLayout(e.stageW, e.stageH, entry.state.puzzle)

      setShowScorecard(false)
      setShowFail(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      syncHud()
      scheduleAnimRef.current()

      if (entry.state.won) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      } else if (entry.state.lost) {
        setShowFail(true)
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
    sendHit('nonogram-bloom', 'finish')
    const L = e.layout
    spawnBloomParticles(
      e.anims,
      L.gridX + L.gridPx * 0.5,
      L.gridY + L.gridPx * 0.5,
      24,
      nowPerf,
      e.reduced,
    )
    syncHud()
    scheduleAnimRef.current()

    window.clearTimeout(modalTimerRef.current)
    modalTimerRef.current = window.setTimeout(() => {
      const latest = engRef.current.activeEntry?.state
      if (latest?.won) {
        setToast('')
        setUtcCountdown(formatUtcCountdown())
        setCopyStatus('idle')
        setShowInfo(false)
        setShowFail(false)
        setShowScorecard(true)
        setLiveStatus(`Bloom revealed: ${latest.puzzle.name}!`)
      }
    }, e.reduced ? 30 : 380)
  }, [syncHud])

  const setTool = useCallback(
    (nextTool: NonogramTool) => {
      const e = engRef.current
      if (e.tool === nextTool) return
      e.tool = nextTool
      syncHud()
      scheduleAnimRef.current()
    },
    [syncHud],
  )

  const applyCellAction = useCallback(
    (r: number, c: number, action: CellAction, strokeBucket: DragSession['bucket'] | null) => {
      const e = engRef.current
      if (e.modalOpen) return null
      const entry = e.activeEntry
      if (!entry || entry.state.won || entry.state.lost) return null

      ensureEntryStarted()
      const res = stateApplyCell(entry.state, r, c, action, strokeBucket)
      if (!res.changed) return res

      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()

      if (res.mistake && res.idx !== undefined) {
        e.anims.cellShakes[res.idx] = nowPerf
        audioRef.current?.mistake()
        if (e.drag) e.drag.active = false
        const left = res.hearts ?? entry.state.hearts
        showToast(
          left > 0
            ? `Auto-marked × (${left} heart${left === 1 ? '' : 's'} left)`
            : 'Out of hearts — Hint Rescue ready!',
        )
        setLiveStatus(
          left > 0 ? `Wrong tile auto-marked X. ${left} hearts remaining.` : 'Out of hearts.',
        )
        if (res.lost) {
          e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
          window.clearTimeout(modalTimerRef.current)
          modalTimerRef.current = window.setTimeout(() => {
            if (engRef.current.activeEntry?.state.lost) {
              setToast('')
              setShowInfo(false)
              setShowFail(true)
            }
          }, e.reduced ? 25 : 220)
        }
        syncHud()
        scheduleAnimRef.current()
        return res
      }

      if (res.filled && res.idx !== undefined) {
        e.anims.cellPops[res.idx] = nowPerf
        audioRef.current?.fill(entry.state.filledCount)
        if (res.completedLines && res.completedLines.length > 0 && !res.won) {
          audioRef.current?.lineClear()
        }
        setLiveStatus(
          `Filled row ${r + 1}, column ${c + 1}. ${entry.state.filledCount} of ${entry.state.puzzle.targetFill} tiles.`,
        )
      } else if (res.marked || res.erasedMark) {
        audioRef.current?.mark()
        setLiveStatus(
          res.marked
            ? `Marked X at row ${r + 1}, column ${c + 1}.`
            : `Cleared X at row ${r + 1}, column ${c + 1}.`,
        )
      }

      syncHud()
      scheduleAnimRef.current()
      if (res.won) triggerWinFlow()
      return res
    },
    [ensureEntryStarted, showToast, syncHud, triggerWinFlow],
  )

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.lost) return
    const res = stateUndo(entry.state)
    if (!res) return
    audioRef.current?.undo()
    showToast(
      res.hintUsed ? 'Undone — Botanical Hint line preserved!' : 'Last stroke undone',
    )
    setLiveStatus(
      res.hintUsed ? 'Last move undone. Botanical Hint line preserved.' : 'Last stroke undone.',
    )
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.hintUsed) return
    ensureEntryStarted()
    const res = stateApplyHint(entry.state)
    if (!res) return

    setShowFail(false)
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    for (let i = 0; i < res.revealed.length; i++) {
      if (res.revealed[i].val === 1) {
        e.anims.cellPops[res.revealed[i].idx] = nowPerf
      }
    }
    audioRef.current?.hint()
    const L = e.layout
    const cx =
      res.kind === 'row'
        ? L.gridX + L.gridPx * 0.5
        : L.gridX + (res.index + 0.5) * L.cellSize
    const cy =
      res.kind === 'row'
        ? L.gridY + (res.index + 0.5) * L.cellSize
        : L.gridY + L.gridPx * 0.5
    spawnBloomParticles(e.anims, cx, cy, 14, nowPerf, e.reduced)

    const lineLabel = `${res.kind === 'row' ? 'Row' : 'Column'} ${res.index + 1}`
    showToast(
      res.rescuedHeart
        ? `+1♥ Rescue! ${lineLabel} revealed`
        : `Botanical Hint: ${lineLabel} revealed!`,
    )
    setLiveStatus(`Botanical Hint revealed ${lineLabel}.`)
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
    e.drag = null
    e.hoverR = -1
    e.hoverC = -1
    e.kbActive = false
    e.kbR = 0
    e.kbC = 0
    clearAnims()
    setShowScorecard(false)
    setShowFail(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Puzzle restarted')
    setLiveStatus('Puzzle restarted.')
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

  const toggleInfoModal = useCallback(() => {
    setShowScorecard(false)
    setShowFail(false)
    setShowInfo((prev) => {
      const next = !prev
      const e = engRef.current
      if (e.activeEntry) {
        e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), !next && e.activeEntry.started && !e.activeEntry.state.won && !e.activeEntry.state.lost)
      }
      return next
    })
  }, [])

  // Client-only UTC bootstrap (in-memory session state only)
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
    audioRef.current = createBotanicalAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computeNonogramLayout(e.stageW, e.stageH, e.dailyEntry.state.puzzle)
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

  // Pause-safe accumulating run timer + visibilitychange guard (never jumps wall-clock time!)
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
    }

    syncTimer()
    const id = window.setInterval(syncTimer, 400)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [isTimerActive, ready, showFail, showInfo, showScorecard, syncHud])

  useEffect(() => {
    if (!showScorecard) return
    setUtcCountdown(formatUtcCountdown())
    const entry = engRef.current.activeEntry
    if (entry && revealCanvasRef.current) {
      drawRevealPreviewCanvas(revealCanvasRef.current, entry.state.puzzle)
    }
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
      const { needsMore } = drawNonogramBloomStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        state: entry.state,
        tool: e.tool,
        hoverR: e.hoverR,
        hoverC: e.hoverC,
        kbActive: e.kbActive,
        kbR: e.kbR,
        kbC: e.kbC,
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
      // Wave 14 Render-Loop Safety: schedule rAF BEFORE renderFrame(now)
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
      e.layout = computeNonogramLayout(w, h, e.activeEntry?.state.puzzle ?? null)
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

  // Keyboard navigation (Arrows/WASD + Space Fill + X Mark + U/Z Undo + H Hint + R Reset + M Mute + Escape)
  // with strict activeElement focus isolation
  useEffect(() => {
    const moveCursor = (dr: number, dc: number) => {
      const e = engRef.current
      const st = e.activeEntry?.state
      if (!st) return
      const n = st.size
      canvasRef.current?.focus({ preventScroll: true })
      if (!e.kbActive) {
        e.kbActive = true
        scheduleAnimRef.current()
        return
      }
      e.kbR = (e.kbR + dr + n) % n
      e.kbC = (e.kbC + dc + n) % n
      scheduleAnimRef.current()
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      // Escape closes ANY modal cleanly — even when read-only share fallback textarea is focused
      if (ev.key === 'Escape') {
        if (showScorecard || showFail || showInfo) {
          ev.preventDefault()
          setShowScorecard(false)
          setShowFail(false)
          setShowInfo(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        const e = engRef.current
        if (e.kbActive) {
          ev.preventDefault()
          e.kbActive = false
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showFail || showInfo) return

      const e = engRef.current
      const st = e.activeEntry?.state
      if (!st) return

      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const key = ev.key

      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        ev.preventDefault()
        moveCursor(-1, 0)
        return
      }
      if (key === 'ArrowDown' || key === 's' || key === 'S') {
        ev.preventDefault()
        moveCursor(1, 0)
        return
      }
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        ev.preventDefault()
        moveCursor(0, -1)
        return
      }
      if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        ev.preventDefault()
        moveCursor(0, 1)
        return
      }

      if (key === ' ' || key === 'Enter') {
        // Strict activeElement isolation: never hijack Space/Enter on focused toolbar/page buttons
        if (isFocusedInteractiveControl(canvasRef.current)) return
        if (st.won || st.lost) return
        ev.preventDefault()
        e.kbActive = true
        const cur = st.cells[e.kbR * st.size + e.kbC]
        const action: CellAction =
          key === ' '
            ? 'fill'
            : e.tool === 'mark'
              ? cur === -1
                ? 'erase_mark'
                : 'mark'
              : 'fill'
        applyCellAction(e.kbR, e.kbC, action, null)
        return
      }

      if (key === 'x' || key === 'X') {
        if (isFocusedInteractiveControl(canvasRef.current)) return
        ev.preventDefault()
        if (e.kbActive && !st.won && !st.lost) {
          const cur = st.cells[e.kbR * st.size + e.kbC]
          applyCellAction(e.kbR, e.kbC, cur === -1 ? 'erase_mark' : 'mark', null)
        } else {
          setTool(e.tool === 'fill' ? 'mark' : 'fill')
        }
        return
      }

      if (key === 'f' || key === 'F') {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          setTool('fill')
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
    applyCellAction,
    handleHint,
    handleRestart,
    handleUndo,
    setTool,
    showFail,
    showInfo,
    showScorecard,
    toggleMute,
  ])

  const finishDrag = useCallback(() => {
    const e = engRef.current
    if (!e.drag) return
    const st = e.activeEntry?.state
    if (e.drag.bucket.length > 0 && st && !st.won) {
      stateCommitStroke(st, e.drag.bucket)
      syncHud()
    }
    e.drag = null
  }, [syncHud])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const st = e.activeEntry?.state
    if (e.modalOpen || !st || st.won || st.lost) return
    const isRight = ev.button === 2
    if (ev.pointerType === 'mouse' && ev.button !== 0 && !isRight) return

    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const hit = hitTestNonogramCell(e.layout, ev.clientX - rect.left, ev.clientY - rect.top)
    if (!hit) return

    ev.preventDefault()
    e.kbActive = false
    e.hoverR = hit.r
    e.hoverC = hit.c

    const cur = st.cells[hit.r * st.size + hit.c]
    // Single-gesture lock: paint or erase consistently for the entire drag stroke
    const action: CellAction =
      isRight || e.tool === 'mark' ? (cur === -1 ? 'erase_mark' : 'mark') : 'fill'

    e.drag = createDragSession(hit.r, hit.c, action)
    try {
      cvs.setPointerCapture(ev.pointerId)
    } catch {
      // ignore capture failure on synthetic pointers
    }
    applyCellAction(hit.r, hit.c, action, e.drag.bucket)
  }

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const cvs = canvasRef.current
    const e = engRef.current
    const st = e.activeEntry?.state
    if (!cvs || !st) return

    const rect = cvs.getBoundingClientRect()
    const hit = hitTestNonogramCell(e.layout, ev.clientX - rect.left, ev.clientY - rect.top)
    const nextR = hit ? hit.r : -1
    const nextC = hit ? hit.c : -1

    if (nextR !== e.hoverR || nextC !== e.hoverC) {
      e.hoverR = nextR
      e.hoverC = nextC
      cvs.style.cursor = hit && !st.won && !st.lost ? 'pointer' : 'default'
      scheduleAnimRef.current()
    }

    if (e.drag && e.drag.active && hit) {
      const steps = computeAxisLockedSteps(e.drag, hit.r, hit.c)
      for (let i = 0; i < steps.length; i++) {
        if (!e.drag || !e.drag.active) break
        applyCellAction(steps[i][0], steps[i][1], e.drag.action, e.drag.bucket)
      }
    }
  }

  const handleStagePointerLeave = () => {
    const e = engRef.current
    if (e.hoverR !== -1 || e.hoverC !== -1) {
      e.hoverR = -1
      e.hoverC = -1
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
      sendHit('nonogram-bloom', 'share_copy')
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
        data-testid="nonogram-bloom-root"
        data-nonogram-bloom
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
      data-testid="nonogram-bloom-root"
      data-nonogram-bloom
      data-mode={hud.mode}
      data-size={hud.size}
      data-tool={hud.tool}
      data-won={hud.won ? 'true' : 'false'}
      data-lost={hud.lost ? 'true' : 'false'}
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
            data-testid="nonogram-bloom-mode-daily"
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
            data-testid="nonogram-bloom-mode-campaign"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'campaign'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            BLOOMS
          </button>
        </div>

        {hud.mode === 'campaign' ? (
          <div className="flex shrink-0 items-center gap-1" aria-label="Campaign bloom navigation">
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level - 1)}
              disabled={hud.level <= 1}
              aria-label="Previous bloom"
              data-testid="nonogram-bloom-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next bloom"
              data-testid="nonogram-bloom-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="nonogram-bloom-tag"
          >
            #{hud.dayNumber} · 10×10
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Nonogram Bloom"
            aria-expanded={showInfo}
            data-testid="nonogram-bloom-info"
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
            data-testid="nonogram-bloom-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-card)] px-2 text-[var(--nb-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="nonogram-bloom-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.won ? hud.motifName : '10×10'}`
            : `BLOOM ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.size}×${hud.size}`}
        </span>

        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums sm:gap-2.5 sm:text-xs">
          <span
            className="font-extrabold tracking-tight text-[var(--nb-terra)]"
            aria-label={`${hud.hearts} of ${hud.maxHearts} hearts remaining`}
            data-testid="nonogram-bloom-hearts"
          >
            {'♥'.repeat(hud.hearts)}
            {hud.hearts < hud.maxHearts && (
              <span className="text-[var(--nb-bd)]">{'♡'.repeat(hud.maxHearts - hud.hearts)}</span>
            )}
          </span>
          <span className="font-extrabold" data-testid="nonogram-bloom-cells">
            {hud.filledCount}/{hud.targetFill}
          </span>
          <span className="font-bold text-[var(--nb-soft)]" data-testid="nonogram-bloom-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Nonogram Studio Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--nb-bg)] text-[var(--nb-ink)] sm:h-[472px]"
        data-testid="nonogram-bloom-workspace"
      >
        {/* High-DPI Botanical Parchment Grid Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Nonogram Bloom zero-guessing botanical nonogram grid. Click or drag to fill or mark cells, right-click to mark X, or use Arrow keys and WASD with Space to fill, X to mark, U to undo, H for Botanical Hint, and R to restart."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onPointerLeave={handleStagePointerLeave}
            data-testid="nonogram-bloom-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--nb-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showFail && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="nonogram-bloom-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--nb-gold-bd)] bg-[var(--nb-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--nb-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Action Dock (fixed 58px mobile / 62px desktop, all 5 buttons >= 44px touch targets) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-5 gap-1 border-t border-[var(--nb-bd)] bg-[var(--nb-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Puzzle tools and actions"
          data-testid="nonogram-bloom-dock"
        >
          <button
            type="button"
            onClick={() => setTool('fill')}
            aria-pressed={hud.tool === 'fill'}
            title="Fill tool (F / Space)"
            data-testid="nonogram-bloom-tool-fill"
            className={`inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border px-1 font-mono text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)] sm:gap-1 sm:text-xs ${
              hud.tool === 'fill'
                ? 'border-[var(--nb-forest)] bg-[var(--nb-forest)] text-[var(--nb-card)]'
                : 'border-[var(--nb-bd)] bg-[var(--nb-card)] text-[var(--nb-ink)] hover:bg-[var(--nb-card-hi)]'
            }`}
          >
            <span>■</span>
            <span>Fill</span>
          </button>

          <button
            type="button"
            onClick={() => setTool('mark')}
            aria-pressed={hud.tool === 'mark'}
            title="Mark X tool (X)"
            data-testid="nonogram-bloom-tool-mark"
            className={`inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border px-1 font-mono text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)] sm:gap-1 sm:text-xs ${
              hud.tool === 'mark'
                ? 'border-[var(--nb-terra)] bg-[var(--nb-terra)] text-[var(--nb-card)]'
                : 'border-[var(--nb-bd)] bg-[var(--nb-card)] text-[var(--nb-ink)] hover:bg-[var(--nb-card-hi)]'
            }`}
          >
            <span>×</span>
            <span>Mark</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won || hud.lost}
            title="Undo last stroke (U / Z)"
            data-testid="nonogram-bloom-undo"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--nb-bd)] bg-[var(--nb-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--nb-ink)] transition-colors hover:bg-[var(--nb-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)] sm:gap-1 sm:text-xs"
          >
            <span>↩</span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won || hud.hintUsed}
            title="Botanical Hint — Solve 1 complete line (H, 1× per puzzle)"
            data-testid="nonogram-bloom-hint"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--nb-gold-bd)] bg-[var(--nb-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--nb-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)] sm:gap-1 sm:text-xs"
          >
            <span>✿</span>
            <span>Hint</span>
            <span
              className="hidden rounded-full bg-[var(--nb-card)]/75 px-1 py-0.5 text-[9px] font-bold sm:inline"
              data-testid="nonogram-bloom-hint-badge"
            >
              {hud.hintUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart puzzle"
            title="Restart puzzle (R)"
            data-testid="nonogram-bloom-restart"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--nb-bd)] bg-[var(--nb-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--nb-ink)] transition-colors hover:bg-[var(--nb-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)] sm:gap-1 sm:text-xs"
          >
            <span>↻</span>
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed workspace -> 0.000000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nonogram-bloom-win-title"
            data-testid="nonogram-bloom-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--nb-card)] p-3 text-[var(--nb-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--nb-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `BLOOM ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.size}×${hud.size}`}
                </p>
                <h2 id="nonogram-bloom-win-title" className="font-display text-base leading-tight font-extrabold">
                  {hud.mode === 'daily' ? `Daily #${hud.dayNumber} Bloomed!` : `Bloom ${hud.level} Revealed!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close summary"
                data-testid="nonogram-bloom-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--nb-frame2)] bg-[var(--nb-bg)] text-base font-bold text-[var(--nb-ink)] hover:bg-[var(--nb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 flex items-center gap-3 rounded-xl border border-[var(--nb-gold-bd)] bg-[var(--nb-gold-bg)] px-3 py-2">
              <canvas
                ref={revealCanvasRef}
                width={96}
                height={96}
                aria-label={`Revealed ${hud.motifName} botanical pixel art`}
                className="h-14 w-14 shrink-0 rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-bg)]"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-base font-extrabold text-[var(--nb-ink)]">
                  {hud.motifName}
                </p>
                <p className="font-mono text-xs font-extrabold text-[var(--nb-gold-lo)]">
                  {'★'.repeat(hud.rating.stars)}
                  {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                  {hud.rating.stars === 1 ? '' : 's'}
                </p>
                <p className="font-mono text-[10.5px] font-bold text-[var(--nb-soft)]">
                  {hud.hintUsed ? 'Botanical Hint Clear' : 'Pure Zero-Guessing Logic'}
                </p>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--nb-bd)] bg-[var(--nb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--nb-soft)]">Time</p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
              <div className="rounded-xl border border-[var(--nb-bd)] bg-[var(--nb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--nb-soft)]">Hearts</p>
                <p className="text-base font-black tabular-nums">
                  {hud.hearts}/{hud.maxHearts}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--nb-bd)] bg-[var(--nb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--nb-soft)]">Score</p>
                <p className="text-base font-black tabular-nums" data-testid="nonogram-bloom-final-score">
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="nonogram-bloom-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--nb-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--nb-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="nonogram-bloom-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Nonogram Bloom result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--nb-gold)] bg-[var(--nb-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--nb-ink)] select-text"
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
                  data-testid="nonogram-bloom-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--nb-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY BLOOMS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `BLOOM ${hud.level + 1} →`
                      : 'DAILY BLOOM →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="nonogram-bloom-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--nb-frame2)] bg-[var(--nb-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--nb-ink)] hover:bg-[var(--nb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Out-of-Hearts / Botanical Hint Rescue Dialog */}
        {showFail && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nonogram-bloom-fail-title"
            data-testid="nonogram-bloom-fail-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--nb-card)] p-3.5 text-[var(--nb-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 id="nonogram-bloom-fail-title" className="font-display text-lg font-extrabold">
                  Out of Hearts
                </h2>
                <button
                  type="button"
                  onClick={() => setShowFail(false)}
                  aria-label="Close out of hearts dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--nb-frame2)] bg-[var(--nb-bg)] text-base font-bold text-[var(--nb-ink)] hover:bg-[var(--nb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--nb-soft)]">
                {hud.hintUsed
                  ? 'All 3 hearts were spent and your 1× Botanical Hint was already used on this puzzle. Restart for a clean deduction!'
                  : 'All 3 hearts were spent. Activate your 1× Botanical Hint to refill +1 heart and cleanly reveal an entire unsolved line!'}
              </p>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.hintUsed && (
                <button
                  type="button"
                  onClick={handleHint}
                  data-testid="nonogram-bloom-modal-hint"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--nb-gold-bd)] bg-[var(--nb-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--nb-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)]"
                >
                  ✿ HINT RESCUE (+1♥ &amp; SOLVE 1 LINE)
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                data-testid="nonogram-bloom-modal-restart"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--nb-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-ink)]"
              >
                ↻ TRY PUZZLE AGAIN
              </button>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Info Dialog (pauses run timer cleanly) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nonogram-bloom-info-title"
            data-testid="nonogram-bloom-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--nb-card)] p-3 text-[var(--nb-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="nonogram-bloom-info-title" className="font-mono text-sm font-extrabold tracking-wide">
                HOW TO PLAY · NONOGRAM BLOOM
              </h2>
              <button
                type="button"
                onClick={toggleInfoModal}
                aria-label="Close guide"
                data-testid="nonogram-bloom-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--nb-frame2)] bg-[var(--nb-bg)] text-base font-bold text-[var(--nb-ink)] hover:bg-[var(--nb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--nb-soft)]">
              <p className="rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--nb-ink)]">READ THE LINE CLUES</strong> — Numbers beside each
                row and above each column show the lengths of consecutive filled botanical tiles in order, separated by
                at least one empty cell.
              </p>
              <p className="rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--nb-ink)]">100% ZERO-GUESSING LOGIC</strong> — Every Daily
                UTC 10×10 puzzle and all 100 Campaign Blooms (5×5, 7×7, and 10×10) are mathematically verified solvable
                by pure line deduction.
              </p>
              <p className="rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--nb-ink)]">DRAG &amp; MARK ×</strong> — Switch between Fill
                (■) and Mark (×), or Right-Click on desktop to mark × directly. Drag horizontally or vertically to
                axis-lock your stroke. Completed lines dim automatically and auto-mark empty squares.
              </p>
              <p className="rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--nb-ink)]">HEARTS &amp; BOTANICAL HINT</strong> — Wrong fills
                auto-mark × and cost 1 of 3 hearts. Use your 1× Botanical Hint (H) to reveal and lock one full line
                (and rescue +1♥ at 0 hearts). Undo (U/Z) preserves hint-locked cells cleanly.
              </p>
              <p className="rounded-lg border border-[var(--nb-bd)] bg-[var(--nb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--nb-ink)]">KEYBOARD</strong> — Arrows or WASD move cursor,
                Space fills, X marks/toggles, U/Z undoes, H hints, R restarts, M mutes, Escape closes dialogs.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleInfoModal}
              className="mt-2.5 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl bg-[var(--nb-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-ink)]"
            >
              GOT IT — BACK TO GRID
            </button>
          </div>
        )}
      </div>

      {/* Screen-reader live region */}
      <p className="sr-only" aria-live="polite" data-testid="nonogram-bloom-live">
        {liveStatus}
      </p>
    </div>
  )
}
