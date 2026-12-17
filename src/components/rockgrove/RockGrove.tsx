'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { todayPuzzle } from '@/lib/games/rockgrove/daily'
import {
  applyMove,
  aroundCount,
  canCheck,
  CELLS,
  cellOf,
  CHECK,
  colCount,
  colOf,
  hasTree,
  N,
  PER_LINE,
  practicePuzzle,
  puzzleHash,
  replay,
  rowCount,
  rowOf,
  stateHash,
  touchingCells,
} from '@/lib/games/rockgrove/engine'
import { FRESH, gameEvents, markFor, shareEvents, shareLine, type GroveMark } from '@/lib/games/rockgrove/events'
import { compactMoves, memoryProgress, sameAsLastCheck, type PracticeSave, type ProgressStore, type Saved } from '@/lib/games/rockgrove/progress'
import { tagShareUrl } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'

/**
 * 바위 셈 숲(Rock Grove, 카드 #711) 화면. 공개 /rock-grove(RockGroveGame — 저장 키 best:rock-grove·계측)와
 * 비공개 /tools/rock-grove(메모리 저장·계측 0)가 함께 쓴다.
 * 상태는 모드마다 수 열(오늘의 판 · 연습 따로)만 들고 매번 엔진 replay로 만든다. 수 열은 저장소에 그대로 저장해
 * Practice↔Today 왕복·새로 고침에도 확인 횟수(= 점수)와 놓은 칸이 그대로다(#719 리뷰 ①, D-1217-01 교훈).
 * 칸 = 버튼(탭 = 나무 ↔ 비움, 바위 칸은 버튼 아님). 화살표로 칸끼리 옮겨 다니고(칸은 Tab 정지 하나), Space·Enter로 심는다.
 * 줄·칸 계수기는 첫 탭부터 찬다. 닿은 나무·넘친 바위는 규칙 표시일 뿐 답 정보는 0이다. 확인은 줄·칸이 다 차고 닿은 나무가 없고
 * 지난 확인과 배치가 다를 때만 열리고, 피드백은 틀린 나무 '개수'뿐이다(위치 0 — G0 4장, 메인 판단 (a)).
 * 화면 글자는 영어. 색은 var(--garden-*)만. 오늘의 판은 미리 계산 표(daily.ts — 생성 0).
 */

type Mode = 'daily' | 'practice'
const SHARE_URL = tagShareUrl(`${siteConfig.url}/rock-grove`, 'copy')
/** 결과 시트의 다음 게임(같은 정원 데일리 논리 퍼즐 둘) */
const NEXT_GAMES = [
  { href: '/fence-garden', name: 'Fence Garden' },
  { href: '/sprout-sums', name: 'Sprout Sums' },
] as const
/** 오늘의 판이 끝나기 전 기록 규칙 한 줄(#726 리뷰 ② 3 교훈 — 끝난 뒤에야 알게 하지 않는다) */
export const RULE_LINE = 'Every check counts today, even after a reload.'
const ARROWS: Record<string, readonly [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
const BODY_KEYS = new Set([...Object.keys(ARROWS), ' ', 'Enter'])

function practiceSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0]
}

function TreeIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="17" y="24" width="6" height="11" rx="2" style={{ fill: 'var(--garden-ink-soft)', stroke: 'var(--garden-ink)', strokeWidth: 2 }} />
      <circle cx="20" cy="17" r="12" style={{ fill: 'var(--garden-leaf)', stroke: 'var(--garden-ink)', strokeWidth: 2.4 }} />
      <circle cx="15" cy="13" r="3" style={{ fill: 'var(--garden-clover)' }} />
    </svg>
  )
}

function RockShape({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="absolute inset-0 m-auto">
      <path d="M7 27c-2-7 2-15 9-17 6-2 12 0 16 5 3 4 3 10 0 13-4 4-11 5-17 4-4 0-7-2-8-5z" style={{ fill: 'var(--garden-cream-shade)', stroke: 'var(--garden-ink)', strokeWidth: 2.4, strokeLinejoin: 'round' }} />
    </svg>
  )
}

/** 줄·칸 계수기: 2칸 점(찬 만큼 채움), 넘치면 위험색. 보조 기술에는 그림 하나 + 이름(#719 리뷰 ④). 줄 계수기는 세로로(판 폭 절약). */
function Counter({ n, label, vertical = false }: { n: number; label: string; vertical?: boolean }) {
  const over = n > PER_LINE
  return (
    <div role="img" className={`flex items-center justify-center gap-[3px] ${vertical ? 'flex-col' : ''}`} aria-label={`${label}: ${n} of ${PER_LINE} trees`} data-rg-count={n}>
      {[0, 1].map((i) => (
        <span
          key={i}
          className="block h-2.5 w-2.5 rounded-full border-2"
          style={{
            borderColor: over ? 'var(--garden-danger-text)' : 'var(--garden-ink)',
            background: over ? 'var(--garden-danger)' : i < n ? 'var(--garden-leaf-deep)' : 'transparent',
          }}
        />
      ))}
    </div>
  )
}

function RuleChip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <li className="flex items-center gap-1 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-2 text-[11px] font-extrabold leading-tight">
      {children}
      <span>{label}</span>
    </li>
  )
}

const trees = (n: number) => `${n} ${n === 1 ? 'tree' : 'trees'}`

/**
 * today·onNewDay(공개·/tools 오늘 판 감싸개): 지금 UTC 날짜와 '새 날 판으로 다시 열기'. 날짜 고정은 시작했고 안 끝난 오늘의 판만 지킨다 —
 * 빈 판은 새 날이 되면 바로 새 날 판으로, 끝난 판은 결과 시트에 새 판 버튼(#711 PR-B 리뷰 ②). 없으면(?day QA 판·테스트) 날짜 그대로.
 */
export function RockGrove({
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
  const [store] = useState<ProgressStore>(() => given ?? memoryProgress())
  const [init] = useState<Saved>(() => store.load())
  const dailyP = useMemo(() => todayPuzzle(date), [date])
  const [mode, setMode] = useState<Mode>('daily')
  // 오늘의 판 수 열 — 저장된 값이 오늘 날짜일 때만 잇는다(지난 날 진행은 섞지 않음)
  const [daily, setDaily] = useState<readonly number[]>(() => (init.daily && init.daily.date === date ? compactMoves(dailyP, init.daily.moves) : []))
  const [practice, setPractice] = useState<PracticeSave | null>(init.practice)
  const practiceSeedNow = practice?.seed ?? null
  const practiceP = useMemo(() => (practiceSeedNow === null ? null : practicePuzzle(practiceSeedNow)), [practiceSeedNow])

  const inPractice = mode === 'practice' && practice !== null && practiceP !== null
  const puzzle = inPractice ? practiceP : dailyP
  const moves = inPractice ? practice.moves : daily
  const game = useMemo(() => replay(puzzle, moves), [puzzle, moves])
  const rockAt = useMemo(() => new Map(puzzle.rocks.map((k) => [k.cell, k.n])), [puzzle])
  const touching = useMemo(() => new Set(touchingCells(game.rows)), [game.rows])
  const same = useMemo(() => sameAsLastCheck(puzzle, moves), [puzzle, moves])
  const solved = game.status === 'solved'
  const ready = canCheck(game) && !same
  const newDay = onNewDay !== undefined && today !== null && today > date
  // 새 날 + 아직 안 시작한 오늘의 판 = 지킬 진행이 없다 → 새 날 판으로 바로(연습 중이면 Today로 돌아올 때)
  useEffect(() => {
    if (newDay && mode === 'daily' && daily.length === 0) onNewDay?.()
  }, [newDay, mode, daily.length, onNewDay])

  // 저장: 바뀐 모드만 넘긴다 — 저장소가 저장된 값에 갈아 끼운다(다른 탭이 쓴 다른 모드를 지우지 않음, #711 PR-B 리뷰 ①)
  const persist = (next: Partial<Saved>) => store.save(next)

  // 계측: 판마다 한 번씩(events.ts). 이어 연 판은 이미 지난 일을 보낸 것으로 본다.
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])
  const marksRef = useRef<Record<Mode, GroveMark> | null>(null)
  if (marksRef.current === null)
    marksRef.current = { daily: markFor(replay(dailyP, daily)), practice: practice && practiceP ? markFor(replay(practiceP, practice.moves)) : FRESH }
  const marks = marksRef.current
  /** 다른 탭이 저장한 오늘의 판 진행으로 따라간다(이미 보낸 계측은 다시 보내지 않게 표시도 맞춘다). */
  const adoptDaily = (moves: readonly number[]) => {
    setDaily(moves)
    marks.daily = markFor(replay(dailyP, moves))
  }
  useEffect(
    () =>
      store.subscribe?.((s) => {
        if (s.daily && s.daily.date === date) adoptDaily(compactMoves(dailyP, s.daily.moves))
        if (s.practice) {
          setPractice(s.practice)
          marks.practice = markFor(replay(practicePuzzle(s.practice.seed), s.practice.moves))
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- adoptDaily·marks는 렌더마다 새로 만들지만 dailyP·date에만 기댄다
    [store, date, dailyP],
  )
  const emit = (events: string[]) => {
    for (const e of events) onEventRef.current?.(e)
  }
  const [copied, setCopied] = useState(false)

  // 칸 포커스(하나만 Tab 정지) — 바위 칸이면 첫 풀 칸으로
  const gridRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [cursorRaw, setCursor] = useState(0)
  const firstFree = useMemo(() => {
    for (let c = 0; c < CELLS; c++) if (!rockAt.has(c)) return c
    return 0
  }, [rockAt])
  const cursor = rockAt.has(cursorRaw) ? firstFree : cursorRaw
  const focusCell = useCallback((c: number) => gridRef.current?.querySelector<HTMLButtonElement>(`[data-rg-cell="${c}"]`)?.focus({ preventScroll: true }), [])
  /** Check 뒤 포커스(#719 리뷰 ④): 틀림 → 판 칸(같은 배치 Check는 닫힘), 완성 → 결과 시트 제목 */
  const focusAfter = useRef<'grid' | 'sheet' | null>(null)
  useEffect(() => {
    const t = focusAfter.current
    if (!t) return
    focusAfter.current = null
    if (t === 'sheet') {
      headingRef.current?.focus({ preventScroll: true })
      sheetRef.current?.scrollIntoView?.({ block: 'nearest' })
    } else focusCell(cursor)
  })

  const push = (m: number) => {
    const after = applyMove(puzzle, game, m)
    if (after === game) return
    const next = compactMoves(puzzle, [...moves, m])
    if (inPractice) {
      const p = { seed: practice.seed, moves: next }
      setPractice(p)
      persist({ practice: p })
    } else {
      // 다른 탭이 이 판을 더 많이 확인해 뒀으면(이 탭이 옛 사본) 덮지 않고 그 진행으로 따라간다 — 점수(확인 횟수)는 줄지 않는다
      const theirs = store.load().daily
      if (theirs && theirs.date === date && replay(dailyP, theirs.moves).checks > game.checks) {
        adoptDaily(compactMoves(dailyP, theirs.moves))
        return
      }
      setDaily(next)
      persist({ daily: { date, moves: next } })
    }
    const r = gameEvents(marks[mode], after)
    marks[mode] = r.mark
    emit(r.events)
    if (m === CHECK) focusAfter.current = after.status === 'solved' ? 'sheet' : 'grid'
  }

  const openPractice = (fresh: boolean) => {
    if (fresh || !practice) {
      const p = { seed: practiceSeed(), moves: [] }
      setPractice(p)
      persist({ practice: p })
      marks.practice = FRESH
    }
    setCopied(false)
    setMode('practice')
  }
  /** 모드 버튼: 지금 모드는 무시, 다른 모드는 그 모드의 판을 하던 데서 연다(진행은 지우지 않는다). */
  const toMode = (m: Mode) => {
    if (m === mode) return
    if (m === 'practice') openPractice(false)
    else {
      setCopied(false)
      setMode('daily')
    }
  }
  const practiceSolved = () => practice !== null && practiceP !== null && replay(practiceP, practice.moves).status === 'solved'

  // 판에 포커스가 없을 때(본문) 화살표·Space·Enter = 판 칸으로 포커스만(심기 0) — 판 가운데가 화면 안일 때만.
  // 입력·버튼·링크에 포커스가 있으면 그쪽 몫(target이 본문이 아니면 손대지 않음). #726 리뷰 ② 사소(Space가 페이지를 스크롤) 교훈.
  useEffect(() => {
    if (solved) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !BODY_KEYS.has(e.key)) return
      if (e.target !== document.body && e.target !== document.documentElement) return
      const grid = gridRef.current
      if (!grid) return
      const r = grid.getBoundingClientRect()
      const cy = r.top + r.height / 2
      if (cy < 0 || cy > window.innerHeight) return
      e.preventDefault()
      focusCell(cursor)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [solved, cursor, focusCell])

  const onGridKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const d = ARROWS[e.key]
    const at = (e.target as HTMLElement).getAttribute('data-rg-cell')
    if (!d || at === null) return
    e.preventDefault()
    let r = rowOf(Number(at)) + d[0]
    let c = colOf(Number(at)) + d[1]
    while (r >= 0 && r < N && c >= 0 && c < N) {
      const cell = cellOf(r, c)
      if (!rockAt.has(cell)) {
        setCursor(cell)
        focusCell(cell)
        return
      }
      r += d[0]
      c += d[1]
    }
  }

  const lastWrong = game.lastWrong
  const message = solved
    ? null
    : lastWrong !== null && same
      ? `${trees(lastWrong)} ${lastWrong === 1 ? 'is' : 'are'} wrong. Move some and check again.`
      : ready
        ? lastWrong !== null
          ? `Last check: ${trees(lastWrong)} wrong. Ready to check again!`
          : 'Every row and column has 2 trees — check it!'
        : lastWrong !== null
          ? `Last check: ${trees(lastWrong)} ${lastWrong === 1 ? 'was' : 'were'} wrong.`
          : 'Plant 2 trees in every row and column.'
  const line = shareLine({ mode: inPractice ? 'practice' : 'daily', date, checks: game.checks })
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

  return (
    <section
      // 첫 화면(#726 리뷰 '360×640 접힘' 교훈): 낮은 화면(높이 <720)에서는 모드 줄이 Check 아래로 내려가고 판 폭이 화면 높이에 맞춰 준다 —
      // 360×640에서도 규칙 칩·기록 규칙 한 줄·판 전체가 첫 화면 안(e2e). 판 폭 하한 314px = 칸 44px.
      className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-1.5 text-[var(--garden-ink)] [@media(max-height:719px)]:gap-1"
      aria-label="Rock Grove"
      data-rock-grove
      data-rg-mode={inPractice ? 'practice' : 'daily'}
      data-rg-puzzle={puzzleHash(puzzle)}
      data-rg-state={stateHash(puzzle, game)}
      data-rg-status={game.status}
    >
      <div className="order-1 flex w-full items-center justify-between gap-2 [@media(max-height:719px)]:order-6" data-rg-modes>
        <div className="flex gap-2" role="group" aria-label="Mode">
          {(['daily', 'practice'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => toMode(m)}
              className={`min-h-11 rounded-full border-2 border-[var(--garden-ink)] px-4 text-sm font-extrabold ${mode === m ? 'bg-[var(--garden-cream-shade)]' : 'bg-[var(--garden-paper)]'}`}
            >
              {m === 'daily' ? 'Today' : 'Practice'}
            </button>
          ))}
        </div>
        <div className="text-right leading-none">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Checks</div>
          <div className="text-[28px] font-black text-[var(--garden-coral-text)]" aria-live="polite" data-rg-checks={game.checks}>
            {game.checks}
          </div>
        </div>
      </div>

      <ul className="order-2 flex flex-wrap justify-center gap-1" aria-label="Rules">
        <RuleChip label="2 per row & column">
          <span className="flex">
            <TreeIcon size={16} />
            <TreeIcon size={16} />
          </span>
        </RuleChip>
        <RuleChip label="Only corners touch">
          <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
            <circle cx="7" cy="8" r="5.5" style={{ fill: 'var(--garden-leaf)', stroke: 'var(--garden-ink)', strokeWidth: 1.6 }} />
            <circle cx="23" cy="8" r="5.5" style={{ fill: 'var(--garden-leaf)', stroke: 'var(--garden-ink)', strokeWidth: 1.6 }} />
            <path d="M12 3l6 10M18 3l-6 10" style={{ stroke: 'var(--garden-danger-text)', strokeWidth: 2.2, strokeLinecap: 'round' }} />
          </svg>
        </RuleChip>
        <RuleChip label="Rock = trees around">
          <span className="relative grid h-4 w-4 place-items-center text-[9px] font-black">
            <RockShape size={16} />
            <span className="relative">3</span>
          </span>
        </RuleChip>
      </ul>

      {!inPractice && !solved && (
        <p className="order-3 text-center text-[11px] font-bold leading-tight text-[var(--garden-ink-soft)]" data-rg-rule>
          {RULE_LINE}
        </p>
      )}

      <div
        ref={gridRef}
        className="order-4 grid w-full gap-[3px] rounded-[16px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-1 [--rg-top:425px] [@media(max-height:719px)]:[--rg-top:326px]"
        style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr)) 14px`, maxWidth: 'max(314px, calc(100svh - var(--rg-top)))' }}
        role="group"
        aria-label="Grove, 6 by 6"
        data-rg-grid
        onKeyDown={onGridKey}
      >
        {Array.from({ length: N }, (_, r) => (
          <div key={r} className="contents">
            {Array.from({ length: N }, (_, c) => {
              const cell = cellOf(r, c)
              const rock = rockAt.get(cell)
              if (rock !== undefined) {
                const around = aroundCount(game.rows, cell)
                const over = around > rock
                return (
                  <div
                    key={cell}
                    role="img"
                    aria-label={`Rock ${rock}: ${around} of ${rock} trees around`}
                    className="relative grid aspect-square min-h-11 place-items-center rounded-[10px] bg-[var(--garden-cream-2)]"
                    data-rg-rock={rock}
                  >
                    <RockShape size={44} />
                    <span
                      className="relative text-xl font-black"
                      style={{ color: over ? 'var(--garden-danger-text)' : around === rock ? 'var(--garden-leaf-text)' : 'var(--garden-ink)' }}
                    >
                      {rock}
                    </span>
                  </div>
                )
              }
              const tree = hasTree(game.rows, cell)
              const bad = touching.has(cell)
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={solved}
                  tabIndex={cell === cursor ? 0 : -1}
                  onClick={() => {
                    setCursor(cell)
                    push(cell)
                  }}
                  onFocus={() => setCursor(cell)}
                  aria-label={`Row ${r + 1}, column ${c + 1}: ${tree ? 'tree' : 'grass'}${bad ? ', touching another tree' : ''}`}
                  aria-pressed={tree}
                  data-rg-cell={cell}
                  className={`grid aspect-square min-h-11 place-items-center rounded-[10px] border-2 outline-none focus-visible:ring-4 focus-visible:ring-[var(--garden-sun)] ${bad ? 'border-[var(--garden-danger-text)] bg-[var(--garden-apricot)]' : 'border-[var(--garden-cream-shade)] bg-[var(--garden-paper)]'}`}
                  style={{ touchAction: 'manipulation' }}
                >
                  {tree && <TreeIcon size={34} />}
                </button>
              )
            })}
            <div className="grid place-items-center">
              <Counter n={rowCount(game.rows, r)} label={`Row ${r + 1}`} vertical />
            </div>
          </div>
        ))}
        <div className="contents">
          {Array.from({ length: N }, (_, c) => (
            <div key={c} className="grid h-3.5 place-items-center">
              <Counter n={colCount(game.rows, c)} label={`Column ${c + 1}`} />
            </div>
          ))}
          <div aria-hidden />
        </div>
      </div>

      {!solved && (
        <div className="order-5 flex w-full flex-col items-center gap-1.5">
          <p className="min-h-5 text-center text-sm font-bold" aria-live="polite" data-rg-message>
            {message}
          </p>
          <button
            type="button"
            disabled={!ready}
            onClick={() => push(CHECK)}
            data-rg-check
            className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-8 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none disabled:bg-[var(--garden-cream-2)] disabled:text-[var(--garden-ink-soft)] disabled:shadow-none"
          >
            Check
          </button>
        </div>
      )}

      {/* 완성 시트는 처음부터 있던 aria-live 영역 안에 뜬다(#719 리뷰 ④) */}
      <div aria-live="polite" data-rg-live className="order-7 flex w-full justify-center">
        {solved && (
          <div
            ref={sheetRef}
            className="w-full max-w-[340px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-3 text-center"
            role="region"
            aria-label="Result"
            data-rg-result
          >
            <h2 ref={headingRef} tabIndex={-1} className="text-sm font-extrabold outline-none">
              The grove is complete!
            </h2>
            <div className="text-[36px] font-black leading-tight text-[var(--garden-coral-text)]">{game.checks}</div>
            <div className="mb-1 text-sm font-bold">{game.checks === 1 ? 'check — solved on the first try' : 'checks'}</div>
            {!inPractice && (
              <p className="mb-2 text-xs font-bold text-[var(--garden-ink-soft)]" data-rg-record>
                {newDay ? `Saved as your score for ${date}. A new grove is ready.` : "Saved as today's score. A new grove grows each day at 00:00 UTC."}
              </p>
            )}
            {!inPractice && newDay && (
              <button
                type="button"
                onClick={onNewDay}
                className="mb-2 min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-5 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none"
                data-rg-new-day
              >
                Play today&apos;s grove
              </button>
            )}
            <div className="mb-2 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-[var(--garden-paper)] px-2 py-1 text-sm font-extrabold">
              <span data-rg-share>{line}</span>
              <button type="button" onClick={copy} className="min-h-11 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-3 text-sm font-extrabold">
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => openPractice(inPractice || practiceSolved())}
              className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-5 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none"
            >
              {inPractice ? 'New practice grove' : 'Play a practice grove'}
            </button>
            <nav aria-label="Next game" className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-xs font-bold text-[var(--garden-ink-soft)]">
              <span>Next:</span>
              {NEXT_GAMES.map((n) => (
                <a key={n.href} href={n.href} className="inline-flex min-h-11 items-center px-1 font-extrabold text-[var(--garden-coral-text)] underline underline-offset-2">
                  {n.name}
                </a>
              ))}
            </nav>
          </div>
        )}
      </div>

      <p className="order-8 text-center text-xs font-semibold text-[var(--garden-ink-soft)]">
        Tap grass to plant a tree, tap again to clear. Each rock counts the trees in the 8 squares around it. Fewer checks is better.
      </p>
    </section>
  )
}
