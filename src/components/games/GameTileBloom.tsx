'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  GRID_SIZE,
  MATERIALS,
  TRAY_SIZE,
  applyBloomRescue,
  applyPlacement,
  canPlace,
  createFreshRun,
  formatShareText,
  getMedal,
  getUtcDayKey,
  hasValidPlacement,
  hashSeed,
  mulberry32,
  type ClearedCell,
  type TileBloomMode,
  type TileBloomRun,
  type TrayPiece,
} from '@/lib/games/tileBloom'
import {
  TOUCH_LIFT_PX,
  cellXY,
  computeBoardGeom,
  drawFloatingDragPiece,
  drawTileBloomStage,
  drawTrayPiecePreview,
  type ActivePreview,
  type BoardGeom,
  type ClearFlashAnim,
  type PetalParticle,
  type PopCellAnim,
  type ScoreFloater,
} from '@/lib/games/tileBloomCanvas'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { sendHit } from '@/lib/hit'

const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51]

interface BotanicalAudio {
  pickup: () => void
  place: () => void
  clear: (lines: number, streak: number) => void
  rescue: () => void
  gameOver: () => void
  setMuted: (muted: boolean) => void
  dispose: () => void
}

function createBotanicalAudio(): BotanicalAudio {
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

  const tone = (freq: number, dur: number, vol = 0.09, delay = 0, type: OscillatorType = 'triangle') => {
    const ac = ensure()
    if (!ac) return
    try {
      const t = ac.currentTime + delay
      const osc = ac.createOscillator()
      const g = ac.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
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
    pickup() {
      tone(392, 0.065, 0.055, 0, 'sine')
    },
    place() {
      tone(261.63, 0.085, 0.08, 0, 'triangle')
      tone(523.25, 0.06, 0.035, 0.015, 'sine')
    },
    clear(lines: number, streak: number) {
      const base = Math.min(PENTATONIC_SCALE.length - 3, Math.max(0, (streak || 1) - 1))
      const cnt = Math.min(4, Math.max(1, lines + 1))
      for (let i = 0; i < cnt; i++) {
        const f = PENTATONIC_SCALE[Math.min(PENTATONIC_SCALE.length - 1, base + i)]
        tone(f, 0.24, 0.095, i * 0.052, 'triangle')
        tone(f * 2, 0.13, 0.028, i * 0.052, 'sine')
      }
    },
    rescue() {
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.28, 0.09, i * 0.06, 'triangle'))
    },
    gameOver() {
      tone(392, 0.2, 0.07, 0, 'triangle')
      tone(329.63, 0.24, 0.07, 0.11, 'triangle')
      tone(261.63, 0.32, 0.07, 0.22, 'sine')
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

function isFocusedInteractiveControl(boardCanvas: HTMLCanvasElement | null): boolean {
  if (typeof document === 'undefined') return false
  const active = document.activeElement
  if (!active || active === document.body || active === boardCanvas) return false
  return active.closest('button, a, input, textarea, select, [role="button"]') !== null
}

interface DragState {
  slotIdx: number
  pointerId: number
  pointerType: string
  clientX: number
  clientY: number
  anchor: { r: number; c: number } | null
}

interface HudSnapshot {
  mode: TileBloomMode
  dayKey: string
  dayNumber: number
  score: number
  best: number
  streak: number
  peakStreak: number
  linesCleared: number
  rescueUsed: boolean
  gameOver: boolean
  selectedSlot: number
  draggingSlot: number | null
  trayMeta: { placed: boolean; fits: boolean; label: string }[]
}

function buildHudSnapshot(
  run: TileBloomRun,
  best: number,
  selectedSlot: number,
  draggingSlot: number | null,
): HudSnapshot {
  return {
    mode: run.mode,
    dayKey: run.dayKey,
    dayNumber: run.dayNumber,
    score: run.score,
    best,
    streak: run.streak,
    peakStreak: run.peakStreak,
    linesCleared: run.linesCleared,
    rescueUsed: run.rescueUsed,
    gameOver: run.gameOver,
    selectedSlot,
    draggingSlot,
    trayMeta: run.tray.map((p, idx) => {
      const fits = !p.placed && hasValidPlacement(run.board, p)
      const matName = MATERIALS[p.colorIdx]?.name ?? 'Botanical'
      return {
        placed: p.placed,
        fits,
        label: p.placed
          ? `Piece ${idx + 1} placed`
          : `Piece ${idx + 1}, ${matName}, ${p.cells.length} tiles${fits ? '' : ', cannot fit'}`,
      }
    }),
  }
}

export function GameTileBloom() {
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
  const boardCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const trayCanvasRefs = useRef<(HTMLCanvasElement | null)[]>([null, null, null])
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null)
  const audioRef = useRef<BotanicalAudio | null>(null)
  const toastTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const modalTimerRef = useRef<number>(0)
  const scheduleAnimRef = useRef<() => void>(() => {})

  const engRef = useRef<{
    dayKey: string
    mode: TileBloomMode
    runs: Record<TileBloomMode, TileBloomRun> | null
    bests: Record<TileBloomMode, number>
    endlessCounter: number
    endlessRng: () => number
    selectedSlot: number
    cursorR: number
    cursorC: number
    keyboardActive: boolean
    hoverAnchor: { r: number; c: number } | null
    drag: DragState | null
    stageW: number
    stageH: number
    geom: BoardGeom
    sessionStarted: boolean
    shake: number
    popCells: PopCellAnim[]
    clearFlashes: ClearFlashAnim[]
    particles: PetalParticle[]
    floaters: ScoreFloater[]
    reduced: boolean
    rafId: number
  }>({
    dayKey: '',
    mode: 'daily',
    runs: null,
    bests: { daily: 0, endless: 0 },
    endlessCounter: 1,
    endlessRng: mulberry32(hashSeed('tile-bloom-endless-default')),
    selectedSlot: 0,
    cursorR: 2,
    cursorC: 2,
    keyboardActive: false,
    hoverAnchor: null,
    drag: null,
    stageW: 320,
    stageH: 312,
    geom: computeBoardGeom(320, 312),
    sessionStarted: false,
    shake: 0,
    popCells: [],
    clearFlashes: [],
    particles: [],
    floaters: [],
    reduced: false,
    rafId: 0,
  })

  engRef.current.reduced = reduced

  const currentRun = (): TileBloomRun | null => {
    const e = engRef.current
    return e.runs ? e.runs[e.mode] : null
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2000)
  }, [])

  const clampCursor = useCallback(() => {
    const e = engRef.current
    const run = e.runs?.[e.mode]
    if (!run) return
    const p = run.tray[e.selectedSlot]
    if (!p) return
    e.cursorR = Math.max(0, Math.min(GRID_SIZE - p.rows, e.cursorR))
    e.cursorC = Math.max(0, Math.min(GRID_SIZE - p.cols, e.cursorC))
  }, [])

  const selectFirstAvailable = useCallback(() => {
    const e = engRef.current
    const run = e.runs?.[e.mode]
    if (!run) return
    for (let i = 0; i < TRAY_SIZE; i++) {
      if (run.tray[i] && !run.tray[i].placed) {
        e.selectedSlot = i
        clampCursor()
        return
      }
    }
  }, [clampCursor])

  const drawTrays = useCallback(() => {
    const e = engRef.current
    const run = e.runs?.[e.mode]
    if (!run) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    for (let i = 0; i < TRAY_SIZE; i++) {
      const cvs = trayCanvasRefs.current[i]
      if (!cvs) continue
      const rect = cvs.getBoundingClientRect()
      const w = Math.max(52, Math.floor(rect.width))
      const h = Math.max(52, Math.floor(rect.height))
      if (cvs.width !== Math.floor(w * dpr) || cvs.height !== Math.floor(h * dpr)) {
        cvs.width = Math.floor(w * dpr)
        cvs.height = Math.floor(h * dpr)
      }
      const ctx = cvs.getContext('2d')
      if (!ctx) continue
      const piece = run.tray[i] ?? null
      const fits = Boolean(piece && !piece.placed && hasValidPlacement(run.board, piece))
      drawTrayPiecePreview(ctx, w, h, dpr, piece, fits)
    }
  }, [])

  const syncHud = useCallback(() => {
    const e = engRef.current
    const run = e.runs?.[e.mode]
    if (!run) return
    if (run.score > e.bests[e.mode]) e.bests[e.mode] = run.score
    setHud(buildHudSnapshot(run, e.bests[e.mode], e.selectedSlot, e.drag ? e.drag.slotIdx : null))
  }, [])

  const getActivePreview = useCallback((): ActivePreview | null => {
    const e = engRef.current
    const run = e.runs?.[e.mode]
    if (!run || run.gameOver) return null
    if (e.drag && e.drag.anchor) {
      const p = run.tray[e.drag.slotIdx]
      if (p && !p.placed && canPlace(run.board, p, e.drag.anchor.r, e.drag.anchor.c)) {
        return { piece: p, r: e.drag.anchor.r, c: e.drag.anchor.c, valid: true }
      }
      return null
    }
    if (e.hoverAnchor) {
      const p = run.tray[e.selectedSlot]
      if (p && !p.placed && canPlace(run.board, p, e.hoverAnchor.r, e.hoverAnchor.c)) {
        return { piece: p, r: e.hoverAnchor.r, c: e.hoverAnchor.c, valid: true }
      }
    }
    if (e.keyboardActive) {
      const p = run.tray[e.selectedSlot]
      if (p && !p.placed) {
        return {
          piece: p,
          r: e.cursorR,
          c: e.cursorC,
          valid: canPlace(run.board, p, e.cursorR, e.cursorC),
        }
      }
    }
    return null
  }, [])

  const spawnBurst = useCallback((cells: readonly ClearedCell[], now: number) => {
    const e = engRef.current
    for (const cl of cells) {
      e.clearFlashes.push({ r: cl.r, c: cl.c, t0: now })
      if (e.reduced) continue
      const pt = cellXY(e.geom, cl.r, cl.c)
      const cx = pt.x + e.geom.cellSize * 0.5
      const cy = pt.y + e.geom.cellSize * 0.5
      const mat = MATERIALS[cl.colorIdx] ?? MATERIALS[2]
      for (let k = 0; k < 4; k++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 26 + Math.random() * 54
        e.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 24,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 6,
          rx: 2.8 + Math.random() * 3.2,
          ry: 1.7 + Math.random() * 1.9,
          color: k === 0 ? '#f4c54d' : mat.hi,
          t0: now,
          life: 440 + Math.random() * 240,
        })
      }
    }
  }, [])

  const executePlacement = useCallback(
    (slotIdx: number, ar: number, ac: number): boolean => {
      const e = engRef.current
      const run = e.runs?.[e.mode]
      if (!run || run.gameOver) return false

      if (!e.sessionStarted) {
        e.sessionStarted = true
        sendHit('tile-bloom', 'play')
      }

      const res = applyPlacement(run, slotIdx, ar, ac, e.endlessRng)
      if (!res) return false

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      for (const [pr, pc] of res.placedCells) {
        e.popCells.push({ r: pr, c: pc, t0: now })
      }

      if (res.clearedCells.length > 0) {
        spawnBurst(res.clearedCells, now)
        audioRef.current?.clear(res.scoreInfo.lines, res.scoreInfo.streak)
        if (res.scoreInfo.lines >= 2 || res.allClear) {
          e.shake = res.allClear ? 6.5 : Math.min(5, 2 + res.scoreInfo.lines)
        }
        const mid = res.clearedCells[Math.floor(res.clearedCells.length / 2)]
        const mp = cellXY(e.geom, mid.r, mid.c)
        e.floaters.push({
          text: `${res.scoreInfo.callout} +${res.scoreInfo.totalGain}`,
          x: Math.max(72, Math.min(e.stageW - 72, mp.x + e.geom.cellSize * 0.5)),
          y: Math.max(38, Math.min(e.stageH - 38, mp.y + e.geom.cellSize * 0.5)),
          size: res.scoreInfo.lines >= 2 ? 17 : 14,
          color: '#9e5a08',
          t0: now,
        })
        setLiveStatus(`${res.scoreInfo.callout} plus ${res.scoreInfo.totalGain} points.`)
      } else {
        audioRef.current?.place()
      }

      e.hoverAnchor = null
      selectFirstAvailable()
      syncHud()
      drawTrays()
      scheduleAnimRef.current()

      if (res.gameOver) {
        audioRef.current?.gameOver()
        sendHit('tile-bloom', 'finish')
        window.clearTimeout(modalTimerRef.current)
        modalTimerRef.current = window.setTimeout(() => {
          const latest = engRef.current.runs?.[engRef.current.mode]
          if (latest?.gameOver) {
            setUtcCountdown(formatUtcCountdown())
            setCopyStatus('idle')
            setShowInfo(false)
            setShowScorecard(true)
            setLiveStatus(`No moves left. Score ${latest.score}.`)
          }
        }, 320)
      }

      return true
    },
    [drawTrays, selectFirstAvailable, spawnBurst, syncHud],
  )

  const switchMode = useCallback(
    (nextMode: TileBloomMode) => {
      const e = engRef.current
      if (!e.runs) return
      if (e.mode === nextMode) {
        if (e.runs[nextMode].gameOver) {
          setUtcCountdown(formatUtcCountdown())
          setShowScorecard(true)
        }
        return
      }
      e.mode = nextMode
      e.hoverAnchor = null
      e.drag = null
      e.keyboardActive = false
      setShowScorecard(false)
      setShowInfo(false)
      setCopyStatus('idle')
      selectFirstAvailable()
      syncHud()
      drawTrays()
      scheduleAnimRef.current()
      if (e.runs[nextMode].gameOver) {
        setUtcCountdown(formatUtcCountdown())
        setShowScorecard(true)
      }
    },
    [drawTrays, selectFirstAvailable, syncHud],
  )

  const resetCurrentRun = useCallback(() => {
    const e = engRef.current
    if (!e.runs) return
    e.endlessCounter += 1
    const nextRng = mulberry32(hashSeed(`tile-bloom-endless-v1|${e.dayKey}|run|${e.endlessCounter}`))
    if (e.mode === 'endless') e.endlessRng = nextRng
    e.runs[e.mode] = createFreshRun(e.mode, e.dayKey, e.endlessRng)
    e.sessionStarted = false
    e.hoverAnchor = null
    e.drag = null
    e.keyboardActive = false
    e.popCells = []
    e.clearFlashes = []
    e.particles = []
    e.floaters = []
    e.shake = 0
    setShowScorecard(false)
    setShowInfo(false)
    setCopyStatus('idle')
    selectFirstAvailable()
    syncHud()
    drawTrays()
    scheduleAnimRef.current()
    showToast(e.mode === 'daily' ? 'Daily run reset' : 'Fresh Endless garden')
    setLiveStatus('Started a fresh run.')
  }, [drawTrays, selectFirstAvailable, showToast, syncHud])

  const triggerBloomRescue = useCallback(() => {
    const e = engRef.current
    const run = e.runs?.[e.mode]
    if (!run || run.rescueUsed || !run.gameOver) return
    const res = applyBloomRescue(run)
    if (!res.ok) return
    setShowScorecard(false)
    setCopyStatus('idle')
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    spawnBurst(res.clearedCells, now)
    e.shake = 4.2
    e.floaters.push({
      text: 'BLOOM RESCUE!',
      x: e.stageW * 0.5,
      y: e.stageH * 0.5,
      size: 18,
      color: '#9e5a08',
      t0: now,
    })
    audioRef.current?.rescue()
    selectFirstAvailable()
    syncHud()
    drawTrays()
    scheduleAnimRef.current()
    showToast('Center 4×4 sanctuary cleared!')
    setLiveStatus('Bloom Rescue cleared the center 4 by 4 sanctuary.')
  }, [drawTrays, selectFirstAvailable, showToast, spawnBurst, syncHud])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      audioRef.current?.setMuted(next)
      if (!next) audioRef.current?.pickup()
      showToast(next ? 'Audio muted' : 'Audio enabled')
      return next
    })
  }, [showToast])

  // Client-only UTC bootstrap (zero custom browser storage keys)
  useEffect(() => {
    const dayKey = getUtcDayKey()
    const e = engRef.current
    e.dayKey = dayKey
    e.endlessRng = mulberry32(hashSeed(`tile-bloom-endless-v1|${dayKey}|run|1`))
    e.runs = {
      daily: createFreshRun('daily', dayKey),
      endless: createFreshRun('endless', dayKey, e.endlessRng),
    }
    audioRef.current = createBotanicalAudio()
    setUtcCountdown(formatUtcCountdown())
    selectFirstAvailable()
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
  }, [selectFirstAvailable, syncHud])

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

  // Retina DPR canvas resize + Wave 14 render loop (rAF scheduled BEFORE render(now))
  const ready = hud !== null
  useEffect(() => {
    if (!ready) return
    const wrap = stageWrapRef.current
    const boardCvs = boardCanvasRef.current
    const dragCvs = dragCanvasRef.current
    if (!wrap || !boardCvs || !dragCvs) return
    const boardCtx = boardCvs.getContext('2d')
    const dragCtx = dragCvs.getContext('2d')
    if (!boardCtx || !dragCtx) return

    const renderFrame = (now: number) => {
      const e = engRef.current
      const run = e.runs?.[e.mode]
      if (!run) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const prev = getActivePreview()
      e.geom = drawTileBloomStage({
        ctx: boardCtx,
        w: e.stageW,
        h: e.stageH,
        dpr,
        now,
        board: run.board,
        preview: prev,
        shake: e.shake,
        reducedMotion: e.reduced,
        popCells: e.popCells,
        clearFlashes: e.clearFlashes,
        particles: e.particles,
        floaters: e.floaters,
      })
      if (e.shake > 0.2 && !e.reduced) e.shake *= 0.84
      else e.shake = 0

      const vw = window.innerWidth
      const vh = window.innerHeight
      if (e.drag) {
        const piece = run.tray[e.drag.slotIdx]
        if (piece && !piece.placed) {
          drawFloatingDragPiece({
            ctx: dragCtx,
            vw,
            vh,
            dpr,
            piece,
            clientX: e.drag.clientX,
            clientY: e.drag.clientY,
            pointerType: e.drag.pointerType,
            cellSize: e.geom.cellSize,
            gap: e.geom.gap,
          })
        } else {
          dragCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
          dragCtx.clearRect(0, 0, vw, vh)
        }
      } else {
        dragCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        dragCtx.clearRect(0, 0, vw, vh)
      }
    }

    const needsAnim = (): boolean => {
      const e = engRef.current
      const prev = getActivePreview()
      return Boolean(
        e.drag ||
          e.shake > 0.2 ||
          e.popCells.length > 0 ||
          e.clearFlashes.length > 0 ||
          e.particles.length > 0 ||
          e.floaters.length > 0 ||
          (prev && prev.valid && !e.reduced),
      )
    }

    const tick = (now: number) => {
      const e = engRef.current
      // Wave 14 Render-Loop Safety: schedule next rAF BEFORE render(now)
      if (needsAnim()) {
        e.rafId = window.requestAnimationFrame(tick)
      } else {
        e.rafId = 0
      }
      renderFrame(now)
    }

    const scheduleAnim = () => {
      const e = engRef.current
      if (e.rafId) return
      e.rafId = window.requestAnimationFrame(tick)
    }
    scheduleAnimRef.current = scheduleAnim

    const syncSize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(200, Math.floor(rect.width))
      const h = Math.max(200, Math.floor(rect.height))
      boardCvs.width = Math.floor(w * dpr)
      boardCvs.height = Math.floor(h * dpr)
      dragCvs.width = Math.floor(window.innerWidth * dpr)
      dragCvs.height = Math.floor(window.innerHeight * dpr)
      engRef.current.stageW = w
      engRef.current.stageH = h
      engRef.current.geom = computeBoardGeom(w, h)
      drawTrays()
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
  }, [drawTrays, getActivePreview, ready])

  // Pointer drag window listeners
  useEffect(() => {
    const computeAnchor = (
      piece: TrayPiece,
      clientX: number,
      clientY: number,
      pointerType: string,
    ): { r: number; c: number } | null => {
      const cvs = boardCanvasRef.current
      const run = currentRun()
      if (!cvs || !run) return null
      const rect = cvs.getBoundingClientRect()
      const geom = engRef.current.geom
      const lift = pointerType === 'touch' ? TOUCH_LIFT_PX : 8
      const step = geom.cellSize + geom.gap
      const pieceW = piece.cols * geom.cellSize + (piece.cols - 1) * geom.gap
      const pieceH = piece.rows * geom.cellSize + (piece.rows - 1) * geom.gap
      const rawC = (clientX - rect.left - geom.boardX - pieceW * 0.5 - geom.pad) / step
      const rawR = (clientY - lift - rect.top - geom.boardY - pieceH * 0.5 - geom.pad) / step
      if (rawC < -1.4 || rawR < -1.4 || rawC > GRID_SIZE + 0.4 || rawR > GRID_SIZE + 0.4) return null

      const r0 = Math.round(rawR)
      const c0 = Math.round(rawC)
      if (canPlace(run.board, piece, r0, c0)) return { r: r0, c: c0 }
      let best: { r: number; c: number } | null = null
      let bestD = 0.75
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r0 + dr
          const nc = c0 + dc
          if (canPlace(run.board, piece, nr, nc)) {
            const d = Math.hypot(nr - rawR, nc - rawC)
            if (d < bestD) {
              bestD = d
              best = { r: nr, c: nc }
            }
          }
        }
      }
      return best
    }

    const onPointerMove = (ev: PointerEvent) => {
      const e = engRef.current
      if (!e.drag || ev.pointerId !== e.drag.pointerId) return
      ev.preventDefault()
      e.drag.clientX = ev.clientX
      e.drag.clientY = ev.clientY
      const run = currentRun()
      const p = run?.tray[e.drag.slotIdx]
      e.drag.anchor = p ? computeAnchor(p, ev.clientX, ev.clientY, e.drag.pointerType) : null
      scheduleAnimRef.current()
    }

    const finishDrag = (ev: PointerEvent, cancel: boolean) => {
      const e = engRef.current
      if (!e.drag || ev.pointerId !== e.drag.pointerId) return
      const d = e.drag
      e.drag = null
      if (!cancel && d.anchor) {
        executePlacement(d.slotIdx, d.anchor.r, d.anchor.c)
      } else {
        e.selectedSlot = d.slotIdx
        clampCursor()
        syncHud()
        drawTrays()
        scheduleAnimRef.current()
      }
    }

    const onPointerUp = (ev: PointerEvent) => finishDrag(ev, false)
    const onPointerCancel = (ev: PointerEvent) => finishDrag(ev, true)

    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [clampCursor, drawTrays, executePlacement, syncHud])

  // Keyboard controls: Escape ALWAYS closes modals even when fallback textarea is focused (PR #1034 L1 fix),
  // plus strict activeElement isolation for 1-3 / Arrows / Enter / Space / M
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (showScorecard || showInfo) {
          ev.preventDefault()
          setShowScorecard(false)
          setShowInfo(false)
          return
        }
      }
      if (isTypingTarget(ev.target)) return
      if (showScorecard || showInfo) return

      const e = engRef.current
      const run = e.runs?.[e.mode]
      if (!run) return

      if (ev.key === 'm' || ev.key === 'M') {
        if (!isFocusedInteractiveControl(boardCanvasRef.current)) {
          toggleMute()
        }
        return
      }

      if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
        const idx = Number(ev.key) - 1
        const p = run.tray[idx]
        if (p && !p.placed) {
          ev.preventDefault()
          e.selectedSlot = idx
          e.keyboardActive = true
          e.hoverAnchor = null
          clampCursor()
          boardCanvasRef.current?.focus({ preventScroll: true })
          syncHud()
          drawTrays()
          scheduleAnimRef.current()
          setLiveStatus(`Selected piece ${ev.key}`)
        }
        return
      }

      if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        if (isFocusedInteractiveControl(boardCanvasRef.current)) return
        let p = run.tray[e.selectedSlot]
        if (!p || p.placed) {
          selectFirstAvailable()
          p = run.tray[e.selectedSlot]
        }
        if (!p || p.placed || run.gameOver) return
        ev.preventDefault()
        e.keyboardActive = true
        e.hoverAnchor = null
        if (ev.key === 'ArrowUp') e.cursorR = Math.max(0, e.cursorR - 1)
        if (ev.key === 'ArrowDown') e.cursorR = Math.min(GRID_SIZE - p.rows, e.cursorR + 1)
        if (ev.key === 'ArrowLeft') e.cursorC = Math.max(0, e.cursorC - 1)
        if (ev.key === 'ArrowRight') e.cursorC = Math.min(GRID_SIZE - p.cols, e.cursorC + 1)
        scheduleAnimRef.current()
        return
      }

      if (ev.key === 'Enter' || ev.key === ' ') {
        if (isFocusedInteractiveControl(boardCanvasRef.current)) return
        const p = run.tray[e.selectedSlot]
        if (!p || p.placed || run.gameOver) return
        ev.preventDefault()
        e.keyboardActive = true
        executePlacement(e.selectedSlot, e.cursorR, e.cursorC)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clampCursor, drawTrays, executePlacement, selectFirstAvailable, showInfo, showScorecard, syncHud, toggleMute])

  const boardAnchorFromClient = (clientX: number, clientY: number, piece: TrayPiece): { r: number; c: number } | null => {
    const cvs = boardCanvasRef.current
    const run = currentRun()
    if (!cvs || !run) return null
    const rect = cvs.getBoundingClientRect()
    const geom = engRef.current.geom
    const step = geom.cellSize + geom.gap
    const bx = clientX - rect.left - geom.boardX
    const by = clientY - rect.top - geom.boardY
    if (bx < 0 || by < 0 || bx > geom.boardSize || by > geom.boardSize) return null

    const r0 = Math.max(
      0,
      Math.min(GRID_SIZE - piece.rows, Math.round((by - geom.pad - geom.cellSize * 0.5) / step - (piece.rows - 1) * 0.5)),
    )
    const c0 = Math.max(
      0,
      Math.min(GRID_SIZE - piece.cols, Math.round((bx - geom.pad - geom.cellSize * 0.5) / step - (piece.cols - 1) * 0.5)),
    )
    if (canPlace(run.board, piece, r0, c0)) return { r: r0, c: c0 }
    const cr = Math.floor((by - geom.pad) / step)
    const cc = Math.floor((bx - geom.pad) / step)
    return canPlace(run.board, piece, cr, cc) ? { r: cr, c: cc } : null
  }

  const handleTrayPointerDown = (idx: number, ev: React.PointerEvent<HTMLButtonElement>) => {
    if (showScorecard || showInfo) return
    const run = currentRun()
    const p = run?.tray[idx]
    if (!run || !p || p.placed || run.gameOver) return
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return
    ev.preventDefault()
    const e = engRef.current
    e.keyboardActive = false
    e.hoverAnchor = null
    e.selectedSlot = idx
    clampCursor()
    audioRef.current?.pickup()
    e.drag = {
      slotIdx: idx,
      pointerId: ev.pointerId,
      pointerType: ev.pointerType || 'mouse',
      clientX: ev.clientX,
      clientY: ev.clientY,
      anchor: null,
    }
    syncHud()
    drawTrays()
    scheduleAnimRef.current()
  }

  const handleTrayClick = (idx: number) => {
    const run = currentRun()
    const p = run?.tray[idx]
    if (!p || p.placed) return
    const e = engRef.current
    e.selectedSlot = idx
    clampCursor()
    boardCanvasRef.current?.focus({ preventScroll: true })
    syncHud()
    drawTrays()
    scheduleAnimRef.current()
  }

  const handleBoardPointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    if (e.drag || showScorecard || showInfo || ev.pointerType === 'touch') return
    const run = currentRun()
    const p = run?.tray[e.selectedSlot]
    if (!p || p.placed || run?.gameOver) return
    e.keyboardActive = false
    e.hoverAnchor = boardAnchorFromClient(ev.clientX, ev.clientY, p)
    scheduleAnimRef.current()
  }

  const handleBoardPointerLeave = () => {
    const e = engRef.current
    if (e.hoverAnchor) {
      e.hoverAnchor = null
      scheduleAnimRef.current()
    }
  }

  const handleBoardPointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = engRef.current
    if (e.drag || showScorecard || showInfo) return
    const run = currentRun()
    if (!run) return
    if (run.gameOver) {
      setUtcCountdown(formatUtcCountdown())
      setShowScorecard(true)
      return
    }
    const p = run.tray[e.selectedSlot]
    if (!p || p.placed) return
    const anc = boardAnchorFromClient(ev.clientX, ev.clientY, p)
    if (anc) {
      ev.preventDefault()
      executePlacement(e.selectedSlot, anc.r, anc.c)
    }
  }

  const runNow = currentRun()
  const shareText = runNow
    ? formatShareText(
        runNow.mode,
        runNow.dayNumber,
        runNow.score,
        runNow.peakStreak,
        runNow.linesCleared,
        runNow.board,
      )
    : ''

  const handleCopyShare = async () => {
    if (!shareText) return
    window.clearTimeout(copyTimerRef.current)
    let copied = false
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText)
        copied = true
      } catch {
        copied = false
      }
    }
    if (copied) {
      setCopyStatus('copied')
      showToast('Botanical mosaic copied!')
      sendHit('tile-bloom', 'share_copy')
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2600)
    } else {
      setCopyStatus('fallback')
      showToast('Copy your result from the box below')
    }
  }

  // Exact-height SSR / pre-effect skeleton (500px mobile, 560px desktop -> 0.0000 CLS)
  if (!hud) {
    return (
      <div
        className="mx-auto w-full max-w-[520px] select-none"
        data-testid="tile-bloom-root"
        data-tile-bloom
      >
        <div
          className="h-[500px] w-full rounded-2xl border-2 border-garden-ink/30 bg-garden-cream/60 sm:h-[560px]"
          aria-hidden="true"
        />
      </div>
    )
  }

  const medal = getMedal(hud.score)

  return (
    <div
      className="mx-auto w-full max-w-[520px] select-none"
      data-testid="tile-bloom-root"
      data-tile-bloom
      data-mode={hud.mode}
      data-game-over={hud.gameOver ? 'true' : 'false'}
    >
      {/* Row 1: Mode switcher + Daily/Endless badge + Reset / Info / Mute buttons (fixed 48px) */}
      <div className="flex h-12 items-center justify-between gap-1">
        <div
          role="group"
          aria-label="Game mode"
          className="inline-flex h-12 shrink-0 items-center rounded-full border-2 border-garden-ink/80 bg-garden-cream-2 p-0.5"
        >
          <button
            type="button"
            onClick={() => switchMode('daily')}
            aria-pressed={hud.mode === 'daily'}
            data-testid="tile-bloom-mode-daily"
            className={`min-h-11 rounded-full px-2.5 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'daily'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            DAILY
          </button>
          <button
            type="button"
            onClick={() => switchMode('endless')}
            aria-pressed={hud.mode === 'endless'}
            data-testid="tile-bloom-mode-endless"
            className={`min-h-11 rounded-full px-2.5 text-[11px] font-extrabold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink sm:px-3 sm:text-xs ${
              hud.mode === 'endless'
                ? 'bg-garden-ink text-garden-paper'
                : 'text-garden-ink-soft hover:text-garden-ink'
            }`}
          >
            ENDLESS
          </button>
        </div>

        <div
          className="min-w-0 truncate text-center font-mono text-[11px] font-extrabold tracking-wide text-garden-ink sm:text-xs"
          data-testid="tile-bloom-tag"
        >
          {hud.mode === 'daily' ? `#${hud.dayNumber}` : 'GARDEN'}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={resetCurrentRun}
            aria-label="New run"
            title="New run"
            data-testid="tile-bloom-reset"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-garden-ink/80 bg-garden-paper text-garden-ink transition-colors hover:bg-garden-cream-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink"
          >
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
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowScorecard(false)
              setShowInfo((v) => !v)
            }}
            aria-label="How to play Tile Bloom"
            aria-expanded={showInfo}
            data-testid="tile-bloom-info"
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
            data-testid="tile-bloom-mute"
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

      {/* Row 2: Score, Best, Combo Streak badge & Medal progress track (fixed 28px) */}
      <div className="mt-1.5 flex h-7 items-center gap-2 rounded-lg border border-[var(--tb-bd)] bg-[var(--tb-card)] px-2 text-[var(--tb-ink)]">
        <div className="flex shrink-0 items-baseline gap-1 font-mono text-xs font-extrabold tabular-nums">
          <span className="text-[9.5px] uppercase tracking-wider text-[var(--tb-soft)]">PTS</span>
          <span data-testid="tile-bloom-score">{hud.score.toLocaleString('en-US')}</span>
        </div>
        <div className="flex shrink-0 items-baseline gap-1 font-mono text-xs font-bold tabular-nums text-[var(--tb-soft)]">
          <span className="text-[9.5px] uppercase tracking-wider">BEST</span>
          <span data-testid="tile-bloom-best">{hud.best.toLocaleString('en-US')}</span>
        </div>
        {hud.streak >= 2 && (
          <span
            data-testid="tile-bloom-streak"
            className="shrink-0 rounded-full bg-[var(--tb-gold)] px-1.5 py-0.5 font-mono text-[10px] leading-none font-extrabold text-white"
          >
            ×{hud.streak}
          </span>
        )}
        <div className="h-1.5 min-w-6 flex-1 overflow-hidden rounded-full bg-[var(--tb-track)]" aria-hidden="true">
          <div
            className="h-full rounded-full bg-[var(--tb-sage)] transition-all duration-200"
            style={{ width: `${medal.progressPct}%` }}
          />
        </div>
        <span
          className="shrink-0 whitespace-nowrap font-mono text-[10px] font-bold text-[var(--tb-soft)]"
          data-testid="tile-bloom-medal"
        >
          {medal.icon} {medal.key === 'grandmaster' ? 'MAX' : medal.nextThreshold.toLocaleString('en-US')}
        </span>
      </div>

      {/* Main Botanical Studio Cabinet (fixed 412px mobile / 472px desktop -> 500px / 560px total exact) */}
      <div
        className="relative mt-1.5 flex h-[412px] w-full flex-col overflow-hidden rounded-2xl border-2 border-garden-ink bg-[var(--tb-bg)] text-[var(--tb-ink)] sm:h-[472px]"
        data-testid="tile-bloom-workspace"
      >
        {/* 8x8 Botanical Stone Board Canvas */}
        <div ref={stageWrapRef} className="relative min-h-0 flex-1 w-full">
          <canvas
            ref={boardCanvasRef}
            tabIndex={0}
            role="application"
            aria-label="8 by 8 Tile Bloom puzzle board. Drag pieces from the tray or press 1, 2, or 3 to select a piece, use Arrow keys to move, and press Enter or Space to place."
            onPointerMove={handleBoardPointerMove}
            onPointerLeave={handleBoardPointerLeave}
            onPointerDown={handleBoardPointerDown}
            data-testid="tile-bloom-board"
            className="block h-full w-full cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--tb-gold)]"
          />
        </div>

        {/* 3-Piece Botanical Tray (fixed 92px mobile / 104px desktop, each slot >= 44px touch target) */}
        <div
          className="grid h-[92px] shrink-0 grid-cols-3 gap-2 border-t border-[var(--tb-bd)] bg-[var(--tb-bg2)] px-2 py-1.5 sm:h-[104px] sm:px-2.5 sm:py-2"
          aria-label="Three botanical pieces tray"
          data-testid="tile-bloom-tray"
        >
          {[0, 1, 2].map((idx) => {
            const meta = hud.trayMeta[idx]
            const isSelected = !meta.placed && hud.selectedSlot === idx && hud.draggingSlot === null
            const isDragging = hud.draggingSlot === idx
            return (
              <button
                key={idx}
                type="button"
                disabled={meta.placed}
                aria-label={meta.label}
                aria-pressed={isSelected}
                data-testid={`tile-bloom-slot-${idx}`}
                onPointerDown={(ev) => handleTrayPointerDown(idx, ev)}
                onClick={() => handleTrayClick(idx)}
                className={`relative flex h-full min-h-11 w-full items-center justify-center rounded-xl border-2 bg-[var(--tb-card)] p-1 transition-all touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-gold)] ${
                  meta.placed
                    ? 'cursor-default border-dashed border-[var(--tb-bd)] opacity-35'
                    : isDragging
                      ? 'scale-95 border-[var(--tb-gold)] opacity-25'
                      : isSelected
                        ? 'border-[var(--tb-gold)] bg-[var(--tb-card-hi)] shadow-sm'
                        : !meta.fits
                          ? 'border-[var(--tb-bd)] opacity-50'
                          : 'cursor-grab border-[var(--tb-bd)] hover:border-[var(--tb-frame2)] active:cursor-grabbing'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 left-1.5 font-mono text-[10px] font-extrabold text-[var(--tb-soft)]"
                >
                  {idx + 1}
                </span>
                <canvas
                  ref={(el) => {
                    trayCanvasRefs.current[idx] = el
                  }}
                  className="pointer-events-none block h-full w-full"
                  aria-hidden="true"
                />
              </button>
            )
          })}
        </div>

        {/* Non-overlapping Toast (z-30 > modal z-20) */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="tile-bloom-toast"
            className="pointer-events-none absolute top-2.5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--tb-gold)] bg-[var(--tb-ink)] px-3.5 py-1 font-mono text-xs font-bold text-[var(--tb-card)] shadow-lg"
          >
            {toast}
          </div>
        )}

        {/* Inline Scorecard / No Moves Left Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showScorecard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tile-bloom-report-title"
            data-testid="tile-bloom-scorecard"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--tb-card)] p-3 text-[var(--tb-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--tb-soft)]">
                  {hud.mode === 'daily'
                    ? `DAILY #${hud.dayNumber} · ${hud.dayKey} · ${utcCountdown} UTC`
                    : 'ENDLESS BOTANICAL GARDEN'}
                </p>
                <h2 id="tile-bloom-report-title" className="font-display text-base leading-tight font-extrabold">
                  {hud.rescueUsed ? 'Run Complete' : 'No Moves Left'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScorecard(false)}
                aria-label="Close summary"
                data-testid="tile-bloom-close-scorecard"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--tb-frame2)] bg-[var(--tb-bg)] text-base font-bold text-[var(--tb-ink)] hover:bg-[var(--tb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-gold)]"
              >
                ×
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--tb-gold-bd)] bg-[var(--tb-gold-bg)] px-3 py-2 font-mono text-xs font-extrabold">
              <span>
                {medal.icon} {medal.label}
              </span>
              <span>{hud.mode === 'daily' ? `Daily #${hud.dayNumber}` : 'Endless'}</span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="rounded-xl border border-[var(--tb-bd)] bg-[var(--tb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--tb-soft)]">Score</p>
                <p className="text-base font-black tabular-nums" data-testid="tile-bloom-final-score">
                  {hud.score.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--tb-bd)] bg-[var(--tb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--tb-soft)]">Peak</p>
                <p className="text-base font-black tabular-nums">×{Math.max(1, hud.peakStreak)}</p>
              </div>
              <div className="rounded-xl border border-[var(--tb-bd)] bg-[var(--tb-bg)] py-1.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--tb-soft)]">Lines</p>
                <p className="text-base font-black tabular-nums">{hud.linesCleared}</p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              {!hud.rescueUsed && hud.gameOver && (
                <button
                  type="button"
                  onClick={triggerBloomRescue}
                  data-testid="tile-bloom-rescue"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--tb-gold-lo)] bg-[var(--tb-gold)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-ink)]"
                >
                  ✦ BLOOM RESCUE · CLEAR CENTER 4×4 (1/RUN)
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyShare}
                data-testid="tile-bloom-copy-result"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--tb-ink)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--tb-card)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-gold)]"
              >
                {copyStatus === 'copied' ? 'COPIED ✓' : 'COPY MOSAIC RESULT'}
              </button>

              {copyStatus === 'fallback' && (
                <div className="mt-1" data-testid="tile-bloom-copy-fallback">
                  <textarea
                    ref={fallbackRef}
                    readOnly
                    value={shareText}
                    aria-label="Shareable Tile Bloom mosaic result"
                    className="h-24 w-full resize-none rounded-lg border border-[var(--tb-gold)] bg-[var(--tb-card-hi)] p-2 font-mono text-[11px] text-[var(--tb-ink)] select-text"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={resetCurrentRun}
                  data-testid="tile-bloom-play-again"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--tb-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-ink)]"
                >
                  NEW RUN
                </button>
                <button
                  type="button"
                  onClick={() => switchMode(hud.mode === 'daily' ? 'endless' : 'daily')}
                  data-testid="tile-bloom-switch-mode"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--tb-frame2)] bg-[var(--tb-bg)] px-3 font-mono text-xs font-extrabold tracking-wide text-[var(--tb-ink)] hover:bg-[var(--tb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-gold)]"
                >
                  {hud.mode === 'daily' ? 'ENDLESS →' : 'DAILY →'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline How-to-Play Dialog (contained inside fixed workspace -> 0.0000 CLS) */}
        {showInfo && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tile-bloom-info-title"
            data-testid="tile-bloom-info-modal"
            className="absolute inset-1 z-20 flex flex-col overflow-y-auto rounded-xl border-2 border-garden-ink bg-[var(--tb-card)] p-3 text-[var(--tb-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="tile-bloom-info-title" className="font-mono text-sm font-extrabold tracking-wide">
                HOW TO PLAY · TILE BLOOM
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close guide"
                data-testid="tile-bloom-close-info"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--tb-frame2)] bg-[var(--tb-bg)] text-base font-bold text-[var(--tb-ink)] hover:bg-[var(--tb-bg2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-gold)]"
              >
                ×
              </button>
            </div>
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--tb-soft)]">
              <p className="rounded-lg border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--tb-ink)]">8×8 BOTANICAL COMBOS</strong> — Place all 3 ceramic
                pieces onto the stone grid to deal a fresh guaranteed-placeable tray. Completing any full row or column
                glows gold before you drop and clears simultaneously.
              </p>
              <p className="rounded-lg border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--tb-ink)]">CROSS BLOOM &amp; STREAKS</strong> — Clearing rows
                and columns together adds <strong className="font-mono text-[var(--tb-ink)]">+30 Cross Bloom</strong>.
                Consecutive clearing turns multiply line scores by{' '}
                <strong className="font-mono text-[var(--tb-ink)]">×2, ×3, ×4…</strong> Emptying the entire board
                earns <strong className="font-mono text-[var(--tb-ink)]">ALL CLEAR +500</strong>.
              </p>
              <p className="rounded-lg border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2.5 py-1.5">
                <strong className="font-mono text-[var(--tb-ink)]">BLOOM RESCUE &amp; KEYS</strong> — Stuck? Clear the
                dashed center 4×4 sanctuary once per run. Drag &amp; drop, tap-to-place, or press{' '}
                <strong className="font-mono text-[var(--tb-ink)]">1–3</strong>,{' '}
                <strong className="font-mono text-[var(--tb-ink)]">Arrows</strong>, and{' '}
                <strong className="font-mono text-[var(--tb-ink)]">Enter/Space</strong>.
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10.5px] font-bold">
              <span className="rounded-full border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2 py-0.5">🥉 400</span>
              <span className="rounded-full border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2 py-0.5">🥈 900</span>
              <span className="rounded-full border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2 py-0.5">🥇 1,600</span>
              <span className="rounded-full border border-[var(--tb-bd)] bg-[var(--tb-bg)] px-2 py-0.5">👑 2,500</span>
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--tb-sage)] px-3 font-mono text-xs font-extrabold tracking-wide text-white hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tb-ink)]"
            >
              BACK TO BOARD
            </button>
          </div>
        )}
      </div>

      {/* Fixed viewport drag overlay canvas (pointer-events-none, zero layout impact) */}
      <canvas
        ref={dragCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 h-screen w-screen"
      />
      <div className="sr-only" aria-live="polite">
        {liveStatus}
      </div>
    </div>
  )
}
