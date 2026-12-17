'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  type Card,
  type State,
  type Suit,
  SUITS,
  autoToFoundation,
  canAutoFinish,
  createGame,
  drawFromStock,
  score as scoreOf,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
  wasteToTableau,
} from '@/lib/games/solitaire/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { recordResult } from '@/lib/gameStats'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import {
  FLY_MS,
  PILE_DEPTH,
  RESULT_ARM_MS,
  SLIDE_MS,
  WIN_HOLD_MS,
  cardId,
  cascadeFrames,
  cascadePitch,
  cascadeTimeline,
  isStill,
  moveSounds,
  planMotion,
} from './solitaireFeel'
import { CARD_BACK_STYLE, type PendingMotion, captureMotion, runMotion, shakeSelected, stopMotion, winHop } from './solitaireMotion'

// -- card presentation -------------------------------------------------------

const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' }
const RANK_LABEL = (r: number): string =>
  r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r)

function isRedSuit(s: Suit): boolean {
  return s === 'H' || s === 'D'
}

/** Random-free seed for a "New deal": OK in the COMPONENT (never in the engine). */
function freshSeed(): number {
  return (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
}

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

// Selection: a source waiting for a destination click.
type Sel = { kind: 'waste' } | { kind: 'tableau'; col: number; index: number } | null

// Card face — light face so suit colours read; red suits red, black suits ink.
function CardFace({ card, dim }: { card: Card; dim?: boolean }) {
  const red = isRedSuit(card.suit)
  return (
    <div
      className="flex h-full w-full flex-col justify-between rounded-[0.35rem] border px-1 py-0.5 leading-none"
      style={{
        background: dim ? '#c7c9d6' : '#f4f5fb',
        borderColor: 'rgba(0,0,0,0.25)',
        color: red ? '#d81f3a' : '#1b2130',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.5)',
      }}
    >
      <span className="text-[0.7rem] font-extrabold sm:text-sm">
        {RANK_LABEL(card.rank)}
        <span className="ml-[1px]">{SUIT_SYMBOL[card.suit]}</span>
      </span>
      <span className="self-end text-[0.7rem] sm:text-base" aria-hidden="true">
        {SUIT_SYMBOL[card.suit]}
      </span>
    </div>
  )
}

function CardBack() {
  return <div className="h-full w-full rounded-[0.35rem] border" style={CARD_BACK_STYLE} />
}

/**
 * 버림 더미·기초의 맨 위 몇 장(기본 두 장)을 같은 자리에 겹쳐 그린다(보이는 건 맨 위 한 장 — 예전과 같다). 카드 776: 맨 위가
 * 떠나거나 새 카드가 날아오는 동안(그동안 진짜 카드는 숨김) 아래 카드가 이미 그 자리에 있어 더미가 비어 보이지 않는다.
 * 자동 마무리 중 기초는 PILE_DEPTH장(같은 무늬가 연달아 날아와도). data-card는 움직임의 열쇠.
 */
function TopCards({ pile, depth = 2 }: { pile: readonly Card[]; depth?: number }) {
  return (
    <>
      {pile.slice(-depth).map((c) => (
        <div key={cardId(c)} data-card={cardId(c)} className="absolute inset-0">
          <CardFace card={c} />
        </div>
      ))}
    </>
  )
}

// A fixed card footprint. Tuned to fit 7 columns on small screens.
const CARD_W = 'w-[2.6rem] sm:w-[3.4rem]'
const CARD_H = 'h-[3.6rem] sm:h-[4.7rem]'

export function GameSolitaire({ storageKey }: { storageKey: string }) {
  // SSR safety: build the deal on the client only (never Date/random in render).
  const [state, setState] = useState<State | null>(null)
  const [history, setHistory] = useState<State[]>([])
  const [sel, setSel] = useState<Sel>(null)
  const [best, setBest] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [manuallyEnded, setManuallyEnded] = useState(false)
  // 카드 776: 자동 마무리 중 화면에 보이는 판(엔진 판은 누른 순간 이미 끝났다). null이면 엔진 판을 그린다.
  const [cascade, setCascade] = useState<State | null>(null)
  // 카드 776: 이긴 판의 결과 창은 판 위 장면(마지막 장 착지·킹 뛰기)을 본 뒤에 연다.
  const [resultShown, setResultShown] = useState(false)
  // 카드 776: 자동 마무리 장면 동안 판(줄 칸) 높이를 누른 때 높이로 붙잡는다 — 장마다 판이 줄어 아래 버튼·페이지가 17번 뛰지 않게.
  // 결과 창이 뜰 때 놓는다(그때 판 크기는 예전과 같다).
  const [holdH, setHoldH] = useState<number | null>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  const { reduced, reducedRef } = useReducedMotion()

  const stateRef = useRef<State | null>(null)
  const prevOverRef = useRef(false)
  const startRef = useRef(0)
  // manuallyEnded is UI state (Undo resets it so the overlay can close and play resume) —
  // this ref tracks whether THIS deal already recorded a loss, independent of Undo, so
  // click "No moves left" → Undo → click "No moves left" again can't double-record a loss.
  const lossRecordedRef = useRef(false)
  // 카드 776 연출(엔진과 분리): 판·연출 칸, 커밋 직전에 잰 카드 자리, 예약한 소리·장면·결과 창.
  const boardRef = useRef<HTMLDivElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const pendingRef = useRef<PendingMotion | null>(null)
  const timers = useRef<number[]>([])
  // 승리 장면(자동 마무리·킹 뛰기)부터 결과 창이 뜬 뒤 RESULT_ARM_MS까지 판 안 입력을 받지 않는다(New deal만 된다).
  const busyRef = useRef(false)
  const slug = storageKey.replace(/^best:/, '')

  const commit = useCallback((next: State) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Bootstrap (client only).
  useEffect(() => {
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0)
    prevOverRef.current = false
    startRef.current = Date.now()
    setHistory([])
    setSel(null)
    setElapsed(0)
    commit(createGame(freshSeed()))
  }, [storageKey, commit])

  // Display-only timer (component-owned; NOT part of the pure engine).
  // 카드 776: 예전엔 [state]에 걸려 수마다 1초 interval이 새로 시작돼, 1초 안에 다음 수를 두면 한 번도 오르지 않았다
  // ('Time 0:03'). 이제 '진행 중인가'에만 건다. 멈출 때(이김) 그 순간 시간으로 한 번 맞춘다. 시간은 표시 전용이다 —
  // 점수·최고점·통계·리더보드·공유 어디에도 들어가지 않는다.
  const playing = state?.status === 'playing'
  useEffect(() => {
    if (!playing) return
    const tick = () => setElapsed(Math.floor((Date.now() - startRef.current) / 1000))
    const id = window.setInterval(tick, 1000)
    return () => {
      window.clearInterval(id)
      tick()
    }
  }, [playing])

  // 첫 효과음이 AudioContext를 만들며 그 프레임을 70~100ms 멈췄다(CPU 4배, 카드 776 진단). 판이 뜬 뒤 한가할 때
  // 공용 warm()으로 미리 만든다(소리 없음 · 음소거면 안 만듦 · 언마운트 때 공용 훅이 닫음).
  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => warm(), { timeout: 2000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(warm, 1200)
    return () => window.clearTimeout(id)
  }, [warm])

  // -- 연출(카드 776) -----------------------------------------------------------

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])

  /** 예약한 소리·장면·결과 창과 날던 카드를 모두 버린다(새 판·언마운트). 엔진 판·기록은 건드리지 않는다. */
  const cancelFx = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
    pendingRef.current = null
    busyRef.current = false
    setCascade(null)
    setHoldH(null)
    stopMotion(boardRef.current, fxRef.current)
  }, [])

  useEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t)
      timers.current = []
    },
    [],
  )

  /** 화면이 prev에서 next로 바뀌기 직전에 부른다 — 옮길 카드의 지금 자리를 재 두면 그린 직후 거기서 출발시킨다. */
  const stage = useCallback(
    (prev: State, next: State, ms: number) => {
      const board = boardRef.current
      if (reducedRef.current || !board) return
      const plan = planMotion(prev, next)
      if (!isStill(plan)) pendingRef.current = captureMotion(board, fxRef.current, plan, ms)
    },
    [reducedRef],
  )

  /**
   * 이긴 뒤: landAt(마지막 카드가 닿는 때)에 승리 소리·킹 뛰기, WIN_HOLD_MS 뒤 결과 창, 그 뒤 RESULT_ARM_MS까지 입력 삼킴.
   * 움직임 줄이기면 예전처럼 바로 소리·결과 창.
   */
  const celebrate = useCallback(
    (landAt: number) => {
      if (reducedRef.current) {
        play('win')
        setResultShown(true)
        return
      }
      busyRef.current = true
      later(() => {
        play('win')
        if (boardRef.current) winHop(boardRef.current)
      }, landAt)
      later(() => {
        fxRef.current?.replaceChildren() // 남은 복제본이 결과 창 위에 남지 않게(끝 이벤트를 못 받은 경우)
        setHoldH(null)
        setResultShown(true)
      }, landAt + WIN_HOLD_MS)
      later(() => {
        busyRef.current = false
      }, landAt + WIN_HOLD_MS + RESULT_ARM_MS)
    },
    [later, play, reducedRef],
  )

  /** 못 놓음: 소리 + 고른 카드가 흔들렸다 제자리(움직임 줄이기면 소리만) */
  const refuse = useCallback(() => {
    play('error')
    if (!reducedRef.current && boardRef.current) shakeSelected(boardRef.current)
    setSel(null)
  }, [play, reducedRef])

  const persistWin = useCallback(
    (next: State) => {
      const s = scoreOf(next)
      const stored = Number(localStorage.getItem(storageKey))
      const prev = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0
      if (s > prev) {
        try {
          localStorage.setItem(storageKey, String(s)) // PLAIN NUMBER — leaderboard reads Number()
        } catch {
          /* storage unavailable */
        }
        setBest(s)
      }
      // Solitaire has no hard "lose": we only record an actual win.
      recordResult(slug, { won: true })
    },
    [storageKey, slug],
  )

  /** Apply a computed next-state. Same ref ⇒ illegal ⇒ error + deselect. */
  const apply = useCallback(
    (next: State, forced?: 'move'): boolean => {
      const prev = stateRef.current
      if (!prev) return false
      if (next === prev) {
        refuse()
        return false
      }
      stage(prev, next, SLIDE_MS)
      setHistory((h) => [...h, prev])
      commit(next)
      setSel(null)

      const won = next.status === 'won' && !prevOverRef.current
      if (!won) {
        if (forced) play(forced)
        else
          for (const cue of moveSounds(prev, next)) {
            if (cue.at > 0) later(() => play(cue.name), cue.at)
            else play(cue.name)
          }
      }
      if (won) {
        prevOverRef.current = true
        persistWin(next)
        celebrate(SLIDE_MS)
      }
      return true
    },
    [commit, play, persistWin, refuse, stage, later, celebrate],
  )

  const newDeal = useCallback(() => {
    cancelFx()
    setResultShown(false)
    prevOverRef.current = false
    startRef.current = Date.now()
    setHistory([])
    setSel(null)
    setElapsed(0)
    setManuallyEnded(false)
    lossRecordedRef.current = false
    commit(createGame(freshSeed()))
  }, [commit, cancelFx])

  const endNoMoves = useCallback(() => {
    if (stateRef.current?.status === 'won' || manuallyEnded) return
    setManuallyEnded(true)
    play('lose')
    if (!lossRecordedRef.current) {
      lossRecordedRef.current = true
      recordResult(slug, { won: false })
    }
  }, [manuallyEnded, play, slug])

  const undo = useCallback(() => {
    if (busyRef.current) return
    // 카드 776: 되돌린 카드도 지금 자리에서 예전 자리로 미끄러진다(엎어지는 카드는 바로 뒷면).
    const target = history[history.length - 1]
    if (target && stateRef.current) stage(stateRef.current, target, SLIDE_MS)
    setResultShown(false)
    setHistory((h) => {
      if (h.length === 0) return h
      const prev = h[h.length - 1]
      commit(prev)
      prevOverRef.current = prev.status === 'won'
      setManuallyEnded(false)
      setSel(null)
      play('flip')
      return h.slice(0, -1)
    })
  }, [commit, play, history, stage])

  const doAutoFinish = useCallback(() => {
    const s = stateRef.current
    if (!s || busyRef.current) return
    const final = autoToFoundation(s)
    const frames = final === s || reducedRef.current ? [] : cascadeFrames(s)
    // 움직임 줄이기(또는 올릴 카드 없음): 예전처럼 한 번에.
    if (frames.length === 0) {
      apply(final)
      return
    }
    // 카드 776: 엔진 판은 지금 autoToFoundation 결과로 끝난다(수 세기·점수·최고점·통계는 예전과 같은 순간·같은 값).
    // 화면만 frames를 한 장씩 보인다 — 장마다 'match' 음이 조금씩 오르고, 마지막 장이 닿으면 승리 장면 뒤 결과 창.
    const tl = cascadeTimeline(frames.length)
    const show = (i: number) => {
      stage(i === 0 ? s : frames[i - 1], frames[i], FLY_MS)
      setCascade(frames[i])
      play('match', { pitch: cascadePitch(i, frames.length) })
    }
    busyRef.current = true
    const row = boardRef.current?.querySelector('[data-tableau-row]')
    if (row) setHoldH(row.getBoundingClientRect().height)
    show(0) // 첫 장은 누른 그 프레임에 출발
    for (let i = 1; i < frames.length; i++) later(() => show(i), tl.departAt[i])
    later(() => setCascade(null), tl.landAt)
    setHistory((h) => [...h, s])
    commit(final)
    setSel(null)
    if (final.status === 'won' && !prevOverRef.current) {
      prevOverRef.current = true
      persistWin(final)
      celebrate(tl.landAt)
    } else {
      later(() => {
        busyRef.current = false
        setHoldH(null)
      }, tl.landAt)
    }
  }, [apply, commit, play, persistWin, stage, later, celebrate, reducedRef])

  const swallowWhileBusy = useCallback((e: React.SyntheticEvent) => {
    if (!busyRef.current) return
    e.preventDefault()
    e.stopPropagation()
  }, [])

  // 새 판(또는 자동 마무리 한 장)이 그려진 직후, 칠하기 전 — 커밋 직전에 잰 자리에서 카드를 출발시킨다.
  const shown = cascade ?? state
  useLayoutEffect(() => {
    const p = pendingRef.current
    pendingRef.current = null
    if (p && boardRef.current && fxRef.current) runMotion(boardRef.current, fxRef.current, p)
  }, [shown])

  // -- interactions ----------------------------------------------------------

  const onStock = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    apply(drawFromStock(s), 'move')
  }, [apply])

  const onWaste = useCallback(() => {
    const s = stateRef.current
    if (!s || s.waste.length === 0) return
    setSel((cur) => (cur && cur.kind === 'waste' ? null : { kind: 'waste' }))
  }, [])

  const onWasteDouble = useCallback(() => {
    const s = stateRef.current
    if (!s) return
    apply(wasteToFoundation(s))
  }, [apply])

  const onFoundation = useCallback(() => {
    const s = stateRef.current
    if (!s || !sel) {
      play('error')
      return
    }
    if (sel.kind === 'waste') {
      apply(wasteToFoundation(s))
    } else if (sel.index === s.tableau[sel.col].length - 1) {
      apply(tableauToFoundation(s, sel.col))
    } else {
      refuse()
    }
  }, [apply, sel, play, refuse])

  const onTableauCard = useCallback(
    (col: number, index: number) => {
      const s = stateRef.current
      if (!s) return
      const card = s.tableau[col][index]
      if (!sel) {
        if (card?.faceUp) setSel({ kind: 'tableau', col, index })
        return
      }
      if (sel.kind === 'tableau' && sel.col === col) {
        // Re-target within the same column (or deselect if the same card).
        if (sel.index === index) setSel(null)
        else if (card?.faceUp) setSel({ kind: 'tableau', col, index })
        return
      }
      // Different pile ⇒ this column is the destination.
      if (sel.kind === 'waste') apply(wasteToTableau(s, col))
      else apply(tableauToTableau(s, sel.col, sel.index, col))
    },
    [apply, sel],
  )

  const onTableauCardDouble = useCallback(
    (col: number, index: number) => {
      const s = stateRef.current
      if (!s) return
      if (index !== s.tableau[col].length - 1) return // only the top card auto-lifts
      apply(tableauToFoundation(s, col))
    },
    [apply],
  )

  const onEmptyColumn = useCallback(
    (col: number) => {
      const s = stateRef.current
      if (!s || !sel) return
      if (sel.kind === 'waste') apply(wasteToTableau(s, col))
      else apply(tableauToTableau(s, sel.col, sel.index, col))
    },
    [apply, sel],
  )

  // Keyboard: draw on Space/Enter, N = new deal, U = undo.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      // 카드 776: 승리 장면 중에는 N(새 판)만 받는다.
      if (busyRef.current && e.key !== 'n' && e.key !== 'N') return
      switch (e.key) {
        case ' ':
        case 'Enter':
          e.preventDefault()
          onStock()
          break
        case 'n':
        case 'N':
          e.preventDefault()
          newDeal()
          break
        case 'u':
        case 'U':
          e.preventDefault()
          undo()
          break
        case 'Escape':
          e.preventDefault()
          setSel(null)
          break
      }
    },
    [onStock, newDeal, undo],
  )

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-160 select-none">
        <div className="h-80 rounded-xl bg-surface" data-testid="solitaire-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const won = state.status === 'won'
  const score = scoreOf(state)
  const autoReady = canAutoFinish(state)
  // 판·수·점수 칸은 화면 판(자동 마무리 중이면 한 장씩 늘어난다), 결과 창은 엔진 판.
  const view = cascade ?? state

  const isSelectedTableau = (col: number, index: number) =>
    sel?.kind === 'tableau' && sel.col === col && index >= sel.index
  const wasteSelected = sel?.kind === 'waste'

  const trans = reduced ? undefined : 'transform .12s ease, box-shadow .12s ease'

  const hint = won
    ? 'Solved! Every card is home.'
    : autoReady
      ? 'All cards are up — hit Auto-finish to sweep them home.'
      : 'Tap a card to pick it up, tap a pile to drop it. Double-tap sends a card to its foundation. Tap the stock to deal.'

  const headerExtra = (
    <>
      <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
        <span className="text-fg-muted">Moves</span>{' '}
        <span className="font-bold text-accent" data-testid="moves">
          {view.moves}
        </span>
      </span>
      <span className="rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-sm">
        <span className="text-fg-muted">Time</span>{' '}
        <span className="font-bold text-accent" data-testid="time">
          {fmtTime(elapsed)}
        </span>
      </span>
    </>
  )

  return (
    <GameShell
      stats={[
        { label: 'Score', value: scoreOf(view), testId: 'score', float: true },
        { label: 'Best', value: best, testId: 'best' },
      ]}
      headerExtra={headerExtra}
      onNewGame={newDeal}
      newGameLabel="New deal"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-160"
    >
      <div
        ref={boardRef}
        role="group"
        aria-label="Solitaire board"
        tabIndex={0}
        onKeyDown={onKeyDown}
        // 카드 776: 승리 장면 중(결과 창 직후 RESULT_ARM_MS까지)은 판 안 탭·클릭을 삼킨다. 첫 탭 때 오디오를 깨운다.
        onClickCapture={swallowWhileBusy}
        onDoubleClickCapture={swallowWhileBusy}
        onPointerDown={() => warm()}
        className="relative rounded-xl bg-surface p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:p-3"
        data-testid="solitaire-board"
      >
        {/* Top row: stock + waste (left), foundations (right) */}
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="flex gap-1.5 sm:gap-2">
            {/* Stock */}
            <button
              type="button"
              onClick={onStock}
              aria-label={view.stock.length > 0 ? `Stock, ${view.stock.length} cards` : 'Recycle waste'}
              data-testid="stock"
              className={`${CARD_W} ${CARD_H} btn-press rounded-md`}
            >
              {view.stock.length > 0 ? (
                <CardBack />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-[0.35rem] border border-dashed border-border text-lg text-fg-muted">
                  ↻
                </div>
              )}
            </button>
            {/* Waste */}
            <button
              type="button"
              onClick={onWaste}
              onDoubleClick={onWasteDouble}
              disabled={view.waste.length === 0}
              aria-label={
                view.waste.length > 0
                  ? `Waste top ${RANK_LABEL(view.waste[view.waste.length - 1].rank)}${view.waste[view.waste.length - 1].suit}`
                  : 'Waste, empty'
              }
              data-testid="waste"
              data-selected={wasteSelected}
              className={`${CARD_W} ${CARD_H} relative touch-manipulation rounded-md`}
              style={{
                transform: wasteSelected && !reduced ? 'translateY(-4px)' : undefined,
                boxShadow: wasteSelected ? '0 0 0 2px var(--neon-amber)' : undefined,
                transition: trans,
              }}
            >
              {view.waste.length > 0 ? (
                <TopCards pile={view.waste} />
              ) : (
                <div className="h-full w-full rounded-[0.35rem] border border-dashed border-border" />
              )}
            </button>
          </div>

          {/* Foundations */}
          <div className="flex gap-1.5 sm:gap-2">
            {SUITS.map((suit, fi) => {
              const pile = view.foundations[fi]
              const topCard = pile[pile.length - 1]
              return (
                <button
                  key={suit}
                  type="button"
                  onClick={onFoundation}
                  aria-label={`${SUIT_SYMBOL[suit]} foundation${topCard ? `, top ${RANK_LABEL(topCard.rank)}` : ', empty'}`}
                  data-testid="foundation"
                  data-suit={suit}
                  className={`${CARD_W} ${CARD_H} relative rounded-md`}
                >
                  {topCard ? (
                    <TopCards pile={pile} depth={cascade ? PILE_DEPTH : 2} />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center rounded-[0.35rem] border border-dashed text-lg"
                      style={{
                        borderColor: 'var(--neon-purple)',
                        color: isRedSuit(suit) ? '#d81f3a' : 'var(--neon-cyan)',
                      }}
                    >
                      {SUIT_SYMBOL[suit]}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Tableau — isolate: 줄 안 카드의 z(장 순서)가 판 밖으로 새지 않게(결과 창·날아가는 카드 아래에 머문다, 카드 776) */}
        <div data-tableau-row className="isolate flex justify-between gap-1 sm:gap-2" style={{ minHeight: holdH ?? undefined }}>
          {view.tableau.map((column, col) => {
            let offset = 0
            const positions = column.map((c) => {
              const y = offset
              offset += c.faceUp ? 20 : 11
              return y
            })
            const height = (positions[positions.length - 1] ?? 0) + 76
            return (
              <div
                key={col}
                data-testid="tableau-col"
                data-col={col}
                className={`relative ${CARD_W}`}
                style={{ minHeight: column.length === 0 ? undefined : height }}
              >
                {column.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => onEmptyColumn(col)}
                    aria-label={`Empty column ${col + 1}`}
                    className={`${CARD_H} w-full rounded-[0.35rem] border border-dashed border-border`}
                  />
                ) : (
                  column.map((card, index) => {
                    const selectedRun = isSelectedTableau(col, index)
                    return (
                      <button
                        key={cardId(card)}
                        type="button"
                        onClick={() => onTableauCard(col, index)}
                        onDoubleClick={() => onTableauCardDouble(col, index)}
                        aria-label={
                          card.faceUp
                            ? `${RANK_LABEL(card.rank)} of ${card.suit}`
                            : 'Face-down card'
                        }
                        data-testid="tableau-card"
                        data-card={card.faceUp ? cardId(card) : undefined}
                        data-selected={selectedRun}
                        className={`absolute left-0 ${CARD_W} ${CARD_H} touch-manipulation`}
                        style={{
                          top: positions[index],
                          zIndex: index,
                          transform: selectedRun && !reduced ? 'translateY(-4px)' : undefined,
                          boxShadow: selectedRun ? '0 0 0 2px var(--neon-amber)' : undefined,
                          transition: trans,
                        }}
                      >
                        {card.faceUp ? <CardFace card={card} dim={selectedRun} /> : <CardBack />}
                      </button>
                    )
                  })
                )}
              </div>
            )
          })}
        </div>

        {/* Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <GameButton variant="ghost" onClick={undo} disabled={history.length === 0}>
            Undo
          </GameButton>
          {autoReady && !won && <GameButton onClick={doAutoFinish}>Auto-finish</GameButton>}
          <GameButton variant="ghost" onClick={endNoMoves} disabled={won || manuallyEnded} data-testid="end-round">
            No moves left
          </GameButton>
        </div>

        {/* 카드 776 연출 칸: 날아가는 카드 복제본·접히는 뒷면(solitaireMotion이 붙였다 스스로 지운다). React는 자식을 그리지 않는다.
            줄 칸(isolate)·윗줄 위, 결과 창(z-10) 아래. */}
        <div ref={fxRef} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ zIndex: 5 }} />

        <GameOverlay
          show={(won && resultShown) || manuallyEnded}
          variant={won ? 'win' : 'lose'}
          title={won ? 'You win!' : 'Round ended'}
          testId="game-over"
        >
          <div className="flex flex-col items-center gap-1 text-sm">
            <p>
              Score <span className="font-bold text-accent">{score}</span>
            </p>
            <p>
              Moves <span className="font-bold text-accent">{state.moves}</span> · Time{' '}
              <span className="font-bold text-accent">{fmtTime(elapsed)}</span>
            </p>
            <p>
              Best <span className="font-bold text-accent">{Math.max(best, score)}</span>
            </p>
          </div>
          <GameButton onClick={newDeal}>New deal</GameButton>
        </GameOverlay>
      </div>
    </GameShell>
  )
}
