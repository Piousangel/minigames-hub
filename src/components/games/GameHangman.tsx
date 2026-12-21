'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  MAX_MISSES,
  guessLetter,
  isHit,
  maskedLetters,
  newGame,
  type GameState,
} from '@/lib/games/hangman/engine'
import {
  HEAD_RADIUS,
  HEAD_STROKE_LEN,
  HM_COLORS,
  KEYBOARD_ROWS,
  RESULT_BEAT_MS,
  buildHangmanSharePayload,
  figureMood,
  keyAriaLabel,
  nextGoalLine,
  statusHint,
  wordSlotSizing,
  wrongLetters,
  type FigureMood,
  type KeyVisualState,
} from '@/lib/games/hangman/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { DailyShareButton } from '@/components/DailyShareButton'
import { todayUTC } from '@/lib/dailyDate'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

interface Stats {
  wins: number
  streak: number
}

const EMPTY_STATS: Stats = { wins: 0, streak: 0 }

function readStats(key: string): Stats {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return EMPTY_STATS
    const parsed = JSON.parse(raw) as Partial<Stats>
    return {
      wins: Number.isFinite(parsed.wins) ? Number(parsed.wins) : 0,
      streak: Number.isFinite(parsed.streak) ? Number(parsed.streak) : 0,
    }
  } catch {
    return EMPTY_STATS
  }
}

const KEY_DEFAULT_STYLE: CSSProperties = {
  backgroundColor: HM_COLORS.keyDefaultBg,
  borderColor: HM_COLORS.keyDefaultBorder,
  color: HM_COLORS.keyDefaultInk,
  boxShadow: `0 2px 0 ${HM_COLORS.keyDefaultBorder}`,
}

const KEY_HIT_STYLE: CSSProperties = {
  backgroundColor: HM_COLORS.keyHitBg,
  borderColor: HM_COLORS.keyHitBorder,
  color: HM_COLORS.keyHitInk,
  boxShadow: `0 2px 0 ${HM_COLORS.keyHitBorder}`,
}

const KEY_MISS_STYLE: CSSProperties = {
  backgroundColor: HM_COLORS.keyMissBg,
  borderColor: HM_COLORS.keyMissBorder,
  color: HM_COLORS.keyMissInk,
  boxShadow: 'inset 0 2px 3px rgba(58, 36, 16, 0.32)',
}

export function GameHangman({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<GameState | null>(null)
  const [stats, setStats] = useState<Stats>(EMPTY_STATS)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resultReady, setResultReady] = useState(false)
  const [peekBoard, setPeekBoard] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<GameState | null>(null)
  const recordedRef = useRef(false)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const beatTimerRef = useRef<number | null>(null)
  const confirmResetRef = useRef(false)
  const resultReadyRef = useRef(false)
  const peekBoardRef = useRef(false)
  const overlaysRef = useRef<HTMLDivElement | null>(null)
  const reopenRef = useRef<HTMLDivElement | null>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)

  confirmResetRef.current = confirmReset
  resultReadyRef.current = resultReady
  peekBoardRef.current = peekBoard

  const clearBeatTimer = useCallback(() => {
    if (beatTimerRef.current !== null) {
      window.clearTimeout(beatTimerRef.current)
      beatTimerRef.current = null
    }
  }, [])

  /**
   * Replay the shake on the board wrapper only. Re-keying the wrapper used to remount
   * the whole board, replaying every drawn body part and revealed letter on each miss.
   * The class is managed imperatively (React's className never contains it), so a
   * re-render cannot strip it mid-animation.
   */
  const shakeBoard = useCallback(() => {
    const el = boardRef.current
    if (!el) return
    el.classList.remove('anim-shake')
    void el.offsetWidth // force reflow so the CSS animation restarts
    el.classList.add('anim-shake')
  }, [])

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const restart = useCallback(() => {
    clearBeatTimer()
    recordedRef.current = false
    setConfirmReset(false)
    setResultReady(false)
    setPeekBoard(false)
    boardRef.current?.classList.remove('anim-shake')
    commit(newGame(Math.random))
  }, [clearBeatTimer, commit])

  useEffect(() => {
    restart()
    setStats(readStats(storageKey))
  }, [restart, storageKey])

  const recordEnd = useCallback(
    (won: boolean) => {
      if (recordedRef.current) return
      recordedRef.current = true
      // 개인 기록: 완료 판수/승수 + 오답 분포(misses) 누적 → 스탯 패널이 읽는다.
      // (storageKey에는 {wins,streak} JSON이 들어가지만 recordResult는 별도 stats: 키에 쓴다.)
      recordResult(storageKey.replace(/^best:/, ''), { won, bucket: stateRef.current?.misses })
      setStats((prev) => {
        const next: Stats = won
          ? { wins: prev.wins + 1, streak: prev.streak + 1 }
          : { wins: prev.wins, streak: 0 }
        try {
          localStorage.setItem(storageKey, JSON.stringify(next))
        } catch {
          /* storage may be unavailable; keep in-memory stats */
        }
        return next
      })
    },
    [storageKey],
  )

  useEffect(() => () => clearBeatTimer(), [clearBeatTimer])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (s && s.status === 'playing' && s.guessed.length > 0) {
      setConfirmReset((prev) => !prev)
      return
    }
    restart()
  }, [restart])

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

  const scheduleResultOverlay = useCallback(() => {
    clearBeatTimer()
    if (reducedRef.current) {
      setResultReady(true)
      return
    }
    beatTimerRef.current = window.setTimeout(() => {
      beatTimerRef.current = null
      setResultReady(true)
    }, RESULT_BEAT_MS)
  }, [clearBeatTimer, reducedRef])

  const doGuess = useCallback(
    (letter: string) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing') return
      if (s.guessed.includes(letter.toLowerCase())) return

      const next = guessLetter(s, letter)
      if (next === s) return
      if (confirmResetRef.current) setConfirmReset(false)
      commit(next)

      const hit = isHit(s, letter)
      if (next.status === 'won') {
        play('win')
        recordEnd(true)
        scheduleResultOverlay()
      } else if (next.status === 'lost') {
        play('lose')
        recordEnd(false)
        scheduleResultOverlay()
      } else if (hit) {
        play('match')
      } else {
        play('error')
        // Skip the shake entirely when the user prefers reduced motion.
        if (!reducedRef.current) shakeBoard()
      }
    },
    [commit, play, recordEnd, reducedRef, scheduleResultOverlay, shakeBoard],
  )

  // Physical keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      if (isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          e.preventDefault()
          setConfirmReset(false)
        } else if (
          stateRef.current &&
          stateRef.current.status !== 'playing' &&
          resultReadyRef.current &&
          !peekBoardRef.current
        ) {
          e.preventDefault()
          viewBoard()
        }
        return
      }
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault()
        warm()
        doGuess(e.key)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doGuess, viewBoard, warm])

  const headerStats = [
    { label: 'Wins', value: stats.wins, testId: 'hangman-wins', float: 'above' as const },
    { label: 'Streak', value: stats.streak, testId: 'hangman-streak', float: 'above' as const },
  ]

  const loadingHint = statusHint({
    status: 'playing',
    remaining: MAX_MISSES,
    resultReady: false,
    peekBoard: false,
  })

  if (!state) {
    return (
      <div data-hm-root="" data-reduced-motion={reduced ? 'true' : undefined}>
        <style>{HM_SCOPED_CSS}</style>
        <GameShell
          stats={headerStats}
          onNewGame={requestNewGame}
          newGameVariant="ghost"
          newGameDisabled
          compactHeader
          readableLabels
          maxWidthClassName="max-w-100 md:max-w-[480px]"
          muted={muted}
          onToggleMute={toggleMuted}
          hint={<span className="text-xs sm:text-sm">{loadingHint}</span>}
        >
          <div className="-mt-2 -mb-2 sm:-mt-1.5 sm:-mb-1.5">
            <div
              className="mx-auto h-56 w-full rounded-2xl border-2"
              style={{
                backgroundColor: HM_COLORS.boardBg,
                borderColor: HM_COLORS.boardBorder,
              }}
              data-testid="hangman-loading"
            />
          </div>
        </GameShell>
      </div>
    )
  }

  const mask = maskedLetters(state)
  const guessedSet = new Set(state.guessed)
  const gameOver = state.status !== 'playing'
  const remaining = MAX_MISSES - state.misses
  const inProgress = state.status === 'playing' && state.guessed.length > 0
  const danger = state.status === 'playing' && remaining <= 2
  const missed = wrongLetters(state)
  const sizing = wordSlotSizing(state.word.length)
  const mood = figureMood(state.misses, state.status)
  const hintText = statusHint({
    status: state.status,
    remaining,
    resultReady,
    peekBoard,
  })
  const goalCoach = nextGoalLine({
    won: state.status === 'won',
    misses: state.misses,
    streak: stats.streak,
  })

  return (
    <div
      data-hm-root=""
      data-reduced-motion={reduced ? 'true' : undefined}
      onPointerDownCapture={() => warm()}
    >
      <style>{HM_SCOPED_CSS}</style>
      <GameShell
        stats={headerStats}
        onNewGame={requestNewGame}
        newGameVariant="ghost"
        compactHeader
        readableLabels
        maxWidthClassName="max-w-100 md:max-w-[480px]"
        muted={muted}
        onToggleMute={toggleMuted}
        hint={
          <span
            data-testid="hangman-hint"
            className="block text-xs font-medium leading-4 sm:text-sm"
            style={{ color: danger ? HM_COLORS.dangerInk : HM_COLORS.inkSoft }}
          >
            {hintText}
          </span>
        }
      >
        <div className="-mt-2 -mb-2 sm:-mt-1.5 sm:-mb-1.5">
          {confirmReset && inProgress && (
            <div
              role="alert"
              data-testid="hangman-reset-confirm"
              className="mx-auto mb-1.5 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1 text-sm shadow-garden-button"
              style={{
                backgroundColor: HM_COLORS.confirmBg,
                borderColor: HM_COLORS.boardBorder,
                color: HM_COLORS.ink,
              }}
            >
              <span className="font-bold">New word? Streak stays.</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={restart}
                  data-testid="hangman-reset-confirm-yes"
                  className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                  style={{
                    backgroundColor: HM_COLORS.dangerSolidBg,
                    color: HM_COLORS.dangerSolidInk,
                  }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  data-testid="hangman-reset-confirm-cancel"
                  className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                  style={{
                    borderColor: HM_COLORS.boardBorder,
                    color: HM_COLORS.ink,
                    backgroundColor: HM_COLORS.keepBg,
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Garden sketchpad board */}
          <div
            ref={boardRef}
            className="hm-board anim-board-in mx-auto flex w-full flex-col items-center rounded-2xl border-2"
            style={{
              backgroundColor: HM_COLORS.boardBg,
              borderColor: HM_COLORS.boardBorder,
              boxShadow: `0 3px 0 ${HM_COLORS.boardShadow}`,
            }}
            data-testid="hangman-board"
          >
            {/* Top meta bar: Category chip + 6 visual life pips + remaining count */}
            <div className="flex w-full items-center justify-between gap-2">
              <div
                data-testid="hangman-category"
                className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold sm:text-[13px]"
                style={{
                  backgroundColor: HM_COLORS.categoryBg,
                  borderColor: HM_COLORS.categoryBorder,
                  color: HM_COLORS.categoryInk,
                }}
              >
                <span style={{ color: HM_COLORS.inkSoft }}>Clue:</span>
                <span className="font-extrabold">{state.category}</span>
              </div>

              <div
                data-testid="hangman-lives"
                data-danger={danger ? 'true' : undefined}
                aria-label={`${remaining} of ${MAX_MISSES} guesses left`}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-bold sm:text-[13px]"
                style={
                  danger
                    ? {
                        backgroundColor: HM_COLORS.dangerBg,
                        borderColor: HM_COLORS.dangerBorder,
                        color: HM_COLORS.dangerInk,
                      }
                    : {
                        backgroundColor: HM_COLORS.categoryBg,
                        borderColor: HM_COLORS.categoryBorder,
                        color: HM_COLORS.inkDeep,
                      }
                }
              >
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  {Array.from({ length: MAX_MISSES }, (_, i) => {
                    const alive = i < remaining
                    return (
                      <span
                        key={i}
                        data-pip={alive ? 'alive' : 'spent'}
                        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border text-[9px] font-black leading-none"
                        style={
                          alive
                            ? danger
                              ? {
                                  backgroundColor: HM_COLORS.pipWarnBg,
                                  borderColor: HM_COLORS.pipWarnBorder,
                                }
                              : {
                                  backgroundColor: HM_COLORS.pipSafeBg,
                                  borderColor: HM_COLORS.pipSafeBorder,
                                }
                            : {
                                backgroundColor: HM_COLORS.pipLostBg,
                                borderColor: HM_COLORS.pipLostBorder,
                                color: HM_COLORS.pipLostInk,
                              }
                        }
                      >
                        {alive ? '' : '×'}
                      </span>
                    )
                  })}
                </span>
                <span className="tabular-nums whitespace-nowrap">{remaining} left</span>
              </div>
            </div>

            {/* Hand-drawn garden gallows & figure stage */}
            <HangmanFigure misses={state.misses} mood={mood} />

            {/* Dedicated wrong-letters tray (fixed height, zero layout shift) */}
            <div
              data-testid="hangman-misses"
              className="flex min-h-[28px] w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold"
              style={{
                backgroundColor: HM_COLORS.missTrayBg,
                borderColor: HM_COLORS.missTrayBorder,
                color: HM_COLORS.inkSoft,
              }}
            >
              {missed.length === 0 ? (
                <span>No wrong letters yet</span>
              ) : (
                <>
                  <span className="shrink-0 font-bold" style={{ color: HM_COLORS.ink }}>
                    Missed ({missed.length}/{MAX_MISSES}):
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {missed.map((ch) => (
                      <span
                        key={ch}
                        data-testid={`hangman-miss-chip-${ch.toLowerCase()}`}
                        className="relative inline-flex h-[22px] min-w-[24px] items-center justify-center rounded border pl-1 pr-2.5 text-[11px] font-extrabold leading-none"
                        style={{
                          backgroundColor: HM_COLORS.missChipBg,
                          borderColor: HM_COLORS.missChipBorder,
                          color: HM_COLORS.missChipInk,
                          boxShadow: 'inset 0 1px 2px rgba(58, 36, 16, 0.28)',
                        }}
                      >
                        <span>{ch}</span>
                        <span
                          data-miss-cue="miss"
                          className="pointer-events-none absolute right-[2px] top-[2px]"
                          aria-hidden="true"
                        >
                          <KeyCueIcon state="miss" size={7} />
                        </span>
                      </span>
                    ))}
                  </span>
                </>
              )}
            </div>

            {/* Single-row dynamic-width masked word (zero orphan wrap up to 12+ letters) */}
            <div
              className="flex w-full flex-nowrap items-center justify-center"
              style={{ gap: `${sizing.gapPx}px` }}
              aria-label={`Word: ${mask.map((c) => c ?? 'blank').join(', ')}`}
              data-testid="hangman-word"
            >
              {mask.map((ch, i) => {
                const missReveal =
                  gameOver && state.status === 'lost' && !guessedSet.has(state.word[i])
                const revealed = ch !== null
                const slotStyle: CSSProperties = missReveal
                  ? {
                      backgroundColor: HM_COLORS.slotMissBg,
                      borderColor: HM_COLORS.slotMissBorder,
                      color: HM_COLORS.slotMissInk,
                      maxWidth: `${sizing.maxWidthPx}px`,
                    }
                  : revealed
                    ? {
                        backgroundColor: HM_COLORS.slotHitBg,
                        borderColor: HM_COLORS.slotHitBorder,
                        color: HM_COLORS.slotHitInk,
                        maxWidth: `${sizing.maxWidthPx}px`,
                      }
                    : {
                        backgroundColor: HM_COLORS.slotEmptyBg,
                        borderColor: HM_COLORS.slotEmptyBorder,
                        color: HM_COLORS.inkDeep,
                        maxWidth: `${sizing.maxWidthPx}px`,
                      }
                return (
                  <span
                    key={i}
                    data-slot-state={missReveal ? 'miss' : revealed ? 'hit' : 'empty'}
                    className="hm-word-slot flex min-w-0 flex-1 items-center justify-center rounded-t-md border border-b-[3px] font-extrabold leading-none"
                    style={slotStyle}
                  >
                    {ch && (
                      <span
                        key={ch}
                        className={`${sizing.textClass} font-extrabold ${
                          !missReveal ? 'hm-slot-reveal' : 'underline decoration-dotted underline-offset-2'
                        }`}
                      >
                        {ch}
                      </span>
                    )}
                  </span>
                )
              })}
            </div>
          </div>

          {gameOver && resultReady && peekBoard && (
            <div
              ref={reopenRef}
              data-testid="hangman-reopen-bar"
              className="mx-auto mt-1.5 flex flex-wrap items-center justify-center gap-2"
            >
              <GameButton
                onClick={showResultAgain}
                data-testid="hangman-show-result"
                className="min-h-11 px-4 py-2"
              >
                Show result
              </GameButton>
              <GameButton
                variant="ghost"
                onClick={restart}
                className="hm-secondary-btn min-h-11 border-2 px-4 py-2"
              >
                Play again
              </GameButton>
            </div>
          )}

          {/* Symmetric 4-row A–Z letter bank (7-7-7-5, every key >=44px tall, dual color+shape cues) */}
          <div
            className="hm-keyboard mx-auto flex w-full flex-col"
            data-testid="hangman-keyboard"
            onMouseDown={(e) => {
              if (e.button === 0) e.preventDefault()
            }}
            onClick={(e) => {
              if (e.detail > 0 && e.target instanceof Element) {
                e.target.closest('button')?.blur()
              }
            }}
          >
            {KEYBOARD_ROWS.map((row, rowIdx) => (
              <div
                key={row}
                data-testid={`hangman-key-row-${rowIdx}`}
                className="hm-key-row flex justify-center"
              >
                {row.split('').map((letter) => {
                  const used = guessedSet.has(letter)
                  const hit = used && state.word.includes(letter)
                  const keyState: KeyVisualState = !used ? 'unused' : hit ? 'hit' : 'miss'
                  const keyStyle =
                    keyState === 'hit'
                      ? KEY_HIT_STYLE
                      : keyState === 'miss'
                        ? KEY_MISS_STYLE
                        : KEY_DEFAULT_STYLE
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={used || gameOver}
                      onClick={() => doGuess(letter)}
                      data-testid={`hangman-key-${letter}`}
                      data-state={keyState}
                      aria-label={keyAriaLabel(letter, keyState)}
                      style={keyStyle}
                      className={`btn-press hm-key relative flex h-11 items-center justify-center rounded-lg border-2 text-sm font-extrabold uppercase leading-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text disabled:cursor-default ${
                        keyState === 'miss' ? 'translate-y-[1px]' : ''
                      }`}
                    >
                      <span>{letter}</span>
                      {keyState !== 'unused' && (
                        <span
                          data-key-cue={keyState}
                          className="pointer-events-none absolute right-[3px] top-[3px]"
                          aria-hidden="true"
                        >
                          <KeyCueIcon state={keyState} />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Keep overlays mounted inside hidden wrapper when peeking so next_show fires once */}
        <div ref={overlaysRef} hidden={peekBoard}>
          <GameOverlay
            show={state.status === 'won' && resultReady}
            variant="win"
            title="You solved it!"
            testId="hangman-win"
            tone="cozy"
            compact
            quietNext
          >
            <ResultBody
              won
              word={state.word}
              category={state.category}
              misses={state.misses}
              remaining={remaining}
              wins={stats.wins}
              streak={stats.streak}
              goalCoach={goalCoach}
            />
            <div
              data-testid="hangman-result-actions"
              className="grid w-full max-w-[18.5rem] grid-cols-2 gap-2"
            >
              <GameButton
                onClick={restart}
                data-testid="hangman-play-again"
                className="hm-cta-win col-span-2 min-h-11 w-full border-2 px-4 py-2 font-extrabold"
                style={{
                  backgroundColor: HM_COLORS.winBadgeBg,
                  borderColor: HM_COLORS.winBadgeBorder,
                  color: HM_COLORS.winBadgeInk,
                  boxShadow: `0 2px 0 ${HM_COLORS.winBadgeBorder}`,
                }}
              >
                Play again
              </GameButton>
              <DailyShareButton
                className="hm-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
                payload={() =>
                  buildHangmanSharePayload({
                    won: true,
                    misses: state.misses,
                    category: state.category,
                    wordLength: state.word.length,
                    streak: stats.streak,
                    dateISO: todayUTC(),
                    url: `${window.location.origin}/hangman`,
                  })
                }
              />
              <GameButton
                variant="ghost"
                onClick={viewBoard}
                data-testid="hangman-view-board"
                className="hm-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
              >
                View board
              </GameButton>
            </div>
          </GameOverlay>

          <GameOverlay
            show={state.status === 'lost' && resultReady}
            variant="lose"
            title="Out of guesses"
            testId="hangman-lose"
            tone="cozy"
            compact
            quietNext
          >
            <ResultBody
              won={false}
              word={state.word}
              category={state.category}
              misses={state.misses}
              remaining={remaining}
              wins={stats.wins}
              streak={stats.streak}
              goalCoach={goalCoach}
            />
            <div
              data-testid="hangman-result-actions"
              className="grid w-full max-w-[18.5rem] grid-cols-2 gap-2"
            >
              <GameButton
                onClick={restart}
                data-testid="hangman-play-again"
                className="hm-cta-lose col-span-2 min-h-11 w-full border-2 px-4 py-2 font-extrabold"
                style={{
                  backgroundColor: HM_COLORS.loseBadgeBg,
                  borderColor: HM_COLORS.loseBadgeBorder,
                  color: HM_COLORS.loseBadgeInk,
                  boxShadow: `0 2px 0 ${HM_COLORS.loseBadgeBorder}`,
                }}
              >
                Try again
              </GameButton>
              <DailyShareButton
                className="hm-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
                payload={() =>
                  buildHangmanSharePayload({
                    won: false,
                    misses: state.misses,
                    category: state.category,
                    wordLength: state.word.length,
                    streak: stats.streak,
                    dateISO: todayUTC(),
                    url: `${window.location.origin}/hangman`,
                  })
                }
              />
              <GameButton
                variant="ghost"
                onClick={viewBoard}
                data-testid="hangman-view-board"
                className="hm-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
              >
                View board
              </GameButton>
            </div>
          </GameOverlay>
        </div>
      </GameShell>
    </div>
  )
}

const HM_SCOPED_CSS = `
  [data-hm-root] {
    --hm-key-gap: 5px;
  }
  [data-hm-root] [data-testid="game-shell-header"] > div:first-child > div,
  [data-hm-root] [data-testid="game-shell-header"] button {
    border-color: ${HM_COLORS.keyDefaultBorder};
    background-color: ${HM_COLORS.keyDefaultBg};
  }
  [data-hm-root] [data-testid="overlay-goal-hint"] {
    color: ${HM_COLORS.overlayGoalInk};
  }
  [data-hm-root] .hm-secondary-btn {
    border-color: ${HM_COLORS.boardBorder};
    background-color: ${HM_COLORS.keepBg};
    color: ${HM_COLORS.ink};
  }
  [data-hm-root] [data-testid="hangman-win"] [data-overlay-panel] {
    border-color: ${HM_COLORS.winSurfaceBorder} !important;
    box-shadow: 0 5px 0 ${HM_COLORS.winBadgeBorder}, inset 0 0 0 3px ${HM_COLORS.winSurfaceBg} !important;
  }
  [data-hm-root] [data-testid="hangman-win"] [data-overlay-panel] > p:first-child {
    color: ${HM_COLORS.winTitleInk};
  }
  [data-hm-root] [data-testid="hangman-lose"] [data-overlay-panel] {
    border-color: ${HM_COLORS.loseSurfaceBorder} !important;
    box-shadow: 0 5px 0 ${HM_COLORS.loseBadgeBorder}, inset 0 0 0 3px ${HM_COLORS.loseSurfaceBg} !important;
  }
  [data-hm-root] [data-testid="hangman-lose"] [data-overlay-panel] > p:first-child {
    color: ${HM_COLORS.loseTitleInk};
  }
  .hm-board {
    padding: 10px 12px;
    gap: 8px;
  }
  .hm-scene {
    height: 146px;
  }
  .hm-word-slot {
    height: 44px;
  }
  .hm-keyboard {
    margin-top: 8px;
    gap: var(--hm-key-gap);
  }
  .hm-key-row {
    gap: var(--hm-key-gap);
  }
  .hm-key {
    width: calc((100% - 6 * var(--hm-key-gap)) / 7);
  }
  @media (max-height: 860px), (max-width: 420px) {
    [data-hm-root] {
      --hm-key-gap: 4px;
    }
    .hm-board {
      padding: 8px 10px;
      gap: 7px;
    }
    .hm-scene {
      height: 120px;
    }
    .hm-word-slot {
      height: 40px;
    }
  }
  @media (max-height: 780px), (max-width: 375px) {
    [data-hm-root] {
      --hm-key-gap: 4px;
    }
    .hm-board {
      padding: 6px 8px;
      gap: 5px;
    }
    .hm-scene {
      height: 92px;
    }
    .hm-word-slot {
      height: 36px;
    }
    .hm-keyboard {
      margin-top: 6px;
    }
  }
  @keyframes hm-draw {
    from { stroke-dashoffset: var(--len, 120); opacity: 0.2; }
    to { stroke-dashoffset: 0; opacity: 1; }
  }
  @keyframes hm-drop {
    0% { transform: translateY(-8px) scale(0.7); opacity: 0; }
    60% { transform: translateY(2px) scale(1.06); opacity: 1; }
    100% { transform: translateY(0) scale(1); opacity: 1; }
  }
  .hm-part {
    stroke-dashoffset: 0;
    animation: hm-draw 380ms ease both;
  }
  .hm-slot-reveal {
    animation: hm-drop 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  @media (prefers-reduced-motion: reduce) {
    .hm-part {
      animation: none;
      stroke-dashoffset: 0;
      opacity: 1;
    }
    .hm-slot-reveal {
      animation: none;
    }
  }
  [data-hm-root][data-reduced-motion="true"] .hm-part {
    animation: none;
    stroke-dashoffset: 0;
    opacity: 1;
  }
  [data-hm-root][data-reduced-motion="true"] .hm-slot-reveal {
    animation: none;
  }
`

function KeyCueIcon({ state, size = 9 }: { state: 'hit' | 'miss'; size?: number }) {
  if (state === 'hit') {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path
          d="M2.2 6.4L4.8 9L9.8 3.2"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function ResultBody({
  won,
  word,
  category,
  misses,
  remaining,
  wins,
  streak,
  goalCoach,
}: {
  won: boolean
  word: string
  category: string
  misses: number
  remaining: number
  wins: number
  streak: number
  goalCoach: string
}) {
  const badgeBg = won ? HM_COLORS.winBadgeBg : HM_COLORS.loseBadgeBg
  const badgeBorder = won ? HM_COLORS.winBadgeBorder : HM_COLORS.loseBadgeBorder
  const badgeInk = won ? HM_COLORS.winBadgeInk : HM_COLORS.loseBadgeInk
  const surfaceBg = won ? HM_COLORS.winSurfaceBg : HM_COLORS.loseSurfaceBg
  const surfaceBorder = won ? HM_COLORS.winSurfaceBorder : HM_COLORS.loseSurfaceBorder
  const surfaceInk = won ? HM_COLORS.winSurfaceInk : HM_COLORS.loseSurfaceInk

  return (
    <div className="flex flex-col items-center gap-1.5">
      {/* Emotional outcome pill: Forest green (win) vs Warm terracotta (loss) */}
      <span
        data-testid="hangman-outcome-badge"
        data-outcome={won ? 'win' : 'lose'}
        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider"
        style={{
          backgroundColor: badgeBg,
          borderColor: badgeBorder,
          color: badgeInk,
        }}
      >
        <KeyCueIcon state={won ? 'hit' : 'miss'} size={10} />
        <span>{won ? (misses === 0 ? 'Flawless win' : 'Victory') : 'Round lost'}</span>
      </span>

      <div className="flex flex-wrap items-center justify-center gap-1.5 text-sm font-semibold">
        <span
          className="rounded-md border px-2 py-0.5 text-xs font-bold"
          style={{
            backgroundColor: HM_COLORS.categoryBg,
            borderColor: HM_COLORS.categoryBorder,
            color: HM_COLORS.ink,
          }}
        >
          {category}
        </span>
        <span
          data-testid="hangman-answer-chip"
          className="rounded-md border-2 px-2.5 py-0.5 text-base font-extrabold uppercase tracking-wider"
          style={{
            backgroundColor: surfaceBg,
            borderColor: surfaceBorder,
            color: surfaceInk,
          }}
        >
          {word.toUpperCase()}
        </span>
      </div>

      {/* Mini 6-pip life & miss summary */}
      <div
        data-testid="hangman-result-summary"
        className="flex items-center gap-2 rounded-xl border px-2.5 py-1 text-xs font-bold"
        style={{
          backgroundColor: surfaceBg,
          borderColor: surfaceBorder,
          color: surfaceInk,
        }}
      >
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: MAX_MISSES }, (_, i) => {
            const alive = i < remaining
            return (
              <span
                key={i}
                className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border text-[9px] font-black leading-none"
                style={
                  alive
                    ? {
                        backgroundColor: HM_COLORS.pipSafeBg,
                        borderColor: HM_COLORS.pipSafeBorder,
                      }
                    : {
                        backgroundColor: HM_COLORS.pipLostBg,
                        borderColor: HM_COLORS.pipLostBorder,
                        color: HM_COLORS.pipLostInk,
                      }
                }
              >
                {alive ? '' : '×'}
              </span>
            )
          })}
        </span>
        <span>
          {won && misses === 0
            ? 'Perfect · 0/6 misses'
            : `${misses}/${MAX_MISSES} ${misses === 1 ? 'miss' : 'misses'} · ${remaining} left`}
        </span>
      </div>

      {/* Updated Wins & Streak summary */}
      <div
        data-testid="hangman-result-stats"
        className="flex items-center justify-center gap-2 text-xs font-bold"
      >
        <span
          data-testid="hangman-result-wins"
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 tabular-nums"
          style={{
            backgroundColor: surfaceBg,
            borderColor: surfaceBorder,
            color: surfaceInk,
          }}
        >
          <span>Wins</span>
          <span className="font-extrabold">{wins}</span>
        </span>
        <span
          data-testid="hangman-result-streak"
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 tabular-nums"
          style={{
            backgroundColor: surfaceBg,
            borderColor: surfaceBorder,
            color: surfaceInk,
          }}
        >
          <span>Streak</span>
          <span className="font-extrabold">{streak}</span>
        </span>
      </div>

      <p
        data-testid="hangman-next-goal"
        className="max-w-[18rem] text-[13px] font-semibold leading-snug"
        style={{ color: HM_COLORS.inkSoft }}
      >
        {goalCoach}
      </p>
    </div>
  )
}

/**
 * Hand-drawn garden wooden gallows + figure, drawn part-by-part as misses accumulate.
 * Head circumference (2π × 18 ≈ 113.10px) is matched by HEAD_STROKE_LEN (120) so the
 * head always renders as a complete closed circle. `strokeDashoffset` is NEVER set
 * inline so `prefers-reduced-motion: reduce` keeps every drawn part 100% visible.
 */
function HangmanFigure({ misses, mood }: { misses: number; mood: FigureMood }) {
  const parts: { show: number; el: React.ReactNode; len: number }[] = [
    {
      show: 1,
      len: HEAD_STROKE_LEN,
      el: <circle cx="168" cy="54" r={HEAD_RADIUS} fill="none" />,
    },
    {
      show: 2,
      len: 48,
      el: <line x1="168" y1="72" x2="168" y2="112" />,
    },
    {
      show: 3,
      len: 36,
      el: <line x1="168" y1="82" x2="144" y2="100" />,
    },
    {
      show: 4,
      len: 36,
      el: <line x1="168" y1="82" x2="192" y2="100" />,
    },
    {
      show: 5,
      len: 40,
      el: <line x1="168" y1="112" x2="148" y2="138" />,
    },
    {
      show: 6,
      len: 40,
      el: <line x1="168" y1="112" x2="188" y2="138" />,
    },
  ]

  const figureStroke =
    mood === 'won'
      ? HM_COLORS.figureWin
      : mood === 'danger' || mood === 'lost'
        ? HM_COLORS.figureDanger
        : HM_COLORS.figureNormal

  return (
    <div
      className="hm-scene flex w-full items-center justify-center overflow-hidden rounded-xl border-2"
      style={{
        backgroundColor: HM_COLORS.sceneSky,
        borderColor: HM_COLORS.sceneBorder,
      }}
    >
      <svg
        viewBox="0 0 280 160"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-auto max-w-full overflow-visible"
        role="img"
        aria-label={`Hangman figure: ${misses} of ${MAX_MISSES} wrong guesses`}
        data-testid="hangman-figure"
        data-mood={mood}
      >
        {/* Edge-to-edge warm garden parchment sky & rolling meadow hill (overflow-visible fills wide frames seamlessly) */}
        <rect x="-140" y="0" width="560" height="160" fill={HM_COLORS.sceneSky} />
        <path
          d="M-140 142 Q-40 132 45 140 T190 139 T330 141 L420 138 L420 164 L-140 164 Z"
          fill={HM_COLORS.sceneHill}
        />

        {/* Small garden grass tufts & climbing sprout on wooden post */}
        <g stroke={HM_COLORS.sceneLeaf} strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d="M-12 145 Q-14 138 -18 135 M-12 145 Q-8 139 -5 136" />
          <path d="M26 146 Q24 138 20 135 M26 146 Q30 139 33 136" />
          <path d="M238 145 Q236 138 232 135 M238 145 Q242 138 245 136" />
          <path d="M286 144 Q284 137 280 134 M286 144 Q290 138 293 135" />
          <path d="M76 112 Q64 106 60 98" />
          <path d="M76 92 Q88 86 92 78" />
        </g>
        <ellipse
          cx="58"
          cy="97"
          rx="5"
          ry="3"
          transform="rotate(-24 58 97)"
          fill={HM_COLORS.sceneLeaf}
        />
        <ellipse
          cx="94"
          cy="77"
          rx="5"
          ry="3"
          transform="rotate(24 94 77)"
          fill={HM_COLORS.sceneLeaf}
        />

        {/* Hand-drawn wooden gallows frame */}
        <g stroke={HM_COLORS.gallowsWood} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1="34" y1="146" x2="122" y2="146" strokeWidth="6" />
          <line x1="76" y1="146" x2="76" y2="18" strokeWidth="6" />
          <line x1="70" y1="18" x2="174" y2="18" strokeWidth="6" />
          <line x1="76" y1="42" x2="100" y2="18" strokeWidth="4.5" />
          {/* Rope — loosened / lifted slightly on victory */}
          <line
            x1="168"
            y1="18"
            x2="168"
            y2={mood === 'won' ? '30' : '36'}
            stroke={HM_COLORS.gallowsRope}
            strokeWidth="3.5"
            strokeDasharray={mood === 'won' ? '3 3' : undefined}
          />
        </g>

        {/* Body parts — complete closed head circle (len 120 >= 113.1), CSS-only dashoffset */}
        <g stroke={figureStroke} strokeWidth="4.5" strokeLinecap="round" fill="none">
          {parts.map((p) =>
            misses >= p.show ? (
              <g
                key={p.show}
                className="hm-part"
                style={
                  {
                    strokeDasharray: p.len,
                    ['--len' as string]: p.len,
                  } as CSSProperties
                }
              >
                {p.el}
              </g>
            ) : null,
          )}
        </g>

        {/* Stage-by-stage facial expressions & victory liberation storytelling */}
        <g data-testid="hangman-face" stroke={figureStroke} strokeLinecap="round" fill="none">
          {misses >= 1 && mood === 'calm' && (
            <>
              <circle cx="162" cy="51" r="1.8" fill={figureStroke} stroke="none" />
              <circle cx="174" cy="51" r="1.8" fill={figureStroke} stroke="none" />
              <line x1="164" y1="60" x2="172" y2="60" strokeWidth="2.2" />
            </>
          )}
          {misses >= 1 && mood === 'worried' && (
            <>
              <path d="M159 47 L164 49 M177 47 L172 49" strokeWidth="1.8" />
              <circle cx="162" cy="52" r="1.8" fill={figureStroke} stroke="none" />
              <circle cx="174" cy="52" r="1.8" fill={figureStroke} stroke="none" />
              <path d="M163 62 Q168 58 173 62" strokeWidth="2.2" />
              <path d="M189 45 Q192 49 189 52 Q186 49 189 45 Z" fill={HM_COLORS.gallowsRope} stroke="none" />
            </>
          )}
          {misses >= 1 && mood === 'danger' && (
            <>
              <circle cx="162" cy="51" r="2.4" strokeWidth="1.8" />
              <circle cx="174" cy="51" r="2.4" strokeWidth="1.8" />
              <path d="M162 62 Q165 59 168 62 T174 62" strokeWidth="2.2" />
              <path d="M191 44 Q194 49 191 52 Q188 49 191 44 Z" fill={figureStroke} stroke="none" />
              <circle
                cx="168"
                cy="54"
                r="24"
                stroke={HM_COLORS.figureDanger}
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            </>
          )}
          {misses >= 1 && mood === 'lost' && (
            <>
              <path d="M160 49 L164 53 M164 49 L160 53" strokeWidth="2" />
              <path d="M172 49 L176 53 M176 49 L172 53" strokeWidth="2" />
              <path d="M162 63 Q168 58 174 63" strokeWidth="2.2" />
            </>
          )}
          {mood === 'won' && misses >= 1 && (
            <>
              <path d="M159 52 Q162 48 165 52" strokeWidth="2.2" />
              <path d="M171 52 Q174 48 177 52" strokeWidth="2.2" />
              <path d="M162 59 Q168 65 174 59" strokeWidth="2.4" />
              {/* Golden liberation sparkles */}
              <g stroke={HM_COLORS.sparkleGold} strokeWidth="2">
                <path d="M138 42 L138 50 M134 46 L142 46" />
                <path d="M198 40 L198 48 M194 44 L202 44" />
                <path d="M168 24 L168 30 M165 27 L171 27" />
              </g>
            </>
          )}
          {mood === 'won' && misses === 0 && (
            /* Flawless 0-miss garden blossom celebration under the empty frame */
            <g>
              <line x1="168" y1="142" x2="168" y2="96" stroke={HM_COLORS.figureWin} strokeWidth="3.5" />
              <ellipse cx="158" cy="118" rx="8" ry="4" transform="rotate(-25 158 118)" fill={HM_COLORS.sceneLeaf} stroke="none" />
              <ellipse cx="178" cy="114" rx="8" ry="4" transform="rotate(25 178 114)" fill={HM_COLORS.sceneLeaf} stroke="none" />
              <circle cx="168" cy="84" r="10" fill={HM_COLORS.sparkleGold} stroke={HM_COLORS.gallowsWood} strokeWidth="2" />
              <circle cx="168" cy="84" r="4" fill={HM_COLORS.sceneBg} stroke="none" />
            </g>
          )}
        </g>
      </svg>
    </div>
  )
}
