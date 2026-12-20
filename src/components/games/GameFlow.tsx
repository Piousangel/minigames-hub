'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type Cell,
  type FlowState,
  LEVELS,
  LEVEL_COUNT,
  clearAll,
  clearPath,
  connectedCount,
  createLevel,
  difficultyOf,
  endpointColorAt,
  eq,
  extendPath,
  filledCount,
  isConnected,
  ownerAt,
  startPath,
  totalCells,
} from '@/lib/games/flow/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { recordResult } from '@/lib/gameStats'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { PlayZone } from '@/components/game-shell/PlayZone'
import { FlowBlockFx, FlowCelebration, FlowFillNudge, FlowLinkPop } from './FlowFx'
import {
  FlowEndpointGlyph,
  FlowSoilTexture,
  GARDEN_BOARD,
  NEON_ON_PAPER,
  U,
  cellCenter,
  flowCellBackground,
  pipePaint,
  pipePalette,
} from './flowArt'
import {
  BLOCK_CLEAR_MS,
  BLOCK_VIBRATE_MS,
  FILL_NUDGE_HINT,
  LINK_VIBRATE_MS,
  RESULT_PEEK,
  WIN_VIBRATE_MS,
  blockerColorAt,
  linkPitch,
  needsFillNudge,
  resultDelay,
  scheduleResult,
  tickPitch,
  vibratePulse,
} from './flowFeel'

/** 셸 폭: 폰·태블릿은 판 폭(26rem), lg는 판 + 간격 + 옆 칸(12rem) — 헤더가 한 줄이 된다(카드 779 D4) */
const SHELL_W = 'max-w-[26rem] lg:max-w-[39.25rem]'
/** 레벨에 적힌 색 순서(칸 'tick' 음을 색마다 다르게) */
const colorIndex = (s: FlowState, color: string) => Math.max(0, s.pairs.findIndex((p) => p.color === color))

export function GameFlow({ storageKey }: { storageKey: string }) {
  const [state, setState] = useState<FlowState | null>(null)
  const [history, setHistory] = useState<FlowState[]>([])
  const [best, setBest] = useState(0)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const { reduced, reducedRef } = useReducedMotion()
  // 카드 779: 푸는 순간 판 위 보상(winFx) → resultDelay 뒤 결과 창(resultShown). 판이 바뀌면 둘 다 버린다.
  const [winFx, setWinFx] = useState<{ id: number; lead: string; origin: Cell } | null>(null)
  const [resultShown, setResultShown] = useState(false)
  const resultCancel = useRef<(() => void) | null>(null)
  const winSeq = useRef(0)
  // 카드 779 D3: 한 줄을 이은 순간 그 줄이 굵어지고 두 끝점 고리가 퍼진다(이을 때마다 key로 다시)
  const [linkFx, setLinkFx] = useState<{ id: number; color: string } | null>(null)
  // 카드 779 D3: 막힌 칸으로 끌었을 때 파이프 머리 튕김 + 막은 파이프 한 번 깜빡임
  const [blockFx, setBlockFx] = useState<{ id: number; color: string; blocker: string | null; from: Cell; to: Cell } | null>(null)
  const blockTimer = useRef<number | null>(null)

  const slug = storageKey.replace(/^best:/, '')
  const levelKey = `${slug}:level`

  const stateRef = useRef<FlowState | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const dragColorRef = useRef<string | null>(null)
  const lastCellRef = useRef<Cell | null>(null)
  const grabCellRef = useRef<Cell | null>(null)
  const startedRef = useRef(false)
  const strokeStartRef = useRef<FlowState | null>(null)
  const prevWonRef = useRef(false)

  const commit = useCallback((next: FlowState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const clearBlockFx = useCallback(() => {
    if (blockTimer.current !== null) {
      window.clearTimeout(blockTimer.current)
      blockTimer.current = null
    }
    setBlockFx(null)
  }, [])

  const triggerBlock = useCallback(
    (s: FlowState, color: string, from: Cell, to: Cell) => {
      play('error')
      vibratePulse(BLOCK_VIBRATE_MS, mutedRef.current)
      if (reducedRef.current) return
      if (blockTimer.current !== null) window.clearTimeout(blockTimer.current)
      const blocker = blockerColorAt(s, to, color)
      setBlockFx({ id: ++winSeq.current, color, blocker, from, to })
      blockTimer.current = window.setTimeout(() => {
        blockTimer.current = null
        setBlockFx(null)
      }, BLOCK_CLEAR_MS)
    },
    [play, reducedRef],
  )

  /** 지연 중인 결과 창 예약·판 위 보상을 버린다 — Undo·Clear·Restart·Prev/Next·레벨 바뀜 */
  const clearWinFx = useCallback(() => {
    resultCancel.current?.()
    resultCancel.current = null
    clearBlockFx()
    setWinFx(null)
    setLinkFx(null)
    setResultShown(false)
  }, [clearBlockFx])
  useEffect(
    () => () => {
      resultCancel.current?.()
      if (blockTimer.current !== null) window.clearTimeout(blockTimer.current)
    },
    [],
  )

  const persistWin = useCallback(
    (s: FlowState) => {
      const reached = s.levelIndex + 1
      try {
        const stored = Number(localStorage.getItem(storageKey))
        const prev = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0
        if (reached > prev) {
          localStorage.setItem(storageKey, String(reached)) // PLAIN NUMBER for leaderboard
          setBest(reached)
        }
      } catch {
        /* storage unavailable */
      }
      recordResult(slug, { won: true })
    },
    [storageKey, slug],
  )

  const loadLevel = useCallback(
    (idx: number) => {
      const norm = ((idx % LEVEL_COUNT) + LEVEL_COUNT) % LEVEL_COUNT
      prevWonRef.current = false
      clearWinFx()
      dragColorRef.current = null
      lastCellRef.current = null
      grabCellRef.current = null
      startedRef.current = false
      strokeStartRef.current = null
      setHistory([])
      try {
        localStorage.setItem(levelKey, String(norm))
      } catch {
        /* ignore */
      }
      commit(createLevel(norm))
    },
    [commit, levelKey, clearWinFx],
  )

  // Bootstrap (client only — no Date/random in render).
  useEffect(() => {
    let bestVal = 0
    let lvl = 0
    try {
      const b = Number(localStorage.getItem(storageKey))
      if (Number.isFinite(b) && b > 0) bestVal = Math.floor(b)
      const l = Number(localStorage.getItem(levelKey))
      if (Number.isFinite(l) && l >= 0 && l < LEVEL_COUNT) lvl = Math.floor(l)
    } catch {
      /* ignore */
    }
    setBest(bestVal)
    loadLevel(lvl)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  // 첫 칸 소리가 AudioContext를 만들며 첫 끌기 프레임을 멈췄다(CPU 4배 92ms, 카드 779 진단). 판이 뜬 뒤 쉬는 틈에 미리 만든다. 쉬는 틈에는 만들어서 멈춰 두고(링크로 들어와 이미 활성화된 문서에서도 첫 누름 전 오디오가 돌지 않게), 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted)

  // -- pointer → cell mapping ------------------------------------------------

  const cellFromEvent = useCallback((clientX: number, clientY: number): Cell | null => {
    const el = boardRef.current
    const s = stateRef.current
    if (!el || !s) return null
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null
    const c = Math.min(s.size - 1, Math.max(0, Math.floor((x / rect.width) * s.size)))
    const r = Math.min(s.size - 1, Math.max(0, Math.floor((y / rect.height) * s.size)))
    return [r, c]
  }, [])

  // -- drag lifecycle --------------------------------------------------------

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = stateRef.current
      if (!s || s.status === 'won') return
      const cell = cellFromEvent(e.clientX, e.clientY)
      if (!cell) return
      const color = endpointColorAt(s, cell) ?? ownerAt(s, cell)
      if (!color) return // pressed a blank cell — nothing to grab
      e.preventDefault()
      warm() // 사용자 입력 안에서 오디오 resume(만들기는 미리 해 둠)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* older browsers */
      }
      // Defer startPath until the finger actually MOVES to a new cell — a plain
      // tap must never chop or reset a pipe (only a drag redraws).
      strokeStartRef.current = s
      dragColorRef.current = color
      grabCellRef.current = cell
      lastCellRef.current = cell
      startedRef.current = false
    },
    [cellFromEvent, warm],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const color = dragColorRef.current
      if (!color) return
      const target = cellFromEvent(e.clientX, e.clientY)
      if (!target) return
      if (lastCellRef.current && eq(lastCellRef.current, target)) return
      lastCellRef.current = target
      e.preventDefault()

      let s = stateRef.current as FlowState
      const before = s
      const wasConnected = isConnected(before, color)
      let moved = false
      let steppedAny = false
      let guard = 0
      const budget = s.size * s.size + 2

      // First real movement: NOW grab the pipe (start at an endpoint, or truncate
      // our own pipe to the grabbed cell) so it follows the finger.
      if (!startedRef.current) {
        startedRef.current = true
        const grab = grabCellRef.current
        if (grab) {
          const started = startPath(s, color, grab)
          if (started !== s) {
            s = started
            moved = true
          }
        }
      }

      // RETRACT: if the finger is on a cell already in our own pipe, snap the
      // head back to it (drop everything after). Robust even for curved pipes
      // and fast backward drags — the classic Flow behaviour.
      {
        const path = s.paths[color]
        if (path && path.length > 1) {
          const idx = path.findIndex((c) => eq(c, target))
          if (idx >= 0 && idx < path.length - 1) {
            const retracted = startPath(s, color, target)
            if (retracted !== s) {
              clearBlockFx()
              commit(retracted)
              play('tick', { pitch: tickPitch(colorIndex(retracted, color), retracted.paths[color]?.length ?? 0) })
              return
            }
          }
        }
      }

      // Walk the head toward the finger one orthogonal step at a time so a fast
      // drag that skips cells still lays a continuous pipe (forgiving feel).
      for (;;) {
        const path = s.paths[color]
        if (!path || path.length === 0) break
        const head = path[path.length - 1]
        if (eq(head, target)) break
        if (guard++ > budget) break
        const dr = Math.sign(target[0] - head[0])
        const dc = Math.sign(target[1] - head[1])
        const cands: Cell[] = []
        // Prefer the longer remaining axis first, then try the other (L-routes).
        if (Math.abs(target[0] - head[0]) >= Math.abs(target[1] - head[1])) {
          if (dr !== 0) cands.push([head[0] + dr, head[1]])
          if (dc !== 0) cands.push([head[0], head[1] + dc])
        } else {
          if (dc !== 0) cands.push([head[0], head[1] + dc])
          if (dr !== 0) cands.push([head[0] + dr, head[1]])
        }
        let stepped = false
        for (const cand of cands) {
          const next = extendPath(s, color, cand)
          if (next !== s) {
            s = next
            moved = true
            stepped = true
            steppedAny = true
            break
          }
        }
        if (!stepped) break
      }

      if (!moved) {
        // A genuine blocked attempt onto an adjacent cell → head bounce + blocker blink + error tick + short buzz.
        const head = before.paths[color]?.[before.paths[color].length - 1]
        if (head && Math.abs(head[0] - target[0]) + Math.abs(head[1] - target[1]) === 1) {
          triggerBlock(before, color, head, target)
        }
        return
      }
      // 빈 끝점에서 바로 막힌 이웃 칸으로 끌었을 때도 막힘 손맛을 낸다(1칸만 잡고 멈추는 무음 실패 방지)
      if (!steppedAny && (before.paths[color]?.length ?? 0) === 0 && grabCellRef.current) {
        const grab = grabCellRef.current
        if (Math.abs(grab[0] - target[0]) + Math.abs(grab[1] - target[1]) === 1 && blockerColorAt(before, target, color)) {
          startedRef.current = false
          triggerBlock(before, color, grab, target)
          return
        }
      }

      clearBlockFx()
      commit(s)
      if (s.status === 'won' && !prevWonRef.current) {
        prevWonRef.current = true
        persistWin(s)
        // 카드 779 D1: 결과 창은 판 위 보상(FlowCelebration — 'win'·반짝은 거기서) 뒤에. 움직임 줄이기면 연출 없이 짧게.
        const path = s.paths[color] ?? []
        const reducedNow = reducedRef.current
        play(reducedNow ? 'win' : 'match', reducedNow ? undefined : { pitch: linkPitch(s.pairs.length) })
        vibratePulse(WIN_VIBRATE_MS, mutedRef.current)
        resultCancel.current?.()
        setResultShown(false)
        setWinFx({ id: ++winSeq.current, lead: color, origin: path[path.length - 1] ?? target })
        resultCancel.current = scheduleResult(() => {
          resultCancel.current = null
          setResultShown(true)
        }, resultDelay(reducedNow))
      } else if (!wasConnected && isConnected(s, color)) {
        play('match', { pitch: linkPitch(connectedCount(s)) })
        vibratePulse(LINK_VIBRATE_MS, mutedRef.current)
        setLinkFx({ id: ++winSeq.current, color })
      } else {
        play('tick', { pitch: tickPitch(colorIndex(s, color), s.paths[color]?.length ?? 0) })
      }
    },
    [cellFromEvent, clearBlockFx, commit, play, persistWin, reducedRef, triggerBlock],
  )

  const endStroke = useCallback(() => {
    const color = dragColorRef.current
    dragColorRef.current = null
    lastCellRef.current = null
    if (!color) return
    const start = strokeStartRef.current
    const cur = stateRef.current
    strokeStartRef.current = null
    if (start && cur && cur !== start) {
      setHistory((h) => [...h, start])
    }
  }, [])

  // -- controls --------------------------------------------------------------

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h
      const prev = h[h.length - 1]
      prevWonRef.current = prev.status === 'won'
      clearWinFx()
      commit(prev)
      // 다 푼 판으로 되돌아오면(Clear 뒤 Undo) 보상 없이 결과 창 그대로
      setResultShown(prev.status === 'won')
      play('flip')
      return h.slice(0, -1)
    })
  }, [commit, play, clearWinFx])

  const restart = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    const next = clearAll(s)
    if (next === s) return
    setHistory((h) => [...h, s])
    prevWonRef.current = false
    clearWinFx()
    commit(next)
    play('flip')
  }, [commit, play, clearWinFx])

  const eraseColor = useCallback(
    (color: string) => {
      const s = stateRef.current
      if (!s || s.status === 'won') return
      const next = clearPath(s, color)
      if (next === s) return
      setHistory((h) => [...h, s])
      commit(next)
      play('flip')
    },
    [commit, play],
  )

  const goLevel = useCallback((delta: number) => {
    const s = stateRef.current
    if (!s) return
    loadLevel(s.levelIndex + delta)
  }, [loadLevel])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      switch (e.key) {
        case 'u':
        case 'U':
          e.preventDefault()
          undo()
          break
        case 'r':
        case 'R':
          e.preventDefault()
          restart()
          break
        case 'n':
        case 'N':
        case 'ArrowRight':
          e.preventDefault()
          goLevel(1)
          break
        case 'ArrowLeft':
          e.preventDefault()
          goLevel(-1)
          break
      }
    },
    [undo, restart, goLevel],
  )

  // -- render ----------------------------------------------------------------

  if (!state) {
    return (
      <div className={`mx-auto w-full ${SHELL_W} select-none`}>
        <div className="aspect-square rounded-xl bg-surface lg:w-[26rem]" data-testid="flow-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const { size } = state
  const W = size * U
  const won = state.status === 'won'
  const connected = connectedCount(state)
  const totalPairs = state.pairs.length
  const filled = filledCount(state)
  const total = totalCells(state)
  const coverage = Math.round((filled / total) * 100)
  const level = LEVELS[state.levelIndex]

  // 카드 779 D2: 다 이었는데 빈 칸이 남으면 판 위 안내·빈 칸 표시·힌트 줄 문구·Filled 칩 한 번 튀기
  const nudge = needsFillNudge(state)
  const hint = won
    ? 'Solved! Every dot linked and every square filled.'
    : nudge
      ? FILL_NUDGE_HINT
      : 'Drag from a coloured dot to its twin. Fill every square — pipes can’t cross.'

  const headerExtra = (
    <>
      <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
        <span className="text-fg-muted">Pairs</span>{' '}
        <span className="font-bold text-accent" data-testid="pairs">
          {connected}/{totalPairs}
        </span>
      </span>
      <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
        <span className="text-fg-muted">Filled</span>{' '}
        <span
          key={nudge ? 'nudge' : 'calm'}
          className={`font-bold text-accent ${nudge && !reduced ? 'anim-pulse inline-block' : ''}`}
          data-testid="coverage"
        >
          {coverage}%
        </span>
      </span>
    </>
  )

  return (
    <GameShell
      stats={[
        { label: 'Level', value: state.levelIndex + 1, testId: 'level' },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      headerExtra={headerExtra}
      onNewGame={restart}
      newGameLabel="Restart"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName={SHELL_W}
    >
      {/* 카드 779 D4·D6: lg(1366 등)에서는 판 옆에 레벨·Undo·Clear 칸 — 헤더가 한 줄로 줄고 판·버튼이 768 첫 화면 안에 든다.
          그보다 좁으면 예전처럼 판 아래. 종이 정원 판(GARDEN_PAPER_BOARD) 위 따뜻한 흙·풀 화단 톤 */}
      <div className="lg:flex lg:items-start lg:gap-5" style={NEON_ON_PAPER}>
        <div
          role="group"
          aria-label={`Flow level ${state.levelIndex + 1}, ${size} by ${size}`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          className="relative mx-auto rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:mx-0 lg:w-[26rem] lg:shrink-0"
        >
          {/* 결과 덮개 자리: 판(overflow-hidden) 밖이라 peek 상자가 판 아래로 넘칠 수 있고, keepSeat로 판 높이·아래 버튼 위치 이동 0 */}
          <div className="relative">
            <div
              ref={boardRef}
              data-testid="flow-board"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              className="relative aspect-square w-full overflow-hidden rounded-xl border-[3px] border-[#5b3a1e] shadow-[0_4px_0_#3a2410]"
              style={{ background: GARDEN_BOARD.cellLight }}
            >
              {/* 조작 구역: 가운데 줄은 touch-action none(경로 드래그). 위·아래 끝 줄은 칸마다 따로 — 끝점·파이프가 있는 칸만 none,
                  빈 칸은 auto라 거기서 손가락을 밀면 페이지가 스크롤된다. 핸들러는 board 에서 받고 좌표는 boardRef rect로 계산한다. */}
              {size > 2 && (
                <PlayZone top={1 / size} bottom={1 / size} />
              )}
              {[0, size - 1].flatMap((r) =>
                Array.from({ length: size }, (_, c) => {
                  const grabbable = (endpointColorAt(state, [r, c]) ?? ownerAt(state, [r, c])) !== null
                  return (
                    <div
                      key={`strip-${r}-${c}`}
                      aria-hidden="true"
                      data-testid="flow-strip-cell"
                      className="absolute"
                      style={{
                        left: `${(c / size) * 100}%`,
                        top: `${(r / size) * 100}%`,
                        width: `${100 / size}%`,
                        height: `${100 / size}%`,
                        touchAction: grabbable ? 'none' : 'auto',
                        zIndex: 3,
                      }}
                    />
                  )
                }),
              )}
              {/* 카드 779 D6: 흙·풀 화단 칸(바둑판 2톤 + 뚜렷한 칸 경계 + 채운 칸 부드러운 물듦) */}
              <div
                className="pointer-events-none absolute inset-0 grid"
                style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
                aria-hidden="true"
              >
                {Array.from({ length: size * size }, (_, i) => {
                  const r = Math.floor(i / size)
                  const c = i % size
                  const o = ownerAt(state, [r, c])
                  return (
                    <div
                      key={i}
                      data-flow-cell={`${r},${c}`}
                      style={{
                        borderRight: c < size - 1 ? `1.5px solid ${GARDEN_BOARD.gridLine}` : undefined,
                        borderBottom: r < size - 1 ? `1.5px solid ${GARDEN_BOARD.gridLine}` : undefined,
                        background: flowCellBackground(r, c, o),
                        transition: reduced ? undefined : 'background .12s ease',
                      }}
                    />
                  )
                })}
              </div>

              {/* 옅은 흙 알갱이·풀잎 결(memo: 크기 불변 시 재렌더 0) */}
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <FlowSoilTexture size={size} />
              </div>

              {/* Pipes + seed/flower endpoints */}
              <svg
                data-testid="flow-pipes-svg"
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${W} ${W}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {state.pairs.map((p) => {
                  const path = state.paths[p.color]
                  const pal = pipePalette(p.color)
                  const pts = (path ?? []).map(cellCenter)
                  const ptsStr = pts.map((pt) => `${pt[0]},${pt[1]}`).join(' ')
                  const done = isConnected(state, p.color)
                  const head = path && path.length > 0 ? path[path.length - 1] : null
                  const showHead =
                    head &&
                    path.length > 1 &&
                    endpointColorAt(state, head) !== p.color // not sitting on an endpoint
                  return (
                    <g key={p.color} data-pair-color={p.color}>
                      {pts.length >= 2 && (
                        <>
                          <polyline
                            points={ptsStr}
                            fill="none"
                            stroke={pal.edge}
                            strokeWidth={U * 0.42}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <polyline
                            data-pipe-color={p.color}
                            points={ptsStr}
                            fill="none"
                            stroke={pal.fill}
                            strokeWidth={U * 0.34}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <polyline
                            points={ptsStr}
                            fill="none"
                            stroke={pal.hi}
                            strokeWidth={U * 0.08}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={0.55}
                          />
                        </>
                      )}
                      {/* 끝점: 잇기 전엔 씨앗/봉오리, 이은 뒤·완성엔 5잎 꽃 */}
                      {[p.a, p.b].map((ep, i) => {
                        const [x, y] = cellCenter(ep)
                        return <FlowEndpointGlyph key={i} x={x} y={y} color={p.color} connected={done} solved={won} />
                      })}
                      {showHead && head && (
                        <g>
                          <circle
                            cx={cellCenter(head)[0]}
                            cy={cellCenter(head)[1]}
                            r={U * 0.19}
                            fill={pal.fill}
                            stroke={GARDEN_BOARD.ink}
                            strokeWidth={U * 0.04}
                          />
                          <circle
                            cx={cellCenter(head)[0] - 4}
                            cy={cellCenter(head)[1] - 4}
                            r={U * 0.06}
                            fill={GARDEN_BOARD.cream}
                            opacity={0.8}
                          />
                        </g>
                      )}
                    </g>
                  )
                })}
              </svg>

              {/* 카드 779 D1·D2·D3: 푸는 순간 보상(빛·꽃·물결), 줄 이음(굵어짐·두 끝점 고리), 막힘(머리 튕김·막은 파이프 깜빡임), 덜 채움 안내 */}
              {won && winFx && !reduced && (
                <FlowCelebration key={winFx.id} state={state} lead={winFx.lead} origin={winFx.origin} paint={pipePaint} play={play} />
              )}
              {linkFx && !won && !reduced && isConnected(state, linkFx.color) && (
                <FlowLinkPop key={linkFx.id} state={state} color={linkFx.color} paint={pipePaint} />
              )}
              {blockFx && !won && !reduced && (
                <FlowBlockFx
                  key={blockFx.id}
                  state={state}
                  color={blockFx.color}
                  blocker={blockFx.blocker}
                  from={blockFx.from}
                  to={blockFx.to}
                />
              )}
              {nudge && <FlowFillNudge state={state} reduced={reduced} />}
            </div>

            {/* 결과 창은 보상 뒤(resultDelay). 크림 cozy peek + keepSeat — 다 채운 판 윗부분이 보이고 판 아래 버튼 이동 0px */}
            <GameOverlay
              show={won && resultShown}
              variant="win"
              title="Level solved!"
              testId="game-over"
              tone="cozy"
              compact
              quietNext
              peek={RESULT_PEEK}
              keepSeat
            >
              <div className="flex flex-col items-center gap-1 text-sm">
                <p>
                  Level <span className="font-bold text-accent">{state.levelIndex + 1}</span> ·{' '}
                  {difficultyOf(level)}
                </p>
                <p>
                  All <span className="font-bold text-accent">{totalPairs}</span> pipes linked ·{' '}
                  <span className="font-bold text-accent">100%</span> filled
                </p>
              </div>
              <GameButton onClick={() => goLevel(1)}>Next level ▶</GameButton>
            </GameOverlay>
          </div>

          {/* Colour erasers — a quick tap-to-clear per pipe (also nice on touch). 카드 779 D4: 점은 24px, 누르는 칸은 44px */}
          <div className="mt-1.5 flex flex-wrap items-center justify-center">
            {state.pairs.map((p) => {
              const active = (state.paths[p.color] ?? []).length > 0
              const pal = pipePalette(p.color)
              return (
                <button
                  key={p.color}
                  type="button"
                  onClick={() => eraseColor(p.color)}
                  disabled={!active || won}
                  aria-label={`Clear ${p.color} pipe`}
                  data-testid="flow-eraser"
                  className="grid h-11 w-11 place-items-center rounded-full disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  title={`Clear ${p.color}`}
                >
                  <span
                    aria-hidden="true"
                    className="block h-6 w-6 rounded-full border-2 border-[#3a2410] transition"
                    style={{
                      background: active ? pal.fill : `color-mix(in srgb, ${pal.fill} 32%, ${GARDEN_BOARD.cream})`,
                      boxShadow: active ? `0 2px 0 ${pal.edge}` : undefined,
                    }}
                  />
                </button>
              )
            })}
          </div>
        </div>

        {/* Level controls — lg에서는 판 옆 칸(레벨 칩 위, Prev·Next / Undo·Clear 두 칸씩) */}
        <div data-testid="flow-controls" className="mt-3 flex flex-col items-center gap-2 lg:mt-0 lg:w-48 lg:shrink-0 lg:items-stretch">
          <div className="flex flex-wrap items-center justify-center gap-2 lg:grid lg:grid-cols-2">
            <GameButton variant="ghost" onClick={() => goLevel(-1)} aria-label="Previous level" className="lg:order-2">
              ◀ Prev
            </GameButton>
            <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-center text-sm lg:order-1 lg:col-span-2">
              Level <span className="font-bold text-accent">{state.levelIndex + 1}</span>
              <span className="text-fg-muted">/{LEVEL_COUNT}</span>{' '}
              <span className="text-fg-muted">· {difficultyOf(level)}</span>
            </span>
            <GameButton variant="ghost" onClick={() => goLevel(1)} aria-label="Next level" className="lg:order-3">
              Next ▶
            </GameButton>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 lg:grid lg:grid-cols-2">
            <GameButton variant="ghost" onClick={undo} disabled={history.length === 0}>
              Undo
            </GameButton>
            <GameButton variant="ghost" onClick={restart}>
              Clear
            </GameButton>
          </div>
        </div>
      </div>
    </GameShell>
  )
}
