'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  GRID,
  EXIT_ROW,
  LEVELS,
  LEVEL_PAR,
  type Block,
  type State,
  bloomRating,
  fromLevel,
  gardenMap,
  isSolved,
  maxSlide,
  pieceKind,
  slide,
} from '@/lib/games/unblock/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { recordResult } from '@/lib/gameStats'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { BloomFlower, Chevron, GardenBed, GardenGate, GardenPiece, INK, Ladybug, MapPlot, PATH_SOIL } from './UnblockGardenArt'

// -- presentation ------------------------------------------------------------

// #287 정원 길 트기: 네온 블록 → 손그림 정원 조각(통나무·자작나무·생울타리·꽃 상자), 목표 = 무당벌레.
/** 꽃 평가 음(장조 1·3·5도) — 덮개가 뜰 때 핀 꽃 수만큼 한 음씩. */
const BLOOM_PITCH = [1, 1.26, 1.5]

const pct = (n: number) => `${(n / GRID) * 100}%`

// Progress persisted alongside the leaderboard number.
interface Progress {
  best: Record<number, number> // level index → fewest moves
  cur: number // last level opened
}

function loadProgress(slug: string): Progress {
  try {
    const raw = localStorage.getItem(`${slug}:progress`)
    if (raw) {
      const o = JSON.parse(raw) as Partial<Progress>
      if (o && typeof o === 'object') {
        return {
          best: o.best && typeof o.best === 'object' ? (o.best as Record<number, number>) : {},
          cur: typeof o.cur === 'number' ? o.cur : 0,
        }
      }
    }
  } catch {
    /* ignore */
  }
  return { best: {}, cur: 0 }
}

// Drag bookkeeping (component-local; never in the pure engine).
interface Drag {
  id: string
  axis: 'h' | 'v'
  startX: number
  startY: number
  cellPx: number
  minPx: number // most-negative legal pixel offset (left/up)
  maxPx: number // most-positive legal pixel offset (right/down)
  offPx: number // current clamped pixel offset along the axis
  moved: boolean // crossed the tap→drag threshold
}

const TAP_SLOP = 6 // px of movement below which a press counts as a tap

export function GameUnblock({ storageKey }: { storageKey: string }) {
  const slug = storageKey.replace(/^best:/, '')

  // SSR-safe: build the level on the client only.
  const [state, setState] = useState<State | null>(null)
  const [history, setHistory] = useState<State[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [best, setBest] = useState<Record<number, number>>({})
  const [solvedCount, setSolvedCount] = useState(0)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [escaping, setEscaping] = useState(false)
  const [overlayShown, setOverlayShown] = useState(false)
  // A just-dropped block is already under the finger — commit WITHOUT a slide
  // animation (tap/keyboard moves, by contrast, animate for juice).
  const [justDragged, setJustDragged] = useState<string | null>(null)

  const { play, muted, toggleMuted } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const stateRef = useRef<State | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const bestRef = useRef<Record<number, number>>({})
  const wonRef = useRef(false)
  const timers = useRef<number[]>([])

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
  }, [])

  useEffect(() => () => clearTimers(), [clearTimers])

  const commit = useCallback((next: State) => {
    stateRef.current = next
    setState(next)
  }, [])

  const persist = useCallback(
    (nextBest: Record<number, number>, cur: number) => {
      try {
        localStorage.setItem(`${slug}:progress`, JSON.stringify({ best: nextBest, cur }))
        // best:<slug> = distinct levels solved (a plain, monotone leaderboard number).
        localStorage.setItem(storageKey, String(Object.keys(nextBest).length))
      } catch {
        /* storage unavailable */
      }
    },
    [slug, storageKey],
  )

  const openLevel = useCallback(
    (index: number) => {
      const idx = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length
      clearTimers()
      wonRef.current = false
      setEscaping(false)
      setOverlayShown(false)
      setHistory([])
      setSel(null)
      setDrag(null)
      commit(fromLevel(idx))
      persist(bestRef.current, idx)
    },
    [clearTimers, commit, persist],
  )

  // Bootstrap.
  useEffect(() => {
    const p = loadProgress(slug)
    bestRef.current = p.best
    setBest(p.best)
    setSolvedCount(Object.keys(p.best).length)
    wonRef.current = false
    setEscaping(false)
    setOverlayShown(false)
    setHistory([])
    setSel(null)
    commit(fromLevel(p.cur))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const handleWin = useCallback(
    (next: State) => {
      wonRef.current = true
      const prevBest = bestRef.current[next.levelIndex]
      const nextBest = { ...bestRef.current }
      if (prevBest == null || next.moves < prevBest) nextBest[next.levelIndex] = next.moves
      bestRef.current = nextBest
      setBest(nextBest)
      setSolvedCount(Object.keys(nextBest).length)
      persist(nextBest, next.levelIndex)
      recordResult(slug, { won: true })
      // Satisfying escape: let the target slide out the right, THEN reveal the
      // win overlay (whose backdrop would otherwise hide the escape).
      if (reducedRef.current) {
        play('win')
        setOverlayShown(true)
      } else {
        setEscaping(true)
        timers.current.push(window.setTimeout(() => play('win'), 110))
        timers.current.push(window.setTimeout(() => setOverlayShown(true), 470))
      }
    },
    [persist, play, reducedRef, slug],
  )

  /** Apply a slide by `delta` cells to `id`. Returns whether it moved. */
  const applySlide = useCallback(
    (id: string, delta: number): boolean => {
      const cur = stateRef.current
      if (!cur || cur.status !== 'playing') return false
      const next = slide(cur, id, delta)
      if (next === cur) return false // illegal / no-op
      setHistory((h) => [...h, cur])
      commit(next)
      if (isSolved(next)) handleWin(next)
      else play('move')
      return true
    },
    [commit, handleWin, play],
  )

  const undo = useCallback(() => {
    if (wonRef.current) return
    setHistory((h) => {
      if (h.length === 0) return h
      commit(h[h.length - 1])
      setSel(null)
      play('flip')
      return h.slice(0, -1)
    })
  }, [commit, play])

  const resetLevel = useCallback(() => {
    const cur = stateRef.current
    if (cur) openLevel(cur.levelIndex)
  }, [openLevel])

  const nextLevel = useCallback(() => {
    const cur = stateRef.current
    openLevel((cur?.levelIndex ?? 0) + 1)
  }, [openLevel])

  // 덮개가 뜨면 핀 꽃 수만큼 한 음씩 오르는 소리(표시 전용 — 점수·저장과 무관).
  const shownRating = state && state.status === 'won' ? bloomRating(state.moves, LEVEL_PAR[state.levelIndex]) : 0
  useEffect(() => {
    if (!overlayShown || shownRating === 0) return
    const ids = BLOOM_PITCH.slice(0, shownRating).map((pitch, i) =>
      window.setTimeout(() => play('match', { pitch }), 260 + i * 170),
    )
    return () => ids.forEach((t) => window.clearTimeout(t))
  }, [overlayShown, shownRating, play])

  // -- pointer drag (axis-locked, clamps to the legal range) -----------------

  const onBlockPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, b: Block) => {
      const cur = stateRef.current
      const board = boardRef.current
      if (!cur || cur.status !== 'playing' || !board) return
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      const cellPx = board.getBoundingClientRect().width / GRID
      const maxPos = maxSlide(cur, b.id, 1)
      const maxNeg = maxSlide(cur, b.id, -1)
      setSel(b.id)
      setDrag({
        id: b.id,
        axis: b.dir,
        startX: e.clientX,
        startY: e.clientY,
        cellPx,
        minPx: -maxNeg * cellPx,
        maxPx: maxPos * cellPx,
        offPx: 0,
        moved: false,
      })
    },
    [],
  )

  const onBlockPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    setDrag((d) => {
      if (!d) return d
      const raw = d.axis === 'h' ? e.clientX - d.startX : e.clientY - d.startY
      const offPx = Math.max(d.minPx, Math.min(d.maxPx, raw))
      const moved = d.moved || Math.abs(raw) > TAP_SLOP
      return { ...d, offPx, moved }
    })
  }, [])

  // 스크롤이 시작되면 브라우저가 pointercancel을 보낸다 — 슬라이드를 확정하지 않고 취소한다.
  const cancelDrag = useCallback(() => setDrag(null), [])

  const endDrag = useCallback(() => {
    setDrag((d) => {
      if (!d) return null
      if (d.moved) {
        const cells = Math.round(d.offPx / d.cellPx)
        if (cells !== 0) {
          setJustDragged(d.id) // suppress the slide tween for the dropped block
          timers.current.push(window.setTimeout(() => setJustDragged(null), 40))
          applySlide(d.id, cells)
        } else {
          play('flip') // dragged but couldn't advance — a soft wall/neighbour bump
        }
      }
      // A tap (not moved) leaves the block selected for tap-to-destination.
      return null
    })
  }, [applySlide, play])

  // -- tap a destination cell (fallback for the selected block) --------------

  const onCellTap = useCallback(
    (r: number, c: number) => {
      const cur = stateRef.current
      if (!cur || cur.status !== 'playing' || !sel) return
      const b = cur.blocks.find((x) => x.id === sel)
      if (!b) return
      let delta = 0
      if (b.dir === 'h' && r === b.row) {
        delta = c < b.col ? c - b.col : c >= b.col + b.len ? c - (b.col + b.len - 1) : 0
      } else if (b.dir === 'v' && c === b.col) {
        delta = r < b.row ? r - b.row : r >= b.row + b.len ? r - (b.row + b.len - 1) : 0
      } else {
        setSel(null) // tapped off the block's track — just put it down, quietly
        return
      }
      if (delta === 0) {
        setSel(null)
        return
      }
      const sign: 1 | -1 = delta > 0 ? 1 : -1
      const clamped = Math.max(-maxSlide(cur, sel, -1), Math.min(maxSlide(cur, sel, 1), delta))
      if (clamped === 0 || Math.sign(clamped) !== sign) {
        play('error') // an on-track move that's fully blocked — invalid
        return
      }
      applySlide(sel, clamped)
    },
    [applySlide, play, sel],
  )

  // Keyboard: arrows nudge the selected block along its axis; U/R/N shortcuts.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      const cur = stateRef.current
      const b = sel && cur ? cur.blocks.find((x) => x.id === sel) : undefined
      switch (e.key) {
        case 'ArrowLeft':
          if (b?.dir === 'h') {
            e.preventDefault()
            applySlide(b.id, -1)
          }
          break
        case 'ArrowRight':
          if (b?.dir === 'h') {
            e.preventDefault()
            applySlide(b.id, 1)
          }
          break
        case 'ArrowUp':
          if (b?.dir === 'v') {
            e.preventDefault()
            applySlide(b.id, -1)
          }
          break
        case 'ArrowDown':
          if (b?.dir === 'v') {
            e.preventDefault()
            applySlide(b.id, 1)
          }
          break
        case 'u':
        case 'U':
          e.preventDefault()
          undo()
          break
        case 'r':
        case 'R':
          e.preventDefault()
          resetLevel()
          break
        case 'n':
        case 'N':
          e.preventDefault()
          nextLevel()
          break
        case 'Escape':
          setSel(null)
          break
      }
    },
    [applySlide, nextLevel, resetLevel, sel, undo],
  )

  // -- render ----------------------------------------------------------------

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-120 select-none">
        <div className="aspect-square rounded-xl bg-surface" data-testid="unblock-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const idx = state.levelIndex
  const level = LEVELS[idx]
  const par = LEVEL_PAR[idx]
  const bestHere = best[idx]
  const won = state.status === 'won'
  const beatPar = won && state.moves <= par
  const rating = won ? bloomRating(state.moves, par) : 0
  const map = gardenMap(best)
  const bloomed = map.filter((n) => n > 0).length
  const fullBloom = map.filter((n) => n === 3).length

  const slideTrans = reduced ? 'none' : 'left .14s cubic-bezier(.2,.8,.3,1), top .14s cubic-bezier(.2,.8,.3,1)'

  const hint = (
    <span data-testid="unblock-hint">
      {won
        ? 'The ladybug is out! Pick the next level to keep going.'
        : 'Guide the red ladybug out through the garden gate on the right. Drag a piece (or tap it, then tap where to go) — pieces only slide along their length.'}
    </span>
  )

  const headerExtra = (
    <>
      <label className="sr-only" htmlFor="unblock-level">
        Level
      </label>
      <select
        id="unblock-level"
        value={idx}
        onChange={(e) => openLevel(Number(e.target.value))}
        data-testid="level-select"
        // 가장 긴 레벨 이름만큼 넓어지면 폰(360, 리눅스 글꼴)에서 헤더 줄이 화면을 넘는다 → 폭 상한(긴 이름은 잘려 보이고, 펼친 목록에선 전부 보인다)
        // 터치 기기: 글자 16px(iOS 포커스 확대 방지)·누르는 높이 44px — 장부 UX 항목(#287).
        // 마우스 기기(pointer-fine)는 예전 크기 그대로 — 1366×768에서 판이 아래로 밀려 첫 화면을 넘지 않게.
        className="min-h-11 max-w-40 rounded-lg border border-border bg-surface/80 px-2.5 py-1.5 text-base font-semibold pointer-fine:min-h-0 pointer-fine:text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {LEVELS.map((lv, i) => (
          <option key={lv.id} value={i}>
            {i + 1}. {lv.name} · par {LEVEL_PAR[i]}
            {best[i] != null ? ' ✓' : ''}
          </option>
        ))}
      </select>
      <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
        <span className="text-fg-muted">Par</span>{' '}
        <span className="font-bold text-accent" data-testid="par">
          {par}
        </span>
        {bestHere != null && (
          <>
            {' · '}
            <span className="text-fg-muted">Best</span>{' '}
            <span className="font-bold text-neon-green" data-testid="best-moves">
              {bestHere}
            </span>
          </>
        )}
      </span>
    </>
  )

  return (
    <GameShell
      stats={[
        { label: 'Solved', value: solvedCount, testId: 'solved' },
        { label: 'Moves', value: state.moves, testId: 'moves' },
      ]}
      headerExtra={headerExtra}
      onNewGame={resetLevel}
      newGameLabel="Reset"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-120"
    >
      {/* Board + exit lane. Extra right padding holds the garden gate.
          overflow-x-clip: 무당벌레가 문 밖으로 빠져나가는 연출이 페이지 가로 넘침을 만들지 않게(#287 전: 390에서 515px). */}
      <div className="relative overflow-x-clip pr-6 sm:pr-7">
        <div
          ref={boardRef}
          role="group"
          aria-label={`Unblock level ${idx + 1}: ${level.name}`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          data-testid="unblock-board"
          className="relative aspect-square w-full rounded-xl border-2 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          style={{ borderColor: INK, background: '#9ccf72', boxShadow: '0 4px 0 #3a2410' }}
        >
          {/* 잔디 화단 + 출구 줄 흙길 */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[10px]">
            <GardenBed grid={GRID} exitRow={EXIT_ROW} />
          </div>

          {/* 출구 틈 — 오른쪽 담이 출구 줄에서 흙길로 열린다 */}
          <div
            className="pointer-events-none absolute"
            style={{ top: `calc(${pct(EXIT_ROW)} + 4px)`, height: `calc(${pct(1)} - 8px)`, right: -3, width: 4, background: PATH_SOIL }}
            aria-hidden="true"
          />

          {/* Destination-tap layer (only meaningful when a block is selected) */}
          {Array.from({ length: GRID }).map((_, r) =>
            Array.from({ length: GRID }).map((__, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                tabIndex={-1}
                aria-label={`Cell row ${r + 1} column ${c + 1}`}
                onClick={() => onCellTap(r, c)}
                className="absolute border-0 bg-transparent p-0"
                style={{
                  left: pct(c),
                  top: pct(r),
                  width: pct(1),
                  height: pct(1),
                  cursor: sel ? 'pointer' : 'default',
                }}
              />
            )),
          )}

          {/* Blocks — 손그림 정원 조각, 목표는 무당벌레 */}
          {state.blocks.map((b) => {
            const isSel = sel === b.id
            const isDragging = drag?.id === b.id
            const dragT =
              isDragging && drag
                ? drag.axis === 'h'
                  ? `translateX(${drag.offPx}px)`
                  : `translateY(${drag.offPx}px)`
                : undefined
            // The target's celebratory escape: slide out the gate and fade.
            const escapeT = b.target && escaping && !reduced ? 'translateX(150%)' : undefined
            return (
              <div
                key={b.id}
                data-testid={b.target ? 'target-block' : 'block'}
                data-block={b.id}
                onPointerDown={(e) => onBlockPointerDown(e, b)}
                onPointerMove={onBlockPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={cancelDrag}
                className="absolute flex items-center justify-center"
                style={{
                  left: pct(b.col),
                  top: pct(b.row),
                  width: pct(b.dir === 'h' ? b.len : 1),
                  height: pct(b.dir === 'v' ? b.len : 1),
                  padding: 3,
                  cursor: won ? 'default' : 'grab',
                  // 블록 축 방향 제스처만 게임이 받고 수직 방향은 페이지 스크롤로 넘긴다.
                  touchAction: b.dir === 'h' ? 'pan-y' : 'pan-x',
                  zIndex: isDragging ? 30 : isSel ? 20 : 10,
                  transform: escapeT ?? dragT,
                  opacity: b.target && escaping ? 0 : 1,
                  transition:
                    isDragging || justDragged === b.id
                      ? 'none'
                      : b.target && escaping && !reduced
                        ? 'transform .4s cubic-bezier(.4,0,.9,.4), opacity .4s ease .12s'
                        : slideTrans,
                }}
              >
                <span
                  className="block h-full w-full"
                  style={{
                    // 고른 조각 = 크림빛 테두리 빛, 끄는 중 = 들어 올린 그림자
                    filter: isDragging
                      ? 'drop-shadow(0 6px 3px rgba(58,36,16,.45)) drop-shadow(0 0 4px #fff3b0)'
                      : isSel
                        ? 'drop-shadow(0 0 3px #fff3b0) drop-shadow(0 0 6px #fff3b0)'
                        : 'drop-shadow(0 3px 0 rgba(58,36,16,.35))',
                  }}
                >
                  {b.target ? <Ladybug /> : <GardenPiece kind={pieceKind(b.id)} len={b.len} dir={b.dir} />}
                </span>
              </div>
            )
          })}

          <GameOverlay
            show={won && overlayShown}
            variant="win"
            title={beatPar ? 'Perfect escape!' : 'Escaped!'}
            testId="game-over"
            tone="cozy"
            compact
          >
            <div className="flex flex-col items-center gap-1 text-sm">
              <div data-testid="bloom-rating" data-rating={rating} role="img" aria-label={`${rating} of 3 flowers`} className="flex items-end gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`block h-10 w-9 ${i < rating && !reduced ? 'unblock-bloom-in' : ''}`}
                    style={{ animationDelay: `${260 + i * 170}ms` }}
                  >
                    <BloomFlower open={i < rating} i={i} />
                  </span>
                ))}
              </div>
              <p>
                Solved in <span className="font-bold text-[#a0561b]">{state.moves}</span> moves
                <span className="text-[#7a5230]"> · par {par}</span>
              </p>
              {beatPar ? (
                <p className="font-semibold text-[#3f7a3a]">Optimal solution — full bloom!</p>
              ) : (
                <p className="text-[#7a5230]">
                  Best here: {bestHere ?? state.moves}
                  {rating < 3 ? ` · ${par} moves for 3 flowers` : ''}
                </p>
              )}
            </div>
            <GameButton onClick={nextLevel} data-testid="next-level">
              <span className="inline-flex items-center gap-1.5">
                Next level <Chevron dir="right" />
              </span>
            </GameButton>
          </GameOverlay>
        </div>

        {/* 정원 문 — 출구 틈 바로 밖 */}
        <div
          className="pointer-events-none absolute w-6 sm:w-7"
          style={{ top: pct(EXIT_ROW), height: pct(1), right: 0 }}
          aria-hidden="true"
        >
          <GardenGate pulse={!reduced && !won} />
        </div>
      </div>

      {/* Controls */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <GameButton variant="ghost" onClick={undo} disabled={history.length === 0 || won} data-testid="undo">
          Undo
        </GameButton>
        <GameButton variant="ghost" onClick={() => openLevel(idx - 1)} disabled={idx === 0}>
          <span className="inline-flex items-center gap-1.5">
            <Chevron dir="left" /> Prev
          </span>
        </GameButton>
        <GameButton onClick={nextLevel}>
          <span className="inline-flex items-center gap-1.5">
            Next <Chevron dir="right" />
          </span>
        </GameButton>
      </div>

      {/* 정원 지도 — 27레벨, 칸마다 그 레벨 최고 기록의 꽃 수(기존 unblock:progress를 읽기만) */}
      <section data-testid="garden-map" aria-label="Garden map" className="mt-4 rounded-xl border-2 px-3 py-2.5" style={{ borderColor: INK, background: '#fff3dc', color: INK }}>
        <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
          <span className="font-bold">Garden map</span>
          <span className="text-[#7a5230]">
            {bloomed} of {LEVELS.length} bloomed · {fullBloom} in full bloom
          </span>
        </p>
        <div className="grid grid-cols-9 gap-1">
          {map.map((n, i) => (
            <span
              key={i}
              data-plot={i + 1}
              data-bloom={n}
              title={`Level ${i + 1}: ${n} of 3 flowers`}
              className={`block aspect-square rounded-md ${i === idx ? 'ring-2 ring-[#a0561b]' : ''}`}
              style={{ background: i === idx ? '#fbe2b4' : 'transparent' }}
            >
              <MapPlot bloom={n} />
            </span>
          ))}
        </div>
      </section>
    </GameShell>
  )
}
