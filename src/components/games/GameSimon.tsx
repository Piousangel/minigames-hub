'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  extendSequence,
  newGame,
  pressPad,
  type Pad,
  type SimonState,
} from '@/lib/games/simon/engine'
import {
  PAD_FREQS,
  PLAYER_TAP_LIGHT_MS,
  PLAYER_TAP_TONE_SEC,
  RESULT_BEAT_MS,
  ROUND_WAIT_MS,
  SIMON_COLORS,
  SIMON_PADS,
  TONE_STOP_TAIL_SEC,
  gapMs,
  hubStatus,
  keyToPad,
  lightMs,
  mistakeSummaryParts,
  padAriaLabel,
  statusHintParts,
  toneDurationSec,
  type MistakeInfo,
  type PadMotif,
  type SimonPhase,
} from '@/lib/games/simon/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import {
  closeAudioContext,
  createAudioContext,
  resumeIfActivated,
  settleWarm,
  useIdleWarm,
  type WarmOptions,
} from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const SIMON_SCOPED_CSS = `
@keyframes simon-pulse {
  0%   { transform: scale(1); }
  35%  { transform: scale(1.035); }
  100% { transform: scale(1); }
}
.simon-pad-lit { animation: simon-pulse 0.24s ease-out; }
[data-simon-root] [data-testid="game-shell-header"] > div:first-child > div,
[data-simon-root] [data-testid="game-shell-header"] button {
  border-color: ${SIMON_COLORS.headerPillBorder};
  background-color: ${SIMON_COLORS.headerPillBg};
}
[data-simon-root] [data-testid="game-shell-stats"] > div {
  min-width: 48px;
  padding-inline: 8px;
}
[data-simon-root] [data-testid="game-shell-header"] button:disabled {
  opacity: 1;
  background-color: ${SIMON_COLORS.newGameDisabledBg};
  border-color: ${SIMON_COLORS.newGameDisabledBorder};
  border-style: dashed;
  color: ${SIMON_COLORS.inkSoft};
  font-weight: 500;
  box-shadow: none;
  cursor: not-allowed;
}
[data-simon-root] [role="alertdialog"] {
  z-index: 20;
  background-color: ${SIMON_COLORS.overlayBackdrop};
  border-radius: 1rem;
  padding: 0.375rem;
  overflow: hidden;
}
[data-simon-root] [data-overlay-panel] {
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.25rem;
  padding: 0.45rem 0.75rem;
}
[data-simon-root] [data-overlay-panel] > div {
  gap: 0.375rem;
}
[data-simon-root] [data-testid="simon-board"][data-overlay-open="true"] [data-simon-grid] {
  opacity: 0.18;
}
[data-simon-root] [data-testid="overlay-goal-hint"] {
  color: ${SIMON_COLORS.overlayGoalInk};
}
[data-simon-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1;
  background-color: ${SIMON_COLORS.submitDisabledBg};
  border-color: ${SIMON_COLORS.inkSoft};
  color: ${SIMON_COLORS.inkDeep};
}
[data-simon-root] [data-testid="overlay-leaderboard"] {
  min-height: 44px;
  padding-inline: 8px;
}
[data-simon-root] .simon-secondary-btn {
  border-color: ${SIMON_COLORS.boardRim};
  background-color: ${SIMON_COLORS.secondaryBtnBg};
  color: ${SIMON_COLORS.ink};
}
[data-simon-root] .simon-start-btn {
  background-color: ${SIMON_COLORS.startBtnBg};
  color: ${SIMON_COLORS.startBtnInk};
  box-shadow: 0 3px 0 ${SIMON_COLORS.startBtnShadow};
}
[data-simon-root] .simon-start-btn:active {
  box-shadow: none;
}
@media (prefers-reduced-motion: reduce) {
  .simon-pad-lit {
    animation: none;
  }
}
`

/** 패드별로 서로 다른 음정을 내는 컴포넌트-로컬 Web Audio 헬퍼 (언마운트 정리 포함). */
function useSimonTones() {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)

  useEffect(
    () => () => {
      const ctx = ctxRef.current
      ctxRef.current = null
      masterRef.current = null
      closeAudioContext(ctx)
    },
    [],
  )

  const ensure = useCallback((): AudioContext | null => {
    let ctx = ctxRef.current
    if (!ctx) {
      ctx = createAudioContext()
      if (!ctx) return null
      ctxRef.current = ctx
      const master = ctx.createGain()
      master.gain.value = 0.16
      master.connect(ctx.destination)
      masterRef.current = master
    }
    return ctx
  }, [])

  const warm = useCallback(
    (opts?: WarmOptions) => {
      const created = !ctxRef.current
      const ctx = ensure()
      if (ctx) settleWarm(ctx, created, opts)
    },
    [ensure],
  )

  const playPad = useCallback(
    (pad: Pad, duration = 0.3) => {
      const ctx = ensure()
      const master = masterRef.current
      if (!ctx || !master) return
      resumeIfActivated(ctx)
      const t0 = ctx.currentTime
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(PAD_FREQS[pad], t0)
      env.gain.setValueAtTime(0.0001, t0)
      env.gain.exponentialRampToValueAtTime(1, t0 + 0.012)
      env.gain.setValueAtTime(1, t0 + Math.max(0.02, duration - 0.05))
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
      osc.connect(env).connect(master)
      osc.start(t0)
      osc.stop(t0 + duration + TONE_STOP_TAIL_SEC)
    },
    [ensure],
  )

  return { playPad, warm }
}

export function GameSimon({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<SimonState | null>(null)
  const [best, setBest] = useState(0)
  const [phase, setPhase] = useState<SimonPhase>('idle')
  const [active, setActive] = useState<Pad | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [showingStep, setShowingStep] = useState(0)
  const [mistake, setMistake] = useState<MistakeInfo | null>(null)
  const [resultReady, setResultReady] = useState(false)
  const [peekBoard, setPeekBoard] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const { play, muted, toggleMuted, warm: warmGameSound } = useGameSound()
  const { reducedRef } = useReducedMotion()
  const { playPad, warm: warmTones } = useSimonTones()

  useIdleWarm(warmGameSound, !muted && state !== null)
  useIdleWarm(warmTones, !muted && state !== null)

  const stateRef = useRef<SimonState | null>(null)
  const phaseRef = useRef<SimonPhase>('idle')
  const mutedRef = useRef(false)
  const bestBeforeRef = useRef(0)
  const timersRef = useRef<number[]>([])
  const confirmResetRef = useRef(false)
  const resultReadyRef = useRef(false)
  const peekBoardRef = useRef(false)
  const overlaysRef = useRef<HTMLDivElement | null>(null)
  const reopenRef = useRef<HTMLDivElement | null>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)

  confirmResetRef.current = confirmReset
  resultReadyRef.current = resultReady
  peekBoardRef.current = peekBoard

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  const setPhaseBoth = useCallback((p: SimonPhase) => {
    phaseRef.current = p
    setPhase(p)
  }, [])

  const commitState = useCallback((s: SimonState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t))
    timersRef.current = []
  }, [])

  const after = useCallback((ms: number, fn: () => void) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
  }, [])

  // 패드를 켠다: 색 변화 + 라운드 동기화 음정. reduced-motion 이어도 색은 바뀐다.
  const lightPad = useCallback(
    (pad: Pad, durationSec?: number) => {
      setActive(pad)
      if (!mutedRef.current) playPad(pad, durationSec)
    },
    [playPad],
  )

  // 시퀀스를 재생한 뒤 입력 단계로 넘어간다.
  const playbackSequence = useCallback(
    (seq: Pad[], round: number) => {
      clearTimers()
      setPhaseBoth('showing')
      setActive(null)
      setShowingStep(0)
      const on = lightMs(round)
      const gap = gapMs(round)
      const durSec = toneDurationSec(round)
      let t = 420 // 시작 전 짧은 여유
      seq.forEach((pad, idx) => {
        after(t, () => {
          setShowingStep(idx + 1)
          lightPad(pad, durSec)
        })
        after(t + on, () => setActive(null))
        t += on + gap
      })
      after(t, () => {
        setActive(null)
        setPhaseBoth('input')
      })
    },
    [after, clearTimers, lightPad, setPhaseBoth],
  )

  const startNextRound = useCallback(
    (base: SimonState) => {
      const next = extendSequence(base, Math.random)
      commitState(next)
      playbackSequence(next.sequence, next.round)
    },
    [commitState, playbackSequence],
  )

  const start = useCallback(() => {
    clearTimers()
    setActive(null)
    setNewBest(false)
    setMistake(null)
    setResultReady(false)
    setPeekBoard(false)
    setConfirmReset(false)
    setShowingStep(0)
    bestBeforeRef.current = best
    startNextRound(newGame())
  }, [best, clearTimers, startNextRound])

  const requestNewGame = useCallback(() => {
    const p = phaseRef.current
    if (p === 'showing' || p === 'input' || p === 'roundwait') {
      setConfirmReset((prev) => !prev)
      return
    }
    if (p === 'over') start()
  }, [start])

  const viewBoard = useCallback(() => {
    focusNextRef.current = 'reopen'
    setPeekBoard(true)
  }, [])

  const showResultAgain = useCallback(() => {
    focusNextRef.current = 'overlay'
    setPeekBoard(false)
  }, [])

  useEffect(() => {
    const want = focusNextRef.current
    focusNextRef.current = null
    if (want === 'reopen') reopenRef.current?.querySelector('button')?.focus()
    else if (want === 'overlay') {
      overlaysRef.current?.querySelector<HTMLElement>('[data-overlay-panel] button')?.focus()
    }
  }, [peekBoard])

  const handleWrong = (cur: SimonState, pressed: Pad, nextState: SimonState) => {
    const expected = cur.sequence[cur.inputIndex]
    setActive(null)
    setConfirmReset(false)
    setPeekBoard(false)
    setMistake({
      step: cur.inputIndex + 1,
      total: cur.sequence.length,
      pressed,
      expected,
    })
    const isBest = nextState.score > bestBeforeRef.current && nextState.score > 0
    setNewBest(isBest)
    if (reducedRef.current) {
      setResultReady(true)
      play(isBest ? 'win' : 'lose')
    } else {
      setResultReady(false)
      play('error')
      after(RESULT_BEAT_MS, () => {
        setResultReady(true)
        play(isBest ? 'win' : 'lose')
      })
    }
  }
  const onWrongRef = useRef(handleWrong)
  onWrongRef.current = handleWrong

  // 마운트 시 idle 상태 준비 + best 로드
  useEffect(() => {
    const fresh = newGame()
    commitState(fresh)
    setPhaseBoth('idle')
    const stored = Number(localStorage.getItem(storageKey))
    const value = Number.isFinite(stored) ? stored : 0
    setBest(value)
    bestBeforeRef.current = value
    return () => clearTimers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onPadPress = useCallback(
    (pad: Pad) => {
      if (phaseRef.current !== 'input') return
      const cur = stateRef.current
      if (!cur) return

      if (confirmResetRef.current) setConfirmReset(false)

      const res = pressPad(cur, pad)
      commitState(res.state)

      if (!res.correct) {
        clearTimers()
        setPhaseBoth('over')
        onWrongRef.current(cur, pad, res.state)
        recordFinish(storageKey.replace(/^best:/, ''))
        return
      }

      lightPad(pad, PLAYER_TAP_TONE_SEC)
      // 짧게 켰다 끈다 (재생과 동일한 느낌)
      after(PLAYER_TAP_LIGHT_MS, () => setActive((a) => (a === pad ? null : a)))

      // best 라이브 업데이트
      if (res.state.score > best) {
        setBest(res.state.score)
        localStorage.setItem(storageKey, String(res.state.score))
      }

      if (res.roundComplete) {
        setPhaseBoth('roundwait')
        after(120, () => play('match'))
        after(ROUND_WAIT_MS, () => startNextRound(res.state))
      }
    },
    [after, best, clearTimers, commitState, lightPad, play, setPhaseBoth, startNextRound, storageKey],
  )

  // 전역 키보드 단축키: 1~4·방향키·QWAS 패드 입력, Space/Enter 시작·재시작, Escape 복기/확인 닫기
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
        if (phaseRef.current === 'over' && resultReadyRef.current && !peekBoardRef.current) {
          e.preventDefault()
          viewBoard()
          return
        }
      }

      if (e.repeat) return

      if (e.key === ' ' || e.key === 'Enter') {
        if (
          e.target instanceof Element &&
          e.target.closest('button, a, [role="button"], summary') !== null
        ) {
          return
        }
        if (phaseRef.current === 'idle') {
          e.preventDefault()
          start()
          return
        }
        if (phaseRef.current === 'over' && resultReadyRef.current && !peekBoardRef.current && e.key === ' ') {
          e.preventDefault()
          start()
          return
        }
      }

      const pad = keyToPad(e.key)
      if (pad !== null && phaseRef.current === 'input') {
        e.preventDefault()
        onPadPress(pad)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onPadPress, start, viewBoard])

  const round = state ? state.sequence.length : 0
  const score = state ? state.score : 0
  const step = state ? state.inputIndex : 0

  const hintParts = statusHintParts({
    phase,
    round,
    step,
    total: round,
    mistake,
    peekBoard,
    resultReady,
  })

  const hint = (
    <span data-testid="simon-hint">
      <span>{hintParts.base}</span>
      {hintParts.desktopSuffix && (
        <span data-testid="simon-hint-kbd" className="hidden sm:inline">
          {hintParts.desktopSuffix}
        </span>
      )}
    </span>
  )

  const hub = hubStatus({
    phase,
    round,
    step,
    total: round,
    showingStep,
    mistake,
  })

  const overOverlay = phase === 'over'
  const overlayOpen = overOverlay && resultReady && !peekBoard
  const activePadSpec = active !== null ? SIMON_PADS[active] : null

  const boardRimColor =
    phase === 'input'
      ? SIMON_COLORS.boardActiveRim
      : phase === 'roundwait'
        ? SIMON_COLORS.startBtnBg
        : SIMON_COLORS.boardRim

  const boardStyle: CSSProperties = {
    backgroundColor: SIMON_COLORS.boardWell,
    border: `4px solid ${boardRimColor}`,
    boxShadow:
      phase === 'input'
        ? `0 6px 0 ${SIMON_COLORS.boardShadow}, 0 0 0 3px ${SIMON_COLORS.boardActiveRim}`
        : `0 6px 0 ${SIMON_COLORS.boardShadow}`,
  }

  const hubStyle: CSSProperties = {
    backgroundColor: SIMON_COLORS.hubBg,
    border: `5px solid ${activePadSpec ? activePadSpec.base : boardRimColor}`,
    boxShadow: activePadSpec
      ? `0 0 0 4px ${SIMON_COLORS.boardWell}, inset 0 0 0 4px ${activePadSpec.glow}`
      : `0 0 0 4px ${SIMON_COLORS.boardWell}`,
    color: SIMON_COLORS.inkDeep,
  }

  const progressCurrent =
    phase === 'showing' ? showingStep : phase === 'roundwait' ? round : step

  return (
    <div data-simon-root className="w-full">
      <style>{SIMON_SCOPED_CSS}</style>
      <GameShell
        compactHeader
        readableLabels
        stats={[
          { label: 'Round', value: round, testId: 'round', float: 'above' },
          { label: 'Score', value: score, testId: 'score' },
          { label: 'Best', value: best },
        ]}
        onNewGame={requestNewGame}
        newGameLabel="New Game"
        newGameDisabled={phase === 'idle'}
        newGameVariant="ghost"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        {confirmReset && (
          <div
            role="alert"
            data-testid="simon-reset-confirm"
            className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold"
            style={{
              backgroundColor: SIMON_COLORS.confirmBg,
              borderColor: SIMON_COLORS.boardRim,
              color: SIMON_COLORS.inkDeep,
            }}
          >
            <span>Restart current run?</span>
            <div className="flex items-center gap-2">
              <GameButton
                variant="ghost"
                onClick={() => setConfirmReset(false)}
                className="simon-secondary-btn min-h-11 border-2 px-3 py-1.5"
              >
                Cancel
              </GameButton>
              <GameButton onClick={start} className="min-h-11 px-3 py-1.5">
                Confirm
              </GameButton>
            </div>
          </div>
        )}

        <div className="relative mx-auto w-full overflow-hidden rounded-2xl pb-1.5">
          <div
            className="relative aspect-square w-full rounded-full p-3 sm:p-3.5"
            data-testid="simon-board"
            data-phase={phase}
            data-overlay-open={overlayOpen ? 'true' : undefined}
            aria-label="Color Sequence pads"
            style={boardStyle}
          >
            <div data-simon-grid className="grid h-full w-full grid-cols-2 grid-rows-2 gap-3 sm:gap-3.5">
              {SIMON_PADS.map((p) => {
                const isLit = active === p.id
                const interactive = phase === 'input'
                const isExpectedHint = overOverlay && mistake?.expected === p.id
                const isPressedMistake = overOverlay && mistake?.pressed === p.id
                const litMotion = isLit && !reducedRef.current ? 'simon-pad-lit' : ''
                const padInk = isLit ? p.litInk : p.baseInk
                const padStyle: CSSProperties = {
                  backgroundColor: isLit ? p.lit : p.base,
                  color: padInk,
                  borderColor: isLit
                    ? SIMON_COLORS.boardExpectedRing
                    : isExpectedHint
                      ? SIMON_COLORS.boardExpectedRing
                      : SIMON_COLORS.boardWell,
                  boxShadow: isLit
                    ? `inset 0 0 0 3px ${SIMON_COLORS.boardExpectedRing}, 0 0 18px 2px ${p.glow}`
                    : isExpectedHint
                      ? `inset 0 0 0 3px ${SIMON_COLORS.boardExpectedRing}`
                      : `inset 0 -4px 0 ${SIMON_COLORS.boardWell}`,
                }
                return (
                  <button
                    key={p.label}
                    type="button"
                    data-testid="simon-pad"
                    data-pad={p.label}
                    data-motif={p.motif}
                    data-key-hint={p.keyHint}
                    data-lit={isLit ? 'true' : 'false'}
                    data-expected={isExpectedHint ? 'true' : undefined}
                    aria-label={padAriaLabel(p)}
                    disabled={!interactive}
                    onClick={() => onPadPress(p.id)}
                    style={padStyle}
                    className={`btn-press ${p.cornerClass} ${litMotion} relative h-full w-full origin-center overflow-hidden border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.96] ${
                      interactive ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <span
                      className={`pointer-events-none absolute ${p.contentAlignClass} flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 select-none`}
                    >
                      <PadMotifIcon motif={p.motif} />
                      <span className="flex items-center gap-1 text-xs font-extrabold leading-none tracking-wide">
                        <span aria-hidden="true">{p.shapeSymbol}</span>
                        <span className="hidden rounded border border-current/50 px-1 py-0.5 text-[11px] sm:inline-block">
                          {p.keyHint}
                        </span>
                      </span>
                      {isExpectedHint && (
                        <span className="mt-0.5 rounded border border-current px-1.5 py-0.5 text-[10px] font-black uppercase leading-none">
                          Expected
                        </span>
                      )}
                      {isPressedMistake && !isExpectedHint && (
                        <span className="mt-0.5 rounded border border-current px-1.5 py-0.5 text-[10px] font-black uppercase leading-none">
                          Pressed
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* 완전 불투명 중앙 물리 허브 — 사분원 직각 코너 투과 0% + 실시간 상태/진행도 HUD */}
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div
                data-testid="simon-hub"
                style={hubStyle}
                className="pointer-events-auto flex aspect-square w-[38%] flex-col items-center justify-center gap-1 rounded-full px-2 text-center"
              >
                {phase === 'idle' ? (
                  <>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider leading-none"
                      style={{
                        backgroundColor: hub.badgeBg,
                        color: hub.badgeInk,
                      }}
                    >
                      {hub.badge}
                    </span>
                    <button
                      type="button"
                      data-testid="simon-start"
                      onClick={start}
                      className="btn-press simon-start-btn mt-0.5 inline-flex min-h-11 min-w-[76px] cursor-pointer items-center justify-center rounded-full px-4 text-sm font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2"
                    >
                      Start
                    </button>
                  </>
                ) : (
                  <>
                    <span
                      data-testid="simon-phase-badge"
                      className="rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider leading-none"
                      style={{
                        backgroundColor: hub.badgeBg,
                        color: hub.badgeInk,
                      }}
                    >
                      {hub.badge}
                    </span>
                    <span
                      data-testid="simon-step-readout"
                      className="text-lg font-black tabular-nums leading-tight sm:text-xl"
                      style={{ color: SIMON_COLORS.inkDeep }}
                    >
                      {hub.main}
                    </span>
                    <span
                      className="text-[11px] font-bold leading-none"
                      style={{ color: SIMON_COLORS.inkSoft }}
                    >
                      {hub.sub}
                    </span>
                    {round > 0 && round <= 8 && phase !== 'over' && (
                      <span className="mt-0.5 flex items-center justify-center gap-1" aria-hidden="true">
                        {Array.from({ length: round }, (_, idx) => {
                          const done = idx < progressCurrent
                          return (
                            <span
                              key={idx}
                              data-testid="simon-progress-dot"
                              data-done={done ? 'true' : 'false'}
                              className="h-1.5 w-1.5 rounded-full"
                              style={
                                done
                                  ? { backgroundColor: SIMON_COLORS.progressDotDone }
                                  : {
                                      backgroundColor: 'transparent',
                                      boxShadow: `inset 0 0 0 1.5px ${SIMON_COLORS.progressDotPending}`,
                                    }
                              }
                            />
                          )
                        })}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {overOverlay && resultReady && peekBoard && (
            <div
              ref={reopenRef}
              data-testid="simon-reopen-bar"
              className="mx-auto mt-2.5 flex flex-wrap items-center justify-center gap-2"
            >
              <GameButton
                onClick={showResultAgain}
                data-testid="simon-show-result"
                className="min-h-11 px-4 py-2"
              >
                Show result
              </GameButton>
              <GameButton
                variant="ghost"
                onClick={start}
                className="simon-secondary-btn min-h-11 border-2 px-4 py-2"
              >
                Play again
              </GameButton>
            </div>
          )}

          {/* Keep overlays mounted inside hidden wrapper when peeking so next_show fires once, and keepSeat prevents circular board pill stretch */}
          <div ref={overlaysRef} hidden={peekBoard}>
            <GameOverlay
              show={overOverlay && resultReady && newBest}
              variant="win"
              title={`New best! ${score}`}
              testId="you-win"
              tone="cozy"
              compact
              keepSeat
              quietNext
            >
              <ResultDetails score={score} mistake={mistake} />
              <div className="grid w-full max-w-[17rem] grid-cols-2 gap-2">
                <GameButton onClick={start} className="min-h-11 w-full px-3 py-2">
                  Play again
                </GameButton>
                <GameButton
                  variant="ghost"
                  onClick={viewBoard}
                  data-testid="simon-view-board"
                  className="simon-secondary-btn min-h-11 w-full border-2 px-3 py-2"
                >
                  View board
                </GameButton>
              </div>
            </GameOverlay>

            <GameOverlay
              show={overOverlay && resultReady && !newBest}
              variant="lose"
              title="Game over"
              testId="game-over"
              tone="cozy"
              compact
              keepSeat
              quietNext
            >
              <ResultDetails score={score} mistake={mistake} />
              <div className="grid w-full max-w-[17rem] grid-cols-2 gap-2">
                <GameButton onClick={start} className="min-h-11 w-full px-3 py-2">
                  Try again
                </GameButton>
                <GameButton
                  variant="ghost"
                  onClick={viewBoard}
                  data-testid="simon-view-board"
                  className="simon-secondary-btn min-h-11 w-full border-2 px-3 py-2"
                >
                  View board
                </GameButton>
              </div>
            </GameOverlay>
          </div>
        </div>
      </GameShell>
    </div>
  )
}

function ResultDetails({ score, mistake }: { score: number; mistake: MistakeInfo | null }) {
  const roundLabel = score === 1 ? '1 round cleared' : `${score} rounds cleared`
  const parts = mistake ? mistakeSummaryParts(mistake) : null
  return (
    <div className="flex w-full flex-col items-center gap-1">
      <p className="text-xs font-bold leading-none" style={{ color: SIMON_COLORS.inkSoft }}>
        {roundLabel}
      </p>
      {parts && (
        <p
          data-testid="simon-mistake"
          className="max-w-full rounded-lg border-2 px-2 py-1 text-center text-xs font-bold leading-snug sm:whitespace-nowrap sm:px-2.5"
          style={{
            backgroundColor: SIMON_COLORS.mistakeBg,
            borderColor: SIMON_COLORS.mistakeBorder,
            color: SIMON_COLORS.mistakeInk,
          }}
        >
          <span className="whitespace-nowrap">{parts.step}</span>{' '}
          <span className="whitespace-nowrap">{parts.pressed}</span>{' '}
          <span className="whitespace-nowrap">{parts.expected}</span>
        </p>
      )}
    </div>
  )
}

function PadMotifIcon({ motif }: { motif: PadMotif }) {
  switch (motif) {
    case 'leaf':
      return (
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path
            d="M6 21C6 12 12 6 22 6C22 16 16 22 7 22"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 22L16 12"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      )
    case 'flower':
      return (
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="8" r="3.4" stroke="currentColor" strokeWidth="2.3" />
          <circle cx="20" cy="14" r="3.4" stroke="currentColor" strokeWidth="2.3" />
          <circle cx="14" cy="20" r="3.4" stroke="currentColor" strokeWidth="2.3" />
          <circle cx="8" cy="14" r="3.4" stroke="currentColor" strokeWidth="2.3" />
          <circle cx="14" cy="14" r="2.6" fill="currentColor" />
        </svg>
      )
    case 'sun':
      return (
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="5" stroke="currentColor" strokeWidth="2.5" />
          <path
            d="M14 4V6.8M14 21.2V24M4 14H6.8M21.2 14H24M7 7L9 9M19 19L21 21M21 7L19 9M9 19L7 21"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      )
    case 'drop':
      return (
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path
            d="M14 4.5C14 4.5 21 12.2 21 17C21 20.9 17.9 23.5 14 23.5C10.1 23.5 7 20.9 7 17C7 12.2 14 4.5 14 4.5Z"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M11 17.5C11 19.2 12.3 20.3 14 20.3"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      )
  }
}
