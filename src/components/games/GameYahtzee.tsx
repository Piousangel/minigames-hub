'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type Category,
  type State,
  LOWER_CATEGORIES,
  MAX_ROLLS,
  UPPER_BONUS,
  UPPER_BONUS_THRESHOLD,
  UPPER_CATEGORIES,
  categoryScore,
  createGame,
  grandTotal,
  hold as holdDie,
  isYahtzee,
  roll as rollDice,
  score as scoreCategory,
  upperBonus,
  upperRemaining,
  upperTotal,
} from '@/lib/games/yahtzee/engine'
import {
  YZ_COLORS,
  bestDeltaLine,
  nextGoalLine,
  upperBonusProgress,
  upperPace,
} from '@/lib/games/yahtzee/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { recordFinish } from '@/lib/gameStats'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { GardenGlyph } from '@/components/icons/GardenGlyph'

// -- presentation data -------------------------------------------------------

const CATEGORY_LABEL: Record<Category, string> = {
  ones: 'Ones',
  twos: 'Twos',
  threes: 'Threes',
  fours: 'Fours',
  fives: 'Fives',
  sixes: 'Sixes',
  threeKind: '3 of a Kind',
  fourKind: '4 of a Kind',
  fullHouse: 'Full House',
  smallStraight: 'Sm. Straight',
  largeStraight: 'Lg. Straight',
  yahtzee: 'YACHT',
  chance: 'Chance',
}

// Short "what it scores" so a first-timer never guesses and 360px never truncates.
const CATEGORY_HELP: Record<Category, string> = {
  ones: 'Sum of 1s',
  twos: 'Sum of 2s',
  threes: 'Sum of 3s',
  fours: 'Sum of 4s',
  fives: 'Sum of 5s',
  sixes: 'Sum of 6s',
  threeKind: '3 alike · sum',
  fourKind: '4 alike · sum',
  fullHouse: '25 · 3 + pair',
  smallStraight: '30 · 4 in a row',
  largeStraight: '40 · 5 in a row',
  yahtzee: '50 · 5 alike',
  chance: 'Sum of all dice',
}

// SVG pip coordinates in a 64×64 die face.
const PIP_COORDS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[32, 32]],
  2: [
    [18, 18],
    [46, 46],
  ],
  3: [
    [18, 18],
    [32, 32],
    [46, 46],
  ],
  4: [
    [18, 18],
    [46, 18],
    [18, 46],
    [46, 46],
  ],
  5: [
    [18, 18],
    [46, 18],
    [32, 32],
    [18, 46],
    [46, 46],
  ],
  6: [
    [18, 16],
    [46, 16],
    [18, 32],
    [46, 32],
    [18, 48],
    [46, 48],
  ],
}

/** Random-free seed for a "New game": OK in the COMPONENT (never the engine). */
function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

/** Hand-drawn SVG die icon for the ROLL button (replaces OS dice emoji). */
function RollDieIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true" focusable="false">
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="4"
        fill={YZ_COLORS.dieCream}
        stroke={YZ_COLORS.inkDeep}
        strokeWidth="2"
      />
      <circle cx="8.5" cy="8.5" r="1.7" fill={YZ_COLORS.inkDeep} />
      <circle cx="15.5" cy="8.5" r="1.7" fill={YZ_COLORS.inkDeep} />
      <circle cx="12" cy="12" r="1.7" fill={YZ_COLORS.inkDeep} />
      <circle cx="8.5" cy="15.5" r="1.7" fill={YZ_COLORS.inkDeep} />
      <circle cx="15.5" cy="15.5" r="1.7" fill={YZ_COLORS.inkDeep} />
    </svg>
  )
}

/** Tabletop garden crown SVG for the YACHT! celebration banner & bonus badge. */
function YachtCrownIcon({ className = 'h-5 w-5 shrink-0' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
      data-testid="yacht-crown-icon"
    >
      <path
        d="M3.5 17.5 L5 8 L9.5 12 L12 6 L14.5 12 L19 8 L20.5 17.5 Z"
        fill={YZ_COLORS.dieCream}
        stroke={YZ_COLORS.inkDeep}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect
        x="4"
        y="17"
        width="16"
        height="3"
        rx="1.2"
        fill={YZ_COLORS.dieYachtShade}
        stroke={YZ_COLORS.inkDeep}
        strokeWidth="1.8"
      />
      <circle cx="5" cy="7.2" r="1.4" fill={YZ_COLORS.dieCream} stroke={YZ_COLORS.inkDeep} strokeWidth="1.4" />
      <circle cx="12" cy="5.2" r="1.6" fill={YZ_COLORS.dieCream} stroke={YZ_COLORS.inkDeep} strokeWidth="1.4" />
      <circle cx="19" cy="7.2" r="1.4" fill={YZ_COLORS.dieCream} stroke={YZ_COLORS.inkDeep} strokeWidth="1.4" />
      <circle cx="12" cy="14" r="1.5" fill={YZ_COLORS.dieHeldBg} />
    </svg>
  )
}

/** Crisp ivory four-point tabletop star SVG echoing the waiting-die botanical sparkle. */
function YachtStarIcon({ className = 'h-4 w-4 shrink-0' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
      data-testid="yacht-star-icon"
    >
      <path
        d="M12 2.5 L14.6 9.4 L21.5 12 L14.6 14.6 L12 21.5 L9.4 14.6 L2.5 12 L9.4 9.4 Z"
        fill={YZ_COLORS.dieCream}
        stroke={YZ_COLORS.inkDeep}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// -- a single hand-drawn garden die (HELD sits in a dedicated slot below) ----

function Die({
  index,
  value,
  ready,
  held,
  celebrating,
  disabled,
  rolling,
  onClick,
}: {
  index: number
  value: number
  ready: boolean
  held: boolean
  celebrating: boolean
  disabled: boolean
  rolling: boolean
  onClick: () => void
}) {
  const faceFill = celebrating
    ? YZ_COLORS.dieYachtBg
    : held
      ? YZ_COLORS.dieHeldBg
      : YZ_COLORS.dieCream
  const faceShade = celebrating
    ? YZ_COLORS.dieYachtShade
    : held
      ? YZ_COLORS.dieHeldShade
      : YZ_COLORS.dieCreamShade
  const faceStroke = celebrating
    ? YZ_COLORS.inkDeep
    : held
      ? YZ_COLORS.dieHeldBorder
      : YZ_COLORS.boardBorder
  const pipFill = held && !celebrating ? YZ_COLORS.dieHeldPip : YZ_COLORS.pipInk

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid="die"
      data-ready={ready}
      data-held={held}
      aria-pressed={held}
      aria-label={
        ready
          ? `Die ${index + 1}, waiting`
          : `Die showing ${value}${held ? ', held' : ''}`
      }
      className="group flex w-full flex-col items-center gap-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6d878] focus-visible:ring-offset-1 focus-visible:ring-offset-[#6d4423] disabled:cursor-default"
    >
      <span
        data-testid="die-face"
        className={`relative block aspect-square w-full transition-transform ${
          rolling ? 'yz-roll' : ''
        } ${!disabled ? 'group-hover:-translate-y-0.5 group-active:translate-y-0.5' : ''}`}
      >
        {ready ? (
          <svg
            viewBox="0 0 64 64"
            className="h-full w-full"
            aria-hidden="true"
            focusable="false"
          >
            <rect
              x="4"
              y="4"
              width="56"
              height="56"
              rx="12"
              fill={YZ_COLORS.dieReadyBg}
              stroke={YZ_COLORS.dieReadyBorder}
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
            {/* Botanical four-point seed sparkle — unmistakably waiting, never a 1-pip face */}
            <path
              d="M32 21 L35 29 L43 32 L35 35 L32 43 L29 35 L21 32 L29 29 Z"
              fill="none"
              stroke={YZ_COLORS.dieReadyBorder}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg
            viewBox="0 0 64 64"
            className="h-full w-full"
            aria-hidden="true"
            focusable="false"
          >
            {/* Bottom tactile lip */}
            <rect x="3" y="6" width="58" height="55" rx="12" fill={faceShade} />
            {/* Main die face */}
            <rect
              x="3"
              y="3"
              width="58"
              height="54"
              rx="12"
              fill={faceFill}
              stroke={faceStroke}
              strokeWidth={held || celebrating ? '3' : '2.2'}
            />
            {/* Subtle top bevel highlight */}
            {!held && (
              <path
                d="M14 8 H50"
                stroke={YZ_COLORS.dieCream}
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.7"
              />
            )}
            {(PIP_COORDS[value] ?? []).map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy - 1} r="5.5" fill={pipFill} />
            ))}
          </svg>
        )}
      </span>
      {/* Dedicated HELD slot outside die-face: 0 pip overlap, 0 layout shift */}
      <span
        data-testid="die-held-slot"
        className="flex h-4 w-full items-center justify-center"
      >
        {held && !ready && (
          <span
            className="inline-flex items-center rounded-full px-1.5 py-[1px] text-[0.625rem] font-extrabold leading-none tracking-wider"
            style={{
              backgroundColor: YZ_COLORS.heldBadgeBg,
              color: YZ_COLORS.heldBadgeInk,
              border: `1px solid ${YZ_COLORS.dieHeldBorder}`,
            }}
          >
            HELD
          </span>
        )}
      </span>
    </button>
  )
}

// -- one scorecard row -------------------------------------------------------

function ScoreRow({
  cat,
  used,
  value,
  preview,
  canScore,
  onScore,
}: {
  cat: Category
  used: boolean
  value: number | null
  preview: number | null
  canScore: boolean
  onScore: () => void
}) {
  const interactive = canScore && !used
  const positivePreview = preview !== null && preview > 0

  return (
    <button
      type="button"
      onClick={onScore}
      disabled={!interactive}
      data-testid="score-row"
      data-cat={cat}
      data-used={used}
      data-interactive={interactive}
      aria-label={`${CATEGORY_LABEL[cat]}${
        used ? `, scored ${value}` : preview != null ? `, would score ${preview}` : ''
      }`}
      className={`flex min-h-11 items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-left transition-colors ${
        interactive ? 'cursor-pointer hover:brightness-[0.98]' : 'cursor-default'
      }`}
      style={{
        borderColor: used
          ? YZ_COLORS.rowUsedBorder
          : interactive
            ? YZ_COLORS.rowOpenBorder
            : YZ_COLORS.rowWaitBorder,
        backgroundColor: used
          ? YZ_COLORS.rowUsedBg
          : interactive
            ? YZ_COLORS.rowOpenBg
            : YZ_COLORS.rowWaitBg,
        boxShadow: interactive ? `0 1px 0 ${YZ_COLORS.rowOpenShade}` : undefined,
      }}
    >
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-[0.82rem] font-bold leading-tight ${
            cat === 'yahtzee' ? 'tracking-wide' : ''
          }`}
          style={{ color: used ? YZ_COLORS.rowUsedInk : YZ_COLORS.inkDeep }}
        >
          {CATEGORY_LABEL[cat]}
        </span>
        <span
          className="block truncate text-[0.68rem] leading-tight"
          style={{ color: used ? YZ_COLORS.rowUsedInk : YZ_COLORS.inkSoft }}
        >
          {CATEGORY_HELP[cat]}
        </span>
      </span>
      <span
        data-testid="score-value"
        className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-sm font-extrabold tabular-nums"
        style={
          used
            ? { color: YZ_COLORS.inkDeep }
            : preview != null
              ? positivePreview
                ? {
                    color: YZ_COLORS.previewPosInk,
                    backgroundColor: YZ_COLORS.previewPosBg,
                    border: `1px solid ${YZ_COLORS.previewPosBorder}`,
                  }
                : {
                    color: YZ_COLORS.previewZeroInk,
                    backgroundColor: YZ_COLORS.previewZeroBg,
                  }
              : { color: YZ_COLORS.inkSoft }
        }
      >
        {used ? (
          <>
            <GardenGlyph name="check" className="h-3 w-3 shrink-0" />
            <span>{value}</span>
          </>
        ) : preview != null ? (
          preview
        ) : (
          '—'
        )}
      </span>
    </button>
  )
}

// -- the game ----------------------------------------------------------------

export function GameYahtzee({ storageKey }: { storageKey: string }) {
  const [state, setState] = useState<State | null>(null)
  const [best, setBest] = useState(0)
  const [prevBest, setPrevBest] = useState(0)
  const [rollingKey, setRollingKey] = useState(0) // bumps to retrigger the tumble
  const [yahtzeeFlash, setYahtzeeFlash] = useState<{ dice: number[]; bonus: boolean } | null>(null)
  const [scoreFloat, setScoreFloat] = useState<{ id: number; delta: number } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [peek, setPeek] = useState(false)

  const { play, warm, muted, toggleMuted } = useGameSound()
  const { reduced } = useReducedMotion()

  const stateRef = useRef<State | null>(null)
  const bestRef = useRef(0)
  const overRef = useRef(false)
  const floatSeqRef = useRef(0)
  const overlaysRef = useRef<HTMLDivElement>(null)
  const reopenRef = useRef<HTMLDivElement>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)
  const slug = storageKey.replace(/^best:/, '')

  useIdleWarm(warm, !muted && state !== null)

  useEffect(() => {
    bestRef.current = best
  }, [best])

  const commit = useCallback((next: State) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Bootstrap on the client only (never Date/random in render).
  useEffect(() => {
    const stored = Number(localStorage.getItem(storageKey))
    const loaded = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0
    bestRef.current = loaded
    setBest(loaded)
    overRef.current = false
    setYahtzeeFlash(null)
    setConfirmReset(false)
    setPeek(false)
    commit(createGame(freshSeed()))
  }, [storageKey, commit])

  const newGame = useCallback(() => {
    overRef.current = false
    setYahtzeeFlash(null)
    setScoreFloat(null)
    setConfirmReset(false)
    setPeek(false)
    commit(createGame(freshSeed()))
  }, [commit])

  const requestNewGame = useCallback(() => {
    const s = stateRef.current
    if (!s || s.status === 'over' || (s.turn === 0 && !s.rolled)) {
      newGame()
      return
    }
    setConfirmReset((prev) => !prev)
  }, [newGame])

  const persistFinal = useCallback(
    (finalState: State) => {
      const total = grandTotal(finalState)
      const stored = Number(localStorage.getItem(storageKey))
      const prev = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0
      if (total > prev) {
        try {
          localStorage.setItem(storageKey, String(total)) // PLAIN NUMBER — leaderboard-safe
        } catch {
          /* storage unavailable */
        }
        setBest(total)
      }
      recordFinish(slug)
    },
    [storageKey, slug],
  )

  const onRoll = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    setConfirmReset(false)
    setYahtzeeFlash(null)
    const next = rollDice(s)
    if (next === s) {
      play('error')
      return
    }
    commit(next)
    setRollingKey((k) => k + 1)
    play('move')
  }, [commit, play])

  const onHold = useCallback(
    (i: number) => {
      const s = stateRef.current
      if (!s) return
      setConfirmReset(false)
      const next = holdDie(s, i)
      if (next === s) return
      commit(next)
      play('flip')
    },
    [commit, play],
  )

  const onScore = useCallback(
    (cat: Category) => {
      const s = stateRef.current
      if (!s) return
      setConfirmReset(false)
      const wasYahtzee = isYahtzee(s.dice)
      const winningDice = s.dice.slice()
      const prevTotal = grandTotal(s)
      const next = scoreCategory(s, cat)
      if (next === s) {
        play('error')
        return
      }
      const delta = grandTotal(next) - prevTotal
      commit(next)

      const finished = next.status === 'over' && !overRef.current
      if (finished) {
        overRef.current = true
        setScoreFloat(null)
        setPrevBest(bestRef.current)
        play('win') // finishing all 13 turns is the finale
        persistFinal(next)
        return
      }
      if (wasYahtzee && (cat === 'yahtzee' || next.yahtzeeBonus > s.yahtzeeBonus)) {
        setScoreFloat(null)
        setYahtzeeFlash({ dice: winningDice, bonus: next.yahtzeeBonus > s.yahtzeeBonus })
        play('win')
      } else {
        if (!reduced && delta > 0) {
          setScoreFloat({ id: ++floatSeqRef.current, delta })
        }
        play('match')
      }
    },
    [commit, play, persistFinal, reduced],
  )

  // Clear the YAHTZEE! banner shortly after it flashes.
  useEffect(() => {
    if (!yahtzeeFlash) return
    const id = setTimeout(() => setYahtzeeFlash(null), 1600)
    return () => clearTimeout(id)
  }, [yahtzeeFlash])

  // Safety cleanup for the in-board score float so it never lingers if animation is interrupted.
  useEffect(() => {
    if (!scoreFloat) return
    const id = setTimeout(() => setScoreFloat(null), 750)
    return () => clearTimeout(id)
  }, [scoreFloat])

  const viewScorecard = useCallback(() => {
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

  useEffect(() => {
    if (!confirmReset) return
    const onWinKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setConfirmReset(false)
      }
    }
    window.addEventListener('keydown', onWinKeyDown)
    return () => window.removeEventListener('keydown', onWinKeyDown)
  }, [confirmReset])

  // Keyboard: Space/Enter = roll (board itself only), 1-5 toggle hold, N = new game (2-tap when in progress), Escape = cancel/peek.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        if (confirmReset) {
          e.preventDefault()
          setConfirmReset(false)
        } else if (stateRef.current?.status === 'over' && !peek) {
          e.preventDefault()
          viewScorecard()
        }
        return
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (e.target instanceof Element && e.target !== e.currentTarget && e.target.closest('button, a')) {
          return
        }
        e.preventDefault()
        onRoll()
      } else if (e.key >= '1' && e.key <= '5') {
        e.preventDefault()
        onHold(Number(e.key) - 1)
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        requestNewGame()
      }
    },
    [confirmReset, onHold, onRoll, peek, requestNewGame, viewScorecard],
  )

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-112 select-none">
        <div
          className="h-96 rounded-xl border-2"
          style={{ backgroundColor: YZ_COLORS.boardBg, borderColor: YZ_COLORS.boardBorder }}
          data-testid="yahtzee-board"
        />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const over = state.status === 'over'
  const total = grandTotal(state)
  const upper = upperTotal(state)
  const lower = LOWER_CATEGORIES.reduce((a, c) => a + (state.scores[c] ?? 0), 0)
  const bonus = upperBonus(state)
  const remaining = upperRemaining(state)
  const progress = upperBonusProgress(upper)
  const pace = upperPace(state)
  const best_ = over ? Math.max(best, total) : best
  const isNewBest = over && total > 0 && (prevBest === 0 || total > prevBest)

  // Preview map — only meaningful once the player has rolled this turn.
  const preview = (cat: Category): number | null =>
    state.rolled ? categoryScore(cat, state.dice) : null

  const canScore = state.rolled && !over
  const celebrating = yahtzeeFlash !== null
  const displayedDice = celebrating ? yahtzeeFlash.dice : state.dice
  const diceReady = !state.rolled && !over && !celebrating

  const hintText = over
    ? `Final (${total} pts) — Play again or review.`
    : celebrating
      ? yahtzeeFlash.bonus
        ? `Yacht bonus +100! Turn ${state.turn + 1}/13 up next.`
        : `Yacht! +50 banked — Turn ${state.turn + 1}/13 up next.`
      : !state.rolled
        ? `Turn ${state.turn + 1}/13 — press ROLL to throw all 5 dice.`
        : state.rollsLeft > 0
          ? 'Tap dice to HOLD, then ROLL — or tap a row to score.'
          : 'No rolls left — tap any open row to bank your dice.'

  const rollLabel = !state.rolled
    ? 'ROLL'
    : state.rollsLeft > 0
      ? `ROLL (${state.rollsLeft} left)`
      : 'No rolls left'

  const paceLabel =
    bonus > 0
      ? '+35'
      : pace === null
        ? null
        : pace > 0
          ? `+${pace}`
          : pace === 0
            ? 'par'
            : `${pace}`

  return (
    <GameShell
      stats={[
        { label: 'Total', value: total, testId: 'score', float: false },
        { label: 'Best', value: best_, testId: 'best' },
        { label: 'Turn', value: `${Math.min(state.turn + (over ? 0 : 1), 13)}/13`, testId: 'turn' },
      ]}
      onNewGame={requestNewGame}
      newGameLabel="New game"
      newGameVariant="ghost"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={<span data-testid="yz-hint" className="block leading-tight">{hintText}</span>}
      maxWidthClassName="max-w-112"
      compactHeader
    >
      {confirmReset && !over && (
        <div
          role="alert"
          data-testid="yz-reset-confirm"
          className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-sm shadow-garden-button"
          style={{
            backgroundColor: YZ_COLORS.boardBg,
            borderColor: YZ_COLORS.boardBorder,
            color: YZ_COLORS.ink,
          }}
        >
          <span className="font-bold">Start a new scorecard?</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={newGame}
              className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold"
              style={{ backgroundColor: YZ_COLORS.dangerBg, color: YZ_COLORS.dangerInk }}
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold"
              style={{
                borderColor: YZ_COLORS.boardBorder,
                color: YZ_COLORS.ink,
                backgroundColor: YZ_COLORS.rowOpenBg,
              }}
            >
              Keep playing
            </button>
          </div>
        </div>
      )}

      <div
        role="group"
        aria-label="Yacht Dice board"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={() => warm()}
        className="relative overflow-hidden rounded-2xl border-2 p-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{
          backgroundColor: YZ_COLORS.boardBg,
          borderColor: YZ_COLORS.boardBorder,
          boxShadow: `0 4px 0 ${YZ_COLORS.boardShadow}`,
        }}
        data-testid="yahtzee-board"
        data-yz-board="garden"
      >
        {/* Scoped dice-tumble keyframe (self-contained; disabled under reduced-motion). */}
        <style>{`
          @keyframes yz-tumble {
            0%   { transform: translateY(0) rotate(0deg) scale(1); }
            30%  { transform: translateY(-8px) rotate(140deg) scale(1.06); }
            60%  { transform: translateY(-3px) rotate(280deg) scale(1.03); }
            100% { transform: translateY(0) rotate(360deg) scale(1); }
          }
          .yz-roll { animation: yz-tumble 0.38s cubic-bezier(0.3, 0.8, 0.4, 1); }
          @media (prefers-reduced-motion: reduce) { .yz-roll { animation: none; } }
        `}</style>

        {/* Warm wooden dice tray */}
        <div
          className="grid grid-cols-5 gap-1.5 rounded-xl border-2 px-2 pb-1 pt-2 sm:gap-2 sm:px-2.5"
          style={{
            backgroundColor: YZ_COLORS.trayBg,
            borderColor: YZ_COLORS.trayBorder,
            boxShadow: `inset 0 2px 0 ${YZ_COLORS.trayHighlight}`,
          }}
          data-testid="dice-tray"
          data-yacht-celebrate={celebrating ? 'true' : undefined}
        >
          {displayedDice.map((value, i) => (
            <Die
              key={`${rollingKey}-${i}`}
              index={i}
              value={value}
              ready={diceReady}
              held={celebrating ? false : state.held[i]}
              celebrating={celebrating}
              disabled={!state.rolled || over || state.rollsLeft <= 0}
              rolling={!reduced && !celebrating && !state.held[i] && state.rolled}
              onClick={() => onHold(i)}
            />
          ))}
        </div>

        {/* Roll action bar (also hosts non-overlapping cozy YACHT! celebration banner & safe in-board score float) */}
        <div className="relative mt-2 flex min-h-11 items-center justify-center gap-3">
          {celebrating ? (
            <div
              role="status"
              data-testid="yacht-banner"
              className="anim-overlay-in inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-4 py-1.5 text-base font-extrabold tracking-wide"
              style={{
                backgroundColor: YZ_COLORS.dieYachtBg,
                borderColor: YZ_COLORS.inkDeep,
                color: YZ_COLORS.inkDeep,
                boxShadow: `0 3px 0 ${YZ_COLORS.boardShadow}`,
              }}
            >
              <YachtCrownIcon className="h-5 w-5 shrink-0" />
              <span>{yahtzeeFlash.bonus ? 'YACHT BONUS! +100' : 'YACHT! +50'}</span>
              <YachtStarIcon className="h-4 w-4 shrink-0" />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={onRoll}
                disabled={state.rollsLeft <= 0 || over}
                className="btn-press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 px-5 py-2 text-base font-extrabold transition-transform disabled:cursor-default disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                style={{
                  backgroundColor: YZ_COLORS.rollBtnBg,
                  borderColor: YZ_COLORS.boardBorder,
                  color: YZ_COLORS.inkDeep,
                  boxShadow:
                    state.rollsLeft <= 0 || over ? undefined : `0 3px 0 ${YZ_COLORS.boardBorder}`,
                }}
              >
                <RollDieIcon />
                <span>{rollLabel}</span>
              </button>
              <span
                className="flex items-center gap-1.5"
                aria-hidden="true"
                data-testid="rolls-left"
              >
                {Array.from({ length: MAX_ROLLS }, (_, i) => {
                  const used = i >= state.rollsLeft
                  return (
                    <span
                      key={i}
                      className="h-3 w-3 rounded-full border"
                      style={{
                        backgroundColor: used ? YZ_COLORS.rollDotUsed : YZ_COLORS.rollDotActive,
                        borderColor: YZ_COLORS.boardBorder,
                      }}
                    />
                  )
                })}
              </span>
              {scoreFloat && !reduced && !over && (
                <span
                  key={scoreFloat.id}
                  aria-hidden="true"
                  data-testid="yz-score-float"
                  onAnimationEnd={() =>
                    setScoreFloat((cur) => (cur?.id === scoreFloat.id ? null : cur))
                  }
                  className="anim-float pointer-events-none absolute right-1 top-2 rounded-full border px-2 py-0.5 text-xs font-extrabold tabular-nums"
                  style={{
                    backgroundColor: YZ_COLORS.previewPosBg,
                    borderColor: YZ_COLORS.previewPosBorder,
                    color: YZ_COLORS.previewPosInk,
                  }}
                >
                  +{scoreFloat.delta}
                </span>
              )}
            </>
          )}
        </div>

        {/* Scorecard: Upper (bonus card + 6 rows = 7) | Lower (7 rows) */}
        <div className="mt-2 grid grid-cols-2 gap-x-2" data-testid="scorecard">
          {/* Upper */}
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between px-0.5">
              <span
                className="text-[0.7rem] font-extrabold uppercase tracking-wider"
                style={{ color: YZ_COLORS.inkDeep }}
              >
                Upper
              </span>
              <span className="text-[0.7rem] font-bold tabular-nums" style={{ color: YZ_COLORS.inkSoft }}>
                {upper}/{UPPER_BONUS_THRESHOLD}
                {paceLabel ? ` (${paceLabel})` : ''}
              </span>
            </div>

            {/* Upper 63 bonus progress card — placed right at top of Upper section for high visibility */}
            <div
              className="flex min-h-11 flex-col justify-center gap-1 rounded-lg border px-2 py-1"
              style={{
                borderColor:
                  bonus > 0 ? YZ_COLORS.bonusEarnedBorder : YZ_COLORS.rowOpenBorder,
                backgroundColor:
                  bonus > 0 ? YZ_COLORS.bonusEarnedBg : YZ_COLORS.rowWaitBg,
                color: bonus > 0 ? YZ_COLORS.previewPosInk : YZ_COLORS.inkDeep,
              }}
              data-testid="upper-bonus"
            >
              <div className="flex items-center justify-between gap-1 text-[0.7rem] font-bold leading-none">
                <span className="truncate">+{UPPER_BONUS} at {UPPER_BONUS_THRESHOLD}</span>
                <span className="shrink-0 tabular-nums">
                  {bonus > 0 ? 'Earned!' : `${remaining} left`}
                </span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: YZ_COLORS.bonusTrack }}
                aria-hidden="true"
              >
                <div
                  data-testid="upper-bonus-bar"
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${progress}%`,
                    backgroundColor: YZ_COLORS.bonusFill,
                  }}
                />
              </div>
            </div>

            {UPPER_CATEGORIES.map((cat) => (
              <ScoreRow
                key={cat}
                cat={cat}
                used={state.scores[cat] !== null}
                value={state.scores[cat]}
                preview={preview(cat)}
                canScore={canScore}
                onScore={() => onScore(cat)}
              />
            ))}
          </div>

          {/* Lower */}
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between px-0.5">
              <span
                className="text-[0.7rem] font-extrabold uppercase tracking-wider"
                style={{ color: YZ_COLORS.inkDeep }}
              >
                Lower
              </span>
              {state.yahtzeeBonus > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 text-[0.7rem] font-extrabold"
                  style={{ color: YZ_COLORS.previewPosInk }}
                  data-testid="yahtzee-bonus"
                >
                  <YachtCrownIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>+{state.yahtzeeBonus}</span>
                </span>
              )}
            </div>
            {LOWER_CATEGORIES.map((cat) => (
              <ScoreRow
                key={cat}
                cat={cat}
                used={state.scores[cat] !== null}
                value={state.scores[cat]}
                preview={preview(cat)}
                canScore={canScore}
                onScore={() => onScore(cat)}
              />
            ))}
          </div>
        </div>

        {/* Peek wrapper keeps GameOverlay mounted so Confetti & next_show never re-fire */}
        <div ref={overlaysRef} hidden={peek}>
          <GameOverlay
            show={over}
            variant="win"
            tone="cozy"
            compact
            title={isNewBest ? 'New best!' : 'Final score'}
            testId="game-over"
          >
            <div className="flex flex-col items-center gap-1 text-sm">
              <p className="text-base font-extrabold" style={{ color: YZ_COLORS.inkDeep }}>
                Score {total}
              </p>
              <p className="text-xs font-semibold" style={{ color: YZ_COLORS.inkSoft }}>
                Upper {upper}
                {bonus > 0 ? ` (+${bonus})` : ''} · Lower {lower}
                {state.yahtzeeBonus > 0 ? ` · Yacht +${state.yahtzeeBonus}` : ''}
              </p>
              <p
                data-testid="yz-best-delta"
                className="text-xs font-bold"
                style={{ color: YZ_COLORS.ink }}
              >
                {bestDeltaLine(total, prevBest)}
              </p>
              <p
                data-testid="yz-next-goal"
                className="text-xs font-semibold"
                style={{ color: YZ_COLORS.inkSoft }}
              >
                {nextGoalLine(total, upper, bonus, prevBest)}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <GameButton onClick={newGame} className="min-h-11 px-4 py-2">
                Play again
              </GameButton>
              <GameButton
                variant="ghost"
                onClick={viewScorecard}
                className="min-h-11 border-2 px-3.5 py-2"
                style={{
                  borderColor: YZ_COLORS.boardBorder,
                  backgroundColor: YZ_COLORS.rowOpenBg,
                  color: YZ_COLORS.ink,
                }}
                data-testid="yz-view-scorecard"
              >
                View scorecard
              </GameButton>
            </div>
          </GameOverlay>
        </div>
      </div>

      {over && peek && (
        <div ref={reopenRef} className="mt-2 flex justify-center">
          <GameButton
            onClick={showResultAgain}
            className="min-h-11 px-4 py-2"
            data-testid="yz-show-result"
          >
            Show result
          </GameButton>
        </div>
      )}
    </GameShell>
  )
}
