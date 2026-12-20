'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  aiMove,
  applyMove,
  counts,
  flipsFor,
  legalMoves,
  legalMovesFor,
  newGame,
  pass,
  SIZE,
  winner,
  type Color,
  type Coord,
  type Difficulty,
  type GameState,
} from '@/lib/games/reversi/engine'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { compareLine, discTotal, marginLine, marginOf, outcomeOf, recordLine, RV_COLORS, tallyAt } from '@/lib/games/reversi/garden'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

// Player is dark ('D') and moves first; the computer is light ('L').
const PLAYER: Color = 'D'
const CPU: Color = 'L'

const CPU_DELAY = 620
const CPU_DELAY_REDUCED = 220
const PASS_DELAY = 900
const PASS_DELAY_REDUCED = 300
// 끝난 판 디스크 세기(카드 786): 행 우선으로 한 알씩 세어 TALLY_MS 안에 끝내고, TALLY_HOLD 동안 최종 숫자를 보여 준 뒤 결과 덮개.
// 합계 1.3초(수락 기준 ≥600ms). reduced-motion이면 연출 0, 바로 결과.
const TALLY_MS = 900
const TALLY_HOLD = 400
const TALLY_TICK = 30
// 놓기·뒤집기 애니메이션 길이(아래 rv-place·rv-flip). 카드 786: 마지막 수는 이 애니메이션이 끝난 뒤에 세기 시작.
const PLACE_MS = 260
const FLIP_MS = 320
// 결과 덮개 버튼 줄(카드 786): 'View board'를 주 버튼 옆에 둔다 — 세로로 쌓으면 390에서 상자가 판보다 커져
// 판 상자가 약 45px 늘고 아래 Play next가 밀렸다. 좁으면 줄바꿈(연패 제안 'Try Medium'이 붙은 판).
const RESULT_BUTTONS = 'flex flex-wrap items-center justify-center gap-2'

interface WinRecord {
  w: number // player wins
  l: number // computer wins
  d: number // draws (ties)
}
const EMPTY_RECORD: WinRecord = { w: 0, l: 0, d: 0 }

// Per-cell flip metadata so we can animate the flanked discs turning over. `key`
// re-triggers the CSS animation; `delay` staggers a ripple out from the drop.
interface FlipInfo {
  color: Color
  delay: number
}

// Component-scoped keyframes — globals.css stays untouched.
const RV_STYLE = `
@keyframes rv-place {
  0%   { transform: scale(0.2); opacity: 0; }
  55%  { transform: scale(1.18); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes rv-flip {
  0%   { transform: rotateY(0deg); }
  50%  { transform: rotateY(90deg); }
  100% { transform: rotateY(180deg); }
}
@keyframes rv-dot {
  0%   { transform: translate(-50%, -50%) scale(0.4); opacity: 0.15; }
  100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
}`

const keyOf = (r: number, c: number): string => `${r},${c}`
const isCorner = (r: number, c: number): boolean => (r === 0 || r === SIZE - 1) && (c === 0 || c === SIZE - 1)

const rows = Array.from({ length: SIZE }, (_, i) => i)
const cols = Array.from({ length: SIZE }, (_, i) => i)

const LEVELS: readonly Difficulty[] = ['easy', 'medium', 'hard']

/** 한 단계 쉬운 난이도(Easy면 없음) — 연패 뒤 결과 덮개 제안(#696). */
export function easierOf(d: Difficulty): Difficulty | null {
  const i = LEVELS.indexOf(d)
  return i > 0 ? LEVELS[i - 1] : null
}

/** 같은 난이도 연패 수(이 탭 메모리만, 저장 0). 이기거나 비기면 0, 난이도가 바뀌면 다시 1부터. */
export interface LossStreak {
  diff: Difficulty
  n: number
}
export function nextStreak(prev: LossStreak, diff: Difficulty, lost: boolean): LossStreak {
  if (!lost) return { diff, n: 0 }
  return { diff, n: prev.diff === diff ? prev.n + 1 : 1 }
}
/** 같은 난이도로 2연패 이상이면 한 단계 쉬운 난이도를 권한다. */
export const suggestionFor = (s: LossStreak): Difficulty | null => (s.n >= 2 ? easierOf(s.diff) : null)

const cap = (d: Difficulty): string => d[0].toUpperCase() + d.slice(1)

function discLabel(color: Color): string {
  return color === PLAYER ? 'your dark disc' : 'computer light disc'
}

export function GameReversi({ storageKey }: { storageKey: string }) {
  // SSR-safe: no board until the client mounts.
  const [state, setState] = useState<GameState | null>(null)
  const [record, setRecord] = useState<WinRecord>(EMPTY_RECORD)
  const [difficulty, setDifficulty] = useState<Difficulty>('hard')
  const [thinking, setThinking] = useState(false)
  const [passNote, setPassNote] = useState<string | null>(null)
  // Discs flipped by the most recent move, keyed by cell (for the flip anim).
  const [flips, setFlips] = useState<Map<string, FlipInfo>>(new Map())
  // The cell most recently placed (for the pop-in animation).
  const [placed, setPlaced] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [animKey, setAnimKey] = useState(0)
  // 지난 판 디스크 차(이 탭 메모리만, 저장 0) — 결과 덮개의 '지난 판 대비' 줄.
  const [prevMargin, setPrevMargin] = useState<number | null>(null)
  // 연패 뒤 '한 단계 쉽게' 제안(#696) — 탭 메모리만, 새 저장 키 0.
  const [suggest, setSuggest] = useState<Difficulty | null>(null)
  // 카드 786 끝난 판 복기: 세기 연출 중 센 디스크 수(null = 연출 없음) · 결과 덮개를 띄웠는지 · 덮개를 접었는지.
  const [tallyN, setTallyN] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [peek, setPeek] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const stateRef = useRef<GameState | null>(null)
  const recordRef = useRef<WinRecord>(EMPTY_RECORD)
  const difficultyRef = useRef<Difficulty>('hard')
  const busyRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const lastMarginRef = useRef<number | null>(null)
  const streakRef = useRef<LossStreak>({ diff: 'hard', n: 0 })
  const tallyTimerRef = useRef<number | null>(null)
  // 카드 786: 마지막 수 애니메이션이 끝나는 시각(Date.now 기준)과 그때까지 세기 시작을 미루는 타이머
  const animEndRef = useRef(0)
  const tallyDelayRef = useRef<number | null>(null)
  // 카드 786: 덮개 접기/열기로 누른 버튼이 사라질 때 포커스를 옮길 곳(덮개 감싸개·Show result 줄)
  const overlaysRef = useRef<HTMLDivElement>(null)
  const reopenRef = useRef<HTMLDivElement>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearTally = useCallback(() => {
    if (tallyDelayRef.current !== null) {
      window.clearTimeout(tallyDelayRef.current)
      tallyDelayRef.current = null
    }
    if (tallyTimerRef.current !== null) {
      window.clearInterval(tallyTimerRef.current)
      tallyTimerRef.current = null
    }
  }, [])

  // 끝난 판 디스크 세기 → 결과 덮개(카드 786). 기록·소리·집계는 resolve가 마지막 수에 바로 한다 — 연출은 보이는 것만.
  // 세기는 마지막 수의 놓기·뒤집기가 끝난 뒤에 시작한다(같은 렌더에서 세면 마지막 포획이 애니메이션 없이 바뀌었다).
  const startTally = useCallback(
    (s: GameState) => {
      clearTally()
      setPeek(false)
      setTallyN(null)
      if (reducedRef.current) {
        setRevealed(true)
        return
      }
      setRevealed(false)
      const total = discTotal(s.board)
      const begin = () => {
        tallyDelayRef.current = null
        // 마지막 수 애니메이션 표시는 여기서 지운다 — 남겨 두면 세기가 끝나 흐림이 풀릴 때 같은 애니메이션이 다시 돈다.
        setFlips(new Map())
        setPlaced(null)
        setTallyN(0)
        const started = Date.now()
        let elapsed = 0
        tallyTimerRef.current = window.setInterval(() => {
          elapsed = Math.max(elapsed + TALLY_TICK, Date.now() - started)
          setTallyN(Math.min(total, Math.round((total * elapsed) / TALLY_MS)))
          if (elapsed >= TALLY_MS + TALLY_HOLD) {
            clearTally()
            setTallyN(null)
            setRevealed(true)
          }
        }, TALLY_TICK)
      }
      const wait = animEndRef.current - Date.now()
      if (wait > 0) tallyDelayRef.current = window.setTimeout(begin, wait)
      else begin()
    },
    [clearTally, reducedRef],
  )

  const bumpRecord = useCallback(
    (key: keyof WinRecord) => {
      const next = { ...recordRef.current, [key]: recordRef.current[key] + 1 }
      recordRef.current = next
      setRecord(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // ignore storage failures (private mode, quota)
      }
    },
    [storageKey],
  )

  // End-of-game side effects (sound + record). Returns true if terminal.
  const resolve = useCallback(
    (s: GameState): boolean => {
      const win = winner(s)
      if (win === null) return false
      if (win === PLAYER) {
        play('win')
        bumpRecord('w')
      } else if (win === CPU) {
        play('lose')
        bumpRecord('l')
      } else {
        play('flip')
        bumpRecord('d')
      }
      const c = counts(s.board)
      const margin = marginOf(c.D, c.L)
      setPrevMargin(lastMarginRef.current)
      lastMarginRef.current = margin
      sendHit('reversi', `rv_end_${difficultyRef.current}_${outcomeOf(margin)}`)
      streakRef.current = nextStreak(streakRef.current, difficultyRef.current, win === CPU)
      const offer = suggestionFor(streakRef.current)
      setSuggest(offer)
      if (offer) sendHit('reversi', 'rv_suggest_show')
      // 개인 기록: 완료 판수/승수 누적(무승부는 패로 집계) → 스탯 패널이 읽는다.
      recordResult(storageKey.replace(/^best:/, ''), { won: win === PLAYER })
      busyRef.current = false
      setThinking(false)
      startTally(s)
      return true
    },
    [bumpRecord, play, startTally, storageKey],
  )

  // Register the flip animation for a move's flipped discs + the placed disc.
  const animateMove = useCallback((prev: GameState, cell: Coord, flipped: Coord[]) => {
    const [pr, pc] = cell
    const map = new Map<string, FlipInfo>()
    let last = PLACE_MS
    for (const [fr, fc] of flipped) {
      const dist = Math.max(Math.abs(fr - pr), Math.abs(fc - pc))
      map.set(keyOf(fr, fc), { color: prev.turn, delay: dist * 55 })
      last = Math.max(last, dist * 55 + FLIP_MS)
    }
    animEndRef.current = Date.now() + last
    setFlips(map)
    setPlaced(keyOf(pr, pc))
    setAnimKey((k) => k + 1)
  }, [])

  // Whether `color` can move on the given state's board.
  const canMove = useCallback((s: GameState, color: Color): boolean => legalMovesFor(s.board, color).length > 0, [])

  // Advance the game after a disc was placed: resolve end, run the CPU, or pass.
  const advance = useCallback(
    (s: GameState) => {
      if (resolve(s)) return

      if (s.turn === CPU) {
        if (!canMove(s, CPU)) {
          // Computer must pass — bounce straight back to the player.
          setPassNote('Computer has no move — pass')
          const passed = pass(s)
          commit(passed)
          busyRef.current = false
          setThinking(false)
          return
        }
        busyRef.current = true
        setThinking(true)
        const delay = reducedRef.current ? CPU_DELAY_REDUCED : CPU_DELAY
        clearTimer()
        timerRef.current = window.setTimeout(() => {
          const cur = stateRef.current
          if (!cur || cur.turn !== CPU) return
          const cell = aiMove(cur, difficultyRef.current, Math.random)
          if (cell) {
            const flipped = flipsFor(cur.board, CPU, cell)
            const next = applyMove(cur, cell)
            animateMove(cur, cell, flipped)
            play('move')
            if (flipped.length) play('flip')
            commit(next)
            setThinking(false)
            advance(next)
          } else {
            busyRef.current = false
            setThinking(false)
          }
        }, delay)
        return
      }

      // Player's turn — if the player is stuck, auto-pass to the computer.
      if (!canMove(s, PLAYER)) {
        setPassNote('You have no move — pass')
        busyRef.current = true
        const delay = reducedRef.current ? PASS_DELAY_REDUCED : PASS_DELAY
        clearTimer()
        timerRef.current = window.setTimeout(() => {
          const passed = pass(s)
          commit(passed)
          advance(passed)
        }, delay)
        return
      }
      busyRef.current = false
    },
    [animateMove, canMove, clearTimer, commit, play, reducedRef, resolve],
  )

  const onCell = useCallback(
    (r: number, c: number) => {
      const s = stateRef.current
      if (!s || busyRef.current || s.turn !== PLAYER || winner(s) !== null) return
      const flipped = flipsFor(s.board, PLAYER, [r, c])
      if (flipped.length === 0) {
        play('error')
        return
      }
      setPassNote(null)
      const next = applyMove(s, [r, c])
      animateMove(s, [r, c], flipped)
      play('move')
      if (flipped.length) play('flip')
      commit(next)
      advance(next)
    },
    [advance, animateMove, commit, play],
  )

  const restart = useCallback(() => {
    clearTimer()
    clearTally()
    setTallyN(null)
    setRevealed(false)
    setPeek(false)
    busyRef.current = false
    setThinking(false)
    setPassNote(null)
    setSuggest(null)
    setFlips(new Map())
    setPlaced(null)
    commit(newGame())
  }, [clearTally, clearTimer, commit])

  // Init on client + hydrate the wins record.
  useEffect(() => {
    restart()
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WinRecord>
        const loaded: WinRecord = {
          w: Number(parsed.w) || 0,
          l: Number(parsed.l) || 0,
          d: Number(parsed.d) || 0,
        }
        recordRef.current = loaded
        setRecord(loaded)
      }
    } catch {
      // ignore malformed storage
    }
    return () => {
      clearTimer()
      clearTally()
    }
  }, [restart, storageKey, clearTimer, clearTally])

  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  // ── Derived render data ──────────────────────────────────────────────────
  const win = state ? winner(state) : null
  const over = win !== null
  const discs = state ? counts(state.board) : { D: 0, L: 0 }
  const majorityColor: Color | null = discs.D === discs.L ? null : discs.D > discs.L ? 'D' : 'L'

  const legalKeys = useMemo(() => {
    if (!state || over || state.turn !== PLAYER) return new Set<string>()
    const set = new Set<string>()
    for (const [r, c] of legalMoves(state)) set.add(keyOf(r, c))
    return set
  }, [state, over])

  // 카드 786: ending = 마지막 수부터 결과 덮개까지(애니메이션 마무리 + 세기), counting = 그중 판 위 세기
  const ending = over && !revealed
  const counting = over && tallyN !== null
  const tally = counting && state ? tallyAt(state.board, tallyN) : null
  // 결과 덮개는 한 판에 한 번 켜고 끝까지 둔다 — 접기(peek)는 감싸개만 hidden(아래 덮개 감싸개 주석)
  const showResult = over && revealed
  // 스크린리더용 한 줄(상시 마운트 role=status): 세는 중 한 번, 최종 숫자 한 번. 30ms마다 바뀌는 알약 숫자는 낭독하지 않는다.
  const liveMsg = !ending
    ? ''
    : tally && tallyN === discs.D + discs.L
      ? `Final count: You ${tally.D}, CPU ${tally.L}`
      : 'Counting discs…'

  const hint = ending
    ? 'Counting discs…'
    : over
    ? win === PLAYER
      ? 'You win! Start a new game.'
      : win === CPU
        ? 'Computer wins. Try again!'
        : "It's a tie! Start a new game."
    : thinking
      ? 'Computer is thinking…'
      : passNote
        ? passNote
        : state && state.turn === PLAYER
          ? "Your turn — tap a highlighted square to trap and flip the computer's discs. Most discs at the end wins."
          : 'Waiting…'

  const pickDifficulty = (d: Difficulty) => {
    setDifficulty(d)
    sendHit('reversi', `rv_diff_${d}`)
  }

  // 제안 버튼: 그 난이도로 바로 새 판(ref도 즉시 — 첫 CPU 수부터 새 난이도).
  const takeSuggestion = (d: Difficulty) => {
    difficultyRef.current = d
    setDifficulty(d)
    sendHit('reversi', 'rv_suggest_take')
    sendHit('reversi', `rv_diff_${d}`)
    restart()
  }

  // 카드 786 결과 덮개 접기 — 끝난 판 64칸을 다시 본다(공용 GameOverlay는 그대로). 누른 버튼이 사라지므로
  // 접으면 'Show result'로, 다시 열면 덮개의 첫 버튼으로 포커스를 옮긴다(안 옮기면 BODY로 빠진다).
  const viewBoard = () => {
    focusNextRef.current = 'reopen'
    setPeek(true)
    sendHit('reversi', 'rv_view_board')
  }
  const showAgain = () => {
    focusNextRef.current = 'overlay'
    setPeek(false)
  }
  useEffect(() => {
    const want = focusNextRef.current
    focusNextRef.current = null
    if (want === 'reopen') reopenRef.current?.querySelector('button')?.focus()
    else if (want === 'overlay') overlaysRef.current?.querySelector<HTMLElement>('[data-overlay-panel] button')?.focus()
  }, [peek])

  // 칩 높이 44px(Hc) — 52×28이던 칩.
  const difficultyToggle = (
    <div className="flex rounded-lg bg-surface p-0.5 text-sm" role="group" aria-label="Difficulty">
      {LEVELS.map((d) => (
        <button
          key={d}
          onClick={() => pickDifficulty(d)}
          aria-pressed={difficulty === d}
          className={`btn-press inline-flex min-h-11 items-center rounded-md px-2.5 font-semibold capitalize ${
            difficulty === d ? 'bg-garden-sunflower text-garden-ink-deep shadow-garden-button' : 'text-fg-muted hover:text-fg'
          }`}
        >
          {d}
        </button>
      ))}
    </div>
  )

  // 난이도 줄: 도구줄(점수·소리·New Game) 밖 판 바로 위 — 44px 칩을 도구줄에 넣으면 390에서 소리 버튼에 가려졌다.
  const difficultyRow = (
    <div className="mb-2 flex items-center justify-center gap-2 text-sm text-fg-muted" data-testid="reversi-difficulty">
      <span className="font-semibold">Computer</span>
      {difficultyToggle}
    </div>
  )

  // 내 색 표시(#696): 글자 + 디스크 견본(색만으로 구분하지 않음) — 판 바로 위, 390 첫 화면 안.
  const swatch = (color: Color) => (
    <span
      aria-hidden="true"
      className="inline-block h-3.5 w-3.5 rounded-full align-[-2px]"
      style={
        color === PLAYER
          ? { backgroundColor: RV_COLORS.dark, boxShadow: `0 0 0 1px ${RV_COLORS.light}` }
          : { backgroundColor: RV_COLORS.light, boxShadow: `inset 0 -2px 0 ${RV_COLORS.lightShade}` }
      }
    />
  )
  const colorLegend = (
    <p className="mb-2 flex items-center justify-center gap-1.5 text-sm text-fg-muted" data-testid="reversi-colors">
      <span className="font-semibold text-fg">You</span> {swatch(PLAYER)} <span>dark</span>
      <span aria-hidden="true" className="px-1">
        ·
      </span>
      <span className="font-semibold text-fg">CPU</span> {swatch(CPU)} <span>light</span>
    </p>
  )

  const stats = [
    { label: 'Wins', value: record.w, testId: 'reversi-wins', float: true },
    { label: 'You', value: discs.D },
    { label: 'CPU', value: discs.L },
  ]

  if (!state) {
    return (
      <GameShell
        stats={[{ label: 'Wins', value: 0 }]}
        onNewGame={restart}
        newGameDisabled
        muted={muted}
        onToggleMute={toggleMuted}
        hint="Tap a highlighted square to trap and flip the computer's discs. Most discs at the end wins."
        maxWidthClassName="max-w-md"
        compactHeader
      >
        {difficultyRow}
        {colorLegend}
        <div className="aspect-square w-full rounded-xl bg-surface" data-testid="reversi-loading" />
      </GameShell>
    )
  }

  const reduced = reducedRef.current

  // 결과 덮개 공통 줄(Ha): 이번 판 디스크 수·차 / 지난 판 대비(이 탭의 둘째 판부터) / 누적 전적(읽기만)
  const margin = marginOf(discs.D, discs.L)
  const compare = over ? compareLine(prevMargin, margin) : null
  const resultLines = (
    <>
      <p data-testid="reversi-margin" className="text-base font-bold">
        {discs.D}–{discs.L} · {marginLine(margin)}
      </p>
      {compare && (
        <p data-testid="reversi-compare" className="text-sm font-semibold text-neon-amber">
          {compare}
        </p>
      )}
      <p data-testid="reversi-record" className="text-sm text-fg-muted">
        {recordLine(record)}
      </p>
    </>
  )

  return (
    <GameShell
      stats={stats}
      onNewGame={restart}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-md"
      // 두 자리 점수에서 CPU 칩이 둘째 줄로 밀리던 도구줄을 한 줄·고정 높이로(Hc, 기존 opt-in)
      compactHeader
    >
      <style>{RV_STYLE}</style>
      {difficultyRow}
      {colorLegend}
      <div className="anim-board-in relative select-none">
        <div
          data-testid="reversi-board"
          role="grid"
          aria-label="Reversi board"
          data-rv-board="garden"
          data-rv-counting={counting ? 'true' : undefined}
          className="grid aspect-square w-full grid-cols-8 gap-[2px] overflow-hidden rounded-xl border-[4px] p-[2px] shadow-garden-button"
          style={{ backgroundColor: RV_COLORS.bed, borderColor: RV_COLORS.frame }}
        >
          {(() => {
            // 세기 연출: 행 우선 순서로 디스크마다 번호를 매겨, 아직 안 센 디스크는 흐리게(센 순간 또렷해진다).
            let order = 0
            return rows.map((r) =>
            cols.map((c) => {
              const k = keyOf(r, c)
              const cell = state.board[r][c]
              const isLegal = legalKeys.has(k)
              const flip = flips.get(k)
              const justPlaced = placed === k && !reduced
              // 끝판 다수 쪽 디스크: 해바라기 테두리(정원 판은 번지는 빛 대신 단단한 선)
              const glow = over && revealed && !!cell && majorityColor === cell
              const idx = cell ? order++ : -1
              const uncounted = counting && cell !== null && idx >= (tallyN ?? 0)

              const label = cell
                ? `Row ${r + 1}, column ${c + 1}, ${discLabel(cell)}`
                : `Row ${r + 1}, column ${c + 1}, empty${isLegal ? ' — play here' : ''}`

              const clickable = isLegal && !over && state.turn === PLAYER && !thinking

              // Disc colour classes. During a flip we start on the OLD colour
              // (opposite of the new) and rotate to reveal the new face.
              // 밤흙 디스크(플레이어)·크림 디스크(컴퓨터) — 단색 면 + 아래로 떨어지는 그림자(정원 규칙: 블러·글로우 0)
              const discStyle = (color: Color): React.CSSProperties =>
                color === PLAYER
                  ? { backgroundColor: RV_COLORS.dark, boxShadow: `0 2px 0 ${RV_COLORS.bed}` }
                  : { backgroundColor: RV_COLORS.light, boxShadow: `inset 0 -3px 0 ${RV_COLORS.lightShade}, 0 2px 0 ${RV_COLORS.bed}` }

              return (
                <button
                  key={k}
                  role="gridcell"
                  aria-label={label}
                  disabled={!clickable}
                  onClick={() => onCell(r, c)}
                  style={{
                    backgroundColor:
                      clickable && hoverKey === k ? RV_COLORS.cellHover : (r + c) % 2 === 1 ? RV_COLORS.cellAlt : RV_COLORS.cell,
                  }}
                  onPointerEnter={clickable ? () => setHoverKey(k) : undefined}
                  onPointerLeave={clickable ? () => setHoverKey(null) : undefined}
                  className={`relative flex aspect-square w-full items-center justify-center transition-colors disabled:cursor-default ${
                    clickable ? 'cursor-pointer' : ''
                  } focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-garden-sunflower`}
                >
                  {isLegal && !cell && (
                    <span
                      aria-hidden="true"
                      data-rv-dot
                      className="pointer-events-none absolute left-1/2 top-1/2 h-1/4 w-1/4 rounded-full"
                      style={
                        reduced
                          ? { backgroundColor: RV_COLORS.dot, transform: 'translate(-50%,-50%)' }
                          : { backgroundColor: RV_COLORS.dot, animation: 'rv-dot 200ms ease-out both' }
                      }
                    />
                  )}
                  {cell && (
                    <span
                      key={flip && !reduced ? `flip-${animKey}` : justPlaced ? `place-${animKey}` : 'static'}
                      aria-hidden="true"
                      data-rv-disc={cell === PLAYER ? 'dark' : 'light'}
                      className={`absolute inset-[12%] rounded-full transition-[opacity,transform] duration-150 ${glow ? 'ring-2 ring-garden-sunflower' : ''}`}
                      style={{
                        ...discStyle(cell),
                        ...(uncounted ? { opacity: 0.35, transform: 'scale(0.86)' } : {}),
                        // 세기가 시작되면 flips·placed를 비우므로(startTally) 놓기·뒤집기 애니메이션이 '안 센 디스크' 흐림과 겹치지 않는다
                        ...(flip && !reduced
                          ? ({
                              animation: `rv-flip ${FLIP_MS}ms ease-in-out ${flip.delay}ms both`,
                              transformStyle: 'preserve-3d',
                            } as React.CSSProperties)
                          : justPlaced
                            ? { animation: `rv-place ${PLACE_MS}ms cubic-bezier(0.34,1.2,0.64,1) both` }
                            : {}),
                      }}
                    />
                  )}
                  {isCorner(r, c) && !cell && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-garden-sunflower/40" />
                  )}
                </button>
              )
            }),
            )
          })()}
        </div>

        {/* 낭독은 아래 role=status 한 줄이 맡는다 — 알약 숫자는 0.9초에 30번 바뀌어 aria-live면 낭독이 줄줄이 이어졌다 */}
        {tally && (
          <div
            data-testid="reversi-tally"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 z-10 mx-auto flex w-max -translate-y-1/2 items-center gap-3 rounded-full border-2 px-4 py-2 text-lg font-extrabold tabular-nums shadow-garden-button"
            style={{ backgroundColor: RV_COLORS.light, borderColor: RV_COLORS.bed, color: RV_COLORS.bed }}
          >
            {([PLAYER, CPU] as const).map((color, i) => (
              <span key={color} className="flex items-center gap-1.5">
                {i > 0 && (
                  <span aria-hidden="true" className="pr-1.5">
                    ·
                  </span>
                )}
                {/* 크림 알약 위 크림 디스크가 묻히지 않게 흙색 테두리 */}
                <span
                  aria-hidden="true"
                  className="inline-block h-4 w-4 rounded-full"
                  style={{ backgroundColor: color === PLAYER ? RV_COLORS.dark : RV_COLORS.light, boxShadow: `0 0 0 1.5px ${RV_COLORS.bed}` }}
                />
                {color === PLAYER ? `You ${tally.D}` : `CPU ${tally.L}`}
              </span>
            ))}
          </div>
        )}

        <p role="status" className="sr-only" data-testid="reversi-status">
          {liveMsg}
        </p>

        {/* 카드 786: 접어도 덮개를 언마운트하지 않고(show는 켠 채) 이 감싸개만 hidden — 공용 GameOverlay의 '판마다 1회'
            (next_show 집계·승리 Confetti·점수 제출 칸 상태)가 다시 열 때 되풀이되지 않는다. 감싸개는 position이 없어
            덮개 자리(offsetParent)는 그대로 판 상자이고, 숨은 동안 덮개 상자 높이가 0이라 판 최소 높이도 원래대로 돌아간다. */}
        <div ref={overlaysRef} hidden={peek}>
          <GameOverlay show={showResult && win === PLAYER} variant="win" title="You win!" testId="reversi-result-win">
            {resultLines}
            <div className={RESULT_BUTTONS}>
              <GameButton onClick={restart} className="px-4 py-2">
                New Game
              </GameButton>
              <GameButton variant="ghost" onClick={viewBoard} className="px-4 py-2" data-testid="reversi-view-board">
                View board
              </GameButton>
            </div>
          </GameOverlay>

          <GameOverlay show={showResult && win === CPU} variant="lose" title="Computer wins" testId="reversi-result-lose">
            {resultLines}
            <div className={RESULT_BUTTONS}>
              <GameButton onClick={restart} className="px-4 py-2">
                Try again
              </GameButton>
              {suggest && (
                <GameButton variant="ghost" onClick={() => takeSuggestion(suggest)} className="px-4 py-2" data-testid="reversi-suggest">
                  Try {cap(suggest)}
                </GameButton>
              )}
              <GameButton variant="ghost" onClick={viewBoard} className="px-4 py-2" data-testid="reversi-view-board">
                View board
              </GameButton>
            </div>
          </GameOverlay>

          <GameOverlay show={showResult && win === 'tie'} variant="draw" title="It's a tie" testId="reversi-result-tie">
            {resultLines}
            <div className={RESULT_BUTTONS}>
              <GameButton onClick={restart} className="px-4 py-2">
                New Game
              </GameButton>
              <GameButton variant="ghost" onClick={viewBoard} className="px-4 py-2" data-testid="reversi-view-board">
                View board
              </GameButton>
            </div>
          </GameOverlay>
        </div>
      </div>
      {over && revealed && peek && (
        <div ref={reopenRef} className="mt-2 flex justify-center">
          <GameButton onClick={showAgain} className="px-4 py-2" data-testid="reversi-show-result">
            Show result · {discs.D}–{discs.L}
          </GameButton>
        </div>
      )}
    </GameShell>
  )
}
