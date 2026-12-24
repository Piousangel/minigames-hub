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
  aiMove,
  canUndoSnapshot,
  cloneState,
  isOwnPit,
  moveDetail,
  newGame,
  ownPits,
  P0_STORE,
  P1_STORE,
  previewMove,
  storeOf,
  winner,
  type Difficulty,
  type GameState,
  type Player,
  type UndoSnapshot,
  type Winner,
} from '@/lib/games/mancala/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordResult } from '@/lib/gameStats'
import { GameOverlay, GameShell } from '@/components/game-shell'
import {
  CloseIcon,
  EyeIcon,
  formatPitAriaLabel,
  getVisibleFocusables,
  MANCALA_COLORS,
  MANCALA_STYLE,
  OVERLAY_SHIELD_MS,
  OwnerGlyph,
  PebbleCluster,
  ResultEmblemSvg,
  RuleDiagramSvg,
  RulesIcon,
  SettingsIcon,
  SoundIcon,
  StorePebbles,
  UndoIcon,
} from './MancalaFx'

// Bottom / left player (You / P1, store 6) is 0; top / right player (CPU / P2, store 13) is 1.
const HUMAN: Player = 0
const CPU: Player = 1
// Canonical game slug (matches GameRenderer `case 'mancala'` & `best:mancala` storage key).
const GAME_SLUG = 'mancala'

type Mode = 'cpu' | 'two'

type PendingConfirm =
  | { kind: 'new' }
  | { kind: 'mode'; mode: Mode }
  | { kind: 'difficulty'; difficulty: Difficulty }
  | null

interface LastMoveInfo {
  actor: Player
  from: number
  last: number
  capturedOpposite: number | null
  gained: number
  extraTurn: boolean
}

interface CalloutInfo {
  text: string
  tone: 'extra' | 'capture'
  key: number
}

const STEP_MS = 160 // per-stone sow tick
const FX_MS = 520 // pause to show a capture / extra-turn flourish
const CPU_DELAY = 480
const CPU_DELAY_REDUCED = 160
const CALLOUT_MS = 2200
const MAX_UNDO = 40

interface WinRecord {
  w: number // human wins vs CPU
  l: number // CPU wins
  d: number // draws
}
const EMPTY_RECORD: WinRecord = { w: 0, l: 0, d: 0 }

// Board display order: top row runs right→left (12…7 counterclockwise), bottom
// row left→right (0…5). Vertically aligned in landscape and horizontally aligned in portrait.
const TOP_ROW = [12, 11, 10, 9, 8, 7]
const BOTTOM_ROW = [0, 1, 2, 3, 4, 5]

const DIFF_SHORT: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Med',
  hard: 'Hard',
}

const DIFF_LABEL: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
}

const NEXT_DIFF: Partial<Record<Difficulty, Difficulty>> = {
  easy: 'medium',
  medium: 'hard',
}

/** Re-exported stone cluster component (backward-compatible export name). */
export function Stones({ count, tone }: { count: number; tone: 'you' | 'cpu' }) {
  return <PebbleCluster count={count} tone={tone} />
}

export function GameMancala({ storageKey }: { storageKey: string }) {
  // Deterministic initial state avoids a 1-frame loading-box collapse (0.0000 cold CLS).
  const [state, setState] = useState<GameState>(() => newGame())
  const [displayPits, setDisplayPits] = useState<number[]>(() => [...state.pits])
  const [mode, setMode] = useState<Mode>('cpu')
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [record, setRecord] = useState<WinRecord>(EMPTY_RECORD)
  const [sessionScore, setSessionScore] = useState<{ p1: number; p2: number }>({ p1: 0, p2: 0 })
  const [thinking, setThinking] = useState(false)
  // Reactive lock: true while a sow animates or the CPU thinks. Mirrors busyRef
  // (busyRef is the synchronous guard for handlers/timers; busy drives render).
  const [busy, setBusy] = useState(false)
  const [active, setActive] = useState<{ pit: number; key: number } | null>(null)
  const [captureFx, setCaptureFx] = useState<{ pit: number; opposite: number; key: number } | null>(null)
  const [callout, setCallout] = useState<CalloutInfo | null>(null)
  const [lastMove, setLastMove] = useState<LastMoveInfo | null>(null)
  const [previewPit, setPreviewPit] = useState<number | null>(null)
  const [rovingPit, setRovingPit] = useState<number>(0)
  const [history, setHistory] = useState<UndoSnapshot[]>([])
  const [matchCaptures, setMatchCaptures] = useState(0)
  const [matchExtraTurns, setMatchExtraTurns] = useState(0)
  const [moveCount, setMoveCount] = useState(0)

  // Modals, View Board toggle, UX #8 confirm & 400ms overlay pointer shield
  const [overlayHidden, setOverlayHidden] = useState(false)
  const [overlayArmed, setOverlayArmed] = useState(true)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const stateRef = useRef<GameState>(state)
  const modeRef = useRef<Mode>('cpu')
  const difficultyRef = useRef<Difficulty>('medium')
  const recordRef = useRef<WinRecord>(EMPTY_RECORD)
  const busyRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const calloutTimerRef = useRef<number | null>(null)
  const shieldTimerRef = useRef<number | null>(null)
  const overlayArmedRef = useRef(true)
  const modalOpenRef = useRef(false)
  const cpuWaitingRef = useRef(false)
  const cpuDeferredRef = useRef(false)
  const deferredFinishRef = useRef<GameState | null>(null)
  const rovingPitRef = useRef(0)
  const genRef = useRef(0)
  const pulseRef = useRef(0)
  const matchStatsRef = useRef({ captures: 0, extraTurns: 0, moveCount: 0 })

  const boardRef = useRef<HTMLDivElement | null>(null)
  const boardInertRef = useRef<HTMLDivElement | null>(null)
  const overlayWrapRef = useRef<HTMLDivElement | null>(null)
  const confirmDialogRef = useRef<HTMLDivElement | null>(null)
  const rulesDialogRef = useRef<HTMLDivElement | null>(null)
  const settingsDialogRef = useRef<HTMLDivElement | null>(null)
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null)
  const showResultBtnRef = useRef<HTMLButtonElement | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const pitBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({})

  const lock = useCallback((v: boolean) => {
    busyRef.current = v
    setBusy(v)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    cpuWaitingRef.current = false
  }, [])

  const pauseCpuIfPending = useCallback(() => {
    if (cpuWaitingRef.current) {
      clearTimer()
      cpuDeferredRef.current = true
    }
  }, [clearTimer])

  const clearCalloutTimer = useCallback(() => {
    if (calloutTimerRef.current !== null) {
      window.clearTimeout(calloutTimerRef.current)
      calloutTimerRef.current = null
    }
  }, [])

  const clearShieldTimer = useCallback(() => {
    if (shieldTimerRef.current !== null) {
      window.clearTimeout(shieldTimerRef.current)
      shieldTimerRef.current = null
    }
  }, [])

  const showCallout = useCallback(
    (text: string, tone: 'extra' | 'capture') => {
      clearCalloutTimer()
      const key = ++pulseRef.current
      setCallout({ text, tone, key })
      calloutTimerRef.current = window.setTimeout(() => {
        setCallout((cur) => (cur && cur.key === key ? null : cur))
      }, CALLOUT_MS)
    },
    [clearCalloutTimer],
  )

  const commit = useCallback((s: GameState) => {
    stateRef.current = s
    setState(s)
  }, [])

  const setDisplay = useCallback((pits: number[]) => {
    setDisplayPits(pits)
  }, [])

  const bumpRecord = useCallback(
    (key: keyof WinRecord) => {
      const next = { ...recordRef.current, [key]: recordRef.current[key] + 1 }
      recordRef.current = next
      setRecord(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // ignore storage failures (private mode / quota)
      }
    },
    [storageKey],
  )

  // End-of-game side effects (sound + record). `w` is the confirmed winner.
  const resolve = useCallback(
    (w: Winner) => {
      // 2P local match: track local session score only; never pollute CPU stats/leaderboard.
      if (modeRef.current === 'two') {
        if (w === 'draw') play('flip')
        else play('win')
        setSessionScore((prev) => ({
          p1: prev.p1 + (w === HUMAN ? 1 : 0),
          p2: prev.p2 + (w === CPU ? 1 : 0),
        }))
        lock(false)
        setThinking(false)
        return
      }
      // CPU mode draw: record neutral outcome 'draw' (never misclassify as 'lose').
      // Uses GAME_SLUG directly (win/lose line below stays verbatim for pr-guard compatibility).
      if (w === 'draw') {
        play('flip')
        bumpRecord('d')
        recordResult(GAME_SLUG, { won: false, outcome: 'draw' })
        lock(false)
        setThinking(false)
        return
      }
      const humanWon = w === HUMAN
      if (humanWon) play('win')
      else play('lose')
      bumpRecord(w === HUMAN ? 'w' : 'l')
      // 개인 기록(트로피): 완료 1판 = plays++, 사람 승리만 wins++.
      recordResult(storageKey.replace(/^best:/, ''), { won: humanWon })
      lock(false)
      setThinking(false)
    },
    [bumpRecord, lock, play, storageKey],
  )

  const scheduleCpu = useCallback(() => {
    setThinking(true)
    if (modalOpenRef.current) {
      cpuWaitingRef.current = false
      cpuDeferredRef.current = true
      return
    }
    cpuDeferredRef.current = false
    const delay = reducedRef.current ? CPU_DELAY_REDUCED : CPU_DELAY
    clearTimer()
    cpuWaitingRef.current = true
    timerRef.current = window.setTimeout(() => {
      cpuWaitingRef.current = false
      if (modalOpenRef.current) {
        cpuDeferredRef.current = true
        return
      }
      const s = stateRef.current
      if (!s || modeRef.current !== 'cpu' || s.turn !== CPU || winner(s) !== null) {
        setThinking(false)
        lock(false)
        return
      }
      const pit = aiMove(s, difficultyRef.current)
      setThinking(false)
      if (pit === null) {
        lock(false)
        return
      }
      runMoveRef.current(s, pit)
    }, delay)
  }, [clearTimer, lock, reducedRef])

  // Hand off after a move fully resolves: end the game, let the CPU reply, or
  // unlock the board for the (same or next) human.
  const finalizeMove = useCallback(
    (next: GameState) => {
      // If a blocking modal (Confirm / Rules / Settings) opened mid-sow, defer finalization
      // until the modal closes so game-over stats/CPU reply never fire behind a modal.
      if (modalOpenRef.current) {
        deferredFinishRef.current = next
        return
      }
      commit(next)
      const w = winner(next)
      if (w !== null) {
        resolve(w)
        return
      }
      if (modeRef.current === 'cpu' && next.turn === CPU) {
        scheduleCpu()
      } else {
        lock(false)
        // Keep roving focus on a legal pit of the active side if focus is inside the board.
        const activeSidePits = ownPits(next.turn)
        const legalNext = activeSidePits.filter((idx) => next.pits[idx] > 0)
        if (legalNext.length > 0 && !legalNext.includes(rovingPitRef.current)) {
          const prev = rovingPitRef.current
          const nearest = legalNext.reduce((best, cur) =>
            Math.abs(cur - prev) < Math.abs(best - prev) ? cur : best,
          )
          rovingPitRef.current = nearest
          setRovingPit(nearest)
          if (
            typeof document !== 'undefined' &&
            boardRef.current &&
            document.activeElement &&
            boardRef.current.contains(document.activeElement)
          ) {
            const target = pitBtnRefs.current[nearest]
            if (target) {
              window.requestAnimationFrame(() => target.focus())
            }
          }
        }
      }
    },
    [commit, lock, resolve, scheduleCpu],
  )

  // Animate a full move (sow one stone at a time, then capture / extra-turn),
  // committing the resulting state when the flourish finishes.
  const runMove = useCallback(
    (from: GameState, pit: number) => {
      const detail = moveDetail(from, pit)
      if (!detail) return
      setCaptureFx(null)
      setPreviewPit(null)
      lock(true)
      const gen = ++genRef.current
      const reduced = reducedRef.current
      const mover = from.turn
      const myStore = storeOf(mover)

      const work = [...from.pits]
      work[pit] = 0
      setDisplay([...work])
      setActive({ pit, key: ++pulseRef.current })

      const finish = () => {
        if (detail.capture) {
          const { pit: cp, opposite, gained } = detail.capture
          work[cp] = 0
          work[opposite] = 0
          work[myStore] += gained
          setCaptureFx({ pit: cp, opposite, key: ++pulseRef.current })
          play('match')
          if (mover === HUMAN || modeRef.current === 'two') {
            matchStatsRef.current.captures += 1
            setMatchCaptures(matchStatsRef.current.captures)
          }
          showCallout(`Captured +${gained}!`, 'capture')
        }
        setDisplay([...detail.state.pits])
        setActive(null)
        if (detail.extraTurn) {
          if (mover === HUMAN || modeRef.current === 'two') {
            matchStatsRef.current.extraTurns += 1
            setMatchExtraTurns(matchStatsRef.current.extraTurns)
          }
          showCallout('Extra turn!', 'extra')
          play('flip')
        }
        setLastMove({
          actor: mover,
          from: pit,
          last: detail.last,
          capturedOpposite: detail.capture ? detail.capture.opposite : null,
          gained: detail.capture ? detail.capture.gained : 0,
          extraTurn: detail.extraTurn,
        })
        const post = (detail.capture || detail.extraTurn) && !reduced ? FX_MS : 0
        clearTimer()
        timerRef.current = window.setTimeout(() => {
          if (genRef.current === gen) finalizeMove(detail.state)
        }, post)
      }

      if (reduced) {
        for (const idx of detail.path) work[idx] += 1
        setDisplay([...work])
        play('move')
        finish()
        return
      }

      let i = 0
      const stepOnce = () => {
        if (genRef.current !== gen) return
        if (i >= detail.path.length) {
          clearTimer()
          timerRef.current = window.setTimeout(() => {
            if (genRef.current === gen) finish()
          }, STEP_MS)
          return
        }
        const idx = detail.path[i]
        work[idx] += 1
        setDisplay([...work])
        setActive({ pit: idx, key: ++pulseRef.current })
        play('move')
        i += 1
        clearTimer()
        timerRef.current = window.setTimeout(stepOnce, STEP_MS)
      }
      stepOnce()
    },
    [clearTimer, finalizeMove, lock, play, reducedRef, setDisplay, showCallout],
  )

  // scheduleCpu references runMove which references scheduleCpu — bridge via ref.
  const runMoveRef = useRef(runMove)
  useEffect(() => {
    runMoveRef.current = runMove
  }, [runMove])

  const onPit = useCallback(
    (i: number) => {
      const s = stateRef.current
      if (!s || busyRef.current || thinking || winner(s) !== null) return
      const turn = s.turn
      if (modeRef.current === 'cpu' && turn !== HUMAN) return
      if (!isOwnPit(turn, i) || s.pits[i] === 0) {
        play('error')
        return
      }
      // Save undo snapshot before executing the human move.
      const snap: UndoSnapshot = {
        state: cloneState(s),
        captures: matchStatsRef.current.captures,
        extraTurns: matchStatsRef.current.extraTurns,
        moveCount: matchStatsRef.current.moveCount,
      }
      setHistory((prev) => [...prev.slice(-(MAX_UNDO - 1)), snap])
      matchStatsRef.current.moveCount += 1
      setMoveCount(matchStatsRef.current.moveCount)
      rovingPitRef.current = i
      setRovingPit(i)
      runMove(s, i)
    },
    [play, runMove, thinking],
  )

  const restart = useCallback(() => {
    clearTimer()
    clearCalloutTimer()
    clearShieldTimer()
    cpuDeferredRef.current = false
    deferredFinishRef.current = null
    genRef.current += 1
    lock(false)
    setThinking(false)
    setActive(null)
    setCaptureFx(null)
    setCallout(null)
    setLastMove(null)
    setPreviewPit(null)
    setHistory([])
    setOverlayHidden(false)
    overlayArmedRef.current = true
    setOverlayArmed(true)
    setPendingConfirm(null)
    rovingPitRef.current = 0
    setRovingPit(0)
    matchStatsRef.current = { captures: 0, extraTurns: 0, moveCount: 0 }
    setMatchCaptures(0)
    setMatchExtraTurns(0)
    setMoveCount(0)
    const g = newGame()
    commit(g)
    setDisplay(g.pits)
  }, [clearCalloutTimer, clearShieldTimer, clearTimer, commit, lock, setDisplay])

  // Clear secondary timers on unmount too.
  useEffect(() => {
    return () => {
      clearCalloutTimer()
      clearShieldTimer()
    }
  }, [clearCalloutTimer, clearShieldTimer])

  // Init on client + hydrate the W/L/D record.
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
    return clearTimer
  }, [restart, storageKey, clearTimer])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  // ── Derived render data ──────────────────────────────────────────────────
  const win = winner(state)
  const over = win !== null
  const turn = state.turn
  const reduced = reducedRef.current
  const inProgress = moveCount > 0 && !over
  const showEndOverlay = over && !overlayHidden
  const blockingModalOpen = Boolean(pendingConfirm) || rulesOpen || settingsOpen
  const anyModalOpen = showEndOverlay || blockingModalOpen

  // Keep modalOpenRef synced and pause/resume deferred CPU turn or move finalization across modals.
  modalOpenRef.current = blockingModalOpen
  useEffect(() => {
    if (blockingModalOpen) {
      pauseCpuIfPending()
      return
    }
    const pendingNext = deferredFinishRef.current
    if (pendingNext) {
      deferredFinishRef.current = null
      finalizeMove(pendingNext)
      return
    }
    if (cpuDeferredRef.current) {
      cpuDeferredRef.current = false
      const s = stateRef.current
      if (s && modeRef.current === 'cpu' && s.turn === CPU && winner(s) === null) {
        scheduleCpu()
      }
    }
  }, [blockingModalOpen, finalizeMove, pauseCpuIfPending, scheduleCpu])

  // Arm 400ms backdrop shield whenever the game transitions into `over`.
  useEffect(() => {
    if (!over) {
      clearShieldTimer()
      overlayArmedRef.current = true
      setOverlayArmed(true)
      return
    }
    clearShieldTimer()
    overlayArmedRef.current = false
    setOverlayArmed(false)
    setOverlayHidden(false)
    shieldTimerRef.current = window.setTimeout(() => {
      overlayArmedRef.current = true
      setOverlayArmed(true)
    }, OVERLAY_SHIELD_MS)
    return clearShieldTimer
  }, [over, clearShieldTimer])

  // Sync native `inert` on the board behind any open modal/overlay so clicks & Tab stay trapped.
  useEffect(() => {
    const el = boardInertRef.current as (HTMLDivElement & { inert?: boolean }) | null
    if (!el) return
    if (anyModalOpen) {
      el.inert = true
      el.setAttribute('inert', '')
    } else {
      el.inert = false
      el.removeAttribute('inert')
    }
  }, [anyModalOpen])

  const captureReturnFocus = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      returnFocusRef.current = document.activeElement
    }
  }, [])

  const restoreFocus = useCallback(
    (fallback?: HTMLElement | null) => {
      window.requestAnimationFrame(() => {
        const prev = returnFocusRef.current
        if (prev && prev.isConnected && prev.getClientRects().length > 0 && !prev.hasAttribute('disabled')) {
          prev.focus()
          return
        }
        if (fallback && fallback.isConnected && fallback.getClientRects().length > 0) {
          fallback.focus()
          return
        }
        if (settingsBtnRef.current && settingsBtnRef.current.isConnected && settingsBtnRef.current.getClientRects().length > 0) {
          settingsBtnRef.current.focus()
          return
        }
        pitBtnRefs.current[rovingPit]?.focus()
      })
    },
    [rovingPit],
  )

  const applyMode = useCallback(
    (m: Mode) => {
      setMode(m)
      modeRef.current = m
      setSessionScore({ p1: 0, p2: 0 })
      restart()
    },
    [restart],
  )

  const applyDifficulty = useCallback(
    (d: Difficulty) => {
      setDifficulty(d)
      difficultyRef.current = d
      restart()
    },
    [restart],
  )

  // UX #8: guard destructive New / Mode / Difficulty changes when a match is in progress.
  const requestNewGame = useCallback(() => {
    if (inProgress) {
      modalOpenRef.current = true
      pauseCpuIfPending()
      captureReturnFocus()
      setSettingsOpen(false)
      setPendingConfirm({ kind: 'new' })
      return
    }
    restart()
  }, [captureReturnFocus, inProgress, pauseCpuIfPending, restart])

  const requestModeChange = useCallback(
    (m: Mode) => {
      if (m === mode) {
        setSettingsOpen(false)
        return
      }
      if (inProgress) {
        modalOpenRef.current = true
        pauseCpuIfPending()
        if (!settingsOpen) captureReturnFocus()
        else returnFocusRef.current = settingsBtnRef.current
        setSettingsOpen(false)
        setPendingConfirm({ kind: 'mode', mode: m })
        return
      }
      setSettingsOpen(false)
      applyMode(m)
    },
    [applyMode, captureReturnFocus, inProgress, mode, pauseCpuIfPending, settingsOpen],
  )

  const requestDifficultyChange = useCallback(
    (d: Difficulty) => {
      if (d === difficulty) {
        setSettingsOpen(false)
        return
      }
      if (inProgress) {
        modalOpenRef.current = true
        pauseCpuIfPending()
        if (!settingsOpen) captureReturnFocus()
        else returnFocusRef.current = settingsBtnRef.current
        setSettingsOpen(false)
        setPendingConfirm({ kind: 'difficulty', difficulty: d })
        return
      }
      setSettingsOpen(false)
      applyDifficulty(d)
    },
    [applyDifficulty, captureReturnFocus, difficulty, inProgress, pauseCpuIfPending, settingsOpen],
  )

  const confirmPending = useCallback(() => {
    const req = pendingConfirm
    modalOpenRef.current = false
    setPendingConfirm(null)
    if (!req) return
    if (req.kind === 'new') restart()
    else if (req.kind === 'mode') applyMode(req.mode)
    else applyDifficulty(req.difficulty)
  }, [applyDifficulty, applyMode, pendingConfirm, restart])

  const cancelPending = useCallback(() => {
    modalOpenRef.current = false
    setPendingConfirm(null)
    restoreFocus(settingsBtnRef.current)
  }, [restoreFocus])

  const openRules = useCallback(() => {
    modalOpenRef.current = true
    pauseCpuIfPending()
    captureReturnFocus()
    setSettingsOpen(false)
    setRulesOpen(true)
  }, [captureReturnFocus, pauseCpuIfPending])

  const closeRules = useCallback(() => {
    modalOpenRef.current = false
    setRulesOpen(false)
    restoreFocus()
  }, [restoreFocus])

  const openSettings = useCallback(() => {
    modalOpenRef.current = true
    pauseCpuIfPending()
    captureReturnFocus()
    setSettingsOpen(true)
  }, [captureReturnFocus, pauseCpuIfPending])

  const closeSettings = useCallback(() => {
    modalOpenRef.current = false
    setSettingsOpen(false)
    restoreFocus(settingsBtnRef.current)
  }, [restoreFocus])

  // 1-move undo (strictly disabled once game ends or while busy).
  const canUndo = canUndoSnapshot(history, over, busy || thinking)
  const onUndo = useCallback(() => {
    if (!canUndoSnapshot(history, over, busyRef.current || thinking)) return
    const prev = history[history.length - 1]
    if (!prev) return
    clearTimer()
    clearCalloutTimer()
    cpuDeferredRef.current = false
    deferredFinishRef.current = null
    genRef.current += 1
    lock(false)
    setThinking(false)
    setActive(null)
    setCaptureFx(null)
    setCallout(null)
    setLastMove(null)
    setPreviewPit(null)
    setHistory((h) => h.slice(0, -1))
    matchStatsRef.current = {
      captures: prev.captures,
      extraTurns: prev.extraTurns,
      moveCount: prev.moveCount,
    }
    setMatchCaptures(prev.captures)
    setMatchExtraTurns(prev.extraTurns)
    setMoveCount(prev.moveCount)
    const restored = cloneState(prev.state)
    commit(restored)
    setDisplay(restored.pits)
    play('flip')
  }, [clearCalloutTimer, clearTimer, commit, history, lock, over, play, setDisplay, thinking])

  // 400ms-shielded end-of-game overlay callbacks (dual CSS + JS guard).
  const onPlayAgain = useCallback(() => {
    if (!overlayArmedRef.current) return
    restart()
  }, [restart])

  const hideEndOverlay = useCallback(() => {
    if (!overlayArmedRef.current) return
    setOverlayHidden(true)
    window.requestAnimationFrame(() => {
      showResultBtnRef.current?.focus()
    })
  }, [])

  const onViewBoard = hideEndOverlay

  const onStepUp = useCallback(() => {
    if (!overlayArmedRef.current) return
    const next = NEXT_DIFF[difficultyRef.current]
    if (!next) return
    applyDifficulty(next)
  }, [applyDifficulty])

  // Capture-phase JS guard: blocks any click inside the end-of-game overlay during the 400ms shield
  // (covers Play Again, View board, Step up, Next game, Leaderboard, Score submit).
  const onOverlayCaptureClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!showEndOverlay || overlayArmedRef.current) return
      const target = e.target as Element | null
      if (target?.closest('[role="alertdialog"]')) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    [showEndOverlay],
  )

  // Focus first control inside custom dialogs & trap Tab / Shift+Tab / Escape cleanly.
  useEffect(() => {
    const activeDialog: HTMLElement | null = pendingConfirm
      ? confirmDialogRef.current
      : rulesOpen
        ? rulesDialogRef.current
        : settingsOpen
          ? settingsDialogRef.current
          : showEndOverlay
            ? overlayWrapRef.current?.querySelector<HTMLElement>('[role="alertdialog"]') ?? null
            : null

    if (!activeDialog) return

    if (pendingConfirm || rulesOpen || settingsOpen) {
      const focusables = getVisibleFocusables(activeDialog)
      focusables[0]?.focus()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (pendingConfirm) cancelPending()
        else if (rulesOpen) closeRules()
        else if (settingsOpen) closeSettings()
        else if (showEndOverlay && overlayArmedRef.current) hideEndOverlay()
        return
      }
      if (e.key !== 'Tab') return
      const focusables = getVisibleFocusables(activeDialog)
      if (focusables.length === 0) {
        e.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const current = document.activeElement as HTMLElement | null
      if (!current || !activeDialog.contains(current)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
        return
      }
      if (e.shiftKey && current === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && current === last) {
        e.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cancelPending, closeRules, closeSettings, hideEndOverlay, pendingConfirm, rulesOpen, settingsOpen, showEndOverlay])

  // Global keyboard shortcuts (1-6 pits, U undo, N new, ? rules, M mute) — blocked behind modals & never hijacks Enter/Space on buttons.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen || e.altKey || e.ctrlKey || e.metaKey) return
      if (isTypingTarget(e.target)) return
      const k = e.key
      if (k >= '1' && k <= '6') {
        const s = stateRef.current
        if (!s || busyRef.current || thinking || winner(s) !== null) return
        if (modeRef.current === 'cpu' && s.turn !== HUMAN) return
        const idx = s.turn === HUMAN ? Number(k) - 1 : 6 + Number(k)
        e.preventDefault()
        rovingPitRef.current = idx
        setRovingPit(idx)
        pitBtnRefs.current[idx]?.focus()
        onPit(idx)
        return
      }
      if (k === 'u' || k === 'U') {
        if (canUndo) {
          e.preventDefault()
          onUndo()
        }
        return
      }
      if (k === 'n' || k === 'N') {
        e.preventDefault()
        requestNewGame()
        return
      }
      if (k === '?' || k === 'h' || k === 'H') {
        e.preventDefault()
        openRules()
        return
      }
      if (k === 'm' || k === 'M') {
        e.preventDefault()
        toggleMuted()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [anyModalOpen, canUndo, onPit, onUndo, openRules, requestNewGame, thinking, toggleMuted])

  // Pits the current player may pick right now.
  const pickable = useMemo(() => {
    const set = new Set<number>()
    if (!state || over || thinking || busy) return set
    if (mode === 'cpu' && turn !== HUMAN) return set
    for (const i of ownPits(turn)) if (state.pits[i] > 0) set.add(i)
    return set
  }, [state, over, thinking, busy, mode, turn])

  // Precompute previews for pickable pits (for aria-labels + live hover/focus highlight).
  const previewsByPit = useMemo(() => {
    const map = new Map<number, ReturnType<typeof previewMove>>()
    if (!state || over || busy || thinking) return map
    for (const i of pickable) {
      map.set(i, previewMove(state, i))
    }
    return map
  }, [busy, over, pickable, state, thinking])

  const activePreview = previewPit !== null && pickable.has(previewPit) ? previewsByPit.get(previewPit) ?? null : null

  const youName = mode === 'two' ? 'Player 1' : 'You'
  const foeName = mode === 'two' ? 'Player 2' : 'CPU'
  const youShort = mode === 'two' ? 'P1' : 'You'
  const foeShort = mode === 'two' ? 'P2' : 'CPU'

  const turnName = (p: Player): string => (p === HUMAN ? youName : foeName)

  const hint = over
    ? win === 'draw'
      ? "Balanced board! Start a rematch or inspect the final stones."
      : mode === 'cpu'
        ? win === HUMAN
          ? 'Victory! Start a new match or step up the difficulty.'
          : 'CPU claimed the parlor board. Ready for a rematch?'
        : `${turnName(win)} wins the match! Start a new game anytime.`
    : thinking
      ? 'CPU is weighing its next sow…'
      : 'Pick a pit (or press 1–6) to sow counter-clockwise. Land in your store for an extra turn, or in an empty pit on your side to capture opposite stones.'

  // Board-level arrow key roving navigation (supports both portrait vertical and landscape horizontal arrows).
  const onPitKeyDown = useCallback(
    (pitIdx: number, e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (anyModalOpen) return
      const isYouPit = isOwnPit(HUMAN, pitIdx)
      const row = isYouPit ? BOTTOM_ROW : TOP_ROW
      const pos = row.indexOf(pitIdx)
      let nextPit: number | null = null
      if (e.key === 'ArrowRight') {
        nextPit = row[(pos + 1) % row.length]
      } else if (e.key === 'ArrowLeft') {
        nextPit = row[(pos - 1 + row.length) % row.length]
      } else if (e.key === 'ArrowDown') {
        // In portrait, You pits 0..5 go top->bottom; CPU pits 12..7 go top->bottom
        const col = isYouPit ? BOTTOM_ROW : TOP_ROW
        const idx = col.indexOf(pitIdx)
        nextPit = col[(idx + 1) % col.length]
      } else if (e.key === 'ArrowUp') {
        const col = isYouPit ? BOTTOM_ROW : TOP_ROW
        const idx = col.indexOf(pitIdx)
        nextPit = col[(idx - 1 + col.length) % col.length]
      }
      if (nextPit !== null) {
        e.preventDefault()
        rovingPitRef.current = nextPit
        setRovingPit(nextPit)
        pitBtnRefs.current[nextPit]?.focus()
      }
    },
    [anyModalOpen],
  )

  const headerExtra = (
    <div className="flex items-center gap-1.5">
      {/* Mobile (< 640px): compact Settings button keeps HUD strictly 1-row 44px with 0 jump */}
      <button
        ref={settingsBtnRef}
        type="button"
        onClick={openSettings}
        data-testid="mancala-settings-btn"
        aria-label={`Game settings (${mode === 'cpu' ? `vs CPU ${DIFF_LABEL[difficulty]}` : '2 Player'})`}
        aria-haspopup="dialog"
        aria-expanded={settingsOpen}
        className="mnc-tool-btn mnc-settings-trigger mnc-focus"
      >
        <SettingsIcon />
        <span>{mode === 'cpu' ? DIFF_SHORT[difficulty] : '2P'}</span>
      </button>

      {/* Tablet / Desktop (>= 640px): cleanly separated Mode & Difficulty segmented tracks */}
      <div className="mnc-desktop-controls">
        <div className="mnc-seg-group" role="group" aria-label="Mode">
          {(['cpu', 'two'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => requestModeChange(m)}
              aria-pressed={mode === m}
              className="mnc-seg-btn mnc-focus"
            >
              {m === 'cpu' ? 'vs CPU' : '2P'}
            </button>
          ))}
        </div>
        {mode === 'cpu' ? (
          <div className="mnc-seg-group" role="group" aria-label="Difficulty">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => requestDifficultyChange(d)}
                aria-pressed={difficulty === d}
                className="mnc-seg-btn mnc-focus"
              >
                {DIFF_SHORT[d]}
              </button>
            ))}
          </div>
        ) : (
          <span
            className="inline-flex h-11 items-center rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap"
            style={{
              backgroundColor: MANCALA_COLORS.trackBg,
              borderColor: MANCALA_COLORS.pillBorder,
              color: MANCALA_COLORS.inkSoft,
            }}
          >
            Pass &amp; Play
          </span>
        )}
      </div>
    </div>
  )

  const headerActions = (
    <>
      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo}
        data-testid="mancala-undo-btn"
        aria-label="Undo last move"
        title="Undo (U)"
        className="mnc-tool-btn mnc-focus"
      >
        <UndoIcon />
        <span className="hidden md:inline">Undo</span>
      </button>
      <button
        type="button"
        onClick={openRules}
        data-testid="mancala-rules-btn"
        aria-label="How to play"
        title="Rules (?)"
        className="mnc-tool-btn mnc-focus"
      >
        <RulesIcon />
      </button>
      <button
        type="button"
        onClick={toggleMuted}
        data-testid="mancala-sound-btn"
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={muted}
        title={muted ? 'Sound off (M)' : 'Sound on (M)'}
        className="mnc-tool-btn mnc-focus"
      >
        <SoundIcon muted={muted} />
      </button>
    </>
  )

  const pits = displayPits
  const youStore = pits[P0_STORE]
  const foeStore = pits[P1_STORE]

  // Single-source-of-truth stats: CPU wins in CPU mode, local session score in 2P mode.
  // No `float: true` so reduced-motion never leaves a stuck `.anim-float` "+1" badge.
  const stats =
    mode === 'cpu'
      ? [{ label: 'Wins', value: record.w, testId: 'mancala-wins' }]
      : [{ label: 'P1 · P2', value: `${sessionScore.p1}–${sessionScore.p2}`, testId: 'mancala-session-score' }]

  // Format preview destination text for the fixed-height status bar.
  const formatPreviewSummary = () => {
    if (!activePreview) return null
    if (activePreview.extraTurn) return '→ Store · +Turn!'
    if (activePreview.capture) return `→ Capture +${activePreview.capture.gained}!`
    if (activePreview.last === P0_STORE) return `→ ${youShort} store`
    if (activePreview.last === P1_STORE) return `→ ${foeShort} store`
    const isYouDest = isOwnPit(HUMAN, activePreview.last)
    const num = isYouDest ? activePreview.last + 1 : activePreview.last - 6
    return `→ ${isYouDest ? youShort : foeShort} pit ${num}`
  }

  // Format last move trail summary for the right slot when idle.
  const formatLastMoveSummary = () => {
    if (!lastMove) return null
    const actor = lastMove.actor === HUMAN ? youShort : foeShort
    const pitNum = lastMove.actor === HUMAN ? lastMove.from + 1 : lastMove.from - 6
    if (lastMove.gained > 0) return `${actor} pit ${pitNum} · +${lastMove.gained}`
    if (lastMove.extraTurn) return `${actor} pit ${pitNum} · +Turn`
    return `Last: ${actor} pit ${pitNum}`
  }

  // Render one of the 12 carved wooden pits (always a <button> so focus never drops to BODY).
  const renderPit = (i: number) => {
    const isYou = isOwnPit(HUMAN, i)
    const tone: 'you' | 'cpu' = isYou ? 'you' : 'cpu'
    const pitNumber = isYou ? i + 1 : i - 6
    const count = pits[i]
    const canPick = pickable.has(i)
    const isActiveDrop = active?.pit === i && !reduced
    const isCapFx = (captureFx?.pit === i || captureFx?.opposite === i) && !reduced
    const isPreviewLanding = activePreview?.last === i
    const isPreviewCaptureOpp = activePreview?.capture?.opposite === i
    const isPreviewOrigin = activePreview?.from === i
    const isLastOrigin = lastMove?.from === i
    const isLastLanding = lastMove?.last === i
    const isLastCaptured = lastMove?.capturedOpposite === i

    const pitPreview = previewsByPit.get(i) ?? null
    const ariaLabel = formatPitAriaLabel({
      ownerName: isYou ? youName : foeName,
      pitNumber,
      count,
      canPick,
      preview: pitPreview,
    })

    const ownerRing = isYou ? MANCALA_COLORS.youRing : MANCALA_COLORS.cpuRing
    const wellBorderColor = isPreviewCaptureOpp
      ? MANCALA_COLORS.captureRing
      : isPreviewLanding
        ? activePreview?.capture
          ? MANCALA_COLORS.captureRing
          : MANCALA_COLORS.previewRing
        : isPreviewOrigin
          ? ownerRing
          : isLastLanding || isLastCaptured
            ? MANCALA_COLORS.lastMoveRing
            : canPick
              ? ownerRing
              : MANCALA_COLORS.emptyRim

    const wellBorderStyle = isPreviewLanding || isPreviewCaptureOpp ? 'dashed' : 'solid'
    const wellStyle: CSSProperties = {
      borderWidth: canPick || isPreviewLanding || isPreviewCaptureOpp || isLastLanding ? '2.5px' : '1.5px',
      borderStyle: wellBorderStyle,
      borderColor: wellBorderColor,
      ...(isPreviewLanding && !activePreview?.capture ? { backgroundColor: MANCALA_COLORS.previewFill } : {}),
      ...(isCapFx ? { animation: 'mnc-cap 520ms ease-in-out both' } : {}),
    }

    const badgeStyle: CSSProperties = isYou
      ? {
          backgroundColor: MANCALA_COLORS.youBadgeBg,
          borderColor: MANCALA_COLORS.youBadgeBorder,
          color: MANCALA_COLORS.youBadgeInk,
        }
      : {
          backgroundColor: MANCALA_COLORS.cpuBadgeBg,
          borderColor: MANCALA_COLORS.cpuBadgeBorder,
          color: MANCALA_COLORS.cpuBadgeInk,
        }

    return (
      <button
        key={i}
        ref={(el) => {
          pitBtnRefs.current[i] = el
        }}
        type="button"
        data-pit={i}
        data-side={tone}
        data-pickable={canPick ? 'true' : 'false'}
        tabIndex={rovingPit === i ? 0 : -1}
        aria-disabled={!canPick}
        aria-label={ariaLabel}
        onClick={() => {
          if (canPick) onPit(i)
        }}
        onKeyDown={(e) => onPitKeyDown(i, e)}
        onMouseEnter={() => {
          if (canPick) setPreviewPit(i)
        }}
        onMouseLeave={() => {
          setPreviewPit((cur) => (cur === i ? null : cur))
        }}
        onFocus={() => {
          rovingPitRef.current = i
          setRovingPit(i)
          if (canPick) setPreviewPit(i)
        }}
        onBlur={() => {
          setPreviewPit((cur) => (cur === i ? null : cur))
        }}
        className={`mnc-pit-btn mnc-pit-${i} ${canPick ? 'cursor-pointer' : 'cursor-default'}`}
        style={{
          backgroundColor: isPreviewOrigin
            ? MANCALA_COLORS.previewOriginBg
            : isLastOrigin
              ? MANCALA_COLORS.lastOriginBg
              : 'transparent',
          borderColor: isPreviewOrigin
            ? ownerRing
            : isLastOrigin
              ? MANCALA_COLORS.lastOriginBorder
              : 'transparent',
        }}
      >
        {/* Always-visible exterior high-contrast count badge (rounded-square for You, capsule for CPU) */}
        <span
          data-pit-count={i}
          className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center border-[1.5px] px-1.5 text-xs font-extrabold tabular-nums leading-none ${
            isYou ? 'rounded-md' : 'rounded-full'
          }`}
          style={badgeStyle}
        >
          {count}
        </span>

        {/* Carved recessed teak pit bowl */}
        <span className="mnc-pit-well" style={wellStyle}>
          <span
            key={isActiveDrop ? `drop-${active?.key}` : 'rest'}
            className="flex h-full w-full items-center justify-center p-1"
            style={isActiveDrop ? { animation: 'mnc-drop 220ms cubic-bezier(0.34,1.3,0.6,1) both' } : undefined}
          >
            <PebbleCluster count={count} tone={tone} />
          </span>
          {/* Subtle pit index cue on player's own pickable pits for keyboard 1-6 clarity */}
          {isPreviewLanding && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 right-0 rounded px-1 py-0.5 text-[10px] font-extrabold leading-none"
              style={{
                backgroundColor: activePreview?.capture ? MANCALA_COLORS.captureRing : MANCALA_COLORS.previewRing,
                color: MANCALA_COLORS.inkDeep,
              }}
            >
              {activePreview?.capture ? `+${activePreview.capture.gained}` : 'End'}
            </span>
          )}
        </span>
      </button>
    )
  }

  const renderStore = (who: Player) => {
    const idx = storeOf(who)
    const count = pits[idx]
    const isYou = who === HUMAN
    const tone: 'you' | 'cpu' = isYou ? 'you' : 'cpu'
    const isTurn = turn === who && !over
    const isPreviewStore = activePreview?.last === idx
    const isLastStore = lastMove?.last === idx
    const ringColor = isYou ? MANCALA_COLORS.youRing : MANCALA_COLORS.cpuRing
    const inkColor = isYou ? MANCALA_COLORS.youStoreInk : MANCALA_COLORS.cpuStoreInk

    return (
      <div
        role="region"
        aria-label={`${isYou ? youName : foeName} store, ${count} ${count === 1 ? 'stone' : 'stones'}`}
        className={`mnc-store-box ${isYou ? 'mnc-store-you' : 'mnc-store-cpu'} relative`}
        style={{
          borderWidth: isTurn || isPreviewStore ? '2.5px' : '2px',
          borderStyle: isPreviewStore ? 'dashed' : 'solid',
          borderColor: isPreviewStore
            ? MANCALA_COLORS.captureRing
            : isTurn
              ? ringColor
              : isLastStore
                ? MANCALA_COLORS.lastMoveRing
                : MANCALA_COLORS.woodBorder,
        }}
      >
        {/* Owner header with dual-coded glyph */}
        <span
          className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide"
          style={{ color: inkColor }}
        >
          <OwnerGlyph who={who} size={13} />
          <span>{isYou ? youShort : foeShort}</span>
        </span>

        {/* Collected visual river pebbles */}
        <StorePebbles count={count} tone={tone} />

        {/* Single-source-of-truth score */}
        <span
          data-testid={isYou ? 'mancala-you-store' : 'mancala-cpu-store'}
          className="text-2xl font-extrabold tabular-nums leading-none"
          style={{ color: inkColor }}
        >
          {count}
        </span>

        {isPreviewStore && activePreview?.extraTurn && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 right-2 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none"
            style={{
              backgroundColor: MANCALA_COLORS.captureRing,
              color: MANCALA_COLORS.inkDeep,
            }}
          >
            +Turn
          </span>
        )}
      </div>
    )
  }

  const overlayVariant: 'win' | 'lose' | 'draw' =
    win === 'draw' ? 'draw' : win === HUMAN || mode === 'two' ? 'win' : 'lose'
  const overlayTitle =
    win === 'draw'
      ? "It's a Draw!"
      : mode === 'cpu'
        ? win === HUMAN
          ? 'You Win!'
          : 'CPU Wins'
        : `${turnName(win as Player)} Wins!`
  const overlayTestId =
    win === 'draw'
      ? 'mancala-result-draw'
      : overlayVariant === 'win'
        ? 'mancala-result-win'
        : 'mancala-result-lose'

  const previewSummary = formatPreviewSummary()
  const lastMoveSummary = formatLastMoveSummary()
  const nextStepDifficulty = mode === 'cpu' && win === HUMAN ? NEXT_DIFF[difficulty] : undefined

  const confirmHeading =
    pendingConfirm?.kind === 'mode'
      ? `Switch to ${pendingConfirm.mode === 'cpu' ? 'vs CPU' : '2 Player'}?`
      : pendingConfirm?.kind === 'difficulty'
        ? `Switch to ${DIFF_LABEL[pendingConfirm.difficulty]} difficulty?`
        : 'Start a new game?'

  return (
    <div data-mancala-root data-overlay-guard={showEndOverlay && !overlayArmed ? 'true' : 'false'}>
      <style>{MANCALA_STYLE}</style>
      <GameShell
        stats={stats}
        headerExtra={headerExtra}
        headerActions={headerActions}
        onNewGame={requestNewGame}
        newGameLabel="New"
        newGameVariant="ghost"
        compactHeader
        muted={muted}
        onToggleMute={toggleMuted}
        hint={hint}
        maxWidthClassName="max-w-none"
      >
        {/* Fixed-height 44px turn & tactical feedback bar (boardJumpPx === 0) */}
        <div
          className="mb-2 grid h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
          aria-live="polite"
        >
          <div className="flex min-w-0 items-center">
            <span
              data-testid="mancala-turn-pill"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border-[1.5px] px-3 text-xs font-extrabold whitespace-nowrap sm:text-sm"
              style={
                over
                  ? {
                      backgroundColor: MANCALA_COLORS.drawBadgeBg,
                      borderColor: MANCALA_COLORS.drawBadgeBorder,
                      color: MANCALA_COLORS.drawBadgeInk,
                    }
                  : turn === HUMAN
                    ? {
                        backgroundColor: MANCALA_COLORS.youBadgeBg,
                        borderColor: MANCALA_COLORS.youBadgeBorder,
                        color: MANCALA_COLORS.youBadgeInk,
                      }
                    : {
                        backgroundColor: MANCALA_COLORS.cpuBadgeBg,
                        borderColor: MANCALA_COLORS.cpuBadgeBorder,
                        color: MANCALA_COLORS.cpuBadgeInk,
                      }
              }
            >
              {!over && <OwnerGlyph who={turn} size={13} />}
              <span>
                {over
                  ? 'Game over'
                  : thinking
                    ? 'CPU thinking…'
                    : turnName(turn) === 'You'
                      ? 'Your turn'
                      : `${turnName(turn)}'s turn`}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center justify-end">
            {over && overlayHidden ? (
              <button
                ref={showResultBtnRef}
                type="button"
                onClick={() => setOverlayHidden(false)}
                data-testid="mancala-show-result-btn"
                className="mnc-forest-btn mnc-focus inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold whitespace-nowrap"
              >
                Show result
              </button>
            ) : previewSummary ? (
              <span
                data-testid="mancala-preview-pill"
                className="inline-flex h-8 items-center rounded-full border-[1.5px] px-2.5 text-xs font-extrabold whitespace-nowrap"
                style={{
                  backgroundColor: MANCALA_COLORS.extraBannerBg,
                  borderColor: MANCALA_COLORS.extraBannerBorder,
                  color: MANCALA_COLORS.extraBannerInk,
                }}
              >
                {previewSummary}
              </span>
            ) : callout ? (
              <span
                key={callout.key}
                data-testid="mancala-callout"
                className="inline-flex h-8 items-center rounded-full border-[1.5px] px-2.5 text-xs font-extrabold whitespace-nowrap"
                style={{
                  backgroundColor: MANCALA_COLORS.extraBannerBg,
                  borderColor: MANCALA_COLORS.extraBannerBorder,
                  color: MANCALA_COLORS.extraBannerInk,
                  ...(reduced ? {} : { animation: 'mnc-callout-in 200ms ease-out both' }),
                }}
              >
                {callout.text}
              </span>
            ) : lastMoveSummary ? (
              <span
                data-testid="mancala-last-move"
                className="inline-flex h-8 items-center rounded-full border px-2.5 text-xs font-bold whitespace-nowrap"
                style={{
                  backgroundColor: MANCALA_COLORS.pillBg,
                  borderColor: MANCALA_COLORS.pillBorder,
                  color: MANCALA_COLORS.inkSoft,
                }}
              >
                {lastMoveSummary}
              </span>
            ) : null}
          </div>
        </div>

        {/* Relative wrapper anchors GameOverlay & custom dialogs directly over the teak board (0px expansion) */}
        <div ref={overlayWrapRef} onClickCapture={onOverlayCaptureClick} className="anim-board-in relative select-none">
          <div ref={boardInertRef} className="mnc-wood-board">
            <div
              ref={boardRef}
              data-testid="mancala-board"
              role="group"
              aria-label="Mancala board"
              className="mnc-wood-deck"
            >
              <div className="mnc-board-grid">
                {renderStore(CPU)}

                {/* Portrait (< 520px) direction header */}
                <div className="mnc-dir-portrait items-center justify-between px-1.5 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1" style={{ color: MANCALA_COLORS.youWoodLabel }}>
                    <OwnerGlyph who={HUMAN} size={11} />
                    <span>{youShort === 'You' ? 'You sow ↓' : 'P1 sows ↓'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1" style={{ color: MANCALA_COLORS.cpuWoodLabel }}>
                    <span>{foeShort} sows ↑</span>
                    <OwnerGlyph who={CPU} size={11} />
                  </span>
                </div>

                {/* Landscape (>= 520px) top direction cue */}
                <div
                  className="mnc-dir-top items-center justify-between px-1 text-xs font-bold"
                  style={{ color: MANCALA_COLORS.cpuWoodLabel }}
                >
                  <span aria-hidden="true">◂ {foeName} sows counter-clockwise</span>
                  <span aria-hidden="true" className="text-[11px] opacity-90">
                    Opposite pits align vertically
                  </span>
                </div>

                {/* All 12 carved wooden pits (single DOM, CSS grid handles portrait/landscape placement) */}
                {TOP_ROW.map(renderPit)}
                {BOTTOM_ROW.map(renderPit)}

                {/* Landscape (>= 520px) bottom direction cue — grammatically clean English! */}
                <div
                  className="mnc-dir-bottom items-center justify-between px-1 text-xs font-bold"
                  style={{ color: MANCALA_COLORS.youWoodLabel }}
                >
                  <span aria-hidden="true" className="text-[11px] opacity-90">
                    Keys 1–6 to sow
                  </span>
                  <span aria-hidden="true">
                    {youName === 'You' ? 'You sow counter-clockwise ▸' : `${youName} sows counter-clockwise ▸`}
                  </span>
                </div>

                {renderStore(HUMAN)}
              </div>
            </div>
          </div>

          {/* Compact Cozy End-of-Game Overlay (neutral draw styling, 400ms shield, View board, 0px container jump) */}
          <GameOverlay
            show={showEndOverlay}
            variant={overlayVariant}
            title={overlayTitle}
            testId={overlayTestId}
            tone="cozy"
            compact
            keepSeat
            noBoard={mode === 'two'}
            minimal={mode === 'two'}
          >
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2.5">
                <ResultEmblemSvg variant={overlayVariant} />
                <div
                  className="inline-flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-sm font-extrabold tabular-nums"
                  style={
                    win === 'draw'
                      ? {
                          backgroundColor: MANCALA_COLORS.drawBadgeBg,
                          borderColor: MANCALA_COLORS.drawBadgeBorder,
                          color: MANCALA_COLORS.drawBadgeInk,
                        }
                      : {
                          backgroundColor: MANCALA_COLORS.pillBg,
                          borderColor: MANCALA_COLORS.pillBorder,
                          color: MANCALA_COLORS.inkDeep,
                        }
                  }
                >
                  <span style={{ color: MANCALA_COLORS.youBadgeInk }}>
                    {youShort} {youStore}
                  </span>
                  <span aria-hidden="true" style={{ color: MANCALA_COLORS.inkSoft }}>
                    —
                  </span>
                  <span style={{ color: MANCALA_COLORS.cpuBadgeInk }}>
                    {foeStore} {foeShort}
                  </span>
                </div>
              </div>

              <p className="text-xs font-bold" style={{ color: MANCALA_COLORS.inkSoft }}>
                {mode === 'cpu' ? `${DIFF_LABEL[difficulty]} · ` : 'Local 2P · '}
                Captures {matchCaptures} · Extra turns {matchExtraTurns}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onPlayAgain}
                  data-testid="mancala-play-again-btn"
                  className={`${
                    win === 'draw' ? 'mnc-forest-btn' : 'mnc-primary-btn'
                  } mnc-focus inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-extrabold`}
                >
                  {win === 'draw' ? 'Rematch' : 'Play Again'}
                </button>
                <button
                  type="button"
                  onClick={onViewBoard}
                  data-testid="mancala-view-board-btn"
                  className="mnc-secondary-btn mnc-focus inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-bold"
                >
                  <EyeIcon />
                  <span>View board</span>
                </button>
                {nextStepDifficulty && (
                  <button
                    type="button"
                    onClick={onStepUp}
                    data-testid="mancala-step-up-btn"
                    className="mnc-forest-btn mnc-focus inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold"
                  >
                    Try {DIFF_LABEL[nextStepDifficulty]}
                  </button>
                )}
              </div>
            </div>
          </GameOverlay>

          {/* UX #8 In-Progress Confirmation Modal */}
          {pendingConfirm && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl p-3"
              style={{ backgroundColor: MANCALA_COLORS.overlayBackdrop }}
            >
              <div
                ref={confirmDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="mnc-confirm-title"
                data-testid="mancala-confirm-dialog"
                className="flex w-full max-w-xs flex-col gap-3 rounded-2xl border-[3px] p-4 text-center"
                style={{
                  backgroundColor: MANCALA_COLORS.modalBg,
                  borderColor: MANCALA_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${MANCALA_COLORS.modalShadow}`,
                  color: MANCALA_COLORS.inkDeep,
                }}
              >
                <h2 id="mnc-confirm-title" className="text-base font-extrabold">
                  {confirmHeading}
                </h2>
                <p className="text-xs font-semibold leading-relaxed" style={{ color: MANCALA_COLORS.inkSoft }}>
                  Your current match is still in progress and will be reset.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={cancelPending}
                    data-testid="mancala-confirm-cancel"
                    className="mnc-secondary-btn mnc-focus inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-bold"
                  >
                    Keep playing
                  </button>
                  <button
                    type="button"
                    onClick={confirmPending}
                    data-testid="mancala-confirm-ok"
                    className="mnc-primary-btn mnc-focus inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-extrabold"
                  >
                    Reset match
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Mobile Settings Popover Dialog */}
          {settingsOpen && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl p-3"
              style={{ backgroundColor: MANCALA_COLORS.overlayBackdrop }}
            >
              <div
                ref={settingsDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="mnc-settings-title"
                data-testid="mancala-settings-dialog"
                className="flex w-full max-w-xs flex-col gap-3 rounded-2xl border-[3px] p-4"
                style={{
                  backgroundColor: MANCALA_COLORS.modalBg,
                  borderColor: MANCALA_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${MANCALA_COLORS.modalShadow}`,
                  color: MANCALA_COLORS.inkDeep,
                }}
              >
                <div className="flex items-center justify-between">
                  <h2 id="mnc-settings-title" className="text-base font-extrabold">
                    Match Settings
                  </h2>
                  <button
                    type="button"
                    onClick={closeSettings}
                    aria-label="Close settings"
                    className="mnc-tool-btn mnc-focus"
                  >
                    <CloseIcon />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: MANCALA_COLORS.inkSoft }}>
                    Mode
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['cpu', 'two'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => requestModeChange(m)}
                        aria-pressed={mode === m}
                        className="mnc-focus min-h-11 rounded-xl border-[1.5px] px-3 text-sm font-extrabold"
                        style={
                          mode === m
                            ? {
                                backgroundColor: MANCALA_COLORS.activeTabBg,
                                borderColor: MANCALA_COLORS.activeTabBg,
                                color: MANCALA_COLORS.activeTabInk,
                              }
                            : {
                                backgroundColor: MANCALA_COLORS.pillBg,
                                borderColor: MANCALA_COLORS.pillBorder,
                                color: MANCALA_COLORS.inkDeep,
                              }
                        }
                      >
                        {m === 'cpu' ? 'vs CPU' : '2 Player'}
                      </button>
                    ))}
                  </div>
                </div>

                {mode === 'cpu' && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: MANCALA_COLORS.inkSoft }}>
                      CPU Difficulty
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['easy', 'medium', 'hard'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => requestDifficultyChange(d)}
                          aria-pressed={difficulty === d}
                          className="mnc-focus min-h-11 rounded-xl border-[1.5px] px-2 text-xs font-extrabold"
                          style={
                            difficulty === d
                              ? {
                                  backgroundColor: MANCALA_COLORS.activeTabBg,
                                  borderColor: MANCALA_COLORS.activeTabBg,
                                  color: MANCALA_COLORS.activeTabInk,
                                }
                              : {
                                  backgroundColor: MANCALA_COLORS.pillBg,
                                  borderColor: MANCALA_COLORS.pillBorder,
                                  color: MANCALA_COLORS.inkDeep,
                                }
                          }
                        >
                          {DIFF_LABEL[d]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Single-Page Visual Rules Modal (?) */}
          {rulesOpen && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl p-2"
              style={{ backgroundColor: MANCALA_COLORS.overlayBackdrop }}
            >
              <div
                ref={rulesDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="mnc-rules-title"
                data-testid="mancala-rules-dialog"
                className="flex max-h-full w-full max-w-md flex-col gap-2.5 overflow-y-auto rounded-2xl border-[3px] p-3.5"
                style={{
                  backgroundColor: MANCALA_COLORS.modalBg,
                  borderColor: MANCALA_COLORS.modalBorder,
                  boxShadow: `0 5px 0 ${MANCALA_COLORS.modalShadow}`,
                  color: MANCALA_COLORS.inkDeep,
                }}
              >
                <div className="flex items-center justify-between">
                  <h2 id="mnc-rules-title" className="text-base font-extrabold">
                    How to Play Mancala
                  </h2>
                  <button
                    type="button"
                    onClick={closeRules}
                    data-testid="mancala-rules-close"
                    aria-label="Close rules"
                    className="mnc-tool-btn mnc-focus"
                  >
                    <CloseIcon />
                  </button>
                </div>

                <ul className="flex flex-col gap-2 text-left text-xs leading-snug">
                  <li className="flex items-center gap-2.5 rounded-xl border p-2" style={{ backgroundColor: MANCALA_COLORS.pillBg, borderColor: MANCALA_COLORS.pillBorder }}>
                    <RuleDiagramSvg kind="sow" />
                    <div>
                      <strong className="block font-extrabold">1. Sow counter-clockwise</strong>
                      <span style={{ color: MANCALA_COLORS.inkSoft }}>
                        Pick a pit on your side to drop 1 stone into each next pit — including your store, skipping your opponent&apos;s store.
                      </span>
                    </div>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl border p-2" style={{ backgroundColor: MANCALA_COLORS.pillBg, borderColor: MANCALA_COLORS.pillBorder }}>
                    <RuleDiagramSvg kind="extra" />
                    <div>
                      <strong className="block font-extrabold">2. Extra turn</strong>
                      <span style={{ color: MANCALA_COLORS.inkSoft }}>
                        Land your final stone in your own store to take another turn right away.
                      </span>
                    </div>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl border p-2" style={{ backgroundColor: MANCALA_COLORS.pillBg, borderColor: MANCALA_COLORS.pillBorder }}>
                    <RuleDiagramSvg kind="capture" />
                    <div>
                      <strong className="block font-extrabold">3. Opposite capture</strong>
                      <span style={{ color: MANCALA_COLORS.inkSoft }}>
                        Land your last stone in an empty pit on your side to capture it plus all stones directly opposite!
                      </span>
                    </div>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl border p-2" style={{ backgroundColor: MANCALA_COLORS.pillBg, borderColor: MANCALA_COLORS.pillBorder }}>
                    <RuleDiagramSvg kind="sweep" />
                    <div>
                      <strong className="block font-extrabold">4. End-game sweep</strong>
                      <span style={{ color: MANCALA_COLORS.inkSoft }}>
                        When all 6 pits on either side empty, both players sweep remaining stones on their side into their store. Most stones wins!
                      </span>
                    </div>
                  </li>
                </ul>

                <p className="text-center text-[11px] font-bold" style={{ color: MANCALA_COLORS.inkSoft }}>
                  Shortcuts: Keys 1–6 sow · Arrows navigate · U undo · N new · M mute
                </p>
              </div>
            </div>
          )}
        </div>
      </GameShell>
    </div>
  )
}
