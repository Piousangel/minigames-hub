'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { wantsDailyFromUrl } from '@/lib/games/dailyFirst'
import {
  GRID,
  EXIT_ROW,
  LEVELS,
  LEVEL_PAR,
  RECOMMENDED_PATH,
  type Block,
  type State,
  bloomRating,
  fromLevel,
  gardenMap,
  isPathEnd,
  isSolved,
  maxSlide,
  nextUnsolvedOnPath,
  pathAddedUnsolved,
  pieceKind,
  prevOnPath,
  slide,
} from '@/lib/games/unblock/engine'
import {
  WEEKDAY_NAMES,
  bestOn,
  dailyDifficulty,
  dailyLevel,
  dailyPar,
  dailyShareText,
  dailyWeekday,
  mergeDailyBest,
  parseDailyRecord,
  recordDailyStreak,
} from '@/lib/games/unblock/daily'
import { todayUTC } from '@/lib/dailyDate'
import { siteConfig } from '@/lib/siteConfig'
import { tagShareUrl } from '@/lib/share'
import { currentStreak, formatCountdown, loadStreak, msUntilNextUTCDay, saveStreak } from '@/lib/dailyStreak'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { recordResult } from '@/lib/gameStats'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { BloomFlower, Chevron, GardenBed, Bomi, GardenGate, GardenPiece, INK, MapPlot, PATH_SOIL } from './UnblockGardenArt'
import { UnblockCelebration } from './UnblockCelebration'
import {
  BLOOM_PITCH,
  BUZZ,
  ESCAPE_TRANSFORM,
  RESULT_PEEK,
  LAND_MS,
  RECOIL_MS,
  animateLand,
  bumpSound,
  buzz,
  contactAt,
  escapeTransition,
  landFrames,
  pieceLabel,
  pressContact,
  scheduleResult,
  spawnDust,
} from './unblockFeel'

// -- presentation ------------------------------------------------------------

// #287 정원 길 트기: 네온 블록 → 손그림 정원 조각(통나무·자작나무·생울타리·꽃 상자), 목표 = 무당벌레.
// 카드 769: 푸는 순간·착지·막힘 연출은 unblockFeel.ts(순수)·UnblockCelebration.tsx(그림)에 — 엔진·저장과 분리.

const pct = (n: number) => `${(n / GRID) * 100}%`
/** #364 고른 조각 링(크림) — 바깥 잉크선과 함께 잔디(#9ccf72) 위에서 읽힌다 */
export const SEL_RING = '#fff3dc'

// Progress persisted alongside the leaderboard number.
interface Progress {
  best: Record<number, number> // level index → fewest moves
  cur: number // last level opened
}

function loadProgress(slug: string): Progress {
  try {
    const raw = localStorage.getItem(`${slug}:progress`)
    if (raw) {
      const o = JSON.parse(raw) as Partial<Progress>
      if (o && typeof o === 'object') {
        return {
          best: o.best && typeof o.best === 'object' ? (o.best as Record<number, number>) : {},
          cur: typeof o.cur === 'number' ? o.cur : 0,
        }
      }
    }
  } catch {
    /* ignore */
  }
  return { best: {}, cur: 0 }
}

// Drag bookkeeping (component-local; never in the pure engine).
// #364: 끄는 동안의 값은 ref에만 두고 화면은 CSS 변수(--ub-off)로 옮긴다 — pointermove마다 React 재렌더 0.
interface Drag {
  id: string
  el: HTMLElement // 끄는 조각(--ub-off를 쓰는 곳)
  axis: 'h' | 'v'
  startX: number
  startY: number
  cellPx: number
  minPx: number // most-negative legal pixel offset (left/up)
  maxPx: number // most-positive legal pixel offset (right/down)
  legalPx: number // current clamped pixel offset along the axis (commit 기준)
  rawPx: number // 마지막으로 끈 거리(고무줄 전) — 놓을 때 보이던 자리·막힌 쪽 판단(카드 769 착지·반동)
  moved: boolean // crossed the tap→drag threshold
}

const TAP_SLOP = 6 // px of movement below which a press counts as a tap
/** #364 막힘 피드백: 한계를 넘어 끈 거리의 0.3배만 따라가고 최대 10px(고무줄), 놓으면 120ms에 제자리. 탭 목적지가 막히면 4px bump. */
export const RUBBER = 0.3
export const RUBBER_MAX_PX = 10
export const SETTLE_MS = 120
export const BUMP_PX = 4

/** 끈 거리(raw) → 화면 오프셋: 합법 범위 안은 그대로, 밖은 고무줄(0.3배, 최대 10px). 순수 함수(테스트). */
export function rubberOffset(raw: number, minPx: number, maxPx: number): number {
  if (raw > maxPx) return maxPx + Math.min(RUBBER_MAX_PX, (raw - maxPx) * RUBBER)
  if (raw < minPx) return minPx - Math.min(RUBBER_MAX_PX, (minPx - raw) * RUBBER)
  return raw
}

const setOff = (el: HTMLElement | null | undefined, px: number) => el?.style.setProperty('--ub-off', `${px}px`)

// #299 오늘의 정원: 손 레벨(levels)과 날짜로 정해지는 하루 한 판(daily). daily는 기존 저장(best:unblock·
// unblock:progress)을 건드리지 않고 새 키 두 개(<storageKey>:daily · <storageKey>:streak)만 쓴다.
type Mode = 'levels' | 'daily'

function readDailyBest(key: string, date: string): number | null {
  try {
    return bestOn(parseDailyRecord(localStorage.getItem(key)), date)
  } catch {
    return null
  }
}

/** '다음 판까지 HH:MM:SS' — active일 때만 1초마다. */
function useCountdown(active: boolean): string {
  const [cd, setCd] = useState('')
  useEffect(() => {
    if (!active) return
    const tick = () => setCd(formatCountdown(msUntilNextUTCDay(Date.now())))
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [active])
  return cd
}

/** 결과 창이 뜬 직후(RESULT_ARM_MS) 상자에 닿은 입력을 삼킨다 — 상자 밑으로 통과시키지도, 상자 버튼을 누르지도 않게(카드 769). */
function swallowEarly(e: React.SyntheticEvent) {
  e.preventDefault()
  e.stopPropagation()
}

export function GameUnblock({ storageKey }: { storageKey: string }) {
  const slug = storageKey.replace(/^best:/, '')
  const dailyKey = `${storageKey}:daily`
  const streakKey = `${storageKey}:streak`

  // SSR-safe: build the level on the client only.
  const [state, setState] = useState<State | null>(null)
  const [history, setHistory] = useState<State[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [best, setBest] = useState<Record<number, number>>({})
  const [solvedCount, setSolvedCount] = useState(0)
  // 끄는 조각 id만 state(시작·끝 두 번 렌더 — 들어 올린 그림자·grabbing 커서). 오프셋은 dragRef + CSS 변수.
  const [dragId, setDragId] = useState<string | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const [escaping, setEscaping] = useState(false)
  const [overlayShown, setOverlayShown] = useState(false)
  // 카드 769: 결과 창은 판 위 탈출을 본 뒤(RESULT_DELAY_MS) 뜨고, 그 뒤 RESULT_ARM_MS 동안은 버튼이 입력을 받지 않는다.
  const [armed, setArmed] = useState(true)
  // A just-dropped block is already under the finger — commit WITHOUT a slide
  // animation (tap/keyboard moves, by contrast, animate for juice).
  const [justDragged, setJustDragged] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('levels')
  const [dailyDate, setDailyDate] = useState('') // 지금 판(또는 오늘)의 UTC 날짜
  const [dailyBest, setDailyBest] = useState<number | null>(null)
  const [streak, setStreak] = useState(0)
  const [shareMsg, setShareMsg] = useState<string | null>(null)

  const { play, muted, toggleMuted, warm } = useGameSound()
  // 첫 효과음이 AudioContext를 만들며 첫 놓기 프레임을 멈췄다(카드 769). 판을 여는 동안 쉬는 틈에 미리 만들고, 조각을 누르거나 키를 누를 때 깨운다
  useIdleWarm(warm, !muted)
  const { reduced, reducedRef } = useReducedMotion()

  const stateRef = useRef<State | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const bestRef = useRef<Record<number, number>>({})
  const wonRef = useRef(false)
  const modeRef = useRef<Mode>('levels')
  const dailyDateRef = useRef('')
  const timers = useRef<number[]>([])
  const resultCancel = useRef<(() => void) | null>(null)
  /** 먼지 칸 — React가 자식을 그리지 않는다(unblockFeel.spawnDust가 붙였다 스스로 지움) */
  const fxRef = useRef<HTMLDivElement | null>(null)

  // 새 판(openLevel·openDaily)·언마운트마다 — 늦게 뜨는 결과 창 예약도 함께 버린다(카드 769).
  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
    resultCancel.current?.()
    resultCancel.current = null
  }, [])

  useEffect(() => () => clearTimers(), [clearTimers])

  /** 끌기·bump 흔적 지우기(판을 새로 놓을 때): 모든 조각 오프셋 0, 끄는 표시 해제.
   * 끄는 조각만이 아니라 전부 — bump 복귀 타이머는 clearTimers에 함께 지워지고, 조각 DOM(key=글자)은 판 사이에 재사용된다(#552 리뷰). */
  const endDragVisual = useCallback(() => {
    boardRef.current?.querySelectorAll<HTMLElement>('[data-block]').forEach((el) => setOff(el, 0))
    setOff(dragRef.current?.el, 0)
    dragRef.current = null
    setDragId(null)
  }, [])

  const commit = useCallback((next: State) => {
    stateRef.current = next
    setState(next)
  }, [])

  const persist = useCallback(
    (nextBest: Record<number, number>, cur: number) => {
      try {
        localStorage.setItem(`${slug}:progress`, JSON.stringify({ best: nextBest, cur }))
        // best:<slug> = distinct levels solved (a plain, monotone leaderboard number).
        localStorage.setItem(storageKey, String(Object.keys(nextBest).length))
      } catch {
        /* storage unavailable */
      }
    },
    [slug, storageKey],
  )

  /** 오늘의 정원 칸(날짜·오늘 기록·연속)을 기기 시계의 오늘로 다시 읽는다. 읽기만 한다(저장 키를 쓰지 않음). */
  const syncDailyCell = useCallback(() => {
    const today = todayUTC()
    dailyDateRef.current = today
    setDailyDate(today)
    setDailyBest(readDailyBest(dailyKey, today))
    setStreak(currentStreak(loadStreak(streakKey), today))
  }, [dailyKey, streakKey])

  const openLevel = useCallback(
    (index: number) => {
      const idx = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length
      // #307: Daily 판(자정 전에 연 어제 판일 수 있다)에서 손 레벨로 돌아오면 칸을 바로 오늘 기준으로 — 다음 focus를 기다리지 않는다.
      if (modeRef.current === 'daily') syncDailyCell()
      clearTimers()
      wonRef.current = false
      setEscaping(false)
      setOverlayShown(false)
      setHistory([])
      setSel(null)
      endDragVisual()
      modeRef.current = 'levels'
      setMode('levels')
      commit(fromLevel(idx))
      persist(bestRef.current, idx)
    },
    [clearTimers, commit, endDragVisual, persist, syncDailyCell],
  )

  /** 오늘의 정원 열기. date를 주면 그 날 판(Reset이 자정을 넘겨도 같은 판을 다시 놓게). 진행 저장은 건드리지 않는다. */
  const openDaily = useCallback(
    (date?: string) => {
      const d = date ?? todayUTC()
      const lvl = dailyLevel(d)
      clearTimers()
      wonRef.current = false
      setEscaping(false)
      setOverlayShown(false)
      setHistory([])
      setSel(null)
      endDragVisual()
      modeRef.current = 'daily'
      dailyDateRef.current = d
      setMode('daily')
      setDailyDate(d)
      setDailyBest(readDailyBest(dailyKey, d))
      setStreak(currentStreak(loadStreak(streakKey)))
      commit({
        blocks: lvl.blocks.map((b) => ({ ...b })),
        status: 'playing',
        moves: 0,
        levelIndex: stateRef.current?.levelIndex ?? 0, // 돌아갈 손 레벨 자리
      })
    },
    [clearTimers, commit, dailyKey, endDragVisual, streakKey],
  )

  // Bootstrap.
  useEffect(() => {
    const p = loadProgress(slug)
    bestRef.current = p.best
    setBest(p.best)
    setSolvedCount(Object.keys(p.best).length)
    wonRef.current = false
    setEscaping(false)
    setOverlayShown(false)
    setHistory([])
    setSel(null)
    const today = todayUTC()
    dailyDateRef.current = today
    setDailyDate(today)
    setDailyBest(readDailyBest(dailyKey, today))
    setStreak(currentStreak(loadStreak(streakKey)))
    // #392 Play next '오늘 판' 링크(?daily=1)면 오늘의 정원으로 바로 연다(진행 저장 cur은 그대로 — 손 레벨로 돌아가면 이어서)
    // openDaily는 stateRef의 levelIndex를 '돌아갈 손 레벨'로 쓴다 — 저장된 cur을 먼저 놓아야 Levels가 0판으로 덮어쓰지 않는다(#405 리뷰 ①)
    if (wantsDailyFromUrl(window.location.search)) {
      stateRef.current = fromLevel(p.cur)
      openDaily(today)
    } else commit(fromLevel(p.cur))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  // #304: 탭을 자정 넘게 열어 두었다가 돌아오면(가시성 복귀·포커스) 오늘의 정원 칸·빨간 점·연속을 새 날 기준으로 다시 읽는다.
  // 손 레벨 화면에서만 — Daily 판을 푸는 중이면 열어 둔 판(그 날짜)을 바꿔치지 않는다(Reset도 같은 판, #302).
  // 읽기만 한다(저장 키를 쓰지 않음).
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'hidden' || modeRef.current !== 'levels') return
      syncDailyCell()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [syncDailyCell])

  const handleWin = useCallback(
    (next: State) => {
      wonRef.current = true
      if (modeRef.current === 'daily') {
        // 오늘의 정원: 새 키 두 개만. best:unblock(깬 레벨 수)·unblock:progress는 그대로.
        const d = dailyDateRef.current
        const today = todayUTC()
        try {
          const stored = parseDailyRecord(localStorage.getItem(dailyKey))
          const rec = mergeDailyBest(stored, d, next.moves, today)
          if (rec && rec !== stored) localStorage.setItem(dailyKey, JSON.stringify(rec))
          setDailyBest(bestOn(rec, d) ?? next.moves)
        } catch {
          setDailyBest((b) => (b == null || next.moves < b ? next.moves : b))
        }
        // #302: 판 날짜(d)가 저장된 마지막 날짜보다 과거면(다른 탭이 오늘 판을 이미 풂) 연속은 그대로.
        // #304: 저장된 마지막 날짜가 오늘보다 미래면(시계를 앞으로 잘못 맞췄다 바로잡음) 이 판 날짜로 정상화.
        const prevStreak = loadStreak(streakKey)
        // #307: 판 날짜가 오늘보다 미래면(앞선 시계로 연 판) 저장하지 않고 오늘 기준 실제 연속을 보여 준다.
        const bumped = recordDailyStreak(prevStreak, d, today)
        if (bumped && bumped !== prevStreak) saveStreak(streakKey, bumped)
        setStreak(bumped && bumped !== prevStreak ? bumped.streak : currentStreak(prevStreak, today))
      } else {
      const prevBest = bestRef.current[next.levelIndex]
      const nextBest = { ...bestRef.current }
      if (prevBest == null || next.moves < prevBest) nextBest[next.levelIndex] = next.moves
      bestRef.current = nextBest
      setBest(nextBest)
      setSolvedCount(Object.keys(nextBest).length)
      persist(nextBest, next.levelIndex)
      }
      // stats:unblock(plays/wins)은 사이트 공통 의미 '이 게임에서 끝낸 판'이라 Daily 승리도 센다(#302 결정, DECISIONS 12-01).
      recordResult(slug, { won: true })
      buzz(BUZZ.solve)
      // Satisfying escape: let the target slide out the right, THEN reveal the
      // win overlay (whose backdrop would otherwise hide the escape).
      // 카드 769: 문 열림·꽃잎·길 꽃(UnblockCelebration)을 RESULT_DELAY_MS 동안 본 뒤 결과 창. 지연 중 새 판이면 clearTimers가 취소.
      if (reducedRef.current) {
        play('win')
        setArmed(true)
        setOverlayShown(true)
      } else {
        setEscaping(true)
        setArmed(false)
        timers.current.push(window.setTimeout(() => play('win'), 110))
        resultCancel.current = scheduleResult(
          () => setOverlayShown(true),
          () => setArmed(true),
        )
      }
    },
    [dailyKey, persist, play, reducedRef, slug, streakKey],
  )

  /** Apply a slide by `delta` cells to `id`. Returns whether it moved. */
  const applySlide = useCallback(
    (id: string, delta: number): boolean => {
      const cur = stateRef.current
      if (!cur || cur.status !== 'playing') return false
      const next = slide(cur, id, delta)
      if (next === cur) return false // illegal / no-op
      setHistory((h) => [...h, cur])
      commit(next)
      if (isSolved(next)) handleWin(next)
      else {
        play('move')
        buzz(BUZZ.land)
      }
      return true
    },
    [commit, handleWin, play],
  )

  const undo = useCallback(() => {
    if (wonRef.current) return
    setHistory((h) => {
      if (h.length === 0) return h
      commit(h[h.length - 1])
      setSel(null)
      play('flip')
      return h.slice(0, -1)
    })
  }, [commit, play])

  const resetLevel = useCallback(() => {
    const cur = stateRef.current
    if (modeRef.current === 'daily') openDaily(dailyDateRef.current)
    else if (cur) openLevel(cur.levelIndex)
  }, [openDaily, openLevel])

  /** 손 레벨: 추천 경로에서 아직 안 깬 다음 판(#361·#470 — 경로 끝이면 아무것도 안 함, 엔딩이 뜬다). 오늘의 정원: 하던 손 레벨로 돌아간다. */
  const nextLevel = useCallback(() => {
    const cur = stateRef.current
    if (modeRef.current === 'daily') openLevel(cur?.levelIndex ?? 0)
    else {
      const next = nextUnsolvedOnPath(cur?.levelIndex ?? 0, bestRef.current)
      if (next != null) openLevel(next)
    }
  }, [openLevel])

  // 덮개가 뜨면 핀 꽃 수만큼 한 음씩 오르는 소리(표시 전용 — 점수·저장과 무관).
  // 카드 769: 움직임 있음이면 판 위 길 꽃이 필 때 이미 울렸다(UnblockCelebration) — 덮개는 움직임 줄이기에서만.
  const shownRating =
    state && state.status === 'won'
      ? bloomRating(state.moves, modeRef.current === 'daily' ? dailyPar(dailyDateRef.current) : LEVEL_PAR[state.levelIndex])
      : 0
  useEffect(() => {
    if (!overlayShown || shownRating === 0 || escaping) return
    const ids = BLOOM_PITCH.slice(0, shownRating).map((pitch, i) =>
      window.setTimeout(() => play('match', { pitch }), 260 + i * 170),
    )
    return () => ids.forEach((t) => window.clearTimeout(t))
  }, [overlayShown, shownRating, escaping, play])

  // -- pointer drag (axis-locked, clamps to the legal range) -----------------

  const onBlockPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, b: Block) => {
      const cur = stateRef.current
      const board = boardRef.current
      if (!cur || cur.status !== 'playing' || !board) return
      warm() // 사용자 입력 안에서 오디오 resume(만들기는 쉬는 틈에 미리 해 둠)
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      const cellPx = board.getBoundingClientRect().width / GRID
      const maxPos = maxSlide(cur, b.id, 1)
      const maxNeg = maxSlide(cur, b.id, -1)
      setSel(b.id)
      setDragId(b.id)
      dragRef.current = {
        id: b.id,
        el: e.currentTarget,
        axis: b.dir,
        startX: e.clientX,
        startY: e.clientY,
        cellPx,
        minPx: -maxNeg * cellPx,
        maxPx: maxPos * cellPx,
        legalPx: 0,
        rawPx: 0,
        moved: false,
      }
    },
    [warm],
  )

  // 재렌더 없이 CSS 변수만 — 4배 CPU 감속에서도 long task 0(#364, e2e unblock-feedback).
  const onBlockPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d) return
    const raw = d.axis === 'h' ? e.clientX - d.startX : e.clientY - d.startY
    d.legalPx = Math.max(d.minPx, Math.min(d.maxPx, raw))
    d.rawPx = raw
    if (Math.abs(raw) > TAP_SLOP) d.moved = true
    setOff(d.el, rubberOffset(raw, d.minPx, d.maxPx))
  }, [])

  // 스크롤이 시작되면 브라우저가 pointercancel을 보낸다 — 슬라이드를 확정하지 않고 제자리로(수 증가 0).
  const cancelDrag = useCallback(() => {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    setOff(d.el, 0)
    setDragId(null)
  }, [])

  // 효과(applySlide·소리)는 state 업데이터 밖에서 — 업데이터는 StrictMode에서 두 번 돌 수 있다(#364).
  const endDrag = useCallback(() => {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    // 놓으면 오프셋 0: 합법 이동이면 새 칸(left/top)과 같은 프레임에 붙고(justDragged = 트윈 없음),
    // 아니면 transform 트윈(120ms)으로 고무줄처럼 제자리에 돌아온다.
    setOff(d.el, 0)
    setDragId(null)
    if (!d.moved) return // A tap leaves the block selected for tap-to-destination.
    const cells = Math.round(d.legalPx / d.cellPx)
    // 카드 769 착지·막힘: 놓을 때 보이던 자리(고무줄 포함) → 새 칸으로 붙으며 넘침, 막힌 쪽에 눌러 놓았으면 튕김·먼지·재질 소리.
    // 판정(cells)은 위 한 줄 그대로 — 연출은 이미 정해진 수를 화면에만 옮긴다.
    const shown = rubberOffset(d.rawPx, d.minPx, d.maxPx)
    if (cells !== 0) {
      // 오프셋 0을 지금 확정(끄는 중이라 transition none) — 끌어서 푼 수의 탈출 트윈이 끌던 오프셋(몇 칸)에서 시작하지 않게(카드 769)
      void getComputedStyle(d.el).transform
      setJustDragged(d.id) // suppress the slide tween for the dropped block
      timers.current.push(window.setTimeout(() => setJustDragged(null), 40))
      applySlide(d.id, cells)
      const after = stateRef.current
      if (after?.status === 'playing' && !reducedRef.current) {
        const press = pressContact(after.blocks, d.id, d.rawPx, d.minPx, d.maxPx)
        animateLand(d.el, d.axis, landFrames(shown - cells * d.cellPx, cells > 0 ? 1 : -1, press?.sign ?? 0), press ? RECOIL_MS : LAND_MS)
        if (press) spawnDust(fxRef.current, press, d.axis)
      }
    } else {
      const cur = stateRef.current
      const press = cur ? pressContact(cur.blocks, d.id, d.rawPx, d.minPx, d.maxPx) : null
      if (!press) {
        play('flip') // dragged but couldn't advance — a soft wall/neighbour bump
        return
      }
      play(bumpSound(press.obstacle))
      buzz(BUZZ.bump)
      if (!reducedRef.current) {
        animateLand(d.el, d.axis, landFrames(shown, press.sign, press.sign), RECOIL_MS)
        spawnDust(fxRef.current, press, d.axis)
      }
    }
  }, [applySlide, play, reducedRef])

  // -- tap a destination cell (fallback for the selected block) --------------

  const onCellTap = useCallback(
    (r: number, c: number) => {
      const cur = stateRef.current
      if (!cur || cur.status !== 'playing' || !sel) return
      const b = cur.blocks.find((x) => x.id === sel)
      if (!b) return
      let delta = 0
      if (b.dir === 'h' && r === b.row) {
        delta = c < b.col ? c - b.col : c >= b.col + b.len ? c - (b.col + b.len - 1) : 0
      } else if (b.dir === 'v' && c === b.col) {
        delta = r < b.row ? r - b.row : r >= b.row + b.len ? r - (b.row + b.len - 1) : 0
      } else {
        setSel(null) // tapped off the block's track — just put it down, quietly
        return
      }
      if (delta === 0) {
        setSel(null)
        return
      }
      const sign: 1 | -1 = delta > 0 ? 1 : -1
      const clamped = Math.max(-maxSlide(cur, sel, -1), Math.min(maxSlide(cur, sel, 1), delta))
      if (clamped === 0 || Math.sign(clamped) !== sign) {
        play('error') // an on-track move that's fully blocked — invalid
        buzz(BUZZ.bump)
        // #364: 막힌 쪽으로 4px 밀렸다 돌아오는 bump(움직임 줄이기면 0 — 소리만)
        // 카드 769: 닿은 곳에 먼지.
        if (!reducedRef.current) {
          const el = boardRef.current?.querySelector<HTMLElement>(`[data-block="${sel}"]`)
          setOff(el, BUMP_PX * sign)
          timers.current.push(window.setTimeout(() => setOff(el, 0), SETTLE_MS))
          const hit = contactAt(cur.blocks, sel, sign)
          if (hit) spawnDust(fxRef.current, hit, b.dir)
        }
        return
      }
      applySlide(sel, clamped)
    },
    [applySlide, play, reducedRef, sel],
  )

  // Keyboard: arrows nudge the selected block along its axis; U/R/N shortcuts.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (isTypingTarget(e.target)) return
      warm() // 사용자 입력 안에서 오디오 resume(만들기는 쉬는 틈에 미리 해 둠)
      const cur = stateRef.current
      // 카드 769 D6: 고른 조각이 없으면 Tab으로 포커스한 조각을 민다 — 밀 때 그 조각을 다시 골라 링이 어느 조각인지 보이게
      const focused = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-block]')?.dataset.block : undefined
      const id = sel ?? focused
      const b = id && cur ? cur.blocks.find((x) => x.id === id) : undefined
      if (!sel && b && /^Arrow/.test(e.key) && cur?.status !== 'won') setSel(b.id)
      switch (e.key) {
        case 'ArrowLeft':
          if (b?.dir === 'h') {
            e.preventDefault()
            applySlide(b.id, -1)
          }
          break
        case 'ArrowRight':
          if (b?.dir === 'h') {
            e.preventDefault()
            applySlide(b.id, 1)
          }
          break
        case 'ArrowUp':
          if (b?.dir === 'v') {
            e.preventDefault()
            applySlide(b.id, -1)
          }
          break
        case 'ArrowDown':
          if (b?.dir === 'v') {
            e.preventDefault()
            applySlide(b.id, 1)
          }
          break
        case 'u':
        case 'U':
          e.preventDefault()
          undo()
          break
        case 'r':
        case 'R':
          e.preventDefault()
          resetLevel()
          break
        case 'n':
        case 'N':
          e.preventDefault()
          nextLevel()
          break
        case 'd':
        case 'D':
          e.preventDefault()
          openDaily()
          break
        case 'Escape':
          setSel(null)
          break
      }
    },
    [applySlide, nextLevel, openDaily, resetLevel, sel, undo, warm],
  )

  /** 오늘의 정원 결과 공유: 글(번호·요일·꽃·수)만 — 판 모양은 담지 않는다. 주소는 /unblock?daily=1 + 유입 태그 ref=share-<채널>(카드 820, #344). */
  const shareDaily = useCallback(async () => {
    const cur = stateRef.current
    if (!cur || modeRef.current !== 'daily') return
    const d = dailyDateRef.current
    const par = dailyPar(d)
    const text = dailyShareText(d, cur.moves, par, bloomRating(cur.moves, par), streak)
    const url = `${siteConfig.url}/unblock?daily=1`
    let msg = 'Copied!'
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text, url: tagShareUrl(url, 'native') })
        msg = 'Shared!'
      } else {
        await navigator.clipboard.writeText(`${text}\n${tagShareUrl(url, 'copy')}`)
      }
    } catch {
      msg = 'Could not share'
    }
    setShareMsg(msg)
    timers.current.push(window.setTimeout(() => setShareMsg(null), 2000))
  }, [streak])

  // 카운트다운은 오늘의 정원 결과 덮개·오늘 이미 푼 날의 안내 칸에서만 돈다(플레이 중 매초 다시 그리지 않게).
  const countdown = useCountdown(
    (mode === 'daily' && state?.status === 'won') ||
      (mode === 'levels' && (dailyBest != null || (state?.status === 'won' && isPathEnd(state.levelIndex)))),
  )

  // -- render ----------------------------------------------------------------

  if (!state) {
    return (
      <div className="mx-auto w-full max-w-120 select-none">
        <div className="aspect-square rounded-xl bg-surface" data-testid="unblock-board" />
        <p className="mt-3 text-center text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  const isDaily = mode === 'daily'
  const idx = state.levelIndex
  const level = LEVELS[idx]
  const par = isDaily ? dailyPar(dailyDate) : LEVEL_PAR[idx]
  const bestHere = isDaily ? (dailyBest ?? undefined) : best[idx]
  const weekday = dailyDate ? WEEKDAY_NAMES[dailyWeekday(dailyDate)] : ''
  const todayPar = dailyDate ? dailyPar(dailyDate) : 0
  const todayRating = dailyBest != null ? bloomRating(dailyBest, todayPar) : 0
  const won = state.status === 'won'
  // #361: 추천 경로 끝(27번 Last Stand)을 깨면 1판으로 돌지 않고 엔딩 — 오늘의 정원으로 잇는다.
  const ending = !isDaily && won && isPathEnd(idx)
  // 혹평 1차: 'All cleared!' 아래 '4 of 35'는 모순 — 엔딩은 경로(26판) 기준으로 세고, 경로를 다 깼을 때만 All cleared.
  const pathSolved = RECOMMENDED_PATH.filter((i) => best[i] != null).length
  const pathDone = pathSolved === RECOMMENDED_PATH.length
  const prevIdx = isDaily ? null : prevOnPath(idx)
  const nextIdx = isDaily ? null : nextUnsolvedOnPath(idx, best)
  const pathAdded = pathAddedUnsolved(best)
  const beatPar = won && state.moves <= par
  const rating = won ? bloomRating(state.moves, par) : 0
  const map = gardenMap(best)
  const bloomed = map.filter((n) => n > 0).length
  const fullBloom = map.filter((n) => n === 3).length

  const slideTrans = reduced ? 'none' : 'left .14s cubic-bezier(.2,.8,.3,1), top .14s cubic-bezier(.2,.8,.3,1)'
  // #364: 놓은 뒤 고무줄 복귀·bump는 transform 트윈 120ms(움직임 줄이기면 none)
  const settleTrans = reduced ? 'none' : `${slideTrans}, transform ${SETTLE_MS}ms ease-out`

  const hint = (
    <span data-testid="unblock-hint">
      {isDaily
        ? won
          ? 'Today’s garden is done — a new one grows at midnight UTC.'
          : 'Today’s garden: the same puzzle for everyone, new every day. Mondays are gentle, weekends are tough.'
        : ending
          ? 'Bomi reached the end of the garden path! Come back for a new garden every day.'
          : won
          ? 'Bomi is out with the post! Pick the next level to keep going.'
          : 'Help Bomi the bee out through the garden gate on the right. Drag a piece (or tap it, then tap where to go) — pieces only slide along their length.'}
    </span>
  )

  // 오늘의 정원 ↔ 손 레벨 전환. 오늘 아직 안 풀었으면 눈에 띄는 색(크림 바탕 + 갈색 점).
  // #360 크림 판: 오늘의 정원 화면의 'Levels'(눌린 상태)는 ink로 채운다 — 판 토큰(surface)이면 크림 위 크림이라 묻힌다.
  const dailyToggle = (
    <button
      type="button"
      onClick={() => (isDaily ? openLevel(idx) : openDaily())}
      aria-pressed={isDaily}
      data-testid="daily-toggle"
      className={`btn-press relative min-h-11 rounded-lg border-2 px-3 py-1.5 text-sm font-semibold pointer-fine:min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isDaily ? 'border-[#3a2410] bg-[#5b3a1e] text-[#fff3dc]' : 'border-[#3a2410] bg-[#fff3dc] text-[#3a2410]'
      }`}
    >
      {isDaily ? 'Levels' : 'Daily'}
      {!isDaily && dailyBest == null && (
        <span aria-hidden="true" className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#3a2410] bg-[#e0533d]" />
      )}
    </button>
  )

  // #302 머리 정리: 1줄 = 숫자(Moves·Par·Best, 라벨 위·값 아래 compact) + Reset, 2줄 = 판 고르기(레벨 선택 | 오늘의 정원 표지) + 모드 전환.
  // 예전엔 칩 5~6개가 360·390에서 3줄로 흩어졌다(머리 128px → 판이 아래로 밀림).
  const subRow = isDaily ? (
    <>
      {/* 눌리지 않는 표지(테두리 없음) — 옆 Levels 버튼과 모양을 나눈다. 연속 용어는 덮개·안내 칸과 같은 'Garden streak'. */}
      <span data-testid="daily-chip" className="flex min-w-0 flex-col text-sm leading-tight">
        <span className="truncate">
          <span className="font-semibold text-fg">Today’s garden</span>
          <span className="text-fg-muted">
            {' · '}
            {weekday.slice(0, 3)} · {dailyDifficulty(dailyDate)}
          </span>
        </span>
        <span className="truncate text-[13px] text-fg-muted">
          Garden streak{' '}
          <span className="font-bold text-accent" data-testid="streak">
            {streak}
          </span>{' '}
          {streak === 1 ? 'day' : 'days'}
        </span>
      </span>
      {dailyToggle}
    </>
  ) : (
    <>
      <span className="flex min-w-0 items-center gap-2 xl:flex-col xl:items-start">
        <label className="sr-only" htmlFor="unblock-level">
          Level
        </label>
        <select
          id="unblock-level"
          value={idx}
          onChange={(e) => openLevel(Number(e.target.value))}
          data-testid="level-select"
          // 가장 긴 레벨 이름만큼 넓어지면 폰(360, 리눅스 글꼴)에서 줄이 화면을 넘는다 → 폭 상한.
          // #359: 상한 184px(360 머리 줄에 남는 25px 안) + 'par N' 뺌 → 42판 모두 잘림 0(e2e unblock-header, #395). xl 왼쪽 칸(14rem)에선 칸 폭까지.
          // 판 고르기 줄은 사이트 웹 글꼴(font-ui)로 — 시스템 글꼴이면 리눅스(CI·안드로이드 일부)에서 글 폭이 15% 넓어져 다시 잘렸다.
          // 터치 기기: 글자 16px(iOS 포커스 확대 방지)·누르는 높이 44px — 장부 UX 항목(#287).
          // 마우스 기기(pointer-fine)는 예전 크기 그대로 — 1366×768에서 판이 아래로 밀려 첫 화면을 넘지 않게.
          className="min-h-11 min-w-0 max-w-46 xl:max-w-full rounded-lg border border-border bg-surface/80 px-2.5 py-1.5 text-base font-semibold pointer-fine:min-h-0 pointer-fine:text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {LEVELS.map((lv, i) => (
            <option key={lv.id} value={i}>
              {/* #359: '· par N'은 빼고(바로 위 PAR 칸에 있다) 이름만 — 42판 모두 칸 안에 다 보인다 */}
              {i + 1}. {lv.name}
              {best[i] != null ? ' ✓' : ''}
            </option>
          ))}
        </select>
        <span className="whitespace-nowrap text-sm text-fg-muted">
          Solved{' '}
          <span className="font-bold text-accent" data-testid="solved">
            {solvedCount}
          </span>
        </span>
      </span>
      {dailyToggle}
    </>
  )

  return (
    <GameShell
      stats={[
        { label: 'Moves', value: state.moves, testId: 'moves' },
        { label: 'Par', value: par, testId: 'par' },
        ...(bestHere != null ? [{ label: 'Best', value: bestHere, testId: 'best-moves' }] : []),
      ]}
      compactHeader
      readableLabels
      onNewGame={resetLevel}
      newGameLabel="Reset"
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
      maxWidthClassName="max-w-120 xl:max-w-[45.5rem]"
    >
      {/* 데스크톱(xl, 1280+): 판 왼쪽 세로 칸에 판 고르기 줄·오늘의 정원 안내 칸 — 머리가 한 줄로 줄어 1366×768에서도
          판이 첫 화면 안, 판 폭 452px 그대로. 오늘의 정원 칸도 판 아래(접힌 곳)에서 첫 화면 옆으로 올라온다. DOM 순서는 폰과 같다. */}
      {/* #359: 행 = [판 고르기, 조작 버튼, 오늘의 정원 칸(남는 높이 1fr)] — 판(3행 걸침)의 남는 높이가 앞 두 행을 벌리지 않고 마지막 행으로만 간다. */}
      <div className="xl:grid xl:grid-cols-[14rem_30rem] xl:grid-rows-[auto_auto_1fr] xl:items-start xl:gap-x-6">
      <div
        data-testid="unblock-subrow"
        className="mb-2 flex min-h-11 items-center justify-between gap-2 font-ui xl:col-start-1 xl:row-start-1 xl:mb-0 xl:flex-col xl:items-start xl:justify-start xl:gap-3"
        // 마우스로 누른 모드 전환 버튼이 포커스를 가져가 판 키보드 조작을 끊지 않게(GameShell 머리 버튼과 같은 규칙). 레벨 선택은 그대로 포커스.
        onMouseDown={(e) => {
          if (e.button === 0 && e.target instanceof Element && e.target.closest('button')) e.preventDefault()
        }}
      >
        {subRow}
      </div>
      {/* Board + exit lane. Extra right padding holds the garden gate.
          overflow-x-clip: 보미가 문 밖으로 빠져나가는 연출이 페이지 가로 넘침을 만들지 않게(#287 전: 390에서 515px). */}
      <div className="relative overflow-x-clip pr-6 sm:pr-7 xl:col-start-2 xl:row-span-3 xl:row-start-1">
        <div
          ref={boardRef}
          role="group"
          aria-label={isDaily ? `Unblock daily garden ${dailyDate}` : `Unblock level ${idx + 1}: ${level.name}`}
          data-mode={mode}
          tabIndex={0}
          onKeyDown={onKeyDown}
          data-testid="unblock-board"
          className="relative aspect-square w-full rounded-xl border-2 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          style={{ borderColor: INK, background: '#9ccf72', boxShadow: '0 4px 0 #3a2410' }}
        >
          {/* 잔디 화단 + 출구 줄 흙길 */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[10px]">
            <GardenBed grid={GRID} exitRow={EXIT_ROW} />
          </div>

          {/* 출구 틈 — 오른쪽 담이 출구 줄에서 흙길로 열린다 */}
          <div
            className="pointer-events-none absolute"
            style={{ top: `calc(${pct(EXIT_ROW)} + 4px)`, height: `calc(${pct(1)} - 8px)`, right: -3, width: 4, background: PATH_SOIL }}
            aria-hidden="true"
          />

          {/* Destination-tap layer (only meaningful when a block is selected) */}
          {Array.from({ length: GRID }).map((_, r) =>
            Array.from({ length: GRID }).map((__, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                tabIndex={-1}
                aria-label={`Cell row ${r + 1} column ${c + 1}`}
                onClick={() => onCellTap(r, c)}
                className="absolute border-0 bg-transparent p-0"
                style={{
                  left: pct(c),
                  top: pct(r),
                  width: pct(1),
                  height: pct(1),
                  cursor: sel ? 'pointer' : 'default',
                }}
              />
            )),
          )}

          {/* Blocks — 손그림 정원 조각, 목표는 우편 꿀벌 보미(#360) */}
          {state.blocks.map((b) => {
            const isSel = sel === b.id
            const isDragging = dragId === b.id
            // 끌기·bump 오프셋은 CSS 변수(--ub-off)로만 움직인다 — React가 쓰는 transform 문자열은 고정(#364).
            const dragT = b.dir === 'h' ? 'translateX(var(--ub-off, 0px))' : 'translateY(var(--ub-off, 0px))'
            // The target's celebratory escape: slide out the gate and fade. 카드 769: 문 위로 날아오르는 곡선(unblockFeel).
            const escaping1 = b.target && escaping && !reduced
            const escapeT = escaping1 ? ESCAPE_TRANSFORM : undefined
            return (
              <div
                key={b.id}
                data-testid={b.target ? 'target-block' : 'block'}
                data-block={b.id}
                // 카드 769 D6: Tab으로 조각을 고르고(포커스 = 고름) 화살표로 민다. 키보드 포커스는 잉크 테두리로도 보인다
                // (Escape·Reset 뒤 고름이 풀려도 어느 조각에 포커스가 있는지 보이게).
                role="button"
                tabIndex={won ? -1 : 0}
                aria-label={pieceLabel(b)}
                aria-pressed={isSel}
                onFocus={() => {
                  if (!won) setSel(b.id)
                }}
                onPointerDown={(e) => onBlockPointerDown(e, b)}
                onPointerMove={onBlockPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={cancelDrag}
                className="absolute flex items-center justify-center rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5b3a1e]"
                style={{
                  left: pct(b.col),
                  top: pct(b.row),
                  width: pct(b.dir === 'h' ? b.len : 1),
                  height: pct(b.dir === 'v' ? b.len : 1),
                  padding: 3,
                  cursor: won ? 'default' : isDragging ? 'grabbing' : 'grab',
                  // 블록 축 방향 제스처만 게임이 받고 수직 방향은 페이지 스크롤로 넘긴다.
                  touchAction: b.dir === 'h' ? 'pan-y' : 'pan-x',
                  zIndex: isDragging ? 30 : isSel ? 20 : 10,
                  transform: escapeT ?? dragT,
                  // 카드 769: 움직임 줄이기면 날아가는 대신 끝 모습(문 열림·보미 나감·길 꽃)을 바로 보인다
                  opacity: b.target && (escaping || (won && reduced)) ? 0 : 1,
                  // 카드 769: 끌어서 푼 수(justDragged)도 탈출 트윈을 탄다 — 예전엔 'none'이 먼저라 보미가 그 프레임에 사라졌다.
                  transition: escaping1
                    ? escapeTransition(justDragged !== b.id)
                    : isDragging || justDragged === b.id
                      ? 'none'
                      : settleTrans,
                }}
              >
                <span
                  className="block h-full w-full rounded-lg"
                  data-selected={isSel ? '' : undefined}
                  style={{
                    // 끄는 중 = 들어 올린 그림자. #364 고른 조각 = 3px 크림 링 + 2px 잉크 바깥선(예전 크림 글로우는 잔디 위 1.6:1)
                    filter: isDragging
                      ? 'drop-shadow(0 6px 3px rgba(58,36,16,.45)) drop-shadow(0 0 4px #fff3b0)'
                      : 'drop-shadow(0 3px 0 rgba(58,36,16,.35))',
                    boxShadow: isSel ? `0 0 0 3px ${SEL_RING}, 0 0 0 5px ${INK}` : undefined,
                  }}
                >
                  {b.target ? <Bomi /> : <GardenPiece kind={pieceKind(b.id)} len={b.len} dir={b.dir} />}
                </span>
              </div>
            )
          })}

          {/* 카드 769 D1: 푸는 순간 판 위 보상(문빛·잔상·꽃잎·길 꽃) — 판이 바뀌면 빠지며 타이머·애니메이션 정리 */}
          {won && <UnblockCelebration blocks={state.blocks} rating={rating} reduced={reduced} play={play} />}
          {/* 먼지 칸: 고른 조각(z 20) 위·끄는 조각(z 30) 아래 — 닿은 끝이 조각에 가리지 않게 */}
          <div ref={fxRef} className="pointer-events-none absolute inset-0" style={{ zIndex: 25 }} aria-hidden="true" />

          {/* 카드 769 D2: 밝은 덮개, 상자는 출구 줄(3번째 줄) 꽃 머리 아래부터(판 아래로 넘쳐 Undo·Prev·Next 줄을 덮을 수 있다) —
              푼 길·문·윗줄 조각이 보인다. 뜬 뒤 RESULT_ARM_MS까지는 상자에 닿은 탭·클릭·Enter를 여기서 삼킨다
              (통과시키면 상자 밑 Prev·Next가 눌려 결과를 못 보고 판이 바뀐다) */}
          <div onClickCapture={armed ? undefined : swallowEarly} onPointerDownCapture={armed ? undefined : swallowEarly}>
          <GameOverlay
            show={won && overlayShown}
            variant="win"
            title={isDaily ? (beatPar ? 'Perfect garden!' : 'Daily garden cleared!') : ending ? (pathDone ? 'All cleared!' : 'End of the path!') : beatPar ? 'Perfect escape!' : 'Escaped!'}
            testId="game-over"
            tone="cozy"
            compact
            quietNext={!isDaily}
            peek={RESULT_PEEK}
          >
            <div className="flex flex-col items-center gap-1 text-sm">
              <div data-testid="bloom-rating" data-rating={rating} role="img" aria-label={`${rating} of 3 flowers`} className="flex items-end gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`block h-10 w-9 ${i < rating && !reduced ? 'unblock-bloom-in' : ''}`}
                    style={{ animationDelay: `${260 + i * 170}ms` }}
                  >
                    <BloomFlower open={i < rating} i={i} />
                  </span>
                ))}
              </div>
              <p>
                Solved in <span className="font-bold text-[#a0561b]">{state.moves}</span> moves
                <span className="text-[#7a5230]"> · par {par}</span>
              </p>
              {beatPar ? (
                <p className="font-semibold text-[#3f7a3a]">Optimal solution — full bloom!</p>
              ) : (
                <p className="text-[#7a5230]">
                  Best {isDaily ? 'today' : 'here'}: {bestHere ?? state.moves}
                  {rating < 3 ? ` · ${par} moves for 3 flowers` : ''}
                </p>
              )}
              {isDaily && (
                <p className="text-[#3a2410]" data-testid="daily-result">
                  Garden streak{' '}
                  <span className="font-bold" data-testid="daily-streak">
                    {streak} {streak === 1 ? 'day' : 'days'}
                  </span>{' '}
                  · next garden in{' '}
                  <span className="font-semibold tabular-nums" data-testid="daily-countdown">
                    {countdown || '--:--:--'}
                  </span>
                </p>
              )}
            </div>
            {isDaily ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <GameButton onClick={shareDaily} data-testid="daily-share">
                  {shareMsg ?? 'Share result'}
                </GameButton>
                {rating < 3 ? (
                  <GameButton variant="ghost" onClick={resetLevel} data-testid="daily-retry">
                    Try for 3 flowers
                  </GameButton>
                ) : (
                  <GameButton variant="ghost" onClick={nextLevel} data-testid="daily-back">
                    <span className="inline-flex items-center gap-1.5">
                      Levels <Chevron dir="right" />
                    </span>
                  </GameButton>
                )}
              </div>
            ) : ending ? (
              // #361 엔딩: 경로 끝. 다음 판 대신 오늘의 정원(안 했으면 강조) + 다음 정원까지 카운트다운.
              <div className="flex flex-col items-center gap-1.5 text-sm" data-testid="all-cleared">
                <p className="text-[#3a2410]" data-testid="path-progress">
                  Garden path: <span className="font-bold">{pathSolved}</span> of {RECOMMENDED_PATH.length} levels solved
                </p>
                {pathAdded > 0 && (
                  // #470: 옛 경로 완주자 — 숫자는 그대로 두고 줄어든 이유를 보인다(#395 대체 판).
                  <p className="text-[#7a5230]" data-testid="path-added">
                    {pathAdded === 1 ? '1 new level was' : `${pathAdded} new levels were`} added to the path — not solved yet.
                  </p>
                )}
                <p className="text-[#7a5230]">
                  {pathDone ? 'Every level on the path is done — new garden daily.' : 'Pick any unsolved level from the menu, or try today’s garden.'}
                </p>
                <GameButton variant={dailyBest != null ? 'ghost' : 'accent'} onClick={() => openDaily()} data-testid="ending-daily">
                  <span className="inline-flex items-center gap-1.5">
                    {dailyBest != null ? 'Replay today’s garden' : 'Play today’s garden'} <Chevron dir="right" />
                  </span>
                </GameButton>
                <p className="text-[#7a5230]">
                  Next daily garden in{' '}
                  <span className="font-semibold tabular-nums" data-testid="ending-countdown">
                    {countdown || '--:--:--'}
                  </span>
                </p>
              </div>
            ) : (
              // #364 손 레벨 결과 위계: 채움색 주 CTA = Next level 하나. 꽃 <3이면 'Try for 3 flowers'(ghost),
              // 3판 이상 깼고 오늘 정원을 아직 안 했으면 보조 'Today’s garden'(ghost). 다른 게임 링크는 덮개가 글 링크로(quietNext).
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <GameButton onClick={nextLevel} data-testid="next-level">
                    <span className="inline-flex items-center gap-1.5">
                      Next level <Chevron dir="right" />
                    </span>
                  </GameButton>
                  {rating < 3 && (
                    <GameButton variant="ghost" onClick={resetLevel} data-testid="level-retry">
                      Try for 3 flowers
                    </GameButton>
                  )}
                </div>
                {solvedCount >= 3 && dailyBest == null && (
                  <GameButton variant="ghost" onClick={() => openDaily()} data-testid="level-daily">
                    Today’s garden
                  </GameButton>
                )}
              </div>
            )}
          </GameOverlay>
          </div>
        </div>

        {/* 정원 문 — 출구 틈 바로 밖 */}
        <div
          className="pointer-events-none absolute w-6 sm:w-7"
          style={{ top: pct(EXIT_ROW), height: pct(1), right: 0 }}
          aria-hidden="true"
        >
          <GardenGate pulse={!reduced && !won} arrow={!ending} open={won} swing={!reduced} />
        </div>
      </div>

      {/* Controls — #359: 데스크톱(xl)은 판 왼쪽 칸(판 고르기 바로 아래, 오늘의 정원 칸 위)으로 올린다. 판 아래 두면 1366×768에서
          y 737~772로 첫 화면 경계에 걸렸다. 판 폭 452px·폰 배치(판 아래 가운데)는 그대로. 행 순서 = DOM 순서라 Tab 순서도 화면 순서. */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 xl:col-start-1 xl:row-start-2 xl:mt-4 xl:flex-nowrap xl:justify-start xl:gap-1.5">
        <GameButton variant="ghost" onClick={undo} disabled={history.length === 0 || won} data-testid="undo">
          Undo
        </GameButton>
        {!isDaily && (
          <>
            <GameButton variant="ghost" onClick={() => prevIdx != null && openLevel(prevIdx)} disabled={prevIdx == null} data-testid="prev">
              <span className="inline-flex items-center gap-1.5">
                <Chevron dir="left" /> Prev
              </span>
            </GameButton>
            <GameButton onClick={nextLevel} disabled={nextIdx == null} data-testid="next">
              <span className="inline-flex items-center gap-1.5">
                Next <Chevron dir="right" />
              </span>
            </GameButton>
          </>
        )}
      </div>

      {/* 오늘의 정원 안내 칸(손 레벨 화면에서만) — 오늘 했는지·꽃·연속·다음 판까지 */}
      {!isDaily && (
        <section
          data-testid="daily-card"
          aria-label="Today's garden"
          className="mt-4 flex items-center justify-between gap-3 rounded-xl border-2 px-3 py-2.5 xl:col-start-1 xl:row-start-3 xl:flex-col xl:items-start"
          style={{ borderColor: INK, background: '#fff3dc', color: INK }}
        >
          <div className="min-w-0 text-sm">
            <p className="font-bold">
              Today’s garden{' '}
              <span className="font-normal text-[#7a5230]">
                · {weekday} · {dailyDate ? dailyDifficulty(dailyDate) : ''} · par {todayPar}
              </span>
            </p>
            <p className="text-[#7a5230]" data-testid="daily-card-status">
              {dailyBest != null ? (
                <>
                  Solved in {dailyBest} · {todayRating} of 3 flowers ·{' '}
                  <span className="whitespace-nowrap">
                    next in <span className="tabular-nums">{countdown || '--:--:--'}</span>
                  </span>
                </>
              ) : streak > 0 ? (
                `Keep your ${streak}-day garden streak growing`
              ) : (
                'A new puzzle every day — start a streak'
              )}
            </p>
          </div>
          <GameButton
            variant={dailyBest != null ? 'ghost' : 'accent'}
            onClick={() => openDaily()}
            data-testid="daily-play"
            className="shrink-0"
          >
            {dailyBest != null ? 'Replay' : 'Play'}
          </GameButton>
        </section>
      )}

      {/* #361·#395: 판은 42개(새 판 8개 index 27~34 + 대체 판 7개 35~41). 칸 배치는 9열 그대로(5줄째 6칸) — 경로 순 재배치는 #366 */}
      {/* 정원 지도 — 27레벨, 칸마다 그 레벨 최고 기록의 꽃 수(기존 unblock:progress를 읽기만) */}
      {!isDaily && (
      <section data-testid="garden-map" aria-label="Garden map" className="mt-4 rounded-xl border-2 px-3 py-2.5 xl:col-start-2 xl:row-start-4" style={{ borderColor: INK, background: '#fff3dc', color: INK }}>
        <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
          <span className="font-bold">Garden map</span>
          <span className="text-[#7a5230]">
            {bloomed} of {LEVELS.length} bloomed · {fullBloom} in full bloom
          </span>
        </p>
        <div className="grid grid-cols-9 gap-1">
          {map.map((n, i) => (
            <span
              key={i}
              data-plot={i + 1}
              data-bloom={n}
              title={`Level ${i + 1}: ${n} of 3 flowers`}
              className={`block aspect-square rounded-md ${i === idx && !isDaily ? 'ring-2 ring-[#a0561b]' : ''}`}
              style={{ background: i === idx && !isDaily ? '#fbe2b4' : 'transparent' }}
            >
              <MapPlot bloom={n} />
            </span>
          ))}
        </div>
      </section>
      )}
      </div>
    </GameShell>
  )
}
