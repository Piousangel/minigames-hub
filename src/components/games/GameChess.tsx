'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import {
  applyMove,
  bestMove,
  createGame,
  fileOf,
  isInCheck,
  legalMoves,
  outcome,
  rankOf,
  sq,
  squareName,
  type Color,
  type Difficulty,
  type Move,
  type State,
  BISHOP,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  ROOK,
} from '@/lib/games/chess/engine'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { GameOverlay, GameShell } from '@/components/game-shell'
import { LeaderboardStrip } from './ResultStrip'
import { moveFx, resultDelayMs, scheduleResult, screenCell, slideOffset, type Slide } from './chessFeel'
import {
  CHESS_FX_CSS,
  ChessPiece,
  CheckMark,
  CloseIcon,
  EyeIcon,
  FALL_STYLE,
  FlipIcon,
  LastMoveFill,
  MateGlow,
  MoveHint,
  OVERLAY_SHIELD_MS,
  PARLOR_COLORS,
  PIECE_NAME,
  POP_STYLE,
  ResignIcon,
  SelectCorners,
  SlidersIcon,
  SoundIcon,
  StepUpIcon,
  TAKEN_STYLE,
  TrophyIcon,
  UndoIcon,
  slideStyle,
} from './ChessFx'

type Mode = 'cpu' | 'two'
type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'mode'; mode: Mode }
  | { kind: 'color'; color: Color }
  | { kind: 'difficulty'; difficulty: Difficulty }
  | { kind: 'resign' }
  | null

interface Stack {
  states: State[]
  moves: Move[]
}

const PROMO_ORDER = [QUEEN, ROOK, BISHOP, KNIGHT] as const
const PROMO_NAME: Record<number, string> = { [QUEEN]: 'Queen', [ROOK]: 'Rook', [BISHOP]: 'Bishop', [KNIGHT]: 'Knight' }
const CAPTURE_ORDER: Record<number, number> = { [QUEEN]: 0, [ROOK]: 1, [BISHOP]: 2, [KNIGHT]: 3, [PAWN]: 4 }
// Standard integer chess material values (P=1, N=3, B=3, R=5, Q=9) — no centipawn decimals.
const STD_PIECE_PTS = [0, 1, 3, 3, 5, 9, 0] as const
const SAN_PIECE = ['', '', 'N', 'B', 'R', 'Q', 'K'] as const
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard']
const DIFFICULTY_LABELS: Record<Difficulty, { label: string; short: string }> = {
  easy: { label: 'Easy', short: 'Easy' },
  medium: { label: 'Medium', short: 'Med' },
  hard: { label: 'Hard', short: 'Hard' },
}
const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/** Returns true when `el` and every ancestor up to `root` are visible (not hidden, aria-hidden, display:none, or visibility:hidden). */
function isElementVisibleInRoot(el: HTMLElement, root: HTMLElement): boolean {
  let cur: HTMLElement | null = el
  while (cur) {
    if (cur.hidden || cur.getAttribute('aria-hidden') === 'true') return false
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const cs = window.getComputedStyle(cur)
      if (cs.display === 'none' || cs.visibility === 'hidden') return false
    }
    if (cur === root) break
    cur = cur.parentElement
  }
  return true
}

/** Collect visible focusable descendants inside a modal root for safe Tab trapping. */
function getVisibleFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) =>
    isElementVisibleInRoot(el, root),
  )
}

/** Keep Tab / Shift+Tab cycling strictly within `root`'s visible focusable controls. */
function trapTabKey(e: KeyboardEvent, root: HTMLElement | null): void {
  if (e.key !== 'Tab' || !root) return
  const nodes = getVisibleFocusables(root)
  if (nodes.length === 0) {
    e.preventDefault()
    return
  }
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  const active = document.activeElement as HTMLElement | null
  const inside = Boolean(active && root.contains(active) && nodes.includes(active))
  if (!inside) {
    e.preventDefault()
    ;(e.shiftKey ? last : first).focus()
  } else if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

const CPU_DELAY = 380
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const rows8 = Array.from({ length: 8 }, (_, i) => i)
const DEFAULT_FOCUS_SQ = sq(1, 4) // e2

/** Exact captured-piece tally derived from actual move history (never miscounts promotions as captures). */
function capturedFromMoves(moves: readonly Move[]): { white: number[]; black: number[] } {
  const white: number[] = []
  const black: number[] = []
  for (const m of moves) {
    if (m.captured > 0) white.push(m.captured)
    else if (m.captured < 0) black.push(-m.captured)
  }
  white.sort((a, b) => (CAPTURE_ORDER[a] ?? 9) - (CAPTURE_ORDER[b] ?? 9))
  black.sort((a, b) => (CAPTURE_ORDER[a] ?? 9) - (CAPTURE_ORDER[b] ?? 9))
  return { white, black }
}

/** Standard integer material difference (White minus Black: P=1, N=3, B=3, R=5, Q=9). */
function standardMaterialDiff(board: readonly number[]): number {
  let diff = 0
  for (let s = 0; s < 128; s++) {
    if ((s & 0x88) !== 0) continue
    const code = board[s]
    if (code === 0) continue
    const pts = STD_PIECE_PTS[Math.abs(code)] ?? 0
    diff += code > 0 ? pts : -pts
  }
  return diff
}

/** Format a move in Standard Algebraic Notation (SAN) given the before/after states. */
function formatSan(before: State, move: Move, after: State): string {
  let san = ''
  if (move.flag === 'castle') {
    san = fileOf(move.to) === 6 ? 'O-O' : 'O-O-O'
  } else {
    const type = Math.abs(move.piece)
    if (type === PAWN) {
      if (move.captured !== 0) san += 'abcdefgh'[fileOf(move.from)] + 'x'
      san += squareName(move.to)
      if (move.promotion) san += '=' + SAN_PIECE[move.promotion]
    } else {
      san += SAN_PIECE[type]
      const peers = legalMoves(before).filter(
        (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from,
      )
      if (peers.length > 0) {
        const sameFile = peers.some((m) => fileOf(m.from) === fileOf(move.from))
        const sameRank = peers.some((m) => rankOf(m.from) === rankOf(move.from))
        if (!sameFile) san += 'abcdefgh'[fileOf(move.from)]
        else if (!sameRank) san += String(rankOf(move.from) + 1)
        else san += squareName(move.from)
      }
      if (move.captured !== 0) san += 'x'
      san += squareName(move.to)
    }
  }
  const oc = outcome(after)
  if (oc === 'checkmate') san += '#'
  else if (isInCheck(after, after.turn)) san += '+'
  return san
}

function nextDifficultyTier(d: Difficulty): Difficulty | null {
  if (d === 'easy') return 'medium'
  if (d === 'medium') return 'hard'
  return null
}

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
  const [twoScore, setTwoScore] = useState<{ white: number; black: number }>({ white: 0, black: 0 })
  const [resignedBy, setResignedBy] = useState<Color | null>(null)
  const [round, setRound] = useState(0)
  const [fx, setFx] = useState<Move | null>(null)
  const [resultFor, setResultFor] = useState<State | null>(null)
  const [viewingBoard, setViewingBoard] = useState(false)
  const [unshieldedKey, setUnshieldedKey] = useState<string | null>(null)
  const [leaderboardExpanded, setLeaderboardExpanded] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [focusSq, setFocusSq] = useState<number>(DEFAULT_FOCUS_SQ)

  const rootRef = useRef<HTMLDivElement>(null)
  const boardWrapRef = useRef<HTMLDivElement>(null)
  const overlaysWrapRef = useRef<HTMLDivElement>(null)
  const cellRefs = useRef<Record<number, HTMLButtonElement | null>>({})
  const focusSqRef = useRef<number>(DEFAULT_FOCUS_SQ)
  const confirmModalRef = useRef<HTMLDivElement>(null)
  const confirmCancelBtnRef = useRef<HTMLButtonElement>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)
  const settingsBtnRef = useRef<HTMLButtonElement>(null)
  const settingsPopoverRef = useRef<HTMLDivElement>(null)
  const promoPopoverRef = useRef<HTMLDivElement>(null)
  const sanListRef = useRef<HTMLDivElement>(null)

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
  const focusTimerRef = useRef<number | null>(null)

  const cpuColor = other(playerColor)
  const current = stack ? stack.states[stack.states.length - 1] : null
  const boardOutcome = current ? outcome(current) : null
  const result = resignedBy !== null ? 'resign' : boardOutcome
  const over = result !== null

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearFocusTimer = useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = null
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

  // End-of-game side effects (sound + persistence), strictly isolated for 2-Player vs CPU.
  const resolve = useCallback(
    (s: State) => {
      const oc = outcome(s)
      if (!oc || resolvedRef.current) return
      resolvedRef.current = true
      if (modeRef.current === 'two') {
        if (oc === 'checkmate') {
          const winSide = other(s.turn)
          play('win')
          setTwoScore((prev) => ({
            white: prev.white + (winSide === 'w' ? 1 : 0),
            black: prev.black + (winSide === 'b' ? 1 : 0),
          }))
        } else {
          play('flip')
        }
        return
      }
      if (oc === 'checkmate') {
        const winSide = other(s.turn)
        const humanWon = winSide === playerColorRef.current
        if (humanWon) {
          play('win')
          bumpWins()
        } else {
          play('lose')
        }
        recordResult(slug, { won: humanWon })
      } else {
        // Stalemate or draw: neutral sound (not lose sound), record draw outcome.
        play('flip')
        recordResult(slug, { won: false, outcome: 'draw' })
      }
    },
    [bumpWins, play, slug],
  )

  const doMove = useCallback(
    (move: Move) => {
      const s = stackRef.current
      if (!s || resolvedRef.current) return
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
      setFocusSq(move.to)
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
      timerRef.current = null
      const s = stackRef.current
      const cur = s ? s.states[s.states.length - 1] : null
      if (cur && !resolvedRef.current && !outcome(cur) && cur.turn === other(playerColorRef.current)) {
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
    setResignedBy(null)
    setResultFor(null)
    setViewingBoard(false)
    setUnshieldedKey(null)
    setLeaderboardExpanded(false)
    setPendingConfirm(null)
    setRound((r) => r + 1)
    setFocusSq(modeRef.current === 'cpu' && playerColorRef.current === 'b' ? sq(6, 4) : DEFAULT_FOCUS_SQ)
    setFlipped(modeRef.current === 'cpu' && playerColorRef.current === 'b')
    commit({ states: [createGame()], moves: [] })
  }, [clearTimer, commit])

  const handleResign = useCallback(() => {
    const s = stackRef.current
    if (!s || s.moves.length === 0 || resolvedRef.current) return
    const cur = s.states[s.states.length - 1]
    if (outcome(cur)) return
    warm()
    clearTimer()
    thinkingRef.current = false
    resolvedRef.current = true
    setThinking(false)
    setSelected(null)
    setPending(null)
    setFx(null)
    if (modeRef.current === 'two') {
      const loser = cur.turn
      const winSide = other(loser)
      setResignedBy(loser)
      setTwoScore((prev) => ({
        white: prev.white + (winSide === 'w' ? 1 : 0),
        black: prev.black + (winSide === 'b' ? 1 : 0),
      }))
      play('win')
      setResultFor(cur)
      return
    }
    setResignedBy(playerColorRef.current)
    play('lose')
    recordResult(slug, { won: false })
    setResultFor(cur)
  }, [clearTimer, play, slug, warm])

  // Keep refs synced.
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    playerColorRef.current = playerColor
  }, [playerColor])
  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  useEffect(() => {
    focusSqRef.current = focusSq
  }, [focusSq])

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

  useEffect(() => () => clearFocusTimer(), [clearFocusTimer])

  // Drive the computer whenever it is its turn.
  useEffect(() => {
    if (!current || over) return
    if (mode === 'cpu' && current.turn === cpuColor && !thinkingRef.current) {
      startCpuTurn()
    }
  }, [current, over, mode, cpuColor, startCpuTurn])

  const humanToMove =
    !!current && !over && (mode === 'two' || (current.turn === playerColor && !thinking))

  const selMoves = useMemo(() => {
    if (!current || selected === null) return [] as Move[]
    return legalMoves(current).filter((m) => m.from === selected)
  }, [current, selected])

  const destTargets = useMemo(() => new Set(selMoves.map((m) => m.to)), [selMoves])

  const movableFrom = useMemo(() => {
    if (!current || !humanToMove) return new Set<number>()
    const set = new Set<number>()
    for (const m of legalMoves(current)) set.add(m.from)
    return set
  }, [current, humanToMove])

  const onSquare = useCallback(
    (square: number) => {
      const s = stackRef.current
      if (!s || pending || resolvedRef.current) return
      warm()
      const cur = s.states[s.states.length - 1]
      if (outcome(cur)) return
      const controllable = modeRef.current === 'two' || (cur.turn === playerColorRef.current && !thinkingRef.current)
      if (!controllable) return

      if (selected !== null) {
        const matching = legalMoves(cur).filter((m) => m.from === selected && m.to === square)
        if (matching.length > 1) {
          setPending({ from: selected, to: square, moves: matching })
          return
        }
        if (matching.length === 1) {
          doMove(matching[0])
          return
        }
      }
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

  // Undo is strictly blocked once the game has ended (prevents post-checkmate escape & infinite win farming).
  const undo = useCallback(() => {
    const s = stackRef.current
    if (!s || s.states.length <= 1 || thinkingRef.current || resolvedRef.current) return
    const cur = s.states[s.states.length - 1]
    if (outcome(cur)) return
    warm()
    clearTimer()
    thinkingRef.current = false
    setThinking(false)
    setSelected(null)
    setPending(null)
    setFx(null)
    const states = [...s.states]
    const moves = [...s.moves]
    const pop = () => {
      states.pop()
      moves.pop()
    }
    pop()
    if (modeRef.current === 'cpu') {
      while (states.length > 1 && states[states.length - 1].turn !== playerColorRef.current) pop()
    }
    commit({ states, moves })
  }, [clearTimer, commit, warm])

  useIdleWarm(warm, !muted)

  // Schedule game-over overlay after mate reveal animation (0ms under reduced-motion; resign opens immediately).
  useEffect(() => {
    if (!current || !boardOutcome || resignedBy !== null) return
    return scheduleResult(() => setResultFor(current), resultDelayMs(reducedRef.current))
  }, [current, boardOutcome, resignedBy, reducedRef])

  const resultShown = over && resultFor === current
  const showOverlay = resultShown && !viewingBoard
  const modalOpen = Boolean(pendingConfirm) || showOverlay || Boolean(pending)

  // Synchronous 400ms accidental-tap shield from frame 0 whenever the game-over overlay opens.
  const overlayKey = showOverlay ? `${result ?? 'over'}:${round}` : null
  const overlayShielded = overlayKey !== null && unshieldedKey !== overlayKey
  useEffect(() => {
    if (!overlayKey) {
      setUnshieldedKey(null)
      return
    }
    const t = window.setTimeout(() => setUnshieldedKey(overlayKey), OVERLAY_SHIELD_MS)
    return () => window.clearTimeout(t)
  }, [overlayKey])

  // Apply inert to board wrapper whenever any modal/dialog/overlay is open.
  useEffect(() => {
    const wrap = boardWrapRef.current as (HTMLDivElement & { inert?: boolean }) | null
    if (wrap) wrap.inert = modalOpen
  }, [modalOpen])

  // Auto-close settings popover and any open confirm modal when game ends (prevents CPU-turn race behind GameOverlay).
  useEffect(() => {
    if (over) {
      setSettingsOpen(false)
      setPendingConfirm(null)
    } else if (pendingConfirm || pending) {
      setSettingsOpen(false)
    }
  }, [over, pendingConfirm, pending])

  // Close settings popover on outside click.
  useEffect(() => {
    if (!settingsOpen) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (
        target &&
        !settingsPopoverRef.current?.contains(target) &&
        !settingsBtnRef.current?.contains(target)
      ) {
        setSettingsOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [settingsOpen])

  const cancelPending = useCallback(() => {
    setPending((prev) => {
      if (prev) {
        const backSq = prev.from
        clearFocusTimer()
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null
          cellRefs.current[backSq]?.focus()
        }, 0)
      }
      return null
    })
  }, [clearFocusTimer])

  // Close inline promotion popover on outside click.
  useEffect(() => {
    if (!pending) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (target && !promoPopoverRef.current?.contains(target)) {
        cancelPending()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [cancelPending, pending])

  // Focus Queen option, trap Tab, and handle Esc inside inline promotion dialog.
  useEffect(() => {
    if (!pending) return
    const first = promoPopoverRef.current?.querySelector<HTMLButtonElement>('button[data-promo="queen"]')
    first?.focus()
    const onPromoKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        cancelPending()
        return
      }
      trapTabKey(e, promoPopoverRef.current)
    }
    window.addEventListener('keydown', onPromoKey)
    return () => window.removeEventListener('keydown', onPromoKey)
  }, [cancelPending, pending])

  // Trap Tab inside the game-over alertdialog when visible.
  useEffect(() => {
    if (!showOverlay) return
    const onOverlayKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const dialog = overlaysWrapRef.current?.querySelector<HTMLElement>('[role="alertdialog"]') ?? null
      trapTabKey(e, dialog)
    }
    window.addEventListener('keydown', onOverlayKey)
    return () => window.removeEventListener('keydown', onOverlayKey)
  }, [showOverlay])

  // Auto-scroll SAN move ledger to bottom on new move.
  const moveCount = stack?.moves.length ?? 0
  useEffect(() => {
    const el = sanListRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [moveCount])

  // UX #8 confirmation guard for all 4 destructive reset paths + Resign.
  const requestAction = useCallback(
    (action: NonNullable<PendingConfirm>, trigger?: HTMLElement | null) => {
      warm()
      const s = stackRef.current
      const cur = s ? s.states[s.states.length - 1] : null
      const midGame = Boolean(s && s.moves.length > 0 && cur && !outcome(cur) && !resolvedRef.current)
      if (action.kind === 'resign') {
        if (!midGame) return
        confirmTriggerRef.current = trigger ?? (document.activeElement as HTMLElement | null)
        setSettingsOpen(false)
        setPending(null)
        setPendingConfirm(action)
        return
      }
      if (
        (action.kind === 'mode' && action.mode === modeRef.current) ||
        (action.kind === 'color' && action.color === playerColorRef.current) ||
        (action.kind === 'difficulty' && action.difficulty === difficultyRef.current)
      ) {
        return
      }
      if (!midGame) {
        if (action.kind === 'mode') {
          modeRef.current = action.mode
          setMode(action.mode)
        } else if (action.kind === 'color') {
          playerColorRef.current = action.color
          setPlayerColor(action.color)
        } else if (action.kind === 'difficulty') {
          difficultyRef.current = action.difficulty
          setDifficulty(action.difficulty)
        }
        setSettingsOpen(false)
        restart()
        return
      }
      confirmTriggerRef.current = trigger ?? (document.activeElement as HTMLElement | null)
      setSettingsOpen(false)
      setPending(null)
      setPendingConfirm(action)
    },
    [restart, warm],
  )

  const cancelConfirm = useCallback(() => {
    setPendingConfirm(null)
    const back = confirmTriggerRef.current
    confirmTriggerRef.current = null
    clearFocusTimer()
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null
      const root = rootRef.current
      if (back && document.contains(back) && (!root || isElementVisibleInRoot(back, root))) {
        back.focus()
        return
      }
      const settingsBtn = settingsBtnRef.current
      if (settingsBtn && document.contains(settingsBtn) && (!root || isElementVisibleInRoot(settingsBtn, root))) {
        settingsBtn.focus()
        return
      }
      cellRefs.current[focusSqRef.current]?.focus()
    }, 0)
  }, [clearFocusTimer])

  const acceptConfirm = useCallback(() => {
    const act = pendingConfirm
    if (!act) return
    confirmTriggerRef.current = null
    setPendingConfirm(null)
    if (act.kind === 'resign') {
      handleResign()
      return
    }
    if (act.kind === 'mode') {
      modeRef.current = act.mode
      setMode(act.mode)
    } else if (act.kind === 'color') {
      playerColorRef.current = act.color
      setPlayerColor(act.color)
    } else if (act.kind === 'difficulty') {
      difficultyRef.current = act.difficulty
      setDifficulty(act.difficulty)
    }
    restart()
  }, [handleResign, pendingConfirm, restart])

  // Confirm modal focus management + visible-only Tab trap + Esc.
  useEffect(() => {
    if (!pendingConfirm) return
    confirmCancelBtnRef.current?.focus()
    const onTrap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        cancelConfirm()
        return
      }
      trapTabKey(e, confirmModalRef.current)
    }
    window.addEventListener('keydown', onTrap)
    return () => window.removeEventListener('keydown', onTrap)
  }, [cancelConfirm, pendingConfirm])

  // Global keyboard shortcuts: strictly guarded against Ctrl/Meta/Alt, typing targets, modals, and 400ms overlay shield.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(e.target)) return
      if (pendingConfirm || pending) return
      if (e.key === 'Escape') {
        if (settingsOpen) {
          e.preventDefault()
          setSettingsOpen(false)
          settingsBtnRef.current?.focus()
          return
        }
        setSelected(null)
        return
      }
      if (over && (!resultShown || overlayShielded)) return
      const k = e.key.toLowerCase()
      if (k === 'n') {
        e.preventDefault()
        requestAction({ kind: 'new' })
      } else if (k === 'u') {
        if (over) return
        e.preventDefault()
        undo()
      } else if (k === 'f' && !showOverlay) {
        e.preventDefault()
        warm()
        setFlipped((f) => !f)
        setFx(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [over, overlayShielded, pending, pendingConfirm, requestAction, resultShown, settingsOpen, showOverlay, undo, warm])

  // ── Derived display data ─────────────────────────────────────────────────
  const whiteBottom = !flipped

  const checkedKingSq = useMemo(() => {
    if (!current || !isInCheck(current, current.turn)) return -1
    const kc = KING * (current.turn === 'w' ? 1 : -1)
    for (let s = 0; s < 128; s++) if ((s & 0x88) === 0 && current.board[s] === kc) return s
    return -1
  }, [current])

  const lastMove = stack && stack.moves.length > 0 ? stack.moves[stack.moves.length - 1] : null
  const captured = useMemo(() => (stack ? capturedFromMoves(stack.moves) : { white: [], black: [] }), [stack])
  const materialDiff = useMemo(() => (current ? standardMaterialDiff(current.board) : 0), [current])

  // Standard Algebraic Notation move rows (White | Black pairs)
  const sanPairs = useMemo(() => {
    if (!stack || stack.moves.length === 0) return [] as { num: number; white: string; black?: string; whiteIdx: number; blackIdx?: number }[]
    const list: string[] = []
    for (let i = 0; i < stack.moves.length; i++) {
      list.push(formatSan(stack.states[i], stack.moves[i], stack.states[i + 1]))
    }
    const pairs: { num: number; white: string; black?: string; whiteIdx: number; blackIdx?: number }[] = []
    for (let i = 0; i < list.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        white: list[i],
        black: list[i + 1],
        whiteIdx: i,
        blackIdx: i + 1 < list.length ? i + 1 : undefined,
      })
    }
    return pairs
  }, [stack])

  const animMove = !reduced && fx !== null && fx === lastMove ? fx : null
  const fxKey = stack ? stack.moves.length : 0
  const anim = useMemo(() => (animMove ? moveFx(animMove) : null), [animMove])
  const slideTo = useMemo(() => {
    const m = new Map<number, Slide>()
    for (const sl of anim?.slides ?? []) m.set(sl.to, sl)
    return m
  }, [anim])
  const mated = boardOutcome === 'checkmate'

  // Roving tabindex arrow-key navigation in visual board coordinates.
  const onCellKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, r: number, c: number) => {
    let nr = r
    let nc = c
    if (e.key === 'ArrowUp') nr = Math.max(0, r - 1)
    else if (e.key === 'ArrowDown') nr = Math.min(7, r + 1)
    else if (e.key === 'ArrowLeft') nc = Math.max(0, c - 1)
    else if (e.key === 'ArrowRight') nc = Math.min(7, c + 1)
    else if (e.key === 'Home') nc = 0
    else if (e.key === 'End') nc = 7
    else return
    e.preventDefault()
    const nextRank = whiteBottom ? 7 - nr : nr
    const nextFile = whiteBottom ? nc : 7 - nc
    const nextSq = sq(nextRank, nextFile)
    setFocusSq(nextSq)
    cellRefs.current[nextSq]?.focus()
  }

  // Header actions: Settings popover button + solid always-active Sound SVG button.
  const headerActions = (
    <div className="relative flex items-center gap-1 sm:gap-2">
      <button
        ref={settingsBtnRef}
        type="button"
        data-testid="chess-settings-btn"
        aria-label="Game settings"
        aria-expanded={settingsOpen}
        aria-haspopup="dialog"
        disabled={modalOpen}
        onClick={() => {
          warm()
          setSettingsOpen((o) => !o)
        }}
        className="btn-press ch-focus inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-[10px] px-2 text-xs font-extrabold transition-colors md:hidden"
      >
        <SlidersIcon />
        <span className="hidden min-[380px]:inline">
          {mode === 'cpu' ? DIFFICULTY_LABELS[difficulty].short : '2P'}
        </span>
      </button>
      <button
        type="button"
        data-testid="chess-mute-btn"
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        onClick={() => {
          warm()
          toggleMuted()
        }}
        className="btn-press ch-focus flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors"
      >
        <SoundIcon muted={muted} />
      </button>

      {/* Mobile compact Settings Popover (Mode, Color, Difficulty — all 44px touch targets) */}
      {settingsOpen && !modalOpen && (
        <div
          ref={settingsPopoverRef}
          role="dialog"
          aria-label="Game settings"
          data-testid="chess-settings-popover"
          className="absolute right-0 top-[calc(100%+6px)] z-30 w-64 rounded-2xl border-2 p-3 shadow-xl md:hidden"
          style={{
            backgroundColor: PARLOR_COLORS.confirmBg,
            borderColor: PARLOR_COLORS.confirmBorder,
            boxShadow: `0 6px 0 ${PARLOR_COLORS.confirmShadow}`,
            color: PARLOR_COLORS.inkDeep,
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider">Parlor Settings</span>
            <button
              type="button"
              aria-label="Close settings"
              onClick={() => setSettingsOpen(false)}
              className="btn-press ch-focus ch-secondary-btn flex h-11 w-11 items-center justify-center rounded-lg"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="mb-2.5">
            <p className="mb-1 text-xs font-bold" style={{ color: PARLOR_COLORS.inkSoft }}>
              Mode
            </p>
            <div
              className="grid grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
              style={{ backgroundColor: PARLOR_COLORS.segmentTrackBg, borderColor: PARLOR_COLORS.segmentBorder }}
              role="group"
              aria-label="Mode"
            >
              {(['cpu', 'two'] as const).map((m) => {
                const active = mode === m
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={active}
                    onClick={(e) => requestAction({ kind: 'mode', mode: m }, e.currentTarget)}
                    className="btn-press ch-focus flex h-11 items-center justify-center rounded-lg text-xs font-extrabold transition-colors"
                    style={{
                      backgroundColor: active ? PARLOR_COLORS.segmentActiveBg : PARLOR_COLORS.segmentInactiveBg,
                      color: active ? PARLOR_COLORS.segmentActiveInk : PARLOR_COLORS.segmentInactiveInk,
                    }}
                  >
                    {m === 'cpu' ? 'vs CPU' : '2 Player'}
                  </button>
                )
              })}
            </div>
          </div>

          {mode === 'cpu' && (
            <>
              <div className="mb-2.5">
                <p className="mb-1 text-xs font-bold" style={{ color: PARLOR_COLORS.inkSoft }}>
                  Play as
                </p>
                <div
                  className="grid grid-cols-2 gap-1 rounded-xl border-2 p-0.5"
                  style={{ backgroundColor: PARLOR_COLORS.segmentTrackBg, borderColor: PARLOR_COLORS.segmentBorder }}
                  role="group"
                  aria-label="Your colour"
                >
                  {(['w', 'b'] as const).map((c) => {
                    const active = playerColor === c
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={active}
                        onClick={(e) => requestAction({ kind: 'color', color: c }, e.currentTarget)}
                        className="btn-press ch-focus flex h-11 items-center justify-center rounded-lg text-xs font-extrabold transition-colors"
                        style={{
                          backgroundColor: active ? PARLOR_COLORS.segmentActiveBg : PARLOR_COLORS.segmentInactiveBg,
                          color: active ? PARLOR_COLORS.segmentActiveInk : PARLOR_COLORS.segmentInactiveInk,
                        }}
                      >
                        {c === 'w' ? 'White' : 'Black'}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1 text-xs font-bold" style={{ color: PARLOR_COLORS.inkSoft }}>
                  Difficulty
                </p>
                <div
                  className="grid grid-cols-3 gap-1 rounded-xl border-2 p-0.5"
                  style={{ backgroundColor: PARLOR_COLORS.segmentTrackBg, borderColor: PARLOR_COLORS.segmentBorder }}
                  role="group"
                  aria-label="Difficulty"
                >
                  {DIFFICULTIES.map((d) => {
                    const active = difficulty === d
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={active}
                        onClick={(e) => requestAction({ kind: 'difficulty', difficulty: d }, e.currentTarget)}
                        className="btn-press ch-focus flex h-11 items-center justify-center rounded-lg text-xs font-extrabold transition-colors"
                        style={{
                          backgroundColor: active ? PARLOR_COLORS.segmentActiveBg : PARLOR_COLORS.segmentInactiveBg,
                          color: active ? PARLOR_COLORS.segmentActiveInk : PARLOR_COLORS.segmentInactiveInk,
                        }}
                      >
                        {DIFFICULTY_LABELS[d].short}
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )

  const maxWidthClass = 'max-w-[440px] md:max-w-[736px]'

  // Loading skeleton matches the mounted 2-column geometry closely so 768×1024 and desktop cold CLS <= 0.001.
  if (!current) {
    return (
      <div data-chess-root="" className="mx-auto w-full md:min-h-[648px] lg:min-h-[576px]">
        <style>{CHESS_FX_CSS}</style>
        <GameShell
          compactHeader
          stats={[
            { label: 'Wins', value: 0, testId: 'chess-wins' },
            { label: 'Moves', value: 0 },
          ]}
          headerActions={headerActions}
          onNewGame={restart}
          newGameLabel="New"
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          maxWidthClassName={maxWidthClass}
        >
          <div className="flex flex-col gap-1 md:grid md:grid-cols-[auto_minmax(240px,1fr)] md:items-start md:gap-4">
            <div className="chess-board-col flex flex-col gap-1">
              <div className="h-8 rounded-xl border sm:h-9" style={{ backgroundColor: PARLOR_COLORS.panelBg, borderColor: PARLOR_COLORS.panelBorder }} />
              <div
                className="aspect-square w-full rounded-xl"
                style={{ backgroundColor: PARLOR_COLORS.frameTop }}
                data-testid="chess-loading"
              />
              <div className="h-8 rounded-xl border sm:h-9" style={{ backgroundColor: PARLOR_COLORS.panelBg, borderColor: PARLOR_COLORS.panelBorder }} />
            </div>
            <div
              className="hidden h-[500px] rounded-2xl border-2 md:block"
              style={{ backgroundColor: PARLOR_COLORS.panelBg, borderColor: PARLOR_COLORS.panelBorder }}
            />
          </div>
        </GameShell>
      </div>
    )
  }

  const turnLabel = current.turn === 'w' ? 'White' : 'Black'
  const fullMoveCount = Math.ceil(stack!.moves.length / 2)
  const winnerColor: Color | null =
    resignedBy !== null ? other(resignedBy) : boardOutcome === 'checkmate' ? other(current.turn) : null
  const winnerLabel = winnerColor === 'w' ? 'White' : 'Black'
  const humanWon =
    winnerColor !== null && (mode === 'two' || winnerColor === playerColor)
  const cpuWon = mode === 'cpu' && winnerColor !== null && winnerColor !== playerColor
  const isDrawResult = boardOutcome === 'stalemate' || boardOutcome === 'draw'
  const nextTier = mode === 'cpu' && humanWon ? nextDifficultyTier(difficulty) : null

  // Status strings (exact terminal phrasing preserved; device-aware Tap/Click when active)
  const statusBase = pending
    ? 'Choose promotion piece.'
    : resignedBy !== null
      ? `${resignedBy === 'w' ? 'White' : 'Black'} resigned — ${winnerLabel} wins.`
      : boardOutcome === 'checkmate'
        ? `Checkmate — ${winnerLabel} wins.`
        : boardOutcome === 'stalemate'
          ? 'Stalemate — the game is a draw.'
          : boardOutcome === 'draw'
            ? 'Draw.'
            : thinking
              ? 'Computer is thinking…'
              : isInCheck(current, current.turn)
                ? `${turnLabel} is in check.`
                : null

  const statusMobile =
    statusBase ??
    (selected !== null
      ? 'Tap a highlighted square to move.'
      : mode === 'two'
        ? `${turnLabel} to move — tap a piece.`
        : `Your move (${turnLabel}) — tap a piece.`)

  const statusDesktop =
    statusBase ??
    (selected !== null
      ? 'Click a highlighted square to move.'
      : mode === 'two'
        ? `${turnLabel} to move — click a piece.`
        : `Your move (${turnLabel}) — click a piece.`)

  const hudStats =
    mode === 'cpu'
      ? [
          { label: 'Wins', value: wins, testId: 'chess-wins' },
          { label: 'Moves', value: fullMoveCount },
        ]
      : [
          { label: 'W · B', value: `${twoScore.white}–${twoScore.black}`, testId: 'chess-2p-score' },
          { label: 'Moves', value: fullMoveCount },
        ]

  // Always-visible Top & Bottom Player Bar renderer
  const renderPlayerBar = (side: Color, position: 'top' | 'bottom') => {
    const isSideTurn = !over && current.turn === side
    const isSideCheck = !over && isSideTurn && isInCheck(current, side)
    const isSideCpu = mode === 'cpu' && side === cpuColor
    const name = isSideCpu
      ? `CPU · ${DIFFICULTY_LABELS[difficulty].short}`
      : mode === 'cpu'
        ? `You (${side === 'w' ? 'White' : 'Black'})`
        : side === 'w'
          ? 'White'
          : 'Black'
    // Captured pieces TAKEN BY this side (White took black pieces; Black took white pieces)
    const capturedColor: 'white' | 'black' = side === 'w' ? 'black' : 'white'
    const glyphs = captured[capturedColor]
    const adv = side === 'w' ? materialDiff : -materialDiff
    const taken =
      anim?.taken && (anim.taken.piece > 0) === (capturedColor === 'white')
        ? Math.abs(anim.taken.piece)
        : 0
    const popAt = taken ? glyphs.lastIndexOf(taken) : -1

    return (
      <div
        data-testid={`chess-player-${position}`}
        data-side={side}
        data-active={isSideTurn ? 'true' : undefined}
        className="flex h-8 items-center justify-between gap-2 rounded-xl border-[1.5px] px-2 transition-colors sm:h-9 sm:px-2.5"
        style={{
          backgroundColor: isSideTurn ? PARLOR_COLORS.turnActiveBg : PARLOR_COLORS.panelBg,
          borderColor: isSideTurn ? PARLOR_COLORS.turnActiveBorder : PARLOR_COLORS.panelBorder,
          color: PARLOR_COLORS.inkDeep,
        }}
      >
        <div className="flex min-w-0 shrink-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
            style={{
              backgroundColor: side === 'w' ? PARLOR_COLORS.sqDark : PARLOR_COLORS.sqLight,
            }}
          >
            <ChessPiece type={KING} white={side === 'w'} size="16px" tray />
          </span>
          <span className="truncate text-xs font-extrabold sm:text-[13px]">{name}</span>
          {isSideCheck ? (
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
              style={{ backgroundColor: PARLOR_COLORS.dangerBtnBg, color: PARLOR_COLORS.dangerBtnInk }}
            >
              Check
            </span>
          ) : isSideTurn ? (
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
              style={{
                backgroundColor: isSideCpu && thinking ? PARLOR_COLORS.forestBtnBg : PARLOR_COLORS.primaryBtnBg,
                color: PARLOR_COLORS.primaryBtnInk,
              }}
            >
              {isSideCpu && thinking ? 'Thinking' : 'Turn'}
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 overflow-hidden">
          <div
            className="flex flex-nowrap items-center justify-end overflow-hidden leading-none"
            aria-hidden="true"
            data-captured={capturedColor}
          >
            {glyphs.map((t, i) =>
              i === popAt ? (
                <span key={`pop${fxKey}`} className="cfx-pop -ml-1 first:ml-0" style={POP_STYLE}>
                  <ChessPiece type={t} white={capturedColor === 'white'} size="18px" tray />
                </span>
              ) : (
                <span key={i} className="-ml-1 first:ml-0">
                  <ChessPiece type={t} white={capturedColor === 'white'} size="18px" tray />
                </span>
              ),
            )}
          </div>
          {adv > 0 && (
            <span
              data-testid={`chess-adv-${side}`}
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums"
              style={{
                backgroundColor: PARLOR_COLORS.segmentTrackBg,
                color: PARLOR_COLORS.inkDeep,
              }}
            >
              +{adv}
            </span>
          )}
        </div>
      </div>
    )
  }

  const topSide: Color = whiteBottom ? 'b' : 'w'
  const bottomSide: Color = whiteBottom ? 'w' : 'b'
  const rankLabels = whiteBottom ? ['8', '7', '6', '5', '4', '3', '2', '1'] : ['1', '2', '3', '4', '5', '6', '7', '8']
  const fileLabels = whiteBottom ? ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] : ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']

  // Inline promotion popover anchor geometry (non-blocking, stays inside board bounds).
  const promoCell = pending ? screenCell(pending.to, whiteBottom) : null
  const promoLeftPct = promoCell ? Math.min(72, Math.max(28, (promoCell.col + 0.5) * 12.5)) : 50
  const promoAtBottom = promoCell ? promoCell.row >= 4 : false

  const canUndo = Boolean(stack && stack.states.length > 1 && !thinking && !over && !modalOpen && !pending)
  const canResign = Boolean(stack && stack.moves.length > 0 && !over && !modalOpen && !pending)

  const confirmHeading =
    pendingConfirm?.kind === 'resign'
      ? 'Resign this game?'
      : pendingConfirm?.kind === 'mode'
        ? `Switch to ${pendingConfirm.mode === 'cpu' ? 'vs CPU' : '2 Player'}?`
        : pendingConfirm?.kind === 'color'
          ? `Play as ${pendingConfirm.color === 'w' ? 'White' : 'Black'}?`
          : pendingConfirm?.kind === 'difficulty'
            ? `Switch to ${DIFFICULTY_LABELS[pendingConfirm.difficulty].label}?`
            : 'Start a new game?'

  const confirmBody =
    pendingConfirm?.kind === 'resign'
      ? mode === 'cpu'
        ? 'This will count as a loss against the computer.'
        : `${turnLabel} will forfeit the current game.`
      : `Current game (${stack!.moves.length} ${stack!.moves.length === 1 ? 'ply' : 'plies'}) will be cleared.`

  const confirmCta =
    pendingConfirm?.kind === 'resign'
      ? 'Resign'
      : pendingConfirm?.kind === 'new'
        ? 'Start fresh'
        : 'Switch & restart'

  return (
    <div
      ref={rootRef}
      data-chess-root=""
      data-modal-open={modalOpen ? 'true' : undefined}
      data-overlay-guard={overlayShielded ? 'true' : undefined}
      className="mx-auto w-full md:min-h-[648px] lg:min-h-[576px]"
    >
      <style>{CHESS_FX_CSS}</style>
      {/* Keep vs-CPU wins accessible to tests in 2P mode without polluting the 2P HUD */}
      {mode === 'two' && (
        <span className="sr-only" data-testid="chess-wins">
          {wins}
        </span>
      )}

      <GameShell
        compactHeader
        stats={hudStats}
        headerActions={headerActions}
        onNewGame={() => requestAction({ kind: 'new' })}
        newGameLabel="New"
        newGameDisabled={modalOpen}
        muted={muted}
        onToggleMute={toggleMuted}
        maxWidthClassName={maxWidthClass}
      >
        <div className="anim-board-in flex select-none flex-col gap-1 md:grid md:grid-cols-[auto_minmax(240px,1fr)] md:items-start md:gap-4">
          {/* ── LEFT / MAIN COLUMN: TOP BAR + WALNUT PARLOR BOARD + BOTTOM BAR ── */}
          <div className="chess-board-col relative flex flex-col gap-1">
            {renderPlayerBar(topSide, 'top')}

            {/* Board Frame + Overlays wrapper */}
            <div ref={overlaysWrapRef} className="relative">
              <div
                ref={boardWrapRef}
                className="rounded-xl p-[3px] shadow-[0_4px_0_#2b1808,0_8px_18px_rgba(31,18,7,0.22)] sm:p-1.5"
                style={{
                  background: `linear-gradient(180deg, ${PARLOR_COLORS.frameTop} 0%, ${PARLOR_COLORS.frameBottom} 100%)`,
                  border: `2px solid ${PARLOR_COLORS.frameEdge}`,
                }}
              >
                {/* Top-level grid with walnut left rank rail + 8×8 board + right bevel */}
                <div className="grid grid-cols-[11px_minmax(0,1fr)_2px] items-stretch gap-x-[2px] sm:grid-cols-[15px_minmax(0,1fr)_4px] sm:gap-x-1">
                  {/* External Rank Coordinates (1–8) — zero collision with pieces */}
                  <div
                    aria-hidden="true"
                    data-testid="chess-ranks"
                    className="grid grid-rows-8 items-center justify-items-center text-[9px] font-extrabold leading-none sm:text-[11px]"
                    style={{ color: PARLOR_COLORS.coordInk }}
                  >
                    {rankLabels.map((rk) => (
                      <span key={rk}>{rk}</span>
                    ))}
                  </div>

                  {/* 8×8 WAI-ARIA Grid (role="grid" > 8 role="row" > 8 role="gridcell") */}
                  <div
                    data-testid="chess-board"
                    role="grid"
                    aria-label="Chess board"
                    onPointerDown={() => warm()}
                    className="isolate grid aspect-square w-full grid-rows-8 overflow-hidden rounded-[4px]"
                    style={{
                      boxShadow: `0 0 0 1.5px ${PARLOR_COLORS.frameBrass}, 0 0 0 3px ${PARLOR_COLORS.frameEdge}`,
                    }}
                  >
                    {rows8.map((r) => (
                      <div key={r} role="row" className="grid grid-cols-8">
                        {rows8.map((c) => {
                          const rank = whiteBottom ? 7 - r : r
                          const file = whiteBottom ? c : 7 - c
                          const square = sq(rank, file)
                          const light = (rank + file) % 2 === 1
                          const piece = current.board[square]
                          const isSel = selected === square
                          const isDest = destTargets.has(square)
                          const isCheck = square === checkedKingSq
                          const isPickable = movableFrom.has(square)
                          const lastRole = lastMove
                            ? square === lastMove.from
                              ? 'from'
                              : square === lastMove.to
                                ? 'to'
                                : null
                            : null
                          const slide = slideTo.get(square)
                          const taken = anim?.taken && anim.taken.square === square ? anim.taken.piece : 0
                          const falling = mated && isCheck && animMove !== null

                          const name = squareName(square)
                          const pieceName = piece
                            ? `${piece > 0 ? 'white' : 'black'} ${PIECE_NAME[Math.abs(piece)]}`
                            : 'empty'
                          const label = `${name}, ${pieceName}${isDest ? ' — move here' : ''}${isCheck ? ' — in check' : ''}`
                          const clickable = humanToMove && (isDest || isPickable)
                          const isFocusedSq = square === focusSq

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
                              ref={(el) => {
                                cellRefs.current[square] = el
                              }}
                              type="button"
                              role="gridcell"
                              aria-label={label}
                              aria-selected={isSel || undefined}
                              aria-disabled={!clickable && !isSel ? 'true' : undefined}
                              tabIndex={modalOpen || Boolean(pending) ? -1 : isFocusedSq ? 0 : -1}
                              data-last-move={lastRole ?? undefined}
                              data-square={name}
                              onFocus={() => setFocusSq(square)}
                              onKeyDown={(e) => onCellKeyDown(e, r, c)}
                              onClick={() => onSquare(square)}
                              style={{ backgroundColor: light ? PARLOR_COLORS.sqLight : PARLOR_COLORS.sqDark }}
                              className={`ch-cell relative aspect-square w-full transition-[filter] focus:outline-none ${
                                clickable ? 'cursor-pointer hover:brightness-[1.06]' : 'cursor-default'
                              }`}
                            >
                              {lastRole && <LastMoveFill light={light} />}
                              {isCheck && <CheckMark key={animMove ? `c${fxKey}` : 'c'} pulse={animMove !== null} mate={mated} />}
                              {mated && animMove && lastRole === 'to' && <MateGlow />}
                              {isSel && <SelectCorners light={light} />}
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
                              {isDest && <MoveHint capture={piece !== 0} light={light} />}
                            </button>
                          )
                        })}
                      </div>
                    ))}
                  </div>

                  {/* Symmetrical right bevel spacer */}
                  <div aria-hidden="true" />
                </div>

                {/* External File Coordinates (a–h) — aligned 1:1 with the 8 columns */}
                <div className="mt-0.5 grid grid-cols-[11px_minmax(0,1fr)_2px] gap-x-[2px] sm:mt-1 sm:grid-cols-[15px_minmax(0,1fr)_4px] sm:gap-x-1">
                  <div aria-hidden="true" />
                  <div
                    aria-hidden="true"
                    data-testid="chess-files"
                    className="grid grid-cols-8 items-center justify-items-center text-[9px] font-extrabold leading-none sm:text-[11px]"
                    style={{ color: PARLOR_COLORS.coordInk }}
                  >
                    {fileLabels.map((fl) => (
                      <span key={fl}>{fl}</span>
                    ))}
                  </div>
                  <div aria-hidden="true" />
                </div>
              </div>

              {/* Non-Blocking Inline Promotion Popover anchored to promotion file (0 full-board blur!) */}
              {pending && (
                <div
                  ref={promoPopoverRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Choose promotion piece"
                  data-testid="chess-promotion"
                  className="absolute z-30 -translate-x-1/2 rounded-2xl border-[2.5px] p-2 shadow-2xl"
                  style={{
                    left: `${promoLeftPct}%`,
                    top: promoAtBottom ? undefined : '8px',
                    bottom: promoAtBottom ? '8px' : undefined,
                    backgroundColor: PARLOR_COLORS.promoBg,
                    borderColor: PARLOR_COLORS.promoBorder,
                    boxShadow: `0 5px 0 ${PARLOR_COLORS.confirmShadow}, 0 12px 24px rgba(31,18,7,0.38)`,
                    color: PARLOR_COLORS.inkDeep,
                  }}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">Promote to</span>
                    <button
                      type="button"
                      data-testid="chess-promo-cancel"
                      aria-label="Cancel promotion"
                      onClick={cancelPending}
                      className="btn-press ch-focus ch-secondary-btn flex h-11 w-11 items-center justify-center rounded-lg"
                    >
                      <CloseIcon />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {PROMO_ORDER.map((t) => {
                      const mv = pending.moves.find((m) => m.promotion === t)
                      if (!mv) return null
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            warm()
                            doMove(mv)
                          }}
                          aria-label={`Promote to ${PROMO_NAME[t]}`}
                          data-promo={PIECE_NAME[t]}
                          className="btn-press ch-focus flex h-11 w-11 items-center justify-center rounded-xl border-[1.5px] transition-colors"
                          style={{
                            backgroundColor: PARLOR_COLORS.sqLight,
                            borderColor: PARLOR_COLORS.promoBorder,
                          }}
                        >
                          <ChessPiece type={t} white={current.turn === 'w'} size="32px" />
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* UX #8 Confirm Modal (Tab-trapped, Esc-dismissable, restores trigger focus) */}
              {pendingConfirm && (
                <div
                  ref={confirmModalRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label={confirmHeading}
                  data-testid="chess-confirm-modal"
                  className="absolute inset-0 z-30 flex items-center justify-center rounded-xl p-3"
                  style={{ backgroundColor: PARLOR_COLORS.overlayBackdrop }}
                >
                  <div
                    className="flex w-full max-w-[300px] flex-col items-center gap-3 rounded-2xl border-[3px] px-5 py-4 text-center"
                    style={{
                      backgroundColor: PARLOR_COLORS.confirmBg,
                      borderColor: PARLOR_COLORS.confirmBorder,
                      boxShadow: `0 5px 0 ${PARLOR_COLORS.confirmShadow}`,
                      color: PARLOR_COLORS.inkDeep,
                    }}
                  >
                    <p className="text-lg font-extrabold leading-tight">{confirmHeading}</p>
                    <p className="text-xs font-semibold sm:text-sm" style={{ color: PARLOR_COLORS.inkSoft }}>
                      {confirmBody}
                    </p>
                    <div className="flex w-full items-center justify-center gap-2">
                      <button
                        ref={confirmCancelBtnRef}
                        type="button"
                        data-testid="chess-confirm-cancel"
                        onClick={cancelConfirm}
                        className="btn-press ch-focus ch-secondary-btn min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                      >
                        Keep playing
                      </button>
                      <button
                        type="button"
                        data-testid="chess-confirm-yes"
                        onClick={acceptConfirm}
                        className={`btn-press ch-focus ${
                          pendingConfirm.kind === 'resign' ? 'ch-danger-btn' : 'ch-primary-btn'
                        } min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold sm:text-sm`}
                      >
                        {confirmCta}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Non-Blocking Game-Over Overlays (cozy garden tone, keepSeat, 400ms shield, View board toggle, collapsed leaderboard on CPU win only) */}
              <GameOverlay
                show={showOverlay && winnerColor !== null && humanWon}
                variant="win"
                title={resignedBy !== null ? 'Resignation' : 'Checkmate!'}
                testId="chess-result-win"
                tone="cozy"
                compact
                keepSeat
                noBoard
              >
                <EndSummary
                  mode={mode}
                  moves={fullMoveCount}
                  subtitle={mode === 'cpu' ? 'You win.' : `${winnerLabel} wins.`}
                  winnerLabel={winnerLabel}
                  wins={wins}
                  humanWon
                  nextTier={nextTier}
                  leaderboardExpanded={leaderboardExpanded}
                  onToggleLeaderboard={() => {
                    if (overlayShielded) return
                    setLeaderboardExpanded((v) => !v)
                  }}
                  onPlayAgain={() => {
                    if (overlayShielded) return
                    warm()
                    restart()
                  }}
                  onStepUp={(d) => {
                    if (overlayShielded) return
                    warm()
                    difficultyRef.current = d
                    setDifficulty(d)
                    restart()
                  }}
                  onViewBoard={() => {
                    if (overlayShielded) return
                    setViewingBoard(true)
                  }}
                  shown={resultShown}
                />
              </GameOverlay>

              <GameOverlay
                show={showOverlay && cpuWon}
                variant="lose"
                title={resignedBy !== null ? 'Resigned' : 'Checkmate'}
                testId="chess-result-lose"
                tone="cozy"
                compact
                keepSeat
                noBoard
              >
                <EndSummary
                  mode={mode}
                  moves={fullMoveCount}
                  subtitle="The computer wins."
                  winnerLabel={winnerLabel}
                  wins={wins}
                  humanWon={false}
                  nextTier={null}
                  leaderboardExpanded={false}
                  onToggleLeaderboard={() => {}}
                  onPlayAgain={() => {
                    if (overlayShielded) return
                    warm()
                    restart()
                  }}
                  onStepUp={() => {}}
                  onViewBoard={() => {
                    if (overlayShielded) return
                    setViewingBoard(true)
                  }}
                  shown={resultShown}
                />
              </GameOverlay>

              <GameOverlay
                show={showOverlay && isDrawResult}
                variant="draw"
                title={boardOutcome === 'stalemate' ? 'Stalemate' : 'Draw'}
                testId="chess-result-draw"
                tone="cozy"
                compact
                keepSeat
                noBoard
              >
                <EndSummary
                  mode={mode}
                  moves={fullMoveCount}
                  subtitle="The game is a draw."
                  winnerLabel="Draw"
                  wins={wins}
                  humanWon={false}
                  nextTier={null}
                  leaderboardExpanded={false}
                  onToggleLeaderboard={() => {}}
                  onPlayAgain={() => {
                    if (overlayShielded) return
                    warm()
                    restart()
                  }}
                  onStepUp={() => {}}
                  onViewBoard={() => {
                    if (overlayShielded) return
                    setViewingBoard(true)
                  }}
                  shown={resultShown}
                />
              </GameOverlay>
            </div>

            {renderPlayerBar(bottomSide, 'bottom')}
          </div>

          {/* ── RIGHT PANEL (Tablet/Desktop) + MOBILE BOTTOM ACTION BAR & STATUS ── */}
          <div data-testid="chess-controls" className="flex flex-col gap-1 md:gap-2">
            {/* Tablet/Desktop Match Settings Card (Mode, Difficulty, Side — 0px height shift between CPU & 2P!) */}
            <div
              className="hidden flex-col gap-2 rounded-2xl border-2 p-2.5 md:flex"
              style={{
                backgroundColor: PARLOR_COLORS.panelBg,
                borderColor: PARLOR_COLORS.panelBorder,
                color: PARLOR_COLORS.inkDeep,
              }}
            >
              <div
                className="grid w-full grid-cols-2 gap-0.5 rounded-xl border-2 p-0.5"
                style={{ backgroundColor: PARLOR_COLORS.segmentTrackBg, borderColor: PARLOR_COLORS.segmentBorder }}
                role="group"
                aria-label="Mode"
              >
                {(['cpu', 'two'] as const).map((m) => {
                  const active = mode === m
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      disabled={modalOpen}
                      onClick={(e) => requestAction({ kind: 'mode', mode: m }, e.currentTarget)}
                      className="btn-press ch-focus flex h-11 min-w-[44px] items-center justify-center rounded-lg px-2 text-xs font-extrabold whitespace-nowrap transition-colors"
                      style={{
                        backgroundColor: active ? PARLOR_COLORS.segmentActiveBg : PARLOR_COLORS.segmentInactiveBg,
                        color: active ? PARLOR_COLORS.segmentActiveInk : PARLOR_COLORS.segmentInactiveInk,
                      }}
                    >
                      {m === 'cpu' ? 'vs CPU' : '2 Player'}
                    </button>
                  )
                })}
              </div>

              {/* Fixed-height secondary slot (98px): CPU Color+Difficulty OR 2P Scoreboard -> 0px vertical shift */}
              {mode === 'cpu' ? (
                <div className="flex min-h-[100px] flex-col justify-between gap-2">
                  <div
                    className="grid w-full grid-cols-2 gap-0.5 rounded-xl border-2 p-0.5"
                    style={{ backgroundColor: PARLOR_COLORS.segmentTrackBg, borderColor: PARLOR_COLORS.segmentBorder }}
                    role="group"
                    aria-label="Your colour"
                  >
                    {(['w', 'b'] as const).map((c) => {
                      const active = playerColor === c
                      return (
                        <button
                          key={c}
                          type="button"
                          aria-pressed={active}
                          disabled={modalOpen}
                          onClick={(e) => requestAction({ kind: 'color', color: c }, e.currentTarget)}
                          className="btn-press ch-focus flex h-11 min-w-[44px] items-center justify-center rounded-lg px-2 text-xs font-extrabold whitespace-nowrap transition-colors"
                          style={{
                            backgroundColor: active ? PARLOR_COLORS.segmentActiveBg : PARLOR_COLORS.segmentInactiveBg,
                            color: active ? PARLOR_COLORS.segmentActiveInk : PARLOR_COLORS.segmentInactiveInk,
                          }}
                        >
                          {c === 'w' ? 'White' : 'Black'}
                        </button>
                      )
                    })}
                  </div>

                  <div
                    className="grid w-full grid-cols-3 gap-0.5 rounded-xl border-2 p-0.5"
                    style={{ backgroundColor: PARLOR_COLORS.segmentTrackBg, borderColor: PARLOR_COLORS.segmentBorder }}
                    role="group"
                    aria-label="Difficulty"
                  >
                    {DIFFICULTIES.map((d) => {
                      const active = difficulty === d
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-label={DIFFICULTY_LABELS[d].label}
                          aria-pressed={active}
                          disabled={modalOpen}
                          onClick={(e) => requestAction({ kind: 'difficulty', difficulty: d }, e.currentTarget)}
                          className="btn-press ch-focus flex h-11 min-w-[44px] items-center justify-center rounded-lg px-1 text-xs font-extrabold whitespace-nowrap transition-colors"
                          style={{
                            backgroundColor: active ? PARLOR_COLORS.segmentActiveBg : PARLOR_COLORS.segmentInactiveBg,
                            color: active ? PARLOR_COLORS.segmentActiveInk : PARLOR_COLORS.segmentInactiveInk,
                          }}
                        >
                          <span className="lg:hidden">{DIFFICULTY_LABELS[d].short}</span>
                          <span className="hidden lg:inline">{DIFFICULTY_LABELS[d].label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div
                  data-testid="chess-2p-card"
                  className="flex min-h-[100px] flex-col justify-center gap-2 rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: PARLOR_COLORS.segmentInactiveBg,
                    borderColor: PARLOR_COLORS.panelBorder,
                  }}
                >
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span>Local Pass &amp; Play</span>
                    <span className="tabular-nums" style={{ color: PARLOR_COLORS.statAccentInk }}>
                      W {twoScore.white} – {twoScore.black} B
                    </span>
                  </div>
                  <p className="text-xs font-semibold leading-snug" style={{ color: PARLOR_COLORS.inkSoft }}>
                    White opens. Local 2P matches track separately from vs CPU wins.
                  </p>
                </div>
              )}
            </div>

            {/* Tablet/Desktop 2-Column Algebraic Move History (SAN) Ledger */}
            <div
              className="hidden flex-col overflow-hidden rounded-2xl border-2 md:flex"
              style={{
                backgroundColor: PARLOR_COLORS.panelBg,
                borderColor: PARLOR_COLORS.panelBorder,
                color: PARLOR_COLORS.inkDeep,
              }}
            >
              <div
                className="flex items-center justify-between border-b px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: PARLOR_COLORS.segmentTrackBg,
                  borderColor: PARLOR_COLORS.panelBorder,
                }}
              >
                <span>Move History</span>
                <span className="tabular-nums" style={{ color: PARLOR_COLORS.inkSoft }}>
                  {stack!.moves.length} {stack!.moves.length === 1 ? 'ply' : 'plies'}
                </span>
              </div>
              <div
                ref={sanListRef}
                data-testid="chess-move-list"
                className="h-[208px] overflow-y-auto px-2 py-1 text-xs tabular-nums lg:h-[124px]"
              >
                {sanPairs.length === 0 ? (
                  <p className="px-1 py-6 text-center text-xs font-semibold" style={{ color: PARLOR_COLORS.inkSoft }}>
                    Moves will appear here in algebraic notation.
                  </p>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {sanPairs.map((pair, idx) => {
                      const isLastWhite = pair.whiteIdx === stack!.moves.length - 1
                      const isLastBlack = pair.blackIdx === stack!.moves.length - 1
                      return (
                        <div
                          key={pair.num}
                          className="grid grid-cols-[2rem_1fr_1fr] items-center rounded-md px-1.5 py-1 font-bold"
                          style={{ backgroundColor: idx % 2 === 1 ? PARLOR_COLORS.sanRowAlt : 'transparent' }}
                        >
                          <span style={{ color: PARLOR_COLORS.inkSoft }}>{pair.num}.</span>
                          <span
                            className="rounded px-1.5 py-0.5"
                            style={{ backgroundColor: isLastWhite ? PARLOR_COLORS.sanLastBg : 'transparent' }}
                          >
                            {pair.white}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5"
                            style={{ backgroundColor: isLastBlack ? PARLOR_COLORS.sanLastBg : 'transparent' }}
                          >
                            {pair.black ?? ''}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Tactical Action Bar: Undo / Flip / Resign (or Review mode Show Result + New Game) — ALL 44px! */}
            {viewingBoard && resultShown ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="chess-show-result"
                  onClick={() => setViewingBoard(false)}
                  className="btn-press ch-focus ch-forest-btn inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm"
                >
                  <EyeIcon />
                  <span>Show Result</span>
                </button>
                <button
                  type="button"
                  data-testid="chess-review-new"
                  onClick={() => {
                    warm()
                    restart()
                  }}
                  className="btn-press ch-focus ch-primary-btn inline-flex h-11 shrink-0 items-center justify-center rounded-xl px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm"
                >
                  New Game
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="chess-undo-btn"
                  onClick={undo}
                  disabled={!canUndo}
                  className="btn-press ch-focus ch-secondary-btn ch-tool-btn inline-flex h-11 items-center justify-center gap-1 rounded-xl px-1.5 text-xs font-extrabold whitespace-nowrap"
                >
                  <UndoIcon />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  data-testid="chess-flip-btn"
                  disabled={modalOpen}
                  onClick={() => {
                    warm()
                    setFlipped((f) => !f)
                    setFx(null)
                  }}
                  className="btn-press ch-focus ch-secondary-btn ch-tool-btn inline-flex h-11 items-center justify-center gap-1 rounded-xl px-1.5 text-xs font-extrabold whitespace-nowrap"
                >
                  <FlipIcon />
                  <span>Flip</span>
                </button>
                <button
                  type="button"
                  data-testid="chess-resign-btn"
                  disabled={!canResign}
                  onClick={(e) => requestAction({ kind: 'resign' }, e.currentTarget)}
                  className="btn-press ch-focus ch-secondary-btn ch-tool-btn inline-flex h-11 items-center justify-center gap-1 rounded-xl px-1.5 text-xs font-extrabold whitespace-nowrap"
                >
                  <ResignIcon />
                  <span>Resign</span>
                </button>
              </div>
            )}

            {/* Live Status Line (device-aware Tap vs Click; compact 1-line on mobile so 360×740 has 0px fold clipping) */}
            <p
              data-testid="chess-status"
              role="status"
              aria-live="polite"
              className="truncate rounded-xl border px-2.5 py-1 text-center text-xs font-bold md:whitespace-normal md:py-1.5 md:text-left"
              style={{
                backgroundColor: PARLOR_COLORS.panelBg,
                borderColor: PARLOR_COLORS.panelBorder,
                color: PARLOR_COLORS.inkDeep,
              }}
            >
              {statusBase ?? (
                <>
                  <span className="sm:hidden">{statusMobile}</span>
                  <span className="hidden sm:inline">{statusDesktop}</span>
                </>
              )}
            </p>

            {/* Desktop Keyboard Shortcut Guide */}
            <p
              className="hidden px-1 text-[11px] font-semibold leading-snug md:block"
              style={{ color: PARLOR_COLORS.inkSoft }}
            >
              Keys: Arrows move · Enter/Space play · U undo · F flip · N new game · Esc cancel.
            </p>
          </div>
        </div>
      </GameShell>
    </div>
  )
}

function EndSummary({
  mode,
  moves,
  subtitle,
  winnerLabel,
  wins,
  humanWon,
  nextTier,
  leaderboardExpanded,
  onToggleLeaderboard,
  onPlayAgain,
  onStepUp,
  onViewBoard,
  shown,
}: {
  mode: Mode
  moves: number
  subtitle: string
  winnerLabel: string
  wins: number
  humanWon: boolean
  nextTier: Difficulty | null
  leaderboardExpanded: boolean
  onToggleLeaderboard: () => void
  onPlayAgain: () => void
  onStepUp: (d: Difficulty) => void
  onViewBoard: () => void
  shown: boolean
}) {
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <p data-testid="chess-end-subtitle" className="text-xs font-bold" style={{ color: PARLOR_COLORS.inkDeep }}>
        {subtitle}
      </p>

      <div className="grid w-full grid-cols-2 gap-1.5">
        <div
          className="rounded-lg border px-2 py-1 text-center"
          style={{
            backgroundColor: PARLOR_COLORS.overlayStatBg,
            borderColor: PARLOR_COLORS.overlayStatBorder,
            color: PARLOR_COLORS.inkDeep,
          }}
        >
          <div className="text-[10px] font-bold uppercase" style={{ color: PARLOR_COLORS.inkSoft }}>
            Moves
          </div>
          <div className="text-sm font-extrabold tabular-nums">{moves}</div>
        </div>
        <div
          className="rounded-lg border px-2 py-1 text-center"
          style={{
            backgroundColor: PARLOR_COLORS.overlayStatBg,
            borderColor: PARLOR_COLORS.overlayStatBorder,
            color: PARLOR_COLORS.inkDeep,
          }}
        >
          <div className="text-[10px] font-bold uppercase" style={{ color: PARLOR_COLORS.inkSoft }}>
            {mode === 'cpu' ? 'YOUR WINS' : 'WINNER'}
          </div>
          <div className="text-sm font-extrabold tabular-nums">
            {mode === 'cpu' ? wins : winnerLabel}
          </div>
        </div>
      </div>

      <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          data-testid="chess-play-again"
          onClick={onPlayAgain}
          className="btn-press ch-focus ch-primary-btn inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3 text-xs font-extrabold"
        >
          {humanWon || mode === 'two' ? 'New Game' : 'Try again'}
        </button>

        {nextTier && (
          <button
            type="button"
            data-testid={`chess-try-${nextTier}`}
            onClick={() => onStepUp(nextTier)}
            className="btn-press ch-focus ch-forest-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold"
          >
            <StepUpIcon />
            <span>Try {DIFFICULTY_LABELS[nextTier].label}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="chess-view-board"
          onClick={onViewBoard}
          className="btn-press ch-focus ch-secondary-btn inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold"
        >
          <EyeIcon />
          <span>View board</span>
        </button>
      </div>

      {/* Collapsible weekly leaderboard submit — strictly ONLY on vs CPU win (never on CPU loss, draw, or 2P) */}
      {mode === 'cpu' && humanWon && (
        <div className="flex w-full flex-col items-center gap-1.5">
          <button
            type="button"
            data-testid="chess-lb-toggle"
            aria-expanded={leaderboardExpanded}
            onClick={onToggleLeaderboard}
            className="btn-press ch-focus ch-secondary-btn inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
          >
            <TrophyIcon />
            <span>{leaderboardExpanded ? 'Hide leaderboard submit' : 'Submit best to leaderboard'}</span>
          </button>
          {leaderboardExpanded && (
            <div data-testid="chess-lb-drawer" className="flex w-full flex-col items-center gap-1 pt-0.5">
              <LeaderboardStrip show={shown} tone="garden" />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
