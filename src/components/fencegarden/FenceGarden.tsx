'use client'

/**
 * 꽃담 정원 — 공개 게임 /fence-garden(#289). slice-1(#281) 프로토에 12판 세트를 잇는다.
 * 흐름: 시범 1/2(뛰기) → 시범 2/2(울타리) → 'Try it' 1턴 판(HOP_PROTO_PUZZLES[0]) → 'Garden N of 12'(FENCE_SET_SEEDS 순).
 * 저장(storageKey가 있을 때만): `${storageKey}:set` 한 키 = 지금 판·판별 최고 턴(progress.ts). 깬 판이 있으면 시범을 건너뛴다.
 * /tools/fence-garden(비공개·noindex)은 storageKey 없이 같은 화면 — 저장 없음(오늘의 정원 버튼도 없음).
 * 오늘의 정원(#322): 진행 띠 오른쪽 'Today' → 날짜(UTC)로 정해진 하루 한 판. 새 키 `${storageKey}:daily`(그날 최소 턴)·`:streak`(공용 연속).
 *   EPOCH(UTC 12-10) 전에는 칩이 '여는 날·남은 시간'만 보이고 열리지 않는다(isDailyOpen — 기록·연속·승수 0).
 * 진행 이벤트(#403): fg_daily_start·fg_daily_done·fg_return_*·fg_set_clear_<n> — 규칙은 events.ts. storageKey가 있고(공개) 데일리는 열린 날짜일 때만.
 * 홍보·Play next 링크 `?daily=1`(#439, D-1203-14): 오늘의 정원으로 착지 — 처음 온 사람은 시범·Try it을 마치거나 Skip하면 세트 판 대신 데일리, 재방문자는 바로.
 *   EPOCH(출시일) 전(isDailyOpen)·storageKey 없음(/tools)·쿼리 없음이면 무시(지금 동작 그대로). 읽기만, 저장 쓰기 0(Unblock·Snake #405와 같은 wantsDailyFromUrl).
 * 입력: 한 번 누름 = 한 동작(스펙 13장 G3-3). 판정은 엔진 garden.ts 순수 함수.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { recordResult } from '@/lib/gameStats'
import { sendHit } from '@/lib/hit'
import { todayUTC } from '@/lib/dailyDate'
import { siteConfig } from '@/lib/siteConfig'
import { currentStreak, loadStreak, recordDailyStreak, saveStreak, type DailyStreak } from '@/lib/dailyStreak'
import { wantsDailyFromUrl } from '@/lib/games/dailyFirst'
import { DAILY_EPOCH, bestOn, daysSinceEpoch, dailyGarden, dailyKey, isDailyOpen, dailyPuzzle, dailyShareLine, mergeDailyBest, nextDailyLeft, parseDailyRecord, streakKey, type DailyRecord } from '@/lib/games/fencegarden/daily'
import {
  HOP_PROTO_PUZZLES,
  applyMove,
  cellSides,
  hopGoal,
  initialState,
  legalMoves,
  reachable,
  regions,
  type Cell,
  type HopPuzzle,
  type HopState,
} from '@/lib/games/fencegarden/engine'
import {
  GARDEN_SET,
  cutEdges,
  fencePressMove,
  fencePressStart,
  gardenPuzzleAt,
  hopPressMove,
  hopPressRelease,
  hopPressStart,
  leakPaths,
  resultLine,
  type FencePress,
  type HopPress,
  type Side,
} from '@/lib/games/fencegarden/garden'
import { setClearEvent, trackDaily, type FgDailyTrigger } from '@/lib/games/fencegarden/events'
import { clearGarden, emptyProgress, isOpen, openGarden, parseProgress, progressKey, serializeProgress, type GardenProgress } from '@/lib/games/fencegarden/progress'
import { B, C, F, GardenBoard, N, cellCx, cellCy, sideMid, type BoardView } from './GardenBoard'

export const GOAL_LINE = 'Fence Mallang the jelly in with every flower — burrs stay out'
const SIDE_NAMES = ['top', 'right', 'bottom', 'left'] as const
/** 변 점을 눌렀다고 보는 반경(화면 px). 점 r 7 + 손가락 여유. */
const DOT_HIT_PX = 22

const BTN =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border-[2.5px] border-garden-ink bg-garden-cream px-4 text-base font-black text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'
const BTN_MAIN = `${BTN} bg-garden-sun`
/** 판 크기: 폭 100%, 다만 낮은 화면(1366×768 등)에서는 판·Restart가 첫 화면 안에 들도록 화면 높이로 줄인다(최소 280px). 432 = 머리·진행 띠(Daily 버튼 줄)·안내·Restart 높이. */
const BOARD_FIT = 'mx-auto block h-auto w-full max-w-[max(280px,min(100%,calc(100svh-432px)))]'
/**
 * 판이 끝나 결과·실패 시트가 뜨는 md 이상(1366×768 등): 판 묶음과 시트를 두 칸으로 나란히(D-1202-12 ⑤ — 아래로 붙이면 판을 200px까지
 * 줄여도 Practice가 768 아래였다). 판은 BOARD_FIT 그대로(≥280px), 바깥 폭은 FenceGarden이 WIDE_ROOT로 넓힌다. 폰은 시트가 아래에 떠서 그대로.
 */
const OVER_GRID = 'md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-x-6'
const WIDE_ROOT = 'md:max-w-[720px]'
const PILL =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream px-3 text-sm font-extrabold text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none'

type Screen = 'demo1' | 'demo2' | 'trial' | 'play' | 'daily'

const SLUG = 'fence-garden'

function loadProgress(storageKey: string | undefined): GardenProgress {
  if (!storageKey) return emptyProgress()
  try {
    return parseProgress(localStorage.getItem(progressKey(storageKey)))
  } catch {
    return emptyProgress()
  }
}

function saveProgress(storageKey: string | undefined, p: GardenProgress) {
  if (!storageKey) return
  try {
    localStorage.setItem(progressKey(storageKey), serializeProgress(p))
  } catch {
    // 저장 불가(사파리 비공개 등) — 이번 방문 안에서는 그대로 이어진다
  }
}

function loadDaily(storageKey: string | undefined): DailyRecord | null {
  if (!storageKey) return null
  try {
    return parseDailyRecord(localStorage.getItem(dailyKey(storageKey)))
  } catch {
    return null
  }
}

function saveDaily(storageKey: string, rec: DailyRecord) {
  try {
    localStorage.setItem(dailyKey(storageKey), JSON.stringify(rec))
  } catch {
    // 저장 불가 — 이번 방문 안에서는 그대로
  }
}

/**
 * 분 단위 시계(D-1202-04 ③): 60초마다, 그리고 탭으로 돌아올 때(visibilitychange) 지금 시각을 다시 읽는다.
 * 백그라운드 탭은 setInterval이 늦어지므로 복귀 때 다시 재야 남은 시간·'오늘'이 맞는다. 값이 바뀌면 다시 그려 todayUTC()도 새로 읽힌다.
 */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 60_000)
    const onVis = () => {
      if (document.visibilityState !== 'hidden') tick()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
  return now
}

/** 판을 끝냈을 때 결과 시트가 보여 줄 '이전 최고'(오늘의 정원이면 연속 일수도). */
export type ClearInfo = { newBest: boolean; prevBest: number | null; streak?: number }

export function FenceGarden({ storageKey }: { storageKey?: string } = {}) {
  const [prog, setProg] = useState<GardenProgress>(() => loadProgress(storageKey))
  /** 한 번이라도 깬 판이 있으면 돌아온 사람 — 시범 없이 저장된 판부터. */
  const returning = prog.best.some((b) => b !== null)
  /** `?daily=1` 착지(#439) — 마운트 때 한 번 읽는다(ssr:false라 window 있음). 데일리가 열린 날(EPOCH 이후)만. */
  const [urlDaily] = useState(() => !!storageKey && wantsDailyFromUrl(window.location.search) && isDailyOpen(todayUTC()))
  /** 처음 온 사람이 `?daily=1`로 왔으면 시범 뒤 한 번 데일리로 — 재방문자는 바로 데일리라 쓸 일 없음. */
  const [landDaily, setLandDaily] = useState(urlDaily && !returning)
  const [screen, setScreen] = useState<Screen>(returning ? (urlDaily ? 'daily' : 'play') : 'demo1')
  /** 판을 한 번이라도 열었는지 — '?'로 시범을 다시 봐도 판 진행은 그대로 둔다. */
  const [playOpened, setPlayOpened] = useState(returning)
  const i = prog.cur
  const garden = GARDEN_SET[i]
  const puzzle = useMemo(() => gardenPuzzleAt(i), [i])
  const commit = (next: GardenProgress) => {
    setProg(next)
    saveProgress(storageKey, next)
  }
  const toPlay = () => {
    setPlayOpened(true)
    setScreen('play')
  }
  const showHelp = () => setScreen('demo1')
  /** 시범·Try it을 마치거나 Skip — `?daily=1`로 처음 왔으면 한 번만 데일리로(그 뒤 '?' 시범은 지금처럼 세트로). */
  const afterTutorial = () => {
    if (landDaily && isDailyOpen(todayUTC())) {
      setLandDaily(false)
      openDaily()
    } else toPlay()
  }
  const onSolved = (turns: number): ClearInfo => {
    const r = clearGarden(prog, i, turns)
    commit(r.next)
    if (storageKey) {
      recordResult(SLUG, { won: true, bucket: Math.min(2, turns - garden.min) })
      if (r.prevBest === null) sendHit(SLUG, setClearEvent(garden.no)) // 이 기기에서 처음 깬 판만(판 번호만)
    }
    return { newBest: r.newBest, prevBest: r.prevBest }
  }
  const onFailed = () => {
    if (storageKey) recordResult(SLUG, { won: false })
  }
  const onDailyFailed = () => {
    if (dailyDate && isDailyOpen(dailyDate)) onFailed()
  }
  const pick = (j: number) => commit(openGarden(prog, j))

  // 오늘의 정원 — storageKey가 있을 때만(비공개 /tools는 세트만)
  const [dailyRec, setDailyRec] = useState<DailyRecord | null>(() => loadDaily(storageKey))
  const [streak, setStreak] = useState<DailyStreak | undefined>(() => (storageKey ? loadStreak(streakKey(storageKey)) : undefined))
  /** 연 판의 날짜 — 자정을 넘겨 끝내도 받은 날 판으로 기록한다(공용 가장자리 규칙). */
  const [dailyDate, setDailyDate] = useState<string | null>(() => (returning && urlDaily ? todayUTC() : null))
  const now = useMinuteClock()
  const today = new Date(now).toISOString().slice(0, 10) // todayUTC()와 같은 경계, 분 시계로 다시 그려짐
  const doneToday = bestOn(dailyRec, today) !== null
  const dailyOpen = isDailyOpen(today)
  /** 데일리 진행 이벤트 — 판 날짜로 1회(events.ts). 열리기 전 날짜·/tools는 0. */
  const dailyHit = (date: string, trigger: FgDailyTrigger) => {
    if (!storageKey || !isDailyOpen(date)) return
    let events: string[] = []
    try {
      events = trackDaily(localStorage, storageKey, date, trigger)
    } catch {
      // 저장소 접근 불가 — 중복 방지가 안 되므로 이벤트 0
    }
    for (const e of events) sendHit(SLUG, e)
  }
  const onDailyStart = () => {
    if (dailyDate) dailyHit(dailyDate, 'start')
  }
  /** 데일리 결과 Copy(D-1204-02) — 공개·열린 날만. 결과마다 1회는 DailyResult가 막는다. 세트 Copy는 hit 0. */
  const onDailyCopy = (ok: boolean) => {
    if (storageKey && dailyDate && isDailyOpen(dailyDate)) sendHit(SLUG, ok ? 'share_copy' : 'share_copy_fail')
  }
  const openDaily = () => {
    const date = todayUTC()
    if (!isDailyOpen(date)) return // EPOCH 전 — 다른 판이 #1로 보이지 않게(#333 리뷰 ①·②)
    setDailyDate(date)
    setPlayOpened(true)
    setScreen('daily')
  }
  const onDailySolved = (turns: number): ClearInfo => {
    const date = dailyDate ?? todayUTC()
    const now = todayUTC()
    if (!isDailyOpen(date)) return { newBest: false, prevBest: null } // 열리기 전 날짜는 기록·연속·승수 0(openDaily가 막아 오지 않지만 한 번 더)
    // 풀 때 저장소를 다시 읽는다 — 다른 탭이 그사이 더 좋은 기록·더 늦은 연속을 저장했을 수 있다(#302 선례, #333 리뷰 ②).
    const freshRec = storageKey ? loadDaily(storageKey) : dailyRec
    const freshStreak = storageKey ? loadStreak(streakKey(storageKey)) : streak
    const prevBest = bestOn(freshRec, date)
    if (storageKey) {
      const rec = mergeDailyBest(freshRec, date, turns, now)
      if (rec && rec !== freshRec) saveDaily(storageKey, rec)
      setDailyRec(rec ?? freshRec)
      const st = recordDailyStreak(freshStreak, date, now)
      setStreak(st ?? freshStreak)
      if (st !== freshStreak && st) {
        setStreak(st)
        saveStreak(streakKey(storageKey), st)
      }
      recordResult(SLUG, { won: true, bucket: Math.min(2, turns - dailyGarden(date).min) })
      dailyHit(date, 'done')
      return { newBest: prevBest === null || turns < prevBest, prevBest, streak: currentStreak(st, now) }
    }
    return { newBest: prevBest === null || turns < prevBest, prevBest }
  }
  /** 화면별로 판이 끝났는지 — 보이는 화면이 끝났을 때만 md 이상 두 칸(OVER_GRID)으로 넓힌다(숨긴 세트 판은 무시). */
  const [overIn, setOverIn] = useState({ play: false, daily: false })
  const onPlayOver = useCallback((over: boolean) => setOverIn((o) => (o.play === over ? o : { ...o, play: over })), [])
  const onDailyOver = useCallback((over: boolean) => setOverIn((o) => (o.daily === over ? o : { ...o, daily: over })), [])
  const wide = (screen === 'play' && overIn.play) || (screen === 'daily' && overIn.daily)
  const streakDays = storageKey ? currentStreak(streak, today) : 0
  // 열리기 전: 하루 전(UTC 12-09)이면 'Opens in 8h 53m', 그보다 이르면 'Opens Dec 10'
  const opens = dailyOpen ? undefined : daysSinceEpoch(today) === -1 ? `in ${nextDailyLeft(now)}` : shortDate(DAILY_EPOCH)
  const dailyChip = storageKey ? <TodayChip done={doneToday} next={nextDailyLeft(now)} streak={streakDays} opens={opens} onClick={openDaily} /> : undefined
  return (
    <div className={`mx-auto w-full max-w-[440px] text-garden-ink ${wide ? WIDE_ROOT : ''}`} data-testid="fence-garden">
      {screen === 'demo1' && <DemoHop onSkip={afterTutorial} onNext={() => setScreen('demo2')} />}
      {screen === 'demo2' && <DemoFence onSkip={afterTutorial} onNext={() => setScreen('trial')} />}
      {screen === 'trial' && <GardenPlay puzzle={HOP_PROTO_PUZZLES[0]} mode="trial" onHelp={showHelp} onDone={afterTutorial} />}
      {playOpened && (
        <div hidden={screen !== 'play'}>
          <GardenPlay
            key={i}
            puzzle={puzzle}
            mode="play"
            no={garden.no}
            prog={prog}
            onHelp={showHelp}
            onSolved={onSolved}
            onFailed={onFailed}
            onPick={pick}
            extra={dailyChip}
            onOver={onPlayOver}
          />
        </div>
      )}
      {screen === 'daily' && dailyDate && (
        <GardenPlay
          key={`daily-${dailyDate}`}
          puzzle={dailyPuzzle(dailyDate)}
          mode="daily"
          no={dailyGarden(dailyDate).no}
          daily={{ date: dailyDate, best: bestOn(dailyRec, dailyDate) }}
          onHelp={showHelp}
          onDone={toPlay}
          onSolved={onDailySolved}
          onFailed={onDailyFailed}
          onFirstMove={onDailyStart}
          onCopy={onDailyCopy}
          onOver={onDailyOver}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 머리·안내 줄·턴 점
// ---------------------------------------------------------------------------

function TopBar({ title, sub, right, strip, onTitle }: { title: string; sub: string; right?: React.ReactNode; strip?: React.ReactNode; onTitle?: () => void }) {
  return (
    <div className="pb-1 pt-2">
      <div className="flex min-h-11 items-start justify-between gap-2">
        <div className="min-w-0">
        {onTitle ? (
          <h2 className="text-[22px] font-black leading-tight">
            <button type="button" onClick={onTitle} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-left underline decoration-2 decoration-dotted underline-offset-4" aria-haspopup="dialog">
              {title}
              <span aria-hidden className="text-base">▾</span>
            </button>
          </h2>
        ) : (
          <h2 className="text-[22px] font-black leading-tight">{title}</h2>
        )}
        </div>
        <div className="flex shrink-0 gap-2">{right}</div>
      </div>
      <p className="text-xs font-bold text-garden-ink-soft" data-testid="fg-goal">
        {sub}
      </p>
      {strip}
    </div>
  )
}

function Guide({ n, text, sub, inline }: { n: 1 | 2; text: string; sub?: string; inline?: string }) {
  return (
    <div className="my-2 flex min-h-10 items-center gap-2" data-testid="fg-guide">
      <span
        aria-hidden
        className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full border-2 border-garden-ink text-[13px] font-extrabold ${n === 1 ? 'bg-[#cfeeff]' : 'bg-garden-sun'}`}
      >
        {n}
      </span>
      <p className="text-[15px] font-extrabold leading-tight">
        {text}
        {inline && <span className="text-[13px] font-bold text-garden-ink-soft"> · {inline}</span>}
        {sub && <span className="block text-[13px] font-bold text-garden-ink-soft">{sub}</span>}
      </p>
    </div>
  )
}

/** 턴 점: 쓴 턴 = 채움(최소 안 잎색, 최소 넘김 살구색) · 남은 턴 = 빈 점 · 점선 = 최소를 넘는 턴. */
function TurnDots({ used, limit, min, label }: { used: number; limit: number; min: number; label: string }) {
  return (
    <div>
      <div className="flex items-center gap-[5px]">
        {Array.from({ length: limit }, (_, i) => {
          const on = i < used
          const over = i >= min
          return (
            <span
              key={i}
              aria-hidden
              className={`h-[18px] w-[18px] rounded-full border-2 border-garden-ink ${on ? (over ? 'bg-garden-apricot' : 'bg-garden-leaf') : 'bg-garden-cream'} ${!on && over ? 'border-dashed' : ''}`}
            />
          )
        })}
        <span className="ml-1.5 text-sm font-extrabold" data-testid="fg-turns">
          {label}
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 시범 2장(그림 — 입력 없음). 판 = HOP_PROTO_PUZZLES[0](p1-split), 하늘색 칸 = reachable.
// ---------------------------------------------------------------------------

const TRIAL = HOP_PROTO_PUZZLES[0]

function DemoHop({ onSkip, onNext }: { onSkip: () => void; onNext: () => void }) {
  const s = initialState(TRIAL)
  const view: BoardView = {
    puzzle: TRIAL,
    pos: s.pos,
    fences: s.fences,
    reach: reachable(TRIAL, s),
    finger: { x: cellCx(s.pos) + 6, y: cellCy(s.pos) + 8, rings: true },
  }
  return (
    <section aria-label="How to play 1 of 2" data-testid="fg-demo1">
      <TopBar title="How to play · 1 of 2" sub={GOAL_LINE} />
      <Guide n={1} text="Tap a blue tile — or Mallang to stay" sub="Mallang hops up to 2 tiles, then builds one fence." />
      <GardenBoard view={view} label="Demo garden: hop step" className={BOARD_FIT} />
      <p className="mx-2 mt-2 text-center text-[17px] font-black">This garden: stay here, then fence.</p>
      <div className="mt-3 flex justify-center gap-2.5">
        <button type="button" className={`${BTN} min-w-[110px]`} onClick={onSkip}>
          Skip
        </button>
        <button type="button" className={`${BTN_MAIN} min-w-[160px]`} onClick={onNext}>
          Next: fence →
        </button>
      </div>
    </section>
  )
}

function DemoFence({ onSkip, onNext }: { onSkip: () => void; onNext: () => void }) {
  const s = initialState(TRIAL)
  // 1턴 해 = 제자리 + 오른 변(가운데 담의 빈 칸). 맨 아래 줄에서 → 수평 끌기 그림.
  const done = applyMove(s, { to: s.pos, fence: cellSides(N, s.pos)[1]! })
  const reg = regions(N, done.fences)
  const mine = Array.from({ length: N * N }, (_, c) => c).filter((c) => reg[c] === reg[s.pos])
  const view: BoardView = {
    puzzle: TRIAL,
    pos: s.pos,
    fences: s.fences,
    mine,
    open: openSides(TRIAL, s, s.pos),
    preview: 1,
    finger: { x: cellCx(21) - 10, y: cellCy(21), drag: [56, 0] },
  }
  return (
    <section aria-label="How to play 2 of 2" data-testid="fg-demo2">
      <TopBar title="How to play · 2 of 2" sub={GOAL_LINE} />
      <Guide n={2} text="Drag toward a side, let go to build" sub="Press anywhere — the drag direction picks the side. Slide back to where you pressed to cancel." />
      <GardenBoard view={view} label="Demo garden: fence step" className={BOARD_FIT} />
      <p className="mx-2 mt-2 text-center text-[17px] font-black">Drag → = right side. Gap closed: flowers in, burrs out.</p>
      <div className="mt-3 flex justify-center gap-2.5">
        <button type="button" className={`${BTN} min-w-[110px]`} onClick={onSkip}>
          Skip
        </button>
        <button type="button" className={`${BTN_MAIN} min-w-[160px]`} onClick={onNext}>
          Try it (1 turn)
        </button>
      </div>
    </section>
  )
}

/** 말랑이 칸의 열린 변(판 테두리·이미 막힌 변 제외). */
function openSides(p: HopPuzzle, s: HopState, pos: Cell): Side[] {
  const out: Side[] = []
  cellSides(p.n, pos).forEach((e, k) => {
    if (e !== null && !s.fences.has(e)) out.push(k as Side)
  })
  return out
}

// ---------------------------------------------------------------------------
// 실제 판(시범 1턴 판 · 1번 판 공용)
// ---------------------------------------------------------------------------

type Press =
  | { kind: 'hop'; id: number; x0: number; y0: number; cell: Cell; st: HopPress }
  | { kind: 'fence'; id: number; x0: number; y0: number; st: FencePress }

type PlayProps = {
  puzzle: HopPuzzle
  mode: 'trial' | 'play' | 'daily'
  no?: number
  prog?: GardenProgress
  onHelp: () => void
  onDone?: () => void
  /** 목표에 닿은 수 직후 1번(쓴 턴 수) — 저장하고 '이전 최고'를 돌려준다. */
  onSolved?: (turns: number) => ClearInfo
  onFailed?: () => void
  /** 이 판의 첫 수(울타리까지 친 1턴) — Restart·Practice again 뒤 첫 수에도 다시 불린다(중복은 events.ts가 막음). */
  onFirstMove?: () => void
  /** 데일리 결과 Copy 결과(성공 여부) — 이벤트는 FenceGarden이 조건을 보고 보낸다. */
  onCopy?: (ok: boolean) => void
  onPick?: (i: number) => void
  /** 진행 띠 오른쪽(세트 판의 'Today' 버튼). */
  extra?: React.ReactNode
  /** 오늘의 정원: 지금 연속 일수·오늘 최소 턴(없으면 null). */
  daily?: { date: string; best: number | null }
  /** 판이 끝났는지(결과·실패 시트가 떴는지)가 바뀔 때 — 바깥 폭을 두 칸으로 넓히는 데 쓴다. */
  onOver?: (over: boolean) => void
}

function GardenPlay({ puzzle: p, mode, no, prog, onHelp, onDone, onSolved, onFailed, onFirstMove, onCopy, onPick, extra, daily, onOver }: PlayProps) {
  const start = useMemo(() => initialState(p), [p])
  const [hist, setHist] = useState<HopState[]>([start])
  /** 뛰었지만 아직 울타리를 안 친 칸(② 단계). */
  const [pending, setPending] = useState<Cell | null>(null)
  const [preview, setPreview] = useState<Side | null>(null)
  const [blocked, setBlocked] = useState<Side | null>(null)
  const [copied, setCopied] = useState(false)
  const [clear, setClear] = useState<ClearInfo | null>(null)
  const [picker, setPicker] = useState(false)
  const press = useRef<Press | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const s = hist[hist.length - 1]
  const used = hist.length - 1
  const min = p.min ?? 1
  const won = hopGoal(p, s) && used > 0
  const outOfTurns = !won && used >= p.turns
  const stuck = !won && !outOfTurns && pending === null && legalMoves(p, s).length === 0
  const lost = outOfTurns || stuck
  const over = won || lost
  useEffect(() => {
    onOver?.(over)
  }, [over, onOver])
  const phase: 'hop' | 'fence' = pending === null ? 'hop' : 'fence'
  const pos = pending ?? s.pos
  const reach = useMemo(() => (phase === 'hop' && !over ? reachable(p, s) : []), [p, s, phase, over])
  const open = phase === 'fence' ? openSides(p, s, pos) : []

  const reset = () => {
    setHist([start])
    setPending(null)
    setPreview(null)
    setBlocked(null)
    setCopied(false)
    setClear(null)
    press.current = null
  }
  const undo = () => {
    setPreview(null)
    setBlocked(null)
    if (pending !== null) setPending(null)
    else if (hist.length > 1) setHist((h) => h.slice(0, -1))
  }

  /** 화면 좌표 → viewBox 좌표와 배율(viewBox 단위 / 화면 px). */
  const toBoard = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect()
    const k = B / r.width
    return { x: (clientX - r.left) * k, y: (clientY - r.top) * k, k }
  }
  const cellAt = (x: number, y: number): Cell | null => {
    const c = Math.floor((x - F) / C)
    const r = Math.floor((y - F) / C)
    return c < 0 || r < 0 || c >= N || r >= N ? null : r * N + c
  }

  const showSide = (side: Side | null) => {
    if (side !== null && !open.includes(side)) {
      setPreview(null)
      setBlocked(side)
    } else {
      setPreview(side)
      setBlocked(null)
    }
  }

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (over || press.current !== null) return
    const b = toBoard(e.clientX, e.clientY)
    if (phase === 'hop') {
      const cell = cellAt(b.x, b.y)
      if (cell === null || !reach.includes(cell)) return // 그 밖의 탭 = 아무 일 없음
      e.currentTarget.setPointerCapture?.(e.pointerId)
      press.current = { kind: 'hop', id: e.pointerId, x0: e.clientX, y0: e.clientY, cell, st: hopPressStart() }
      return
    }
    // ② 울타리: 판 어디서 눌러도 된다. 열린 변 점을 누르면 그 변 미리보기.
    let dot: Side | null = null
    for (const side of open) {
      const [mx, my] = sideMid(pos, side)
      if (Math.hypot(mx - b.x, my - b.y) / b.k <= DOT_HIT_PX) dot = side
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const st = fencePressStart(dot)
    press.current = { kind: 'fence', id: e.pointerId, x0: e.clientX, y0: e.clientY, st }
    showSide(st.side)
  }
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'hop') {
      pr.st = hopPressMove(pr.st, dx, dy)
      return
    }
    pr.st = fencePressMove(pr.st, dx, dy)
    showSide(pr.st.side)
  }
  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pr = press.current
    if (!pr || pr.id !== e.pointerId) return
    press.current = null
    const dx = e.clientX - pr.x0
    const dy = e.clientY - pr.y0
    if (pr.kind === 'hop') {
      if (hopPressRelease(pr.st, dx, dy) === 'tap') setPending(pr.cell)
      return
    }
    const side = fencePressMove(pr.st, dx, dy).side
    setPreview(null)
    setBlocked(null)
    if (side === null || !open.includes(side) || pending === null) return // 취소·막힌 변
    const fence = cellSides(p.n, pending)[side]!
    const next = applyMove(s, { to: pending, fence })
    const turns = hist.length
    setHist([...hist, next])
    setPending(null)
    if (turns === 1) onFirstMove?.()
    if (hopGoal(p, next)) setClear(onSolved?.(turns) ?? null)
    else if (turns >= p.turns || legalMoves(p, next).length === 0) onFailed?.()
  }
  const onCancel = () => {
    press.current = null
    setPreview(null)
    setBlocked(null)
  }

  // 실패 화면: 목표까지 더 필요한 울타리(최소 절단)·새는 길
  const cut = useMemo(() => (lost ? cutEdges(p, s) : null), [lost, p, s])
  const leaks = useMemo(() => (lost ? leakPaths(p, s) : []), [lost, p, s])
  const mine = useMemo(() => {
    if (!won) return []
    const reg = regions(p.n, s.fences)
    return Array.from({ length: p.n * p.n }, (_, c) => c).filter((c) => reg[c] === reg[s.pos])
  }, [won, p, s])

  const view: BoardView = {
    puzzle: p,
    pos,
    fences: s.fences,
    face: won ? 'happy' : lost ? 'sad' : 'wave',
    reach,
    mine,
    // 미리보기 중에는 고른 변 하나만(다른 열린 변 점이 함께 보이면 두 변이 서는 것처럼 읽힌다 — #289 혹평 6)
    open: over || preview !== null ? [] : open,
    preview,
    bad: lost ? p.weeds.filter((w) => leaks.some((l) => l[0] === w)) : [],
    leaks,
    cut: cut ?? [],
  }

  const title = mode === 'trial' ? 'Try it · 1 turn' : mode === 'daily' ? `Daily garden #${no}` : `Garden ${no} of ${GARDEN_SET.length}`
  const sub = won ? 'Solved' : lost ? 'Out of turns' : GOAL_LINE
  const idx = (no ?? 1) - 1
  const last = idx === GARDEN_SET.length - 1
  const turnLabel = won ? `${used} ${used === 1 ? 'turn' : 'turns'}` : lost ? `${used} of ${p.turns} turns used` : `Turn ${used + 1} of ${p.turns} · fewest ${min}`
  const canUndo = !won && (pending !== null || hist.length > 1)
  const share = no === undefined ? '' : mode === 'daily' ? dailyShareLine(no, used, min) : resultLine(no, used, min)
  let strip: React.ReactNode
  if (mode === 'play' && prog) strip = <GardenStrip prog={prog} cur={idx} extra={extra} />
  else if (mode === 'daily' && daily && onDone) strip = <DailyStrip date={daily.date} best={over ? null : daily.best} onBack={onDone} />

  return (
    <section className={`scroll-mt-20 ${over ? OVER_GRID : ''}`} data-over={over ? 'true' : undefined} aria-label={mode === 'play' ? `Fence Garden #${no}` : title} data-testid={mode === 'trial' ? 'fg-trial' : mode === 'daily' ? 'fg-daily' : 'fg-play'}>
      <div className="min-w-0">
      <TopBar
        title={title}
        sub={sub}
        strip={strip}
        onTitle={mode === 'play' && onPick ? () => setPicker(true) : undefined}
        right={
          <>
            {canUndo && !lost && (
              <button type="button" className={PILL} onClick={undo}>
                ↶ Undo
              </button>
            )}
            <button type="button" className={PILL} onClick={onHelp} aria-label="How to play">
              ?
            </button>
          </>
        }
      />
      <TurnDots used={used} limit={p.turns} min={min} label={turnLabel} />
      {!over &&
        (phase === 'hop' ? (
          <Guide n={1} text="Tap a blue tile to hop" inline="or Mallang to stay" />
        ) : (
          <Guide
            n={2}
            text="Drag toward a side, let go to build"
            sub={blocked !== null ? `The ${SIDE_NAMES[blocked]} side is already closed.` : preview !== null ? `Let go to fence the ${SIDE_NAMES[preview]} side · slide back to cancel` : 'Slide back to where you pressed to cancel.'}
          />
        ))}
      {over && <div className="h-2" />}
      <GardenBoard
        ref={svgRef}
        view={view}
        label={mode === 'trial' ? 'Try-it garden' : mode === 'daily' ? `Daily garden #${no} board` : `Fence Garden #${no} board`}
        className={`${BOARD_FIT} touch-none select-none`}
        style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
        data-phase={over ? 'over' : phase}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onLostPointerCapture={(e) => {
          // 떼기(onUp) 뒤에도 불린다 — 아직 누름이 남아 있을 때만 취소
          if (press.current?.id === e.pointerId) onCancel()
        }}
      />
      {!over && (
        <div className="mt-3 flex justify-center">
          <button type="button" className={`${BTN} min-w-[120px]`} onClick={reset}>
            ↺ Restart
          </button>
        </div>
      )}
      </div>

      {won && (
        <Sheet label="Result">
          {mode === 'trial' ? (
            <>
              <h3 className="text-2xl font-black">That&apos;s the whole game</h3>
              <p className="mt-1 text-[15px] font-bold">Flowers in, burrs out — in {used} turn{used === 1 ? '' : 's'}.</p>
              <div className="mt-3 flex gap-2.5">
                <button type="button" className={`${BTN} flex-1`} onClick={reset}>
                  Again
                </button>
                <button type="button" className={`${BTN_MAIN} flex-[2]`} onClick={onDone}>
                  To the gardens →
                </button>
              </div>
            </>
          ) : mode === 'daily' ? (
            <DailyResult no={no ?? 1} date={daily?.date ?? ''} used={used} min={min} clear={clear} share={share} onAgain={reset} onBack={onDone} onCopy={onCopy} />
          ) : (
            <>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-2xl font-black">Garden #{no} fenced</h3>
                  <p className="text-sm font-bold text-garden-leaf-text">{used <= min ? 'Same as the fewest possible' : `Fewest is ${min} — can you match it?`}</p>
                  {clear?.prevBest != null && (
                    <p className="text-sm font-bold text-garden-ink-soft" data-testid="fg-best">
                      {clear.newBest ? `New best · was ${clear.prevBest}` : `Your best: ${clear.prevBest} turns`}
                    </p>
                  )}
                </div>
                <p className={`text-[44px] font-black leading-none ${used <= min ? 'text-garden-leaf-text' : 'text-garden-coral'}`}>
                  {used}
                  <span className="text-lg text-garden-ink"> {used === 1 ? 'turn' : 'turns'}</span>
                </p>
              </div>
              <p className="my-3 rounded-xl border-2 border-garden-ink bg-garden-paper px-3 py-2.5 font-mono text-sm font-bold" data-testid="fg-share">
                {share}
              </p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  className={`${BTN} flex-1 px-2`}
                  onClick={() => {
                    void navigator.clipboard?.writeText(share).then(() => setCopied(true), () => setCopied(false))
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button type="button" className={`${BTN} flex-1 px-2`} onClick={reset}>
                  Again
                </button>
                {last ? (
                  <button type="button" className={`${BTN_MAIN} flex-[1.6] px-2`} onClick={() => setPicker(true)}>
                    All gardens
                  </button>
                ) : (
                  <button type="button" className={`${BTN_MAIN} flex-[1.6] px-2`} onClick={() => onPick?.(idx + 1)}>
                    Next garden
                  </button>
                )}
              </div>
              {last && <p className="mt-3 text-center text-[15px] font-black text-garden-leaf-text">All 12 gardens fenced. Try to match the fewest in each one.</p>}
            </>
          )}
        </Sheet>
      )}
      {lost && (
        <Sheet label="Out of turns">
          <h3 className="text-2xl font-black">{failTitle(cut, stuck)}</h3>
          <p className="mt-1 text-[15px] font-bold">
            {cut && cut.length > 0
              ? `The red dash${cut.length > 1 ? 'es' : ''} would have closed it — ${leaks.length > 1 ? 'the burrs still reach' : 'a burr still reaches'} Mallang along the red path.`
              : 'A flower is fenced away from Mallang — undo or try again.'}
          </p>
          <p className="mb-3 mt-1 text-sm font-bold text-garden-ink-soft">Fewest here: {min} turns.</p>
          <div className="flex gap-2.5">
            {hist.length > 1 && (
              <button type="button" className={`${BTN} flex-1`} onClick={undo}>
                ↶ Undo 1
              </button>
            )}
            <button type="button" className={`${BTN_MAIN} flex-[2]`} onClick={reset}>
              Try again
            </button>
          </div>
          {mode === 'trial' && (
            <button type="button" className="mt-3 w-full text-center text-[13px] font-bold text-garden-ink-soft underline" onClick={onDone}>
              Skip to the gardens
            </button>
          )}
        </Sheet>
      )}
      {picker && prog && onPick && (
        <GardenPicker
          prog={prog}
          cur={idx}
          onClose={() => setPicker(false)}
          onPick={(j) => {
            setPicker(false)
            if (j !== idx) onPick(j)
          }}
        />
      )}
    </section>
  )
}

/**
 * 12판 진행 띠(턴 원과 모양을 다르게 — 짧은 막대): 깬 판 = 잎색, 지금 판 = 해바라기, 열린 판 = 크림, 잠긴 판 = 흐린 막대. extra = 오른쪽 'Today'.
 * 좁은 폰에서 Today 칩(연속·남은 시간)이 길어지면 칩은 그대로 두고 막대가 줄어든다(최소 6px — 가로 넘침 0).
 */
function GardenStrip({ prog, cur, extra }: { prog: GardenProgress; cur: number; extra?: React.ReactNode }) {
  const done = prog.best.filter((b) => b !== null).length
  const bars = (
    <span className="flex min-w-0 items-center gap-1" data-testid="fg-strip" aria-label={`${done} of ${GARDEN_SET.length} gardens fenced`} role="img">
      {GARDEN_SET.map((g, j) => (
        <span
          key={g.no}
          data-garden-dot={j}
          data-state={j === cur ? 'current' : prog.best[j] !== null ? 'done' : isOpen(prog, j) ? 'open' : 'locked'}
          className={`h-[7px] w-[14px] min-w-[6px] shrink rounded-full min-[400px]:w-[18px] ${
            j === cur ? 'h-[9px] border-2 border-garden-ink bg-garden-sun' : prog.best[j] !== null ? 'border-2 border-garden-ink bg-garden-leaf' : isOpen(prog, j) ? 'border-2 border-garden-ink bg-garden-cream' : 'bg-garden-ink/20'
          }`}
        />
      ))}
    </span>
  )
  return (
    <div className="mt-1.5 flex min-h-9 items-center justify-between gap-2">
      {bars}
      {extra}
    </div>
  )
}

/**
 * 오늘의 정원 버튼('Today' — 사이트 머리의 'Daily puzzles'와 이름을 나눔): 안 깼으면 해바라기 칩 + 점, 깼으면 'Today ✓ · 9h 37m'(다음 판까지).
 * 연속이 2일 이상이면 칩 앞에 '☀3d'(D-1202-12 ⑥ — 진입 화면의 연속 한 곳, 결과 띠와 합쳐 최대 2곳).
 */
function TodayChip({ done, next, streak, opens, onClick }: { done: boolean; next: string; streak: number; opens?: string; onClick: () => void }) {
  if (opens !== undefined) {
    // EPOCH 전: 누를 수 없는 안내 칩(여는 날·남은 시간). 연속·완료 표시 없음.
    return (
      <button
        type="button"
        disabled
        data-testid="fg-today"
        data-open="false"
        aria-label={`Daily garden opens ${shortDate(DAILY_EPOCH)} at 00:00 UTC${opens.startsWith('in ') ? ` — ${opens}` : ''}.`}
        className="inline-flex min-h-9 shrink-0 items-center rounded-full border-2 border-dashed border-garden-ink/60 bg-garden-cream px-3 text-[13px] font-extrabold tabular-nums text-garden-ink/80"
      >
        Opens {opens}
      </button>
    )
  }
  const showStreak = streak >= 2
  const streakText = showStreak ? ` ${streak}-day streak${done ? '' : ' — play today to keep it'}.` : ''
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="fg-today"
      data-done={done ? 'true' : 'false'}
      data-open="true"
      aria-label={(done ? `Today’s garden solved — next garden in ${next}. Play again.` : 'Today’s garden — new.') + streakText}
      className={`relative inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border-2 border-garden-ink px-3 text-[13px] font-extrabold tabular-nums text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none ${done ? 'bg-garden-clover' : 'bg-garden-sun'}`}
    >
      {showStreak && (
        <span data-testid="fg-chip-streak" className="-ml-1 rounded-full bg-garden-cream/80 px-1.5">
          ☀{streak}d
        </span>
      )}
      {done ? `Today ✓ · ${next}` : 'Today'}
      {!done && <span aria-hidden className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-garden-ink bg-garden-coral" />}
    </button>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
/** 'YYYY-MM-DD' → 'Dec 2'. */
function shortDate(date: string): string {
  const m = Number(date.slice(5, 7))
  return `${MONTHS[m - 1] ?? ''} ${Number(date.slice(8, 10))}`
}

/** 오늘의 정원 머리 띠(D-1202-04 ⑥): 'Daily · Dec 3' 리본으로 세트 판과 구분 + 세트로 돌아가기. 연속은 여기 두지 않는다(①). */
function DailyStrip({ date, best, onBack }: { date: string; best: number | null; onBack: () => void }) {
  return (
    <div className="mt-1.5 flex min-h-9 items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2 text-[13px] font-extrabold">
        <span
          data-testid="fg-daily-ribbon"
          className="shrink-0 rounded-l-md border-y-2 border-l-2 border-garden-ink bg-garden-sun py-0.5 pl-2.5 pr-4 [clip-path:polygon(0_0,100%_0,calc(100%-9px)_50%,100%_100%,0_100%)]"
        >
          Daily · {shortDate(date)}
        </span>
        {best !== null && <span className="truncate text-garden-ink-soft">best {best}</span>}
      </span>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-9 shrink-0 items-center rounded-full border-2 border-garden-ink bg-garden-cream px-3 text-[13px] font-extrabold text-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none"
      >
        ← 12 gardens
      </button>
    </div>
  )
}

/** 오늘의 정원 결과: 턴·최소, 연속(이 띠 한 곳만), 공유 한 줄, 다음 판까지(분 시계로 실제 감소, 자정 넘으면 새 판 안내). */
/** 공유 글 둘째 줄 — 게임 주소(기존 공유 URL 그대로, 쿼리 없음). */
const SHARE_URL = `${siteConfig.url}/${SLUG}`

function DailyResult({ no, date, used, min, clear, share, onAgain, onBack, onCopy }: { no: number; date: string; used: number; min: number; clear: ClearInfo | null; share: string; onAgain: () => void; onBack?: () => void; onCopy?: (ok: boolean) => void }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  /** 이 결과에서 이미 알린 결과(성공·실패 각 1회 — 여러 번 눌러도 이벤트는 판마다 1회). */
  const told = useRef(new Set<boolean>())
  const copy = async () => {
    let ok = false
    try {
      await navigator.clipboard.writeText(`${share}\n${SHARE_URL}`)
      ok = true
    } catch {
      ok = false // 권한 거부·인앱 브라우저·clipboard 없음
    }
    setCopied(ok ? 'ok' : 'fail')
    if (!told.current.has(ok)) {
      told.current.add(ok)
      onCopy?.(ok)
    }
  }
  const now = useMinuteClock()
  const rolled = new Date(now).toISOString().slice(0, 10) !== date
  const next = rolled ? 'New garden ready' : `next garden in ${nextDailyLeft(now)}`
  const streak = clear?.streak ?? 0
  return (
    <>
      <div className="flex items-end justify-between gap-2">
        <div>
          <h3 className="text-2xl font-black">Daily #{no} fenced</h3>
          <p className="text-sm font-bold text-garden-leaf-text">{used <= min ? 'Perfect — the fewest possible' : `Fewest is ${min} — can you match it?`}</p>
          {clear?.prevBest != null && (
            <p className="text-sm font-bold text-garden-ink-soft" data-testid="fg-best">
              {clear.newBest ? `New best today · was ${clear.prevBest}` : `Today’s best: ${clear.prevBest} turns`}
            </p>
          )}
        </div>
        <p className={`text-[44px] font-black leading-none ${used <= min ? 'text-garden-leaf-text' : 'text-garden-coral'}`}>
          {used}
          <span className="text-lg text-garden-ink"> {used === 1 ? 'turn' : 'turns'}</span>
        </p>
      </div>
      {streak > 0 && (
        <p className="mt-2 flex items-center gap-2 rounded-xl bg-garden-sun/40 px-3 py-1.5 text-[15px] font-black" data-testid="fg-streak">
          <span aria-hidden>☀</span>
          {streak}-day streak
          <span className="ml-auto text-[13px] font-bold tabular-nums text-garden-ink-soft" data-testid="fg-next">{next}</span>
        </p>
      )}
      <div className="my-3 select-all rounded-xl border-2 border-garden-ink bg-garden-paper px-3 py-2.5 text-[15px] font-extrabold leading-snug">
        <p data-testid="fg-share">{share}</p>
        <p className="text-[13px] font-bold text-garden-ink-soft">{SHARE_URL.replace(/^https:\/\//, '')}</p>
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          className={`${BTN_MAIN} flex-[1.6] px-2`}
          onClick={() => void copy()}
        >
          {copied === 'ok' ? 'Copied ✓' : 'Copy result'}
        </button>
        <button type="button" className={`${BTN} flex-1 px-2`} onClick={onBack}>
          12 gardens
        </button>
      </div>
      {copied === 'fail' && (
        <p role="status" className="mt-2 text-center text-[13px] font-bold text-garden-coral-text" data-testid="fg-copy-fail">
          {"Couldn't copy — press and hold the text above"}
        </p>
      )}
      <button type="button" className="mt-2 w-full text-center text-[13px] font-bold text-garden-ink-soft underline" onClick={onAgain}>
        Practice again (today’s best stays)
      </button>
    </>
  )
}

/** 판 고르기: 열린 판만 누를 수 있다. 칸에 판 번호와 최고 턴(없으면 최소). */
function GardenPicker({ prog, cur, onClose, onPick }: { prog: GardenProgress; cur: number; onClose: () => void; onPick: (j: number) => void }) {
  return (
    <Sheet label="Gardens">
      <div className="flex items-center justify-between">
        <h3 className="text-2xl font-black">Gardens</h3>
        <button type="button" className={PILL} onClick={onClose} aria-label="Close garden list">
          ✕
        </button>
      </div>
      <p className="mt-1 text-sm font-bold text-garden-ink-soft">Solve a garden to open the next one.</p>
      <ol className="mt-3 grid grid-cols-4 gap-2" data-testid="fg-picker">
        {GARDEN_SET.map((g, j) => {
          const open = isOpen(prog, j)
          const best = prog.best[j]
          return (
            <li key={g.no}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onPick(j)}
                aria-current={j === cur ? 'true' : undefined}
                aria-label={open ? `Garden ${g.no}${best !== null ? `, best ${best} turns` : ''}` : `Garden ${g.no}, locked`}
                className={`flex min-h-14 w-full flex-col items-center justify-center rounded-xl border-2 text-garden-ink ${
                  !open ? 'border-garden-ink/30 bg-garden-cream-2 text-garden-ink-soft' : `border-garden-ink shadow-garden-button active:translate-y-[3px] active:shadow-none ${j === cur ? 'bg-garden-sun' : best !== null ? 'bg-garden-clover' : 'bg-garden-cream'}`
                }`}
              >
                <span className="text-lg font-black leading-none">{g.no}</span>
                <span className="text-[11px] font-bold leading-tight">{!open ? <span aria-hidden>🔒</span> : best !== null ? `best ${best}` : `fewest ${g.min}`}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </Sheet>
  )
}

function failTitle(cut: readonly number[] | null, stuck: boolean): string {
  if (cut === null) return stuck ? 'Mallang is boxed in' : 'A flower got cut off'
  if (cut.length === 1) return 'One fence short'
  return `${cut.length} fences short`
}

/** 결과·실패 시트: 폰은 아래에서 올라오는 시트(판 위쪽은 보이게), md 이상은 판 아래 카드. */
function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // md 이상은 판 아래 카드(static)라 낮은 화면에서 첫 화면 밖일 수 있다 → 열릴 때 한 번 보이게 스크롤(폰은 fixed라 그대로).
  // 시트 쪽으로 'nearest'만 맞추면 판 머리가 반투명 사이트 머리 뒤로 들어가 비친다(D-1202-04 ⑤) → md 이상은 판 묶음(section) 위를
  // 사이트 머리 아래(scroll-mt-20)에 맞춘다. 판 묶음과 시트는 OVER_GRID로 나란히 서 한 화면에 든다.
  useEffect(() => {
    const el = ref.current
    const wide = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches
    const section = wide ? el?.closest('section') : null
    if (section) section.scrollIntoView?.({ block: 'start' })
    else el?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  return (
    <div ref={ref} role="dialog" aria-label={label} className="fixed inset-x-0 bottom-0 z-[44] mx-auto w-full max-w-[440px] rounded-t-3xl border-t-[3px] border-garden-ink bg-garden-cream px-4 pb-6 pt-4 shadow-garden-sheet md:static md:mt-4 md:rounded-3xl md:border-[3px] md:pb-4 md:shadow-garden-island">
      {children}
    </div>
  )
}
