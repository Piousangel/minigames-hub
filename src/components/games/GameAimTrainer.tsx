'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  accuracy as accuracyOf,
  DEFAULT_TARGET_COUNT,
  isComplete,
  newGame,
  nextTarget,
  registerHit,
  registerMiss,
  targetsPerSecond,
  type AimState,
  type Target,
} from '@/lib/games/aim/engine'
import {
  AIM_COLORS,
  HIT_FEEDBACK_MS,
  MISS_FEEDBACK_MS,
  POINTER_COMPAT_CLICK_MS,
  comboPitch,
  normalizeTargetCoord,
  paceStage,
  resultCoaching,
  statusBadge,
  statusHintCopy,
  targetAriaLabel,
  type AimStatus,
} from '@/lib/games/aim/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { formatBestForBoard } from '@/lib/leaderboard'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

type Status = AimStatus

interface Burst {
  id: number
  u: number
  v: number
  ms: number
}

interface MissMark {
  id: number
  xPct: number
  yPct: number
}

interface Result {
  timeMs: number
  accuracy: number
  tps: number
  avgMs: number
}

const TARGET_SIZE_CSS = 'clamp(2.875rem, 12vw, 3.5rem)'
const STAGE_INSET_CSS = 'calc(clamp(2.875rem, 12vw, 3.5rem) / 2 + 16px)'

// Component-scoped keyframes & garden-paper overrides so globals.css stays untouched.
const AIM_STYLE = `
@keyframes aim-spawn {
  0%   { transform: translate(-50%, -50%) scale(0.82); opacity: 0.4; }
  70%  { transform: translate(-50%, -50%) scale(1.06); opacity: 1; }
  100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
}
@keyframes aim-burst {
  0%   { transform: translate(-50%, -50%) scale(0.55); opacity: 0.95; }
  100% { transform: translate(-50%, -50%) scale(1.42); opacity: 0; }
}
@keyframes aim-spark {
  0%   { transform: translate(-50%, -50%) scale(0.7); opacity: 1; }
  100% { transform: translate(calc(-50% + var(--sx)), calc(-50% + var(--sy))) scale(0.3); opacity: 0; }
}
@keyframes aim-ms-pop {
  0%   { opacity: 1; transform: translate(-50%, 0) scale(0.94); }
  75%  { opacity: 1; transform: translate(-50%, -6px) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -9px) scale(1); }
}
@keyframes aim-miss-pop {
  0%   { transform: translate(-50%, -50%) scale(0.6); opacity: 1; }
  35%  { transform: translate(-50%, -50%) scale(1.1); opacity: 1; }
  100% { transform: translate(-50%, -50%) scale(1); opacity: 0; }
}
@keyframes aim-miss-shake {
  0%, 100% { transform: translateX(0); }
  25%      { transform: translateX(-3px); }
  75%      { transform: translateX(3px); }
}
.aim-miss-shake { animation: aim-miss-shake 0.18s ease-out; }
[data-aim-root] [data-testid="game-shell-header"] {
  gap: 0.25rem;
}
[data-aim-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
}
[data-aim-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
}
[data-aim-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-aim-root] [data-testid="game-shell-header"] button {
  border-color: ${AIM_COLORS.headerPillBorder};
  background-color: ${AIM_COLORS.headerPillBg};
}
[data-aim-root] [data-testid="game-shell-stats"] > div {
  min-width: 0;
  padding-inline: 5px;
  font-size: 0.75rem;
}
[data-aim-root] [data-testid="game-shell-stats"] > div > span:first-child {
  font-size: 0.6875rem;
  line-height: 1.1;
}
[data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 46px; }
[data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 44px; }
[data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 46px; }
[data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(4) { min-width: 56px; }
[data-aim-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
  padding-inline: 7px;
  font-size: 0.75rem;
}
[data-aim-root] [data-testid="time"].anim-pulse {
  animation: none;
}
@media (min-width: 640px) {
  [data-aim-root] [data-testid="game-shell-header"] {
    gap: 0.5rem;
  }
  [data-aim-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-aim-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.5rem;
  }
  [data-aim-root] [data-testid="game-shell-stats"] > div {
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-aim-root] [data-testid="game-shell-stats"] > div > span:first-child {
    font-size: 0.75rem;
  }
  [data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(1) { min-width: 68px; }
  [data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(2) { min-width: 62px; }
  [data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(3) { min-width: 68px; }
  [data-aim-root] [data-testid="game-shell-stats"] > div:nth-child(4) { min-width: 80px; }
  [data-aim-root] [data-testid="game-shell-header"] > div:last-child button:last-child {
    padding-inline: 12px;
    font-size: 0.875rem;
  }
}
[data-aim-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${AIM_COLORS.restartDisabledBg};
  border-color: ${AIM_COLORS.restartDisabledBorder};
  border-style: dashed;
  color: ${AIM_COLORS.restartDisabledInk};
  font-weight: 600;
  box-shadow: none;
  cursor: not-allowed;
}
[data-aim-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${AIM_COLORS.overlayBackdrop};
  border-radius: 1rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-aim-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.2rem;
  padding: 0.4rem 0.75rem;
}
[data-aim-root] [data-overlay-panel] > div {
  gap: 0.25rem;
}
[data-aim-root] [data-testid="overlay-goal-hint"] {
  color: ${AIM_COLORS.overlayGoalInk};
}
[data-aim-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1;
  background-color: ${AIM_COLORS.submitDisabledBg};
  border-color: ${AIM_COLORS.inkSoft};
  color: ${AIM_COLORS.inkDeep};
}
[data-aim-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
[data-aim-root] .aim-primary-btn {
  background-color: ${AIM_COLORS.startBtnBg};
  color: ${AIM_COLORS.startBtnInk};
  box-shadow: 0 3px 0 ${AIM_COLORS.startBtnShadow};
}
[data-aim-root] .aim-primary-btn:active {
  box-shadow: none;
  transform: translateY(2px);
}
[data-aim-root] .aim-secondary-btn {
  border-color: ${AIM_COLORS.boardRim};
  background-color: ${AIM_COLORS.secondaryBtnBg};
  color: ${AIM_COLORS.ink};
}
@media (prefers-reduced-motion: reduce) {
  .aim-miss-shake {
    animation: none !important;
  }
}
`

const round1 = (n: number) => Math.round(n * 10) / 10
// Leaderboard slug (SCORE_SCALE 10): t/s is shown the way the board records it (#708).
const BOARD_SLUG = 'aim-trainer'

export function GameAimTrainer({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<AimState | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [bursts, setBursts] = useState<Burst[]>([])
  const [misses, setMisses] = useState<MissMark[]>([])
  const [missFlash, setMissFlash] = useState(false)
  const [streak, setStreak] = useState(0)
  const [confirmReset, setConfirmReset] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [best, setBest] = useState(0) // best targets-per-second (higher is better); 0 = none
  const [newBest, setNewBest] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const areaRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<AimState | null>(null)
  const targetRef = useRef<Target | null>(null)
  const statusRef = useRef<Status>('idle')
  const startRef = useRef(0)
  const accumulatedMsRef = useRef(0)
  const lastHitAtRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const bestRef = useRef(0)
  const streakRef = useRef(0)
  const confirmResetRef = useRef(false)
  const burstSeq = useRef(0)
  const missSeq = useRef(0)
  const feedbackTimersRef = useRef<Set<number>>(new Set())
  const missFlashTimerRef = useRef<number | null>(null)
  const lastPointerActionAtRef = useRef(-Infinity)
  const lastBlockedTargetKeyAtRef = useRef(-Infinity)

  confirmResetRef.current = confirmReset
  targetRef.current = target

  const setStatusBoth = useCallback((s: Status) => {
    statusRef.current = s
    setStatus(s)
  }, [])

  const commit = useCallback((s: AimState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const clearFeedbackTimers = useCallback(() => {
    feedbackTimersRef.current.forEach((id) => window.clearTimeout(id))
    feedbackTimersRef.current.clear()
    if (missFlashTimerRef.current !== null) {
      window.clearTimeout(missFlashTimerRef.current)
      missFlashTimerRef.current = null
    }
  }, [])

  // Live timer: runs only while playing, driven by performance.now() in the effect layer.
  const loop = useCallback(() => {
    if (statusRef.current !== 'running') return
    setElapsed(accumulatedMsRef.current + Math.max(0, performance.now() - startRef.current))
    rafRef.current = requestAnimationFrame(loop)
  }, [])

  const reset = useCallback(() => {
    stopLoop()
    clearFeedbackTimers()
    accumulatedMsRef.current = 0
    streakRef.current = 0
    setStatusBoth('idle')
    setNewBest(false)
    setConfirmReset(false)
    setStreak(0)
    setResult(null)
    setElapsed(0)
    setBursts([])
    setMisses([])
    setMissFlash(false)
    setTarget(null)
    commit(newGame(DEFAULT_TARGET_COUNT))
  }, [clearFeedbackTimers, commit, setStatusBoth, stopLoop])

  useEffect(() => {
    reset()
    const stored = Number(localStorage.getItem(storageKey))
    const value = Number.isFinite(stored) && stored > 0 ? stored : 0
    bestRef.current = value
    setBest(value)
  }, [reset, storageKey])

  useEffect(
    () => () => {
      stopLoop()
      clearFeedbackTimers()
    },
    [clearFeedbackTimers, stopLoop],
  )

  const start = useCallback(() => {
    clearFeedbackTimers()
    const fresh = newGame(DEFAULT_TARGET_COUNT)
    commit(fresh)
    setResult(null)
    setNewBest(false)
    setConfirmReset(false)
    setStreak(0)
    streakRef.current = 0
    setBursts([])
    setMisses([])
    setMissFlash(false)
    setElapsed(0)
    accumulatedMsRef.current = 0
    setTarget(nextTarget(fresh, Math.random))
    const now = performance.now()
    startRef.current = now
    lastHitAtRef.current = now
    setStatusBoth('running')
    stopLoop()
    rafRef.current = requestAnimationFrame(loop)
    play('flip')
  }, [clearFeedbackTimers, commit, loop, play, setStatusBoth, stopLoop])

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return
    setConfirmReset(false)
    const now = performance.now()
    startRef.current = now
    lastHitAtRef.current = now
    setStatusBoth('running')
    stopLoop()
    rafRef.current = requestAnimationFrame(loop)
  }, [loop, setStatusBoth, stopLoop])

  const requestReset = useCallback(() => {
    if (statusRef.current === 'running' || statusRef.current === 'paused') {
      setConfirmReset((prev) => !prev)
      return
    }
  }, [])

  const finish = useCallback(
    (finalState: AimState) => {
      stopLoop()
      feedbackTimersRef.current.forEach((id) => window.clearTimeout(id))
      feedbackTimersRef.current.clear()
      if (missFlashTimerRef.current !== null) {
        window.clearTimeout(missFlashTimerRef.current)
        missFlashTimerRef.current = null
      }
      setBursts([])
      setMisses([])
      setMissFlash(false)
      const timeMs = accumulatedMsRef.current + Math.max(0, performance.now() - startRef.current)
      setElapsed(timeMs)
      const tps = targetsPerSecond(finalState, timeMs)
      const avgMs = Math.round(timeMs / finalState.targetCount)
      const res: Result = { timeMs, accuracy: accuracyOf(finalState), tps, avgMs }
      setResult(res)
      setConfirmReset(false)
      setStatusBoth('done')
      setTarget(null)
      recordFinish(storageKey.replace(/^best:/, ''))
      if (bestRef.current === 0 || tps > bestRef.current) {
        bestRef.current = tps
        setBest(tps)
        localStorage.setItem(storageKey, String(tps))
        setNewBest(true)
      }
      play('win')
    },
    [play, setStatusBoth, stopLoop, storageKey],
  )

  const addBurst = useCallback((t: Target, ms: number) => {
    const id = ++burstSeq.current
    const u = normalizeTargetCoord(t.x)
    const v = normalizeTargetCoord(t.y)
    setBursts((b) => [...b, { id, u, v, ms }])
    const tid = window.setTimeout(() => {
      feedbackTimersRef.current.delete(tid)
      setBursts((cur) => cur.filter((x) => x.id !== id))
    }, HIT_FEEDBACK_MS)
    feedbackTimersRef.current.add(tid)
  }, [])

  const addMissMark = useCallback((clientX?: number, clientY?: number) => {
    const area = areaRef.current
    let xPct = 50
    let yPct = 50
    if (area && typeof clientX === 'number' && typeof clientY === 'number') {
      const rect = area.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        const padX = Math.min(18, rect.width * 0.15)
        const padY = Math.min(18, rect.height * 0.15)
        const cx = Math.max(padX, Math.min(rect.width - padX, clientX - rect.left))
        const cy = Math.max(padY, Math.min(rect.height - padY, clientY - rect.top))
        xPct = (cx / rect.width) * 100
        yPct = (cy / rect.height) * 100
      }
    }
    const id = ++missSeq.current
    setMisses((m) => [...m, { id, xPct, yPct }])
    const tid = window.setTimeout(() => {
      feedbackTimersRef.current.delete(tid)
      setMisses((cur) => cur.filter((x) => x.id !== id))
    }, MISS_FEEDBACK_MS)
    feedbackTimersRef.current.add(tid)

    setMissFlash(true)
    if (missFlashTimerRef.current !== null) window.clearTimeout(missFlashTimerRef.current)
    missFlashTimerRef.current = window.setTimeout(() => {
      missFlashTimerRef.current = null
      setMissFlash(false)
    }, 200)
  }, [])

  const hitTarget = useCallback(() => {
    if (statusRef.current !== 'running') return
    const cur = stateRef.current
    const hitAt = targetRef.current
    if (!cur || !hitAt) return
    if (confirmResetRef.current) setConfirmReset(false)

    const now = performance.now()
    const splitMs = Math.max(1, Math.round(now - lastHitAtRef.current))
    lastHitAtRef.current = now

    const next = registerHit(cur)
    commit(next)
    addBurst(hitAt, splitMs)

    const nextStreak = streakRef.current + 1
    streakRef.current = nextStreak
    setStreak(nextStreak)

    if (isComplete(next)) {
      finish(next)
    } else {
      setTarget(nextTarget(next, Math.random))
      play('eat', { pitch: comboPitch(nextStreak) })
    }
  }, [addBurst, commit, finish, play])

  const recordMissAt = useCallback(
    (clientX?: number, clientY?: number) => {
      if (statusRef.current !== 'running') return
      const cur = stateRef.current
      if (!cur) return
      streakRef.current = 0
      setStreak(0)
      commit(registerMiss(cur))
      addMissMark(clientX, clientY)
      play('error')
    },
    [addMissMark, commit, play],
  )

  const onTargetPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.isPrimary === false) {
        lastPointerActionAtRef.current = Date.now()
        return
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastPointerActionAtRef.current = Date.now()
      e.currentTarget.blur()
      hitTarget()
    },
    [hitTarget],
  )

  const onTargetKeyDown = useCallback((e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      lastBlockedTargetKeyAtRef.current = Date.now()
    }
  }, [])

  const onTargetClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      e.currentTarget.blur()
      const now = Date.now()
      if (now - lastPointerActionAtRef.current < POINTER_COMPAT_CLICK_MS) return
      if (now - lastBlockedTargetKeyAtRef.current < POINTER_COMPAT_CLICK_MS) return
      hitTarget()
    },
    [hitTarget],
  )

  // The idle Start button sits inside the play area. start() flips statusRef to 'running' synchronously,
  // so if its click bubbled on to the area's miss handler it would count as a miss (#744). Keep it out.
  const onBoardStart = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0) e.currentTarget.blur()
      start()
    },
    [start],
  )

  const onBoardResume = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      if (e.detail > 0) e.currentTarget.blur()
      resume()
    },
    [resume],
  )

  const onAreaPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (statusRef.current !== 'running') return
      if (e.isPrimary === false) {
        lastPointerActionAtRef.current = Date.now()
        return
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return
      lastPointerActionAtRef.current = Date.now()
      recordMissAt(e.clientX, e.clientY)
    },
    [recordMissAt],
  )

  const onAreaPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (statusRef.current !== 'running') return
    if (e.isPrimary === false) {
      lastPointerActionAtRef.current = Date.now()
      return
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return
    lastPointerActionAtRef.current = Date.now()
  }, [])

  const onAreaClick = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (statusRef.current !== 'running') return
      if (Date.now() - lastPointerActionAtRef.current < POINTER_COMPAT_CLICK_MS) return
      recordMissAt(e.clientX, e.clientY)
    },
    [recordMissAt],
  )

  // 탭 전환 시 타이머 일시정지 (숨김 시간 동안 경과 시간 누적 차단)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && statusRef.current === 'running') {
        accumulatedMsRef.current += Math.max(0, performance.now() - startRef.current)
        stopLoop()
        setElapsed(accumulatedMsRef.current)
        setStatusBoth('paused')
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [setStatusBoth, stopLoop])

  // 종료·일시정지·초기화 전환 시 게임 내부 포커스 자동 해제 (Space 재시작 보장 & 잔존 포커스 치트 차단)
  useEffect(() => {
    if (status === 'running') return
    const active = document.activeElement
    if (
      active instanceof HTMLElement &&
      rootRef.current?.contains(active) &&
      !isTypingTarget(active)
    ) {
      active.blur()
    }
  }, [status])

  // 전역 키보드: Space 시작/재개/재시작, Escape 리셋 확인 닫기 (진행 중 타깃 적중 절대 불가)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          e.preventDefault()
          setConfirmReset(false)
        }
        return
      }

      if (e.key === ' ') {
        const interactive =
          e.target instanceof Element
            ? e.target.closest('button, a, [role="button"], summary')
            : null
        if (interactive !== null) return

        e.preventDefault()
        const st = statusRef.current
        if (st === 'idle' || st === 'done') {
          start()
        } else if (st === 'paused') {
          resume()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [resume, start])

  const hits = state?.hits ?? 0
  const accuracy = state ? accuracyOf(state) : 0
  // 0.1 floor, like the score-submit button, so the result line and Best agree with it. The raw
  // value is still what gets saved (#708).
  const showTps = (tps: number) => formatBestForBoard(BOARD_SLUG, tps)
  const seconds = round1(elapsed / 1000)
  const progressPct = Math.min(100, (hits / DEFAULT_TARGET_COUNT) * 100)
  const liveTps =
    status === 'done' && result
      ? showTps(result.tps)
      : state && elapsed > 0
        ? showTps(targetsPerSecond(state, elapsed))
        : '0.0'

  const stage = paceStage(hits, DEFAULT_TARGET_COUNT)
  const badge = statusBadge(status, hits, DEFAULT_TARGET_COUNT)
  const hintCopy = statusHintCopy(status)

  const hint = (
    <>
      <span>{hintCopy.touch}</span>
      <span className="hidden sm:inline">{hintCopy.desktopExtra}</span>
    </>
  )

  const targetU = target ? normalizeTargetCoord(target.x) : 0.5
  const targetV = target ? normalizeTargetCoord(target.y) : 0.5

  const cardStyle: CSSProperties = {
    backgroundColor: AIM_COLORS.boardBg,
    border: `4px solid ${missFlash ? AIM_COLORS.boardMissRim : AIM_COLORS.boardRim}`,
    boxShadow: `0 6px 0 ${AIM_COLORS.boardShadow}`,
  }

  return (
    <div ref={rootRef} data-aim-root className="w-full">
      <style>{AIM_STYLE}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[660px]"
        stats={[
          { label: 'Hits', value: `${hits}/${DEFAULT_TARGET_COUNT}`, testId: 'hits' },
          { label: 'Acc', value: `${accuracy}%`, testId: 'accuracy' },
          { label: 'Time', value: `${seconds.toFixed(1)}s`, testId: 'time' },
          { label: 'Best', value: `${best > 0 ? showTps(best) : '0.0'} t/s`, testId: 'best' },
        ]}
        onNewGame={requestReset}
        newGameLabel="Restart"
        newGameDisabled={!state || status === 'idle' || status === 'done'}
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {confirmReset && (
          <div
            role="alert"
            data-testid="aim-reset-confirm"
            className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold"
            style={{
              backgroundColor: AIM_COLORS.confirmBg,
              borderColor: AIM_COLORS.boardRim,
              color: AIM_COLORS.inkDeep,
            }}
          >
            <span>Restart current run?</span>
            <div className="flex items-center gap-2">
              <GameButton
                variant="ghost"
                onClick={() => setConfirmReset(false)}
                className="aim-secondary-btn min-h-11 border-2 px-3 py-1.5"
              >
                Cancel
              </GameButton>
              <GameButton onClick={reset} className="aim-primary-btn min-h-11 px-3 py-1.5">
                Confirm
              </GameButton>
            </div>
          </div>
        )}

        <div
          data-testid="aim-card"
          data-status={status}
          data-pace={stage}
          className="anim-board-in relative overflow-hidden rounded-2xl p-2.5 sm:p-3.5"
          style={cardStyle}
        >
          {/* 상단 30타깃 진행 띠 (전 상태 고정 높이 — 레이아웃 점프 0px) */}
          <div
            className="mb-2 flex min-h-10 items-center gap-2 rounded-xl border-2 px-2.5 py-1.5"
            style={{
              backgroundColor: AIM_COLORS.hudStripBg,
              borderColor: AIM_COLORS.hudStripBorder,
            }}
          >
            <span
              data-testid="aim-phase-badge"
              className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider leading-tight"
              style={{
                backgroundColor: badge.bg,
                color: badge.ink,
              }}
            >
              {badge.label}
            </span>

            <div
              data-testid="aim-progress-track"
              className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full border"
              style={{
                backgroundColor: AIM_COLORS.progressTrack,
                borderColor: AIM_COLORS.progressTrack,
              }}
              aria-hidden="true"
            >
              <div
                data-testid="aim-progress-fill"
                className="h-full rounded-full"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: badge.barColor,
                  transition: reduced ? undefined : 'width 0.12s ease-out, background-color 0.2s ease',
                }}
              />
              {/* 10/30 · 20/30 구간 구분선 */}
              <span
                className="pointer-events-none absolute inset-y-0 left-1/3 w-0.5"
                style={{ backgroundColor: AIM_COLORS.hudStripBg }}
              />
              <span
                className="pointer-events-none absolute inset-y-0 left-2/3 w-0.5"
                style={{ backgroundColor: AIM_COLORS.hudStripBg }}
              />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {status === 'running' && streak >= 3 && (
                <span
                  data-testid="aim-combo"
                  className="rounded-full px-1.5 py-0.5 text-[11px] font-black leading-tight tabular-nums"
                  style={{
                    backgroundColor: AIM_COLORS.badgeComboBg,
                    color: AIM_COLORS.badgeComboInk,
                  }}
                >
                  ×{streak}
                </span>
              )}
              <span
                data-testid="aim-live-pace"
                className="min-w-[46px] text-right text-xs font-extrabold tabular-nums"
                style={{ color: AIM_COLORS.inkDeep }}
              >
                {liveTps} t/s
              </span>
            </div>
          </div>

          {/* 정원 양궁장 아레나 */}
          <div
            ref={areaRef}
            data-testid="aim-area"
            onPointerDown={onAreaPointerDown}
            onPointerUp={onAreaPointerUp}
            onClick={onAreaClick}
            className={`relative h-[324px] w-full touch-manipulation select-none overflow-hidden rounded-xl border-2 sm:h-[372px] ${
              !reduced && missFlash ? 'aim-miss-shake' : ''
            }`}
            style={{
              backgroundColor: AIM_COLORS.arenaBg,
              borderColor: missFlash ? AIM_COLORS.boardMissRim : AIM_COLORS.arenaBorder,
              cursor: status === 'running' ? 'crosshair' : 'default',
            }}
          >
            <ArcheryRangeBackdropSvg />

            {/* 미스 적색 X 마커 (정확한 클릭 좌표, 타이머 자동 정리) */}
            {misses.map((m) => (
              <span
                key={m.id}
                data-testid="aim-miss-marker"
                aria-hidden="true"
                className="pointer-events-none absolute z-[2] h-7 w-7"
                style={{
                  left: `${m.xPct}%`,
                  top: `${m.yPct}%`,
                  transform: 'translate(-50%, -50%)',
                  ...(reduced ? {} : { animation: `aim-miss-pop ${MISS_FEEDBACK_MS}ms ease-out forwards` }),
                }}
              >
                <MissCrossSvg />
              </span>
            ))}

            {/* 경계 안전 좌표 스테이지: 타깃 반지름 + 리플 여백 보장 (360/390/1440 클리핑 0px) */}
            <div
              data-testid="aim-stage"
              className="pointer-events-none absolute z-[3]"
              style={{ inset: STAGE_INSET_CSS }}
            >
              {/* 적중 타격 링 + 파티클 + 개별 반응 ms 칩 (reduced-motion 시 정적 피드백 + 타이머 정리) */}
              {bursts.map((b) => {
                const chipBelow = b.v < 0.22
                return (
                  <span
                    key={b.id}
                    data-testid="aim-hit-feedback"
                    aria-hidden="true"
                    className="pointer-events-none absolute"
                    style={{
                      left: `${b.u * 100}%`,
                      top: `${b.v * 100}%`,
                    }}
                  >
                    <span
                      className="absolute rounded-full border-[3px]"
                      style={{
                        left: 0,
                        top: 0,
                        width: TARGET_SIZE_CSS,
                        height: TARGET_SIZE_CSS,
                        borderColor: AIM_COLORS.hitRing,
                        transform: 'translate(-50%, -50%)',
                        ...(reduced
                          ? {}
                          : { animation: `aim-burst ${HIT_FEEDBACK_MS}ms ease-out forwards` }),
                      }}
                    />
                    {!reduced &&
                      SPARK_VECTORS.map(([sx, sy], idx) => (
                        <span
                          key={idx}
                          className="absolute h-2 w-2 rounded-full"
                          style={
                            {
                              left: 0,
                              top: 0,
                              backgroundColor: idx % 2 === 0 ? AIM_COLORS.hitSpark : AIM_COLORS.hitRing,
                              '--sx': `${sx}px`,
                              '--sy': `${sy}px`,
                              animation: `aim-spark ${HIT_FEEDBACK_MS}ms ease-out forwards`,
                            } as CSSProperties
                          }
                        />
                      ))}
                    <span
                      data-testid="aim-hit-ms"
                      className="absolute left-0 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[11px] font-black leading-none tabular-nums"
                      style={{
                        top: chipBelow ? '26px' : '-34px',
                        transform: 'translate(-50%, 0)',
                        backgroundColor: AIM_COLORS.hitBadgeBg,
                        color: AIM_COLORS.hitBadgeInk,
                        borderColor: AIM_COLORS.hitBadgeBorder,
                        ...(reduced
                          ? {}
                          : { animation: `aim-ms-pop ${HIT_FEEDBACK_MS}ms ease-out forwards` }),
                      }}
                    >
                      {b.ms}ms
                    </span>
                  </span>
                )
              })}

              {status === 'running' && target && (
                <button
                  key={hits}
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerDown={onTargetPointerDown}
                  onKeyDown={onTargetKeyDown}
                  onClick={onTargetClick}
                  data-testid="aim-target"
                  aria-label={targetAriaLabel(hits, DEFAULT_TARGET_COUNT)}
                  className="btn-press pointer-events-auto absolute rounded-full transition-transform active:scale-95 focus-visible:outline-none"
                  style={{
                    left: `${targetU * 100}%`,
                    top: `${targetV * 100}%`,
                    width: TARGET_SIZE_CSS,
                    height: TARGET_SIZE_CSS,
                    transform: 'translate(-50%, -50%)',
                    cursor: 'crosshair',
                    ...(reduced ? {} : { animation: 'aim-spawn 120ms ease-out' }),
                  }}
                >
                  <BullseyeTargetSvg />
                </button>
              )}
            </div>

            {status === 'idle' && (
              <div className="absolute inset-0 z-[4] flex flex-col items-center justify-center gap-3 px-4 text-center">
                <span className="h-14 w-14" aria-hidden="true">
                  <BullseyeTargetSvg />
                </span>
                <div className="space-y-1">
                  <p className="text-2xl font-extrabold tracking-tight sm:text-3xl" style={{ color: AIM_COLORS.inkDeep }}>
                    Aim Trainer
                  </p>
                  <p className="text-sm font-semibold" style={{ color: AIM_COLORS.inkSoft }}>
                    {DEFAULT_TARGET_COUNT} bullseyes · speed &amp; accuracy
                  </p>
                </div>
                <GameButton
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onBoardStart}
                  className="aim-primary-btn min-h-11 min-w-[116px] px-6 py-2 text-base font-extrabold"
                >
                  Start
                </GameButton>
              </div>
            )}

            {status === 'paused' && (
              <div className="absolute inset-0 z-[4] flex flex-col items-center justify-center gap-3 px-4 text-center">
                <p className="text-2xl font-extrabold tracking-tight" style={{ color: AIM_COLORS.inkDeep }}>
                  Paused
                </p>
                <p className="text-sm font-semibold tabular-nums" style={{ color: AIM_COLORS.inkSoft }}>
                  {hits} / {DEFAULT_TARGET_COUNT} hit · {seconds.toFixed(1)}s
                </p>
                <GameButton
                  data-testid="aim-resume"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onBoardResume}
                  className="aim-primary-btn min-h-11 min-w-[120px] px-6 py-2 text-base font-extrabold"
                >
                  Resume
                </GameButton>
              </div>
            )}
          </div>

          <GameOverlay
            show={status === 'done' && result !== null}
            variant="win"
            title={newBest ? 'New best!' : 'Complete!'}
            testId="aim-results"
            tone="cozy"
            compact
            keepSeat
            quietNext
          >
            {result && (
              <div className="flex flex-col items-center gap-0.5">
                <p
                  className="text-2xl font-extrabold leading-tight tabular-nums"
                  data-testid="result-tps"
                  style={{ color: AIM_COLORS.inkDeep }}
                >
                  {showTps(result.tps)} targets/sec
                </p>
                <p className="text-xs font-bold tabular-nums" style={{ color: AIM_COLORS.ink }}>
                  <span data-testid="result-time">{round1(result.timeMs / 1000).toFixed(1)}s</span>
                  {' · '}
                  <span data-testid="result-avg-ms">{result.avgMs} ms avg</span>
                  {' · '}
                  <span>{result.accuracy}% accuracy</span>
                </p>
                <p
                  className="text-xs font-semibold"
                  data-testid="result-coaching"
                  style={{ color: AIM_COLORS.inkSoft }}
                >
                  {resultCoaching(result.tps, result.accuracy)}
                </p>
              </div>
            )}
            <GameButton onClick={start} className="aim-primary-btn min-h-11 px-5 py-2">
              Play again
            </GameButton>
          </GameOverlay>
        </div>
      </GameShell>
    </div>
  )
}

const SPARK_VECTORS: readonly [number, number][] = [
  [-22, -16],
  [22, -16],
  [-20, 18],
  [20, 18],
]

function BullseyeTargetSvg() {
  return (
    <svg viewBox="0 0 64 64" className="block h-full w-full" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="29"
        fill={AIM_COLORS.targetRingRed}
        stroke={AIM_COLORS.targetOuterRim}
        strokeWidth="3.5"
      />
      <circle cx="32" cy="32" r="21" fill={AIM_COLORS.targetRingCream} />
      <circle cx="32" cy="32" r="14" fill={AIM_COLORS.targetRingRed} />
      <circle
        cx="32"
        cy="32"
        r="7.5"
        fill={AIM_COLORS.targetBullGold}
        stroke={AIM_COLORS.targetBullCenter}
        strokeWidth="2.2"
      />
      <circle cx="32" cy="32" r="2.6" fill={AIM_COLORS.targetBullCenter} />
    </svg>
  )
}

function MissCrossSvg() {
  return (
    <svg viewBox="0 0 32 32" className="block h-full w-full" aria-hidden="true">
      <g stroke={AIM_COLORS.missHalo} strokeWidth="7" strokeLinecap="round">
        <line x1="7" y1="7" x2="25" y2="25" />
        <line x1="25" y1="7" x2="7" y2="25" />
      </g>
      <g stroke={AIM_COLORS.missCross} strokeWidth="3.8" strokeLinecap="round">
        <line x1="7" y1="7" x2="25" y2="25" />
        <line x1="25" y1="7" x2="7" y2="25" />
      </g>
    </svg>
  )
}

function ArcheryRangeBackdropSvg() {
  return (
    <svg
      viewBox="0 0 600 360"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      aria-hidden="true"
    >
      {/* 은은한 정원 양궁장 눈금선 */}
      <g stroke={AIM_COLORS.arenaGrid} strokeWidth="1.2">
        <line x1="150" y1="0" x2="150" y2="360" />
        <line x1="300" y1="0" x2="300" y2="360" />
        <line x1="450" y1="0" x2="450" y2="360" />
        <line x1="0" y1="90" x2="600" y2="90" />
        <line x1="0" y1="180" x2="600" y2="180" />
        <line x1="0" y1="270" x2="600" y2="270" />
      </g>
      {/* 네 모서리 조준 눈금 */}
      <g stroke={AIM_COLORS.arenaMark} strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M14 28 V14 H28" />
        <path d="M586 28 V14 H572" />
        <path d="M14 332 V346 H28" />
        <path d="M586 332 V346 H572" />
      </g>
    </svg>
  )
}
