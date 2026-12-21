'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_CONFIG,
  createGame,
  isUrgent,
  reduce,
  type GridlockConfig,
  type GridlockState,
  type Lane,
  type Vehicle,
} from '@/lib/games/gridlock/engine'
import {
  GL_COLORS,
  LANE_ARROW,
  LANE_PITCH,
  LANE_TRAVEL_DEG,
  bestDeltaLine,
  nextGoalLine,
  waitProgressPercent,
} from '@/lib/games/gridlock/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { GardenGlyph } from '@/components/icons/GardenGlyph'

const STEP_MS = 40 // master loop granularity
const TICK_INTERVAL_MS = 150 // fixed tick cadence (45-tick timeout ≈ 6.75s to react)
const MAX_CATCHUP = 8 // guard against spiral-of-death per step

const LANE_NAME: Record<Lane, string> = { N: 'North', S: 'South', E: 'East', W: 'West' }

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function loadBest(storageKey: string): number {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return 0
    const n = Number(raw)
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
  } catch {
    return 0
  }
}

function saveBest(storageKey: string, score: number): void {
  try {
    localStorage.setItem(storageKey, String(score))
  } catch {
    // ignore storage failures
  }
}

/**
 * Visual cell order for a lane's track, farthest-from-center to nearest or
 * vice versa depending on which side of the intersection the lane sits on —
 * so the track always reads "far edge → stop line → center" in DOM order.
 */
function laneCellOrder(cfg: GridlockConfig, lane: Lane): number[] {
  const distances = Array.from({ length: cfg.laneLength }, (_, i) => i + 1) // [1..laneLength]
  return lane === 'N' || lane === 'W' ? distances.reverse() : distances
}

function vehicleState(v: Vehicle, lane: Lane, activeLane: Lane, cfg: GridlockConfig): 'active' | 'waiting' | 'urgent' | 'approach' {
  if (isUrgent(v, cfg)) return 'urgent'
  if (v.distance === 1 && lane !== activeLane) return 'waiting'
  if (lane === activeLane) return 'active'
  return 'approach'
}

type VehicleVisualState = 'active' | 'waiting' | 'urgent' | 'approach'

function GardenCarSvg({
  lane,
  visualState,
}: {
  lane: Lane
  visualState: VehicleVisualState
}) {
  const deg = LANE_TRAVEL_DEG[lane]
  const body =
    visualState === 'urgent'
      ? GL_COLORS.carUrgentBody
      : visualState === 'waiting'
        ? GL_COLORS.carWaitBody
        : visualState === 'active'
          ? GL_COLORS.carActiveBody
          : GL_COLORS.carApproachBody
  const stroke =
    visualState === 'urgent'
      ? GL_COLORS.carUrgentRim
      : visualState === 'waiting'
        ? GL_COLORS.carWaitInk
        : visualState === 'active'
          ? GL_COLORS.carActiveInk
          : GL_COLORS.carApproachInk
  const detail = visualState === 'urgent' ? GL_COLORS.carUrgentRim : stroke

  return (
    <svg
      viewBox="0 0 36 36"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <g transform={`rotate(${deg} 18 18)`}>
        {/* Four hand-drawn wheels */}
        <rect x="6" y="8" width="4" height="7" rx="1.5" fill={stroke} />
        <rect x="26" y="8" width="4" height="7" rx="1.5" fill={stroke} />
        <rect x="6" y="21" width="4" height="7" rx="1.5" fill={stroke} />
        <rect x="26" y="21" width="4" height="7" rx="1.5" fill={stroke} />
        {/* Chassis facing UP (0°) before rotation */}
        <rect
          x="9"
          y="4.5"
          width="18"
          height="27"
          rx="6"
          fill={body}
          stroke={stroke}
          strokeWidth="2.2"
        />
        {/* Front headlights */}
        <circle cx="13.5" cy="7.5" r="1.4" fill={GL_COLORS.stopLine} stroke={stroke} strokeWidth="0.9" />
        <circle cx="22.5" cy="7.5" r="1.4" fill={GL_COLORS.stopLine} stroke={stroke} strokeWidth="0.9" />
        {/* Front windshield */}
        <path
          d="M12.2 13.5 C12.2 11 14 10 18 10 C22 10 23.8 11 23.8 13.5 Z"
          fill={detail}
          opacity={visualState === 'urgent' ? 0.9 : 0.78}
        />
        {/* Roof dual-encoding cue for active / waiting */}
        {visualState === 'active' && (
          <path
            d="M14.5 22 L18 17.5 L21.5 22"
            fill="none"
            stroke={detail}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {visualState === 'waiting' && (
          <path
            d="M14 21.5 H22"
            stroke={detail}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        )}
      </g>
      {/* Upright high-contrast alert mark for urgent vehicles */}
      {visualState === 'urgent' && (
        <g>
          <path
            d="M18 13.5 V20.5"
            stroke={GL_COLORS.carUrgentInk}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="18" cy="24.5" r="1.7" fill={GL_COLORS.carUrgentInk} />
        </g>
      )}
    </svg>
  )
}

function CrashStarSvg() {
  return (
    <svg viewBox="0 0 36 36" className="h-8 w-8" aria-hidden="true" focusable="false">
      <path
        d="M18 3 L21.8 11.2 L30.6 8.2 L25.8 16 L33 21.4 L24 22.8 L25.4 31.8 L18 26.2 L10.6 31.8 L12 22.8 L3 21.4 L10.2 16 L5.4 8.2 L14.2 11.2 Z"
        fill={GL_COLORS.meadowPetal}
        stroke={GL_COLORS.roadFailBorder}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="18" r="4.2" fill={GL_COLORS.carUrgentBody} stroke={GL_COLORS.inkDeep} strokeWidth="1.6" />
    </svg>
  )
}

function GardenCornerPlot({ corner }: { corner: 'NW' | 'NE' | 'SW' | 'SE' }) {
  // Mirror the cozy garden corner plot so hedges hug the outer corner and stone curbs curve toward the crossroads.
  const flipX = corner === 'NE' || corner === 'SE' ? -1 : 1
  const flipY = corner === 'SW' || corner === 'SE' ? -1 : 1
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex h-full w-full items-center justify-center overflow-hidden rounded-xl border"
      style={{
        backgroundColor: GL_COLORS.meadowBg,
        borderColor: GL_COLORS.meadowBorder,
      }}
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" focusable="false">
        <g transform={`translate(${flipX === -1 ? 64 : 0} ${flipY === -1 ? 64 : 0}) scale(${flipX} ${flipY})`}>
          {/* Curved garden stone edging hugging the intersection corner */}
          <path
            d="M42 64 A22 22 0 0 1 64 42"
            fill="none"
            stroke={GL_COLORS.meadowBorder}
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Scalloped garden hedge tucked into outer corner */}
          <path
            d="M0 0 H30 C30 10 24 16 17 17 C16 24 10 30 0 30 Z"
            fill={GL_COLORS.meadowLeaf}
            opacity="0.22"
          />
          <circle cx="11" cy="11" r="6" fill={GL_COLORS.meadowLeaf} opacity="0.24" />
          <circle cx="21" cy="8" r="4.5" fill={GL_COLORS.meadowLeaf} opacity="0.18" />
          <circle cx="8" cy="21" r="4.5" fill={GL_COLORS.meadowLeaf} opacity="0.18" />
          {/* Hand-drawn 5-petal sunset blossom */}
          <g transform="translate(26 26)">
            <circle cx="0" cy="-4.5" r="2.6" fill={GL_COLORS.meadowFlower} opacity="0.85" />
            <circle cx="4.3" cy="-1.4" r="2.6" fill={GL_COLORS.meadowFlower} opacity="0.85" />
            <circle cx="2.7" cy="3.6" r="2.6" fill={GL_COLORS.meadowFlower} opacity="0.85" />
            <circle cx="-2.7" cy="3.6" r="2.6" fill={GL_COLORS.meadowFlower} opacity="0.85" />
            <circle cx="-4.3" cy="-1.4" r="2.6" fill={GL_COLORS.meadowFlower} opacity="0.85" />
            <circle cx="0" cy="0" r="2.2" fill={GL_COLORS.meadowPetal} />
          </g>
          {/* Small stepping stone */}
          <ellipse cx="44" cy="32" rx="4.5" ry="3" fill={GL_COLORS.roadBg} stroke={GL_COLORS.meadowBorder} strokeWidth="1.2" />
          <ellipse cx="32" cy="46" rx="3.8" ry="2.6" fill={GL_COLORS.roadBg} stroke={GL_COLORS.meadowBorder} strokeWidth="1.2" />
        </g>
      </svg>
    </div>
  )
}

function VehicleBox({ v, lane, state, reduced }: { v: Vehicle; lane: Lane; state: GridlockState; reduced: boolean }) {
  const dataState = vehicleState(v, lane, state.activeLane, state.config)
  const vertical = lane === 'N' || lane === 'S'
  const showGauge = dataState === 'waiting' || dataState === 'urgent'
  const percent = showGauge ? waitProgressPercent(v, state.config) : 0
  const gaugeFill = dataState === 'urgent' ? GL_COLORS.gaugeUrgentFill : GL_COLORS.gaugeWaitFill

  return (
    <div
      data-testid="gridlock-vehicle"
      data-state={dataState}
      data-facing={LANE_TRAVEL_DEG[lane]}
      aria-hidden="true"
      className={`gl-car relative flex h-full w-full items-center justify-center ${
        !reduced && dataState === 'urgent' ? 'gl-pulse' : ''
      }`}
    >
      <div className="gl-car-svg shrink-0">
        <GardenCarSvg lane={lane} visualState={dataState} />
      </div>
      {showGauge && (
        <div
          data-testid="gridlock-wait-gauge"
          data-percent={percent}
          data-urgent={dataState === 'urgent' ? 'true' : undefined}
          className={`pointer-events-none absolute overflow-hidden rounded-full border ${
            vertical
              ? 'right-0 top-1/2 flex h-4 w-[5px] -translate-y-1/2 flex-col justify-end sm:h-5'
              : 'bottom-0 left-1/2 h-[5px] w-4 -translate-x-1/2 sm:w-5'
          }`}
          style={{
            backgroundColor: GL_COLORS.gaugeTrack,
            borderColor: GL_COLORS.inkDeep,
          }}
        >
          <div
            style={
              vertical
                ? { width: '100%', height: `${Math.max(12, percent)}%`, backgroundColor: gaugeFill }
                : { height: '100%', width: `${Math.max(12, percent)}%`, backgroundColor: gaugeFill }
            }
          />
        </div>
      )}
    </div>
  )
}

interface ScoreFloatItem {
  id: number
  delta: number
}

function CenterCell({
  state,
  reduced,
  scoreFloats,
  onFloatDone,
}: {
  state: GridlockState
  reduced: boolean
  scoreFloats: ScoreFloatItem[]
  onFloatDone: (id: number) => void
}) {
  const crashed = state.gameOver && state.failCause === 'crash'
  const occupied = Boolean(state.occupant) && !crashed
  const bg = crashed
    ? GL_COLORS.centerCrashBg
    : occupied
      ? GL_COLORS.centerBusyBg
      : GL_COLORS.centerBg
  const border = crashed
    ? GL_COLORS.centerCrashBorder
    : occupied
      ? GL_COLORS.centerBusyBorder
      : GL_COLORS.centerBorder

  return (
    <div
      data-testid="gridlock-intersection"
      aria-hidden="true"
      data-occupied={state.occupant ? 'true' : undefined}
      data-crash={crashed || undefined}
      className={`gl-center relative flex items-center justify-center rounded-xl border-2 transition-colors ${
        !reduced && crashed ? 'gl-pulse' : ''
      }`}
      style={{
        backgroundColor: bg,
        borderColor: border,
        boxShadow: occupied
          ? `0 0 0 2px ${GL_COLORS.centerBusyBorder}`
          : crashed
            ? `0 0 0 2px ${GL_COLORS.centerCrashBorder}`
            : undefined,
      }}
    >
      {crashed ? (
        <CrashStarSvg />
      ) : state.occupant ? (
        <div className="gl-car-svg">
          <GardenCarSvg lane={state.occupant.lane} visualState="active" />
        </div>
      ) : (
        <svg viewBox="0 0 36 36" className="h-7 w-7" focusable="false">
          {/* Subtle cobblestone crossroads medallion */}
          <rect
            x="11"
            y="11"
            width="14"
            height="14"
            rx="3"
            fill="none"
            stroke={GL_COLORS.centerMark}
            strokeWidth="1.6"
            strokeDasharray="3 2"
          />
          <circle cx="18" cy="18" r="2.2" fill={GL_COLORS.centerMark} />
        </svg>
      )}
      {!reduced &&
        scoreFloats.map((f) => (
          <span
            key={f.id}
            data-testid="gridlock-score-float"
            aria-hidden="true"
            onAnimationEnd={() => onFloatDone(f.id)}
            className="gl-score-float pointer-events-none absolute -top-2 left-1/2 z-[5] rounded-full border px-1.5 py-0.5 text-xs font-extrabold leading-none"
            style={{
              backgroundColor: GL_COLORS.scoreFloatBg,
              borderColor: GL_COLORS.scoreFloatBorder,
              color: GL_COLORS.scoreFloatInk,
              boxShadow: `0 1px 0 ${GL_COLORS.scoreFloatBorder}`,
            }}
          >
            +{f.delta}
          </span>
        ))}
    </div>
  )
}

function StopSignalLamp({ lane, isActive }: { lane: Lane; isActive: boolean }) {
  const vertical = lane === 'N' || lane === 'S'
  return (
    <span
      data-testid="gridlock-signal"
      data-open={isActive ? 'true' : 'false'}
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full ${
        vertical ? 'h-[5px] w-7' : 'h-7 w-[5px]'
      }`}
      style={{
        backgroundColor: isActive ? GL_COLORS.signalGo : GL_COLORS.signalStop,
        boxShadow: isActive
          ? `0 0 0 1px ${GL_COLORS.signalGoLamp}`
          : `0 0 0 1px ${GL_COLORS.stopLine}`,
      }}
    />
  )
}

function LaneSlot({
  lane,
  state,
  reduced,
  onSetLane,
}: {
  lane: Lane
  state: GridlockState
  reduced: boolean
  onSetLane: (lane: Lane) => void
}) {
  const vertical = lane === 'N' || lane === 'S'
  const farFirst = lane === 'N' || lane === 'W'
  const cells = laneCellOrder(state.config, lane)
  const v = state.vehicles[lane]
  const isActive = state.activeLane === lane
  const isFailLane = state.gameOver && state.failLane === lane

  const trackBg = isFailLane
    ? GL_COLORS.roadFailBg
    : isActive
      ? GL_COLORS.roadActiveBg
      : GL_COLORS.roadBg
  const trackBorder = isFailLane
    ? GL_COLORS.roadFailBorder
    : isActive
      ? GL_COLORS.roadActiveBorder
      : GL_COLORS.roadBorder

  const keycapBg = isFailLane
    ? GL_COLORS.keycapFailBg
    : isActive
      ? GL_COLORS.keycapActiveBg
      : GL_COLORS.keycapBg
  const keycapBorder = isFailLane
    ? GL_COLORS.keycapFailBorder
    : isActive
      ? GL_COLORS.keycapActiveBorder
      : GL_COLORS.keycapBorder
  const keycapInk = isFailLane
    ? GL_COLORS.keycapFailInk
    : isActive
      ? GL_COLORS.keycapActiveInk
      : GL_COLORS.keycapInk

  const dirCap = (
    <span
      data-testid={`gridlock-keycap-${lane}`}
      aria-hidden="true"
      className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border text-xs font-extrabold leading-none"
      style={{
        backgroundColor: keycapBg,
        borderColor: keycapBorder,
        color: keycapInk,
        boxShadow: `0 1.5px 0 ${keycapBorder}`,
      }}
    >
      {LANE_ARROW[lane]}
    </span>
  )

  const signal = <StopSignalLamp lane={lane} isActive={isActive} />

  return (
    <button
      type="button"
      onClick={() => onSetLane(lane)}
      disabled={state.gameOver}
      aria-pressed={isActive}
      aria-label={`Give right of way to ${LANE_NAME[lane]}`}
      data-testid={`gridlock-lane-${lane}`}
      data-active={isActive || undefined}
      data-fail={isFailLane || undefined}
      className={`gl-track btn-press flex items-center justify-between gap-[1px] rounded-xl border-2 p-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 ${
        vertical ? 'gl-track-v flex-col' : 'gl-track-h flex-row'
      }`}
      style={{
        backgroundColor: trackBg,
        borderColor: trackBorder,
        boxShadow: isFailLane
          ? `0 0 0 1px ${GL_COLORS.roadFailBorder}`
          : isActive
            ? `0 0 0 1px ${GL_COLORS.roadActiveBorder}`
            : undefined,
      }}
    >
      {farFirst ? dirCap : signal}
      <div className={`flex items-center justify-center gap-[1px] ${vertical ? 'flex-col' : 'flex-row'}`}>
        {cells.map((d) => (
          <div
            key={d}
            className={`flex items-center justify-center ${vertical ? 'gl-cell-v' : 'gl-cell-h'}`}
          >
            {v && v.distance === d ? (
              <VehicleBox v={v} lane={lane} state={state} reduced={reduced} />
            ) : (
              <div
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: isActive ? GL_COLORS.roadActiveSlot : GL_COLORS.roadSlot,
                }}
              />
            )}
          </div>
        ))}
      </div>
      {farFirst ? signal : dirCap}
    </button>
  )
}

export function GameGridlock({ storageKey }: { storageKey: string }) {
  // SSR safety: build the game only on the client (freshSeed touches Date/Math.random).
  const [state, setState] = useState<GridlockState | null>(null)
  // 'ready' = waiting for the first input (the clock doesn't run yet),
  // 'paused' = tab was hidden mid-run; resumes on the next input.
  const [phase, setPhase] = useState<'ready' | 'running' | 'paused'>('ready')
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [peek, setPeek] = useState(false)
  const [scoreFloats, setScoreFloats] = useState<ScoreFloatItem[]>([])

  const { play, warm, muted, toggleMuted } = useGameSound()
  const { reduced } = useReducedMotion()

  const nextTickAt = useRef(0)
  const prevOver = useRef(false)
  const prevBestRef = useRef(0)
  const prevScoreRef = useRef(0)
  const floatSeqRef = useRef(0)
  const floatTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const overlaysRef = useRef<HTMLDivElement>(null)
  const reopenRef = useRef<HTMLDivElement>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)

  const over = state?.gameOver ?? false
  const running = phase === 'running'
  const inProgress = Boolean(state && !state.gameOver && (phase !== 'ready' || state.tick > 0 || state.score > 0))
  // Live mirrors for the window-level listeners (visibility/keyboard) so they
  // never read a stale first-render closure.
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const overRef = useRef(over)
  overRef.current = over
  const inProgressRef = useRef(inProgress)
  inProgressRef.current = inProgress
  const confirmResetRef = useRef(confirmReset)
  confirmResetRef.current = confirmReset
  const peekRef = useRef(peek)
  peekRef.current = peek

  useIdleWarm(warm, !muted && state !== null)

  // Capture previous best before a run finishes (without altering persistence lines).
  useEffect(() => {
    if (!over) prevBestRef.current = best
  }, [over, best])

  const clearScoreFloats = useCallback(() => {
    for (const tid of floatTimersRef.current) clearTimeout(tid)
    floatTimersRef.current.clear()
    setScoreFloats((cur) => (cur.length === 0 ? cur : []))
  }, [])

  const removeScoreFloat = useCallback((id: number) => {
    setScoreFloats((cur) => cur.filter((x) => x.id !== id))
  }, [])

  useEffect(() => {
    const timers = floatTimersRef.current
    return () => {
      for (const tid of timers) clearTimeout(tid)
      timers.clear()
    }
  }, [])

  // Mount +1 score feedback safely inside the crossroads intersection (never escaping top frame).
  const currentScore = state?.score ?? 0
  useEffect(() => {
    const delta = currentScore - prevScoreRef.current
    prevScoreRef.current = currentScore
    if (currentScore === 0 || reduced) {
      clearScoreFloats()
      return
    }
    if (delta > 0) {
      const id = ++floatSeqRef.current
      setScoreFloats((cur) => [...cur.slice(-2), { id, delta }])
      const tid = setTimeout(() => {
        floatTimersRef.current.delete(tid)
        setScoreFloats((cur) => cur.filter((x) => x.id !== id))
      }, 720)
      floatTimersRef.current.add(tid)
    }
  }, [currentScore, reduced, clearScoreFloats])

  const start = useCallback(() => {
    const g = createGame(DEFAULT_CONFIG, freshSeed())
    setState(g)
    setNewBest(false)
    confirmResetRef.current = false
    setConfirmReset(false)
    setPeek(false)
    prevOver.current = false
    prevScoreRef.current = 0
    clearScoreFloats()
    setPhase('ready')
  }, [clearScoreFloats])

  const cancelReset = useCallback(() => {
    confirmResetRef.current = false
    setConfirmReset(false)
    nextTickAt.current = performance.now() + TICK_INTERVAL_MS
  }, [])

  const requestNewGame = useCallback(() => {
    if (!inProgressRef.current) {
      start()
      return
    }
    if (confirmResetRef.current) {
      cancelReset()
      return
    }
    confirmResetRef.current = true
    setConfirmReset(true)
  }, [cancelReset, start])

  const viewIntersection = useCallback(() => {
    focusNextRef.current = 'reopen'
    setPeek(true)
  }, [])

  const showResultAgain = useCallback(() => {
    focusNextRef.current = 'overlay'
    setPeek(false)
  }, [])

  useEffect(() => {
    const want = focusNextRef.current
    focusNextRef.current = null
    if (want === 'reopen') reopenRef.current?.querySelector('button')?.focus()
    else if (want === 'overlay') {
      overlaysRef.current?.querySelector<HTMLElement>('[data-overlay-panel] button')?.focus()
    }
  }, [peek])

  // First input after a fresh game / pause starts the clock from "now".
  const resume = useCallback(() => {
    if (overRef.current || phaseRef.current === 'running') return
    nextTickAt.current = performance.now() + TICK_INTERVAL_MS
    phaseRef.current = 'running'
    setPhase('running')
  }, [])

  // Init + load best (client only).
  useEffect(() => {
    setBest(loadBest(storageKey))
    start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  // Master loop: single deadline-driven interval, catch-up capped (slotter pattern).
  useEffect(() => {
    if (!running || over || confirmReset) return
    if (nextTickAt.current < performance.now()) {
      nextTickAt.current = performance.now() + TICK_INTERVAL_MS
    }
    const id = setInterval(() => {
      const now = performance.now()
      setState((s) => {
        if (!s || s.gameOver) return s
        let next = s
        let iterations = 0
        while (now >= nextTickAt.current && iterations < MAX_CATCHUP) {
          next = reduce(next, { type: 'tick' })
          if (next.lastEvent === 'cross') {
            play('match', { pitch: Math.min(1.35, 1 + (next.score % 10) * 0.03) })
          } else if (next.lastEvent === 'crash') {
            play('bump')
          } else if (next.lastEvent === 'timeout') {
            play('error')
          }
          nextTickAt.current += TICK_INTERVAL_MS
          iterations++
          if (next.gameOver) break
        }
        return next
      })
    }, STEP_MS)
    return () => clearInterval(id)
  }, [running, over, confirmReset, play])

  // Pause when the tab is hidden so the deadline doesn't burn in the
  // background. Reads phase via ref (a [] closure over `state` used to stay
  // null forever, so the game never resumed). Coming back shows a Paused
  // overlay; the next lane input / Resume restarts the clock.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && phaseRef.current === 'running' && !overRef.current) {
        phaseRef.current = 'paused'
        setPhase('paused')
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Game-over effect: persist best + stats (sound already fired for
  // crash/timeout at the moment it happened, inside the tick loop above).
  useEffect(() => {
    if (!state) return
    if (state.gameOver && !prevOver.current) {
      const beatBest = state.score > best
      if (beatBest) {
        setBest(state.score)
        saveBest(storageKey, state.score)
      }
      setNewBest(beatBest)
      if (beatBest) play('win')
      recordFinish(storageKey.replace(/^best:/, ''))
    }
    prevOver.current = state.gameOver
  }, [state, best, storageKey, play])

  const setLane = useCallback(
    (lane: Lane) => {
      if (confirmResetRef.current) cancelReset()
      resume()
      setState((s) => {
        if (!s) return s
        const next = reduce(s, { type: 'setLane', lane })
        if (next.lastEvent === 'switch') play('turn', { pitch: LANE_PITCH[lane] })
        return next
      })
    },
    [cancelReset, play, resume],
  )

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          e.preventDefault()
          cancelReset()
        } else if (overRef.current && !peekRef.current) {
          e.preventDefault()
          viewIntersection()
        }
        return
      }
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault()
          setLane('N')
          break
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault()
          setLane('S')
          break
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault()
          setLane('E')
          break
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault()
          setLane('W')
          break
        case 'r':
        case 'R':
          e.preventDefault()
          requestNewGame()
          break
      }
    },
    [cancelReset, requestNewGame, setLane, viewIntersection],
  )

  // Window-level keys: the hint promises Arrows/WASD work right away, even
  // before the board has focus (page load leaves focus on <body>).
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onKeyDown])

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-125 select-none">
        <div
          className="h-80 rounded-2xl border-2 p-4"
          style={{ backgroundColor: GL_COLORS.boardBg, borderColor: GL_COLORS.boardBorder }}
          data-testid="gridlock-board"
        />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const hint = state.gameOver
    ? 'Run ended — tap Play again or View intersection.'
    : phase === 'ready'
      ? 'Tap a lane or press ↑↓←→ / WASD to start. Switch to waiting cars before they time out.'
      : phase === 'paused'
        ? 'Paused — tap Resume or pick any lane to continue.'
        : 'Tap a lane or press ↑↓←→ / WASD for green. Wait for a clear crossing before switching.'

  const failTitle =
    state.failCause === 'crash'
      ? 'Crash at crossing'
      : state.failCause === 'timeout'
        ? 'Lane timed out'
        : 'Gridlock'

  const failText =
    state.failCause === 'crash'
      ? `${LANE_NAME[state.failLane as Lane]} entered while the crossing was busy.`
      : state.failCause === 'timeout'
        ? `A car in ${LANE_NAME[state.failLane as Lane]} waited too long at the stop line.`
        : ''

  const prevBest = prevBestRef.current

  return (
    <GameShell
      stats={[
        { label: 'Score', value: state.score, testId: 'score' },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      onNewGame={requestNewGame}
      newGameLabel="New game"
      newGameVariant="ghost"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-125"
      compactHeader
    >
      {confirmReset && !state.gameOver && (
        <div
          role="alert"
          data-testid="gl-reset-confirm"
          className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-sm shadow-garden-button"
          style={{
            backgroundColor: GL_COLORS.boardBg,
            borderColor: GL_COLORS.boardBorder,
            color: GL_COLORS.ink,
          }}
        >
          <span className="font-bold">Start a fresh intersection?</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={start}
              className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold"
              style={{ backgroundColor: GL_COLORS.dangerBg, color: GL_COLORS.dangerInk }}
            >
              Reset
            </button>
            <button
              type="button"
              onClick={cancelReset}
              className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold"
              style={{
                borderColor: GL_COLORS.boardBorder,
                color: GL_COLORS.ink,
                backgroundColor: GL_COLORS.keepBg,
              }}
            >
              Keep playing
            </button>
          </div>
        </div>
      )}

      <div
        className="relative overflow-hidden rounded-2xl border-2 p-1.5 sm:p-3"
        data-testid="gridlock-board"
        data-gl-board="garden"
        onPointerDown={() => warm()}
        style={{
          backgroundColor: GL_COLORS.boardBg,
          borderColor: GL_COLORS.boardBorder,
          boxShadow: `0 4px 0 ${GL_COLORS.boardShadow}`,
          animation: reduced ? undefined : 'gl-board-in .28s ease-out both',
        }}
      >
        {/* Dedicated non-overlapping status bar above the crossroads (0 overlap with N lane, 0 layout jump) */}
        <div className="mb-1.5 flex min-h-11 items-center justify-center">
          {!state.gameOver && phase === 'paused' ? (
            <div data-testid="gridlock-paused" className="flex justify-center">
              <button
                type="button"
                onClick={resume}
                className="btn-press inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 py-1.5 text-xs font-extrabold sm:text-sm"
                style={{
                  backgroundColor: GL_COLORS.statusPauseBg,
                  borderColor: GL_COLORS.statusPauseBorder,
                  color: GL_COLORS.statusPauseInk,
                }}
              >
                Paused — tap to resume
              </button>
            </div>
          ) : !state.gameOver && phase === 'ready' ? (
            <div
              data-testid="gridlock-ready"
              className="inline-flex min-h-9 items-center rounded-full border-2 px-3.5 py-1 text-xs font-extrabold"
              style={{
                backgroundColor: GL_COLORS.statusReadyBg,
                borderColor: GL_COLORS.statusReadyBorder,
                color: GL_COLORS.statusReadyInk,
              }}
            >
              Tap a lane or press ↑↓←→ to start
            </div>
          ) : (
            <div
              data-testid="gridlock-status"
              className="inline-flex min-h-9 items-center gap-2 rounded-full border-2 px-3.5 py-1 text-xs font-extrabold"
              style={
                state.gameOver
                  ? {
                      backgroundColor: GL_COLORS.statusFailBg,
                      borderColor: GL_COLORS.statusFailBorder,
                      color: GL_COLORS.statusFailInk,
                    }
                  : state.occupant
                    ? {
                        backgroundColor: GL_COLORS.statusBusyBg,
                        borderColor: GL_COLORS.statusBusyBorder,
                        color: GL_COLORS.statusBusyInk,
                      }
                    : {
                        backgroundColor: GL_COLORS.statusReadyBg,
                        borderColor: GL_COLORS.statusReadyBorder,
                        color: GL_COLORS.statusReadyInk,
                      }
              }
            >
              {state.gameOver ? (
                <span>
                  {failTitle} · {LANE_NAME[state.failLane as Lane]}
                </span>
              ) : (
                <>
                  <span>
                    Green: {LANE_ARROW[state.activeLane]} {LANE_NAME[state.activeLane]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{state.occupant ? 'Crossing busy — hold' : 'Crossing clear'}</span>
                </>
              )}
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label="Gridlock intersection"
          tabIndex={0}
          className="gl-grid mx-auto grid w-fit grid-cols-[auto_auto_auto] grid-rows-[auto_auto_auto] place-items-center gap-1 rounded-xl p-0.5 sm:gap-1.5 sm:p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
        >
          <GardenCornerPlot corner="NW" />
          <LaneSlot lane="N" state={state} reduced={reduced} onSetLane={setLane} />
          <GardenCornerPlot corner="NE" />

          <LaneSlot lane="W" state={state} reduced={reduced} onSetLane={setLane} />
          <CenterCell
            state={state}
            reduced={reduced}
            scoreFloats={scoreFloats}
            onFloatDone={removeScoreFloat}
          />
          <LaneSlot lane="E" state={state} reduced={reduced} onSetLane={setLane} />

          <GardenCornerPlot corner="SW" />
          <LaneSlot lane="S" state={state} reduced={reduced} onSetLane={setLane} />
          <GardenCornerPlot corner="SE" />
        </div>

        {/* Peek wrapper keeps GameOverlay mounted so next_show never re-fires */}
        <div ref={overlaysRef} hidden={peek}>
          <GameOverlay
            show={state.gameOver}
            variant="draw"
            tone="cozy"
            compact
            quietNext
            title={failTitle}
            testId="game-over"
          >
            <div className="flex flex-col items-center gap-1 text-sm">
              {newBest && (
                <span
                  data-testid="gl-new-best-badge"
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: GL_COLORS.newBestBg,
                    borderColor: GL_COLORS.newBestBorder,
                    color: GL_COLORS.newBestInk,
                  }}
                >
                  <GardenGlyph name="star" size="sm" className="h-3.5 w-3.5 shrink-0" />
                  <span>New personal best!</span>
                </span>
              )}
              <p className="text-base font-extrabold" style={{ color: GL_COLORS.inkDeep }}>
                Score {state.score}
              </p>
              {failText && (
                <p className="text-xs font-semibold" style={{ color: GL_COLORS.inkSoft }}>
                  {failText}
                </p>
              )}
              <p
                data-testid="gl-best-delta"
                className="text-xs font-bold"
                style={{ color: GL_COLORS.ink }}
              >
                {bestDeltaLine(state.score, prevBest)}
              </p>
              <p
                data-testid="gl-next-goal"
                className="text-xs font-semibold"
                style={{ color: GL_COLORS.inkSoft }}
              >
                {nextGoalLine(state.score, prevBest, state.failCause)}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <GameButton onClick={start} className="min-h-11 px-4 py-2">
                Play again
              </GameButton>
              <GameButton
                variant="ghost"
                onClick={viewIntersection}
                className="min-h-11 border-2 px-3.5 py-2"
                style={{
                  borderColor: GL_COLORS.boardBorder,
                  backgroundColor: GL_COLORS.keepBg,
                  color: GL_COLORS.ink,
                }}
                data-testid="gl-view-intersection"
              >
                View intersection
              </GameButton>
            </div>
          </GameOverlay>
        </div>

        <style>{`
          @keyframes gl-board-in { from { opacity: 0; transform: scale(.985) } to { opacity: 1; transform: none } }
          @keyframes gl-pulse { 0%, 100% { opacity: 1 } 50% { opacity: .55 } }
          @keyframes gl-score-float {
            0% { opacity: 0; transform: translate(-50%, 6px) scale(.78); }
            20% { opacity: 1; transform: translate(-50%, -2px) scale(1.08); }
            45% { opacity: 1; transform: translate(-50%, -8px) scale(1); }
            100% { opacity: 0; transform: translate(-50%, -22px) scale(.96); }
          }
          .gl-grid {
            /* 360px: 2 lanes (5 cells + 18px keycap + signal) + 46px center fits cleanly inside 312px card. */
            --gl-step: clamp(1.0625rem, calc((100vw - 12rem) / 10), 1.8125rem);
            --gl-lane: 46px;
          }
          @media (min-width: 40rem) {
            .gl-grid { --gl-lane: 50px; }
          }
          .gl-track-v { width: var(--gl-lane); }
          .gl-track-h { height: var(--gl-lane); }
          .gl-track:disabled { cursor: default; }
          .gl-cell-v { width: calc(var(--gl-lane) - 8px); height: var(--gl-step); }
          .gl-cell-h { width: var(--gl-step); height: calc(var(--gl-lane) - 8px); }
          .gl-center { width: var(--gl-lane); height: var(--gl-lane); }
          .gl-car-svg {
            width: min(28px, calc(var(--gl-step) + 3px));
            height: min(28px, calc(var(--gl-step) + 3px));
          }
          .gl-pulse { animation: gl-pulse .55s ease-in-out infinite; }
          .gl-score-float { animation: gl-score-float .65s cubic-bezier(.22, 1, .36, 1) forwards; }
          @media (prefers-reduced-motion: reduce) {
            .gl-pulse { animation: none; }
            .gl-score-float { display: none; animation: none; }
          }
        `}</style>
      </div>

      {state.gameOver && peek && (
        <div ref={reopenRef} className="mt-2 flex justify-center">
          <GameButton
            onClick={showResultAgain}
            className="min-h-11 px-4 py-2"
            data-testid="gl-show-result"
          >
            Show result
          </GameButton>
        </div>
      )}
    </GameShell>
  )
}
