'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import {
  arm,
  average,
  newReactionGame,
  react,
  reset as resetGame,
  start,
  tooSoon,
  type Phase,
  type ReactionState,
} from '@/lib/games/reaction/engine'
import {
  BLOCK_SIZE,
  REACTION_COLORS,
  bestImprovementText,
  blockProgress,
  formatStatMs,
  nextTierHint,
  padAriaLabel,
  phaseBadge,
  recentAttemptSlots,
  resultDeltaText,
  speedTier,
  statusHintCopy,
} from '@/lib/games/reaction/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const POINTER_CLICK_GUARD_MS = 500

const REACTION_SCOPED_CSS = `
[data-reaction-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-reaction-root] [data-testid="game-shell-header"] button {
  border-color: ${REACTION_COLORS.headerPillBorder};
  background-color: ${REACTION_COLORS.headerPillBg};
}
[data-reaction-root] [data-testid="game-shell-stats"] > div {
  width: 60px;
  min-width: 60px;
  padding-inline: 2px;
}
[data-reaction-root] [data-testid="game-shell-stats"] > div > span:last-child {
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
}
@media (min-width: 640px) {
  [data-reaction-root] [data-testid="game-shell-stats"] > div {
    width: 86px;
    min-width: 86px;
    padding-inline: 8px;
  }
  [data-reaction-root] [data-testid="game-shell-stats"] > div > span:last-child {
    font-size: 14px;
  }
}
[data-reaction-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${REACTION_COLORS.newGameDisabledBg};
  border-color: ${REACTION_COLORS.newGameDisabledBorder};
  border-style: dashed;
  color: ${REACTION_COLORS.newGameDisabledInk};
  font-weight: 500;
  box-shadow: none;
  cursor: not-allowed;
}
[data-reaction-root] [data-testid="reaction-pad"] {
  transition: none;
}
[data-reaction-root] [data-testid="reaction-pad"]:focus-visible {
  outline: 3px solid ${REACTION_COLORS.focusRing};
  outline-offset: 2px;
}
[data-reaction-root] [data-testid="new-best"] {
  background-color: ${REACTION_COLORS.overlayBackdrop};
  padding: 0.375rem;
}
[data-reaction-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
  max-height: 100%;
  overflow-y: auto;
}
[data-reaction-root] [data-overlay-panel] > div {
  width: 100%;
  gap: 0.3rem;
}
[data-reaction-root] [data-testid="overlay-goal-hint"] {
  color: ${REACTION_COLORS.overlayGoalInk};
}
[data-reaction-root] [data-testid="overlay-next-game"],
[data-reaction-root] [data-testid="overlay-run"],
[data-reaction-root] [data-testid="overlay-support"] {
  color: ${REACTION_COLORS.ink};
}
[data-reaction-root] .rt-secondary-btn {
  border-color: ${REACTION_COLORS.boardRim};
  background-color: ${REACTION_COLORS.secondaryBtnBg};
  color: ${REACTION_COLORS.inkDeep};
}
@media (prefers-reduced-motion: reduce) {
  [data-reaction-root] [data-testid="reaction-pad"]:active {
    transform: none;
  }
}
`

export function GameReaction({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<ReactionState | null>(null)
  const [best, setBest] = useState(0) // fastest ms (lower is better); 0 = none yet
  const [prevBest, setPrevBest] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [tabPaused, setTabPaused] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced } = useReducedMotion()

  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<ReactionState | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const greenAtRef = useRef(0)
  const bestRef = useRef(0)
  const confirmResetRef = useRef(false)
  const pendingPointerRef = useRef(false)
  const pointerResetTimerRef = useRef<number | null>(null)
  const winOpenedAtRef = useRef(0)
  const winGuardActiveRef = useRef(false)
  const winGuardTimerRef = useRef<number | null>(null)

  confirmResetRef.current = confirmReset

  const commit = useCallback((s: ReactionState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const clearPointerPending = useCallback(() => {
    if (pointerResetTimerRef.current !== null) {
      window.clearTimeout(pointerResetTimerRef.current)
      pointerResetTimerRef.current = null
    }
    pendingPointerRef.current = false
  }, [])

  const clearWinGuard = useCallback(() => {
    if (winGuardTimerRef.current !== null) {
      window.clearTimeout(winGuardTimerRef.current)
      winGuardTimerRef.current = null
    }
    winGuardActiveRef.current = false
  }, [])

  const isWinClickGuarded = useCallback((e: MouseEvent<HTMLElement>) => {
    const isPointerClick =
      e.detail > 0 ||
      ('pointerType' in e.nativeEvent &&
        Boolean((e.nativeEvent as unknown as PointerEvent).pointerType))
    if (!isPointerClick) return false
    const sinceOpen = Date.now() - winOpenedAtRef.current
    return (
      pendingPointerRef.current ||
      winGuardActiveRef.current ||
      (sinceOpen >= 0 && sinceOpen < POINTER_CLICK_GUARD_MS)
    )
  }, [])

  const clearPending = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const restart = useCallback(() => {
    clearPending()
    clearPointerPending()
    clearWinGuard()
    setNewBest(false)
    setPrevBest(null)
    setConfirmReset(false)
    setTabPaused(false)
    commit(resetGame())
  }, [clearPending, clearPointerPending, clearWinGuard, commit])

  useEffect(() => {
    restart()
    const stored = Number(localStorage.getItem(storageKey))
    const value = Number.isFinite(stored) && stored > 0 ? stored : 0
    bestRef.current = value
    setBest(value)
  }, [restart, storageKey])

  // Clean up any armed timer or pointer guard timer on unmount.
  useEffect(
    () => () => {
      clearPending()
      clearPointerPending()
      clearWinGuard()
    },
    [clearPending, clearPointerPending, clearWinGuard],
  )

  // 백그라운드 탭 전환 시 대기 타이머 안전 취소 (숨김 탭 오발화·기록 왜곡 차단)
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return
      const cur = stateRef.current
      if (cur && cur.phase === 'waiting') {
        clearPending()
        commit({ ...cur, phase: 'idle', delayMs: 0 })
        setTabPaused(true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [clearPending, commit])

  // 포인터 드래그 이탈(click 미발생) 및 iOS/Android 지연 compat click(10~50ms) 모두 안전 차단
  useEffect(() => {
    const scheduleClear = (e: PointerEvent) => {
      if (e.isPrimary === false || !pendingPointerRef.current) return
      if (pointerResetTimerRef.current !== null) window.clearTimeout(pointerResetTimerRef.current)
      pointerResetTimerRef.current = window.setTimeout(() => {
        pendingPointerRef.current = false
        pointerResetTimerRef.current = null
      }, POINTER_CLICK_GUARD_MS)
    }
    window.addEventListener('pointerup', scheduleClear)
    window.addEventListener('pointercancel', scheduleClear)
    return () => {
      window.removeEventListener('pointerup', scheduleClear)
      window.removeEventListener('pointercancel', scheduleClear)
    }
  }, [])

  // idle / result / early → waiting (crimson), then arm green after a random delay.
  const beginWait = useCallback(() => {
    clearWinGuard()
    setNewBest(false)
    setConfirmReset(false)
    setTabPaused(false)
    const s = start(stateRef.current ?? newReactionGame(), Math.random)
    commit(s)
    clearPending()
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null
      const cur = stateRef.current
      if (!cur || cur.phase !== 'waiting') return
      greenAtRef.current = performance.now() // timer starts the instant green shows
      commit(arm(cur))
      play('tick', { pitch: 1.35 })
    }, s.delayMs)
  }, [clearPending, clearWinGuard, commit, play])

  // ready → result: measure elapsed time and fold in best/celebration.
  const doReact = useCallback(() => {
    const cur = stateRef.current
    if (!cur || cur.phase !== 'ready') return
    const elapsed = performance.now() - greenAtRef.current
    const next = react(cur, elapsed)
    commit(next)
    const ms = next.lastMs
    if (ms !== null && (bestRef.current === 0 || ms < bestRef.current)) {
      const priorBest = bestRef.current > 0 ? bestRef.current : null
      setPrevBest(priorBest)
      bestRef.current = ms
      setBest(ms)
      localStorage.setItem(storageKey, String(ms))
      winOpenedAtRef.current = Date.now()
      winGuardActiveRef.current = true
      if (winGuardTimerRef.current !== null) window.clearTimeout(winGuardTimerRef.current)
      winGuardTimerRef.current = window.setTimeout(() => {
        winGuardActiveRef.current = false
        winGuardTimerRef.current = null
      }, POINTER_CLICK_GUARD_MS)
      setNewBest(true)
      play('win')
    } else {
      play('match')
    }
    recordFinish(storageKey.replace(/^best:/, ''))
  }, [commit, play, storageKey])

  // Single entry point for both pointer and keyboard activation.
  const activate = useCallback(() => {
    const cur = stateRef.current
    if (!cur) return
    if (confirmResetRef.current) setConfirmReset(false)
    if (cur.phase === 'waiting') {
      clearPending()
      commit(tooSoon(cur)) // tapped before green → fail this attempt
      play('error')
      return
    }
    if (cur.phase === 'ready') {
      doReact()
      return
    }
    beginWait() // idle / result / early → new attempt
  }, [beginWait, clearPending, commit, doReact, play])

  const handlePadPointerDown = useCallback(
    (button: number, isPrimary: boolean) => {
      if (button !== 0 || isPrimary === false) return
      if (pointerResetTimerRef.current !== null) {
        window.clearTimeout(pointerResetTimerRef.current)
        pointerResetTimerRef.current = null
      }
      pendingPointerRef.current = true
      activate()
    },
    [activate],
  )

  const handlePadClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (e.detail > 0) {
        e.currentTarget.blur()
        if (pendingPointerRef.current) {
          clearPointerPending()
          return
        }
      } else {
        clearPointerPending()
      }
      activate()
    },
    [activate, clearPointerPending],
  )

  const handlePlayAgainPointerDown = useCallback(() => {
    const sinceOpen = Date.now() - winOpenedAtRef.current
    if (!winGuardActiveRef.current && sinceOpen >= POINTER_CLICK_GUARD_MS) {
      clearPointerPending()
    }
  }, [clearPointerPending])

  const handlePlayAgain = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (isWinClickGuarded(e)) {
        clearPointerPending()
        e.preventDefault()
        e.stopPropagation()
        return
      }
      clearPointerPending()
      beginWait()
    },
    [beginWait, clearPointerPending, isWinClickGuarded],
  )

  const phase: Phase = state?.phase ?? 'idle'
  const showNewBest = newBest && phase === 'result'

  // 모바일 중앙 탭으로 New best 모달이 마운트된 직후(500ms) 오버레이 버튼/링크로 전달되는 합성 compat click 차단
  const handleCardClickCapture = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (!showNewBest) return
      const target = e.target instanceof Element ? e.target : null
      if (!target?.closest('[data-testid="new-best"]')) return
      if (isWinClickGuarded(e)) {
        clearPointerPending()
        e.preventDefault()
        e.stopPropagation()
      }
    },
    [clearPointerPending, isWinClickGuarded, showNewBest],
  )

  // 신기록 모달 표시 시 뒤편 반응 패드 포커스 자동 해제 → Space 재시도 100% 보장
  useEffect(() => {
    if (!showNewBest) return
    const active = document.activeElement
    if (active instanceof HTMLElement && active.dataset.testid === 'reaction-pad') {
      active.blur()
    }
  }, [showNewBest])

  // 전역 키보드 핸들러: 입력·조합·수정키·반복키·외부 인터랙티브 요소 완전 보호
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          e.preventDefault()
          setConfirmReset(false)
        }
        return
      }

      if (e.repeat) return

      if (e.key === ' ' || e.key === 'Enter') {
        const interactive =
          e.target instanceof Element
            ? e.target.closest('button, a, [role="button"], summary')
            : null
        const isReactionPad = interactive?.getAttribute('data-testid') === 'reaction-pad'
        if (interactive !== null && !isReactionPad) return
        if (confirmResetRef.current) return
        e.preventDefault()
        activate()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activate])

  const attempts = state?.attempts ?? []
  const attemptCount = attempts.length
  const lastMs = state?.lastMs ?? null
  const avgMs = state ? average(attempts) : null
  const prevMs = attemptCount >= 2 ? attempts[attemptCount - 2] : null
  const hasSession =
    phase === 'waiting' ||
    phase === 'ready' ||
    phase === 'early' ||
    attemptCount > 0 ||
    tabPaused ||
    confirmReset

  const requestReset = useCallback(() => {
    const cur = stateRef.current
    if (!cur) return
    if (
      cur.phase === 'waiting' ||
      cur.phase === 'ready' ||
      cur.phase === 'early' ||
      cur.attempts.length > 0 ||
      tabPaused ||
      confirmResetRef.current
    ) {
      if (cur.phase === 'waiting') {
        clearPending()
        commit({ ...cur, phase: 'idle', delayMs: 0 })
      }
      setConfirmReset((prev) => !prev)
    }
  }, [clearPending, commit, tabPaused])

  const progress = blockProgress(attemptCount)
  const slots = recentAttemptSlots(attempts)
  const badge = phaseBadge(phase)
  const tier = lastMs !== null ? speedTier(lastMs) : null
  const deltaSummary =
    lastMs !== null
      ? resultDeltaText({
          lastMs,
          prevMs,
          bestMs: best,
          isNewBest: newBest,
          avgMs,
        })
      : ''

  const hintCopy = statusHintCopy(phase, showNewBest, tabPaused)
  const hint = (
    <span data-testid="reaction-hint">
      <span data-testid="reaction-hint-mobile" className="sm:hidden">
        {hintCopy.touch}
      </span>
      <span data-testid="reaction-hint-desktop" className="hidden sm:inline">
        {hintCopy.desktop}
      </span>
    </span>
  )

  const padStyle: CSSProperties = (() => {
    switch (phase) {
      case 'waiting':
        return {
          backgroundColor: REACTION_COLORS.waitPadBg,
          borderColor: REACTION_COLORS.waitPadBorder,
          color: REACTION_COLORS.waitInk,
        }
      case 'ready':
        return {
          backgroundColor: REACTION_COLORS.readyPadBg,
          borderColor: REACTION_COLORS.readyPadBorder,
          color: REACTION_COLORS.readyInk,
        }
      case 'early':
        return {
          backgroundColor: REACTION_COLORS.earlyPadBg,
          borderColor: REACTION_COLORS.earlyPadBorder,
          color: REACTION_COLORS.earlyInk,
        }
      case 'result':
        return {
          backgroundColor: REACTION_COLORS.resultPadBg,
          borderColor: REACTION_COLORS.resultPadBorder,
          color: REACTION_COLORS.resultInk,
        }
      default:
        return {
          backgroundColor: REACTION_COLORS.idlePadBg,
          borderColor: REACTION_COLORS.idlePadBorder,
          color: REACTION_COLORS.idleInk,
        }
    }
  })()

  const cardStyle: CSSProperties = {
    backgroundColor: REACTION_COLORS.cardBg,
    border: `4px solid ${REACTION_COLORS.boardRim}`,
    boxShadow: `0 6px 0 ${REACTION_COLORS.boardShadow}`,
  }

  const renderPad = () => {
    switch (phase) {
      case 'waiting':
        return (
          <>
            <WaitPatternSvg />
            <div className="relative z-[1] flex flex-col items-center px-4 text-center">
              <HourglassStopSvg />
              <span className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Wait for green…
              </span>
              <span
                className="mt-1 text-sm font-semibold"
                style={{ color: REACTION_COLORS.waitSubInk }}
              >
                <span className="sm:hidden">Don’t tap yet</span>
                <span className="hidden sm:inline">Don’t click yet</span>
              </span>
            </div>
          </>
        )
      case 'ready':
        return (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-2.5 rounded-xl border-[3px]"
              style={{ borderColor: REACTION_COLORS.readyInnerRing }}
            />
            <div className="relative z-[1] flex flex-col items-center px-4 text-center">
              <ReadyBoltSvg />
              <span className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">
                <span className="sm:hidden">Tap now!</span>
                <span className="hidden sm:inline">Click now!</span>
              </span>
              <span
                className="mt-1 hidden text-sm font-bold sm:inline"
                style={{ color: REACTION_COLORS.readySubInk }}
              >
                Or press Space!
              </span>
            </div>
          </>
        )
      case 'result':
        return (
          <div className="relative z-[1] flex flex-col items-center px-4 text-center">
            {tier && (
              <div className="mb-1 flex flex-wrap items-center justify-center gap-1.5">
                <span
                  data-testid="reaction-tier"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider"
                  style={{ backgroundColor: tier.bg, color: tier.ink }}
                >
                  <ResultSparkSvg />
                  <span>{tier.label}</span>
                </span>
                {lastMs !== null && (
                  <span
                    data-testid="reaction-next-tier"
                    className="text-xs font-bold tabular-nums"
                    style={{ color: REACTION_COLORS.resultSubInk }}
                  >
                    {nextTierHint(lastMs)}
                  </span>
                )}
              </div>
            )}
            <span
              key={attemptCount}
              data-testid="reaction-ms"
              className={`text-4xl font-black tabular-nums tracking-tight sm:text-5xl ${
                reduced ? '' : 'anim-pop'
              }`}
            >
              {lastMs ?? 0} ms
            </span>
            <span
              data-testid="reaction-delta"
              className="mt-1 text-sm font-bold tabular-nums"
              style={{ color: REACTION_COLORS.resultSubInk }}
            >
              {deltaSummary}
            </span>
            <span
              className="mt-1.5 text-sm font-semibold"
              style={{ color: REACTION_COLORS.resultSubInk }}
            >
              <span className="sm:hidden">Tap to try again</span>
              <span className="hidden sm:inline">Click to try again · or press Space</span>
            </span>
          </div>
        )
      case 'early':
        return (
          <>
            <EarlyHazardBandsSvg />
            <div className="relative z-[1] flex flex-col items-center px-4 text-center">
              <EarlyCrossSvg />
              <span className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                Too soon!
              </span>
              <span
                className="mt-1 text-sm font-bold"
                style={{ color: REACTION_COLORS.earlySubInk }}
              >
                <span className="sm:hidden">Tap to retry</span>
                <span className="hidden sm:inline">Click to retry · or press Space</span>
              </span>
            </div>
          </>
        )
      default:
        return (
          <div className="relative z-[1] flex flex-col items-center px-4 text-center">
            <StopwatchSvg />
            <span className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
              {tabPaused ? 'Paused' : 'Ready?'}
            </span>
            <span
              className="mt-1.5 text-sm font-semibold"
              style={{ color: REACTION_COLORS.idleSubInk }}
            >
              <span className="sm:hidden">
                {tabPaused ? 'Tab switched — tap to start' : 'Tap to start'}
              </span>
              <span className="hidden sm:inline">
                {tabPaused
                  ? 'Tab switched — click to start · or press Space'
                  : 'Click to start · or press Space'}
              </span>
            </span>
          </div>
        )
    }
  }

  return (
    <div data-reaction-root className="w-full">
      <style>{REACTION_SCOPED_CSS}</style>
      <GameShell
        compactHeader
        readableLabels
        maxWidthClassName="max-w-[480px]"
        stats={[
          { label: 'Last', value: formatStatMs(lastMs) },
          { label: 'Avg', value: formatStatMs(avgMs) },
          { label: 'Best', value: best > 0 ? formatStatMs(best) : '—' },
        ]}
        onNewGame={requestReset}
        newGameLabel="Restart"
        newGameDisabled={!state || !hasSession}
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {confirmReset && (
          <div
            role="alert"
            data-testid="reaction-reset-confirm"
            className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold"
            style={{
              backgroundColor: REACTION_COLORS.confirmBg,
              borderColor: REACTION_COLORS.boardRim,
              color: REACTION_COLORS.inkDeep,
            }}
          >
            <span>Reset session tries?</span>
            <div className="flex items-center gap-2">
              <GameButton
                variant="ghost"
                onClick={() => setConfirmReset(false)}
                className="rt-secondary-btn min-h-11 border-2 px-3 py-1.5"
              >
                Cancel
              </GameButton>
              <GameButton onClick={restart} className="min-h-11 px-3 py-1.5">
                Confirm
              </GameButton>
            </div>
          </div>
        )}

        <div
          data-testid="reaction-card"
          data-phase={phase}
          onClickCapture={handleCardClickCapture}
          className="anim-board-in relative overflow-hidden rounded-2xl p-2.5 sm:p-3.5"
          style={cardStyle}
        >
          {/* 상단 고정 5회 블록 진행 스트립 (전 페이즈 동일 높이 → CLS 0px) */}
          <div
            className="mb-2 flex min-h-[38px] items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-1"
            style={{
              backgroundColor: REACTION_COLORS.stripBg,
              borderColor: REACTION_COLORS.stripBorder,
            }}
          >
            <div className="flex items-center gap-2">
              <span
                data-testid="reaction-block-label"
                className="text-xs font-extrabold uppercase tracking-wider tabular-nums"
                style={{ color: REACTION_COLORS.inkDeep }}
              >
                Set {progress}/{BLOCK_SIZE}
              </span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: BLOCK_SIZE }, (_, idx) => {
                  const filled = idx < progress
                  return (
                    <span
                      key={idx}
                      className="inline-block h-2.5 w-2.5 rounded-full border"
                      style={{
                        backgroundColor: filled
                          ? REACTION_COLORS.pipFilledBg
                          : REACTION_COLORS.pipEmptyBg,
                        borderColor: filled
                          ? REACTION_COLORS.pipFilledBg
                          : REACTION_COLORS.pipEmptyBorder,
                      }}
                    />
                  )
                })}
              </div>
            </div>

            <span
              data-testid="reaction-phase-badge"
              className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider leading-tight"
              style={{
                backgroundColor: badge.bg,
                color: badge.ink,
              }}
            >
              {badge.label}
            </span>
          </div>

          {/* 핵심 시그널 반응 패드 — 0ms 즉시 전환, onPointerDown 즉시 측정 */}
          <button
            type="button"
            tabIndex={showNewBest ? -1 : undefined}
            onPointerDown={(e) => handlePadPointerDown(e.button, e.isPrimary)}
            onPointerCancel={(e) => {
              if (e.isPrimary !== false) clearPointerPending()
            }}
            onClick={handlePadClick}
            data-testid="reaction-pad"
            data-phase={phase}
            aria-label={padAriaLabel(phase)}
            style={padStyle}
            className="relative flex h-[224px] w-full cursor-pointer touch-manipulation select-none flex-col items-center justify-center overflow-hidden rounded-xl border-[3px] active:scale-[0.99] active:brightness-95 sm:h-[256px]"
          >
            {renderPad()}
          </button>

          {/* 하단 고정 최근 5회 기록 스트립 (항상 5칸 고정 높이 → CLS 0px) */}
          <div
            data-testid="reaction-history"
            className="mt-2 flex min-h-[38px] items-center justify-between gap-1.5 rounded-xl border-2 px-2 py-1"
            style={{
              backgroundColor: REACTION_COLORS.stripBg,
              borderColor: REACTION_COLORS.stripBorder,
            }}
          >
            <span
              className="shrink-0 text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: REACTION_COLORS.inkSoft }}
            >
              Last 5
            </span>
            <div className="grid flex-1 grid-cols-5 gap-1">
              {slots.map((slot) => (
                <span
                  key={slot.index}
                  data-testid="reaction-slot"
                  className="flex h-6 items-center justify-center rounded-md border text-[11px] font-extrabold tabular-nums leading-none"
                  style={
                    slot.isFastest
                      ? {
                          backgroundColor: REACTION_COLORS.slotBestBg,
                          borderColor: REACTION_COLORS.slotBestBg,
                          color: REACTION_COLORS.slotBestInk,
                        }
                      : {
                          backgroundColor: REACTION_COLORS.slotBg,
                          borderColor: REACTION_COLORS.slotBorder,
                          color:
                            slot.ms !== null ? REACTION_COLORS.inkDeep : REACTION_COLORS.inkSoft,
                        }
                  }
                >
                  {slot.ms !== null ? `${slot.ms}` : '—'}
                </span>
              ))}
            </div>
          </div>

          <GameOverlay
            show={showNewBest}
            variant="win"
            title="New best!"
            testId="new-best"
            tone="cozy"
            compact
            keepSeat
            quietNext
          >
            <div className="flex items-center justify-center gap-2">
              <p
                className="text-2xl font-black tabular-nums leading-none"
                style={{ color: REACTION_COLORS.inkDeep }}
              >
                {lastMs ?? 0} ms
              </p>
              {tier && (
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider leading-tight"
                  style={{ backgroundColor: tier.bg, color: tier.ink }}
                >
                  {tier.label}
                </span>
              )}
            </div>
            <div
              data-testid="new-best-details"
              className="flex w-full flex-col gap-1 rounded-xl border-2 px-2.5 py-1.5 text-center"
              style={{
                backgroundColor: REACTION_COLORS.stripBg,
                borderColor: REACTION_COLORS.stripBorder,
              }}
            >
              <p
                data-testid="new-best-set-summary"
                className="text-[11px] font-extrabold tabular-nums leading-tight"
                style={{ color: REACTION_COLORS.inkDeep }}
              >
                SET {progress}/{BLOCK_SIZE} · Avg {avgMs ?? lastMs ?? 0} ms ·{' '}
                {bestImprovementText(lastMs ?? 0, prevBest)}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                <div
                  data-testid="new-best-last5"
                  className="flex items-center gap-1"
                  aria-label="Last 5 attempts"
                >
                  <span
                    className="text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: REACTION_COLORS.inkSoft }}
                  >
                    Last 5
                  </span>
                  {slots.map((slot) => (
                    <span
                      key={slot.index}
                      data-testid="new-best-slot"
                      className="inline-flex h-[18px] min-w-[26px] items-center justify-center rounded border px-1 text-[10px] font-extrabold tabular-nums leading-none"
                      style={
                        slot.isFastest
                          ? {
                              backgroundColor: REACTION_COLORS.slotBestBg,
                              borderColor: REACTION_COLORS.slotBestBg,
                              color: REACTION_COLORS.slotBestInk,
                            }
                          : {
                              backgroundColor: REACTION_COLORS.slotBg,
                              borderColor: REACTION_COLORS.slotBorder,
                              color:
                                slot.ms !== null
                                  ? REACTION_COLORS.inkDeep
                                  : REACTION_COLORS.inkSoft,
                            }
                      }
                    >
                      {slot.ms !== null ? `${slot.ms}` : '—'}
                    </span>
                  ))}
                </div>
                {lastMs !== null && (
                  <span
                    data-testid="new-best-next-tier"
                    className="text-[11px] font-bold tabular-nums leading-tight"
                    style={{ color: REACTION_COLORS.inkSoft }}
                  >
                    {nextTierHint(lastMs)}
                  </span>
                )}
              </div>
            </div>
            <GameButton
              onPointerDown={handlePlayAgainPointerDown}
              onClick={handlePlayAgain}
              className="min-h-11 px-5 py-2"
            >
              Play again
            </GameButton>
          </GameOverlay>
        </div>
      </GameShell>
    </div>
  )
}

function StopwatchSvg() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" aria-hidden="true">
      <rect
        x="26"
        y="4"
        width="12"
        height="6"
        rx="2"
        fill={REACTION_COLORS.idleAccent}
        stroke={REACTION_COLORS.idleInk}
        strokeWidth="2.5"
      />
      <line
        x1="32"
        y1="10"
        x2="32"
        y2="14"
        stroke={REACTION_COLORS.idleInk}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <line
        x1="47"
        y1="15"
        x2="51"
        y2="11"
        stroke={REACTION_COLORS.idleInk}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle
        cx="32"
        cy="36"
        r="21"
        fill={REACTION_COLORS.cardBg}
        stroke={REACTION_COLORS.idleInk}
        strokeWidth="3.5"
      />
      <circle
        cx="32"
        cy="36"
        r="15.5"
        fill={REACTION_COLORS.idlePadBg}
        stroke={REACTION_COLORS.idleSubInk}
        strokeWidth="1.8"
        strokeDasharray="3 3"
      />
      <line
        x1="32"
        y1="36"
        x2="32"
        y2="24"
        stroke={REACTION_COLORS.idleAccent}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <line
        x1="32"
        y1="36"
        x2="41"
        y2="39"
        stroke={REACTION_COLORS.idleInk}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="32" cy="36" r="3.2" fill={REACTION_COLORS.idleInk} />
    </svg>
  )
}

function WaitPatternSvg() {
  return (
    <svg
      viewBox="0 0 320 220"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      aria-hidden="true"
    >
      <g fill={REACTION_COLORS.waitPattern}>
        <circle cx="28" cy="28" r="5" />
        <circle cx="88" cy="28" r="5" />
        <circle cx="148" cy="28" r="5" />
        <circle cx="208" cy="28" r="5" />
        <circle cx="268" cy="28" r="5" />
        <circle cx="58" cy="76" r="5" />
        <circle cx="262" cy="76" r="5" />
        <circle cx="28" cy="144" r="5" />
        <circle cx="292" cy="144" r="5" />
        <circle cx="58" cy="192" r="5" />
        <circle cx="118" cy="192" r="5" />
        <circle cx="178" cy="192" r="5" />
        <circle cx="238" cy="192" r="5" />
        <circle cx="292" cy="192" r="5" />
      </g>
    </svg>
  )
}

function HourglassStopSvg() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="27"
        fill={REACTION_COLORS.waitPattern}
        stroke={REACTION_COLORS.waitInk}
        strokeWidth="3.2"
      />
      <line
        x1="20"
        y1="17"
        x2="44"
        y2="17"
        stroke={REACTION_COLORS.waitInk}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <line
        x1="20"
        y1="47"
        x2="44"
        y2="47"
        stroke={REACTION_COLORS.waitInk}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M23 18 C23 27 29 30 32 32 C35 30 41 27 41 18 Z"
        fill={REACTION_COLORS.waitSubInk}
        stroke={REACTION_COLORS.waitInk}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M23 46 C23 37 29 34 32 32 C35 34 41 37 41 46 Z"
        fill="none"
        stroke={REACTION_COLORS.waitInk}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="39" r="2.2" fill={REACTION_COLORS.waitInk} />
    </svg>
  )
}

function ReadyBoltSvg() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" aria-hidden="true">
      <polygon
        points="36,6 15,35 30,35 26,58 49,27 34,27"
        fill={REACTION_COLORS.readyInk}
        stroke={REACTION_COLORS.readyInk}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <line
        x1="10"
        y1="14"
        x2="17"
        y2="20"
        stroke={REACTION_COLORS.readyInk}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="54"
        y1="14"
        x2="47"
        y2="20"
        stroke={REACTION_COLORS.readyInk}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="54"
        y1="50"
        x2="47"
        y2="44"
        stroke={REACTION_COLORS.readyInk}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="10"
        y1="50"
        x2="17"
        y2="44"
        stroke={REACTION_COLORS.readyInk}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function EarlyHazardBandsSvg() {
  return (
    <svg
      viewBox="0 0 360 220"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      aria-hidden="true"
    >
      <g fill={REACTION_COLORS.earlyStripeBg}>
        {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((x) => (
          <polygon key={`t-${x}`} points={`${x},0 ${x + 18},0 ${x + 6},16 ${x - 12},16`} />
        ))}
        {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((x) => (
          <polygon key={`b-${x}`} points={`${x},204 ${x + 18},204 ${x + 6},220 ${x - 12},220`} />
        ))}
      </g>
    </svg>
  )
}

function EarlyCrossSvg() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" aria-hidden="true">
      <polygon
        points="21,7 43,7 57,21 57,43 43,57 21,57 7,43 7,21"
        fill={REACTION_COLORS.earlyBadgeBg}
        stroke={REACTION_COLORS.earlyInk}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <line
        x1="22"
        y1="22"
        x2="42"
        y2="42"
        stroke={REACTION_COLORS.earlyBadgeInk}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="42"
        y1="22"
        x2="22"
        y2="42"
        stroke={REACTION_COLORS.earlyBadgeInk}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ResultSparkSvg() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <polygon
        points="9,1 3,9 8,9 7,15 13,7 8,7"
        fill="currentColor"
      />
    </svg>
  )
}
