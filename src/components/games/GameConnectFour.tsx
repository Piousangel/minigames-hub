'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  aiMove,
  COLS,
  dropDisc,
  isDraw,
  lowestEmptyRow,
  newGame,
  ROWS,
  winner,
  type Difficulty,
  type GameState,
  type Player,
} from '@/lib/games/connectfour/engine'
import {
  C4_COLORS,
  discCount,
  dropPitch,
  matchSummary,
  nextGoalLine,
  recordSummary,
  type Outcome,
} from '@/lib/games/connectfour/garden'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'

const DROP_MS = 440
const CPU_DELAY = 560
const CPU_DELAY_REDUCED = 220
const REVEAL_MS = 900

function buzz(pattern: number | number[], muted: boolean, reduced: boolean) {
  if (muted || reduced) return
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern)
    }
  } catch {
    // ignore unsupported or blocked vibration
  }
}

/** 비색각 구분 문양 SVG (카드 584 Ha): 플레이어(빨강) = 크림 4잎 꽃별+링, CPU(노랑) = 호두색 동심원+씨앗 점 */
function DiscMark({ player, size = 'board' }: { player: Player; size?: 'board' | 'swatch' }) {
  const cls = size === 'swatch' ? 'h-full w-full' : 'pointer-events-none h-[64%] w-[64%]'
  if (player === 'R') {
    return (
      <svg viewBox="0 0 24 24" className={cls} aria-hidden="true" data-c4-marker={size === 'board' ? 'player' : undefined}>
        <circle cx="12" cy="12" r="9.2" fill="none" stroke={C4_COLORS.redMark} strokeWidth="1.8" opacity="0.85" />
        <path
          d="M12 4.5 L14.4 9.6 L19.5 12 L14.4 14.4 L12 19.5 L9.6 14.4 L4.5 12 L9.6 9.6 Z"
          fill={C4_COLORS.redMark}
        />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className={cls} aria-hidden="true" data-c4-marker={size === 'board' ? 'cpu' : undefined}>
      <circle cx="12" cy="12" r="8.4" fill="none" stroke={C4_COLORS.yellowMark} strokeWidth="2.6" />
      <circle cx="12" cy="12" r="3.4" fill={C4_COLORS.yellowMark} />
    </svg>
  )
}

interface Record {
  w: number // player wins
  l: number // computer wins
  d: number // draws
}
const EMPTY_RECORD: Record = { w: 0, l: 0, d: 0 }

interface LastDrop {
  row: number
  col: number
  key: number
}

// Fall & win keyframes and overlay-goal-hint contrast override are component-scoped so globals.css stays untouched.
const BOARD_STYLE = `
[data-c4-root] [data-testid="overlay-goal-hint"] {
  color: ${C4_COLORS.overlayGoalInk};
}
@keyframes c4-drop {
  0%   { transform: translateY(var(--c4-fall)); }
  55%  { transform: translateY(0); }
  70%  { transform: translateY(-9%); }
  85%  { transform: translateY(3%); }
  100% { transform: translateY(0); }
}
@keyframes c4-win-glow {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.07); }
}
.c4-win-disc {
  animation: c4-win-glow 760ms ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .c4-win-disc {
    animation: none !important;
  }
}`

const cols = Array.from({ length: COLS }, (_, i) => i)
const rows = Array.from({ length: ROWS }, (_, i) => i)

export function GameConnectFour({ storageKey }: { storageKey: string }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<GameState | null>(null)
  const [record, setRecord] = useState<Record>(EMPTY_RECORD)
  const [difficulty, setDifficulty] = useState<Difficulty>('hard')
  const [thinking, setThinking] = useState(false)
  const [lastDrop, setLastDrop] = useState<LastDrop | null>(null)
  const [activeCol, setActiveCol] = useState<number | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [peek, setPeek] = useState(false)

  const { play, warm, muted, toggleMuted } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const stateRef = useRef<GameState | null>(null)
  const recordRef = useRef<Record>(EMPTY_RECORD)
  const difficultyRef = useRef<Difficulty>('hard')
  const mutedRef = useRef(false)
  const motionReducedRef = useRef(false)
  const thinkingRef = useRef(false)
  const dropKeyRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const colRefs = useRef<Array<HTMLButtonElement | null>>([])
  const overlaysRef = useRef<HTMLDivElement>(null)
  const reopenRef = useRef<HTMLDivElement>(null)
  const focusNextRef = useRef<'reopen' | 'overlay' | null>(null)
  const activeColRef = useRef<number | null>(null)
  const confirmResetRef = useRef(false)
  const overRef = useRef(false)
  const revealedRef = useRef(false)
  const peekRef = useRef(false)

  useEffect(() => {
    activeColRef.current = activeCol
  }, [activeCol])

  useEffect(() => {
    confirmResetRef.current = confirmReset
  }, [confirmReset])

  useEffect(() => {
    revealedRef.current = revealed
  }, [revealed])

  useEffect(() => {
    peekRef.current = peek
  }, [peek])

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    motionReducedRef.current = reduced
  }, [reduced])

  useIdleWarm(warm, !muted && state !== null)

  const commitState = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const bumpRecord = useCallback(
    (key: keyof Record) => {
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

  // Apply end-of-game side effects (sound + record). Returns true if terminal.
  const resolve = useCallback(
    (s: GameState): boolean => {
      const win = winner(s)
      if (win) {
        if (win.player === 'R') {
          play('win')
          buzz([18, 40, 28], mutedRef.current, motionReducedRef.current)
          bumpRecord('w')
        } else {
          play('lose')
          bumpRecord('l')
        }
      } else if (isDraw(s)) {
        play('match')
        buzz([12, 30, 12], mutedRef.current, motionReducedRef.current)
        bumpRecord('d')
      } else {
        return false
      }
      // 개인 기록: 완료 판수/승수 누적(무승부는 패로 집계) → 스탯 패널이 읽는다.
      recordResult(storageKey.replace(/^best:/, ''), { won: !!win && win.player === 'R' })
      return true
    },
    [bumpRecord, play, storageKey],
  )

  // Perform a single disc drop; returns whether it moved and whether it ended the game.
  const doDrop = useCallback(
    (col: number): { moved: boolean; over: boolean } => {
      const s = stateRef.current
      if (!s) return { moved: false, over: false }
      const row = lowestEmptyRow(s.board, col)
      const next = dropDisc(s, col)
      if (next === s) return { moved: false, over: false }
      if (s.current === 'R') {
        play('tick', { pitch: dropPitch(row) })
        buzz(10, mutedRef.current, reducedRef.current)
      } else {
        play('move')
      }
      setLastDrop({ row, col, key: ++dropKeyRef.current })
      commitState(next)
      return { moved: true, over: resolve(next) }
    },
    [commitState, play, reducedRef, resolve],
  )

  const scheduleCpu = useCallback(() => {
    clearTimer()
    const delay = reducedRef.current ? CPU_DELAY_REDUCED : CPU_DELAY
    timerRef.current = window.setTimeout(() => {
      const s = stateRef.current
      if (s && s.current === 'Y') {
        const col = aiMove(s, difficultyRef.current, Math.random)
        if (col >= 0) doDrop(col)
      }
      thinkingRef.current = false
      setThinking(false)
    }, delay)
  }, [clearTimer, doDrop, reducedRef])

  const onColumn = useCallback(
    (col: number) => {
      const s = stateRef.current
      if (!s || thinkingRef.current) return
      if (s.current !== 'R' || winner(s) || isDraw(s)) return
      setConfirmReset(false)
      const { moved, over } = doDrop(col)
      if (!moved || over) return
      thinkingRef.current = true
      setThinking(true)
      scheduleCpu()
    },
    [doDrop, scheduleCpu],
  )

  const restart = useCallback(() => {
    clearTimer()
    thinkingRef.current = false
    setThinking(false)
    setLastDrop(null)
    setConfirmReset(false)
    setRevealed(false)
    setPeek(false)
    commitState(newGame())
  }, [clearTimer, commitState])

  // Init on client + hydrate the wins record.
  useEffect(() => {
    restart()
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record>
        const loaded: Record = {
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
    return clearTimer
  }, [restart, storageKey, clearTimer])

  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  const win = state ? winner(state) : null
  const draw = state ? !win && isDraw(state) : false
  const over = !!win || draw
  overRef.current = over
  const movesPlayed = state ? discCount(state.board) : 0
  const winSet = new Set(win ? win.cells.map(([r, c]) => `${r},${c}`) : [])

  // 끝판 4목 확인 유예(카드 584 Hb): reduced-motion이면 즉시, 일반 모션이면 900ms 뒤 덮개 표시 + 언마운트 시 정리.
  useEffect(() => {
    if (!over) {
      setRevealed(false)
      setPeek(false)
      return
    }
    if (reducedRef.current) {
      setRevealed(true)
      return
    }
    const id = window.setTimeout(() => setRevealed(true), REVEAL_MS)
    return () => window.clearTimeout(id)
  }, [over, reducedRef])

  const viewBoard = useCallback(() => {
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
    else if (want === 'overlay') overlaysRef.current?.querySelector<HTMLElement>('[data-overlay-panel] button')?.focus()
  }, [peek])

  const handleNewGame = useCallback(() => {
    const s = stateRef.current
    const ended = !!s && (!!winner(s) || isDraw(s))
    if (!s || ended || discCount(s.board) === 0) {
      restart()
      return
    }
    setConfirmReset((prev) => !prev)
  }, [restart])

  // 포커스 가드 전역 키보드 조작(Hc): 입력창(input/textarea/select/contentEditable)과
  // 외부 버튼/링크(난이도·New Game·Mute·덮개·링크 등)에 포커스가 있을 때는 Enter/화살표/숫자를 가로채지 않는다.
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return

      if (e.key === 'Escape') {
        if (confirmResetRef.current) {
          setConfirmReset(false)
          e.preventDefault()
        } else if (overRef.current && revealedRef.current && !peekRef.current) {
          viewBoard()
          e.preventDefault()
        }
        return
      }

      const colIdx = e.target instanceof HTMLButtonElement ? colRefs.current.indexOf(e.target) : -1
      const onOtherInteractive =
        colIdx === -1 && e.target instanceof Element && e.target.closest('button, a, [role="button"], summary') !== null
      if (onOtherInteractive) return
      if (overRef.current || confirmResetRef.current) return

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const delta = e.key === 'ArrowRight' ? 1 : -1
        const base = colIdx !== -1 ? colIdx : activeColRef.current
        const next = base === null ? Math.floor(COLS / 2) : (base + delta + COLS) % COLS
        activeColRef.current = next
        setActiveCol(next)
        colRefs.current[next]?.focus()
        e.preventDefault()
        return
      }

      if (e.key === 'Enter') {
        const targetCol = colIdx !== -1 ? colIdx : activeColRef.current
        if (targetCol !== null) {
          e.preventDefault()
          onColumn(targetCol)
        }
        return
      }

      if (/^[1-7]$/.test(e.key)) {
        const idx = Number(e.key) - 1
        activeColRef.current = idx
        setActiveCol(idx)
        colRefs.current[idx]?.focus()
        onColumn(idx)
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onColumn, viewBoard])

  const showResult = over && revealed
  const outcome: Outcome | null = !over ? null : win?.player === 'R' ? 'win' : draw ? 'draw' : 'lose'

  const hint = over
    ? !revealed
      ? win?.player === 'R'
        ? 'Four in a row! You win!'
        : draw
          ? 'Board full — draw.'
          : 'Computer lined up four.'
      : win?.player === 'R'
        ? 'You win! Start a new game.'
        : draw
          ? "It's a draw — the board is full."
          : 'Computer wins. Try again!'
    : thinking
      ? 'Computer is thinking…'
      : 'Your turn — tap a column or press 1–7 to drop.'

  const difficultyToggle = (
    <div
      className="flex rounded-xl border-2 p-0.5 text-sm"
      style={{ backgroundColor: C4_COLORS.controlTrack, borderColor: C4_COLORS.controlBorder }}
      role="group"
      aria-label="Difficulty"
    >
      {(['easy', 'hard'] as const).map((d) => {
        const active = difficulty === d
        return (
          <button
            key={d}
            type="button"
            onClick={(e) => {
              setDifficulty(d)
              if (e.detail > 0) e.currentTarget.blur()
            }}
            aria-pressed={active}
            className="btn-press inline-flex min-h-11 min-w-13 items-center justify-center rounded-lg px-2.5 font-bold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text sm:min-w-14 sm:px-3"
            style={
              active
                ? {
                    backgroundColor: C4_COLORS.cozyInk,
                    color: C4_COLORS.paperBg,
                    boxShadow: `0 2px 0 ${C4_COLORS.frameDark}`,
                  }
                : {
                    color: C4_COLORS.frameDark,
                  }
            }
          >
            {d}
          </button>
        )
      })}
    </div>
  )

  const playerActive = !over && !thinking
  const cpuActive = !over && thinking

  const controlsRow = (
    <div className="mb-2.5 flex items-center justify-between gap-2 text-sm" data-testid="c4-controls">
      <div className="flex items-center gap-1.5" data-testid="c4-legend">
        <span
          data-c4-turn={playerActive ? 'active' : 'idle'}
          className="inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 transition-colors"
          style={{
            backgroundColor: playerActive ? C4_COLORS.badgeActiveBg : C4_COLORS.badgeIdleBg,
            borderColor: playerActive ? C4_COLORS.frameBorder : C4_COLORS.controlBorder,
            color: playerActive ? C4_COLORS.frameDark : C4_COLORS.cozyInk,
            boxShadow: playerActive ? `0 2px 0 ${C4_COLORS.frameDark}` : undefined,
          }}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full p-[2px]"
            style={{ backgroundColor: C4_COLORS.red, boxShadow: `0 0 0 1px ${C4_COLORS.frameDark}` }}
          >
            <DiscMark player="R" size="swatch" />
          </span>
          <span className={playerActive ? 'font-extrabold' : 'font-semibold'}>You</span>
        </span>
        <span
          data-c4-turn={cpuActive ? 'active' : 'idle'}
          className="inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 transition-colors"
          style={{
            backgroundColor: cpuActive ? C4_COLORS.badgeActiveBg : C4_COLORS.badgeIdleBg,
            borderColor: cpuActive ? C4_COLORS.frameBorder : C4_COLORS.controlBorder,
            color: cpuActive ? C4_COLORS.frameDark : C4_COLORS.cozyInk,
            boxShadow: cpuActive ? `0 2px 0 ${C4_COLORS.frameDark}` : undefined,
          }}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full p-[2px]"
            style={{ backgroundColor: C4_COLORS.yellow, boxShadow: `0 0 0 1px ${C4_COLORS.frameDark}` }}
          >
            <DiscMark player="Y" size="swatch" />
          </span>
          <span className={cpuActive ? 'font-extrabold' : 'font-semibold'}>CPU</span>
        </span>
      </div>
      {difficultyToggle}
    </div>
  )

  if (!state) {
    return (
      <div data-c4-root="">
        <GameShell
          stats={[
            { label: 'Wins', value: 0 },
            { label: 'Losses', value: 0 },
            { label: 'Draws', value: 0 },
          ]}
          onNewGame={handleNewGame}
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          hint="Your turn — tap a column or press 1–7 to drop."
          maxWidthClassName="max-w-[420px]"
          compactHeader
          readableLabels
        >
          {controlsRow}
          <div className="aspect-[7/6] w-full rounded-xl bg-surface" data-testid="c4-loading" />
        </GameShell>
      </div>
    )
  }

  const resultDetails = outcome && (
    <>
      <p data-testid="c4-summary" className="text-sm font-bold" style={{ color: C4_COLORS.cozyInk }}>
        {matchSummary(movesPlayed, difficulty)} · {recordSummary(record)}
      </p>
      <p
        data-testid={outcome === 'draw' ? 'c4-draw-copy' : 'c4-next-goal'}
        data-c4-variant={outcome}
        className="text-sm font-semibold"
        style={{ color: C4_COLORS.cozyInkSoft }}
      >
        {nextGoalLine(outcome, difficulty, record)}
      </p>
    </>
  )

  const overlayActions = (primaryLabel: string) => (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <GameButton onClick={restart} className="min-h-11 px-4 py-2">
        {primaryLabel}
      </GameButton>
      <GameButton
        variant="ghost"
        onClick={viewBoard}
        className="min-h-11 border-2 px-4 py-2 hover:bg-white"
        style={{
          borderColor: C4_COLORS.cozyInk,
          backgroundColor: C4_COLORS.badgeIdleBg,
          color: C4_COLORS.cozyInk,
        }}
        data-testid="c4-view-board"
      >
        View board
      </GameButton>
    </div>
  )

  return (
    <div data-c4-root="">
      <GameShell
        stats={[
          { label: 'Wins', value: record.w, testId: 'c4-wins', float: 'above' },
          { label: 'Losses', value: record.l },
          { label: 'Draws', value: record.d },
        ]}
        onNewGame={handleNewGame}
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
        maxWidthClassName="max-w-[420px]"
        compactHeader
        readableLabels
      >
        <style>{BOARD_STYLE}</style>
        {controlsRow}
        {confirmReset && !over && (
          <div
            role="alert"
            data-testid="c4-reset-confirm"
            className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-sm shadow-garden-button"
            style={{
              backgroundColor: C4_COLORS.cozySurface,
              borderColor: C4_COLORS.cozyInk,
              color: C4_COLORS.cozyInk,
            }}
          >
            <span className="font-bold">New game?</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={restart}
                className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                style={{ backgroundColor: C4_COLORS.red, color: C4_COLORS.redMark }}
              >
                Reset board
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="btn-press inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border-2 px-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-coral-text"
                style={{ borderColor: C4_COLORS.cozyInk, color: C4_COLORS.cozyInk, backgroundColor: C4_COLORS.paperBg }}
              >
                Keep playing
              </button>
            </div>
          </div>
        )}
        <div
          className="anim-board-in relative select-none"
          data-testid="c4-board"
          data-c4-board="garden"
          onPointerDown={() => warm()}
        >
          {/* 크림 종이 판 위 정원 꿀참나무 보드(카드 584): 열당 1개 버튼(360px에서도 폭 ≥44px), 빈 구멍 대비 7.00:1 */}
          <div
            className="grid grid-cols-7 gap-[2px] rounded-2xl border-2 p-[2px]"
            style={{
              background: `linear-gradient(180deg, ${C4_COLORS.frameTop} 0%, ${C4_COLORS.frame} 55%, ${C4_COLORS.frameBottom} 100%)`,
              borderColor: C4_COLORS.frameBorder,
              boxShadow: `0 0 0 1px ${C4_COLORS.frameBorder}, 0 5px 0 ${C4_COLORS.frameDark}, inset 0 2px 0 ${C4_COLORS.frameHighlight}`,
            }}
          >
            {cols.map((c) => {
              const landingRow = lowestEmptyRow(state.board, c)
              const colDisabled = over || thinking || state.current !== 'R' || landingRow === -1
              const isActive = activeCol === c && !colDisabled
              return (
                <button
                  key={c}
                  ref={(el) => {
                    colRefs.current[c] = el
                  }}
                  type="button"
                  onClick={() => onColumn(c)}
                  onPointerEnter={() => setActiveCol(c)}
                  onPointerLeave={() => setActiveCol((cur) => (cur === c ? null : cur))}
                  onFocus={() => setActiveCol(c)}
                  onBlur={() => setActiveCol((cur) => (cur === c ? null : cur))}
                  disabled={colDisabled}
                  aria-label={`Drop a disc in column ${c + 1}`}
                  className="group flex min-h-11 flex-col rounded-lg transition-colors motion-safe:active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink-deep disabled:cursor-default"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-5 items-center justify-center text-sm font-bold leading-none transition-colors"
                  >
                    <span
                      className="inline-flex h-4 w-5 items-center justify-center rounded-full transition-colors"
                      style={
                        isActive
                          ? { backgroundColor: C4_COLORS.arrowActiveBg, color: C4_COLORS.redMark }
                          : { color: C4_COLORS.arrowIdle, opacity: colDisabled ? 0.28 : 0.85 }
                      }
                    >
                      ▼
                    </span>
                  </span>
                  {rows.map((r) => {
                    const cell = state.board[r][c]
                    const isWin = winSet.has(`${r},${c}`)
                    const isLast = !!lastDrop && lastDrop.row === r && lastDrop.col === c
                    const isDropped = isLast && !reduced
                    const isPreview = isActive && cell === null && r === landingRow
                    const dimNonWin = over && !!win && !isWin
                    return (
                      <div key={r} className="p-[2px]">
                        <div
                          className="relative aspect-square rounded-full transition-colors"
                          style={{
                            backgroundColor: isActive ? C4_COLORS.holeHover : C4_COLORS.hole,
                            boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.65)',
                          }}
                        >
                          {isPreview && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-[10%] rounded-full border-2 border-dashed"
                              style={{ borderColor: C4_COLORS.redMark, opacity: 0.85 }}
                            />
                          )}
                          {cell && (
                            <div
                              key={isDropped ? lastDrop.key : `${cell}`}
                              data-c4-disc={cell}
                              data-c4-win={isWin ? 'true' : undefined}
                              data-c4-last={isLast ? 'true' : undefined}
                              className={`absolute inset-[8%] flex items-center justify-center rounded-full ${
                                isWin ? `${reduced ? '' : 'c4-win-disc '}z-10` : ''
                              }`}
                              style={{
                                backgroundColor: cell === 'R' ? C4_COLORS.red : C4_COLORS.yellow,
                                opacity: dimNonWin ? 0.72 : 1,
                                boxShadow: [
                                  cell === 'R'
                                    ? `inset 0 -3px 0 ${C4_COLORS.redShade}, 0 2px 3px rgba(0,0,0,0.45)`
                                    : `inset 0 -3px 0 ${C4_COLORS.yellowShade}, 0 2px 3px rgba(0,0,0,0.45)`,
                                  isWin
                                    ? `0 0 0 2px ${C4_COLORS.ringDark}, 0 0 0 4.5px ${C4_COLORS.ringLight}`
                                    : isLast
                                      ? `0 0 0 1.5px ${C4_COLORS.ringDark}, 0 0 0 3.5px ${C4_COLORS.ringLight}`
                                      : '',
                                ]
                                  .filter(Boolean)
                                  .join(', '),
                                ...(isDropped
                                  ? ({
                                      animation: `c4-drop ${DROP_MS}ms cubic-bezier(0.34,1.2,0.64,1) both`,
                                      '--c4-fall': `-${(r + 1) * 118}%`,
                                    } as React.CSSProperties)
                                  : undefined),
                              }}
                            >
                              <DiscMark player={cell} />
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </button>
              )
            })}
          </div>

          {/* 접기(peek) 시 감싸개만 hidden — GameOverlay의 판당 1회 효과(Confetti·next_show) 중복 방지 */}
          <div ref={overlaysRef} hidden={peek}>
            <GameOverlay show={showResult && win?.player === 'R'} variant="win" tone="cozy" compact title="You win!" testId="c4-result-win">
              {resultDetails}
              {overlayActions('New Game')}
            </GameOverlay>

            <GameOverlay show={showResult && win?.player === 'Y'} variant="lose" tone="cozy" compact title="Computer wins" testId="c4-result-lose">
              {resultDetails}
              {overlayActions('Try again')}
            </GameOverlay>

            <GameOverlay show={showResult && draw} variant="draw" tone="cozy" compact title="Draw" testId="c4-result-draw">
              {resultDetails}
              {overlayActions('New Game')}
            </GameOverlay>
          </div>
        </div>
        {showResult && peek && (
          <div ref={reopenRef} className="mt-2 flex justify-center">
            <GameButton onClick={showResultAgain} className="min-h-11 px-4 py-2" data-testid="c4-show-result">
              Show result
            </GameButton>
          </div>
        )}
      </GameShell>
    </div>
  )
}
