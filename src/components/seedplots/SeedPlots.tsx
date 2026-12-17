'use client'

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  applyMove,
  cellOf,
  colOf,
  dailyPuzzle,
  KINDS,
  moveOf,
  N,
  placementCells,
  practicePuzzle,
  puzzleHash,
  QUEUE_LEN,
  replay,
  ROTATIONS,
  rowOf,
  SHAPES,
  SOIL,
  STONE,
  stateHash,
  type Color,
  type Piece,
  type Puzzle,
} from '@/lib/games/seedplots/engine'
import { FRESH, gameEvents, markFor, shareEvents, shareLine, type PlotsMark } from '@/lib/games/seedplots/events'
import { memoryProgress, validMoves, type PracticeSave, type ProgressStore, type Saved } from '@/lib/games/seedplots/progress'
import { tagShareUrl } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'

/**
 * 모종 화단(Seed Plots, 카드 #712) 화면. 공개 /seed-plots(SeedPlotsGame — 저장 키 best:seed-plots·계측)와
 * 비공개 /tools/seed-plots(메모리 저장·계측 0)가 함께 쓴다.
 * 상태는 모드마다 따로 든 수 열(moves)뿐이고 매번 엔진 replay로 만든다. 수 열은 저장소에 그대로 저장해
 * Practice↔Today 왕복·새로 고침에도 놓은 칸·점수가 그대로다(D-1217-01 교훈, PR-B 체크리스트 ①).
 * 모드 전환(Today ↔ Practice)은 서로의 진행을 건드리지 않는다. 오늘의 판 날짜는 처음 연 날로 고정(자정에 판이 바뀌지 않음) —
 * 다만 빈 판은 새 날이 되면 바로 새 날 판으로, 끝난 판은 결과 시트의 새 판 버튼으로 넘어간다(#733 리뷰 ② 교훈).
 * 조작: 든 모종을 화단으로 끌어 놓기 · 칸을 탭해 자리를 고르고 한 번 더 탭(또는 Plant)해 심기 · 든 모종 탭 = 회전 ·
 * 키보드(화단에 포커스): 화살표 = 자리, R = 회전, Enter/Space = 심기. 화면 글자는 영어(공개 PR-B에서 그대로 쓴다). 색은 var(--garden-*)만.
 * 모양: 모종 타일은 둥근 흙 타일 + 꽃 무늬(색마다 모양도 다름), 돌은 정원석, 수확한 칸은 꽃이 핀다. 광택 각진 블록 0.
 */

type Mode = 'daily' | 'practice'
const SHARE_URL = tagShareUrl(`${siteConfig.url}/seed-plots`, 'copy')
/** 결과 시트의 다음 게임(같은 정원 7×7 판 하나 + 정원 데일리 하나) */
const NEXT_GAMES = [
  { href: '/garden-turf', name: 'Garden Turf' },
  { href: '/sprout-sums', name: 'Sprout Sums' },
] as const
/** 오늘의 판이 끝나기 전 기록 규칙 한 줄(#726 리뷰 ② 3 교훈 — 끝난 뒤에야 알게 하지 않는다) */
export const RULE_LINE = 'One bed a day — every seedling you plant counts, even after a reload.'
/** 판에 포커스가 없을 때(본문) 화단으로 포커스를 옮기는 키(#726 리뷰 ② 사소 — Space가 페이지를 스크롤) */
const BODY_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter'])

const FLOWER: Record<Color, { name: string; fill: string }> = {
  1: { name: 'lavender', fill: 'var(--garden-lavender)' },
  2: { name: 'apricot', fill: 'var(--garden-apricot)' },
  3: { name: 'sunflower', fill: 'var(--garden-sunflower)' },
}

function practiceSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0]
}

/**
 * 색마다 다른 꽃 무늬(색을 못 가려도 모양으로 가린다): 라벤더 = 네 잎 · 살구 = 튤립 · 해바라기 = 여덟 잎.
 * 모종 타일에서는 바탕이 꽃색이고 무늬는 종이색(bud), 수확한 칸에서는 꽃색으로 활짝 핀다(open).
 */
function FlowerGlyph({ color, open = false }: { color: Color; open?: boolean }) {
  const stroke = { stroke: 'var(--garden-ink)', strokeWidth: 2 }
  const fill = open ? FLOWER[color].fill : 'var(--garden-paper)'
  const r = open ? 1 : 0.72
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
      <g transform={`translate(20 20) scale(${r}) translate(-20 -20)`}>
        {color === 1 && (
          <>
            {[
              [20, 10],
              [30, 20],
              [20, 30],
              [10, 20],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="7" style={{ fill, ...stroke }} />
            ))}
            <circle cx="20" cy="20" r="5" style={{ fill: 'var(--garden-sun)', ...stroke }} />
          </>
        )}
        {color === 2 && (
          <>
            <path d="M10 14 L15 20 L20 11 L25 20 L30 14 L29 27 Q20 34 11 27 Z" style={{ fill, ...stroke, strokeLinejoin: 'round' }} />
            <path d="M20 31 V37" style={{ ...stroke, strokeLinecap: 'round' }} />
          </>
        )}
        {color === 3 && (
          <>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <ellipse key={a} cx="20" cy="9.5" rx="4.2" ry="7" transform={`rotate(${a} 20 20)`} style={{ fill, ...stroke, strokeWidth: 1.6 }} />
            ))}
            <circle cx="20" cy="20" r="6" style={{ fill: 'var(--garden-ink-soft)', ...stroke }} />
          </>
        )}
      </g>
    </svg>
  )
}

function StoneGlyph() {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
      <path
        d="M7 27c-2-7 2-15 9-17 6-2 12 0 16 5 3 4 3 10 0 13-4 4-11 5-17 4-4 0-7-2-8-5z"
        style={{ fill: 'var(--garden-cream-shade)', stroke: 'var(--garden-ink)', strokeWidth: 2.4, strokeLinejoin: 'round' }}
      />
      <path d="M14 17c3-2 7-3 10-1" style={{ fill: 'none', stroke: 'var(--garden-ink-soft)', strokeWidth: 1.8, strokeLinecap: 'round' }} />
    </svg>
  )
}

/** 모종 타일: 둥근 꽃색 흙 타일 + 꽃봉오리(광택·각진 면 0). */
function SeedTile({ color }: { color: Color }) {
  return (
    <div className="h-full w-full rounded-[30%] border-2 border-[var(--garden-ink)] p-[1px]" style={{ background: FLOWER[color].fill }}>
      <FlowerGlyph color={color} />
    </div>
  )
}

/** 모종 조각 미리보기(든 것·다음 것). */
function PiecePreview({ piece, rot, cell }: { piece: Piece; rot: number; cell: number }) {
  const sh = SHAPES[piece.kind][rot]
  const set = new Set(sh.rc.map(([r, c]) => r * 4 + c))
  return (
    <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${sh.w}, ${cell}px)` }} aria-hidden="true">
      {Array.from({ length: sh.h * sh.w }, (_, i) => {
        const r = (i / sh.w) | 0
        const c = i % sh.w
        return set.has(r * 4 + c) ? (
          <div key={i} style={{ width: cell, height: cell }}>
            <SeedTile color={piece.color} />
          </div>
        ) : (
          <div key={i} style={{ width: cell, height: cell }} />
        )
      })}
    </div>
  )
}

/** 탭과 끌기를 가르는 거리(px, 가로 + 세로): 누른 자리에서 이만큼 넘게 움직여야 끌기로 친다. */
const DRAG_SLOP = 10

const pieceName = (p: Piece) => `${FLOWER[p.color].name} ${KINDS[p.kind].name}`

/** 칸 (r, c)를 가운데로 두는 기준 칸(조각이 화단 안에 들어가게 자른다). */
function anchorAround(cell: number, kind: number, rot: number): number {
  const sh = SHAPES[kind][rot]
  const r = Math.min(Math.max(rowOf(cell) - ((sh.h - 1) >> 1), 0), N - sh.h)
  const c = Math.min(Math.max(colOf(cell) - ((sh.w - 1) >> 1), 0), N - sh.w)
  return cellOf(r, c)
}

/** 기준 칸을 조각이 화단 안에 들어가게 자른다. */
function clampAnchor(anchor: number, kind: number, rot: number): number {
  const sh = SHAPES[kind][rot]
  return cellOf(Math.min(rowOf(anchor), N - sh.h), Math.min(colOf(anchor), N - sh.w))
}

/**
 * store(공개 감싸개 = 브라우저 저장소, 없으면 탭 메모리) · onEvent(공개 계측, 없으면 0) ·
 * today·onNewDay(공개·/tools 오늘 판 감싸개): 지금 UTC 날짜와 '새 날 판으로 다시 열기'. 날짜 고정은 시작했고 안 끝난 오늘의 판만 지킨다 —
 * 빈 판은 새 날이 되면 바로 새 날 판으로, 끝난 판은 결과 시트에 새 판 버튼(#733 리뷰 ② 교훈). 없으면(?day QA 판·테스트) 날짜 그대로.
 */
export function SeedPlots({
  date,
  store: given,
  onEvent,
  today = null,
  onNewDay,
}: {
  date: string
  store?: ProgressStore
  onEvent?: (event: string) => void
  today?: string | null
  onNewDay?: () => void
}) {
  // 오늘의 판 날짜는 처음 연 날로 고정한다 — 탭을 연 채 UTC 자정을 넘겨도 하던 판이 사라지지 않는다.
  const [dailyDate] = useState(date)
  const [store] = useState<ProgressStore>(() => given ?? memoryProgress())
  const [init] = useState<Saved>(() => store.load())
  const dailyP = useMemo(() => dailyPuzzle(dailyDate), [dailyDate])
  const [mode, setMode] = useState<Mode>('daily')
  // 오늘의 판 수 열 — 저장된 값이 오늘 날짜일 때만 잇는다(지난 날 진행은 섞지 않음). 엔진이 받아 주는 수만 남긴다(≤24).
  const [dailyMoves, setDailyMoves] = useState<readonly number[]>(() =>
    init.daily && init.daily.date === dailyDate ? validMoves(dailyP, init.daily.moves) : [],
  )
  const [practice, setPractice] = useState<PracticeSave | null>(() =>
    init.practice ? { seed: init.practice.seed, moves: validMoves(practicePuzzle(init.practice.seed), init.practice.moves) } : null,
  )
  const [rot, setRot] = useState(0)
  const [anchor, setAnchor] = useState(cellOf(2, 2))
  const [copied, setCopied] = useState(false)
  /**
   * 든 모종 끌기: 포인터 id · 누른 자리 · 끌기 시작했나(누른 자리에서 DRAG_SLOP 넘게) · 화단 위로 따라갔나.
   * 끌고 뗀 직후(500ms 안) 따라오는 click(회전)은 건너뛴다.
   */
  const drag = useRef<{ id: number; x: number; y: number; dragging: boolean; moved: boolean } | null>(null)
  const dragEndedAt = useRef<number | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLHeadingElement>(null)
  const uid = useId()
  const cellId = `${uid}-cell-`
  const keysId = `${uid}-keys`
  const resultId = `${uid}-result`

  const moves = useMemo(() => (mode === 'daily' ? dailyMoves : (practice?.moves ?? [])), [mode, dailyMoves, practice?.moves])
  const puzzle: Puzzle = useMemo(() => (mode === 'daily' ? dailyP : practicePuzzle(practice?.seed ?? 0)), [mode, dailyP, practice?.seed])
  const game = useMemo(() => replay(puzzle, moves), [puzzle, moves])
  const playing = game.status === 'play'
  const held = playing ? puzzle.queue[game.placed] : null
  const next = game.placed + 1 < QUEUE_LEN ? puzzle.queue[game.placed + 1] : null
  const at = held ? clampAnchor(anchor, held.kind, rot) : anchor
  const move = moveOf(rot, at)
  const ghost = held ? (placementCells(held.kind, rot, at) ?? []) : []
  const fits = held ? applyMove(puzzle, game, move) !== game : false
  const ghostSet = new Set(ghost)
  const bloom = new Map(game.last?.bloom ?? [])
  const newDay = onNewDay !== undefined && today !== null && today > dailyDate

  // 새 날 + 아직 안 심은 오늘의 판 = 지킬 진행이 없다 → 새 날 판으로 바로(연습 중이면 Today로 돌아올 때)
  useEffect(() => {
    if (newDay && mode === 'daily' && dailyMoves.length === 0) onNewDay?.()
  }, [newDay, mode, dailyMoves.length, onNewDay])

  // 계측: 판마다 한 번씩(events.ts). 이어 연 판은 이미 지난 일을 보낸 것으로 본다.
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])
  const marksRef = useRef<Record<Mode, PlotsMark> | null>(null)
  if (marksRef.current === null)
    marksRef.current = { daily: markFor(replay(dailyP, dailyMoves)), practice: practice ? markFor(replay(practicePuzzle(practice.seed), practice.moves)) : FRESH }
  const marks = marksRef.current
  const emit = (events: string[]) => {
    for (const e of events) onEventRef.current?.(e)
  }
  /** 다른 탭이 저장한 오늘의 판 진행으로 따라간다(이미 보낸 계측은 다시 보내지 않게 표시도 맞춘다). */
  const adoptDaily = (ms: readonly number[]) => {
    setDailyMoves(ms)
    marks.daily = markFor(replay(dailyP, ms))
  }
  // 다른 탭이 저장하면(storage 이벤트) 그 진행으로 — 오늘의 판은 놓은 수가 줄지 않을 때만(옛 값으로 되돌아가지 않게)
  useEffect(
    () =>
      store.subscribe?.((s) => {
        if (s.daily && s.daily.date === dailyDate) {
          const theirs = validMoves(dailyP, s.daily.moves)
          setDailyMoves((mine) => {
            if (theirs.length < mine.length) return mine
            marks.daily = markFor(replay(dailyP, theirs))
            return theirs
          })
        }
        if (s.practice) {
          const p = { seed: s.practice.seed, moves: validMoves(practicePuzzle(s.practice.seed), s.practice.moves) }
          setPractice(p)
          marks.practice = markFor(replay(practicePuzzle(p.seed), p.moves))
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- marks는 렌더마다 같은 ref 객체, dailyP·dailyDate에만 기댄다
    [store, dailyDate, dailyP],
  )

  // 판이 수로 끝나면 결과 시트 제목으로 포커스를 옮긴다(스크린 리더가 바로 읽도록). 끝난 판을 이어 열 때는 옮기지 않는다(페이지 첫 화면 유지).
  const focusSheet = useRef(false)
  useEffect(() => {
    if (!focusSheet.current) return
    focusSheet.current = false
    sheetRef.current?.focus()
  })

  const pushMove = (m: number) => {
    const after = applyMove(puzzle, game, m)
    if (after === game) return
    if (mode === 'daily') {
      // 다른 탭이 이 판을 더 많이 심어 뒀으면(이 탭이 옛 사본) 덮지 않고 그 진행으로 따라간다 — 놓은 수·점수는 줄지 않는다(#733 리뷰 ① 교훈)
      const theirs = store.load().daily
      if (theirs && theirs.date === dailyDate) {
        const t = validMoves(dailyP, theirs.moves)
        if (t.length > dailyMoves.length) {
          adoptDaily(t)
          setRot(0)
          return
        }
      }
      const nextMoves = [...dailyMoves, m]
      setDailyMoves(nextMoves)
      store.save({ daily: { date: dailyDate, moves: nextMoves } })
    } else {
      if (!practice) return
      // 연습도 같다: 같은 시드를 다른 탭이 더 많이 심어 뒀으면 그 진행으로 따라간다(#712 코드 리뷰 — 옛 사본 탭이 긴 진행을 덮었다)
      const theirs = store.load().practice
      if (theirs && theirs.seed === practice.seed) {
        const t = validMoves(practicePuzzle(theirs.seed), theirs.moves)
        if (t.length > practice.moves.length) {
          setPractice({ seed: theirs.seed, moves: t })
          marks.practice = markFor(replay(practicePuzzle(theirs.seed), t))
          setRot(0)
          return
        }
      }
      const p = { seed: practice.seed, moves: [...practice.moves, m] }
      setPractice(p)
      store.save({ practice: p })
    }
    const r = gameEvents(marks[mode], after)
    marks[mode] = r.mark
    emit(r.events)
    if (after.status !== 'play') focusSheet.current = true
    setRot(0)
  }
  const plant = () => {
    if (held && fits) pushMove(move)
  }
  const rotate = () => {
    if (held) setRot((r) => (r + 1) % ROTATIONS)
  }
  const openNewPractice = () => {
    const p = { seed: practiceSeed(), moves: [] }
    setPractice(p)
    store.save({ practice: p })
    marks.practice = FRESH
  }
  /** 모드 전환: 다른 모드의 진행은 그대로 둔다. 지금 모드 버튼을 다시 눌러도 아무 일 없음. */
  const switchMode = (m: Mode) => {
    if (m === mode) return
    if (m === 'practice' && !practice) openNewPractice()
    setMode(m)
    setRot(0)
    setCopied(false)
  }
  const newPractice = () => {
    openNewPractice()
    setMode('practice')
    setRot(0)
    setCopied(false)
  }
  /** 하던 연습 판이 있으면(안 끝남) 오늘의 판 결과 시트에서 그 판으로 돌아간다 — 새 판으로 덮지 않는다. */
  const practiceOpen = useMemo(() => (practice ? replay(practicePuzzle(practice.seed), practice.moves).status === 'play' : false), [practice])

  // 판에 포커스가 없을 때(본문) 화살표·Space·Enter = 화단으로 포커스만(심기 0) — 화단 가운데가 화면 안일 때만.
  // 입력·버튼·링크에 포커스가 있으면 그쪽 몫(target이 본문이 아니면 손대지 않음). #726 리뷰 ② 사소(Space가 페이지를 스크롤) 교훈.
  useEffect(() => {
    if (!playing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !BODY_KEYS.has(e.key)) return
      if (e.target !== document.body && e.target !== document.documentElement) return
      const el = boardRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const cy = r.top + r.height / 2
      if (cy < 0 || cy > window.innerHeight) return
      e.preventDefault()
      el.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [playing])

  /** 화면 좌표 → 칸. lift = 칸 수만큼 위로 띄워 읽는다(터치 끌기는 1 — 손가락이 모종을 가리지 않게). */
  const cellFromPoint = (x: number, y: number, lift: number): number | null => {
    const el = boardRef.current
    if (!el) return null
    const box = el.getBoundingClientRect()
    const size = box.width / N
    const c = Math.floor((x - box.left) / size)
    const r = Math.floor((y - box.top - lift * size) / size)
    if (r < 0 || r >= N || c < 0 || c >= N) return null
    return cellOf(r, c)
  }
  const onTrayDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!held) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false, moved: false }
  }
  /**
   * 놓기로 칠 칸: 누른 자리에서 DRAG_SLOP 넘게 끌었거나 보정 전 실제 좌표가 화단 안일 때만(아니면 null = 탭).
   * 터치의 한 칸 위 보정 때문에, 화단 바로 아래 버튼 윗부분을 제자리에서 탭해도 7번째 줄로 읽히는 것을 막는다(#723 리뷰).
   */
  const dropCell = (d: { x: number; y: number; dragging: boolean }, e: ReactPointerEvent): number | null => {
    if (!d.dragging && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > DRAG_SLOP) d.dragging = true
    if (!d.dragging && cellFromPoint(e.clientX, e.clientY, 0) === null) return null
    return cellFromPoint(e.clientX, e.clientY, e.pointerType === 'touch' ? 1 : 0)
  }
  const onTrayMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !held) return
    const cell = dropCell(d, e)
    if (cell === null) return
    d.moved = true
    setAnchor(anchorAround(cell, held.kind, rot))
  }
  /**
   * 끌어 놓기 끝: 놓은 자리는 이 이벤트의 좌표로 다시 계산한다(마지막 pointermove의 자리 갱신이 아직 화면에 안 붙었을 수
   * 있어서 — 빠르게 던져 놓아도 손가락 밑에 심긴다). 화단 위에서 놓으면 심기, 화단 밖이면 자리만 남긴다.
   */
  const onTrayUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const cell = dropCell(d, e)
    if (cell === null) {
      if (d.moved) dragEndedAt.current = e.timeStamp
      return // 안 끌고 뗀 탭 = click(회전)
    }
    dragEndedAt.current = e.timeStamp
    if (!held) return
    const a = anchorAround(cell, held.kind, rot)
    setAnchor(a)
    const m = moveOf(rot, a)
    if (applyMove(puzzle, game, m) !== game) pushMove(m)
  }
  const onTrayClick = (e: { timeStamp: number }) => {
    const ended = dragEndedAt.current
    dragEndedAt.current = null
    if (ended !== null && e.timeStamp - ended < 500) return
    rotate()
  }
  /** 칸 탭: 자리를 그 칸으로. 이미 그 자리이고 심을 수 있으면 심는다. */
  const onCellClick = (cell: number) => {
    if (!held) return
    const a = anchorAround(cell, held.kind, rot)
    if (a === at && fits) plant()
    else setAnchor(a)
  }
  const onBoardKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!held) return
    const sh = SHAPES[held.kind][rot]
    const r = rowOf(at)
    const c = colOf(at)
    const to = (nr: number, nc: number) => setAnchor(cellOf(Math.min(Math.max(nr, 0), N - sh.h), Math.min(Math.max(nc, 0), N - sh.w)))
    const k = e.key
    if (k === 'ArrowUp') to(r - 1, c)
    else if (k === 'ArrowDown') to(r + 1, c)
    else if (k === 'ArrowLeft') to(r, c - 1)
    else if (k === 'ArrowRight') to(r, c + 1)
    else if (k === 'r' || k === 'R') rotate()
    else if (k === 'Enter' || k === ' ') plant()
    else return
    e.preventDefault()
  }

  const h = game.last
  const message = !playing
    ? null
    : h
      ? `Harvest! ${h.lines.length} ${h.lines.length === 1 ? 'line' : 'lines'}${h.pure ? ` · ${h.pure} all one color ×3` : ''}${h.lines.length > 1 ? ` · ×${h.lines.length} at once` : ''} — +${h.points}`
      : game.placed === 0
        ? 'Drag the seedling onto the bed, or tap a square and tap again to plant.'
        : 'Fill a row or column to harvest it. One color in the line = ×3.'
  const line = shareLine({ mode, date: dailyDate, score: game.score, harvests: game.harvests })
  const copy = () => {
    void navigator.clipboard?.writeText(`${line}\n${SHARE_URL}`).then(
      () => {
        setCopied(true)
        const r = shareEvents(marks[mode])
        marks[mode] = r.mark
        emit(r.events)
      },
      () => setCopied(false),
    )
  }
  const bigButton =
    'min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-5 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none'

  return (
    <section
      // 첫 화면(#726 리뷰 '360×640 접힘'·#712 재현 조건 '돌 5·든 조각 1·다음 1'): 폰은 세로 한 줄, 낮은 화면(높이 <720)은 화단이 기록 규칙 줄
      // 바로 아래로 올라오고 모드 줄·안내는 든 모종 아래로 간다. lg(≥1024)는 화단 왼쪽·모드·안내·든 모종 오른쪽 두 칸. 화단 폭 하한 344px = 칸 44px.
      className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-2 text-[var(--garden-ink)] [@media(max-height:719px)]:gap-1.5 lg:grid lg:max-w-[740px] lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start lg:gap-x-5 lg:gap-y-2"
      aria-label="Seed Plots"
      data-seed-plots
      data-sp-mode={mode}
      data-sp-puzzle={puzzleHash(puzzle)}
      data-sp-state={stateHash(puzzle, game)}
      data-sp-status={game.status}
      data-sp-score={game.score}
      data-sp-placed={game.placed}
    >
      <div className="order-1 flex w-full items-center justify-between gap-2 [@media(max-height:719px)]:order-7 lg:col-start-2 lg:row-start-1" data-sp-modes>
        <div className="flex gap-2" role="group" aria-label="Mode">
          {(['daily', 'practice'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => switchMode(m)}
              data-sp-tab={m}
              className={`min-h-11 rounded-full border-2 border-[var(--garden-ink)] px-4 text-sm font-extrabold ${mode === m ? 'bg-[var(--garden-cream-shade)]' : 'bg-[var(--garden-paper)]'}`}
            >
              {m === 'daily' ? 'Today' : 'Practice'}
            </button>
          ))}
        </div>
        <div className="text-right leading-none">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Score</div>
          <div className="text-[28px] font-black text-[var(--garden-coral-text)]" data-sp-score-value>
            {game.score}
          </div>
        </div>
      </div>

      {mode === 'daily' && playing && (
        <p className="order-2 text-center text-[11px] font-bold leading-tight text-[var(--garden-ink-soft)] lg:col-start-2 lg:row-start-2 lg:text-left" data-sp-rule>
          {RULE_LINE}
        </p>
      )}

      <p
        className="order-3 min-h-10 text-center text-sm font-bold [@media(max-height:719px)]:order-6 [@media(max-height:719px)]:min-h-0 lg:col-start-2 lg:row-start-3 lg:text-left"
        aria-live="polite"
        data-sp-message
      >
        {message}
      </p>

      <div
        ref={boardRef}
        role="grid"
        tabIndex={0}
        aria-label="Garden bed, 7 by 7"
        aria-describedby={keysId}
        aria-activedescendant={`${cellId}${at}`}
        onKeyDown={onBoardKey}
        className="order-4 grid w-full select-none gap-[3px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-leaf-deep)] p-1.5 outline-none [--sp-top:470px] focus-visible:ring-4 focus-visible:ring-[var(--garden-sun)] [@media(max-height:719px)]:[--sp-top:296px] lg:col-start-1 lg:row-span-6 lg:row-start-1 lg:[--sp-top:262px]"
        style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`, maxWidth: 'max(344px, calc(100svh - var(--sp-top)))' }}
        data-sp-board
        data-sp-anchor={at}
      >
        {Array.from({ length: N }, (_, r) => (
          <div key={r} role="row" className="contents">
            {Array.from({ length: N }, (_, c) => {
              const cell = cellOf(r, c)
              const v = game.cells[cell]
              const inGhost = ghostSet.has(cell)
              const bloomed = bloom.get(cell)
              const label =
                v === STONE
                  ? 'stone'
                  : v === SOIL
                    ? bloomed
                      ? `${FLOWER[bloomed].name} bloom, harvested`
                      : 'soil'
                    : `${FLOWER[v as Color].name} seedling`
              return (
                <div
                  key={cell}
                  role="gridcell"
                  id={`${cellId}${cell}`}
                  aria-label={`Row ${r + 1}, column ${c + 1}: ${label}`}
                  data-sp-cell={cell}
                  data-sp-v={v}
                  data-sp-ghost={inGhost ? (fits ? 'fit' : 'blocked') : undefined}
                  onClick={() => onCellClick(cell)}
                  className="relative aspect-square min-h-11 rounded-[30%] bg-[var(--garden-cream-2)]"
                >
                  {v === STONE && <StoneGlyph />}
                  {v !== STONE && v !== SOIL && <SeedTile color={v as Color} />}
                  {v === SOIL && bloomed && (
                    <div className="absolute inset-0 opacity-60">
                      <FlowerGlyph color={bloomed} open />
                    </div>
                  )}
                  {inGhost && held && (
                    <div
                      className="pointer-events-none absolute inset-0 rounded-[30%] border-[3px] border-dashed"
                      style={{ borderColor: fits ? 'var(--garden-ink)' : 'var(--garden-danger-text)' }}
                    >
                      {fits && v === SOIL && (
                        <div className="h-full w-full opacity-60">
                          <SeedTile color={held.color} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <p id={keysId} className="sr-only">
        Arrow keys move the seedling, R rotates it, Enter plants it.
      </p>
      <p className="sr-only" aria-live="polite" data-sp-where>
        {held ? `${pieceName(held)}${rot ? `, turned ${rot * 90}°` : ''} at row ${rowOf(at) + 1}, column ${colOf(at) + 1}${fits ? '' : ' — no room here'}` : ''}
      </p>

      {playing && held && (
        <div className="order-5 flex w-full flex-wrap items-stretch justify-center gap-2 lg:col-start-2 lg:row-start-4 lg:justify-start" data-sp-tray>
          <button
            type="button"
            onClick={onTrayClick}
            onPointerDown={onTrayDown}
            onPointerMove={onTrayMove}
            onPointerUp={onTrayUp}
            onPointerCancel={() => {
              drag.current = null
            }}
            aria-label={`Seedling: ${pieceName(held)}. Tap to rotate, or drag it onto the bed.`}
            className="flex min-h-[96px] min-w-[120px] flex-col items-center justify-center gap-1 rounded-[16px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-cream)] px-3 py-2 touch-none"
            data-sp-held={`${held.kind}:${held.color}:${rot}`}
          >
            <PiecePreview piece={held} rot={rot} cell={20} />
            <span className="text-[11px] font-extrabold uppercase tracking-wide">Tap to rotate</span>
          </button>
          <div className="flex min-w-[84px] flex-col items-center justify-center gap-1 rounded-[16px] border-2 border-dashed border-[var(--garden-ink-soft)] px-2 py-2" aria-label={next ? `Next: ${pieceName(next)}` : 'Last seedling'} role="img" data-sp-next>
            {next ? <PiecePreview piece={next} rot={0} cell={12} /> : null}
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">{next ? 'Next' : 'Last one'}</span>
          </div>
          <button
            type="button"
            onClick={plant}
            disabled={!fits}
            data-sp-plant
            className="min-h-12 min-w-[88px] self-center rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-4 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none disabled:bg-[var(--garden-cream-2)] disabled:text-[var(--garden-ink-soft)] disabled:shadow-none"
          >
            Plant
          </button>
        </div>
      )}

      {/* 결과 시트는 처음부터 있던 aria-live 영역 안에 뜬다(#719 리뷰 ④ 교훈) */}
      <div aria-live="polite" data-sp-live className="order-5 flex w-full justify-center lg:col-start-2 lg:row-start-5 lg:justify-start">
        {!playing && (
          <section className="w-full max-w-[340px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-3 text-center" aria-labelledby={resultId} data-sp-result>
            <h2 id={resultId} ref={sheetRef} tabIndex={-1} className="text-sm font-extrabold outline-none">
              {game.status === 'done' ? 'Every seedling is planted!' : 'No room for this seedling — the bed is finished.'}
            </h2>
            <div className="text-[36px] font-black leading-tight text-[var(--garden-coral-text)]">{game.score}</div>
            <p className="mb-1 text-sm font-bold">
              points · {game.harvests} {game.harvests === 1 ? 'line' : 'lines'} harvested · {game.placed} of {QUEUE_LEN} planted
            </p>
            {mode === 'daily' && (
              <p className="mb-2 text-xs font-bold text-[var(--garden-ink-soft)]" data-sp-record>
                {newDay ? `Saved as your score for ${dailyDate}. A new bed is ready.` : "Saved as today's score. A new bed is planted each day at 00:00 UTC."}
              </p>
            )}
            {mode === 'daily' && newDay && (
              <button type="button" onClick={onNewDay} className={`mb-2 ${bigButton}`} data-sp-new-day>
                Play today&apos;s bed
              </button>
            )}
            <div className="mb-2 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-[var(--garden-paper)] px-2 py-1 text-sm font-extrabold">
              <span data-sp-share>{line}</span>
              <button type="button" onClick={copy} className="min-h-11 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-3 text-sm font-extrabold">
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <button type="button" onClick={mode === 'daily' && practiceOpen ? () => switchMode('practice') : newPractice} className={bigButton}>
              {mode === 'practice' ? 'New practice bed' : practiceOpen ? 'Back to your practice bed' : 'Play a practice bed'}
            </button>
            <nav aria-label="Next game" className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-xs font-bold text-[var(--garden-ink-soft)]">
              <span>Next:</span>
              {NEXT_GAMES.map((g) => (
                <a key={g.href} href={g.href} className="inline-flex min-h-11 items-center px-1 font-extrabold text-[var(--garden-coral-text)] underline underline-offset-2">
                  {g.name}
                </a>
              ))}
            </nav>
          </section>
        )}
      </div>

      <p className="order-8 text-center text-xs font-semibold text-[var(--garden-ink-soft)] lg:col-span-2 lg:row-start-7">
        Fill every open square of a row or column to harvest it — stones count as filled. One color in the line scores ×3, and one seedling finishing several lines multiplies their total by the number of lines.
      </p>
    </section>
  )
}
