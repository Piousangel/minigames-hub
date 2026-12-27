'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  buildShareText,
  computeRating,
  createGameState,
  createRunTimer,
  findNextLogicStep,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getDigitCounts,
  getUtcDayKey,
  hasEffectiveUndo,
  rcLabel,
  stateApplySunbeamReveal,
  stateEraseCell,
  statePlaceDigit,
  stateToggleNote,
  stateUndo,
  updateRunTimer,
  type LogicStep,
  type RatingInfo,
  type RunTimer,
  type SudokuMode,
  type SudokuState,
} from '@/lib/games/meadowSudoku'
import {
  computeSudokuLayout,
  drawSudokuStage,
  getCellRect,
  hitTestSudokuCell,
  spawnSudokuParticles,
  type SudokuAnimStore,
  type SudokuLayout,
} from '@/lib/games/meadowSudokuCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const CHIME_SCALE = [392, 440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880]
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
const CELEBRATE_COLORS = ['#fde078', '#52c484', '#e88b9c', '#fffef7', '#d4931d'] as const
const SUNBEAM_COLORS = ['#fde078', '#d4931d', '#52c484', '#fffef7'] as const

interface MeadowSudokuAudio {
  place: (digit: number) => void
  note: () => void
  erase: () => void
  bad: () => void
  unit: () => void
  sunbeam: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createMeadowSudokuAudio(): MeadowSudokuAudio {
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

  return {
    setMuted(next: boolean) {
      muted = next
    },
    place(digit: number) {
      const f = CHIME_SCALE[Math.max(0, Math.min(8, (digit || 1) - 1))]
      tone(f, f * 1.015, 0.13, 0.056, 0, 'sine')
      tone(f * 2, f * 2.01, 0.07, 0.018, 0.01, 'triangle')
    },
    note() {
      tone(760, 840, 0.045, 0.028, 0, 'triangle')
    },
    erase() {
      tone(420, 290, 0.065, 0.036, 0, 'sine')
    },
    bad() {
      tone(210, 148, 0.14, 0.058, 0, 'triangle')
      tone(168, 124, 0.12, 0.038, 0.04, 'sawtooth')
    },
    unit() {
      ;[523.25, 659.25, 783.99].forEach((f, i) => tone(f, f * 1.01, 0.2, 0.048, i * 0.045, 'sine'))
    },
    sunbeam() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
        tone(f, f * 1.01, 0.26, 0.06, i * 0.048, 'triangle'),
      )
    },
    win() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) =>
        tone(f, f * 1.01, 0.36, 0.068, i * 0.06, 'sine'),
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

function pickInitialSelected(st: SudokuState): number {
  if (!st.locked[40]) return 40
  for (let i = 0; i < 81; i++) {
    if (!st.locked[i]) return i
  }
  return 0
}

interface BoardEntry {
  state: SudokuState
  readonly timer: RunTimer
  started: boolean
  selected: number
}

interface HudSnapshot {
  readonly mode: SudokuMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly tierName: string
  readonly title: string
  readonly givensCount: number
  readonly mistakes: number
  readonly moves: number
  readonly score: number
  readonly elapsedSec: number
  readonly notesMode: boolean
  readonly selected: number
  readonly selectedDigit: number
  readonly selectedLocked: boolean
  readonly selectedNotesMask: number
  readonly canUndo: boolean
  readonly rescueUsed: boolean
  readonly won: boolean
  readonly remainingByDigit: readonly number[]
  readonly rating: RatingInfo
  readonly shareText: string
  readonly hintType: string
  readonly revealedCount: number
}

function buildHudSnapshot(
  st: SudokuState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  notesMode: boolean,
  selected: number,
  hint: LogicStep | null,
): HudSnapshot {
  const cnts = getDigitCounts(st)
  const remainingByDigit: number[] = []
  for (let d = 1; d <= 9; d++) {
    remainingByDigit.push(Math.max(0, 9 - cnts[d]))
  }
  let revealedCount = 0
  for (let i = 0; i < 81; i++) if (st.revealed[i]) revealedCount++
  const rating = computeRating(st, elapsedSec)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    tierName: st.config.tierName,
    title: st.config.title,
    givensCount: st.givensCount,
    mistakes: st.mistakes,
    moves: st.moves,
    score: st.score,
    elapsedSec,
    notesMode,
    selected,
    selectedDigit: st.board[selected] ?? 0,
    selectedLocked: Boolean(st.locked[selected]),
    selectedNotesMask: st.notes[selected] ?? 0,
    canUndo: hasEffectiveUndo(st),
    rescueUsed: st.rescueUsed,
    won: st.won,
    remainingByDigit,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
    hintType: hint ? `${hint.type}:${hint.cell}` : '',
    revealedCount,
  }
}

export function GameMeadowSudoku() {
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
  const audioRef = useRef<MeadowSudokuAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: SudokuMode
    campaignLevel: number
    runToken: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    notesMode: boolean
    stageW: number
    stageH: number
    layout: SudokuLayout | null
    hint: LogicStep | null
    hintUntil: number
    anims: SudokuAnimStore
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
    notesMode: false,
    stageW: 308,
    stageH: 308,
    layout: null,
    hint: null,
    hintUntil: 0,
    anims: {
      shakeIdx: -1,
      shakeT0: 0,
      pulses: [],
      ripples: [],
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
  engRef.current.modalOpen = showScorecard || showInfo

  const showToast = useCallback((msg: string, ms = 2100) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), ms)
  }, [])

  const hideToast = useCallback(() => {
    setToast('')
    window.clearTimeout(toastTimerRef.current)
  }, [])

  const isTimerActive = useCallback((): boolean => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.started || entry.state.won || e.modalOpen) return false
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
    return true
  }, [])

  const pauseActiveTimer = useCallback(() => {
    const e = engRef.current
    if (!e.activeEntry) return
    e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), false)
  }, [])

  const syncLayout = useCallback(() => {
    const e = engRef.current
    e.layout = computeSudokuLayout(e.stageW, e.stageH)
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    setHud(
      buildHudSnapshot(
        entry.state,
        e.campaignLevel,
        e.dayKey,
        e.elapsedSec,
        e.notesMode,
        entry.selected,
        e.hint,
      ),
    )
  }, [])

  const ensureEntryStarted = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    if (!entry.started) {
      entry.started = true
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), isTimerActive())
    }
    if (!e.analyticsStarted) {
      e.analyticsStarted = true
      sendHit('meadow-sudoku', 'play_start')
    }
  }, [isTimerActive])

  const resetVisualTransient = useCallback(() => {
    const e = engRef.current
    e.hint = null
    e.hintUntil = 0
    e.anims.shakeIdx = -1
    e.anims.shakeT0 = 0
    e.anims.pulses = []
    e.anims.ripples = []
    e.anims.particles = []
    e.anims.popups = []
  }, [])

  const createEntry = useCallback((mode: SudokuMode, level: number, dayKey: string): BoardEntry => {
    const cfg = mode === 'daily' ? getDailyConfig(dayKey) : getCampaignConfig(level)
    const state = createGameState(cfg)
    return {
      state,
      timer: createRunTimer(Date.now()),
      started: false,
      selected: pickInitialSelected(state),
    }
  }, [])

  const loadBoard = useCallback(
    (mode: SudokuMode, targetLevel?: number, forceReset = false) => {
      const e = engRef.current
      pauseActiveTimer()
      e.runToken++
      window.clearTimeout(modalTimerRef.current)
      resetVisualTransient()
      hideToast()
      setCopyStatus('idle')
      setShowScorecard(false)
      setShowInfo(false)
      e.modalOpen = false

      const dk = e.dayKey || getUtcDayKey()
      e.dayKey = dk

      let entry: BoardEntry
      if (mode === 'daily') {
        e.mode = 'daily'
        if (forceReset || !e.dailyEntry) {
          e.dailyEntry = createEntry('daily', e.campaignLevel, dk)
        }
        entry = e.dailyEntry
      } else {
        e.mode = 'campaign'
        const lvl = Math.max(
          1,
          Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(targetLevel ?? e.campaignLevel)),
        )
        e.campaignLevel = lvl
        if (forceReset || !e.campaignCache.has(lvl)) {
          e.campaignCache.set(lvl, createEntry('campaign', lvl, dk))
        }
        entry = e.campaignCache.get(lvl)!
      }

      e.activeEntry = entry
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), isTimerActive())
      syncLayout()
      syncHud()
      scheduleAnimRef.current()
    },
    [createEntry, hideToast, isTimerActive, pauseActiveTimer, resetVisualTransient, syncHud, syncLayout],
  )

  const handleRestart = useCallback(() => {
    const e = engRef.current
    loadBoard(e.mode, e.campaignLevel, true)
    showToast('Board reset', 1500)
    setLiveStatus('Sudoku board reset to starting givens.')
  }, [loadBoard, showToast])

  const triggerWinFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.won) return
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    audioRef.current?.win()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (e.layout && !e.reduced) {
      spawnSudokuParticles(e.anims, e.stageW * 0.5, e.stageH * 0.44, 28, CELEBRATE_COLORS, now)
    }
    sendHit('meadow-sudoku', entry.state.mode === 'daily' ? 'daily_win' : 'campaign_win')
    syncHud()
    scheduleAnimRef.current()

    const token = e.runToken
    window.clearTimeout(modalTimerRef.current)
    modalTimerRef.current = window.setTimeout(
      () => {
        if (token !== engRef.current.runToken || !engRef.current.activeEntry?.state.won) return
        engRef.current.modalOpen = true
        setShowScorecard(true)
        setLiveStatus('Meadow Sudoku solved! Every row, column, and 3 by 3 garden box is complete.')
      },
      e.reduced ? 40 : 380,
    )
  }, [syncHud])

  const handleDigit = useCallback(
    (digit: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || e.modalOpen) return
      ensureEntryStarted()

      const st = entry.state
      const idx = entry.selected
      if (st.locked[idx]) {
        audioRef.current?.bad()
        showToast('Locked cell — choose an open square', 1400)
        return
      }

      e.hint = null
      e.hintUntil = 0

      if (e.notesMode) {
        const res = stateToggleNote(st, idx, digit)
        if (res.changed) {
          audioRef.current?.note()
          setLiveStatus(
            `${res.added ? 'Added' : 'Removed'} note ${digit} at ${rcLabel(idx)}.`,
          )
          syncHud()
          scheduleAnimRef.current()
        } else if (res.reason === 'filled') {
          showToast('Erase cell first to add notes', 1400)
        }
        return
      }

      const res = statePlaceDigit(st, idx, digit)
      if (!res.changed) return

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const cellRect = e.layout ? getCellRect(e.layout, idx) : null

      if (res.mistake) {
        audioRef.current?.bad()
        if (!e.reduced) {
          e.anims.shakeIdx = idx
          e.anims.shakeT0 = now
        }
        const msg =
          res.peerConflict && res.peerConflict.length > 0
            ? `Conflict: ${digit} already appears in this row, column, or box`
            : `Not quite — ${rcLabel(idx)} cannot be ${digit}`
        showToast(msg, 1900)
        setLiveStatus(msg)
      } else {
        audioRef.current?.place(digit)
        if (cellRect && !e.reduced) {
          e.anims.pulses.push({ idx, color: '#2b784f', t0: now, dur: 320 })
        }
        if (res.newUnits && res.newUnits.length > 0) {
          audioRef.current?.unit()
          if (!e.reduced) {
            res.newUnits.forEach((u, i) => {
              e.anims.ripples.push({ unit: u, t0: now + i * 70, dur: 520 })
            })
          }
          if (cellRect) {
            e.anims.popups.push({
              x: cellRect.x + cellRect.w / 2,
              y: cellRect.y + cellRect.h * 0.3,
              text: `+${res.newUnits.length * 150}`,
              color: '#155935',
              t0: now,
              dur: 720,
            })
          }
        }
        setLiveStatus(
          `Placed ${digit} at ${rcLabel(idx)}${res.pruned ? `, pruned ${res.pruned} peer notes` : ''}.`,
        )
      }

      syncHud()
      scheduleAnimRef.current()
      if (res.won) triggerWinFlow()
    },
    [ensureEntryStarted, showToast, syncHud, triggerWinFlow],
  )

  const handleErase = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    ensureEntryStarted()
    const res = stateEraseCell(entry.state, entry.selected)
    if (!res.changed) return
    audioRef.current?.erase()
    e.hint = null
    e.hintUntil = 0
    syncHud()
    scheduleAnimRef.current()
    setLiveStatus(`Erased ${rcLabel(entry.selected)}.`)
  }, [ensureEntryStarted, syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    const res = stateUndo(entry.state)
    if (!res) return
    audioRef.current?.erase()
    e.hint = null
    e.hintUntil = 0
    syncHud()
    scheduleAnimRef.current()
    const msg = entry.state.rescueUsed
      ? 'Undone — Sunbeam Reveal cell stays locked'
      : 'Move undone'
    showToast(msg, 1500)
    setLiveStatus(msg)
  }, [showToast, syncHud])

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    ensureEntryStarted()
    const step = findNextLogicStep(entry.state)
    if (!step) {
      showToast('Board solved!', 1500)
      return
    }
    entry.state.hintsUsed++
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hint = step
    e.hintUntil = now + 5200
    entry.selected = step.cell
    audioRef.current?.note()
    syncHud()
    scheduleAnimRef.current()
    showToast(`Hint: ${step.message}`, 3200)
    setLiveStatus(`Hint: ${step.message}`)
  }, [ensureEntryStarted, showToast, syncHud])

  const handleSunbeam = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.rescueUsed || e.modalOpen) return
    ensureEntryStarted()
    const res = stateApplySunbeamReveal(entry.state, entry.selected)
    if (!res) return
    entry.selected = res.idx
    e.hint = null
    e.hintUntil = 0
    audioRef.current?.sunbeam()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const cellRect = e.layout ? getCellRect(e.layout, res.idx) : null
    if (cellRect && !e.reduced) {
      e.anims.pulses.push({ idx: res.idx, color: '#d4931d', t0: now, dur: 520 })
      spawnSudokuParticles(
        e.anims,
        cellRect.x + cellRect.w / 2,
        cellRect.y + cellRect.h / 2,
        16,
        SUNBEAM_COLORS,
        now,
      )
    }
    if (!e.reduced) {
      res.newUnits.forEach((u, i) => {
        e.anims.ripples.push({ unit: u, t0: now + 60 + i * 70, dur: 520 })
      })
    }
    syncHud()
    scheduleAnimRef.current()
    const msg = `Sunbeam Reveal locked ${res.digit} at ${rcLabel(res.idx)}!`
    showToast(msg, 2200)
    setLiveStatus(msg)
    if (res.won) triggerWinFlow()
  }, [ensureEntryStarted, showToast, syncHud, triggerWinFlow])

  const toggleNotes = useCallback(() => {
    const e = engRef.current
    e.notesMode = !e.notesMode
    audioRef.current?.note()
    syncHud()
    scheduleAnimRef.current()
    const msg = e.notesMode ? 'Notes (Pencil Marks) ON' : 'Notes OFF — Digit entry'
    showToast(msg, 1300)
    setLiveStatus(msg)
  }, [showToast, syncHud])

  const setInfoModalOpen = useCallback(
    (next: boolean) => {
      const e = engRef.current
      if (next) {
        pauseActiveTimer()
        e.modalOpen = true
        setShowInfo(true)
        syncHud()
      } else {
        e.modalOpen = showScorecard
        setShowInfo(false)
        if (e.activeEntry) {
          e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), isTimerActive())
        }
        syncHud()
      }
    },
    [isTimerActive, pauseActiveTimer, showScorecard, syncHud],
  )

  const toggleInfoModal = useCallback(() => {
    setInfoModalOpen(!showInfo)
  }, [setInfoModalOpen, showInfo])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      return next
    })
  }, [])

  // High-DPI Canvas render frame
  const paintFrame = useCallback((now: number, dt: number): boolean => {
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

    return drawSudokuStage({
      ctx,
      layout: e.layout,
      dpr,
      now,
      dt,
      state: entry.state,
      selected: entry.selected,
      notesMode: e.notesMode,
      canvasFocused: typeof document !== 'undefined' && document.activeElement === cvs,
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

  // Initial mount: seed Daily UTC board & initialize Web Audio
  useEffect(() => {
    audioRef.current = createMeadowSudokuAudio()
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
      const w = Math.max(240, Math.floor(rc.width))
      const h = Math.max(220, Math.floor(rc.height))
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

  // Keyboard navigation from document.body or canvas (preserving button/modal/typing-target guards!)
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
          engRef.current.modalOpen = false
          setShowScorecard(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        const e = engRef.current
        if (e.hint) {
          ev.preventDefault()
          e.hint = null
          e.hintUntil = 0
          syncHud()
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showInfo) return

      const controlFocused = isFocusedInteractiveControl(canvasRef.current)
      // NEVER hijack Space or Enter when a toolbar/dock/numpad button is focused!
      if ((ev.key === ' ' || ev.key === 'Enter') && controlFocused) return

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault()
        handleUndo()
        return
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const key = ev.key

      // Arrow keys & WASD move selection and focus canvas cleanly from BODY
      if (
        key === 'ArrowUp' ||
        key === 'ArrowDown' ||
        key === 'ArrowLeft' ||
        key === 'ArrowRight' ||
        (!controlFocused && (key === 'w' || key === 'W' || key === 'a' || key === 'A' || key === 's' || key === 'S' || key === 'd' || key === 'D'))
      ) {
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        const cur = entry.selected
        if (key === 'ArrowUp' || key === 'w' || key === 'W') {
          entry.selected = (cur - 9 + 81) % 81
        } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
          entry.selected = (cur + 9) % 81
        } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
          entry.selected = ((cur / 9) | 0) * 9 + (((cur % 9) + 8) % 9)
        } else {
          entry.selected = ((cur / 9) | 0) * 9 + (((cur % 9) + 1) % 9)
        }
        syncHud()
        scheduleAnimRef.current()
        return
      }

      if (controlFocused) return

      if (key >= '1' && key <= '9') {
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        handleDigit(Number(key))
        return
      }

      if (key === 'Backspace' || key === 'Delete' || key === 'e' || key === 'E') {
        ev.preventDefault()
        handleErase()
        return
      }

      const lk = key.toLowerCase()
      if (lk === 'n') {
        ev.preventDefault()
        toggleNotes()
      } else if (lk === 'h') {
        ev.preventDefault()
        handleHint()
      } else if (lk === 'u' || lk === 'z') {
        ev.preventDefault()
        handleUndo()
      } else if (lk === 'b') {
        ev.preventDefault()
        handleSunbeam()
      } else if (lk === 'r') {
        ev.preventDefault()
        handleRestart()
      } else if (lk === 'm') {
        ev.preventDefault()
        toggleMute()
      } else if (key === '?') {
        ev.preventDefault()
        setInfoModalOpen(true)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    handleDigit,
    handleErase,
    handleHint,
    handleRestart,
    handleSunbeam,
    handleUndo,
    setInfoModalOpen,
    showInfo,
    showScorecard,
    syncHud,
    toggleMute,
    toggleNotes,
  ])

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (e.modalOpen || !entry || !e.layout) return
    if (ev.pointerType === 'mouse' && ev.button !== 0) return

    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    const px = ev.clientX - rect.left
    const py = ev.clientY - rect.top
    const hit = hitTestSudokuCell(e.layout, px, py)
    if (hit < 0) return

    ev.preventDefault()
    entry.selected = hit
    audioRef.current?.note()
    try {
      cvs.focus({ preventScroll: true })
    } catch {
      // ignore synthetic focus error
    }
    syncHud()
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
      sendHit('meadow-sudoku', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
    }
  }

  // Exact-height SSR / pre-effect skeleton (540px mobile, 620px desktop -> 0.000000 CLS)
  if (!hud) {
    return (
      <div
        className="mx-auto w-full max-w-[680px] select-none"
        data-testid="meadow-sudoku-root"
        data-meadow-sudoku
      >
        <div
          className="h-[540px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[620px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="meadow-sudoku-root"
      data-meadow-sudoku
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
      data-selected={hud.selected}
      data-selected-digit={hud.selectedDigit}
      data-selected-notes={hud.selectedNotesMask}
      data-notes-mode={hud.notesMode ? 'true' : 'false'}
      data-mistakes={hud.mistakes}
      data-moves={hud.moves}
      data-score={hud.score}
      data-rescue-used={hud.rescueUsed ? 'true' : 'false'}
      data-revealed-count={hud.revealedCount}
      data-hint={hud.hintType}
      data-elapsed-sec={hud.elapsedSec}
    >
      {/* Row 1: Mode switcher + Campaign prev/next (or Daily tag) + Help / Mute (fixed 48px) */}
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
            data-testid="meadow-sudoku-mode-daily"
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
            data-testid="meadow-sudoku-mode-campaign"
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
              data-testid="meadow-sudoku-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next garden"
              data-testid="meadow-sudoku-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="meadow-sudoku-tag"
          >
            #{hud.dayNumber} · {hud.tierName}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Meadow Sudoku"
            aria-expanded={showInfo}
            data-testid="meadow-sudoku-info"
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
            data-testid="meadow-sudoku-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--ms-bd)] bg-[var(--ms-card)] px-2 text-[var(--ms-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="meadow-sudoku-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.title}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.tierName} · ${hud.givensCount}g`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1.5 font-extrabold ${
              hud.mistakes > 0
                ? 'bg-[var(--ms-rose-bg)] text-[var(--ms-rose-ink)]'
                : 'bg-[var(--ms-done-bg)] text-[var(--ms-done-ink)]'
            }`}
            title="Mistakes made on this board"
            data-testid="meadow-sudoku-mistakes"
          >
            {hud.mistakes} err
          </span>
          <span
            className="font-extrabold text-[var(--ms-ink)]"
            title="Current board score"
            data-testid="meadow-sudoku-score"
          >
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className="font-bold text-[var(--ms-soft)]"
            title="Elapsed play time (pauses in Help)"
            data-testid="meadow-sudoku-time"
          >
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Sudoku Cabinet (fixed 452px mobile / 532px desktop -> 540px / 620px exact total) */}
      <div
        className="relative mt-1.5 flex h-[452px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--ms-bg)] text-[var(--ms-ink)] sm:h-[532px]"
        data-testid="meadow-sudoku-workspace"
      >
        {/* High-DPI 9×9 Botanical Sudoku Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full bg-[var(--ms-bg)]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Meadow Sudoku 9 by 9 botanical puzzle grid. Fill every row, column, and 3 by 3 box with digits 1 through 9 without repeats. Tap any cell and enter digits 1 through 9, or toggle Notes (N) for 3 by 3 pencil marks. Keyboard: Arrow keys or WASD move selection; 1 through 9 place digits or notes; N toggles Notes; Backspace, Delete, or E erases; U or Z undoes; H gives a Smart Logic Hint; B activates Sunbeam Reveal; R resets; M mutes; Escape closes dialogs."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onFocus={() => scheduleAnimRef.current()}
            onBlur={() => scheduleAnimRef.current()}
            data-testid="meadow-sudoku-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ms-gold)]"
          />
        </div>

        {/* Dedicated Fixed-Height Non-Overlapping Status & Smart Logic Hint Strip (zero Row-9 overlap, zero truncation, 0.000000 CLS) */}
        <div
          className={`flex h-[34px] shrink-0 items-center justify-center border-t border-[var(--ms-bd)] px-2 text-center transition-colors sm:h-[30px] ${
            toast && !showScorecard && !showInfo
              ? 'bg-[var(--ms-ink)] text-[var(--ms-card)]'
              : 'bg-[var(--ms-card)] text-[var(--ms-soft)]'
          }`}
          data-testid="meadow-sudoku-status-bar"
        >
          {toast && !showScorecard && !showInfo ? (
            <p
              role="status"
              aria-live="polite"
              data-testid="meadow-sudoku-toast"
              className="w-full text-[10.5px] leading-[1.2] font-semibold sm:text-[11.5px]"
            >
              {toast}
            </p>
          ) : (
            <p className="w-full font-mono text-[10px] leading-tight font-semibold sm:text-[11px]">
              {rcLabel(hud.selected)} · {hud.selectedLocked ? 'Locked clue' : hud.notesMode ? 'Notes ON' : 'Open square'} · Press H for Logic Hint
            </p>
          )}
        </div>

        {/* Row A: Single-Row >=44px (45px) Action Dock (fixed 56px mobile / 58px desktop, 0 wraps at 360px) */}
        <div
          className="grid h-[56px] shrink-0 grid-cols-[1.08fr_0.82fr_0.80fr_1.46fr_0.84fr] gap-[3px] border-t border-[var(--ms-bd)] bg-[var(--ms-bg2)] px-1 py-[5px] sm:h-[58px] sm:gap-1.5 sm:px-2 sm:py-1.5"
          aria-label="Sudoku actions"
          data-testid="meadow-sudoku-dock"
        >
          <button
            type="button"
            onClick={toggleNotes}
            aria-pressed={hud.notesMode}
            title="Toggle Notes / Pencil Marks (N)"
            data-testid="meadow-sudoku-notes"
            className={`inline-flex h-[45px] min-w-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-1 font-mono text-[11px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] sm:text-xs ${
              hud.notesMode
                ? 'border-[var(--ms-forest)] bg-[var(--ms-forest)] text-white'
                : 'border-[var(--ms-bd)] bg-[var(--ms-card)] text-[var(--ms-ink)] hover:bg-[var(--ms-card-hi)]'
            }`}
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ✎
            </span>
            <span>Notes</span>
            <span
              className={`hidden rounded-full px-1.5 py-0.5 text-[9.5px] font-bold sm:inline ${
                hud.notesMode
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--ms-bg)] text-[var(--ms-soft)]'
              }`}
              data-testid="meadow-sudoku-notes-badge"
            >
              {hud.notesMode ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!hud.canUndo || hud.won}
            title="Undo last move (U / Z / Ctrl+Z)"
            data-testid="meadow-sudoku-undo"
            className="inline-flex h-[45px] min-w-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--ms-ink)] transition-colors hover:bg-[var(--ms-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ↩
            </span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won}
            title="Smart Logic Hint — explains next deduction (H)"
            data-testid="meadow-sudoku-hint"
            className="inline-flex h-[45px] min-w-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--ms-ink)] transition-colors hover:bg-[var(--ms-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ✧
            </span>
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={handleSunbeam}
            disabled={hud.won || hud.rescueUsed}
            title="Sunbeam Reveal — lock and reveal 1 logically forced cell (1×/board, key B)"
            data-testid="meadow-sudoku-sunbeam"
            className="inline-flex h-[45px] min-w-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ms-gold-bd)] bg-[var(--ms-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--ms-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] sm:text-xs"
          >
            <span aria-hidden="true">☀</span>
            <span>Reveal</span>
            <span
              className="rounded-full bg-[var(--ms-card)]/90 px-1.5 py-0.5 text-[10px] font-bold"
              data-testid="meadow-sudoku-sunbeam-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Reset puzzle"
            title="Reset puzzle (R)"
            data-testid="meadow-sudoku-restart"
            className="inline-flex h-[45px] min-w-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--ms-ink)] transition-colors hover:bg-[var(--ms-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ↻
            </span>
            <span>Reset</span>
          </button>
        </div>

        {/* Row B: Clean Number Pad (5×2 on mobile = 100px, 1×10 on desktop = 58px; 1..9 + Erase) */}
        <div
          role="group"
          aria-label="Digits 1 to 9 and Erase"
          data-testid="meadow-sudoku-numpad"
          className="grid h-[100px] shrink-0 grid-cols-5 gap-1 border-t border-[var(--ms-bd)] bg-[var(--ms-bg)] px-1 py-1 sm:h-[58px] sm:grid-cols-10 sm:gap-1.5 sm:px-2 sm:py-1.5"
        >
          {DIGITS.map((d) => {
            const rem = hud.remainingByDigit[d - 1] ?? 0
            const done = rem === 0
            const activeDig = hud.selectedDigit === d && !done
            return (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                disabled={hud.won}
                data-testid={`meadow-sudoku-num-${d}`}
                data-done={done ? 'true' : 'false'}
                data-remaining={rem}
                aria-label={`Digit ${d}${done ? ', complete' : `, ${rem} remaining`}`}
                className={`flex h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl border font-mono leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] disabled:opacity-45 sm:h-[45px] ${
                  done
                    ? 'border-[var(--ms-bd)] bg-[var(--ms-bg2)] text-[var(--ms-soft)]'
                    : activeDig
                      ? 'border-[var(--ms-forest)] bg-[var(--ms-done-bg)] text-[var(--ms-done-ink)] ring-1 ring-[var(--ms-forest)]'
                      : 'border-[var(--ms-bd)] bg-[var(--ms-card)] text-[var(--ms-ink)] hover:bg-[var(--ms-card-hi)]'
                }`}
              >
                <span
                  className={`text-[15px] font-black tabular-nums sm:text-base ${
                    done ? 'text-[var(--ms-soft)]' : 'text-[var(--ms-forest)]'
                  }`}
                >
                  {d}
                </span>
                <span
                  className={`mt-0.5 text-[9.5px] font-bold tabular-nums ${
                    done ? 'text-[var(--ms-done-ink)]' : 'text-[var(--ms-soft)]'
                  }`}
                >
                  {done ? '✓' : rem}
                </span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={handleErase}
            disabled={hud.won || hud.selectedLocked}
            aria-label="Erase selected cell"
            title="Erase cell (E / Backspace / Delete)"
            data-testid="meadow-sudoku-erase"
            className="flex h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-card)] font-mono leading-none text-[var(--ms-ink)] transition-colors hover:bg-[var(--ms-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)] sm:h-[45px]"
          >
            <span className="text-[14px] font-black" aria-hidden="true">
              ⌫
            </span>
            <span className="mt-0.5 text-[9.5px] font-bold text-[var(--ms-soft)]">Erase</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed cabinet -> 0.000000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-sudoku-win-title"
            data-testid="meadow-sudoku-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ms-card)] p-3 text-[var(--ms-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ms-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="meadow-sudoku-win-title"
                  className="font-display text-base leading-tight font-extrabold"
                >
                  {hud.mode === 'daily'
                    ? `Daily #${hud.dayNumber} Bloomed!`
                    : `Level ${hud.level} Bloomed!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  engRef.current.modalOpen = false
                  setShowScorecard(false)
                }}
                aria-label="Close summary"
                data-testid="meadow-sudoku-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--ms-frame2)] bg-[var(--ms-bg)] text-base font-bold text-[var(--ms-ink)] hover:bg-[var(--ms-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--ms-gold-bd)] bg-[var(--ms-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--ms-ink)]">
                {hud.tierName} · Pure Zero-Guessing Clear
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--ms-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'}
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--ms-soft)]">
                {hud.rescueUsed
                  ? `Cleared with Sunbeam Reveal (+${hud.rating.cleanBonus} clean & +${hud.rating.speedBonus} speed)`
                  : hud.mistakes === 0
                    ? `Flawless zero-mistake logic! +${hud.rating.pureBonus + hud.rating.cleanBonus} mastery bonus`
                    : `Pure logic clear — +${hud.rating.pureBonus} pure & +${hud.rating.speedBonus} speed!`}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ms-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="meadow-sudoku-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ms-soft)]">
                  Mistakes
                </p>
                <p className="text-base font-black tabular-nums">{hud.mistakes}</p>
              </div>
              <div className="rounded-xl border border-[var(--ms-bd)] bg-[var(--ms-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ms-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="meadow-sudoku-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--ms-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--ms-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="meadow-sudoku-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Meadow Sudoku result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--ms-gold)] bg-[var(--ms-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--ms-ink)] select-text"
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
                  data-testid="meadow-sudoku-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--ms-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY GARDENS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `LEVEL ${hud.level + 1} →`
                      : 'DAILY BOARD →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="meadow-sudoku-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ms-frame2)] bg-[var(--ms-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--ms-ink)] hover:bg-[var(--ms-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Compact How to Play Dialog (fits comfortably inside 360x740 without cut-off & pauses timer) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-sudoku-info-title"
            data-testid="meadow-sudoku-info-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ms-card)] p-2.5 text-[var(--ms-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="meadow-sudoku-info-title"
                  className="font-display text-sm font-extrabold sm:text-base"
                >
                  How to Play Meadow Sudoku
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  aria-label="Close instructions"
                  data-testid="meadow-sudoku-info-close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--ms-frame2)] bg-[var(--ms-bg)] text-base font-bold text-[var(--ms-ink)] hover:bg-[var(--ms-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-gold)]"
                >
                  ×
                </button>
              </div>

              <ul className="mt-1.5 space-y-1 text-[11px] leading-[1.38] text-[var(--ms-soft)] sm:text-xs sm:leading-relaxed">
                <li>
                  <strong className="text-[var(--ms-ink)]">Goal:</strong> Fill every row, column,
                  and 3×3 garden box with digits{' '}
                  <strong className="text-[var(--ms-ink)]">1–9</strong> without repeats. Every
                  board has 1 unique solution solvable by pure logic (zero guessing).
                </li>
                <li>
                  <strong className="text-[var(--ms-ink)]">Notes (N):</strong> Toggle Notes to jot
                  3×3 pencil marks inside open cells. Placing a digit automatically prunes matching
                  notes across its row, column, and box.
                </li>
                <li>
                  <strong className="text-[var(--ms-ink)]">Hint (H) &amp; Reveal (B, 1×):</strong>{' '}
                  Smart Logic Hint spotlights the next deduction (Naked/Hidden Single, Locked
                  Candidates, Naked Pair) without mutating the board. Sunbeam Reveal locks 1 forced
                  cell once per board.
                </li>
                <li>
                  <strong className="text-[var(--ms-ink)]">Keys:</strong> Arrows/WASD move, 1–9
                  place/note, N notes, E/Backspace erase, U/Z undo, H hint, B reveal, R reset, M
                  mute, Esc close.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              data-testid="meadow-sudoku-info-resume"
              className="mt-2 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl bg-[var(--ms-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-ink)]"
            >
              RESUME PUZZLE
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
