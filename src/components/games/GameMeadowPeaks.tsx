'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  RANK_LABELS,
  SLOTS,
  SUITS,
  buildShareText,
  computeMedal,
  countTableauRemaining,
  createDealState,
  formatTime,
  generateCampaignDeal,
  generateDailyDeal,
  getExposedSlots,
  getPlayableSlots,
  getUtcDayKey,
  isSlotExposed,
  stateActivateWild,
  stateDrawStock,
  statePlayCard,
  stateRestart,
  stateUndo,
  type MeadowName,
  type MeadowPeaksMode,
  type MeadowPeaksState,
  type MedalInfo,
} from '@/lib/games/meadowPeaks'
import {
  computeMeadowLayout,
  drawMeadowPeaksStage,
  hitTestMeadowBoard,
  spawnMeadowBurst,
  spawnMeadowFloat,
  type MeadowAnimStore,
  type MeadowPeaksLayout,
} from '@/lib/games/meadowPeaksCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

interface MeadowHarpAudio {
  playCard: (streak: number) => void
  peak: () => void
  draw: () => void
  blocked: () => void
  undo: () => void
  wild: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createMeadowHarpAudio(): MeadowHarpAudio {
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

  const snap = () => {
    const ac = ensure()
    if (!ac) return
    try {
      const len = Math.max(1, Math.floor(ac.sampleRate * 0.03))
      const buf = ac.createBuffer(1, len, ac.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2)
      }
      const src = ac.createBufferSource()
      src.buffer = buf
      const flt = ac.createBiquadFilter()
      flt.type = 'bandpass'
      flt.frequency.value = 1850
      flt.Q.value = 1.4
      const g = ac.createGain()
      g.gain.value = 0.12
      src.connect(flt)
      flt.connect(g)
      g.connect(ac.destination)
      src.onended = () => {
        try {
          src.disconnect()
          flt.disconnect()
          g.disconnect()
        } catch {
          // ignore teardown errors
        }
      }
      src.start()
    } catch {
      // ignore audio buffer errors
    }
  }

  return {
    setMuted(next: boolean) {
      muted = next
    },
    playCard(streak: number) {
      snap()
      const pent = [392, 440, 493.88, 587.33, 659.25, 783.99, 880, 987.77, 1174.66]
      const f = pent[Math.min(pent.length - 1, Math.max(0, streak - 1))]
      tone('sine', f, undefined, 0.22, 0.095, 0.01)
      if (streak >= 3) {
        tone('triangle', f * 1.5, undefined, 0.18, 0.055, 0.045)
      }
    },
    peak() {
      const notes = [523.25, 659.25, 783.99, 1046.5]
      for (let i = 0; i < notes.length; i++) {
        tone('sine', notes[i], undefined, 0.26, 0.095, i * 0.055)
      }
    },
    draw() {
      snap()
      tone('triangle', 260, 200, 0.06, 0.065, 0.01)
    },
    blocked() {
      tone('sine', 150, 98, 0.08, 0.085)
    },
    undo() {
      tone('triangle', 320, 410, 0.075, 0.07)
    },
    wild() {
      const notes = [440, 554.37, 659.25, 880]
      for (let i = 0; i < notes.length; i++) {
        tone('triangle', notes[i], undefined, 0.24, 0.085, i * 0.05)
      }
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
      for (let i = 0; i < notes.length; i++) {
        tone('sine', notes[i], undefined, 0.34, 0.1, i * 0.075)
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
  readonly mode: MeadowPeaksMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly meadowName: MeadowName
  readonly parScore: number
  readonly remaining: number
  readonly stockCount: number
  readonly score: number
  readonly streak: number
  readonly maxStreak: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly wildUnlocked: boolean
  readonly wildOnWaste: boolean
  readonly won: boolean
  readonly lost: boolean
  readonly medal: MedalInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: MeadowPeaksState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
): HudSnapshot {
  const medal = computeMedal(st.score, st.deal.parScore, st.wildUnlocked, st.maxStreak)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    meadowName: st.deal.meadowName,
    parScore: st.deal.parScore,
    remaining: countTableauRemaining(st),
    stockCount: st.stock.length,
    score: st.score,
    streak: st.streak,
    maxStreak: st.maxStreak,
    elapsedSec,
    undoCount: st.undoStack.length,
    wildUnlocked: st.wildUnlocked,
    wildOnWaste: st.wildOnWaste,
    won: st.won,
    lost: st.lost,
    medal,
    shareText: buildShareText(st, elapsedSec, medal),
  }
}

export function GameMeadowPeaks() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [muted, setMuted] = useState(false)
  const [showScorecard, setShowScorecard] = useState(false)
  const [showStuck, setShowStuck] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [utcCountdown, setUtcCountdown] = useState('00:00:00')
  const [toast, setToast] = useState('')
  const [liveStatus, setLiveStatus] = useState('')

  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<MeadowHarpAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: MeadowPeaksMode
    campaignLevel: number
    state: MeadowPeaksState | null
    dailyState: MeadowPeaksState | null
    dailyElapsedSec: number
    campaignCache: Map<number, { state: MeadowPeaksState; elapsedSec: number }>
    startMs: number
    elapsedSec: number
    stageW: number
    stageH: number
    layout: MeadowPeaksLayout
    hoverSlot: number
    hoverStock: boolean
    kbActive: boolean
    kbSlot: number
    anims: MeadowAnimStore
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
    layout: computeMeadowLayout(310, 354),
    hoverSlot: -1,
    hoverStock: false,
    kbActive: false,
    kbSlot: -1,
    anims: { glides: [], flips: {}, shakes: {}, particles: [], floats: [] },
    sessionStarted: false,
    reduced: false,
    rafId: 0,
  })

  engRef.current.reduced = reduced

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1750)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.glides = []
    e.anims.flips = {}
    e.anims.shakes = {}
    e.anims.particles = []
    e.anims.floats = []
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
    (nextMode: MeadowPeaksMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      persistActiveElapsed()
      e.mode = nextMode
      if (typeof nextLevel === 'number') {
        e.campaignLevel = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(nextLevel)))
      }

      let nextState: MeadowPeaksState
      let nextElapsed = 0
      if (nextMode === 'daily') {
        if (!e.dailyState) {
          e.dailyState = createDealState(generateDailyDeal(e.dayKey))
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
          nextState = createDealState(generateCampaignDeal(e.campaignLevel))
          e.campaignCache.set(e.campaignLevel, { state: nextState, elapsedSec: 0 })
          nextElapsed = 0
        }
      }

      e.state = nextState
      e.elapsedSec = nextElapsed
      e.startMs = Date.now() - nextElapsed * 1000
      e.hoverSlot = -1
      e.hoverStock = false
      e.kbSlot = -1
      clearAnims()
      e.layout = computeMeadowLayout(e.stageW, e.stageH)

      setShowScorecard(false)
      setShowStuck(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      syncHud()
      scheduleAnimRef.current()

      if (nextState.won) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      } else if (nextState.lost) {
        setShowStuck(true)
      }
    },
    [clearAnims, persistActiveElapsed, syncHud],
  )

  const handlePlaySlot = useCallback(
    (slotIdx: number) => {
      if (showScorecard || showStuck || showInfo) return
      const e = engRef.current
      const st = e.state
      if (!st || st.won || st.lost) return
      const srcRect = e.layout.slotRects[slotIdx]
      if (!srcRect) return

      const res = statePlayCard(st, slotIdx)
      if (!res) return
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()

      if (res.blocked) {
        e.anims.shakes[slotIdx] = nowPerf
        audioRef.current?.blocked()
        if (res.reason === 'covered') {
          showToast('Clear both cards below this card first')
          setLiveStatus('Card is covered. Clear both cards beneath it first.')
        } else {
          const topCard = st.waste[st.waste.length - 1]
          const topLabel = topCard ? RANK_LABELS[topCard.rank] : '?'
          showToast(`Play a card ±1 from ${topLabel} (A ↔ K wraps)`)
          setLiveStatus(`Card does not match ±1 from ${topLabel}.`)
        }
        scheduleAnimRef.current()
        return
      }

      if (!e.sessionStarted) {
        e.sessionStarted = true
        sendHit('meadow-peaks', 'play')
      }

      audioRef.current?.playCard(res.streak)

      if (!e.reduced) {
        const wr = e.layout.wasteRect
        e.anims.glides.push({
          slot: slotIdx,
          card: res.card,
          sx: srcRect.x,
          sy: srcRect.y,
          sw: srcRect.w,
          sh: srcRect.h,
          tx: wr.x,
          ty: wr.y,
          tw: wr.w,
          th: wr.h,
          t0: nowPerf,
          dur: 170,
        })
        for (let i = 0; i < res.flippedParents.length; i++) {
          e.anims.flips[res.flippedParents[i]] = nowPerf
        }
      }

      spawnMeadowFloat(
        e.anims,
        srcRect.x + srcRect.w * 0.5,
        srcRect.y,
        `+${res.points}`,
        res.streak >= 3 ? 'gold' : 'ivory',
        nowPerf,
      )
      if (res.streak >= 3) {
        spawnMeadowBurst(
          e.anims,
          srcRect.x + srcRect.w * 0.5,
          srcRect.y + srcRect.h * 0.5,
          10,
          true,
          nowPerf,
          e.reduced,
        )
      }

      if (res.peakCleared >= 0) {
        audioRef.current?.peak()
        spawnMeadowBurst(
          e.anims,
          srcRect.x + srcRect.w * 0.5,
          srcRect.y + srcRect.h * 0.5,
          20,
          true,
          nowPerf,
          e.reduced,
        )
        spawnMeadowFloat(e.anims, srcRect.x + srcRect.w * 0.5, srcRect.y + 18, 'PEAK +500!', 'peak', nowPerf)
        showToast('Peak Cleared! +500 Bonus')
        setLiveStatus(`Peak cleared for +500 bonus! Score ${st.score}.`)
      } else {
        setLiveStatus(`Played ${res.card.code} for +${res.points} points. Streak ×${res.streak}.`)
      }

      if (e.kbActive) {
        const playable = getPlayableSlots(st)
        const exposed = getExposedSlots(st.tableau)
        e.kbSlot = playable.length > 0 ? playable[0] : exposed.length > 0 ? exposed[0] : -1
      }

      syncHud()
      scheduleAnimRef.current()

      if (res.won) {
        audioRef.current?.win()
        sendHit('meadow-peaks', 'finish')
        persistActiveElapsed()
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          const latest = engRef.current.state
          if (latest?.won) {
            setToast('')
            setUtcCountdown(formatUtcCountdown())
            setCopyStatus('idle')
            setShowInfo(false)
            setShowStuck(false)
            setShowScorecard(true)
            setLiveStatus(`All three peaks cleared! Final score ${latest.score}.`)
          }
        }, e.reduced ? 30 : 280)
      } else if (res.lost) {
        audioRef.current?.blocked()
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          const latest = engRef.current.state
          if (latest?.lost) {
            setToast('')
            setShowInfo(false)
            setShowStuck(true)
            setLiveStatus('Out of moves. Activate Wild Blossom, Undo, or Restart.')
          }
        }, e.reduced ? 30 : 200)
      }
    },
    [persistActiveElapsed, showInfo, showScorecard, showStuck, showToast, syncHud],
  )

  const handleDrawStock = useCallback(() => {
    if (showScorecard || showStuck || showInfo) return
    const e = engRef.current
    const st = e.state
    if (!st || st.won || st.lost) return

    const res = stateDrawStock(st)
    if (!res) return
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()

    if (res.blocked) {
      audioRef.current?.blocked()
      if (res.reason === 'wild_active') {
        showToast('Wild Blossom active — play any exposed card!')
      } else {
        showToast('Stock pile is empty')
      }
      return
    }

    if (!e.sessionStarted) {
      e.sessionStarted = true
      sendHit('meadow-peaks', 'play')
    }

    audioRef.current?.draw()
    if (!e.reduced) {
      const sr = e.layout.stockRect
      const wr = e.layout.wasteRect
      e.anims.glides.push({
        slot: -1,
        card: res.card,
        sx: sr.x,
        sy: sr.y,
        sw: sr.w,
        sh: sr.h,
        tx: wr.x,
        ty: wr.y,
        tw: wr.w,
        th: wr.h,
        t0: nowPerf,
        dur: 155,
      })
    }

    setLiveStatus(`Drew ${res.card.code}. ${res.stockLeft} stock cards remaining.`)
    syncHud()
    scheduleAnimRef.current()

    if (res.lost) {
      audioRef.current?.blocked()
      window.clearTimeout(modalTimerRef.current)
      modalTimerRef.current = window.setTimeout(() => {
        const latest = engRef.current.state
        if (latest?.lost) {
          setToast('')
          setShowInfo(false)
          setShowStuck(true)
          setLiveStatus('Out of moves. Activate Wild Blossom, Undo, or Restart.')
        }
      }, e.reduced ? 30 : 190)
    }
  }, [showInfo, showScorecard, showStuck, showToast, syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const st = e.state
    if (!st || st.won) return
    const res = stateUndo(st)
    if (!res) return
    e.anims.glides = e.anims.glides.filter((g) => g.slot !== res.slot)
    setShowStuck(false)
    audioRef.current?.undo()
    showToast(res.wildOnWaste ? 'Undone — Wild Blossom preserved!' : 'Last move undone')
    setLiveStatus(res.wildOnWaste ? 'Move undone. Wild Blossom preserved.' : 'Last move undone.')
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleWildBlossom = useCallback(() => {
    const e = engRef.current
    const st = e.state
    if (!st || st.won || st.wildUnlocked) return
    const res = stateActivateWild(st)
    if (!res) return

    if (!e.sessionStarted) {
      e.sessionStarted = true
      sendHit('meadow-peaks', 'play')
    }

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const wr = e.layout.wasteRect
    spawnMeadowBurst(e.anims, wr.x + wr.w * 0.5, wr.y + wr.h * 0.5, 18, true, nowPerf, e.reduced)
    setShowStuck(false)
    audioRef.current?.wild()
    showToast('Wild Blossom active — play ANY exposed card!')
    setLiveStatus('Wild Blossom activated. Any exposed card can now be played.')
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
    e.hoverSlot = -1
    e.hoverStock = false
    e.kbSlot = -1
    clearAnims()
    e.layout = computeMeadowLayout(e.stageW, e.stageH)
    setShowScorecard(false)
    setShowStuck(false)
    setCopyStatus('idle')
    audioRef.current?.undo()
    showToast('Deal restarted')
    setLiveStatus('Deal restarted.')
    syncHud()
    scheduleAnimRef.current()
  }, [clearAnims, persistActiveElapsed, showToast, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.undo()
      if (!showScorecard && !showStuck && !showInfo) {
        showToast(next ? 'Audio muted' : 'Audio enabled')
      }
      return next
    })
  }, [showInfo, showScorecard, showStuck, showToast])

  // Client-only UTC bootstrap (zero custom browser storage keys)
  useEffect(() => {
    const dayKey = getUtcDayKey()
    const e = engRef.current
    e.dayKey = dayKey
    e.mode = 'daily'
    e.dailyState = createDealState(generateDailyDeal(dayKey))
    e.dailyElapsedSec = 0
    e.state = e.dailyState
    e.elapsedSec = 0
    e.startMs = Date.now()
    audioRef.current = createMeadowHarpAudio()
    setUtcCountdown(formatUtcCountdown())
    e.layout = computeMeadowLayout(e.stageW, e.stageH)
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

  // Elapsed timer tick (paused during modals / win / stuck)
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return
    const id = window.setInterval(() => {
      const e = engRef.current
      const st = e.state
      if (!st || st.won || st.lost || showScorecard || showStuck || showInfo) {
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
  }, [ready, showInfo, showScorecard, showStuck, syncHud])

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

  // High-DPI canvas resize + Wave 14 render loop (rAF scheduled BEFORE renderFrame(now))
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
      const { needsMore } = drawMeadowPeaksStage({
        ctx,
        layout: e.layout,
        dpr,
        now,
        state: st,
        hoverSlot: e.hoverSlot,
        hoverStock: e.hoverStock,
        kbActive: e.kbActive,
        kbSlot: e.kbSlot,
        reduced: e.reduced,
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
      const h = Math.max(280, Math.floor(rect.height))
      cvs.width = Math.floor(w * dpr)
      cvs.height = Math.floor(h * dpr)
      e.stageW = w
      e.stageH = h
      e.layout = computeMeadowLayout(w, h)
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

  // Keyboard navigation (Arrow keys / Tab across exposed cards + Space/Enter play + D draw + W Wild + Z Undo + R Restart + M Mute + Esc)
  // with strict activeElement focus isolation
  useEffect(() => {
    const getSortedExposed = (st: MeadowPeaksState): number[] => {
      const exposed = getExposedSlots(st.tableau)
      exposed.sort((a, b) => SLOTS[a].x - SLOTS[b].x || SLOTS[b].row - SLOTS[a].row)
      return exposed
    }

    const cycleKeyboardSlot = (dir: 'next' | 'prev' | 'up' | 'down'): boolean => {
      const e = engRef.current
      const st = e.state
      if (!st) return false
      const exposed = getSortedExposed(st)
      if (exposed.length === 0) {
        e.kbSlot = -1
        return false
      }
      e.kbActive = true
      const curIdx = exposed.indexOf(e.kbSlot)
      if (curIdx < 0) {
        const playable = getPlayableSlots(st)
        e.kbSlot =
          playable.length > 0
            ? playable[0]
            : dir === 'prev'
              ? exposed[exposed.length - 1]
              : exposed[0]
        scheduleAnimRef.current()
        return true
      }
      if (dir === 'next') {
        e.kbSlot = exposed[(curIdx + 1) % exposed.length]
      } else if (dir === 'prev') {
        e.kbSlot = exposed[(curIdx - 1 + exposed.length) % exposed.length]
      } else {
        const curRect = e.layout.slotRects[e.kbSlot]
        const wantUp = dir === 'up'
        let bestId = -1
        let bestDist = Infinity
        for (let i = 0; i < exposed.length; i++) {
          const cand = exposed[i]
          if (cand === e.kbSlot) continue
          const r = e.layout.slotRects[cand]
          const dy = r.y - curRect.y
          if (wantUp ? dy < -8 : dy > 8) {
            const d = Math.hypot((r.x - curRect.x) * 1.35, dy)
            if (d < bestDist) {
              bestDist = d
              bestId = cand
            }
          }
        }
        e.kbSlot =
          bestId >= 0
            ? bestId
            : exposed[(curIdx + (wantUp ? exposed.length - 1 : 1)) % exposed.length]
      }
      scheduleAnimRef.current()
      return true
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      // Escape closes ANY modal cleanly — even when read-only share fallback textarea is focused!
      if (ev.key === 'Escape') {
        if (showScorecard || showStuck || showInfo) {
          ev.preventDefault()
          setShowScorecard(false)
          setShowStuck(false)
          setShowInfo(false)
          return
        }
        const e = engRef.current
        if (e.kbActive) {
          ev.preventDefault()
          e.kbActive = false
          e.kbSlot = -1
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showStuck || showInfo) return

      const e = engRef.current
      const st = e.state
      if (!st) return

      if ((ev.key === 'm' || ev.key === 'M') && !ev.ctrlKey && !ev.metaKey) {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          toggleMute()
        }
        return
      }

      if ((ev.key === 'd' || ev.key === 'D') && !ev.ctrlKey && !ev.metaKey) {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleDrawStock()
        }
        return
      }

      if ((ev.key === 'w' || ev.key === 'W') && !ev.ctrlKey && !ev.metaKey) {
        if (!isFocusedInteractiveControl(canvasRef.current)) {
          ev.preventDefault()
          handleWildBlossom()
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

      // Tab cycling exposed cards when canvas is focused (releases cleanly at boundaries -> no focus trap)
      if (ev.key === 'Tab' && document.activeElement === canvasRef.current) {
        const exposed = getSortedExposed(st)
        if (exposed.length > 0) {
          const curIdx = exposed.indexOf(e.kbSlot)
          if (!ev.shiftKey) {
            if (curIdx < exposed.length - 1) {
              ev.preventDefault()
              e.kbActive = true
              e.kbSlot = exposed[curIdx + 1]
              scheduleAnimRef.current()
              return
            }
          } else if (curIdx > 0) {
            ev.preventDefault()
            e.kbActive = true
            e.kbSlot = exposed[curIdx - 1]
            scheduleAnimRef.current()
            return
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
        cycleKeyboardSlot(dir)
        return
      }

      if (ev.key === 'Enter' || ev.key === ' ') {
        // Strict activeElement isolation: never hijack Enter/Space on focused buttons/links/inputs
        if (isFocusedInteractiveControl(canvasRef.current)) return
        if (e.kbActive && e.kbSlot >= 0) {
          ev.preventDefault()
          handlePlaySlot(e.kbSlot)
        } else if (document.activeElement === canvasRef.current) {
          ev.preventDefault()
          cycleKeyboardSlot('next')
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    handleDrawStock,
    handlePlaySlot,
    handleRestart,
    handleUndo,
    handleWildBlossom,
    showInfo,
    showScorecard,
    showStuck,
    toggleMute,
  ])

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const cvs = canvasRef.current
    const e = engRef.current
    if (!cvs || !e.state) return
    const rect = cvs.getBoundingClientRect()
    const hit = hitTestMeadowBoard(e.layout, e.state, ev.clientX - rect.left, ev.clientY - rect.top)
    const nextSlot = hit.kind === 'slot' ? hit.slot : -1
    const nextStock =
      hit.kind === 'stock' && e.state.stock.length > 0 && !e.state.wildOnWaste
    if (nextSlot !== e.hoverSlot || nextStock !== e.hoverStock) {
      e.hoverSlot = nextSlot
      e.hoverStock = nextStock
      const clickable =
        nextStock || (nextSlot >= 0 && isSlotExposed(nextSlot, e.state.tableau))
      cvs.style.cursor = clickable ? 'pointer' : 'default'
      scheduleAnimRef.current()
    }
  }

  const handleStagePointerLeave = () => {
    const e = engRef.current
    if (e.hoverSlot !== -1 || e.hoverStock) {
      e.hoverSlot = -1
      e.hoverStock = false
      scheduleAnimRef.current()
    }
  }

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (showScorecard || showStuck || showInfo) return
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return
    const cvs = canvasRef.current
    const e = engRef.current
    if (!cvs || !e.state) return
    const rect = cvs.getBoundingClientRect()
    const hit = hitTestMeadowBoard(e.layout, e.state, ev.clientX - rect.left, ev.clientY - rect.top)
    if (hit.kind === 'stock') {
      ev.preventDefault()
      e.kbActive = false
      handleDrawStock()
    } else if (hit.kind === 'slot') {
      ev.preventDefault()
      e.kbActive = false
      handlePlaySlot(hit.slot)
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
      sendHit('meadow-peaks', 'share_copy')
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
        data-testid="meadow-peaks-root"
        data-meadow-peaks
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
      data-testid="meadow-peaks-root"
      data-meadow-peaks
      data-mode={hud.mode}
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
            data-testid="meadow-peaks-mode-daily"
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
            data-testid="meadow-peaks-mode-campaign"
            className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'campaign'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            PEAKS
          </button>
        </div>

        {hud.mode === 'campaign' ? (
          <div className="flex shrink-0 items-center gap-1" aria-label="Campaign peak navigation">
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level - 1)}
              disabled={hud.level <= 1}
              aria-label="Previous peak"
              data-testid="meadow-peaks-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next peak"
              data-testid="meadow-peaks-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="meadow-peaks-tag"
          >
            #{hud.dayNumber}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowScorecard(false)
              setShowStuck(false)
              setShowInfo((v) => !v)
            }}
            aria-label="How to play Meadow Peaks"
            aria-expanded={showInfo}
            data-testid="meadow-peaks-info"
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
            data-testid="meadow-peaks-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--mp-bd)] bg-[var(--mp-card)] px-2 text-[var(--mp-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="meadow-peaks-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.meadowName}`
            : `PEAK ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.meadowName}`}
        </span>

        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums sm:gap-2.5 sm:text-xs">
          <span className="flex items-baseline gap-0.5 font-extrabold">
            <span className="text-[9px] uppercase tracking-wider text-[var(--mp-soft)]">LEFT</span>
            <span data-testid="meadow-peaks-left">{hud.remaining}</span>
          </span>
          <span className="flex items-baseline gap-0.5 font-extrabold">
            <span className="text-[9px] uppercase tracking-wider text-[var(--mp-soft)]">PTS</span>
            <span data-testid="meadow-peaks-score">{hud.score}</span>
          </span>
          <span
            className={`font-extrabold ${hud.streak >= 3 ? 'text-[var(--mp-gold)]' : 'text-[var(--mp-soft)]'}`}
            data-testid="meadow-peaks-streak"
          >
            ×{hud.streak}
          </span>
          <span className="font-bold text-[var(--mp-soft)]" data-testid="meadow-peaks-time">
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Tri-Peaks Studio Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--mp-bg)] text-[var(--mp-ink)] sm:h-[472px]"
        data-testid="meadow-peaks-workspace"
      >
        {/* 28-Card 3-Peak Pyramid + Peak/Streak Ribbon + Stock/Waste Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Meadow Peaks Botanical Tri-Peaks Solitaire board. Tap exposed face-up cards one rank above or below the waste card including Ace-King wrap, tap the stock pile to draw, or use Arrow keys or Tab with Space or Enter, D to draw, W for Wild Blossom, Z to undo, and R to restart."
            onPointerMove={handleStagePointerMove}
            onPointerLeave={handleStagePointerLeave}
            onPointerDown={handleStagePointerDown}
            data-testid="meadow-peaks-canvas"
            className="block h-full w-full cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mp-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showStuck && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="meadow-peaks-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--mp-gold)] bg-[var(--mp-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--mp-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Action Dock (fixed 58px mobile / 62px desktop, all >= 44px touch targets) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-4 gap-1 border-t border-[var(--mp-bd)] bg-[var(--mp-bg2)] px-1.5 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Board actions"
          data-testid="meadow-peaks-dock"
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={hud.undoCount === 0 || hud.won}
            title="Undo last move (Z)"
            data-testid="meadow-peaks-undo"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--mp-ink)] transition-colors hover:bg-[var(--mp-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)] sm:gap-1 sm:text-xs"
          >
            <span>↩ Undo</span>
          </button>

          <button
            type="button"
            onClick={handleDrawStock}
            disabled={hud.won || hud.lost || hud.stockCount === 0 || hud.wildOnWaste}
            title="Draw from Stock (D)"
            data-testid="meadow-peaks-draw"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--mp-ink)] transition-colors hover:bg-[var(--mp-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)] sm:gap-1 sm:text-xs"
          >
            <span>Draw</span>
            <span
              className="rounded-full bg-[var(--mp-bg2)] px-1 py-0.5 text-[9.5px] font-bold tabular-nums text-[var(--mp-soft)]"
              data-testid="meadow-peaks-stock-badge"
            >
              {hud.stockCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleWildBlossom}
            disabled={hud.won || hud.wildUnlocked}
            title="Wild Blossom Card (W, 1× per deal)"
            data-testid="meadow-peaks-wild"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--mp-gold-bd)] bg-[var(--mp-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--mp-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)] sm:gap-1 sm:text-xs"
          >
            <span>✿ Wild</span>
            <span
              className="rounded-full bg-[var(--mp-card)]/75 px-1 py-0.5 text-[9.5px] font-bold text-[var(--mp-gold-lo)]"
              data-testid="meadow-peaks-wild-badge"
            >
              {hud.wildOnWaste ? 'ON' : hud.wildUnlocked ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            title="Restart deal (R)"
            data-testid="meadow-peaks-restart"
            className="inline-flex min-h-11 items-center justify-center gap-0.5 rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-card)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--mp-ink)] transition-colors hover:bg-[var(--mp-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)] sm:gap-1 sm:text-xs"
          >
            <span>↻ Reset</span>
          </button>
        </div>

        {/* Inline Compact Win Scorecard Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-peaks-win-title"
            data-testid="meadow-peaks-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--mp-card)] p-3 text-[var(--mp-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--mp-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `CAMPAIGN PEAK ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.meadowName}`}
                </p>
                <h2 id="meadow-peaks-win-title" className="font-display text-base leading-tight font-extrabold">
                  {hud.mode === 'daily' ? `Daily #${hud.dayNumber} Cleared!` : `Peak ${hud.level} Cleared!`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close summary"
                data-testid="meadow-peaks-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--mp-frame2)] bg-[var(--mp-bg)] text-base font-bold text-[var(--mp-ink)] hover:bg-[var(--mp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--mp-gold-bd)] bg-[var(--mp-gold-bg)] px-3 py-1.5 font-mono text-sm font-extrabold text-[var(--mp-gold-lo)]">
              <span>
                {hud.medal.icon} {hud.medal.tier} Medal
              </span>
              <span className="text-[11px]">
                {hud.wildUnlocked ? 'Wild Blossom Clear' : 'Pure Clear'} · Par {hud.parScore.toLocaleString('en-US')}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--mp-soft)]">Score</p>
                <p className="text-base font-black tabular-nums" data-testid="meadow-peaks-final-score">
                  {hud.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--mp-soft)]">Best Streak</p>
                <p className="text-base font-black tabular-nums">×{Math.max(1, hud.maxStreak)}</p>
              </div>
              <div className="rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--mp-soft)]">Stock Left</p>
                <p className="text-base font-black tabular-nums">+{hud.stockCount}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="meadow-peaks-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--mp-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mp-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="meadow-peaks-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Meadow Peaks result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--mp-gold)] bg-[var(--mp-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--mp-ink)] select-text"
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
                  data-testid="meadow-peaks-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--mp-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY PEAKS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `PEAK ${hud.level + 1} →`
                      : 'DAILY PEAK →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="meadow-peaks-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--mp-frame2)] bg-[var(--mp-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mp-ink)] hover:bg-[var(--mp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Out-of-Moves / Wild Blossom Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showStuck && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-peaks-stuck-title"
            data-testid="meadow-peaks-stuck-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--mp-card)] p-3.5 text-[var(--mp-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 id="meadow-peaks-stuck-title" className="font-display text-lg font-extrabold">
                  {hud.wildUnlocked ? 'No Moves Left' : 'Out of Moves — Wild Ready!'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowStuck(false)}
                  aria-label="Close out of moves dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--mp-frame2)] bg-[var(--mp-bg)] text-base font-bold text-[var(--mp-ink)] hover:bg-[var(--mp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--mp-soft)]">
                {hud.wildUnlocked
                  ? 'The stock pile is empty, no exposed card matches ±1, and Wild Blossom was already used on this deal. Step back with Undo or restart this peak.'
                  : 'The stock pile is empty and no exposed card matches ±1. Activate your 1× Wild Blossom to play any exposed card while keeping your streak alive!'}
              </p>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.wildUnlocked && (
                <button
                  type="button"
                  onClick={handleWildBlossom}
                  data-testid="meadow-peaks-modal-wild"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--mp-gold-bd)] bg-[var(--mp-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mp-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
                >
                  ✿ ACTIVATE WILD BLOSSOM (PLAY ANY CARD)
                </button>
              )}
              {hud.undoCount > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  data-testid="meadow-peaks-modal-undo"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--mp-bd)] bg-[var(--mp-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mp-ink)] hover:bg-[var(--mp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
                >
                  ↩ UNDO LAST MOVE
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                data-testid="meadow-peaks-modal-restart"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--mp-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-ink)]"
              >
                ↻ TRY DEAL AGAIN
              </button>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Info Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-peaks-info-title"
            data-testid="meadow-peaks-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--mp-card)] p-3 text-[var(--mp-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="meadow-peaks-info-title" className="font-mono text-sm font-extrabold tracking-wide">
                HOW TO PLAY · MEADOW PEAKS
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close guide"
                data-testid="meadow-peaks-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--mp-frame2)] bg-[var(--mp-bg)] text-base font-bold text-[var(--mp-ink)] hover:bg-[var(--mp-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--mp-soft)]">
              <p className="rounded-lg border border-[var(--mp-bd)] bg-[var(--mp-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--mp-ink)]">CLEAR ALL 3 PEAKS (±1 WRAP)</strong> — Tap any
                exposed face-up card 1 rank higher or lower than the active Waste card. Ranks wrap continuously:{' '}
                <strong className="font-mono text-[var(--mp-ink)]">A matches 2 or K</strong>, and{' '}
                <strong className="font-mono text-[var(--mp-ink)]">K matches Q or A</strong>.
              </p>
              <p className="rounded-lg border border-[var(--mp-bd)] bg-[var(--mp-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--mp-ink)]">STREAKS, PEAKS &amp; WILD BLOSSOM</strong> — Chain
                plays without drawing stock for <strong className="font-mono text-[var(--mp-ink)]">+100, +200, +300…</strong>{' '}
                per card, <strong className="font-mono text-[var(--mp-ink)]">+500</strong> per cleared peak tip, and{' '}
                <strong className="font-mono text-[var(--mp-ink)]">+1,000 + 150/stock</strong> on full clear. Each
                deal includes 1× <strong className="font-mono text-[var(--mp-ink)]">Wild Blossom</strong> (strictly
                preserved across Undo).
              </p>
              <p className="rounded-lg border border-[var(--mp-bd)] bg-[var(--mp-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--mp-ink)]">KEYBOARD CONTROLS</strong> — Cycle exposed cards with{' '}
                <strong className="font-mono text-[var(--mp-ink)]">Arrow keys</strong> or{' '}
                <strong className="font-mono text-[var(--mp-ink)]">Tab</strong>, play with{' '}
                <strong className="font-mono text-[var(--mp-ink)]">Space/Enter</strong>, press{' '}
                <strong className="font-mono text-[var(--mp-ink)]">D</strong> to draw,{' '}
                <strong className="font-mono text-[var(--mp-ink)]">W</strong> for Wild,{' '}
                <strong className="font-mono text-[var(--mp-ink)]">Z</strong> to undo,{' '}
                <strong className="font-mono text-[var(--mp-ink)]">R</strong> to restart,{' '}
                <strong className="font-mono text-[var(--mp-ink)]">M</strong> to mute, and{' '}
                <strong className="font-mono text-[var(--mp-ink)]">Esc</strong> to close dialogs.
              </p>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1 font-mono text-[10px] font-bold text-[var(--mp-ink)]">
              {SUITS.map((s) => (
                <div
                  key={s.id}
                  className="truncate rounded-md border border-[var(--mp-bd)] bg-[var(--mp-bg)] px-1.5 py-1 text-center"
                >
                  {s.sym} {s.name}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--mp-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mp-ink)]"
            >
              START PLAYING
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
