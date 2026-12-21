'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  MAX_GUESSES,
  WORD_LENGTH,
  dailySeed,
  isValidGuess,
  mulberry32,
  newGame,
  restoreGame,
  submitGuess,
  type GameState,
  type LetterState,
} from '@/lib/games/wordguess/engine'
import {
  LETTER_STATE_CUE,
  WG_COLORS,
  buildWordGuessSharePayload,
  invalidGuessMessage,
  keyAriaLabel,
  nextGoalLine,
  summarizeGuessGrid,
  tileAriaLabel,
} from '@/lib/games/wordguess/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { bumpStreak, currentStreak, loadStreak, saveStreak } from '@/lib/dailyStreak'
import { DailyShareButton } from '@/components/DailyShareButton'
import { todayUTC } from '@/lib/dailyDate'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

// Reveal timing (skipped entirely under prefers-reduced-motion).
const FLIP_MS = 320
const STAGGER_MS = 220
const TOAST_MS = 1800

type Mode = 'daily' | 'practice'

// "Good" Wordle guess count — the community-standard par for the share-card grade.
const PAR_GUESSES = 4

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

/**
 * Today's daily board, persisted so a reload / Practice round-trip resumes it and a finished
 * daily stays finished (no "replay until you win" for the streak). `recorded` marks that the
 * result was counted in stats — a daily finished mid-reveal (reload before the flip ends) is
 * counted on the next restore instead of being lost or counted twice.
 */
interface DailyRecord {
  date: string
  answer: string
  guesses: string[]
  recorded: boolean
}

function readDaily(key: string, date: string, answer: string): DailyRecord | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<DailyRecord>
    if (p.date !== date || p.answer !== answer || !Array.isArray(p.guesses)) return null
    return { date, answer, guesses: p.guesses as string[], recorded: p.recorded === true }
  } catch {
    return null
  }
}

function writeDaily(key: string, rec: DailyRecord) {
  try {
    localStorage.setItem(key, JSON.stringify(rec))
  } catch {
    /* storage may be unavailable — the daily simply won't resume */
  }
}

// Warm garden tile fill/border/ink by feedback — all ≥4.5:1 text & ≥3.0:1 boundary contrast.
const TILE_STYLE: Record<LetterState, CSSProperties> = {
  correct: {
    backgroundColor: WG_COLORS.correctBg,
    borderColor: WG_COLORS.correctBorder,
    color: WG_COLORS.correctInk,
  },
  present: {
    backgroundColor: WG_COLORS.presentBg,
    borderColor: WG_COLORS.presentBorder,
    color: WG_COLORS.presentInk,
  },
  absent: {
    backgroundColor: WG_COLORS.absentBg,
    borderColor: WG_COLORS.absentBorder,
    color: WG_COLORS.absentInk,
  },
}

// On-screen keyboard palette by best-known state for each letter.
const KEY_STYLE: Record<LetterState, CSSProperties> = {
  correct: {
    backgroundColor: WG_COLORS.correctBg,
    borderColor: WG_COLORS.correctBorder,
    color: WG_COLORS.correctInk,
    boxShadow: `0 2px 0 ${WG_COLORS.correctBorder}`,
  },
  present: {
    backgroundColor: WG_COLORS.presentBg,
    borderColor: WG_COLORS.presentBorder,
    color: WG_COLORS.presentInk,
    boxShadow: `0 2px 0 ${WG_COLORS.presentBorder}`,
  },
  absent: {
    backgroundColor: WG_COLORS.absentBg,
    borderColor: WG_COLORS.absentBorder,
    color: WG_COLORS.absentInk,
    boxShadow: `0 1px 0 ${WG_COLORS.absentBorder}`,
  },
}

const KEY_DEFAULT_STYLE: CSSProperties = {
  backgroundColor: WG_COLORS.keyDefaultBg,
  borderColor: WG_COLORS.keyDefaultBorder,
  color: WG_COLORS.keyDefaultInk,
  boxShadow: `0 2px 0 ${WG_COLORS.keyDefaultBorder}`,
}

const KEY_ACTION_STYLE: CSSProperties = {
  backgroundColor: WG_COLORS.keyActionBg,
  borderColor: WG_COLORS.keyActionBorder,
  color: WG_COLORS.keyActionInk,
  boxShadow: `0 2px 0 ${WG_COLORS.keyActionBorder}`,
}

const KEY_ENTER_READY_STYLE: CSSProperties = {
  backgroundColor: WG_COLORS.keyEnterReadyBg,
  borderColor: WG_COLORS.keyEnterReadyBorder,
  color: WG_COLORS.keyEnterReadyInk,
  boxShadow: `0 2px 0 ${WG_COLORS.keyEnterReadyBorder}`,
}

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] as const

// correct > present > absent — a letter never downgrades once known.
const RANK: Record<LetterState, number> = { absent: 0, present: 1, correct: 2 }

function bestKeyStates(state: GameState): Map<string, LetterState> {
  const map = new Map<string, LetterState>()
  for (const g of state.guesses) {
    for (let i = 0; i < g.word.length; i++) {
      const letter = g.word[i]
      const next = g.result[i]
      const prev = map.get(letter)
      if (!prev || RANK[next] > RANK[prev]) map.set(letter, next)
    }
  }
  return map
}

export function GameWordGuess({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<GameState | null>(null)
  const [guess, setGuess] = useState('')
  const [stats, setStats] = useState<Stats>(EMPTY_STATS)
  const [mode, setMode] = useState<Mode>('daily')
  const [streak, setStreak] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const [revealRow, setRevealRow] = useState(-1)
  const [revealing, setRevealing] = useState(false)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [peekBoard, setPeekBoard] = useState(false)
  const [wonWave, setWonWave] = useState(false)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<GameState | null>(null)
  const guessRef = useRef('')
  const modeRef = useRef<Mode>('daily')
  const revealingRef = useRef(false)
  const confirmResetRef = useRef(false)
  const peekBoardRef = useRef(false)
  const toastSeqRef = useRef(0)
  const toastTimerRef = useRef<number | null>(null)
  const overlaysRef = useRef<HTMLDivElement | null>(null)
  const reopenRef = useRef<HTMLDivElement | null>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)
  const timers = useRef<number[]>([])

  confirmResetRef.current = confirmReset
  peekBoardRef.current = peekBoard
  // Records a board that ended on the guess still being revealed. Run (silently) if the board is
  // replaced mid-reveal, so leaving via Practice / New Game can't dodge a loss.
  const pendingFinishRef = useRef<(() => void) | null>(null)

  // Separate key from `storageKey` (which stays the existing {wins,streak} JSON
  // blob) so the new daily streak never collides with a returning player's
  // existing practice-mode record.
  const streakKey = `${storageKey}:streak`
  const dailyKey = `${storageKey}:daily`
  // The UTC date of the daily board on screen (a board opened before midnight saves under its own day).
  const dailyDateRef = useRef('')

  const commitState = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])
  const commitGuess = useCallback((g: string) => {
    guessRef.current = g
    setGuess(g)
  }, [])

  const clearToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    setToast(null)
  }, [])

  const showToast = useCallback((text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    const id = ++toastSeqRef.current
    setToast({ id, text })
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur))
      toastTimerRef.current = null
    }, TOAST_MS)
  }, [])

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
  }, [])

  const recordEnd = useCallback(
    (won: boolean) => {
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
      if (won && modeRef.current === 'daily') {
        const bumped = bumpStreak(loadStreak(streakKey))
        saveStreak(streakKey, bumped)
        setStreak(bumped.streak)
      }
    },
    [storageKey, streakKey],
  )

  // Counts a finished board in stats (wins/streak + day streak + per-game stats panel).
  const recordOutcome = useCallback(
    (done: GameState) => {
      recordEnd(done.status === 'won')
      // 개인 기록: 완료 판수/승수 + 사용한 추측 수 분포 누적 → 스탯 패널이 읽는다.
      // (storageKey에는 {wins,streak} JSON이 들어가지만 recordResult는 별도 stats: 키에 쓴다.)
      recordResult(storageKey.replace(/^best:/, ''), {
        won: done.status === 'won',
        bucket: done.guesses.length,
      })
    },
    [recordEnd, storageKey],
  )

  const startBoard = useCallback(
    (nextMode: Mode) => {
      const pending = pendingFinishRef.current
      pendingFinishRef.current = null
      clearTimers()
      pending?.()
      modeRef.current = nextMode
      revealingRef.current = false
      setRevealing(false)
      setRevealRow(-1)
      setShakeKey(0)
      setConfirmReset(false)
      setPeekBoard(false)
      setWonWave(false)
      clearToast()
      commitGuess('')
      if (nextMode !== 'daily') {
        commitState(newGame(Math.random))
        return
      }
      const date = todayUTC()
      dailyDateRef.current = date
      const fresh = newGame(mulberry32(dailySeed(date)))
      const rec = readDaily(dailyKey, date, fresh.answer)
      const restored = rec ? restoreGame(fresh, rec.guesses) : null
      const board = restored ?? fresh
      if (rec && restored && board.status !== 'playing' && !rec.recorded) {
        recordOutcome(board)
        writeDaily(dailyKey, { ...rec, recorded: true })
      }
      commitState(board)
    },
    [clearTimers, clearToast, commitGuess, commitState, dailyKey, recordOutcome],
  )

  const switchMode = useCallback(
    (m: Mode) => {
      if (m === modeRef.current) return
      setMode(m)
      startBoard(m)
    },
    [startBoard],
  )

  // The daily is one attempt per day (it resumes, it never resets), so "new game" from the
  // daily leads to Practice; in Practice it deals a fresh random word.
  const restart = useCallback(() => {
    if (modeRef.current === 'daily') switchMode('practice')
    else startBoard('practice')
  }, [startBoard, switchMode])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (modeRef.current === 'practice' && s && s.status === 'playing' && s.guesses.length > 0) {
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

  useEffect(() => {
    // Stats first: restoring a daily that finished mid-reveal records it on top of these.
    setStats(readStats(storageKey))
    setStreak(currentStreak(loadStreak(streakKey)))
    startBoard('daily')
    return () => clearTimers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const handleSubmit = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status !== 'playing' || revealingRef.current) return
    const word = guessRef.current

    const errMsg = invalidGuessMessage(word, isValidGuess(word))
    if (errMsg) {
      // Not a full/real word — shake the active row, show inline status toast, and buzz.
      play('error')
      setShakeKey((k) => k + 1)
      showToast(errMsg)
      return
    }
    clearToast()
    if (confirmResetRef.current) setConfirmReset(false)

    const next = submitGuess(s, word)
    const row = next.guesses.length - 1
    const daily = modeRef.current === 'daily'
    const saveDaily = (recorded: boolean) =>
      writeDaily(dailyKey, {
        date: dailyDateRef.current,
        answer: next.answer,
        guesses: next.guesses.map((g) => g.word),
        recorded,
      })
    // Persist before the reveal so a reload mid-flip still resumes (and later records) this guess.
    if (daily) saveDaily(false)
    commitState(next)
    commitGuess('')
    setRevealRow(row)

    const recordBoardEnd = () => {
      recordOutcome(next)
      if (daily) saveDaily(true)
    }
    const finishEnd = () => {
      pendingFinishRef.current = null
      if (next.status === 'playing') return
      if (next.status === 'won') setWonWave(true)
      play(next.status === 'won' ? 'win' : 'lose')
      recordBoardEnd()
    }

    if (reducedRef.current) {
      play('flip')
      finishEnd()
      return
    }
    if (next.status !== 'playing') pendingFinishRef.current = recordBoardEnd

    revealingRef.current = true
    setRevealing(true)
    for (let c = 0; c < WORD_LENGTH; c++) {
      timers.current.push(window.setTimeout(() => play('flip'), c * STAGGER_MS))
    }
    const total = (WORD_LENGTH - 1) * STAGGER_MS + FLIP_MS
    timers.current.push(
      window.setTimeout(() => {
        revealingRef.current = false
        setRevealing(false)
        finishEnd()
      }, total),
    )
  }, [clearToast, commitGuess, commitState, dailyKey, play, recordOutcome, reducedRef, showToast])

  const typeLetter = useCallback(
    (letter: string) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing' || revealingRef.current) return
      if (guessRef.current.length >= WORD_LENGTH) return
      clearToast()
      commitGuess(guessRef.current + letter.toLowerCase())
    },
    [clearToast, commitGuess],
  )

  const backspace = useCallback(() => {
    if (revealingRef.current) return
    clearToast()
    commitGuess(guessRef.current.slice(0, -1))
  }, [clearToast, commitGuess])

  // Physical keyboard. Never hijack Enter/Space when a button or link has focus.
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
          !revealingRef.current &&
          !peekBoardRef.current
        ) {
          e.preventDefault()
          viewBoard()
        }
        return
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target instanceof Element && e.target.closest('button, a')) return
        if (e.key === 'Enter') {
          e.preventDefault()
          warm()
          handleSubmit()
        }
        return
      }
      if (e.key === 'Backspace') {
        e.preventDefault()
        backspace()
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault()
        warm()
        typeLetter(e.key)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleSubmit, backspace, typeLetter, viewBoard, warm])

  const hint =
    state && state.status !== 'playing' && !revealing && peekBoard ? (
      <span className="text-xs sm:text-sm">Finished board — tap Show result to return.</span>
    ) : (
      <span
        data-testid="wordguess-legend"
        className="inline-flex flex-nowrap items-center justify-center gap-2 whitespace-nowrap text-[11px] font-semibold leading-4 sm:gap-2.5 sm:text-xs"
        style={{ color: WG_COLORS.inkSoft }}
      >
        {(['correct', 'present', 'absent'] as const).map((st, idx) => (
          <span key={st} className="inline-flex items-center gap-1">
            {idx > 0 && (
              <span aria-hidden="true" className="mr-1 opacity-60">
                ·
              </span>
            )}
            <span
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
              style={TILE_STYLE[st]}
              aria-hidden="true"
            >
              <CueIcon state={st} size={9} />
            </span>
            <span>
              <span className="sr-only">{LETTER_STATE_CUE[st].symbol} </span>
              {LETTER_STATE_CUE[st].legendLabel}
            </span>
          </span>
        ))}
      </span>
    )

  const headerStats =
    mode === 'daily'
      ? [
          { label: 'Wins', value: stats.wins, float: 'above' as const },
          { label: 'Day Streak', value: streak, testId: 'day-streak', float: 'above' as const },
        ]
      : [
          { label: 'Wins', value: stats.wins, float: 'above' as const },
          { label: 'Streak', value: stats.streak, float: 'above' as const },
        ]

  const modeToggle = (
    <div
      data-testid="wordguess-mode-toggle"
      className="mx-auto flex w-full max-w-[16rem] overflow-hidden rounded-xl border-2 p-0.5"
      style={{
        backgroundColor: WG_COLORS.modeTrackBg,
        borderColor: WG_COLORS.modeTrackBorder,
      }}
      role="group"
      aria-label="Game mode"
      onMouseDown={(e) => {
        if (e.button === 0) e.preventDefault()
      }}
      onClick={(e) => {
        if (e.detail > 0 && e.target instanceof Element) {
          e.target.closest('button')?.blur()
        }
      }}
    >
      {(['daily', 'practice'] as Mode[]).map((m) => {
        const active = mode === m
        return (
          <button
            key={m}
            type="button"
            onClick={() => switchMode(m)}
            aria-pressed={active}
            className="btn-press flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-bold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
            style={
              active
                ? { backgroundColor: WG_COLORS.modeActiveBg, color: WG_COLORS.modeActiveInk }
                : { backgroundColor: 'transparent', color: WG_COLORS.modeIdleInk }
            }
          >
            {m}
          </button>
        )
      })}
    </div>
  )

  if (!state) {
    return (
      <div data-wg-root="" data-wg-mode={mode}>
        <style>{WG_SCOPED_CSS}</style>
        <GameShell
          stats={headerStats}
          onNewGame={requestNewGame}
          newGameLabel={mode === 'daily' ? 'Practice' : 'New Game'}
          newGameVariant="ghost"
          newGameDisabled
          compactHeader
          readableLabels
          muted={muted}
          onToggleMute={toggleMuted}
          hint={hint}
        >
          <div className="-mt-2.5 -mb-2 sm:-mt-1.5 sm:-mb-1.5">
            {modeToggle}
            <div className="mx-auto my-0.5 h-[26px] sm:h-7" aria-hidden="true" />
            <div
              className="mx-auto aspect-[5/6] w-full max-w-[18.5rem] rounded-2xl border-2"
              style={{ backgroundColor: WG_COLORS.trayBg, borderColor: WG_COLORS.trayBorder }}
              data-testid="wordguess-loading"
            />
          </div>
        </GameShell>
      </div>
    )
  }

  const keyStates = bestKeyStates(state)
  const activeRow = state.guesses.length
  const gameOver = state.status !== 'playing'
  const inProgressPractice = mode === 'practice' && state.status === 'playing' && state.guesses.length > 0
  const gridSummary = summarizeGuessGrid(state.guesses)
  const goalCoach = nextGoalLine({
    won: state.status === 'won',
    guessesUsed: state.guesses.length,
    mode,
    dayStreak: streak,
    practiceStreak: stats.streak,
    par: PAR_GUESSES,
    guesses: state.guesses,
  })
  const enterReady = !gameOver && !revealing && guess.length === WORD_LENGTH

  return (
    <div data-wg-root="" data-wg-mode={mode} onPointerDownCapture={() => warm()}>
      <style>{WG_SCOPED_CSS}</style>
      <GameShell
        stats={headerStats}
        onNewGame={requestNewGame}
        newGameLabel={mode === 'daily' ? 'Practice' : 'New Game'}
        newGameVariant="ghost"
        compactHeader
        readableLabels
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
      >
        <div className="-mt-2.5 -mb-2 sm:-mt-1.5 sm:-mb-1.5">
          {modeToggle}

          {confirmReset && inProgressPractice ? (
            <div
              role="alert"
              data-testid="wg-reset-confirm"
              className="mx-auto my-1 flex w-full max-w-[22rem] flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1 text-sm shadow-garden-button"
              style={{
                backgroundColor: WG_COLORS.confirmBg,
                borderColor: WG_COLORS.trayBorder,
                color: WG_COLORS.ink,
              }}
            >
              <span className="font-bold">Reset puzzle?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={restart}
                  className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                  style={{ backgroundColor: WG_COLORS.dangerBg, color: WG_COLORS.dangerInk }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                  style={{
                    borderColor: WG_COLORS.trayBorder,
                    color: WG_COLORS.ink,
                    backgroundColor: WG_COLORS.keepBg,
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            /* Zero-shift dedicated status toast slot between mode toggle and board */
            <div
              data-testid="wordguess-toast-slot"
              className="mx-auto my-0.5 flex h-[26px] items-center justify-center sm:h-7"
            >
              {toast && (
                <div
                  key={toast.id}
                  role="status"
                  aria-live="polite"
                  data-testid="wordguess-toast"
                  className="pointer-events-none whitespace-nowrap rounded-full border-2 px-3.5 py-0.5 text-xs font-bold leading-4 shadow-sm"
                  style={{
                    backgroundColor: WG_COLORS.toastBg,
                    borderColor: WG_COLORS.toastBorder,
                    color: WG_COLORS.toastInk,
                  }}
                >
                  {toast.text}
                </div>
              )}
            </div>
          )}

          {/* Garden cream/sand tile board */}
          <div className="relative mx-auto flex justify-center">

            <div
              className="wg-tile-grid anim-board-in grid rounded-2xl border-2 p-1.5 sm:p-2"
              style={{
                backgroundColor: WG_COLORS.trayBg,
                borderColor: WG_COLORS.trayBorder,
                boxShadow: `0 3px 0 ${WG_COLORS.trayShadow}`,
                gap: 'var(--wg-gap)',
              }}
              data-testid="wordguess-board"
            >
              {Array.from({ length: MAX_GUESSES }, (_, r) => {
                const submitted = state.guesses[r]
                const isActive = r === activeRow && !gameOver
                const isRevealing = r === revealRow && revealing
                const isWinRow = state.status === 'won' && !revealing && wonWave && r === state.guesses.length - 1
                return (
                  <div
                    // Re-mount the active row on each invalid submit so the shake replays.
                    key={isActive ? `active-${shakeKey}` : `row-${r}`}
                    className={`grid grid-cols-5 ${isActive && shakeKey > 0 ? 'anim-shake' : ''}`}
                    style={{ gap: 'var(--wg-gap)' }}
                    data-testid="wordguess-row"
                  >
                    {Array.from({ length: WORD_LENGTH }, (_, c) => {
                      let letter = ''
                      let evaluated: LetterState | null = null
                      let isCursor = false
                      let visualState: LetterState | 'typing' | 'cursor' | 'empty' = 'empty'
                      let tileStyle: CSSProperties = {
                        backgroundColor: WG_COLORS.tileEmptyBg,
                        borderColor: WG_COLORS.tileEmptyBorder,
                        color: WG_COLORS.tileTypingInk,
                      }
                      let animClass = ''

                      if (submitted) {
                        letter = submitted.word[c].toUpperCase()
                        evaluated = submitted.result[c]
                        visualState = evaluated
                        tileStyle = TILE_STYLE[evaluated]
                        if (isRevealing) animClass = 'wg-reveal'
                        else if (isWinRow && !reduced) animClass = 'wg-win-wave'
                      } else if (isActive) {
                        const ch = guess[c]
                        if (ch) {
                          letter = ch.toUpperCase()
                          visualState = 'typing'
                          tileStyle = {
                            backgroundColor: WG_COLORS.tileTypingBg,
                            borderColor: WG_COLORS.tileTypingBorder,
                            color: WG_COLORS.tileTypingInk,
                          }
                          animClass = 'anim-pop'
                        } else if (c === guess.length) {
                          isCursor = true
                          visualState = 'cursor'
                          tileStyle = {
                            backgroundColor: WG_COLORS.tileCursorBg,
                            borderColor: WG_COLORS.tileCursorBorder,
                            color: WG_COLORS.tileTypingInk,
                            boxShadow: `inset 0 0 0 1px ${WG_COLORS.tileCursorBorder}`,
                          }
                        }
                      }

                      const animDelay = isRevealing
                        ? `${c * STAGGER_MS}ms`
                        : isWinRow && !reduced
                          ? `${c * 65}ms`
                          : undefined

                      return (
                        <div
                          key={c}
                          data-testid="wordguess-tile"
                          data-state={evaluated ?? undefined}
                          data-cursor={isCursor ? 'true' : undefined}
                          aria-label={tileAriaLabel(letter, visualState)}
                          className={`wg-tile relative flex items-center justify-center rounded-lg border-2 font-extrabold uppercase select-none ${animClass}`}
                          style={{
                            ...tileStyle,
                            ...(animDelay ? { animationDelay: animDelay } : {}),
                          }}
                        >
                          {letter}
                          {isCursor && (
                            <span
                              aria-hidden="true"
                              className="wg-cursor-bar pointer-events-none absolute bottom-1.5 left-1/2 h-0.5 w-3.5 -translate-x-1/2 rounded-full"
                              style={{ backgroundColor: WG_COLORS.tileCursorBorder }}
                            />
                          )}
                          {evaluated && (
                            <span className="pointer-events-none absolute right-0.5 top-0.5" aria-hidden="true">
                              <CueIcon state={evaluated} size={9} />
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>

          {gameOver && !revealing && peekBoard && (
            <div
              ref={reopenRef}
              data-testid="wordguess-reopen-bar"
              className="mx-auto mt-2 flex flex-wrap items-center justify-center gap-2"
            >
              <GameButton
                onClick={showResultAgain}
                data-testid="wordguess-show-result"
                className="min-h-11 px-4 py-2"
              >
                Show result
              </GameButton>
              <GameButton
                variant="ghost"
                onClick={restart}
                className="min-h-11 border-2 px-4 py-2"
                style={{
                  borderColor: WG_COLORS.trayBorder,
                  backgroundColor: WG_COLORS.keepBg,
                  color: WG_COLORS.ink,
                }}
              >
                {mode === 'daily' ? 'Play Practice' : 'Play again'}
              </GameButton>
            </div>
          )}

          {/* On-screen keyboard — ≥44px key height, QWERTY row-2 stagger, safe mobile margin */}
          <div
            className="mx-auto mt-1 flex w-full max-w-[26rem] flex-col gap-1 px-1 sm:mt-2 sm:gap-1.5 sm:px-0"
            data-testid="wordguess-keyboard"
            onMouseDown={(e) => {
              if (e.button === 0) e.preventDefault()
            }}
            onClick={(e) => {
              if (e.detail > 0 && e.target instanceof Element) {
                e.target.closest('button')?.blur()
              }
            }}
          >
            {KEY_ROWS.map((row, i) => (
              <div
                key={row}
                data-testid={`wordguess-key-row-${i}`}
                className={`flex justify-center gap-[3px] sm:gap-1 ${i === 1 ? 'px-[4.4%]' : ''}`}
              >
                {i === 2 && (
                  <KeyButton
                    label="Enter"
                    wide
                    onClick={handleSubmit}
                    testId="wordguess-key-enter"
                    style={enterReady ? KEY_ENTER_READY_STYLE : KEY_ACTION_STYLE}
                    minWidthClass="min-w-[50px] sm:min-w-[58px]"
                  />
                )}
                {row.split('').map((letter) => {
                  const st = keyStates.get(letter)
                  return (
                    <KeyButton
                      key={letter}
                      label={letter}
                      letterState={st}
                      style={st ? KEY_STYLE[st] : KEY_DEFAULT_STYLE}
                      onClick={() => typeLetter(letter)}
                      testId={`wordguess-key-${letter}`}
                      ariaLabel={keyAriaLabel(letter, st)}
                    />
                  )
                })}
                {i === 2 && (
                  <KeyButton
                    label=""
                    icon={<BackspaceIcon />}
                    wide
                    onClick={backspace}
                    testId="wordguess-key-back"
                    ariaLabel="Backspace"
                    style={KEY_ACTION_STYLE}
                    minWidthClass="min-w-[46px] sm:min-w-[54px]"
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Overlays are gated on !revealing and kept mounted while peeking so next_show fires once. */}
        <div ref={overlaysRef} hidden={peekBoard}>
          <GameOverlay
            show={state.status === 'won' && !revealing}
            variant="win"
            title="You got it!"
            testId="wordguess-win"
            tone="cozy"
            compact
            quietNext
          >
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: WG_COLORS.ink }}>
                <span>
                  Solved in <strong style={{ color: WG_COLORS.inkDeep }}>{state.guesses.length}</strong>{' '}
                  {state.guesses.length === 1 ? 'guess' : 'guesses'}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="wordguess-answer-chip"
                  className="rounded-md border-2 px-2 py-0.5 font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: WG_COLORS.answerChipBg,
                    borderColor: WG_COLORS.answerChipBorder,
                    color: WG_COLORS.answerChipInk,
                  }}
                >
                  {state.answer.toUpperCase()}
                </span>
              </div>
              <MiniGuessGrid rows={gridSummary} />
              <p
                data-testid="wordguess-next-goal"
                className="max-w-[18rem] text-[13px] font-semibold leading-snug"
                style={{ color: WG_COLORS.inkSoft }}
              >
                {goalCoach}
              </p>
            </div>
            <div
              data-testid="wordguess-result-actions"
              className="grid w-full max-w-[18.5rem] grid-cols-2 gap-2"
            >
              <GameButton onClick={restart} className="col-span-2 min-h-11 w-full px-4 py-2">
                {mode === 'daily' ? 'Play Practice' : 'Play again'}
              </GameButton>
              <DailyShareButton
                className="wg-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
                payload={() =>
                  buildWordGuessSharePayload({
                    won: true,
                    guessesUsed: state.guesses.length,
                    mode,
                    dateISO: todayUTC(),
                    streak,
                    url: `${window.location.origin}/word-guess`,
                    par: PAR_GUESSES,
                  })
                }
              />
              <GameButton
                variant="ghost"
                onClick={viewBoard}
                data-testid="wordguess-view-board"
                className="wg-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
              >
                View board
              </GameButton>
            </div>
          </GameOverlay>

          <GameOverlay
            show={state.status === 'lost' && !revealing}
            variant="lose"
            title="Out of guesses"
            testId="wordguess-lose"
            tone="cozy"
            compact
            quietNext
          >
            <div className="flex flex-col items-center gap-1.5">
              <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: WG_COLORS.ink }}>
                <span>The word was</span>
                <span
                  data-testid="wordguess-answer-chip"
                  className="rounded-md border-2 px-2 py-0.5 font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: WG_COLORS.answerChipBg,
                    borderColor: WG_COLORS.answerChipBorder,
                    color: WG_COLORS.answerChipInk,
                  }}
                >
                  {state.answer.toUpperCase()}
                </span>
              </p>
              <MiniGuessGrid rows={gridSummary} />
              <p
                data-testid="wordguess-next-goal"
                className="max-w-[18rem] text-[13px] font-semibold leading-snug"
                style={{ color: WG_COLORS.inkSoft }}
              >
                {goalCoach}
              </p>
            </div>
            <div
              data-testid="wordguess-result-actions"
              className="grid w-full max-w-[18.5rem] grid-cols-2 gap-2"
            >
              <GameButton onClick={restart} className="col-span-2 min-h-11 w-full px-4 py-2">
                {mode === 'daily' ? 'Play Practice' : 'Try again'}
              </GameButton>
              <DailyShareButton
                className="wg-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
                payload={() =>
                  buildWordGuessSharePayload({
                    won: false,
                    guessesUsed: state.guesses.length,
                    mode,
                    dateISO: todayUTC(),
                    streak,
                    url: `${window.location.origin}/word-guess`,
                    par: PAR_GUESSES,
                  })
                }
              />
              <GameButton
                variant="ghost"
                onClick={viewBoard}
                data-testid="wordguess-view-board"
                className="wg-secondary-btn min-h-11 w-full whitespace-nowrap border-2 px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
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

const WG_SCOPED_CSS = `
  .wg-tile-grid {
    --wg-tile: 48px;
    --wg-gap: 6px;
  }
  .wg-tile {
    width: var(--wg-tile);
    height: var(--wg-tile);
    font-size: calc(var(--wg-tile) * 0.48);
    line-height: 1;
  }
  @media (max-height: 860px), (max-width: 420px) {
    .wg-tile-grid {
      --wg-tile: 43px;
      --wg-gap: 5px;
    }
  }
  @media (max-height: 780px), (max-width: 375px) {
    .wg-tile-grid {
      --wg-tile: 30px;
      --wg-gap: 3px;
    }
  }
  [data-wg-mode="daily"] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    display: none;
  }
  [data-wg-root] [data-testid="overlay-goal-hint"] {
    color: ${WG_COLORS.overlayGoalInk};
  }
  [data-wg-root] .wg-secondary-btn {
    border-color: ${WG_COLORS.trayBorder};
    background-color: ${WG_COLORS.keepBg};
    color: ${WG_COLORS.ink};
  }
  @keyframes wg-flip {
    0% { transform: rotateX(0deg); }
    50% { transform: rotateX(90deg); }
    100% { transform: rotateX(0deg); }
  }
  .wg-reveal { animation: wg-flip ${FLIP_MS}ms ease both; }
  @keyframes wg-win-wave {
    0%, 100% { transform: translateY(0) scale(1); }
    45% { transform: translateY(-6px) scale(1.06); }
  }
  .wg-win-wave { animation: wg-win-wave 360ms cubic-bezier(0.22, 1, 0.36, 1) both; }
  @keyframes wg-cursor-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
  .wg-cursor-bar { animation: wg-cursor-pulse 1.1s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) {
    .wg-reveal, .wg-win-wave, .wg-cursor-bar { animation: none; }
  }
`

function CueIcon({ state, size = 9 }: { state: LetterState; size?: number }) {
  if (state === 'correct') {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path
          d="M2.2 6.4L4.8 9L9.8 3.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (state === 'present') {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <circle cx="6" cy="6" r="3.6" stroke="currentColor" strokeWidth="2" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  )
}

function BackspaceIcon() {
  return (
    <svg width="20" height="16" viewBox="0 0 24 18" fill="none" aria-hidden="true">
      <path
        d="M8.5 2H20.5C21.6 2 22.5 2.9 22.5 4V14C22.5 15.1 21.6 16 20.5 16H8.5L2 9L8.5 2Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 6.5L17.5 11.5M17.5 6.5L12.5 11.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MiniGuessGrid({ rows }: { rows: LetterState[][] }) {
  return (
    <div
      data-testid="wordguess-result-grid"
      aria-label={`Guess summary across ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}
      className="flex flex-col gap-1 rounded-xl border-2 p-1.5"
      style={{
        backgroundColor: WG_COLORS.trayBg,
        borderColor: WG_COLORS.trayBorder,
      }}
    >
      {rows.map((row, r) => (
        <div key={r} className="flex justify-center gap-1">
          {row.map((st, c) => (
            <span
              key={c}
              className="flex h-4 w-4 items-center justify-center rounded-[4px] border"
              style={TILE_STYLE[st]}
            >
              <CueIcon state={st} size={8} />
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

function KeyButton({
  label,
  icon,
  onClick,
  style,
  letterState,
  wide,
  testId,
  ariaLabel,
  minWidthClass,
}: {
  label: string
  icon?: React.ReactNode
  onClick: () => void
  style: CSSProperties
  letterState?: LetterState
  wide?: boolean
  testId?: string
  ariaLabel?: string
  minWidthClass?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      data-state={letterState ?? undefined}
      aria-label={ariaLabel ?? label}
      style={style}
      className={`btn-press relative flex h-11 items-center justify-center rounded-lg border font-bold uppercase leading-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text sm:h-[46px] ${
        wide ? `${minWidthClass ?? 'px-2.5'} px-1.5 text-xs` : 'min-w-0 flex-1 text-sm'
      } ${letterState ? 'pt-1' : ''}`}
    >
      {icon ?? label}
      {letterState && (
        <span
          data-key-cue=""
          className="pointer-events-none absolute right-1 top-1"
          aria-hidden="true"
        >
          <CueIcon state={letterState} size={8} />
        </span>
      )}
    </button>
  )
}
