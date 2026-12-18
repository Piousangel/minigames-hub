'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  aiMove,
  mulberry32,
  newGame,
  place,
  SIZE,
  type Difficulty,
  type Player,
  type State,
} from '@/lib/games/gomoku/engine'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import { LeaderboardStrip, ResultStrip } from './ResultStrip'
import {
  CLACK_PITCH,
  EDGE_UNITS,
  FEEL_MS,
  LINE_DELAY_MS,
  LINE_MS,
  PETAL_DELAY_MS,
  RESULT_DELAY_MS,
  SPARKLE_LAG_MS,
  boardUnits,
  dustBits,
  gridInsetPct,
  lineEnds,
  nearestPoint,
  stoneDelay,
} from './gomokuFeel'
import { BoardArt, PetalBurst, SPARKLE_PATH, STONE, WIN_LINE, stoneBackground, stoneShadow } from './gomokuArt'

type Mode = 'cpu' | 'two'

const CPU_DELAY = 360
const CPU_DELAY_REDUCED = 140

const cells = Array.from({ length: SIZE * SIZE }, (_, i) => i)
// 카드 828 2차: 판 그림 단위(줄 간격 1) — 돌·버튼·선·조준이 모두 같은 좌표로 놓인다
const UNITS = boardUnits(SIZE)
const GRID_INSET = `${gridInsetPct(SIZE)}%`
/** 돌 지름(줄 간격 대비) — 예전 78%. 이웃 돌 사이 틈 10%(390에서 2.4px) */
const STONE_PCT = 90

/** 방금 놓인 돌 연출(흙 고리·알갱이): 놓을 때만 켜고, 무르기·새 판이면 지운다(예전 돌에 다시 켜지지 않게) */
type PlacedFx = { i: number; moves: number; cpu: boolean }
/** 이미 돌이 있는 곳을 누른 반응(그 돌 흔들림 + 산호 고리) — n은 같은 돌을 다시 눌러도 연출을 새로 켜는 번호 */
type Nope = { i: number; n: number }
/** 누른 자리 기억을 click에서 쓰는 한도 — 그보다 오래된 누름(판 밖에서 뗌·길게 누름 뒤 합성 click)은 click 좌표로 */
const AIM_KEEP_MS = 2000

export function GameGomoku({ storageKey }: { storageKey: string }) {
  const slug = storageKey.replace(/^best:/, '')

  // SSR-safe: nothing until the client mounts.
  const [state, setState] = useState<State | null>(null)
  const [history, setHistory] = useState<State[]>([])
  const [mode, setMode] = useState<Mode>('cpu')
  const [playerColor, setPlayerColor] = useState<Player>(1) // human's stone in vs-CPU
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [wins, setWins] = useState(0)
  const [thinking, setThinking] = useState(false)
  // 판 번호 — 결과 창 예약 키가 판마다 다르게(새 판·모드·색 바꾸기면 예약을 버린다)
  const [round, setRound] = useState(0)
  // 카드 828 2차 손맛(화면 전용 — 판정·기록과 무관)
  const [placedFx, setPlacedFx] = useState<PlacedFx | null>(null)
  const [nope, setNope] = useState<Nope | null>(null)
  // 누르는 순간(pointerdown) 가장 가까운 교차점 — 손가락에 가려도 보이게 가로·세로 줄 + 반투명 돌. 뗄 때 그 자리에 놓는다
  const [aim, setAim] = useState<number | null>(null)
  const aimRef = useRef<{ i: number; t: number } | null>(null)
  const nopeN = useRef(0)
  const boardRef = useRef<HTMLDivElement>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()
  // 카드 828: 첫 수 프레임이 AudioContext 생성으로 82~93ms 멈췄다. 판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고, 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted && state !== null)

  const stateRef = useRef<State | null>(null)
  const historyRef = useRef<State[]>([])
  const modeRef = useRef<Mode>('cpu')
  const colorRef = useRef<Player>(1)
  const difficultyRef = useRef<Difficulty>('medium')
  const winsRef = useRef(0)
  const thinkingRef = useRef(false)
  const recordedRef = useRef(false)
  const seedRef = useRef(1)
  const timerRef = useRef<number | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const commit = useCallback((s: State, hist: State[]) => {
    stateRef.current = s
    historyRef.current = hist
    setState(s)
    setHistory(hist)
  }, [])

  const bumpWins = useCallback(() => {
    const next = winsRef.current + 1
    winsRef.current = next
    setWins(next)
    try {
      localStorage.setItem(storageKey, String(next))
    } catch {
      // ignore storage failures (private mode, quota)
    }
  }, [storageKey])

  // End-of-game side effects (sound + record), fired exactly once per game.
  const resolve = useCallback(
    (s: State) => {
      if (s.status === 'playing' || recordedRef.current) return
      recordedRef.current = true
      // 2-player is a local hot-seat game: one person can play both sides, so it
      // never feeds the vs-CPU Wins counter, best:<slug> (leaderboard) or stats.
      if (modeRef.current === 'two') {
        play(s.status === 'won' ? 'win' : 'lose')
        return
      }
      const humanWon = s.status === 'won' && s.winner === colorRef.current
      play(humanWon ? 'win' : 'lose')
      if (humanWon) bumpWins()
      recordResult(slug, { won: humanWon })
    },
    [bumpWins, play, slug],
  )

  // Apply a move to the live state. Returns the resulting state, or the same
  // reference if illegal (so callers can detect a no-op).
  const doPlace = useCallback(
    (index: number): State => {
      const s = stateRef.current
      if (!s) return newGame()
      const next = place(s, index)
      if (next === s) return s
      // 카드 828 2차: 둔탁한 'move' 위에 짧고 맑은 '딱'(공용 tick 배율) — 컴퓨터 돌은 조금 낮게
      const byCpu = modeRef.current === 'cpu' && s.turn !== colorRef.current
      play('move')
      play('tick', { pitch: byCpu ? CLACK_PITCH.cpu : CLACK_PITCH.me })
      setPlacedFx({ i: index, moves: next.moves, cpu: byCpu })
      const hist = [...historyRef.current, s]
      commit(next, hist)
      resolve(next)
      return next
    },
    [commit, play, resolve],
  )

  const scheduleCpu = useCallback(() => {
    clearTimer()
    const delay = reducedRef.current ? CPU_DELAY_REDUCED : CPU_DELAY
    timerRef.current = window.setTimeout(() => {
      const s = stateRef.current
      if (s && s.status === 'playing' && modeRef.current === 'cpu' && s.turn !== colorRef.current) {
        // Deterministic engine RNG, but varied per game/position via the seed.
        const rng = mulberry32((seedRef.current ^ Math.imul(s.moves + 1, 2654435761)) >>> 0)
        const move = aiMove(s, s.turn, difficultyRef.current, rng)
        if (move >= 0) doPlace(move)
      }
      thinkingRef.current = false
      setThinking(false)
    }, delay)
  }, [clearTimer, doPlace, reducedRef])

  const humanToMove = useCallback((): boolean => {
    const s = stateRef.current
    if (!s || s.status !== 'playing' || thinkingRef.current) return false
    return modeRef.current === 'two' || s.turn === colorRef.current
  }, [])

  const onCell = useCallback(
    (index: number) => {
      const s = stateRef.current
      if (!s || s.status !== 'playing') return
      if (!humanToMove()) return
      if (s.board[index] !== 0) {
        // 카드 828 2차: 놓을 수 없는 곳 — 그 돌이 흔들리고 낮은 'error'(판정·수 그대로)
        play('error')
        nopeN.current += 1
        setNope({ i: index, n: nopeN.current })
        return
      }
      const next = doPlace(index)
      if (next === s || next.status !== 'playing') return
      if (modeRef.current === 'cpu') {
        thinkingRef.current = true
        setThinking(true)
        scheduleCpu()
      }
    },
    [doPlace, humanToMove, play, scheduleCpu],
  )

  const restart = useCallback(() => {
    clearTimer()
    thinkingRef.current = false
    setThinking(false)
    recordedRef.current = false
    setRound((r) => r + 1)
    setPlacedFx(null)
    setNope(null)
    const fresh = newGame()
    commit(fresh, [])
    // If the human chose White in vs-CPU, the computer (Black) opens.
    if (modeRef.current === 'cpu' && colorRef.current === 2) {
      thinkingRef.current = true
      setThinking(true)
      scheduleCpu()
    }
  }, [clearTimer, commit, scheduleCpu])

  const undo = useCallback(() => {
    if (thinkingRef.current) return
    // A decided game is final: undoing it would let the same win be recorded
    // again (and again) by replaying the winning move.
    if (stateRef.current?.status !== 'playing') return
    const hist = historyRef.current
    if (hist.length === 0) return
    let steps = 1
    // In vs-CPU, take back the whole pair so it stays the human's turn.
    if (modeRef.current === 'cpu' && hist.length >= 2) steps = 2
    const target = hist.length - steps
    if (target < 0) return
    const prev = hist[target]
    commit(prev, hist.slice(0, target))
    setPlacedFx(null)
    setNope(null)
    clearTimer()
    thinkingRef.current = false
    setThinking(false)
  }, [clearTimer, commit])

  // Init on client + hydrate the wins counter.
  useEffect(() => {
    seedRef.current = (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1
    restart()
    try {
      const raw = localStorage.getItem(storageKey)
      const n = raw ? Number(raw) : 0
      if (Number.isFinite(n) && n >= 0) {
        winsRef.current = n
        setWins(n)
      }
    } catch {
      // ignore malformed storage
    }
    return clearTimer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep refs in sync.
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    colorRef.current = playerColor
  }, [playerColor])
  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  // Keyboard: N new, U undo, Esc.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      const k = e.key.toLowerCase()
      if (k === 'n') {
        e.preventDefault()
        restart()
      } else if (k === 'u') {
        e.preventDefault()
        undo()
      } else if (e.key === 'Escape') {
        ;(document.activeElement as HTMLElement | null)?.blur?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [restart, undo])

  const changeMode = (m: Mode) => {
    if (m === mode) return
    modeRef.current = m
    setMode(m)
    restart()
  }
  const changeColor = (c: Player) => {
    if (c === playerColor) return
    colorRef.current = c
    setPlayerColor(c)
    restart()
  }
  const changeDifficulty = (d: Difficulty) => {
    if (d === difficulty) return
    difficultyRef.current = d
    setDifficulty(d)
  }

  const winSet = useMemo(() => new Set(state?.winLine ?? []), [state])
  // 카드 828: 다섯 줄이 켜지고 선이 그어지는 장면을 먼저 보이고 결과 창은 그 뒤(움직임 줄이기면 짧게). 새 판이면 예약을 버린다.
  const reveal = useEndReveal(state && state.status !== 'playing' ? `${state.status}:${round}` : null, resultDelay(RESULT_DELAY_MS, reduced))

  // 카드 828 2차: 판 위 누름 — 마우스·터치는 좌표로 가장 가까운 교차점(나무 틀·여백 포함), 키보드는 초점 버튼(click detail 0)
  const pointAt = (clientX: number, clientY: number): number | null => {
    const el = boardRef.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    return nearestPoint(clientX - r.left, clientY - r.top, r.width, r.height, SIZE)
  }
  const onBoardPointerDown = (e: React.PointerEvent) => {
    if (!e.isPrimary) return // 두 번째 손가락은 조준을 바꾸지 않는다
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const i = pointAt(e.clientX, e.clientY)
    aimRef.current = i === null ? null : { i, t: e.timeStamp }
    const s = stateRef.current
    setAim(i !== null && s && humanToMove() && s.board[i] === 0 ? i : null)
  }
  const dropAim = () => setAim(null)
  const cancelAim = () => {
    aimRef.current = null
    setAim(null)
  }
  // 터치는 pointerleave가 click보다 먼저 와서 조준 기억을 남겨야 하고, 마우스는 판을 떠나면 그 누름을 버린다(돌아와 뗀 자리 기준)
  const onBoardPointerLeave = (e: React.PointerEvent) => (e.pointerType === 'mouse' ? cancelAim() : dropAim())
  const onBoardClick = (e: React.MouseEvent) => {
    if (e.detail === 0) return // 키보드(Enter·Space)·프로그램 click은 초점 버튼이 맡는다
    // 누른 순간 보인 자리(조준)에 놓는다 — 떼는 순간 손가락이 옆 칸으로 굴러도 같은 자리
    const held = aimRef.current
    const i = held && e.timeStamp - held.t < AIM_KEEP_MS ? held.i : pointAt(e.clientX, e.clientY)
    aimRef.current = null
    setAim(null)
    if (i !== null) onCell(i)
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <div className="flex rounded-lg bg-surface p-0.5 ring-1 ring-border" role="group" aria-label="Mode">
        {(['cpu', 'two'] as const).map((m) => (
          <button
            key={m}
            onClick={() => changeMode(m)}
            aria-pressed={mode === m}
            className={`btn-press rounded-md px-2 py-1 font-semibold ${
              mode === m ? 'bg-accent text-stone-900' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {m === 'cpu' ? 'vs CPU' : '2 Player'}
          </button>
        ))}
      </div>
      {mode === 'cpu' && (
        <>
          <div className="flex rounded-lg bg-surface p-0.5 ring-1 ring-border" role="group" aria-label="Your colour">
            {([1, 2] as const).map((c) => (
              <button
                key={c}
                onClick={() => changeColor(c)}
                aria-pressed={playerColor === c}
                className={`btn-press flex items-center gap-1 rounded-md px-2 py-1 font-semibold ${
                  playerColor === c ? 'bg-accent text-stone-900' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {/* 카드 828 2차: 색 이름 옆 작은 돌 — 판 위 돌과 같은 그림 */}
                <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: stoneBackground(c), boxShadow: stoneShadow(c) }} />
                {c === 1 ? 'Black' : 'White'}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg bg-surface p-0.5 ring-1 ring-border" role="group" aria-label="Difficulty">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                onClick={() => changeDifficulty(d)}
                aria-pressed={difficulty === d}
                className={`btn-press rounded-md px-2 py-1 font-semibold capitalize ${
                  difficulty === d ? 'bg-accent text-stone-900' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )

  // 카드 828 2차: 390에서 판을 좌우 8px씩 넓힌다(판 358 → 374px, 교차점 22.3 → 24.1px). 640px 이상은 그대로
  const seatClass = 'max-sm:-mx-2'
  // 카드 828: 1366×768에서 판 아래끝이 853이라 첫 화면 밖이었다 — 판 폭을 화면 높이에 맞춰 줄인다(비율 그대로)
  const boardBoxClass = 'relative mx-auto w-full max-w-[max(18rem,calc(100svh_-_22rem))]'
  const boardFrame = 'rounded-[10px] shadow-[0_0_0_2.5px_var(--garden-ink),0_5px_0_2.5px_var(--garden-ink-deep)]'

  if (!state) {
    return (
      <GameShell
        stats={[{ label: 'Wins', value: 0 }]}
        headerExtra={controls}
        onNewGame={restart}
        newGameDisabled
        muted={muted}
        onToggleMute={toggleMuted}
        hint="Get five in a row to win."
        maxWidthClassName="max-w-lg"
      >
        <div className={seatClass}>
          <div className={boardBoxClass}>
            <div className={`aspect-square w-full ${boardFrame}`} style={{ background: STONE_BED }} data-testid="gomoku-loading" />
          </div>
        </div>
      </GameShell>
    )
  }

  const over = state.status !== 'playing'
  const humanWon = state.status === 'won' && (mode === 'two' || state.winner === playerColor)
  const turnLabel = state.turn === 1 ? 'Black' : 'White'

  const hint = over
    ? state.status === 'draw'
      ? "It's a draw — the board is full."
      : mode === 'two'
        ? `${state.winner === 1 ? 'Black' : 'White'} wins!`
        : humanWon
          ? 'You win! Five in a row.'
          : 'Computer wins. Try again!'
    : thinking
      ? 'Computer is thinking…'
      : mode === 'two'
        ? `${turnLabel} to move — tap an intersection.`
        : `Your move (${playerColor === 1 ? 'Black' : 'White'}) — tap an intersection.`

  const canPlay = !over && (mode === 'two' || (state.turn === playerColor && !thinking))
  const shown = over && reveal.shown
  const winOrder = state.winLine ?? []
  const ends = state.status === 'won' && state.winLine ? lineEnds(state.winLine, SIZE) : null
  // 컴퓨터가 이긴 줄은 산호 선, 내 줄(2인용은 이긴 쪽)은 해바라기 — 짙은 잉크 띠 위라 흙·돌 어디서든 읽힌다
  const cpuWon = mode === 'cpu' && state.status === 'won' && !humanWon
  const lineColor = cpuWon ? WIN_LINE.cpu : WIN_LINE.mine
  const at = (k: number) => EDGE_UNITS + k
  // 결과 상자는 판 안에서 이긴 줄 반대쪽 반에(줄이 위 반이면 아래로) — 상자가 끝 장면을 가리지 않게
  const lineRow = winOrder.length ? winOrder.reduce((a, i) => a + Math.floor(i / SIZE), 0) / winOrder.length : SIZE
  const resultPeek = lineRow < (SIZE - 1) / 2 ? '46%' : '3%'
  const cpuColor: Player = playerColor === 1 ? 2 : 1
  const aimShown = aim !== null && canPlay && state.board[aim] === 0 ? aim : null

  return (
    <GameShell
      stats={[
        { label: 'Wins', value: wins, testId: 'gomoku-wins', float: true },
        { label: 'Moves', value: state.moves },
      ]}
      headerExtra={controls}
      onNewGame={restart}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-lg"
    >
      <div className={seatClass}>
      <div className={`anim-board-in ${boardBoxClass}`} onPointerDownCapture={() => warm()}>
        <div
          ref={boardRef}
          data-testid="gomoku-board"
          className={`relative mx-auto aspect-square w-full touch-manipulation select-none ${boardFrame}`}
          onPointerDown={onBoardPointerDown}
          onPointerUp={dropAim}
          onPointerCancel={cancelAim}
          onPointerLeave={onBoardPointerLeave}
          onClick={onBoardClick}
        >
          {/* 카드 828 2차: 꿀빛 나무 틀 + 흙 바닥 + 손으로 그은 고랑(gomokuArt) */}
          <BoardArt size={SIZE} />

          {/* Intersections — one button per cell, centred on the grid crossings. 판 틀·여백 누름은 판(onClick)이 가장 가까운 교차점으로 */}
          <div
            className="absolute grid"
            style={{
              inset: GRID_INSET,
              gridTemplateColumns: `repeat(${SIZE}, 1fr)`,
              gridTemplateRows: `repeat(${SIZE}, 1fr)`,
            }}
          >
            {cells.map((i) => {
              const stone = state.board[i]
              const isLast = state.last === i
              const isWin = winSet.has(i)
              const r = Math.floor(i / SIZE)
              const c = i % SIZE
              const k = isWin ? winOrder.indexOf(i) : -1
              const shaken = nope?.i === i
              const cpuStone = mode === 'cpu' && stone !== 0 && stone !== playerColor
              const fxHere = !reduced && placedFx?.i === i && state.board[i] !== 0
              return (
                <button
                  key={i}
                  // 마우스·터치(detail ≥ 1)는 판의 onClick이 좌표로 맡는다 — 여기서는 키보드만(두 번 두지 않게)
                  onClick={(e) => {
                    if (e.detail === 0) onCell(i)
                  }}
                  disabled={!canPlay}
                  // 카드 828 2차: 놓인 돌은 disabled 대신 aria-disabled — 누르면 흔들림·'error'(판정은 그대로 무시)
                  aria-disabled={stone !== 0 || undefined}
                  aria-label={`Row ${r + 1}, column ${c + 1}${
                    stone === 1 ? ', Black stone' : stone === 2 ? ', White stone' : ', empty'
                  }`}
                  className="group relative flex items-center justify-center focus:outline-none focus-visible:z-[7] focus-visible:ring-2 focus-visible:ring-[#fff3dc] disabled:cursor-default aria-disabled:cursor-default"
                >
                  {stone === 0 && canPlay && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute rounded-full opacity-0 transition-opacity duration-100 group-hover:opacity-50"
                      style={{ width: `${STONE_PCT}%`, height: `${STONE_PCT}%`, background: stoneBackground(state.turn) }}
                    />
                  )}
                  {/* 놓기 연출(흙 고리·알갱이) — 돌보다 앞 순서라 돌 밑에 깔린다(알갱이가 돌 가장자리 밑에서 튀어나옴) */}
                  {fxHere && (
                    <span key={`fx${placedFx!.moves}`} aria-hidden="true" data-fx={placedFx!.cpu ? 'cpu' : 'me'} className="pointer-events-none absolute inset-0">
                      <span
                        className="absolute left-1/2 top-1/2 rounded-full border-2 border-[#fff3dc]"
                        style={{ width: `${STONE_PCT}%`, height: `${STONE_PCT}%`, animation: `gm-ripple ${FEEL_MS.ripple}ms ease-out ${FEEL_MS.drop * 0.5}ms both` }}
                      />
                      {placedFx!.cpu && (
                        <span
                          className="absolute left-1/2 top-1/2 rounded-full border-2 border-[#fff3dc]"
                          style={{ width: `${STONE_PCT}%`, height: `${STONE_PCT}%`, animation: `gm-ripple ${FEEL_MS.ripple}ms ease-out ${FEEL_MS.drop * 0.5 + 130}ms both` }}
                        />
                      )}
                      {dustBits(placedFx!.moves).map((b, n) => (
                        <span
                          key={n}
                          className="absolute inset-0"
                          style={
                            {
                              '--sx': `${(b.sx * STONE_PCT).toFixed(1)}%`,
                              '--sy': `${(b.sy * STONE_PCT).toFixed(1)}%`,
                              '--tx': `${(b.dx * STONE_PCT).toFixed(1)}%`,
                              '--ty': `${(b.dy * STONE_PCT).toFixed(1)}%`,
                              animation: `gm-dust ${FEEL_MS.dust}ms cubic-bezier(0.2,0.6,0.4,1) ${FEEL_MS.drop * 0.5}ms both`,
                            } as React.CSSProperties
                          }
                        >
                          <span
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                            style={{ width: `${b.r * 2 * STONE_PCT}%`, height: `${b.r * 2 * STONE_PCT}%`, background: n % 2 ? '#5b3a1e' : '#e2bc8a' }}
                          />
                        </span>
                      ))}
                    </span>
                  )}
                  {stone !== 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                      // 놓인 돌을 누르면 좌우로 2px 흔들림 — 같은 돌을 다시 누르면 이름을 바꿔 새로 흔든다(돌을 다시 그리지 않음)
                      style={shaken && !reduced ? { animation: `gm-shake-${nope!.n % 2 ? 'a' : 'b'} ${FEEL_MS.shake}ms ease-in-out` } : undefined}
                    >
                      <span
                        data-testid="gomoku-stone"
                        data-color={stone === 1 ? 'black' : 'white'}
                        className={`relative rounded-full ${isWin ? 'z-[3]' : ''}`}
                        style={{
                          width: `${STONE_PCT}%`,
                          height: `${STONE_PCT}%`,
                          background: stoneBackground(stone as 1 | 2),
                          boxShadow: isWin
                            ? `${stoneShadow(stone as 1 | 2)}, 0 0 0 2.5px ${lineColor}, 0 0 0 3.5px ${WIN_LINE.under}`
                            : stoneShadow(stone as 1 | 2),
                          // 카드 828 2차: 놓이면 위에서 내려앉아 살짝 눌렸다 돌아온다(컴퓨터 돌은 더 높이서). 끝 장면: 줄 한쪽 끝부터 하나씩 커졌다 돌아온다
                          animation: reduced
                            ? undefined
                            : isWin
                              ? `gm-win 420ms ease-out ${stoneDelay(k)}ms both`
                              : `${cpuStone ? 'gm-drop-cpu' : 'gm-drop'} ${FEEL_MS.drop}ms cubic-bezier(0.3,0.7,0.4,1) both`,
                        }}
                      >
                        {/* 광택 */}
                        <span
                          className="absolute left-[17%] top-[11%] h-[27%] w-[40%] -rotate-[24deg] rounded-full"
                          style={{ background: stone === 1 ? 'rgba(255,248,234,0.3)' : 'rgba(255,255,255,0.95)' }}
                        />
                        {isLast && (
                          <span
                            key={state.moves}
                            data-testid="gomoku-last"
                            className="absolute left-1/2 top-1/2 h-[28%] w-[28%] rounded-full"
                            style={{
                              background: stone === 1 ? '#fff3dc' : '#5b3a1e',
                              transform: 'translate(-50%, -50%)',
                              animation: reduced ? undefined : `gm-mark ${FEEL_MS.mark}ms ease-out ${Math.round(FEEL_MS.drop * 0.6)}ms both`,
                            }}
                          />
                        )}
                      </span>
                    </span>
                  )}
                  {shaken && (
                    <span
                      key={`nope${nope!.n}`}
                      aria-hidden="true"
                      data-fx="nope"
                      className="pointer-events-none absolute z-[2] rounded-full border-[2.5px]"
                      style={{
                        width: `${STONE_PCT + 16}%`,
                        height: `${STONE_PCT + 16}%`,
                        borderColor: WIN_LINE.cpu,
                        boxShadow: `0 0 0 1px ${WIN_LINE.under}`,
                        animation: reduced ? `gm-still 420ms steps(1, end) both` : `gm-nope 420ms ease-out both`,
                      }}
                    />
                  )}
                  {isWin && !cpuWon && !reduced && (
                    <svg
                      aria-hidden="true"
                      data-fx="sparkle"
                      viewBox="-1 -1 2 2"
                      className="pointer-events-none absolute -right-[30%] -top-[34%] z-[5] h-[85%] w-[85%]"
                      style={{ animation: `gm-spark ${FEEL_MS.sparkle}ms ease-out ${stoneDelay(k) + SPARKLE_LAG_MS}ms both` }}
                    >
                      <path d={SPARKLE_PATH} fill={WIN_LINE.mine} stroke={WIN_LINE.under} strokeWidth="0.1" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>

          {/* 카드 828 2차: 누르는 동안 손가락에 가려도 보이게 — 가장 가까운 교차점의 가로·세로 줄 + 반투명 돌 */}
          {aimShown !== null && (
            <svg viewBox={`0 0 ${UNITS} ${UNITS}`} className="pointer-events-none absolute inset-0 z-[3] h-full w-full" aria-hidden="true" data-testid="gomoku-aim" data-point={aimShown}>
              <g stroke="#fff3dc" strokeWidth="0.08" strokeLinecap="round" opacity="0.85">
                <line x1={at(0)} y1={at(Math.floor(aimShown / SIZE))} x2={at(SIZE - 1)} y2={at(Math.floor(aimShown / SIZE))} />
                <line x1={at(aimShown % SIZE)} y1={at(0)} x2={at(aimShown % SIZE)} y2={at(SIZE - 1)} />
              </g>
              <circle
                cx={at(aimShown % SIZE)}
                cy={at(Math.floor(aimShown / SIZE))}
                r={STONE_PCT / 200}
                fill={state.turn === 1 ? STONE.black.body : STONE.white.body}
                opacity="0.7"
                stroke={WIN_LINE.under}
                strokeWidth="0.04"
              />
            </svg>
          )}

          {/* 카드 828 끝 장면: 이긴 줄 위로 선을 긋는다(돌 위에 — 아래에 그리면 돌에 가려 토막만 보인다).
              z-[4] = 이긴 돌(z-[3]) 위, 결과 창 덮개(z-10) 아래. 2차: 짙은 잉크 띠 + 해바라기(내 줄)·산호(컴퓨터 줄), 내가 이기면 꽃잎 */}
          {ends && (
            <svg viewBox={`0 0 ${UNITS} ${UNITS}`} className="pointer-events-none absolute inset-0 z-[4] h-full w-full" aria-hidden="true">
              {[
                { w: 0.36, color: WIN_LINE.under, testId: undefined },
                { w: 0.22, color: lineColor, testId: 'gomoku-win-line' },
              ].map((l) => (
                <line
                  key={l.w}
                  data-testid={l.testId}
                  x1={at(ends.x1)}
                  y1={at(ends.y1)}
                  x2={at(ends.x2)}
                  y2={at(ends.y2)}
                  pathLength={1}
                  stroke={l.color}
                  strokeWidth={l.w}
                  strokeLinecap="round"
                  strokeDasharray={1}
                  strokeDashoffset={reduced ? 0 : 1}
                  style={{ animation: reduced ? undefined : `gm-line ${LINE_MS}ms ease-out ${LINE_DELAY_MS}ms forwards` }}
                />
              ))}
              {!cpuWon && !reduced && (
                <PetalBurst cx={at((ends.x1 + ends.x2) / 2)} cy={at((ends.y1 + ends.y2) / 2)} delayMs={PETAL_DELAY_MS} durMs={FEEL_MS.petals} />
              )}
            </svg>
          )}

          {/* 카드 828 2차: 컴퓨터 차례(360ms) — 판 위 가장자리에 컴퓨터 돌이 까딱이는 '생각 중' 이름표(지연 값 그대로) */}
          {thinking && mode === 'cpu' && !over && (
            <div
              data-testid="gomoku-thinking"
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 z-[6] flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-2.5 text-[13px] font-bold leading-5 text-[var(--garden-ink)] shadow-[0_2px_0_var(--garden-ink-deep)]"
            >
              <span
                className="h-3.5 w-3.5 rounded-full"
                style={{ background: stoneBackground(cpuColor), boxShadow: stoneShadow(cpuColor), animation: reduced ? undefined : 'gm-bob 300ms ease-in-out infinite alternate' }}
              />
              Thinking…
            </div>
          )}
        </div>

        {/* 카드 828: 결과 창은 끝 장면(RESULT_DELAY_MS) 뒤에만, 뜬 뒤 잠깐은 누름을 삼킨다. 리더보드 제출 칸은 판 아래 줄로 옮겨
            상자가 판 안에 든다(예전: 이름 칸이 붙으면 상자 211 → 370px이라 390에서 판 자리가 358 → 394로 늘었다).
            2차: 크림 상자(cozy) + 이긴 줄 반대쪽 반에(peek) — 밤색 덮개 대신 판이 비쳐 보인다 */}
        <div {...armGuard(reveal.armed)}>
          <GameOverlay
            show={shown && (mode === 'two' ? state.status === 'won' : humanWon)}
            variant="win"
            title={mode === 'two' ? `${state.winner === 1 ? 'Black' : 'White'} wins!` : 'You win!'}
            testId="gomoku-result-win"
            tone="cozy"
            compact
            peek={resultPeek}
            noBoard
          >
            <GameButton onClick={restart} className="px-4 py-2">
              New Game
            </GameButton>
          </GameOverlay>

          <GameOverlay
            show={shown && mode === 'cpu' && state.status === 'won' && !humanWon}
            variant="lose"
            title="Computer wins"
            testId="gomoku-result-lose"
            tone="cozy"
            compact
            peek={resultPeek}
            noBoard
          >
            <GameButton onClick={restart} className="px-4 py-2">
              Try again
            </GameButton>
          </GameOverlay>

          <GameOverlay show={shown && state.status === 'draw'} variant="lose" title="Draw" testId="gomoku-result-draw" tone="cozy" compact peek={resultPeek} noBoard>
            <GameButton onClick={restart} className="px-4 py-2">
              New Game
            </GameButton>
          </GameOverlay>
        </div>
        <style>{GOMOKU_KEYFRAMES}</style>
      </div>
      </div>

      <div className="mt-3 flex justify-center gap-2">
        <GameButton onClick={undo} disabled={history.length === 0 || thinking || over} className="px-3 py-1.5 text-sm">
          Undo
        </GameButton>
      </div>
      {/* 카드 828: 결과 창이 뜨면 판 아래(Undo 줄 밑)에 주간 리더보드 줄 — 예전 결과 상자 안 두 줄과 같은 부품·조건 */}
      {shown && (
        <ResultStrip armed={reveal.armed}>
          <LeaderboardStrip show={shown} tone="garden" />
        </ResultStrip>
      )}
    </GameShell>
  )
}

/** 흙 바닥 자리(판이 뜨기 전 빈 칸) — 판이 뜰 때 같은 크기·색이라 덜컥이지 않는다 */
const STONE_BED = `linear-gradient(180deg, #dcae74, #c28b52)`

// 카드 828 2차 연출(화면 전용). 움직임 줄이기면 위에서 animation을 아예 붙이지 않는다(gm-still만 — 움직임 없이 잠깐 보였다 사라짐).
// gm-ripple·gm-dust는 지연(돌이 내려앉는 동안)에 fill both로 0% 키프레임이 걸리므로 0%는 opacity 0 — 돌보다 먼저 보이지 않는다.
const GOMOKU_KEYFRAMES = `
@keyframes gm-win { 0%, 100% { transform: scale(1); filter: brightness(1) } 45% { transform: scale(1.22); filter: brightness(1.45) } }
@keyframes gm-line { to { stroke-dashoffset: 0 } }
@keyframes gm-drop { 0% { transform: translateY(-34%) scale(1.22); opacity: 0 } 40% { opacity: 1 } 62% { transform: translateY(0) scale(1.05, 0.9) } 82% { transform: scale(0.98, 1.03) } 100% { transform: none; opacity: 1 } }
@keyframes gm-drop-cpu { 0% { transform: translateY(-70%) scale(1.32); opacity: 0 } 40% { opacity: 1 } 64% { transform: translateY(0) scale(1.06, 0.88) } 84% { transform: scale(0.98, 1.03) } 100% { transform: none; opacity: 1 } }
@keyframes gm-shake-a { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-2px) } 40% { transform: translateX(2px) } 60% { transform: translateX(-2px) } 80% { transform: translateX(1px) } }
@keyframes gm-shake-b { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-2px) } 40% { transform: translateX(2px) } 60% { transform: translateX(-2px) } 80% { transform: translateX(1px) } }
@keyframes gm-nope { from { transform: scale(0.95); opacity: 1 } to { transform: scale(1.3); opacity: 0 } }
@keyframes gm-still { 0% { opacity: 1 } 100% { opacity: 0 } }
@keyframes gm-ripple { 0% { transform: translate(-50%, -50%) scale(0.95); opacity: 0 } 1% { opacity: 0.95 } 100% { transform: translate(-50%, -50%) scale(1.8); opacity: 0 } }
@keyframes gm-dust { 0% { transform: translate(var(--sx), var(--sy)) scale(1); opacity: 0 } 1% { opacity: 1 } 70% { opacity: 1 } 100% { transform: translate(var(--tx), var(--ty)) scale(0.5); opacity: 0 } }
@keyframes gm-mark { 0% { transform: translate(-50%, -50%) scale(0) } 60% { transform: translate(-50%, -50%) scale(1.35) } 100% { transform: translate(-50%, -50%) scale(1) } }
@keyframes gm-spark { 0% { transform: scale(0) rotate(-45deg); opacity: 0 } 35% { transform: scale(1.15) rotate(0deg); opacity: 1 } 100% { transform: scale(0.2) rotate(40deg); opacity: 0 } }
@keyframes gm-petal { 0% { transform: translate(var(--x0), var(--y0)) rotate(0deg) scale(0.3); opacity: 0 } 15% { opacity: 1 } 70% { opacity: 1 } 100% { transform: translate(var(--x1), var(--y1)) rotate(var(--rot)) scale(1); opacity: 0 } }
@keyframes gm-bob { from { transform: translateY(1px) } to { transform: translateY(-2px) } }
`
