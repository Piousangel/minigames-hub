'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  applyMove,
  bestMove,
  capturedPieces,
  createGame,
  isInCheck,
  legalMoves,
  materialBalance,
  outcome,
  sq,
  squareName,
  type Color,
  type Difficulty,
  type Move,
  type State,
  KING,
} from '@/lib/games/chess/engine'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { BOARD_COLORS, boardFitVar, moveFx, resultDelayMs, scheduleResult, slideOffset, type Slide } from './chessFeel'
import {
  CHESS_FX_CSS,
  ChessPiece,
  CheckMark,
  FALL_STYLE,
  LastMoveFill,
  MateGlow,
  MoveHint,
  POP_STYLE,
  PIECE_NAME,
  SelectCorners,
  TAKEN_STYLE,
  slideStyle,
} from './ChessFx'

type Mode = 'cpu' | 'two'

interface Stack {
  states: State[]
  moves: Move[]
}

// Pieces are one SVG set (ChessFx) for both colours — the same shapes on every device font (card 777 replaced the
// mixed system-font glyphs + SVG pawn). Cream body + ink outline for White, ink body + cream outline for Black.
const PROMO_ORDER = [5, 4, 3, 2] as const // Q R B N
const PROMO_NAME: Record<number, string> = { 5: 'Queen', 4: 'Rook', 3: 'Bishop', 2: 'Knight' }

const CPU_DELAY = 380
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

const rows8 = Array.from({ length: 8 }, (_, i) => i)

export function GameChess({ storageKey }: { storageKey: string }) {
  const slug = storageKey.replace(/^best:/, '')

  // SSR-safe: nothing until the client mounts.
  const [stack, setStack] = useState<Stack | null>(null)
  const [mode, setMode] = useState<Mode>('cpu')
  const [playerColor, setPlayerColor] = useState<Color>('w')
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [selected, setSelected] = useState<number | null>(null)
  const [pending, setPending] = useState<{ from: number; to: number; moves: Move[] } | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [wins, setWins] = useState(0)
  // 연출(카드 777): 지금 미끄러지는 수(엔진이 돌려준 Move 그대로 — 판 위 마지막 수와 같은 객체일 때만 그린다).
  // 되돌리기·새 게임·판 뒤집기면 비운다. 움직임 줄이기면 처음부터 넣지 않는다.
  const [fx, setFx] = useState<Move | null>(null)
  // 결과 창을 연 판(State). 판이 끝난 뒤 resultDelayMs 지나야 이 판으로 바뀐다 — 그 사이 판이 바뀌면 예약을 버린다.
  const [resultFor, setResultFor] = useState<State | null>(null)
  // md 이상: 판 윗변(문서 좌표). 판 아래끝이 첫 화면 안에 들도록 판 폭을 정한다(ChessFx .chess-board-col).
  const [boardTop, setBoardTop] = useState<number | null>(null)
  const boardColRef = useRef<HTMLDivElement>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const stackRef = useRef<Stack | null>(null)
  const modeRef = useRef<Mode>('cpu')
  const playerColorRef = useRef<Color>('w')
  const difficultyRef = useRef<Difficulty>('medium')
  const thinkingRef = useRef(false)
  const winsRef = useRef(0)
  const resolvedRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  const cpuColor = other(playerColor)
  const current = stack ? stack.states[stack.states.length - 1] : null
  const result = current ? outcome(current) : null
  const over = result !== null

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const commit = useCallback((next: Stack) => {
    stackRef.current = next
    setStack(next)
  }, [])

  const bumpWins = useCallback(() => {
    const n = winsRef.current + 1
    winsRef.current = n
    setWins(n)
    try {
      localStorage.setItem(storageKey, String(n))
    } catch {
      // ignore storage failures (private mode / quota)
    }
  }, [storageKey])

  // End-of-game side effects (sound + persistence), guarded to fire once.
  const resolve = useCallback(
    (s: State) => {
      const oc = outcome(s)
      if (!oc || resolvedRef.current) return
      resolvedRef.current = true
      if (oc === 'checkmate') {
        // The side to move is mated → the OTHER side delivered mate.
        const winner = other(s.turn)
        // In vs-computer "won" = the human won. In 2-player a local human won.
        const humanWon = modeRef.current === 'two' ? true : winner === playerColorRef.current
        if (humanWon) {
          play('win')
          bumpWins()
        } else {
          play('lose')
        }
        recordResult(slug, { won: humanWon })
      } else {
        // stalemate / draw
        play('lose')
        recordResult(slug, { won: false })
      }
    },
    [bumpWins, play, slug],
  )

  // Apply a fully-specified move, with sounds + terminal handling.
  const doMove = useCallback(
    (move: Move) => {
      const s = stackRef.current
      if (!s) return
      const cur = s.states[s.states.length - 1]
      const next = applyMove(cur, move)
      if (move.flag === 'castle') play('flip')
      else if (move.captured !== 0) play('eat')
      else play('move')
      const nextStack: Stack = { states: [...s.states, next], moves: [...s.moves, move] }
      commit(nextStack)
      setFx(reducedRef.current ? null : move)
      setSelected(null)
      setPending(null)
      const oc = outcome(next)
      if (oc) {
        resolve(next)
      } else if (isInCheck(next, next.turn)) {
        play('flag')
      }
    },
    [commit, play, reducedRef, resolve],
  )

  const startCpuTurn = useCallback(() => {
    clearTimer()
    thinkingRef.current = true
    setThinking(true)
    const delay = reducedRef.current ? 120 : CPU_DELAY
    timerRef.current = window.setTimeout(() => {
      const s = stackRef.current
      const cur = s ? s.states[s.states.length - 1] : null
      if (cur && !outcome(cur) && cur.turn === other(playerColorRef.current)) {
        const move = bestMove(cur, difficultyRef.current, Math.random)
        if (move) doMove(move)
      }
      thinkingRef.current = false
      setThinking(false)
    }, delay)
  }, [clearTimer, doMove, reducedRef])

  const restart = useCallback(() => {
    clearTimer()
    thinkingRef.current = false
    resolvedRef.current = false
    setThinking(false)
    setSelected(null)
    setPending(null)
    setFx(null)
    setResultFor(null)
    setFlipped(modeRef.current === 'cpu' && playerColorRef.current === 'b')
    commit({ states: [createGame()], moves: [] })
  }, [clearTimer, commit])

  /** 사용자 클릭·단축키로 새 판을 시작할 때는 오디오도 함께 깨운다(마운트 초기화 restart에는 넣지 않아 idle warm 경로 불변 — 카드 777 D5). */
  const handleNewGame = useCallback(() => {
    warm()
    restart()
  }, [warm, restart])

  // Keep refs in sync for use inside timers / handlers.
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    playerColorRef.current = playerColor
  }, [playerColor])
  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  // Client init + hydrate the wins counter.
  useEffect(() => {
    restart()
    try {
      const raw = localStorage.getItem(storageKey)
      const n = raw ? Number(raw) : 0
      if (Number.isFinite(n) && n > 0) {
        winsRef.current = n
        setWins(n)
      }
    } catch {
      // ignore malformed storage
    }
    return clearTimer
  }, [restart, storageKey, clearTimer])

  // Drive the computer whenever it is its turn.
  useEffect(() => {
    if (!current || over) return
    if (mode === 'cpu' && current.turn === cpuColor && !thinkingRef.current) {
      startCpuTurn()
    }
  }, [current, over, mode, cpuColor, startCpuTurn])

  // Whose move a local human controls right now.
  const humanToMove =
    !!current && !over && (mode === 'two' || (current.turn === playerColor && !thinking))

  // Legal destinations for the current selection.
  const selMoves = useMemo(() => {
    if (!current || selected === null) return [] as Move[]
    return legalMoves(current).filter((m) => m.from === selected)
  }, [current, selected])

  const destTargets = useMemo(() => new Set(selMoves.map((m) => m.to)), [selMoves])

  // Squares a local human may pick up this turn.
  const movableFrom = useMemo(() => {
    if (!current || !humanToMove) return new Set<number>()
    const set = new Set<number>()
    for (const m of legalMoves(current)) set.add(m.from)
    return set
  }, [current, humanToMove])

  const onSquare = useCallback(
    (square: number) => {
      const s = stackRef.current
      if (!s || pending) return
      warm() // 사용자 입력 안에서 오디오 resume(만들기는 쉬는 틈에 미리 해 둠 — 첫 수 프레임 멈춤 방지, 카드 777)
      const cur = s.states[s.states.length - 1]
      if (outcome(cur)) return
      const controllable = modeRef.current === 'two' || (cur.turn === playerColorRef.current && !thinkingRef.current)
      if (!controllable) return

      if (selected !== null) {
        const matching = legalMoves(cur).filter((m) => m.from === selected && m.to === square)
        if (matching.length > 1) {
          // Promotion — same from/to, different promotion pieces.
          setPending({ from: selected, to: square, moves: matching })
          return
        }
        if (matching.length === 1) {
          doMove(matching[0])
          return
        }
      }
      // (Re)select one of the mover's own pieces that has a legal move.
      const piece = cur.board[square]
      if (piece !== 0 && (piece > 0) === (cur.turn === 'w')) {
        const has = legalMoves(cur).some((m) => m.from === square)
        setSelected(has ? square : null)
      } else {
        setSelected(null)
      }
    },
    [doMove, pending, selected, warm],
  )

  const undo = useCallback(() => {
    const s = stackRef.current
    if (!s || s.states.length <= 1) return
    warm()
    clearTimer()
    thinkingRef.current = false
    resolvedRef.current = false
    setThinking(false)
    setSelected(null)
    setPending(null)
    setFx(null)
    setResultFor(null)
    const states = [...s.states]
    const moves = [...s.moves]
    const pop = () => {
      states.pop()
      moves.pop()
    }
    pop()
    // In vs-computer, take back the full pair so it stays the human's turn.
    if (modeRef.current === 'cpu') {
      while (states.length > 1 && states[states.length - 1].turn !== playerColorRef.current) pop()
    }
    commit({ states, moves })
  }, [clearTimer, commit, warm])

  // 첫 효과음이 AudioContext를 만들며 첫 수 프레임을 멈췄다(CPU 4배에서 73~100ms, 카드 777 진단). 판을 여는 동안 쉬는 틈에 미리 만든다. 쉬는 틈에는 만들어서 멈춰 두고(링크로 들어와 이미 활성화된 문서에서도 첫 누름 전 오디오가 돌지 않게), 누를 때 warm()이 깨운다.
  useIdleWarm(warm, !muted)

  // 결과 창은 메이트·비김 장면(쓰러지는 왕·마지막 수)을 보여 준 뒤 연다(움직임 줄이기면 바로). 승수 기록·소리는 resolve가 이미 했다.
  // 지연 중 새 게임·되돌리기·모드/색 바꾸기로 판(current)이 바뀌면 정리가 예약을 버리고, resultFor가 지금 판이 아니므로 창도 없다.
  useEffect(() => {
    if (!current || !over) return
    return scheduleResult(() => setResultFor(current), resultDelayMs(reducedRef.current))
  }, [current, over, reducedRef])

  // md 이상 판 폭: 판 윗변 아래 남은 세로 공간에 맞춘다(1366×768에서 판 아래끝이 첫 화면 안). 폰은 예전처럼 가로 100%.
  const hasBoard = stack !== null
  useLayoutEffect(() => {
    const el = boardColRef.current
    if (!hasBoard || !el) return
    const measure = () => {
      // offsetTop 사슬 = 레이아웃 자리(판 등장 애니메이션 anim-board-in의 transform에 흔들리지 않는다)
      let top = 0
      for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop
      setBoardTop((p) => (p !== null && Math.abs(p - top) < 1 ? p : top))
    }
    measure()
    // 판 위 글자·묶음이 늦게 자리를 잡으면(웹 글꼴·하이드레이션) 윗변이 옮겨진다 — 문서 크기가 바뀔 때 다시 잰다
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(document.body)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [hasBoard])

  // Keyboard: N new, U undo, Esc deselect.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      const k = e.key.toLowerCase()
      if (k === 'n') {
        e.preventDefault()
        handleNewGame()
      } else if (k === 'u') {
        e.preventDefault()
        undo()
      } else if (e.key === 'Escape') {
        setSelected(null)
        setPending(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleNewGame, undo])

  const changeMode = (m: Mode) => {
    warm()
    if (m === mode) return
    modeRef.current = m
    setMode(m)
    restart()
  }
  const changeColor = (c: Color) => {
    warm()
    if (c === playerColor) return
    playerColorRef.current = c
    setPlayerColor(c)
    restart()
  }

  // ── Derived render data ──────────────────────────────────────────────────
  const whiteBottom = !flipped
  const checkedKingSq = useMemo(() => {
    if (!current || !isInCheck(current, current.turn)) return -1
    const kc = KING * (current.turn === 'w' ? 1 : -1)
    for (let s = 0; s < 128; s++) if ((s & 0x88) === 0 && current.board[s] === kc) return s
    return -1
  }, [current])

  // The move that produced the position on screen (human or CPU) — highlighted so a CPU reply
  // landing after its delay is visible. Undo pops it with the stack.
  const lastMove = stack && stack.moves.length > 0 ? stack.moves[stack.moves.length - 1] : null
  const resultShown = over && resultFor === current

  const captured = current ? capturedPieces(current.board) : { white: [], black: [] }
  const balance = current ? materialBalance(current.board) : 0

  // 연출(카드 777): 판 위 마지막 수가 방금 둔 그 수일 때만 미끄러짐·잡기·체크 맥박·메이트 그림을 건다(되돌리기·뒤집기 뒤엔 없음).
  const animMove = !reduced && fx !== null && fx === lastMove ? fx : null
  const fxKey = stack ? stack.moves.length : 0
  const anim = useMemo(() => (animMove ? moveFx(animMove) : null), [animMove])
  const slideTo = useMemo(() => {
    const m = new Map<number, Slide>()
    for (const sl of anim?.slides ?? []) m.set(sl.to, sl)
    return m
  }, [anim])
  const mated = result === 'checkmate'

  // 조작: 폰은 판 위 두 줄(버튼 높이 40px), md 이상은 판 오른쪽 칸에 세로로.
  const seg = (on: boolean) =>
    `btn-press min-h-10 rounded-md px-3 font-semibold md:flex-1 ${on ? 'bg-accent text-stone-900' : 'text-fg-muted hover:text-fg'}`
  const controls = (
    <div
      data-testid="chess-controls"
      className="mb-2 flex flex-wrap items-center gap-1.5 text-sm md:col-start-2 md:row-start-1 md:mb-0 md:flex-col md:items-stretch md:gap-2"
    >
      <div className="flex rounded-lg bg-surface p-0.5" role="group" aria-label="Mode">
        {(['cpu', 'two'] as const).map((m) => (
          <button key={m} onClick={() => changeMode(m)} aria-pressed={mode === m} className={seg(mode === m)}>
            {m === 'cpu' ? 'vs CPU' : '2 Player'}
          </button>
        ))}
      </div>
      {mode === 'cpu' && (
        <>
          <div className="flex rounded-lg bg-surface p-0.5" role="group" aria-label="Your colour">
            {(['w', 'b'] as const).map((c) => (
              <button key={c} onClick={() => changeColor(c)} aria-pressed={playerColor === c} className={seg(playerColor === c)}>
                {c === 'w' ? 'White' : 'Black'}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg bg-surface p-0.5" role="group" aria-label="Difficulty">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button key={d} onClick={() => { warm(); setDifficulty(d) }} aria-pressed={difficulty === d} className={`${seg(difficulty === d)} capitalize`}>
                {d}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="ml-auto flex gap-1.5 md:ml-0">
        <GameButton onClick={() => { warm(); setFlipped((f) => !f); setFx(null) }} className="min-h-10 px-3 text-sm md:flex-1">
          Flip
        </GameButton>
        <GameButton
          onClick={undo}
          disabled={!stack || stack.states.length <= 1 || thinking}
          className="min-h-10 px-3 text-sm md:flex-1"
        >
          Undo
        </GameButton>
      </div>
    </div>
  )

  const stats = [{ label: 'Wins', value: wins, testId: 'chess-wins', float: true }]

  if (!current) {
    return (
      <GameShell
        stats={[{ label: 'Wins', value: 0 }]}
        onNewGame={restart}
        newGameDisabled
        muted={muted}
        onToggleMute={toggleMuted}
        hint="Tap a piece to begin."
        maxWidthClassName="max-w-md md:max-w-[44rem]"
      >
        <div className="aspect-square w-full rounded-xl bg-surface md:mx-auto md:w-[30.25rem]" data-testid="chess-loading" />
      </GameShell>
    )
  }

  const turnLabel = current.turn === 'w' ? 'White' : 'Black'
  const hint = over
    ? result === 'checkmate'
      ? `Checkmate — ${other(current.turn) === 'w' ? 'White' : 'Black'} wins.`
      : result === 'stalemate'
        ? 'Stalemate — the game is a draw.'
        : 'Draw.'
    : thinking
      ? 'Computer is thinking…'
      : isInCheck(current, current.turn)
        ? `${turnLabel} is in check.`
        : selected !== null
          ? 'Tap a highlighted square to move.'
          : mode === 'two'
            ? `${turnLabel} to move — tap a piece.`
            : `Your move (${turnLabel}) — tap a piece.`

  const capBar = (side: 'white' | 'black') => {
    const glyphs = captured[side] // pieces of this colour that were captured
    // 방금 잡힌 말은 이 줄에 작아졌다 커지며 들어온다(같은 종류 중 마지막 자리)
    const taken = anim?.taken && (anim.taken.piece > 0) === (side === 'white') ? Math.abs(anim.taken.piece) : 0
    const popAt = taken ? glyphs.lastIndexOf(taken) : -1
    return (
      <div className="flex min-h-5 flex-wrap items-center gap-0.5 text-lg leading-none" aria-hidden="true" data-captured={side}>
        {glyphs.map((t, i) =>
          i === popAt ? (
            <span key={`pop${fxKey}`} className="cfx-pop" style={POP_STYLE}>
              <ChessPiece type={t} white={side === 'white'} />
            </span>
          ) : (
            <ChessPiece key={i} type={t} white={side === 'white'} />
          ),
        )}
      </div>
    )
  }

  const advantage =
    balance === 0 ? '' : balance > 0 ? `White +${(balance / 100).toFixed(1)}` : `Black +${(-balance / 100).toFixed(1)}`

  const winner = other(current.turn) === 'w' ? 'White' : 'Black'

  return (
    <GameShell
      stats={stats}
      onNewGame={handleNewGame}
      muted={muted}
      onToggleMute={toggleMuted}
      maxWidthClassName="max-w-md md:max-w-[44rem]"
    >
      <style>{CHESS_FX_CSS}</style>
      <div className="anim-board-in select-none md:grid md:grid-cols-[auto_12.5rem] md:grid-rows-[auto_auto_auto_1fr] md:justify-center md:gap-x-5">
        {controls}

        {/* md 이상: 잡은 말·우세는 판 오른쪽 칸에(판이 그만큼 위로 커진다). 폰은 판 위아래 줄(아래)이 같은 정보를 보인다. */}
        <div aria-hidden="true" className="hidden md:col-start-2 md:row-start-2 md:mt-4 md:flex md:flex-col md:gap-1.5">
          {capBar('black')}
          {capBar('white')}
          {advantage && <span className="text-sm font-semibold text-fg-muted">{advantage}</span>}
        </div>

        <div
          ref={boardColRef}
          className="chess-board-col relative md:col-start-1 md:row-span-4 md:row-start-1"
          style={boardTop === null ? undefined : ({ '--chess-fit': boardFitVar(boardTop) } as CSSProperties)}
        >
          {/* captured black pieces (taken by White) + advantage — 폰만 */}
          <div className="mb-1 flex items-center justify-between md:hidden">
            {capBar('black')}
            {advantage && <span className="text-xs font-semibold text-fg-muted">{advantage}</span>}
          </div>

          {/* isolate: 판 안 z-index(미끄러지는 말 30 등)를 판 안에 가둔다 — 결과 창·승격 고르기(판 밖 형제)가 늘 위에 온다 */}
          <div
            data-testid="chess-board"
            role="grid"
            aria-label="Chess board"
            onPointerDown={() => warm()}
            className="isolate grid aspect-square w-full grid-cols-8 overflow-hidden rounded-lg border border-border shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
          >
            {rows8.map((r) =>
              rows8.map((c) => {
                const rank = whiteBottom ? 7 - r : r
                const file = whiteBottom ? c : 7 - c
                const square = sq(rank, file)
                const light = (rank + file) % 2 === 1
                const piece = current.board[square]
                const isSel = selected === square
                const isDest = destTargets.has(square)
                const isCheck = square === checkedKingSq
                const isPickable = movableFrom.has(square)
                const lastRole = lastMove ? (square === lastMove.from ? 'from' : square === lastMove.to ? 'to' : null) : null
                const slide = slideTo.get(square)
                const taken = anim?.taken && anim.taken.square === square ? anim.taken.piece : 0
                const falling = mated && isCheck && animMove !== null

                const name = squareName(square)
                const pieceName = piece
                  ? `${piece > 0 ? 'white' : 'black'} ${['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'][Math.abs(piece)]}`
                  : 'empty'
                const label = `${name}, ${pieceName}${isDest ? ' — move here' : ''}`
                const clickable = humanToMove && (isDest || isPickable)

                let pieceClass = 'cfx-piece pointer-events-none absolute inset-0 z-10 flex items-center justify-center'
                let pieceStyle: CSSProperties | undefined
                if (slide) {
                  const o = slideOffset(slide, whiteBottom)
                  pieceClass += ' cfx-slide'
                  pieceStyle = slideStyle(o.dx, o.dy)
                } else if (falling) {
                  pieceClass += ' cfx-fall'
                  pieceStyle = FALL_STYLE
                } else if (isSel && !reduced) {
                  pieceClass += ' cfx-lift'
                }

                return (
                  <button
                    key={`${r}-${c}`}
                    role="gridcell"
                    aria-label={label}
                    data-last-move={lastRole ?? undefined}
                    data-square={name}
                    disabled={!clickable && !isSel}
                    onClick={() => onSquare(square)}
                    style={{ background: light ? BOARD_COLORS.light : BOARD_COLORS.dark }}
                    className={`relative aspect-square w-full disabled:cursor-default ${
                      clickable ? 'cursor-pointer hover:brightness-110' : ''
                    } focus-visible:z-20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-sky-900`}
                  >
                    {lastRole && <LastMoveFill />}
                    {isCheck && <CheckMark key={animMove ? `c${fxKey}` : 'c'} pulse={animMove !== null} mate={mated} />}
                    {mated && animMove && lastRole === 'to' && <MateGlow />}
                    {isSel && <SelectCorners />}
                    {taken !== 0 && (
                      <span
                        key={`t${fxKey}`}
                        aria-hidden="true"
                        className="cfx-taken pointer-events-none absolute inset-0 z-[8] flex items-center justify-center"
                        style={TAKEN_STYLE}
                      >
                        <ChessPiece type={Math.abs(taken)} white={taken > 0} size="86%" />
                      </span>
                    )}
                    {piece !== 0 && (
                      <span key={slide ? `s${fxKey}` : 'p'} aria-hidden="true" className={pieceClass} style={pieceStyle}>
                        <ChessPiece type={Math.abs(piece)} white={piece > 0} size="86%" />
                      </span>
                    )}
                    {isDest && <MoveHint capture={piece !== 0} />}
                    {/* file / rank coordinate hints on the edge squares */}
                    {c === 0 && (
                      <span
                        className="pointer-events-none absolute left-[3px] top-[1px] z-[9] text-[11px] font-bold leading-tight md:text-xs"
                        style={{ color: light ? BOARD_COLORS.coordOnLight : BOARD_COLORS.coordOnDark }}
                      >
                        {rank + 1}
                      </span>
                    )}
                    {r === 7 && (
                      <span
                        className="pointer-events-none absolute bottom-0 right-[3px] z-[9] text-[11px] font-bold leading-tight md:text-xs"
                        style={{ color: light ? BOARD_COLORS.coordOnLight : BOARD_COLORS.coordOnDark }}
                      >
                        {'abcdefgh'[file]}
                      </span>
                    )}
                  </button>
                )
              }),
            )}
          </div>

          {/* captured white pieces (taken by Black) — 폰만 */}
          <div className="mt-1 md:hidden">{capBar('white')}</div>

          {/* Promotion picker */}
          {pending && (
            <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-bg/80 backdrop-blur-sm" data-testid="chess-promotion">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-4">
                <p className="text-sm font-semibold text-fg">Promote to</p>
                <div className="flex gap-2">
                  {PROMO_ORDER.map((t) => {
                    const mv = pending.moves.find((m) => m.promotion === t)
                    if (!mv) return null
                    return (
                      <button
                        key={t}
                        onClick={() => { warm(); doMove(mv) }}
                        aria-label={`Promote to ${PROMO_NAME[t]}`}
                        data-promo={PIECE_NAME[t]}
                        className="btn-press flex h-12 w-12 items-center justify-center rounded-lg text-3xl leading-none ring-1 ring-border hover:ring-neon-cyan"
                        style={{ background: BOARD_COLORS.light }}
                      >
                        <ChessPiece type={t} white={current.turn === 'w'} />
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 카드 777 D4: keepSeat + compact로 390 결과 창이 떠도 정사각 판 높이가 늘어나지 않게 고정 */}
          <GameOverlay
            show={resultShown && result === 'checkmate' && (mode === 'two' || other(current.turn) === playerColor)}
            variant="win"
            title="Checkmate!"
            testId="chess-result-win"
            compact
            keepSeat
          >
            <p className="mb-2 text-sm text-fg-muted">{mode === 'cpu' ? 'You win.' : `${winner} wins.`}</p>
            <GameButton onClick={handleNewGame} className="px-4 py-2">
              New Game
            </GameButton>
          </GameOverlay>

          <GameOverlay
            show={resultShown && result === 'checkmate' && mode === 'cpu' && other(current.turn) !== playerColor}
            variant="lose"
            title="Checkmate"
            testId="chess-result-lose"
            compact
            keepSeat
          >
            <p className="mb-2 text-sm text-fg-muted">The computer wins.</p>
            <GameButton onClick={handleNewGame} className="px-4 py-2">
              Try again
            </GameButton>
          </GameOverlay>

          <GameOverlay
            show={resultShown && result !== 'checkmate'}
            variant="draw"
            title={result === 'stalemate' ? 'Stalemate' : 'Draw'}
            testId="chess-result-draw"
            compact
            keepSeat
          >
            <p className="mb-2 text-sm text-fg-muted">The game is a draw.</p>
            <GameButton onClick={handleNewGame} className="px-4 py-2">
              New Game
            </GameButton>
          </GameOverlay>
        </div>

        {/* 상태 줄: 폰은 판 아래, md 이상은 오른쪽 칸(판 옆이라 첫 화면 안) */}
        <p data-testid="chess-status" className="mt-3 text-center text-sm text-fg-muted md:col-start-2 md:row-start-3 md:mt-4 md:text-left">
          {hint}
        </p>
      </div>
    </GameShell>
  )
}
