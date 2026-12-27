'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  SUITS,
  TABLEAU_COLS,
  buildShareText,
  canAutoComplete,
  canExecuteMove,
  cardLabel,
  computeRating,
  createGameState,
  createRunTimer,
  findBestMove,
  findSmartDestination,
  formatHintText,
  formatTime,
  foundationTotal,
  getCampaignConfig,
  getDailyConfig,
  getSourceCards,
  getUtcDayKey,
  runStartIndex,
  stateApplyGoldenPocketRescue,
  stateDrawStock,
  stateExecuteMove,
  stateUndo,
  stepAutoComplete,
  updateRunTimer,
  type DrawCount,
  type HintDescriptor,
  type KlondikeMode,
  type KlondikeState,
  type MoveDest,
  type MoveSource,
  type RatingInfo,
  type RunTimer,
  type SuitIndex,
} from '@/lib/games/cloverKlondike'
import {
  computeKlondikeLayout,
  drawKlondikeStage,
  findDropDestination,
  getSlotRect,
  hitTestKlondikeStage,
  spawnKlondikeParticles,
  spawnKlondikeWinWaterfall,
  type CursorSlot,
  type DragState,
  type KlondikeAnimStore,
  type KlondikeLayout,
  type SlotRect,
} from '@/lib/games/cloverKlondikeCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const HARP_SCALE = [
  392, 440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51,
]
const WIN_COLORS = ['#fde078', '#52c484', '#e87a90', '#fffef7'] as const
const GOLD_COLORS = ['#fde078', '#d4931d', '#52c484', '#fffef7'] as const

interface CloverKlondikeAudio {
  flick: (pitch?: number) => void
  draw: (count?: number) => void
  foundation: (rank: number, delay?: number) => void
  bad: () => void
  undo: () => void
  gold: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createCloverKlondikeAudio(): CloverKlondikeAudio {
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
    flick(pitch = 960) {
      tone(pitch, pitch * 0.44, 0.034, 0.048, 0, 'triangle')
      tone(1640, 600, 0.02, 0.02, 0, 'sine')
    },
    draw(count = 1) {
      for (let i = 0; i < count; i++) {
        tone(820 + i * 65, 440, 0.028, 0.036, i * 0.035, 'triangle')
      }
    },
    foundation(rank: number, delay = 0) {
      const f = HARP_SCALE[Math.max(0, Math.min(HARP_SCALE.length - 1, (rank || 1) - 1))]
      tone(f, f * 1.008, 0.24, 0.064, delay, 'sine')
      tone(f * 1.5, f * 1.51, 0.18, 0.03, delay + 0.025, 'triangle')
    },
    bad() {
      tone(230, 165, 0.09, 0.048, 0, 'triangle')
    },
    undo() {
      tone(430, 310, 0.075, 0.042, 0, 'sine')
    },
    gold() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
        tone(f, f * 1.01, 0.26, 0.06, i * 0.048, 'triangle'),
      )
    },
    win() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) =>
        tone(f, f * 1.01, 0.38, 0.068, i * 0.06, 'sine'),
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

function serializeSource(src: MoveSource | null): string {
  if (!src) return ''
  if (src.type === 'waste') return 'waste'
  if (src.type === 'pocket') return 'pocket'
  return `col:${src.col}:${src.cardIndex ?? -1}`
}

function serializeHint(hint: HintDescriptor | null): string {
  if (!hint) return ''
  if (hint.type === 'draw' || hint.type === 'recycle') return hint.type
  const dst =
    hint.dst.type === 'foundation'
      ? `fnd:${hint.dst.index ?? 0}`
      : hint.dst.type === 'pocket'
        ? 'pocket'
        : `col:${hint.dst.col}`
  return `${serializeSource(hint.src)}->${dst}`
}

interface BoardEntry {
  state: KlondikeState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: KlondikeMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly tierName: string
  readonly title: string
  readonly drawCount: DrawCount
  readonly par: number
  readonly foundCount: number
  readonly stockCount: number
  readonly wasteCount: number
  readonly moves: number
  readonly recycles: number
  readonly score: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly pocketEnabled: boolean
  readonly canAutoComp: boolean
  readonly autoRunning: boolean
  readonly fourColor: boolean
  readonly won: boolean
  readonly cursorKey: string
  readonly selectedKey: string
  readonly hintKey: string
  readonly rating: RatingInfo
  readonly shareText: string
}

function buildHudSnapshot(
  st: KlondikeState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  fourColor: boolean,
  autoRunning: boolean,
  cursor: CursorSlot,
  selected: MoveSource | null,
  hint: HintDescriptor | null,
): HudSnapshot {
  const rating = computeRating(st, elapsedSec)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    tierName: st.config.tierName,
    title: st.config.title,
    drawCount: st.drawCount,
    par: st.config.par,
    foundCount: foundationTotal(st.foundations),
    stockCount: st.stock.length,
    wasteCount: st.waste.length,
    moves: st.moves,
    recycles: st.recycles,
    score: st.score,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    pocketEnabled: st.pocketEnabled,
    canAutoComp: !st.won && !autoRunning && canAutoComplete(st),
    autoRunning,
    fourColor,
    won: st.won,
    cursorKey: `${cursor.zone}:${cursor.index}`,
    selectedKey: serializeSource(selected),
    hintKey: serializeHint(hint),
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
  }
}

export function GameCloverKlondike() {
  const { reduced: reducedMotion } = useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageWrapRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<CloverKlondikeAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const autoTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  // Pure in-memory session cache (zero custom browser storage keys)
  const campaignCacheRef = useRef<Map<number, BoardEntry>>(new Map())
  const dailyCacheRef = useRef<Map<string, BoardEntry>>(new Map())

  const engRef = useRef<{
    mode: KlondikeMode
    dayKey: string
    campaignLevel: number
    activeEntry: BoardEntry | null
    layout: KlondikeLayout | null
    stageW: number
    stageH: number
    dpr: number
    fourColor: boolean
    autoRunning: boolean
    selected: MoveSource | null
    cursor: CursorSlot
    cursorVisible: boolean
    hint: HintDescriptor | null
    hintUntil: number
    drag: DragState | null
    elapsedSec: number
    reduced: boolean
    modalOpen: boolean
    runToken: number
    rafId: number
    lastRafNow: number
    anims: KlondikeAnimStore
  }>({
    mode: 'daily',
    dayKey: '2026-12-27',
    campaignLevel: 1,
    activeEntry: null,
    layout: null,
    stageW: 640,
    stageH: 390,
    dpr: 1,
    fourColor: true,
    autoRunning: false,
    selected: null,
    cursor: { zone: 'tab', index: 0 },
    cursorVisible: false,
    hint: null,
    hintUntil: 0,
    drag: null,
    elapsedSec: 0,
    reduced: false,
    modalOpen: false,
    runToken: 0,
    rafId: 0,
    lastRafNow: 0,
    anims: {
      shakeCardId: -1,
      shakeT0: 0,
      flights: [],
      rings: [],
      particles: [],
      popups: [],
      winCards: [],
    },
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
    a.shakeCardId = -1
    a.shakeT0 = 0
    a.flights.length = 0
    a.rings.length = 0
    a.particles.length = 0
    a.popups.length = 0
    a.winCards.length = 0
  }, [])

  const stopAutoComplete = useCallback(() => {
    engRef.current.autoRunning = false
    window.clearTimeout(autoTimerRef.current)
    autoTimerRef.current = 0
  }, [])

  const isTimerActive = useCallback((): boolean => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.started || entry.state.won || e.modalOpen) return false
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false
    return true
  }, [])

  const syncLayout = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry) return
    e.layout = computeKlondikeLayout(e.stageW, e.stageH, entry.state)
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
        e.fourColor,
        e.autoRunning,
        e.cursor,
        e.selected,
        e.hint,
      ),
    )
  }, [])

  useEffect(() => {
    const e = engRef.current
    e.reduced = reducedMotion
    if (reducedMotion) {
      clearAnims()
      scheduleAnimRef.current()
    }
  }, [clearAnims, reducedMotion])

  const setInfoModalOpen = useCallback(
    (open: boolean) => {
      const e = engRef.current
      if (e.activeEntry) {
        e.elapsedSec = updateRunTimer(e.activeEntry.timer, Date.now(), open ? false : isTimerActive())
      }
      e.modalOpen = open || showScorecard
      setShowInfo(open)
      syncHud()
    },
    [isTimerActive, showScorecard, syncHud],
  )

  const toggleInfoModal = useCallback(() => {
    setInfoModalOpen(!showInfo)
  }, [setInfoModalOpen, showInfo])

  const loadBoard = useCallback(
    (mode: KlondikeMode, level?: number, forceReset = false) => {
      stopAutoComplete()
      window.clearTimeout(modalTimerRef.current)
      window.clearTimeout(toastTimerRef.current)
      const e = engRef.current
      if (e.activeEntry) {
        updateRunTimer(e.activeEntry.timer, Date.now(), false)
      }
      e.runToken++
      e.mode = mode
      e.selected = null
      e.hint = null
      e.hintUntil = 0
      e.drag = null
      e.cursor = { zone: 'tab', index: 0 }
      e.modalOpen = false
      clearAnims()
      setToast('')
      setShowScorecard(false)
      setShowInfo(false)
      setCopyStatus('idle')

      let entry: BoardEntry | undefined
      if (mode === 'campaign') {
        const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, level ?? e.campaignLevel))
        e.campaignLevel = lvl
        if (!forceReset) entry = campaignCacheRef.current.get(lvl)
        if (!entry) {
          entry = {
            state: createGameState(getCampaignConfig(lvl)),
            timer: createRunTimer(Date.now()),
            started: false,
          }
          campaignCacheRef.current.set(lvl, entry)
        }
      } else {
        const dk = e.dayKey || getUtcDayKey()
        if (!forceReset) entry = dailyCacheRef.current.get(dk)
        if (!entry) {
          entry = {
            state: createGameState(getDailyConfig(dk)),
            timer: createRunTimer(Date.now()),
            started: false,
          }
          dailyCacheRef.current.set(dk, entry)
        }
      }

      e.activeEntry = entry
      e.elapsedSec = Math.floor(entry.timer.elapsedMs / 1000)
      syncLayout()
      syncHud()
      scheduleAnimRef.current()
    },
    [clearAnims, stopAutoComplete, syncHud, syncLayout],
  )

  const ensureStarted = useCallback(() => {
    const entry = engRef.current.activeEntry
    if (!entry || entry.started) return
    entry.started = true
    updateRunTimer(entry.timer, Date.now(), true)
    sendHit('clover-klondike', 'play_start')
  }, [])

  const triggerWinFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.won) return
    stopAutoComplete()
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    audioRef.current?.win()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (e.layout && !e.reduced) {
      spawnKlondikeWinWaterfall(e.anims, e.layout, now, e.reduced)
      spawnKlondikeParticles(e.anims, e.stageW * 0.5, e.stageH * 0.3, 24, WIN_COLORS, now, e.reduced)
    }
    sendHit('clover-klondike', entry.state.mode === 'daily' ? 'daily_win' : 'campaign_win')
    syncHud()
    scheduleAnimRef.current()

    const tok = e.runToken
    window.clearTimeout(modalTimerRef.current)
    modalTimerRef.current = window.setTimeout(
      () => {
        if (tok !== engRef.current.runToken || !engRef.current.activeEntry?.state.won) return
        engRef.current.modalOpen = true
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
        syncHud()
      },
      e.reduced ? 40 : 420,
    )
  }, [stopAutoComplete, syncHud])

  const performMove = useCallback(
    (src: MoveSource, dst: MoveDest, fromDrag = false): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || e.modalOpen) return false
      const st = entry.state

      // Capture pre-move card rects for smooth flights when motion is allowed
      const startRects = new Map<number, SlotRect>()
      if (e.layout && !e.reduced) {
        if (src.type === 'waste' && st.waste.length > 0) {
          const r = getSlotRect(e.layout, st, { type: 'waste' })
          if (r) startRects.set(st.waste[st.waste.length - 1].id, r)
        } else if (src.type === 'pocket' && st.pocketCard) {
          const r = getSlotRect(e.layout, st, { type: 'pocket' })
          if (r) startRects.set(st.pocketCard.id, r)
        } else if (src.type === 'tableau') {
          const col = st.tableau[src.col]
          const i0 = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
          for (let i = i0; i < col.length; i++) {
            const r = getSlotRect(e.layout, st, { type: 'tableau', col: src.col, cardIndex: i })
            if (r) startRects.set(col[i].id, r)
          }
        }
      }

      ensureStarted()
      const res = stateExecuteMove(st, src, dst, false)
      if (!res.moved || !res.cards) return false

      e.selected = null
      e.hint = null
      e.hintUntil = 0
      syncLayout()
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()

      if (e.layout && !e.reduced && !fromDrag) {
        res.cards.forEach((cd, i) => {
          const r0 = startRects.get(cd.id)
          const r1 =
            dst.type === 'foundation'
              ? getSlotRect(e.layout!, st, { type: 'foundation', index: cd.suit })
              : dst.type === 'pocket'
                ? getSlotRect(e.layout!, st, { type: 'pocket' })
                : getSlotRect(e.layout!, st, {
                    type: 'tableau',
                    col: dst.col,
                    cardIndex: Math.max(0, st.tableau[dst.col].length - res.cards!.length + i),
                  })
          if (r0 && r1) {
            e.anims.flights.push({
              card: cd,
              x0: r0.x,
              y0: r0.y,
              w0: r0.w,
              h0: r0.h,
              x1: r1.x,
              y1: r1.y,
              w1: r1.w,
              h1: r1.h,
              t0: now,
              dur: 155,
            })
          }
        })
        ;(res.autoMoves ?? []).forEach((am, i) => {
          const r0 =
            am.from.type === 'pocket'
              ? getSlotRect(e.layout!, st, { type: 'pocket' })
              : getSlotRect(e.layout!, st, {
                  type: 'tableau',
                  col: am.from.col,
                  cardIndex: Math.min(am.from.cardIndex, Math.max(0, st.tableau[am.from.col].length)),
                })
          const r1 = getSlotRect(e.layout!, st, { type: 'foundation', index: am.to.index })
          if (r0 && r1) {
            e.anims.flights.push({
              card: am.card,
              x0: r0.x,
              y0: r0.y,
              w0: r0.w,
              h0: r0.h,
              x1: r1.x,
              y1: r1.y,
              w1: r1.w,
              h1: r1.h,
              t0: now + 65 + i * 50,
              dur: 165,
            })
          }
        })
      }

      if (dst.type === 'foundation') {
        const fr = e.layout ? getSlotRect(e.layout, st, { type: 'foundation', index: res.cards[0].suit }) : null
        audioRef.current?.foundation(res.cards[0].rank, 0)
        if (fr && !e.reduced) {
          e.anims.rings.push({
            x: fr.x + fr.w / 2,
            y: fr.y + fr.h / 2,
            color: '#fde078',
            t0: now,
            dur: 340,
            r0: fr.w * 0.2,
            r1: fr.w * 0.78,
          })
          e.anims.popups.push({
            x: fr.x + fr.w / 2,
            y: fr.y + fr.h * 0.4,
            text: '+100',
            color: '#fde078',
            t0: now,
            dur: 680,
          })
        }
      } else {
        audioRef.current?.flick(940 + res.cards.length * 35)
      }

      ;(res.autoMoves ?? []).forEach((am, i) => {
        audioRef.current?.foundation(am.card.rank, 0.06 + i * 0.06)
      })

      syncHud()
      scheduleAnimRef.current()
      if (res.won) triggerWinFlow()
      return true
    },
    [ensureStarted, syncHud, syncLayout, triggerWinFlow],
  )

  const handleDraw = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    const st = entry.state
    ensureStarted()
    const res = stateDrawStock(st)
    if (res.action === 'empty') {
      audioRef.current?.bad()
      showToast('Stock and Waste are empty', 1600)
      return
    }
    e.selected = null
    e.hint = null
    e.hintUntil = 0
    syncLayout()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (res.action === 'draw') {
      audioRef.current?.draw(res.cards.length)
      if (e.layout && !e.reduced) {
        const sr = e.layout.stockRect
        const wb = e.layout.wasteBase
        const vis = st.drawCount === 3 ? Math.min(3, st.waste.length) : 1
        res.cards.forEach((cd, i) => {
          e.anims.flights.push({
            card: cd,
            x0: sr.x,
            y0: sr.y,
            w0: sr.w,
            h0: sr.h,
            x1: wb.x + Math.max(0, vis - res.cards.length + i) * e.layout!.fanStep,
            y1: wb.y,
            w1: wb.w,
            h1: wb.h,
            t0: now + i * 32,
            dur: 150,
          })
        })
      }
    } else if (res.action === 'recycle') {
      audioRef.current?.flick(760)
      showToast('Waste recycled back into Stock in exact order', 1800)
    }
    syncHud()
    scheduleAnimRef.current()
  }, [ensureStarted, showToast, syncHud, syncLayout])

  const handleAutoComplete = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.autoRunning || !canAutoComplete(entry.state)) return
    ensureStarted()
    e.autoRunning = true
    syncHud()
    const tok = e.runToken

    const step = () => {
      const cur = engRef.current
      if (tok !== cur.runToken || !cur.activeEntry || cur.activeEntry.state.won) {
        stopAutoComplete()
        syncHud()
        return
      }
      const act = stepAutoComplete(cur.activeEntry.state)
      if (!act) {
        stopAutoComplete()
        syncHud()
        return
      }
      if (act.type === 'draw') handleDraw()
      else performMove(act.src, act.dst, false)
      if (cur.activeEntry && !cur.activeEntry.state.won) {
        autoTimerRef.current = window.setTimeout(step, cur.reduced ? 15 : 65)
      } else {
        stopAutoComplete()
      }
    }
    step()
  }, [ensureStarted, handleDraw, performMove, stopAutoComplete, syncHud])

  const smartMoveSource = useCallback(
    (src: MoveSource): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || e.modalOpen) return false
      const dst = findSmartDestination(entry.state, src)
      if (!dst) {
        audioRef.current?.bad()
        const cards = getSourceCards(entry.state, src)
        if (cards && cards.length > 0 && !e.reduced) {
          e.anims.shakeCardId = cards[0].id
          e.anims.shakeT0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
          scheduleAnimRef.current()
        }
        const label = cards && cards.length > 0 ? cardLabel(cards[0]) : 'Card'
        showToast(`No smart move for ${label} — try Stock (D) or Hint (H)`, 1800)
        return false
      }
      return performMove(src, dst, false)
    },
    [performMove, showToast],
  )

  const handleHint = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    const st = entry.state
    const mv = findBestMove(st)
    if (!mv) {
      audioRef.current?.bad()
      showToast(
        st.rescueUsed
          ? 'No legal moves left — Undo (U) or Reset (R)'
          : 'No legal moves — unlock 1× ★ Pocket (G) or Undo (U)',
        2600,
      )
      return
    }
    st.hintsUsed++
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hint = mv
    e.hintUntil = now + 4200
    audioRef.current?.flick(1120)
    showToast(formatHintText(st, mv), 3600)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    stopAutoComplete()
    const res = stateUndo(entry.state)
    if (!res) return
    e.selected = null
    e.hint = null
    e.hintUntil = 0
    audioRef.current?.undo()
    syncLayout()
    syncHud()
    scheduleAnimRef.current()
    showToast(res.rescueUsed ? 'Undone (Golden Pocket stays unlocked)' : 'Move undone', 1600)
  }, [showToast, stopAutoComplete, syncHud, syncLayout])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen || entry.state.rescueUsed) return
    ensureStarted()
    const res = stateApplyGoldenPocketRescue(entry.state)
    if (!res) return
    e.selected = null
    audioRef.current?.gold()
    syncLayout()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (res.bestMove) {
      e.hint = res.bestMove
      e.hintUntil = now + 4200
    }
    if (e.layout && !e.reduced) {
      const pr = e.layout.pocketRect
      spawnKlondikeParticles(e.anims, pr.x + pr.w / 2, pr.y + pr.h / 2, 16, GOLD_COLORS, now, e.reduced)
    }
    syncHud()
    scheduleAnimRef.current()
    showToast('★ Golden Pocket unlocked — holds any 1 top card (G)', 2600)
  }, [ensureStarted, showToast, syncHud, syncLayout])

  const handleRestart = useCallback(() => {
    const e = engRef.current
    loadBoard(e.mode, e.campaignLevel, true)
    showToast('Deal reset', 1400)
  }, [loadBoard, showToast])

  const toggleFourColor = useCallback(() => {
    const e = engRef.current
    e.fourColor = !e.fourColor
    syncHud()
    scheduleAnimRef.current()
    showToast(e.fourColor ? '4-Color Botanical Deck active (C)' : 'Classic 2-Color Deck active (C)', 1600)
  }, [showToast, syncHud])

  const toggleCampaignTier = useCallback(() => {
    const e = engRef.current
    if (e.mode !== 'campaign') {
      loadBoard('campaign', 51)
      showToast('Switched to Gardens Level 51 · Draw-3 Royal Conservatory', 2000)
      return
    }
    const nextLvl = e.campaignLevel <= 50 ? 51 : 1
    loadBoard('campaign', nextLvl)
    showToast(
      nextLvl === 51
        ? 'Level 51 · Draw-3 Royal Conservatory'
        : 'Level 1 · Draw-1 Sunlit Meadow',
      2000,
    )
  }, [loadBoard, showToast])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      return next
    })
  }, [])

  const kbSelectCol = useCallback(
    (ci: number) => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || ci < 0 || ci >= TABLEAU_COLS) return
      e.cursorVisible = true
      e.cursor = { zone: 'tab', index: ci }
      const st = entry.state
      const col = st.tableau[ci]
      if (e.selected) {
        if (e.selected.type === 'tableau' && e.selected.col === ci) {
          const rs = runStartIndex(col)
          const curIdx = typeof e.selected.cardIndex === 'number' ? e.selected.cardIndex : col.length - 1
          if (curIdx > rs) {
            e.selected = { type: 'tableau', col: ci, cardIndex: curIdx - 1 }
            audioRef.current?.flick(1060)
          } else {
            e.selected = null
            audioRef.current?.flick(820)
          }
          syncHud()
          scheduleAnimRef.current()
          return
        }
        if (canExecuteMove(st, e.selected, { type: 'tableau', col: ci })) {
          performMove(e.selected, { type: 'tableau', col: ci }, false)
          return
        }
      }
      e.selected = col.length > 0 ? { type: 'tableau', col: ci, cardIndex: col.length - 1 } : null
      if (e.selected) audioRef.current?.flick(1040)
      syncHud()
      scheduleAnimRef.current()
    },
    [performMove, syncHud],
  )

  const paintFrame = useCallback((now: number, dt: number): boolean => {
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

    const canvasFocused = typeof document !== 'undefined' && document.activeElement === cvs
    return drawKlondikeStage({
      ctx,
      layout: e.layout,
      dpr,
      now,
      dt,
      state: entry.state,
      fourColor: e.fourColor,
      selected: e.selected,
      cursor: e.cursor,
      cursorVisible: e.cursorVisible,
      canvasFocused,
      hint: e.hint,
      hintUntil: e.hintUntil,
      drag: e.drag,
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
    audioRef.current = createCloverKlondikeAudio()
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
      window.clearTimeout(autoTimerRef.current)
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
      const w = Math.max(260, Math.floor(rc.width))
      const h = Math.max(260, Math.floor(rc.height))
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

  // Keyboard navigation directly from document.body or canvas (with modal & interactive-control guards!)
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
        if (e.selected || e.hint) {
          ev.preventDefault()
          e.selected = null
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
      // Preserve standard Space / Enter activation on focused buttons (including Help button!)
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
      const st = entry.state
      const key = ev.key
      const lk = key.toLowerCase()

      // Arrow keys focus canvas cleanly from document.body and navigate Top Dock / Tableau
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        if (key === 'ArrowUp') {
          e.cursor = { zone: 'top', index: e.cursor.index }
        } else if (key === 'ArrowDown') {
          e.cursor = { zone: 'tab', index: e.cursor.index }
        } else if (key === 'ArrowLeft') {
          e.cursor = { zone: e.cursor.zone, index: (e.cursor.index + 6) % 7 }
        } else {
          e.cursor = { zone: e.cursor.zone, index: (e.cursor.index + 1) % 7 }
        }
        syncHud()
        scheduleAnimRef.current()
        return
      }

      if (key >= '1' && key <= '7') {
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        kbSelectCol(Number(key) - 1)
        return
      }

      if (controlFocused) return

      if (key === ' ' || key === 'Enter') {
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        if (e.cursor.zone === 'top') {
          const i = e.cursor.index
          if (i === 0) {
            handleDraw()
          } else if (i === 1 && st.waste.length > 0) {
            smartMoveSource({ type: 'waste' })
          } else if (i === 2) {
            if (!st.pocketEnabled) handleRescue()
            else if (st.pocketCard) smartMoveSource({ type: 'pocket' })
            else if (e.selected && canExecuteMove(st, e.selected, { type: 'pocket' })) {
              performMove(e.selected, { type: 'pocket' }, false)
            }
          } else if (i >= 3 && e.selected && canExecuteMove(st, e.selected, { type: 'foundation', index: (i - 3) as SuitIndex })) {
            performMove(e.selected, { type: 'foundation', index: (i - 3) as SuitIndex }, false)
          }
          return
        }
        const ci = e.cursor.index
        const col = st.tableau[ci]
        const src: MoveSource | null =
          e.selected ?? (col.length > 0 ? { type: 'tableau', col: ci, cardIndex: col.length - 1 } : null)
        if (src) smartMoveSource(src)
        return
      }

      if (lk === 'd') {
        ev.preventDefault()
        handleDraw()
      } else if (lk === 'h') {
        ev.preventDefault()
        handleHint()
      } else if (lk === 'u' || lk === 'z') {
        ev.preventDefault()
        handleUndo()
      } else if (lk === 'g' || lk === 'p') {
        ev.preventDefault()
        if (st.won) return
        if (!st.pocketEnabled) {
          handleRescue()
          return
        }
        if (e.selected && canExecuteMove(st, e.selected, { type: 'pocket' })) {
          performMove(e.selected, { type: 'pocket' }, false)
        } else if (st.pocketCard) {
          smartMoveSource({ type: 'pocket' })
        } else if (e.cursor.zone === 'top' && e.cursor.index === 1 && st.waste.length > 0) {
          performMove({ type: 'waste' }, { type: 'pocket' }, false)
        } else if (e.cursor.zone === 'tab' && st.tableau[e.cursor.index].length > 0) {
          const ci = e.cursor.index
          performMove({ type: 'tableau', col: ci, cardIndex: st.tableau[ci].length - 1 }, { type: 'pocket' }, false)
        }
      } else if (lk === 'c') {
        ev.preventDefault()
        toggleFourColor()
      } else if (lk === 't') {
        ev.preventDefault()
        toggleCampaignTier()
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
    handleDraw,
    handleHint,
    handleRescue,
    handleRestart,
    handleUndo,
    kbSelectCol,
    performMove,
    setInfoModalOpen,
    showInfo,
    showScorecard,
    smartMoveSource,
    syncHud,
    toggleCampaignTier,
    toggleFourColor,
    toggleMute,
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
    const hit = hitTestKlondikeStage(e.layout, entry.state, px, py)

    if (!hit) {
      if (e.selected) {
        e.selected = null
        syncHud()
        scheduleAnimRef.current()
      }
      return
    }

    ev.preventDefault()
    e.cursorVisible = false
    try {
      cvs.focus({ preventScroll: true })
    } catch {
      // ignore synthetic focus error
    }

    if (hit.type === 'stock') {
      handleDraw()
      return
    }
    if (hit.type === 'empty_pocket' && !entry.state.pocketEnabled) {
      handleRescue()
      return
    }

    if (e.selected) {
      const dst: MoveDest | null =
        hit.type === 'empty_pocket'
          ? { type: 'pocket' }
          : hit.type === 'foundation'
            ? { type: 'foundation', index: hit.index }
            : hit.type === 'empty_tableau' || hit.type === 'tableau'
              ? { type: 'tableau', col: hit.col }
              : null
      if (dst && canExecuteMove(entry.state, e.selected, dst)) {
        performMove(e.selected, dst, false)
        return
      }
    }

    if (hit.type === 'waste' || hit.type === 'pocket' || (hit.type === 'tableau' && hit.validRun)) {
      const src: MoveSource =
        hit.type === 'waste'
          ? { type: 'waste' }
          : hit.type === 'pocket'
            ? { type: 'pocket' }
            : { type: 'tableau', col: hit.col, cardIndex: hit.cardIndex }
      e.drag = {
        pointerId: ev.pointerId,
        src,
        cards: hit.cards,
        startX: px,
        startY: py,
        curX: px,
        curY: py,
        offX: px - hit.rect.x,
        offY: py - hit.rect.y,
        active: false,
        hoverDst: null,
      }
      try {
        cvs.setPointerCapture(ev.pointerId)
      } catch {
        // ignore synthetic pointer capture errors
      }
      scheduleAnimRef.current()
    } else if (hit.type === 'empty_tableau' && e.selected) {
      audioRef.current?.bad()
      showToast('Only Kings (or King-headed runs) can fill an empty column', 1800)
    } else {
      e.selected = null
      syncHud()
      scheduleAnimRef.current()
    }
  }

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!e.drag || ev.pointerId !== e.drag.pointerId || !entry || !e.layout) return
    const cvs = canvasRef.current
    if (!cvs) return
    const rect = cvs.getBoundingClientRect()
    e.drag.curX = ev.clientX - rect.left
    e.drag.curY = ev.clientY - rect.top
    if (!e.drag.active && Math.hypot(e.drag.curX - e.drag.startX, e.drag.curY - e.drag.startY) > 6) {
      e.drag.active = true
      e.selected = null
    }
    if (e.drag.active) {
      e.drag.hoverDst = findDropDestination(e.layout, entry.state, e.drag)
      scheduleAnimRef.current()
    }
  }

  const finishDrag = (ev: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!e.drag || ev.pointerId !== e.drag.pointerId) return
    const d = e.drag
    e.drag = null
    try {
      canvasRef.current?.releasePointerCapture(ev.pointerId)
    } catch {
      // ignore synthetic pointer capture errors
    }
    if (cancelled || !entry || !e.layout) {
      scheduleAnimRef.current()
      return
    }
    if (d.active) {
      const dst = findDropDestination(e.layout, entry.state, d)
      if (dst) performMove(d.src, dst, true)
      else {
        audioRef.current?.bad()
        scheduleAnimRef.current()
      }
    } else {
      smartMoveSource(d.src)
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
      sendHit('clover-klondike', 'share_copy')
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
        data-testid="clover-klondike-root"
        data-clover-klondike
      >
        <div
          className="h-[512px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[580px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const drawBadgeTone =
    hud.drawCount === 3
      ? 'bg-[var(--ck-gold-bg)] text-[var(--ck-gold-lo)]'
      : 'bg-[var(--ck-done-bg)] text-[var(--ck-done-ink)]'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="clover-klondike-root"
      data-clover-klondike
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
      data-draw-count={hud.drawCount}
      data-foundations={hud.foundCount}
      data-stock={hud.stockCount}
      data-waste={hud.wasteCount}
      data-moves={hud.moves}
      data-score={hud.score}
      data-four-color={hud.fourColor ? 'true' : 'false'}
      data-rescue-used={hud.rescueUsed ? 'true' : 'false'}
      data-pocket-enabled={hud.pocketEnabled ? 'true' : 'false'}
      data-cursor={hud.cursorKey}
      data-selected={hud.selectedKey}
      data-hint={hud.hintKey}
      data-elapsed-sec={hud.elapsedSec}
    >
      {/* Row 1: Mode switcher + Campaign prev/next (or Daily tag) + Deck/Info/Mute (fixed 48px) */}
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
            data-testid="clover-klondike-mode-daily"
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
            data-testid="clover-klondike-mode-campaign"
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
          <div className="flex shrink-0 items-center gap-1" aria-label="Campaign deal navigation">
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level - 1)}
              disabled={hud.level <= 1}
              aria-label="Previous deal"
              data-testid="clover-klondike-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next deal"
              data-testid="clover-klondike-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="clover-klondike-tag"
          >
            #{hud.dayNumber} · {hud.tierName}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleFourColor}
            aria-pressed={hud.fourColor}
            aria-label="Toggle 4-Color Botanical Deck"
            title="Toggle 4-Color / 2-Color deck (C)"
            data-testid="clover-klondike-deck-toggle"
            className="hidden h-11 min-w-[54px] shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper px-2 font-mono text-xs font-extrabold text-garden-ink transition-colors hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:inline-flex"
          >
            {hud.fourColor ? '4-Col' : '2-Col'}
          </button>
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Clover Klondike"
            aria-expanded={showInfo}
            data-testid="clover-klondike-info"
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
            data-testid="clover-klondike-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--ck-bd)] bg-[var(--ck-card)] px-2 text-[var(--ck-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="clover-klondike-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.title}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.tierName}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1.5 font-extrabold ${drawBadgeTone}`}
            title="Active Stock draw rule (press T in Gardens to switch Draw-1 / Draw-3)"
            data-testid="clover-klondike-draw-pill"
          >
            Draw-{hud.drawCount}
          </span>
          <span
            className="font-extrabold text-[var(--ck-ink)]"
            title="Cards built onto the four Ace-to-King foundations"
            data-testid="clover-klondike-foundations"
          >
            {hud.foundCount}/52
          </span>
          <span
            className="font-extrabold text-[var(--ck-ink)]"
            title="Total moves made"
            data-testid="clover-klondike-moves"
          >
            {hud.moves}m
          </span>
          <span
            className="hidden font-extrabold text-[var(--ck-ink)] sm:inline"
            title="Current board score"
            data-testid="clover-klondike-score"
          >
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className="font-bold text-[var(--ck-soft)]"
            title="Elapsed play time (pauses in Help)"
            data-testid="clover-klondike-time"
          >
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Klondike Cabinet (fixed 424px mobile / 492px desktop -> 512px / 580px exact total) */}
      <div
        className="relative mt-1.5 flex h-[424px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--ck-bg)] text-[var(--ck-ink)] sm:h-[492px]"
        data-testid="clover-klondike-workspace"
      >
        {/* High-DPI 52-Card Klondike Solitaire Table Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full bg-[#18422c]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Clover Klondike 52-card botanical solitaire table. Build all four suit foundations from Ace to King across seven tableau columns and a 24-card Stock and Waste pile. Tap any card or alternating run for 1-Tap Smart Move, or drag onto an alternating rank-plus-one card, King onto an empty column, or matching foundation. Keyboard: Arrow keys navigate Stock, Waste, Golden Pocket, Foundations, and columns 1 through 7; keys 1 through 7 select columns; Space or Enter smart-moves; D draws or recycles Stock; H shows a Smart Hint; U or Z undoes; G unlocks or uses Golden Pocket; C toggles 4-Color deck; T switches Draw-1 or Draw-3 in Gardens; R resets; M mutes; question mark opens Help; Escape closes dialogs."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={(ev) => finishDrag(ev, false)}
            onPointerCancel={(ev) => finishDrag(ev, true)}
            onFocus={() => scheduleAnimRef.current()}
            onBlur={() => scheduleAnimRef.current()}
            data-testid="clover-klondike-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ck-gold)]"
          />

          {hud.canAutoComp && !showScorecard && !showInfo && (
            <button
              type="button"
              onClick={handleAutoComplete}
              data-testid="clover-klondike-autocomplete"
              className="absolute bottom-3 left-1/2 z-10 inline-flex min-h-11 -translate-x-1/2 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[var(--ck-gold-bd)] bg-[var(--ck-gold-bg)] px-4 font-mono text-xs font-black text-[var(--ck-gold-lo)] shadow-lg transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              <span aria-hidden="true">✨</span>
              <span>Auto-Complete</span>
            </button>
          )}
        </div>

        {/* Dedicated Fixed-Height Non-Overlapping Status & Smart Hint Strip (strictly BELOW canvas, wrapping, 0.000000 CLS) */}
        <div
          className={`flex h-[34px] shrink-0 items-center justify-center border-t border-[var(--ck-bd)] px-2 text-center transition-colors sm:h-[30px] ${
            toast && !showScorecard && !showInfo
              ? 'bg-[var(--ck-ink)] text-[var(--ck-card)]'
              : 'bg-[var(--ck-card)] text-[var(--ck-soft)]'
          }`}
          data-testid="clover-klondike-status-bar"
        >
          {toast && !showScorecard && !showInfo ? (
            <p
              role="status"
              aria-live="polite"
              data-testid="clover-klondike-toast"
              className="w-full text-[10.5px] leading-[1.18] font-semibold sm:text-[11.5px]"
            >
              {toast}
            </p>
          ) : (
            <p className="w-full font-mono text-[10px] leading-[1.18] font-semibold sm:text-[11px]">
              Draw-{hud.drawCount} · Tap smart move · Kings on empty · Press H for Hint
            </p>
          )}
        </div>

        {/* Single-Row Tactile >=44px (45px) Action Dock (fixed 58px mobile / 62px desktop, 0 wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.76fr_0.78fr_0.98fr_1.48fr_0.82fr] gap-[3px] border-t border-[var(--ck-bd)] bg-[var(--ck-bg2)] px-1 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Clover Klondike actions"
          data-testid="clover-klondike-dock"
        >
          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won}
            title="Highlight the strongest legal move (H)"
            data-testid="clover-klondike-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--ck-ink)] transition-colors hover:bg-[var(--ck-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-gold)] sm:text-xs"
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
            title="Undo last move (U / Z / Ctrl+Z)"
            data-testid="clover-klondike-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--ck-ink)] transition-colors hover:bg-[var(--ck-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ↩
            </span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleDraw}
            disabled={hud.won || (hud.stockCount === 0 && hud.wasteCount === 0)}
            title={`Draw ${hud.drawCount} from Stock or recycle Waste (D)`}
            data-testid="clover-klondike-draw"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ck-forest)] bg-[var(--ck-done-bg)] px-1 font-mono text-[11px] font-extrabold text-[var(--ck-done-ink)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-gold)] sm:text-xs"
          >
            <span>Draw</span>
            <span
              className="rounded-full bg-[var(--ck-card)]/90 px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
              data-testid="clover-klondike-draw-badge"
            >
              {hud.stockCount > 0 ? hud.stockCount : hud.wasteCount > 0 ? '↻' : '0'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.won || hud.rescueUsed}
            title="Unlock 1× Golden Reserve Pocket for any single top card (G)"
            data-testid="clover-klondike-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ck-gold-bd)] bg-[var(--ck-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--ck-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.recycles >= 2 ? 'ring-2 ring-[var(--ck-gold)]' : ''
            }`}
          >
            <span aria-hidden="true">★</span>
            <span>Pocket</span>
            <span
              className="rounded-full bg-[var(--ck-card)]/90 px-1.5 py-0.5 text-[10px] font-bold"
              data-testid="clover-klondike-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Reset deal"
            title="Reset deal (R)"
            data-testid="clover-klondike-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--ck-ink)] transition-colors hover:bg-[var(--ck-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-gold)] sm:text-xs"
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
            aria-labelledby="clover-klondike-win-title"
            data-testid="clover-klondike-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ck-card)] p-3 text-[var(--ck-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ck-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="clover-klondike-win-title"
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
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] font-mono text-sm font-black text-[var(--ck-ink)] hover:bg-[var(--ck-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                ✕
              </button>
            </div>

            <div className="mt-2 inline-flex w-fit items-center rounded-full border border-[var(--ck-gold-bd)] bg-[var(--ck-gold-bg)] px-3 py-1 font-mono text-xs font-extrabold text-[var(--ck-gold-lo)]">
              {'★'.repeat(hud.rating.stars)}
              {'☆'.repeat(3 - hud.rating.stars)} {hud.rating.stars}{' '}
              {hud.rating.stars === 1 ? 'Star' : 'Stars'} · Draw-{hud.drawCount}
            </div>

            <p className="mt-1.5 text-xs text-[var(--ck-soft)]">
              {hud.rescueUsed
                ? 'All 52 cards blossomed onto the four Ace-to-King foundations with Golden Pocket.'
                : `Pure Klondike clear! +${hud.rating.pureBonus} no-rescue bonus awarded.`}
            </p>

            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono">
              <div className="rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] p-2">
                <div className="text-[10px] font-bold uppercase text-[var(--ck-soft)]">Score</div>
                <div className="text-sm font-black tabular-nums">
                  {hud.rating.score.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] p-2">
                <div className="text-[10px] font-bold uppercase text-[var(--ck-soft)]">Moves</div>
                <div className="text-sm font-black tabular-nums">{hud.moves}</div>
              </div>
              <div className="rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] p-2">
                <div className="text-[10px] font-bold uppercase text-[var(--ck-soft)]">Time</div>
                <div className="text-sm font-black tabular-nums">{formatTime(hud.elapsedSec)}</div>
              </div>
            </div>

            <pre className="mt-2.5 overflow-x-auto rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] p-2.5 font-mono text-[11px] leading-snug text-[var(--ck-ink)]">
              {hud.shareText}
            </pre>

            <div className="mt-auto flex flex-wrap gap-2 pt-3">
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[var(--ck-gold-bd)] bg-[var(--ck-gold-bg)] px-3 font-mono text-xs font-extrabold text-[var(--ck-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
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
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[var(--ck-forest)] px-3 font-mono text-xs font-extrabold text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
                >
                  Play Gardens →
                </button>
              ) : hud.level < MAX_CAMPAIGN_LEVEL ? (
                <button
                  type="button"
                  onClick={() => loadBoard('campaign', hud.level + 1)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[var(--ck-forest)] px-3 font-mono text-xs font-extrabold text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
                >
                  Level {hud.level + 1} →
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] px-3 font-mono text-xs font-extrabold text-[var(--ck-ink)] hover:bg-[var(--ck-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                Replay
              </button>
            </div>
          </div>
        )}

        {/* Inline Compact How to Play Modal (contained inside fixed cabinet -> fits above fold on 360x740 & pauses timer!) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clover-klondike-help-title"
            data-testid="clover-klondike-help"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--ck-card)] p-3 text-[var(--ck-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="clover-klondike-help-title" className="font-display text-base font-extrabold">
                How to Play Clover Klondike
              </h2>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                aria-label="Close help"
                data-testid="clover-klondike-help-close-x"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] font-mono text-sm font-black text-[var(--ck-ink)] hover:bg-[var(--ck-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                ✕
              </button>
            </div>

            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-snug text-[var(--ck-soft)] sm:text-xs sm:leading-relaxed">
              <li>
                <strong className="text-[var(--ck-ink)]">Goal:</strong> Build 4 foundations{' '}
                <strong>A→K</strong> ({SUITS.map((s) => s.sym).join('')}). Safe Aces, 2s &amp;
                protected cards glide up automatically.
              </li>
              <li>
                <strong className="text-[var(--ck-ink)]">Tableau:</strong> Alternating{' '}
                <strong>Warm (♥♦)</strong> on <strong>Cool (♠♣)</strong>.{' '}
                <strong>Only Kings</strong> fill empty columns.
              </li>
              <li>
                <strong className="text-[var(--ck-ink)]">Stock:</strong> L1–50{' '}
                <strong>Draw-1</strong>, L51–100 <strong>Draw-3</strong>. Empty Stock recycles Waste
                in exact order.
              </li>
              <li>
                <strong className="text-[var(--ck-ink)]">Golden Pocket (1×):</strong> Unlocks 1
                reserve slot for any single top tableau or waste card.
              </li>
              <li>
                <strong className="text-[var(--ck-ink)]">Keys:</strong>{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">Arrows</code>,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">1–7</code>,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">Space/Enter</code>,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">D</code> draw,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">H</code> hint,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">U/Z</code> undo,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">G</code> pocket,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">C</code> 4-Col,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">T</code> Draw-1/3,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">R</code> reset,{' '}
                <code className="font-mono font-bold text-[var(--ck-ink)]">?</code> help.
              </li>
            </ul>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={toggleFourColor}
                data-testid="clover-klondike-help-deck"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ck-bd)] bg-[var(--ck-bg)] px-2 font-mono text-[11px] font-extrabold text-[var(--ck-ink)] hover:bg-[var(--ck-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:text-xs"
              >
                Deck: {hud.fourColor ? '4-Color' : '2-Color'}
              </button>
              <button
                type="button"
                onClick={toggleCampaignTier}
                data-testid="clover-klondike-help-tier"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--ck-gold-bd)] bg-[var(--ck-gold-bg)] px-2 font-mono text-[11px] font-extrabold text-[var(--ck-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:text-xs"
              >
                {hud.mode === 'campaign' && hud.level > 50 ? 'Jump Draw-1 (L1)' : 'Jump Draw-3 (L51)'}
              </button>
            </div>

            <div className="mt-auto pt-1.5">
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                data-testid="clover-klondike-help-play"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--ck-forest)] px-4 font-mono text-xs font-extrabold text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
              >
                Play Clover Klondike
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
