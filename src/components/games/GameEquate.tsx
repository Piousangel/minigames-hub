'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  COLS,
  MAX_GUESSES,
  SYMBOLS,
  dailySeed,
  guessesUsed,
  isValidEquation,
  keyStates as keyStatesOf,
  mulberry32,
  newGame,
  restoreGame,
  score as scoreOf,
  scoreRow,
  submitGuess,
  type GameState,
  type TileState,
} from '@/lib/games/equate/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { currentStreak, isBeforeUTC, loadStreak, recordDailyStreak, saveStreak } from '@/lib/dailyStreak'
import { recordResult } from '@/lib/gameStats'
import { DailyShareButton } from '@/components/DailyShareButton'
import { todayUTC } from '@/lib/dailyDate'
import { type Grade } from '@/lib/dailyShare'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

type Mode = 'daily' | 'practice'

// Reveal timing (skipped entirely under prefers-reduced-motion).
const FLIP_MS = 300
const STAGGER_MS = 180

// Tile fill by feedback — neon tokens over the dark board.
const TILE_STATE: Record<TileState, string> = {
  green: 'border-transparent bg-neon-green text-stone-900',
  purple: 'border-transparent bg-neon-purple text-white',
  grey: 'border-transparent bg-white/12 text-fg-muted',
}

// On-screen keypad tint by best-known state per symbol.
const KEY_STATE: Record<TileState, string> = {
  green: 'bg-neon-green text-stone-900',
  purple: 'bg-neon-purple text-white',
  grey: 'bg-white/8 text-fg-muted',
}

const EMOJI: Record<TileState, string> = { green: '🟩', purple: '🟪', grey: '⬛' }

// Keypad layout: digits over operators; Enter/Backspace flank the operator row.
// Digits split 5 + 5: ten 44px keys in one row need 476px and overflowed a 390px phone.
const DIGIT_ROWS = ['12345'.split(''), '67890'.split('')] as const
const OP_ROW = '+-*/='.split('')

/**
 * UTC date of the last daily board that reached an end (won OR lost) — same key shape as
 * bearing:daily-done (카드 751). Only the first finish of a daily board counts toward best
 * (the weekly leaderboard score), streak and stats: a loss reveals the answer, so a Replay
 * Daily on the same board (or a replay after a win) is practice, not a record.
 */
const DAILY_DONE_KEY = 'equate:daily-done'

/**
 * The stored date, or null when it is absent, not a real 'YYYY-MM-DD', or later than today.
 * A date written while the clock ran ahead (then fixed) must not freeze every later daily —
 * the same rule as mergeDailyRecord/recordDailyStreak in dailyStreak.ts.
 */
function loadDailyDone(today: string): string | null {
  try {
    const v = localStorage.getItem(DAILY_DONE_KEY)
    if (v === null || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) return null
    return isBeforeUTC(today, v) ? null : v
  } catch {
    return null
  }
}

/**
 * Has the daily board dealt on `boardDate` already been finished? Saves from before
 * DAILY_DONE_KEY existed only know about a win through the streak's lastDate, so fall
 * back to that while the key is absent. The replay path then writes the key, so the
 * fallback is used at most once per device and the key decides from then on (a streak
 * synced from another device can't keep blocking this one).
 */
function isDailyDone(boardDate: string, streakKey: string, today: string): boolean {
  const done = loadDailyDone(today)
  if (done !== null) return done >= boardDate
  return loadStreak(streakKey)?.lastDate === boardDate
}

function saveDailyDone(date: string): void {
  try {
    localStorage.setItem(DAILY_DONE_KEY, date)
  } catch {
    // ignore storage failures
  }
}

/**
 * Today's first daily attempt, persisted so a reload, Replay Daily or a Practice round-trip
 * resumes it instead of dealing the same board empty (카드 755) — same shape as Word Guess's
 * DailyRecord (best:word-guess:daily). Without it, narrowing the answer down with wrong rows
 * and then taking a blank board let the first row score 1500 as the day's first finish.
 * `recorded` marks that the finish was counted (persistOutcome): a daily that ended mid-reveal
 * (reload before the flip ends) is counted on the next restore instead of being lost or counted
 * twice. Device-only like DAILY_DONE_KEY (mergeRules NOT_SYNCED_KEYS) — named outside the `<slug>:daily`
 * sync pattern on purpose, so it can never be uploaded.
 */
const DAILY_KEY = 'equate:daily-progress'

interface DailyRecord {
  date: string
  answer: string
  guesses: string[]
  recorded: boolean
}

function rawDaily(): string | null {
  try {
    return localStorage.getItem(DAILY_KEY)
  } catch {
    return null
  }
}

/** A saved attempt of any day, or null when absent or unreadable. */
function parseDaily(raw: string | null): DailyRecord | null {
  try {
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<DailyRecord>
    if (typeof p.date !== 'string' || typeof p.answer !== 'string' || !Array.isArray(p.guesses)) return null
    return { date: p.date, answer: p.answer, guesses: p.guesses as string[], recorded: p.recorded === true }
  } catch {
    return null
  }
}

/** The saved attempt for this exact board, or null when absent, unreadable, or for another day/board. */
function readDaily(date: string, answer: string): DailyRecord | null {
  const rec = parseDaily(rawDaily())
  return rec && rec.date === date && rec.answer === answer ? rec : null
}

/** Saves the attempt; returns the stored string, or null when storage refused it. */
function writeDaily(rec: DailyRecord): string | null {
  const value = JSON.stringify(rec)
  try {
    localStorage.setItem(DAILY_KEY, value)
    return value
  } catch {
    return null /* storage may be unavailable — the daily simply won't resume */
  }
}

/**
 * 카드 755 리뷰 B: tabs on one device share the saved attempt. Did another tab move the daily on — the same
 * board with other rows (more guesses, or finished), or a later day up to today? Then this tab's board is stale.
 * An older day's, unreplayable or garbled value is not another tab's live board and may be overwritten.
 */
function movedOnElsewhere(raw: string | null, board: GameState, boardDate: string, today: string): boolean {
  const saved = parseDaily(raw)
  if (!saved) return false
  if (saved.date === boardDate && saved.answer === board.answer) {
    const theirs = restoreGame({ answer: board.answer, guesses: [], status: 'playing' }, saved.guesses)
    return theirs !== null && (theirs.guesses.length !== board.guesses.length || theirs.guesses.some((x, i) => x !== board.guesses[i]))
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(saved.date) && saved.date > boardDate && saved.date <= today
}

function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

/** Grade from guesses used (fewer is better); a loss is D. */
function gradeFor(state: GameState): Grade {
  if (state.status !== 'won') return 'D'
  // 1→S, 2→S, 3→A, 4→B, 5→C, 6→D
  const used = guessesUsed(state)
  return (['S', 'S', 'A', 'B', 'C', 'D'] as const)[Math.min(used - 1, 5)]
}

/** Spoiler-free color grid, one row per guess. */
function emojiGrid(state: GameState): string {
  return state.guesses.map((g) => scoreRow(g, state.answer).map((t) => EMOJI[t]).join('')).join('\n')
}

export function GameEquate({ storageKey }: { storageKey: string }) {
  // SSR safety: build the board on the client only (never Date/random in render).
  const [state, setState] = useState<GameState | null>(null)
  const [mode, setMode] = useState<Mode>('daily')
  const [guess, setGuess] = useState('')
  const [best, setBest] = useState(0)
  const [streak, setStreak] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const [errorMsg, setErrorMsg] = useState('')
  const [revealRow, setRevealRow] = useState(-1)
  const [revealing, setRevealing] = useState(false)
  // Daily board already finished once (카드 751) — this run is practice and won't count.
  const [dailyReplay, setDailyReplay] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const stateRef = useRef<GameState | null>(null)
  const guessRef = useRef('')
  const modeRef = useRef<Mode>('daily')
  const boardDateRef = useRef('') // UTC date the current daily board was dealt for
  const revealingRef = useRef(false)
  const prevOverRef = useRef(false)
  const timers = useRef<number[]>([])
  // 카드 755: records a board that ended on the row still being revealed. Run (silently) if the board
  // is replaced mid-reveal, so leaving via Practice / Replay Daily can't skip the finish (Word Guess).
  const pendingFinishRef = useRef<(() => void) | null>(null)
  // Mirrors dailyReplay for handleSubmit: a replay of a finished daily doesn't touch the saved first attempt.
  const dailyReplayRef = useRef(false)
  // The saved-attempt value this tab last read or wrote — a different value at submit means another tab wrote it.
  const seenDailyRef = useRef<string | null>(null)

  const bestKey = storageKey
  const streakKey = `${storageKey}:streak`

  const commitState = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])
  const commitGuess = useCallback((g: string) => {
    guessRef.current = g
    setGuess(g)
  }, [])

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }, [])

  const markReplay = useCallback((v: boolean) => {
    dailyReplayRef.current = v
    setDailyReplay(v)
  }, [])

  // 카드 755: startBoard가 이어 받은 판의 끝냄을 기록하므로 startBoard보다 먼저 둔다(본문은 그대로).
  const persistOutcome = useCallback(
    (next: GameState) => {
      const today = todayUTC()
      if (modeRef.current === 'daily') {
        const boardDate = boardDateRef.current
        if (isDailyDone(boardDate, streakKey, today)) {
          // 카드 751: this daily board was already finished (a loss reveals the answer) — no best
          // (so nothing new to submit to the weekly board), no streak, no Win% entry.
          if (loadDailyDone(today) === null) saveDailyDone(boardDate) // decided by the fallback → the key takes over
          markReplay(true)
          return
        }
        saveDailyDone(boardDate)
      }
      const s = scoreOf(next)
      const storedBest = Number(localStorage.getItem(bestKey))
      const prevBest = Number.isFinite(storedBest) && storedBest > 0 ? Math.floor(storedBest) : 0
      if (s > prevBest) {
        try {
          localStorage.setItem(bestKey, String(s)) // PLAIN NUMBER — leaderboard reads Number()
        } catch {
          /* storage unavailable */
        }
        setBest(s)
      }
      // Day-streak only on a daily WIN, counted for the board's date (카드 751 — shared recordDailyStreak,
      // as in Beatline·Snake·Unblock): a board opened before UTC midnight and won after it counts for its own day.
      if (next.status === 'won' && modeRef.current === 'daily') {
        const prevStreak = loadStreak(streakKey)
        const bumped = recordDailyStreak(prevStreak, boardDateRef.current, today)
        if (bumped && bumped !== prevStreak) saveStreak(streakKey, bumped)
        setStreak(bumped && bumped !== prevStreak ? bumped.streak : currentStreak(prevStreak, today))
      }
      recordResult(bestKey.replace(/^best:/, ''), {
        won: next.status === 'won',
        bucket: next.status === 'won' ? guessesUsed(next) : 'X',
      })
    },
    [bestKey, markReplay, streakKey],
  )

  const startBoard = useCallback(
    (nextMode: Mode) => {
      const pending = pendingFinishRef.current
      pendingFinishRef.current = null
      clearTimers()
      pending?.() // 카드 755: a finish still revealing is recorded on the board it belongs to (before modeRef changes)
      modeRef.current = nextMode
      prevOverRef.current = false
      revealingRef.current = false
      setRevealing(false)
      setRevealRow(-1)
      setShakeKey(0)
      setErrorMsg('')
      commitGuess('')
      const seed = nextMode === 'daily' ? dailySeed(todayUTC()) : freshSeed()
      const fresh = newGame(mulberry32(seed))
      // 카드 751: 이 Daily 판의 날짜. 위 시드 줄(판 생성)은 그대로 두고 같은 todayUTC()를 한 번 더 읽는다.
      const today = todayUTC()
      if (nextMode === 'daily') boardDateRef.current = today
      const done = nextMode === 'daily' && isDailyDone(today, streakKey, today)
      // 카드 755: today's unfinished first attempt resumes (Replay Daily, reload, mode switch) — one attempt
      // per day like Word Guess. A daily already finished stays a fresh practice replay (카드 751).
      const rec = nextMode === 'daily' && !done ? readDaily(today, fresh.answer) : null
      const restored = rec ? restoreGame(fresh, rec.guesses) : null
      commitState(restored ?? fresh)
      markReplay(done)
      if (rec && restored && restored.status !== 'playing' && !rec.recorded) {
        // Ended mid-reveal and left before it was counted: count it now, once (its first finish).
        persistOutcome(restored)
        writeDaily({ ...rec, recorded: true })
      }
      if (nextMode === 'daily') seenDailyRef.current = rawDaily()
    },
    [clearTimers, commitGuess, commitState, markReplay, persistOutcome, streakKey],
  )

  // Bootstrap (client only).
  useEffect(() => {
    // Best/streak first: restoring a daily that finished mid-reveal records it on top of these.
    const storedBest = Number(localStorage.getItem(bestKey))
    setBest(Number.isFinite(storedBest) && storedBest > 0 ? Math.floor(storedBest) : 0)
    setStreak(currentStreak(loadStreak(streakKey)))
    startBoard('daily')
    return () => clearTimers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const flagError = useCallback((msg: string) => {
    play('error')
    setErrorMsg(msg)
    setShakeKey((k) => k + 1)
    window.setTimeout(() => setErrorMsg(''), 1600)
  }, [play])

  const handleSubmit = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing' || revealingRef.current) return
    const g = guessRef.current
    if (g.length !== COLS) {
      flagError(`Fill all ${COLS} tiles`)
      return
    }
    if (!isValidEquation(g)) {
      flagError('Not a valid equation')
      return
    }

    // 카드 755: today's first attempt is saved row by row (not a replay of a finished daily, not Practice).
    const firstAttempt = modeRef.current === 'daily' && !dailyReplayRef.current
    if (firstAttempt) {
      // 리뷰 B: another tab moved this daily on since this tab last looked — take its board (or the finished
      // daily's replay) instead of writing over it from a stale board, and drop this entry.
      const raw = rawDaily()
      if (raw !== seenDailyRef.current && movedOnElsewhere(raw, s, boardDateRef.current, todayUTC())) {
        startBoard('daily')
        flagError("Today's daily was updated in another tab")
        return
      }
    }

    const next = submitGuess(s, g)
    const row = next.guesses.length - 1
    const saveDaily = (recorded: boolean) => {
      const written = writeDaily({ date: boardDateRef.current, answer: next.answer, guesses: next.guesses, recorded })
      if (written !== null) seenDailyRef.current = written
    }
    // Persist before the reveal so a reload mid-flip still resumes (and later records) this row.
    if (firstAttempt) saveDaily(false)
    commitState(next)
    commitGuess('')
    setRevealRow(row)
    setErrorMsg('')

    const recordBoardEnd = () => {
      persistOutcome(next)
      if (firstAttempt) saveDaily(true)
    }
    const finishEnd = () => {
      pendingFinishRef.current = null
      const over = next.status !== 'playing'
      if (over && !prevOverRef.current) {
        if (next.status === 'won') play('win')
        else play('lose')
        recordBoardEnd()
      }
      prevOverRef.current = over
    }

    if (reducedRef.current) {
      play('flip')
      finishEnd()
      return
    }
    if (next.status !== 'playing') pendingFinishRef.current = recordBoardEnd

    revealingRef.current = true
    setRevealing(true)
    for (let c = 0; c < COLS; c++) {
      timers.current.push(window.setTimeout(() => play('flip'), c * STAGGER_MS))
    }
    const total = (COLS - 1) * STAGGER_MS + FLIP_MS
    timers.current.push(
      window.setTimeout(() => {
        revealingRef.current = false
        setRevealing(false)
        finishEnd()
      }, total),
    )
  }, [commitGuess, commitState, flagError, play, persistOutcome, reducedRef, startBoard])

  const typeSymbol = useCallback(
    (sym: string) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing' || revealingRef.current) return
      if (guessRef.current.length >= COLS) return
      setErrorMsg('')
      commitGuess(guessRef.current + sym)
      play('move')
    },
    [commitGuess, play],
  )

  const backspace = useCallback(() => {
    if (revealingRef.current) return
    setErrorMsg('')
    commitGuess(guessRef.current.slice(0, -1))
  }, [commitGuess])

  // Physical keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Enter') {
        e.preventDefault()
        handleSubmit()
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        backspace()
      } else if (e.key.length === 1 && SYMBOLS.includes(e.key)) {
        e.preventDefault()
        typeSymbol(e.key)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleSubmit, backspace, typeSymbol])

  const onNewGame = useCallback(() => {
    startBoard(modeRef.current)
  }, [startBoard])

  const switchMode = useCallback(
    (m: Mode) => {
      if (m === mode) return
      setMode(m)
      startBoard(m)
    },
    [mode, startBoard],
  )

  const hint =
    dailyReplay && mode === 'daily'
      ? "Today's daily is done — this replay is practice and won't count."
      : 'Guess the hidden equation. Type an 8-tile equation that computes, then Enter. ' +
        'Green = right spot, purple = wrong spot.'

  if (!state) {
    return (
      <GameShell
        stats={[{ label: 'Best', value: 0 }]}
        onNewGame={() => {}}
        newGameDisabled
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="mx-auto aspect-[8/6] w-full max-w-[26rem] rounded-xl bg-surface" data-testid="equate-loading" />
      </GameShell>
    )
  }

  const keyMap = keyStatesOf(state)
  const activeRow = state.guesses.length
  const gameOver = state.status !== 'playing'
  const won = state.status === 'won'
  const scoreVal = scoreOf(state)

  const headerExtra = (
    <>
      <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Game mode">
        {(['daily', 'practice'] as Mode[]).map((m) => (
          <button
            key={m}
            onClick={() => switchMode(m)}
            aria-pressed={mode === m}
            className={`btn-press px-2.5 py-1.5 text-sm font-semibold capitalize ${
              mode === m ? 'bg-accent text-stone-900' : 'bg-surface text-fg-muted'
            }`}
          >
            {m}
          </button>
        ))}
      </div>
      {mode === 'daily' && (
        <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
          Streak <span className="font-bold text-accent" data-testid="streak">{streak}</span>
        </span>
      )}
    </>
  )

  return (
    <GameShell
      stats={[
        { label: 'Score', value: scoreVal, testId: 'score' },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      headerExtra={headerExtra}
      onNewGame={onNewGame}
      newGameLabel={mode === 'daily' ? 'Replay Daily' : 'New Board'}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-[30rem]"
    >
      <style>{`
        @keyframes eq-flip {
          0% { transform: rotateX(0deg); }
          50% { transform: rotateX(90deg); }
          100% { transform: rotateX(0deg); }
        }
        .eq-reveal { animation: eq-flip ${FLIP_MS}ms ease both; }
      `}</style>

      <div className="anim-board-in mx-auto grid w-full max-w-[26rem] gap-1.5" data-testid="equate-board">
        {Array.from({ length: MAX_GUESSES }, (_, r) => {
          const submitted = state.guesses[r]
          const row = submitted ? scoreRow(submitted, state.answer) : null
          const isActive = r === activeRow && !gameOver
          const isRevealing = r === revealRow && revealing
          return (
            <div
              key={isActive ? `active-${shakeKey}` : `row-${r}`}
              className={`grid grid-cols-8 gap-1.5 ${isActive && shakeKey > 0 ? 'anim-shake' : ''}`}
              data-testid="equate-row"
            >
              {Array.from({ length: COLS }, (_, c) => {
                let sym = ''
                let stateClass = 'border-2 border-white/15 bg-transparent text-fg'
                let reveal = ''

                if (submitted && row) {
                  sym = submitted[c]
                  stateClass = TILE_STATE[row[c]]
                  if (isRevealing) reveal = 'eq-reveal'
                } else if (isActive) {
                  const ch = guess[c]
                  if (ch) {
                    sym = ch
                    stateClass = 'border-2 border-white/40 bg-transparent text-fg anim-pop'
                  }
                }

                return (
                  <div
                    key={c}
                    data-testid="equate-tile"
                    className={`flex aspect-square items-center justify-center rounded-md text-xl font-bold select-none sm:text-2xl ${stateClass} ${reveal}`}
                    style={reveal ? { animationDelay: `${c * STAGGER_MS}ms` } : undefined}
                  >
                    {sym}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      {/* Error / status line */}
      <div className="mt-2 flex h-6 items-center justify-center text-sm" aria-live="polite">
        {errorMsg && <span className="font-semibold text-neon-red" data-testid="equate-error">{errorMsg}</span>}
      </div>

      {/* On-screen keypad */}
      <div className="mx-auto flex w-full max-w-[28rem] flex-col gap-1.5" data-testid="equate-keypad">
        {DIGIT_ROWS.map((digits, r) => (
          <div key={r} className="flex justify-center gap-1">
            {digits.map((sym) => (
              <KeyButton
                key={sym}
                label={sym}
                stateClass={keyMap.get(sym) ? KEY_STATE[keyMap.get(sym)!] : undefined}
                onClick={() => typeSymbol(sym)}
                testId={`equate-key-${sym}`}
              />
            ))}
          </div>
        ))}
        <div className="flex justify-center gap-1">
          <KeyButton label="Enter" wide onClick={handleSubmit} testId="equate-key-enter" />
          {OP_ROW.map((sym) => (
            <KeyButton
              key={sym}
              label={sym}
              stateClass={keyMap.get(sym) ? KEY_STATE[keyMap.get(sym)!] : undefined}
              onClick={() => typeSymbol(sym)}
              testId={`equate-key-${sym === '*' ? 'mul' : sym === '/' ? 'div' : sym === '+' ? 'add' : sym === '-' ? 'sub' : 'eq'}`}
            />
          ))}
          <KeyButton label="⌫" wide onClick={backspace} testId="equate-key-back" ariaLabel="Backspace" />
        </div>
      </div>

      <GameOverlay
        show={gameOver && !revealing}
        variant={won ? 'win' : 'lose'}
        title={won ? 'Solved!' : 'Out of guesses'}
        testId="equate-game-over"
      >
        <div className="flex flex-col items-center gap-1 text-sm">
          <p>
            The equation was{' '}
            <span className="font-bold tracking-wide text-accent" data-testid="equate-answer">{state.answer}</span>
          </p>
          {won ? (
            <p>
              Solved in <span className="font-bold text-accent">{guessesUsed(state)}</span>/{MAX_GUESSES}
            </p>
          ) : null}
          {mode === 'daily' && dailyReplay && (
            <p className="text-fg-muted" data-testid="equate-replay-note">
              Replay — not counted toward streak, best or stats.
            </p>
          )}
          {mode === 'daily' && !dailyReplay && (
            <p>
              Streak <span className="font-bold text-accent">{streak}</span>
            </p>
          )}
          {state.guesses.length > 0 && (
            <pre className="mt-1 text-base leading-tight" aria-hidden="true">
              {emojiGrid(state)}
            </pre>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {mode === 'daily' && !dailyReplay && (
            <DailyShareButton
              payload={() => {
                const grade = gradeFor(state)
                const grid = emojiGrid(state)
                const resultLine = won ? `${guessesUsed(state)}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`
                return {
                  gameName: 'Equate',
                  dateISO: todayUTC(),
                  accent: '#c084fc',
                  lines: [],
                  streak,
                  url: `${window.location.origin}/equate`,
                  isDaily: true,
                  grade,
                  scoreLine: `${scoreVal} PTS`,
                  textSnippet: `Equate ${todayUTC()}  ${resultLine}\n${grid}\nYour turn ↓`,
                }
              }}
            />
          )}
          <GameButton onClick={onNewGame}>{mode === 'daily' ? 'Replay Daily' : 'New Board'}</GameButton>
        </div>
      </GameOverlay>
    </GameShell>
  )
}

function KeyButton({
  label,
  onClick,
  stateClass,
  wide,
  testId,
  ariaLabel,
}: {
  label: string
  onClick: () => void
  stateClass?: string
  wide?: boolean
  testId?: string
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      aria-label={ariaLabel ?? label}
      className={`btn-press flex h-11 min-w-11 items-center justify-center rounded-md text-base font-semibold ${
        wide ? 'px-3 text-xs' : 'flex-1'
      } ${stateClass ?? 'bg-white/10 text-fg hover:bg-white/20'}`}
    >
      {label}
    </button>
  )
}
