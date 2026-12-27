'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FREECELL_KEYS,
  MAX_CAMPAIGN_LEVEL,
  buildShareText,
  canExecuteMove,
  canStackOnCascade,
  cardLabel,
  computeRating,
  createGameState,
  createRunTimer,
  findBestMove,
  findSmartDestination,
  formatTime,
  foundationTotal,
  getCampaignConfig,
  getDailyConfig,
  getMaxSupermove,
  getUtcDayKey,
  stateApplyGoldCellRescue,
  stateExecuteMove,
  stateUndo,
  updateRunTimer,
  type FreecellMode,
  type FreecellState,
  type MoveDest,
  type MoveDescriptor,
  type MoveSource,
  type RatingInfo,
  type RunTimer,
} from '@/lib/games/meadowFreecell'
import {
  computeFreecellLayout,
  drawFreecellStage,
  findDropDestination,
  getSlotRect,
  hitTestFreecellStage,
  spawnFreecellParticles,
  spawnWinWaterfall,
  type CursorSlot,
  type DragState,
  type FreecellAnimStore,
  type FreecellLayout,
  type SlotRect,
} from '@/lib/games/meadowFreecellCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const HARP_SCALE = [
  392, 440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51,
]

interface MeadowFreecellAudio {
  flick: (pitch?: number) => void
  foundation: (rank: number, delay?: number) => void
  bad: () => void
  undo: () => void
  gold: () => void
  win: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createMeadowFreecellAudio(): MeadowFreecellAudio {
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
    flick(pitch = 980) {
      tone(pitch, pitch * 0.42, 0.036, 0.052, 0, 'triangle')
      tone(1680, 620, 0.022, 0.022, 0, 'sine')
    },
    foundation(rank: number, delay = 0) {
      const idx = Math.max(0, Math.min(HARP_SCALE.length - 1, (rank || 1) - 1))
      const f = HARP_SCALE[idx]
      tone(f, f * 1.008, 0.24, 0.068, delay, 'sine')
      tone(f * 1.5, f * 1.51, 0.2, 0.032, delay + 0.025, 'triangle')
    },
    bad() {
      tone(240, 175, 0.085, 0.05, 0, 'triangle')
    },
    undo() {
      tone(440, 320, 0.08, 0.045, 0, 'sine')
    },
    gold() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
        tone(f, f * 1.01, 0.26, 0.064, i * 0.05, 'triangle'),
      )
    },
    win() {
      ;[523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) =>
        tone(f, f * 1.01, 0.36, 0.072, i * 0.062, 'sine'),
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
  return src.type === 'freecell'
    ? `fc:${src.index}`
    : `col:${src.index}:${src.cardIndex ?? -1}`
}

interface BoardEntry {
  state: FreecellState
  readonly timer: RunTimer
  started: boolean
}

interface HudSnapshot {
  readonly mode: FreecellMode
  readonly dayKey: string
  readonly dayNumber: number
  readonly level: number
  readonly tierName: string
  readonly title: string
  readonly foundationsCount: number
  readonly maxSupermove: number
  readonly maxFreecells: number
  readonly moves: number
  readonly score: number
  readonly elapsedSec: number
  readonly undoCount: number
  readonly rescueUsed: boolean
  readonly won: boolean
  readonly stuck: boolean
  readonly rating: RatingInfo
  readonly shareText: string
  readonly cursorKey: string
  readonly selectedKey: string
  readonly hintKey: string
}

function buildHudSnapshot(
  st: FreecellState,
  campaignLevel: number,
  dayKey: string,
  elapsedSec: number,
  cursor: CursorSlot,
  selected: MoveSource | null,
  hintMove: MoveDescriptor | null,
): HudSnapshot {
  const rating = computeRating(st, elapsedSec)
  const foundCount = foundationTotal(st.foundations)
  const maxSup = getMaxSupermove(st, -1)
  const hintKey = hintMove
    ? `${serializeSource(hintMove.src)}->${hintMove.dst.type}:${hintMove.dst.index}`
    : ''
  return {
    mode: st.mode,
    dayKey: st.dayKey || dayKey,
    dayNumber: st.dayNumber || 1,
    level: st.level || campaignLevel,
    tierName: st.config.tierName,
    title: st.config.title,
    foundationsCount: foundCount,
    maxSupermove: maxSup,
    maxFreecells: st.maxFreecells,
    moves: st.moves,
    score: st.score,
    elapsedSec,
    undoCount: st.undoStack.length,
    rescueUsed: st.rescueUsed,
    won: st.won,
    stuck: st.stuck,
    rating,
    shareText: buildShareText(st, elapsedSec, rating),
    cursorKey: `${cursor.type}:${cursor.index}`,
    selectedKey: serializeSource(selected),
    hintKey,
  }
}

export function GameMeadowFreecell() {
  const { reduced } = useReducedMotion()
  const [hud, setHud] = useState<HudSnapshot | null>(null)
  const [fourColor, setFourColor] = useState(true)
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
  const audioRef = useRef<MeadowFreecellAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: FreecellMode
    campaignLevel: number
    runToken: number
    activeEntry: BoardEntry | null
    dailyEntry: BoardEntry | null
    campaignCache: Map<number, BoardEntry>
    elapsedSec: number
    stageW: number
    stageH: number
    layout: FreecellLayout | null
    fourColor: boolean
    selected: MoveSource | null
    cursor: CursorSlot
    cursorVisible: boolean
    hintMove: MoveDescriptor | null
    hintUntil: number
    drag: DragState | null
    anims: FreecellAnimStore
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
    fourColor: true,
    selected: null,
    cursor: { type: 'cascade', index: 0 },
    cursorVisible: false,
    hintMove: null,
    hintUntil: 0,
    drag: null,
    anims: {
      shakeCardId: -1,
      shakeT0: 0,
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
  engRef.current.fourColor = fourColor
  engRef.current.modalOpen = showScorecard || showStuck || showInfo

  const showToast = useCallback((msg: string, ms = 1900) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), ms)
  }, [])

  const clearAnims = useCallback(() => {
    const e = engRef.current
    e.anims.shakeCardId = -1
    e.anims.shakeT0 = 0
    e.anims.flights = []
    e.anims.rings = []
    e.anims.particles = []
    e.anims.popups = []
    e.anims.winCards = []
  }, [])

  const syncLayout = useCallback(() => {
    const e = engRef.current
    const st = e.activeEntry?.state
    if (!st) return
    e.layout = computeFreecellLayout(e.stageW, e.stageH, st)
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
        e.cursor,
        e.selected,
        e.hintMove,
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
    if (entry.state.won || entry.state.stuck) return false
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
      sendHit('meadow-freecell', 'play')
    }
  }, [])

  const loadBoard = useCallback(
    (nextMode: FreecellMode, nextLevel?: number) => {
      const e = engRef.current
      window.clearTimeout(modalTimerRef.current)
      pauseActiveTimer()
      e.runToken++
      e.selected = null
      e.hintMove = null
      e.hintUntil = 0
      e.drag = null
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
      e.cursor = { type: 'cascade', index: 0 }
      e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
      e.modalOpen = false
      setShowScorecard(false)
      setShowStuck(false)
      setShowInfo(false)
      setCopyStatus('idle')
      setToast('')
      syncLayout()
      syncHud()
      scheduleAnimRef.current()
    },
    [clearAnims, pauseActiveTimer, syncHud, syncLayout],
  )

  const handleRestart = useCallback(() => {
    const e = engRef.current
    window.clearTimeout(modalTimerRef.current)
    e.runToken++
    e.selected = null
    e.hintMove = null
    e.hintUntil = 0
    e.drag = null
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
    e.cursor = { type: 'cascade', index: 0 }
    e.elapsedSec = 0
    e.modalOpen = false
    setShowScorecard(false)
    setShowStuck(false)
    setShowInfo(false)
    setCopyStatus('idle')
    syncLayout()
    syncHud()
    showToast('Deal reset', 1500)
    setLiveStatus('Deal reset.')
    scheduleAnimRef.current()
  }, [clearAnims, showToast, syncHud, syncLayout])

  const performMove = useCallback(
    (src: MoveSource, dst: MoveDest, fromDrag = false): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || e.modalOpen || entry.state.won) return false
      const st = entry.state

      const startRects = new Map<number, SlotRect>()
      if (e.layout && !e.reduced) {
        if (src.type === 'freecell') {
          const c = st.freecells[src.index]
          const r = getSlotRect(e.layout, src)
          if (c && r) startRects.set(c.id, r)
        } else {
          const col = st.cascades[src.index]
          const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
          for (let i = idx; i < col.length; i++) {
            const r = getSlotRect(e.layout, { type: 'cascade', index: src.index, cardIndex: i })
            if (r) startRects.set(col[i].id, r)
          }
        }
      }

      ensureEntryStarted()
      const res = stateExecuteMove(st, src, dst)
      if (!res.moved || !res.cards) return false

      e.selected = null
      e.hintMove = null
      e.hintUntil = 0
      syncLayout()

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const L = e.layout

      if (L && !e.reduced) {
        if (!fromDrag) {
          for (let i = 0; i < res.cards.length; i++) {
            const cd = res.cards[i]
            const r0 = startRects.get(cd.id)
            const r1 =
              dst.type === 'foundation'
                ? getSlotRect(L, { type: 'foundation', index: cd.suit })
                : dst.type === 'freecell'
                  ? getSlotRect(L, { type: 'freecell', index: dst.index })
                  : getSlotRect(L, {
                      type: 'cascade',
                      index: dst.index,
                      cardIndex: st.cascades[dst.index].length - res.cards.length + i,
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
                dur: 160,
              })
            }
          }
        }

        const autoMoves = res.autoMoves ?? []
        for (let i = 0; i < autoMoves.length; i++) {
          const am = autoMoves[i]
          const r0 = getSlotRect(L, am.from)
          const r1 = getSlotRect(L, am.to)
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
              t0: now + 45 + i * 55,
              dur: 190,
            })
          }
          if (r1) {
            e.anims.rings.push({
              x: r1.x + r1.w / 2,
              y: r1.y + r1.h / 2,
              color: '#d4931d',
              t0: now + 170 + i * 55,
              dur: 320,
              r0: r1.w * 0.2,
              r1: r1.w * 0.72,
            })
          }
        }
      }

      if (dst.type === 'foundation') {
        audioRef.current?.foundation(res.cards[0].rank, 0)
        if (L) {
          const fr = getSlotRect(L, { type: 'foundation', index: res.cards[0].suit })
          if (fr) {
            if (!e.reduced) {
              e.anims.rings.push({
                x: fr.x + fr.w / 2,
                y: fr.y + fr.h / 2,
                color: '#2b995e',
                t0: now + 70,
                dur: 320,
                r0: fr.w * 0.2,
                r1: fr.w * 0.72,
              })
            }
            e.anims.popups.push({
              x: fr.x + fr.w / 2,
              y: fr.y + fr.h * 0.45,
              text: '+100',
              color: '#155935',
              t0: now + 30,
              dur: 680,
            })
          }
        }
      } else {
        audioRef.current?.flick(980 + res.cards.length * 40)
      }

      const autoMoves = res.autoMoves ?? []
      for (let i = 0; i < autoMoves.length; i++) {
        audioRef.current?.foundation(autoMoves[i].card.rank, 0.06 + i * 0.06)
      }

      const moveDesc =
        dst.type === 'foundation'
          ? 'foundation'
          : dst.type === 'freecell'
            ? `FreeCell ${dst.index + 1}`
            : `column ${dst.index + 1}`
      setLiveStatus(
        `Moved ${cardLabel(res.cards[0])}${res.cards.length > 1 ? ` (${res.cards.length} cards)` : ''} to ${moveDesc}. ${foundationTotal(st.foundations)} of 52 cards on foundations.`,
      )

      if (res.won) {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
        audioRef.current?.win()
        if (L && !e.reduced) {
          spawnWinWaterfall(e.anims, L, now)
          spawnFreecellParticles(
            e.anims,
            e.stageW / 2,
            e.stageH * 0.3,
            24,
            ['#fde078', '#52c484', '#e07a5f', '#fffef7'],
            now,
          )
        }
        sendHit('meadow-freecell', 'clear')
        const tok = e.runToken
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(
          () => {
            if (tok !== engRef.current.runToken) return
            engRef.current.modalOpen = true
            setShowScorecard(true)
            syncHud()
          },
          e.reduced ? 40 : 420,
        )
      } else if (res.stuck) {
        e.elapsedSec = updateRunTimer(entry.timer, Date.now(), false)
        const tok = e.runToken
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          if (tok !== engRef.current.runToken) return
          engRef.current.modalOpen = true
          setShowStuck(true)
          syncHud()
        }, 160)
      }

      syncHud()
      scheduleAnimRef.current()
      return true
    },
    [ensureEntryStarted, syncHud, syncLayout],
  )

  const smartMoveSource = useCallback(
    (src: MoveSource): boolean => {
      const e = engRef.current
      const entry = e.activeEntry
      if (!entry || entry.state.won || e.modalOpen) return false
      const st = entry.state
      const dst = findSmartDestination(st, src)
      if (!dst) {
        audioRef.current?.bad()
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
        if (src.type === 'freecell' && st.freecells[src.index]) {
          e.anims.shakeCardId = st.freecells[src.index]!.id
          e.anims.shakeT0 = now
        } else if (src.type === 'cascade' && st.cascades[src.index].length > 0) {
          const col = st.cascades[src.index]
          e.anims.shakeCardId = col[typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1].id
          e.anims.shakeT0 = now
        }
        showToast('No legal smart move for that card', 1400)
        setLiveStatus('No legal smart move available for that card.')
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
    if (!entry || entry.state.won) return
    const st = entry.state
    const mv = findBestMove(st)
    if (!mv) {
      showToast('No legal moves — unlock 5th Gold Cell or Undo', 1900)
      setLiveStatus('No legal moves left.')
      return
    }
    st.hintsUsed++
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    e.hintMove = mv
    e.hintUntil = now + 4400
    audioRef.current?.flick(1140)
    const srcCard =
      mv.src.type === 'freecell'
        ? st.freecells[mv.src.index]
        : st.cascades[mv.src.index][mv.src.cardIndex ?? st.cascades[mv.src.index].length - 1]
    const dstLbl =
      mv.dst.type === 'foundation'
        ? 'Foundation'
        : mv.dst.type === 'freecell'
          ? `FreeCell ${mv.dst.index + 1}`
          : `Column ${mv.dst.index + 1}`
    const msg = srcCard ? `Hint: ${cardLabel(srcCard)} → ${dstLbl}` : `Hint: → ${dstLbl}`
    showToast(msg, 2000)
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
    e.selected = null
    e.hintMove = null
    e.hintUntil = 0
    e.modalOpen = false
    setShowStuck(false)
    audioRef.current?.undo()
    syncLayout()
    syncHud()
    showToast(
      res.rescueUsed ? 'Move undone — 5th Gold Cell stays unlocked' : 'Move undone',
      1500,
    )
    setLiveStatus('Last move undone.')
    scheduleAnimRef.current()
  }, [showToast, syncHud, syncLayout])

  const handleRescue = useCallback(() => {
    const e = engRef.current
    const entry = e.activeEntry
    if (!entry || entry.state.won || entry.state.rescueUsed) return
    ensureEntryStarted()
    const res = stateApplyGoldCellRescue(entry.state)
    if (!res) return

    e.selected = null
    e.modalOpen = false
    setShowStuck(false)
    audioRef.current?.gold()
    syncLayout()

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (res.bestMove) {
      e.hintMove = res.bestMove
      e.hintUntil = now + 5000
    }
    if (e.layout && !e.reduced) {
      const gr = e.layout.freecellRects[4]
      if (gr) {
        spawnFreecellParticles(
          e.anims,
          gr.x + gr.w / 2,
          gr.y + gr.h / 2,
          16,
          ['#fde078', '#d4931d', '#52c484', '#fffef7'],
          now,
        )
      }
    }

    syncHud()
    showToast('5th Gold FreeCell unlocked & best move highlighted!', 2200)
    setLiveStatus('5th Gold FreeCell unlocked and best move highlighted.')
    scheduleAnimRef.current()
  }, [ensureEntryStarted, showToast, syncHud, syncLayout])

  const toggleFourColor = useCallback(() => {
    setFourColor((prev) => {
      const next = !prev
      engRef.current.fourColor = next
      showToast(next ? '4-Color Botanical Deck active' : 'Classic 2-Color Deck active', 1400)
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
        if (e.activeEntry?.started && !e.activeEntry.state.won && !e.activeEntry.state.stuck) {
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

    return drawFreecellStage({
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
    audioRef.current = createMeadowFreecellAudio()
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

  // Keyboard slot helper (1-8 cascades, Q/W/E/R/T freecells)
  const kbSelectSlot = useCallback(
    (type: 'freecell' | 'cascade', idx: number) => {
      const e = engRef.current
      const st = e.activeEntry?.state
      if (!st || st.won) return
      if (type === 'freecell' && idx >= st.maxFreecells) {
        showToast('Unlock 5th Gold FreeCell first (★)', 1500)
        return
      }
      e.cursorVisible = true
      e.cursor = { type, index: idx }

      if (e.selected) {
        if (e.selected.type === type && e.selected.index === idx) {
          if (e.selected.type === 'cascade') {
            const col = st.cascades[idx]
            let runStart = col.length - 1
            while (runStart > 0 && canStackOnCascade(col[runStart - 1], col[runStart])) {
              runStart--
            }
            const curIdx = e.selected.cardIndex ?? col.length - 1
            if (curIdx > runStart) {
              e.selected = { type: 'cascade', index: idx, cardIndex: curIdx - 1 }
              audioRef.current?.flick(1060)
              syncHud()
              scheduleAnimRef.current()
              return
            }
          }
          e.selected = null
          audioRef.current?.flick(820)
          syncHud()
          scheduleAnimRef.current()
          return
        }
        if (canExecuteMove(st, e.selected, { type, index: idx })) {
          performMove(e.selected, { type, index: idx }, false)
          return
        }
      }

      if (type === 'freecell') {
        e.selected = st.freecells[idx] ? { type: 'freecell', index: idx } : null
        if (e.selected) audioRef.current?.flick(1040)
      } else {
        const col = st.cascades[idx]
        e.selected = col.length > 0 ? { type: 'cascade', index: idx, cardIndex: col.length - 1 } : null
        if (e.selected) audioRef.current?.flick(1040)
      }
      syncHud()
      scheduleAnimRef.current()
    },
    [performMove, showToast, syncHud],
  )

  // Keyboard navigation (respects typing targets & focused toolbar buttons; Arrow keys focus canvas from BODY)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showInfo) {
          ev.preventDefault()
          setInfoModalOpen(false)
          canvasRef.current?.focus({ preventScroll: true })
          return
        }
        if (showScorecard || showStuck) {
          ev.preventDefault()
          engRef.current.modalOpen = false
          setShowScorecard(false)
          setShowStuck(false)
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
      if (showScorecard || showStuck || showInfo) return
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return

      const e = engRef.current
      const entry = e.activeEntry
      if (!entry) return
      const st = entry.state
      const key = ev.key
      const controlFocused = isFocusedInteractiveControl(canvasRef.current)

      // Arrow keys focus canvas automatically from BODY and navigate FreeCells/Cascades
      if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        if (key === 'ArrowUp') {
          e.cursor = {
            type: 'freecell',
            index: Math.max(0, Math.min(st.maxFreecells - 1, e.cursor.index)),
          }
        } else if (key === 'ArrowDown') {
          e.cursor = {
            type: 'cascade',
            index: Math.max(0, Math.min(7, e.cursor.index)),
          }
        } else {
          const limit = e.cursor.type === 'freecell' ? st.maxFreecells : 8
          e.cursor = {
            type: e.cursor.type,
            index: (e.cursor.index + (key === 'ArrowRight' ? 1 : -1) + limit) % limit,
          }
        }
        syncHud()
        scheduleAnimRef.current()
        return
      }

      // Space / Enter: NEVER hijack a focused toolbar button (Help, Hint, Undo, etc.)
      if (key === ' ' || key === 'Enter') {
        if (controlFocused) return
        if (st.won) return
        ev.preventDefault()
        if (typeof document !== 'undefined' && document.activeElement !== canvasRef.current) {
          canvasRef.current?.focus({ preventScroll: true })
        }
        e.cursorVisible = true
        const src: MoveSource | null =
          e.selected ??
          (e.cursor.type === 'freecell'
            ? st.freecells[e.cursor.index]
              ? { type: 'freecell', index: e.cursor.index }
              : null
            : st.cascades[e.cursor.index].length > 0
              ? {
                  type: 'cascade',
                  index: e.cursor.index,
                  cardIndex: st.cascades[e.cursor.index].length - 1,
                }
              : null)
        if (src) smartMoveSource(src)
        return
      }

      if (controlFocused) return

      if (key >= '1' && key <= '8') {
        ev.preventDefault()
        canvasRef.current?.focus({ preventScroll: true })
        kbSelectSlot('cascade', Number(key) - 1)
        return
      }

      if (key === 'R' && ev.shiftKey) {
        ev.preventDefault()
        handleRestart()
        return
      }

      const fcIdx = FREECELL_KEYS.indexOf(key.toUpperCase())
      if (fcIdx >= 0) {
        ev.preventDefault()
        canvasRef.current?.focus({ preventScroll: true })
        kbSelectSlot('freecell', fcIdx)
        return
      }

      if (key === 'a' || key === 'A') {
        if (st.won) return
        ev.preventDefault()
        const src: MoveSource | null =
          e.selected ??
          (e.cursor.type === 'freecell'
            ? st.freecells[e.cursor.index]
              ? { type: 'freecell', index: e.cursor.index }
              : null
            : st.cascades[e.cursor.index].length > 0
              ? {
                  type: 'cascade',
                  index: e.cursor.index,
                  cardIndex: st.cascades[e.cursor.index].length - 1,
                }
              : null)
        if (src) smartMoveSource(src)
        return
      }

      if (key === 'c' || key === 'C') {
        ev.preventDefault()
        toggleFourColor()
        return
      }

      if (key === 'h' || key === 'H') {
        ev.preventDefault()
        handleHint()
        return
      }

      if (key === 'z' || key === 'Z' || key === 'u' || key === 'U') {
        ev.preventDefault()
        handleUndo()
        return
      }

      if (key === 'g' || key === 'G') {
        ev.preventDefault()
        handleRescue()
        return
      }

      if (key === 'm' || key === 'M') {
        ev.preventDefault()
        toggleMute()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    handleHint,
    handleRescue,
    handleRestart,
    handleUndo,
    kbSelectSlot,
    setInfoModalOpen,
    showInfo,
    showScorecard,
    showStuck,
    smartMoveSource,
    syncHud,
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
    const hit = hitTestFreecellStage(e.layout, entry.state, px, py)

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

    if (e.selected) {
      const dst: MoveDest | null =
        hit.type === 'empty_freecell'
          ? { type: 'freecell', index: hit.index }
          : hit.type === 'foundation'
            ? { type: 'foundation', index: hit.index }
            : hit.type === 'empty_cascade' || hit.type === 'cascade'
              ? { type: 'cascade', index: hit.index }
              : null
      if (dst && canExecuteMove(entry.state, e.selected, dst)) {
        performMove(e.selected, dst, false)
        return
      }
    }

    if (hit.type === 'freecell' || (hit.type === 'cascade' && hit.validRun)) {
      const src: MoveSource =
        hit.type === 'freecell'
          ? { type: 'freecell', index: hit.index }
          : { type: 'cascade', index: hit.index, cardIndex: hit.cardIndex }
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
        // ignore pointer capture failures in synthetic tests
      }
      scheduleAnimRef.current()
    } else if (hit.type === 'cascade') {
      audioRef.current?.bad()
      e.anims.shakeCardId = hit.cards[0].id
      e.anims.shakeT0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
      showToast('Only alternating descending runs can move together', 1600)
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
      sendHit('meadow-freecell', 'share_copy')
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
        data-testid="meadow-freecell-root"
        data-meadow-freecell
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const capTone = hud.won
    ? 'bg-[var(--mf-done-bg)] text-[var(--mf-done-ink)]'
    : hud.rescueUsed
      ? 'bg-[var(--mf-gold-bg)] text-[var(--mf-gold-lo)]'
      : hud.maxSupermove <= 1
        ? 'bg-[var(--mf-low-bg)] text-[var(--mf-low-ink)]'
        : 'bg-[var(--mf-done-bg)] text-[var(--mf-done-ink)]'

  return (
    <div
      className="mx-auto w-full max-w-[680px] select-none"
      data-testid="meadow-freecell-root"
      data-meadow-freecell
      data-mode={hud.mode}
      data-won={hud.won ? 'true' : 'false'}
      data-foundations={hud.foundationsCount}
      data-moves={hud.moves}
      data-score={hud.score}
      data-max-supermove={hud.maxSupermove}
      data-max-freecells={hud.maxFreecells}
      data-rescue-used={hud.rescueUsed ? 'true' : 'false'}
      data-cursor={hud.cursorKey}
      data-selected={hud.selectedKey}
      data-hint={hud.hintKey}
      data-four-color={fourColor ? 'true' : 'false'}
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
            data-testid="meadow-freecell-mode-daily"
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
            data-testid="meadow-freecell-mode-campaign"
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
              data-testid="meadow-freecell-prev-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => loadBoard('campaign', hud.level + 1)}
              disabled={hud.level >= MAX_CAMPAIGN_LEVEL}
              aria-label="Next deal"
              data-testid="meadow-freecell-next-level"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper font-mono text-sm font-black text-garden-ink transition-colors hover:bg-garden-cream-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
            data-testid="meadow-freecell-tag"
          >
            #{hud.dayNumber} · {hud.tierName}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleInfoModal}
            aria-label="How to play Meadow FreeCell"
            aria-expanded={showInfo}
            data-testid="meadow-freecell-info"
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
            data-testid="meadow-freecell-mute"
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
      <div className="mt-1.5 flex h-7 items-center justify-between gap-1.5 rounded-lg border border-[var(--mf-bd)] bg-[var(--mf-card)] px-2 text-[var(--mf-ink)]">
        <span
          className="min-w-0 truncate font-mono text-[10.5px] font-extrabold tracking-tight sm:text-[11px]"
          data-testid="meadow-freecell-badge"
        >
          {hud.mode === 'daily'
            ? `DAILY #${hud.dayNumber} · ${hud.title}`
            : `LVL ${hud.level}/${MAX_CAMPAIGN_LEVEL} · ${hud.tierName}`}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums sm:gap-2 sm:text-xs">
          <span
            className={`rounded px-1.5 font-extrabold ${capTone}`}
            title="Current Smart Supermove capacity to a non-empty cascade"
            data-testid="meadow-freecell-cap"
          >
            {hud.won ? (
              '52 Home!'
            ) : (
              <>
                <span className="hidden sm:inline">{hud.rescueUsed ? '★5FC ' : 'Stack '}</span>×
                {hud.maxSupermove}
              </>
            )}
          </span>
          <span
            className="font-extrabold text-[var(--mf-ink)]"
            title="Cards on suit foundations"
            data-testid="meadow-freecell-foundations"
          >
            {hud.foundationsCount}/52
          </span>
          <span
            className="font-extrabold text-[var(--mf-ink)]"
            title="Total moves made"
            data-testid="meadow-freecell-moves"
          >
            {hud.moves}m
          </span>
          <span
            className="hidden font-extrabold text-[var(--mf-ink)] sm:inline"
            title="Current board score"
            data-testid="meadow-freecell-score"
          >
            {hud.score.toLocaleString('en-US')}
          </span>
          <span
            className="font-bold text-[var(--mf-soft)]"
            title="Elapsed play time (pauses in Help)"
            data-testid="meadow-freecell-time"
          >
            {formatTime(hud.elapsedSec)}
          </span>
        </div>
      </div>

      {/* Main Botanical FreeCell Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--mf-bg)] text-[var(--mf-ink)] sm:h-[472px]"
        data-testid="meadow-freecell-workspace"
      >
        {/* High-DPI 52-Card Solitaire Table Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label="Meadow FreeCell 52-card botanical solitaire table. Build all four suit foundations from Ace to King by stacking descending alternating Warm (Hearts, Diamonds) and Cool (Spades, Clubs) runs across eight cascades and four FreeCells. Tap any playable card or run for 1-Tap Smart Move, or drag and drop onto any legal target. Keyboard: Arrow keys move cursor across FreeCells and cascades, keys 1 to 8 select cascades, Q W E R T select FreeCells, A Space or Enter smart-moves, C toggles 4-color deck, H shows a hint, Z or U undoes, G unlocks the 5th Gold FreeCell, Shift+R resets, M mutes, and Escape clears or closes dialogs."
            onContextMenu={(ev) => ev.preventDefault()}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={(ev) => finishDrag(ev, false)}
            onPointerCancel={(ev) => finishDrag(ev, true)}
            onFocus={() => scheduleAnimRef.current()}
            onBlur={() => scheduleAnimRef.current()}
            data-testid="meadow-freecell-canvas"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mf-gold)]"
          />

          {/* Non-overlapping Toast (hidden while any modal is open) */}
          {toast && !showScorecard && !showStuck && !showInfo && (
            <div
              role="status"
              aria-live="polite"
              data-testid="meadow-freecell-toast"
              className="pointer-events-none absolute top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full border border-[var(--mf-gold-bd)] bg-[var(--mf-ink)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--mf-card)] shadow-md"
            >
              {toast}
            </div>
          )}
        </div>

        {/* Lower Tactile Single-Line >=44px (45px) Action Dock (fixed 58px mobile / 62px desktop, 0 wraps at 360px) */}
        <div
          className="grid h-[58px] shrink-0 grid-cols-[0.86fr_0.78fr_0.78fr_1.64fr_0.84fr] gap-[3px] border-t border-[var(--mf-bd)] bg-[var(--mf-bg2)] px-1 py-1.5 sm:h-[62px] sm:gap-1.5 sm:px-2 sm:py-2"
          aria-label="Meadow FreeCell actions"
          data-testid="meadow-freecell-dock"
        >
          <button
            type="button"
            onClick={toggleFourColor}
            aria-pressed={fourColor}
            title="Toggle 4-Color Botanical Deck / Classic 2-Color Deck (C)"
            data-testid="meadow-freecell-deck"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-1 font-mono text-[11px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)] sm:text-xs ${
              fourColor
                ? 'border-[var(--mf-forest)] bg-[var(--mf-done-bg)] text-[var(--mf-done-ink)]'
                : 'border-[var(--mf-bd)] bg-[var(--mf-card)] text-[var(--mf-ink)] hover:bg-[var(--mf-card-hi)]'
            }`}
          >
            <span>{fourColor ? '4-Col' : '2-Col'}</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hud.won || hud.stuck}
            title="Highlight the strongest legal move (H)"
            data-testid="meadow-freecell-hint"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--mf-ink)] transition-colors hover:bg-[var(--mf-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)] sm:text-xs"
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
            title="Undo last move (Z / U)"
            data-testid="meadow-freecell-undo"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--mf-ink)] transition-colors hover:bg-[var(--mf-card-hi)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)] sm:text-xs"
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
            title="Unlock the once-per-board 5th Gold FreeCell and highlight the best move (G)"
            data-testid="meadow-freecell-rescue"
            className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--mf-gold-bd)] bg-[var(--mf-gold-bg)] px-1 font-mono text-[10.5px] font-extrabold text-[var(--mf-gold-lo)] transition-colors hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)] sm:text-xs ${
              !hud.won && !hud.rescueUsed && hud.maxSupermove <= 1
                ? 'ring-2 ring-[var(--mf-gold)]'
                : ''
            }`}
          >
            <span aria-hidden="true">★</span>
            <span>5th Cell</span>
            <span
              className="rounded-full bg-[var(--mf-card)]/85 px-1.5 py-0.5 text-[10px] font-bold"
              data-testid="meadow-freecell-rescue-badge"
            >
              {hud.rescueUsed ? '0×' : '1×'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart deal"
            title="Restart deal (Shift+R)"
            data-testid="meadow-freecell-restart"
            className="inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-card)] px-1 font-mono text-[11px] font-extrabold text-[var(--mf-ink)] transition-colors hover:bg-[var(--mf-card-hi)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)] sm:text-xs"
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
            aria-labelledby="meadow-freecell-win-title"
            data-testid="meadow-freecell-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--mf-card)] p-3 text-[var(--mf-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--mf-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : `LEVEL ${hud.level} / ${MAX_CAMPAIGN_LEVEL} · ${hud.title}`}
                </p>
                <h2
                  id="meadow-freecell-win-title"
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
                data-testid="meadow-freecell-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--mf-frame2)] bg-[var(--mf-bg)] text-base font-bold text-[var(--mf-ink)] hover:bg-[var(--mf-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--mf-gold-bd)] bg-[var(--mf-gold-bg)] px-3 py-2 text-center">
              <p className="font-display text-base font-extrabold text-[var(--mf-ink)]">
                {hud.tierName} · All 52 Cards Home
              </p>
              <p className="font-mono text-xs font-extrabold text-[var(--mf-gold-lo)]">
                {'★'.repeat(hud.rating.stars)}
                {'☆'.repeat(3 - hud.rating.stars)} · {hud.rating.stars} Star
                {hud.rating.stars === 1 ? '' : 's'} · {hud.moves} Moves
              </p>
              <p className="font-mono text-[10.5px] font-bold text-[var(--mf-soft)]">
                {hud.rescueUsed
                  ? `Cleared with 5th Gold Cell (+${hud.rating.effBonus} efficiency & +${hud.rating.speedBonus} speed)`
                  : `Pure 4-Cell mastery — +${hud.rating.pureBonus} pure, +${hud.rating.effBonus} efficiency & +${hud.rating.speedBonus} speed!`}
              </p>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--mf-soft)]">
                  Score
                </p>
                <p
                  className="text-base font-black tabular-nums"
                  data-testid="meadow-freecell-final-score"
                >
                  {hud.rating.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--mf-soft)]">
                  Moves
                </p>
                <p className="text-base font-black tabular-nums">{hud.moves}</p>
              </div>
              <div className="rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--mf-soft)]">
                  Time
                </p>
                <p className="text-base font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="meadow-freecell-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--mf-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mf-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED TO CLIPBOARD ✓' : 'COPY SHARE CARD'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-0.5" data-testid="meadow-freecell-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={hud.shareText}
                    aria-label="Shareable Meadow FreeCell result card"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--mf-gold)] bg-[var(--mf-card-hi)] p-2 font-mono text-[11px] leading-snug text-[var(--mf-ink)] select-text"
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
                  data-testid="meadow-freecell-next-action"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--mf-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-ink)]"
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
                  data-testid="meadow-freecell-replay"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--mf-frame2)] bg-[var(--mf-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mf-ink)] hover:bg-[var(--mf-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
                >
                  REPLAY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline No-Legal-Moves Dialog */}
        {showStuck && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meadow-freecell-stuck-title"
            data-testid="meadow-freecell-stuck"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--mf-card)] p-3 text-[var(--mf-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="meadow-freecell-stuck-title"
                  className="font-display text-base font-extrabold"
                >
                  No Legal Moves Left
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    engRef.current.modalOpen = false
                    setShowStuck(false)
                  }}
                  aria-label="Close dialog"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--mf-frame2)] bg-[var(--mf-bg)] text-base font-bold text-[var(--mf-ink)] hover:bg-[var(--mf-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
                >
                  ×
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--mf-soft)]">
                {hud.rescueUsed
                  ? 'Your 5th Gold FreeCell is already unlocked on this deal. Undo moves to reopen space or restart fresh.'
                  : 'Unlock your once-per-board 5th Gold FreeCell to open breathing room immediately and highlight the strongest move!'}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center font-mono">
                <div className="rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--mf-soft)]">
                    Foundations
                  </p>
                  <p className="text-sm font-black tabular-nums">{hud.foundationsCount}/52</p>
                </div>
                <div className="rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--mf-soft)]">Moves</p>
                  <p className="text-sm font-black tabular-nums">{hud.moves}</p>
                </div>
                <div className="rounded-xl border border-[var(--mf-bd)] bg-[var(--mf-bg)] py-1.5">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--mf-soft)]">Time</p>
                  <p className="text-sm font-black tabular-nums">{formatTime(hud.elapsedSec)}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
              {!hud.rescueUsed && (
                <button
                  type="button"
                  onClick={handleRescue}
                  data-testid="meadow-freecell-stuck-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--mf-gold-bd)] bg-[var(--mf-gold-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--mf-gold-lo)] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
                >
                  ★ UNLOCK 5TH GOLD FREECELL (1×)
                </button>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={hud.undoCount === 0}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--mf-frame2)] bg-[var(--mf-bg)] px-3 font-mono text-xs font-extrabold text-[var(--mf-ink)] hover:bg-[var(--mf-bg2)] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
                >
                  ↩ UNDO MOVE
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  data-testid="meadow-freecell-stuck-restart"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--mf-ink)] px-3 font-mono text-xs font-extrabold text-[var(--mf-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
                >
                  ↻ RESTART DEAL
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
            aria-labelledby="meadow-freecell-info-title"
            data-testid="meadow-freecell-info-modal"
            className="absolute inset-1 z-20 flex flex-col justify-between overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--mf-card)] p-3 text-[var(--mf-ink)] shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="meadow-freecell-info-title"
                  className="font-display text-base font-extrabold"
                >
                  How to Play Meadow FreeCell
                </h2>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  aria-label="Close instructions"
                  data-testid="meadow-freecell-info-close"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--mf-frame2)] bg-[var(--mf-bg)] text-base font-bold text-[var(--mf-ink)] hover:bg-[var(--mf-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-gold)]"
                >
                  ×
                </button>
              </div>

              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--mf-soft)]">
                <li>
                  <strong className="text-[var(--mf-ink)]">Goal:</strong> Build all 4 suit
                  foundations <strong className="text-[var(--mf-ink)]">A → K</strong> (♠♥♣♦).
                  Aces, 2s, and cards whose opposite-color rank−1 foundations are both placed
                  auto-glide home safely.
                </li>
                <li>
                  <strong className="text-[var(--mf-ink)]">Alternating Cascades:</strong> Stack
                  descending <strong className="text-[var(--mf-ink)]">Warm (♥♦)</strong> on{' '}
                  <strong className="text-[var(--mf-ink)]">Cool (♠♣)</strong>. Tap any card or run
                  for 1-Tap Smart Move, or drag and drop directly.
                </li>
                <li>
                  <strong className="text-[var(--mf-ink)]">Smart Supermoves:</strong> Move a valid
                  run of <em>K</em> cards when{' '}
                  <code className="font-mono text-[var(--mf-ink)]">
                    K ≤ (1 + EmptyFreeCells) × 2^EmptyCols
                  </code>{' '}
                  (targeting an empty column subtracts 1 empty column).
                </li>
                <li>
                  <strong className="text-[var(--mf-ink)]">5th Gold Cell &amp; Keys:</strong>{' '}
                  Unlock <strong className="text-[var(--mf-ink)]">★ 5th Cell (G, 1×)</strong> for
                  extra space. Keys: Arrows move, 1–8 cascades, Q/W/E/R/T FreeCells, A/Space/Enter
                  smart move, C 4-color, H hint, Z/U undo, Shift+R reset, M mute, Esc close.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--mf-forest)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mf-ink)]"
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
