'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  type Card,
  type State,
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
import { useIdleWarm } from '@/lib/sound/audioContext'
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
import {
  type DragGhost,
  type PendingMotion,
  captureMotion,
  liftCards,
  moveGhost,
  releaseGhost,
  returnGhost,
  runMotion,
  shakeSelected,
  stopMotion,
  unhideCards,
  winHop,
} from './solitaireMotion'
import {
  type DragSrc,
  type DropTarget,
  type DropZone,
  type Rect,
  canDrag,
  draggedCards,
  dropOnto,
  isDragStart,
  pickDropTarget,
} from './solitaireDrag'
import {
  CARD_H,
  CARD_W,
  CardBack,
  CardFace,
  DROP_HINT,
  PICKED_RING,
  RANK_LABEL,
  SLOT_STYLE,
  SOL_VARS,
  SUIT_SYMBOL,
  SuitIcon,
  TABLE_STYLE,
  pileOffset,
  upGap,
} from './solitaireArt'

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

/** 끌기 한 번(카드 776 3차 — D6). ghost가 null이면 아직 DRAG_SLOP_PX 전(떼면 탭). */
interface Drag {
  pointerId: number
  x0: number
  y0: number
  src: DragSrc
  /** 든 카드 이름(맨 앞부터) — 놓을 때 출발 더미가 아직 이 카드들인지 확인한다 */
  ids: string[]
  ghost: DragGhost | null
  zones: DropZone[]
  /** 끌기 시작 때 맨 앞 카드 자리(화면 좌표) */
  lead: Rect | null
  /** 놓을 수 있는 자리 표시를 단 요소·그 자리 열쇠 */
  hint: Element | null
  hintKey: string
  /** 마지막으로 따라간 손가락 이동량 */
  dx: number
  dy: number
}

/** 끌기 뒤 이 시간(ms) 안에 끈 카드로 오는 클릭은 삼킨다 — 마우스로 끌다 같은 카드 위에서 떼면 브라우저가 클릭을 보내 고르기가 켜지지 않게
 * (Undo 같은 다른 버튼은 그대로 눌린다) */
const CLICK_AFTER_DRAG_MS = 400

/** 버림 더미에서 펼쳐 보이는 장 수(뽑기 3장 — 엔진 drawFromStock이 3장씩 넘긴다). 맨 위 한 장만 쓸 수 있다. */
const WASTE_FAN = 3

const boxOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}
const shifted = (r: Rect, dx: number, dy: number): Rect => ({ ...r, left: r.left + dx, top: r.top + dy })
const targetKey = (t: DropTarget | null) => (!t ? '' : t.kind === 'tableau' ? `t${t.col}` : 'f')

/** 놓는 자리(화면 좌표): 줄은 줄 칸 바닥까지(빈 줄·짧은 줄 아래에 놓아도 그 줄), 기초는 네 칸 각각 */
function readZones(board: HTMLElement): DropZone[] {
  const row = board.querySelector('[data-tableau-row]')
  const bottom = row ? row.getBoundingClientRect().bottom : 0
  const zones: DropZone[] = []
  board.querySelectorAll<HTMLElement>('[data-testid="tableau-col"]').forEach((el) => {
    const r = boxOf(el)
    zones.push({ target: { kind: 'tableau', col: Number(el.dataset.col) }, rect: { ...r, height: Math.max(r.height, bottom - r.top) } })
  })
  board.querySelectorAll('[data-testid="foundation"]').forEach((el) => zones.push({ target: { kind: 'foundation' }, rect: boxOf(el) }))
  return zones
}

/** 끄는 카드의 화면 요소(맨 앞부터) — 버림은 펼친 더미의 맨 위 카드, 줄은 그 카드부터 맨 아래까지 */
function sourceEls(board: HTMLElement, s: State, src: DragSrc): { el: HTMLElement; id: string }[] | null {
  const out: { el: HTMLElement; id: string }[] = []
  for (const c of draggedCards(s, src)) {
    const id = cardId(c)
    const el = board.querySelector<HTMLElement>(
      src.kind === 'waste' ? `[data-testid="waste"] [data-card="${id}"]` : `[data-testid="tableau-card"][data-card="${id}"]`,
    )
    if (!el) return null
    out.push({ el, id })
  }
  return out.length ? out : null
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
  // 2차: 결과 창이 떠도 붙잡아 두고(판 크기 결과 전후 같음) New deal·Undo에서 놓는다.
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
  // 카드 776 3차 끌어 놓기: 지금 끄는 카드, 끌기 중에만 다는 창 리스너 해제, 제자리로 돌아가는 중인 복제본(끝내기), 마지막 끌기를 끝낸 때
  const dragRef = useRef<Drag | null>(null)
  const detachDragRef = useRef<(() => void) | null>(null)
  const returningRef = useRef<(() => void) | null>(null)
  const draggedRef = useRef<{ at: number; els: Element[] } | null>(null)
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
  // 공용 warm()으로 미리 만든다(소리 없음 · 음소거면 안 만듦 · 언마운트 때 공용 훅이 닫음). 쉬는 틈에는 만들어서 멈춰 두고(링크로 들어와 이미 활성화된 문서에서도 첫 누름 전 오디오가 돌지 않게), 누를 때 warm()이 깨운다.
  // 시간은 예전 그대로(쉬는 틈 시간 제한 2초, requestIdleCallback이 없으면 1.2초 뒤).
  useIdleWarm(warm, !muted, { timeout: 2000, fallbackMs: 1200 })

  // -- 연출(카드 776) -----------------------------------------------------------

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])

  /** 예약한 소리·장면·결과 창과 날던 카드를 모두 버린다(새 판·언마운트). 엔진 판·기록은 건드리지 않는다. */
  /** 끌던 카드·돌아가던 복제본·창 리스너를 그 자리에서 끝낸다(진짜 카드를 다시 보인다) — 새 판·되돌리기·자동 마무리·언마운트 */
  const abortDrag = useCallback(() => {
    detachDragRef.current?.()
    detachDragRef.current = null
    const d = dragRef.current
    dragRef.current = null
    if (d?.ghost) {
      d.hint?.removeAttribute('data-drop-hint')
      releaseGhost(d.ghost)
    }
    returningRef.current?.()
  }, [])

  const cancelFx = useCallback(() => {
    abortDrag()
    draggedRef.current = null
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
    pendingRef.current = null
    busyRef.current = false
    setCascade(null)
    setHoldH(null)
    stopMotion(boardRef.current, fxRef.current)
  }, [abortDrag])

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
        // 카드 776 2차: 붙잡은 판 높이는 결과 창이 떠도 그대로 둔다(결과 전후 판 크기 같음 — 예전엔 여기서 놓아 1366에서 판이 줄며
        // 아래가 뛰었다). New deal(cancelFx)·Undo에서 놓는다.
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
    abortDrag()
    setManuallyEnded(true)
    play('lose')
    if (!lossRecordedRef.current) {
      lossRecordedRef.current = true
      recordResult(slug, { won: false })
    }
  }, [abortDrag, manuallyEnded, play, slug])

  const undo = useCallback(() => {
    if (busyRef.current) return
    abortDrag()
    // 카드 776: 되돌린 카드도 지금 자리에서 예전 자리로 미끄러진다(엎어지는 카드는 바로 뒷면).
    const target = history[history.length - 1]
    if (target && stateRef.current) stage(stateRef.current, target, SLIDE_MS)
    setResultShown(false)
    setHoldH(null)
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
  }, [commit, play, history, stage, abortDrag])

  const doAutoFinish = useCallback(() => {
    const s = stateRef.current
    if (!s || busyRef.current) return
    // 카드 776: 끌기 직후 자동 마무리에 리스너·복제본·직전 클릭 참조가 남지 않게 정리한다
    abortDrag()
    draggedRef.current = null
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
  }, [abortDrag, apply, commit, play, persistWin, stage, later, celebrate, reducedRef])

  const swallowWhileBusy = useCallback((e: React.SyntheticEvent) => {
    const d = draggedRef.current
    if (d && performance.now() - d.at >= CLICK_AFTER_DRAG_MS) draggedRef.current = null
    const active = draggedRef.current
    const afterDrag = !!active && active.els.some((el) => el.contains(e.target as Node))
    // 카드를 든 동안(3차)은 판 안 다른 탭(두 번째 손가락으로 스톡·더미)을 받지 않는다 — 든 카드가 놓이기 전에 판이 바뀌지 않게
    if (!busyRef.current && !afterDrag && !dragRef.current?.ghost) return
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
    if (!s || dragRef.current?.ghost) return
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

  // -- 끌어 놓기(카드 776 3차 — D6) ----------------------------------------------
  // 탭 이동은 그대로다: 누르고 DRAG_SLOP_PX 전에 떼면 클릭(고르기·놓기). 그 이상 움직이면 카드(줄)가 손가락을 따라오고,
  // 놓은 자리(solitaireDrag.pickDropTarget)에 엔진의 기존 이동 함수(dropOnto)로 놓는다. 못 놓으면 D1 흔들림 뒤 제자리로 돌아간다.
  // 카드 776: window pointermove({ passive: false }) 등 끌기 리스너는 포인터를 누른 동안만 붙이고, 떼면 곧바로 떼어
  // 끌기 뒤 자동 마무리·일반 입력에 남은 리스너가 영향을 주지 않게 한다.

  const beginDrag = useCallback(
    (e: React.PointerEvent, src: DragSrc) => {
      if (e.button !== 0 || !e.isPrimary || busyRef.current || dragRef.current) return
      const s = stateRef.current
      if (!s || !canDrag(s, src)) return
      returningRef.current?.() // 돌아가던 카드는 바로 제자리
      dragRef.current = {
        pointerId: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        src,
        ids: [],
        ghost: null,
        zones: [],
        lead: null,
        hint: null,
        hintKey: '',
        dx: 0,
        dy: 0,
      }

      /** 놓을 수 있는 자리에만 해바라기 테두리(못 놓는 줄은 표시 없음) */
      const showHint = (d: Drag, t: DropTarget | null) => {
        const key = targetKey(t)
        if (key === d.hintKey) return
        d.hintKey = key
        d.hint?.removeAttribute('data-drop-hint')
        d.hint = null
        const board = boardRef.current
        const cur = stateRef.current
        if (!t || !board || !cur || dropOnto(cur, d.src, t) === cur) return
        d.hint =
          t.kind === 'tableau'
            ? board.querySelector(`[data-testid="tableau-col"][data-col="${t.col}"]`)
            : board.querySelector(`[data-testid="foundation"][data-suit="${draggedCards(cur, d.src)[0]?.suit}"]`)
        d.hint?.setAttribute('data-drop-hint', '')
      }

      const detach = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
        window.removeEventListener('blur', blur)
        if (detachDragRef.current === detach) detachDragRef.current = null
      }

      const move = (ev: PointerEvent) => {
        const d = dragRef.current
        if (!d || ev.pointerId !== d.pointerId) return
        const dx = ev.clientX - d.x0
        const dy = ev.clientY - d.y0
        if (!d.ghost) {
          if (!isDragStart(dx, dy)) return
          const board = boardRef.current
          const fx = fxRef.current
          const cur = stateRef.current
          const cards = board && cur && !busyRef.current ? sourceEls(board, cur, d.src) : null
          if (!board || !fx || !cards) {
            dragRef.current = null
            detach()
            return
          }
          d.ids = cards.map((c) => c.id)
          d.zones = readZones(board)
          d.lead = boxOf(cards[0].el)
          d.ghost = liftCards(board, fx, cards)
          setSel(null)
        }
        if (ev.cancelable) ev.preventDefault()
        d.dx = dx
        d.dy = dy
        moveGhost(d.ghost, dx, dy)
        showHint(d, pickDropTarget(shifted(d.lead!, dx, dy), d.zones, d.src))
      }

      /** 손을 뗌(drop = 놓기) 또는 취소(pointercancel·창 떠남 — 제자리로) */
      const finish = (d: Drag, dx: number, dy: number, drop: boolean) => {
        detach()
        dragRef.current = null
        const g = d.ghost
        if (!g) return // 탭 — 클릭이 고르기·놓기를 한다
        draggedRef.current = { at: performance.now(), els: g.hidden.map((el) => el.closest('button') ?? el) }
        showHint(d, null)
        const cur = stateRef.current
        // 끄는 동안 출발 더미가 바뀌었으면(들 때와 다른 카드) 놓지 않고 제자리로 — 든 카드가 아닌 카드가 움직이지 않게
        const same = !!cur && draggedCards(cur, d.src).map(cardId).join() === d.ids.join()
        const t = drop && same ? pickDropTarget(shifted(d.lead!, dx, dy), d.zones, d.src) : null
        const next = cur && t ? dropOnto(cur, d.src, t) : cur
        if (cur && next && next !== cur) {
          unhideCards(g)
          apply(next) // stage()가 복제본(data-fly) 자리 = 손을 뗀 자리를 출발점으로 잰다
          releaseGhost(g) // 움직임 줄이기(잰 것 없음)면 여기서 바로 도착 자리
          return
        }
        if (t) play('error') // 줄·기초 위에 놓았는데 못 놓는 카드
        returningRef.current = returnGhost(
          g,
          dx,
          dy,
          reducedRef.current ? 0 : SLIDE_MS,
          () => {
            returningRef.current = null
          },
          Boolean(t),
        )
      }

      const end = (ev: PointerEvent) => {
        const d = dragRef.current
        if (!d || ev.pointerId !== d.pointerId) return
        finish(d, ev.clientX - d.x0, ev.clientY - d.y0, ev.type === 'pointerup')
      }

      // 창을 떠나면(알림·앱 전환) 손을 뗀 것으로 — 들던 카드는 마지막 자리에서 제자리로
      const blur = () => {
        const d = dragRef.current
        if (d) finish(d, d.dx, d.dy, false)
      }

      detachDragRef.current?.()
      detachDragRef.current = detach
      window.addEventListener('pointermove', move, { passive: false })
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)
      window.addEventListener('blur', blur)
    },
    [apply, play, reducedRef],
  )

  useEffect(() => abortDrag, [abortDrag])

  // Keyboard: draw on Space/Enter, N = new deal, U = undo.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      // 카드 776: 승리 장면 중·카드를 든 동안(3차)에는 N(새 판 — 든 카드는 내려놓는다)만 받는다.
      if ((busyRef.current || dragRef.current?.ghost) && e.key !== 'n' && e.key !== 'N') return
      switch (e.key) {
        case ' ':
        case 'Enter':
          e.preventDefault()
          warm()
          onStock()
          break
        case 'n':
        case 'N':
          e.preventDefault()
          warm()
          newDeal()
          break
        case 'u':
        case 'U':
          e.preventDefault()
          warm()
          undo()
          break
        case 'Escape':
          e.preventDefault()
          warm()
          setSel(null)
          break
      }
    },
    [onStock, newDeal, undo, warm],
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
      : 'Drag a card onto a pile — or tap it, then tap the pile. Double-tap sends a card to its foundation. Tap the stock to deal.'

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
        { label: 'Score', value: scoreOf(view), testId: 'score', float: 'above' },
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
        // 카드 776 2차: 카드 크기·겹침 간격은 판의 CSS 변수(SOL_VARS) — 날아가는 복제본(연출 칸)도 같은 값을 물려받는다.
        className={`relative rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${SOL_VARS}`}
        data-testid="solitaire-board"
      >
        {/* 이끼 탁자(정원 토큰) — 종이 정원 판(크림 틀) 위 한 겹. 윗줄과 줄 칸이 같은 7칸에 선다: 스톡·버림(펼침)·빈칸·기초 넷 = 줄 일곱. */}
        <div data-sol-table="" className="rounded-xl p-2 sm:p-3" style={TABLE_STYLE}>
          <div className="mb-2 flex items-start justify-between">
            {/* Stock */}
            <button
              type="button"
              onClick={onStock}
              aria-label={view.stock.length > 0 ? `Stock, ${view.stock.length} cards` : 'Recycle waste'}
              data-testid="stock"
              className={`${CARD_W} ${CARD_H} btn-press rounded-[var(--sol-r)]`}
            >
              {view.stock.length > 0 ? (
                <CardBack />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xl font-bold" style={SLOT_STYLE}>
                  ↻
                </div>
              )}
            </button>
            {/* Waste — 카드 776 3차: 뽑기 3장이라 위 세 장을 오른쪽으로 살짝 펼친다(맨 위 = 맨 오른쪽, 그 카드만 쓴다).
                펼친 폭(--sol-fan × 2)만큼 오른쪽 빈칸이 줄어 기초 넷은 예전처럼 줄 3~6 위에 선다. 더미 어디를 눌러도 버림 맨 위. */}
            <button
              type="button"
              onClick={onWaste}
              onDoubleClick={onWasteDouble}
              onPointerDown={(e) => beginDrag(e, { kind: 'waste' })}
              disabled={view.waste.length === 0}
              aria-label={
                view.waste.length > 0
                  ? `Waste top ${RANK_LABEL(view.waste[view.waste.length - 1].rank)}${view.waste[view.waste.length - 1].suit}`
                  : 'Waste, empty'
              }
              data-testid="waste"
              data-selected={wasteSelected}
              className={`${CARD_H} relative w-[calc(var(--sol-w)_+_2_*_var(--sol-fan))] rounded-[var(--sol-r)] ${
                view.waste.length > 0 ? 'touch-none' : 'touch-manipulation'
              }`}
            >
              {view.waste.length > 0 ? (
                view.waste.slice(-WASTE_FAN).map((c, i, fan) => {
                  const isTop = i === fan.length - 1
                  return (
                    <div
                      key={cardId(c)}
                      data-card={cardId(c)}
                      className={`absolute top-0 ${CARD_W} ${CARD_H} rounded-[var(--sol-r)]`}
                      style={{
                        left: `calc(${i} * var(--sol-fan))`,
                        zIndex: i,
                        transform: isTop && wasteSelected && !reduced ? 'translateY(-4px)' : undefined,
                        boxShadow: isTop && wasteSelected ? PICKED_RING : undefined,
                        transition: reduced ? undefined : 'left .16s ease, transform .12s ease, box-shadow .12s ease',
                      }}
                    >
                      <CardFace card={c} dim={isTop && wasteSelected} />
                    </div>
                  )
                })
              ) : (
                <div className={`${CARD_W} h-full`} style={SLOT_STYLE} />
              )}
            </button>
            <div className="w-[calc(var(--sol-w)_-_2_*_var(--sol-fan))]" aria-hidden="true" />

            {/* Foundations */}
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
                  className={`${CARD_W} ${CARD_H} relative rounded-[var(--sol-r)] ${DROP_HINT}`}
                >
                  {topCard ? (
                    <TopCards pile={pile} depth={cascade ? PILE_DEPTH : 2} />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center" style={SLOT_STYLE}>
                      <SuitIcon suit={suit} className="h-[46%] w-[60%] opacity-80" />
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Tableau — isolate: 줄 안 카드의 z(장 순서)가 판 밖으로 새지 않게(결과 창·날아가는 카드 아래에 머문다, 카드 776).
              겹침 간격은 앞면 --sol-up·뒷면 --sol-down(모서리 순위 한 줄이 다 보이는 높이). */}
          <div data-tableau-row className="isolate flex min-h-[var(--sol-row-min)] justify-between" style={{ minHeight: holdH ?? undefined }}>
            {view.tableau.map((column, col) => {
              const downs = column.filter((c) => !c.faceUp).length
              const gap = upGap(Math.max(0, column.length - 1 - downs), downs)
              let up = 0
              let down = 0
              const positions = column.map((c) => {
                const y = pileOffset(up, down, gap)
                if (c.faceUp) up++
                else down++
                return y
              })
              const height = `calc(${positions[positions.length - 1] ?? '0px'} + var(--sol-h))`
              return (
                <div
                  key={col}
                  data-testid="tableau-col"
                  data-col={col}
                  className={`relative ${CARD_W} rounded-[var(--sol-r)] ${DROP_HINT}`}
                  style={{ minHeight: column.length === 0 ? undefined : height }}
                >
                  {column.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => onEmptyColumn(col)}
                      aria-label={`Empty column ${col + 1}`}
                      className={`${CARD_H} w-full`}
                      style={SLOT_STYLE}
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
                          onPointerDown={card.faceUp ? (e) => beginDrag(e, { kind: 'tableau', col, index }) : undefined}
                          aria-label={
                            card.faceUp
                              ? `${RANK_LABEL(card.rank)} of ${card.suit}`
                              : 'Face-down card'
                          }
                          data-testid="tableau-card"
                          data-card={card.faceUp ? cardId(card) : undefined}
                          data-selected={selectedRun}
                          // 앞면(끌 수 있는 카드)만 touch-none — 손가락 끌기가 페이지 스크롤로 넘어가지 않게. 엎은 카드·빈 자리·탁자에서는
                          // 예전처럼 쓸어 올리면 페이지가 스크롤된다(390 e2e).
                          className={`absolute left-0 ${CARD_W} ${CARD_H} ${card.faceUp ? 'touch-none' : 'touch-manipulation'} rounded-[var(--sol-r)]`}
                          style={{
                            top: positions[index],
                            zIndex: index,
                            transform: selectedRun && !reduced ? 'translateY(-4px)' : undefined,
                            boxShadow: selectedRun ? PICKED_RING : undefined,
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
          // 카드 776 2차: 정원 크림 상자(cozy)·작은 간격(compact). 줄 칸 최소 높이(--sol-row-min)로 다 비운 판에도 기본 상자가
          // 판 안에 들어(예전 390에서 판이 270→470px로 늘어 아래 안내·다음 게임이 밀렸다) 판이 늘지 않는다. keepSeat는 쓰지 않는다 —
          // 상자가 자라면(점수 제출 칸·연속 넛지) 공용 덮개가 그만큼만 판을 늘려 상자가 판 밖으로 넘치지 않게.
          // 3차: 종이 판 위라 밤색 덮개(남색 70%)가 크림 틀 안에 어두운 판을 한 겹 더 만들었다 → peek(크림 35%·흐림 없음, 상자는 판 위쪽 8px부터).
          tone="cozy"
          compact
          peek="8px"
        >
          <div className="flex flex-col items-center gap-1 text-sm text-garden-ink-soft">
            <p>
              Score <span className="font-bold text-garden-ink">{score}</span>
            </p>
            <p>
              Moves <span className="font-bold text-garden-ink">{state.moves}</span> · Time{' '}
              <span className="font-bold text-garden-ink">{fmtTime(elapsed)}</span>
            </p>
            <p>
              Best <span className="font-bold text-garden-ink">{Math.max(best, score)}</span>
            </p>
          </div>
          <GameButton onClick={newDeal}>New deal</GameButton>
        </GameOverlay>
      </div>
    </GameShell>
  )
}
