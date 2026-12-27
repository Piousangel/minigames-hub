'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_CAMPAIGN_LEVEL,
  SUITS,
  TABLEAU_COLS,
  TARGET_RUNS,
  buildShareText,
  canExecuteMove,
  cardLabel,
  computeRating,
  createGameState,
  createRunTimer,
  findBestMove,
  findSmartDestination,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getUtcDayKey,
  runStartIndex,
  stateApplyGoldenPocketRescue,
  stateDealStock,
  stateExecuteMove,
  stateUndo,
  updateRunTimer,
  type CollapsedEvent,
  type HintDescriptor,
  type MoveDest,
  type MoveSource,
  type RatingInfo,
  type RunTimer,
  type SpiderMode,
  type SpiderState,
  type SuitCount,
} from '@/lib/games/spiderBloom'
import {
  computeSpiderLayout,
  drawSpiderStage,
  findDropDestination,
  getSlotRect,
  hitTestSpiderStage,
  spawnSpiderParticles,
  spawnSpiderWinWaterfall,
  type CursorSlot,
  type DragState,
  type SlotRect,
  type SpiderAnimStore,
  type SpiderLayout,
} from '@/lib/games/spiderBloomCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const CHIME_SCALE = [392, 440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99]

interface SpiderBloomAudio {
  flick: (pitch?: number) => void
  deal: () => void
  runComplete: (slotIndex: number) => void
  bad: () => void
  undo: () => void
  gold: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createSpiderBloomAudio(): SpiderBloomAudio {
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
    deal() {
      for (let i = 0; i < 5; i++) {
        tone(760 + i * 55, 420, 0.028, 0.032, i * 0.028, 'triangle')
      }
    },
    runComplete(slotIndex: number) {
      const base = CHIME_SCALE[Math.max(0, Math.min(CHIME_SCALE.length - 1, slotIndex))]
      ;[base, base * 1.25, base * 1.5, base * 2].forEach((f, i) =>
        tone(f, f * 1.01, 0.26, 0.06, i * 0.055, 'sine'),
      )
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
  return src.type === 'pocket' ? 'pocket' : `col:${src.col}:${src.cardIndex ?? -1}`
}

function serializeHint(hint: HintDescriptor | null): string {
  if (!hint) return ''
  if (hint.type === 'deal') return 'deal'
  const dst = hint.dst.type === 'pocket' ? 'pocket' : `col:${hint.dst.col}`
  return `${serializeSource(hint.src)}->${dst}`
}

interface BoardEntry {
  state: SpiderState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: SpiderMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly tierName: string
  readonly title: string
  readonly suitCount: SuitCount
  readonly completedCount: number
  readonly stockDealsLeft: number
  readonly moves: number
  readonly score: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly pocketEnabled: boolean
  readonly won: boolean
  readonly rating: RatingInfo
  readonly shareText: string
  readonly cursorKey: string
  readonly selectedKey: string
  readonly hintKey: string
}

function buildHudSnapshot(
  st: SpiderState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  cursor: CursorSlot,
  selected: MoveSource | null,
  hintMove: HintDescriptor | null,
): HudSnapshot {
  const rating = computeRating(st, elapsedSec)
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    tierName: st.config.tierName,
    title: st.config.title,
    suitCount: st.suitCount,
    completedCount: st.completed.length,
    stockDealsLeft: st.stock.length,
    moves: st.moves,
    score: st.score,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    pocketEnabled: st.pocketEnabled,
    won: st.won,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
    cursorKey: `${cursor.type}:${cursor.col}`,
    selectedKey: serializeSource(selected),
    hintKey: serializeHint(hintMove),
  }
}

export function GameSpiderBloom() {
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
  const audioRef = useRef<SpiderBloomAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: SpiderMode
    campaignLevel: number
    runToken: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: SpiderLayout | null
    selected: MoveSource | null
    cursor: CursorSlot
    cursorVisible: boolean
    hintMove: HintDescriptor | null
    hintUntil: number
    drag: DragState | null
    anims: SpiderAnimStore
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
    selected: null,
    cursor: { type: 'tableau', col: 0 },
    cursorVisible: false,
    hintMove: null,
    hintUntil: 0,
    drag: null,
    anims: {
      shakeCardId: -1,
      shakeT0: 0,
      emptyWarnCols: [],
      emptyWarnUntil: 0,
      flights: [],
      rings: [],
      particles: [],
      popups: [],
      winCards: [],
    },
    analyticsStarted: false,
    reduced: false,
    modalOpen: false,
    rafId: 0,
    lastRafNow: 0,
  })

  engRef.current.reduced = reduced
  engRef.current.modalOpen = showScorecard || showInfo

  const showToast = useCallback((msg: string, ms = 1900) => {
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
    if (!e.activeEntry) return
    e.layout = computeSpiderLayout(e.stageW, e.stageH, e.activeEntry.state)
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    if (!e.activeEntry) return
    const next = buildHudSnapshot(
      e.activeEntry.state,
      e.campaignLevel,
      e.dayKey,
      e.elapsedSec,
      e.cursor,
      e.selected,
      e.hintMove,
    )
    setHud(next)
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
      sendHit('spider-bloom', 'play_start')
    }
  }, [isTimerActive])

  const resetVisualTransient = useCallback(() => {
    const e = engRef.current
    e.selected = null
    e.hintMove = null
    e.hintUntil = 0
    e.drag = null
    e.anims.shakeCardId = -1
    e.anims.shakeT0 = 0
    e.anims.emptyWarnCols = []
    e.anims.emptyWarnUntil = 0
    e.anims.flights = []
    e.anims.rings = []
    e.anims.particles = []
    e.anims.popups = []
    e.anims.winCards = []
  }, [])

  const createEntry = useCallback((mode: SpiderMode, level: number, dayKey: string): BoardEntry => {
    const cfg = mode === 'daily' ? getDailyConfig(dayKey) : getCampaignConfig(level)
    return {
      state: createGameState(cfg),
      timer: createRunTimer(Date.now()),
      started: false,
    }
  }, [])

  const loadBoard = useCallback(
    (mode: SpiderMode, targetLevel?: number, forceReset = false) => {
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
        const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(targetLevel ?? e.campaignLevel)))
        e.campaignLevel = lvl
        if (forceReset || !e.campaignCache.has(lvl)) {
          e.campaignCache.set(lvl, createEntry('campaign', lvl, dk))
        }
        entry = e.campaignCache.get(lvl)!
      }

      e.activeEntry = entry
      e.cursor = { type: 'tableau', col: 0 }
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
    showToast('Deal reset', 1400)
    setLiveStatus('Deal reset to opening layout.')
  }, [loadBoard, showToast])

  const triggerWinFlow = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || !entry.state.won) return
    e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
    audioRef.current?.win()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (e.layout && !e.reduced) {
      spawnSpiderWinWaterfall(e.anims, e.layout, entry.state, now)
      spawnSpiderParticles(
        e.anims,
        e.stageW / 2,
        e.stageH * 0.3,
        28,
        ['#fde078', '#52c484', '#e87a90', '#fffef7'],
        now,
      )
    }
    sendHit('spider-bloom', entry.state.mode === 'daily' ? 'daily_win' : 'campaign_win')
    syncHud()
    scheduleAnimRef.current()

    const token = e.runToken
    window.clearTimeout(modalTimerRef.current)
    modalTimerRef.current = window.setTimeout(
      () => {
        if (token !== engRef.current.runToken || !engRef.current.activeEntry?.state.won) return
        engRef.current.modalOpen = true
        setShowScorecard(true)
        setLiveStatus('All 8 K through A suit runs completed!')
      },
      e.reduced ? 40 : 420,
    )
  }, [syncHud])

  const celebrateCollapses = useCallback(
    (collapsed: readonly CollapsedEvent[], now: number) => {
      const e = engRef.current
      const st = e.activeEntry?.state
      if (!st || collapsed.length === 0) return
      collapsed.forEach((ev, idx) => {
        audioRef.current?.runComplete(ev.slotIndex)
        if (e.layout) {
          const tr = getSlotRect(e.layout, { type: 'trophy', index: ev.slotIndex })
          if (tr) {
            if (!e.reduced) {
              e.anims.rings.push({
                x: tr.x + tr.w / 2,
                y: tr.y + tr.h / 2,
                color: '#fde078',
                t0: now + idx * 90,
                dur: 420,
                r0: tr.w * 0.2,
                r1: tr.w * 1.15,
              })
              spawnSpiderParticles(
                e.anims,
                tr.x + tr.w / 2,
                tr.y + tr.h / 2,
                20,
                ['#fde078', '#52c484', SUITS[ev.suit].col, '#fffef7'],
                now + idx * 90,
              )
            }
            e.anims.popups.push({
              x: tr.x + tr.w / 2,
              y: tr.y + tr.h * 0.5,
              text: '+250 K→A!',
              color: '#fde078',
              t0: now + idx * 90,
              dur: 920,
            })
          }
        }
      })
      const msg = `Botanical K→A Run Completed! (${st.completed.length}/${TARGET_RUNS})`
      showToast(msg, 2100)
      setLiveStatus(msg)
    },
    [showToast],
  )

  const performMove = useCallback(
    (src: MoveSource, dst: MoveDest, fromDrag = false): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || e.modalOpen) return false

      const st = entry.state
      const beforeRects = new Map<number, SlotRect>()
      if (e.layout && !e.reduced) {
        if (src.type === 'pocket' && st.pocketCard) {
          const r = getSlotRect(e.layout, { type: 'pocket' })
          if (r) beforeRects.set(st.pocketCard.id, r)
        } else if (src.type === 'tableau') {
          const col = st.tableau[src.col]
          const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
          for (let i = idx; i < col.length; i++) {
            const r = getSlotRect(e.layout, { type: 'tableau', col: src.col, cardIndex: i })
            if (r) beforeRects.set(col[i].id, r)
          }
        }
      }

      ensureEntryStarted()
      const res = stateExecuteMove(st, src, dst)
      if (!res.moved || !res.cards) return false

      e.selected = null
      e.hintMove = null
      e.hintUntil = 0
      e.anims.emptyWarnCols = []
      e.anims.emptyWarnUntil = 0
      syncLayout()

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (e.layout && !e.reduced && !fromDrag) {
        res.cards.forEach((card, i) => {
          const r0 = beforeRects.get(card.id)
          const r1 =
            dst.type === 'pocket'
              ? getSlotRect(e.layout!, { type: 'pocket' })
              : getSlotRect(e.layout!, {
                  type: 'tableau',
                  col: dst.col,
                  cardIndex: Math.max(0, st.tableau[dst.col].length - res.cards!.length + i),
                })
          if (r0 && r1) {
            e.anims.flights.push({
              card,
              x0: r0.x,
              y0: r0.y,
              w0: r0.w,
              h0: r0.h,
              x1: r1.x,
              y1: r1.y,
              w1: r1.w,
              h1: r1.h,
              t0: now,
              dur: 165,
            })
          }
        })
      }

      if (res.collapsed && res.collapsed.length > 0) {
        celebrateCollapses(res.collapsed, now)
      } else {
        audioRef.current?.flick(940 + res.cards.length * 35)
      }

      syncHud()
      scheduleAnimRef.current()
      if (res.won) triggerWinFlow()
      return true
    },
    [celebrateCollapses, ensureEntryStarted, syncHud, syncLayout, triggerWinFlow],
  )

  const handleDeal = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    ensureEntryStarted()
    const st = entry.state
    const res = stateDealStock(st)
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()

    if (!res.dealt) {
      audioRef.current?.bad()
      if (res.reason === 'empty_col' && res.emptyCols) {
        e.anims.emptyWarnCols = [...res.emptyCols]
        e.anims.emptyWarnUntil = now + 1800
        const msg = `Fill empty columns before dealing (${res.emptyCols.length} empty)`
        showToast(msg, 2200)
        setLiveStatus(msg)
      } else {
        showToast('No stock deals left', 1500)
        setLiveStatus('No stock deals left.')
      }
      scheduleAnimRef.current()
      return
    }

    e.selected = null
    e.hintMove = null
    e.hintUntil = 0
    e.anims.emptyWarnCols = []
    e.anims.emptyWarnUntil = 0
    syncLayout()

    if (e.layout && !e.reduced && res.dealtCards) {
      const sr = e.layout.stockRect
      res.dealtCards.forEach((dc, i) => {
        const r1 = getSlotRect(e.layout!, {
          type: 'tableau',
          col: dc.col,
          cardIndex: Math.max(0, st.tableau[dc.col].length - 1),
        })
        if (r1) {
          e.anims.flights.push({
            card: dc.card,
            x0: sr.x,
            y0: sr.y,
            w0: e.layout!.cw,
            h0: e.layout!.ch,
            x1: r1.x,
            y1: r1.y,
            w1: r1.w,
            h1: r1.h,
            t0: now + i * 24,
            dur: 170,
          })
        }
      })
    }

    audioRef.current?.deal()
    if (res.collapsed && res.collapsed.length > 0) {
      celebrateCollapses(res.collapsed, now + 220)
    } else {
      showToast(`Dealt 10 cards (${st.stock.length} stock left)`, 1500)
      setLiveStatus(`Dealt 10 cards. ${st.stock.length} stock deals left.`)
    }
    syncHud()
    scheduleAnimRef.current()
    if (res.won) triggerWinFlow()
  }, [celebrateCollapses, ensureEntryStarted, showToast, syncHud, syncLayout, triggerWinFlow])

  const smartMoveSource = useCallback(
    (src: MoveSource): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || e.modalOpen) return false
      const st = entry.state
      const dst = findSmartDestination(st, src)
      if (!dst) {
        audioRef.current?.bad()
        const card =
          src.type === 'pocket'
            ? st.pocketCard
            : st.tableau[src.col].length > 0
              ? st.tableau[src.col][
                  typeof src.cardIndex === 'number' ? src.cardIndex : st.tableau[src.col].length - 1
                ]
              : null
        if (card) {
          e.anims.shakeCardId = card.id
          e.anims.shakeT0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
        }
        showToast('No legal smart move for that card', 1400)
        scheduleAnimRef.current()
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
      const msg = st.rescueUsed
        ? 'No legal moves — Undo or Reset deal'
        : 'Unlock ★ Golden Pocket or Undo'
      showToast(msg, 2000)
      setLiveStatus(msg)
      return
    }
    st.hintsUsed++
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hintMove = mv
    e.hintUntil = now + 4200
    audioRef.current?.flick(1120)

    let msg: string
    if (mv.type === 'deal') {
      msg = 'Hint: Deal 10 cards from Stock (D)'
    } else {
      const sc =
        mv.src.type === 'pocket'
          ? st.pocketCard
          : st.tableau[mv.src.col][mv.src.cardIndex ?? st.tableau[mv.src.col].length - 1]
      const dstLbl = mv.dst.type === 'pocket' ? 'Golden Pocket' : `Col ${mv.dst.col + 1}`
      msg = sc ? `Hint: ${cardLabel(sc)} → ${dstLbl}` : `Hint: → ${dstLbl}`
    }
    showToast(msg, 2000)
    setLiveStatus(msg)
    syncHud()
    scheduleAnimRef.current()
  }, [showToast, syncHud])

  const handleUndo = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || e.modalOpen) return
    const res = stateUndo(entry.state)
    if (!res) return
    e.selected = null
    e.hintMove = null
    e.hintUntil = 0
    audioRef.current?.undo()
    syncLayout()
    syncHud()
    showToast(
      res.rescueUsed ? 'Undone — Golden Pocket stays unlocked' : 'Move undone',
      1500,
    )
    setLiveStatus('Last move undone.')
    scheduleAnimRef.current()
  }, [showToast, syncHud, syncLayout])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.rescueUsed || e.modalOpen) return
    ensureEntryStarted()
    const res = stateApplyGoldenPocketRescue(entry.state)
    if (!res) return
    e.selected = null
    audioRef.current?.gold()
    syncLayout()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (res.bestMove) {
      e.hintMove = res.bestMove
      e.hintUntil = now + 4800
    }
    if (e.layout && !e.reduced) {
      const pr = e.layout.pocketRect
      spawnSpiderParticles(
        e.anims,
        pr.x + pr.w / 2,
        pr.y + pr.h / 2,
        18,
        ['#fde078', '#d4931d', '#52c484', '#fffef7'],
        now,
      )
    }
    syncHud()
    showToast('★ Golden Pocket unlocked! Park any 1 top card', 2200)
    setLiveStatus('Golden Pocket unlocked. Park any single top card.')
    scheduleAnimRef.current()
  }, [ensureEntryStarted, showToast, syncHud, syncLayout])

  const cycleCampaignSuitTier = useCallback(() => {
    const e = engRef.current
    if (e.mode !== 'campaign') return
    const cur = e.activeEntry?.state.suitCount ?? 1
    const nextLvl = cur === 1 ? 36 : cur === 2 ? 76 : 1
    loadBoard('campaign', nextLvl)
    const nextName = nextLvl === 1 ? '1-Suit Emerald' : nextLvl === 36 ? '2-Suit Leaf & Rose' : '4-Suit Royal Bloom'
    showToast(`Switched to ${nextName} (Lvl ${nextLvl})`, 1600)
  }, [loadBoard, showToast])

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
        if (e.activeEntry?.started && !e.activeEntry.state.won) {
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

  // Render & rAF loop (Wave 14 safe: clamps dt in [0, 0.05] and idles at 0% CPU when quiet)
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

    if (e.hintMove && now >= e.hintUntil) {
      e.hintMove = null
      e.hintUntil = 0
    }

    return drawSpiderStage({
      ctx,
      layout: e.layout,
      dpr,
      now,
      dt,
      state: entry.state,
      selected: e.selected,
      cursor: e.cursor,
      cursorVisible: e.cursorVisible,
      canvasFocused: typeof document !== 'undefined' && document.activeElement === cvs,
      hintMove: e.hintMove,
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
    audioRef.current = createSpiderBloomAudio()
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
      const w = Math.max(260, Math.floor(rc.width))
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

  // Keyboard column helper (1-9, 0)
  const kbSelectCol = useCallback(
    (colIndex: number) => {
      const e = engRef.current
      const st = e.activeEntry?.state
      if (!st || st.won) return
      e.cursorVisible = true
      e.cursor = { type: 'tableau', col: colIndex }

      if (e.selected) {
        if (e.selected.type === 'tableau' && e.selected.col === colIndex) {
          const rs = runStartIndex(st.tableau[colIndex])
          const curIdx = e.selected.cardIndex ?? st.tableau[colIndex].length - 1
          if (curIdx > rs) {
            e.selected = { type: 'tableau', col: colIndex, cardIndex: curIdx - 1 }
            audioRef.current?.flick(1060)
            syncHud()
            scheduleAnimRef.current()
            return
          }
          e.selected = null
          audioRef.current?.flick(820)
          syncHud()
          scheduleAnimRef.current()
          return
        }
        if (canExecuteMove(st, e.selected, { type: 'tableau', col: colIndex })) {
          performMove(e.selected, { type: 'tableau', col: colIndex }, false)
          return
        }
      }

      const col = st.tableau[colIndex]
      e.selected = col.length > 0 ? { type: 'tableau', col: colIndex, cardIndex: col.length - 1 } : null
      if (e.selected) audioRef.current?.flick(1040)
      syncHud()
      scheduleAnimRef.current()
    },
    [performMove, syncHud],
  )

  // Keyboard navigation (respects typing targets & focused buttons; Arrow keys focus canvas from BODY)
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
        if (e.selected) {
          ev.preventDefault()
          e.selected = null
          syncHud()
          scheduleAnimRef.current()
        }
        return
      }

      if (isTypingTarget(ev.target)) return
      if (showScorecard || showInfo) return
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const st = entry.state
      const key = ev.key
      const controlFocused = isFocusedInteractiveControl(canvasRef.current)

      // Arrow keys focus canvas automatically from BODY and glide reticle across top row & 10 columns
      if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        if (key === 'ArrowUp') {
          e.cursor = { type: st.pocketEnabled ? 'pocket' : 'stock', col: e.cursor.col }
        } else if (key === 'ArrowDown') {
          e.cursor = { type: 'tableau', col: Math.max(0, Math.min(TABLEAU_COLS - 1, e.cursor.col)) }
        } else if (e.cursor.type !== 'tableau') {
          e.cursor = {
            type: e.cursor.type === 'stock' ? 'pocket' : 'stock',
            col: e.cursor.col,
          }
        } else {
          e.cursor = {
            type: 'tableau',
            col: (e.cursor.col + (key === 'ArrowRight' ? 1 : -1) + TABLEAU_COLS) % TABLEAU_COLS,
          }
        }
        syncHud()
        scheduleAnimRef.current()
        return
      }

      // Space / Enter: NEVER hijack a focused toolbar/dock button (Help, Hint, Undo, Deal, etc.)
      if (key === ' ' || key === 'Enter') {
        if (controlFocused) return
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        if (e.cursor.type === 'stock') {
          handleDeal()
          return
        }
        if (e.cursor.type === 'pocket') {
          if (!st.pocketEnabled) handleRescue()
          else if (st.pocketCard) smartMoveSource({ type: 'pocket' })
          return
        }
        const ci = e.cursor.col
        const col = st.tableau[ci]
        const src: MoveSource | null =
          e.selected ?? (col.length > 0 ? { type: 'tableau', col: ci, cardIndex: runStartIndex(col) } : null)
        if (src) smartMoveSource(src)
        return
      }

      if (controlFocused) return

      if ((key >= '1' && key <= '9') || key === '0') {
        ev.preventDefault()
        canvasRef.current?.focus({ preventScroll: true })
        kbSelectCol(key === '0' ? 9 : Number(key) - 1)
        return
      }

      if (key === 'R' && ev.shiftKey) {
        ev.preventDefault()
        handleRestart()
        return
      }

      const lk = key.toLowerCase()
      if (lk === 'd') {
        ev.preventDefault()
        handleDeal()
      } else if (lk === 'u' || lk === 'z') {
        ev.preventDefault()
        handleUndo()
      } else if (lk === 'h') {
        ev.preventDefault()
        handleHint()
      } else if (lk === 'g') {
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
        } else if (e.cursor.type === 'tableau' && st.tableau[e.cursor.col].length > 0) {
          performMove(
            { type: 'tableau', col: e.cursor.col, cardIndex: st.tableau[e.cursor.col].length - 1 },
            { type: 'pocket' },
            false,
          )
        }
      } else if (lk === 's') {
        if (e.mode === 'campaign') {
          ev.preventDefault()
          cycleCampaignSuitTier()
        }
      } else if (lk === 'm') {
        ev.preventDefault()
        toggleMute()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    cycleCampaignSuitTier,
    handleDeal,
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
    const hit = hitTestSpiderStage(e.layout, entry.state, px, py)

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

    if (hit.type === 'stock') {
      handleDeal()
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
          : hit.type === 'empty_tableau' || hit.type === 'tableau'
            ? { type: 'tableau', col: hit.col }
            : null
      if (dst && canExecuteMove(entry.state, e.selected, dst)) {
        performMove(e.selected, dst, false)
        return
      }
    }

    if (hit.type === 'pocket' || (hit.type === 'tableau' && hit.validRun)) {
      const src: MoveSource =
        hit.type === 'pocket'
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
        // ignore pointer capture errors in synthetic events
      }
      scheduleAnimRef.current()
    } else if (hit.type === 'tableau') {
      audioRef.current?.bad()
      e.anims.shakeCardId = hit.cards[0].id
      e.anims.shakeT0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
      showToast('Only same-suit descending runs move together', 1600)
      scheduleAnimRef.current()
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
      // ignore pointer capture errors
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
      sendHit('spider-bloom', 'share_copy')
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
        data-testid="spider-bloom-root"
        data-spider-bloom
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const suitBadgeTone =
    hud.suitCount === 4
      ? 'bg-[var(--sb-gold-bg)] text-[var(--sb-gold-lo)]'
      : hud.suitCount === 2
        ? 'bg-[var(--sb-rose-bg)] text-[var(--sb-rose-ink)]'
        : 'bg-[var(--sb-done-bg)] text-[var(--sb-done-ink)]'

  const suitBadgeText =
    hud.suitCount === 1 ? '1-Suit ♠' : hud.suitCount === 2 ? '2-Suit ♠♥' : '4-Suit ♠♥♣♦'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="spider-bloom-root"
      data-spider-bloom
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
      data-suit-count={hud.suitCount}
      data-completed={hud.completedCount}
      data-stock-deals={hud.stockDealsLeft}
      data-moves={hud.moves}
      data-score={hud.score}
      data-rescue-used={hud.rescueUsed ? 'true' : 'false'}
      data-pocket-enabled={hud.pocketEnabled ? 'true' : 'false'}
      data-cursor={hud.cursorKey}
      data-selected={hud.selectedKey}
      data-hint={hud.hintKey}
      data-elapsed-sec={hud.elapsedSec}
    >
      {/* Row 1: Mode switcher + Campaign prev/next (or Daily tag) + Info / Mute (fixed 48px) */}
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
            data-testid="spider-bloom-mode-daily"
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
            data-testid="spider-bloom-mode-campaign"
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
              aria-label="Previous deal"
              data-testid="spider-bloom-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next deal"
              data-testid="spider-bloom-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="spider-bloom-tag"
          >
            #{hud.dayNumber} · {hud.tierName}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Spider Bloom"
            aria-expanded={showInfo}
            data-testid="spider-bloom-info"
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
            data-testid="spider-bloom-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--sb-bd)] bg-[var(--sb-card)] px-2 text-[var(--sb-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="spider-bloom-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.title}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.tierName}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1.5 font-extrabold ${suitBadgeTone}`}
            title={
              hud.mode === 'campaign'
                ? 'Active suit tier (press S to jump 1/2/4-Suit)'
                : 'Active Daily suit tier'
            }
            data-testid="spider-bloom-suit-pill"
          >
            {suitBadgeText}
          </span>
          <span
            className="font-extrabold text-[var(--sb-ink)]"
            title="Completed K→A suit runs"
            data-testid="spider-bloom-runs"
          >
            {hud.completedCount}/{TARGET_RUNS}
          </span>
          <span
            className="font-extrabold text-[var(--sb-ink)]"
            title="Total moves made"
            data-testid="spider-bloom-moves"
          >
            {hud.moves}m
          </span>
          <span
            className="hidden font-extrabold text-[var(--sb-ink)] sm:inline"
            title="Current board score"
            data-testid="spider-bloom-score"
          >
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className="font-bold text-[var(--sb-soft)]"
            title="Elapsed play time (pauses in Help)"
            data-testid="spider-bloom-time"
          >
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical Spider Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--sb-bg)] text-[var(--sb-ink)] sm:h-[472px]"
        data-testid="spider-bloom-workspace"
      >
        {/* High-DPI 104-Card Spider Solitaire Table Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full bg-[#18412c]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Spider Bloom 104-card botanical Spider Solitaire table. Build 8 complete same-suit King through Ace runs across 10 columns. Tap any card or same-suit run for 1-Tap Smart Move, or drag and drop onto any rank plus one card or empty column. Keyboard: Arrow keys focus the table and navigate Stock, Golden Pocket, and columns; keys 1 through 9 and 0 select columns; Space or Enter smart-moves; D deals 10 cards from Stock; H highlights a hint; U or Z undoes; G unlocks or uses Golden Pocket; S cycles suit tier in Gardens; Shift+R resets; M mutes; Escape closes dialogs."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={(ev) => finishDrag(ev, false)}
            onPointerCancel={(ev) => finishDrag(ev, true)}
            onFocus={() => scheduleAnimRef.current()}
            onBlur={() => scheduleAnimRef.current()}
            data-testid="spider-bloom-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sb-gold)]"
          />

          {/* Non-overlapping Bottom Toast (sits cleanly above bottom legend pill — never overlaps legend or top row cards!) */}
          {toast && !showScorecard && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="spider-bloom-toast"
              className="pointer-events-none absolute bottom-7 left-1/2 z-10 max-w-[94%] -translate-x-1/2 truncate rounded-full border border-[var(--sb-gold-bd)] bg-[var(--sb-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--sb-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Single-Line >=44px (45px) Action Dock (fixed 58px mobile / 62px desktop, 0 wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.76fr_0.78fr_0.98fr_1.48fr_0.82fr] gap-[3px] border-t border-[var(--sb-bd)] bg-[var(--sb-bg2)] px-1 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Spider Bloom actions"
          data-testid="spider-bloom-dock"
        >
          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won}
            title="Highlight the strongest legal move (H)"
            data-testid="spider-bloom-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sb-bd)] bg-[var(--sb-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--sb-ink)] transition-colors hover:bg-[var(--sb-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)] sm:text-xs"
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
            title="Undo last move (U / Z)"
            data-testid="spider-bloom-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sb-bd)] bg-[var(--sb-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--sb-ink)] transition-colors hover:bg-[var(--sb-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)] sm:text-xs"
          >
            <span className="hidden sm:inline" aria-hidden="true">
              ↩
            </span>
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleDeal}
            disabled={hud.won || hud.stockDealsLeft === 0}
            title="Deal 10 cards from Stock (D)"
            data-testid="spider-bloom-deal"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sb-forest)] bg-[var(--sb-done-bg)] px-1 font-mono text-[11px] font-extrabold text-[var(--sb-done-ink)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)] sm:text-xs"
          >
            <span>Deal</span>
            <span
              className="rounded-full bg-[var(--sb-card)]/90 px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
              data-testid="spider-bloom-deal-badge"
            >
              {hud.stockDealsLeft}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRescue}
            disabled={hud.won || hud.rescueUsed}
            title="Unlock the once-per-board Golden Pocket reserve slot (G)"
            data-testid="spider-bloom-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sb-gold-bd)] bg-[var(--sb-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--sb-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.stockDealsLeft === 0
                ? 'ring-2 ring-[var(--sb-gold)]'
                : ''
            }`}
          >
            <span aria-hidden="true">★</span>
            <span>Pocket</span>
            <span
              className="rounded-full bg-[var(--sb-card)]/85 px-1.5 py-0.5 text-[10px] font-bold"
              data-testid="spider-bloom-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart deal"
            title="Restart deal (Shift+R)"
            data-testid="spider-bloom-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sb-bd)] bg-[var(--sb-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--sb-ink)] transition-colors hover:bg-[var(--sb-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)] sm:text-xs"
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
            aria-labelledby="spider-bloom-win-title"
            data-testid="spider-bloom-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--sb-card)] p-3 text-[var(--sb-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sb-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="spider-bloom-win-title"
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
                data-testid="spider-bloom-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--sb-frame2)] bg-[var(--sb-bg)] text-base font-bold text-[var(--sb-ink)] hover:bg-[var(--sb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--sb-gold-bd)] bg-[var(--sb-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--sb-ink)]">
                {hud.tierName} · All 8 K→A Runs Harvested
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--sb-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'} · {hud.moves} Moves
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--sb-soft)]">
                {hud.rescueUsed
                  ? `Cleared with Golden Pocket (+${hud.rating.effBonus} efficiency & +${hud.rating.speedBonus} speed)`
                  : `Pure Spider mastery — +${hud.rating.pureBonus} pure, +${hud.rating.effBonus} efficiency & +${hud.rating.speedBonus} speed!`}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--sb-bd)] bg-[var(--sb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--sb-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="spider-bloom-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sb-bd)] bg-[var(--sb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--sb-soft)]">
                  Moves
                </p>
                <p className="text-base font-black tabular-nums">{hud.moves}</p>
              </div>
              <div className="rounded-xl border border-[var(--sb-bd)] bg-[var(--sb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--sb-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="spider-bloom-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--sb-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--sb-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="spider-bloom-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Spider Bloom result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--sb-gold)] bg-[var(--sb-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--sb-ink)] select-text"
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
                  data-testid="spider-bloom-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--sb-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-ink)]"
                >
                  {hud.mode === 'daily'
                    ? 'PLAY GARDENS →'
                    : hud.level < MAX_CAMPAIGN_LEVEL
                      ? `LEVEL ${hud.level + 1} →`
                      : 'DAILY DEAL →'}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="spider-bloom-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--sb-frame2)] bg-[var(--sb-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--sb-ink)] hover:bg-[var(--sb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)]"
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
            aria-labelledby="spider-bloom-info-title"
            data-testid="spider-bloom-info-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--sb-card)] p-2.5 text-[var(--sb-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="spider-bloom-info-title"
                  className="font-display text-sm font-extrabold sm:text-base"
                >
                  How to Play Spider Bloom
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  aria-label="Close instructions"
                  data-testid="spider-bloom-info-close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--sb-frame2)] bg-[var(--sb-bg)] text-base font-bold text-[var(--sb-ink)] hover:bg-[var(--sb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-gold)]"
                >
                  ×
                </button>
              </div>

              <ul className="mt-1.5 space-y-1 text-[11px] leading-[1.38] text-[var(--sb-soft)] sm:text-xs sm:leading-relaxed">
                <li>
                  <strong className="text-[var(--sb-ink)]">Goal:</strong> Complete{' '}
                  <strong className="text-[var(--sb-ink)]">8 same-suit K → A runs</strong> across 10
                  columns (104 cards). Full 13-card runs collapse to Trophy slots automatically.
                </li>
                <li>
                  <strong className="text-[var(--sb-ink)]">Runs &amp; Stacking:</strong> Move
                  contiguous same-suit descending runs onto any{' '}
                  <strong className="text-[var(--sb-ink)]">rank + 1</strong> card (any suit) or an
                  empty column. Tap for 1-Tap Smart Move or drag directly.
                </li>
                <li>
                  <strong className="text-[var(--sb-ink)]">Stock (5×10) &amp; Pocket:</strong> Deal
                  10 cards (<code className="font-mono text-[var(--sb-ink)]">D</code>); all 10
                  columns need ≥1 card while ≥10 cards sit on tableau.{' '}
                  <strong className="text-[var(--sb-ink)]">★ Pocket (G, 1×)</strong> unlocks 1
                  reserve slot for any top card.
                </li>
                <li>
                  <strong className="text-[var(--sb-ink)]">Keys:</strong> Arrows move, 1–9/0 cols,
                  Space/Enter smart move, D deal, H hint, U/Z undo, G pocket, S switch suit tier
                  (Gardens), Shift+R reset, M mute, Esc close.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              data-testid="spider-bloom-info-resume"
              className="mt-2 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl bg-[var(--sb-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sb-ink)]"
            >
              RESUME DEAL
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
