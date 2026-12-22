'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import {
  accuracy,
  GRID_SIZE,
  HOLES,
  hideMole,
  moleLife,
  newGame,
  popMole,
  ROUND_MS,
  spawnDelay,
  tickTime,
  whack,
  type WhackState,
} from '@/lib/games/whackamole/engine'
import {
  BONK_FEEDBACK_MS,
  MISS_FEEDBACK_MS,
  MISS_PENALTY_SEC,
  WAM_COLORS,
  comboPitch,
  holeAriaLabel,
  keyToHole,
  paceStage,
  phaseBadge,
  resultCoaching,
  statusHintCopy,
  type WhackPhase,
} from '@/lib/games/whackamole/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const TICK_MS = 80

interface HoleFeedback {
  id: number
  kind: 'hit' | 'miss'
}

const WAM_SCOPED_CSS = `
@keyframes wam-mole-pop {
  0%   { transform: translateY(34%) scaleY(0.84); opacity: 0.7; }
  65%  { transform: translateY(-3%) scaleY(1.04); opacity: 1; }
  100% { transform: translateY(0) scaleY(1); opacity: 1; }
}
@keyframes wam-bonk-squash {
  0%   { transform: translateY(0) scale(1.12, 0.72); }
  55%  { transform: translateY(4%) scale(0.96, 1.02); }
  100% { transform: translateY(10%) scale(1, 0.88); }
}
@keyframes wam-ring-burst {
  0%   { opacity: 0.95; transform: scale(0.55); }
  100% { opacity: 0; transform: scale(1.18); }
}
@keyframes wam-star-burst {
  0%   { opacity: 0; transform: scale(0.5) rotate(-14deg); }
  35%  { opacity: 1; transform: scale(1.06) rotate(4deg); }
  100% { opacity: 0; transform: scale(1.16) rotate(16deg); }
}
@keyframes wam-miss-shake {
  0%, 100% { transform: translateX(0); }
  25%      { transform: translateX(-3px); }
  75%      { transform: translateX(3px); }
}
@keyframes wam-badge-rise {
  0%   { opacity: 1; transform: translateY(6px) scale(0.9); }
  30%  { opacity: 1; transform: translateY(-4px) scale(1.06); }
  100% { opacity: 0; transform: translateY(-16px) scale(1); }
}
.wam-mole-pop    { animation: wam-mole-pop 0.11s ease-out both; }
.wam-bonk-squash { animation: wam-bonk-squash 0.24s ease-out forwards; }
.wam-ring-burst  { animation: wam-ring-burst 0.26s ease-out forwards; }
.wam-star-burst  { animation: wam-star-burst 0.28s ease-out forwards; }
.wam-miss-shake  { animation: wam-miss-shake 0.22s ease-out; }
.wam-badge-rise  { animation: wam-badge-rise 0.36s ease-out forwards; }
[data-whack-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-whack-root] [data-testid="game-shell-header"] button {
  border-color: ${WAM_COLORS.headerPillBorder};
  background-color: ${WAM_COLORS.headerPillBg};
}
[data-whack-root] [data-testid="game-shell-stats"] > div {
  min-width: 52px;
  padding-inline: 8px;
}
[data-whack-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${WAM_COLORS.newGameDisabledBg};
  border-color: ${WAM_COLORS.newGameDisabledBorder};
  border-style: dashed;
  color: ${WAM_COLORS.inkSoft};
  font-weight: 500;
  box-shadow: none;
  cursor: not-allowed;
}
[data-whack-root] [data-overlay-panel] {
  gap: 0.25rem;
  padding-block: 0.45rem;
  max-height: 100%;
  overflow-y: auto;
}
[data-whack-root] [data-overlay-panel] > div {
  gap: 0.25rem;
}
[data-whack-root] [data-testid="overlay-goal-hint"] {
  color: ${WAM_COLORS.overlayGoalInk};
}
[data-whack-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1;
  background-color: ${WAM_COLORS.submitDisabledBg};
  border-color: ${WAM_COLORS.inkSoft};
  color: ${WAM_COLORS.inkDeep};
}
[data-whack-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
[data-whack-root] .wam-primary-btn {
  background-color: ${WAM_COLORS.startBtnBg};
  color: ${WAM_COLORS.startBtnInk};
  box-shadow: 0 3px 0 ${WAM_COLORS.startBtnShadow};
}
[data-whack-root] .wam-primary-btn:active {
  box-shadow: none;
  transform: translateY(2px);
}
[data-whack-root] .wam-secondary-btn {
  border-color: ${WAM_COLORS.boardRim};
  background-color: ${WAM_COLORS.secondaryBtnBg};
  color: ${WAM_COLORS.ink};
}
[data-whack-root] [data-testid="whack-hole"]:focus-visible {
  outline: 3px solid ${WAM_COLORS.burrowFocusRing};
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .wam-mole-pop,
  .wam-bonk-squash,
  .wam-ring-burst,
  .wam-star-burst,
  .wam-miss-shake,
  .wam-badge-rise {
    animation: none !important;
    transition: none !important;
  }
}
`

export function GameWhackAMole({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<WhackState | null>(null)
  const [running, setRunning] = useState(false)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [streak, setStreak] = useState(0)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resultReady, setResultReady] = useState(false)
  const [holeFeedback, setHoleFeedback] = useState<(HoleFeedback | null)[]>(() =>
    Array<HoleFeedback | null>(HOLES).fill(null),
  )

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  // 타이머·키보드 핸들러가 재구독 없이 읽는 최신 ref
  const stateRef = useRef<WhackState | null>(null)
  const runningRef = useRef(false)
  const streakRef = useRef(0)
  const confirmResetRef = useRef(false)
  const resultReadyRef = useRef(false)
  const lastTick = useRef(0)
  const nextSpawnAt = useRef(0)
  const deadlines = useRef<number[]>(Array<number>(HOLES).fill(0))
  const feedbackSeq = useRef(0)
  const feedbackTimers = useRef<Map<number, number>>(new Map())
  const pendingPointerHole = useRef<number | null>(null)
  const pointerResetTimer = useRef<number | null>(null)
  const prevOver = useRef(false)

  runningRef.current = running
  confirmResetRef.current = confirmReset
  resultReadyRef.current = resultReady

  const over = state?.over ?? false

  const commitState = useCallback((next: WhackState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const clearPointerPending = useCallback(() => {
    if (pointerResetTimer.current !== null) {
      window.clearTimeout(pointerResetTimer.current)
      pointerResetTimer.current = null
    }
    pendingPointerHole.current = null
  }, [])

  const clearFeedbackTimers = useCallback(() => {
    feedbackTimers.current.forEach((id) => window.clearTimeout(id))
    feedbackTimers.current.clear()
    clearPointerPending()
  }, [clearPointerPending])

  const clearHoleFeedback = useCallback((hole: number) => {
    const existing = feedbackTimers.current.get(hole)
    if (existing !== undefined) {
      window.clearTimeout(existing)
      feedbackTimers.current.delete(hole)
    }
    setHoleFeedback((cur) => {
      if (!cur[hole]) return cur
      const next = cur.slice()
      next[hole] = null
      return next
    })
  }, [])

  const showHoleFeedback = useCallback((hole: number, kind: 'hit' | 'miss') => {
    const existing = feedbackTimers.current.get(hole)
    if (existing !== undefined) window.clearTimeout(existing)
    const id = ++feedbackSeq.current
    setHoleFeedback((cur) => {
      const next = cur.slice()
      next[hole] = { id, kind }
      return next
    })
    const duration = kind === 'hit' ? BONK_FEEDBACK_MS : MISS_FEEDBACK_MS
    const tid = window.setTimeout(() => {
      feedbackTimers.current.delete(hole)
      setHoleFeedback((cur) => {
        if (cur[hole]?.id !== id) return cur
        const next = cur.slice()
        next[hole] = null
        return next
      })
    }, duration)
    feedbackTimers.current.set(hole, tid)
  }, [])

  const restart = useCallback(() => {
    clearFeedbackTimers()
    commitState(newGame())
    setRunning(false)
    setNewBest(false)
    setStreak(0)
    streakRef.current = 0
    setConfirmReset(false)
    setResultReady(false)
    setHoleFeedback(Array<HoleFeedback | null>(HOLES).fill(null))
    deadlines.current = Array<number>(HOLES).fill(0)
    prevOver.current = false
  }, [clearFeedbackTimers, commitState])

  useEffect(() => () => clearFeedbackTimers(), [clearFeedbackTimers])

  // 초기화 + best 로드 (클라이언트 전용)
  useEffect(() => {
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) ? stored : 0)
  }, [restart, storageKey])

  /** 새 라운드를 처음부터 시작한다 (Start / Confirm Restart / Play again). */
  const startFresh = useCallback(() => {
    const now = performance.now()
    clearFeedbackTimers()
    commitState(newGame())
    setNewBest(false)
    setStreak(0)
    streakRef.current = 0
    setConfirmReset(false)
    setResultReady(false)
    setHoleFeedback(Array<HoleFeedback | null>(HOLES).fill(null))
    deadlines.current = Array<number>(HOLES).fill(0)
    prevOver.current = false
    lastTick.current = now
    nextSpawnAt.current = now + 300
    setRunning(true)
  }, [clearFeedbackTimers, commitState])

  /** 일시정지(탭 전환) 뒤 현재 판을 이어서 재개한다. 올라와 있던 두더지에 새 수명을 준다. */
  const resumeRound = useCallback(() => {
    const cur = stateRef.current
    if (!cur || cur.over) return
    const now = performance.now()
    const life = moleLife(1 - cur.timeLeft / ROUND_MS)
    deadlines.current = cur.moles.map((up) => (up ? now + life : 0))
    setConfirmReset(false)
    lastTick.current = now
    nextSpawnAt.current = now + 300
    setRunning(true)
  }, [])

  /** 헤더 Restart 버튼: 진행/일시정지 중에는 UX #8 2탭 확인 바를 열고, 종료 시엔 바로 새 판. */
  const requestReset = useCallback(() => {
    const cur = stateRef.current
    if (!cur) return
    if (runningRef.current || (!cur.over && cur.timeLeft < ROUND_MS)) {
      setConfirmReset((prev) => !prev)
      return
    }
    if (cur.over) startFresh()
  }, [startFresh])

  // 메인 루프: 부수효과를 상태 업데이터 밖에서 순수하게 계산한 뒤 commitState 1회 호출
  useEffect(() => {
    if (!running || over) return
    const id = setInterval(() => {
      const cur = stateRef.current
      if (!cur || cur.over) return
      const now = performance.now()
      const dt = now - lastTick.current
      lastTick.current = now

      let next = tickTime(cur, dt)
      if (next.over) {
        commitState(next)
        return
      }

      // 수명이 다한 두더지 내리기 (마감 시간이 비어 있으면 새 수명을 부여해 영구 고착 방지)
      const lifeNow = moleLife(1 - next.timeLeft / ROUND_MS)
      for (let h = 0; h < HOLES; h++) {
        if (next.moles[h] && !deadlines.current[h]) deadlines.current[h] = now + lifeNow
        if (next.moles[h] && now >= deadlines.current[h]) {
          next = hideMole(next, h)
          deadlines.current[h] = 0
        }
      }

      // 등장 스케줄
      const progress = 1 - next.timeLeft / ROUND_MS
      if (now >= nextSpawnAt.current) {
        const popped = popMole(next, Math.random)
        if (popped !== next) {
          for (let h = 0; h < HOLES; h++) {
            if (popped.moles[h] && !next.moles[h]) {
              deadlines.current[h] = now + moleLife(progress)
              clearHoleFeedback(h)
            }
          }
          next = popped
        }
        nextSpawnAt.current = now + spawnDelay(progress)
      }

      if (next !== cur) commitState(next)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [running, over, commitState, clearHoleFeedback])

  // 탭 전환 시 일시정지
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setRunning(false)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // 라운드 종료 처리: best 갱신 + 승패 사운드
  useEffect(() => {
    if (!state) return
    if (state.over && !prevOver.current) {
      setRunning(false)
      setConfirmReset(false)
      const beat = state.score > best
      if (beat) {
        setBest(state.score)
        setNewBest(true)
        localStorage.setItem(storageKey, String(state.score))
        play('win')
      } else {
        play('lose')
      }
      recordFinish(storageKey.replace(/^best:/, ''))
      setResultReady(true)
    }
    prevOver.current = state.over
  }, [state, best, storageKey, play])

  const hit = useCallback(
    (hole: number) => {
      if (!runningRef.current) return
      const cur = stateRef.current
      if (!cur || cur.over) return
      if (confirmResetRef.current) setConfirmReset(false)

      const res = whack(cur, hole)
      commitState(res.state)

      if (res.hit) {
        deadlines.current[hole] = 0
        const nextStreak = streakRef.current + 1
        streakRef.current = nextStreak
        setStreak(nextStreak)
        play('eat', { pitch: comboPitch(nextStreak) })
        showHoleFeedback(hole, 'hit')
      } else {
        streakRef.current = 0
        setStreak(0)
        play('error')
        showHoleFeedback(hole, 'miss')
      }
    },
    [commitState, play, showHoleFeedback],
  )

  // 진행 중단(paused/over/idle) 시 구멍 버튼 포커스 해제 → Space 재개/재시작 보장
  useEffect(() => {
    if (running) return
    const active = document.activeElement
    if (active instanceof HTMLElement && active.dataset.testid === 'whack-hole') {
      active.blur()
    }
  }, [running])

  // 포인터 드래그 이탈(click 미발생) 시에도 pendingPointerHole 정리 — 롱프레스 중엔 해제되지 않음
  useEffect(() => {
    const scheduleClear = () => {
      if (pendingPointerHole.current === null) return
      if (pointerResetTimer.current !== null) window.clearTimeout(pointerResetTimer.current)
      pointerResetTimer.current = window.setTimeout(() => {
        pendingPointerHole.current = null
        pointerResetTimer.current = null
      }, 0)
    }
    window.addEventListener('pointerup', scheduleClear)
    window.addEventListener('pointercancel', scheduleClear)
    return () => {
      window.removeEventListener('pointerup', scheduleClear)
      window.removeEventListener('pointercancel', scheduleClear)
    }
  }, [])

  const handleHolePointerDown = useCallback(
    (hole: number, button: number) => {
      if (button !== 0 || !runningRef.current) return
      if (pointerResetTimer.current !== null) {
        window.clearTimeout(pointerResetTimer.current)
        pointerResetTimer.current = null
      }
      pendingPointerHole.current = hole
      hit(hole)
    },
    [hit],
  )

  const handleHoleClick = useCallback(
    (hole: number, e: MouseEvent<HTMLButtonElement>) => {
      if (e.detail > 0) e.currentTarget.blur()
      if (pendingPointerHole.current === hole) {
        clearPointerPending()
        return
      }
      clearPointerPending()
      hit(hole)
    },
    [clearPointerPending, hit],
  )

  // 전역 키보드 단축키: 1~9 / Numpad1~9 구멍 타격, Space/Enter 시작·재개·재시작, Escape 리셋 확인 닫기
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          e.preventDefault()
          setConfirmReset(false)
          return
        }
      }

      if (e.repeat) return

      const cur = stateRef.current
      const isOver = cur?.over ?? false
      const isPaused = !runningRef.current && !isOver && cur !== null && cur.timeLeft < ROUND_MS
      const isIdle = !runningRef.current && !isOver && !isPaused

      if (e.key === ' ' || e.key === 'Enter') {
        const interactive =
          e.target instanceof Element
            ? e.target.closest('button, a, [role="button"], summary')
            : null
        const isInertHole =
          interactive?.getAttribute('data-testid') === 'whack-hole' && !runningRef.current
        if (interactive !== null && !isInertHole) {
          return
        }
        if (isIdle) {
          e.preventDefault()
          startFresh()
          return
        }
        if (isPaused) {
          e.preventDefault()
          resumeRound()
          return
        }
        if (isOver && resultReadyRef.current && e.key === ' ') {
          e.preventDefault()
          startFresh()
          return
        }
      }

      const hole = keyToHole(e.key, e.code)
      if (hole !== null && runningRef.current) {
        e.preventDefault()
        hit(hole)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hit, resumeRound, startFresh])

  const timeLeftMs = state?.timeLeft ?? ROUND_MS
  const secondsLeft = state ? Math.ceil(state.timeLeft / 1000) : Math.round(ROUND_MS / 1000)
  const timerPct = state ? Math.max(0, (state.timeLeft / ROUND_MS) * 100) : 100
  const score = state?.score ?? 0
  const misses = state?.misses ?? 0
  const acc = state ? accuracy(state) : null
  const paused = !running && !over && state !== null && state.timeLeft < ROUND_MS
  const phase: WhackPhase = over ? 'over' : running ? 'running' : paused ? 'paused' : 'idle'
  const stage = paceStage(timeLeftMs)
  const isRush = running && stage === 'rush'
  const badge = phaseBadge(phase, timeLeftMs)
  const hintCopy = statusHintCopy(phase)

  const hint = (
    <span data-testid="whack-hint">
      <span data-testid="whack-hint-mobile" className="sm:hidden">
        {hintCopy.touch}
      </span>
      <span data-testid="whack-hint-desktop" className="hidden sm:inline">
        {hintCopy.desktop}
      </span>
    </span>
  )

  const stats = [
    { label: 'Score', value: score, testId: 'score' },
    { label: 'Time', value: secondsLeft },
    { label: 'Best', value: best },
  ]

  const boardStyle: CSSProperties = {
    backgroundColor: WAM_COLORS.meadowBg,
    border: `4px solid ${isRush ? WAM_COLORS.boardRushRim : WAM_COLORS.boardRim}`,
    boxShadow: `0 6px 0 ${WAM_COLORS.boardShadow}`,
  }

  const board = (
    <div
      data-testid="whack-card"
      data-phase={phase}
      data-pace={stage}
      className="relative overflow-hidden rounded-2xl p-2.5 sm:p-3.5"
      style={boardStyle}
    >
      {/* 장식용 잔디 잎 패턴 */}
      <MeadowTuftsSvg />

      {/* 보드 내장 상단 HUD 띠 + 타이머 바 (전 페이즈 고정 높이로 시작 시 레이아웃 점프 0px) */}
      <div className="relative z-[1] mb-2 flex flex-col gap-1.5">
        <div
          data-testid="whack-hud-strip"
          className="flex h-14 items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1"
          style={{
            backgroundColor: WAM_COLORS.hudStripBg,
            borderColor: WAM_COLORS.hudStripBorder,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              data-testid="whack-phase-badge"
              className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider leading-tight"
              style={{
                backgroundColor: badge.bg,
                color: badge.ink,
              }}
            >
              {badge.label}
            </span>
            <span
              data-testid="whack-misses"
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-bold tabular-nums"
              style={{ color: WAM_COLORS.inkDeep }}
            >
              <span style={{ color: WAM_COLORS.inkSoft }}>Misses</span>
              <span>{misses}</span>
            </span>
          </div>

          <div className="flex h-11 shrink-0 items-center gap-1.5">
            {phase === 'idle' && (
              <button
                type="button"
                data-testid="whack-start"
                onClick={startFresh}
                className="btn-press wam-primary-btn inline-flex h-11 min-h-11 min-w-[78px] cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2"
              >
                Start
              </button>
            )}
            {phase === 'paused' && (
              <button
                type="button"
                data-testid="whack-resume"
                onClick={resumeRound}
                className="btn-press wam-primary-btn inline-flex h-11 min-h-11 min-w-[88px] cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2"
              >
                Resume
              </button>
            )}
            {(phase === 'running' || phase === 'over') && (
              <div className="flex h-11 items-center gap-1.5">
                {running && streak >= 2 && (
                  <span
                    data-testid="whack-combo"
                    className="whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-black tabular-nums leading-tight"
                    style={{
                      backgroundColor: WAM_COLORS.badgeComboBg,
                      color: WAM_COLORS.badgeComboInk,
                    }}
                  >
                    ×{streak}
                  </span>
                )}
                <span
                  className="whitespace-nowrap text-xs font-bold tabular-nums"
                  style={{ color: WAM_COLORS.inkDeep }}
                >
                  {acc !== null ? `${Math.round(acc * 100)}% acc` : 'Ready'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 고대비 타이머 진행 바 */}
        <div
          data-testid="whack-timer-track"
          className="h-2.5 w-full overflow-hidden rounded-full border"
          style={{
            backgroundColor: WAM_COLORS.timerTrack,
            borderColor: WAM_COLORS.timerTrack,
          }}
          aria-hidden="true"
        >
          <div
            data-testid="whack-timer-fill"
            className="h-full rounded-full"
            style={{
              width: `${timerPct}%`,
              backgroundColor: badge.timerColor,
              transition: reduced ? undefined : 'width 0.1s linear, background-color 0.2s ease',
            }}
          />
        </div>
      </div>

      {/* 3×3 정원 흙굴 그리드 — PlayZone 데드존 제거, 9구멍 직접 onPointerDown + onClick */}
      <div
        className="relative z-[1] grid gap-2 sm:gap-3"
        style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
        data-testid="whack-board"
      >
        {Array.from({ length: HOLES }, (_, i) => {
          const up = state?.moles[i] ?? false
          const fb = holeFeedback[i]
          const isBonked = !up && fb?.kind === 'hit'
          const isMiss = !up && fb?.kind === 'miss'
          const excited = isRush || streak >= 4
          const holeBorderColor = isBonked
            ? WAM_COLORS.hitBadgeBg
            : isMiss
              ? WAM_COLORS.missBadgeBg
              : WAM_COLORS.burrowRim

          return (
            <div key={i} className="relative aspect-square">
              <button
                type="button"
                data-testid="whack-hole"
                data-cell={i}
                data-up={up ? 'true' : 'false'}
                data-feedback={fb?.kind ?? 'none'}
                aria-label={holeAriaLabel(up)}
                onPointerDown={(e) => handleHolePointerDown(i, e.button)}
                onPointerCancel={() => {
                  if (pendingPointerHole.current === i) clearPointerPending()
                }}
                onClick={(e) => handleHoleClick(i, e)}
                className={`btn-press touch-manipulation relative flex h-full w-full cursor-pointer items-end justify-center overflow-hidden rounded-full border-[3px] ${
                  !reduced && isMiss ? 'wam-miss-shake' : ''
                }`}
                style={{
                  backgroundColor: WAM_COLORS.burrowBg,
                  borderColor: holeBorderColor,
                }}
              >
                {/* 타격 임팩트 링 */}
                {isBonked && (
                  <span
                    key={`ring-${fb.id}`}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-1.5 z-[1] rounded-full border-[3px] ${
                      reduced ? '' : 'wam-ring-burst'
                    }`}
                    style={{ borderColor: WAM_COLORS.moleImpactRing }}
                  />
                )}

                {/* 활성 두더지 (state.moles[i] === true 일 때만 렌더 — 귀 노출 -1s 불신 원천 차단) */}
                {up && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none relative z-[2] mb-[8%] block w-[82%] ${
                      reduced ? '' : 'wam-mole-pop'
                    }`}
                  >
                    <MoleSvg mood={excited ? 'rush' : 'normal'} />
                  </span>
                )}

                {/* 적중 스쿼시 두더지 + 어지럼 별 */}
                {isBonked && (
                  <span
                    key={`bonk-${fb.id}`}
                    aria-hidden="true"
                    className={`pointer-events-none relative z-[2] mb-[8%] block w-[82%] ${
                      reduced ? '' : 'wam-bonk-squash'
                    }`}
                  >
                    <MoleSvg mood="bonked" />
                  </span>
                )}

                {/* 빈 구멍 헛스윙 흙먼지 퍼프 */}
                {isMiss && (
                  <span
                    key={`miss-${fb.id}`}
                    aria-hidden="true"
                    className="pointer-events-none relative z-[2] mb-[18%] block w-[62%]"
                  >
                    <DustPuffSvg />
                  </span>
                )}

                {/* 입체 흙더미 앞턱 림 */}
                <MoundLipSvg />
              </button>

              {/* 데스크톱(sm:) 전용 은은한 1~9 키캡 — 모바일 완전 숨김 */}
              <span
                aria-hidden="true"
                data-testid="whack-keycap"
                className="pointer-events-none absolute left-1 top-1 z-[3] hidden rounded border px-1 py-0.5 text-[10px] font-extrabold leading-none tabular-nums sm:inline-block"
                style={{
                  backgroundColor: WAM_COLORS.keycapBg,
                  borderColor: WAM_COLORS.keycapBorder,
                  color: WAM_COLORS.keycapInk,
                }}
              >
                {i + 1}
              </span>

              {/* 타격(+1) / 미스(−1s) 피드백 배지 — 타이머 자동 정리(reduced-motion 고착/누수 0) */}
              {fb && (
                <span
                  key={`badge-${fb.id}`}
                  data-testid="whack-feedback-badge"
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-1/2 top-1 z-[4] -translate-x-1/2 rounded-full border px-1.5 py-0.5 text-xs font-black leading-none tabular-nums ${
                    reduced ? '' : 'wam-badge-rise'
                  }`}
                  style={{
                    backgroundColor: fb.kind === 'hit' ? WAM_COLORS.hitBadgeBg : WAM_COLORS.missBadgeBg,
                    color: fb.kind === 'hit' ? WAM_COLORS.hitBadgeInk : WAM_COLORS.missBadgeInk,
                    borderColor: WAM_COLORS.badgeBorder,
                  }}
                >
                  {fb.kind === 'hit' ? '+1' : `−${MISS_PENALTY_SEC}s`}
                </span>
              )}
            </div>
          )
        })}
      </div>

      <GameOverlay
        show={over && resultReady}
        variant={newBest ? 'win' : 'lose'}
        title={newBest ? 'New best!' : "Time's up!"}
        testId="game-over"
        tone="cozy"
        compact
        keepSeat
        quietNext
      >
        <p
          className="text-xs font-extrabold tabular-nums"
          style={{ color: WAM_COLORS.inkDeep }}
          data-testid="whack-accuracy"
        >
          Score: {score} · Best: {best} · Misses: {misses}
          {acc !== null && ` (${Math.round(acc * 100)}%)`}
        </p>
        <p
          data-testid="whack-coaching"
          className="text-xs font-semibold"
          style={{ color: WAM_COLORS.inkSoft }}
        >
          {resultCoaching(score, best, acc, newBest)}
        </p>
        <GameButton onClick={startFresh} className="min-h-11 px-5 py-2">
          Play again
        </GameButton>
      </GameOverlay>
    </div>
  )

  return (
    <div data-whack-root className="w-full">
      <style>{WAM_SCOPED_CSS}</style>
      <GameShell
        compactHeader
        readableLabels
        stats={stats}
        onNewGame={requestReset}
        newGameLabel="Restart"
        newGameDisabled={phase === 'idle' || phase === 'over'}
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {confirmReset && (
          <div
            role="alert"
            data-testid="whack-reset-confirm"
            className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold"
            style={{
              backgroundColor: WAM_COLORS.confirmBg,
              borderColor: WAM_COLORS.boardRim,
              color: WAM_COLORS.inkDeep,
            }}
          >
            <span>Restart current round?</span>
            <div className="flex items-center gap-2">
              <GameButton
                variant="ghost"
                onClick={() => setConfirmReset(false)}
                className="wam-secondary-btn min-h-11 border-2 px-3 py-1.5"
              >
                Cancel
              </GameButton>
              <GameButton onClick={startFresh} className="min-h-11 px-3 py-1.5">
                Confirm
              </GameButton>
            </div>
          </div>
        )}
        {board}
      </GameShell>
    </div>
  )
}

function MoleSvg({ mood }: { mood: 'normal' | 'rush' | 'bonked' }) {
  const bonked = mood === 'bonked'
  const rush = mood === 'rush'
  return (
    <svg viewBox="0 0 100 92" className="block h-auto w-full" aria-hidden="true">
      {/* 어지럼 별 (피격 시) */}
      {bonked && (
        <g className="wam-star-burst" style={{ transformOrigin: '50px 18px' }}>
          <polygon
            points="22,12 25,18 32,19 27,23 28,30 22,26 16,30 17,23 12,19 19,18"
            fill={WAM_COLORS.moleStar}
            stroke={WAM_COLORS.moleOutline}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="78,10 81,16 88,17 83,21 84,28 78,24 72,28 73,21 68,17 75,16"
            fill={WAM_COLORS.moleStar}
            stroke={WAM_COLORS.moleOutline}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="50,3 52,8 57,9 53,12 54,17 50,14 46,17 47,12 43,9 48,8"
            fill={WAM_COLORS.moleStar}
            stroke={WAM_COLORS.moleOutline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 작은 둥근 귀 */}
      <circle
        cx="23"
        cy={bonked ? '42' : '34'}
        r="9"
        fill={WAM_COLORS.moleFur}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="3.5"
      />
      <circle cx="23" cy={bonked ? '42' : '34'} r="4.2" fill={WAM_COLORS.moleSnout} />
      <circle
        cx="77"
        cy={bonked ? '42' : '34'}
        r="9"
        fill={WAM_COLORS.moleFur}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="3.5"
      />
      <circle cx="77" cy={bonked ? '42' : '34'} r="4.2" fill={WAM_COLORS.moleSnout} />

      {/* 두더지 몸통·머리 */}
      <path
        d={
          bonked
            ? 'M16 90 C16 48 26 30 50 30 C74 30 84 48 84 90 Z'
            : 'M18 90 C18 42 27 18 50 18 C73 18 82 42 82 90 Z'
        }
        fill={WAM_COLORS.moleFur}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="3.8"
        strokeLinejoin="round"
      />

      {/* 정수리 털 하이라이트 */}
      <path
        d={bonked ? 'M34 39 C42 35 58 35 66 39' : 'M34 29 C42 24 58 24 66 29'}
        fill="none"
        stroke={WAM_COLORS.moleFurLight}
        strokeWidth="4.5"
        strokeLinecap="round"
      />

      {/* 볼 터치 */}
      <ellipse cx="29" cy={bonked ? '62' : '54'} rx="6.5" ry="4" fill={WAM_COLORS.moleCheek} />
      <ellipse cx="71" cy={bonked ? '62' : '54'} rx="6.5" ry="4" fill={WAM_COLORS.moleCheek} />

      {/* 크림색 주둥이 */}
      <ellipse
        cx="50"
        cy={bonked ? '64' : '57'}
        rx="18"
        ry="13"
        fill={WAM_COLORS.moleSnout}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="2.6"
      />

      {/* 눈 */}
      {bonked ? (
        <g stroke={WAM_COLORS.moleEye} strokeWidth="3.5" strokeLinecap="round">
          <line x1="33" y1="47" x2="41" y2="55" />
          <line x1="41" y1="47" x2="33" y2="55" />
          <line x1="59" y1="47" x2="67" y2="55" />
          <line x1="67" y1="47" x2="59" y2="55" />
        </g>
      ) : (
        <>
          <circle cx="37" cy="43" r="5.2" fill={WAM_COLORS.moleEye} />
          <circle cx="35.3" cy="41.2" r="2" fill={WAM_COLORS.moleShine} />
          <circle cx="63" cy="43" r="5.2" fill={WAM_COLORS.moleEye} />
          <circle cx="61.3" cy="41.2" r="2" fill={WAM_COLORS.moleShine} />
          {rush && (
            <g stroke={WAM_COLORS.moleOutline} strokeWidth="3" strokeLinecap="round">
              <line x1="30" y1="34" x2="43" y2="37" />
              <line x1="70" y1="34" x2="57" y2="37" />
            </g>
          )}
        </>
      )}

      {/* 분홍 코 */}
      <ellipse
        cx="50"
        cy={bonked ? '59' : '52'}
        rx="6.5"
        ry="4.8"
        fill={WAM_COLORS.moleNose}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="2.2"
      />
      <circle cx="48" cy={bonked ? '57.5' : '50.5'} r="1.6" fill={WAM_COLORS.moleShine} />

      {/* 수염 */}
      <g stroke={WAM_COLORS.moleOutline} strokeWidth="2.2" strokeLinecap="round">
        <line x1="25" y1={bonked ? '59' : '53'} x2="34" y2={bonked ? '61' : '55'} />
        <line x1="24" y1={bonked ? '65' : '59'} x2="34" y2={bonked ? '65' : '59'} />
        <line x1="75" y1={bonked ? '59' : '53'} x2="66" y2={bonked ? '61' : '55'} />
        <line x1="76" y1={bonked ? '65' : '59'} x2="66" y2={bonked ? '65' : '59'} />
      </g>

      {/* 입 */}
      {bonked ? (
        <path
          d="M44 69 Q47 65 50 69 Q53 73 56 69"
          fill="none"
          stroke={WAM_COLORS.moleOutline}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      ) : rush ? (
        <path
          d="M43 60 Q50 67 57 60 Z"
          fill={WAM_COLORS.moleOutline}
          stroke={WAM_COLORS.moleOutline}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M44 61 Q50 66 56 61"
          fill="none"
          stroke={WAM_COLORS.moleOutline}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      )}

      {/* 흙턱 위 작은 앞발 */}
      <ellipse
        cx="27"
        cy="82"
        rx="9"
        ry="5.5"
        fill={WAM_COLORS.moleSnout}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="2.6"
      />
      <ellipse
        cx="73"
        cy="82"
        rx="9"
        ry="5.5"
        fill={WAM_COLORS.moleSnout}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="2.6"
      />
    </svg>
  )
}

function MoundLipSvg() {
  return (
    <svg
      viewBox="0 0 120 42"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[30%] w-full"
      aria-hidden="true"
    >
      <path
        d="M0 16 Q60 2 120 16 L120 42 L0 42 Z"
        fill={WAM_COLORS.moundLip}
        stroke={WAM_COLORS.moundLipBorder}
        strokeWidth="3"
      />
      <path
        d="M14 17 Q60 8 106 17"
        fill="none"
        stroke={WAM_COLORS.moundLipHighlight}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="34" cy="27" r="2.6" fill={WAM_COLORS.moundLipBorder} />
      <circle cx="62" cy="24" r="2.2" fill={WAM_COLORS.moundLipBorder} />
      <circle cx="88" cy="28" r="2.8" fill={WAM_COLORS.moundLipBorder} />
    </svg>
  )
}

function DustPuffSvg() {
  return (
    <svg viewBox="0 0 80 54" className="block h-auto w-full" aria-hidden="true">
      <path
        d="M18 42 C10 42 8 31 16 27 C16 17 28 12 37 18 C43 10 58 13 60 24 C69 25 71 39 61 42 Z"
        fill={WAM_COLORS.dustPuff}
        stroke={WAM_COLORS.moleOutline}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MeadowTuftsSvg() {
  return (
    <svg
      data-testid="whack-meadow-tufts"
      viewBox="0 0 400 420"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      aria-hidden="true"
    >
      <circle cx="124" cy="176" r="6" fill={WAM_COLORS.meadowAccent} />
      <circle cx="252" cy="176" r="6" fill={WAM_COLORS.meadowAccent} />
      <circle cx="124" cy="288" r="6" fill={WAM_COLORS.meadowAccent} />
      <circle cx="252" cy="288" r="6" fill={WAM_COLORS.meadowAccent} />
      <circle cx="18" cy="406" r="6" fill={WAM_COLORS.meadowAccent} />
      <circle cx="382" cy="406" r="6" fill={WAM_COLORS.meadowAccent} />
    </svg>
  )
}
